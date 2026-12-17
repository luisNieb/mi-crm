/* global self */
/**
 * Service Worker de Catálogo Exprés IA.
 *
 * Sin dependencias externas: recibe notificaciones push del servidor y abre la
 * app en la pantalla indicada cuando el comerciante toca la notificación o su
 * botón de acción.
 */

const FALLBACK_URL = '/pedidos'
const DEFAULT_ICON = '/icon-192.png'
const DEFAULT_BADGE = '/badge-72.png'
const DEFAULT_ORDER_ACTION = {
  action: 'open-orders',
  title: 'Ver pedido',
}

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

/** Convierte rutas relativas (ej. `/badge-72.png`) en URLs absolutas. */
function resolveAssetUrl(value, fallback) {
  const raw = typeof value === 'string' && value.trim() ? value.trim() : fallback
  try {
    return new URL(raw, self.location.origin).href
  } catch {
    return new URL(fallback, self.location.origin).href
  }
}

function resolveNotificationUrl(url) {
  try {
    return new URL(url || FALLBACK_URL, self.location.origin).href
  } catch {
    return new URL(FALLBACK_URL, self.location.origin).href
  }
}

self.addEventListener('push', (event) => {
  let data = {}

  try {
    data = event.data ? event.data.json() : {}
  } catch {
    // Algunos navegadores entregan texto plano en lugar de JSON.
    data = { body: event.data ? event.data.text() : '' }
  }

  const title = data.title || 'Catálogo Exprés IA'
  const url = data.url || FALLBACK_URL

  const incomingActions = Array.isArray(data.actions)
    ? data.actions
        .filter(
          (action) =>
            action &&
            typeof action.action === 'string' &&
            action.action.trim() &&
            typeof action.title === 'string' &&
            action.title.trim()
        )
        .map((action) => ({
          action: action.action.trim(),
          title: action.title.trim(),
          ...(typeof action.icon === 'string' && action.icon.trim()
            ? { icon: resolveAssetUrl(action.icon, DEFAULT_ICON) }
            : {}),
        }))
    : []

  const actions =
    incomingActions.length > 0
      ? incomingActions
      : data.type === 'NEW_ORDER'
        ? [DEFAULT_ORDER_ACTION]
        : undefined

  const options = {
    body: data.body || '',
    icon: resolveAssetUrl(data.icon, DEFAULT_ICON),
    badge: resolveAssetUrl(data.badge, DEFAULT_BADGE),
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    ...(actions ? { actions } : {}),
    data: {
      url,
      type: data.type || 'GENERAL',
    },
  }

  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const notificationData = event.notification.data || {}
  // Todas las acciones (incluido "Ver pedido") llevan a la pantalla destino.
  const targetUrl = resolveNotificationUrl(notificationData.url)

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })

      // Preferimos reutilizar una pestaña abierta de la app.
      for (const client of windowClients) {
        if (new URL(client.url).origin !== self.location.origin) continue

        const clientPath = new URL(client.url).pathname
        const targetPath = new URL(targetUrl).pathname

        if (
          clientPath !== targetPath &&
          'navigate' in client
        ) {
          try {
            await client.navigate(targetUrl)
          } catch {
            // Si el navegador bloquea la navegación, al menos enfocamos.
          }
        }

        if ('focus' in client) {
          return client.focus()
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }

      return undefined
    })()
  )
})
