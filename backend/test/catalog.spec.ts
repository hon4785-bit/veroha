import { CatalogService, Product } from '../src/catalog/catalog.service';
import { ProductListQuery } from '../src/catalog/catalog.dto';
import { PrismaService } from '../src/prisma/prisma.service';

const databaseProduct = {
  id: 'hidden-database-id',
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
  heartNotes: ['Heart'],
  baseNotes: ['Base'],
  inventoryQuantity: 2,
  active: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-02-01T12:34:56.789Z'),
  images: [
    { url: 'https://cdn.example/second.jpg', alt: 'Second image', position: 1 },
    { url: 'https://cdn.example/first.jpg', alt: 'First image', position: 0 },
  ],
};

describe('CatalogService', () => {
  let prisma: {
    product: { findMany: jest.Mock; count: jest.Mock; findFirst: jest.Mock };
    $transaction: jest.Mock;
  };
  let service: CatalogService;

  beforeEach(() => {
    prisma = {
      product: {
        findMany: jest.fn().mockResolvedValue([databaseProduct]),
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue(databaseProduct),
      },
      $transaction: jest.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
    };
    service = new CatalogService(prisma as unknown as PrismaService);
  });

  it('forces active-only case-insensitive name/category matching and bounded pagination', async () => {
    const query = Object.assign(new ProductListQuery(), {
      search: 'amber',
      category: 'FLORAL',
      sort: 'price-asc',
      page: 2,
      pageSize: 10,
    });

    await service.list(query);

    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        active: true,
        name: { contains: 'amber', mode: 'insensitive' },
        category: { equals: 'FLORAL', mode: 'insensitive' },
      },
      orderBy: [{ pricePaise: 'asc' }, { id: 'asc' }],
      skip: 10,
      take: 10,
    }));
    expect(prisma.product.count).toHaveBeenCalledWith({
      where: {
        active: true,
        name: { contains: 'amber', mode: 'insensitive' },
        category: { equals: 'FLORAL', mode: 'insensitive' },
      },
    });
  });

  it.each([
    ['newest', [{ createdAt: 'desc' }, { id: 'asc' }]],
    ['name-asc', [{ name: 'asc' }, { id: 'asc' }]],
    ['price-asc', [{ pricePaise: 'asc' }, { id: 'asc' }]],
    ['price-desc', [{ pricePaise: 'desc' }, { id: 'asc' }]],
  ])('uses deterministic sort order for %s', async (sort, orderBy) => {
    await service.list(Object.assign(new ProductListQuery(), { sort }));
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({ orderBy }));
  });

  it('serializes only the public contract and preserves the database image order', async () => {
    const result = await service.list(new ProductListQuery());
    const expectedProduct: Product = {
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
      heartNotes: ['Heart'],
      baseNotes: ['Base'],
      inventoryQuantity: 2,
      inStock: true,
      discountPaise: 25000,
      discountPercent: 16,
      updatedAt: '2026-02-01T12:34:56.789Z',
      images: [
        { url: 'https://cdn.example/second.jpg', alt: 'Second image' },
        { url: 'https://cdn.example/first.jpg', alt: 'First image' },
      ],
    };
    expect(result).toEqual({ items: [expectedProduct], page: 1, pageSize: 20, total: 1 });
    expect(JSON.stringify(result)).not.toContain('hidden-database-id');
    expect(JSON.stringify(result)).not.toContain('"active"');
    expect(JSON.stringify(result)).not.toContain('"position"');
    expect(prisma.product.findMany.mock.calls[0][0].select).not.toHaveProperty('active');
    expect(prisma.product.findMany.mock.calls[0][0].select).toEqual(expect.objectContaining({
      sku: true,
      shortDescription: true,
      mrpPaise: true,
      fragranceDetails: true,
      topNotes: true,
      heartNotes: true,
      baseNotes: true,
      inventoryQuantity: true,
      updatedAt: true,
    }));
    expect(await service.findBySlug('amber-veil')).toEqual(expectedProduct);
    expect(prisma.product.findFirst.mock.calls[0][0].select)
      .toEqual(prisma.product.findMany.mock.calls[0][0].select);
  });

  it.each([
    [1, 1, 0, 0, 0, false],
    [3, 2, 1, 1, 33, true],
    [2147483647, 2147483647, 2147483647, 0, 0, true],
    [2147483647, 0, 0, 2147483647, 100, false],
    [2147483647, 1, 1, 2147483646, 99, true],
  ])('derives discount and stock for MRP %i, price %i, stock %i',
    async (mrpPaise, pricePaise, inventoryQuantity, discountPaise, discountPercent, inStock) => {
      prisma.product.findFirst.mockResolvedValueOnce({
        ...databaseProduct,
        mrpPaise,
        pricePaise,
        inventoryQuantity,
        fragranceDetails: 'Details',
        topNotes: [],
        heartNotes: [],
        baseNotes: [],
      });
      await expect(service.findBySlug('amber-veil')).resolves.toEqual(expect.objectContaining({
        mrpPaise,
        pricePaise,
        inventoryQuantity,
        discountPaise,
        discountPercent,
        inStock,
        fragranceDetails: 'Details',
        topNotes: [],
        heartNotes: [],
        baseNotes: [],
      }));
    });

  it('restricts detail lookups to active products', async () => {
    await service.findBySlug('amber-veil');
    expect(prisma.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { slug: 'amber-veil', active: true },
    }));
    prisma.product.findFirst.mockResolvedValueOnce(null);
    await expect(service.findBySlug('hidden-product')).resolves.toBeNull();
  });

  it('prefers an active UUID-shaped slug, then falls back to the active ID', async () => {
    const id = '123e4567-e89b-12d3-a456-426614174000';
    await service.findByIdentifier(id);
    expect(prisma.product.findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.product.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { slug: id, active: true },
    }));
    prisma.product.findFirst.mockClear().mockResolvedValueOnce(null).mockResolvedValueOnce(databaseProduct);
    await expect(service.findByIdentifier(id)).resolves.toEqual(expect.objectContaining({ slug: 'amber-veil' }));
    expect(prisma.product.findFirst).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { id, active: true },
    }));
    prisma.product.findFirst.mockReset().mockResolvedValue(null);
    await expect(service.findByIdentifier(id)).resolves.toBeNull();
    expect(prisma.product.findFirst).toHaveBeenCalledTimes(2);
  });

  it('does not attempt an ID query for ordinary or UUID-like slugs', async () => {
    prisma.product.findFirst.mockResolvedValue(null);
    await expect(service.findByIdentifier('123e4567-e89b-invalid')).resolves.toBeNull();
    expect(prisma.product.findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.product.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { slug: '123e4567-e89b-invalid', active: true },
    }));
  });
});
