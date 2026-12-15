'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const BELL_STORAGE_KEY = 'catalog-expres-bell-enabled'

// Dos notas ascendentes y suaves (La5 -> Re6) forman un timbre agradable
// sin depender de archivos de audio externos.
const BELL_TONES = [
  { frequency: 880, delay: 0, duration: 0.55, peak: 0.22 },
  { frequency: 1174.66, delay: 0.14, duration: 0.7, peak: 0.18 },
] as const

type WindowWithWebkitAudio = Window &
  typeof globalThis & {
    webkitAudioContext?: typeof AudioContext
  }

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null

  const audioWindow = window as WindowWithWebkitAudio
  return audioWindow.AudioContext ?? audioWindow.webkitAudioContext ?? null
}

export function useOrderBellAlert(
  activeOrderIds: string[],
  activeTableRoundKeys: string[] = []
) {
  const [isEnabled, setIsEnabled] = useState(true)
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(true)

  const audioContextRef = useRef<AudioContext | null>(null)
  const previousIdsRef = useRef<Set<string> | null>(null)
  const previousRoundKeysRef = useRef<Set<string> | null>(null)
  const idsKey = activeOrderIds.join('\u0000')
  const roundKeysKey = activeTableRoundKeys.join('\u0000')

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

  const scheduleBell = useCallback((context: AudioContext) => {
    const now = context.currentTime

    for (const tone of BELL_TONES) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const startAt = now + tone.delay
      const endAt = startAt + tone.duration

      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(tone.frequency, startAt)

      gain.gain.setValueAtTime(0.0001, startAt)
      gain.gain.exponentialRampToValueAtTime(tone.peak, startAt + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, endAt)

      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(startAt)
      oscillator.stop(endAt + 0.05)
    }
  }, [])

  const playNotificationSound = useCallback(async () => {
    const context = ensureAudioContext()
    if (!context) return

    try {
      if (context.state === 'suspended') {
        // Silencioso a propósito: si el navegador bloquea el autoplay, el
        // indicador "Activar sonido" queda visible para el siguiente gesto.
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
      scheduleBell(context)
    } catch {
      // Cualquier fallo de reproducción se ignora sin romper la vista.
    }
  }, [ensureAudioContext, scheduleBell])

  // Lee la preferencia guardada después de hidratar para evitar diferencias
  // entre el HTML del servidor y el primer render del cliente.
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(BELL_STORAGE_KEY)
        if (stored === 'true' || stored === 'false') {
          setIsEnabled(stored === 'true')
        }
      } catch {
        // localStorage puede estar bloqueado (modo privado); usamos el default.
      }
    }, 0)

    return () => window.clearTimeout(timeoutId)
  }, [])

  // El AudioContext se desbloquea con la primera interacción del usuario.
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

  // Libera el contexto de audio al salir de la vista de pedidos.
  useEffect(() => {
    return () => {
      const context = audioContextRef.current
      audioContextRef.current = null
      if (context && context.state !== 'closed') {
        void context.close().catch(() => {
          // Ignoramos errores al cerrar un contexto ya inactivo.
        })
      }
    }
  }, [])

  useEffect(() => {
    const nextIds = new Set(idsKey ? idsKey.split('\u0000') : [])
    const nextRoundKeys = new Set(
      roundKeysKey ? roundKeysKey.split('\u0000') : []
    )
    const previousIds = previousIdsRef.current
    const previousRoundKeys = previousRoundKeysRef.current

    // En el montaje inicial solo guardamos la línea base: abrir la página con
    // pedidos o rondas ya activos no debe hacer sonar la campana.
    if (previousIds === null || previousRoundKeys === null) {
      previousIdsRef.current = nextIds
      previousRoundKeysRef.current = nextRoundKeys
      return
    }

    let hasNewActivity = false
    for (const id of nextIds) {
      if (!previousIds.has(id)) {
        hasNewActivity = true
        break
      }
    }
    if (!hasNewActivity) {
      for (const roundKey of nextRoundKeys) {
        if (!previousRoundKeys.has(roundKey)) {
          hasNewActivity = true
          break
        }
      }
    }

    previousIdsRef.current = nextIds
    previousRoundKeysRef.current = nextRoundKeys

    if (hasNewActivity && isEnabled) {
      void playNotificationSound()
    }
  }, [idsKey, roundKeysKey, isEnabled, playNotificationSound])

  const toggleSound = useCallback(() => {
    const next = !isEnabled
    setIsEnabled(next)

    try {
      window.localStorage.setItem(BELL_STORAGE_KEY, String(next))
    } catch {
      // Sin persistencia: la preferencia vive solo en esta sesión.
    }

    if (next) {
      void unlockAudio()
    }
  }, [isEnabled, unlockAudio])

  const playTestBell = useCallback(async () => {
    await unlockAudio()
    await playNotificationSound()
  }, [playNotificationSound, unlockAudio])

  return {
    isEnabled,
    toggleSound,
    playTestBell,
    needsAudioUnlock,
    unlockAudio,
  }
}
