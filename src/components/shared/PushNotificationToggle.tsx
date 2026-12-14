'use client'

import { useEffect, useState } from 'react'
import { Bell, BellOff, CheckCircle2, Loader2, Send, Smartphone } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import {
  sendTestPushAction,
  subscribePushAction,
  unsubscribePushAction,
} from '@/src/app/actions/push.actions'

type PushStatus =
  | 'checking'
  | 'unsupported'
  | 'blocked'
  | 'ios-install'
  | 'inactive'
  | 'active'

type Feedback = { kind: 'success' | 'error'; text: string }

type BusyAction = 'enable' | 'disable' | 'test' | null

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''

const STATUS_LABEL: Record<PushStatus, string> = {
  checking: 'Revisando dispositivo…',
  unsupported: 'No soportado',
  blocked: 'Bloqueado',
  'ios-install': 'Requiere instalar la app',
  inactive: 'Compatible · desactivadas',
  active: 'Activas en este dispositivo',
}

const STATUS_TONE: Record<PushStatus, string> = {
  checking: 'border-gray-200 bg-gray-50 text-gray-600',
  unsupported: 'border-red-200 bg-red-50 text-red-700',
  blocked: 'border-red-200 bg-red-50 text-red-700',
  'ios-install': 'border-amber-200 bg-amber-50 text-amber-800',
  inactive: 'border-gray-200 bg-gray-50 text-gray-700',
  active: 'border-emerald-200 bg-emerald-50 text-emerald-800',
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false

  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false

  const iosStandalone = (
    window.navigator as Navigator & { standalone?: boolean }
  ).standalone

  return (
    iosStandalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  )
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding)
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length))

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }

  return outputArray
}

async function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}

export function PushNotificationToggle() {
  const [status, setStatus] = useState<PushStatus>('checking')
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  useEffect(() => {
    let cancelled = false

    async function detectStatus() {
      const supported =
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window

      if (!supported) {
        if (!cancelled) setStatus('unsupported')
        return
      }

      // iOS Safari solo permite push cuando la app está instalada en inicio
      // y se abre en modo standalone.
      if (isIosDevice() && !isStandaloneDisplay()) {
        if (!cancelled) setStatus('ios-install')
        return
      }

      if (Notification.permission === 'denied') {
        if (!cancelled) setStatus('blocked')
        return
      }

      try {
        const registration = await registerServiceWorker()
        const subscription = await registration.pushManager.getSubscription()
        if (!cancelled) setStatus(subscription ? 'active' : 'inactive')
      } catch {
        if (!cancelled) setStatus('inactive')
      }
    }

    void detectStatus()

    return () => {
      cancelled = true
    }
  }, [])

  const handleEnable = async () => {
    if (!VAPID_PUBLIC_KEY) {
      setFeedback({
        kind: 'error',
        text: 'Falta configurar NEXT_PUBLIC_VAPID_PUBLIC_KEY en el servidor.',
      })
      return
    }

    setBusyAction('enable')
    setFeedback(null)

    try {
      const permission = await Notification.requestPermission()

      if (permission === 'denied') {
        setStatus('blocked')
        setFeedback({
          kind: 'error',
          text: 'El navegador bloqueó las notificaciones. Habilítalas desde sus ajustes de sitio.',
        })
        return
      }

      if (permission !== 'granted') {
        setFeedback({
          kind: 'error',
          text: 'No se otorgó permiso para enviar notificaciones.',
        })
        return
      }

      const registration = await registerServiceWorker()
      let subscription = await registration.pushManager.getSubscription()

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        })
      }

      const json = subscription.toJSON()
      const p256dh = json.keys?.p256dh
      const auth = json.keys?.auth

      if (!p256dh || !auth) {
        await subscription.unsubscribe().catch(() => undefined)
        throw new Error(
          'El navegador devolvió una suscripción incompleta. Intenta de nuevo.'
        )
      }

      const result = await subscribePushAction({
        endpoint: subscription.endpoint,
        keys: { p256dh, auth },
        userAgent: navigator.userAgent,
      })

      if (!result.success) {
        await subscription.unsubscribe().catch(() => undefined)
        setFeedback({ kind: 'error', text: result.error })
        return
      }

      setStatus('active')
      setFeedback({
        kind: 'success',
        text: 'Listo. Este dispositivo recibirá avisos de pedidos nuevos.',
      })
    } catch (err) {
      setFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudieron activar las notificaciones.',
      })
    } finally {
      setBusyAction(null)
    }
  }

  const handleDisable = async () => {
    setBusyAction('disable')
    setFeedback(null)

    try {
      const registration = await registerServiceWorker()
      const subscription = await registration.pushManager.getSubscription()

      if (subscription) {
        const result = await unsubscribePushAction(subscription.endpoint)
        if (!result.success) {
          setFeedback({ kind: 'error', text: result.error })
          return
        }

        await subscription.unsubscribe()
      }

      setStatus('inactive')
      setFeedback({
        kind: 'success',
        text: 'Notificaciones desactivadas en este dispositivo.',
      })
    } catch (err) {
      setFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudieron desactivar las notificaciones.',
      })
    } finally {
      setBusyAction(null)
    }
  }

  const handleTest = async () => {
    setBusyAction('test')
    setFeedback(null)

    try {
      const result = await sendTestPushAction()

      if (!result.success) {
        setFeedback({ kind: 'error', text: result.error })
        return
      }

      setFeedback({
        kind: 'success',
        text: `Notificación enviada a ${result.sent} de ${result.total} dispositivo(s).`,
      })
    } catch (err) {
      setFeedback({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo enviar la notificación de prueba.',
      })
    } finally {
      setBusyAction(null)
    }
  }

  const isActive = status === 'active'
  const canEnable =
    status === 'inactive' && busyAction === null && Boolean(VAPID_PUBLIC_KEY)

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-700'
          }`}
        >
          {isActive ? (
            <Bell className="h-5 w-5" />
          ) : (
            <Smartphone className="h-5 w-5" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-gray-900">
              Notificaciones push
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[status]}`}
            >
              {status === 'checking' && (
                <Loader2 className="h-3 w-3 animate-spin" />
              )}
              {isActive && <CheckCircle2 className="h-3 w-3" />}
              {STATUS_LABEL[status]}
            </span>
          </div>

          <p className="mt-1 text-xs text-gray-500">
            Recibe un aviso en este celular cada vez que entre un pedido o
            comanda desde tu catálogo público.
          </p>

          {status === 'checking' && (
            <p className="mt-2 text-xs text-gray-500">
              Comprobando permisos y compatibilidad del navegador…
            </p>
          )}

          {status === 'unsupported' && (
            <p className="mt-2 text-xs text-red-700">
              Este navegador no soporta notificaciones push. Usa Chrome, Edge o
              Safari actualizado (iOS 16.4 o superior).
            </p>
          )}

          {status === 'blocked' && (
            <p className="mt-2 text-xs text-red-700">
              Las notificaciones están bloqueadas para este sitio. Ábrelas desde
              el candado de la barra de direcciones o en los ajustes del
              navegador y vuelve a intentarlo.
            </p>
          )}

          {status === 'ios-install' && (
            <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <p className="font-semibold">En iPhone o iPad:</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>Toca el botón Compartir de Safari.</li>
                <li>Elige “Añadir a pantalla de inicio”.</li>
                <li>Abre la app desde el icono y activa aquí las notificaciones.</li>
              </ol>
            </div>
          )}

          {!VAPID_PUBLIC_KEY && (
            <p className="mt-2 text-xs text-amber-700">
              Falta la llave pública VAPID en el servidor. Configura
              NEXT_PUBLIC_VAPID_PUBLIC_KEY para activar las notificaciones.
            </p>
          )}

          {feedback && (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={`mt-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                feedback.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {isActive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDisable}
                isLoading={busyAction === 'disable'}
                disabled={busyAction !== null}
              >
                <BellOff className="h-4 w-4" />
                Desactivar notificaciones
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={handleEnable}
                isLoading={busyAction === 'enable'}
                disabled={!canEnable}
              >
                <Bell className="h-4 w-4" />
                Activar notificaciones
              </Button>
            )}

            {isActive && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleTest}
                isLoading={busyAction === 'test'}
                disabled={busyAction !== null}
              >
                <Send className="h-4 w-4" />
                Probar notificación
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
