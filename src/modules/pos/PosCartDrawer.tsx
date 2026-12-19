'use client'

import type { OrderPricingResult } from '@/src/modules/orders/order-pricing'
import type { ManualOrderReceipt } from '@/src/modules/orders/order.schema'
import type { PaymentMethod } from '@/src/modules/orders/payment-method'
import type {
  CustomerSnapshot,
  LoyaltyProgramConfig,
} from '@/src/modules/loyalty/loyalty.types'
import { ResponsiveModal } from '@/src/components/ui/ResponsiveModal'
import { PosCartContent, type PosCartLine } from './PosCartContent'

export type { PosCartLine } from './PosCartContent'

interface PosCartDrawerProps {
  isOpen: boolean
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
  onClose: () => void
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

export function PosCartDrawer({
  isOpen,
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
  onClose,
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
}: PosCartDrawerProps) {
  if (!isOpen) return null

  return (
    <ResponsiveModal
      onClose={successOrder ? onNewSale : onClose}
      preventClose={isSubmitting}
      ariaLabelledBy="pos-cart-drawer-title"
      size="lg"
      padded={false}
      backdropClassName="lg:hidden"
    >
      <div className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
        <div>
          <h2
            id="pos-cart-drawer-title"
            className="text-base font-extrabold text-gray-900"
          >
            {successOrder ? 'Venta registrada' : 'Venta en mostrador'}
          </h2>
            <p className="text-xs text-gray-500">
              {successOrder
                ? `Folio #${successOrder.folio}`
                : `${pricing.totalPieces} ${
                    pricing.totalPieces === 1 ? 'pieza' : 'piezas'
                  } en el carrito`}
            </p>
          </div>

          <button
            type="button"
            onClick={successOrder ? onNewSale : onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer"
            aria-label="Cerrar carrito"
          >
            ✕
          </button>
        </div>

        <PosCartContent
          layout="drawer"
          items={items}
          pricing={pricing}
          option1Label={option1Label}
          option2Label={option2Label}
          wholesaleLabel={wholesaleLabel}
          primaryColor={primaryColor}
          enableOrderNotes={enableOrderNotes}
          loyalty={loyalty}
          selectedCustomer={selectedCustomer}
          redeemReward={redeemReward}
          loyaltyDiscountAmount={loyaltyDiscountAmount}
          finalTotal={finalTotal}
          customerName={customerName}
          notes={notes}
          paymentMethod={paymentMethod}
          error={error}
          isSubmitting={isSubmitting}
          successOrder={successOrder}
          onPaymentMethodChange={onPaymentMethodChange}
          onUpdateQuantity={onUpdateQuantity}
          onRemoveItem={onRemoveItem}
          onCustomerNameChange={onCustomerNameChange}
          onSelectCustomer={onSelectCustomer}
          onRedeemRewardChange={onRedeemRewardChange}
          onNotesChange={onNotesChange}
          onClear={onClear}
          onRegister={onRegister}
          onOpenSaleTicket={onOpenSaleTicket}
          onOpenComanda={onOpenComanda}
          onNewSale={onNewSale}
        />
    </ResponsiveModal>
  )
}
