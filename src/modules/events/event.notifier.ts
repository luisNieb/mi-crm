import { sendPushToStore } from '@/src/modules/notifications/push.service'

import { extractCalendarDateKey } from './event-rules'
import type { EventReservationDTO } from './event.types'

const NEW_EVENT_RESERVATION_TITLE = 'Nueva solicitud de evento'
const EVENT_RESERVATIONS_URL = '/reservaciones'

/**
 * Formats a concise, human-readable push body for a new public event reservation:
 * `<customerName> · <eventType> · <eventDate> <startTime> (<guestCount> personas)`
 * appending ` · <spaceName>` when a specific space was selected.
 */
export function formatEventReservationPushBody(
  reservation: EventReservationDTO
): string {
  const customerName = reservation.customerName.trim() || 'Cliente'
  const eventType = reservation.eventType.trim() || 'Evento'
  const dateKey =
    extractCalendarDateKey(reservation.eventDate) ??
    reservation.eventDate.slice(0, 10)
  const guestsLabel = `${reservation.guestCount} ${
    reservation.guestCount === 1 ? 'persona' : 'personas'
  }`

  const base = `${customerName} · ${eventType} · ${dateKey} ${reservation.startTime} (${guestsLabel})`
  const locationParts = [
    reservation.spaceName?.trim(),
    reservation.tables.length > 0
      ? reservation.tables.map((table) => table.name.trim()).join(', ')
      : undefined,
  ].filter((part): part is string => Boolean(part))

  return locationParts.length > 0
    ? `${base} · ${locationParts.join(' · ')}`
    : base
}

/**
 * Sends a non-blocking Web Push notification to all subscribed devices for the
 * store when a customer submits a new `PENDING` event reservation.
 *
 * Delegates delivery and automatic `404`/`410` subscription cleanup to the
 * shared `sendPushToStore` helper and swallows any errors so notification
 * failures never fail or roll back reservation creation.
 */
export async function notifyOwnerNewEventReservation(
  storeId: string,
  reservation: EventReservationDTO
): Promise<void> {
  try {
    await sendPushToStore(storeId, {
      type: 'NEW_EVENT_RESERVATION',
      title: NEW_EVENT_RESERVATION_TITLE,
      body: formatEventReservationPushBody(reservation),
      url: EVENT_RESERVATIONS_URL,
      tag: `event-reservation-${reservation.id}`,
      actions: [
        {
          action: 'open-reservations',
          title: 'Ver reservaciones',
        },
      ],
    })
  } catch (error) {
    // Best-effort notification: never block or fail the reservation response.
    console.warn(
      '[events] Failed to send new event reservation push notification:',
      error
    )
  }
}
