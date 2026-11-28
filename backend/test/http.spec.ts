import 'reflect-metadata';
import { Body, Controller, Get, INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import request from 'supertest';
import { configureApp } from '../src/app.setup';
import { JsonLogger } from '../src/common/json-logger';

class ExampleDto {
  @IsString()
  value!: string;
}

@Controller('test')
class TestController {
  @Post()
  validate(@Body() body: ExampleDto): ExampleDto {
    return body;
  }

  @Get('failure')
  failure(): never {
    throw new Error('sensitive diagnostic');
  }
}

describe('HTTP foundation', () => {
  let app: INestApplication;
  let logger: JsonLogger;

  beforeAll(async () => {
    process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
    process.env.NODE_ENV = 'test';
    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [TestController],
    }).compile();
    logger = new JsonLogger();
    jest.spyOn(logger, 'requestComplete').mockImplementation(() => undefined);
    jest.spyOn(logger, 'requestError').mockImplementation(() => undefined);
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, logger);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    delete process.env.DATABASE_URL;
  });

  it('returns liveness and generates a correlation ID rather than trusting a supplied one', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .set('X-Correlation-Id', 'untrusted')
      .expect(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-correlation-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(response.headers['x-correlation-id']).not.toBe('untrusted');
  });

  it('uses the same safe error contract and correlation ID for 404', async () => {
    const response = await request(app.getHttpServer()).get('/not-found').expect(404);
    expect(response.body).toEqual({
      error: {
        statusCode: 404,
        message: 'Request could not be processed',
        correlationId: response.headers['x-correlation-id'],
      },
    });
  });

  it('validates input and rejects unknown properties without reflecting their values', async () => {
    const response = await request(app.getHttpServer())
      .post('/test')
      .send({ value: 'valid', extra: 'sensitive' })
      .expect(400);
    expect(JSON.stringify(response.body)).not.toContain('sensitive');
    expect(response.body.error.correlationId).toBe(response.headers['x-correlation-id']);
    await request(app.getHttpServer()).post('/test').send({ value: 42 }).expect(400);
    await request(app.getHttpServer()).post('/test').send({ value: 'valid' }).expect(201);
  });

  it('does not disclose unexpected exceptions', async () => {
    const response = await request(app.getHttpServer()).get('/test/failure').expect(500);
    expect(response.body.error.message).toBe('Internal server error');
    expect(JSON.stringify(response.body)).not.toContain('sensitive');
    expect(response.body.error.correlationId).toBe(response.headers['x-correlation-id']);
  });

  it('handles malformed JSON using the safe error contract', async () => {
    const response = await request(app.getHttpServer())
      .post('/test')
      .set('Content-Type', 'application/json')
      .send('{"broken":')
      .expect(400);
    expect(response.body.error.correlationId).toBe(response.headers['x-correlation-id']);
  });
});
