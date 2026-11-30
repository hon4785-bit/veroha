import { BadRequestException, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { CartService } from '../src/cart/cart.service';
import { PrismaService } from '../src/prisma/prisma.service';

const token = 'A'.repeat(43);
const hash = createHash('sha256').update(token).digest('hex');
const item = {
  quantity: 2,
  product: { slug: 'scent', sku: 'SKU', name: 'Scent', active: true, inventoryQuantity: 3, pricePaise: 100 },
};

describe('CartService', () => {
  const tx = {
    $queryRaw: jest.fn(),
    cartItem: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
  };
  const prisma = {
    cart: { create: jest.fn() },
    $transaction: jest.fn((fn: (value: typeof tx) => unknown) => fn(tx)),
  };
  const service = new CartService(prisma as unknown as PrismaService);

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((fn: (value: typeof tx) => unknown) => fn(tx));
    tx.$queryRaw.mockImplementation((strings: TemplateStringsArray) => {
      if (strings.join('').includes('"carts"')) return Promise.resolve([{ id: 'cart-id' }]);
      return Promise.resolve([{ id: 'product-id', active: true, inventory_quantity: 3 }]);
    });
    tx.cartItem.findMany.mockResolvedValue([item]);
    tx.cartItem.findUnique.mockResolvedValue(null);
    tx.cartItem.count.mockResolvedValue(0);
    tx.cartItem.upsert.mockResolvedValue({});
    tx.cartItem.deleteMany.mockResolvedValue({ count: 1 });
    prisma.cart.create.mockResolvedValue({});
  });

  it('creates a fresh random bearer secret and persists only its hash and expiry', async () => {
    const first = await service.create();
    const second = await service.create();
    expect(first.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second.token).not.toBe(first.token);
    const data = prisma.cart.create.mock.calls[0][0].data;
    expect(data.tokenHash).toBe(createHash('sha256').update(first.token).digest('hex'));
    expect(JSON.stringify(data)).not.toContain(first.token);
    expect(new Date(first.expiresAt).getTime() - Date.now()).toBeGreaterThan(29 * 86400000);
  });

  it('uses a hashed credential and a locked, unexpired cart for every operation', async () => {
    await service.get(token);
    const [sql, value] = tx.$queryRaw.mock.calls[0];
    expect(sql.join('')).toContain('FOR UPDATE');
    expect(value).toBe(hash);
    expect(tx.$queryRaw.mock.calls[1][0].join('')).toContain('"expires_at" > clock_timestamp()');
    tx.$queryRaw.mockResolvedValueOnce([]);
    await expect(service.get(token)).rejects.toBeInstanceOf(UnauthorizedException);
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'cart-id' }]).mockResolvedValueOnce([]);
    await expect(service.setItem(token, 'scent', 1)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(tx.cartItem.upsert).not.toHaveBeenCalled();
    await expect(service.get('invalid')).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('uses current catalog prices, indicates stale stock and handles large safe integer totals', async () => {
    tx.cartItem.findMany.mockResolvedValueOnce([
      { quantity: 99, product: { ...item.product, pricePaise: 2147483647, inventoryQuantity: 0 } },
      { quantity: 1, product: { ...item.product, active: false, pricePaise: 3 } },
    ]);
    expect(await service.get(token)).toEqual({
      items: [
        { slug: 'scent', sku: 'SKU', name: 'Scent', quantity: 99, unitPricePaise: 2147483647, lineSubtotalPaise: 212600881053, availability: 'insufficient_stock' },
        { slug: 'scent', sku: 'SKU', name: 'Scent', quantity: 1, unitPricePaise: 3, lineSubtotalPaise: 3, availability: 'inactive' },
      ],
      subtotalPaise: 212600881056,
      discountPaise: 0,
      merchandiseTotalPaise: 212600881056,
      allItemsAvailable: false,
    });
  });

  it('sets absolute quantity under the cart and product locks and returns the server snapshot', async () => {
    const result = await service.setItem(token, 'scent', 2);
    expect(tx.$queryRaw.mock.calls[2][0].join('')).toContain('FOR SHARE');
    expect(tx.$queryRaw.mock.calls[2][1]).toBe('scent');
    expect(tx.cartItem.upsert).toHaveBeenCalledWith({
      where: { cartId_productId: { cartId: 'cart-id', productId: 'product-id' } },
      create: { cartId: 'cart-id', productId: 'product-id', quantity: 2 },
      update: { quantity: 2 },
    });
    expect(result).toMatchObject({ subtotalPaise: 200, discountPaise: 0, allItemsAvailable: true });
  });

  it('rejects invalid quantities, missing/inactive products, insufficient stock and excess distinct items', async () => {
    for (const value of [0, 100, 1.5, NaN]) {
      expect(() => service.setItem(token, 'scent', value)).toThrow(BadRequestException);
    }
    tx.$queryRaw.mockResolvedValueOnce([{ id: 'cart-id' }]).mockResolvedValueOnce([{ id: 'cart-id' }]).mockResolvedValueOnce([]);
    await expect(service.setItem(token, 'scent', 1)).rejects.toBeInstanceOf(NotFoundException);
    for (const product of [
      { id: 'p', active: false, inventory_quantity: 10 },
      { id: 'p', active: true, inventory_quantity: 1 },
    ]) {
      tx.$queryRaw.mockResolvedValueOnce([{ id: 'cart-id' }]).mockResolvedValueOnce([{ id: 'cart-id' }]).mockResolvedValueOnce([product]);
      await expect(service.setItem(token, 'scent', 2)).rejects.toBeInstanceOf(ConflictException);
    }
    tx.cartItem.count.mockResolvedValueOnce(50);
    await expect(service.setItem(token, 'scent', 2)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.cartItem.upsert).not.toHaveBeenCalled();
  });

  it('allows updates at the item limit and deletes scoped to the authorized cart, including absent items', async () => {
    tx.cartItem.findUnique.mockResolvedValueOnce({ quantity: 1 });
    await service.setItem(token, 'scent', 2);
    expect(tx.cartItem.count).not.toHaveBeenCalled();
    tx.cartItem.deleteMany.mockResolvedValueOnce({ count: 0 });
    await service.removeItem(token, 'scent');
    expect(tx.cartItem.deleteMany).toHaveBeenCalledWith({ where: { cartId: 'cart-id', product: { slug: 'scent' } } });
  });
});
