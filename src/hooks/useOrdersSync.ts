'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

/** Intervalo del sondeo continuo únicamente para /pedidos mientras está visible. */
export const ORDERS_SYNC_INTERVAL_MS = 15_000
/** Evita sondas duplicadas cuando `visibilitychange` y `focus` llegan juntos. */
const MIN_SYNC_GAP_MS = 2_000

interface UseOrdersSyncOptions {
  /**
   * `true` mantiene polling continuo cada 15s mientras la pestaña está visible
   * (/pedidos). `false` solo sincroniza al enfocar la ventana o volver visible
   * (/ventas).
   */
  continuousPolling: boolean
  onNewActionableOrder?: () => void
}

/**
 * Sonda ligera contra `/api/orders/sync`.
 *
 * - Pausa el intervalo cuando `document.visibilityState === 'hidden'`.
 * - Al volver a `visible` hace una verificación inmediata y reanuda el
 *   intervalo solo si `continuousPolling` está activo.
 * - Evita solicitudes simultáneas y ráfagas entre `focus`/`visibilitychange`.
 */
export function useOrdersSync({
  continuousPolling,
  onNewActionableOrder,
}: UseOrdersSyncOptions) {
  const router = useRouter()

  const fingerprintRef = useRef<string | null>(null)
  const actionableCountRef = useRef(0)
  const lastSyncAtRef = useRef(0)
  const isSyncingRef = useRef(false)
  const onNewActionableOrderRef = useRef(onNewActionableOrder)

  useEffect(() => {
    onNewActionableOrderRef.current = onNewActionableOrder
  }, [onNewActionableOrder])

  useEffect(() => {
    let cancelled = false
    let intervalId: number | null = null

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId)
        intervalId = null
      }
    }

    const syncOrders = async () => {
      if (cancelled) return
      if (document.visibilityState !== 'visible') return
      if (isSyncingRef.current) return

      const now = Date.now()
      if (now - lastSyncAtRef.current < MIN_SYNC_GAP_MS) return
      lastSyncAtRef.current = now
      isSyncingRef.current = true

      try {
        const res = await fetch('/api/orders/sync', { cache: 'no-store' })
        if (!res.ok) return

        const data = (await res.json()) as {
          fingerprint: string
          pendingCount: number
          preparingCount?: number
          actionableCount?: number
        }
        if (cancelled) return

        const previousFingerprint = fingerprintRef.current
        const previousActionableCount = actionableCountRef.current
        const actionableCount =
          data.actionableCount ??
          data.pendingCount + (data.preparingCount ?? 0)

        fingerprintRef.current = data.fingerprint
        actionableCountRef.current = actionableCount

        // Primera lectura: solo tomamos la línea base (el SSR ya viene fresco).
        if (previousFingerprint === null) return
        if (data.fingerprint === previousFingerprint) return

        // Hubo un pedido nuevo o una actualización real en la base de datos.
        router.refresh()

        if (actionableCount > previousActionableCount) {
          onNewActionableOrderRef.current?.()
        }
      } catch {
        // Sonda de fondo: reintentamos en el siguiente ciclo o interacción.
      } finally {
        isSyncingRef.current = false
      }
    }

    const startPolling = () => {
      if (!continuousPolling) return
      if (intervalId !== null) return
      if (document.visibilityState !== 'visible') return

      intervalId = window.setInterval(() => {
        void syncOrders()
      }, ORDERS_SYNC_INTERVAL_MS)
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        stopPolling()
        return
      }

      // Al volver a la pestaña, verificación inmediata y reanudación del
      // intervalo continuo solo si la vista lo requiere.
      void syncOrders()
      startPolling()
    }

    const handleFocus = () => {
      void syncOrders()
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleFocus)

    if (document.visibilityState === 'visible') {
      void syncOrders()
      startPolling()
    }

    return () => {
      cancelled = true
      stopPolling()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', handleFocus)
    }
  }, [continuousPolling, router])
}
