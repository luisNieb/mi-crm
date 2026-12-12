'use server'

import { revalidatePath } from 'next/cache'

import {
  CreatePendingOrderSchema,
  UpdateOrderDetailsSchema,
  CreatePendingOrderInput,
  UpdateOrderDetailsInput,
  CreateManualOrderSchema,
  CreateManualOrderInput,
  CreateManualOrderResult,
} from './order.schema'
import {
  buildStorePricingConfig,
  prepareOrderPricing,
  type OrderPricingProduct,
} from './order-pricing'
import { assertStoreOperational } from '../subsbriptions/subscription'
import { prisma } from '@/src/lib/prisma'
import { getCurrentUser } from '@/src/lib/auth'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { applyStockDeltaInTx } from '../inventory/stock.service'

// Helper exclusivo de acciones de venta: dueño autenticado + tienda operativa.
async function getAuthorizedStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }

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
  }>
): OrderPricingProduct[] {
  return products.map((product) => ({
    id: product.id,
    name: product.name,
    retailPrice: Number(product.retailPrice),
    wholesalePrice: Number(product.wholesalePrice),
    variants: normalizeStoredVariants(product.variants),
    isActive: product.isActive,
  }))
}

/**
 * Acción pública invocada desde el carrito antes de abrir WhatsApp.
 * Crea el pedido en estado PENDING con folio consecutivo por tienda.
 */
export async function createPendingOrderAction(input: CreatePendingOrderInput) {
  try {
    const parsed = CreatePendingOrderSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const { store } = await assertStoreOperational(parsed.data.storeId)

    const created = await prisma.$transaction(async (tx) => {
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
            where: { id: { in: productIds }, storeId: store.id },
            select: {
              id: true,
              name: true,
              retailPrice: true,
              wholesalePrice: true,
              variants: true,
              isActive: true,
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

      // 2. Calcular folio consecutivo de la tienda
      const lastOrder = await tx.order.findFirst({
        where: { storeId: store.id },
        orderBy: { folio: 'desc' },
        select: { folio: true },
      })
      const nextFolio = (lastOrder?.folio ?? 0) + 1

      // 3. Buscar o crear cliente en el directorio de la tienda
      const normalizedName = parsed.data.customerName.trim()
      let customer = await tx.customer.findFirst({
        where: {
          storeId: store.id,
          name: { equals: normalizedName, mode: 'insensitive' },
        },
      })

      if (!customer) {
        customer = await tx.customer.create({
          data: {
            storeId: store.id,
            name: normalizedName,
            phone: parsed.data.customerPhone || null,
          },
        })
      }

      // 4. Crear pedido pendiente y sus partidas ya normalizadas
      return tx.order.create({
        data: {
          folio: nextFolio,
          storeId: store.id,
          customerId: customer.id,
          customerName: normalizedName,
          customerPhone: parsed.data.customerPhone || null,
          status: 'PENDING',
          isWholesale: quoted.pricing.isWholesale,
          totalAmount: quoted.pricing.totalAmount,
          notes: parsed.data.notes ?? null,
          items: {
            create: quoted.items,
          },
        },
        select: {
          id: true,
          folio: true,
        },
      })
    })

    revalidatePath('/ventas')
    revalidatePath('/dashboard')
    return { orderId: created.id, folio: created.folio }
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
 * Registra una venta cerrada directamente desde el mostrador (/vender).
 * Crea la orden como COMPLETED (el estado de "venta cerrada" del esquema),
 * descuenta stock y devuelve los datos completos para imprimir el comprobante.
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

    const customerName =
      parsed.data.customerName?.trim() || 'Venta en mostrador'
    const notes = parsed.data.notes?.trim() || null

    const result = await prisma.$transaction(async (tx) => {
      // 1. Leer productos reales de la tienda y recalcular con la lógica pura.
      const productIds = Array.from(
        new Set(parsed.data.items.map((item) => item.productId))
      )

      const dbProducts = await tx.product.findMany({
        where: { id: { in: productIds }, storeId: store.id, isActive: true },
        select: {
          id: true,
          name: true,
          retailPrice: true,
          wholesalePrice: true,
          variants: true,
          isActive: true,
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

      // 2. Folio consecutivo por tienda.
      const lastOrder = await tx.order.findFirst({
        where: { storeId: store.id },
        orderBy: { folio: 'desc' },
        select: { folio: true },
      })
      const nextFolio = (lastOrder?.folio ?? 0) + 1
      const now = new Date()

      // 3. Venta cerrada. No creamos cliente de directorio para no mezclar
      //    "Venta en mostrador" con los clientes reales del catálogo.
      const created = await tx.order.create({
        data: {
          folio: nextFolio,
          storeId: store.id,
          customerId: null,
          customerName,
          customerPhone: null,
          status: 'COMPLETED',
          isWholesale: quoted.pricing.isWholesale,
          totalAmount: quoted.pricing.totalAmount,
          notes,
          confirmedAt: now,
          items: {
            create: quoted.items,
          },
        },
        select: {
          id: true,
          folio: true,
          createdAt: true,
        },
      })

      // 4. Descontar existencias de las variantes si la tienda las controla.
      if (store.trackStock) {
        await applyStockDeltaInTx(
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

      return { created, now, pricing: quoted.pricing }
    })

    revalidatePath('/ventas')
    revalidatePath('/inventario')
    revalidatePath(`/${store.slug}`)

    return {
      success: true,
      order: {
        id: result.created.id,
        folio: result.created.folio,
        customerName,
        customerPhone: null,
        isWholesale: result.pricing.isWholesale,
        totalAmount: result.pricing.totalAmount,
        notes,
        confirmedAt: result.now.toISOString(),
        createdAt: result.created.createdAt.toISOString(),
        paymentMethod: parsed.data.paymentMethod ?? null,
        items: result.pricing.items.map((item) => ({
          productName: item.productName,
          color: item.color,
          size: item.size,
          quantity: item.quantity,
          unitPrice: item.appliedUnitPrice,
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
            create: parsed.data.items.map((item) => ({
              productId: item.productId || null,
              productName: item.productName,
              color: item.color,
              size: item.size,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
            })),
          },
        },
      })
    })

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

/**
 * Confirma una venta (COMPLETED), registra fecha de cierre, suma al historial del cliente
 * y descuenta existencias si store.trackStock está habilitado.
 */
export async function confirmOrderAction(orderId: string) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }

    const { store } = await assertStoreOperational(user.store.id)

    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, storeId: store.id },
        include: { items: true },
      })

      if (!order) {
        throw new Error('Pedido no encontrado.')
      }

      if (order.status === 'COMPLETED') {
        return
      }

      const now = new Date()

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'COMPLETED',
          confirmedAt: now,
        },
      })

      if (order.customerId) {
        await tx.customer.update({
          where: { id: order.customerId },
          data: {
            totalOrders: { increment: 1 },
            totalSpent: { increment: order.totalAmount },
            lastOrderAt: now,
          },
        })
      }

      if (store.trackStock) {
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
    })

    revalidatePath('/ventas')
    revalidatePath('/dashboard')
    revalidatePath('/inventario')
    revalidatePath(`/${store.slug}`)
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : 'Error al confirmar la venta.',
    }
  }
}

/**
 * Cancela un pedido. Si ya estaba COMPLETED y trackStock está activo, devuelve las piezas.
 */
export async function cancelOrderAction(orderId: string) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }

    const { store } = await assertStoreOperational(user.store.id)

    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id: orderId, storeId: store.id },
        include: { items: true },
      })

      if (!order || order.status === 'CANCELLED') return

      const wasCompleted = order.status === 'COMPLETED'

      await tx.order.update({
        where: { id: order.id },
        data: { status: 'CANCELLED' },
      })

      if (wasCompleted) {
        if (order.customerId) {
          await tx.customer.update({
            where: { id: order.customerId },
            data: {
              totalOrders: { decrement: 1 },
              totalSpent: { decrement: order.totalAmount },
            },
          })
        }

        if (store.trackStock) {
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
      }
    })

    revalidatePath('/ventas')
    revalidatePath('/dashboard')
    revalidatePath('/inventario')
    revalidatePath(`/${store.slug}`)
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : 'No se pudo cancelar el pedido.',
    }
  }
}