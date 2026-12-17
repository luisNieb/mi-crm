import { sendNotification, setVapidDetails } from 'web-push'

import { prisma } from '@/src/lib/prisma'
import type { StoreNotificationPayload } from './notification.types'
import { VIEW_ORDER_NOTIFICATION_ACTION } from './order-notification'

const DEFAULT_NOTIFICATION_ICON = '/icon-192.png'
const DEFAULT_NOTIFICATION_BADGE = '/badge-72.png'

export interface PushSendSummary {
  /** `false` cuando faltan las variables VAPID o no hay llaves configuradas. */
  configured: boolean
  /** Suscripciones encontradas en la base de datos para la tienda. */
  total: number
  sent: number
  failed: number
  /** Endpoints expirados que se eliminaron automáticamente. */
  removed: number
}

let vapidConfigured = false

/**
 * Configura VAPID de forma lazy: solo la primera vez que se necesita enviar
 * y solo si las tres variables de entorno están presentes. Así los builds y
 * los entornos sin llaves siguen funcionando sin romperse.
 */
function ensureWebPushConfigured(): boolean {
  if (vapidConfigured) return true

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim()
  const subject = process.env.VAPID_SUBJECT?.trim()

  if (!publicKey || !privateKey || !subject) return false

  try {
    setVapidDetails(subject, publicKey, privateKey)
    vapidConfigured = true
    return true
  } catch {
    // Llaves inválidas o subject mal formado: no reventamos la respuesta.
    return false
  }
}

function getStatusCode(error: unknown): number | undefined {
  if (error && typeof error === 'object' && 'statusCode' in error) {
    const statusCode = (error as { statusCode?: unknown }).statusCode
    return typeof statusCode === 'number' ? statusCode : undefined
  }
  return undefined
}

/**
 * Completa el payload con la iconografía y acciones que espera el service
 * worker: logo de la tienda (o icono de la app), badge monocromático y, para
 * pedidos, el botón "Ver pedido".
 */
function buildPushPayload(
  storeLogoUrl: string | null | undefined,
  payload: StoreNotificationPayload
): StoreNotificationPayload {
  const icon =
    payload.icon?.trim() ||
    storeLogoUrl?.trim() ||
    DEFAULT_NOTIFICATION_ICON
  const badge = payload.badge?.trim() || DEFAULT_NOTIFICATION_BADGE
  const actions =
    payload.actions && payload.actions.length > 0
      ? payload.actions
      : payload.type === 'NEW_ORDER'
        ? [VIEW_ORDER_NOTIFICATION_ACTION]
        : undefined

  return {
    ...payload,
    icon,
    badge,
    ...(actions ? { actions } : {}),
  }
}

/**
 * Envía una notificación push a todos los dispositivos suscritos de una tienda.
 *
 * - Envía en paralelo con `Promise.allSettled`: un dispositivo caído nunca
 *   impide que los demás reciban la notificación.
 * - Si un endpoint responde 404 o 410 (suscripción expirada), se elimina de
 *   Prisma para no acumular registros muertos.
 */
export async function sendPushToStore(
  storeId: string,
  payload: StoreNotificationPayload
): Promise<PushSendSummary> {
  const summary: PushSendSummary = {
    configured: false,
    total: 0,
    sent: 0,
    failed: 0,
    removed: 0,
  }

  const [subscriptions, store] = await Promise.all([
    prisma.pushSubscription.findMany({
      where: { storeId },
      select: { endpoint: true, p256dh: true, auth: true },
    }),
    prisma.store.findUnique({
      where: { id: storeId },
      select: { logoUrl: true },
    }),
  ])

  summary.total = subscriptions.length
  if (subscriptions.length === 0) return summary

  if (!ensureWebPushConfigured()) return summary
  summary.configured = true

  const message = JSON.stringify(buildPushPayload(store?.logoUrl, payload))

  const results = await Promise.allSettled(
    subscriptions.map((subscription) =>
      sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        message
      )
    )
  )

  const expiredEndpoints: string[] = []

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      summary.sent += 1
      return
    }

    summary.failed += 1
    const statusCode = getStatusCode(result.reason)
    if (statusCode === 404 || statusCode === 410) {
      expiredEndpoints.push(subscriptions[index].endpoint)
    }
  })

  if (expiredEndpoints.length > 0) {
    const deleted = await prisma.pushSubscription.deleteMany({
      where: {
        storeId,
        endpoint: { in: expiredEndpoints },
      },
    })
    summary.removed = deleted.count
  }

  return summary
}
