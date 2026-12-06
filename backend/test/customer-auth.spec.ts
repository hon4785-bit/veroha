import 'reflect-metadata';
import { generateKeyPairSync, KeyObject, sign } from 'node:crypto';
import {
  Controller, ExecutionContext, Get, INestApplication, Req, ServiceUnavailableException,
  UnauthorizedException, UseGuards,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { SimpleFetcher } from 'aws-jwt-verify/https';
import request from 'supertest';
import { configureApp } from '../src/app.setup';
import { JsonLogger } from '../src/common/json-logger';
import { validateEnvironment } from '../src/config/environment';
import { CustomerAuthGuard, CustomerRequest } from '../src/customer-auth/customer-auth.guard';
import { CustomerAuthModule } from '../src/customer-auth/customer-auth.module';
import { CUSTOMER_VERIFIER, createCustomerVerifier, CustomerAuthService, CustomerVerifier } from '../src/customer-auth/customer-auth.service';

const pool = 'ap-south-1_TestPool';
const client = 'testclient123';
const issuer = `https://cognito-idp.ap-south-1.amazonaws.com/${pool}`;
const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherKeys = generateKeyPairSync('rsa', { modulusLength: 2048 });

function jwt(
  changes: Record<string, unknown> = {},
  headerChanges: Record<string, unknown> = {},
  key: KeyObject = keys.privateKey,
): string {
  const header = { alg: 'RS256', kid: 'test-key', typ: 'JWT', ...headerChanges };
  const payload = {
    iss: issuer, sub: 'synthetic-subject', token_use: 'access', client_id: client,
    exp: Math.floor(Date.now() / 1000) + 600, ...changes,
  };
  const parts = [header, payload].map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'));
  const message = parts.join('.');
  return `${message}.${sign('RSA-SHA256', Buffer.from(message), key).toString('base64url')}`;
}

describe('Cognito customer authentication foundation', () => {
  const verifier = createCustomerVerifier(pool, client);
  const jwks = { keys: [{ ...keys.publicKey.export({ format: 'jwk' }), kid: 'test-key', kty: 'RSA', use: 'sig', alg: 'RS256' }] };
  verifier.cacheJwks(jwks);
  const auth = new CustomerAuthService(verifier);

  it('accepts a signed access token and exposes only issuer and subject', async () => {
    await expect(auth.authenticate(`Bearer ${jwt()}`)).resolves.toEqual({ issuer, subject: 'synthetic-subject' });
  });

  it.each([
    ['wrong issuer', { iss: 'https://example.invalid/pool' }],
    ['alternate issuer', { iss: `https://issuer-cognito-idp.ap-south-1.amazonaws.com/${pool}` }],
    ['wrong client', { client_id: 'anotherclient' }],
    ['missing client', { client_id: undefined }],
    ['ID token', { token_use: 'id', aud: client }],
    ['missing token use', { token_use: undefined }],
    ['expired', { exp: Math.floor(Date.now() / 1000) - 1 }],
    ['missing expiry', { exp: undefined }],
    ['invalid expiry', { exp: 'later' }],
    ['future not-before', { nbf: Math.floor(Date.now() / 1000) + 600 }],
    ['missing subject', { sub: undefined }],
    ['empty subject', { sub: '' }],
  ])('rejects %s', async (_name, claims) => {
    await expect(auth.authenticate(`Bearer ${jwt(claims)}`)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects invalid signatures, algorithms, unknown keys and malformed bearer headers', async () => {
    const fetch = jest.spyOn(SimpleFetcher.prototype, 'fetch')
      .mockResolvedValue(new TextEncoder().encode(JSON.stringify(jwks)).buffer);
    const invalid = [
      `Bearer ${jwt({}, {}, otherKeys.privateKey)}`,
      `Bearer ${jwt({}, { alg: 'none' })}`,
      `Bearer ${jwt({}, { kid: 'unknown' })}`,
      '', 'Bearer a.b.c', 'Basic abc', `Bearer ${jwt()} extra`, `Bearer ${jwt()}\n`, `Bearer ${jwt()},Bearer ${jwt()}`,
      `Bearer ${'a'.repeat(8193)}.b.c`,
    ];
    for (const header of invalid) {
      await expect(auth.authenticate(header)).rejects.toBeInstanceOf(UnauthorizedException);
    }
    fetch.mockRestore();
  });

  it('fails closed without configuration and on JWKS failures', async () => {
    await expect(new CustomerAuthService(null).authenticate(`Bearer ${jwt()}`))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    const broken = createCustomerVerifier(pool, client);
    jest.spyOn(broken, 'verify').mockRejectedValue(new Error('unavailable'));
    await expect(new CustomerAuthService(broken).authenticate(`Bearer ${jwt()}`))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('guard attaches verified identity and rejects duplicate authorization headers', async () => {
    const guard = new CustomerAuthGuard(auth);
    const req = { rawHeaders: ['Authorization', `Bearer ${jwt()}`], headers: { authorization: `Bearer ${jwt()}` } };
    const context = { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req).toHaveProperty('customer', { issuer, subject: 'synthetic-subject' });
    req.rawHeaders.push('authorization', 'Bearer second');
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

@Controller('test-protected')
class TestProtectedController {
  @Get()
  @UseGuards(CustomerAuthGuard)
  get(@Req() req: CustomerRequest) {
    return req.customer;
  }
}

describe('customer guard HTTP integration', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true, ignoreEnvFile: true,
          load: [() => ({ COGNITO_USER_POOL_ID: pool, COGNITO_CLIENT_ID: client })],
        }),
        CustomerAuthModule,
      ],
      controllers: [TestProtectedController],
    }).compile();
    const verifier = moduleRef.get<CustomerVerifier>(CUSTOMER_VERIFIER);
    verifier.cacheJwks({ keys: [{ ...keys.publicKey.export({ format: 'jwk' }), kid: 'test-key', kty: 'RSA', use: 'sig', alg: 'RS256' }] });
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, new JsonLogger());
    await app.init();
  });
  afterAll(async () => app.close());

  it('uses the configured verifier and returns sanitized correlated failures', async () => {
    await request(app.getHttpServer()).get('/test-protected').set('Authorization', `Bearer ${jwt()}`)
      .expect(200).expect({ issuer, subject: 'synthetic-subject' });
    // Missing exp catches a factory accidentally constructing an uncustomized verifier.
    const token = jwt({ exp: undefined });
    const response = await request(app.getHttpServer()).get('/test-protected').set('Authorization', `Bearer ${token}`).expect(401);
    expect(response.body).toEqual({ error: {
      statusCode: 401, message: 'Request could not be processed', correlationId: response.headers['x-correlation-id'],
    } });
    expect(JSON.stringify(response.body)).not.toContain(token);
  });
});

describe('Cognito configuration', () => {
  const base = { NODE_ENV: 'test', DATABASE_URL: 'postgresql://localhost:5432/test' };
  it('allows both settings absent or both valid', () => {
    expect(validateEnvironment(base).COGNITO_USER_POOL_ID).toBeUndefined();
    expect(validateEnvironment({ ...base, COGNITO_USER_POOL_ID: pool, COGNITO_CLIENT_ID: client }))
      .toMatchObject({ COGNITO_USER_POOL_ID: pool, COGNITO_CLIENT_ID: client });
  });
  it.each([
    { COGNITO_USER_POOL_ID: pool },
    { COGNITO_CLIENT_ID: client },
    { COGNITO_USER_POOL_ID: 'not-a-pool', COGNITO_CLIENT_ID: client },
    { COGNITO_USER_POOL_ID: pool, COGNITO_CLIENT_ID: 'bad client' },
    { COGNITO_USER_POOL_ID: pool, COGNITO_CLIENT_ID: '' },
  ])('rejects partial or malformed configuration', (config) => {
    expect(() => validateEnvironment({ ...base, ...config })).toThrow('Invalid Cognito customer authentication configuration');
  });
});
