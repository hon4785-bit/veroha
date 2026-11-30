-- Existing products need an approved data migration; no SKU or price is invented here.
-- The lock keeps the empty-table check and schema change atomic against concurrent writes.
BEGIN;
LOCK TABLE "products" IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "products") THEN
        RAISE EXCEPTION 'Catalog details migration requires an empty products table; plan an approved data migration for existing products';
    END IF;
END;
$$;

ALTER TABLE "products"
    ADD COLUMN "sku" VARCHAR(100) NOT NULL,
    ADD COLUMN "short_description" TEXT NOT NULL,
    ADD COLUMN "mrp_paise" INTEGER NOT NULL,
    ADD COLUMN "fragrance_details" TEXT,
    ADD COLUMN "top_notes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "heart_notes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "base_notes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    ADD COLUMN "inventory_quantity" INTEGER NOT NULL,
    ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD CONSTRAINT "products_sku_nonblank_check" CHECK ("sku" ~ '[^[:space:]]'),
    ADD CONSTRAINT "products_short_description_nonblank_check" CHECK ("short_description" ~ '[^[:space:]]'),
    ADD CONSTRAINT "products_mrp_price_check" CHECK ("mrp_paise" > 0 AND "price_paise" >= 0 AND "price_paise" <= "mrp_paise"),
    ADD CONSTRAINT "products_inventory_nonnegative_check" CHECK ("inventory_quantity" >= 0),
    ADD CONSTRAINT "products_notes_nonnull_elements_check" CHECK (
        array_position("top_notes", NULL) IS NULL AND
        array_position("heart_notes", NULL) IS NULL AND
        array_position("base_notes", NULL) IS NULL
    );

CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku");
COMMIT;
