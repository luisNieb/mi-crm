-- AlterTable
ALTER TABLE "StoreAssistantConfig" ADD COLUMN     "quickReplyChips" TEXT[] DEFAULT ARRAY[]::TEXT[];
