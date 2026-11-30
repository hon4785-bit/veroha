import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../src/app.setup';
import { CartModule } from '../src/cart/cart.module';
import { CartService } from '../src/cart/cart.service';
import { JsonLogger } from '../src/common/json-logger';
import { PrismaService } from '../src/prisma/prisma.service';

describe('cart CORS', () => {
  let app: INestApplication;
  const origin = 'https://store.example';
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [CartModule] })
      .overrideProvider(PrismaService).useValue({})
      .overrideProvider(CartService).useValue({ create: jest.fn().mockResolvedValue({ token: 'test' }), get: jest.fn().mockResolvedValue({ items: [] }) })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, new JsonLogger(), [origin], true);
    await app.init();
  });
  afterAll(async () => app.close());

  it.each([
    ['/v1/cart', 'GET'], ['/v1/cart', 'POST'],
    ['/v1/cart/items/test', 'PUT'], ['/v1/cart/items/test', 'DELETE'],
  ])('allows trusted %s %s preflight with only approved headers', async (path, method) => {
    const response = await request(app.getHttpServer()).options(path).set('Origin', origin)
      .set('Access-Control-Request-Method', method)
      .set('Access-Control-Request-Headers', 'authorization, content-type').expect(204);
    expect(response.headers['access-control-allow-origin']).toBe(origin);
    expect(response.headers['access-control-allow-headers']).toBe('Authorization, Content-Type');
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
    expect(response.headers.vary).toContain('Origin');
    expect(response.headers.vary).toContain('Access-Control-Request-Method');
    expect(response.headers.vary).toContain('Access-Control-Request-Headers');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('refuses untrusted origins, extra headers, wrong methods and unrelated paths', async () => {
    for (const [path, from, method, headers] of [
      ['/v1/cart', 'https://evil.example', 'POST', 'content-type'],
      ['/v1/cart', origin, 'PUT', 'content-type'],
      ['/v1/cart/items/test', origin, 'GET', 'authorization'],
      ['/v1/cart', origin, 'GET', 'x-extra'],
    ]) {
      const response = await request(app.getHttpServer()).options(path).set('Origin', from)
        .set('Access-Control-Request-Method', method).set('Access-Control-Request-Headers', headers).expect(403);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
      expect(response.headers.vary).toContain('Origin');
    }
    const unrelated = await request(app.getHttpServer()).options('/v1/products')
      .set('Origin', origin).set('Access-Control-Request-Method', 'POST');
    expect(unrelated.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('allows trusted actual responses, including errors, without allowing credentials', async () => {
    const success = await request(app.getHttpServer()).post('/v1/cart').set('Origin', origin).expect(201);
    const failure = await request(app.getHttpServer()).get('/v1/cart').set('Origin', origin).expect(401);
    for (const response of [success, failure]) {
      expect(response.headers['access-control-allow-origin']).toBe(origin);
      expect(response.headers['access-control-allow-credentials']).toBeUndefined();
      expect(response.headers.vary).toContain('Origin');
      expect(response.headers['cache-control']).toBe('no-store');
    }
    const untrusted = await request(app.getHttpServer()).post('/v1/cart').set('Origin', 'https://evil.example').expect(201);
    expect(untrusted.headers['access-control-allow-origin']).toBeUndefined();
  });
});
