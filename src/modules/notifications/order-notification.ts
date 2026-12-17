import type { StoreNotificationAction } from './notification.types'

/** Máximo de líneas de producto que se muestran en el cuerpo de la push. */
const MAX_PREVIEW_ITEMS = 2

export interface OrderNotificationItem {
  productName: string
  quantity: number
}

/**
 * Formatea el total del pedido de forma compacta para la notificación:
 * `$205 MXN` (sin decimales cuando no hacen falta).
 */
export function formatOrderNotificationTotal(totalAmount: number): string {
  const safeAmount = Number.isFinite(totalAmount) ? totalAmount : 0
  const formatted = safeAmount.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
  return `$${formatted} MXN`
}

/**
 * Vista previa compacta de hasta 2 líneas de producto:
 * `1x Pizza Especial, +1 más`.
 */
export function formatOrderItemsPreview(
  items: readonly OrderNotificationItem[]
): string {
  const normalized = items
    .map((item) => ({
      name: item.productName.trim(),
      quantity: Math.max(1, Math.trunc(Number(item.quantity) || 1)),
    }))
    .filter((item) => item.name.length > 0)

  const preview = normalized
    .slice(0, MAX_PREVIEW_ITEMS)
    .map((item) => `${item.quantity}x ${item.name}`)
    .join(', ')

  if (!preview) return ''

  const extraCount = Math.max(0, normalized.length - MAX_PREVIEW_ITEMS)
  return `${preview}${extraCount > 0 ? `, +${extraCount} más` : ''}`
}

/**
 * Construye el cuerpo compacto de la notificación de un pedido nuevo:
 * `Luis · $205 MXN — 1x Pizza Especial, +1 más · Con notas`
 *
 * - Muestra hasta 2 líneas de producto y agrega `, +N más` si hay más.
 * - Agrega `· Con notas` cuando el pedido trae indicaciones del cliente.
 */
export function formatOrderNotificationBody(input: {
  customerName: string
  totalAmount: number
  items: readonly OrderNotificationItem[]
  hasNotes?: boolean
}): string {
  const customerName = input.customerName.trim() || 'Cliente'
  const total = formatOrderNotificationTotal(Number(input.totalAmount))
  const preview = formatOrderItemsPreview(input.items)

  const parts = [`${customerName} · ${total}`]
  if (preview) parts.push(preview)

  const body = parts.join(' — ')
  return input.hasNotes ? `${body} · Con notas` : body
}

/** Acción por defecto para que el personal abra `/pedidos` desde la push. */
export const VIEW_ORDER_NOTIFICATION_ACTION: StoreNotificationAction = {
  action: 'open-orders',
  title: 'Ver pedido',
}
