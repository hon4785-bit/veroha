import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProductListQuery, ProductSort } from './catalog.dto';
import { PRODUCT_SLUG, PRODUCT_UUID } from './product-identifier.pipe';

export interface Product {
  slug: string;
  name: string;
  description: string;
  sku: string;
  shortDescription: string;
  category: string;
  pricePaise: number;
  mrpPaise: number;
  fragranceDetails: string | null;
  topNotes: string[];
  heartNotes: string[];
  baseNotes: string[];
  inventoryQuantity: number;
  inStock: boolean;
  discountPaise: number;
  discountPercent: number;
  updatedAt: string;
  images: { url: string; alt: string }[];
}

const PRODUCT_SELECTION = {
  slug: true,
  name: true,
  description: true,
  sku: true,
  shortDescription: true,
  category: true,
  pricePaise: true,
  mrpPaise: true,
  fragranceDetails: true,
  topNotes: true,
  heartNotes: true,
  baseNotes: true,
  inventoryQuantity: true,
  updatedAt: true,
  images: {
    select: { url: true, alt: true, position: true },
    orderBy: [{ position: 'asc' as const }, { id: 'asc' as const }],
  },
} satisfies Prisma.ProductSelect;

type ProductWithImages = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECTION }>;

function serializeProduct(product: ProductWithImages): Product {
  const discountPaise = product.mrpPaise - product.pricePaise;
  return {
    slug: product.slug,
    name: product.name,
    description: product.description,
    sku: product.sku,
    shortDescription: product.shortDescription,
    category: product.category,
    pricePaise: product.pricePaise,
    mrpPaise: product.mrpPaise,
    fragranceDetails: product.fragranceDetails,
    topNotes: product.topNotes,
    heartNotes: product.heartNotes,
    baseNotes: product.baseNotes,
    inventoryQuantity: product.inventoryQuantity,
    inStock: product.inventoryQuantity > 0,
    discountPaise,
    // Both operands are PostgreSQL integers, so multiplying by 100 is JS-safe.
    discountPercent: Math.floor((100 * discountPaise) / product.mrpPaise),
    updatedAt: product.updatedAt.toISOString(),
    images: product.images.map(({ url, alt }) => ({ url, alt })),
  };
}

function sortOrder(sort: ProductSort): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case 'name-asc':
      return [{ name: 'asc' }, { id: 'asc' }];
    case 'price-asc':
      return [{ pricePaise: 'asc' }, { id: 'asc' }];
    case 'price-desc':
      return [{ pricePaise: 'desc' }, { id: 'asc' }];
    case 'newest':
    default:
      return [{ createdAt: 'desc' }, { id: 'asc' }];
  }
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ProductListQuery): Promise<{
    items: Product[];
    page: number;
    pageSize: number;
    total: number;
  }> {
    const where: Prisma.ProductWhereInput = {
      active: true,
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
      ...(query.category ? { category: { equals: query.category, mode: 'insensitive' } } : {}),
    };
    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        select: PRODUCT_SELECTION,
        orderBy: sortOrder(query.sort as ProductSort),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      items: products.map(serializeProduct),
      page: query.page,
      pageSize: query.pageSize,
      total,
    };
  }

  async findBySlug(slug: string): Promise<Product | null> {
    const product = await this.prisma.product.findFirst({
      where: { slug, active: true },
      select: PRODUCT_SELECTION,
    });
    return product ? serializeProduct(product) : null;
  }

  async findByIdentifier(identifier: string): Promise<Product | null> {
    // UUID-shaped slugs were already valid; an active slug takes precedence.
    if (PRODUCT_SLUG.test(identifier)) {
      const bySlug = await this.findBySlug(identifier);
      if (bySlug) return bySlug;
    }
    if (!PRODUCT_UUID.test(identifier)) return null;
    const product = await this.prisma.product.findFirst({
      where: { id: identifier, active: true },
      select: PRODUCT_SELECTION,
    });
    return product ? serializeProduct(product) : null;
  }
}
