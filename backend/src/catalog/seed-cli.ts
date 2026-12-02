import { PrismaClient } from '@prisma/client';
import { seedDatabaseUrl, seedSyntheticCatalog } from './seed';

async function main(): Promise<void> {
  const url = seedDatabaseUrl(process.env);
  const prisma = new PrismaClient({ datasourceUrl: url });
  try {
    await seedSyntheticCatalog(prisma);
    console.log('Synthetic catalog seed completed.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  // Connection errors can contain credentials.
  console.error('Synthetic catalog seed refused or failed; check environment, target and permissions.');
  process.exitCode = 1;
});
