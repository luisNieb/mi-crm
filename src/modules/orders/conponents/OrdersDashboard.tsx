'use client'

import { SalesAssistantModal } from '@/src/modules/analytics-ai/SalesAssistantModal'
import { useCallback, useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useOrdersSync } from '@/src/hooks/useOrdersSync'
import { confirmOrderAction, cancelOrderAction } from '../order.actions'
import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'
import {
  OrderEditModal,
  EditableOrder,
  CatalogProductOption,
} from './OrderEditModal'
import { Button } from '@/src/components/ui/Button'
import { PaginationBar } from '@/src/components/shared/PaginationBar'
import { CashTenderedPanel } from '@/src/components/shared/CashTenderedPanel'
import {
  formatCashMoney,
  getCashTenderedValues,
  isOrderAlreadyPaid,
  type CashTenderedValues,
} from '../cash-tendered'
import { TicketPreviewModal } from '@/src/components/shared/TicketPreviewModal'
import { mapOrderToSaleTicket } from '@/src/modules/tickets/ticket.mappers'
import type { StoreTicketSettings } from '@/src/modules/tickets/ticket.types'
import type { SerializedOrder } from '../order.types'
import {
  PAYMENT_METHOD_OPTIONS,
  getPaymentMethodIcon,
  getPaymentMethodLabel,
  type PaymentMethod,
} from '../payment-method'
import { PaymentMethodSelector } from '../PaymentMethodSelector'
import { buildSalesCsv } from '../sales-export'
import { formatSelectedAddonsInline } from '@/src/lib/addons'

export type { SerializedOrder } from '../order.types'

// El aviso de pedido nuevo se oculta solo para no estorbar.
const NOTICE_TIMEOUT_MS = 6_000

interface OrdersDashboardProps {
  orders: SerializedOrder[]
  catalogProducts: CatalogProductOption[]
  ticketSettings: StoreTicketSettings
  storeSlug: string
  canExportSales: boolean
  dateFilter: {
    selectedDateKey: string
    todayDateKey: string
    yesterdayDateKey: string
  }
  kpis: {
    todayTotal: number
    last7DaysTotal: number
    monthTotal: number
    preparingCount: number
    preparingAmount: number
  }
  pagination: {
    page: number
    pageSize: number
    totalItems: number
    totalPages: number
  }
  filters: {
    q: string
    paymentMethod: string
  }
  selectedDayTotal: number
  onOpenAiAssistant?: () => void
}

function formatDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-')
  if (!year || !month || !day) return dateKey
  return `${day}/${month}/${year}`
}

export function OrdersDashboard({
  ticketSettings,
  orders,
  catalogProducts,
  storeSlug,
  canExportSales,
  dateFilter,
  kpis,
  pagination,
  filters,
  selectedDayTotal,
  onOpenAiAssistant,
}: OrdersDashboardProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [activeTab, setActiveTab] = useState<'PENDING' | 'COMPLETED'>(() =>
    // Con una fecha histórica o una página > 1 siempre abrimos ventas.
    dateFilter.selectedDateKey !== dateFilter.todayDateKey ||
    pagination.page > 1
      ? 'COMPLETED'
      : orders.some((order) => order.status === 'PENDING')
        ? 'PENDING'
        : 'COMPLETED'
  )
  const [searchInput, setSearchInput] = useState(filters.q)
  const [editingOrder, setEditingOrder] = useState<EditableOrder | null>(null)
  const [cashModalOrder, setCashModalOrder] = useState<SerializedOrder | null>(
    null
  )
  const [error, setError] = useState<string | null>(null)
  const [paymentMethods, setPaymentMethods] = useState<
    Record<string, PaymentMethod>
  >({})
  const [isPending, startTransition] = useTransition()
  const [isRefreshing, startRefresh] = useTransition()

  const getOrderPaymentMethod = (order: SerializedOrder): PaymentMethod =>
    isOrderAlreadyPaid(order)
      ? order.paymentMethod ?? 'CASH'
      : paymentMethods[order.id] ?? order.paymentMethod ?? 'CASH'
  //analitics
  const [isAiModalOpen, setIsAiModalOpen] = useState(false)

  //receipt
  const [receiptOrder, setReceiptOrder] = useState<SerializedOrder | null>(null)

  // Aviso discreto cuando aparece un pedido nuevo en Neon.
  const [notice, setNotice] = useState<string | null>(null)

  // /ventas no mantiene polling continuo: solo sincroniza al enfocar la
  // ventana o volver visible la pestaña.
  useOrdersSync({
    continuousPolling: false,
    onNewActionableOrder: () => setNotice('¡Nuevo pedido recibido!'),
  })

  // Nota: `orders` se renderiza directo desde props. `router.refresh()` entrega
  // el payload fresco del Server Component, así que no se copia a useState.
  // Ocultar el aviso automáticamente pasados unos segundos.
  useEffect(() => {
    if (!notice) return
    const timeoutId = window.setTimeout(
      () => setNotice(null),
      NOTICE_TIMEOUT_MS
    )
    return () => window.clearTimeout(timeoutId)
  }, [notice])

  const updateQuery = useCallback(
    (
      updates: Record<string, string | null>,
      options?: { replace?: boolean }
    ) => {
      const params = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === '') {
          params.delete(key)
        } else {
          params.set(key, value)
        }
      }
      // Cualquier cambio de fecha o filtro vuelve a la primera página.
      params.delete('page')
      const query = params.toString()
      const href = query ? `${pathname}?${query}` : pathname
      if (options?.replace) {
        router.replace(href, { scroll: false })
      } else {
        router.push(href, { scroll: false })
      }
    },
    [pathname, router, searchParams]
  )

  // En móvil, si la URL no trae `limit`, ajustamos a 5 ventas por página
  // después de hidratar (sin mismatch de SSR).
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

  // Mantiene el buscador sincronizado con la URL (atrás/adelante o enlaces).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setSearchInput(filters.q)
  }, [filters.q])
  /* eslint-enable react-hooks/set-state-in-effect */

  // Búsqueda con debounce en la URL para consultar todo el historial.
  useEffect(() => {
    const normalized = searchInput.trim()
    if (normalized === filters.q) return
    const timeoutId = window.setTimeout(() => {
      setActiveTab('COMPLETED')
      updateQuery({ q: normalized || null }, { replace: true })
    }, 350)
    return () => window.clearTimeout(timeoutId)
  }, [searchInput, filters.q, updateQuery])

  const pendingOrders = orders.filter((o) => o.status === 'PENDING')
  // Las ventas realizadas llegan paginadas desde el servidor; se ordenan de
  // la más reciente a la más antigua.
  const completedOrders = orders
    .filter((o) => o.status === 'COMPLETED')
    .sort((a, b) =>
      (b.confirmedAt ?? b.createdAt).localeCompare(
        a.confirmedAt ?? a.createdAt
      )
    )
  const visibleOrders = activeTab === 'PENDING' ? pendingOrders : completedOrders

  const isViewingToday = dateFilter.selectedDateKey === dateFilter.todayDateKey

  const goToDate = (dateKey: string) => {
    setActiveTab('COMPLETED')
    startTransition(() => {
      updateQuery({
        fecha:
          dateKey && dateKey !== dateFilter.todayDateKey ? dateKey : null,
      })
    })
  }

  const handleLimitChange = (nextLimit: number) => {
    setActiveTab('COMPLETED')
    updateQuery({ limit: String(nextLimit) })
  }

  const executeConfirm = (
    order: SerializedOrder,
    paymentMethod: PaymentMethod,
    cashTender?: { cashReceived?: number | null; changeGiven?: number | null }
  ) => {
    setError(null)
    startTransition(async () => {
      const res = await confirmOrderAction(order.id, paymentMethod, cashTender)
      if ('error' in res) setError(res.error)
      else router.refresh()
    })
  }

  const handleConfirm = (order: SerializedOrder) => {
    const method = getOrderPaymentMethod(order)
    const alreadyPaid = isOrderAlreadyPaid(order)
    if (!alreadyPaid && method === 'CASH') {
      setError(null)
      setCashModalOrder(order)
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
    if (!cashModalOrder) return
    const target = cashModalOrder
    setCashModalOrder(null)
    executeConfirm(target, 'CASH', {
      cashReceived: cash.cashReceived,
      changeGiven: cash.changeGiven,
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

  const handleExportCsv = () => {
    const csv = buildSalesCsv(completedOrders)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ventas-${storeSlug}-${dateFilter.selectedDateKey}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="flex flex-col gap-4 pb-10">
      {/* Header horizontal */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-lg font-extrabold text-gray-900">
            Ventas y Pedidos WhatsApp
          </h1>
          <p className="mt-0.5 text-xs text-gray-500">
            Confirma tus ventas cerradas, ajusta piezas y controla tus ingresos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <Link
            href="/vender"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-gray-900 px-3 text-xs font-bold text-white transition-colors hover:bg-gray-800"
          >
            + Nueva venta
          </Link>

          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isRefreshing}
            onClick={() => startRefresh(() => router.refresh())}
            className="shrink-0 text-[11px] font-semibold text-gray-600"
          >
            {isRefreshing ? 'Actualizando…' : '↻ Actualizar'}
          </Button>

          {canExportSales && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700 cursor-pointer"
            >
              Exportar CSV
            </button>
          )}
        </div>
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

      {/* Fila superior de resumen: KPIs + Asistente IA */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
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
        </div>

        {!onOpenAiAssistant && (
          <div className="lg:col-span-5">
            <button
              type="button"
              onClick={() => setIsAiModalOpen(true)}
              className="flex h-full w-full items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-left transition-colors hover:bg-indigo-100/70 cursor-pointer"
            >
              <div>
                <p className="text-xs font-extrabold text-indigo-950">
                  ✨ Preguntar a mis ventas (Voz o Texto)
                </p>
                <p className="text-[11px] text-indigo-700">
                  Ej. &ldquo;Dame el resumen de ventas de los últimos 5 días&rdquo;
                </p>
              </div>
              <span className="shrink-0 rounded-xl bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white">
                Consultar
              </span>
            </button>
          </div>
        )}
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

      {/* Barra de controles: fecha a la izquierda, pestañas a la derecha */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-gray-200 bg-white px-2.5 py-2 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-600">
            <span>Fecha de ventas</span>
            <input
              type="date"
              value={dateFilter.selectedDateKey}
              max={dateFilter.todayDateKey}
              onChange={(event) => {
                if (event.target.value) goToDate(event.target.value)
              }}
              className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs font-semibold text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </label>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goToDate(dateFilter.todayDateKey)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                isViewingToday
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => goToDate(dateFilter.yesterdayDateKey)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                dateFilter.selectedDateKey === dateFilter.yesterdayDateKey
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Ayer
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-gray-200/75 p-1 lg:w-[340px] lg:shrink-0">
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
            Ventas realizadas ({pagination.totalItems})
          </button>
        </div>
      </div>

      {/* Filtros del historial: búsqueda y método de pago */}
      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-2 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          placeholder="Buscar cliente, folio o producto…"
          aria-label="Buscar en ventas realizadas"
          className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs font-medium text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none sm:max-w-md sm:text-sm"
        />

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filters.paymentMethod || 'ALL'}
            onChange={(event) => {
              setActiveTab('COMPLETED')
              updateQuery({
                metodo: event.target.value === 'ALL' ? null : event.target.value,
              })
            }}
            aria-label="Filtrar por método de pago"
            className="h-10 cursor-pointer rounded-xl border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 focus:border-gray-900 focus:outline-none"
          >
            <option value="ALL">Todos los métodos</option>
            {PAYMENT_METHOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.icon} {option.label}
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="Ventas por página"
            className="flex h-10 items-center gap-1 rounded-xl bg-gray-100 p-1"
          >
            <span className="px-1.5 text-[10px] font-semibold text-gray-500">
              Por página
            </span>
            {[5, 10].map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={pagination.pageSize === size}
                onClick={() => handleLimitChange(size)}
                className={`h-8 min-w-8 cursor-pointer rounded-lg px-2 text-xs font-bold transition-colors ${
                  pagination.pageSize === size
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!isViewingToday && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
          <p className="text-[11px] font-semibold text-amber-900">
            Mostrando ventas del {formatDateKey(dateFilter.selectedDateKey)} —{' '}
            {pagination.totalItems}{' '}
            {pagination.totalItems === 1 ? 'venta' : 'ventas'} ($
            {selectedDayTotal.toLocaleString('es-MX')})
          </p>
          <button
            type="button"
            onClick={() => goToDate(dateFilter.todayDateKey)}
            className="shrink-0 cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
          >
            Ver hoy
          </button>
        </div>
      )}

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
              : isViewingToday
                ? 'Aún no hay ventas realizadas hoy'
                : `No hay ventas el ${formatDateKey(dateFilter.selectedDateKey)}`}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {activeTab === 'PENDING'
              ? 'Cuando tus clientes envíen su carrito por WhatsApp aparecerán aquí.'
              : isViewingToday
                ? 'Marca las comandas como terminadas en Pedidos para registrar tus ingresos.'
                : 'Elige otra fecha o vuelve a hoy para consultar los movimientos recientes.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {visibleOrders.map((order) => {
            const totalPieces = order.items.reduce(
              (acc, i) => acc + i.quantity,
              0
            )
            const alreadyPaid = isOrderAlreadyPaid(order)
            return (
              <div
                key={order.id}
                className="flex h-full flex-col justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex flex-col gap-3">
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
                      {order.fulfillmentType === 'DELIVERY' && (
                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                          🛵 A domicilio
                        </span>
                      )}
                      {order.tableName && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          🪑 {order.tableName}
                        </span>
                      )}
                    </div>

                    {order.customerStats && order.customerStats.totalOrders > 1 && (
                      <p className="mt-1 text-[11px] font-semibold text-indigo-600">
                        ⭐ Cliente frecuente · {order.customerStats.totalOrders}{' '}
                        compras (${order.customerStats.totalSpent.toLocaleString('es-MX')})
                      </p>
                    )}

                    <p className="mt-0.5 text-[11px] text-gray-400">
                      {new Date(order.createdAt).toLocaleString('es-MX', {
                        timeZone: MEXICO_TIME_ZONE,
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
                      <span className="min-w-0">
                        <span className="block truncate">
                          <strong className="text-gray-900">{item.quantity}x</strong>{' '}
                          {item.productName} ({item.color}, {item.size})
                        </span>
                        {item.selectedAddons && item.selectedAddons.length > 0 && (
                          <span className="mt-0.5 block text-[10px] font-semibold text-sky-700">
                            {formatSelectedAddonsInline(item.selectedAddons)}
                          </span>
                        )}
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

                {(order.discountAmount ?? 0) > 0 && (
                  <p className="rounded-lg border border-emerald-100 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                    🎟️ Cupón {order.couponCode ?? 'aplicado'} · Descuento -$
                    {(order.discountAmount ?? 0).toLocaleString('es-MX')}
                  </p>
                )}

                {(order.tipAmount ?? 0) > 0 && (
                  <p className="rounded-lg border border-sky-100 bg-sky-50 px-2.5 py-1.5 text-[11px] font-semibold text-sky-800">
                    💵 Propina incluida: $
                    {(order.tipAmount ?? 0).toLocaleString('es-MX')}
                  </p>
                )}

                {order.fulfillmentType === 'DELIVERY' && (
                  <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 px-2.5 py-2 text-[11px] text-indigo-900">
                    <p className="font-bold">
                      🛵 Datos de entrega a domicilio
                    </p>
                    <div className="mt-1 flex flex-col gap-0.5">
                      <p>
                        <strong>Recibe:</strong>{' '}
                        {order.deliveryRecipient || '—'}
                      </p>
                      <p>
                        <strong>Teléfono:</strong>{' '}
                        {order.deliveryPhone || '—'}
                      </p>
                      <p>
                        <strong>Dirección:</strong>{' '}
                        {[order.deliveryStreet, order.deliveryCity]
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </p>
                      {order.deliveryReferences && (
                        <p>
                          <strong>Referencias:</strong>{' '}
                          {order.deliveryReferences}
                        </p>
                      )}
                      {(order.deliveryFee ?? 0) > 0 && (
                        <p>
                          <strong>Envío:</strong> $
                          {(order.deliveryFee ?? 0).toLocaleString('es-MX')}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                </div>

                {/* Acciones según estado */}
                {order.status === 'PENDING' ? (
                  <div className="flex flex-col gap-2.5 pt-1">
                    {alreadyPaid ? (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-extrabold text-emerald-900">
                        ✓ Pagado · {getPaymentMethodIcon(order.paymentMethod)}{' '}
                        {getPaymentMethodLabel(order.paymentMethod)}
                        {order.cashReceived != null && (
                          <span className="mt-0.5 block text-[10px] font-semibold text-emerald-700">
                            Recibido: $
                            {formatCashMoney(order.cashReceived)} · Cambio: $
                            {formatCashMoney(order.changeGiven ?? 0)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <PaymentMethodSelector
                        value={getOrderPaymentMethod(order)}
                        onChange={(method) =>
                          setPaymentMethods((previous) => ({
                            ...previous,
                            [order.id]: method,
                          }))
                        }
                        disabled={isPending}
                      />
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                        disabled={isPending}
                        onClick={() => handleConfirm(order)}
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
                        className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                      >
                        Descartar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[11px] text-gray-500">
                    <span>
                      ✅ Venta realizada{' '}
                      {new Date(
                        order.confirmedAt ?? order.createdAt
                      ).toLocaleDateString('es-MX', {
                        timeZone: MEXICO_TIME_ZONE,
                      })}{' '}
                      · {getPaymentMethodIcon(order.paymentMethod)}{' '}
                      {getPaymentMethodLabel(order.paymentMethod)}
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

      {activeTab === 'COMPLETED' && (
        <PaginationBar
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
        />
      )}

      {isAiModalOpen && (
        <SalesAssistantModal onClose={() => setIsAiModalOpen(false)} />
      )}

       {/* receiptOrder */}
      {receiptOrder && (
        <TicketPreviewModal
          ticket={mapOrderToSaleTicket(receiptOrder)}
          settings={ticketSettings}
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

      {cashModalOrder && (
        <OrdersCashConfirmModal
          key={cashModalOrder.id}
          order={cashModalOrder}
          isBusy={isPending}
          onCancel={() => {
            if (isPending) return
            setCashModalOrder(null)
          }}
          onConfirm={handleCashConfirm}
        />
      )}
    </div>
  )
}

function OrdersCashConfirmModal({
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
        aria-labelledby="orders-cash-confirm-title"
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div>
            <h2
              id="orders-cash-confirm-title"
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