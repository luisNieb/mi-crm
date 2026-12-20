'use client'

import { useCallback, useMemo, useState } from 'react'

import { ProductCard } from '@/src/modules/catalog/ProductCard'
import type { PublicProduct } from '@/src/modules/catalog/product.types'
import type { CardVariant } from '@/src/modules/catalog/card-variants'
import {
  getSurfaceThemeClasses,
  normalizeMobileColumns,
  normalizeSurfaceTheme,
  type MobileColumns,
  type SurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import { CartDrawer } from '@/src/components/shared/CartDrawer'
import { ProductDetailModal } from '@/src/modules/catalog/components/ProductDetailModal'
import {
  selectCartUpsellSuggestions,
  type CartUpsellSuggestion,
} from '@/src/modules/catalog/cart-upsell'
import { StoreWholesaleConfig, buildWhatsAppChatUrl } from '@/src/lib/watsapp'
import { resolvePriceLabels } from '@/src/lib/store-labels'
import { useCart } from '@/src/hooks/useCart'
import { usePublicCatalog } from '@/src/hooks/usePublicCatalog'
import type { StoreScheduleStatus } from '@/src/modules/storefront/business-hours'
import { CatalogChatWidget } from '@/src/modules/catalog-ai/CatalogChatWidget'
import type { PublicCatalogAssistantConfig } from '@/src/modules/catalog-ai/catalog-ai.types'
import {
  useCheckoutCustomerLookup,
  type CheckoutCustomerMatch,
} from '@/src/modules/loyalty/useCheckoutCustomerLookup'
import { isValidPhone, normalizePhone } from '@/src/modules/loyalty/loyalty.phone'
import type { LoyaltyProgramConfig } from '@/src/modules/loyalty/loyalty.types'
import type { PublicEventsConfig } from '@/src/modules/events/event.types'

interface PublicCatalogClientProps {
  storeId: string
  storeSlug: string
  whatsappEnabled: boolean
  primaryColor: string
  cardVariant: CardVariant
  surfaceTheme: SurfaceTheme
  mobileColumns: MobileColumns
  wholesaleConfig: StoreWholesaleConfig
  trackStock: boolean
  products: PublicProduct[]
  schedule: StoreScheduleStatus
  hasDelivery: boolean
  deliveryFee: number
  loyalty: LoyaltyProgramConfig
  events?: PublicEventsConfig
  assistant?: PublicCatalogAssistantConfig
}

function getCatalogGridClasses(
  cardVariant: CardVariant,
  mobileColumns: MobileColumns
): string {
  if (cardVariant === 'compact') {
    return 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3'
  }

  const mobile =
    mobileColumns === 2 ? 'grid-cols-2' : 'grid-cols-1'
  const desktop =
    cardVariant === 'editorial'
      ? 'sm:grid-cols-2 lg:grid-cols-3'
      : cardVariant === 'boutique'
        ? 'sm:grid-cols-2 lg:grid-cols-3'
        : 'sm:grid-cols-2 md:grid-cols-3'
  const gap = cardVariant === 'editorial' ? 'gap-4 sm:gap-5' : 'gap-3 sm:gap-4'

  return `grid ${mobile} ${desktop} ${gap}`
}

export function PublicCatalogClient({
  storeId,
  storeSlug,
  whatsappEnabled,
  primaryColor,
  cardVariant,
  surfaceTheme,
  mobileColumns,
  wholesaleConfig,
  trackStock,
  products,
  schedule,
  hasDelivery,
  deliveryFee,
  loyalty,
  assistant,
}: PublicCatalogClientProps) {
  const normalizedTheme = normalizeSurfaceTheme(surfaceTheme)
  const normalizedMobileColumns = normalizeMobileColumns(mobileColumns)
  const theme = getSurfaceThemeClasses(normalizedTheme)
  const gridClasses = getCatalogGridClasses(
    cardVariant,
    normalizedMobileColumns
  )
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

  const { setDeliveryPhone } = catalog

  const applyMatchedCustomer = useCallback(
    (customer: CheckoutCustomerMatch) => {
      if (!hasDelivery) return
      setDeliveryPhone((current) =>
        current.trim() ? current : normalizePhone(customer.phone)
      )
    },
    [hasDelivery, setDeliveryPhone]
  )

  const {
    matchedCustomer,
    notFoundPhone,
    lookupError,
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
    cart.setIsOpen(false)
    catalog.resetCheckout()
    setCustomerName('')
    setCustomerPhone('')
    setRedeemLoyaltyReward(false)
    resetCustomerLookup()
  }

  const isCartDrawerOpen = cart.isOpen && cart.summary.totalPieces > 0

  const whatsappFallbackUrl = useMemo(() => {
    if (!whatsappEnabled) return null
    return buildWhatsAppChatUrl(
      resolvedConfig.whatsappNumber,
      `Hola *${resolvedConfig.storeName}*, tengo una duda desde su catálogo en línea.`
    )
  }, [whatsappEnabled, resolvedConfig.whatsappNumber, resolvedConfig.storeName])

  const upsellSuggestions = useMemo(
    () =>
      selectCartUpsellSuggestions({
        products,
        cartItems: cart.summary.items,
        trackStock,
      }),
    [products, cart.summary.items, trackStock]
  )

  const handleAddUpsellSuggestion = useCallback(
    (suggestion: CartUpsellSuggestion) => {
      if (suggestion.requiresDetailSelection) {
        const fullProduct = products.find((p) => p.id === suggestion.productId)
        if (!fullProduct) return
        cart.setIsOpen(false)
        setDetail({
          product: fullProduct,
          color: suggestion.defaultColor,
          size: suggestion.defaultSize,
        })
        return
      }

      cart.addItem(
        {
          productId: suggestion.productId,
          productName: suggestion.name,
          color: suggestion.defaultColor,
          size: suggestion.defaultSize,
          retailPrice: suggestion.retailPrice,
          wholesalePrice: suggestion.wholesalePrice,
          variantPriceOverride: suggestion.variantPriceOverride,
          maxStock: suggestion.maxStock,
        },
        1
      )
    },
    [products, cart]
  )

  return (
    <div className="pb-28">
      {/* Barra sticky con buscador instantáneo y categorías */}
      <div
        className={`sticky top-0 z-20 -mx-4 mb-4 border-b px-4 pb-2.5 pt-2 shadow-xs ${theme.bar}`}
      >
        <input
          type="search"
          aria-label="Buscar productos en el catálogo"
          placeholder="Buscar por nombre o descripción..."
          value={catalog.search}
          onChange={(e) => catalog.setSearch(e.target.value)}
          className={`h-11 w-full rounded-xl border px-3.5 text-sm shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
            theme.isDark
              ? 'focus-visible:ring-slate-200 focus-visible:ring-offset-slate-900'
              : 'focus-visible:ring-gray-900'
          } ${theme.input}`}
        />

        {catalog.categories.length > 0 && (
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              aria-pressed={catalog.selectedCategory === 'ALL'}
              onClick={() => catalog.setSelectedCategory('ALL')}
              style={
                catalog.selectedCategory === 'ALL'
                  ? {
                      backgroundColor: `var(--brand-primary, ${primaryColor})`,
                      color: 'var(--brand-primary-fg, #ffffff)',
                    }
                  : undefined
              }
              className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                theme.isDark
                  ? 'focus-visible:ring-slate-200 focus-visible:ring-offset-slate-900'
                  : 'focus-visible:ring-gray-900'
              } ${
                catalog.selectedCategory === 'ALL'
                  ? ''
                  : `border ${theme.chip}`
              }`}
            >
              Todas ({products.length})
            </button>

            {catalog.categories.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={catalog.selectedCategory === cat}
                onClick={() => catalog.setSelectedCategory(cat)}
                style={
                  catalog.selectedCategory === cat
                    ? {
                        backgroundColor: `var(--brand-primary, ${primaryColor})`,
                        color: 'var(--brand-primary-fg, #ffffff)',
                      }
                    : undefined
                }
                className={`shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                  theme.isDark
                    ? 'focus-visible:ring-slate-200 focus-visible:ring-offset-slate-900'
                    : 'focus-visible:ring-gray-900'
                } ${
                  catalog.selectedCategory === cat
                    ? ''
                    : `border ${theme.chip}`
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
        <div
          className={`rounded-2xl border border-dashed p-10 text-center text-sm ${
            theme.isDark
              ? 'border-slate-700 bg-slate-900 text-slate-300'
              : 'border-gray-300 bg-white text-gray-500'
          }`}
        >
          <p>No encontramos modelos disponibles con ese filtro.</p>
          {(catalog.search.trim() !== '' ||
            catalog.selectedCategory !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                catalog.setSearch('')
                catalog.setSelectedCategory('ALL')
              }}
              className={`mt-4 inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border px-4 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 ${theme.chip}`}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className={gridClasses}>
          {catalog.filteredProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              cardVariant={cardVariant}
              surfaceTheme={normalizedTheme}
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
          surfaceTheme={normalizedTheme}
          initialColor={detail.color}
          initialSize={detail.size}
          onAddToCart={cart.addItem}
          onClose={() => setDetail(null)}
        />
      )}

      <CartDrawer
        storeId={storeId}
        whatsappEnabled={whatsappEnabled}
        wholesaleConfig={resolvedConfig}
        summary={cart.summary}
        finalTotal={finalTotal}
        isOpen={isCartDrawerOpen}
        primaryColor={primaryColor}
        surfaceTheme={normalizedTheme}
        option1Label={opt1}
        option2Label={opt2}
        loyalty={loyalty}
        customerName={customerName}
        onCustomerNameChange={handleCustomerNameChange}
        customerPhone={customerPhone}
        onCustomerPhoneChange={handleCustomerPhoneChange}
        matchedCustomer={matchedCustomer}
        lookupError={lookupError}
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
        upsellSuggestions={upsellSuggestions}
        onAddUpsellSuggestion={handleAddUpsellSuggestion}
      />

      {assistant?.enabled && (
        <CatalogChatWidget
          storeId={storeId}
          storeSlug={storeSlug}
          storeName={resolvedConfig.storeName}
          businessType={resolvedConfig.businessType}
          welcomeMessage={assistant.welcomeMessage}
          quickReplyChips={assistant.quickReplyChips}
          primaryColor={primaryColor}
          surfaceTheme={normalizedTheme}
          whatsappFallbackUrl={whatsappFallbackUrl}
          hasCartItems={cart.summary.totalPieces > 0}
          hidden={isCartDrawerOpen || Boolean(detail)}
          onAddToCart={cart.addItem}
          onOpenProductDetail={(recommended) => {
            const fullProduct = products.find((p) => p.id === recommended.id)
            if (!fullProduct) return
            setDetail({
              product: fullProduct,
              color: recommended.defaultColor,
              size: recommended.defaultSize,
            })
          }}
        />
      )}
    </div>
  )
}