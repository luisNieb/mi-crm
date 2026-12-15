-- AlterTable
ALTER TABLE "Store"
ADD COLUMN "coverUrl" TEXT,
ADD COLUMN "headerStyle" TEXT NOT NULL DEFAULT 'minimal',
ADD COLUMN "tagline" TEXT;
