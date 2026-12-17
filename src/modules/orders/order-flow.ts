import type {
  BusinessType,
  FulfillmentType,
  OrderSource,
  OrderStatus,
} from '@/src/generated/prisma'

/**
 * Reglas puras del flujo operativo de pedidos.
 *
 * - Alimentos/cafetería (FOOD): toda comanda nace "Por preparar" y reserva
 *   insumos de inmediato, sin importar si viene del POS o del catálogo.
 * - Retail/ropa: el POS sigue siendo una venta directa ("Venta realizada");
 *   el catálogo público entra como "Por confirmar" y se cierra manualmente.
 *
 * El helper recibe solo los datos que necesita de la tienda para que pueda
 * reutilizarse en Server Actions, componentes cliente y reportes.
 */
export interface OrderFlowStore {
  businessType?: BusinessType | null
}

export type InitialOrderStatus = Extract<
  OrderStatus,
  'PENDING' | 'PREPARING' | 'COMPLETED'
>

/** ¿La tienda pertenece al giro de alimentos/cafetería? */
export function isFoodStore(store?: OrderFlowStore | null): boolean {
  return store?.businessType === 'FOOD'
}

/**
 * Estado inicial de una orden según el giro de la tienda y su origen.
 * Es el único punto de verdad para POS y catálogo público.
 */
export function getInitialOrderStatus(
  store: OrderFlowStore | null | undefined,
  source: OrderSource
): InitialOrderStatus {
  if (isFoodStore(store)) return 'PREPARING'
  return source === 'POS' ? 'COMPLETED' : 'PENDING'
}

/**
 * Título de la notificación push de un pedido nuevo, adaptado al giro y al
 * canal de entrega: "Nueva comanda #21 · Recoger" o "Nuevo pedido #21 · Envío".
 */
export function getNewOrderNotificationTitle(
  store: OrderFlowStore | null | undefined,
  folio: number | string,
  fulfillmentType?: FulfillmentType | null
): string {
  const noun = isFoodStore(store) ? 'Nueva comanda' : 'Nuevo pedido'
  const channel =
    fulfillmentType === 'DELIVERY'
      ? ' · Envío'
      : fulfillmentType === 'PICKUP'
        ? ' · Recoger'
        : ''
  return `${noun} #${folio}${channel}`
}

/** Las órdenes en preparación ya reservaron stock al crearse. */
export function reservesStockOnCreate(
  store: OrderFlowStore | null | undefined,
  source: OrderSource
): boolean {
  const status = getInitialOrderStatus(store, source)
  return status === 'PREPARING' || (source === 'POS' && status === 'COMPLETED')
}

/** Etiqueta operativa para pestañas, tarjetas y notas. */
export function getOrderStatusLabel(
  status: OrderStatus,
  options?: { food?: boolean }
): string {
  switch (status) {
    case 'PENDING':
      return 'Por confirmar'
    case 'PREPARING':
      return options?.food ? 'Por preparar' : 'En preparación'
    case 'COMPLETED':
      return 'Venta realizada'
    case 'CANCELLED':
      return 'Cancelado'
    default:
      return status
  }
}

/** Origen legible de la orden para la operación diaria. */
export function getOrderSourceLabel(source?: OrderSource | null): string {
  return source === 'POS' ? 'POS' : 'Catálogo Web'
}

/**
 * Tiempo transcurrido desde el registro de la orden.
 * Recibe `nowMs` de forma explícita para evitar diferencias SSR/cliente.
 */
export function formatElapsedTime(
  from: string | Date,
  nowMs: number = Date.now()
): string {
  const fromMs = from instanceof Date ? from.getTime() : new Date(from).getTime()
  if (!Number.isFinite(fromMs)) return '—'

  const diffMs = Math.max(0, nowMs - fromMs)
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 1) return 'Hace unos segundos'
  if (minutes < 60) return `Hace ${minutes} min`

  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  if (hours < 24) {
    return remainingMinutes > 0
      ? `Hace ${hours} h ${remainingMinutes} min`
      : `Hace ${hours} h`
  }

  const days = Math.floor(hours / 24)
  return days === 1 ? 'Hace 1 día' : `Hace ${days} días`
}
