import {
  EventReservationStatus as PrismaEventReservationStatus,
  TableStatus,
  type Prisma,
} from '@/src/generated/prisma'
import { prisma } from '@/src/lib/prisma'
import { parseWeeklyBusinessHours } from '@/src/modules/storefront/business-hours'

import type {
  EventReservationDTO,
  EventReservationFilters,
  EventReservationStatus,
  EventSettingsDTO,
  EventSpaceDTO,
  EventTableDTO,
  OccupiedTimeSlotDTO,
  StoreEventContextDTO,
} from './event.types'
import { getEventDateUtcBounds, normalizeTimeString } from './event-rules'

// ============================================================================
// Centralized Prisma `select` projections (Single Source of Truth)
// ============================================================================

const eventSettingsSelect = {
  eventsEnabled: true,
  eventBufferMinutes: true,
  eventDefaultHours: true,
  eventMaxGuests: true,
  eventDepositRequired: true,
  eventDepositDefaultAmount: true,
} satisfies Prisma.StoreSelect

const storeEventContextSelect = {
  id: true,
  slug: true,
  name: true,
  whatsappEnabled: true,
  whatsappNumber: true,
  businessHours: true,
  ...eventSettingsSelect,
} satisfies Prisma.StoreSelect

const eventSpaceSelect = {
  id: true,
  storeId: true,
  name: true,
  capacity: true,
  description: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.EventSpaceSelect

const eventTableSelect = {
  id: true,
  name: true,
  capacity: true,
  status: true,
} satisfies Prisma.StoreTableSelect

const eventReservationSelect = {
  id: true,
  storeId: true,
  spaceId: true,
  space: {
    select: {
      name: true,
    },
  },
  tables: {
    select: {
      table: {
        select: {
          id: true,
          name: true,
          capacity: true,
        },
      },
    },
    orderBy: {
      table: {
        sortOrder: 'asc',
      },
    },
  },
  customerName: true,
  customerPhone: true,
  eventType: true,
  eventDate: true,
  startTime: true,
  endTime: true,
  guestCount: true,
  notes: true,
  depositAmount: true,
  depositPaid: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.EventReservationSelect

const occupiedTimeSlotSelect = {
  spaceId: true,
  tables: {
    select: {
      tableId: true,
    },
  },
  startTime: true,
  endTime: true,
} satisfies Prisma.EventReservationSelect

type EventSettingsRow = Prisma.StoreGetPayload<{
  select: typeof eventSettingsSelect
}>

type StoreEventContextRow = Prisma.StoreGetPayload<{
  select: typeof storeEventContextSelect
}>

type EventSpaceRow = Prisma.EventSpaceGetPayload<{
  select: typeof eventSpaceSelect
}>

type EventTableRow = Prisma.StoreTableGetPayload<{
  select: typeof eventTableSelect
}>

type EventReservationRow = Prisma.EventReservationGetPayload<{
  select: typeof eventReservationSelect
}>

type OccupiedTimeSlotRow = Prisma.EventReservationGetPayload<{
  select: typeof occupiedTimeSlotSelect
}>

// ============================================================================
// Explicit Prisma -> Domain DTO mappers (no Prisma Decimals or Dates leak out)
// ============================================================================

function mapDecimalToNumber(
  value: Prisma.Decimal | number | null | undefined
): number | null {
  if (value === null || value === undefined) return null
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

function mapEventStatus(
  status: PrismaEventReservationStatus
): EventReservationStatus {
  return status
}

function mapStoreEventSettings(row: EventSettingsRow): EventSettingsDTO {
  return {
    eventsEnabled: row.eventsEnabled,
    eventBufferMinutes: row.eventBufferMinutes,
    eventDefaultHours: row.eventDefaultHours,
    eventMaxGuests: row.eventMaxGuests,
    eventDepositRequired: row.eventDepositRequired,
    eventDepositDefaultAmount: mapDecimalToNumber(row.eventDepositDefaultAmount),
  }
}

function mapStoreEventContext(row: StoreEventContextRow): StoreEventContextDTO {
  return {
    storeId: row.id,
    storeSlug: row.slug,
    storeName: row.name,
    whatsappEnabled: row.whatsappEnabled,
    whatsappNumber: row.whatsappNumber,
    businessHours: parseWeeklyBusinessHours(row.businessHours),
    settings: mapStoreEventSettings(row),
  }
}

function mapEventSpace(row: EventSpaceRow): EventSpaceDTO {
  return {
    id: row.id,
    storeId: row.storeId,
    name: row.name,
    capacity: row.capacity,
    description: row.description,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function mapEventTable(row: EventTableRow): EventTableDTO {
  return {
    id: row.id,
    name: row.name,
    capacity: row.capacity,
    isActive: row.status !== TableStatus.INACTIVE,
  }
}

function mapEventReservation(row: EventReservationRow): EventReservationDTO {
  return {
    id: row.id,
    storeId: row.storeId,
    spaceId: row.spaceId,
    spaceName: row.space?.name ?? null,
    tables: row.tables.map((entry) => ({
      id: entry.table.id,
      name: entry.table.name,
      capacity: entry.table.capacity,
    })),
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    eventType: row.eventType,
    eventDate: row.eventDate.toISOString(),
    startTime: normalizeTimeString(row.startTime) ?? row.startTime,
    endTime: normalizeTimeString(row.endTime) ?? row.endTime,
    guestCount: row.guestCount,
    notes: row.notes,
    depositAmount: mapDecimalToNumber(row.depositAmount),
    depositPaid: row.depositPaid,
    status: mapEventStatus(row.status),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function mapOccupiedTimeSlot(row: OccupiedTimeSlotRow): OccupiedTimeSlotDTO {
  return {
    spaceId: row.spaceId,
    tableIds: row.tables.map((entry) => entry.tableId),
    startTime: normalizeTimeString(row.startTime) ?? row.startTime,
    endTime: normalizeTimeString(row.endTime) ?? row.endTime,
  }
}

// ============================================================================
// Repository write payloads
// ============================================================================

export interface UpdateEventSettingsRecord {
  eventsEnabled: boolean
  eventBufferMinutes: number
  eventDefaultHours: number
  eventMaxGuests: number | null
  eventDepositRequired: boolean
  eventDepositDefaultAmount: number | null
}

export interface UpsertEventSpaceRecord {
  name: string
  capacity: number
  description: string | null
  isActive: boolean
}

export interface CreateEventReservationRecord {
  storeId: string
  spaceId: string | null
  tableIds: string[]
  customerName: string
  customerPhone: string
  eventType: string
  eventDate: Date
  startTime: string
  endTime: string
  guestCount: number
  notes: string | null
  depositAmount: number | null
  depositPaid: boolean
  status: EventReservationStatus
}

export interface OverlapCheckQueryParams {
  storeId: string
  spaceId: string | null
  tableIds?: readonly string[]
  eventDate: Date | string
  excludeReservationId?: string
}

export interface OccupiedSlotsQueryParams {
  storeId: string
  eventDate: Date | string
  /** Optional space filter; omit to return all confirmed slots for the day. */
  spaceId?: string | null
}

function buildOverlapResourceWhere(
  spaceId: string | null | undefined,
  tableIds: readonly string[] | undefined
): Prisma.EventReservationWhereInput {
  const normalizedSpaceId = spaceId?.trim() || null
  const uniqueTableIds = Array.from(
    new Set(
      (tableIds ?? [])
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    )
  )

  if (normalizedSpaceId && uniqueTableIds.length > 0) {
    return {
      OR: [
        { spaceId: normalizedSpaceId },
        { tables: { some: { tableId: { in: uniqueTableIds } } } },
      ],
    }
  }
  if (uniqueTableIds.length > 0) {
    return { tables: { some: { tableId: { in: uniqueTableIds } } } }
  }
  if (normalizedSpaceId) {
    return { spaceId: normalizedSpaceId }
  }
  // General whole-store reservation (no space and no individual tables assigned).
  return { spaceId: null, tables: { none: {} } }
}

// ============================================================================
// Store settings & context queries/mutations
// ============================================================================

export async function findStoreEventContextById(
  storeId: string
): Promise<StoreEventContextDTO | null> {
  const row = await prisma.store.findUnique({
    where: { id: storeId },
    select: storeEventContextSelect,
  })
  return row ? mapStoreEventContext(row) : null
}

export async function findStoreEventContextBySlug(
  slug: string
): Promise<StoreEventContextDTO | null> {
  const row = await prisma.store.findUnique({
    where: { slug },
    select: storeEventContextSelect,
  })
  return row ? mapStoreEventContext(row) : null
}

export async function getStoreEventSettings(
  storeId: string
): Promise<EventSettingsDTO | null> {
  const row = await prisma.store.findUnique({
    where: { id: storeId },
    select: eventSettingsSelect,
  })
  return row ? mapStoreEventSettings(row) : null
}

export async function updateStoreEventSettings(
  storeId: string,
  data: UpdateEventSettingsRecord
): Promise<EventSettingsDTO> {
  const updated = await prisma.store.update({
    where: { id: storeId },
    data: {
      eventsEnabled: data.eventsEnabled,
      eventBufferMinutes: data.eventBufferMinutes,
      eventDefaultHours: data.eventDefaultHours,
      eventMaxGuests: data.eventMaxGuests,
      eventDepositRequired: data.eventDepositRequired,
      eventDepositDefaultAmount: data.eventDepositDefaultAmount,
    },
    select: eventSettingsSelect,
  })
  return mapStoreEventSettings(updated)
}

// ============================================================================
// EventSpace CRUD (always scoped by storeId)
// ============================================================================

export async function listEventSpaces(
  storeId: string,
  options?: { activeOnly?: boolean }
): Promise<EventSpaceDTO[]> {
  const rows = await prisma.eventSpace.findMany({
    where: {
      storeId,
      ...(options?.activeOnly ? { isActive: true } : {}),
    },
    orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    select: eventSpaceSelect,
  })
  return rows.map(mapEventSpace)
}

export async function findEventSpaceById(
  storeId: string,
  spaceId: string
): Promise<EventSpaceDTO | null> {
  const row = await prisma.eventSpace.findFirst({
    where: { id: spaceId, storeId },
    select: eventSpaceSelect,
  })
  return row ? mapEventSpace(row) : null
}

export async function findEventSpaceByName(
  storeId: string,
  name: string,
  excludeSpaceId?: string
): Promise<{ id: string } | null> {
  return prisma.eventSpace.findFirst({
    where: {
      storeId,
      name: { equals: name, mode: 'insensitive' },
      ...(excludeSpaceId ? { id: { not: excludeSpaceId } } : {}),
    },
    select: { id: true },
  })
}

export async function createEventSpace(
  storeId: string,
  data: UpsertEventSpaceRecord
): Promise<EventSpaceDTO> {
  const created = await prisma.eventSpace.create({
    data: {
      storeId,
      name: data.name,
      capacity: data.capacity,
      description: data.description,
      isActive: data.isActive,
    },
    select: eventSpaceSelect,
  })
  return mapEventSpace(created)
}

export async function updateEventSpace(
  storeId: string,
  spaceId: string,
  data: UpsertEventSpaceRecord
): Promise<EventSpaceDTO | null> {
  const existing = await prisma.eventSpace.findFirst({
    where: { id: spaceId, storeId },
    select: { id: true },
  })
  if (!existing) return null

  const updated = await prisma.eventSpace.update({
    where: { id: existing.id },
    data: {
      name: data.name,
      capacity: data.capacity,
      description: data.description,
      isActive: data.isActive,
    },
    select: eventSpaceSelect,
  })
  return mapEventSpace(updated)
}

export async function deleteEventSpace(
  storeId: string,
  spaceId: string
): Promise<boolean> {
  const deleted = await prisma.eventSpace.deleteMany({
    where: { id: spaceId, storeId },
  })
  return deleted.count > 0
}

// ============================================================================
// StoreTable read queries (always scoped by storeId)
// ============================================================================

export async function listEventTables(
  storeId: string,
  options?: { activeOnly?: boolean }
): Promise<EventTableDTO[]> {
  const rows = await prisma.storeTable.findMany({
    where: {
      storeId,
      ...(options?.activeOnly
        ? { status: { not: TableStatus.INACTIVE } }
        : {}),
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: eventTableSelect,
  })
  return rows.map(mapEventTable)
}

export async function findEventTableById(
  storeId: string,
  tableId: string
): Promise<EventTableDTO | null> {
  const row = await prisma.storeTable.findFirst({
    where: { id: tableId, storeId },
    select: eventTableSelect,
  })
  return row ? mapEventTable(row) : null
}

export async function findEventTablesByIds(
  storeId: string,
  tableIds: readonly string[]
): Promise<EventTableDTO[]> {
  const uniqueIds = Array.from(
    new Set(tableIds.map((id) => id.trim()).filter((id) => id.length > 0))
  )
  if (uniqueIds.length === 0) return []

  const rows = await prisma.storeTable.findMany({
    where: {
      storeId,
      id: { in: uniqueIds },
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: eventTableSelect,
  })
  return rows.map(mapEventTable)
}

// ============================================================================
// EventReservation queries & mutations (always scoped by storeId)
// ============================================================================

export async function listEventReservations(
  storeId: string,
  filters?: EventReservationFilters
): Promise<EventReservationDTO[]> {
  const where: Prisma.EventReservationWhereInput = { storeId }

  if (filters?.status) {
    where.status = filters.status as PrismaEventReservationStatus
  }

  if (filters?.spaceId !== undefined && filters.spaceId !== null) {
    where.spaceId = filters.spaceId
  }

  if (filters?.dateFrom || filters?.dateTo) {
    const dateRange: Prisma.DateTimeFilter = {}
    if (filters.dateFrom) {
      const fromBounds = getEventDateUtcBounds(filters.dateFrom)
      if (fromBounds) dateRange.gte = fromBounds.start
    }
    if (filters.dateTo) {
      const toBounds = getEventDateUtcBounds(filters.dateTo)
      if (toBounds) dateRange.lte = toBounds.end
    }
    if (dateRange.gte || dateRange.lte) {
      where.eventDate = dateRange
    }
  }

  const trimmedSearch = filters?.search?.trim()
  if (trimmedSearch) {
    where.OR = [
      { customerName: { contains: trimmedSearch, mode: 'insensitive' } },
      { customerPhone: { contains: trimmedSearch, mode: 'insensitive' } },
      { eventType: { contains: trimmedSearch, mode: 'insensitive' } },
    ]
  }

  const rows = await prisma.eventReservation.findMany({
    where,
    orderBy: [{ eventDate: 'asc' }, { startTime: 'asc' }, { createdAt: 'desc' }],
    select: eventReservationSelect,
  })
  return rows.map(mapEventReservation)
}

export async function findEventReservationById(
  storeId: string,
  reservationId: string
): Promise<EventReservationDTO | null> {
  const row = await prisma.eventReservation.findFirst({
    where: { id: reservationId, storeId },
    select: eventReservationSelect,
  })
  return row ? mapEventReservation(row) : null
}

/**
 * Fetches all `CONFIRMED` reservations matching the same `storeId`, resource
 * (`spaceId` / `tableIds`), and calendar `eventDate` so the service layer can
 * evaluate schedule overlaps against the store's `eventBufferMinutes`.
 */
export async function findConfirmedReservationsForOverlapCheck(
  params: OverlapCheckQueryParams
): Promise<EventReservationDTO[]> {
  const bounds = getEventDateUtcBounds(params.eventDate)
  if (!bounds) return []

  const resourceWhere = buildOverlapResourceWhere(
    params.spaceId,
    params.tableIds
  )

  const rows = await prisma.eventReservation.findMany({
    where: {
      storeId: params.storeId,
      ...resourceWhere,
      status: PrismaEventReservationStatus.CONFIRMED,
      eventDate: {
        gte: bounds.start,
        lte: bounds.end,
      },
      ...(params.excludeReservationId
        ? { id: { not: params.excludeReservationId } }
        : {}),
    },
    orderBy: [{ startTime: 'asc' }],
    select: eventReservationSelect,
  })
  return rows.map(mapEventReservation)
}

/**
 * Returns ONLY non-PII confirmed time slots (`spaceId`, `tableIds`, `startTime`,
 * `endTime`) for public availability & combined table capacity calculation on a
 * given store and calendar date.
 */
export async function findConfirmedOccupiedTimeSlots(
  params: OccupiedSlotsQueryParams
): Promise<OccupiedTimeSlotDTO[]> {
  const bounds = getEventDateUtcBounds(params.eventDate)
  if (!bounds) return []

  const rows = await prisma.eventReservation.findMany({
    where: {
      storeId: params.storeId,
      ...(params.spaceId !== undefined ? { spaceId: params.spaceId } : {}),
      status: PrismaEventReservationStatus.CONFIRMED,
      eventDate: {
        gte: bounds.start,
        lte: bounds.end,
      },
    },
    orderBy: [{ startTime: 'asc' }],
    select: occupiedTimeSlotSelect,
  })
  return rows.map(mapOccupiedTimeSlot)
}

export async function createEventReservation(
  data: CreateEventReservationRecord
): Promise<EventReservationDTO> {
  const uniqueTableIds = Array.from(
    new Set(data.tableIds.map((id) => id.trim()).filter((id) => id.length > 0))
  )

  const created = await prisma.eventReservation.create({
    data: {
      storeId: data.storeId,
      spaceId: data.spaceId,
      tableId: uniqueTableIds.length === 1 ? uniqueTableIds[0] : null,
      ...(uniqueTableIds.length > 0
        ? {
            tables: {
              create: uniqueTableIds.map((tableId) => ({ tableId })),
            },
          }
        : {}),
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      eventType: data.eventType,
      eventDate: data.eventDate,
      startTime: data.startTime,
      endTime: data.endTime,
      guestCount: data.guestCount,
      notes: data.notes,
      depositAmount: data.depositAmount,
      depositPaid: data.depositPaid,
      status: data.status as PrismaEventReservationStatus,
    },
    select: eventReservationSelect,
  })
  return mapEventReservation(created)
}

export async function confirmEventReservationWithTables(
  storeId: string,
  reservationId: string,
  tableIds?: readonly string[]
): Promise<EventReservationDTO | null> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.eventReservation.findFirst({
      where: { id: reservationId, storeId },
      select: { id: true },
    })
    if (!existing) return null

    if (tableIds !== undefined) {
      const uniqueTableIds = Array.from(
        new Set(tableIds.map((id) => id.trim()).filter((id) => id.length > 0))
      )
      await tx.eventReservationTable.deleteMany({
        where: { reservationId: existing.id },
      })
      if (uniqueTableIds.length > 0) {
        await tx.eventReservationTable.createMany({
          data: uniqueTableIds.map((tableId) => ({
            reservationId: existing.id,
            tableId,
          })),
        })
      }

      const updated = await tx.eventReservation.update({
        where: { id: existing.id },
        data: {
          status: PrismaEventReservationStatus.CONFIRMED,
          tableId: uniqueTableIds.length === 1 ? uniqueTableIds[0] : null,
        },
        select: eventReservationSelect,
      })
      return mapEventReservation(updated)
    }

    const updated = await tx.eventReservation.update({
      where: { id: existing.id },
      data: {
        status: PrismaEventReservationStatus.CONFIRMED,
      },
      select: eventReservationSelect,
    })
    return mapEventReservation(updated)
  })
}

export async function replaceEventReservationTables(
  storeId: string,
  reservationId: string,
  tableIds: readonly string[]
): Promise<EventReservationDTO | null> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.eventReservation.findFirst({
      where: { id: reservationId, storeId },
      select: { id: true },
    })
    if (!existing) return null

    const uniqueTableIds = Array.from(
      new Set(tableIds.map((id) => id.trim()).filter((id) => id.length > 0))
    )

    await tx.eventReservationTable.deleteMany({
      where: { reservationId: existing.id },
    })
    if (uniqueTableIds.length > 0) {
      await tx.eventReservationTable.createMany({
        data: uniqueTableIds.map((tableId) => ({
          reservationId: existing.id,
          tableId,
        })),
      })
    }

    const updated = await tx.eventReservation.update({
      where: { id: existing.id },
      data: {
        tableId: uniqueTableIds.length === 1 ? uniqueTableIds[0] : null,
      },
      select: eventReservationSelect,
    })
    return mapEventReservation(updated)
  })
}

export async function updateEventReservationStatus(
  storeId: string,
  reservationId: string,
  status: EventReservationStatus
): Promise<EventReservationDTO | null> {
  const existing = await prisma.eventReservation.findFirst({
    where: { id: reservationId, storeId },
    select: { id: true },
  })
  if (!existing) return null

  const updated = await prisma.eventReservation.update({
    where: { id: existing.id },
    data: {
      status: status as PrismaEventReservationStatus,
    },
    select: eventReservationSelect,
  })
  return mapEventReservation(updated)
}

export async function updateEventReservationDeposit(
  storeId: string,
  reservationId: string,
  data: { depositAmount: number | null; depositPaid: boolean }
): Promise<EventReservationDTO | null> {
  const existing = await prisma.eventReservation.findFirst({
    where: { id: reservationId, storeId },
    select: { id: true },
  })
  if (!existing) return null

  const updated = await prisma.eventReservation.update({
    where: { id: existing.id },
    data: {
      depositAmount: data.depositAmount,
      depositPaid: data.depositPaid,
    },
    select: eventReservationSelect,
  })
  return mapEventReservation(updated)
}
