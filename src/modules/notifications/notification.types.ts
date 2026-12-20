/**
 * Tipos de eventos de notificación soportados por la plataforma.
 *
 * Para agregar un evento nuevo (ej. un recordatorio de pago) basta con sumar
 * su identificador a esta unión y enviar el payload desde el caso de uso
 * correspondiente con `sendPushToStore`.
 */
export type NotificationEventType =
  | 'NEW_ORDER'
  | 'ORDER_READY'
  | 'LOW_STOCK'
  | 'WHATSAPP_HANDOFF'
  | 'NEW_EVENT_RESERVATION'

/** Botón de acción que el service worker muestra en la notificación. */
export interface StoreNotificationAction {
  action: string
  title: string
  icon?: string
}

/** Payload común que recibe el service worker en todos los eventos. */
export interface StoreNotificationPayload {
  type: NotificationEventType
  title: string
  body: string
  url: string
  tag?: string
  /** Icono principal; `sendPushToStore` usa el logo de la tienda si falta. */
  icon?: string
  /** Icono monocromático pequeño para Android; por defecto `/badge-72.png`. */
  badge?: string
  /** Acciones opcionales (ej. "Ver pedido"); los pedidos usan una por defecto. */
  actions?: StoreNotificationAction[]
}
