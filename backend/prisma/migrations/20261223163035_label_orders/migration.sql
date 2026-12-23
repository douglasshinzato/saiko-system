-- CreateEnum
CREATE TYPE "LabelOrderStatus" AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "LabelOrder" (
    "id" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "price" DECIMAL(10,2) NOT NULL,
    "newPrice" DECIMAL(10,2),
    "quantity" INTEGER NOT NULL,
    "status" "LabelOrderStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT NOT NULL DEFAULT '',
    "userId" TEXT,
    "requestedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "LabelOrder_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "LabelOrder" ADD CONSTRAINT "LabelOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
