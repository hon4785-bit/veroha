import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../src/app.setup';
import { CartModule } from '../src/cart/cart.module';
import { CartService } from '../src/cart/cart.service';
import { CatalogModule } from '../src/catalog/catalog.module';
import { CatalogService } from '../src/catalog/catalog.service';
import { JsonLogger } from '../src/common/json-logger';
import { PrismaService } from '../src/prisma/prisma.service';

describe('guest cart disabled-by-default gate', () => {
  let app: INestApplication;
  const cart = { create: jest.fn(), get: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() };
  const origin = 'https://store.example';
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [CartModule, CatalogModule] })
      .overrideProvider(PrismaService).useValue({})
      .overrideProvider(CartService).useValue(cart)
      .overrideProvider(CatalogService).useValue({ list: jest.fn().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 }) })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    // Even an allowlisted origin does not enable the cart.
    configureApp(app, new JsonLogger(), [origin]);
    await app.init();
  });
  afterAll(async () => app.close());

  it('blocks create, read, mutations, all preflights and case variants before the service', async () => {
    const token = 'A'.repeat(43);
    const calls = [
      () => request(app.getHttpServer()).post('/v1/cart').send({}),
      () => request(app.getHttpServer()).post('/v1/cart').set('Content-Type', 'application/json').send('{"broken":'),
      () => request(app.getHttpServer()).get('/v1/cart').set('Authorization', `Bearer ${token}`),
      () => request(app.getHttpServer()).put('/v1/cart/items/test').set('Authorization', `Bearer ${token}`).send({ quantity: 1 }),
      () => request(app.getHttpServer()).delete('/v1/cart/items/test').set('Authorization', `Bearer ${token}`),
      () => request(app.getHttpServer()).options('/v1/cart').set('Access-Control-Request-Method', 'POST'),
      () => request(app.getHttpServer()).options('/v1/cart/items/test').set('Access-Control-Request-Method', 'PUT'),
      () => request(app.getHttpServer()).post('/V1/CART/').send({}),
      () => request(app.getHttpServer()).delete('/V1/Cart/Items/test'),
      () => request(app.getHttpServer()).get('/v1/cart/unexpected'),
    ];
    for (const call of calls) {
      const response = await call().set('Origin', origin).expect(503);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
      expect(response.headers['access-control-allow-credentials']).toBeUndefined();
      expect(response.body).toEqual({ error: {
        statusCode: 503, message: 'Internal server error', correlationId: response.headers['x-correlation-id'],
      } });
      expect(JSON.stringify(response.body)).not.toContain(token);
    }
    expect(cart.create).not.toHaveBeenCalled();
    expect(cart.get).not.toHaveBeenCalled();
    expect(cart.setItem).not.toHaveBeenCalled();
    expect(cart.removeItem).not.toHaveBeenCalled();
    const head = await request(app.getHttpServer()).head('/v1/cart').set('Origin', origin).expect(503);
    expect(head.headers['cache-control']).toBe('no-store');
    expect(head.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not alter public catalog behavior', async () => {
    const response = await request(app.getHttpServer()).get('/v1/products').set('Origin', origin).expect(200);
    expect(response.headers['access-control-allow-origin']).toBe('*');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.items).toEqual([]);
  });
});
