import { PrismaClient } from '@prisma/client';
import { cleanupExpiredCarts, parseCleanupArgs } from './cleanup';

async function main(): Promise<void> {
  const options = parseCleanupArgs(process.argv.slice(2));
  const url = process.env.CART_CLEANUP_DATABASE_URL;
  if (!url?.trim()) throw new Error('Explicit cleanup database URL is required');
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    const count = await cleanupExpiredCarts(prisma, options);
    console.log(JSON.stringify({ mode: options.execute ? 'deleted' : 'dry-run', count, batchSize: options.batchSize }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  // Database error messages can contain credentials or connection details.
  console.error('Cart cleanup failed; check arguments, connection and permissions.');
  process.exitCode = 1;
});
