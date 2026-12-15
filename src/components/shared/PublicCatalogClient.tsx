'use client'

import { useCallback, useMemo, useState } from 'react'

import { ProductCard } from '@/src/modules/catalog/ProductCard'
import type { PublicProduct } from '@/src/modules/catalog/product.types'
import type { CardVariant } from '@/src/modules/catalog/card-variants'
import { CartDrawer } from '@/src/components/shared/CartDrawer'
import { ProductDetailModal } from '@/src/modules/catalog/components/ProductDetailModal'
import { StoreWholesaleConfig } from '@/src/lib/watsapp'
import { resolvePriceLabels } from '@/src/lib/store-labels'
import { useCart } from '@/src/hooks/useCart'
import { usePublicCatalog } from '@/src/hooks/usePublicCatalog'
import type { StoreScheduleStatus } from '@/src/modules/storefront/business-hours'
import {
  useCheckoutCustomerLookup,
  type CheckoutCustomerMatch,
} from '@/src/modules/loyalty/useCheckoutCustomerLookup'
import {
  isValidPhone,
  normalizePhone,
  splitDeliveryAddressForCheckout,
} from '@/src/modules/loyalty/loyalty.phone'
import type { LoyaltyProgramConfig } from '@/src/modules/loyalty/loyalty.types'

interface PublicCatalogClientProps {
  storeId: string
  storeSlug: string
  primaryColor: string
  cardVariant: CardVariant
  wholesaleConfig: StoreWholesaleConfig
  trackStock: boolean
  products: PublicProduct[]
  schedule: StoreScheduleStatus
  hasDelivery: boolean
  deliveryFee: number
  loyalty: LoyaltyProgramConfig
}

const CATALOG_GRID_CLASSES: Record<CardVariant, string> = {
  classic: 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4',
  premium: 'grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4',
  compact: 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3',
  editorial: 'grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3',
}

export function PublicCatalogClient({
  storeId,
  storeSlug,
  primaryColor,
  cardVariant,
  wholesaleConfig,
  trackStock,
  products,
  schedule,
  hasDelivery,
  deliveryFee,
  loyalty,
}: PublicCatalogClientProps) {
  const [detail, setDetail] = useState<{
    product: PublicProduct
    color: string
    size: string
  } | null>(null)

  // Respaldamos las etiquetas de precios en el preset del giro cuando la tienda
  // todavía conserva los valores de migración ("Menudeo" / "Mayoreo").
  const resolvedConfig = useMemo<StoreWholesaleConfig>(() => {
    const { retailPriceLabel, wholesalePriceLabel } =
      resolvePriceLabels(wholesaleConfig)

    return { ...wholesaleConfig, retailPriceLabel, wholesalePriceLabel }
  }, [wholesaleConfig])

  const cart = useCart(storeId, storeSlug, resolvedConfig)
  const catalog = usePublicCatalog({
    products,
    storeSlug,
    subtotal: cart.summary.finalTotal,
    hasDelivery,
    deliveryFee,
  })

  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [redeemLoyaltyReward, setRedeemLoyaltyReward] = useState(false)

  const {
    setDeliveryRecipient,
    setDeliveryPhone,
    setStreetName,
    setExteriorNumber,
    setDeliveryCity,
    setDeliveryReferences,
  } = catalog

  const applyMatchedCustomer = useCallback(
    (customer: CheckoutCustomerMatch) => {
      setCustomerName(customer.name)
      if (!hasDelivery) return

      setDeliveryRecipient(customer.name)
      setDeliveryPhone(normalizePhone(customer.phone))

      if (customer.deliveryAddress) {
        const parsed = splitDeliveryAddressForCheckout(
          customer.deliveryAddress
        )
        setStreetName(parsed.streetName)
        setExteriorNumber(parsed.exteriorNumber)
        if (parsed.deliveryCity) {
          setDeliveryCity(parsed.deliveryCity)
        }
      }

      setDeliveryReferences(customer.deliveryReferences ?? '')
    },
    [
      hasDelivery,
      setDeliveryRecipient,
      setDeliveryPhone,
      setStreetName,
      setExteriorNumber,
      setDeliveryCity,
      setDeliveryReferences,
    ]
  )

  const {
    matchedCustomer,
    notFoundPhone,
    isLookingUp,
    lookup,
    reset: resetCustomerLookup,
  } = useCheckoutCustomerLookup({
    storeSlug,
    onMatch: applyMatchedCustomer,
  })

  const handleCustomerNameChange = (value: string) => {
    setCustomerName(value)
  }

  const handleCustomerPhoneChange = (value: string) => {
    setCustomerPhone(value)
    setRedeemLoyaltyReward(false)
    lookup(value)
  }

  const handleRedeemLoyaltyRewardChange = (next: boolean) => {
    if (!matchedCustomer?.canRedeem) return
    setRedeemLoyaltyReward(next)
  }

  const normalizedCustomerPhone = normalizePhone(customerPhone)
  const isNewLoyaltyPhone =
    loyalty.loyaltyEnabled &&
    isValidPhone(normalizedCustomerPhone) &&
    !isLookingUp &&
    !matchedCustomer &&
    notFoundPhone === normalizedCustomerPhone

  const productsAfterCoupon = Math.max(
    0,
    cart.summary.finalTotal - catalog.discountAmount
  )
  const loyaltyRewardActive = Boolean(
    loyalty.loyaltyEnabled && redeemLoyaltyReward && matchedCustomer?.canRedeem
  )
  const loyaltyDiscountAmount = loyaltyRewardActive
    ? Math.min(
        productsAfterCoupon,
        Math.max(0, Number(loyalty.loyaltyRewardDiscount) || 0)
      )
    : 0
  const finalTotal =
    Math.round(
      (Math.max(0, productsAfterCoupon - loyaltyDiscountAmount) +
        catalog.deliveryFeeAmount +
        Number.EPSILON) *
        100
    ) / 100

  const opt1 = resolvedConfig.option1Label || 'Color'
  const opt2 = resolvedConfig.option2Label || 'Talla'

  const handleClearOrder = () => {
    cart.clearCart()
    catalog.resetCheckout()
    setCustomerName('')
    setCustomerPhone('')
    setRedeemLoyaltyReward(false)
    resetCustomerLookup()
  }

  return (
    <div className="pb-28">
      {/* Barra sticky con buscador instantáneo y categorías */}
      <div className="sticky top-0 z-20 -mx-4 mb-4 border-b border-gray-200/80 bg-gray-50/95 px-4 pb-2.5 pt-2 backdrop-blur-sm">
        <input
          type="search"
          placeholder="Buscar por nombre o descripción..."
          value={catalog.search}
          onChange={(e) => catalog.setSearch(e.target.value)}
          className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 shadow-2xs placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
        />

        {catalog.categories.length > 0 && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => catalog.setSelectedCategory('ALL')}
              style={
                catalog.selectedCategory === 'ALL'
                  ? { backgroundColor: primaryColor, color: '#ffffff' }
                  : undefined
              }
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                catalog.selectedCategory === 'ALL'
                  ? ''
                  : 'border border-gray-200 bg-white text-gray-700'
              }`}
            >
              Todas ({products.length})
            </button>

            {catalog.categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => catalog.setSelectedCategory(cat)}
                style={
                  catalog.selectedCategory === cat
                    ? { backgroundColor: primaryColor, color: '#ffffff' }
                    : undefined
                }
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  catalog.selectedCategory === cat
                    ? ''
                    : 'border border-gray-200 bg-white text-gray-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Cuadrícula de Productos */}
      {catalog.filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          No encontramos modelos disponibles con ese filtro.
        </div>
      ) : (
        <div className={CATALOG_GRID_CLASSES[cardVariant]}>
          {catalog.filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              cardVariant={cardVariant}
              primaryColor={primaryColor}
              option1Label={opt1}
              option2Label={opt2}
              retailPriceLabel={resolvedConfig.retailPriceLabel}
              wholesalePriceLabel={resolvedConfig.wholesalePriceLabel}
              trackStock={trackStock}
              onAddToCart={cart.addItem}
              onOpenDetail={(product, color, size) =>
                setDetail({ product, color, size })
              }
            />
          ))}
        </div>
      )}

      {detail && (
        <ProductDetailModal
          product={detail.product}
          option1Label={opt1}
          option2Label={opt2}
          retailPriceLabel={resolvedConfig.retailPriceLabel}
          wholesalePriceLabel={resolvedConfig.wholesalePriceLabel}
          trackStock={trackStock}
          primaryColor={primaryColor}
          initialColor={detail.color}
          initialSize={detail.size}
          onAddToCart={cart.addItem}
          onClose={() => setDetail(null)}
        />
      )}

      <CartDrawer
        storeId={storeId}
        wholesaleConfig={resolvedConfig}
        summary={cart.summary}
        finalTotal={finalTotal}
        isOpen={cart.isOpen}
        primaryColor={primaryColor}
        option1Label={opt1}
        option2Label={opt2}
        loyalty={loyalty}
        customerName={customerName}
        onCustomerNameChange={handleCustomerNameChange}
        customerPhone={customerPhone}
        onCustomerPhoneChange={handleCustomerPhoneChange}
        matchedCustomer={matchedCustomer}
        isLookingUp={isLookingUp}
        isNewLoyaltyPhone={isNewLoyaltyPhone}
        redeemLoyaltyReward={redeemLoyaltyReward}
        onRedeemLoyaltyRewardChange={handleRedeemLoyaltyRewardChange}
        loyaltyDiscountAmount={loyaltyDiscountAmount}
        customerNote={cart.customerNote}
        onCustomerNoteChange={cart.setCustomerNote}
        canOrder={schedule.canOrder}
        scheduleStatusLabel={schedule.statusLabel}
        couponInput={catalog.couponInput}
        onCouponInputChange={catalog.setCouponInput}
        appliedCouponCode={catalog.appliedCouponCode}
        couponDiscount={catalog.discountAmount}
        couponError={catalog.couponError}
        isApplyingCoupon={catalog.isApplyingCoupon}
        onApplyCoupon={() => void catalog.applyCoupon()}
        onRemoveCoupon={catalog.removeCoupon}
        hasDelivery={hasDelivery}
        fulfillmentType={catalog.fulfillmentType}
        onFulfillmentTypeChange={catalog.setFulfillmentType}
        deliveryFeeAmount={catalog.deliveryFeeAmount}
        deliveryRecipient={catalog.deliveryRecipient}
        onDeliveryRecipientChange={catalog.setDeliveryRecipient}
        deliveryPhone={catalog.deliveryPhone}
        onDeliveryPhoneChange={catalog.setDeliveryPhone}
        streetName={catalog.streetName}
        onStreetNameChange={catalog.setStreetName}
        exteriorNumber={catalog.exteriorNumber}
        onExteriorNumberChange={catalog.setExteriorNumber}
        deliveryCity={catalog.deliveryCity}
        onDeliveryCityChange={catalog.setDeliveryCity}
        deliveryReferences={catalog.deliveryReferences}
        onDeliveryReferencesChange={catalog.setDeliveryReferences}
        onOpen={() => cart.setIsOpen(true)}
        onClose={() => cart.setIsOpen(false)}
        onUpdateQuantity={cart.updateQuantity}
        onClear={handleClearOrder}
      />
    </div>
  )
}