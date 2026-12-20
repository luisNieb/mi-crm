import { after } from 'next/server'

import { getMexicoDateKey } from '@/src/lib/date-mx'

import { notifyOwnerNewEventReservation } from './event.notifier'
import * as eventRepository from './event.repository'
import type {
  AssignTablesParsed,
  CreateManualEventReservationParsed,
  CreatePublicEventReservationParsed,
  EventSettingsParsed,
  EventSpaceParsed,
  UpdateEventDepositParsed,
  UpdateEventReservationStatusParsed,
} from './event.schemas'
import {
  EventDomainError,
  type EventAvailabilityDTO,
  type EventReservationDTO,
  type EventReservationFilters,
  type EventReservationSummaryDTO,
  type EventSettingsDTO,
  type EventSpaceDTO,
  type EventTableDTO,
  type PublicEventReservationResultDTO,
  type PublicStoreEventsOverviewDTO,
} from './event.types'
import {
  buildEventReservationWhatsAppMessage,
  buildEventReservationWhatsAppUrl,
  canTransitionEventStatus,
  computeAvailableTableCapacity,
  computeDefaultEndTime,
  computeEventReservationSummary,
  hasTimeOverlap,
  isPastCalendarDate,
  isPastDateTime,
  isValidTimeRange,
  isWithinOpeningHours,
  normalizeEventDateToUtc,
  normalizeTimeString,
  resolveOpeningHoursForDate,
  roundEventMoney,
} from './event-rules'

// ============================================================================
// Internal validation helpers
// ============================================================================

async function requireStoreContext(storeId: string) {
  const context = await eventRepository.findStoreEventContextById(storeId)
  if (!context) {
    throw new EventDomainError('STORE_NOT_FOUND', 'Tienda no encontrada.')
  }
  return context
}

async function resolveAndValidateSpace(params: {
  storeId: string
  spaceId: string | null | undefined
  guestCount: number
  requireActive: boolean
}): Promise<EventSpaceDTO | null> {
  if (!params.spaceId) return null

  const space = await eventRepository.findEventSpaceById(
    params.storeId,
    params.spaceId
  )
  if (!space) {
    throw new EventDomainError(
      'SPACE_NOT_FOUND',
      'El espacio seleccionado no existe en esta tienda.'
    )
  }

  if (params.requireActive && !space.isActive) {
    throw new EventDomainError(
      'SPACE_INACTIVE',
      `El espacio "${space.name}" no está disponible actualmente.`
    )
  }

  if (params.guestCount > space.capacity) {
    throw new EventDomainError(
      'CAPACITY_EXCEEDED',
      `El espacio "${space.name}" tiene una capacidad máxima de ${space.capacity} ${space.capacity === 1 ? 'persona' : 'personas'}.`
    )
  }

  return space
}

async function resolveAndValidateTables(params: {
  storeId: string
  tableIds: readonly string[] | undefined
  guestCount: number
  requireActive: boolean
}): Promise<EventTableDTO[]> {
  const uniqueIds = Array.from(
    new Set(
      (params.tableIds ?? [])
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    )
  )
  if (uniqueIds.length === 0) return []

  const tables = await eventRepository.findEventTablesByIds(
    params.storeId,
    uniqueIds
  )
  if (tables.length !== uniqueIds.length) {
    throw new EventDomainError(
      'TABLE_NOT_FOUND',
      'Una o más mesas seleccionadas no existen en esta tienda.'
    )
  }

  if (params.requireActive) {
    const inactive = tables.find((table) => !table.isActive)
    if (inactive) {
      throw new EventDomainError(
        'TABLE_INACTIVE',
        `La mesa "${inactive.name}" no está disponible actualmente.`
      )
    }
  }

  const combinedCapacity = tables.reduce(
    (sum, table) => sum + Math.max(0, table.capacity),
    0
  )
  if (params.guestCount > combinedCapacity) {
    const label =
      tables.length === 1
        ? `La mesa "${tables[0].name}" tiene una capacidad máxima`
        : `La capacidad combinada de las ${tables.length} mesas seleccionadas es`
    throw new EventDomainError(
      'CAPACITY_EXCEEDED',
      `${label} de ${combinedCapacity} ${combinedCapacity === 1 ? 'persona' : 'personas'} (necesitas espacio para ${params.guestCount}).`
    )
  }

  return tables
}

function validateStoreMaxGuests(
  guestCount: number,
  eventMaxGuests: number | null
): void {
  if (eventMaxGuests !== null && guestCount > eventMaxGuests) {
    throw new EventDomainError(
      'CAPACITY_EXCEEDED',
      `El número máximo permitido por evento es de ${eventMaxGuests} ${eventMaxGuests === 1 ? 'persona' : 'personas'}.`
    )
  }
}

async function assertNoConfirmedOverlap(params: {
  storeId: string
  spaceId: string | null
  tableIds?: readonly string[]
  eventDate: Date | string
  startTime: string
  endTime: string
  bufferMinutes: number
  excludeReservationId?: string
  audience?: 'owner' | 'public'
}): Promise<void> {
  const requestedTableIds = new Set(
    (params.tableIds ?? [])
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
  )

  const confirmedReservations =
    await eventRepository.findConfirmedReservationsForOverlapCheck({
      storeId: params.storeId,
      spaceId: params.spaceId,
      tableIds: Array.from(requestedTableIds),
      eventDate: params.eventDate,
      excludeReservationId: params.excludeReservationId,
    })

  for (const existing of confirmedReservations) {
    const overlaps = hasTimeOverlap(
      params.startTime,
      params.endTime,
      existing.startTime,
      existing.endTime,
      params.bufferMinutes
    )
    if (overlaps) {
      if (params.audience === 'public') {
        throw new EventDomainError(
          'SCHEDULE_CONFLICT',
          'Esa zona no está disponible en el horario seleccionado. Por favor elige otro horario o espacio.'
        )
      }

      const conflictingTableNames = existing.tables
        .filter(
          (table) =>
            requestedTableIds.size === 0 || requestedTableIds.has(table.id)
        )
        .map((table) => table.name)

      const resourceNames = [
        existing.spaceName,
        ...conflictingTableNames,
      ].filter((name): name is string => Boolean(name))

      const resourceLabel =
        resourceNames.length > 0
          ? ` en "${resourceNames.join(', ')}"`
          : ''
      const bufferLabel =
        params.bufferMinutes > 0
          ? ` (incluyendo ${params.bufferMinutes} min de margen)`
          : ''

      throw new EventDomainError(
        'SCHEDULE_CONFLICT',
        `Conflicto de horario${resourceLabel}: ya existe una reservación confirmada de ${existing.startTime} a ${existing.endTime} para ${existing.customerName}${bufferLabel}.`,
        {
          conflictingReservationId: existing.id,
          customerName: existing.customerName,
          startTime: existing.startTime,
          endTime: existing.endTime,
          spaceName: existing.spaceName,
          tableNames: existing.tables.map((table) => table.name),
        }
      )
    }
  }
}

// ============================================================================
// Store Event Settings
// ============================================================================

export async function getEventSettings(
  storeId: string
): Promise<EventSettingsDTO> {
  const settings = await eventRepository.getStoreEventSettings(storeId)
  if (!settings) {
    throw new EventDomainError('STORE_NOT_FOUND', 'Tienda no encontrada.')
  }
  return settings
}

export async function updateEventSettings(
  storeId: string,
  input: EventSettingsParsed
): Promise<EventSettingsDTO> {
  await requireStoreContext(storeId)

  const depositDefaultAmount =
    input.eventDepositDefaultAmount === undefined ||
    input.eventDepositDefaultAmount === null
      ? null
      : roundEventMoney(input.eventDepositDefaultAmount)

  return eventRepository.updateStoreEventSettings(storeId, {
    eventsEnabled: input.eventsEnabled,
    eventBufferMinutes: input.eventBufferMinutes,
    eventDefaultHours: input.eventDefaultHours,
    eventMaxGuests: input.eventMaxGuests ?? null,
    eventDepositRequired: input.eventDepositRequired,
    eventDepositDefaultAmount: depositDefaultAmount,
  })
}

// ============================================================================
// Public Store Events Overview
// ============================================================================

export async function getPublicStoreEventsOverview(
  storeSlug: string
): Promise<PublicStoreEventsOverviewDTO | null> {
  const context = await eventRepository.findStoreEventContextBySlug(storeSlug)
  if (!context) return null

  const [spaces, tables] = context.settings.eventsEnabled
    ? await Promise.all([
        eventRepository.listEventSpaces(context.storeId, { activeOnly: true }),
        eventRepository.listEventTables(context.storeId, { activeOnly: true }),
      ])
    : [[], []]

  return {
    ...context,
    spaces,
    tables,
  }
}

/**
 * Returns non-PII confirmed occupied time slots and store buffer minutes
 * for a given storefront slug, calendar date, and optional space/table.
 */
export async function getPublicEventAvailability(
  storeSlug: string,
  eventDate: string,
  _spaceId?: string | null,
  startTime?: string | null,
  endTime?: string | null
): Promise<EventAvailabilityDTO> {
  const store = await eventRepository.findStoreEventContextBySlug(storeSlug)
  if (!store) {
    throw new EventDomainError('STORE_NOT_FOUND', 'Tienda no encontrada.')
  }

  if (!store.settings.eventsEnabled) {
    throw new EventDomainError(
      'EVENTS_DISABLED',
      'Esta tienda no tiene habilitadas las reservaciones de eventos en este momento.'
    )
  }

  const normalizedDate = normalizeEventDateToUtc(eventDate)
  if (!normalizedDate) {
    throw new EventDomainError(
      'INVALID_DATE',
      'Selecciona una fecha válida para consultar disponibilidad.'
    )
  }

  const isPastDate = isPastCalendarDate(normalizedDate)
  const openingHours = resolveOpeningHoursForDate(
    store.businessHours,
    normalizedDate
  )

  if (isPastDate || openingHours.isClosed) {
    return {
      isClosed: openingHours.isClosed,
      openTime: openingHours.openTime,
      closeTime: openingHours.closeTime,
      bufferMinutes: store.settings.eventBufferMinutes,
      occupiedSlots: [],
      isPastDate,
      availableCapacity: null,
    }
  }

  // Fetch all non-PII confirmed slots for the date so callers can evaluate both
  // space conflicts and combined unbooked table capacity across active tables.
  const [occupiedSlots, activeTables] = await Promise.all([
    eventRepository.findConfirmedOccupiedTimeSlots({
      storeId: store.storeId,
      eventDate: normalizedDate,
    }),
    eventRepository.listEventTables(store.storeId, { activeOnly: true }),
  ])

  const normalizedStart = startTime ? normalizeTimeString(startTime) : null
  const normalizedEnd = endTime ? normalizeTimeString(endTime) : null

  const { availableCapacity } = computeAvailableTableCapacity({
    activeTables,
    occupiedSlots,
    startTime: normalizedStart,
    endTime: normalizedEnd,
    bufferMinutes: store.settings.eventBufferMinutes,
  })

  return {
    isClosed: false,
    openTime: openingHours.openTime,
    closeTime: openingHours.closeTime,
    bufferMinutes: store.settings.eventBufferMinutes,
    occupiedSlots,
    isPastDate: false,
    availableCapacity,
  }
}

// ============================================================================
// Event Spaces & Tables
// ============================================================================

export async function listEventTables(
  storeId: string,
  options?: { activeOnly?: boolean }
): Promise<EventTableDTO[]> {
  return eventRepository.listEventTables(storeId, options)
}

export async function listEventSpaces(
  storeId: string,
  options?: { activeOnly?: boolean }
): Promise<EventSpaceDTO[]> {
  return eventRepository.listEventSpaces(storeId, options)
}

export async function createEventSpace(
  storeId: string,
  input: EventSpaceParsed
): Promise<EventSpaceDTO> {
  await requireStoreContext(storeId)

  const duplicate = await eventRepository.findEventSpaceByName(
    storeId,
    input.name
  )
  if (duplicate) {
    throw new EventDomainError(
      'SPACE_DUPLICATE_NAME',
      `Ya existe un espacio llamado "${input.name}".`
    )
  }

  return eventRepository.createEventSpace(storeId, {
    name: input.name,
    capacity: input.capacity,
    description: input.description ?? null,
    isActive: input.isActive ?? true,
  })
}

export async function updateEventSpace(
  storeId: string,
  spaceId: string,
  input: EventSpaceParsed
): Promise<EventSpaceDTO> {
  const existing = await eventRepository.findEventSpaceById(storeId, spaceId)
  if (!existing) {
    throw new EventDomainError('SPACE_NOT_FOUND', 'Espacio no encontrado.')
  }

  const duplicate = await eventRepository.findEventSpaceByName(
    storeId,
    input.name,
    existing.id
  )
  if (duplicate) {
    throw new EventDomainError(
      'SPACE_DUPLICATE_NAME',
      `Ya existe un espacio llamado "${input.name}".`
    )
  }

  const updated = await eventRepository.updateEventSpace(storeId, existing.id, {
    name: input.name,
    capacity: input.capacity,
    description: input.description ?? null,
    isActive: input.isActive ?? existing.isActive,
  })
  if (!updated) {
    throw new EventDomainError('SPACE_NOT_FOUND', 'Espacio no encontrado.')
  }

  return updated
}

export async function deleteEventSpace(
  storeId: string,
  spaceId: string
): Promise<void> {
  const deleted = await eventRepository.deleteEventSpace(storeId, spaceId)
  if (!deleted) {
    throw new EventDomainError('SPACE_NOT_FOUND', 'Espacio no encontrado.')
  }
}

// ============================================================================
// Event Reservations Queries
// ============================================================================

export async function listEventReservations(
  storeId: string,
  filters?: EventReservationFilters
): Promise<EventReservationDTO[]> {
  return eventRepository.listEventReservations(storeId, filters)
}

export async function getEventReservationSummary(
  storeId: string,
  filters?: EventReservationFilters
): Promise<EventReservationSummaryDTO> {
  const reservations = await eventRepository.listEventReservations(
    storeId,
    filters
  )
  return computeEventReservationSummary(reservations, getMexicoDateKey())
}

export async function getEventReservationById(
  storeId: string,
  reservationId: string
): Promise<EventReservationDTO> {
  const reservation = await eventRepository.findEventReservationById(
    storeId,
    reservationId
  )
  if (!reservation) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }
  return reservation
}

// ============================================================================
// Event Reservations Use-Cases
// ============================================================================

/**
 * Creates a public event reservation request:
 * - Verifies `eventsEnabled`
 * - Validates `eventMaxGuests` and selected `EventSpace` capacity
 * - Defaults `endTime` using `eventDefaultHours` when omitted
 * - Defaults `depositAmount` when `eventDepositRequired` is true
 * - Persists as `PENDING`
 * - Builds the formatted WhatsApp handoff message & URL
 */
export async function createPublicEventReservation(
  input: CreatePublicEventReservationParsed
): Promise<PublicEventReservationResultDTO> {
  const store = await eventRepository.findStoreEventContextBySlug(
    input.storeSlug
  )
  if (!store) {
    throw new EventDomainError('STORE_NOT_FOUND', 'Tienda no encontrada.')
  }

  if (!store.settings.eventsEnabled) {
    throw new EventDomainError(
      'EVENTS_DISABLED',
      'Esta tienda no tiene habilitadas las reservaciones de eventos en este momento.'
    )
  }

  const eventDate = normalizeEventDateToUtc(input.eventDate)
  if (!eventDate) {
    throw new EventDomainError(
      'INVALID_DATE',
      'Selecciona una fecha válida para tu evento.'
    )
  }

  const normalizedStartTime = normalizeTimeString(input.startTime)
  if (!normalizedStartTime) {
    throw new EventDomainError(
      'INVALID_TIME_RANGE',
      'El horario de inicio no es válido.'
    )
  }

  if (isPastDateTime(eventDate, normalizedStartTime)) {
    throw new EventDomainError(
      'PAST_DATE_TIME',
      'No es posible reservar en una fecha u horario que ya pasó.'
    )
  }

  const openingHours = resolveOpeningHoursForDate(
    store.businessHours,
    eventDate
  )
  if (openingHours.isClosed) {
    throw new EventDomainError(
      'STORE_CLOSED',
      'La tienda no abre este día. Por favor elige otra fecha.'
    )
  }

  const rawEndTime =
    input.endTime ??
    computeDefaultEndTime(
      normalizedStartTime,
      store.settings.eventDefaultHours,
      openingHours.closeTime
    )
  const endTime = rawEndTime ? normalizeTimeString(rawEndTime) : null

  if (!endTime || !isValidTimeRange(normalizedStartTime, endTime)) {
    throw new EventDomainError(
      'INVALID_TIME_RANGE',
      'El horario del evento no es válido. La hora de fin debe ser posterior a la hora de inicio.'
    )
  }

  if (
    !isWithinOpeningHours(
      normalizedStartTime,
      endTime,
      openingHours.openTime,
      openingHours.closeTime
    )
  ) {
    throw new EventDomainError(
      'OUTSIDE_OPENING_HOURS',
      openingHours.openTime && openingHours.closeTime
        ? `El horario debe estar dentro del horario de atención (${openingHours.openTime} a ${openingHours.closeTime}).`
        : 'El horario seleccionado está fuera del horario de atención de la tienda.'
    )
  }

  validateStoreMaxGuests(input.guestCount, store.settings.eventMaxGuests)

  const space = await resolveAndValidateSpace({
    storeId: store.storeId,
    spaceId: input.spaceId?.trim() || null,
    guestCount: input.guestCount,
    requireActive: true,
  })

  const tables = await resolveAndValidateTables({
    storeId: store.storeId,
    tableIds: input.tableIds,
    guestCount: input.guestCount,
    requireActive: true,
  })

  // When the customer does not assign specific tables (default public flow),
  // validate guestCount against the combined capacity of unbooked active tables.
  if (tables.length === 0) {
    const activeTables = await eventRepository.listEventTables(store.storeId, {
      activeOnly: true,
    })
    if (activeTables.length > 0) {
      const occupiedSlots =
        await eventRepository.findConfirmedOccupiedTimeSlots({
          storeId: store.storeId,
          eventDate,
        })
      const { availableCapacity } = computeAvailableTableCapacity({
        activeTables,
        occupiedSlots,
        startTime: normalizedStartTime,
        endTime,
        bufferMinutes: store.settings.eventBufferMinutes,
      })

      if (availableCapacity !== null && input.guestCount > availableCapacity) {
        if (availableCapacity <= 0) {
          throw new EventDomainError(
            'SCHEDULE_CONFLICT',
            'No hay capacidad disponible en mesas para el horario seleccionado. Por favor elige otro horario.'
          )
        }
        throw new EventDomainError(
          'CAPACITY_EXCEEDED',
          `La capacidad disponible en mesas para este horario es de ${availableCapacity} ${availableCapacity === 1 ? 'persona' : 'personas'}.`
        )
      }
    }
  }

  await assertNoConfirmedOverlap({
    storeId: store.storeId,
    spaceId: space?.id ?? null,
    tableIds: tables.map((table) => table.id),
    eventDate,
    startTime: normalizedStartTime,
    endTime,
    bufferMinutes: store.settings.eventBufferMinutes,
    audience: 'public',
  })

  const defaultDepositAmount =
    store.settings.eventDepositRequired &&
    store.settings.eventDepositDefaultAmount !== null
      ? roundEventMoney(store.settings.eventDepositDefaultAmount)
      : null

  const reservation = await eventRepository.createEventReservation({
    storeId: store.storeId,
    spaceId: space?.id ?? null,
    tableIds: tables.map((table) => table.id),
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    eventType: input.eventType,
    eventDate,
    startTime: normalizedStartTime,
    endTime,
    guestCount: input.guestCount,
    notes: input.notes ?? null,
    depositAmount: defaultDepositAmount,
    depositPaid: false,
    status: 'PENDING',
  })

  try {
    after(async () => {
      await notifyOwnerNewEventReservation(store.storeId, reservation)
    })
  } catch {
    // Fallback outside Next.js request scope (e.g., tests or CLI scripts).
    void notifyOwnerNewEventReservation(store.storeId, reservation)
  }

  const whatsappMessage = buildEventReservationWhatsAppMessage({
    storeName: store.storeName,
    customerName: reservation.customerName,
    customerPhone: reservation.customerPhone,
    eventType: reservation.eventType,
    eventDate: reservation.eventDate,
    startTime: reservation.startTime,
    endTime: reservation.endTime,
    guestCount: reservation.guestCount,
    spaceName: reservation.spaceName,
    tableNames: reservation.tables.map((table) => table.name),
    depositRequired: store.settings.eventDepositRequired,
    depositAmount: reservation.depositAmount,
    notes: reservation.notes,
  })

  const whatsappUrl = store.whatsappEnabled
    ? buildEventReservationWhatsAppUrl(store.whatsappNumber, whatsappMessage)
    : null

  return {
    reservation,
    whatsappMessage,
    whatsappUrl,
  }
}

/**
 * Creates a reservation manually from the owner dashboard.
 * When created directly as `CONFIRMED`, validates against overlapping confirmed bookings.
 */
export async function createManualEventReservation(
  storeId: string,
  input: CreateManualEventReservationParsed
): Promise<EventReservationDTO> {
  const store = await requireStoreContext(storeId)

  const eventDate = normalizeEventDateToUtc(input.eventDate)
  if (!eventDate) {
    throw new EventDomainError(
      'INVALID_DATE',
      'Selecciona una fecha válida para el evento.'
    )
  }

  const normalizedStartTime = normalizeTimeString(input.startTime)
  const normalizedEndTime = normalizeTimeString(input.endTime)

  if (
    !normalizedStartTime ||
    !normalizedEndTime ||
    !isValidTimeRange(normalizedStartTime, normalizedEndTime)
  ) {
    throw new EventDomainError(
      'INVALID_TIME_RANGE',
      'La hora de fin debe ser posterior a la hora de inicio.'
    )
  }

  validateStoreMaxGuests(input.guestCount, store.settings.eventMaxGuests)

  const space = await resolveAndValidateSpace({
    storeId: store.storeId,
    spaceId: input.spaceId?.trim() || null,
    guestCount: input.guestCount,
    requireActive: false,
  })

  const tables = await resolveAndValidateTables({
    storeId: store.storeId,
    tableIds: input.tableIds,
    guestCount: input.guestCount,
    requireActive: true,
  })

  const status = input.status ?? 'PENDING'

  if (status !== 'CANCELLED') {
    await assertNoConfirmedOverlap({
      storeId: store.storeId,
      spaceId: space?.id ?? null,
      tableIds: tables.map((table) => table.id),
      eventDate,
      startTime: normalizedStartTime,
      endTime: normalizedEndTime,
      bufferMinutes: store.settings.eventBufferMinutes,
      audience: 'owner',
    })
  }

  let depositAmount: number | null
  if (input.depositAmount !== undefined) {
    depositAmount =
      input.depositAmount === null ? null : roundEventMoney(input.depositAmount)
  } else if (
    store.settings.eventDepositRequired &&
    store.settings.eventDepositDefaultAmount !== null
  ) {
    depositAmount = roundEventMoney(store.settings.eventDepositDefaultAmount)
  } else {
    depositAmount = null
  }

  return eventRepository.createEventReservation({
    storeId: store.storeId,
    spaceId: space?.id ?? null,
    tableIds: tables.map((table) => table.id),
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    eventType: input.eventType,
    eventDate,
    startTime: normalizedStartTime,
    endTime: normalizedEndTime,
    guestCount: input.guestCount,
    notes: input.notes ?? null,
    depositAmount,
    depositPaid: input.depositPaid ?? false,
    status,
  })
}

/**
 * Confirms a reservation (optionally assigning joined tables at confirmation
 * time) after validating combined table capacity and schedule overlaps against
 * all `CONFIRMED` reservations using `eventBufferMinutes`.
 */
export async function confirmEventReservation(
  storeId: string,
  reservationId: string,
  tableIds?: readonly string[]
): Promise<EventReservationDTO> {
  if (tableIds === undefined) {
    return updateEventReservationStatus(storeId, {
      reservationId,
      status: 'CONFIRMED',
    })
  }

  const existing = await eventRepository.findEventReservationById(
    storeId,
    reservationId
  )
  if (!existing) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }

  if (
    existing.status !== 'CONFIRMED' &&
    !canTransitionEventStatus(existing.status, 'CONFIRMED')
  ) {
    throw new EventDomainError(
      'INVALID_STATUS_TRANSITION',
      'No es posible confirmar la reservación desde su estado actual.'
    )
  }

  const validatedTables = await resolveAndValidateTables({
    storeId,
    tableIds,
    guestCount: existing.guestCount,
    requireActive: true,
  })

  const settings = await getEventSettings(storeId)
  await assertNoConfirmedOverlap({
    storeId,
    spaceId: existing.spaceId,
    tableIds: validatedTables.map((table) => table.id),
    eventDate: existing.eventDate,
    startTime: existing.startTime,
    endTime: existing.endTime,
    bufferMinutes: settings.eventBufferMinutes,
    excludeReservationId: existing.id,
    audience: 'owner',
  })

  const updated = await eventRepository.confirmEventReservationWithTables(
    storeId,
    existing.id,
    validatedTables.map((table) => table.id)
  )
  if (!updated) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }
  return updated
}

/**
 * Assigns or updates the joined tables on an existing reservation, validating
 * combined capacity and confirmed schedule overlaps.
 */
export async function assignEventReservationTables(
  storeId: string,
  input: AssignTablesParsed
): Promise<EventReservationDTO> {
  const existing = await eventRepository.findEventReservationById(
    storeId,
    input.reservationId
  )
  if (!existing) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }

  const validatedTables = await resolveAndValidateTables({
    storeId,
    tableIds: input.tableIds,
    guestCount: existing.guestCount,
    requireActive: true,
  })

  if (existing.status !== 'CANCELLED') {
    const settings = await getEventSettings(storeId)
    await assertNoConfirmedOverlap({
      storeId,
      spaceId: existing.spaceId,
      tableIds: validatedTables.map((table) => table.id),
      eventDate: existing.eventDate,
      startTime: existing.startTime,
      endTime: existing.endTime,
      bufferMinutes: settings.eventBufferMinutes,
      excludeReservationId: existing.id,
      audience: 'owner',
    })
  }

  const updated = await eventRepository.replaceEventReservationTables(
    storeId,
    existing.id,
    validatedTables.map((table) => table.id)
  )
  if (!updated) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }
  return updated
}

/**
 * Transitions a reservation's status, enforcing allowed lifecycle rules and
 * schedule overlap checks whenever transitioning to `CONFIRMED`.
 */
export async function updateEventReservationStatus(
  storeId: string,
  input: UpdateEventReservationStatusParsed
): Promise<EventReservationDTO> {
  const existing = await eventRepository.findEventReservationById(
    storeId,
    input.reservationId
  )
  if (!existing) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }

  if (existing.status === input.status) {
    return existing
  }

  if (!canTransitionEventStatus(existing.status, input.status)) {
    throw new EventDomainError(
      'INVALID_STATUS_TRANSITION',
      'No es posible cambiar la reservación al estado seleccionado.'
    )
  }

  if (input.status === 'CONFIRMED') {
    const settings = await getEventSettings(storeId)
    await assertNoConfirmedOverlap({
      storeId,
      spaceId: existing.spaceId,
      tableIds: existing.tables.map((table) => table.id),
      eventDate: existing.eventDate,
      startTime: existing.startTime,
      endTime: existing.endTime,
      bufferMinutes: settings.eventBufferMinutes,
      excludeReservationId: existing.id,
      audience: 'owner',
    })
  }

  const updated = await eventRepository.updateEventReservationStatus(
    storeId,
    existing.id,
    input.status
  )
  if (!updated) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }

  return updated
}

/**
 * Updates a reservation's deposit amount and paid flag.
 */
export async function updateEventDeposit(
  storeId: string,
  input: UpdateEventDepositParsed
): Promise<EventReservationDTO> {
  const existing = await eventRepository.findEventReservationById(
    storeId,
    input.reservationId
  )
  if (!existing) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }

  const nextDepositAmount =
    input.depositAmount === undefined
      ? existing.depositAmount
      : input.depositAmount === null
        ? null
        : roundEventMoney(input.depositAmount)

  const updated = await eventRepository.updateEventReservationDeposit(
    storeId,
    existing.id,
    {
      depositAmount: nextDepositAmount,
      depositPaid: input.depositPaid,
    }
  )
  if (!updated) {
    throw new EventDomainError(
      'RESERVATION_NOT_FOUND',
      'Reservación no encontrada.'
    )
  }

  return updated
}
