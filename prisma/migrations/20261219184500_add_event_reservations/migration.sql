-- CreateEnum
CREATE TYPE "EventReservationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED');

-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "eventBufferMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "eventDefaultHours" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "eventDepositDefaultAmount" DECIMAL(10,2),
ADD COLUMN     "eventDepositRequired" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "eventMaxGuests" INTEGER,
ADD COLUMN     "eventsEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "EventSpace" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventSpace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventReservation" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "spaceId" TEXT,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventDate" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "guestCount" INTEGER NOT NULL,
    "notes" TEXT,
    "depositAmount" DECIMAL(10,2),
    "depositPaid" BOOLEAN NOT NULL DEFAULT false,
    "status" "EventReservationStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventSpace_storeId_isActive_idx" ON "EventSpace"("storeId", "isActive");

-- CreateIndex
CREATE INDEX "EventReservation_storeId_eventDate_status_idx" ON "EventReservation"("storeId", "eventDate", "status");

-- AddForeignKey
ALTER TABLE "EventSpace" ADD CONSTRAINT "EventSpace_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReservation" ADD CONSTRAINT "EventReservation_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventReservation" ADD CONSTRAINT "EventReservation_spaceId_fkey" FOREIGN KEY ("spaceId") REFERENCES "EventSpace"("id") ON DELETE SET NULL ON UPDATE CASCADE;
