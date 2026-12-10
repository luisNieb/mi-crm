'use server'

import { revalidatePath } from 'next/cache'

import {
  CreatePendingOrderSchema,
  UpdateOrderDetailsSchema,
  CreatePendingOrderInput,
  UpdateOrderDetailsInput,
} from './order.schema'
import { assertStoreOperational } from '../subsbriptions/subscription'
import { prisma } from '@/src/lib/prisma'
import { getCurrentUser } from '@/src/lib/auth'
import { applyStockDeltaInTx } from '../inventory/stock.service'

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
      // 1. Calcular folio consecutivo de la tienda
      const lastOrder = await tx.order.findFirst({
        where: { storeId: store.id },
        orderBy: { folio: 'desc' },
        select: { folio: true },
      })
      const nextFolio = (lastOrder?.folio ?? 0) + 1

      // 2. Buscar o crear cliente en el directorio de la tienda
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

      // 3. Crear pedido pendiente y sus partidas
      return tx.order.create({
        data: {
          folio: nextFolio,
          storeId: store.id,
          customerId: customer.id,
          customerName: normalizedName,
          customerPhone: parsed.data.customerPhone || null,
          status: 'PENDING',
          isWholesale: parsed.data.isWholesale,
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
        select: {
          id: true,
          folio: true,
        },
      })
    })

    revalidatePath('/ventas')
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