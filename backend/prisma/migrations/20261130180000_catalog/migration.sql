CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "price_paise" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "products_slug_format_check"
        CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    CONSTRAINT "products_name_nonempty_check"
        CHECK (length(btrim("name")) > 0),
    CONSTRAINT "products_category_nonempty_check"
        CHECK (length(btrim("category")) > 0),
    CONSTRAINT "products_price_paise_nonnegative_check"
        CHECK ("price_paise" >= 0)
);

CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");
CREATE INDEX "products_active_created_at_id_idx"
    ON "products"("active", "created_at" DESC, "id");
CREATE INDEX "products_active_category_idx"
    ON "products"("active", "category");

CREATE TABLE "product_images" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "url" VARCHAR(2048) NOT NULL,
    "alt" VARCHAR(500) NOT NULL,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "product_images_position_nonnegative_check" CHECK ("position" >= 0),
    CONSTRAINT "product_images_url_nonempty_check" CHECK (length(btrim("url")) > 0),
    CONSTRAINT "product_images_alt_nonempty_check" CHECK (length(btrim("alt")) > 0),
    CONSTRAINT "product_images_product_id_fkey"
        FOREIGN KEY ("product_id") REFERENCES "products"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "product_images_product_id_position_key"
    ON "product_images"("product_id", "position");
