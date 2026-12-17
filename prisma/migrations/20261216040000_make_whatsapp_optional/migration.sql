-- WhatsApp opcional para pedidos web: las tiendas pueden recibir pedidos
-- únicamente en /pedidos con notificaciones push.
ALTER TABLE "Store"
ADD COLUMN "whatsappEnabled" BOOLEAN NOT NULL DEFAULT true,
ALTER COLUMN "whatsappNumber" DROP NOT NULL;
