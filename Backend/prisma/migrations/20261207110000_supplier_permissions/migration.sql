CREATE TYPE "SupplierPermission" AS ENUM ('CATALOG', 'ORDERS', 'INVENTORY');

ALTER TABLE "User"
ADD COLUMN "supplierPermissions" "SupplierPermission"[] NOT NULL DEFAULT ARRAY[]::"SupplierPermission"[];
