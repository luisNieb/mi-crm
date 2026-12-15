import type { Prisma } from '@/src/generated/prisma'
import { calculateEarnedUnits } from './loyalty.progress'
import type { CustomerSnapshot, LoyaltyType } from './loyalty.types'
import { formatPhone } from './loyalty.phone'

export function normalizeLoyaltyType(value: string): LoyaltyType {
  return value === 'POINTS' ? 'POINTS' : 'STAMPS'
}

interface CustomerSnapshotSource {
  id: string
  name: string
  phone: string
  deliveryAddress: string | null
  deliveryReferences: string | null
  stampsCount: number
  pointsBalance: number
  totalSpent: number
  ordersCount: number
  lastVisitAt: Date | null
  createdAt: Date
}

export function serializeCustomerSnapshot(
  customer: CustomerSnapshotSource
): CustomerSnapshot {
  return {
    id: customer.id,
    name: customer.name,
    phone: formatPhone(customer.phone),
    deliveryAddress: customer.deliveryAddress,
    deliveryReferences: customer.deliveryReferences,
    stampsCount: customer.stampsCount,
    pointsBalance: customer.pointsBalance,
    totalSpent: customer.totalSpent,
    ordersCount: customer.ordersCount,
    lastVisitAt: customer.lastVisitAt ? customer.lastVisitAt.toISOString() : null,
    createdAt: customer.createdAt.toISOString(),
  }
}

/**
 * Acredita sellos o puntos al cliente cuando una orden se marca como venta
 * realizada. Debe ejecutarse dentro de la misma transacción del cierre.
 */
export async function applyLoyaltyEarnInTx(
  tx: Prisma.TransactionClient,
  input: {
    storeId: string
    customerId: string
    orderId: string
    orderFolio: number
    totalAmount: number
    loyaltyEnabled: boolean
    loyaltyType: string
  }
): Promise<number> {
  if (!input.loyaltyEnabled) return 0

  const type = normalizeLoyaltyType(input.loyaltyType)
  const delta = calculateEarnedUnits(type, input.totalAmount)
  if (delta <= 0) return 0

  if (type === 'STAMPS') {
    await tx.customer.update({
      where: { id: input.customerId },
      data: { stampsCount: { increment: delta } },
    })
  } else {
    await tx.customer.update({
      where: { id: input.customerId },
      data: { pointsBalance: { increment: delta } },
    })
  }

  await tx.loyaltyTransaction.create({
    data: {
      storeId: input.storeId,
      customerId: input.customerId,
      orderId: input.orderId,
      type: 'EARN',
      delta,
      notes: `Compra #${input.orderFolio}`,
    },
  })

  return delta
}

/**
 * Revierte la lealtad acreditada por una orden cancelada previamente cerrada.
 */
export async function reverseLoyaltyForCancelledOrderInTx(
  tx: Prisma.TransactionClient,
  input: {
    storeId: string
    customerId: string
    orderId: string
    loyaltyType: string
  }
): Promise<void> {
  const earnTransactions = await tx.loyaltyTransaction.findMany({
    where: {
      storeId: input.storeId,
      customerId: input.customerId,
      orderId: input.orderId,
      type: 'EARN',
    },
    select: { delta: true },
  })

  const totalDelta = earnTransactions.reduce((sum, entry) => sum + entry.delta, 0)
  if (totalDelta <= 0) return

  const type = normalizeLoyaltyType(input.loyaltyType)
  const customer = await tx.customer.findUnique({
    where: { id: input.customerId },
    select: { stampsCount: true, pointsBalance: true },
  })
  if (!customer) return

  if (type === 'STAMPS') {
    await tx.customer.update({
      where: { id: input.customerId },
      data: {
        stampsCount: Math.max(0, customer.stampsCount - totalDelta),
      },
    })
  } else {
    await tx.customer.update({
      where: { id: input.customerId },
      data: {
        pointsBalance: Math.max(0, customer.pointsBalance - totalDelta),
      },
    })
  }

  await tx.loyaltyTransaction.create({
    data: {
      storeId: input.storeId,
      customerId: input.customerId,
      orderId: input.orderId,
      type: 'ADJUST',
      delta: -totalDelta,
      notes: 'Cancelación de pedido',
    },
  })
}
