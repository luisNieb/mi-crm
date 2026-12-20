import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'
import {
  parseWeeklyBusinessHours,
  type BusinessHoursDayKey,
} from '@/src/modules/storefront/business-hours'

import type {
  EventReservationDTO,
  EventReservationStatus,
  EventReservationSummaryDTO,
  OccupiedTimeSlotDTO,
} from './event.types'

const FLEXIBLE_TIME_PATTERN = /^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?$/
const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/
const MINUTES_PER_DAY = 24 * 60

/**
 * Normalizes a 24-hour clock string (e.g. `"9:00"`, `"09:00"`, `"09:00:00"`)
 * into canonical zero-padded `"HH:mm"` format. Returns `null` if invalid.
 */
export function normalizeTimeString(time: string): string | null {
  if (typeof time !== 'string') return null
  const match = FLEXIBLE_TIME_PATTERN.exec(time.trim())
  if (!match) return null

  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) return null
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) return null

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/**
 * Converts a 24-hour clock string (`"9:00"` or `"09:00"`) into minutes since
 * midnight (`0`–`1439`). Returns `null` when invalid.
 */
export function parseTimeToMinutes(time: string): number | null {
  const normalized = normalizeTimeString(time)
  if (!normalized) return null

  const hours = Number(normalized.slice(0, 2))
  const minutes = Number(normalized.slice(3, 5))
  return hours * 60 + minutes
}

/**
 * Formats minutes since midnight (`0`–`1439`) back to `"HH:mm"`.
 */
export function formatMinutesToTime(totalMinutes: number): string | null {
  if (
    !Number.isInteger(totalMinutes) ||
    totalMinutes < 0 ||
    totalMinutes >= MINUTES_PER_DAY
  ) {
    return null
  }
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/**
 * Checks that both `startTime` and `endTime` are valid `"HH:mm"` strings
 * and that `endTime` is strictly later than `startTime` on the same day.
 */
export function isValidTimeRange(startTime: string, endTime: string): boolean {
  const startMinutes = parseTimeToMinutes(startTime)
  const endMinutes = parseTimeToMinutes(endTime)
  if (startMinutes === null || endMinutes === null) return false
  return startMinutes < endMinutes
}

/**
 * Computes a default end time by adding `defaultHours` to `startTime`.
 * Caps at `closeTime` (when provided and after `startTime`) or `"23:59"`.
 */
export function computeDefaultEndTime(
  startTime: string,
  defaultHours: number,
  closeTime?: string | null
): string | null {
  const startMinutes = parseTimeToMinutes(startTime)
  if (startMinutes === null) return null

  const safeHours = Number.isFinite(defaultHours)
    ? Math.max(1, Math.round(defaultHours))
    : 3

  let maxEndMinutes = MINUTES_PER_DAY - 1
  if (closeTime) {
    const closeMinutes = parseTimeToMinutes(closeTime)
    if (closeMinutes !== null && closeMinutes > startMinutes) {
      maxEndMinutes = Math.min(maxEndMinutes, closeMinutes)
    }
  }

  const candidate = Math.min(startMinutes + safeHours * 60, maxEndMinutes)
  if (candidate <= startMinutes) return null

  return formatMinutesToTime(candidate)
}

export interface ResolvedDayOpeningHours {
  isClosed: boolean
  openTime: string | null
  closeTime: string | null
}

/**
 * Resolves a store's opening hours `{ isClosed, openTime, closeTime }` for a
 * specific calendar `eventDate` using the store's `WeeklyBusinessHours` structure.
 *
 * - When the store has no business hours configured, returns
 *   `{ isClosed: false, openTime: null, closeTime: null }` (unrestricted).
 * - For overnight schedules (`close < open`), caps same-day `closeTime` at `"23:59"`.
 */
export function resolveOpeningHoursForDate(
  businessHours: unknown,
  eventDate: string | Date
): ResolvedDayOpeningHours {
  const schedule = parseWeeklyBusinessHours(businessHours)
  if (!schedule) {
    return { isClosed: false, openTime: null, closeTime: null }
  }

  const dateKey = extractCalendarDateKey(eventDate)
  if (!dateKey) {
    return { isClosed: false, openTime: null, closeTime: null }
  }

  const [year, month, day] = dateKey.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  const dayKey = String(weekday) as BusinessHoursDayKey
  const dayConfig = schedule[dayKey]

  if (!dayConfig || !dayConfig.enabled) {
    return { isClosed: true, openTime: null, closeTime: null }
  }

  const openMinutes = parseTimeToMinutes(dayConfig.open)
  const closeMinutes = parseTimeToMinutes(dayConfig.close)
  if (
    openMinutes === null ||
    closeMinutes === null ||
    openMinutes === closeMinutes
  ) {
    return { isClosed: true, openTime: null, closeTime: null }
  }

  // Same-day event reservations end at most at 23:59 when a store runs overnight.
  const effectiveCloseTime =
    closeMinutes < openMinutes ? '23:59' : dayConfig.close

  return {
    isClosed: false,
    openTime: dayConfig.open,
    closeTime: effectiveCloseTime,
  }
}

/**
 * Checks whether `[startTime, endTime]` is a valid time range that falls
 * completely inside `[openTime, closeTime]`.
 *
 * When `openTime` or `closeTime` is `null` (store has no configured schedule),
 * any valid same-day time range is allowed.
 */
export function isWithinOpeningHours(
  startTime: string,
  endTime: string,
  openTime: string | null,
  closeTime: string | null
): boolean {
  if (!isValidTimeRange(startTime, endTime)) return false
  if (openTime === null || closeTime === null) return true

  const startMinutes = parseTimeToMinutes(startTime)
  const endMinutes = parseTimeToMinutes(endTime)
  const openMinutes = parseTimeToMinutes(openTime)
  const closeMinutes = parseTimeToMinutes(closeTime)

  if (
    startMinutes === null ||
    endMinutes === null ||
    openMinutes === null ||
    closeMinutes === null ||
    openMinutes === closeMinutes
  ) {
    return false
  }

  const effectiveCloseMinutes =
    closeMinutes < openMinutes ? MINUTES_PER_DAY - 1 : closeMinutes

  return startMinutes >= openMinutes && endMinutes <= effectiveCloseMinutes
}

/**
 * Generates selectable `"HH:mm"` time slots at `stepMinutes` intervals within
 * `[openTime, closeTime]` (inclusive of `closeTime` so closing time is always
 * selectable as an end time).
 *
 * When `openTime`/`closeTime` are omitted (`null`), defaults to `00:00`–`23:30`.
 */
export function generateTimeSlots(
  openTime: string | null,
  closeTime: string | null,
  stepMinutes = 30
): string[] {
  const safeStep = Number.isInteger(stepMinutes)
    ? Math.max(5, Math.min(120, stepMinutes))
    : 30

  let startMinutes = 0
  let endMinutes = MINUTES_PER_DAY - safeStep

  if (openTime !== null && closeTime !== null) {
    const parsedOpen = parseTimeToMinutes(openTime)
    const parsedClose = parseTimeToMinutes(closeTime)
    if (
      parsedOpen === null ||
      parsedClose === null ||
      parsedOpen === parsedClose
    ) {
      return []
    }
    startMinutes = parsedOpen
    endMinutes =
      parsedClose < parsedOpen ? MINUTES_PER_DAY - 1 : parsedClose
  }

  const slots: string[] = []
  for (let current = startMinutes; current <= endMinutes; current += safeStep) {
    const formatted = formatMinutesToTime(current)
    if (formatted) slots.push(formatted)
  }

  const exactClose = formatMinutesToTime(endMinutes)
  if (exactClose && slots[slots.length - 1] !== exactClose) {
    slots.push(exactClose)
  }

  return slots
}

function getLocalNowParts(
  now: Date = new Date(),
  timeZone: string = MEXICO_TIME_ZONE
): { dateKey: string; currentMinutes: number } {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  const parts = formatter.formatToParts(now)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '00'

  const year = pick('year')
  const month = pick('month')
  const day = pick('day')
  const hour = Number(pick('hour')) % 24
  const minute = Number(pick('minute'))

  return {
    dateKey: `${year}-${month}-${day}`,
    currentMinutes: hour * 60 + minute,
  }
}

/**
 * Returns `true` when `eventDate` is strictly earlier than today in `timeZone`
 * (defaults to `America/Mexico_City`).
 */
export function isPastCalendarDate(
  eventDate: string | Date,
  now: Date = new Date(),
  timeZone: string = MEXICO_TIME_ZONE
): boolean {
  const eventDateKey = extractCalendarDateKey(eventDate)
  if (!eventDateKey) return false

  const { dateKey: todayDateKey } = getLocalNowParts(now, timeZone)
  return eventDateKey < todayDateKey
}

/**
 * Returns `true` when `eventDate` is in the past OR when `eventDate` is today
 * and `startTime` is at or before the current local time in `timeZone`
 * (defaults to `America/Mexico_City`).
 */
export function isPastDateTime(
  eventDate: string | Date,
  startTime: string,
  now: Date = new Date(),
  timeZone: string = MEXICO_TIME_ZONE
): boolean {
  const eventDateKey = extractCalendarDateKey(eventDate)
  const startMinutes = parseTimeToMinutes(startTime)
  if (!eventDateKey || startMinutes === null) return false

  const { dateKey: todayDateKey, currentMinutes } = getLocalNowParts(
    now,
    timeZone
  )

  if (eventDateKey < todayDateKey) return true
  if (eventDateKey > todayDateKey) return false
  return startMinutes <= currentMinutes
}

/**
 * Generates selectable `"HH:mm"` start-time options strictly within
 * `[openTime, closeTime)`:
 * - When `eventDate` is in the past: returns `[]`.
 * - When `eventDate` is today: filters out any slot `<= currentTime`, rounding
 *   up to the next `stepMinutes` interval in `timeZone`.
 * - When `eventDate` is in the future: returns all start slots within opening hours.
 */
export function generateAvailableStartSlots(
  openTime: string | null,
  closeTime: string | null,
  eventDate: string | Date,
  now: Date = new Date(),
  stepMinutes = 30,
  timeZone: string = MEXICO_TIME_ZONE
): string[] {
  const eventDateKey = extractCalendarDateKey(eventDate)
  if (!eventDateKey) return []

  const safeStep = Number.isInteger(stepMinutes)
    ? Math.max(5, Math.min(120, stepMinutes))
    : 30

  const { dateKey: todayDateKey, currentMinutes } = getLocalNowParts(
    now,
    timeZone
  )

  if (eventDateKey < todayDateKey) return []

  const allSlots = generateTimeSlots(openTime, closeTime, safeStep)
  const startCandidates = allSlots.slice(0, -1)

  if (eventDateKey > todayDateKey) {
    return startCandidates
  }

  const nextIntervalMinutes =
    (Math.floor(currentMinutes / safeStep) + 1) * safeStep

  return startCandidates.filter((slot) => {
    const slotMinutes = parseTimeToMinutes(slot)
    return slotMinutes !== null && slotMinutes >= nextIntervalMinutes
  })
}

function resolveMinutes(value: string | number): number | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value >= MINUTES_PER_DAY) {
      return null
    }
    return value
  }
  return parseTimeToMinutes(value)
}

/**
 * Determines whether two same-day intervals `[aStart, aEnd]` and `[bStart, bEnd]`
 * overlap or violate the required `bufferMinutes` gap between consecutive events.
 *
 * Adjacent events separated by exactly `bufferMinutes` do NOT overlap.
 */
export function hasTimeOverlap(
  aStart: string | number,
  aEnd: string | number,
  bStart: string | number,
  bEnd: string | number,
  bufferMinutes = 0
): boolean {
  const aStartMin = resolveMinutes(aStart)
  const aEndMin = resolveMinutes(aEnd)
  const bStartMin = resolveMinutes(bStart)
  const bEndMin = resolveMinutes(bEnd)

  if (
    aStartMin === null ||
    aEndMin === null ||
    bStartMin === null ||
    bEndMin === null
  ) {
    return false
  }
  if (aStartMin >= aEndMin || bStartMin >= bEndMin) {
    return false
  }

  const safeBuffer = Number.isFinite(bufferMinutes)
    ? Math.max(0, Math.floor(bufferMinutes))
    : 0

  return aStartMin < bEndMin + safeBuffer && bStartMin < aEndMin + safeBuffer
}

/**
 * Computes the combined seating capacity of active tables not booked by any
 * overlapping confirmed reservation in `[startTime, endTime]` (respecting
 * `bufferMinutes`).
 *
 * - Returns `availableCapacity: null` when the store has no active tables.
 * - When `startTime` or `endTime` is omitted/invalid, returns the total
 *   capacity across all active tables with `bookedTableIds: []`.
 */
export function computeAvailableTableCapacity(params: {
  activeTables: readonly { id: string; capacity: number }[]
  occupiedSlots: readonly OccupiedTimeSlotDTO[]
  startTime: string | null
  endTime: string | null
  bufferMinutes: number
}): {
  availableCapacity: number | null
  bookedTableIds: string[]
} {
  if (params.activeTables.length === 0) {
    return { availableCapacity: null, bookedTableIds: [] }
  }

  const bookedSet = new Set<string>()
  const hasRange =
    params.startTime !== null &&
    params.endTime !== null &&
    isValidTimeRange(params.startTime, params.endTime)

  if (hasRange && params.startTime && params.endTime) {
    for (const slot of params.occupiedSlots) {
      if (slot.tableIds.length === 0) continue
      if (
        hasTimeOverlap(
          params.startTime,
          params.endTime,
          slot.startTime,
          slot.endTime,
          params.bufferMinutes
        )
      ) {
        for (const tableId of slot.tableIds) {
          bookedSet.add(tableId)
        }
      }
    }
  }

  let availableCapacity = 0
  for (const table of params.activeTables) {
    if (!bookedSet.has(table.id)) {
      availableCapacity += Math.max(0, table.capacity)
    }
  }

  return {
    availableCapacity,
    bookedTableIds: Array.from(bookedSet),
  }
}

/**
 * Extracts and validates a canonical `YYYY-MM-DD` calendar date key from a
 * `YYYY-MM-DD` string, ISO 8601 timestamp, or `Date` instance.
 */
export function extractCalendarDateKey(value: string | Date): string | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return value.toISOString().slice(0, 10)
  }

  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  const match = DATE_KEY_PATTERN.exec(trimmed)
  if (!match) return null

  // If there are characters after YYYY-MM-DD, ensure the full string is a valid ISO date.
  if (trimmed.length > 10) {
    const parsedFull = new Date(trimmed)
    if (Number.isNaN(parsedFull.getTime())) return null
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const probe = new Date(Date.UTC(year, month - 1, day))

  const isRealDate =
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day

  if (!isRealDate) return null

  return `${match[1]}-${match[2]}-${match[3]}`
}

/**
 * Normalizes a calendar date input to UTC midnight (`YYYY-MM-DDT00:00:00.000Z`)
 * so event calendar dates never shift across server timezones.
 */
export function normalizeEventDateToUtc(value: string | Date): Date | null {
  const dateKey = extractCalendarDateKey(value)
  if (!dateKey) return null
  return new Date(`${dateKey}T00:00:00.000Z`)
}

/**
 * Returns the inclusive UTC day bounds (`00:00:00.000Z` to `23:59:59.999Z`)
 * for querying all reservations scheduled on the same calendar date.
 */
export function getEventDateUtcBounds(
  value: string | Date
): { dateKey: string; start: Date; end: Date } | null {
  const dateKey = extractCalendarDateKey(value)
  if (!dateKey) return null

  return {
    dateKey,
    start: new Date(`${dateKey}T00:00:00.000Z`),
    end: new Date(`${dateKey}T23:59:59.999Z`),
  }
}

/**
 * Validates allowed reservation lifecycle transitions.
 */
export function canTransitionEventStatus(
  currentStatus: EventReservationStatus,
  nextStatus: EventReservationStatus
): boolean {
  if (currentStatus === nextStatus) return true

  switch (currentStatus) {
    case 'PENDING':
      return nextStatus === 'CONFIRMED' || nextStatus === 'CANCELLED'
    case 'CONFIRMED':
      return (
        nextStatus === 'COMPLETED' ||
        nextStatus === 'CANCELLED' ||
        nextStatus === 'PENDING'
      )
    case 'CANCELLED':
      return nextStatus === 'PENDING' || nextStatus === 'CONFIRMED'
    case 'COMPLETED':
      return false
  }
}

export function roundEventMoney(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100
}

/**
 * Pure aggregator that computes dashboard metrics from a list of reservation DTOs.
 */
export function computeEventReservationSummary(
  reservations: readonly EventReservationDTO[],
  todayDateKey: string = new Date().toISOString().slice(0, 10)
): EventReservationSummaryDTO {
  let pendingCount = 0
  let confirmedCount = 0
  let cancelledCount = 0
  let completedCount = 0
  let upcomingConfirmedCount = 0
  let totalGuestsConfirmed = 0
  let totalDepositsExpected = 0
  let totalDepositsCollected = 0

  for (const reservation of reservations) {
    switch (reservation.status) {
      case 'PENDING':
        pendingCount += 1
        break
      case 'CONFIRMED':
        confirmedCount += 1
        totalGuestsConfirmed += reservation.guestCount
        if (reservation.eventDate.slice(0, 10) >= todayDateKey) {
          upcomingConfirmedCount += 1
        }
        break
      case 'CANCELLED':
        cancelledCount += 1
        break
      case 'COMPLETED':
        completedCount += 1
        totalGuestsConfirmed += reservation.guestCount
        break
    }

    if (
      reservation.status !== 'CANCELLED' &&
      reservation.depositAmount !== null &&
      reservation.depositAmount > 0
    ) {
      totalDepositsExpected += reservation.depositAmount
      if (reservation.depositPaid) {
        totalDepositsCollected += reservation.depositAmount
      }
    }
  }

  return {
    total: reservations.length,
    pendingCount,
    confirmedCount,
    cancelledCount,
    completedCount,
    upcomingConfirmedCount,
    totalGuestsConfirmed,
    totalDepositsExpected: roundEventMoney(totalDepositsExpected),
    totalDepositsCollected: roundEventMoney(totalDepositsCollected),
  }
}

function formatEventDateForDisplay(dateInput: string | Date): string {
  const dateKey = extractCalendarDateKey(dateInput)
  if (!dateKey) return String(dateInput)

  const [year, month, day] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))

  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

function formatEventMoneyMXN(amount: number): string {
  return `$${amount.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} MXN`
}

export interface BuildEventWhatsAppMessageInput {
  storeName: string
  customerName: string
  customerPhone: string
  eventType: string
  eventDate: string | Date
  startTime: string
  endTime: string
  guestCount: number
  spaceName?: string | null
  tableNames?: readonly string[]
  depositRequired?: boolean
  depositAmount?: number | null
  notes?: string | null
}

/**
 * Builds a clean, structured WhatsApp message summarizing an event reservation request.
 */
export function buildEventReservationWhatsAppMessage(
  input: BuildEventWhatsAppMessageInput
): string {
  const formattedDate = formatEventDateForDisplay(input.eventDate)
  const lines: string[] = [
    `Hola *${input.storeName.trim()}*, quiero solicitar una reservación de evento:`,
    '',
    `*Cliente:* ${input.customerName.trim()}`,
    `*Teléfono:* ${input.customerPhone.trim()}`,
    `*Tipo de evento:* ${input.eventType.trim()}`,
    `*Fecha:* ${formattedDate}`,
    `*Horario:* ${input.startTime} a ${input.endTime}`,
    `*Invitados:* ${input.guestCount} ${input.guestCount === 1 ? 'persona' : 'personas'}`,
  ]

  if (input.spaceName?.trim()) {
    lines.push(`*Espacio:* ${input.spaceName.trim()}`)
  }

  const cleanTableNames = (input.tableNames ?? [])
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
  if (cleanTableNames.length > 0) {
    lines.push(
      `*${cleanTableNames.length === 1 ? 'Mesa' : 'Mesas'}:* ${cleanTableNames.join(', ')}`
    )
  }

  if (input.depositAmount !== null && input.depositAmount !== undefined && input.depositAmount > 0) {
    lines.push(`*Anticipo sugerido:* ${formatEventMoneyMXN(input.depositAmount)}`)
  } else if (input.depositRequired) {
    lines.push('*Anticipo:* Requerido para confirmar')
  }

  if (input.notes?.trim()) {
    lines.push('', `*Notas:* ${input.notes.trim()}`)
  }

  lines.push('', '¿Me confirman disponibilidad y los pasos para apartar la fecha?')

  return lines.join('\n')
}

/**
 * Pure WhatsApp phone sanitizer (normalizes 10-digit MX numbers to `521XXXXXXXXXX`).
 */
export function sanitizeEventWhatsAppPhone(
  phone: string | null | undefined
): string {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length === 10) return `521${digits}`
  return digits
}

/**
 * Builds a safe `https://wa.me/...` handoff URL or returns `null` when the store
 * has no valid WhatsApp phone configured.
 */
export function buildEventReservationWhatsAppUrl(
  phone: string | null | undefined,
  message: string
): string | null {
  const cleanPhone = sanitizeEventWhatsAppPhone(phone)
  if (!cleanPhone || cleanPhone.length < 10) return null
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message.trim())}`
}
