-- Preferencias de impresión de tickets térmicos y comprobantes digitales.
ALTER TABLE "Store"
ADD COLUMN "ticketPaperWidth" TEXT NOT NULL DEFAULT '80mm',
ADD COLUMN "ticketFooterMessage" TEXT,
ADD COLUMN "showLogoOnTicket" BOOLEAN NOT NULL DEFAULT true;
