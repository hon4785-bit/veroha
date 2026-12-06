import { readFileSync } from 'node:fs';
import { X509Certificate } from 'node:crypto';
import { isIP } from 'node:net';
import https from 'node:https';
import tls from 'node:tls';

const MAX_BODY_BYTES = 4 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 20_000;
const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);
const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
  'host',
  'expect',
]);

function isDnsName(value) {
  return typeof value === 'string' &&
    value.length <= 253 &&
    value.split('.').every((label) =>
      label.length >= 1 &&
      label.length <= 63 &&
      /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label),
    );
}

function isUpstreamHost(value) {
  return isDnsName(value) || isIP(value) !== 0;
}

function validatedCaBundle(value) {
  const caBundle = Buffer.isBuffer(value) ? value : Buffer.from(value ?? '');
  const text = caBundle.toString('utf8');
  const certificateBlocks = [...text.matchAll(
    /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g,
  )];
  if (
    caBundle.length === 0 ||
    certificateBlocks.length === 0 ||
    text.replace(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g, '').trim() !== '' ||
    text.includes('-----BEGIN PRIVATE KEY-----') ||
    text.includes('-----BEGIN RSA PRIVATE KEY-----') ||
    text.includes('-----BEGIN EC PRIVATE KEY-----')
  ) {
    throw new Error('Invalid private API trust bundle');
  }
  try {
    for (const [certificate] of certificateBlocks) new X509Certificate(certificate);
    tls.createSecureContext({ ca: caBundle });
  } catch {
    throw new Error('Invalid private API trust bundle');
  }
  return caBundle;
}

export function loadConfig(env = process.env, readFile = readFileSync) {
  const upstreamHost = env.UPSTREAM_HOST;
  const serverName = env.UPSTREAM_TLS_SERVER_NAME;
  const hostHeader = env.UPSTREAM_HOST_HEADER;
  const caFile = env.UPSTREAM_CA_FILE;

  if (
    !isUpstreamHost(upstreamHost) ||
    !isDnsName(serverName) ||
    !isDnsName(hostHeader) ||
    !caFile ||
    !caFile.startsWith('/') ||
    (env.UPSTREAM_PORT !== undefined && env.UPSTREAM_PORT !== '443')
  ) {
    throw new Error('Invalid private API proxy configuration');
  }

  let caBundle;
  try {
    caBundle = validatedCaBundle(readFile(caFile));
  } catch {
    throw new Error('Unable to load private API trust bundle');
  }

  return {
    upstreamHost,
    upstreamPort: 443,
    serverName,
    hostHeader,
    caBundle,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    maxRequestBytes: MAX_BODY_BYTES,
    maxResponseBytes: MAX_BODY_BYTES,
  };
}

function requestBody(event, maxBytes) {
  if (event.body === null || event.body === undefined || event.body === '') {
    return Buffer.alloc(0);
  }
  if (typeof event.body !== 'string') throw new Error('Invalid request body');

  let body;
  if (event.isBase64Encoded === true) {
    if (
      event.body.length % 4 !== 0 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(event.body)
    ) {
      throw new Error('Invalid base64 request body');
    }
    body = Buffer.from(event.body, 'base64');
  } else if (event.isBase64Encoded === false || event.isBase64Encoded === undefined) {
    body = Buffer.from(event.body, 'utf8');
  } else {
    throw new Error('Invalid request encoding');
  }
  if (body.length > maxBytes) throw new RangeError('Request body too large');
  return body;
}

function safePath(event) {
  const path = event.path;
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.startsWith('//') ||
    path.includes('?') ||
    path.includes('#') ||
    path.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(path)
  ) {
    throw new Error('Invalid request path');
  }

  const query = event.multiValueQueryStringParameters ?? event.queryStringParameters ?? {};
  const params = new URLSearchParams();
  for (const [key, values] of Object.entries(query)) {
    if (!key || /[\u0000-\u001f\u007f]/.test(key)) throw new Error('Invalid query');
    const list = Array.isArray(values) ? values : [values];
    for (const value of list) {
      if (value !== null && value !== undefined) params.append(key, String(value));
    }
  }
  const encoded = params.toString();
  return encoded ? `${path}?${encoded}` : path;
}

function requestHeaders(event, hostHeader) {
  const collected = new Map();
  for (const [name, value] of Object.entries(event.headers ?? {})) {
    if (typeof value === 'string') collected.set(name.toLowerCase(), [value]);
  }
  for (const [name, values] of Object.entries(event.multiValueHeaders ?? {})) {
    if (Array.isArray(values)) {
      collected.set(name.toLowerCase(), values.filter((value) => typeof value === 'string'));
    }
  }

  const connectionValues = collected.get('connection') ?? [];
  const connectionTokens = new Set(
    connectionValues.flatMap((value) => value.split(',').map((token) => token.trim().toLowerCase())),
  );
  const headers = {};
  for (const [name, values] of collected) {
    if (
      !/^[!#$%&'*+.^_`|~0-9a-z-]+$/.test(name) ||
      HOP_BY_HOP_HEADERS.has(name) ||
      connectionTokens.has(name) ||
      name.startsWith('x-forwarded-')
    ) {
      continue;
    }
    if (values.some((value) => /[\r\n]/.test(value))) throw new Error('Invalid request header');
    if (values.length > 0) headers[name] = values.length === 1 ? values[0] : values;
  }

  headers.host = hostHeader;
  headers['x-forwarded-proto'] = 'https';
  const sourceIp = event.requestContext?.identity?.sourceIp;
  if (typeof sourceIp === 'string' && sourceIp.length <= 64 && !/[\r\n]/.test(sourceIp)) {
    headers['x-forwarded-for'] = sourceIp;
  }
  return headers;
}

function apiResponse(statusCode, body = '') {
  return {
    statusCode,
    isBase64Encoded: true,
    multiValueHeaders: { 'content-type': ['application/octet-stream'] },
    body: Buffer.from(body).toString('base64'),
  };
}

function upstreamResponse(response, maxBytes, resolve, reject) {
  const chunks = [];
  let size = 0;
  response.on('data', (chunk) => {
    size += chunk.length;
    if (size > maxBytes) {
      response.destroy(new RangeError('Upstream response too large'));
      return;
    }
    chunks.push(chunk);
  });
  response.on('aborted', () => reject(new Error('Upstream response aborted')));
  response.on('error', reject);
  response.on('end', () => {
    const multiValueHeaders = {};
    const connectionTokens = new Set();
    for (let index = 0; index < response.rawHeaders.length; index += 2) {
      if (response.rawHeaders[index].toLowerCase() === 'connection') {
        for (const token of response.rawHeaders[index + 1].split(',')) {
          connectionTokens.add(token.trim().toLowerCase());
        }
      }
    }

    for (let index = 0; index < response.rawHeaders.length; index += 2) {
      const name = response.rawHeaders[index].toLowerCase();
      const value = response.rawHeaders[index + 1];
      if (
        HOP_BY_HOP_HEADERS.has(name) ||
        connectionTokens.has(name) ||
        /[\r\n]/.test(value)
      ) {
        continue;
      }
      multiValueHeaders[name] ??= [];
      multiValueHeaders[name].push(value);
    }

    resolve({
      statusCode: response.statusCode ?? 502,
      isBase64Encoded: true,
      multiValueHeaders,
      body: Buffer.concat(chunks).toString('base64'),
    });
  });
}

export function createProxyHandler(config) {
  if (
    !config ||
    !isUpstreamHost(config.upstreamHost) ||
    !isDnsName(config.serverName) ||
    !isDnsName(config.hostHeader) ||
    !Number.isInteger(config.upstreamPort) ||
    config.upstreamPort < 1 ||
    config.upstreamPort > 65535 ||
    !Buffer.isBuffer(config.caBundle)
  ) {
    throw new Error('Invalid private API proxy configuration');
  }
  const caBundle = validatedCaBundle(config.caBundle);
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRequestBytes = config.maxRequestBytes ?? MAX_BODY_BYTES;
  const maxResponseBytes = config.maxResponseBytes ?? MAX_BODY_BYTES;

  return async function handler(event) {
    let path;
    let body;
    let headers;
    try {
      if (!event || typeof event !== 'object' || typeof event.httpMethod !== 'string') {
        return apiResponse(400);
      }
      if (!ALLOWED_METHODS.has(event.httpMethod)) return apiResponse(405);
      path = safePath(event);
      body = requestBody(event, maxRequestBytes);
      headers = requestHeaders(event, config.hostHeader);
    } catch (error) {
      return apiResponse(error instanceof RangeError ? 413 : 400);
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (response) => {
        if (settled) return;
        settled = true;
        resolve(response);
      };
      const fail = (error) => {
        if (settled) return;
        settled = true;
        // Expose neither TLS diagnostics nor upstream error details.
        resolve(apiResponse(error?.code === 'ETIMEDOUT' ? 504 : 502));
      };

      try {
        const request = https.request(
          {
            hostname: config.upstreamHost,
            port: config.upstreamPort,
            method: event.httpMethod,
            path,
            headers,
            ca: caBundle,
            servername: config.serverName,
            rejectUnauthorized: true,
            checkServerIdentity: (_hostname, certificate) =>
              tls.checkServerIdentity(config.serverName, certificate),
          },
          (response) => upstreamResponse(response, maxResponseBytes, finish, fail),
        );
        request.setTimeout(timeoutMs, () => {
          const timeout = new Error('Upstream timeout');
          timeout.code = 'ETIMEDOUT';
          request.destroy(timeout);
        });
        request.on('error', fail);
        request.end(body);
      } catch {
        finish(apiResponse(502));
      }
    });
  };
}

export { validatedCaBundle };
