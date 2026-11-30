import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../src/app.setup';
import { CartModule } from '../src/cart/cart.module';
import { CartService } from '../src/cart/cart.service';
import { JsonLogger } from '../src/common/json-logger';
import { Environment, validateEnvironment } from '../src/config/environment';
import { PrismaService } from '../src/prisma/prisma.service';

describe('validated cart gate wiring', () => {
  const saved = { ...process.env };
  let app: INestApplication | undefined;

  afterEach(async () => {
    if (app) await app.close();
    app = undefined;
    process.env = { ...saved };
  });

  it.each([['false', 503], ['true', 201]])('uses validated ENABLE_GUEST_CART=%s', async (flag, expectedStatus) => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_GUEST_CART = flag as string;
    process.env.CART_CORS_ORIGINS = '';
    const configModule = await ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate: validateEnvironment });
    const moduleRef = await Test.createTestingModule({ imports: [configModule, CartModule] })
      .overrideProvider(PrismaService).useValue({})
      .overrideProvider(CartService).useValue({ create: jest.fn().mockResolvedValue({ token: 'test' }) })
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    const config = app.get(ConfigService<Environment, true>);
    configureApp(app, new JsonLogger(), config.get('CART_CORS_ORIGINS', { infer: true }), config.get('ENABLE_GUEST_CART', { infer: true }));
    await app.init();
    expect(config.get('ENABLE_GUEST_CART', { infer: true })).toBe(flag === 'true');
    await request(app.getHttpServer()).post('/v1/cart').expect(expectedStatus as number);
  });
});
