import { PrismaClient } from '@prisma/client';

// Separate URL and strict environment gate reduce the risk of accidental seeding.
export function seedDatabaseUrl(env: NodeJS.ProcessEnv): string {
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'test') {
    throw new Error('Seed requires NODE_ENV=development or test');
  }
  const raw = env.SEED_DATABASE_URL;
  if (!raw) throw new Error('Explicit seed database URL required');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Invalid seed database URL');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.searchParams.has('host')) {
    throw new Error('Seed requires a local PostgreSQL connection');
  }
  return raw;
}

export async function seedSyntheticCatalog(prisma: PrismaClient): Promise<void> {
  for (const n of [1, 2]) {
    const slug = `synthetic-test-product-${n}`;
    await prisma.product.upsert({
      where: { slug },
      update: {},
      create: {
        slug,
        sku: `SYNTHETIC-TEST-${n}`,
        name: `Synthetic test product ${n}`,
        description: 'Synthetic test data; not a real product.',
        shortDescription: 'Synthetic test data.',
        category: 'Synthetic test',
        pricePaise: 100,
        mrpPaise: 100,
        inventoryQuantity: 0,
        active: false,
        images: {
          create: {
            position: 0,
            url: `https://example.invalid/synthetic-test-${n}.png`,
            alt: `Synthetic test image ${n}`,
          },
        },
      },
    });
  }
}
