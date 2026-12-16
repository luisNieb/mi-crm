-- Nivel 5: control financiero e inventario de insumos internos.
-- Producto: flag de uso interno, costo unitario y umbral de stock bajo.
ALTER TABLE "Product"
ADD COLUMN "isInternalSupply" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "unitCost" DECIMAL(12,2),
ADD COLUMN "lowStockThreshold" INTEGER;

CREATE INDEX "Product_storeId_isInternalSupply_isActive_idx" ON "Product"("storeId", "isInternalSupply", "isActive");

-- Compras / reabastecimientos de inventario (altas iniciales y reposiciones).
CREATE TABLE "InventoryRestock" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantityAdded" INTEGER NOT NULL,
    "totalCost" DECIMAL(12,2) NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL,
    "deductedFromCash" BOOLEAN NOT NULL DEFAULT false,
    "cashSessionId" TEXT,
    "isInitial" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryRestock_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "InventoryRestock_storeId_createdAt_idx" ON "InventoryRestock"("storeId", "createdAt");
CREATE INDEX "InventoryRestock_productId_createdAt_idx" ON "InventoryRestock"("productId", "createdAt");
CREATE INDEX "InventoryRestock_cashSessionId_idx" ON "InventoryRestock"("cashSessionId");

ALTER TABLE "InventoryRestock" ADD CONSTRAINT "InventoryRestock_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InventoryRestock" ADD CONSTRAINT "InventoryRestock_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "InventoryRestock" ADD CONSTRAINT "InventoryRestock_cashSessionId_fkey" FOREIGN KEY ("cashSessionId") REFERENCES "CashShift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Gastos operativos diversos (vinculables al turno de caja abierto o al libro de la tienda).
CREATE TABLE "CashExpense" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "cashSessionId" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashExpense_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CashExpense_storeId_createdAt_idx" ON "CashExpense"("storeId", "createdAt");
CREATE INDEX "CashExpense_cashSessionId_idx" ON "CashExpense"("cashSessionId");

ALTER TABLE "CashExpense" ADD CONSTRAINT "CashExpense_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CashExpense" ADD CONSTRAINT "CashExpense_cashSessionId_fkey" FOREIGN KEY ("cashSessionId") REFERENCES "CashShift"("id") ON DELETE SET NULL ON UPDATE CASCADE;
