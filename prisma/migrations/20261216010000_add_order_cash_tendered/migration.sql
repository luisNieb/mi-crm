-- Efectivo recibido y cambio entregado en cobros en efectivo.
ALTER TABLE "Order"
ADD COLUMN "cashReceived" DECIMAL(10,2),
ADD COLUMN "changeGiven" DECIMAL(10,2);
