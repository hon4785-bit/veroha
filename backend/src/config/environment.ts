export interface Environment {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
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
  try {
    const url = new URL(databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.pathname || url.pathname === '/') {
      throw new Error('invalid');
    }
  } catch {
    // Never include the URL in diagnostics.
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL with a database name');
  }

  return { NODE_ENV: nodeEnv, PORT: parsedPort, DATABASE_URL: databaseUrl };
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

  // The current health API does not connect to PostgreSQL. Build a TLS URL
  // without credentials so the ECS task never needs the RDS master secret.
  // Catalog queries require a least-privilege application DB role and verified TLS.
  const url = new URL(`postgresql://${host}:5432/`);
  url.pathname = `/${encodeURIComponent(name)}`;
  url.searchParams.set('sslmode', 'require');
  return url.toString();
}
