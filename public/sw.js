/* global self */
/**
 * Service Worker de Catálogo Exprés IA.
 *
 * Sin dependencias externas: recibe notificaciones push del servidor y abre la
 * app en la pantalla indicada cuando el comerciante toca la notificación.
 */

const FALLBACK_URL = '/pedidos'
const DEFAULT_ICON = '/icon-192.png'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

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

  const options = {
    body: data.body || '',
    icon: data.icon || DEFAULT_ICON,
    badge: data.badge || DEFAULT_ICON,
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    data: {
      url,
      type: data.type || 'GENERAL',
    },
  }

  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  const targetUrl = new URL(
    event.notification.data?.url || FALLBACK_URL,
    self.location.origin
  ).href

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })

      // Preferimos reutilizar una pestaña abierta de la app.
      for (const client of windowClients) {
        if (new URL(client.url).origin !== self.location.origin) continue

        if ('navigate' in client && client.url !== targetUrl) {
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
