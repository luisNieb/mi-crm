'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

import { Button } from '@/src/components/ui/Button'
import { PaginationBar } from '@/src/components/shared/PaginationBar'
import { CashTenderedPanel } from '@/src/components/shared/CashTenderedPanel'
import { useOrdersSync } from '@/src/hooks/useOrdersSync'
import {
  formatCashMoney,
  getCashTenderedValues,
  isOrderAlreadyPaid,
  type CashTenderedValues,
} from '../cash-tendered'
import { OrderSoundToggle } from '../OrderSoundToggle'
import { notifyOrdersChanged } from '../useOrderNotifications'
import {
  cancelOrderAction,
  completeOrderAction,
  confirmOrderAction,
} from '../order.actions'
import {
  formatElapsedTime,
  getOrderSourceLabel,
  getOrderStatusLabel,
} from '../order-flow'
import {
  OrderEditModal,
  type CatalogProductOption,
  type EditableOrder,
} from './OrderEditModal'
import type { ReceiptStoreInfo } from '../../receipt/teceipt.generator'
import { TicketPreviewModal } from '@/src/components/shared/TicketPreviewModal'
import {
  mapOrderToComandaTicket,
  mapOrderToSaleTicket,
} from '@/src/modules/tickets/ticket.mappers'
import type {
  StoreTicketSettings,
  TicketData,
} from '@/src/modules/tickets/ticket.types'
import type { SerializedOrder } from '../order.types'
import {
  getPaymentMethodIcon,
  getPaymentMethodLabel,
  type PaymentMethod,
} from '../payment-method'
import { PaymentMethodSelector } from '../PaymentMethodSelector'
import { markTableRoundServedAction } from '@/src/modules/tables/table.actions'
import { formatMexicoTime } from '@/src/modules/tables/table.service'
import { formatSelectedAddonsInline } from '@/src/lib/addons'
import type { TablePendingRound } from '@/src/modules/tables/table.types'

// La vista operativa se mantiene fresca sin recargar la página.
const NOTICE_TIMEOUT_MS = 6_000
// Actualiza el "tiempo transcurrido" de las comandas.
const CLOCK_INTERVAL_MS = 30_000

type TabKey = 'PREPARING' | 'PENDING' | 'COMPLETED' | 'CANCELLED'

interface PedidosOperacionesProps {
  orders: SerializedOrder[]
  catalogProducts: CatalogProductOption[]
  tableRounds?: TablePendingRound[]
  storeInfo: ReceiptStoreInfo
  ticketSettings: StoreTicketSettings
  canViewSales: boolean
  pagination: {
    page: number
    pageSize: number
    totalItems: number
    totalPages: number
  }
}

interface TabDefinition {
  key: TabKey
  label: string
  count: number
}

function money(value: number) {
  return value.toLocaleString('es-MX')
}

function registeredLabel(iso: string) {
  return new Date(iso).toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function sourceBadgeClass(source?: 'CATALOG' | 'POS') {
  return source === 'POS'
    ? 'bg-indigo-100 text-indigo-700'
    : 'bg-sky-100 text-sky-700'
}

function OrderCard({
  order,
  mode,
  isFood,
  nowMs,
  isBusy,
  disabled,
  paymentMethod,
  onPaymentMethodChange,
  onComplete,
  onConfirm,
  onEdit,
  onCancel,
  onComanda,
  onTicket,
}: {
  order: SerializedOrder
  mode: TabKey
  isFood: boolean
  nowMs: number | null
  isBusy: boolean
  disabled: boolean
  paymentMethod: PaymentMethod
  onPaymentMethodChange: (method: PaymentMethod) => void
  onComplete: () => void
  onConfirm: () => void
  onEdit: () => void
  onCancel: () => void
  onComanda: () => void
  onTicket: () => void
}) {
  const totalPieces = order.items.reduce((acc, item) => acc + item.quantity, 0)
  const alreadyPaid = isOrderAlreadyPaid(order)
  const elapsed =
    nowMs !== null
      ? formatElapsedTime(order.createdAt, nowMs)
      : registeredLabel(order.createdAt)

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 shadow-2xs ${
        mode === 'PREPARING'
          ? 'border-amber-200'
          : mode === 'CANCELLED'
            ? 'border-gray-200 opacity-80'
            : 'border-gray-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-gray-900 px-2 py-0.5 text-[11px] font-extrabold text-white">
              #{order.folio}
            </span>
            <h3 className="truncate text-sm font-extrabold text-gray-900">
              {order.customerName}
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${sourceBadgeClass(
                order.source
              )}`}
            >
              {getOrderSourceLabel(order.source)}
            </span>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-700">
              {order.isWholesale ? 'Mayoreo' : 'Menudeo'}
            </span>
            {order.fulfillmentType === 'DELIVERY' && (
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                🛵 A domicilio
              </span>
            )}
          </div>

          <p className="mt-1 text-[11px] text-gray-500">
            {mode === 'PREPARING' ? (
              <>
                ⏱ <strong className="font-semibold text-amber-700">{elapsed}</strong>
                {' · '}
                registrado {registeredLabel(order.createdAt)}
              </>
            ) : mode === 'COMPLETED' ? (
              <>
                ✅ Venta realizada{' '}
                {registeredLabel(
                  order.confirmedAt ?? order.updatedAt ?? order.createdAt
                )}
              </>
            ) : (
              <>Registrado {registeredLabel(order.createdAt)}</>
            )}
            {' · '}
            {totalPieces} {totalPieces === 1 ? 'pieza' : 'piezas'}
          </p>

          {order.customerStats && order.customerStats.totalOrders > 1 && (
            <p className="mt-1 text-[11px] font-semibold text-indigo-600">
              ⭐ Cliente frecuente · {order.customerStats.totalOrders} compras ($
              {money(order.customerStats.totalSpent)})
            </p>
          )}
        </div>

        <p className="shrink-0 text-base font-extrabold text-gray-900">
          ${money(order.totalAmount)}
        </p>
      </div>

      <div className="flex flex-col gap-1 rounded-xl bg-gray-50 p-2.5">
        {order.items.map((item, index) => (
          <div
            key={index}
            className="flex items-start justify-between gap-2 text-xs text-gray-700"
          >
            <span className="min-w-0">
              <strong className="text-gray-900">{item.quantity}x</strong>{' '}
              {item.productName}
              <span className="block text-[11px] text-gray-500">
                {item.color} · {item.size}
              </span>
              {item.selectedAddons && item.selectedAddons.length > 0 && (
                <span
                  className={`mt-1 inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                    mode === 'PREPARING'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-sky-50 text-sky-800'
                  }`}
                >
                  {formatSelectedAddonsInline(item.selectedAddons)}
                </span>
              )}
            </span>
            <span className="shrink-0 font-semibold text-gray-900">
              ${money(item.unitPrice * item.quantity)}
            </span>
          </div>
        ))}
      </div>

      {order.notes && (
        <p className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-xs italic text-amber-900">
          📝 {order.notes}
        </p>
      )}

      {(order.discountAmount ?? 0) > 0 && (
        <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          🎟️ Cupón {order.couponCode ?? 'aplicado'} · Descuento -$
          {money(order.discountAmount ?? 0)}
        </p>
      )}

      {order.fulfillmentType === 'DELIVERY' && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2.5 text-[11px] text-indigo-900">
          <p className="font-bold">🛵 Datos de entrega a domicilio</p>
          <div className="mt-1 flex flex-col gap-0.5">
            <p>
              <strong>Recibe:</strong> {order.deliveryRecipient || '—'}
            </p>
            <p>
              <strong>Teléfono:</strong> {order.deliveryPhone || '—'}
            </p>
            <p>
              <strong>Dirección:</strong>{' '}
              {[order.deliveryStreet, order.deliveryCity]
                .filter(Boolean)
                .join(', ') || '—'}
            </p>
            {order.deliveryReferences && (
              <p>
                <strong>Referencias:</strong> {order.deliveryReferences}
              </p>
            )}
            {(order.deliveryFee ?? 0) > 0 && (
              <p>
                <strong>Envío:</strong> ${money(order.deliveryFee ?? 0)}
              </p>
            )}
          </div>
        </div>
      )}

      {mode === 'PREPARING' && (
        <div className="flex flex-col gap-2.5 pt-0.5">
          {alreadyPaid ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-emerald-900">
                  ✓ Pagado · {getPaymentMethodIcon(order.paymentMethod)}{' '}
                  {getPaymentMethodLabel(order.paymentMethod)}
                </span>
                {order.cashReceived != null && (
                  <span className="text-[10px] font-semibold text-emerald-700">
                    Recibido: ${formatCashMoney(order.cashReceived)} · Cambio: $
                    {formatCashMoney(order.changeGiven ?? 0)}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <PaymentMethodSelector
              value={paymentMethod}
              onChange={onPaymentMethodChange}
              disabled={disabled || isBusy}
            />
          )}
          <div className="flex flex-col gap-2 pt-0.5 sm:flex sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={disabled || isBusy}
              onClick={onComplete}
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-semibold leading-tight text-white transition-all duration-150 hover:bg-emerald-700 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer sm:w-auto sm:flex-1"
            >
              {isBusy
                ? 'Guardando…'
                : isFood
                  ? '✓ Listo para entregar'
                  : '✓ Terminado'}
            </button>
            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-row sm:items-center">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={disabled}
                onClick={onComanda}
              >
                Comanda
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={disabled}
                onClick={onTicket}
              >
                Ticket
              </Button>
              <button
                type="button"
                disabled={disabled}
                onClick={onCancel}
                className="w-full rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-center text-xs font-semibold leading-tight text-red-600 hover:bg-red-100 cursor-pointer disabled:opacity-50 sm:w-auto"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'PENDING' && (
        <div className="flex flex-col gap-2.5 pt-0.5">
          <PaymentMethodSelector
            value={paymentMethod}
            onChange={onPaymentMethodChange}
            disabled={disabled || isBusy}
          />
          <div className="flex flex-col gap-2 pt-0.5 sm:flex sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={disabled || isBusy}
              onClick={onConfirm}
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-semibold leading-tight text-white transition-all duration-150 hover:bg-emerald-700 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer sm:w-auto sm:flex-1"
            >
              {isBusy ? 'Confirmando…' : '✓ Confirmar venta'}
            </button>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-row sm:items-center">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={disabled}
                onClick={onEdit}
              >
                Editar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={disabled}
                onClick={onComanda}
              >
                Comanda
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full sm:w-auto"
                disabled={disabled}
                onClick={onTicket}
              >
                Ticket
              </Button>
              <button
                type="button"
                disabled={disabled}
                onClick={onCancel}
                className="w-full rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-center text-xs font-semibold leading-tight text-red-600 hover:bg-red-100 cursor-pointer disabled:opacity-50 sm:w-auto"
              >
                Descartar
              </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'COMPLETED' && (
        <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[11px] text-gray-500">
          <span>
            {getOrderStatusLabel(order.status, { food: isFood })} ·{' '}
            {getPaymentMethodIcon(order.paymentMethod)}{' '}
            {getPaymentMethodLabel(order.paymentMethod)}
            {order.paymentMethod === 'CASH' && order.cashReceived != null && (
              <span className="mt-0.5 block text-[10px] text-gray-400">
                Recibido: ${formatCashMoney(order.cashReceived)} · Cambio: $
                {formatCashMoney(order.changeGiven ?? 0)}
              </span>
            )}
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onComanda}
              className="cursor-pointer rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 font-bold text-gray-800 hover:bg-gray-100"
            >
              Comanda
            </button>
            <button
              type="button"
              onClick={onTicket}
              className="cursor-pointer rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 font-bold text-gray-800 hover:bg-gray-100"
            >
              Ticket
            </button>
            <button
              type="button"
              disabled={disabled || isBusy}
              onClick={onCancel}
              className="text-red-600 hover:underline cursor-pointer disabled:opacity-50"
            >
              Anular venta
            </button>
          </div>
        </div>
      )}

      {mode === 'CANCELLED' && (
        <p className="border-t border-gray-100 pt-2 text-[11px] font-semibold text-red-600">
          Pedido cancelado
        </p>
      )}
    </div>
  )
}

export function PedidosOperaciones({
  orders,
  catalogProducts,
  tableRounds = [],
  storeInfo,
  ticketSettings,
  canViewSales,
  pagination,
}: PedidosOperacionesProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const isFood = storeInfo.businessType === 'FOOD'

  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    if (pagination.page > 1) return 'COMPLETED'
    if (orders.some((order) => order.status === 'PREPARING')) return 'PREPARING'
    if (orders.some((order) => order.status === 'PENDING')) return 'PENDING'
    return 'COMPLETED'
  })
  const [optimisticCompleted, setOptimisticCompleted] = useState<
    Record<string, string>
  >({})
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null)
  const [busyRoundKey, setBusyRoundKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [clockNow, setClockNow] = useState<number | null>(null)
  const [ticketTarget, setTicketTarget] = useState<TicketData | null>(null)
  const [editingOrder, setEditingOrder] = useState<EditableOrder | null>(null)
  const [cashModal, setCashModal] = useState<{
    order: SerializedOrder
    action: 'confirm' | 'complete'
    paymentMethod: PaymentMethod
  } | null>(null)
  const [paymentMethods, setPaymentMethods] = useState<
    Record<string, PaymentMethod>
  >({})
  const [isPending, startTransition] = useTransition()

  const getOrderPaymentMethod = (order: SerializedOrder): PaymentMethod =>
    isOrderAlreadyPaid(order)
      ? order.paymentMethod ?? 'CASH'
      : paymentMethods[order.id] ?? order.paymentMethod ?? 'CASH'

  // Polling continuo únicamente en /pedidos; se pausa al ocultar la pestaña.
  useOrdersSync({
    continuousPolling: true,
    onNewActionableOrder: () => {
      setNotice('¡Nueva comanda recibida!')
      notifyOrdersChanged()
    },
  })

  // Reloj local para "tiempo transcurrido".
  useEffect(() => {
    // `setState` dentro de un callback (no en el cuerpo del efecto) para que
    // el reloj arranque después de la hidratación sin diferencias SSR/cliente.
    const timeoutId = window.setTimeout(() => setClockNow(Date.now()), 0)
    const intervalId = window.setInterval(
      () => setClockNow(Date.now()),
      CLOCK_INTERVAL_MS
    )
    return () => {
      window.clearTimeout(timeoutId)
      window.clearInterval(intervalId)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timeoutId = window.setTimeout(
      () => setNotice(null),
      NOTICE_TIMEOUT_MS
    )
    return () => window.clearTimeout(timeoutId)
  }, [notice])

  // En móvil, si la URL no trae `limit`, ajustamos a 5 ventas por página
  // después de hidratar (mismo patrón SSR-safe que /ventas).
  const hasExplicitLimit = searchParams.has('limit')
  useEffect(() => {
    if (hasExplicitLimit) return
    if (typeof window === 'undefined') return
    if (!window.matchMedia('(max-width: 1023px)').matches) return
    const params = new URLSearchParams(searchParams.toString())
    params.set('limit', '5')
    params.delete('page')
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    })
  }, [hasExplicitLimit, pathname, router, searchParams])

  // Las órdenes que acabamos de cerrar se mueven al instante a la pestaña de
  // ventas realizadas, sin esperar al refresco del servidor. Cuando el payload
  // fresco ya trae COMPLETED/CANCELLED, el estado del servidor manda.
  const effectiveOrders = useMemo(
    () =>
      orders.map((order) => {
        const optimisticAt = optimisticCompleted[order.id]
        if (!optimisticAt) return order
        if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
          return order
        }
        return {
          ...order,
          status: 'COMPLETED' as const,
          confirmedAt: optimisticAt,
        }
      }),
    [orders, optimisticCompleted]
  )

  const preparingOrders = useMemo(
    () =>
      effectiveOrders
        .filter((order) => order.status === 'PREPARING')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [effectiveOrders]
  )
  const pendingOrders = useMemo(
    () =>
      effectiveOrders
        .filter((order) => order.status === 'PENDING')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [effectiveOrders]
  )
  const completedOrders = useMemo(
    () =>
      effectiveOrders
        .filter((order) => order.status === 'COMPLETED')
        .sort((a, b) =>
          (b.confirmedAt ?? b.updatedAt ?? b.createdAt).localeCompare(
            a.confirmedAt ?? a.updatedAt ?? a.createdAt
          )
        ),
    [effectiveOrders]
  )
  const cancelledOrders = useMemo(
    () =>
      effectiveOrders
        .filter((order) => order.status === 'CANCELLED')
        .sort((a, b) =>
          (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt)
        ),
    [effectiveOrders]
  )

  const completedTotalCount = Math.max(
    pagination.totalItems,
    completedOrders.length
  )

  const tabs = useMemo<TabDefinition[]>(() => {
    const next: TabDefinition[] = []

    // "Por preparar" siempre está disponible en alimentos (aunque esté vacía);
    // en retail solo aparece si realmente hay pedidos en preparación.
    if (isFood || preparingOrders.length > 0) {
      next.push({
        key: 'PREPARING',
        label: 'Por preparar',
        count: preparingOrders.length,
      })
    }

    if (!isFood || pendingOrders.length > 0) {
      next.push({
        key: 'PENDING',
        label: 'Por confirmar',
        count: pendingOrders.length,
      })
    }

    next.push({
      key: 'COMPLETED',
      label: 'Ventas realizadas',
      count: completedTotalCount,
    })

    if (cancelledOrders.length > 0) {
      next.push({
        key: 'CANCELLED',
        label: 'Cancelados',
        count: cancelledOrders.length,
      })
    }

    return next
  }, [cancelledOrders.length, completedTotalCount, isFood, pendingOrders.length, preparingOrders.length])

  // Si la pestaña activa dejó de existir (p. ej. se agotaron los cancelados),
  // resolvemos a la primera pestaña con pedidos sin provocar un render extra.
  const resolvedActiveTab: TabKey = tabs.some((tab) => tab.key === activeTab)
    ? activeTab
    : (tabs.find((tab) => tab.count > 0)?.key ?? 'COMPLETED')

  const visibleOrders =
    resolvedActiveTab === 'PREPARING'
      ? preparingOrders
      : resolvedActiveTab === 'PENDING'
        ? pendingOrders
        : resolvedActiveTab === 'COMPLETED'
          ? completedOrders
          : cancelledOrders

  const runOrderAction = (
    order: SerializedOrder,
    action: () => Promise<{
      error?: string
      success?: boolean
      cashReceived?: number | null
      changeGiven?: number | null
    }>,
    messages: { success: string; error: string },
    options?: { optimisticKey?: string; clearOptimisticOnSuccess?: boolean }
  ) => {
    setError(null)
    setBusyOrderId(order.id)

    startTransition(async () => {
      const result = await action()
      setBusyOrderId(null)

      if (result.error) {
        if (options?.optimisticKey) {
          setOptimisticCompleted((previous) => {
            const next = { ...previous }
            delete next[options.optimisticKey!]
            return next
          })
        }
        setError(result.error || messages.error)
        return
      }

      const changeSuffix =
        result.changeGiven != null
          ? ` · Cambio: $${formatCashMoney(result.changeGiven)}`
          : ''
      setNotice(`${messages.success}${changeSuffix}`)
      notifyOrdersChanged()

      // Al cerrar una comanda conservamos la entrada optimista hasta que llegue
      // el payload fresco (evita que la tarjeta "regrese" un frame). Al
      // cancelar sí debemos quitarla para que no la muestre como realizada.
      if (options?.clearOptimisticOnSuccess && options.optimisticKey) {
        setOptimisticCompleted((previous) => {
          const next = { ...previous }
          delete next[options.optimisticKey!]
          return next
        })
      }

      router.refresh()
    })
  }

  const executeComplete = (
    order: SerializedOrder,
    paymentMethod: PaymentMethod,
    cashTender?: { cashReceived?: number | null; changeGiven?: number | null }
  ) => {
    // Actualización optimista inmediata: la tarjeta sale de "Por preparar".
    setOptimisticCompleted((previous) => ({
      ...previous,
      [order.id]: new Date().toISOString(),
    }))

    // Si era la última comanda, mostramos de inmediato las ventas realizadas.
    if (preparingOrders.length <= 1) setActiveTab('COMPLETED')

    runOrderAction(
      order,
      () => completeOrderAction(order.id, paymentMethod, cashTender),
      {
        success: `Pedido #${order.folio} marcado como venta realizada.`,
        error: 'No se pudo marcar el pedido como terminado.',
      },
      { optimisticKey: order.id }
    )
  }

  const handleComplete = (order: SerializedOrder) => {
    const method = getOrderPaymentMethod(order)
    const alreadyPaid = isOrderAlreadyPaid(order)
    if (!alreadyPaid && method === 'CASH') {
      setCashModal({ order, action: 'complete', paymentMethod: method })
      return
    }
    const cashTender =
      alreadyPaid && order.cashReceived != null
        ? {
            cashReceived: order.cashReceived,
            changeGiven: order.changeGiven ?? null,
          }
        : undefined
    executeComplete(order, method, cashTender)
  }

  const executeConfirm = (
    order: SerializedOrder,
    paymentMethod: PaymentMethod,
    cashTender?: { cashReceived?: number | null; changeGiven?: number | null }
  ) => {
    runOrderAction(
      order,
      () => confirmOrderAction(order.id, paymentMethod, cashTender),
      {
        success: `Pedido #${order.folio} confirmado como venta realizada.`,
        error: 'No se pudo confirmar la venta.',
      }
    )
  }

  const handleConfirm = (order: SerializedOrder) => {
    const method = getOrderPaymentMethod(order)
    const alreadyPaid = isOrderAlreadyPaid(order)
    if (!alreadyPaid && method === 'CASH') {
      setCashModal({ order, action: 'confirm', paymentMethod: method })
      return
    }
    const cashTender =
      alreadyPaid && order.cashReceived != null
        ? {
            cashReceived: order.cashReceived,
            changeGiven: order.changeGiven ?? null,
          }
        : undefined
    executeConfirm(order, method, cashTender)
  }

  const handleCashConfirm = (cash: CashTenderedValues) => {
    if (!cashModal) return
    const target = cashModal
    setCashModal(null)
    const tender = {
      cashReceived: cash.cashReceived,
      changeGiven: cash.changeGiven,
    }
    if (target.action === 'complete') {
      executeComplete(target.order, target.paymentMethod, tender)
    } else {
      executeConfirm(target.order, target.paymentMethod, tender)
    }
  }

  const handleCancel = (order: SerializedOrder) => {
    const label =
      order.status === 'COMPLETED' ? 'anular esta venta' : 'cancelar este pedido'
    if (!window.confirm(`¿Seguro que quieres ${label} #${order.folio}?`)) return

    runOrderAction(
      order,
      () => cancelOrderAction(order.id),
      {
        success: `Pedido #${order.folio} cancelado.`,
        error: 'No se pudo cancelar el pedido.',
      },
      {
        optimisticKey: optimisticCompleted[order.id] ? order.id : undefined,
        clearOptimisticOnSuccess: true,
      }
    )
  }

  const handleServeRound = (round: TablePendingRound) => {
    const key = `${round.sessionId}:${round.roundNumber}`
    if (busyRoundKey) return
    setError(null)
    setBusyRoundKey(key)

    startTransition(async () => {
      try {
        const result = await markTableRoundServedAction({
          sessionId: round.sessionId,
          roundNumber: round.roundNumber,
        })
        if ('error' in result) {
          setError(result.error)
          return
        }
        setNotice(
          `Ronda #${round.roundNumber} de ${round.tableName} marcada como servida.`
        )
        notifyOrdersChanged()
        router.refresh()
      } catch {
        setError('No se pudo marcar la ronda como servida.')
      } finally {
        setBusyRoundKey(null)
      }
    })
  }

  const emptyState = {
    PREPARING: {
      title: isFood
        ? 'No hay comandas por preparar'
        : 'No hay pedidos por preparar',
      hint: isFood
        ? 'Las nuevas comandas del POS y del catálogo aparecerán aquí automáticamente.'
        : 'Los pedidos que requieran preparación aparecerán aquí.',
    },
    PENDING: {
      title: 'No hay pedidos por confirmar',
      hint: 'Cuando tus clientes envíen su pedido desde el catálogo aparecerá aquí.',
    },
    COMPLETED: {
      title: 'Aún no hay ventas hoy',
      hint: 'Las ventas de días anteriores están disponibles en el historial.',
    },
    CANCELLED: {
      title: 'No hay pedidos cancelados hoy',
      hint: 'Los pedidos cancelados de días anteriores están en el historial.',
    },
  }[resolvedActiveTab]

  return (
    <div className="flex flex-col gap-4 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold text-gray-900">Pedidos</h1>
          <p className="text-xs text-gray-500">
            {isFood
              ? 'Comandas de cocina/barra y ventas realizadas.'
              : 'Pedidos del catálogo, ventas del POS y su historial.'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <OrderSoundToggle />
          <Link
            href="/vender"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-gray-900 px-3 text-xs font-bold text-white transition-colors hover:bg-gray-800"
          >
            + Nueva venta
          </Link>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-amber-950">
            {isFood ? 'Por preparar' : 'En preparación'}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-700">
            {isFood
              ? 'Comandas activas pendientes de cocina o barra.'
              : 'Pedidos activos pendientes de preparación.'}
          </p>
        </div>
        <span className="flex h-9 min-w-9 shrink-0 items-center justify-center rounded-xl bg-amber-600 px-2.5 text-sm font-extrabold text-white">
          {preparingOrders.length}
        </span>
      </div>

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

      {tableRounds.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-extrabold text-gray-900">
                🍽️ Rondas de mesa en preparación
              </h2>
              <p className="mt-0.5 text-[11px] text-gray-500">
                Consumo pendiente de cocina/barra agrupado por mesa y ronda.
              </p>
            </div>
            <span className="rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
              {tableRounds.length}{' '}
              {tableRounds.length === 1 ? 'ronda' : 'rondas'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {tableRounds.map((round) => {
              const roundKey = `${round.sessionId}:${round.roundNumber}`
              const isRoundBusy = busyRoundKey === roundKey
              const elapsed =
                clockNow !== null
                  ? formatElapsedTime(round.sentAt, clockNow)
                  : formatMexicoTime(round.sentAt)

              return (
                <div
                  key={roundKey}
                  className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-amber-600 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          {round.tableName} · Ronda {round.roundNumber}
                        </span>
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          ⏱ {elapsed}
                        </span>
                      </div>
                      <p className="mt-1.5 truncate text-xs font-extrabold text-gray-900">
                        {round.guestName?.trim() || 'Sin referencia'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-gray-500">
                        Mesero: {round.openedByName?.trim() || '—'} · Enviada{' '}
                        {formatMexicoTime(round.sentAt)}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-extrabold text-gray-900">
                      ${money(round.total)}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5 rounded-xl bg-amber-50/70 p-2.5">
                    {round.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-start justify-between gap-2 text-xs text-gray-700"
                      >
                        <span className="min-w-0">
                          <strong className="text-gray-900">
                            {item.quantity}x
                          </strong>{' '}
                          {item.productName}
                          {item.variantLabel && (
                            <span className="block text-[10px] text-gray-500">
                              {item.variantLabel}
                            </span>
                          )}
                          {item.selectedAddons &&
                            item.selectedAddons.length > 0 && (
                              <span className="mt-1 block text-[10px] font-bold text-amber-800">
                                {formatSelectedAddonsInline(item.selectedAddons)}
                              </span>
                            )}
                          {item.notes && (
                            <span className="mt-1 block rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Nota: {item.notes}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 font-semibold text-gray-900">
                          ${money(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    fullWidth
                    className="bg-emerald-600 hover:bg-emerald-700"
                    isLoading={isRoundBusy}
                    disabled={isPending || busyRoundKey !== null}
                    onClick={() => handleServeRound(round)}
                  >
                    {isRoundBusy
                      ? 'Marcando ronda...'
                      : '✓ Marcar ronda servida'}
                  </Button>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-gray-200/75 p-1 no-scrollbar">
        {tabs.map((tab) => {
          const isActive = resolvedActiveTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                isActive
                  ? 'bg-white text-gray-900 shadow-2xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  tab.key === 'PREPARING' && tab.count > 0
                    ? 'bg-amber-500 text-white'
                    : tab.key === 'COMPLETED'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-gray-200 text-gray-700'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {(resolvedActiveTab === 'COMPLETED' || resolvedActiveTab === 'CANCELLED') && (
        <p className="flex flex-wrap items-center gap-1 px-1 text-[11px] text-gray-500">
          <span>Mostrando movimientos de hoy</span>
          {canViewSales && (
            <>
              <span aria-hidden>·</span>
              <Link
                href="/ventas"
                className="font-semibold text-gray-700 underline-offset-2 hover:underline"
              >
                Ver ventas por fecha
              </Link>
            </>
          )}
        </p>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
          <p className="text-sm font-bold text-gray-800">{emptyState.title}</p>
          <p className="mt-1 text-xs text-gray-500">{emptyState.hint}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">
          {visibleOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              mode={resolvedActiveTab}
              isFood={isFood}
              nowMs={clockNow}
              isBusy={busyOrderId === order.id}
              disabled={isPending || busyOrderId !== null}
              paymentMethod={getOrderPaymentMethod(order)}
              onPaymentMethodChange={(method) =>
                setPaymentMethods((previous) => ({
                  ...previous,
                  [order.id]: method,
                }))
              }
              onComplete={() => handleComplete(order)}
              onConfirm={() => handleConfirm(order)}
              onEdit={() => setEditingOrder(order)}
              onCancel={() => handleCancel(order)}
              onComanda={() => setTicketTarget(mapOrderToComandaTicket(order))}
              onTicket={() => setTicketTarget(mapOrderToSaleTicket(order))}
            />
          ))}
        </div>
      )}

      {resolvedActiveTab === 'COMPLETED' && (
        <PaginationBar
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalItems={completedTotalCount}
        />
      )}

      {ticketTarget && (
        <TicketPreviewModal
          ticket={ticketTarget}
          settings={ticketSettings}
          onClose={() => setTicketTarget(null)}
        />
      )}

      {editingOrder && (
        <OrderEditModal
          order={editingOrder}
          catalogProducts={catalogProducts}
          onClose={() => setEditingOrder(null)}
        />
      )}

      {cashModal && (
        <CashPaymentConfirmModal
          key={`${cashModal.order.id}-${cashModal.action}`}
          order={cashModal.order}
          isBusy={busyOrderId === cashModal.order.id || isPending}
          onCancel={() => {
            if (busyOrderId) return
            setCashModal(null)
          }}
          onConfirm={handleCashConfirm}
        />
      )}
    </div>
  )
}

function CashPaymentConfirmModal({
  order,
  isBusy,
  onCancel,
  onConfirm,
}: {
  order: SerializedOrder
  isBusy: boolean
  onCancel: () => void
  onConfirm: (cash: CashTenderedValues) => void
}) {
  const [cash, setCash] = useState<CashTenderedValues>(() =>
    getCashTenderedValues(order.totalAmount, 0)
  )

  return (
    <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cash-confirm-title"
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div>
            <h2
              id="cash-confirm-title"
              className="text-base font-extrabold text-gray-900"
            >
              Cobro en efectivo · #{order.folio}
            </h2>
            <p className="mt-0.5 text-xs text-gray-500">
              {order.customerName} · Total ${formatCashMoney(order.totalAmount)}{' '}
              MXN
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            aria-label="Cerrar cobro"
            className="rounded-lg px-2 py-1 text-sm font-bold text-gray-500 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <CashTenderedPanel
            totalAmount={order.totalAmount}
            onChange={setCash}
            disabled={isBusy}
            compact
          />
        </div>

        <div className="flex gap-2 border-t border-gray-100 bg-gray-50 px-5 py-4">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={isBusy}
            onClick={onCancel}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            className="flex-1 bg-emerald-600 hover:bg-emerald-700"
            isLoading={isBusy}
            disabled={isBusy || !cash.isValid}
            onClick={() => onConfirm(cash)}
          >
            Confirmar cobro
          </Button>
        </div>
      </div>
    </div>
  )
}
