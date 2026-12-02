import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { realpathSync } from 'node:fs';
import request from 'supertest';
import { CatalogModule } from '../src/catalog/catalog.module';
import { seedSyntheticCatalog } from '../src/catalog/seed';
import { PrismaService } from '../src/prisma/prisma.service';
import { configureApp } from '../src/app.setup';
import { JsonLogger } from '../src/common/json-logger';

const socketDir = process.env.CATALOG_DISPOSABLE_SOCKET_DIR;
const integration = socketDir ? describe : describe.skip;

integration('catalog PostgreSQL integration (disposable cluster only)', () => {
  let prisma: PrismaClient;
  let app: INestApplication;

  beforeAll(async () => {
    const realDir = realpathSync(socketDir!);
    if (!/^\/(?:private\/)?tmp\/veroha-catalog-test\.[A-Za-z0-9]+$/.test(realDir)) {
      throw new Error('Refusing non-disposable socket directory');
    }
    const url = `postgresql://veroha_disposable@localhost:5432/postgres?host=${encodeURIComponent(realDir)}`;
    prisma = new PrismaClient({ datasourceUrl: url });
    const [{ setting: dataDir }] = await prisma.$queryRaw<{ setting: string }[]>`SELECT current_setting('data_directory') AS setting`;
    const [{ setting: addresses }] = await prisma.$queryRaw<{ setting: string }[]>`SELECT current_setting('listen_addresses') AS setting`;
    if (realpathSync(dataDir) !== `${realDir}/data` || addresses !== '' ||
        await prisma.product.count() !== 0 || await prisma.cart.count() !== 0) {
      throw new Error('Refusing nonempty or non-isolated cluster');
    }
    const moduleRef = await Test.createTestingModule({ imports: [CatalogModule] })
      .overrideProvider(PrismaService).useValue(prisma).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, new JsonLogger());
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (prisma) await prisma.$disconnect();
  });

  it('seeds inactive fixtures idempotently and serves only active records by slug or ID', async () => {
    await seedSyntheticCatalog(prisma);
    await seedSyntheticCatalog(prisma);
    expect(await prisma.product.count()).toBe(2);
    expect(await prisma.productImage.count()).toBe(2);
    const products = await prisma.product.findMany({ orderBy: { slug: 'asc' } });
    expect(products.every((product) => !product.active)).toBe(true);
    const [active, inactive] = products;
    await request(app.getHttpServer()).get(`/v1/products/${inactive.slug}`).expect(404);
    await request(app.getHttpServer()).get(`/v1/products/${inactive.id}`).expect(404);
    expect((await request(app.getHttpServer()).get('/v1/products').expect(200)).body.total).toBe(0);
    await prisma.product.update({ where: { id: active.id }, data: { active: true } });
    const bySlug = await request(app.getHttpServer()).get(`/v1/products/${active.slug}`).expect(200);
    const byId = await request(app.getHttpServer()).get(`/v1/products/${active.id}`).expect(200);
    expect(byId.body).toEqual(bySlug.body);
    expect(byId.body).not.toHaveProperty('id');
    expect(byId.body.images).toHaveLength(1);
    expect((await request(app.getHttpServer()).get('/v1/products').expect(200)).body.total).toBe(1);
    await seedSyntheticCatalog(prisma);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: active.id } })).active).toBe(true);
    await request(app.getHttpServer()).get('/v1/products/ffffffff-ffff-ffff-ffff-ffffffffffff').expect(404);
  });

  it('preserves active UUID-shaped slug precedence over a different product ID', async () => {
    const target = await prisma.product.findFirstOrThrow({ where: { active: true } });
    const collision = await prisma.product.create({
      data: {
        slug: target.id, sku: 'SYNTHETIC-COLLISION', name: 'Synthetic collision',
        description: 'Synthetic test data.', shortDescription: 'Synthetic test data.',
        category: 'Synthetic test', pricePaise: 100, mrpPaise: 100,
        inventoryQuantity: 0, active: true,
      },
    });
    const response = await request(app.getHttpServer()).get(`/v1/products/${target.id}`).expect(200);
    expect(response.body.slug).toBe(collision.slug);
  });
});
