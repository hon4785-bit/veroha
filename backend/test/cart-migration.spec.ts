import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Structural checks only, not a substitute for executing the migration in PostgreSQL.
describe('guest cart migration', () => {
  const sql = readFileSync(join(__dirname, '../prisma/migrations/20261201010000_guest_cart/migration.sql'), 'utf8');

  it('adds isolated tables, unique hashed credentials, cart-item uniqueness and referential constraints', () => {
    expect(sql).toContain('CREATE UNIQUE INDEX "carts_token_hash_key"');
    expect(sql).toContain('PRIMARY KEY ("cart_id", "product_id")');
    expect(sql).toContain('CHECK ("quantity" BETWEEN 1 AND 99)');
    expect(sql).toContain('REFERENCES "carts"("id") ON DELETE CASCADE');
    expect(sql).toContain('REFERENCES "products"("id") ON DELETE RESTRICT');
    expect(sql).not.toMatch(/\b(?:ALTER|DROP|TRUNCATE|UPDATE|DELETE)\s+(?:TABLE\s+)?"products"/i);
  });
});
