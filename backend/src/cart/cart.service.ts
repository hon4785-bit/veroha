import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

const MAX_ITEMS = 50;
const CART_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  if (!/^[A-Za-z0-9_-]{43}(?![\s\S])/.test(token)) throw new UnauthorizedException();
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async create() {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + CART_LIFETIME_MS);
    await this.prisma.cart.create({ data: { tokenHash: hashToken(token), expiresAt } });
    return { token, expiresAt: expiresAt.toISOString() };
  }

  // Serialize all cart operations on its row. The bearer secret is never persisted.
  private async withCart<T>(token: string, operation: (tx: Prisma.TransactionClient, id: string) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      const carts = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "carts"
        WHERE "token_hash" = ${hashToken(token)}
        FOR UPDATE
      `;
      if (!carts[0]) throw new UnauthorizedException();
      // Check after acquiring the lock: a request may have waited past expiration.
      const valid = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "carts"
        WHERE "id" = ${carts[0].id}::uuid AND "expires_at" > clock_timestamp()
      `;
      if (!valid[0]) throw new UnauthorizedException();
      return operation(tx, carts[0].id);
    });
  }

  private async snapshot(tx: Prisma.TransactionClient, cartId: string) {
    const rows = await tx.cartItem.findMany({
      where: { cartId },
      select: {
        quantity: true,
        product: { select: { slug: true, sku: true, name: true, active: true, inventoryQuantity: true, pricePaise: true } },
      },
      orderBy: { product: { slug: 'asc' } },
    });
    const items = rows.map(({ product, quantity }) => ({
      slug: product.slug,
      sku: product.sku,
      name: product.name,
      quantity,
      unitPricePaise: product.pricePaise,
      lineSubtotalPaise: product.pricePaise * quantity,
      availability: !product.active ? 'inactive' : product.inventoryQuantity < quantity ? 'insufficient_stock' : 'available',
    }));
    return {
      items,
      subtotalPaise: items.reduce((sum, item) => sum + item.lineSubtotalPaise, 0),
      discountPaise: 0,
      // Not a checkout payable amount: tax and shipping are not yet calculated.
      merchandiseTotalPaise: items.reduce((sum, item) => sum + item.lineSubtotalPaise, 0),
      allItemsAvailable: items.every((item) => item.availability === 'available'),
    };
  }

  get(token: string) {
    return this.withCart(token, (tx, id) => this.snapshot(tx, id));
  }

  setItem(token: string, slug: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new BadRequestException();
    return this.withCart(token, async (tx, id) => {
      // Prevent a concurrent product write from invalidating this check before commit.
      const [product] = await tx.$queryRaw<{ id: string; active: boolean; inventory_quantity: number }[]>`
        SELECT "id", "active", "inventory_quantity" FROM "products"
        WHERE "slug" = ${slug} FOR SHARE
      `;
      if (!product) throw new NotFoundException();
      if (!product.active || product.inventory_quantity < quantity) throw new ConflictException();
      const where = { cartId_productId: { cartId: id, productId: product.id } };
      const existing = await tx.cartItem.findUnique({ where });
      if (!existing && await tx.cartItem.count({ where: { cartId: id } }) >= MAX_ITEMS) {
        throw new ConflictException();
      }
      await tx.cartItem.upsert({
        where,
        create: { cartId: id, productId: product.id, quantity },
        update: { quantity },
      });
      return this.snapshot(tx, id);
    });
  }

  removeItem(token: string, slug: string) {
    return this.withCart(token, async (tx, id) => {
      await tx.cartItem.deleteMany({ where: { cartId: id, product: { slug } } });
      return this.snapshot(tx, id);
    });
  }
}
