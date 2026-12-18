'use server'

import { revalidatePath } from 'next/cache'
import { after } from 'next/server'

import {
  CreatePendingOrderSchema,
  UpdateOrderDetailsSchema,
  CreatePendingOrderInput,
  UpdateOrderDetailsInput,
  CreateManualOrderSchema,
  CreateManualOrderInput,
  CreateManualOrderResult,
  ManualOrderPaymentMethodSchema,
  type ManualOrderPaymentMethod,
} from './order.schema'
import {
  buildStorePricingConfig,
  prepareOrderPricing,
  type OrderPricingProduct,
} from './order-pricing'
import {
  getInitialOrderStatus,
  getNewOrderNotificationTitle,
  reservesStockOnCreate,
} from './order-flow'
import { assertStoreOperational } from '../subsbriptions/subscription'
import { prisma } from '@/src/lib/prisma'
import { getCurrentUser } from '@/src/lib/auth'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import {
  applyStockDeltaInTx,
  type StockDeductionItem,
} from '../inventory/stock.service'
import { notifyLowStockIfNeeded } from '../notifications/low-stock.service'
import { formatOrderNotificationBody } from '../notifications/order-notification'
import { sendPushToStore } from '../notifications/push.service'
import { evaluateStoreSchedule } from '../storefront/business-hours'
import { validateAndCalculateCoupon } from '../coupons/coupon.calculations'
import { formatDeliveryStreet } from './delivery.schema'
import { isValidPhone, normalizePhone } from '../loyalty/loyalty.phone'
import {
  awardLoyaltyInTx,
  redeemLoyaltyRewardInTx,
  reverseLoyaltyForCancelledOrderInTx,
} from '../loyalty/loyalty.service'
import { OPEN_SHIFT_REQUIRED_ERROR } from '../cash-register/cash.types'
import {
  getAddonsUnitTotal,
  parseSelectedAddonsSnapshot,
} from '@/src/lib/addons'
import { Prisma } from '@/src/generated/prisma'
import { invalidateStoreCatalogCaches } from '@/src/lib/cache-invalidation'
import type { NormalizedOrderItem } from './order-pricing'
import { validateCashTender } from './cash-tendered'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

const MAX_ORDER_FOLIO_ATTEMPTS = 3

function isOrderFolioUniqueConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false
  }
  if (error.code !== 'P2002') return false

  const serializedMeta = JSON.stringify(error.meta ?? '').toLowerCase()
  if (serializedMeta.includes('folio')) return true

  const rawMessage = error.message.toLowerCase()
  return rawMessage.includes('folio') || rawMessage.includes('order_storeid_folio')
}

async function runOrderTxWithFolioRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 1; attempt <= MAX_ORDER_FOLIO_ATTEMPTS; attempt += 1) {
    try {
      return await fn()
    } catch (error) {
      if (
        attempt < MAX_ORDER_FOLIO_ATTEMPTS &&
        isOrderFolioUniqueConflict(error)
      ) {
        continue
      }
      throw error
    }
  }
  throw new Error('No se pudo asignar un folio único al pedido.')
}

function toOrderItemsCreate(items: NormalizedOrderItem[]) {
  return items.map((item) => ({
    productId: item.productId,
    productName: item.productName,
    color: item.color,
    size: item.size,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    selectedAddons: item.selectedAddons as unknown as Prisma.InputJsonValue,
    addonsTotal: item.addonsTotal,
  }))
}

// Helper exclusivo de acciones de venta: sesión autenticada + permiso + tienda operativa.
async function getAuthorizedStore(
  permission: 'pos' | 'orders' = 'pos'
) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }

  assertStorePermission(user, permission)
  const { store } = await assertStoreOperational(user.store.id)
  return store
}

function toPricingProducts(
  products: Array<{
    id: string
    name: string
    retailPrice: unknown
    wholesalePrice: unknown
    variants: unknown
    isActive: boolean
    trackStock?: boolean
    addons?: Array<{
      id: string
      name: string
      price: unknown
      isAvailable?: boolean
      sortOrder?: number
    }>
  }>
): OrderPricingProduct[] {
  return products.map((product) => ({
    id: product.id,
    name: product.name,
    retailPrice: Number(product.retailPrice),
    wholesalePrice: Number(product.wholesalePrice),
    variants: normalizeStoredVariants(product.variants),
    isActive: product.isActive,
    trackStock: product.trackStock !== false,
    addons: (product.addons ?? []).map((addon) => ({
      id: addon.id,
      name: addon.name,
      price: Number(addon.price),
      isAvailable: addon.isAvailable,
      sortOrder: addon.sortOrder,
    })),
  }))
}

/**
 * Acción pública invocada desde el carrito antes de abrir WhatsApp.
 *
 * El estado inicial depende del giro: las tiendas de alimentos reciben la
 * comanda directamente en PREPARING (y reservan stock de inmediato), mientras
 * que retail conserva el flujo de "Por confirmar" (PENDING).
 */
export async function createPendingOrderAction(input: CreatePendingOrderInput) {
  try {
    const parsed = CreatePendingOrderSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const { store } = await assertStoreOperational(parsed.data.storeId)

    const requiresContactPhone =
      !store.whatsappEnabled || !store.whatsappNumber?.trim()
    if (requiresContactPhone) {
      const contactPhone = normalizePhone(parsed.data.customerPhone ?? '')
      if (!isValidPhone(contactPhone)) {
        return {
          error:
            'Ingresa un teléfono de contacto válido de 10 dígitos para poder contactarte sobre tu pedido.',
        }
      }
    }

    const schedule = evaluateStoreSchedule(
      store.businessHours,
      store.acceptOrdersWhenClosed
    )
    if (!schedule.canOrder) {
      return {
        error:
          'La tienda está cerrada en este momento y no está aceptando pedidos.',
      }
    }

    const initialStatus = getInitialOrderStatus(store, 'CATALOG')
    const requestedFulfillment = parsed.data.fulfillmentType ?? 'PICKUP'

    if (requestedFulfillment === 'DELIVERY' && !store.hasDelivery) {
      return {
        error:
          'Esta tienda no tiene servicio a domicilio disponible en este momento.',
      }
    }

    const deliveryFeeAmount =
      requestedFulfillment === 'DELIVERY'
        ? Math.max(0, Number(store.deliveryFee) || 0)
        : 0
    const deliveryRecipient =
      requestedFulfillment === 'DELIVERY'
        ? parsed.data.deliveryRecipient?.trim() || null
        : null
    const deliveryPhone =
      requestedFulfillment === 'DELIVERY'
        ? parsed.data.deliveryPhone?.trim() || null
        : null
    const deliveryStreet =
      requestedFulfillment === 'DELIVERY'
        ? parsed.data.streetName?.trim() &&
          parsed.data.exteriorNumber?.trim()
          ? formatDeliveryStreet(
              parsed.data.streetName,
              parsed.data.exteriorNumber
            )
          : parsed.data.deliveryStreet?.trim() || null
        : null
    const deliveryCity =
      requestedFulfillment === 'DELIVERY'
        ? parsed.data.deliveryCity?.trim() || null
        : null
    const deliveryReferences =
      requestedFulfillment === 'DELIVERY'
        ? parsed.data.deliveryReferences?.trim() || null
        : null

    const {
      order: created,
      deductedItems,
      items: createdItems,
      couponExhausted,
    } = await runOrderTxWithFolioRetry(() =>
      prisma.$transaction(async (tx) => {
      // 1. Recalcular precios y disponibilidad desde la base de datos.
      //    Nunca confiamos en precios ni totales enviados por el navegador.
      const productIds = Array.from(
        new Set(
          parsed.data.items
            .map((item) => item.productId)
            .filter((id): id is string => Boolean(id))
        )
      )

      const dbProducts = productIds.length
        ? await tx.product.findMany({
            where: {
              id: { in: productIds },
              storeId: store.id,
              isInternalSupply: false,
            },
            select: {
              id: true,
              name: true,
              retailPrice: true,
              wholesalePrice: true,
              variants: true,
              isActive: true,
              trackStock: true,
              addons: {
                where: { isAvailable: true },
                orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                select: {
                  id: true,
                  name: true,
                  price: true,
                  isAvailable: true,
                  sortOrder: true,
                },
              },
            },
          })
        : []

      const quoted = prepareOrderPricing({
        items: parsed.data.items,
        products: toPricingProducts(dbProducts),
        store: buildStorePricingConfig(store),
      })

      if (!quoted.success) {
        throw new Error(quoted.error)
      }

      // 1.5 Revalidar cupón dentro de la transacción y recalcular total final.
      const normalizedCouponCode =
        parsed.data.couponCode?.trim().toUpperCase() || null
      let couponCode: string | null = null
      let couponExhausted = false
      let discountAmount = 0
      let finalTotal = quoted.pricing.totalAmount

      if (normalizedCouponCode) {
        const coupon = await tx.coupon.findFirst({
          where: { storeId: store.id, code: normalizedCouponCode },
        })

        if (!coupon) {
          throw new Error('Cupón no encontrado.')
        }

        const couponValidation = validateAndCalculateCoupon(
          coupon,
          quoted.pricing.totalAmount,
          new Date()
        )
        if (!couponValidation.valid) {
          throw new Error(couponValidation.error)
        }

        const incrementResult = await tx.coupon.updateMany({
          where: {
            id: coupon.id,
            storeId: store.id,
            active: true,
            ...(coupon.maxUses != null
              ? { usedCount: { lt: coupon.maxUses } }
              : {}),
          },
          data: { usedCount: { increment: 1 } },
        })

        if (incrementResult.count === 0) {
          throw new Error('Este cupón ya alcanzó su límite de usos.')
        }

        couponCode = normalizedCouponCode
        couponExhausted =
          coupon.maxUses != null && coupon.usedCount + 1 >= coupon.maxUses
        discountAmount = couponValidation.discountAmount
        finalTotal = couponValidation.finalTotal
      }

      // El cupón se aplicó solo sobre productos; el envío y el canje de
      // lealtad se resuelven abajo con el cliente ya identificado.
      const productsSubtotal = finalTotal
      const couponDiscountAmount = discountAmount

      // 2. Calcular folio consecutivo de la tienda
      const lastOrder = await tx.order.findFirst({
        where: { storeId: store.id },
        orderBy: { folio: 'desc' },
        select: { folio: true },
      })
      const nextFolio = (lastOrder?.folio ?? 0) + 1

      // 3. Buscar o crear cliente en el directorio de la tienda.
      //    El teléfono se normaliza a 10 dígitos; sin teléfono válido no se
      //    crea cliente para respetar la unicidad (storeId, phone).
      const normalizedName = parsed.data.customerName.trim()
      const rawPhone = parsed.data.customerPhone?.trim() || ''
      const normalizedPhone = rawPhone ? normalizePhone(rawPhone) : ''
      const hasValidPhone = isValidPhone(normalizedPhone)
      const customerPhoneStored = hasValidPhone
        ? normalizedPhone
        : rawPhone || null

      let customer = null

      if (parsed.data.customerId) {
        const candidate = await tx.customer.findFirst({
          where: { id: parsed.data.customerId, storeId: store.id },
        })
        if (
          candidate &&
          (!hasValidPhone || candidate.phone === normalizedPhone)
        ) {
          customer = candidate
        }
      }

      if (!customer && hasValidPhone) {
        customer = await tx.customer.findUnique({
          where: {
            storeId_phone: {
              storeId: store.id,
              phone: normalizedPhone,
            },
          },
        })
      }

      if (!customer && hasValidPhone && store.loyaltyEnabled) {
        const savedAddress =
          requestedFulfillment === 'DELIVERY' && deliveryStreet
            ? `${deliveryStreet}${deliveryCity ? `, ${deliveryCity}` : ''}`
            : null
        customer = await tx.customer.create({
          data: {
            storeId: store.id,
            name: normalizedName,
            phone: normalizedPhone,
            deliveryAddress: store.hasDelivery ? savedAddress : null,
            deliveryReferences:
              store.hasDelivery && requestedFulfillment === 'DELIVERY'
                ? deliveryReferences
                : null,
          },
        })
      }

      if (parsed.data.redeemReward && !store.loyaltyEnabled) {
        throw new Error(
          'El programa de lealtad no está activo en esta tienda.'
        )
      }
      if (parsed.data.redeemReward && !customer) {
        throw new Error(
          'Ingresa el teléfono de tu tarjeta de lealtad para canjear tu recompensa.'
        )
      }

      const redeemRequested = Boolean(parsed.data.redeemReward && customer)
      const expectedRewardDiscount = redeemRequested
        ? Math.min(
            productsSubtotal,
            Math.max(0, Number(store.loyaltyRewardDiscount) || 0)
          )
        : 0
      finalTotal = roundMoney(
        Math.max(0, productsSubtotal - expectedRewardDiscount) +
          deliveryFeeAmount
      )
      let combinedDiscountAmount = roundMoney(
        couponDiscountAmount + expectedRewardDiscount
      )
      const baseNotes = parsed.data.notes ?? null
      let finalNotes = baseNotes

      const orderSelect = {
        id: true,
        folio: true,
        customerName: true,
        totalAmount: true,
        couponCode: true,
        discountAmount: true,
        fulfillmentType: true,
        deliveryFee: true,
        notes: true,
      } as const

      // 4. Crear la orden con el estado que dicta el giro de la tienda.
      let order = await tx.order.create({
        data: {
          folio: nextFolio,
          storeId: store.id,
          customerId: customer?.id ?? null,
          customerName: normalizedName,
          customerPhone: customerPhoneStored,
          status: initialStatus,
          source: 'CATALOG',
          // Los pedidos web nacen sin turno de caja; al marcarse pagados se
          // vinculan al turno abierto si existe.
          cashShiftId: null,
          isWholesale: quoted.pricing.isWholesale,
          totalAmount: finalTotal,
          couponCode,
          discountAmount: combinedDiscountAmount,
          fulfillmentType: requestedFulfillment,
          deliveryRecipient,
          deliveryPhone,
          deliveryStreet,
          deliveryCity,
          deliveryReferences,
          deliveryFee: deliveryFeeAmount,
          notes: baseNotes,
          items: {
            create: toOrderItemsCreate(quoted.items),
          },
        },
        select: orderSelect,
      })

      // 4.5 Canjear recompensa de lealtad dentro de la misma transacción.
      if (redeemRequested && customer) {
        const redemption = await redeemLoyaltyRewardInTx(tx, {
          storeId: store.id,
          customerId: customer.id,
          orderId: order.id,
          orderSubtotal: productsSubtotal,
          loyaltyEnabled: store.loyaltyEnabled,
          loyaltyType: store.loyaltyType,
          loyaltyTarget: store.loyaltyTarget,
          loyaltyRewardDiscount: store.loyaltyRewardDiscount,
          loyaltyRewardDescription: store.loyaltyRewardDescription,
        })

        finalTotal = roundMoney(
          Math.max(0, productsSubtotal - redemption.discountAmount) +
            deliveryFeeAmount
        )
        combinedDiscountAmount = roundMoney(
          couponDiscountAmount + redemption.discountAmount
        )
        finalNotes =
          [baseNotes, redemption.ledgerNote].filter(Boolean).join(' | ') || null

        order = await tx.order.update({
          where: { id: order.id },
          data: {
            totalAmount: finalTotal,
            discountAmount: combinedDiscountAmount,
            notes: finalNotes,
          },
          select: orderSelect,
        })
      }

      // 5. En alimentos la comanda entra directo a cocina: reservamos los
      //    insumos desde este momento para no sobrevender.
      let deductedItems: StockDeductionItem[] = []
      if (reservesStockOnCreate(store, 'CATALOG') && store.trackStock) {
        deductedItems = await applyStockDeltaInTx(
          tx,
          quoted.items.map((item) => ({
            productId: item.productId,
            color: item.color,
            size: item.size,
            quantity: item.quantity,
          })),
          'DECREMENT'
        )
      }

      return { order, deductedItems, items: quoted.items, couponExhausted }
    })
    )

    if (deductedItems.length > 0 || couponExhausted) {
      invalidateStoreCatalogCaches(store.id, store.slug, ['/ventas'])
    } else {
      revalidatePath('/pedidos')
      revalidatePath('/ventas')
      revalidatePath('/dashboard')
      revalidatePath(`/${store.slug}`)
    }

    // Notificación push a los dispositivos del negocio. Se ejecuta después de
    // responder al cliente y con su propio try/catch: un fallo de push nunca
    // interrumpe ni retrasa el registro del pedido.
    after(async () => {
      try {
        await sendPushToStore(store.id, {
          type: 'NEW_ORDER',
          title: getNewOrderNotificationTitle(
            store,
            created.folio,
            created.fulfillmentType
          ),
          body: formatOrderNotificationBody({
            customerName: created.customerName,
            totalAmount: Number(created.totalAmount),
            items: createdItems,
            hasNotes: Boolean(created.notes?.trim()),
          }),
          url: '/pedidos',
          tag: `order-${created.id}`,
        })
      } catch {
        // Silencioso a propósito: las notificaciones son best-effort.
      }

      if (deductedItems.length > 0) {
        try {
          await notifyLowStockIfNeeded(store.id, deductedItems)
        } catch {
          // Silencioso a propósito: las notificaciones son best-effort.
        }
      }
    })

    return {
      orderId: created.id,
      folio: created.folio,
      totalAmount: Number(created.totalAmount),
      couponCode: created.couponCode,
      discountAmount: created.discountAmount,
      fulfillmentType: created.fulfillmentType,
      deliveryFee: created.deliveryFee,
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el pedido.',
    }
  }
}

/**
 * Registra una venta/comanda directamente desde el mostrador (/vender).
 *
 * - Alimentos: nace en PREPARING ("Por preparar") y descuenta stock de una vez.
 * - Retail: nace en COMPLETED ("Venta realizada") y descuenta stock de una vez.
 *
 * Devuelve los datos completos para imprimir la nota de remisión.
 */
export async function createManualOrderAction(
  input: CreateManualOrderInput
): Promise<CreateManualOrderResult> {
  try {
    const store = await getAuthorizedStore()

    const parsed = CreateManualOrderSchema.safeParse(input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0].message }
    }

    const initialStatus = getInitialOrderStatus(store, 'POS')
    const baseNotes = parsed.data.notes?.trim() || null
    const paymentMethod = parsed.data.paymentMethod ?? 'CASH'

    const result = await runOrderTxWithFolioRetry(() =>
      prisma.$transaction(async (tx) => {
      // Toda venta/comanda de mostrador requiere un turno de caja abierto.
      const openCashShift = await tx.cashShift.findFirst({
        where: { storeId: store.id, status: 'OPEN' },
        orderBy: { openedAt: 'desc' },
        select: { id: true },
      })
      if (!openCashShift) {
        throw new Error(OPEN_SHIFT_REQUIRED_ERROR)
      }

      // 1. Leer productos reales de la tienda y recalcular con la lógica pura.
      const productIds = Array.from(
        new Set(parsed.data.items.map((item) => item.productId))
      )

      const dbProducts = await tx.product.findMany({
        where: {
          id: { in: productIds },
          storeId: store.id,
          isActive: true,
          isInternalSupply: false,
        },
        select: {
          id: true,
          name: true,
          retailPrice: true,
          wholesalePrice: true,
          variants: true,
          isActive: true,
          trackStock: true,
          addons: {
            where: { isAvailable: true },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            select: {
              id: true,
              name: true,
              price: true,
              isAvailable: true,
              sortOrder: true,
            },
          },
        },
      })

      const quoted = prepareOrderPricing({
        items: parsed.data.items,
        products: toPricingProducts(dbProducts),
        store: buildStorePricingConfig(store),
      })

      if (!quoted.success) {
        throw new Error(quoted.error)
      }

      // 1.5 Resolver cliente de lealtad y posible canje dentro de la venta.
      let customer: { id: string; name: string; phone: string } | null = null
      if (parsed.data.customerId) {
        customer = await tx.customer.findFirst({
          where: { id: parsed.data.customerId, storeId: store.id },
          select: { id: true, name: true, phone: true },
        })
        if (!customer) {
          throw new Error('Cliente no encontrado.')
        }
      }

      if (parsed.data.redeemReward && !customer) {
        throw new Error('Selecciona un cliente para canjear la recompensa.')
      }
      if (parsed.data.redeemReward && !store.loyaltyEnabled) {
        throw new Error(
          'El programa de lealtad no está activo en esta tienda.'
        )
      }

      const redeemRequested = Boolean(parsed.data.redeemReward && customer)
      const customerName = customer
        ? customer.name
        : parsed.data.customerName?.trim() || 'Venta en mostrador'
      const customerPhone = customer?.phone ?? null
      const baseTotal = roundMoney(quoted.pricing.totalAmount)
      let rewardDiscount = redeemRequested
        ? roundMoney(
            Math.min(
              baseTotal,
              Math.max(0, Number(store.loyaltyRewardDiscount) || 0)
            )
          )
        : 0
      let finalTotalAmount = roundMoney(Math.max(0, baseTotal - rewardDiscount))

      // 2. Folio consecutivo por tienda.
      const lastOrder = await tx.order.findFirst({
        where: { storeId: store.id },
        orderBy: { folio: 'desc' },
        select: { folio: true },
      })
      const nextFolio = (lastOrder?.folio ?? 0) + 1
      const now = new Date()

      // 3. Crear orden vinculada al cliente seleccionado (si existe).
      const created = await tx.order.create({
        data: {
          folio: nextFolio,
          storeId: store.id,
          customerId: customer?.id ?? null,
          customerName,
          customerPhone,
          status: initialStatus,
          source: 'POS',
          cashShiftId: openCashShift.id,
          paymentMethod,
          isWholesale: quoted.pricing.isWholesale,
          totalAmount: finalTotalAmount,
          discountAmount: rewardDiscount,
          notes: baseNotes,
          // En alimentos la venta aún no se considera realizada hasta que
          // cocina/barra marca la comanda como terminada.
          confirmedAt: initialStatus === 'COMPLETED' ? now : null,
          items: {
            create: toOrderItemsCreate(quoted.items),
          },
        },
        select: {
          id: true,
          folio: true,
          createdAt: true,
        },
      })

      // 4. Canje de recompensa y acumulación de lealtad en la misma transacción.
      let finalNotes = baseNotes
      if (redeemRequested && customer) {
        const redemption = await redeemLoyaltyRewardInTx(tx, {
          storeId: store.id,
          customerId: customer.id,
          orderId: created.id,
          orderSubtotal: baseTotal,
          loyaltyEnabled: store.loyaltyEnabled,
          loyaltyType: store.loyaltyType,
          loyaltyTarget: store.loyaltyTarget,
          loyaltyRewardDiscount: store.loyaltyRewardDiscount,
          loyaltyRewardDescription: store.loyaltyRewardDescription,
        })

        rewardDiscount = redemption.discountAmount
        finalTotalAmount = roundMoney(Math.max(0, baseTotal - rewardDiscount))
        finalNotes =
          [baseNotes, redemption.ledgerNote].filter(Boolean).join(' | ') || null

        await tx.order.update({
          where: { id: created.id },
          data: {
            notes: finalNotes,
            discountAmount: rewardDiscount,
            totalAmount: finalTotalAmount,
          },
        })
      }

      let storedCashReceived: number | null = null
      let storedChangeGiven: number | null = null
      if (paymentMethod === 'CASH') {
        const cashResult = validateCashTender(
          finalTotalAmount,
          parsed.data.cashReceived
        )
        if (!cashResult.success) {
          throw new Error(cashResult.error)
        }
        storedCashReceived = cashResult.cashReceived
        storedChangeGiven = cashResult.changeGiven
        await tx.order.update({
          where: { id: created.id },
          data: {
            cashReceived: storedCashReceived,
            changeGiven: storedChangeGiven,
          },
        })
      }

      if (customer && initialStatus === 'COMPLETED') {
        await awardLoyaltyInTx(tx, {
          storeId: store.id,
          customerId: customer.id,
          orderId: created.id,
          orderFolio: created.folio,
          orderTotal: finalTotalAmount,
          loyaltyEnabled: store.loyaltyEnabled,
          loyaltyType: store.loyaltyType,
        })
      }

      // 5. Descontar existencias de las variantes si la tienda las controla.
      let deductedItems: StockDeductionItem[] = []
      if (store.trackStock) {
        deductedItems = await applyStockDeltaInTx(
          tx,
          quoted.items.map((item) => ({
            productId: item.productId,
            color: item.color,
            size: item.size,
            quantity: item.quantity,
          })),
          'DECREMENT'
        )
      }

      return {
        created,
        now,
        pricing: quoted.pricing,
        deductedItems,
        customerName,
        customerPhone,
        finalTotalAmount,
        rewardDiscount,
        finalNotes,
        storedCashReceived,
        storedChangeGiven,
      }
    })
    )

    if (result.deductedItems.length > 0) {
      invalidateStoreCatalogCaches(store.id, store.slug, ['/ventas', '/caja'])
    } else {
      revalidatePath('/pedidos')
      revalidatePath('/ventas')
      revalidatePath('/dashboard')
      revalidatePath('/caja')
      revalidatePath('/inventario')
      revalidatePath(`/${store.slug}`)
    }

    const itemCount = result.pricing.items.reduce(
      (sum, item) => sum + item.quantity,
      0
    )
    const formattedTotal = result.finalTotalAmount.toLocaleString('es-MX', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
    void sendPushToStore(store.id, {
      type: 'NEW_ORDER',
      title: 'Nueva comanda · Mostrador',
      body: `#${result.created.folio} · ${itemCount} prod. · $${formattedTotal}`,
      url: '/pedidos',
      tag: `order-${result.created.id}`,
    }).catch(() => {
      // Las notificaciones son best-effort y nunca bloquean la venta.
    })

    if (result.deductedItems.length > 0) {
      after(async () => {
        try {
          await notifyLowStockIfNeeded(store.id, result.deductedItems)
        } catch {
          // Silencioso a propósito: las notificaciones son best-effort.
        }
      })
    }

    return {
      success: true,
      order: {
        id: result.created.id,
        folio: result.created.folio,
        customerName: result.customerName,
        customerPhone: result.customerPhone,
        // En el POS el estado inicial solo puede ser PREPARING o COMPLETED.
        status: initialStatus === 'COMPLETED' ? 'COMPLETED' : 'PREPARING',
        source: 'POS',
        isWholesale: result.pricing.isWholesale,
        totalAmount: result.finalTotalAmount,
        discountAmount: result.rewardDiscount,
        notes: result.finalNotes,
        confirmedAt:
          initialStatus === 'COMPLETED' ? result.now.toISOString() : null,
        createdAt: result.created.createdAt.toISOString(),
        paymentMethod,
        cashReceived: result.storedCashReceived,
        changeGiven: result.storedChangeGiven,
        items: result.pricing.items.map((item) => ({
          productName: item.productName,
          color: item.color,
          size: item.size,
          quantity: item.quantity,
          unitPrice: roundMoney(item.appliedUnitPrice + item.addonsUnitTotal),
          selectedAddons: item.selectedAddons,
          addonsTotal: item.addonsTotal,
        })),
      },
    }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la venta en mostrador.',
    }
  }
}

/**
 * Permite al dueño editar cantidades, agregar/quitar productos y ajustar el monto total.
 */
export async function updateOrderDetailsAction(input: UpdateOrderDetailsInput) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }

    assertStorePermission(user, 'orders')
    const { store } = await assertStoreOperational(user.store.id)

    const parsed = UpdateOrderDetailsSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const existing = await prisma.order.findFirst({
      where: { id: parsed.data.orderId, storeId: store.id },
      select: { id: true, status: true },
    })

    if (!existing) {
      return { error: 'Pedido no encontrado.' }
    }

    if (existing.status !== 'PENDING') {
      return { error: 'Solo se pueden editar pedidos que están por confirmar.' }
    }

    await prisma.$transaction(async (tx) => {
      await tx.orderItem.deleteMany({
        where: { orderId: existing.id },
      })

      await tx.order.update({
        where: { id: existing.id },
        data: {
          customerName: parsed.data.customerName,
          customerPhone: parsed.data.customerPhone ?? null,
          totalAmount: parsed.data.totalAmount,
          notes: parsed.data.notes ?? null,
          items: {
            create: parsed.data.items.map((item) => {
              const selectedAddons = parseSelectedAddonsSnapshot(
                item.selectedAddons
              )
              const addonsTotal = roundMoney(
                getAddonsUnitTotal(selectedAddons) * item.quantity
              )
              return {
                productId: item.productId || null,
                productName: item.productName,
                color: item.color,
                size: item.size,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                selectedAddons:
                  selectedAddons as unknown as Prisma.InputJsonValue,
                addonsTotal,
              }
            }),
          },
        },
      })
    })

    revalidatePath('/pedidos')
    revalidatePath('/ventas')
    revalidatePath('/dashboard')
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el pedido.',
    }
  }
}

type CashTenderPayload = {
  cashReceived?: number | null
  changeGiven?: number | null
}

type FinalizeOrderResult =
  | {
      success: true
      completedAt: string
      cashReceived: number | null
      changeGiven: number | null
    }
  | { error: string }

/**
 * Cierre común de una orden. Solo contabiliza la venta y suma al historial del
 * cliente cuando la orden llega a COMPLETED; el stock se descuenta una sola vez:
 * - PENDING (retail catálogo): se descuenta al confirmar la venta.
 * - PREPARING (alimentos): ya quedó reservado al crear la comanda.
 */
async function finalizeOrder(
  orderId: string,
  allowedStatuses: Array<'PENDING' | 'PREPARING'>,
  paymentMethod: ManualOrderPaymentMethod,
  cashTender?: CashTenderPayload
): Promise<FinalizeOrderResult> {
  try {
    const store = await getAuthorizedStore('orders')

    const finalized = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, storeId: store.id },
        include: { items: true },
      })

      if (!order) {
        throw new Error('Pedido no encontrado.')
      }

      if (order.status === 'COMPLETED') {
        // Idempotente: un doble toque no vuelve a sumar ingresos ni stock.
        return {
          completedAt: order.confirmedAt ?? new Date(),
          cashReceived: order.cashReceived != null ? Number(order.cashReceived) : null,
          changeGiven: order.changeGiven != null ? Number(order.changeGiven) : null,
        }
      }

      if (order.status === 'CANCELLED') {
        throw new Error('Este pedido fue cancelado y no puede cerrarse.')
      }

      if (
        !allowedStatuses.includes(
          order.status as 'PENDING' | 'PREPARING'
        )
      ) {
        throw new Error('El pedido no está en un estado que pueda cerrarse.')
      }

      const now = new Date()

      const openCashShift = await tx.cashShift.findFirst({
        where: { storeId: store.id, status: 'OPEN' },
        orderBy: { openedAt: 'desc' },
        select: { id: true },
      })

      // Las ventas/comandas POS solo pueden cerrarse con una caja abierta.
      // Los pedidos web sí pueden cerrarse sin turno; si hay uno abierto se
      // vinculan a él para que el cobro impacte el arqueo correcto.
      if (order.source === 'POS' && !openCashShift) {
        throw new Error(OPEN_SHIFT_REQUIRED_ERROR)
      }

      const hasRecordedPayment =
        order.cashReceived != null || order.source === 'POS'
      const resolvedPaymentMethod: ManualOrderPaymentMethod =
        hasRecordedPayment && order.paymentMethod
          ? order.paymentMethod
          : paymentMethod

      let storedCashReceived: number | null = null
      let storedChangeGiven: number | null = null

      if (order.cashReceived != null) {
        // El pedido ya fue cobrado (p. ej. en el POS): conservamos el efectivo
        // recibido y el cambio sin pedirlos o sobrescribirlos de nuevo.
        storedCashReceived = Number(order.cashReceived)
        storedChangeGiven =
          order.changeGiven != null
            ? Number(order.changeGiven)
            : roundMoney(
                Math.max(
                  0,
                  storedCashReceived - Number(order.totalAmount)
                )
              )
      } else if (resolvedPaymentMethod === 'CASH') {
        const cashResult = validateCashTender(
          Number(order.totalAmount),
          cashTender?.cashReceived
        )
        if (!cashResult.success) {
          throw new Error(cashResult.error)
        }
        storedCashReceived = cashResult.cashReceived
        storedChangeGiven = cashResult.changeGiven
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'COMPLETED',
          confirmedAt: now,
          paymentMethod: resolvedPaymentMethod,
          cashReceived: storedCashReceived,
          changeGiven: storedChangeGiven,
          cashShiftId: openCashShift?.id ?? null,
        },
      })

      if (order.customerId) {
        await awardLoyaltyInTx(tx, {
          storeId: store.id,
          customerId: order.customerId,
          orderId: order.id,
          orderFolio: order.folio,
          orderTotal: Number(order.totalAmount),
          loyaltyEnabled: store.loyaltyEnabled,
          loyaltyType: store.loyaltyType,
        })
      }

      // Las comandas PREPARING ya reservaron inventario al registrarse.
      const stockDecremented = order.status === 'PENDING' && store.trackStock
      if (stockDecremented) {
        await applyStockDeltaInTx(
          tx,
          order.items.map((i) => ({
            productId: i.productId,
            color: i.color,
            size: i.size,
            quantity: i.quantity,
          })),
          'DECREMENT'
        )
      }

      return {
        completedAt: now,
        cashReceived: storedCashReceived,
        changeGiven: storedChangeGiven,
        stockDecremented,
      }
    })

    if (finalized.stockDecremented) {
      invalidateStoreCatalogCaches(store.id, store.slug, ['/ventas', '/caja'])
    } else {
      revalidatePath('/pedidos')
      revalidatePath('/ventas')
      revalidatePath('/dashboard')
      revalidatePath('/caja')
      revalidatePath('/inventario')
      revalidatePath(`/${store.slug}`)
    }
    return {
      success: true,
      completedAt: finalized.completedAt.toISOString(),
      cashReceived: finalized.cashReceived,
      changeGiven: finalized.changeGiven,
    }
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : 'Error al cerrar la venta.',
    }
  }
}

/**
 * Confirma una orden PENDING (flujo retail del catálogo) como venta realizada.
 * También acepta PREPARING para no romper integraciones previas.
 */
export async function confirmOrderAction(
  orderId: string,
  paymentMethod: ManualOrderPaymentMethod = 'CASH',
  cashTender?: CashTenderPayload
) {
  const parsedMethod = ManualOrderPaymentMethodSchema.safeParse(paymentMethod)
  if (!parsedMethod.success) {
    return { error: 'Método de pago inválido.' }
  }
  return finalizeOrder(
    orderId,
    ['PENDING', 'PREPARING'],
    parsedMethod.data,
    cashTender
  )
}

/**
 * Pasa una comanda de PREPARING ("Por preparar") a COMPLETED ("Venta
 * realizada"), registrando la fecha/hora de finalización en `confirmedAt`.
 */
export async function completeOrderAction(
  orderId: string,
  paymentMethod: ManualOrderPaymentMethod = 'CASH',
  cashTender?: CashTenderPayload
) {
  const parsedMethod = ManualOrderPaymentMethodSchema.safeParse(paymentMethod)
  if (!parsedMethod.success) {
    return { error: 'Método de pago inválido.' }
  }
  return finalizeOrder(
    orderId,
    ['PREPARING', 'PENDING'],
    parsedMethod.data,
    cashTender
  )
}

/**
 * Cancela un pedido. Si ya estaba COMPLETED o PREPARING y trackStock está
 * activo, devuelve las piezas reservadas o vendidas.
 */
export async function cancelOrderAction(orderId: string) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }

    assertStorePermission(user, 'orders')
    const { store } = await assertStoreOperational(user.store.id)

    const stockRestored = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, storeId: store.id },
        include: { items: true },
      })

      if (!order || order.status === 'CANCELLED') return

      const wasCompleted = order.status === 'COMPLETED'
      const wasPreparing = order.status === 'PREPARING'

      await tx.order.update({
        where: { id: order.id },
        data: { status: 'CANCELLED' },
      })

      // Solo las ventas realizadas ya impactaron el historial del cliente.
      if (wasCompleted && order.customerId) {
        await tx.customer.update({
          where: { id: order.customerId },
          data: {
            ordersCount: { decrement: 1 },
            totalSpent: { decrement: Number(order.totalAmount) },
          },
        })

        await reverseLoyaltyForCancelledOrderInTx(tx, {
          storeId: store.id,
          customerId: order.customerId,
          orderId: order.id,
          loyaltyType: store.loyaltyType,
        })
      }

      // Las ventas cerradas y las comandas en preparación ya descontaron
      // inventario (al confirmarse o al crearse, respectivamente).
      const shouldRestoreStock =
        (wasCompleted || wasPreparing) && store.trackStock
      if (shouldRestoreStock) {
        await applyStockDeltaInTx(
          tx,
          order.items.map((i) => ({
            productId: i.productId,
            color: i.color,
            size: i.size,
            quantity: i.quantity,
          })),
          'INCREMENT'
        )
      }

      return shouldRestoreStock
    })

    if (stockRestored) {
      invalidateStoreCatalogCaches(store.id, store.slug, ['/ventas'])
    } else {
      revalidatePath('/pedidos')
      revalidatePath('/ventas')
      revalidatePath('/dashboard')
      revalidatePath('/inventario')
      revalidatePath(`/${store.slug}`)
    }
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : 'No se pudo cancelar el pedido.',
    }
  }
}