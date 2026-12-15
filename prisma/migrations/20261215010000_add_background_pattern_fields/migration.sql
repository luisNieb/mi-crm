-- AlterTable
ALTER TABLE "Store"
ADD COLUMN "bgPattern" TEXT NOT NULL DEFAULT 'none',
ADD COLUMN "bgPatternColor" TEXT NOT NULL DEFAULT '#0f172a',
ADD COLUMN "bgPatternIntensity" TEXT NOT NULL DEFAULT 'subtle';
