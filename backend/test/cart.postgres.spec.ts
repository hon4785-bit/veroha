import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import { realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { CartModule } from '../src/cart/cart.module';
import { cleanupExpiredCarts } from '../src/cart/cleanup';
import { PrismaService } from '../src/prisma/prisma.service';
import { configureApp } from '../src/app.setup';
import { JsonLogger } from '../src/common/json-logger';
import request from 'supertest';

// Explicit opt-in; refuses anything other than a private, fresh local cluster.
const socketDir = process.env.CART_DISPOSABLE_SOCKET_DIR;
const integration = socketDir ? describe : describe.skip;

integration('cart PostgreSQL integration (disposable cluster only)', () => {
  let prisma: PrismaClient;
  let app: INestApplication;

  beforeAll(async () => {
    const realDir = realpathSync(socketDir!);
    if (!/^\/(?:private\/)?tmp\/veroha-cart-test\.[A-Za-z0-9]+$/.test(realDir)) {
      throw new Error('Refusing non-disposable socket directory');
    }
    const url = `postgresql://veroha_disposable@localhost:5432/postgres?host=${encodeURIComponent(realDir)}`;
    prisma = new PrismaClient({ datasourceUrl: url });
    const [{ setting: dataDir }] = await prisma.$queryRaw<{ setting: string }[]>`SELECT current_setting('data_directory') AS setting`;
    const [{ setting: addresses }] = await prisma.$queryRaw<{ setting: string }[]>`SELECT current_setting('listen_addresses') AS setting`;
    if (realpathSync(dataDir) !== `${realDir}/data` || addresses !== '') {
      throw new Error('Refusing PostgreSQL outside the isolated cluster');
    }
    if (await prisma.product.count() !== 0 || await prisma.cart.count() !== 0) {
      throw new Error('Refusing a nonempty database');
    }
    const moduleRef = await Test.createTestingModule({ imports: [CartModule] })
      .overrideProvider(PrismaService).useValue(prisma).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, new JsonLogger(), [], true);
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
    if (prisma) await prisma.$disconnect();
  });

  it('executes guest cart HTTP flows against migrated catalog and validates database constraints', async () => {
    const product = await prisma.product.create({
      data: {
        slug: 'synthetic-scent', sku: 'SYN-001', name: 'Synthetic', description: 'Test',
        shortDescription: 'Test', category: 'Test', pricePaise: 100, mrpPaise: 150,
        inventoryQuantity: 10, active: true,
      },
    });
    const owner = await request(app.getHttpServer()).post('/v1/cart').expect(201);
    const other = await request(app.getHttpServer()).post('/v1/cart').expect(201);
    const auth = `Bearer ${owner.body.token}`;
    const added = await request(app.getHttpServer()).put('/v1/cart/items/synthetic-scent')
      .set('Authorization', auth).send({ quantity: 2 }).expect(200);
    expect(added.body).toMatchObject({ subtotalPaise: 200, discountPaise: 0, allItemsAvailable: true });
    const isolated = await request(app.getHttpServer()).get('/v1/cart')
      .set('Authorization', `Bearer ${other.body.token}`).expect(200);
    expect(isolated.body.items).toHaveLength(0);
    await request(app.getHttpServer()).get('/v1/cart').set('Authorization', `Bearer ${'Z'.repeat(43)}`).expect(401);
    await prisma.product.update({ where: { id: product.id }, data: { pricePaise: 120, inventoryQuantity: 1 } });
    const stale = await request(app.getHttpServer()).get('/v1/cart').set('Authorization', auth).expect(200);
    expect(stale.body).toMatchObject({ subtotalPaise: 240, allItemsAvailable: false });
    expect(stale.body.items[0].availability).toBe('insufficient_stock');
    await request(app.getHttpServer()).put('/v1/cart/items/synthetic-scent')
      .set('Authorization', auth).send({ quantity: 2 }).expect(409);
    await prisma.product.update({ where: { id: product.id }, data: { active: false } });
    await request(app.getHttpServer()).put('/v1/cart/items/synthetic-scent')
      .set('Authorization', auth).send({ quantity: 1 }).expect(409);
    const cart = await prisma.cart.findFirstOrThrow({ where: { items: { some: { productId: product.id } } } });
    await expect(prisma.cartItem.update({
      where: { cartId_productId: { cartId: cart.id, productId: product.id } }, data: { quantity: 0 },
    })).rejects.toThrow();
    await expect(prisma.product.delete({ where: { id: product.id } })).rejects.toThrow();
    await request(app.getHttpServer()).delete('/v1/cart/items/synthetic-scent').set('Authorization', auth).expect(200);
    await request(app.getHttpServer()).delete('/v1/cart/items/synthetic-scent').set('Authorization', auth).expect(200);
  });

  it('serializes competing writes and enforces the 50-item limit', async () => {
    const owner = await request(app.getHttpServer()).post('/v1/cart').expect(201);
    const auth = `Bearer ${owner.body.token}`;
    await prisma.product.createMany({
      data: Array.from({ length: 51 }, (_, n) => ({
        slug: `concurrent-${n}`, sku: `CON-${n}`, name: 'Synthetic', description: 'Test',
        shortDescription: 'Test', category: 'Test', pricePaise: 200, mrpPaise: 200,
        inventoryQuantity: 99, active: true,
      })),
    });
    const products = await prisma.product.findMany({ where: { sku: { startsWith: 'CON-' } }, orderBy: { sku: 'asc' } });
    const { createHash } = await import('node:crypto');
    const cart = await prisma.cart.findUniqueOrThrow({ where: { tokenHash: createHash('sha256').update(owner.body.token).digest('hex') } });
    await prisma.cartItem.createMany({ data: products.slice(0, 49).map((p) => ({ cartId: cart.id, productId: p.id, quantity: 1 })) });
    const results = await Promise.all(products.slice(49).map((p) =>
      request(app.getHttpServer()).put(`/v1/cart/items/${p.slug}`).set('Authorization', auth).send({ quantity: 1 })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.cartItem.count({ where: { cartId: cart.id } })).toBe(50);
    const simultaneous = await Promise.all([2, 3, 4, 5].map((quantity) =>
      request(app.getHttpServer()).put(`/v1/cart/items/${products[0].slug}`)
        .set('Authorization', auth).send({ quantity })));
    expect(simultaneous.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const item = await prisma.cartItem.findUniqueOrThrow({ where: { cartId_productId: { cartId: cart.id, productId: products[0].id } } });
    expect([2, 3, 4, 5]).toContain(item.quantity);
    expect(await prisma.cartItem.count({ where: { cartId: cart.id, productId: products[0].id } })).toBe(1);
  });

  it('dry-runs, skips locked expired carts, cascades items and leaves live carts intact', async () => {
    const product = await prisma.product.findFirstOrThrow({ where: { sku: 'SYN-001' } });
    const expired = await Promise.all(['a', 'b'].map((char) => prisma.cart.create({
      data: {
        tokenHash: char.repeat(64), expiresAt: new Date(Date.now() - 60000),
        items: { create: { productId: product.id, quantity: 1 } },
      },
    })));
    expect(await cleanupExpiredCarts(prisma, { execute: false, batchSize: 1 })).toBe(1);
    expect(await prisma.cart.count({ where: { id: { in: expired.map((c) => c.id) } } })).toBe(2);
    let unlock!: () => void;
    let locked!: () => void;
    const ready = new Promise<void>((resolve) => { locked = resolve; });
    const release = new Promise<void>((resolve) => { unlock = resolve; });
    const holding = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "carts" WHERE "id" = ${expired[0].id}::uuid FOR UPDATE`;
      locked();
      await release;
    });
    await ready;
    try {
      expect(await cleanupExpiredCarts(prisma, { execute: true, batchSize: 1 })).toBe(1);
      expect(await prisma.cart.findUnique({ where: { id: expired[0].id } })).not.toBeNull();
      expect(await prisma.cart.findUnique({ where: { id: expired[1].id } })).toBeNull();
    } finally {
      unlock();
      await holding;
    }
    expect(await cleanupExpiredCarts(prisma, { execute: true, batchSize: 100 })).toBe(1);
    expect(await cleanupExpiredCarts(prisma, { execute: true, batchSize: 100 })).toBe(0);
    expect(await prisma.cartItem.count({ where: { cartId: { in: expired.map((c) => c.id) } } })).toBe(0);
    expect(await prisma.product.findUnique({ where: { id: product.id } })).not.toBeNull();
    expect(await prisma.cart.count()).toBe(3);
  });

  it('runs the operator CLI only with explicit connection and deletion confirmation', async () => {
    const expired = await prisma.cart.create({ data: { tokenHash: 'c'.repeat(64), expiresAt: new Date(Date.now() - 60000) } });
    const url = `postgresql://veroha_disposable@localhost:5432/postgres?host=${encodeURIComponent(realpathSync(socketDir!))}`;
    const run = (args: string[], databaseUrl?: string) => spawnSync(process.execPath, ['dist/cart/cleanup-cli.js', ...args], {
      cwd: process.cwd(), encoding: 'utf8',
      env: { ...process.env, CART_CLEANUP_DATABASE_URL: databaseUrl ?? '' },
    });
    expect(run([]).status).toBe(1);
    expect(run(['--execute'], url).status).toBe(1);
    const dry = run(['--batch-size=1'], url);
    expect(dry.status).toBe(0);
    expect(JSON.parse(dry.stdout)).toEqual({ mode: 'dry-run', count: 1, batchSize: 1 });
    expect(await prisma.cart.findUnique({ where: { id: expired.id } })).not.toBeNull();
    const executed = run(['--batch-size=1', '--execute', '--confirm-expired-cart-deletion'], url);
    expect(executed.status).toBe(0);
    expect(JSON.parse(executed.stdout)).toEqual({ mode: 'deleted', count: 1, batchSize: 1 });
    expect(await prisma.cart.findUnique({ where: { id: expired.id } })).toBeNull();
    expect(await prisma.cart.count()).toBe(3);
  });

  it('runs cleanup with a dedicated role while denying product and arbitrary cart writes', async () => {
    await prisma.$executeRaw`CREATE ROLE veroha_cleanup_test LOGIN`;
    await prisma.$executeRaw`GRANT USAGE ON SCHEMA public TO veroha_cleanup_test`;
    await prisma.$executeRaw`GRANT SELECT, DELETE ON carts TO veroha_cleanup_test`;
    await prisma.$executeRaw`GRANT UPDATE (expires_at) ON carts TO veroha_cleanup_test`;
    const url = `postgresql://veroha_cleanup_test@localhost:5432/postgres?host=${encodeURIComponent(realpathSync(socketDir!))}`;
    const restricted = new PrismaClient({ datasourceUrl: url });
    const expired = await prisma.cart.create({ data: { tokenHash: 'd'.repeat(64), expiresAt: new Date(Date.now() - 60000) } });
    try {
      expect(await cleanupExpiredCarts(restricted, { execute: true, batchSize: 1 })).toBe(1);
      expect(await prisma.cart.findUnique({ where: { id: expired.id } })).toBeNull();
      await expect(restricted.$executeRaw`DELETE FROM products`).rejects.toThrow();
      await expect(restricted.$executeRaw`UPDATE carts SET token_hash = ${'e'.repeat(64)}`).rejects.toThrow();
    } finally {
      await restricted.$disconnect();
    }
  });
});
