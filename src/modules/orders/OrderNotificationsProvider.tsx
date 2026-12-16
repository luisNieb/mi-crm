'use client'

import { createContext, useContext, type ReactNode } from 'react'
import Link from 'next/link'

import { useOrderNotifications } from './useOrderNotifications'

interface OrderNotificationCenter {
  pendingCount: number
  preparingCount: number
  latestOrderId: string | null
  activeOrdersCount: number
  isSoundEnabled: boolean
  needsAudioUnlock: boolean
  toggleSound: () => void
  playTestSound: () => Promise<void>
  toastVisible: boolean
  dismissToast: () => void
}

const OrderNotificationsContext = createContext<OrderNotificationCenter | null>(
  null
)

export function useOrderNotificationCenter(): OrderNotificationCenter {
  const context = useContext(OrderNotificationsContext)
  if (!context) {
    throw new Error(
      'useOrderNotificationCenter debe usarse dentro de OrderNotificationsProvider'
    )
  }
  return context
}

interface OrderNotificationsProviderProps {
  initialPendingCount: number
  initialPreparingCount: number
  initialLatestOrderId: string | null
  children: ReactNode
}

export function OrderNotificationsProvider({
  initialPendingCount,
  initialPreparingCount,
  initialLatestOrderId,
  children,
}: OrderNotificationsProviderProps) {
  const notifications = useOrderNotifications({
    initialPendingCount,
    initialPreparingCount,
    initialLatestOrderId,
  })

  return (
    <OrderNotificationsContext.Provider value={notifications}>
      {children}

      {notifications.toastVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 top-16 z-[100] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-extrabold text-amber-950 shadow-xl sm:top-4"
        >
          <Link
            href="/pedidos"
            onClick={notifications.dismissToast}
            className="min-w-0 flex-1 text-left leading-snug hover:underline"
          >
            Nuevo pedido pendiente — Ver en Pedidos
          </Link>
          <button
            type="button"
            onClick={notifications.dismissToast}
            aria-label="Cerrar aviso"
            className="shrink-0 cursor-pointer rounded-md px-1.5 py-0.5 text-amber-700 hover:bg-amber-100 hover:text-amber-950"
          >
            ✕
          </button>
        </div>
      )}
    </OrderNotificationsContext.Provider>
  )
}
