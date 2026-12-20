-- AlterTable
ALTER TABLE "EventReservation" ADD COLUMN     "tableId" TEXT;

-- CreateIndex
CREATE INDEX "EventReservation_storeId_tableId_eventDate_status_idx" ON "EventReservation"("storeId", "tableId", "eventDate", "status");

-- AddForeignKey
ALTER TABLE "EventReservation" ADD CONSTRAINT "EventReservation_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "StoreTable"("id") ON DELETE SET NULL ON UPDATE CASCADE;
