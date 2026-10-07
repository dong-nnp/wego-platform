-- AlterTable: thêm isCurated cho PlaceCache
ALTER TABLE "PlaceCache" ADD COLUMN "isCurated" BOOLEAN NOT NULL DEFAULT false;

-- Extension: pg_trgm cho full-text search hiệu năng cao
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN Index: tối ưu LIKE '%...%' query trên name và address
CREATE INDEX IF NOT EXISTS place_cache_name_trgm_idx
  ON "PlaceCache" USING gin ("name" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS place_cache_addr_trgm_idx
  ON "PlaceCache" USING gin ("formattedAddress" gin_trgm_ops);
