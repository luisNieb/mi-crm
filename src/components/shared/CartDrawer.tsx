'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'

import { Button } from '@/src/components/ui/Button'
import { createPendingOrderAction } from '@/src/modules/orders/order.actions'
import type { CheckoutCustomerMatch } from '@/src/modules/loyalty/useCheckoutCustomerLookup'
import {
  calculateLoyaltyProgress,
  getRewardSummary,
  loyaltyUnitLabel,
} from '@/src/modules/loyalty/loyalty.progress'
import type { LoyaltyProgramConfig } from '@/src/modules/loyalty/loyalty.types'
import {
  isValidPhone,
  normalizePhone,
} from '@/src/modules/loyalty/loyalty.phone'
import {
  DeliveryDetailsSchema,
  formatDeliveryStreet,
  type FulfillmentType,
} from '@/src/modules/orders/delivery.schema'
import { trackStoreEventAction } from '@/src/app/actions/store.actions'
import { CartSummary, StoreWholesaleConfig } from '@/src/lib/watsapp'
import {
  formatSelectedAddonsInline,
  getAddonsKey,
} from '@/src/lib/addons'
import { getBusinessPreset } from '@/src/config/business-presets'
import {
  getSurfaceThemeClasses,
  normalizeSurfaceTheme,
  type SurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import type { CartUpsellSuggestion } from '@/src/modules/catalog/cart-upsell'

const DELIVERY_FIELD_KEYS = [
  'deliveryRecipient',
  'deliveryPhone',
  'streetName',
  'exteriorNumber',
  'deliveryCity',
  'deliveryReferences',
] as const

type DeliveryFieldKey = (typeof DELIVERY_FIELD_KEYS)[number]
type DeliveryFieldErrors = Partial<Record<DeliveryFieldKey, string>>

function isDeliveryFieldKey(value: string): value is DeliveryFieldKey {
  return (DELIVERY_FIELD_KEYS as readonly string[]).includes(value)
}

interface CartDrawerProps {
  storeId: string
  whatsappEnabled: boolean
  wholesaleConfig: StoreWholesaleConfig
  summary: CartSummary
  finalTotal: number
  isOpen: boolean
  primaryColor: string
  surfaceTheme?: SurfaceTheme
  option1Label: string
  option2Label: string
  loyalty: LoyaltyProgramConfig
  customerName: string
  onCustomerNameChange: (value: string) => void
  customerPhone: string
  onCustomerPhoneChange: (value: string) => void
  matchedCustomer: CheckoutCustomerMatch | null
  lookupError?: string | null
  isLookingUp: boolean
  isNewLoyaltyPhone: boolean
  redeemLoyaltyReward: boolean
  onRedeemLoyaltyRewardChange: (value: boolean) => void
  loyaltyDiscountAmount: number
  customerNote: string
  onCustomerNoteChange: (val: string) => void
  canOrder: boolean
  scheduleStatusLabel: string | null
  couponInput: string
  onCouponInputChange: (val: string) => void
  appliedCouponCode: string | null
  couponDiscount: number
  couponError: string | null
  isApplyingCoupon: boolean
  onApplyCoupon: () => void
  onRemoveCoupon: () => void
  hasDelivery: boolean
  fulfillmentType: FulfillmentType
  onFulfillmentTypeChange: (value: FulfillmentType) => void
  deliveryFeeAmount: number
  deliveryRecipient: string
  onDeliveryRecipientChange: (value: string) => void
  deliveryPhone: string
  onDeliveryPhoneChange: (value: string) => void
  streetName: string
  onStreetNameChange: (value: string) => void
  exteriorNumber: string
  onExteriorNumberChange: (value: string) => void
  deliveryCity: string
  onDeliveryCityChange: (value: string) => void
  deliveryReferences: string
  onDeliveryReferencesChange: (value: string) => void
  onOpen: () => void
  onClose: () => void
  onUpdateQuantity: (
    productId: string,
    color: string,
    size: string,
    delta: number,
    addonsKey?: string
  ) => void
  onClear: () => void
  upsellSuggestions?: CartUpsellSuggestion[]
  onAddUpsellSuggestion?: (suggestion: CartUpsellSuggestion) => void
}

export function CartDrawer({
  storeId,
  whatsappEnabled,
  wholesaleConfig,
  summary,
  finalTotal,
  isOpen,
  primaryColor,
  surfaceTheme = 'light',
  option1Label,
  option2Label,
  loyalty,
  customerName,
  onCustomerNameChange,
  customerPhone,
  onCustomerPhoneChange,
  matchedCustomer,
  lookupError,
  isLookingUp,
  isNewLoyaltyPhone,
  redeemLoyaltyReward,
  onRedeemLoyaltyRewardChange,
  loyaltyDiscountAmount,
  customerNote,
  onCustomerNoteChange,
  canOrder,
  scheduleStatusLabel,
  couponInput,
  onCouponInputChange,
  appliedCouponCode,
  couponDiscount,
  couponError,
  isApplyingCoupon,
  onApplyCoupon,
  onRemoveCoupon,
  hasDelivery,
  fulfillmentType,
  onFulfillmentTypeChange,
  deliveryFeeAmount,
  deliveryRecipient,
  onDeliveryRecipientChange,
  deliveryPhone,
  onDeliveryPhoneChange,
  streetName,
  onStreetNameChange,
  exteriorNumber,
  onExteriorNumberChange,
  deliveryCity,
  onDeliveryCityChange,
  deliveryReferences,
  onDeliveryReferencesChange,
  onOpen,
  onClose,
  onUpdateQuantity,
  onClear,
  upsellSuggestions = [],
  onAddUpsellSuggestion,
}: CartDrawerProps) {
  const theme = getSurfaceThemeClasses(normalizeSurfaceTheme(surfaceTheme))
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [orderConfirmation, setOrderConfirmation] = useState<{
    folio: number | null
    totalAmount: number
    totalPieces: number
    fulfillmentType: FulfillmentType
  } | null>(null)
  const [deliveryFieldErrors, setDeliveryFieldErrors] =
    useState<DeliveryFieldErrors>({})
  const openerButtonRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)
  const wasOpenRef = useRef(false)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  useEffect(() => {
    if (isOpen && !orderConfirmation) {
      wasOpenRef.current = true
      drawerRef.current?.focus()
      return
    }

    if (wasOpenRef.current && !isOpen) {
      wasOpenRef.current = false
      if (!orderConfirmation) {
        openerButtonRef.current?.focus()
      }
    }
  }, [isOpen, orderConfirmation])

  const clearDeliveryFieldError = (field: DeliveryFieldKey) => {
    setDeliveryFieldErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
  }

  const preset = getBusinessPreset(wholesaleConfig.businessType)
  const retailLabel = wholesaleConfig.retailPriceLabel || 'Menudeo'
  const wholesaleLabel = wholesaleConfig.wholesalePriceLabel || 'Mayoreo'
  const isFood = wholesaleConfig.businessType === 'FOOD'
  const trimmedNote = wholesaleConfig.enableOrderNotes ? customerNote.trim() : ''
  const whatsappPhone = (wholesaleConfig.whatsappNumber ?? '').replace(/\D/g, '')
  const canSendToWhatsApp = whatsappEnabled && whatsappPhone.length >= 10
  const requiresContactPhone = !canSendToWhatsApp
  const contactPhoneHelper =
    'Necesario para contactarte si hay dudas con tu pedido o al estar listo.'
  const isNameOrderError =
    orderError === 'Por favor escribe tu nombre antes de enviar el pedido.'
  const loyaltyPhoneDescribedBy =
    [
      requiresContactPhone ? 'cart-loyalty-phone-helper' : null,
      phoneError ? 'cart-loyalty-phone-error' : null,
      !isLookingUp && lookupError ? 'cart-loyalty-lookup-error' : null,
    ]
      .filter(Boolean)
      .join(' ') || undefined
  const orderPhoneDescribedBy =
    [
      requiresContactPhone ? 'cart-order-phone-helper' : null,
      phoneError ? 'cart-order-phone-error' : null,
    ]
      .filter(Boolean)
      .join(' ') || undefined

  const loyaltyProgress = matchedCustomer
    ? calculateLoyaltyProgress({
        loyaltyType: loyalty.loyaltyType,
        target: loyalty.loyaltyTarget,
        stampsCount: matchedCustomer.stampsCount,
        pointsBalance: matchedCustomer.pointsBalance,
      })
    : null
  const rewardSummary = getRewardSummary({
    loyaltyType: loyalty.loyaltyType,
    rewardDescription: loyalty.loyaltyRewardDescription,
    rewardDiscount: loyalty.loyaltyRewardDiscount,
  })
  const loyaltyRewardActive = Boolean(
    loyalty.loyaltyEnabled && redeemLoyaltyReward && matchedCustomer?.canRedeem
  )

  const handleSendWhatsAppOrder = async () => {
    setOrderError(null)
    setPhoneError(null)
    setDeliveryFieldErrors({})

    if (!canOrder) {
      setOrderError('La tienda está cerrada en este momento.')
      return
    }

    if (!customerName.trim() || customerName.trim().length < 2) {
      setOrderError('Por favor escribe tu nombre antes de enviar el pedido.')
      return
    }

    if (requiresContactPhone) {
      const trimmedPhone = customerPhone.trim()
      const normalizedPhone = normalizePhone(customerPhone)
      if (!isValidPhone(normalizedPhone)) {
        setPhoneError(
          trimmedPhone
            ? 'Ingresa un teléfono válido de 10 dígitos.'
            : 'Escribe tu teléfono de contacto a 10 dígitos.'
        )
        return
      }
    }

    if (summary.items.length === 0) return

    const deliveryValidation = DeliveryDetailsSchema.safeParse({
      fulfillmentType,
      deliveryRecipient: deliveryRecipient.trim() || null,
      deliveryPhone: deliveryPhone.trim() || null,
      streetName: streetName.trim() || null,
      exteriorNumber: exteriorNumber.trim() || null,
      deliveryCity: deliveryCity.trim() || null,
      deliveryReferences: deliveryReferences.trim() || null,
    })

    if (!deliveryValidation.success) {
      const nextErrors: DeliveryFieldErrors = {}
      let unmappedMessage: string | null = null

      for (const issue of deliveryValidation.error.issues) {
        const pathKey = String(issue.path[0] ?? '')
        if (pathKey === 'deliveryStreet') {
          if (!nextErrors.streetName) nextErrors.streetName = issue.message
          continue
        }
        if (isDeliveryFieldKey(pathKey)) {
          if (!nextErrors[pathKey]) nextErrors[pathKey] = issue.message
          continue
        }
        if (!unmappedMessage) unmappedMessage = issue.message
      }

      setDeliveryFieldErrors(nextErrors)
      if (Object.keys(nextErrors).length === 0 || unmappedMessage) {
        setOrderError(
          unmappedMessage ??
            deliveryValidation.error.issues[0]?.message ??
            'Completa los datos de entrega.'
        )
      }
      return
    }

    const deliveryDetails = deliveryValidation.data
    const isDelivery = deliveryDetails.fulfillmentType === 'DELIVERY'
    const shippingFee = isDelivery ? deliveryFeeAmount : 0
    const formattedStreet = isDelivery
      ? formatDeliveryStreet(
          deliveryDetails.streetName ?? streetName,
          deliveryDetails.exteriorNumber ?? exteriorNumber
        )
      : null

    setOrderError(null)
    setIsSubmittingOrder(true)

    try {
      const total = finalTotal
      const isWholesale = summary.isWholesaleUnlocked
      const couponCodeToSend =
        couponDiscount > 0 && appliedCouponCode ? appliedCouponCode : undefined

      // 1. Registrar el pedido en la tienda y obtener folio consecutivo.
      //    En alimentos nace "Por preparar"; en retail queda "Por confirmar".
      const res = await createPendingOrderAction({
        storeId,
        customerId: matchedCustomer?.id ?? undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        isWholesale,
        totalAmount: total,
        couponCode: couponCodeToSend,
        redeemReward: loyaltyRewardActive,
        fulfillmentType: deliveryDetails.fulfillmentType,
        deliveryRecipient: deliveryDetails.deliveryRecipient ?? null,
        deliveryPhone: deliveryDetails.deliveryPhone ?? null,
        streetName: deliveryDetails.streetName ?? null,
        exteriorNumber: deliveryDetails.exteriorNumber ?? null,
        deliveryStreet: formattedStreet,
        deliveryCity: deliveryDetails.deliveryCity ?? null,
        deliveryReferences: deliveryDetails.deliveryReferences ?? null,
        notes: trimmedNote || undefined,
        items: summary.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          color: item.color,
          size: item.size,
          quantity: item.quantity,
          unitPrice: item.appliedUnitPrice,
          selectedAddons: (item.selectedAddons ?? []).map((addon) => ({
            id: addon.id,
          })),
        })),
      })

      if ('error' in res) {
        setOrderError(res.error ?? 'No se pudo registrar el pedido.')
        return
      }

      const folioLabel = res.folio ? ` #${res.folio}` : ''
      const confirmedTotal =
        typeof res.totalAmount === 'number' ? res.totalAmount : total

      // Sin WhatsApp configurado: el pedido ya quedó registrado y notificado
      // por push. Mostramos confirmación dentro del catálogo.
      if (!canSendToWhatsApp) {
        setOrderConfirmation({
          folio: typeof res.folio === 'number' ? res.folio : null,
          totalAmount: confirmedTotal,
          totalPieces: summary.totalPieces,
          fulfillmentType: deliveryDetails.fulfillmentType,
        })
        onClear()
        onClose()
        return
      }

      // 2. Construir mensaje de WhatsApp con folio, etiquetas dinámicas y nota
      const lines = summary.items.map((i) => {
        const itemTier = i.isWholesaleItem ? wholesaleLabel : retailLabel
        const addonsLabel = formatSelectedAddonsInline(i.selectedAddons)
        const addonsSuffix = addonsLabel ? ` · Extras: ${addonsLabel}` : ''
        return `• ${i.quantity}x ${i.productName} (${i.color}, ${i.size}) [${itemTier}]${addonsSuffix} - $${i.subtotal.toLocaleString('es-MX')}`
      })

      const summaryLines: string[] = []
      const hasCouponDiscount = couponDiscount > 0 && Boolean(appliedCouponCode)
      if (hasCouponDiscount || loyaltyRewardActive || shippingFee > 0) {
        summaryLines.push(
          `*Subtotal:* $${summary.finalTotal.toLocaleString('es-MX')} MXN`
        )
      }
      if (hasCouponDiscount) {
        summaryLines.push(
          `*Cupón (${appliedCouponCode}):* -$${couponDiscount.toLocaleString(
            'es-MX'
          )} MXN`
        )
      }
      if (loyaltyRewardActive) {
        if (loyaltyDiscountAmount > 0) {
          summaryLines.push(
            `*Descuento lealtad:* -$${loyaltyDiscountAmount.toLocaleString(
              'es-MX'
            )} MXN`
          )
        } else {
          summaryLines.push(`*Premio:* ${rewardSummary}`)
        }
      }
      if (shippingFee > 0) {
        summaryLines.push(
          `*Envío a domicilio:* $${shippingFee.toLocaleString('es-MX')} MXN`
        )
      }

      const deliveryLines = isDelivery
        ? [
            '',
            '*Entrega a domicilio:*',
            `• Recibe: ${deliveryDetails.deliveryRecipient ?? ''}`,
            `• Teléfono: ${deliveryDetails.deliveryPhone ?? ''}`,
            `• Dirección: ${formattedStreet ?? ''}, ${
              deliveryDetails.deliveryCity ?? ''
            }`,
            `• Referencias: ${deliveryDetails.deliveryReferences ?? ''}`,
            ...(shippingFee > 0
              ? [
                  `• Costo de envío: $${shippingFee.toLocaleString(
                    'es-MX'
                  )} MXN`,
                ]
              : []),
          ]
        : []

      const message = [
        `Hola *${wholesaleConfig.storeName}*, soy *${customerName.trim()}*.`,
        `Te envío mi ${isFood ? 'comanda' : 'pedido'}${folioLabel} (${
          isWholesale ? wholesaleLabel : retailLabel
        }):`,
        '',
        ...lines,
        '',
        ...summaryLines,
        ...deliveryLines,
        ...(trimmedNote ? ['', `*Nota:* ${trimmedNote}`] : []),
        '',
        `*Total: $${confirmedTotal.toLocaleString('es-MX')} MXN*`,
      ].join('\n')

      void trackStoreEventAction(storeId, 'WHATSAPP_CLICK')

      const waUrl = `https://wa.me/${whatsappPhone}?text=${encodeURIComponent(message)}`

      onClear()
      onClose()
      window.open(waUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : 'No se pudo registrar el pedido.'
      )
    } finally {
      setIsSubmittingOrder(false)
    }
  }

  if (summary.totalPieces === 0 && !orderConfirmation) return null

  if (orderConfirmation) {
    const folioLabel =
      orderConfirmation.folio !== null
        ? `#${String(orderConfirmation.folio).padStart(4, '0')}`
        : '—'
    const piecesLabel = `${orderConfirmation.totalPieces} ${
      orderConfirmation.totalPieces === 1
        ? isFood
          ? 'producto'
          : 'pieza'
        : isFood
          ? 'productos'
          : 'piezas'
    }`

    return (
      <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-confirmation-title"
          className={`w-full max-w-md rounded-t-3xl border p-5 shadow-2xl sm:rounded-3xl ${theme.panel} ${theme.border}`}
        >
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-extrabold text-emerald-800">
              ✓ ¡Pedido enviado correctamente!
            </span>
          </div>

          <h2
            id="order-confirmation-title"
            className={`mt-4 text-center text-lg font-extrabold ${theme.heading}`}
          >
            Folio{' '}
            <span className="block text-3xl font-black tracking-tight">
              {folioLabel}
            </span>
          </h2>

          <div
            className={`mt-4 flex flex-col gap-2 rounded-2xl border p-3.5 text-xs ${theme.cardSoft}`}
          >
            <div className={`flex items-center justify-between gap-2 ${theme.body}`}>
              <span>Artículos</span>
              <span className={`font-bold ${theme.heading}`}>{piecesLabel}</span>
            </div>
            <div className={`flex items-center justify-between gap-2 ${theme.body}`}>
              <span>Total</span>
              <span className={`font-extrabold ${theme.heading}`}>
                ${orderConfirmation.totalAmount.toLocaleString('es-MX')} MXN
              </span>
            </div>
            <div className={`flex items-center justify-between gap-2 ${theme.body}`}>
              <span>Entrega</span>
              <span className={`font-bold ${theme.heading}`}>
                {orderConfirmation.fulfillmentType === 'DELIVERY'
                  ? 'Envío a domicilio'
                  : 'Recoger en tienda'}
              </span>
            </div>
          </div>

          <p className={`mt-4 text-center text-xs leading-relaxed ${theme.muted}`}>
            La tienda ya recibió tu pedido y lo preparará en breve.
            {orderConfirmation.fulfillmentType === 'DELIVERY'
              ? ' Te contactaremos para coordinar la entrega.'
              : ' Te avisaremos cuando esté listo para recoger.'}
          </p>

          <Button
            type="button"
            size="lg"
            fullWidth
            className="mt-4"
            style={{
              backgroundColor: `var(--brand-primary, ${primaryColor})`,
              color: 'var(--brand-primary-fg, #ffffff)',
            }}
            onClick={() => setOrderConfirmation(null)}
          >
            Listo / Volver al catálogo
          </Button>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Barra flotante inferior persistente */}
      {!isOpen && (
        <div className="fixed bottom-4 inset-x-3 z-40 mx-auto max-w-2xl">
          <button
            ref={openerButtonRef}
            type="button"
            onClick={onOpen}
            style={{
              backgroundColor: `var(--brand-primary, ${primaryColor})`,
              color: 'var(--brand-primary-fg, #ffffff)',
            }}
            className="flex w-full flex-col rounded-2xl p-3.5 shadow-xl transition-transform active:scale-[0.99] cursor-pointer"
          >
            {/* Indicador de progreso hacia tarifa por volumen */}
            <div className="mb-1.5 w-full rounded-lg bg-black/20 px-2.5 py-1 text-left text-xs font-medium">
              {summary.isWholesaleUnlocked ? '🎉 ' : '💡 '}
              {summary.progressMessage}
            </div>

            <div className="flex w-full items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-extrabold text-gray-900">
                  {summary.totalPieces}
                </span>
                <span className="text-sm font-bold">Ver mi pedido</span>
              </div>

              <div className="text-right">
                <span className="text-base font-extrabold">
                  ${finalTotal.toLocaleString('es-MX')} MXN
                </span>
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Modal / Drawer deslizable del pedido */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50 backdrop-blur-xs"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onClose()
            }
          }}
        >
          <div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-drawer-title"
            tabIndex={-1}
            className={`mx-auto flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-t-3xl border-t shadow-2xl focus:outline-none ${theme.border} ${theme.panel}`}
          >
            {/* Cabecera del carrito */}
            <div className={`flex items-center justify-between border-b px-5 py-4 ${theme.border}`}>
              <div>
                <h2
                  id="cart-drawer-title"
                  className={`text-base font-bold ${theme.heading}`}
                >
                  Tu Pedido ({summary.totalPieces}{' '}
                  {summary.totalPieces === 1
                    ? isFood
                      ? 'producto'
                      : 'pieza'
                    : isFood
                      ? 'productos'
                      : 'piezas'}
                  )
                </h2>
                <p
                  className={`text-xs font-medium mt-0.5 ${
                    summary.isWholesaleUnlocked
                      ? theme.isDark
                        ? 'text-emerald-400'
                        : 'text-emerald-700'
                      : theme.isDark
                        ? 'text-amber-400'
                        : 'text-amber-700'
                  }`}
                >
                  {summary.progressMessage}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 ${theme.closeButton}`}
                aria-label="Cerrar carrito"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>

            {/* Lista de artículos */}
            <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-3">
              {summary.items.map((item) => {
                const isAtMaxStock =
                  typeof item.maxStock === 'number' &&
                  item.quantity >= item.maxStock

                const addonsKey = getAddonsKey(item.selectedAddons)
                return (
                  <div
                    key={`${item.productId}-${item.color}-${item.size}-${addonsKey}`}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${theme.cardSoft}`}
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className={`truncate text-sm font-semibold ${theme.heading}`}>
                        {item.productName}
                      </h3>
                      <p className={`text-xs ${theme.muted}`}>
                        {option1Label}: {item.color} · {option2Label}: {item.size}
                      </p>
                      {item.selectedAddons && item.selectedAddons.length > 0 && (
                        <p
                          className={`mt-1 text-[10px] font-semibold ${
                            theme.isDark ? 'text-emerald-300' : 'text-emerald-700'
                          }`}
                        >
                          {formatSelectedAddonsInline(item.selectedAddons)}
                        </p>
                      )}
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <span className={`font-bold ${theme.heading}`}>
                          $
                          {(
                            item.appliedUnitPrice + item.addonsUnitTotal
                          ).toLocaleString('es-MX')}{' '}
                          c/u
                        </span>
                        {item.isWholesaleItem && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              theme.isDark
                                ? 'bg-emerald-950/60 text-emerald-300'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {wholesaleLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Controles - / + */}
                    <div className="flex flex-col items-center gap-0.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Quitar una unidad de ${item.productName}`}
                          onClick={() => {
                            if (summary.totalPieces <= 1 && item.quantity <= 1) {
                              onClose()
                            }
                            onUpdateQuantity(
                              item.productId,
                              item.color,
                              item.size,
                              -1,
                              addonsKey
                            )
                          }}
                          className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 ${
                            theme.isDark
                              ? 'border-slate-600 bg-slate-800 text-slate-100'
                              : 'border-gray-300 bg-white text-gray-800'
                          }`}
                        >
                          <span aria-hidden="true">−</span>
                        </button>
                        <span className={`w-6 text-center text-sm font-bold ${theme.heading}`}>
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={isAtMaxStock}
                          aria-label={`Agregar una unidad de ${item.productName}`}
                          title={
                            isAtMaxStock
                              ? `Máximo disponible: ${item.maxStock}`
                              : 'Agregar una unidad'
                          }
                          onClick={() =>
                            onUpdateQuantity(
                              item.productId,
                              item.color,
                              item.size,
                              1,
                              addonsKey
                            )
                          }
                          className={`flex h-10 w-10 items-center justify-center rounded-lg border font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 ${
                            theme.isDark
                              ? 'border-slate-600 bg-slate-800 text-slate-100'
                              : 'border-gray-300 bg-white text-gray-800'
                          } ${
                            isAtMaxStock
                              ? 'cursor-not-allowed opacity-40'
                              : 'cursor-pointer'
                          }`}
                        >
                          <span aria-hidden="true">+</span>
                        </button>
                      </div>
                      {typeof item.maxStock === 'number' && (
                        <span className={`text-[10px] ${theme.faint}`}>
                          Máx. {item.maxStock}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}

              {/* Nota opcional del comprador (solo si la tienda la tiene activa) */}
              {wholesaleConfig.enableOrderNotes && (
                <div className="mt-2">
                  <label
                    htmlFor="cart-order-notes"
                    className={`mb-1 block text-xs font-medium ${theme.body}`}
                  >
                    {isFood
                      ? 'Instrucciones de preparación o recolección (opcional)'
                      : 'Nota para la tienda (opcional)'}
                  </label>
                  <input
                    id="cart-order-notes"
                    type="text"
                    placeholder={preset.orderNotesPlaceholder}
                    value={customerNote}
                    onChange={(e) => onCustomerNoteChange(e.target.value)}
                    className={`h-10 w-full rounded-xl border px-3 text-sm ${theme.input}`}
                  />
                </div>
              )}

              {/* Tipo de entrega y datos a domicilio */}
              {hasDelivery && (
                <div className={`mt-3 rounded-xl border p-3 ${theme.card}`}>
                  <span className={`mb-1 block text-xs font-semibold ${theme.body}`}>
                    Tipo de entrega
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      aria-pressed={fulfillmentType === 'PICKUP'}
                      onClick={() => onFulfillmentTypeChange('PICKUP')}
                      style={
                        fulfillmentType === 'PICKUP'
                          ? {
                              backgroundColor: `var(--brand-primary, ${primaryColor})`,
                              color: 'var(--brand-primary-fg, #ffffff)',
                            }
                          : undefined
                      }
                      className={`min-h-10 cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 ${
                        fulfillmentType === 'PICKUP'
                          ? 'border-transparent'
                          : theme.chip
                      }`}
                    >
                      🏪 Recoger en tienda
                    </button>
                    <button
                      type="button"
                      aria-pressed={fulfillmentType === 'DELIVERY'}
                      onClick={() => onFulfillmentTypeChange('DELIVERY')}
                      style={
                        fulfillmentType === 'DELIVERY'
                          ? {
                              backgroundColor: `var(--brand-primary, ${primaryColor})`,
                              color: 'var(--brand-primary-fg, #ffffff)',
                            }
                          : undefined
                      }
                      className={`min-h-10 cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 ${
                        fulfillmentType === 'DELIVERY'
                          ? 'border-transparent'
                          : theme.chip
                      }`}
                    >
                      🛵 Envío a domicilio
                    </button>
                  </div>

                  {fulfillmentType === 'DELIVERY' ? (
                    <div className="mt-3 flex flex-col gap-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="cart-delivery-recipient"
                            className={`mb-1 block text-[11px] font-semibold ${theme.muted}`}
                          >
                            Nombre de quien recibe *
                          </label>
                          <input
                            id="cart-delivery-recipient"
                            type="text"
                            value={deliveryRecipient}
                            aria-invalid={Boolean(deliveryFieldErrors.deliveryRecipient)}
                            aria-describedby={
                              deliveryFieldErrors.deliveryRecipient
                                ? 'cart-delivery-recipient-error'
                                : undefined
                            }
                            onChange={(e) => {
                              onDeliveryRecipientChange(e.target.value)
                              clearDeliveryFieldError('deliveryRecipient')
                            }}
                            placeholder="Ej. Ana Pérez"
                            className={`h-10 w-full rounded-xl border px-3 text-xs ${theme.input} ${
                              deliveryFieldErrors.deliveryRecipient
                                ? 'border-red-300'
                                : ''
                            }`}
                          />
                          {deliveryFieldErrors.deliveryRecipient && (
                            <p
                              id="cart-delivery-recipient-error"
                              role="alert"
                              className="mt-1 text-[10px] font-medium text-red-600"
                            >
                              {deliveryFieldErrors.deliveryRecipient}
                            </p>
                          )}
                        </div>
                        <div>
                          <label
                            htmlFor="cart-delivery-phone"
                            className={`mb-1 block text-[11px] font-semibold ${theme.muted}`}
                          >
                            Teléfono *
                          </label>
                          <input
                            id="cart-delivery-phone"
                            type="tel"
                            inputMode="tel"
                            value={deliveryPhone}
                            aria-invalid={Boolean(deliveryFieldErrors.deliveryPhone)}
                            aria-describedby={
                              deliveryFieldErrors.deliveryPhone
                                ? 'cart-delivery-phone-error'
                                : undefined
                            }
                            onChange={(e) => {
                              onDeliveryPhoneChange(e.target.value)
                              clearDeliveryFieldError('deliveryPhone')
                            }}
                            placeholder="10 dígitos"
                            className={`h-10 w-full rounded-xl border px-3 text-xs ${theme.input} ${
                              deliveryFieldErrors.deliveryPhone
                                ? 'border-red-300'
                                : ''
                            }`}
                          />
                          {deliveryFieldErrors.deliveryPhone && (
                            <p
                              id="cart-delivery-phone-error"
                              role="alert"
                              className="mt-1 text-[10px] font-medium text-red-600"
                            >
                              {deliveryFieldErrors.deliveryPhone}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="grid grid-cols-3 gap-2">
                          <div className="col-span-2">
                            <label
                              htmlFor="cart-delivery-street"
                              className={`mb-1 block text-[11px] font-semibold ${theme.muted}`}
                            >
                              Calle *
                            </label>
                            <input
                              id="cart-delivery-street"
                              type="text"
                              value={streetName}
                              aria-invalid={Boolean(deliveryFieldErrors.streetName)}
                              aria-describedby={
                                deliveryFieldErrors.streetName
                                  ? 'cart-delivery-street-error'
                                  : undefined
                              }
                              onChange={(e) => {
                                onStreetNameChange(e.target.value)
                                clearDeliveryFieldError('streetName')
                              }}
                              placeholder="Ej. Av. Juárez"
                              className={`h-10 w-full rounded-xl border px-3 text-xs ${theme.input} ${
                                deliveryFieldErrors.streetName
                                  ? 'border-red-300'
                                  : ''
                              }`}
                            />
                            {deliveryFieldErrors.streetName && (
                              <p
                                id="cart-delivery-street-error"
                                role="alert"
                                className="mt-1 text-[10px] font-medium text-red-600"
                              >
                                {deliveryFieldErrors.streetName}
                              </p>
                            )}
                          </div>
                          <div>
                            <label
                              htmlFor="cart-delivery-exterior"
                              className={`mb-1 block text-[11px] font-semibold ${theme.muted}`}
                            >
                              Núm. ext. *
                            </label>
                            <input
                              id="cart-delivery-exterior"
                              type="text"
                              value={exteriorNumber}
                              aria-invalid={Boolean(deliveryFieldErrors.exteriorNumber)}
                              aria-describedby={
                                deliveryFieldErrors.exteriorNumber
                                  ? 'cart-delivery-exterior-error'
                                  : undefined
                              }
                              onChange={(e) => {
                                onExteriorNumberChange(e.target.value)
                                clearDeliveryFieldError('exteriorNumber')
                              }}
                              placeholder="Ej. 123 o S/N"
                              className={`h-10 w-full rounded-xl border px-3 text-xs ${theme.input} ${
                                deliveryFieldErrors.exteriorNumber
                                  ? 'border-red-300'
                                  : ''
                              }`}
                            />
                            {deliveryFieldErrors.exteriorNumber && (
                              <p
                                id="cart-delivery-exterior-error"
                                role="alert"
                                className="mt-1 text-[10px] font-medium text-red-600"
                              >
                                {deliveryFieldErrors.exteriorNumber}
                              </p>
                            )}
                          </div>
                        </div>
                        <div>
                          <label
                            htmlFor="cart-delivery-city"
                            className={`mb-1 block text-[11px] font-semibold ${theme.muted}`}
                          >
                            Ciudad / Colonia *
                          </label>
                          <input
                            id="cart-delivery-city"
                            type="text"
                            value={deliveryCity}
                            aria-invalid={Boolean(deliveryFieldErrors.deliveryCity)}
                            aria-describedby={
                              deliveryFieldErrors.deliveryCity
                                ? 'cart-delivery-city-error'
                                : undefined
                            }
                            onChange={(e) => {
                              onDeliveryCityChange(e.target.value)
                              clearDeliveryFieldError('deliveryCity')
                            }}
                            placeholder="Ej. Morelia, Michoacán"
                            className={`h-10 w-full rounded-xl border px-3 text-xs ${theme.input} ${
                              deliveryFieldErrors.deliveryCity
                                ? 'border-red-300'
                                : ''
                            }`}
                          />
                          {deliveryFieldErrors.deliveryCity && (
                            <p
                              id="cart-delivery-city-error"
                              role="alert"
                              className="mt-1 text-[10px] font-medium text-red-600"
                            >
                              {deliveryFieldErrors.deliveryCity}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="cart-delivery-references"
                          className={`mb-1 block text-[11px] font-semibold ${theme.muted}`}
                        >
                          Referencias de entrega *
                        </label>
                        <input
                          id="cart-delivery-references"
                          type="text"
                          value={deliveryReferences}
                          aria-invalid={Boolean(deliveryFieldErrors.deliveryReferences)}
                          aria-describedby={
                            deliveryFieldErrors.deliveryReferences
                              ? 'cart-delivery-references-error'
                              : undefined
                          }
                          onChange={(e) => {
                            onDeliveryReferencesChange(e.target.value)
                            clearDeliveryFieldError('deliveryReferences')
                          }}
                          placeholder="Ej. Portón azul frente al parque, casa 2"
                          className={`h-10 w-full rounded-xl border px-3 text-xs ${theme.input} ${
                            deliveryFieldErrors.deliveryReferences
                              ? 'border-red-300'
                              : ''
                          }`}
                        />
                        {deliveryFieldErrors.deliveryReferences && (
                          <p
                            id="cart-delivery-references-error"
                            role="alert"
                            className="mt-1 text-[10px] font-medium text-red-600"
                          >
                            {deliveryFieldErrors.deliveryReferences}
                          </p>
                        )}
                      </div>

                      {deliveryFeeAmount > 0 && (
                        <p className={`text-[11px] font-semibold ${theme.body}`}>
                          Costo de envío: $
                          {deliveryFeeAmount.toLocaleString('es-MX')} MXN
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-gray-500">
                      Recoge tu pedido directamente en la tienda.
                    </p>
                  )}
                </div>
              )}

              {/* Cupón de descuento */}
              <div className={`mt-3 rounded-xl border p-3 ${theme.card}`}>
                <label
                  htmlFor="cart-coupon"
                  className={`mb-1 block text-xs font-semibold ${theme.body}`}
                >
                  ¿Tienes un cupón?
                </label>

                {appliedCouponCode ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                    <span className="text-xs font-extrabold text-emerald-800">
                      🎟️ {appliedCouponCode}
                    </span>
                    <button
                      type="button"
                      onClick={onRemoveCoupon}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                    >
                      Quitar
                    </button>
                  </div>
                ) : (
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      onApplyCoupon()
                    }}
                  >
                    <input
                      id="cart-coupon"
                      type="text"
                      value={couponInput}
                      aria-invalid={Boolean(couponError)}
                      aria-describedby={couponError ? 'cart-coupon-error' : undefined}
                      onChange={(e) =>
                        onCouponInputChange(e.target.value.toUpperCase())
                      }
                      placeholder="Ej. BIENVENIDA10"
                      className={`h-10 min-w-0 flex-1 rounded-xl border px-3 text-xs font-semibold uppercase placeholder:font-normal placeholder:normal-case ${theme.input}`}
                    />
                    <button
                      type="submit"
                      disabled={isApplyingCoupon}
                      style={{
                        backgroundColor: `var(--brand-primary, ${primaryColor})`,
                        color: 'var(--brand-primary-fg, #ffffff)',
                      }}
                      className="h-10 shrink-0 cursor-pointer rounded-xl px-3.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isApplyingCoupon ? 'Validando...' : 'Aplicar'}
                    </button>
                  </form>
                )}

                {couponError && (
                  <p
                    id="cart-coupon-error"
                    role="alert"
                    className="mt-1.5 text-[11px] font-medium text-red-600"
                  >
                    {couponError}
                  </p>
                )}
              </div>

              {/* Tarjeta de lealtad */}
              {loyalty.loyaltyEnabled && (
                <div
                  className={`mt-3 rounded-2xl border p-3.5 shadow-2xs ${
                    theme.isDark
                      ? 'border-slate-700 bg-slate-900'
                      : 'border-amber-200/80 bg-gradient-to-br from-amber-50/70 via-white to-white'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-base">
                      🎁
                    </div>
                    <div className="min-w-0">
                      <h3 className={`text-xs font-extrabold ${theme.heading}`}>
                        ¿Tienes tu tarjeta de lealtad? Pon tu número aquí
                      </h3>
                      <p className={`mt-0.5 text-[11px] ${theme.muted}`}>
                        Acumula sellos/puntos con tu compra o canjea tu premio
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="cart-loyalty-name"
                        className={`mb-1 block text-[11px] font-semibold ${theme.muted}`}
                      >
                        Nombre *
                      </label>
                      <input
                        id="cart-loyalty-name"
                        type="text"
                        autoComplete="name"
                        value={customerName}
                        aria-invalid={isNameOrderError}
                        aria-describedby={
                          isNameOrderError ? 'cart-order-error' : undefined
                        }
                        onChange={(e) => {
                          if (isNameOrderError) setOrderError(null)
                          onCustomerNameChange(e.target.value)
                        }}
                        placeholder="Ej. Ana Pérez"
                        className={`h-10 w-full rounded-xl border px-3 text-xs font-medium focus:outline-none ${theme.input}`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="cart-loyalty-phone"
                        className={`mb-1 block text-[11px] font-semibold ${theme.muted}`}
                      >
                        {requiresContactPhone
                          ? 'Teléfono de contacto *'
                          : 'Teléfono (10 dígitos)'}
                      </label>
                      <input
                        id="cart-loyalty-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required={requiresContactPhone}
                        aria-invalid={Boolean(
                          phoneError || (!isLookingUp && lookupError)
                        )}
                        aria-describedby={loyaltyPhoneDescribedBy}
                        value={customerPhone}
                        onChange={(e) => {
                          setPhoneError(null)
                          onCustomerPhoneChange(e.target.value)
                        }}
                        placeholder={
                          requiresContactPhone
                            ? 'Tu teléfono de contacto *'
                            : 'Ej. 5512345678'
                        }
                        className={`h-10 w-full rounded-xl border px-3 text-xs font-medium focus:outline-none ${
                          phoneError ? 'border-red-400' : ''
                        } ${theme.input}`}
                      />
                      {requiresContactPhone && (
                        <p
                          id="cart-loyalty-phone-helper"
                          className={`mt-1 text-[10px] leading-snug ${theme.muted}`}
                        >
                          {contactPhoneHelper}
                        </p>
                      )}
                      {phoneError && (
                        <p
                          id="cart-loyalty-phone-error"
                          role="alert"
                          className="mt-1 text-[10px] font-medium text-red-600"
                        >
                          {phoneError}
                        </p>
                      )}
                    </div>
                  </div>

                  {isLookingUp && (
                    <p
                      role="status"
                      aria-live="polite"
                      className={`mt-2 text-[11px] font-medium ${theme.muted}`}
                    >
                      Buscando tu tarjeta de lealtad...
                    </p>
                  )}

                  {!isLookingUp && lookupError && (
                    <p
                      id="cart-loyalty-lookup-error"
                      role="alert"
                      className="mt-2 text-[11px] font-medium text-amber-600"
                    >
                      {lookupError}
                    </p>
                  )}

                  {!isLookingUp && matchedCustomer && loyaltyProgress && (
                    <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-emerald-900">
                          ✓ Tarjeta encontrada · {matchedCustomer.displayName}
                        </span>
                        <span className="font-extrabold text-emerald-800">
                          {Math.min(
                            loyaltyProgress.current,
                            loyaltyProgress.target
                          )}{' '}
                          / {loyaltyProgress.target}{' '}
                          {loyaltyUnitLabel(
                            loyaltyProgress.type,
                            loyaltyProgress.target
                          )}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                        <div
                          className="h-full rounded-full bg-emerald-600"
                          style={{
                            width: `${Math.round(
                              loyaltyProgress.ratio * 100
                            )}%`,
                          }}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] font-medium text-emerald-700">
                        Tarjeta vinculada a tu pedido para acumular y canjear beneficios.
                      </p>

                      {matchedCustomer.canRedeem && (
                        <div className="mt-2.5 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-100 to-yellow-50 p-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-[11px] font-extrabold text-amber-950">
                                ¡Felicidades! Ya tienes tu premio disponible
                              </p>
                              <p className="mt-0.5 text-[10px] font-semibold text-amber-800">
                                {rewardSummary}
                              </p>
                            </div>
                            <span className="text-base">✨</span>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-3 border-t border-amber-200 pt-2">
                            <span className="text-[11px] font-bold text-amber-950">
                              Canjear recompensa en este pedido
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={redeemLoyaltyReward}
                              aria-label="Canjear recompensa en este pedido"
                              onClick={() =>
                                onRedeemLoyaltyRewardChange(
                                  !redeemLoyaltyReward
                                )
                              }
                              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                redeemLoyaltyReward
                                  ? 'bg-amber-500'
                                  : 'bg-gray-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                  redeemLoyaltyReward
                                    ? 'translate-x-6'
                                    : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </div>

                          {redeemLoyaltyReward && (
                            <p className="mt-1.5 text-[10px] font-semibold text-amber-800">
                              {loyalty.loyaltyRewardDiscount > 0
                                ? `Se aplicará un descuento de -$${loyalty.loyaltyRewardDiscount.toLocaleString(
                                    'es-MX'
                                  )} en este pedido.`
                                : `Se aplicará tu premio: ${rewardSummary}.`}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {!isLookingUp &&
                    !matchedCustomer &&
                    isNewLoyaltyPhone && (
                      <p
                        role="status"
                        aria-live="polite"
                        className="mt-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-medium text-sky-800"
                      >
                        Número nuevo: registraremos tu tarjeta de lealtad
                        automáticamente con este pedido
                      </p>
                    )}
                </div>
              )}
            </div>

            {/* Sugerencias rápidas para completar el pedido */}
            {upsellSuggestions.length > 0 && onAddUpsellSuggestion && (
              <div
                className={`border-t px-5 py-2.5 ${theme.border} ${theme.panel}`}
              >
                <p
                  className={`mb-2 text-[11px] font-bold uppercase tracking-wide ${theme.muted}`}
                >
                  También te puede gustar
                </p>
                <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
                  {upsellSuggestions.map((suggestion) => {
                    const monogram =
                      suggestion.name.trim().charAt(0).toUpperCase() || '?'
                    return (
                      <div
                        key={suggestion.productId}
                        className={`flex min-w-[220px] flex-1 items-center gap-2.5 rounded-xl border p-2 ${theme.cardSoft}`}
                      >
                        <div
                          className={`relative h-10 w-10 shrink-0 overflow-hidden rounded-lg ${theme.imageBg}`}
                        >
                          {suggestion.imageUrl ? (
                            <Image
                              src={suggestion.imageUrl}
                              alt={suggestion.name}
                              fill
                              sizes="40px"
                              className="object-cover"
                            />
                          ) : (
                            <div
                              aria-hidden="true"
                              className="flex h-full w-full items-center justify-center bg-gradient-to-br from-stone-100 via-stone-50 to-stone-200 text-xs font-black text-stone-400"
                            >
                              {monogram}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-xs font-semibold ${theme.heading}`}
                            title={suggestion.name}
                          >
                            {suggestion.name}
                          </p>
                          <p
                            className={`text-[11px] font-extrabold ${theme.heading}`}
                          >
                            ${suggestion.displayPrice.toLocaleString('es-MX')}{' '}
                            MXN
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onAddUpsellSuggestion(suggestion)}
                          style={{
                            backgroundColor: `var(--brand-primary, ${primaryColor})`,
                            color: 'var(--brand-primary-fg, #ffffff)',
                          }}
                          className="min-h-10 shrink-0 cursor-pointer rounded-lg px-3 py-2 text-[11px] font-bold shadow-2xs transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 active:scale-[0.98]"
                        >
                          + Agregar
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Resumen de totales y botón de WhatsApp */}
            <div className={`border-t px-5 py-4 ${theme.border} ${theme.panelSoft}`}>
              {summary.totalSavings > 0 && (
                <div
                  className={`mb-1.5 flex items-center justify-between text-xs font-semibold ${
                    theme.isDark ? 'text-emerald-400' : 'text-emerald-700'
                  }`}
                >
                  <span>Ahorro ({wholesaleLabel.toLowerCase()}):</span>
                  <span>-${summary.totalSavings.toLocaleString('es-MX')} MXN</span>
                </div>
              )}

              <div className={`mb-1 flex items-center justify-between text-xs ${theme.body}`}>
                <span>Subtotal:</span>
                <span className={`font-semibold ${theme.heading}`}>
                  ${summary.finalTotal.toLocaleString('es-MX')} MXN
                </span>
              </div>

              {couponDiscount > 0 && appliedCouponCode && (
                <div className="mb-1 flex items-center justify-between text-xs font-semibold text-emerald-700">
                  <span>Descuento ({appliedCouponCode}):</span>
                  <span>-${couponDiscount.toLocaleString('es-MX')} MXN</span>
                </div>
              )}

              {loyaltyRewardActive &&
                (loyaltyDiscountAmount > 0 ? (
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-amber-700">
                    <span>Descuento lealtad:</span>
                    <span>
                      -${loyaltyDiscountAmount.toLocaleString('es-MX')} MXN
                    </span>
                  </div>
                ) : (
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-amber-700">
                    <span>Premio:</span>
                    <span className="text-right">{rewardSummary}</span>
                  </div>
                ))}

              {deliveryFeeAmount > 0 && (
                <div className={`mb-1 flex items-center justify-between text-xs ${theme.body}`}>
                  <span>Envío a domicilio:</span>
                  <span className={`font-semibold ${theme.heading}`}>
                    +${deliveryFeeAmount.toLocaleString('es-MX')} MXN
                  </span>
                </div>
              )}

              <div className="mb-3.5 flex items-center justify-between">
                <span className={`text-sm font-semibold ${theme.body}`}>
                  Total estimado:
                </span>
                <span className={`text-xl font-extrabold ${theme.heading}`}>
                  ${finalTotal.toLocaleString('es-MX')} MXN
                </span>
              </div>

              {!canOrder && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900"
                >
                  🔒 La tienda está cerrada en este momento y no está aceptando
                  pedidos.{scheduleStatusLabel ? ` ${scheduleStatusLabel}.` : ''}
                </div>
              )}

              {/* Datos del cliente para registrar el pedido */}
              <div className={`flex flex-col gap-2 border-t pt-3 ${theme.border}`}>
                {!loyalty.loyaltyEnabled && (
                  <>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        id="cart-order-name"
                        type="text"
                        placeholder="Tu nombre *"
                        aria-label="Tu nombre"
                        aria-invalid={isNameOrderError}
                        aria-describedby={
                          isNameOrderError ? 'cart-order-error' : undefined
                        }
                        value={customerName}
                        onChange={(e) => {
                          if (isNameOrderError) setOrderError(null)
                          onCustomerNameChange(e.target.value)
                        }}
                        className={`h-10 rounded-xl border px-3 text-xs font-medium ${theme.input}`}
                      />
                      <div>
                        <input
                          id="cart-order-phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel"
                          required={requiresContactPhone}
                          aria-invalid={Boolean(phoneError)}
                          aria-describedby={orderPhoneDescribedBy}
                          placeholder={
                            requiresContactPhone
                              ? 'Tu teléfono de contacto *'
                              : canSendToWhatsApp
                                ? 'Tu WhatsApp (opcional)'
                                : 'Tu teléfono (opcional)'
                          }
                          aria-label={
                            requiresContactPhone
                              ? 'Tu teléfono de contacto'
                              : 'Tu teléfono'
                          }
                          value={customerPhone}
                          onChange={(e) => {
                            setPhoneError(null)
                            onCustomerPhoneChange(e.target.value)
                          }}
                          className={`h-10 w-full rounded-xl border px-3 text-xs font-medium ${
                            phoneError ? 'border-red-400' : ''
                          } ${theme.input}`}
                        />
                        {requiresContactPhone && (
                          <p
                            id="cart-order-phone-helper"
                            className={`mt-1 text-[10px] leading-snug ${theme.muted}`}
                          >
                            {contactPhoneHelper}
                          </p>
                        )}
                        {phoneError && (
                          <p
                            id="cart-order-phone-error"
                            role="alert"
                            className="mt-1 text-[10px] font-medium text-red-600"
                          >
                            {phoneError}
                          </p>
                        )}
                      </div>
                    </div>
                    {(isLookingUp || matchedCustomer) && (
                      <p
                        role="status"
                        aria-live="polite"
                        className={`text-[11px] font-semibold ${
                          theme.isDark ? 'text-emerald-400' : 'text-emerald-700'
                        }`}
                      >
                        {isLookingUp
                          ? 'Buscando cliente registrado...'
                          : `✓ ${matchedCustomer?.displayName}: tarjeta de lealtad vinculada a tu pedido.`}
                      </p>
                    )}
                  </>
                )}
                {orderError && (
                  <p
                    id="cart-order-error"
                    role="alert"
                    className="text-[11px] font-medium text-red-600"
                  >
                    {orderError}
                  </p>
                )}
              </div>

              <div className="mt-3 flex gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onClear()
                    onClose()
                  }}
                  disabled={isSubmittingOrder}
                >
                  Vaciar
                </Button>
                <Button
                  type="button"
                  variant={canSendToWhatsApp ? 'whatsapp' : 'primary'}
                  fullWidth
                  size="lg"
                  style={
                    canSendToWhatsApp
                      ? undefined
                      : {
                          backgroundColor: `var(--brand-primary, ${primaryColor})`,
                          color: 'var(--brand-primary-fg, #ffffff)',
                        }
                  }
                  onClick={handleSendWhatsAppOrder}
                  disabled={isSubmittingOrder || !canOrder}
                >
                  {isSubmittingOrder
                    ? 'Registrando pedido...'
                    : !canOrder
                      ? 'Tienda cerrada'
                      : canSendToWhatsApp
                        ? 'Enviar pedido por WhatsApp'
                        : 'Enviar pedido'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}