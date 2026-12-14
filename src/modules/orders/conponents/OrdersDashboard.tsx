'use client'

import { SalesAssistantModal } from '@/src/modules/analytics-ai/SalesAssistantModal'
import { useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { confirmOrderAction, cancelOrderAction } from '../order.actions'
import {
  OrderEditModal,
  EditableOrder,
  CatalogProductOption,
} from './OrderEditModal'
import { Button } from '@/src/components/ui/Button'
import { ReceiptStoreInfo } from '../../receipt/teceipt.generator'
import { ReceiptPreviewModal } from '../../receipt/ReceiptPreviewModal'
import type { SerializedOrder } from '../order.types'

export type { SerializedOrder } from '../order.types'

// Sincronización dirigida por cambios reales en Neon: sonda cada 10s mientras la
// pestaña está visible, más una comprobación inmediata al recuperar el foco.
const SYNC_INTERVAL_MS = 10_000
// Evita sondas duplicadas cuando `focus` y `visibilitychange` llegan juntos.
const MIN_SYNC_GAP_MS = 2_000
// El aviso de pedido nuevo se oculta solo para no estorbar.
const NOTICE_TIMEOUT_MS = 6_000

interface OrdersDashboardProps {
  orders: SerializedOrder[]
  catalogProducts: CatalogProductOption[]
  storeInfo: ReceiptStoreInfo
  kpis: {
    todayTotal: number
    last7DaysTotal: number
    monthTotal: number
    preparingCount: number
    preparingAmount: number
  }
  onOpenAiAssistant?: () => void
}

export function OrdersDashboard({
  storeInfo,
  orders,
  catalogProducts,
  kpis,
  onOpenAiAssistant,
}: OrdersDashboardProps) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<'PENDING' | 'COMPLETED'>(() =>
    orders.some((order) => order.status === 'PENDING')
      ? 'PENDING'
      : 'COMPLETED'
  )
  const [editingOrder, setEditingOrder] = useState<EditableOrder | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  //analitics
  const [isAiModalOpen, setIsAiModalOpen] = useState(false)

  //receipt
  const [receiptOrder, setReceiptOrder] = useState<SerializedOrder | null>(null)

  // Aviso discreto cuando aparece un pedido nuevo en Neon.
  const [notice, setNotice] = useState<string | null>(null)

  // Última huella de cambios conocida + conteo previo de pendientes. Solo cuando
  // la huella cambia pedimos el RSC fresco; así no gastamos consultas en balde.
  const fingerprintRef = useRef<string | null>(null)
  const actionableCountRef = useRef(0)
  const lastSyncAtRef = useRef(0)

  // Nota: `orders` se renderiza directo desde props. `router.refresh()` entrega
  // el payload fresco del Server Component, así que no se copia a useState.
  useEffect(() => {
    let cancelled = false

    const syncOrders = async () => {
      // Si el dueño cambió de pestaña o bloqueó el celular, no consultamos Neon.
      if (document.visibilityState !== 'visible') return

      const now = Date.now()
      if (now - lastSyncAtRef.current < MIN_SYNC_GAP_MS) return
      lastSyncAtRef.current = now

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
          data.actionableCount ?? data.pendingCount + (data.preparingCount ?? 0)

        fingerprintRef.current = data.fingerprint
        actionableCountRef.current = actionableCount

        // Primera lectura: solo tomamos la línea base (el SSR ya viene fresco).
        if (previousFingerprint === null) return
        if (data.fingerprint === previousFingerprint) return

        // Hubo un pedido nuevo o una actualización real en la base de datos.
        router.refresh()

        if (actionableCount > previousActionableCount) {
          setNotice('¡Nuevo pedido recibido!')
        }
      } catch {
        // Sonda de fondo: si falla la red, reintentamos en el siguiente ciclo.
      }
    }

    void syncOrders()
    const intervalId = window.setInterval(syncOrders, SYNC_INTERVAL_MS)

    document.addEventListener('visibilitychange', syncOrders)
    window.addEventListener('focus', syncOrders)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', syncOrders)
      window.removeEventListener('focus', syncOrders)
    }
  }, [router])

  // Ocultar el aviso automáticamente pasados unos segundos.
  useEffect(() => {
    if (!notice) return
    const timeoutId = window.setTimeout(
      () => setNotice(null),
      NOTICE_TIMEOUT_MS
    )
    return () => window.clearTimeout(timeoutId)
  }, [notice])

  const pendingOrders = orders.filter((o) => o.status === 'PENDING')
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED')
  const visibleOrders = activeTab === 'PENDING' ? pendingOrders : completedOrders

  const handleConfirm = (orderId: string) => {
    setError(null)
    startTransition(async () => {
      const res = await confirmOrderAction(orderId)
      if ('error' in res) setError(res.error)
      else router.refresh()
    })
  }

  const handleCancel = (orderId: string) => {
    setError(null)
    startTransition(async () => {
      const res = await cancelOrderAction(orderId)
      if (res.error) setError(res.error)
      else router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800"
        >
          <span>🔔 {notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Cerrar aviso"
            className="shrink-0 cursor-pointer text-emerald-600 hover:text-emerald-800"
          >
            ✕
          </button>
        </div>
      )}

      {/* KPIs de Ingresos Cerrados */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-2xs">
          <span className="text-[11px] text-gray-500">Hoy</span>
          <p className="mt-0.5 text-base font-extrabold text-gray-900">
            ${kpis.todayTotal.toLocaleString('es-MX')}
          </p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-2xs">
          <span className="text-[11px] text-gray-500">7 días</span>
          <p className="mt-0.5 text-base font-extrabold text-gray-900">
            ${kpis.last7DaysTotal.toLocaleString('es-MX')}
          </p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-3 shadow-2xs">
          <span className="text-[11px] text-gray-500">Este mes</span>
          <p className="mt-0.5 text-base font-extrabold text-emerald-600">
            ${kpis.monthTotal.toLocaleString('es-MX')}
          </p>
        </div>
      </div>

      {/* Indicador separado: comandas que aún no son ingresos */}
      {kpis.preparingCount > 0 && (
        <Link
          href="/pedidos"
          className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 transition-colors hover:bg-amber-100/80"
        >
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-amber-950">
              🍳 {kpis.preparingCount}{' '}
              {kpis.preparingCount === 1 ? 'pedido' : 'pedidos'} por preparar
            </p>
            <p className="mt-0.5 text-[11px] text-amber-700">
              ${kpis.preparingAmount.toLocaleString('es-MX')} en comandas · no se
              contabiliza como ingreso hasta marcarlas terminadas.
            </p>
          </div>
          <span className="shrink-0 rounded-xl bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white">
            Abrir pedidos →
          </span>
        </Link>
      )}

      {/* Botón hacia el Asistente IA de Ventas (se conecta en Fase 4) */}
      {!onOpenAiAssistant && (
        <button
          type="button"
          onClick={() => setIsAiModalOpen(true)}
          className="flex w-full items-center justify-between rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-left transition-colors hover:bg-indigo-100/70 cursor-pointer"
        >
          <div>
            <p className="text-xs font-extrabold text-indigo-950">
              ✨ Preguntar a mis ventas (Voz o Texto)
            </p>
            <p className="text-[11px] text-indigo-700">
              Ej. &ldquo;Dame el resumen de ventas de los últimos 5 días&rdquo;
            </p>
          </div>
          <span className="rounded-xl bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white">
            Consultar
          </span>
        </button>
      )

      }

      {/* Pestañas: Por confirmar vs Ventas realizadas */}
      <div className="grid grid-cols-2 rounded-xl bg-gray-200/75 p-1">
        <button
          type="button"
          onClick={() => setActiveTab('PENDING')}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${activeTab === 'PENDING'
            ? 'bg-white text-gray-900 shadow-2xs'
            : 'text-gray-600 hover:text-gray-900'
            }`}
        >
          <span>Por confirmar</span>
          {pendingOrders.length > 0 && (
            <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
              {pendingOrders.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('COMPLETED')}
          className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${activeTab === 'COMPLETED'
            ? 'bg-white text-gray-900 shadow-2xs'
            : 'text-gray-600 hover:text-gray-900'
            }`}
        >
          Ventas realizadas ({completedOrders.length})
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Listado de Pedidos */}
      {visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
          <p className="text-sm font-bold text-gray-800">
            {activeTab === 'PENDING'
              ? 'No tienes pedidos pendientes por confirmar'
              : 'Aún no hay ventas realizadas'}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {activeTab === 'PENDING'
              ? 'Cuando tus clientes envíen su carrito por WhatsApp aparecerán aquí.'
              : 'Marca las comandas como terminadas en Pedidos para registrar tus ingresos.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibleOrders.map((order) => {
            const totalPieces = order.items.reduce(
              (acc, i) => acc + i.quantity,
              0
            )
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-gray-900 px-2 py-0.5 text-[11px] font-extrabold text-white">
                        #{order.folio}
                      </span>
                      <h3 className="text-sm font-extrabold text-gray-900">
                        {order.customerName}
                      </h3>
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-700">
                        {order.isWholesale ? 'Mayoreo' : 'Menudeo'}
                      </span>
                    </div>

                    {order.customerStats && order.customerStats.totalOrders > 1 && (
                      <p className="mt-1 text-[11px] font-semibold text-indigo-600">
                        ⭐ Cliente frecuente · {order.customerStats.totalOrders}{' '}
                        compras (${order.customerStats.totalSpent.toLocaleString('es-MX')})
                      </p>
                    )}

                    <p className="mt-0.5 text-[11px] text-gray-400">
                      {new Date(order.createdAt).toLocaleString('es-MX', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {totalPieces} {totalPieces === 1 ? 'pieza' : 'piezas'}
                    </p>
                  </div>

                  <p className="text-base font-extrabold text-gray-900">
                    ${order.totalAmount.toLocaleString('es-MX')}
                  </p>
                </div>

                {/* Desglose compacto de artículos */}
                <div className="rounded-xl bg-gray-50 p-2.5 flex flex-col gap-1">
                  {order.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between text-xs text-gray-700"
                    >
                      <span className="truncate">
                        <strong className="text-gray-900">{item.quantity}x</strong>{' '}
                        {item.productName} ({item.color}, {item.size})
                      </span>
                      <span className="shrink-0 font-semibold text-gray-900">
                        ${(item.unitPrice * item.quantity).toLocaleString('es-MX')}
                      </span>
                    </div>
                  ))}
                </div>

                {order.notes && (
                  <p className="text-xs italic text-gray-600">
                    📝 {order.notes}
                  </p>
                )}

                {/* Acciones según estado */}
                {order.status === 'PENDING' ? (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                      disabled={isPending}
                      onClick={() => handleConfirm(order.id)}
                    >
                      ✓ Confirmar venta
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => setEditingOrder(order)}
                    >
                      Editar
                    </Button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleCancel(order.id)}
                      className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 cursor-pointer"
                    >
                      Descartar
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[11px] text-gray-500">
                    <span>
                      ✅ Venta realizada{' '}
                      {order.confirmedAt
                        ? new Date(order.confirmedAt).toLocaleDateString('es-MX')
                        : ''}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setReceiptOrder(order)}
                        className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 font-bold text-gray-800 hover:bg-gray-100 cursor-pointer"
                      >
                        🧾 Nota
                      </button>

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleCancel(order.id)}
                        className="text-red-600 hover:underline cursor-pointer"
                      >
                        Anular venta
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {isAiModalOpen && (
        <SalesAssistantModal onClose={() => setIsAiModalOpen(false)} />
      )}

       {/* receiptOrder */}
      {receiptOrder && (
        <ReceiptPreviewModal
          store={storeInfo}
          order={receiptOrder}
          onClose={() => setReceiptOrder(null)}
        />
      )}

      {editingOrder && (
        <OrderEditModal
          order={editingOrder}
          catalogProducts={catalogProducts}
          onClose={() => setEditingOrder(null)}
        />
      )}
    </div>


  )

}