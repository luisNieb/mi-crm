'use client'

import { useMemo, useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import { formatSelectedAddonsInline } from '@/src/lib/addons'
import type { ReceiptStoreInfo } from '@/src/modules/receipt/teceipt.generator'
import { useTablesBoard } from './useTablesBoard'
import { TableCheckoutDrawer } from './TableCheckoutDrawer'
import { OpenShiftModal } from '@/src/modules/cash-register/OpenShiftModal'
import { OPEN_SHIFT_REQUIRED_ERROR } from '@/src/modules/cash-register/cash.types'
import { TicketPreviewModal } from '@/src/components/shared/TicketPreviewModal'
import { mapTableSessionToPrecheck } from '@/src/modules/tickets/ticket.mappers'
import type { PrecheckTicketData } from '@/src/modules/tickets/ticket.types'
import {
  formatElapsedTime,
  formatMexicoDateTime,
  formatMexicoTime,
  getTableItemPendingQuantity,
  groupSessionItemsByRound,
} from './table.service'
import {
  getTableAvailableCombos,
  isTableSizeAvailable,
  type TableProductCombo,
} from './table.product'
import type {
  TableBoardTable,
  TableProduct,
  TablesBoardData,
  TableSessionDTO,
} from './table.types'

interface TablesBoardClientProps {
  data: TablesBoardData
  isOwner?: boolean
}

function formatMoney(value: number): string {
  return value.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

const ITEM_STATUS_LABELS: Record<
  TableSessionDTO['items'][number]['status'],
  { label: string; className: string }
> = {
  PENDING_KITCHEN: {
    label: 'En preparación',
    className: 'bg-amber-100 text-amber-800',
  },
  SERVED: {
    label: 'Servido',
    className: 'bg-emerald-100 text-emerald-700',
  },
  CANCELLED: {
    label: 'Cancelado',
    className: 'bg-gray-200 text-gray-500 line-through',
  },
}

function QuickTableVariantSelector({
  product,
  labels,
  trackStock,
  onPick,
  onClose,
}: {
  product: TableProduct
  labels: TablesBoardData['labels']
  trackStock: boolean
  onPick: (
    combo: TableProductCombo,
    selectedAddons: Array<{ id: string; name: string; price: number }>
  ) => void
  onClose: () => void
}) {
  const productTracksStock = trackStock && product.trackStock
  const availableColors = useMemo(
    () =>
      product.variants.filter((variant) =>
        variant.sizes.some((size) =>
          isTableSizeAvailable(size, trackStock, product.trackStock)
        )
      ),
    [product, trackStock]
  )

  const [selectedColor, setSelectedColor] = useState(
    availableColors[0]?.color ?? ''
  )

  const activeVariant =
    product.variants.find((variant) => variant.color === selectedColor) ??
    availableColors[0]

  const availableSizes =
    activeVariant?.sizes.filter((size) =>
      isTableSizeAvailable(size, trackStock, product.trackStock)
    ) ?? []

  const [selectedSize, setSelectedSize] = useState(
    availableSizes[0]?.size ?? ''
  )

  const activeAddons = useMemo(
    () => (product.addons ?? []).filter((addon) => addon.isAvailable !== false),
    [product.addons]
  )
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([])
  const selectedAddons = activeAddons
    .filter((addon) => selectedAddonIds.includes(addon.id))
    .map((addon) => ({
      id: addon.id,
      name: addon.name,
      price: Math.max(0, Number(addon.price) || 0),
    }))
  const addonsTotal = selectedAddons.reduce(
    (sum, addon) => sum + addon.price,
    0
  )

  const handleSelectColor = (color: string) => {
    setSelectedColor(color)
    const variant = product.variants.find((entry) => entry.color === color)
    const nextSize = variant?.sizes.find((size) =>
      isTableSizeAvailable(size, trackStock, product.trackStock)
    )?.size
    setSelectedSize(nextSize ?? '')
  }

  const toggleAddon = (addonId: string) => {
    setSelectedAddonIds((previous) =>
      previous.includes(addonId)
        ? previous.filter((id) => id !== addonId)
        : [...previous, addonId]
    )
  }

  const handleConfirm = () => {
    const selectedSizeObj = availableSizes.find(
      (size) => size.size === selectedSize
    )
    const stock =
      productTracksStock && selectedSizeObj
        ? typeof selectedSizeObj.stock === 'number'
          ? Math.max(0, selectedSizeObj.stock)
          : undefined
        : undefined
    onPick(
      {
        color:
          product.variants.length > 0
            ? activeVariant?.color ?? selectedColor
            : 'Estándar',
        size:
          product.variants.length > 0
            ? selectedSize || availableSizes[0]?.size || 'Único'
            : 'Único',
        stock,
        priceOverride:
          selectedSizeObj &&
          typeof selectedSizeObj.priceOverride === 'number' &&
          selectedSizeObj.priceOverride > 0
            ? selectedSizeObj.priceOverride
            : null,
      },
      selectedAddons
    )
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-extrabold text-gray-900">
              {product.name}
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              {product.variants.length > 0
                ? `Elige ${labels.opt1.toLowerCase()} y ${labels.opt2.toLowerCase()}`
                : 'Elige los extras del platillo'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4">
          {product.variants.length > 0 && (
            <>
              <div className="mb-4">
                <span className="text-[11px] font-semibold text-gray-600">
                  {labels.opt1}
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {availableColors.map((variant) => (
                    <button
                      key={variant.color}
                      type="button"
                      onClick={() => handleSelectColor(variant.color)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        selectedColor === variant.color
                          ? 'border-gray-900 bg-gray-900 text-white'
                          : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {variant.color}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-4">
                <span className="text-[11px] font-semibold text-gray-600">
                  {labels.opt2}
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {availableSizes.map((size) => {
                    const stock =
                      typeof size.stock === 'number' ? size.stock : undefined
                    const selected = selectedSize === size.size
                    return (
                      <button
                        key={size.size}
                        type="button"
                        onClick={() => setSelectedSize(size.size)}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                          selected
                            ? 'border-gray-900 bg-gray-900 text-white'
                            : 'border-gray-300 bg-white text-gray-800 hover:border-gray-900 hover:bg-gray-50'
                        }`}
                      >
                        {size.size}
                        {productTracksStock && typeof stock === 'number' && (
                          <span
                            className={`ml-1 text-[10px] font-medium ${
                              selected ? 'text-gray-200' : 'text-gray-400'
                            }`}
                          >
                            ({stock})
                          </span>
                        )}
                        {typeof size.priceOverride === 'number' &&
                          size.priceOverride > 0 && (
                            <span
                              className={`ml-1 text-[10px] font-bold ${
                                selected ? 'text-gray-200' : 'text-gray-500'
                              }`}
                            >
                              ${size.priceOverride.toLocaleString('es-MX')}
                            </span>
                          )}
                      </button>
                    )
                  })}
                </div>
              </div>
            </>
          )}

          {activeAddons.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold text-gray-900">
                  Agrega extras (opcional)
                </span>
                {addonsTotal > 0 && (
                  <span className="text-[11px] font-bold text-emerald-700">
                    +${addonsTotal.toLocaleString('es-MX', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-col gap-1.5">
                {activeAddons.map((addon) => {
                  const checked = selectedAddonIds.includes(addon.id)
                  return (
                    <label
                      key={addon.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                        checked
                          ? 'border-emerald-300 bg-emerald-50'
                          : 'border-gray-200 bg-white'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAddon(addon.id)}
                          className="h-4 w-4 shrink-0 cursor-pointer rounded border-gray-300 text-emerald-600 focus:ring-emerald-600"
                        />
                        <span className="truncate font-semibold text-gray-900">
                          {addon.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-bold text-emerald-700">
                        {addon.price > 0
                          ? `+$${Number(addon.price).toLocaleString('es-MX', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`
                          : 'Gratis'}
                      </span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-gray-100 pt-3">
          <Button type="button" fullWidth onClick={handleConfirm}>
            Agregar a la ronda
          </Button>
        </div>
      </div>
    </div>
  )
}

function MoveTableSelector({
  currentTableId,
  tables,
  disabled,
  onMove,
}: {
  currentTableId: string
  tables: TableBoardTable[]
  disabled: boolean
  onMove: (targetTableId: string) => Promise<boolean>
}) {
  const [targetTableId, setTargetTableId] = useState('')
  const [isMoving, setIsMoving] = useState(false)

  const availableTables = tables.filter(
    (table) =>
      table.id !== currentTableId &&
      table.status === 'AVAILABLE' &&
      !table.session
  )

  const handleMove = async () => {
    if (!targetTableId || isMoving || disabled) return
    setIsMoving(true)
    const moved = await onMove(targetTableId)
    setIsMoving(false)
    if (moved) setTargetTableId('')
  }

  return (
    <div className="mt-3 rounded-xl border border-gray-200 bg-white p-3">
      <label
        htmlFor="move-table-target"
        className="mb-1 block text-[11px] font-bold text-gray-700"
      >
        Cambiar de mesa
      </label>
      <div className="flex items-center gap-1.5">
        <select
          id="move-table-target"
          value={targetTableId}
          onChange={(event) => setTargetTableId(event.target.value)}
          disabled={disabled || isMoving || availableTables.length === 0}
          className="h-9 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-semibold text-gray-800 focus:border-gray-900 focus:outline-none disabled:bg-gray-50 disabled:text-gray-400"
        >
          <option value="">
            {availableTables.length === 0
              ? 'No hay mesas libres'
              : 'Elegir mesa libre...'}
          </option>
          {availableTables.map((table) => (
            <option key={table.id} value={table.id}>
              {table.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!targetTableId || disabled || isMoving}
          onClick={() => void handleMove()}
          className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-gray-900 px-3 text-[11px] font-bold text-white transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          {isMoving ? 'Moviendo...' : 'Mover'}
        </button>
      </div>
    </div>
  )
}

function TableCard({
  table,
  now,
  onOpen,
  onAddProducts,
  onViewBill,
}: {
  table: TableBoardTable
  now: number
  onOpen: () => void
  onAddProducts: () => void
  onViewBill: () => void
}) {
  const session = table.session
  const isAvailable = table.status === 'AVAILABLE' && !session
  const isBillRequested =
    table.status === 'BILL_REQUESTED' ||
    session?.status === 'BILL_REQUESTED'
  const hasPartialPayments =
    session?.items.some(
      (item) => item.status !== 'CANCELLED' && item.paidQuantity > 0
    ) ?? false

  if (isAvailable) {
    return (
      <article className="flex flex-col justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-2xs">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-gray-900">
              {table.name}
            </h2>
            <p className="mt-1 text-[11px] text-gray-600">
              Capacidad: {table.capacity}{' '}
              {table.capacity === 1 ? 'persona' : 'personas'}
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
            Disponible
          </span>
        </div>

        <button
          type="button"
          onClick={onOpen}
          className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700 cursor-pointer"
        >
          Abrir mesa
        </button>
      </article>
    )
  }

  return (
    <article
      className={`flex flex-col gap-3 rounded-2xl border p-4 shadow-2xs ${
        isBillRequested
          ? 'border-amber-300 bg-amber-50/80'
          : 'border-orange-200 bg-orange-50/60'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-extrabold text-gray-900">
            {table.name}
          </h2>
          <p className="mt-1 truncate text-xs font-semibold text-gray-700">
            {session?.guestName?.trim() || 'Sin referencia'}
          </p>
          <p className="mt-0.5 text-[11px] text-gray-500">
            {session?.guestsCount ?? 1}{' '}
            {(session?.guestsCount ?? 1) === 1 ? 'persona' : 'personas'}
            {session ? ` · ${formatMexicoTime(session.openedAt)}` : ''}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
            isBillRequested
              ? 'bg-amber-500 text-white'
              : 'bg-orange-100 text-orange-800'
          }`}
        >
          {isBillRequested ? 'Cuenta pedida' : 'Ocupada'}
        </span>
      </div>

      <div className="flex items-end justify-between gap-2 rounded-xl border border-black/5 bg-white/80 px-3 py-2.5">
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            Tiempo
          </span>
          <span className="text-xs font-bold text-gray-800">
            {session ? formatElapsedTime(session.openedAt, now) : '—'}
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            {hasPartialPayments ? 'Saldo pendiente' : 'Total acumulado'}
          </span>
          <span className="text-base font-extrabold text-gray-900">
            ${formatMoney(session?.total ?? 0)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!session}
          onClick={onAddProducts}
          className="inline-flex h-9 items-center justify-center rounded-xl bg-gray-900 px-2.5 text-[11px] font-bold text-white transition-colors hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
        >
          Agregar productos
        </button>
        <button
          type="button"
          disabled={!session}
          onClick={onViewBill}
          className="inline-flex h-9 items-center justify-center rounded-xl border border-gray-300 bg-white px-2.5 text-[11px] font-bold text-gray-800 transition-colors hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
        >
          Ver cuenta
        </button>
      </div>
    </article>
  )
}

export function TablesBoardClient({
  data,
  isOwner = false,
}: TablesBoardClientProps) {
  const board = useTablesBoard(data)
  const { activeModal, activeTable } = board
  const [precheckTarget, setPrecheckTarget] =
    useState<PrecheckTicketData | null>(null)
  const [checkoutTarget, setCheckoutTarget] = useState<{
    table: TableBoardTable
    session: TableSessionDTO
  } | null>(null)
  const [isOpenShiftModalOpen, setIsOpenShiftModalOpen] = useState(false)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)

  const receiptStore = useMemo<ReceiptStoreInfo>(
    () => ({
      name: data.storeName,
      businessType: data.businessType,
      whatsappNumber: data.whatsappNumber,
      brandColor: data.primaryColor,
      option1Label: data.labels.opt1,
      option2Label: data.labels.opt2,
      retailPriceLabel: data.labels.retailLabel,
      wholesalePriceLabel: data.labels.wholesaleLabel,
    }),
    [
      data.businessType,
      data.labels.opt1,
      data.labels.opt2,
      data.labels.retailLabel,
      data.labels.wholesaleLabel,
      data.primaryColor,
      data.storeName,
      data.whatsappNumber,
    ]
  )

  const handleOpenPrecheck = async () => {
    if (!activeTable?.session) return
    const updatedSession = await board.requestBill(
      activeTable.id,
      activeTable.session.id
    )
    if (!updatedSession) return

    setPrecheckTarget(
      mapTableSessionToPrecheck(updatedSession, activeTable.name)
    )
  }

  const handleCancelItem = (tableId: string, itemId: string) => {
    const reason = window.prompt(
      'Motivo de cancelación (opcional):',
      ''
    )
    if (reason === null) return
    void board.cancelItem(tableId, itemId, reason.trim() || null)
  }

  const drawerTitle =
    activeModal?.type === 'open'
      ? `Abrir ${activeTable?.name ?? 'mesa'}`
      : activeModal?.type === 'add'
        ? `Agregar productos · ${activeTable?.name ?? 'mesa'}`
        : `Cuenta · ${activeTable?.name ?? 'mesa'}`

  const drawerSubtitle =
    activeModal?.type === 'open'
      ? `Capacidad para ${activeTable?.capacity ?? 0} personas`
      : activeModal?.type === 'add'
        ? activeTable?.session
          ? `${activeTable.session.guestName?.trim() || 'Sin referencia'} · ${formatElapsedTime(activeTable.session.openedAt, board.now)}`
          : 'Agrega productos a la ronda'
        : activeTable?.session
          ? `${formatMexicoDateTime(activeTable.session.openedAt)} · ${formatElapsedTime(activeTable.session.openedAt, board.now)}`
          : 'Cuenta acumulada'

  return (
    <div className="mx-auto w-full max-w-7xl pb-24 lg:pb-8">
      <div className="mb-5 flex flex-col gap-1">
        <h1 className="text-lg font-extrabold text-gray-900">Mesas</h1>
        <p className="text-xs text-gray-500">
          Abre cuentas, agrega rondas y consulta el consumo activo de{' '}
          {data.storeName}.
        </p>
      </div>

      {!data.hasOpenCashShift && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <span>{OPEN_SHIFT_REQUIRED_ERROR}</span>
          <Button
            type="button"
            size="sm"
            className="bg-gray-900 hover:bg-gray-800"
            onClick={() => setIsOpenShiftModalOpen(true)}
          >
            Abrir caja
          </Button>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50/80 px-3.5 py-1.5">
          <span
            className="h-2 w-2 rounded-full bg-orange-500"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-orange-800">
            Mesas ocupadas
          </span>
          <span className="text-sm font-extrabold text-orange-900">
            {board.summary.occupied}
          </span>
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 px-3.5 py-1.5">
          <span
            className="h-2 w-2 rounded-full bg-emerald-500"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold text-emerald-800">
            Disponibles
          </span>
          <span className="text-sm font-extrabold text-emerald-900">
            {board.summary.available}
          </span>
        </div>
      </div>

      {board.tables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
          <p className="text-3xl">🪑</p>
          <p className="mt-2 text-sm font-bold text-gray-800">
            Aún no hay mesas configuradas
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Agrega mesas, barras o terrazas desde Ajustes para comenzar a abrir
            cuentas.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {board.tables.map((table) => (
            <TableCard
              key={table.id}
              table={table}
              now={board.now}
              onOpen={() => board.openModal('open', table.id)}
              onAddProducts={() => board.openModal('add', table.id)}
              onViewBill={() => board.openModal('bill', table.id)}
            />
          ))}
        </div>
      )}

      {board.feedback && (
        <div className="fixed inset-x-0 bottom-24 z-[70] flex justify-center px-4">
          <div className="rounded-full bg-gray-900/95 px-4 py-2 text-xs font-semibold text-white shadow-lg">
            {board.feedback}
          </div>
        </div>
      )}

      {activeModal && activeTable && (
        <div
          className="fixed inset-0 z-50 flex items-stretch justify-end bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={drawerTitle}
        >
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-base font-extrabold text-gray-900">
                  {drawerTitle}
                </h2>
                <p className="mt-0.5 truncate text-xs text-gray-500">
                  {drawerSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={board.closeModal}
                disabled={board.isSubmitting}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-50 cursor-pointer"
                aria-label="Cerrar panel"
              >
                ✕
              </button>
            </div>

            {activeModal.type === 'open' && (
              <form
                className="flex min-h-0 flex-1 flex-col"
                onSubmit={(event) => {
                  event.preventDefault()
                  void board.submitOpenTable(activeTable.id)
                }}
              >
                <div className="flex-1 overflow-y-auto px-5 py-4">
                  <div className="flex flex-col gap-3">
                    <div>
                      <label
                        htmlFor="table-guest-name"
                        className="mb-1 block text-[11px] font-semibold text-gray-600"
                      >
                        Referencia o nombre (opcional)
                      </label>
                      <input
                        id="table-guest-name"
                        type="text"
                        value={board.guestName}
                        onChange={(event) =>
                          board.setGuestName(event.target.value)
                        }
                        placeholder="Ej. Familia Pérez, Juan"
                        className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="table-guests-count"
                        className="mb-1 block text-[11px] font-semibold text-gray-600"
                      >
                        Número de personas
                      </label>
                      <input
                        id="table-guests-count"
                        type="number"
                        min={1}
                        max={100}
                        value={board.guestsCount}
                        onChange={(event) =>
                          board.setGuestsCount(event.target.value)
                        }
                        className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="table-notes"
                        className="mb-1 block text-[11px] font-semibold text-gray-600"
                      >
                        Notas (opcional)
                      </label>
                      <textarea
                        id="table-notes"
                        value={board.tableNotes}
                        onChange={(event) =>
                          board.setTableNotes(event.target.value)
                        }
                        rows={3}
                        placeholder="Ej. Cumpleaños, silla para bebé..."
                        className="w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                      />
                    </div>

                    {board.actionError && (
                      <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                        {board.actionError}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 border-t border-gray-200 bg-gray-50 px-5 py-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={board.closeModal}
                    disabled={board.isSubmitting}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    fullWidth
                    isLoading={board.isSubmitting}
                  >
                    {board.isSubmitting ? 'Abriendo...' : 'Abrir mesa'}
                  </Button>
                </div>
              </form>
            )}

            {activeModal.type === 'add' && activeTable.session && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 overflow-y-auto px-5 py-4">
                  {board.cart.length > 0 && (
                    <div className="mb-4">
                      <div className="mb-2 flex items-center justify-between">
                        <h3 className="text-xs font-bold text-gray-900">
                          Ronda actual ({board.cartPieces}{' '}
                          {board.cartPieces === 1 ? 'pieza' : 'piezas'})
                        </h3>
                        <button
                          type="button"
                          onClick={board.resetCart}
                          className="text-[10px] font-semibold text-red-500 hover:underline cursor-pointer"
                        >
                          Vaciar
                        </button>
                      </div>

                      <div className="flex flex-col gap-2">
                        {board.cart.map((line) => {
                          const isAtMax =
                            typeof line.maxStock === 'number' &&
                            line.quantity >= line.maxStock
                          return (
                            <div
                              key={line.key}
                              className="rounded-xl border border-gray-200 bg-gray-50 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-gray-900">
                                    {line.productName}
                                  </p>
                                  {line.variantLabel && (
                                    <p className="mt-0.5 text-[10px] text-gray-500">
                                      {line.variantLabel}
                                    </p>
                                  )}
                                  {line.selectedAddons.length > 0 && (
                                    <p className="mt-1 text-[10px] font-semibold text-sky-700">
                                      {formatSelectedAddonsInline(
                                        line.selectedAddons
                                      )}
                                    </p>
                                  )}
                                  <p className="mt-1 text-[11px] font-bold text-gray-800">
                                    ${formatMoney(line.unitPrice)} c/u
                                  </p>
                                </div>

                                <div className="flex shrink-0 flex-col items-end gap-1">
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        board.updateCartQuantity(line.key, -1)
                                      }
                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-300 bg-white font-bold text-gray-800 cursor-pointer"
                                      aria-label="Quitar una pieza"
                                    >
                                      −
                                    </button>
                                    <span className="w-5 text-center text-xs font-extrabold text-gray-900">
                                      {line.quantity}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={isAtMax}
                                      onClick={() =>
                                        board.updateCartQuantity(line.key, 1)
                                      }
                                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-300 bg-white font-bold text-gray-800 disabled:opacity-40 cursor-pointer"
                                      aria-label="Agregar una pieza"
                                    >
                                      +
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      board.removeCartLine(line.key)
                                    }
                                    className="text-[10px] font-semibold text-red-500 hover:underline cursor-pointer"
                                  >
                                    Quitar
                                  </button>
                                </div>
                              </div>

                              <input
                                type="text"
                                value={line.notes}
                                onChange={(event) =>
                                  board.updateCartNotes(
                                    line.key,
                                    event.target.value
                                  )
                                }
                                placeholder="Notas (ej. Sin cebolla)"
                                className="mt-2 h-8 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-[11px] text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                              />
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <div className="mb-3">
                    <input
                      type="search"
                      placeholder="Buscar producto..."
                      value={board.search}
                      onChange={(event) =>
                        board.setSearch(event.target.value)
                      }
                      className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                    />

                    {board.categories.length > 0 && (
                      <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                        <button
                          type="button"
                          onClick={() => board.setSelectedCategory('ALL')}
                          style={
                            board.selectedCategory === 'ALL'
                              ? {
                                  backgroundColor: data.primaryColor,
                                  color: '#ffffff',
                                }
                              : undefined
                          }
                          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                            board.selectedCategory === 'ALL'
                              ? ''
                              : 'border border-gray-200 bg-white text-gray-700'
                          }`}
                        >
                          Todos ({data.products.length})
                        </button>
                        {board.categories.map((category) => (
                          <button
                            key={category}
                            type="button"
                            onClick={() =>
                              board.setSelectedCategory(category)
                            }
                            style={
                              board.selectedCategory === category
                                ? {
                                    backgroundColor: data.primaryColor,
                                    color: '#ffffff',
                                  }
                                : undefined
                            }
                            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                              board.selectedCategory === category
                                ? ''
                                : 'border border-gray-200 bg-white text-gray-700'
                            }`}
                          >
                            {category}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {board.filteredProducts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center">
                      <p className="text-xs font-bold text-gray-800">
                        No hay productos disponibles
                      </p>
                      <p className="mt-1 text-[11px] text-gray-500">
                        Agrega productos activos desde Inventario para
                        venderlos en mesas.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {board.filteredProducts.map((product) => {
                        const combos = getTableAvailableCombos(
                          product,
                          data.trackStock
                        )
                        const isSoldOut = combos.length === 0
                        return (
                          <button
                            key={product.id}
                            type="button"
                            disabled={isSoldOut}
                            onClick={() => board.handleProductTap(product)}
                            className={`group flex min-w-0 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-2xs transition-transform ${
                              isSoldOut
                                ? 'cursor-not-allowed opacity-50'
                                : 'cursor-pointer active:scale-[0.98]'
                            }`}
                          >
                            <div className="relative aspect-square w-full overflow-hidden bg-gray-100">
                              {product.processedImage ? (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={product.processedImage}
                                  alt={product.name}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-stone-50 to-stone-200 text-xl font-black text-stone-400">
                                  {product.name.trim().charAt(0).toUpperCase() || '?'}
                                </div>
                              )}
                              {isSoldOut && (
                                <span className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-center text-[9px] font-bold text-white">
                                  Agotado
                                </span>
                              )}
                            </div>
                            <div className="flex flex-1 flex-col gap-1 p-2">
                              <h3 className="line-clamp-2 text-[11px] font-bold leading-snug text-gray-900">
                                {product.name}
                              </h3>
                              <span className="mt-auto text-xs font-extrabold text-gray-900">
                                ${formatMoney(product.retailPrice)}
                              </span>
                              <span
                                className={`mt-0.5 rounded-md py-1 text-center text-[10px] font-bold ${
                                  isSoldOut
                                    ? 'bg-gray-100 text-gray-400'
                                    : 'text-white'
                                }`}
                                style={
                                  isSoldOut
                                    ? undefined
                                    : { backgroundColor: data.primaryColor }
                                }
                              >
                                {isSoldOut
                                  ? 'Sin existencias'
                                  : combos.length === 1
                                    ? '+ Agregar'
                                    : `Elegir ${data.labels.opt1.toLowerCase()}`}
                              </span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="border-t border-gray-200 bg-gray-50 px-5 py-4">
                  {board.actionError && (
                    <p className="mb-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-600">
                      {board.actionError}
                    </p>
                  )}
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-600">
                      Total de esta ronda
                    </span>
                    <span className="text-xl font-extrabold text-gray-900">
                      ${formatMoney(board.cartTotal)} MXN
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="lg"
                    fullWidth
                    isLoading={board.isSubmitting}
                    disabled={board.cart.length === 0}
                    style={{ backgroundColor: data.primaryColor }}
                    onClick={() =>
                      void board.submitAddItems(
                        activeTable.session!.id,
                        activeTable.id
                      )
                    }
                  >
                    {board.isSubmitting
                      ? 'Enviando ronda...'
                      : `Enviar ronda (${board.cartPieces})`}
                  </Button>
                </div>
              </div>
            )}

            {activeModal.type === 'bill' && activeTable.session && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 overflow-y-auto px-5 py-4">
                  <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-gray-900">
                          {activeTable.session.guestName?.trim() ||
                            'Sin referencia'}
                        </p>
                        <p className="mt-0.5 text-[11px] text-gray-500">
                          {activeTable.session.guestsCount}{' '}
                          {activeTable.session.guestsCount === 1
                            ? 'persona'
                            : 'personas'}{' '}
                          · Abierta{' '}
                          {formatMexicoTime(activeTable.session.openedAt)}
                          {activeTable.session.openedByName
                            ? ` por ${activeTable.session.openedByName}`
                            : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          activeTable.session.status === 'BILL_REQUESTED'
                            ? 'bg-amber-500 text-white'
                            : 'bg-orange-100 text-orange-800'
                        }`}
                      >
                        {activeTable.session.status === 'BILL_REQUESTED'
                          ? 'Cuenta pedida'
                          : 'Cuenta abierta'}
                      </span>
                    </div>
                    {activeTable.session.notes && (
                      <p className="mt-2 rounded-lg bg-white px-2.5 py-2 text-[11px] text-gray-600">
                        📝 {activeTable.session.notes}
                      </p>
                    )}
                  </div>

                  {board.actionError && (
                    <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600">
                      {board.actionError}
                    </p>
                  )}

                  <MoveTableSelector
                    key={activeTable.id}
                    currentTableId={activeTable.id}
                    tables={board.tables}
                    disabled={board.isMovingTable}
                    onMove={(targetTableId) => {
                      if (!activeTable.session) {
                        return Promise.resolve(false)
                      }
                      return board.moveSession(
                        activeTable.id,
                        targetTableId,
                        activeTable.session.id
                      )
                    }}
                  />

                  <div className="mt-4">
                    {activeTable.session.items.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center">
                        <p className="text-xs font-bold text-gray-800">
                          Aún no hay consumo en esta cuenta
                        </p>
                        <p className="mt-1 text-[11px] text-gray-500">
                          Agrega productos para registrar la primera ronda.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            board.openModal('add', activeTable.id)
                          }
                          className="mt-3 rounded-xl bg-gray-900 px-3 py-2 text-[11px] font-bold text-white hover:bg-gray-800 cursor-pointer"
                        >
                          Agregar productos
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {groupSessionItemsByRound(
                          activeTable.session.items
                        ).map((group) => (
                          <div
                            key={group.roundNumber}
                            className="overflow-hidden rounded-2xl border border-gray-200 bg-white"
                          >
                            <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-3 py-2">
                              <span className="text-[11px] font-extrabold text-gray-800">
                                Ronda #{group.roundNumber}
                              </span>
                              <span className="text-[11px] font-bold text-gray-600">
                                ${formatMoney(group.subtotal)}
                              </span>
                            </div>
                            <div className="flex flex-col divide-y divide-gray-100">
                              {group.items.map((item) => {
                                const status =
                                  ITEM_STATUS_LABELS[item.status]
                                const isCancelled =
                                  item.status === 'CANCELLED'
                                const pendingQuantity =
                                  getTableItemPendingQuantity(item)
                                const pendingAmount =
                                  item.unitPrice * pendingQuantity
                                return (
                                  <div
                                    key={item.id}
                                    className="flex items-start justify-between gap-2 px-3 py-2.5"
                                  >
                                    <div className="min-w-0">
                                      <p
                                        className={`text-xs font-bold text-gray-900 ${
                                          item.status === 'CANCELLED'
                                            ? 'line-through opacity-60'
                                            : ''
                                        }`}
                                      >
                                        <span className="text-gray-500">
                                          {item.quantity}×
                                        </span>{' '}
                                        {item.productName}
                                      </p>
                                      {item.variantLabel && (
                                        <p className="mt-0.5 text-[10px] text-gray-500">
                                          {item.variantLabel}
                                        </p>
                                      )}
                                      {item.selectedAddons.length > 0 && (
                                        <p className="mt-0.5 text-[10px] font-semibold text-sky-700">
                                          {formatSelectedAddonsInline(
                                            item.selectedAddons
                                          )}
                                        </p>
                                      )}
                                      {item.notes && (
                                        <p className="mt-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                          Nota: {item.notes}
                                        </p>
                                      )}
                                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`inline-flex rounded-full px-1.5 py-0.5 text-[9px] font-bold ${status.className}`}
                                        >
                                          {status.label}
                                        </span>
                                        {item.paidQuantity > 0 &&
                                          !isCancelled && (
                                            <span className="inline-flex rounded-full bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold text-sky-700">
                                              Pagado {item.paidQuantity}/
                                              {item.quantity}
                                            </span>
                                          )}
                                        {isOwner && !isCancelled && (
                                            <button
                                              type="button"
                                              disabled={
                                                board.cancellingItemId !==
                                                null
                                              }
                                              onClick={() =>
                                                handleCancelItem(
                                                  activeTable.id,
                                                  item.id
                                                )
                                              }
                                              className="text-[9px] font-semibold text-red-500 hover:underline disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                                            >
                                              {board.cancellingItemId ===
                                              item.id
                                                ? 'Cancelando...'
                                                : 'Cancelar partida'}
                                            </button>
                                          )}
                                      </div>
                                    </div>
                                    <div className="shrink-0 text-right">
                                      {isCancelled ? (
                                        <span className="text-xs font-extrabold text-gray-400 line-through">
                                          $
                                          {formatMoney(
                                            item.unitPrice * item.quantity
                                          )}
                                        </span>
                                      ) : pendingQuantity === 0 ? (
                                        <span className="text-[10px] font-bold text-emerald-700">
                                          Pagado
                                        </span>
                                      ) : (
                                        <>
                                          <span className="block text-xs font-extrabold text-gray-900">
                                            ${formatMoney(pendingAmount)}
                                          </span>
                                          {item.paidQuantity > 0 && (
                                            <span className="block text-[9px] text-gray-400">
                                              de $
                                              {formatMoney(
                                                item.unitPrice * item.quantity
                                              )}
                                            </span>
                                          )}
                                        </>
                                      )}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-gray-200 bg-gray-50 px-5 py-4">
                  <div className="mb-3 flex items-center justify-between">
                    <div>
                      <span className="block text-xs font-semibold text-gray-600">
                        {activeTable.session.items.some(
                          (item) =>
                            item.status !== 'CANCELLED' &&
                            item.paidQuantity > 0
                        )
                          ? 'Saldo restante por cobrar'
                          : 'Subtotal en vivo'}
                      </span>
                      <span className="text-[10px] text-gray-400">
                        Los impuestos y propina se definen al cobrar
                      </span>
                    </div>
                    <span className="text-2xl font-extrabold text-gray-900">
                      ${formatMoney(activeTable.session.total)} MXN
                    </span>
                  </div>

                  <div className="rounded-xl border border-dashed border-gray-300 bg-white p-3">
                    <p className="text-[11px] font-bold text-gray-700">
                      Pre-cuenta y cobro
                    </p>
                    <p className="mt-0.5 text-[10px] text-gray-500">
                      La precuenta marca la mesa como &ldquo;Cuenta
                      pedida&rdquo; y genera un ticket sin registrar la venta.
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={
                          board.isRequestingBill || !activeTable.session
                        }
                        onClick={() => void handleOpenPrecheck()}
                        className="inline-flex h-9 items-center justify-center rounded-xl bg-amber-600 px-2 text-[10px] font-bold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        {board.isRequestingBill
                          ? 'Preparando...'
                          : 'Imprimir precuenta'}
                      </button>
                      <button
                        type="button"
                        disabled={!activeTable.session}
                        onClick={() => {
                          if (!activeTable.session) return
                          setCheckoutTarget({
                            table: activeTable,
                            session: activeTable.session,
                          })
                        }}
                        className="inline-flex h-9 items-center justify-center rounded-xl bg-emerald-600 px-2 text-[10px] font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                      >
                        Cobrar cuenta
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      fullWidth
                      onClick={() => board.openModal('add', activeTable.id)}
                    >
                      + Agregar productos
                    </Button>
                  </div>

                  {activeTable.session.items.length === 0 ? (
                    <button
                      type="button"
                      disabled={board.isCancellingAccount}
                      onClick={() =>
                        void board.cancelAccount(activeTable.id)
                      }
                      className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-xl border border-red-200 bg-white px-3 text-xs font-bold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      {board.isCancellingAccount
                        ? 'Liberando mesa...'
                        : 'Liberar mesa'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={board.isCancellingAccount}
                      onClick={() => setShowCancelConfirm(true)}
                      className="mt-3 w-full text-center text-[11px] font-semibold text-red-500 hover:underline disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      Cancelar cuenta
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {board.selectorProduct && (
        <QuickTableVariantSelector
          product={board.selectorProduct}
          labels={data.labels}
          trackStock={data.trackStock}
          onPick={(combo, selectedAddons) => {
            if (board.selectorProduct) {
              board.addComboToCart(
                board.selectorProduct,
                combo,
                selectedAddons
              )
            }
            board.setSelectorProduct(null)
          }}
          onClose={() => board.setSelectorProduct(null)}
        />
      )}

      {precheckTarget && (
        <TicketPreviewModal
          ticket={precheckTarget}
          settings={data.ticketSettings}
          onClose={() => setPrecheckTarget(null)}
        />
      )}

      {checkoutTarget && (
        <TableCheckoutDrawer
          key={`${checkoutTarget.table.id}-${checkoutTarget.session.id}`}
          table={checkoutTarget.table}
          session={checkoutTarget.session}
          coupons={data.coupons}
          storeInfo={receiptStore}
          ticketSettings={data.ticketSettings}
          loyalty={data.loyalty}
          hasOpenCashShift={data.hasOpenCashShift}
          onOpenCashShift={() => setIsOpenShiftModalOpen(true)}
          onClose={() => setCheckoutTarget(null)}
          onCompleted={(result) => board.applyCheckoutResult(result)}
        />
      )}

      {isOpenShiftModalOpen && (
        <OpenShiftModal
          onClose={() => setIsOpenShiftModalOpen(false)}
          onOpened={() => board.resetActionError()}
        />
      )}

      {showCancelConfirm && activeTable?.session && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 px-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Cancelar cuenta"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-sm font-extrabold text-gray-900">
              ¿Cancelar la cuenta de {activeTable.name}?
            </h3>
            <p className="mt-1.5 text-xs text-gray-500">
              Se liberará la mesa y se cancelarán las partidas pendientes. Los
              pagos ya registrados se conservan.
            </p>
            {board.actionError && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600">
                {board.actionError}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="outline"
                fullWidth
                disabled={board.isCancellingAccount}
                onClick={() => setShowCancelConfirm(false)}
              >
                Volver
              </Button>
              <Button
                type="button"
                variant="danger"
                fullWidth
                isLoading={board.isCancellingAccount}
                onClick={() => {
                  void board
                    .cancelAccount(activeTable.id)
                    .then((ok) => {
                      if (ok) setShowCancelConfirm(false)
                    })
                }}
              >
                Cancelar cuenta
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
