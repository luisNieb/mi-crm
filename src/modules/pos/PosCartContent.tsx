'use client'

import { Button } from '@/src/components/ui/Button'
import { formatCashMoney } from '@/src/modules/orders/cash-tendered'
import type { OrderPricingResult } from '@/src/modules/orders/order-pricing'
import type { ManualOrderReceipt } from '@/src/modules/orders/order.schema'
import type { PaymentMethod } from '@/src/modules/orders/payment-method'
import { PaymentMethodSelector } from '@/src/modules/orders/PaymentMethodSelector'
import { CustomerQuickPicker } from '@/src/modules/loyalty/CustomerQuickPicker'
import type {
  CustomerSnapshot,
  LoyaltyProgramConfig,
} from '@/src/modules/loyalty/loyalty.types'
import {
  formatSelectedAddonsInline,
  getAddonsKey,
  type SelectedAddonSnapshot,
} from '@/src/lib/addons'

export interface PosCartLine {
  key: string
  productId: string
  productName: string
  color: string
  size: string
  quantity: number
  retailPrice: number
  wholesalePrice: number
  variantPriceOverride?: number | null
  maxStock?: number
  selectedAddons: SelectedAddonSnapshot[]
}

export type PosCartLayout = 'drawer' | 'panel'

interface PosCartContentProps {
  layout: PosCartLayout
  items: PosCartLine[]
  pricing: OrderPricingResult
  option1Label: string
  option2Label: string
  wholesaleLabel: string
  primaryColor: string
  enableOrderNotes: boolean
  loyalty: LoyaltyProgramConfig
  selectedCustomer: CustomerSnapshot | null
  redeemReward: boolean
  loyaltyDiscountAmount: number
  finalTotal: number
  customerName: string
  notes: string
  paymentMethod: PaymentMethod
  error: string | null
  isSubmitting: boolean
  successOrder: ManualOrderReceipt | null
  onPaymentMethodChange: (method: PaymentMethod) => void
  onUpdateQuantity: (key: string, delta: number) => void
  onRemoveItem: (key: string) => void
  onCustomerNameChange: (value: string) => void
  onSelectCustomer: (customer: CustomerSnapshot | null) => void
  onRedeemRewardChange: (value: boolean) => void
  onNotesChange: (value: string) => void
  onClear: () => void
  onRegister: () => void
  onOpenSaleTicket: () => void
  onOpenComanda: () => void
  onNewSale: () => void
}

function buildLineKey(
  productId: string,
  color: string,
  size: string,
  selectedAddons?: Array<{ id: string }>
) {
  return `${productId}::${color.trim().toLowerCase()}::${size
    .trim()
    .toLowerCase()}::${getAddonsKey(selectedAddons)}`
}

/**
 * Cuerpo del ticket de venta compartido por el panel lateral de escritorio y el
 * drawer móvil. No incluye cabecera ni el contenedor: cada vista lo monta dentro
 * de su propio layout (fijo o deslizable).
 */
export function PosCartContent({
  layout,
  items,
  pricing,
  option1Label,
  option2Label,
  wholesaleLabel,
  primaryColor,
  enableOrderNotes,
  loyalty,
  selectedCustomer,
  redeemReward,
  loyaltyDiscountAmount,
  finalTotal,
  customerName,
  notes,
  paymentMethod,
  error,
  isSubmitting,
  successOrder,
  onPaymentMethodChange,
  onUpdateQuantity,
  onRemoveItem,
  onCustomerNameChange,
  onSelectCustomer,
  onRedeemRewardChange,
  onNotesChange,
  onClear,
  onRegister,
  onOpenSaleTicket,
  onOpenComanda,
  onNewSale,
}: PosCartContentProps) {
  const pricedByKey = new Map(
    pricing.items.map((item) => [
      buildLineKey(item.productId, item.color, item.size, item.selectedAddons),
      item,
    ])
  )

  if (successOrder) {
    const isPreparing = successOrder.status === 'PREPARING'

    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-5 py-6">
          <div className="flex flex-col gap-4">
            <div
              className={`rounded-2xl border p-4 text-center ${
                isPreparing
                  ? 'border-amber-200 bg-amber-50'
                  : 'border-emerald-200 bg-emerald-50'
              }`}
            >
              <p className="text-3xl">{isPreparing ? '🍳' : '✅'}</p>
              <p
                className={`mt-2 text-sm font-extrabold ${
                  isPreparing ? 'text-amber-900' : 'text-emerald-900'
                }`}
              >
                {isPreparing
                  ? `Comanda #${successOrder.folio} enviada a "Por preparar"`
                  : `Venta #${successOrder.folio} registrada`}
              </p>
              <p
                className={`mt-1 text-xs ${
                  isPreparing ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {successOrder.customerName} · $
                {successOrder.totalAmount.toLocaleString('es-MX')} MXN
              </p>
              {isPreparing && (
                <p className="mt-1.5 text-[11px] font-medium text-amber-700">
                  Ya aparece en Pedidos. Márcala como terminada al entregarla.
                </p>
              )}
              {successOrder.paymentMethod === 'CASH' &&
                successOrder.cashReceived != null && (
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-emerald-200 bg-white/80 px-3 py-2 text-left">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                        Recibido
                      </span>
                      <span className="text-sm font-extrabold text-gray-900">
                        ${formatCashMoney(successOrder.cashReceived)} MXN
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                        Cambio
                      </span>
                      <span className="text-sm font-extrabold text-emerald-700">
                        ${formatCashMoney(successOrder.changeGiven ?? 0)} MXN
                      </span>
                    </div>
                  </div>
                )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="md"
                fullWidth
                className="bg-emerald-600 hover:bg-emerald-700"
                onClick={onOpenSaleTicket}
              >
                Imprimir ticket
              </Button>
              <Button
                type="button"
                size="md"
                fullWidth
                variant="outline"
                className="border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                onClick={onOpenComanda}
              >
                Imprimir comanda
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="lg"
              fullWidth
              onClick={onNewSale}
            >
              {isPreparing ? '+ Nueva comanda' : '+ Nueva venta'}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-6 text-center lg:p-8">
            <p className="text-2xl">🛒</p>
            <p className="mt-2 text-sm font-bold text-gray-800">
              {layout === 'panel' ? 'Tu ticket está vacío' : 'Tu carrito está vacío'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {layout === 'panel'
                ? 'Toca un producto de la izquierda para iniciar la venta.'
                : 'Toca un producto para agregarlo a la venta.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {items.map((item) => {
              const priced = pricedByKey.get(item.key)
              const isAtMax =
                typeof item.maxStock === 'number' &&
                item.quantity >= item.maxStock

              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-bold text-gray-900">
                      {item.productName}
                    </h3>
                    <p className="text-[11px] text-gray-500">
                      {option1Label}: {item.color} · {option2Label}: {item.size}
                    </p>
                    {item.selectedAddons.length > 0 && (
                      <p className="mt-0.5 text-[10px] font-semibold text-sky-700">
                        {formatSelectedAddonsInline(item.selectedAddons)}
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-gray-900">
                        $
                        {(
                          (priced?.appliedUnitPrice ?? item.retailPrice) +
                          (priced?.addonsUnitTotal ?? 0)
                        ).toLocaleString('es-MX')}{' '}
                        c/u
                      </span>
                      {priced?.isWholesaleItem && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                          {wholesaleLabel}
                        </span>
                      )}
                      <span className="font-extrabold text-gray-900">
                        = $
                        {(
                          priced?.subtotal ??
                          item.retailPrice * item.quantity
                        ).toLocaleString('es-MX')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.key, -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 bg-white font-bold text-gray-800 cursor-pointer"
                        aria-label="Quitar una pieza"
                      >
                        −
                      </button>
                      <span className="w-6 text-center text-sm font-extrabold text-gray-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={isAtMax}
                        onClick={() => onUpdateQuantity(item.key, 1)}
                        className={`flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 bg-white font-bold text-gray-800 ${
                          isAtMax
                            ? 'cursor-not-allowed opacity-40'
                            : 'cursor-pointer'
                        }`}
                        aria-label="Agregar una pieza"
                      >
                        +
                      </button>
                    </div>
                    {typeof item.maxStock === 'number' && (
                      <span className="text-[10px] text-gray-400">
                        Máx. {item.maxStock}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.key)}
                      className="text-[10px] font-semibold text-red-500 hover:underline cursor-pointer"
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2 border-t border-gray-100 pt-3">
          {loyalty.loyaltyEnabled && (
            <CustomerQuickPicker
              primaryColor={primaryColor}
              loyalty={loyalty}
              selectedCustomer={selectedCustomer}
              onSelectCustomer={onSelectCustomer}
              redeemReward={redeemReward}
              onRedeemChange={onRedeemRewardChange}
              disabled={isSubmitting || items.length === 0}
            />
          )}

          {(!loyalty.loyaltyEnabled || !selectedCustomer) && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                Nombre del cliente (opcional)
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(event) => onCustomerNameChange(event.target.value)}
                placeholder="Venta en mostrador"
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400"
              />
            </div>
          )}

          {enableOrderNotes && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-gray-600">
                Notas (opcional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(event) => onNotesChange(event.target.value)}
                placeholder="Ej. Entrega inmediata, sin bolsa..."
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400"
              />
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-gray-200 bg-gray-50 px-5 py-4">
        <div className="mb-3">
          <PaymentMethodSelector
            value={paymentMethod}
            onChange={onPaymentMethodChange}
            disabled={isSubmitting || items.length === 0}
          />
        </div>

        {pricing.totalSavings > 0 && (
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-emerald-700">
            <span>Ahorro ({wholesaleLabel.toLowerCase()}):</span>
            <span>-${pricing.totalSavings.toLocaleString('es-MX')} MXN</span>
          </div>
        )}

        {loyaltyDiscountAmount > 0 && (
          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-amber-700">
            <span>Recompensa de lealtad:</span>
            <span>-${loyaltyDiscountAmount.toLocaleString('es-MX')} MXN</span>
          </div>
        )}

        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-semibold text-gray-700">Total:</span>
          <span className="text-2xl font-extrabold text-gray-900">
            ${finalTotal.toLocaleString('es-MX')} MXN
          </span>
        </div>

        {error && (
          <p className="mb-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClear}
            disabled={isSubmitting || items.length === 0}
          >
            Vaciar
          </Button>
          <Button
            type="button"
            size="lg"
            fullWidth
            isLoading={isSubmitting}
            disabled={items.length === 0}
            style={{ backgroundColor: primaryColor }}
            onClick={onRegister}
          >
            {isSubmitting ? 'Cobrando...' : 'Cobrar'}
          </Button>
        </div>
      </div>
    </div>
  )
}
