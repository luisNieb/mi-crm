-- AlterTable
ALTER TABLE "StoreAssistantConfig" ADD COLUMN     "whatsappAccessToken" TEXT,
ADD COLUMN     "whatsappBotEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "whatsappPhoneNumberId" TEXT;

-- CreateTable
CREATE TABLE "WhatsappConversation" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "botActive" BOOLEAN NOT NULL DEFAULT true,
    "historyJson" TEXT NOT NULL DEFAULT '[]',
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsappConversation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WhatsappConversation_storeId_lastMessageAt_idx" ON "WhatsappConversation"("storeId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsappConversation_storeId_customerPhone_key" ON "WhatsappConversation"("storeId", "customerPhone");

-- CreateIndex
CREATE UNIQUE INDEX "StoreAssistantConfig_whatsappPhoneNumberId_key" ON "StoreAssistantConfig"("whatsappPhoneNumberId");

-- AddForeignKey
ALTER TABLE "WhatsappConversation" ADD CONSTRAINT "WhatsappConversation_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
