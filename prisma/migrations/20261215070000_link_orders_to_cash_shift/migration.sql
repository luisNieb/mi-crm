-- Nivel 5: vincular pedidos/cobros con el turno de caja activo.
ALTER TABLE "Order"
ADD COLUMN "cashShiftId" TEXT;

CREATE INDEX "Order_cashShiftId_idx" ON "Order"("cashShiftId");

ALTER TABLE "Order"
ADD CONSTRAINT "Order_cashShiftId_fkey"
FOREIGN KEY ("cashShiftId") REFERENCES "CashShift"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
