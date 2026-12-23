-- AlterTable
ALTER TABLE "LabelOrder" ADD COLUMN     "skuId" TEXT;

-- AddForeignKey
ALTER TABLE "LabelOrder" ADD CONSTRAINT "LabelOrder_skuId_fkey" FOREIGN KEY ("skuId") REFERENCES "Sku"("id") ON DELETE SET NULL ON UPDATE CASCADE;
