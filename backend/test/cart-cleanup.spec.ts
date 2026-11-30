import { PrismaClient } from '@prisma/client';
import { cleanupExpiredCarts, parseCleanupArgs } from '../src/cart/cleanup';

describe('operator cart cleanup', () => {
  it('defaults to a bounded dry run and requires explicit confirmation to delete', () => {
    expect(parseCleanupArgs([])).toEqual({ execute: false, batchSize: 100 });
    expect(parseCleanupArgs(['--batch-size=1000', '--execute', '--confirm-expired-cart-deletion']))
      .toEqual({ execute: true, batchSize: 1000 });
    for (const args of [
      ['--execute'], ['--confirm-expired-cart-deletion'], ['--batch-size=0'],
      ['--batch-size=1001'], ['--batch-size=-1'], ['--batch-size=1.5'],
      ['--batch-size=01'], ['--batch-size=1', '--batch-size=2'],
      ['--execute', '--execute'], ['--other'],
    ]) expect(() => parseCleanupArgs(args)).toThrow();
  });

  it('uses a bounded expiry-only dry-run query with parameterized limit', async () => {
    const query = jest.fn().mockResolvedValue([{ count: 2 }]);
    const db = { $queryRaw: query } as unknown as PrismaClient;
    expect(await cleanupExpiredCarts(db, { execute: false, batchSize: 10 })).toBe(2);
    const [sql, value] = query.mock.calls[0];
    expect(sql.join('')).toContain('"expires_at" <= statement_timestamp()');
    expect(sql.join('')).not.toContain('DELETE');
    expect(value).toBe(10);
  });

  it('deletes only bounded expired rows under locks and skips concurrent locks', async () => {
    const query = jest.fn().mockResolvedValue([{ count: 1 }]);
    const db = { $queryRaw: query } as unknown as PrismaClient;
    expect(await cleanupExpiredCarts(db, { execute: true, batchSize: 1 })).toBe(1);
    const [sql, value] = query.mock.calls[0];
    expect(sql.join('')).toContain('FOR UPDATE SKIP LOCKED');
    expect(sql.join('')).toContain('DELETE FROM "carts"');
    expect(sql.join('').match(/"expires_at" <= statement_timestamp\(\)/g)).toHaveLength(2);
    expect(value).toBe(1);
    await expect(cleanupExpiredCarts(db, { execute: true, batchSize: 1001 })).rejects.toThrow();
    expect(query).toHaveBeenCalledTimes(1);
  });
});
