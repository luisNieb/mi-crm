-- Las fotos de un producto pasan a ser opcionales (menús importados sin foto).
ALTER TABLE "Product" ALTER COLUMN "originalImage" DROP NOT NULL;
ALTER TABLE "Product" ALTER COLUMN "processedImage" DROP NOT NULL;

-- Categorías normalizadas por tienda para conservar el orden de los menús.
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Category_storeId_normalizedName_key" ON "Category"("storeId", "normalizedName");
CREATE INDEX "Category_storeId_sortOrder_idx" ON "Category"("storeId", "sortOrder");

ALTER TABLE "Category" ADD CONSTRAINT "Category_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
