'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { getCurrentUser } from '@/src/lib/auth'
import {
  assertAnyStorePermission,
  assertStorePermission,
} from '@/src/modules/auth/store-permissions'
import {
  assignTablesSchema,
  confirmEventReservationSchema,
  createManualEventReservationSchema,
  createPublicEventReservationSchema,
  eventReservationFiltersSchema,
  eventSettingsSchema,
  eventSpaceSchema,
  getPublicEventAvailabilitySchema,
  updateEventDepositSchema,
  updateEventReservationStatusSchema,
  type AssignTablesInput,
  type CreateManualEventReservationInput,
  type CreatePublicEventReservationInput,
  type EventReservationFiltersInput,
  type EventSettingsInput,
  type EventSpaceInput,
  type GetPublicEventAvailabilityInput,
  type UpdateEventDepositInput,
  type UpdateEventReservationStatusInput,
} from '@/src/modules/events/event.schemas'
import * as eventService from '@/src/modules/events/event.service'
import {
  EventDomainError,
  type EventAvailabilityDTO,
  type EventConflictDetail,
  type EventDomainErrorCode,
  type EventReservationDTO,
  type EventReservationSummaryDTO,
  type EventSettingsDTO,
  type EventSpaceDTO,
  type EventTableDTO,
  type PublicEventReservationResultDTO,
  type PublicStoreEventsOverviewDTO,
} from '@/src/modules/events/event.types'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'

const DEFAULT_ERROR_MESSAGE =
  'No pudimos completar la acción. Intenta de nuevo en unos momentos.'

const nonEmptyIdSchema = z.string().trim().min(1, 'Identificador inválido.')

export type EventActionFailure = {
  success: false
  error: string
  code?: EventDomainErrorCode
  conflict?: EventConflictDetail
}

export type EventActionResult<T> =
  | { success: true; data: T }
  | EventActionFailure

function validationFailure(error: z.ZodError): EventActionFailure {
  return {
    success: false,
    error: error.issues[0]?.message || 'Revisa los datos ingresados.',
  }
}

function handleActionError(error: unknown): EventActionFailure {
  if (error instanceof EventDomainError) {
    return {
      success: false,
      error: error.message,
      code: error.code,
      ...(error.conflict ? { conflict: error.conflict } : {}),
    }
  }

  if (error instanceof Error) {
    const message = error.message?.trim()
    const isTechnical =
      !message ||
      /\bprisma\b/i.test(message) ||
      /^invalid `/i.test(message) ||
      message.includes('\n')

    if (!isTechnical) {
      return { success: false, error: message }
    }
  }

  return { success: false, error: DEFAULT_ERROR_MESSAGE }
}

async function requireSettingsStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }
  assertStorePermission(user, 'settings')
  const { store } = await assertStoreOperational(user.store.id)
  return { storeId: store.id, storeSlug: store.slug }
}

async function requireEventsOperationalStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }
  assertAnyStorePermission(user, ['orders', 'tables', 'settings'])
  const { store } = await assertStoreOperational(user.store.id)
  return { storeId: store.id, storeSlug: store.slug }
}

function revalidateEventPaths(storeSlug?: string): void {
  revalidatePath('/reservaciones')
  revalidatePath('/configuracion')
  revalidatePath('/dashboard')

  if (storeSlug) {
    revalidatePath(`/${storeSlug}`)
  }
}

// ============================================================================
// Store Event Settings
// ============================================================================

export async function getEventSettingsAction(): Promise<
  EventActionResult<EventSettingsDTO>
> {
  try {
    const { storeId } = await requireEventsOperationalStore()
    const settings = await eventService.getEventSettings(storeId)
    return { success: true, data: settings }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function updateEventSettingsAction(
  input: EventSettingsInput
): Promise<EventActionResult<EventSettingsDTO>> {
  try {
    const { storeId, storeSlug } = await requireSettingsStore()
    const parsed = eventSettingsSchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const updated = await eventService.updateEventSettings(storeId, parsed.data)
    revalidateEventPaths(storeSlug)
    return { success: true, data: updated }
  } catch (error) {
    return handleActionError(error)
  }
}

// ============================================================================
// Event Spaces CRUD
// ============================================================================

export async function listEventTablesAction(options?: {
  activeOnly?: boolean
}): Promise<EventActionResult<EventTableDTO[]>> {
  try {
    const { storeId } = await requireEventsOperationalStore()
    const tables = await eventService.listEventTables(storeId, options)
    return { success: true, data: tables }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function listEventSpacesAction(options?: {
  activeOnly?: boolean
}): Promise<EventActionResult<EventSpaceDTO[]>> {
  try {
    const { storeId } = await requireEventsOperationalStore()
    const spaces = await eventService.listEventSpaces(storeId, options)
    return { success: true, data: spaces }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function createEventSpaceAction(
  input: EventSpaceInput
): Promise<EventActionResult<EventSpaceDTO>> {
  try {
    const { storeId, storeSlug } = await requireSettingsStore()
    const parsed = eventSpaceSchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const space = await eventService.createEventSpace(storeId, parsed.data)
    revalidateEventPaths(storeSlug)
    return { success: true, data: space }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function updateEventSpaceAction(
  spaceId: string,
  input: EventSpaceInput
): Promise<EventActionResult<EventSpaceDTO>> {
  try {
    const { storeId, storeSlug } = await requireSettingsStore()
    const parsedId = nonEmptyIdSchema.safeParse(spaceId)
    if (!parsedId.success) return validationFailure(parsedId.error)

    const parsed = eventSpaceSchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const space = await eventService.updateEventSpace(
      storeId,
      parsedId.data,
      parsed.data
    )
    revalidateEventPaths(storeSlug)
    return { success: true, data: space }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function deleteEventSpaceAction(
  spaceId: string
): Promise<EventActionResult<{ deletedSpaceId: string }>> {
  try {
    const { storeId, storeSlug } = await requireSettingsStore()
    const parsedId = nonEmptyIdSchema.safeParse(spaceId)
    if (!parsedId.success) return validationFailure(parsedId.error)

    await eventService.deleteEventSpace(storeId, parsedId.data)
    revalidateEventPaths(storeSlug)
    return { success: true, data: { deletedSpaceId: parsedId.data } }
  } catch (error) {
    return handleActionError(error)
  }
}

// ============================================================================
// Public Storefront Actions
// ============================================================================

export async function getPublicStoreEventsOverviewAction(
  storeSlug: string
): Promise<EventActionResult<PublicStoreEventsOverviewDTO | null>> {
  try {
    const parsedSlug = nonEmptyIdSchema.safeParse(storeSlug)
    if (!parsedSlug.success) return validationFailure(parsedSlug.error)

    const overview = await eventService.getPublicStoreEventsOverview(
      parsedSlug.data
    )
    return { success: true, data: overview }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function getPublicEventAvailabilityAction(
  input: GetPublicEventAvailabilityInput
): Promise<EventActionResult<EventAvailabilityDTO>> {
  try {
    const parsed = getPublicEventAvailabilitySchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const availability = await eventService.getPublicEventAvailability(
      parsed.data.storeSlug,
      parsed.data.eventDate,
      parsed.data.spaceId,
      parsed.data.startTime,
      parsed.data.endTime
    )
    return { success: true, data: availability }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function createPublicEventReservationAction(
  input: CreatePublicEventReservationInput
): Promise<EventActionResult<PublicEventReservationResultDTO>> {
  try {
    const parsed = createPublicEventReservationSchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const result = await eventService.createPublicEventReservation(parsed.data)
    revalidateEventPaths(parsed.data.storeSlug)
    return { success: true, data: result }
  } catch (error) {
    return handleActionError(error)
  }
}

// ============================================================================
// Owner / Staff Reservations Management
// ============================================================================

export async function listEventReservationsAction(
  filters?: EventReservationFiltersInput
): Promise<EventActionResult<EventReservationDTO[]>> {
  try {
    const { storeId } = await requireEventsOperationalStore()
    const parsedFilters = filters
      ? eventReservationFiltersSchema.safeParse(filters)
      : { success: true as const, data: undefined }

    if (!parsedFilters.success) return validationFailure(parsedFilters.error)

    const reservations = await eventService.listEventReservations(
      storeId,
      parsedFilters.data
    )
    return { success: true, data: reservations }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function getEventReservationSummaryAction(
  filters?: EventReservationFiltersInput
): Promise<EventActionResult<EventReservationSummaryDTO>> {
  try {
    const { storeId } = await requireEventsOperationalStore()
    const parsedFilters = filters
      ? eventReservationFiltersSchema.safeParse(filters)
      : { success: true as const, data: undefined }

    if (!parsedFilters.success) return validationFailure(parsedFilters.error)

    const summary = await eventService.getEventReservationSummary(
      storeId,
      parsedFilters.data
    )
    return { success: true, data: summary }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function createManualEventReservationAction(
  input: CreateManualEventReservationInput
): Promise<EventActionResult<EventReservationDTO>> {
  try {
    const { storeId, storeSlug } = await requireEventsOperationalStore()
    const parsed = createManualEventReservationSchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const reservation = await eventService.createManualEventReservation(
      storeId,
      parsed.data
    )
    revalidateEventPaths(storeSlug)
    return { success: true, data: reservation }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function confirmEventReservationAction(
  reservationId: string,
  tableIds?: string[]
): Promise<EventActionResult<EventReservationDTO>> {
  try {
    const { storeId, storeSlug } = await requireEventsOperationalStore()
    const parsed = confirmEventReservationSchema.safeParse({
      reservationId,
      ...(tableIds !== undefined ? { tableIds } : {}),
    })
    if (!parsed.success) return validationFailure(parsed.error)

    const reservation = await eventService.confirmEventReservation(
      storeId,
      parsed.data.reservationId,
      parsed.data.tableIds
    )
    revalidateEventPaths(storeSlug)
    return { success: true, data: reservation }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function assignEventReservationTablesAction(
  input: AssignTablesInput
): Promise<EventActionResult<EventReservationDTO>> {
  try {
    const { storeId, storeSlug } = await requireEventsOperationalStore()
    const parsed = assignTablesSchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const reservation = await eventService.assignEventReservationTables(
      storeId,
      parsed.data
    )
    revalidateEventPaths(storeSlug)
    return { success: true, data: reservation }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function updateEventReservationStatusAction(
  input: UpdateEventReservationStatusInput
): Promise<EventActionResult<EventReservationDTO>> {
  try {
    const { storeId, storeSlug } = await requireEventsOperationalStore()
    const parsed = updateEventReservationStatusSchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const reservation = await eventService.updateEventReservationStatus(
      storeId,
      parsed.data
    )
    revalidateEventPaths(storeSlug)
    return { success: true, data: reservation }
  } catch (error) {
    return handleActionError(error)
  }
}

export async function updateEventDepositAction(
  input: UpdateEventDepositInput
): Promise<EventActionResult<EventReservationDTO>> {
  try {
    const { storeId, storeSlug } = await requireEventsOperationalStore()
    const parsed = updateEventDepositSchema.safeParse(input)
    if (!parsed.success) return validationFailure(parsed.error)

    const reservation = await eventService.updateEventDeposit(
      storeId,
      parsed.data
    )
    revalidateEventPaths(storeSlug)
    return { success: true, data: reservation }
  } catch (error) {
    return handleActionError(error)
  }
}
