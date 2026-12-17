'use client'

import { useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import { CashTenderedPanel } from '@/src/components/shared/CashTenderedPanel'
import { formatCashMoney } from '@/src/modules/orders/cash-tendered'
import {
  getPaymentMethodIcon,
  getPaymentMethodLabel,
} from '@/src/modules/orders/payment-method'
import { PaymentMethodSelector } from '@/src/modules/orders/PaymentMethodSelector'
import type { ReceiptStoreInfo } from '@/src/modules/receipt/teceipt.generator'
import { TicketPreviewModal } from '@/src/components/shared/TicketPreviewModal'
import {
  mapOrderToSaleTicket,
  mapTableSessionToPrecheck,
} from '@/src/modules/tickets/ticket.mappers'
import type { StoreTicketSettings } from '@/src/modules/tickets/ticket.types'
import { CustomerQuickPicker } from '@/src/modules/loyalty/CustomerQuickPicker'
import { formatSelectedAddonsInline } from '@/src/lib/addons'
import type { LoyaltyProgramConfig } from '@/src/modules/loyalty/loyalty.types'
import { useTableCheckout, type TableTipOption } from './useTableCheckout'
import { OPEN_SHIFT_REQUIRED_ERROR } from '@/src/modules/cash-register/cash.types'
import type {
  CheckoutTableSessionResult,
  TableBoardCoupon,
  TableBoardTable,
  TableSessionDTO,
} from './table.types'

interface TableCheckoutDrawerProps {
  table: TableBoardTable
  session: TableSessionDTO
  coupons: TableBoardCoupon[]
  storeInfo: ReceiptStoreInfo
  ticketSettings: StoreTicketSettings
  loyalty: LoyaltyProgramConfig
  hasOpenCashShift: boolean
  onOpenCashShift: () => void
  onClose: () => void
  onCompleted: (
    result: Extract<CheckoutTableSessionResult, { success: true }>
  ) => void
}

function formatMoney(value: number): string {
  return value.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
}

const TIP_OPTIONS: ReadonlyArray<{
  value: TableTipOption
  label: string
}> = [
  { value: '0', label: '$0' },
  { value: '10', label: '10%' },
  { value: '15', label: '15%' },
  { value: 'custom', label: 'Otro monto' },
]

export function TableCheckoutDrawer({
  table,
  session,
  coupons,
  storeInfo,
  ticketSettings,
  loyalty,
  hasOpenCashShift,
  onOpenCashShift,
  onClose,
  onCompleted,
}: TableCheckoutDrawerProps) {
  const checkout = useTableCheckout({
    table,
    session,
    coupons,
    loyalty,
    onCompleted,
  })
  const [isReceiptOpen, setIsReceiptOpen] = useState(false)
  const [isPrecheckOpen, setIsPrecheckOpen] = useState(false)

  const completed = checkout.completed
  const receipt = completed?.receipt ?? null

  return (
    <>
      <div
        className="fixed inset-0 z-[75] flex items-stretch justify-end bg-black/55 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label={
          completed
            ? `Cobro registrado · ${table.name}`
            : `Cobrar cuenta · ${table.name}`
        }
      >
        <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
            <div className="min-w-0">
              <h2 className="truncate text-base font-extrabold text-gray-900">
                {completed
                  ? `Cobro registrado · ${table.name}`
                  : `Cobrar cuenta · ${table.name}`}
              </h2>
              <p className="mt-0.5 truncate text-xs text-gray-500">
                {completed
                  ? `Folio #${receipt?.folio ?? ''}`
                  : `${session.guestName?.trim() || 'Sin referencia'} · $${formatMoney(session.total)} pendiente`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={checkout.isSubmitting}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-50 cursor-pointer"
              aria-label="Cerrar cobro"
            >
              ✕
            </button>
          </div>

          {completed && receipt ? (
            <>
              <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-6">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                  <p className="text-3xl">✅</p>
                  <p className="mt-2 text-sm font-extrabold text-emerald-900">
                    Cobro registrado · Folio #{receipt.folio}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-emerald-800">
                    {getPaymentMethodIcon(receipt.paymentMethod)}{' '}
                    {getPaymentMethodLabel(receipt.paymentMethod)} · $
                    {formatMoney(receipt.totalAmount)} MXN
                  </p>
                  {receipt.tipAmount > 0 && (
                    <p className="mt-1 text-[11px] text-emerald-700">
                      Propina incluida: ${formatMoney(receipt.tipAmount)} MXN
                    </p>
                  )}
                  {receipt.discountAmount > 0 && (
                    <p className="mt-1 text-[11px] text-emerald-700">
                      {receipt.couponCode
                        ? `Cupón ${receipt.couponCode}`
                        : 'Descuento lealtad'}{' '}
                      · Descuento -${formatMoney(receipt.discountAmount)} MXN
                    </p>
                  )}
                  {receipt.paymentMethod === 'CASH' &&
                    receipt.cashReceived != null && (
                      <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-emerald-200 bg-white/80 px-3 py-2 text-left">
                        <div>
                          <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                            Recibido
                          </span>
                          <span className="text-sm font-extrabold text-gray-900">
                            ${formatCashMoney(receipt.cashReceived)} MXN
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                            Cambio
                          </span>
                          <span className="text-sm font-extrabold text-emerald-700">
                            ${formatCashMoney(receipt.changeGiven ?? 0)} MXN
                          </span>
                        </div>
                      </div>
                    )}
                </div>

                <div
                  className={`rounded-xl border p-3 text-xs font-semibold ${
                    completed.sessionClosed
                      ? 'border-gray-200 bg-gray-50 text-gray-600'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {completed.sessionClosed
                    ? 'La cuenta quedó liquidada y la mesa está disponible nuevamente.'
                    : `Pago parcial registrado. Saldo restante por cobrar: $${formatMoney(
                        completed.remainingBalance
                      )} MXN`}
                </div>

                <Button
                  type="button"
                  size="lg"
                  fullWidth
                  className="bg-emerald-600 hover:bg-emerald-700"
                  onClick={() => setIsReceiptOpen(true)}
                >
                  Imprimir ticket
                </Button>
              </div>

              <div className="border-t border-gray-200 bg-gray-50 px-5 py-4">
                <Button
                  type="button"
                  variant="outline"
                  fullWidth
                  onClick={onClose}
                >
                  Cerrar
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto px-5 py-4">
                {!hasOpenCashShift && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[11px] font-semibold text-amber-900">
                    <span>{OPEN_SHIFT_REQUIRED_ERROR}</span>
                    <button
                      type="button"
                      onClick={onOpenCashShift}
                      className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg bg-gray-900 px-3 text-[11px] font-bold text-white transition-colors hover:bg-gray-800"
                    >
                      Abrir caja
                    </button>
                  </div>
                )}

                <div className="mb-4 grid grid-cols-2 rounded-xl bg-gray-200/75 p-1">
                  <button
                    type="button"
                    onClick={() => checkout.setMode('FULL')}
                    className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
                      checkout.mode === 'FULL'
                        ? 'bg-white text-gray-900 shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Cuenta completa
                  </button>
                  <button
                    type="button"
                    onClick={() => checkout.setMode('SPLIT_ITEMS')}
                    className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
                      checkout.mode === 'SPLIT_ITEMS'
                        ? 'bg-white text-gray-900 shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Dividir cuenta (por consumo)
                  </button>
                </div>

                {checkout.mode === 'FULL' ? (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                    <p className="text-xs font-bold text-gray-900">
                      Cuenta completa
                    </p>
                    <p className="mt-1 text-[11px] text-gray-500">
                      Se cobrarán todas las partidas pendientes de esta mesa (
                      {checkout.lines.length}{' '}
                      {checkout.lines.length === 1
                        ? 'partida'
                        : 'partidas'}
                      ).
                    </p>
                    {checkout.selectionError && (
                      <p className="mt-2 text-[11px] font-semibold text-red-600">
                        {checkout.selectionError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-xs font-bold text-gray-900">
                        Partidas pendientes
                      </h3>
                      <span className="text-[10px] text-gray-500">
                        Elige cuántas unidades paga esta persona
                      </span>
                    </div>

                    {checkout.pendingItems.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4 text-center text-[11px] text-gray-500">
                        No hay partidas pendientes por cobrar.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {checkout.pendingItems.map(
                          ({ item, pendingQuantity }) => {
                            const quantity =
                              checkout.splitQuantities[item.id] ?? 0
                            const lineTotal =
                              item.unitPrice * quantity
                            return (
                              <div
                                key={item.id}
                                className="rounded-xl border border-gray-200 bg-white p-3"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-gray-900">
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
                                    <p className="mt-1 text-[10px] text-gray-500">
                                      Pendiente: {pendingQuantity} de{' '}
                                      {item.quantity} · $
                                      {formatMoney(item.unitPrice)} c/u
                                    </p>
                                  </div>

                                  <div className="flex shrink-0 flex-col items-end gap-1">
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={quantity <= 0}
                                        onClick={() =>
                                          checkout.updateSplitQuantity(
                                            item.id,
                                            -1
                                          )
                                        }
                                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-300 bg-white font-bold text-gray-800 disabled:opacity-40 cursor-pointer"
                                        aria-label="Quitar una unidad"
                                      >
                                        −
                                      </button>
                                      <span className="w-5 text-center text-xs font-extrabold text-gray-900">
                                        {quantity}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={
                                          quantity >= pendingQuantity
                                        }
                                        onClick={() =>
                                          checkout.updateSplitQuantity(
                                            item.id,
                                            1
                                          )
                                        }
                                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-300 bg-white font-bold text-gray-800 disabled:opacity-40 cursor-pointer"
                                        aria-label="Agregar una unidad"
                                      >
                                        +
                                      </button>
                                    </div>
                                    <span className="text-xs font-extrabold text-gray-900">
                                      ${formatMoney(lineTotal)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )
                          }
                        )}
                      </div>
                    )}

                    {checkout.selectionError && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-800">
                        {checkout.selectionError}
                      </p>
                    )}
                  </div>
                )}

                {loyalty.loyaltyEnabled && (
                  <div className="mt-4 border-t border-gray-100 pt-4">
                    <CustomerQuickPicker
                      primaryColor={storeInfo.brandColor || '#111827'}
                      loyalty={loyalty}
                      selectedCustomer={checkout.selectedCustomer}
                      onSelectCustomer={checkout.setSelectedCustomer}
                      redeemReward={checkout.redeemReward}
                      onRedeemChange={checkout.setRedeemReward}
                      disabled={checkout.isSubmitting}
                    />
                  </div>
                )}

                <div className="mt-4 border-t border-gray-100 pt-4">
                  <PaymentMethodSelector
                    value={checkout.paymentMethod}
                    onChange={checkout.setPaymentMethod}
                    disabled={checkout.isSubmitting}
                  />
                </div>

                <div className="mt-4">
                  <label
                    htmlFor="table-checkout-coupon"
                    className="mb-1 block text-[11px] font-semibold text-gray-600"
                  >
                    Cupón (opcional)
                  </label>
                  <input
                    id="table-checkout-coupon"
                    type="text"
                    value={checkout.couponCode}
                    onChange={(event) =>
                      checkout.setCouponCode(event.target.value.toUpperCase())
                    }
                    placeholder="Ej. PROMO10"
                    className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                  />
                  {checkout.couponError && (
                    <p className="mt-1 text-[11px] font-semibold text-red-600">
                      {checkout.couponError}
                    </p>
                  )}
                  {!checkout.couponError &&
                    checkout.discountAmount > 0 && (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                        Descuento aplicado: -$
                        {formatMoney(checkout.discountAmount)} MXN
                      </p>
                    )}
                </div>

                <div className="mt-4">
                  <span className="mb-1 block text-[11px] font-semibold text-gray-600">
                    Propina sugerida
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {TIP_OPTIONS.map((option) => {
                      const isActive = checkout.tipOption === option.value
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => checkout.setTipOption(option.value)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                            isActive
                              ? 'border-gray-900 bg-gray-900 text-white'
                              : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          {option.label}
                        </button>
                      )
                    })}
                  </div>

                  {checkout.tipOption === 'custom' && (
                    <div className="mt-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={checkout.customTip}
                        onChange={(event) =>
                          checkout.setCustomTip(event.target.value)
                        }
                        placeholder="Monto de propina ($)"
                        aria-label="Monto de propina"
                        className={`h-10 w-full rounded-xl border bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none ${
                          checkout.isCustomTipValid
                            ? 'border-gray-300 focus:border-gray-900'
                            : 'border-red-500'
                        }`}
                      />
                      {!checkout.isCustomTipValid && (
                        <p className="mt-1 text-[11px] font-semibold text-red-600">
                          Ingresa un monto válido (0 o mayor).
                        </p>
                      )}
                    </div>
                  )}

                  <p className="mt-1.5 text-[11px] text-gray-500">
                    Propina a incluir: $
                    {formatMoney(checkout.tipAmount)} MXN
                  </p>
                </div>

                <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <div className="flex items-center justify-between text-xs text-gray-600">
                    <span>Subtotal</span>
                    <span className="font-semibold text-gray-900">
                      ${formatMoney(checkout.subtotal)}
                    </span>
                  </div>
                  {checkout.discountAmount > 0 && (
                    <div className="mt-1 flex items-center justify-between text-xs text-emerald-700">
                      <span>Descuento cupón</span>
                      <span className="font-semibold">
                        -${formatMoney(checkout.discountAmount)}
                      </span>
                    </div>
                  )}
                  {checkout.loyaltyDiscountAmount > 0 && (
                    <div className="mt-1 flex items-center justify-between text-xs text-amber-700">
                      <span>Descuento lealtad</span>
                      <span className="font-semibold">
                        -${formatMoney(checkout.loyaltyDiscountAmount)}
                      </span>
                    </div>
                  )}
                  <div className="mt-1 flex items-center justify-between text-xs text-gray-600">
                    <span>Propina</span>
                    <span className="font-semibold text-gray-900">
                      +${formatMoney(checkout.tipAmount)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-gray-200 pt-2">
                    <span className="text-sm font-semibold text-gray-700">
                      Total final
                    </span>
                    <span className="text-2xl font-extrabold text-gray-900">
                      ${formatMoney(checkout.totalAmount)} MXN
                    </span>
                  </div>
                </div>

                {checkout.paymentMethod === 'CASH' && (
                  <CashTenderedPanel
                    totalAmount={checkout.totalAmount}
                    onChange={checkout.setCashTendered}
                    disabled={checkout.isSubmitting}
                    compact
                    className="mt-4"
                  />
                )}

                {checkout.error && (
                  <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                    {checkout.error}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 border-t border-gray-200 bg-gray-50 px-5 py-4">
                <Button
                  type="button"
                  variant="outline"
                  fullWidth
                  disabled={checkout.isSubmitting}
                  onClick={() => setIsPrecheckOpen(true)}
                >
                  Imprimir precuenta
                </Button>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onClose}
                    disabled={checkout.isSubmitting}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    fullWidth
                    isLoading={checkout.isSubmitting}
                    disabled={!checkout.canSubmit}
                    className="bg-emerald-600 hover:bg-emerald-700"
                    onClick={() => void checkout.submitCheckout()}
                  >
                    {checkout.isSubmitting
                      ? 'Registrando cobro...'
                      : 'Confirmar cobro'}
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {isReceiptOpen && receipt && (
        <TicketPreviewModal
          ticket={mapOrderToSaleTicket(receipt)}
          settings={ticketSettings}
          onClose={() => setIsReceiptOpen(false)}
        />
      )}

      {isPrecheckOpen && (
        <TicketPreviewModal
          ticket={mapTableSessionToPrecheck(session, table.name)}
          settings={ticketSettings}
          onClose={() => setIsPrecheckOpen(false)}
        />
      )}
    </>
  )
}
