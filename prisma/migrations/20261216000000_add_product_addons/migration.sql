-- Extras / modificadores opcionales con costo adicional por producto.
CREATE TABLE "ProductAddon" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductAddon_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProductAddon_productId_sortOrder_idx" ON "ProductAddon"("productId", "sortOrder");

ALTER TABLE "ProductAddon"
ADD CONSTRAINT "ProductAddon_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- Snapshot inmutable de extras en partidas de pedido y cuentas de mesa.
ALTER TABLE "OrderItem"
ADD COLUMN "selectedAddons" JSONB,
ADD COLUMN "addonsTotal" DECIMAL(10,2) NOT NULL DEFAULT 0;

ALTER TABLE "TableSessionItem"
ADD COLUMN "selectedAddons" JSONB,
ADD COLUMN "addonsTotal" DECIMAL(10,2) NOT NULL DEFAULT 0;
