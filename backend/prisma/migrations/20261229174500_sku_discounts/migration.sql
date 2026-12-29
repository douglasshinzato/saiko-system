-- AlterTable
ALTER TABLE "Sku" ADD COLUMN     "cashDiscount" DECIMAL(4,2) NOT NULL DEFAULT 0,
ADD COLUMN     "debitDiscount" DECIMAL(4,2) NOT NULL DEFAULT 0,
ADD COLUMN     "pixDiscount" DECIMAL(4,2) NOT NULL DEFAULT 0;

-- Os descontos passaram do produto para o SKU: copia os já cadastrados.
-- As colunas do produto continuam até a API nova estar em produção, porque a atual ainda as lê.
UPDATE "Sku"
SET "debitDiscount" = "Product"."debitDiscount",
    "pixDiscount" = "Product"."pixDiscount",
    "cashDiscount" = "Product"."cashDiscount"
FROM "Product"
WHERE "Product"."id" = "Sku"."productId";
