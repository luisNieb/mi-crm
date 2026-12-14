import type { StoreNotificationPayload } from './notification.types'
import { sendPushToStore } from './push.service'

export interface LowStockDeductedItem {
  variantId: string
  previousStock: number
  newStock: number
  productName: string
  variantLabel: string
}

function shouldNotifyLowStock(item: LowStockDeductedItem): boolean {
  const crossedThreshold = item.previousStock > 2 && item.newStock <= 2
  const justSoldOut = item.previousStock > 0 && item.newStock <= 0
  return crossedThreshold || justSoldOut
}

function buildLowStockPayload(
  item: LowStockDeductedItem
): StoreNotificationPayload {
  const remaining = Math.max(0, item.newStock)
  const isSoldOut = remaining === 0
  const variantLabel = item.variantLabel.trim() || 'Variante'

  return {
    type: 'LOW_STOCK',
    title: isSoldOut
      ? `Producto agotado: ${item.productName}`
      : `Stock bajo: ${item.productName}`,
    body: `${variantLabel} · ${remaining} ${
      remaining === 1 ? 'pieza restante' : 'piezas restantes'
    }`,
    url: '/inventario',
    tag: `low-stock-${item.variantId}`,
  }
}

/**
 * Envía notificaciones push cuando un descuento de inventario cruza el umbral
 * de stock bajo (<= 2 piezas) o deja una variante agotada.
 *
 * Es best-effort: cualquier fallo se absorbe aquí para nunca interrumpir ni
 * bloquear el flujo de venta.
 */
export async function notifyLowStockIfNeeded(
  storeId: string,
  deductedItems: LowStockDeductedItem[]
): Promise<void> {
  try {
    const itemsToNotify = deductedItems.filter(shouldNotifyLowStock)
    if (itemsToNotify.length === 0) return

    const payloads = itemsToNotify.map(buildLowStockPayload)

    await Promise.allSettled(
      payloads.map((payload) => sendPushToStore(storeId, payload))
    )
  } catch {
    // Silencioso a propósito: las notificaciones son best-effort.
  }
}
