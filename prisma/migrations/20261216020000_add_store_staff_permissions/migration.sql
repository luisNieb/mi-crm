-- Permisos por sección para colaboradores (StoreStaff).
ALTER TABLE "StoreStaff"
ADD COLUMN "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Los colaboradores existentes conservan acceso operativo básico.
UPDATE "StoreStaff"
SET "permissions" = ARRAY['pos', 'orders', 'tables', 'products']
WHERE "permissions" = ARRAY[]::TEXT[];
