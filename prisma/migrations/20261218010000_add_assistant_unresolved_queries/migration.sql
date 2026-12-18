-- CreateTable
CREATE TABLE "AssistantUnresolvedQuery" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "queryText" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssistantUnresolvedQuery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AssistantUnresolvedQuery_storeId_createdAt_idx" ON "AssistantUnresolvedQuery"("storeId", "createdAt");

-- AddForeignKey
ALTER TABLE "AssistantUnresolvedQuery" ADD CONSTRAINT "AssistantUnresolvedQuery_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;
