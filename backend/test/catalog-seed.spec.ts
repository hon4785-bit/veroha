import { PrismaClient } from '@prisma/client';
import { seedDatabaseUrl, seedSyntheticCatalog } from '../src/catalog/seed';

describe('synthetic catalog seed safety', () => {
  const local = 'postgresql://test:test@localhost:5432/disposable';

  it('requires an explicit development or test environment and local URL', () => {
    for (const NODE_ENV of [undefined, 'production', 'staging', 'Development']) {
      expect(() => seedDatabaseUrl({ NODE_ENV, SEED_DATABASE_URL: local })).toThrow();
    }
    for (const SEED_DATABASE_URL of [
      undefined, 'not-a-url', 'postgresql://example.com/db',
      'postgresql://localhost/db?host=remote.example', 'https://localhost/db',
    ]) {
      expect(() => seedDatabaseUrl({ NODE_ENV: 'test', SEED_DATABASE_URL })).toThrow();
    }
    expect(seedDatabaseUrl({ NODE_ENV: 'development', SEED_DATABASE_URL: local })).toBe(local);
    expect(seedDatabaseUrl({ NODE_ENV: 'test', SEED_DATABASE_URL: local })).toBe(local);
  });

  it('creates only inactive synthetic products and never updates existing records', async () => {
    const upsert = jest.fn().mockResolvedValue({});
    await seedSyntheticCatalog({ product: { upsert } } as unknown as PrismaClient);
    expect(upsert).toHaveBeenCalledTimes(2);
    for (const [args] of upsert.mock.calls) {
      expect(args.update).toEqual({});
      expect(args.create).toEqual(expect.objectContaining({
        active: false, name: expect.stringContaining('Synthetic'), inventoryQuantity: 0,
      }));
      expect(args.create.images.create.url).toMatch(/^https:\/\/example\.invalid\//);
    }
  });
});
