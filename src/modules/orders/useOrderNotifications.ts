'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export const ORDER_NOTIFICATIONS_REFRESH_EVENT =
  'catalogo-expres:orders-refresh'
export const ORDERS_SOUND_STORAGE_KEY = 'orders_sound_enabled'
export const ORDER_NOTIFICATIONS_POLL_MS = 12_000

export interface ActiveOrdersCountResponse {
  pendingCount: number
  preparingCount: number
  latestOrderId: string | null
}

interface UseOrderNotificationsOptions {
  initialPendingCount?: number
  initialPreparingCount?: number
  initialLatestOrderId?: string | null
}

type WindowWithWebkitAudio = Window &
  typeof globalThis & {
    webkitAudioContext?: typeof AudioContext
  }

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null
  const audioWindow = window as WindowWithWebkitAudio
  return audioWindow.AudioContext ?? audioWindow.webkitAudioContext ?? null
}

/**
 * Dispara una actualización inmediata del contador global de pedidos cuando
 * una acción local (POS, mesas o pedidos) envía una orden a preparación.
 */
export function notifyOrdersChanged() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ORDER_NOTIFICATIONS_REFRESH_EVENT))
}

export function useOrderNotifications(options: UseOrderNotificationsOptions = {}) {
  const [pendingCount, setPendingCount] = useState(
    options.initialPendingCount ?? 0
  )
  const [preparingCount, setPreparingCount] = useState(
    options.initialPreparingCount ?? 0
  )
  const [latestOrderId, setLatestOrderId] = useState<string | null>(
    options.initialLatestOrderId ?? null
  )

  const [isSoundEnabled, setIsSoundEnabled] = useState(true)
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(true)
  const [toastVisible, setToastVisible] = useState(false)

  const audioContextRef = useRef<AudioContext | null>(null)
  const isSoundEnabledRef = useRef(true)
  const previousCountsRef = useRef<ActiveOrdersCountResponse | null>(null)
  const isFetchingRef = useRef(false)
  const toastTimerRef = useRef<number | null>(null)

  const ensureAudioContext = useCallback(() => {
    if (audioContextRef.current) return audioContextRef.current

    const AudioContextClass = getAudioContextConstructor()
    if (!AudioContextClass) return null

    try {
      audioContextRef.current = new AudioContextClass()
    } catch {
      return null
    }

    return audioContextRef.current
  }, [])

  const unlockAudio = useCallback(async () => {
    const context = ensureAudioContext()
    if (!context) return null

    try {
      if (context.state === 'suspended') {
        await context.resume().catch(() => {})
      }
    } catch {
      // El navegador aún no permite audio; se reintentará con otra interacción.
    }

    const running = context.state === 'running'
    setNeedsAudioUnlock(!running)
    return running ? context : null
  }, [ensureAudioContext])

  const playChime = useCallback(async () => {
    const context = ensureAudioContext()
    if (!context) return

    try {
      if (context.state === 'suspended') {
        await context.resume().catch(() => {})
      }
    } catch {
      setNeedsAudioUnlock(true)
      return
    }

    if (context.state !== 'running') {
      setNeedsAudioUnlock(true)
      return
    }

    setNeedsAudioUnlock(false)

    try {
      const now = context.currentTime
      const tones = [
        { frequency: 880, delay: 0, duration: 0.26, peak: 0.16 },
        { frequency: 1318.51, delay: 0.16, duration: 0.38, peak: 0.13 },
      ]

      for (const tone of tones) {
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        const startAt = now + tone.delay
        const endAt = startAt + tone.duration

        oscillator.type = 'sine'
        oscillator.frequency.setValueAtTime(tone.frequency, startAt)
        gain.gain.setValueAtTime(0.0001, startAt)
        gain.gain.exponentialRampToValueAtTime(tone.peak, startAt + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, endAt)

        oscillator.connect(gain)
        gain.connect(context.destination)
        oscillator.start(startAt)
        oscillator.stop(endAt + 0.04)
      }
    } catch {
      // Cualquier fallo de reproducción se ignora sin romper la vista.
    }
  }, [ensureAudioContext])

  // Lee la preferencia guardada después de hidratar para evitar diferencias SSR.
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(ORDERS_SOUND_STORAGE_KEY)
        if (stored === 'true' || stored === 'false') {
          const enabled = stored === 'true'
          isSoundEnabledRef.current = enabled
          setIsSoundEnabled(enabled)
        }
      } catch {
        // localStorage puede estar bloqueado; se conserva el default true.
      }
    }, 0)

    return () => window.clearTimeout(timeoutId)
  }, [])

  useEffect(() => {
    isSoundEnabledRef.current = isSoundEnabled
  }, [isSoundEnabled])

  // Desbloquea el AudioContext con la primera interacción del usuario.
  useEffect(() => {
    const handleInteraction = () => {
      void unlockAudio()
    }

    const events: Array<keyof DocumentEventMap> = [
      'pointerdown',
      'touchstart',
      'keydown',
    ]
    for (const eventName of events) {
      document.addEventListener(eventName, handleInteraction, {
        passive: true,
        once: true,
      })
    }

    return () => {
      for (const eventName of events) {
        document.removeEventListener(eventName, handleInteraction)
      }
    }
  }, [unlockAudio])

  // Libera el AudioContext al desmontar el dashboard.
  useEffect(() => {
    return () => {
      const context = audioContextRef.current
      audioContextRef.current = null
      if (context && context.state !== 'closed') {
        void context.close().catch(() => {})
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const showToast = useCallback(() => {
    setToastVisible(true)
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false)
    }, 6_000)
  }, [])

  const dismissToast = useCallback(() => {
    setToastVisible(false)
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
  }, [])

  const fetchActiveOrders = useCallback(async () => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return
    }
    if (isFetchingRef.current) return

    isFetchingRef.current = true
    try {
      const res = await fetch('/api/orders/active-count', {
        cache: 'no-store',
      })
      if (!res.ok) return

      const data = (await res.json()) as ActiveOrdersCountResponse
      if (
        typeof data.pendingCount !== 'number' ||
        typeof data.preparingCount !== 'number'
      ) {
        return
      }

      setPendingCount(data.pendingCount)
      setPreparingCount(data.preparingCount)
      setLatestOrderId(data.latestOrderId)

      const previous = previousCountsRef.current
      previousCountsRef.current = {
        pendingCount: data.pendingCount,
        preparingCount: data.preparingCount,
        latestOrderId: data.latestOrderId,
      }

      // Primera lectura: solo establece la línea base sin sonar ni mostrar toast.
      if (!previous) return

      const previousActive = previous.pendingCount + previous.preparingCount
      const nextActive = data.pendingCount + data.preparingCount
      const pendingIncreased = data.pendingCount > previous.pendingCount
      const latestChanged =
        data.latestOrderId !== null &&
        data.latestOrderId !== previous.latestOrderId
      const hasNewOrder =
        pendingIncreased || (latestChanged && nextActive >= previousActive)

      if (!hasNewOrder) return

      if (isSoundEnabledRef.current) {
        void playChime()
      }
      showToast()
    } catch {
      // Sonda de fondo: se reintenta en el siguiente ciclo o evento.
    } finally {
      isFetchingRef.current = false
    }
  }, [playChime, showToast])

  useEffect(() => {
    let cancelled = false

    const refresh = () => {
      if (cancelled) return
      void fetchActiveOrders()
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, ORDER_NOTIFICATIONS_POLL_MS)

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refresh()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', refresh)
    window.addEventListener(ORDER_NOTIFICATIONS_REFRESH_EVENT, refresh)

    if (document.visibilityState === 'visible') refresh()

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', refresh)
      window.removeEventListener(ORDER_NOTIFICATIONS_REFRESH_EVENT, refresh)
    }
  }, [fetchActiveOrders])

  const toggleSound = useCallback(() => {
    const next = !isSoundEnabledRef.current
    isSoundEnabledRef.current = next
    setIsSoundEnabled(next)

    try {
      window.localStorage.setItem(ORDERS_SOUND_STORAGE_KEY, String(next))
    } catch {
      // Sin persistencia: la preferencia vive solo en esta sesión.
    }

    if (next) {
      // Al reactivar el sonido, reproducimos una prueba para confirmar audio.
      void (async () => {
        const context = await unlockAudio()
        if (context) await playChime()
      })()
    }
  }, [playChime, unlockAudio])

  const playTestSound = useCallback(async () => {
    await unlockAudio()
    await playChime()
  }, [playChime, unlockAudio])

  return {
    pendingCount,
    preparingCount,
    latestOrderId,
    activeOrdersCount: pendingCount + preparingCount,
    isSoundEnabled,
    toggleSound,
    playTestSound,
    needsAudioUnlock,
    unlockAudio,
    toastVisible,
    dismissToast,
  }
}
