import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { configureApp } from '../src/app.setup';
import { CatalogModule } from '../src/catalog/catalog.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { JsonLogger } from '../src/common/json-logger';

const productRow = {
  id: 'internal-id',
  slug: 'amber-veil',
  name: 'Amber Veil',
  description: 'A considered composition.',
  sku: 'AV-001',
  shortDescription: 'A composition.',
  category: 'Floral',
  pricePaise: 125000,
  mrpPaise: 150000,
  fragranceDetails: null,
  topNotes: ['Top'],
  heartNotes: [],
  baseNotes: ['Base'],
  inventoryQuantity: 0,
  active: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-02-01T12:34:56.789Z'),
  images: [{ url: 'https://cdn.example/amber.jpg', alt: 'Amber bottle', position: 0 }],
};

describe('Catalog HTTP contract', () => {
  let app: INestApplication;
  const prismaMock = {
    product: {
      findMany: jest.fn(),
      count: jest.fn(),
      findFirst: jest.fn(),
    },
    $transaction: jest.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [CatalogModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();
    app = moduleRef.createNestApplication({ logger: false });
    configureApp(app, new JsonLogger());
    await app.init();
  });

  beforeEach(() => {
    prismaMock.product.findMany.mockReset().mockResolvedValue([productRow]);
    prismaMock.product.count.mockReset().mockResolvedValue(1);
    prismaMock.product.findFirst.mockReset().mockResolvedValue(productRow);
    prismaMock.$transaction.mockClear();
  });

  afterAll(async () => app.close());

  it('serves the versioned list contract with defaults and public-only serialization', async () => {
    const response = await request(app.getHttpServer())
      .get('/v1/products')
      .set('Origin', 'https://store.example')
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBe('*');
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({
      items: [{
        slug: 'amber-veil',
        name: 'Amber Veil',
        description: 'A considered composition.',
        sku: 'AV-001',
        shortDescription: 'A composition.',
        category: 'Floral',
        pricePaise: 125000,
        mrpPaise: 150000,
        fragranceDetails: null,
        topNotes: ['Top'],
        heartNotes: [],
        baseNotes: ['Base'],
        inventoryQuantity: 0,
        inStock: false,
        discountPaise: 25000,
        discountPercent: 16,
        updatedAt: '2026-02-01T12:34:56.789Z',
        images: [{ url: 'https://cdn.example/amber.jpg', alt: 'Amber bottle' }],
      }],
      page: 1,
      pageSize: 20,
      total: 1,
    });
    expect(JSON.stringify(response.body)).not.toContain('internal-id');
    expect(prismaMock.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { active: true },
      skip: 0,
      take: 20,
    }));
  });

  it('validates every supported query parameter and rejects unknown parameters', async () => {
    const invalidQueries = [
      'search=' + 'x'.repeat(121),
      'category=' + 'x'.repeat(101),
      'sort=lowest',
      'page=0',
      'page=1000001',
      'page=1.5',
      'page=1e2',
      'pageSize=0',
      'pageSize=101',
      'pageSize=2&extra=unexpected',
    ];
    for (const query of invalidQueries) {
      await request(app.getHttpServer()).get(`/v1/products?${query}`).expect(400);
    }
  });

  it('applies case-insensitive search/category, selected sort and requested pagination', async () => {
    await request(app.getHttpServer())
      .get('/v1/products?search=Amber&category=FLORAL&sort=price-desc&page=3&pageSize=7')
      .expect(200);
    expect(prismaMock.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        active: true,
        name: { contains: 'Amber', mode: 'insensitive' },
        category: { equals: 'FLORAL', mode: 'insensitive' },
      },
      orderBy: [{ pricePaise: 'desc' }, { id: 'asc' }],
      skip: 14,
      take: 7,
    }));
  });

  it('serves an active detail and returns 404 for inactive or missing products', async () => {
    const found = await request(app.getHttpServer()).get('/v1/products/amber-veil').expect(200);
    expect(found.body).toEqual({
      slug: 'amber-veil',
      name: 'Amber Veil',
      description: 'A considered composition.',
      sku: 'AV-001',
      shortDescription: 'A composition.',
      category: 'Floral',
      pricePaise: 125000,
      mrpPaise: 150000,
      fragranceDetails: null,
      topNotes: ['Top'],
      heartNotes: [],
      baseNotes: ['Base'],
      inventoryQuantity: 0,
      inStock: false,
      discountPaise: 25000,
      discountPercent: 16,
      updatedAt: '2026-02-01T12:34:56.789Z',
      images: [{ url: 'https://cdn.example/amber.jpg', alt: 'Amber bottle' }],
    });
    expect(prismaMock.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { slug: 'amber-veil', active: true },
    }));

    prismaMock.product.findFirst.mockResolvedValueOnce(null);
    const missing = await request(app.getHttpServer())
      .get('/v1/products/inactive-product')
      .set('Origin', 'https://store.example')
      .expect(404);
    expect(missing.headers['access-control-allow-origin']).toBe('*');
    await request(app.getHttpServer()).get('/v1/products/../private').expect(404);
    await request(app.getHttpServer()).get('/v1/products/Uppercase').expect(400);
    await request(app.getHttpServer()).get('/v1/products/%2e%2e').expect(400);
    await request(app.getHttpServer()).get('/v1/products/valid%0A').expect(400);
  });

  it('serves the same public detail by UUID and hides missing or inactive IDs', async () => {
    const id = '123e4567-e89b-12d3-a456-426614174000';
    const slug = await request(app.getHttpServer()).get('/v1/products/amber-veil').expect(200);
    prismaMock.product.findFirst.mockReset().mockResolvedValueOnce(null).mockResolvedValueOnce(productRow);
    const byId = await request(app.getHttpServer()).get(`/v1/products/${id}`).expect(200);
    expect(byId.body).toEqual(slug.body);
    expect(prismaMock.product.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id, active: true },
    }));
    prismaMock.product.findFirst.mockReset().mockResolvedValue(null);
    await request(app.getHttpServer()).get(`/v1/products/${id}`).expect(404);
    expect(prismaMock.product.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id, active: true },
    }));
    prismaMock.product.findFirst.mockReset().mockResolvedValue(productRow);
    await request(app.getHttpServer()).get(`/v1/products/${id.toUpperCase()}`).expect(200);
    expect(prismaMock.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: id.toUpperCase(), active: true },
    }));
    await request(app.getHttpServer()).get('/v1/products/invalid_uuid!').expect(400);
    await request(app.getHttpServer()).get(`/v1/products/${'a'.repeat(121)}`).expect(400);
  });

  it('does not expose other paths or methods through the public catalog CORS policy', async () => {
    for (const response of [
      await request(app.getHttpServer()).get('/health').set('Origin', 'https://store.example'),
      await request(app.getHttpServer()).get('/v1/products/a/private').set('Origin', 'https://store.example'),
      await request(app.getHttpServer()).post('/v1/products').set('Origin', 'https://store.example'),
    ]) {
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    }
  });
});
