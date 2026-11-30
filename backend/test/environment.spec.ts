import { validateEnvironment } from '../src/config/environment';

describe('environment validation', () => {
  const database = 'postgresql://test:test@localhost:5432/test';

  it('sets safe defaults and parses the port', () => {
    expect(validateEnvironment({ DATABASE_URL: database })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      DATABASE_URL: database,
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
});
