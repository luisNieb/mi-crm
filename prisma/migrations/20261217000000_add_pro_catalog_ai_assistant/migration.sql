-- CreateEnum
CREATE TYPE "StorePlan" AS ENUM ('BASIC', 'PRO');

-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "plan" "StorePlan" NOT NULL DEFAULT 'BASIC';

-- CreateTable
CREATE TABLE "StoreAssistantConfig" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "welcomeMessage" TEXT,
    "customInstructions" TEXT,
    "monthlyMessageLimit" INTEGER NOT NULL DEFAULT 500,
    "monthlyMessagesUsed" INTEGER NOT NULL DEFAULT 0,
    "usageResetAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreAssistantConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StoreAssistantConfig_storeId_key" ON "StoreAssistantConfig"("storeId");

-- AddForeignKey
ALTER TABLE "StoreAssistantConfig" ADD CONSTRAINT "StoreAssistantConfig_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
