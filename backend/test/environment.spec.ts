import { validateEnvironment } from '../src/config/environment';

describe('environment validation', () => {
  const database = 'postgresql://test:test@localhost:5432/test';
  const productionDatabase = `${database}?sslmode=require&sslaccept=strict`;

  it('sets safe defaults and parses the port', () => {
    expect(validateEnvironment({ DATABASE_URL: database })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      DATABASE_URL: database,
      CART_CORS_ORIGINS: [],
      ENABLE_GUEST_CART: false,
    });
    expect(validateEnvironment({ DATABASE_URL: database, NODE_ENV: 'test', PORT: '8080' }).PORT).toBe(8080);
  });

  it('builds a TLS PostgreSQL URL from non-secret ECS fields without credentials', () => {
    const environment = validateEnvironment({
      DATABASE_HOST: 'veroha-dev-postgres.example.ap-south-1.rds.amazonaws.com',
      DATABASE_NAME: 'veroha_dev',
    });
    const url = new URL(environment.DATABASE_URL);

    expect(url.protocol).toBe('postgresql:');
    expect(url.hostname).toBe('veroha-dev-postgres.example.ap-south-1.rds.amazonaws.com');
    expect(url.pathname).toBe('/veroha_dev');
    expect(url.username).toBe('');
    expect(url.password).toBe('');
    expect(url.searchParams.get('sslmode')).toBe('require');
  });

  it('builds production PostgreSQL URLs with Prisma strict TLS settings', () => {
    const environment = validateEnvironment({
      NODE_ENV: 'production',
      DATABASE_HOST: 'veroha-dev-postgres.example.ap-south-1.rds.amazonaws.com',
      DATABASE_NAME: 'veroha_dev',
    });
    const url = new URL(environment.DATABASE_URL);

    expect(url.searchParams.getAll('sslmode')).toEqual(['require']);
    expect(url.searchParams.getAll('sslaccept')).toEqual(['strict']);
    expect(url.username).toBe('');
    expect(url.password).toBe('');
  });

  it('requires Prisma strict TLS settings for production database URLs', () => {
    expect(validateEnvironment({ DATABASE_URL: productionDatabase, NODE_ENV: 'production' }).DATABASE_URL)
      .toBe(productionDatabase);
    for (const url of [
      database,
      `${database}?sslmode=require`,
      `${productionDatabase}&sslmode=require`,
      `${database}?sslmode=verify-full&sslaccept=strict`,
      `${database}?sslmode=require&sslaccept=accept_invalid_certs`,
      `${productionDatabase}&sslaccept=accept_invalid_certs`,
      `${productionDatabase}&sslrootcert=/tmp/untrusted.pem`,
      `${productionDatabase}&sslcert=/tmp/untrusted.pem`,
      `${productionDatabase}&host=/tmp`,
    ]) {
      expect(() => validateEnvironment({ DATABASE_URL: url, NODE_ENV: 'production' }))
        .toThrow(/Production DATABASE_URL must (use sslmode=require&sslaccept=strict|not include unsupported sslrootcert|use the URL hostname and system CA trust)/);
    }
  });

  it('rejects incomplete database settings without disclosing secret values', () => {
    expect(() =>
      validateEnvironment({
        DATABASE_HOST: 'veroha-dev-postgres.example',
      }),
    ).toThrow('DATABASE_URL or complete database connection settings are required');
  });

  it.each(['0', '65536', '-1', '1.2', '3e3', '', ' 3000'])('rejects invalid port %s', (port) => {
    expect(() => validateEnvironment({ DATABASE_URL: database, PORT: port })).toThrow('PORT');
  });

  it.each([undefined, '', 'not-a-url', 'https://example.com/db', 'postgresql://localhost', 'postgresql://localhost/'])(
    'rejects an invalid database URL without echoing it',
    (url) => {
      expect(() => validateEnvironment({ DATABASE_URL: url })).toThrow('DATABASE_URL');
    },
  );

  it('does not disclose an invalid connection string', () => {
    expect(() => validateEnvironment({ DATABASE_URL: 'secret-credential' }))
      .toThrow('DATABASE_URL must be a PostgreSQL connection URL with a database name');
  });

  it('rejects an unknown environment', () => {
    expect(() => validateEnvironment({ DATABASE_URL: database, NODE_ENV: 'staging' })).toThrow('NODE_ENV');
  });

  it('accepts explicit canonical trusted origins and local HTTP only outside production', () => {
    expect(validateEnvironment({
      DATABASE_URL: database, CART_CORS_ORIGINS: 'https://store.example, http://localhost:3000,https://store.example',
    }).CART_CORS_ORIGINS).toEqual(['https://store.example', 'http://localhost:3000']);
    expect(validateEnvironment({ DATABASE_URL: productionDatabase, NODE_ENV: 'production', CART_CORS_ORIGINS: 'https://store.example' }).CART_CORS_ORIGINS)
      .toEqual(['https://store.example']);
  });

  it.each(['*', 'null', 'https://*.example.com', 'https://user:pass@store.example',
    'https://store.example/', 'https://store.example/path', 'https://store.example?x=1',
    'http://store.example', 'https://store.example,', 'https://STORE.example'])('rejects unsafe origin %s', (origin) => {
    expect(() => validateEnvironment({ DATABASE_URL: database, CART_CORS_ORIGINS: origin })).toThrow('CART_CORS_ORIGINS');
  });

  it('rejects localhost HTTP in production', () => {
    expect(() => validateEnvironment({ DATABASE_URL: productionDatabase, NODE_ENV: 'production', CART_CORS_ORIGINS: 'http://localhost:3000' })).toThrow('CART_CORS_ORIGINS');
  });

  it('only enables guest carts when explicitly set to true in a non-production environment', () => {
    expect(validateEnvironment({ DATABASE_URL: database, ENABLE_GUEST_CART: 'false' }).ENABLE_GUEST_CART).toBe(false);
    expect(validateEnvironment({ DATABASE_URL: database, ENABLE_GUEST_CART: 'true', NODE_ENV: 'test' }).ENABLE_GUEST_CART).toBe(true);
    expect(validateEnvironment({ DATABASE_URL: database, ENABLE_GUEST_CART: 'true', NODE_ENV: 'development' }).ENABLE_GUEST_CART).toBe(true);
    expect(validateEnvironment({ DATABASE_URL: productionDatabase, ENABLE_GUEST_CART: 'false', NODE_ENV: 'production' }).ENABLE_GUEST_CART).toBe(false);
    expect(() => validateEnvironment({ DATABASE_URL: productionDatabase, ENABLE_GUEST_CART: 'true', NODE_ENV: 'production' })).toThrow('ENABLE_GUEST_CART');
  });

  it.each(['', 'TRUE', 'False', '1', '0', 'yes', ' true ', true, false, null])('rejects invalid ENABLE_GUEST_CART value %p', (value) => {
    expect(() => validateEnvironment({ DATABASE_URL: database, ENABLE_GUEST_CART: value })).toThrow('ENABLE_GUEST_CART');
  });
});
