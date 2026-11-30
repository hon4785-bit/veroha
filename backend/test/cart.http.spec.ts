import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../src/app.setup';
import { CartModule } from '../src/cart/cart.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { JsonLogger } from '../src/common/json-logger';

describe('Guest cart HTTP contract', () => {
  let app: INestApplication;
  const token = 'A'.repeat(43);
  const tx = {
    $queryRaw: jest.fn(),
    cartItem: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
  };
  const prisma = {
    cart: { create: jest.fn() },
    $transaction: jest.fn((fn: (value: typeof tx) => unknown) => fn(tx)),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [CartModule] })
      .overrideProvider(PrismaService).useValue(prisma).compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, new JsonLogger(), [], true);
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    tx.$queryRaw.mockImplementation((strings: TemplateStringsArray) =>
      Promise.resolve(strings.join('').includes('"carts"')
        ? [{ id: 'cart-id' }] : [{ id: 'product-id', active: true, inventory_quantity: 5 }]));
    tx.cartItem.findUnique.mockResolvedValue(null);
    tx.cartItem.count.mockResolvedValue(0);
    tx.cartItem.findMany.mockResolvedValue([]);
    tx.cartItem.upsert.mockResolvedValue({});
    tx.cartItem.deleteMany.mockResolvedValue({ count: 0 });
    prisma.cart.create.mockResolvedValue({});
  });
  afterAll(async () => app.close());

  it('creates an uncached cart with a bearer token without enabling CORS', async () => {
    const response = await request(app.getHttpServer()).post('/v1/cart').set('Origin', 'https://store.example').expect(201);
    expect(response.body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(response.body.expiresAt).toEqual(expect.any(String));
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
    const preflight = await request(app.getHttpServer()).options('/v1/cart')
      .set('Origin', 'https://store.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type').expect(403);
    expect(preflight.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('requires a bearer token and rejects unknown or expired tokens without leaking it', async () => {
    for (const header of ['', 'Bearer short', `Basic ${token}`, `Bearer ${token} extra`]) {
      const response = await request(app.getHttpServer()).get('/v1/cart').set('Authorization', header).expect(401);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(JSON.stringify(response.body)).not.toContain(token);
      expect(response.body.error.correlationId).toBeDefined();
    }
    tx.$queryRaw.mockResolvedValueOnce([]);
    await request(app.getHttpServer()).get('/v1/cart').set('Authorization', `Bearer ${token}`).expect(401);
  });

  it('reads, sets and removes items with a bearer and rejects client prices and invalid inputs', async () => {
    const auth = `Bearer ${token}`;
    const get = await request(app.getHttpServer()).get('/v1/cart').set('Authorization', auth).expect(200);
    expect(get.body).toEqual({ items: [], subtotalPaise: 0, discountPaise: 0, merchandiseTotalPaise: 0, allItemsAvailable: true });
    await request(app.getHttpServer()).put('/v1/cart/items/scent').set('Authorization', auth).send({ quantity: 2 }).expect(200);
    await request(app.getHttpServer()).delete('/v1/cart/items/scent').set('Authorization', auth).expect(200);
    for (const body of [{ quantity: 0 }, { quantity: 100 }, { quantity: '2' }, { quantity: 1.5 }, {}, { quantity: 1, pricePaise: 1 }]) {
      await request(app.getHttpServer()).put('/v1/cart/items/scent').set('Authorization', auth).send(body).expect(400);
    }
    await request(app.getHttpServer()).put('/v1/cart/items/Bad').set('Authorization', auth).send({ quantity: 1 }).expect(400);
  });

  it('rejects unknown owners before mutations and reports product conflicts safely', async () => {
    const auth = `Bearer ${token}`;
    tx.$queryRaw.mockResolvedValueOnce([]);
    await request(app.getHttpServer()).delete('/v1/cart/items/scent').set('Authorization', auth).expect(401);
    expect(tx.cartItem.deleteMany).not.toHaveBeenCalled();
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'cart-id' }]).mockResolvedValueOnce([{ id: 'cart-id' }]).mockResolvedValueOnce([]);
    await request(app.getHttpServer()).put('/v1/cart/items/scent').set('Authorization', auth).send({ quantity: 1 }).expect(404);
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'cart-id' }]).mockResolvedValueOnce([{ id: 'cart-id' }])
      .mockResolvedValueOnce([{ id: 'product-id', active: true, inventory_quantity: 0 }]);
    const conflict = await request(app.getHttpServer()).put('/v1/cart/items/scent').set('Authorization', auth).send({ quantity: 1 }).expect(409);
    expect(conflict.headers['cache-control']).toBe('no-store');
    expect(conflict.body.error).toEqual({ statusCode: 409, message: 'Request could not be processed', correlationId: expect.any(String) });
    expect(tx.cartItem.upsert).not.toHaveBeenCalled();
  });
});
