jest.mock('node:child_process', () => ({ spawnSync: jest.fn() }));

import { spawnSync } from 'node:child_process';

// The migration entry point is plain CommonJS so it needs no application build.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { validDatabaseUrl, main } = require('../migration-runner.cjs') as {
  validDatabaseUrl: (value: unknown, host?: unknown, database?: unknown) => boolean;
  main: () => number;
};

describe('migration URL policy', () => {
  const valid = 'postgresql://localhost/test?sslmode=require&sslaccept=strict';

  it('accepts a PostgreSQL URL only with strict TLS', () => {
    expect(validDatabaseUrl(valid, 'localhost', 'test')).toBe(true);
    expect(validDatabaseUrl('postgres://localhost/test?sslmode=require&sslaccept=strict', 'localhost', 'test')).toBe(true);
    expect(validDatabaseUrl('postgresql://localhost/my%20db?sslmode=require&sslaccept=strict', 'localhost', 'my db')).toBe(true);
  });

  describe('migration runner', () => {
    const originalUrl = process.env.DATABASE_URL;
    const originalHost = process.env.MIGRATION_TARGET_HOST;
    const originalDatabase = process.env.MIGRATION_TARGET_DATABASE;
    const spawn = jest.mocked(spawnSync);
    let error: jest.SpyInstance;

    beforeEach(() => {
      spawn.mockReset();
      error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      process.env.MIGRATION_TARGET_HOST = 'localhost';
      process.env.MIGRATION_TARGET_DATABASE = 'test';
    });

    afterEach(() => {
      if (originalUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = originalUrl;
      if (originalHost === undefined) delete process.env.MIGRATION_TARGET_HOST;
      else process.env.MIGRATION_TARGET_HOST = originalHost;
      if (originalDatabase === undefined) delete process.env.MIGRATION_TARGET_DATABASE;
      else process.env.MIGRATION_TARGET_DATABASE = originalDatabase;
      error.mockRestore();
    });

    it.each([
      ['different-host', 'test'],
      ['localhost', 'different-database'],
      ['', 'test'],
      ['localhost', ''],
    ])('refuses mismatched or empty target %# without exposing values', (host, database) => {
      process.env.DATABASE_URL = valid;
      process.env.MIGRATION_TARGET_HOST = host;
      process.env.MIGRATION_TARGET_DATABASE = database;
      expect(main()).toBe(1);
      expect(spawn).not.toHaveBeenCalled();
      const message = error.mock.calls.flat().join(' ');
      expect(message).not.toContain(valid);
      expect(message).not.toContain('different-host');
      expect(message).not.toContain('different-database');
    });

    it('fails closed without spawning or printing an invalid URL', () => {
      process.env.DATABASE_URL = 'invalid-sensitive-value';
      expect(main()).toBe(1);
      expect(spawn).not.toHaveBeenCalled();
      expect(error.mock.calls.flat().join(' ')).not.toContain('invalid-sensitive-value');
    });

    it('invokes only migrate deploy and propagates its exit status', () => {
      process.env.DATABASE_URL = 'postgresql://localhost/test?sslmode=require&sslaccept=strict';
      spawn.mockReturnValue({ status: 2, signal: null } as never);
      expect(main()).toBe(2);
      expect(spawn).toHaveBeenCalledWith(
        process.execPath,
        [expect.stringMatching(/node_modules\/prisma\/build\/index\.js$/),
          'migrate', 'deploy', '--schema', expect.stringMatching(/prisma\/schema\.prisma$/)],
        { stdio: 'inherit' },
      );
    });

    it('fails if the child cannot complete', () => {
      process.env.DATABASE_URL = 'postgresql://localhost/test?sslmode=require&sslaccept=strict';
      spawn.mockReturnValue({ status: null, signal: 'SIGTERM' } as never);
      expect(main()).toBe(1);
    });
  });

  it.each([
    undefined, '', 'not a URL', 'https://localhost/test?sslmode=require&sslaccept=strict',
    'postgresql://localhost/?sslmode=require&sslaccept=strict',
    'postgresql://localhost/test', 'postgresql://localhost/test?sslmode=verify-full&sslaccept=strict',
    'postgresql://localhost/test?sslmode=require&sslaccept=accept_invalid_certs',
    `${valid}&sslmode=prefer`, `${valid}&sslaccept=strict`,
    `${valid}&host=other`, `${valid}&sslcert=other`, `${valid}&sslrootcert=other`,
  ])('rejects unsafe or invalid URL %#', (url) => {
    expect(validDatabaseUrl(url, 'localhost', 'test')).toBe(false);
  });

  it.each([
    [undefined, 'test'], ['localhost', undefined], ['', 'test'], ['localhost', ''],
    ['other', 'test'], ['localhost', 'other'], ['LOCALHOST', 'test'], ['localhost ', 'test'],
    ['localhost:5432', 'test'], ['localhost', 'test/other'],
  ])('requires exact explicit target %#', (host, database) => {
    expect(validDatabaseUrl(valid, host, database)).toBe(false);
  });

  it.each([
    'postgresql://localhost/test/other?sslmode=require&sslaccept=strict',
    'postgresql://localhost/test%2Fother?sslmode=require&sslaccept=strict',
    'postgresql://localhost/%ZZ?sslmode=require&sslaccept=strict',
  ])('rejects ambiguous database paths', (url) => {
    expect(validDatabaseUrl(url, 'localhost', 'test/other')).toBe(false);
  });
});
