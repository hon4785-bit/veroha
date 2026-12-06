import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { get } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AddressInfo } from 'node:net';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { serverTlsOptions } from '../src/config/server-tls';
import { HealthController } from '../src/health/health.controller';

describe('backend TLS listener', () => {
  let directory: string;
  let certFile: string;
  let keyFile: string;
  let otherKeyFile: string;
  let app: INestApplication;
  let port: number;

  beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'veroha-server-tls-'));
    certFile = join(directory, 'cert.pem');
    keyFile = join(directory, 'key.pem');
    otherKeyFile = join(directory, 'other-key.pem');
    execFileSync('openssl', [
      'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
      '-subj', '/CN=origin.veroha.invalid', '-addext', 'subjectAltName=DNS:origin.veroha.invalid',
      '-keyout', keyFile, '-out', certFile,
    ], { stdio: 'ignore' });
    execFileSync('openssl', ['genpkey', '-algorithm', 'RSA', '-pkeyopt', 'rsa_keygen_bits:2048', '-out', otherKeyFile], { stdio: 'ignore' });
    const options = serverTlsOptions({ TLS_REQUIRED: 'true', TLS_CERT_FILE: certFile, TLS_KEY_FILE: keyFile });
    if (!options) throw new Error('TLS options were not loaded');
    const moduleRef = await Test.createTestingModule({ controllers: [HealthController] }).compile();
    app = moduleRef.createNestApplication({ httpsOptions: options, logger: false });
    await app.listen(0, '127.0.0.1');
    port = (app.getHttpServer().address() as AddressInfo).port;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (directory) rmSync(directory, { recursive: true, force: true });
  });

  it('preserves the existing HTTP mode only when TLS is not configured or required', () => {
    expect(serverTlsOptions({})).toBeUndefined();
    expect(() => serverTlsOptions({ TLS_REQUIRED: 'true' })).toThrow('TLS requires');
    expect(() => serverTlsOptions({ TLS_CERT_FILE: certFile })).toThrow('TLS requires');
    expect(() => serverTlsOptions({ TLS_REQUIRED: 'yes' })).toThrow('TLS_REQUIRED');
    expect(() => serverTlsOptions({ TLS_CERT_FILE: 'relative', TLS_KEY_FILE: keyFile })).toThrow('TLS requires');
    expect(() => serverTlsOptions({ TLS_CERT_FILE: certFile, TLS_KEY_FILE: '/missing/key' })).toThrow('Unable to load');
    expect(() => serverTlsOptions({ TLS_CERT_FILE: certFile, TLS_KEY_FILE: certFile })).toThrow('Unable to load');
    expect(() => serverTlsOptions({ TLS_CERT_FILE: certFile, TLS_KEY_FILE: otherKeyFile })).toThrow('Unable to load');
  });

  function request(servername: string, ca?: Buffer): Promise<number | undefined> {
    return new Promise((resolve, reject) => {
      get({ host: '127.0.0.1', port, servername, ca, path: '/health' }, (response) => {
        response.resume();
        response.on('end', () => resolve(response.statusCode));
      }).on('error', reject);
    });
  }

  it('accepts a trusted matching certificate and rejects a wrong hostname or untrusted certificate', async () => {
    const ca = readFileSync(certFile);
    await expect(request('origin.veroha.invalid', ca)).resolves.toBe(200);
    await expect(request('wrong.veroha.invalid', ca)).rejects.toMatchObject({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
    await expect(request('origin.veroha.invalid')).rejects.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
  });
});
