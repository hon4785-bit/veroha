import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { createSecureContext } from 'node:tls';

interface TlsMaterial {
  cert: Buffer;
  key: Buffer;
  minVersion: 'TLSv1.2';
}

export function serverTlsOptions(input: NodeJS.ProcessEnv): TlsMaterial | undefined {
  const required = input.TLS_REQUIRED ?? 'false';
  if (required !== 'true' && required !== 'false') {
    throw new Error('TLS_REQUIRED must be true or false');
  }

  const certFile = input.TLS_CERT_FILE;
  const keyFile = input.TLS_KEY_FILE;
  if (certFile === undefined && keyFile === undefined && required === 'false') {
    return undefined;
  }
  if (!certFile || !keyFile || !isAbsolute(certFile) || !isAbsolute(keyFile)) {
    throw new Error('TLS requires absolute certificate and key file paths');
  }

  try {
    const options: TlsMaterial = {
      cert: readFileSync(certFile),
      key: readFileSync(keyFile),
      minVersion: 'TLSv1.2',
    };
    createSecureContext(options);
    return options;
  } catch {
    throw new Error('Unable to load valid TLS certificate and key');
  }
}
