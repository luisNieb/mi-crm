-- AlterTable
ALTER TABLE "Store"
ADD COLUMN "brandColor" TEXT NOT NULL DEFAULT '#0f172a',
ADD COLUMN "surfaceTheme" TEXT NOT NULL DEFAULT 'light',
ADD COLUMN "mobileColumns" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "announcementText" TEXT;
