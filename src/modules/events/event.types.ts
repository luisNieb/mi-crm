import type { WeeklyBusinessHours } from '@/src/modules/storefront/business-hours'

export const EVENT_RESERVATION_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'CANCELLED',
  'COMPLETED',
] as const

export type EventReservationStatus =
  (typeof EVENT_RESERVATION_STATUSES)[number]

export interface EventSettingsDTO {
  eventsEnabled: boolean
  eventBufferMinutes: number
  eventDefaultHours: number
  eventMaxGuests: number | null
  eventDepositRequired: boolean
  eventDepositDefaultAmount: number | null
}

export interface EventSpaceDTO {
  id: string
  storeId: string
  name: string
  capacity: number
  description: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface EventTableDTO {
  id: string
  name: string
  capacity: number
  isActive: boolean
}

export interface EventReservationTableDTO {
  id: string
  name: string
  capacity: number
}

export interface EventReservationDTO {
  id: string
  storeId: string
  spaceId: string | null
  spaceName: string | null
  tables: EventReservationTableDTO[]
  customerName: string
  customerPhone: string
  eventType: string
  /** ISO 8601 date string normalized to UTC midnight (`YYYY-MM-DDT00:00:00.000Z`). */
  eventDate: string
  /** Schedule start in `"HH:mm"` 24-hour format. */
  startTime: string
  /** Schedule end in `"HH:mm"` 24-hour format. */
  endTime: string
  guestCount: number
  notes: string | null
  depositAmount: number | null
  depositPaid: boolean
  status: EventReservationStatus
  createdAt: string
  updatedAt: string
}

export interface EventReservationSummaryDTO {
  total: number
  pendingCount: number
  confirmedCount: number
  cancelledCount: number
  completedCount: number
  upcomingConfirmedCount: number
  totalGuestsConfirmed: number
  totalDepositsExpected: number
  totalDepositsCollected: number
}

export interface StoreEventContextDTO {
  storeId: string
  storeSlug: string
  storeName: string
  whatsappEnabled: boolean
  whatsappNumber: string | null
  businessHours: WeeklyBusinessHours | null
  settings: EventSettingsDTO
}

export interface PublicStoreEventsOverviewDTO extends StoreEventContextDTO {
  spaces: EventSpaceDTO[]
  tables: EventTableDTO[]
}

export interface PublicEventsConfig {
  eventsEnabled: boolean
  eventDefaultHours: number
  eventMaxGuests: number | null
  eventDepositRequired: boolean
  eventDepositDefaultAmount: number | null
  spaces: EventSpaceDTO[]
  tables?: EventTableDTO[]
}

export interface OccupiedTimeSlotDTO {
  spaceId: string | null
  tableIds: string[]
  startTime: string
  endTime: string
}

export interface EventAvailabilityDTO {
  isClosed: boolean
  openTime: string | null
  closeTime: string | null
  bufferMinutes: number
  occupiedSlots: OccupiedTimeSlotDTO[]
  isPastDate: boolean
  /** Sum of capacities of active tables not booked in the evaluated slot (`null` if store has no active tables). */
  availableCapacity: number | null
}

export type PublicEventAvailabilityDTO = EventAvailabilityDTO

export interface EventReservationFilters {
  status?: EventReservationStatus
  spaceId?: string | null
  dateFrom?: string
  dateTo?: string
  search?: string
}

export interface PublicEventReservationResultDTO {
  reservation: EventReservationDTO
  whatsappMessage: string
  whatsappUrl: string | null
}

export interface EventConflictDetail {
  conflictingReservationId: string
  customerName: string
  startTime: string
  endTime: string
  spaceName: string | null
  tableNames: string[]
}

export type EventDomainErrorCode =
  | 'STORE_NOT_FOUND'
  | 'EVENTS_DISABLED'
  | 'PAST_DATE_TIME'
  | 'STORE_CLOSED'
  | 'OUTSIDE_OPENING_HOURS'
  | 'SPACE_NOT_FOUND'
  | 'SPACE_INACTIVE'
  | 'SPACE_DUPLICATE_NAME'
  | 'TABLE_NOT_FOUND'
  | 'TABLE_INACTIVE'
  | 'RESERVATION_NOT_FOUND'
  | 'CAPACITY_EXCEEDED'
  | 'INVALID_TIME_RANGE'
  | 'INVALID_DATE'
  | 'SCHEDULE_CONFLICT'
  | 'INVALID_STATUS_TRANSITION'

export class EventDomainError extends Error {
  readonly code: EventDomainErrorCode
  readonly conflict?: EventConflictDetail

  constructor(
    code: EventDomainErrorCode,
    message: string,
    conflict?: EventConflictDetail
  ) {
    super(message)
    this.name = 'EventDomainError'
    this.code = code
    this.conflict = conflict
  }
}
