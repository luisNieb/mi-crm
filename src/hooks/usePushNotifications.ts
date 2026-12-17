'use client'

import { useEffect, useState } from 'react'

import {
  sendTestPushAction,
  subscribePushAction,
  unsubscribePushAction,
} from '@/src/app/actions/push.actions'

export type PushStatus =
  | 'checking'
  | 'unsupported'
  | 'blocked'
  | 'ios-install'
  | 'inactive'
  | 'active'

export type PushFeedback = { kind: 'success' | 'error'; text: string }

export type PushBusyAction = 'enable' | 'disable' | 'test' | null

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''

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

export function urlBase64ToUint8Array(
  base64String: string
): Uint8Array<ArrayBuffer> {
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

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js')
  return navigator.serviceWorker.ready
}

export function usePushNotifications() {
  const [status, setStatus] = useState<PushStatus>('checking')
  const [busyAction, setBusyAction] = useState<PushBusyAction>(null)
  const [feedback, setFeedback] = useState<PushFeedback | null>(null)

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
        const registration = await registerPushServiceWorker()
        const subscription = await registration.pushManager.getSubscription()
        const granted = Notification.permission === 'granted'
        if (!cancelled) {
          setStatus(subscription && granted ? 'active' : 'inactive')
        }
      } catch {
        if (!cancelled) setStatus('inactive')
      }
    }

    void detectStatus()

    return () => {
      cancelled = true
    }
  }, [])

  const enableNotifications = async () => {
    if (!VAPID_PUBLIC_KEY) {
      setFeedback({
        kind: 'error',
        text: 'Las alertas no están disponibles en este momento. Intenta más tarde.',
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
          text: 'Las notificaciones están bloqueadas en este equipo. Habilítalas desde los ajustes del navegador e intenta de nuevo.',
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

      const registration = await registerPushServiceWorker()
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
        text: 'Listo. Este equipo recibirá avisos de comandas.',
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

  const disableNotifications = async () => {
    setBusyAction('disable')
    setFeedback(null)

    try {
      const registration = await registerPushServiceWorker()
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
        text: 'Avisos desactivados en este equipo.',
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

  const sendTestNotification = async () => {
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
        text: `Notificación enviada a ${result.sent} de ${result.total} equipo(s).`,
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
    status === 'inactive' &&
    busyAction === null &&
    Boolean(VAPID_PUBLIC_KEY)

  return {
    status,
    busyAction,
    feedback,
    setFeedback,
    isActive,
    canEnable,
    vapidConfigured: Boolean(VAPID_PUBLIC_KEY),
    enableNotifications,
    disableNotifications,
    sendTestNotification,
  }
}
