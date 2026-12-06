import { CognitoJwtVerifier } from 'aws-jwt-verify';

export interface Environment {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  CART_CORS_ORIGINS: string[];
  ENABLE_GUEST_CART: boolean;
  COGNITO_USER_POOL_ID?: string;
  COGNITO_CLIENT_ID?: string;
}

function cognitoConfiguration(input: Record<string, unknown>): {
  COGNITO_USER_POOL_ID?: string; COGNITO_CLIENT_ID?: string;
} {
  const pool = input.COGNITO_USER_POOL_ID;
  const client = input.COGNITO_CLIENT_ID;
  if ((pool === undefined || pool === '') && (client === undefined || client === '')) return {};
  if (typeof pool !== 'string' || typeof client !== 'string' ||
      !/^[A-Za-z0-9]{1,128}$/.test(client)) {
    throw new Error('Invalid Cognito customer authentication configuration');
  }
  try {
    CognitoJwtVerifier.parseUserPoolId(pool);
  } catch {
    throw new Error('Invalid Cognito customer authentication configuration');
  }
  return { COGNITO_USER_POOL_ID: pool, COGNITO_CLIENT_ID: client };
}

function cartOrigins(value: unknown, nodeEnv: string): string[] {
  if (value === undefined || value === '') return [];
  if (typeof value !== 'string') throw new Error('Invalid CART_CORS_ORIGINS');
  const entries = value.split(',').map((entry) => entry.trim());
  if (entries.length > 20 || entries.some((entry) => !entry)) throw new Error('Invalid CART_CORS_ORIGINS');
  for (const entry of entries) {
    try {
      const url = new URL(entry);
      const localHttp = nodeEnv !== 'production' && url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      if ((url.protocol !== 'https:' && !localHttp) || url.origin !== entry || url.username || url.password || entry.includes('*')) {
        throw new Error('invalid');
      }
    } catch {
      throw new Error('Invalid CART_CORS_ORIGINS');
    }
  }
  return [...new Set(entries)];
}

export function validateEnvironment(input: Record<string, unknown>): Environment {
  const nodeEnv = input.NODE_ENV ?? 'development';
  if (nodeEnv !== 'development' && nodeEnv !== 'test' && nodeEnv !== 'production') {
    throw new Error('NODE_ENV must be development, test, or production');
  }

  const port = input.PORT ?? '3000';
  if ((typeof port !== 'string' && typeof port !== 'number') || !/^\d+$/.test(String(port))) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }
  const parsedPort = Number(port);
  if (!Number.isSafeInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  const databaseUrl = buildDatabaseUrl(input);
  let database: URL;
  try {
    database = new URL(databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(database.protocol) ||
        !database.hostname || !database.pathname || database.pathname === '/') {
      throw new Error('invalid');
    }
  } catch {
    // Never include the URL in diagnostics.
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL with a database name');
  }
  if (nodeEnv === 'production') {
    const sslModes = database.searchParams.getAll('sslmode');
    const sslAcceptModes = database.searchParams.getAll('sslaccept');
    if (sslModes.length !== 1 || sslModes[0] !== 'require' ||
        sslAcceptModes.length !== 1 || sslAcceptModes[0] !== 'strict') {
      throw new Error('Production DATABASE_URL must use sslmode=require&sslaccept=strict');
    }
    if (database.searchParams.has('sslrootcert')) {
      throw new Error('Production DATABASE_URL must not include unsupported sslrootcert');
    }
    if (database.searchParams.has('host') || database.searchParams.has('sslcert')) {
      throw new Error('Production DATABASE_URL must use the URL hostname and system CA trust');
    }
  }

  const cartFlag = input.ENABLE_GUEST_CART === undefined ? 'false' : input.ENABLE_GUEST_CART;
  if (cartFlag !== 'true' && cartFlag !== 'false') throw new Error('Invalid ENABLE_GUEST_CART');
  if (nodeEnv === 'production' && cartFlag === 'true') {
    throw new Error('ENABLE_GUEST_CART cannot be enabled in production');
  }
  return {
    NODE_ENV: nodeEnv,
    PORT: parsedPort,
    DATABASE_URL: databaseUrl,
    CART_CORS_ORIGINS: cartOrigins(input.CART_CORS_ORIGINS, nodeEnv),
    ENABLE_GUEST_CART: cartFlag === 'true',
    ...cognitoConfiguration(input),
  };
}

function buildDatabaseUrl(input: Record<string, unknown>): string {
  if (typeof input.DATABASE_URL === 'string' && input.DATABASE_URL.trim()) {
    return input.DATABASE_URL;
  }

  const host = input.DATABASE_HOST;
  const name = input.DATABASE_NAME;
  if (
    typeof host !== 'string' ||
    !/^[A-Za-z0-9.-]+$/.test(host) ||
    typeof name !== 'string' ||
    !name.trim()
  ) {
    throw new Error('DATABASE_URL or complete database connection settings are required');
  }

  // The current health API does not connect to PostgreSQL. Build a verified
  // TLS URL without credentials; catalog access still needs a least-privilege role.
  const url = new URL(`postgresql://${host}:5432/`);
  url.pathname = `/${encodeURIComponent(name)}`;
  // Prisma's PostgreSQL connector does not implement libpq's verify-full or
  // sslrootcert parameters. Use its supported strict TLS mode; the AWS RDS CA
  // bundle is installed into the container's system trust store.
  url.searchParams.set('sslmode', 'require');
  if (input.NODE_ENV === 'production') {
    url.searchParams.set('sslaccept', 'strict');
  }
  return url.toString();
}
