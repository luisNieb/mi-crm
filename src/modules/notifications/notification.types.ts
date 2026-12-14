/**
 * Tipos de eventos de notificación soportados por la plataforma.
 *
 * Para agregar un evento nuevo (ej. un recordatorio de pago) basta con sumar
 * su identificador a esta unión y enviar el payload desde el caso de uso
 * correspondiente con `sendPushToStore`.
 */
export type NotificationEventType = 'NEW_ORDER' | 'ORDER_READY' | 'LOW_STOCK'

/** Payload común que recibe el service worker en todos los eventos. */
export interface StoreNotificationPayload {
  type: NotificationEventType
  title: string
  body: string
  url: string
  tag?: string
}
