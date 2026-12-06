import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import https from 'node:https';
import http from 'node:http';
import tls from 'node:tls';
import { after, before, test } from 'node:test';
import { createProxyHandler, loadConfig, validatedCaBundle } from '../proxy.mjs';

const scratch = mkdtempSync(join(tmpdir(), 'veroha-proxy-test-'));
const caKey = join(scratch, 'ca.key');
const caCert = join(scratch, 'ca.pem');

function openssl(...args) {
  execFileSync('openssl', args, { stdio: 'pipe' });
}

function createLeaf(name, stem, days = '2') {
  const key = join(scratch, `${stem}.key`);
  const request = join(scratch, `${stem}.csr`);
  const certificate = join(scratch, `${stem}.pem`);
  const extensions = join(scratch, `${stem}.cnf`);
  writeFileSync(
    extensions,
    [
      '[server_cert]',
      `subjectAltName=DNS:${name}`,
      'extendedKeyUsage=serverAuth',
      'keyUsage=digitalSignature,keyEncipherment',
      'basicConstraints=CA:FALSE',
      '',
    ].join('\n'),
  );
  openssl(
    'req', '-new', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', key, '-out', request, '-subj', `/CN=${name}`,
  );
  openssl(
    'x509', '-req', '-in', request, '-CA', caCert, '-CAkey', caKey,
    '-CAcreateserial', '-out', certificate, '-days', days, '-sha256',
    '-extfile', extensions, '-extensions', 'server_cert',
  );
  return { key: readFileSync(key), cert: readFileSync(certificate) };
}

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve(server.address().port);
    });
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

function event(overrides = {}) {
  return {
    httpMethod: 'POST',
    path: '/webhook',
    headers: {
      host: 'attacker.example',
      authorization: 'Bearer test-secret-not-for-logs',
      connection: 'x-remove-me',
      'x-remove-me': 'hop-by-hop',
      'x-forwarded-for': 'spoofed',
      'content-type': 'application/octet-stream',
    },
    multiValueHeaders: {},
    multiValueQueryStringParameters: { tag: ['one', 'two'] },
    body: Buffer.from([0, 255, 1, 128, 10]).toString('base64'),
    isBase64Encoded: true,
    requestContext: { identity: { sourceIp: '192.0.2.9' } },
    ...overrides,
  };
}

let trustedLeaf;
let wrongNameLeaf;
let expiredLeaf;
let otherCa;
let otherCaKey;

before(() => {
  openssl(
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', caKey, '-out', caCert, '-days', '2',
    '-subj', '/CN=VEROHA Synthetic Test CA',
  );
  trustedLeaf = createLeaf('origin.veroha.invalid', 'trusted');
  wrongNameLeaf = createLeaf('wrong.veroha.invalid', 'wrong-name');
  expiredLeaf = createLeaf('origin.veroha.invalid', 'expired', '0');

  otherCaKey = join(scratch, 'other-ca.key');
  otherCa = join(scratch, 'other-ca.pem');
  openssl(
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', otherCaKey, '-out', otherCa, '-days', '2',
    '-subj', '/CN=Untrusted Synthetic Test CA',
  );
});

after(() => {
  rmSync(scratch, { recursive: true, force: true });
});

function handlerFor(port, leaf = trustedLeaf, ca = readFileSync(caCert), maxRequestBytes = 4 * 1024 * 1024) {
  return createProxyHandler({
    upstreamHost: '127.0.0.1',
    upstreamPort: port,
    serverName: 'origin.veroha.invalid',
    hostHeader: 'origin.veroha.invalid',
    caBundle: ca,
    timeoutMs: 1_000,
    maxRequestBytes,
  });
}

test('requires a valid explicit CA bundle and fixed TLS identity at startup', () => {
  assert.throws(() => validatedCaBundle(Buffer.from('not a certificate')));
  assert.throws(() => validatedCaBundle(Buffer.from(
    '-----BEGIN CERTIFICATE-----\nnot-valid\n-----END CERTIFICATE-----\n',
  )));
  assert.throws(() => loadConfig({
    UPSTREAM_HOST: 'internal.example',
    UPSTREAM_TLS_SERVER_NAME: 'origin.veroha.invalid',
    UPSTREAM_HOST_HEADER: 'origin.veroha.invalid',
    UPSTREAM_CA_FILE: '/missing/ca.pem',
  }));
  assert.throws(() => loadConfig({
    UPSTREAM_HOST: 'internal.example',
    UPSTREAM_TLS_SERVER_NAME: 'origin.veroha.invalid',
    UPSTREAM_HOST_HEADER: 'origin.veroha.invalid',
    UPSTREAM_CA_FILE: '/ca.pem',
    UPSTREAM_PORT: '80',
  }, () => readFileSync(caCert)));
});

test('forwards raw bytes and repeated cookies over verified TLS without forwarding unsafe headers', async () => {
  const rawBody = Buffer.from([0, 255, 1, 128, 10]);
  let observed;
  const server = https.createServer(trustedLeaf, (request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      observed = {
        host: request.headers.host,
        authorization: request.headers.authorization,
        forwardedFor: request.headers['x-forwarded-for'],
        removeMe: request.headers['x-remove-me'],
        url: request.url,
        body: Buffer.concat(chunks),
      };
      response.writeHead(201, [
        'Content-Type', 'application/octet-stream',
        'Set-Cookie', 'first=one; HttpOnly',
        'Set-Cookie', 'second=two; Secure',
        'Connection', 'x-private-hop',
        'X-Private-Hop', 'must-not-escape',
      ]);
      response.end(Buffer.from([9, 0, 255, 8]));
    });
  });
  const port = await listen(server);
  try {
    const probe = await new Promise((resolve) => {
      const request = https.get({
        hostname: '127.0.0.1',
        port,
        ca: readFileSync(caCert),
        servername: 'origin.veroha.invalid',
        rejectUnauthorized: true,
        checkServerIdentity: (_hostname, certificate) =>
          tls.checkServerIdentity('origin.veroha.invalid', certificate),
      }, (response) => {
        response.resume();
        resolve('connected');
      });
      request.on('error', (error) => resolve(`${error.code}:${error.message}`));
    });
    assert.equal(probe, 'connected');
    const result = await handlerFor(port)(event());
    assert.equal(result.statusCode, 201);
    assert.equal(result.isBase64Encoded, true);
    assert.deepEqual(Buffer.from(result.body, 'base64'), Buffer.from([9, 0, 255, 8]));
    assert.deepEqual(result.multiValueHeaders['set-cookie'], [
      'first=one; HttpOnly',
      'second=two; Secure',
    ]);
    assert.equal(result.multiValueHeaders['x-private-hop'], undefined);
    assert.equal(observed.host, 'origin.veroha.invalid');
    assert.equal(observed.authorization, 'Bearer test-secret-not-for-logs');
    assert.equal(observed.forwardedFor, '192.0.2.9');
    assert.equal(observed.removeMe, undefined);
    assert.equal(observed.url, '/webhook?tag=one&tag=two');
    assert.deepEqual(observed.body, rawBody);
  } finally {
    await close(server);
  }
});

test('rejects a certificate with the wrong SAN and an untrusted CA', async (t) => {
  for (const [name, leaf, ca] of [
    ['wrong hostname', wrongNameLeaf, readFileSync(caCert)],
    ['untrusted CA', trustedLeaf, readFileSync(otherCa)],
  ]) {
    await t.test(name, async () => {
      const server = https.createServer(leaf, (_request, response) => response.end('should not arrive'));
      const port = await listen(server);
      try {
        const result = await handlerFor(port, leaf, ca)(event());
        assert.equal(result.statusCode, 502);
        assert.equal(Buffer.from(result.body, 'base64').toString(), '');
      } finally {
        await close(server);
      }
    });
  }
});

test('rejects an expired certificate even when the CA and hostname match', async () => {
  const expiresAt = new Date(new X509Certificate(expiredLeaf.cert).validTo).getTime();
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, expiresAt - Date.now() + 1000)));
  const server = https.createServer(expiredLeaf, (_request, response) => response.end('should not arrive'));
  const port = await listen(server);
  try {
    const result = await handlerFor(port)(event());
    assert.equal(result.statusCode, 502);
  } finally {
    await close(server);
  }
});

test('never retries or falls back to private-origin HTTP after TLS failure', async () => {
  let requestCount = 0;
  const server = http.createServer((_request, response) => {
    requestCount += 1;
    response.end('insecure fallback');
  });
  const port = await listen(server);
  try {
    const result = await handlerFor(port)(event());
    assert.equal(result.statusCode, 502);
    assert.equal(requestCount, 0);
  } finally {
    await close(server);
  }
});

test('rejects oversized or malformed payloads before connecting upstream', async () => {
  const server = https.createServer(trustedLeaf, (_request, response) => response.end());
  const port = await listen(server);
  try {
    const handler = handlerFor(port, trustedLeaf, readFileSync(caCert), 16);
    const tooLarge = await handler({
      ...event(),
      body: Buffer.alloc(17).toString('base64'),
    });
    const malformed = await handler({ ...event(), body: '%%%', isBase64Encoded: true });
    assert.equal(tooLarge.statusCode, 413);
    assert.equal(malformed.statusCode, 400);
  } finally {
    await close(server);
  }
});

test('does not log credentials, request bodies, or upstream TLS errors', async () => {
  const server = https.createServer(wrongNameLeaf, (_request, response) => response.end('private response'));
  const port = await listen(server);
  const logged = [];
  const originals = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error,
  };
  for (const method of Object.keys(originals)) {
    console[method] = (...values) => logged.push(values.join(' '));
  }
  try {
    const result = await handlerFor(port)(event({
      body: 'body-marker-must-not-be-logged',
      isBase64Encoded: false,
    }));
    assert.equal(result.statusCode, 502);
    assert.deepEqual(logged, []);
  } finally {
    for (const [method, original] of Object.entries(originals)) console[method] = original;
    await close(server);
  }
  assert.equal(logged.join(' '), '');
});
