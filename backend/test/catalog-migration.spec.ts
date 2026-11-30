import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Structural safeguards only: this suite does not connect to or execute against PostgreSQL.
describe('additive catalog migration', () => {
  const sql = readFileSync(join(
    __dirname,
    '../prisma/migrations/20261201000000_catalog_details/migration.sql',
  ), 'utf8');

  it('locks and refuses existing products before changing the table, in a transaction', () => {
    const begin = sql.indexOf('BEGIN;');
    const lock = sql.indexOf('LOCK TABLE "products" IN ACCESS EXCLUSIVE MODE;');
    const check = sql.indexOf('IF EXISTS (SELECT 1 FROM "products")');
    const fail = sql.indexOf('RAISE EXCEPTION');
    const alter = sql.indexOf('ALTER TABLE "products"');
    const commit = sql.indexOf('COMMIT;');
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(lock).toBeGreaterThan(begin);
    expect(check).toBeGreaterThan(lock);
    expect(fail).toBeGreaterThan(check);
    expect(alter).toBeGreaterThan(fail);
    expect(commit).toBeGreaterThan(alter);
    expect(sql).not.toMatch(/\b(?:UPDATE|DELETE|TRUNCATE|DROP)\s+(?:TABLE\s+)?"products"/i);
  });

  it('declares required values, integer bounds, nonblank checks and unique SKU', () => {
    expect(sql).toContain('"sku" VARCHAR(100) NOT NULL');
    expect(sql).toContain('"short_description" TEXT NOT NULL');
    expect(sql).toContain('"mrp_paise" INTEGER NOT NULL');
    expect(sql).toContain('"inventory_quantity" INTEGER NOT NULL');
    expect(sql).toContain(`CHECK ("sku" ~ '[^[:space:]]')`);
    expect(sql).toContain(`CHECK ("short_description" ~ '[^[:space:]]')`);
    expect(sql).toContain('CHECK ("mrp_paise" > 0 AND "price_paise" >= 0 AND "price_paise" <= "mrp_paise")');
    expect(sql).toContain('CHECK ("inventory_quantity" >= 0)');
    expect(sql).toContain('CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku")');
    expect(sql).toContain('"updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP');
    for (const column of ['top_notes', 'heart_notes', 'base_notes']) {
      expect(sql).toContain(`"${column}" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[]`);
      expect(sql).toContain(`array_position("${column}", NULL) IS NULL`);
    }
    expect(sql).toContain('"fragrance_details" TEXT');
  });
});
