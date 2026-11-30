import { PrismaClient } from '@prisma/client';

export interface CleanupOptions {
  execute: boolean;
  batchSize: number;
}

export function parseCleanupArgs(args: string[]): CleanupOptions {
  let execute = false;
  let confirmed = false;
  let batchSize = 100;
  let batchSeen = false;
  for (const arg of args) {
    if (arg === '--execute' && !execute) execute = true;
    else if (arg === '--confirm-expired-cart-deletion' && !confirmed) confirmed = true;
    else if (/^--batch-size=[1-9][0-9]{0,3}$/.test(arg) && !batchSeen) {
      batchSeen = true;
      batchSize = Number(arg.slice('--batch-size='.length));
      if (batchSize > 1000) throw new Error('Invalid batch size');
    } else throw new Error('Invalid cleanup arguments');
  }
  if (execute !== confirmed) throw new Error('Deletion requires both confirmation flags');
  return { execute, batchSize };
}

export async function cleanupExpiredCarts(
  prisma: Pick<PrismaClient, '$queryRaw'>,
  options: CleanupOptions,
): Promise<number> {
  if (!Number.isInteger(options.batchSize) || options.batchSize < 1 || options.batchSize > 1000) {
    throw new Error('Invalid batch size');
  }
  if (options.execute) {
    const result = await prisma.$queryRaw<{ count: number }[]>`
      WITH candidates AS (
        SELECT "id" FROM "carts"
        WHERE "expires_at" <= statement_timestamp()
        ORDER BY "expires_at", "id"
        LIMIT ${options.batchSize}
        FOR UPDATE SKIP LOCKED
      ), deleted AS (
        DELETE FROM "carts" AS c
        USING candidates
        WHERE c."id" = candidates."id" AND c."expires_at" <= statement_timestamp()
        RETURNING c."id"
      )
      SELECT count(*)::int AS "count" FROM deleted
    `;
    return result[0].count;
  }
  const result = await prisma.$queryRaw<{ count: number }[]>`
    SELECT count(*)::int AS "count" FROM (
      SELECT "id" FROM "carts" WHERE "expires_at" <= statement_timestamp()
      ORDER BY "expires_at", "id" LIMIT ${options.batchSize}
    ) AS candidates
  `;
  return result[0].count;
}
