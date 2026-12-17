'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '@/src/components/ui/Button'
import { CashTenderedPanel } from '@/src/components/shared/CashTenderedPanel'
import { PaymentMethodSelector } from '@/src/modules/orders/PaymentMethodSelector'
import {
  formatCashMoney,
  getCashTenderedValues,
  type CashTenderedValues,
} from '@/src/modules/orders/cash-tendered'
import { createManualOrderAction } from '@/src/modules/orders/order.actions'
import {
  calculateOrderPricing,
  type OrderPricingStoreConfig,
} from '@/src/modules/orders/order-pricing'
import type { ManualOrderReceipt } from '@/src/modules/orders/order.schema'
import type { PaymentMethod } from '@/src/modules/orders/payment-method'
import { PosCartDrawer, type PosCartLine } from './PosCartDrawer'
import { PosCartContent } from './PosCartContent'
import type { ColorVariant } from '@/src/types/catalog'
import type { ReceiptStoreInfo } from '@/src/modules/receipt/teceipt.generator'
import { TicketPreviewModal } from '@/src/components/shared/TicketPreviewModal'
import {
  mapOrderToComandaTicket,
  mapOrderToSaleTicket,
} from '@/src/modules/tickets/ticket.mappers'
import type { StoreTicketSettings } from '@/src/modules/tickets/ticket.types'
import { calculateLoyaltyProgress } from '@/src/modules/loyalty/loyalty.progress'
import type {
  CustomerSnapshot,
  LoyaltyProgramConfig,
} from '@/src/modules/loyalty/loyalty.types'
import { OpenShiftModal } from '@/src/modules/cash-register/OpenShiftModal'
import { OPEN_SHIFT_REQUIRED_ERROR } from '@/src/modules/cash-register/cash.types'
import { notifyOrdersChanged } from '@/src/modules/orders/useOrderNotifications'
import {
  getAddonsKey,
  getAddonsUnitTotal,
  roundAddonMoney,
  type ProductAddonOption,
  type SelectedAddonSnapshot,
} from '@/src/lib/addons'

export interface PosProduct {
  id: string
  name: string
  category: string | null
  retailPrice: number
  wholesalePrice: number
  processedImage: string | null
  trackStock: boolean
  variants: ColorVariant[]
  addons?: ProductAddonOption[]
}

interface PosLabels {
  opt1: string
  opt2: string
  retailLabel: string
  wholesaleLabel: string
}

interface PosClientProps {
  products: PosProduct[]
  labels: PosLabels
  trackStock: boolean
  hasOpenCashShift: boolean
  enableOrderNotes: boolean
  primaryColor: string
  storeInfo: ReceiptStoreInfo
  ticketSettings: StoreTicketSettings
  pricingStore: OrderPricingStoreConfig
  loyalty: LoyaltyProgramConfig
}

interface PosCombo {
  color: string
  size: string
  stock?: number
  priceOverride?: number | null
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

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function isSizeAvailable(
  size: { available: boolean; stock?: number },
  trackStock: boolean,
  productTrackStock: boolean
): boolean {
  if (!productTrackStock) return true
  if (!size.available) return false
  if (!trackStock) return true
  // Una variante sin cantidad numérica se considera vendible (catálogos
  // anteriores al control de existencias), igual que en el catálogo público.
  if (typeof size.stock !== 'number') return true
  return size.stock > 0
}

function getAvailableCombos(
  product: PosProduct,
  trackStock: boolean
): PosCombo[] {
  // Productos sin opciones capturadas usan la variante genérica del catálogo.
  if (product.variants.length === 0) {
    return [{ color: 'Único', size: 'Única' }]
  }

  const productTracksStock = trackStock && product.trackStock
  const combos: PosCombo[] = []
  for (const variant of product.variants) {
    for (const size of variant.sizes) {
      if (!isSizeAvailable(size, trackStock, product.trackStock)) continue
      combos.push({
        color: variant.color,
        size: size.size,
        stock:
          productTracksStock && typeof size.stock === 'number'
            ? Math.max(0, size.stock)
            : undefined,
        priceOverride:
          typeof size.priceOverride === 'number' && size.priceOverride > 0
            ? size.priceOverride
            : null,
      })
    }
  }
  return combos
}

function QuickVariantSelector({
  product,
  labels,
  trackStock,
  onPick,
  onClose,
}: {
  product: PosProduct
  labels: PosLabels
  trackStock: boolean
  onPick: (
    combo: PosCombo,
    selectedAddons: SelectedAddonSnapshot[]
  ) => void
  onClose: () => void
}) {
  const productTracksStock = trackStock && product.trackStock
  const availableColors = useMemo(
    () =>
      product.variants.filter((variant) =>
        variant.sizes.some((size) =>
          isSizeAvailable(size, trackStock, product.trackStock)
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
      isSizeAvailable(size, trackStock, product.trackStock)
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
      price: roundAddonMoney(Math.max(0, Number(addon.price) || 0)),
    }))
  const addonsTotal = getAddonsUnitTotal(selectedAddons)

  const handleSelectColor = (color: string) => {
    setSelectedColor(color)
    const variant = product.variants.find((entry) => entry.color === color)
    const nextSize = variant?.sizes.find((size) =>
      isSizeAvailable(size, trackStock, product.trackStock)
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
            : 'Único',
        size:
          product.variants.length > 0
            ? selectedSize || availableSizes[0]?.size || 'Única'
            : 'Única',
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-extrabold text-gray-900">
              {product.name}
            </h3>
            <p className="mt-0.5 text-xs text-gray-500">
              {product.variants.length > 0
                ? `Elige ${labels.opt1.toLowerCase()} y ${labels.opt2.toLowerCase()}`
                : 'Elige los extras del producto'}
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
            Agregar al ticket
          </Button>
        </div>
      </div>
    </div>
  )
}

export function PosClient({
  products,
  labels,
  trackStock,
  hasOpenCashShift,
  enableOrderNotes,
  primaryColor,
  storeInfo,
  ticketSettings,
  pricingStore,
  loyalty,
}: PosClientProps) {
  const [cart, setCart] = useState<PosCartLine[]>([])
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [isOpenShiftModalOpen, setIsOpenShiftModalOpen] = useState(false)
  const [selectorProduct, setSelectorProduct] = useState<PosProduct | null>(
    null
  )
  const [customerName, setCustomerName] = useState('')
  const [selectedCustomer, setSelectedCustomer] =
    useState<CustomerSnapshot | null>(null)
  const [redeemReward, setRedeemReward] = useState(false)
  const [notes, setNotes] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH')
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false)
  const [cashTendered, setCashTendered] = useState<CashTenderedValues>(() =>
    getCashTenderedValues(0, 0)
  )
  const [successOrder, setSuccessOrder] = useState<ManualOrderReceipt | null>(
    null
  )
  const [ticketKind, setTicketKind] = useState<'SALE' | 'COMANDA' | null>(null)
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('ALL')

  const feedbackTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (feedbackTimer.current) {
        window.clearTimeout(feedbackTimer.current)
      }
    }
  }, [])

  const flash = (message: string) => {
    setFeedback(message)
    if (feedbackTimer.current) {
      window.clearTimeout(feedbackTimer.current)
    }
    feedbackTimer.current = window.setTimeout(() => {
      setFeedback(null)
    }, 1800)
  }

  const categories = useMemo(() => {
    const unique = new Set<string>()
    products.forEach((product) => {
      if (product.category) unique.add(product.category)
    })
    return Array.from(unique)
  }, [products])

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    return products.filter((product) => {
      const matchesCategory =
        selectedCategory === 'ALL' || product.category === selectedCategory
      if (!matchesCategory) return false
      if (!normalizedSearch) return true
      return product.name.toLowerCase().includes(normalizedSearch)
    })
  }, [products, search, selectedCategory])

  // El total se recalcula en tiempo real con la misma lógica pura que usa el
  // servidor al registrar la venta.
  const pricing = useMemo(
    () =>
      calculateOrderPricing(
        cart.map((line) => ({
          product: {
            id: line.productId,
            name: line.productName,
            retailPrice: line.retailPrice,
            wholesalePrice: line.wholesalePrice,
            variants: [],
            isActive: true,
          },
          color: line.color,
          size: line.size,
          quantity: line.quantity,
          variantPriceOverride: line.variantPriceOverride ?? null,
          selectedAddons: line.selectedAddons,
        })),
        pricingStore
      ),
    [cart, pricingStore]
  )

  const selectedProgress = useMemo(
    () =>
      selectedCustomer
        ? calculateLoyaltyProgress({
            loyaltyType: loyalty.loyaltyType,
            target: loyalty.loyaltyTarget,
            stampsCount: selectedCustomer.stampsCount,
            pointsBalance: selectedCustomer.pointsBalance,
          })
        : null,
    [selectedCustomer, loyalty]
  )
  const canRedeemReward = Boolean(
    loyalty.loyaltyEnabled && selectedCustomer && selectedProgress?.isRewardReady
  )
  const loyaltyDiscountAmount =
    redeemReward && canRedeemReward
      ? roundMoney(
          Math.min(
            pricing.totalAmount,
            Math.max(0, Number(loyalty.loyaltyRewardDiscount) || 0)
          )
        )
      : 0
  const finalTotal = roundMoney(
    Math.max(0, pricing.totalAmount - loyaltyDiscountAmount)
  )

  const handleSelectCustomer = (customer: CustomerSnapshot | null) => {
    setSelectedCustomer(customer)
    setRedeemReward(false)
    setError(null)
    if (customer) {
      setCustomerName(customer.name)
    } else {
      setCustomerName('')
    }
  }

  const handleCustomerNameChange = (value: string) => {
    setCustomerName(value)
    if (selectedCustomer) {
      setSelectedCustomer(null)
      setRedeemReward(false)
    }
  }

  const addCombo = (
    product: PosProduct,
    combo: PosCombo,
    selectedAddons: SelectedAddonSnapshot[] = []
  ) => {
    // Si la venta anterior ya se registró, tocar el catálogo inicia una nueva.
    if (successOrder) {
      setSuccessOrder(null)
      setTicketKind(null)
    }

    const key = buildLineKey(
      product.id,
      combo.color,
      combo.size,
      selectedAddons
    )

    setCart((previous) => {
      const existingIndex = previous.findIndex((line) => line.key === key)
      const maxStock = combo.stock

      if (existingIndex > -1) {
        const existing = previous[existingIndex]
        const limit =
          typeof maxStock === 'number' ? maxStock : Number.POSITIVE_INFINITY
        const nextQuantity = Math.min(existing.quantity + 1, limit)
        if (nextQuantity === existing.quantity) return previous
        return previous.map((line, index) =>
          index === existingIndex
            ? { ...line, quantity: nextQuantity, maxStock }
            : line
        )
      }

      if (typeof maxStock === 'number' && maxStock <= 0) return previous

      return [
        ...previous,
        {
          key,
          productId: product.id,
          productName: product.name,
          color: combo.color,
          size: combo.size,
          quantity: 1,
          retailPrice: product.retailPrice,
          wholesalePrice: product.wholesalePrice,
          variantPriceOverride: combo.priceOverride ?? null,
          maxStock,
          selectedAddons,
        },
      ]
    })

    const addonsSuffix =
      selectedAddons.length > 0
        ? ` (${selectedAddons.map((addon) => `+${addon.name}`).join(', ')})`
        : ''
    flash(`+1 ${product.name}${addonsSuffix}`)
  }

  const handleProductTap = (product: PosProduct) => {
    const combos = getAvailableCombos(product, trackStock)
    if (combos.length === 0) {
      flash(`"${product.name}" está agotado.`)
      return
    }
    const hasAddons = (product.addons ?? []).some(
      (addon) => addon.isAvailable !== false
    )

    // Flujo ultrarrápido: una sola opción y sin extras se agrega con un toque.
    if (combos.length === 1 && !hasAddons) {
      addCombo(product, combos[0])
      return
    }

    setSelectorProduct(product)
  }

  const handleUpdateQuantity = (key: string, delta: number) => {
    setCart((previous) =>
      previous
        .map((line) => {
          if (line.key !== key) return line
          const limit =
            typeof line.maxStock === 'number'
              ? line.maxStock
              : Number.POSITIVE_INFINITY
          return {
            ...line,
            quantity: Math.max(0, Math.min(line.quantity + delta, limit)),
          }
        })
        .filter((line) => line.quantity > 0)
    )
  }

  const handleRemoveItem = (key: string) => {
    setCart((previous) => previous.filter((line) => line.key !== key))
  }

  const handleClear = () => {
    setCart([])
    setError(null)
  }

  const resolvedCashTendered = useMemo(
    () => getCashTenderedValues(finalTotal, cashTendered.cashReceived),
    [finalTotal, cashTendered.cashReceived]
  )

  const handleOpenCheckout = () => {
    if (cart.length === 0 || isSubmitting) return
    setError(null)
    setCashTendered(getCashTenderedValues(finalTotal, 0))
    setIsCheckoutModalOpen(true)
  }

  const handleRegister = async () => {
    if (cart.length === 0 || isSubmitting) return
    if (paymentMethod === 'CASH' && !resolvedCashTendered.isValid) {
      setError('Ingresa un monto recibido igual o mayor al total a pagar.')
      return
    }

    setError(null)
    setIsSubmitting(true)

    try {
      const result = await createManualOrderAction({
        items: cart.map((line) => ({
          productId: line.productId,
          color: line.color,
          size: line.size,
          quantity: line.quantity,
          selectedAddons: line.selectedAddons.map((addon) => ({
            id: addon.id,
          })),
        })),
        customerId: selectedCustomer?.id ?? undefined,
        customerName:
          selectedCustomer?.name || customerName.trim() || undefined,
        notes: enableOrderNotes ? notes.trim() || undefined : undefined,
        redeemReward: redeemReward && canRedeemReward,
        paymentMethod,
        cashReceived:
          paymentMethod === 'CASH' ? resolvedCashTendered.cashReceived : null,
        changeGiven:
          paymentMethod === 'CASH' ? resolvedCashTendered.changeGiven : null,
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      notifyOrdersChanged()
      setSuccessOrder(result.order)
      setCart([])
      setCustomerName('')
      setSelectedCustomer(null)
      setRedeemReward(false)
      setNotes('')
      setPaymentMethod('CASH')
      setIsCheckoutModalOpen(false)
      setCashTendered(getCashTenderedValues(0, 0))
      setIsCartOpen(true)
      flash(
        result.order.status === 'PREPARING'
          ? `Comanda #${result.order.folio} enviada a "Por preparar"`
          : `Venta #${result.order.folio} registrada`
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la venta. Revisa tu conexión.'
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleNewSale = () => {
    setSuccessOrder(null)
    setTicketKind(null)
    setIsCartOpen(false)
    setIsCheckoutModalOpen(false)
    setCashTendered(getCashTenderedValues(0, 0))
    setError(null)
    setSearch('')
    setSelectedCategory('ALL')
    setPaymentMethod('CASH')
    setSelectedCustomer(null)
    setRedeemReward(false)
    setCustomerName('')
  }

  return (
    <div className="relative pb-32 lg:pb-8">
      {!hasOpenCashShift && (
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

      <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
        {/* Catálogo */}
        <div className="min-w-0 lg:col-span-8">
          <div className="mb-4 flex items-start justify-between gap-2">
            <div>
              <h1 className="text-lg font-extrabold text-gray-900">
                Punto de venta
              </h1>
              <p className="text-xs text-gray-500">
                {storeInfo.businessType === 'FOOD'
                  ? 'Toca un producto para enviar la comanda a "Por preparar".'
                  : 'Toca un producto para registrar una venta en segundos.'}
              </p>
            </div>
            {cart.length > 0 && !isCartOpen && (
              <span className="shrink-0 rounded-full bg-gray-900 px-2.5 py-1 text-[11px] font-bold text-white lg:hidden">
                {pricing.totalPieces}{' '}
                {pricing.totalPieces === 1 ? 'pieza' : 'piezas'}
              </span>
            )}
          </div>

          {successOrder && (
            <div
              className={`mb-3 rounded-2xl border p-3.5 lg:hidden ${
                successOrder.status === 'PREPARING'
                  ? 'border-amber-200 bg-amber-50'
                  : 'border-emerald-200 bg-emerald-50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p
                    className={`text-xs font-extrabold ${
                      successOrder.status === 'PREPARING'
                        ? 'text-amber-900'
                        : 'text-emerald-900'
                    }`}
                  >
                    {successOrder.status === 'PREPARING'
                      ? `🍳 Comanda #${successOrder.folio} enviada a "Por preparar"`
                      : `✅ Venta #${successOrder.folio} registrada`}
                  </p>
                  <p
                    className={`mt-0.5 text-[11px] ${
                      successOrder.status === 'PREPARING'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    ${successOrder.totalAmount.toLocaleString('es-MX')} MXN ·{' '}
                    {successOrder.customerName}
                  </p>
                  {successOrder.paymentMethod === 'CASH' &&
                    successOrder.cashReceived != null && (
                      <p className="mt-1 text-[11px] font-semibold text-gray-700">
                        Recibido: ${formatCashMoney(successOrder.cashReceived)}{' '}
                        · Cambio: $
                        {formatCashMoney(successOrder.changeGiven ?? 0)}
                      </p>
                    )}
                </div>
                <div className="flex shrink-0 flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTicketKind('SALE')}
                    className="cursor-pointer rounded-xl bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                  >
                    Imprimir ticket
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicketKind('COMANDA')}
                    className="cursor-pointer rounded-xl bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700"
                  >
                    Imprimir comanda
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="mb-3 flex flex-col gap-2">
            <input
              type="search"
              placeholder="Buscar producto..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
            />

            {categories.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  style={
                    selectedCategory === 'ALL'
                      ? { backgroundColor: primaryColor, color: '#ffffff' }
                      : undefined
                  }
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    selectedCategory === 'ALL'
                      ? ''
                      : 'border border-gray-200 bg-white text-gray-700'
                  }`}
                >
                  Todos ({products.length})
                </button>
                {categories.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    style={
                      selectedCategory === category
                        ? { backgroundColor: primaryColor, color: '#ffffff' }
                        : undefined
                    }
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      selectedCategory === category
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

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
              <p className="text-sm font-bold text-gray-800">
                No hay productos disponibles
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Agrega productos activos desde Inventario para venderlos aquí.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4">
              {filteredProducts.map((product) => {
                const combos = getAvailableCombos(product, trackStock)
                const isSoldOut = combos.length === 0
                const hasAddons = (product.addons ?? []).some(
                  (addon) => addon.isAvailable !== false
                )
                const showWholesale =
                  product.wholesalePrice > 0 &&
                  product.wholesalePrice !== product.retailPrice

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isSoldOut}
                    onClick={() => handleProductTap(product)}
                    className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white text-left shadow-2xs transition-transform ${
                      isSoldOut
                        ? 'cursor-not-allowed opacity-50'
                        : 'cursor-pointer active:scale-[0.98]'
                    }`}
                  >
                    <div className="relative aspect-square w-full overflow-hidden bg-gray-100">
                      {product.processedImage ? (
                        <img
                          src={product.processedImage}
                          alt={product.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-stone-50 to-stone-200 text-2xl font-black text-stone-400">
                          {product.name.trim().charAt(0).toUpperCase() || '?'}
                        </div>
                      )}
                      {product.category && (
                        <span className="absolute left-2 top-2 max-w-[calc(100%_-_1rem)] truncate rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-gray-800">
                          {product.category}
                        </span>
                      )}
                      {isSoldOut && (
                        <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-[10px] font-bold text-white">
                          Agotado
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                      <h2 className="line-clamp-2 text-[13px] font-bold leading-snug text-gray-900">
                        {product.name}
                      </h2>

                      <div className="mt-auto flex flex-wrap items-end justify-between gap-1">
                        <div>
                          <span className="block text-[9px] uppercase tracking-wide text-gray-400">
                            {labels.retailLabel}
                          </span>
                          <span className="text-sm font-extrabold text-gray-900">
                            ${product.retailPrice.toLocaleString('es-MX')}
                          </span>
                        </div>
                        {showWholesale && (
                          <div className="rounded-md border border-emerald-100 bg-emerald-50 px-1.5 py-0.5">
                            <span className="block text-[8px] font-semibold uppercase tracking-wide text-emerald-700">
                              {labels.wholesaleLabel}
                            </span>
                            <span className="text-[11px] font-extrabold text-emerald-700">
                              ${product.wholesalePrice.toLocaleString('es-MX')}
                            </span>
                          </div>
                        )}
                      </div>

                      <span
                        className={`mt-0.5 rounded-lg py-1 text-center text-[11px] font-bold ${
                          isSoldOut
                            ? 'bg-gray-100 text-gray-400'
                            : 'text-white'
                        }`}
                        style={
                          isSoldOut ? undefined : { backgroundColor: primaryColor }
                        }
                      >
                        {isSoldOut
                          ? 'Sin existencias'
                          : combos.length === 1 && !hasAddons
                            ? '+ Agregar'
                            : hasAddons && combos.length === 1
                              ? 'Elegir extras'
                              : `Elegir ${labels.opt1.toLowerCase()}`}
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          )}

        </div>

        {/* Ticket de cobro fijo en escritorio */}
        <aside className="hidden overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:sticky lg:top-6 lg:col-span-4 lg:flex lg:h-[calc(100vh-120px)] lg:flex-col">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-extrabold text-gray-900">
                Ticket de cobro
              </h2>
              <p className="text-[11px] text-gray-500">
                {successOrder
                  ? `Folio #${successOrder.folio}`
                  : `${pricing.totalPieces} ${
                      pricing.totalPieces === 1 ? 'pieza' : 'piezas'
                    } en el carrito`}
              </p>
            </div>
          </div>

          <PosCartContent
            layout="panel"
            items={cart}
            pricing={pricing}
            option1Label={labels.opt1}
            option2Label={labels.opt2}
            wholesaleLabel={labels.wholesaleLabel}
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
            onPaymentMethodChange={setPaymentMethod}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onCustomerNameChange={handleCustomerNameChange}
            onSelectCustomer={handleSelectCustomer}
            onRedeemRewardChange={setRedeemReward}
            onNotesChange={setNotes}
            onClear={handleClear}
            onRegister={handleOpenCheckout}
            onOpenSaleTicket={() => setTicketKind('SALE')}
            onOpenComanda={() => setTicketKind('COMANDA')}
            onNewSale={handleNewSale}
          />
        </aside>
      </div>

      {/* Barra flotante del carrito (solo móvil) */}
      {cart.length > 0 && !isCartOpen && (
        <div className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-lg lg:hidden">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            style={{ backgroundColor: primaryColor }}
            className="flex w-full items-center justify-between rounded-2xl px-4 py-3 text-white shadow-xl transition-transform active:scale-[0.99] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-extrabold text-gray-900">
                {pricing.totalPieces}
              </span>
              <span className="text-sm font-bold">Ver venta</span>
            </span>
            <span className="text-base font-extrabold">
              ${finalTotal.toLocaleString('es-MX')} MXN
            </span>
          </button>
        </div>
      )}

      {/* Confirmación flotante al agregar */}
      {feedback && (
        <div className="fixed inset-x-0 bottom-36 z-50 flex justify-center px-4">
          <div className="rounded-full bg-gray-900/95 px-4 py-2 text-xs font-semibold text-white shadow-lg">
            {feedback}
          </div>
        </div>
      )}

      {selectorProduct && (
        <QuickVariantSelector
          product={selectorProduct}
          labels={labels}
          trackStock={trackStock}
          onPick={(combo, selectedAddons) => {
            addCombo(selectorProduct, combo, selectedAddons)
            setSelectorProduct(null)
          }}
          onClose={() => setSelectorProduct(null)}
        />
      )}

      <PosCartDrawer
        isOpen={isCartOpen}
        items={cart}
        pricing={pricing}
        option1Label={labels.opt1}
        option2Label={labels.opt2}
        wholesaleLabel={labels.wholesaleLabel}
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
        onPaymentMethodChange={setPaymentMethod}
        onClose={() => {
          setIsCartOpen(false)
          setError(null)
        }}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onCustomerNameChange={handleCustomerNameChange}
        onSelectCustomer={handleSelectCustomer}
        onRedeemRewardChange={setRedeemReward}
        onNotesChange={setNotes}
        onClear={handleClear}
        onRegister={handleOpenCheckout}
        onOpenSaleTicket={() => setTicketKind('SALE')}
        onOpenComanda={() => setTicketKind('COMANDA')}
        onNewSale={handleNewSale}
      />

      {isCheckoutModalOpen && (
        <div className="fixed inset-0 z-[85] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pos-checkout-title"
            className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
              <div>
                <h2
                  id="pos-checkout-title"
                  className="text-base font-extrabold text-gray-900"
                >
                  Confirmar cobro
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  {pricing.totalPieces}{' '}
                  {pricing.totalPieces === 1 ? 'pieza' : 'piezas'} · Total $
                  {formatCashMoney(finalTotal)} MXN
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isSubmitting) return
                  setIsCheckoutModalOpen(false)
                  setError(null)
                }}
                disabled={isSubmitting}
                aria-label="Cerrar cobro"
                className="rounded-lg px-2 py-1 text-sm font-bold text-gray-500 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              <PaymentMethodSelector
                value={paymentMethod}
                onChange={setPaymentMethod}
                disabled={isSubmitting}
              />

              {paymentMethod === 'CASH' && (
                <CashTenderedPanel
                  totalAmount={finalTotal}
                  onChange={setCashTendered}
                  disabled={isSubmitting}
                  className="mt-3"
                />
              )}

              {error && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600"
                >
                  {error}
                </p>
              )}
            </div>

            <div className="flex gap-2 border-t border-gray-100 bg-gray-50 px-5 py-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={isSubmitting}
                onClick={() => {
                  setIsCheckoutModalOpen(false)
                  setError(null)
                }}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="flex-1"
                isLoading={isSubmitting}
                disabled={
                  isSubmitting ||
                  (paymentMethod === 'CASH' && !resolvedCashTendered.isValid)
                }
                style={{ backgroundColor: primaryColor }}
                onClick={() => void handleRegister()}
              >
                {isSubmitting ? 'Cobrando...' : 'Confirmar cobro'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {ticketKind && successOrder && (
        <TicketPreviewModal
          ticket={
            ticketKind === 'SALE'
              ? mapOrderToSaleTicket(successOrder)
              : mapOrderToComandaTicket(successOrder)
          }
          settings={ticketSettings}
          onClose={() => setTicketKind(null)}
        />
      )}

      {isOpenShiftModalOpen && (
        <OpenShiftModal
          onClose={() => setIsOpenShiftModalOpen(false)}
          onOpened={() => {
            setError(null)
            flash('Turno de caja abierto')
          }}
        />
      )}
    </div>
  )
}
