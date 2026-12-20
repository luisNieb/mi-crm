-- CreateTable
CREATE TABLE "EventReservationTable" (
    "id" TEXT NOT NULL,
    "reservationId" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventReservationTable_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventReservationTable_tableId_idx" ON "EventReservationTable"("tableId");

-- CreateIndex
CREATE UNIQUE INDEX "EventReservationTable_reservationId_tableId_key" ON "EventReservationTable"("reservationId", "tableId");

-- AddForeignKey
ALTER TABLE "EventReservationTable" ADD CONSTRAINT "EventReservationTable_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "EventReservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReservationTable" ADD CONSTRAINT "EventReservationTable_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "StoreTable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill any existing single tableId assignments into the join table
INSERT INTO "EventReservationTable" ("id", "reservationId", "tableId", "createdAt")
SELECT 'ert_' || "id", "id", "tableId", CURRENT_TIMESTAMP
FROM "EventReservation"
WHERE "tableId" IS NOT NULL
ON CONFLICT ("reservationId", "tableId") DO NOTHING;
