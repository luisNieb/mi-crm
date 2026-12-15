import type { Prisma } from '@/src/generated/prisma'
import {
  calculateEarnedUnits,
  loyaltyUnitLabel,
} from './loyalty.progress'
import type {
  CustomerLoyaltySnapshot,
  CustomerSnapshot,
  LoyaltyType,
} from './loyalty.types'
import { formatPhone } from './loyalty.phone'

export const customerSnapshotSelect = {
  id: true,
  name: true,
  phone: true,
  deliveryAddress: true,
  deliveryReferences: true,
  stampsCount: true,
  pointsBalance: true,
  totalSpent: true,
  ordersCount: true,
  lastVisitAt: true,
  createdAt: true,
} as const

export function normalizeLoyaltyType(value: string): LoyaltyType {
  return value === 'POINTS' ? 'POINTS' : 'STAMPS'
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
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

export function augmentCustomerSnapshotWithLoyalty(
  customer: CustomerSnapshot,
  store: {
    loyaltyEnabled: boolean
    loyaltyType: string
    loyaltyTarget: number
    loyaltyRewardDescription: string | null
    loyaltyRewardDiscount: number
  }
): CustomerLoyaltySnapshot {
  const loyaltyType = normalizeLoyaltyType(store.loyaltyType)
  const loyaltyTarget = Math.max(1, Math.floor(store.loyaltyTarget || 1))
  const balance =
    loyaltyType === 'STAMPS' ? customer.stampsCount : customer.pointsBalance

  return {
    ...customer,
    canRedeem: store.loyaltyEnabled && balance >= loyaltyTarget,
    loyaltyType,
    loyaltyTarget,
    loyaltyRewardDescription: store.loyaltyRewardDescription,
    loyaltyRewardDiscount: store.loyaltyRewardDiscount,
  }
}

export interface AwardLoyaltyInput {
  storeId: string
  customerId?: string | null
  orderId: string
  orderFolio: number
  orderTotal: number
  loyaltyEnabled: boolean
  loyaltyType: string
  notes?: string | null
}

export interface AwardLoyaltyResult {
  awarded: boolean
  alreadyAwarded: boolean
  delta: number
}

/**
 * Acumula lealtad y actualiza el historial del cliente dentro de la misma
 * transacción de la orden. Es idempotente por `orderId` para evitar duplicados.
 * Aunque el programa esté apagado, actualiza totalSpent/ordersCount/lastVisitAt.
 */
export async function awardLoyaltyInTx(
  tx: Prisma.TransactionClient,
  input: AwardLoyaltyInput
): Promise<AwardLoyaltyResult> {
  if (!input.customerId) {
    return { awarded: false, alreadyAwarded: false, delta: 0 }
  }

  const existingEarn = await tx.loyaltyTransaction.findFirst({
    where: {
      storeId: input.storeId,
      orderId: input.orderId,
      type: 'EARN',
    },
    select: { id: true },
  })

  if (existingEarn) {
    return { awarded: false, alreadyAwarded: true, delta: 0 }
  }

  const customer = await tx.customer.findFirst({
    where: { id: input.customerId, storeId: input.storeId },
    select: { id: true },
  })

  if (!customer) {
    return { awarded: false, alreadyAwarded: false, delta: 0 }
  }

  const safeTotal =
    Number.isFinite(input.orderTotal) && input.orderTotal > 0
      ? input.orderTotal
      : 0
  const loyaltyType = normalizeLoyaltyType(input.loyaltyType)
  const delta = input.loyaltyEnabled
    ? calculateEarnedUnits(loyaltyType, safeTotal)
    : 0

  const updateData: Prisma.CustomerUpdateInput = {
    totalSpent: { increment: safeTotal },
    ordersCount: { increment: 1 },
    lastVisitAt: new Date(),
  }

  if (input.loyaltyEnabled && delta > 0) {
    if (loyaltyType === 'STAMPS') {
      updateData.stampsCount = { increment: delta }
    } else {
      updateData.pointsBalance = { increment: delta }
    }
  }

  await tx.customer.update({
    where: { id: customer.id },
    data: updateData,
  })

  if (!input.loyaltyEnabled || delta <= 0) {
    return { awarded: false, alreadyAwarded: false, delta: 0 }
  }

  await tx.loyaltyTransaction.create({
    data: {
      storeId: input.storeId,
      customerId: customer.id,
      orderId: input.orderId,
      type: 'EARN',
      delta,
      notes: input.notes?.trim() || `Compra #${input.orderFolio}`,
    },
  })

  return { awarded: true, alreadyAwarded: false, delta }
}

export interface RedeemLoyaltyInput {
  storeId: string
  customerId: string
  orderId?: string | null
  /** Monto de productos sobre el que se aplica el descuento (sin propina). */
  orderSubtotal: number
  loyaltyEnabled: boolean
  loyaltyType: string
  loyaltyTarget: number
  loyaltyRewardDiscount: number
  loyaltyRewardDescription?: string | null
}

export interface RedeemLoyaltyResult {
  target: number
  discountAmount: number
  rewardDescription: string
  ledgerNote: string
}

/**
 * Valida y canjea una recompensa de lealtad dentro de una transacción.
 * Lanza Error con mensaje claro si no hay saldo/recompensa disponible.
 */
export async function redeemLoyaltyRewardInTx(
  tx: Prisma.TransactionClient,
  input: RedeemLoyaltyInput
): Promise<RedeemLoyaltyResult> {
  if (!input.loyaltyEnabled) {
    throw new Error('El programa de lealtad no está activo en esta tienda.')
  }

  const loyaltyType = normalizeLoyaltyType(input.loyaltyType)
  const target = Math.max(1, Math.floor(input.loyaltyTarget || 1))

  const customer = await tx.customer.findFirst({
    where: { id: input.customerId, storeId: input.storeId },
    select: { id: true, stampsCount: true, pointsBalance: true },
  })

  if (!customer) {
    throw new Error('Cliente no encontrado.')
  }

  const balance =
    loyaltyType === 'STAMPS' ? customer.stampsCount : customer.pointsBalance

  if (balance < target) {
    throw new Error(
      `El cliente no tiene recompensa disponible (${Math.max(0, balance)}/${target} ${loyaltyUnitLabel(
        loyaltyType,
        target
      )}).`
    )
  }

  const updated =
    loyaltyType === 'STAMPS'
      ? await tx.customer.updateMany({
          where: {
            id: customer.id,
            storeId: input.storeId,
            stampsCount: { gte: target },
          },
          data: { stampsCount: { decrement: target } },
        })
      : await tx.customer.updateMany({
          where: {
            id: customer.id,
            storeId: input.storeId,
            pointsBalance: { gte: target },
          },
          data: { pointsBalance: { decrement: target } },
        })

  if (updated.count === 0) {
    throw new Error('No se pudo canjear la recompensa de lealtad.')
  }

  const requestedDiscount = Math.max(
    0,
    Number.isFinite(input.loyaltyRewardDiscount)
      ? input.loyaltyRewardDiscount
      : 0
  )
  const subtotal = Number.isFinite(input.orderSubtotal)
    ? Math.max(0, input.orderSubtotal)
    : 0
  const discountAmount = roundMoney(Math.min(requestedDiscount, subtotal))

  const rewardDescription =
    input.loyaltyRewardDescription?.trim() ||
    (requestedDiscount > 0
      ? `$${requestedDiscount.toLocaleString('es-MX')} de descuento`
      : 'Recompensa de lealtad')

  const ledgerNote = [
    `Recompensa de lealtad canjeada: ${rewardDescription}`,
    `-${target} ${loyaltyUnitLabel(loyaltyType, target)}`,
    ...(discountAmount > 0
      ? [`Descuento -$${discountAmount.toLocaleString('es-MX')}`]
      : []),
  ].join(' · ')

  await tx.loyaltyTransaction.create({
    data: {
      storeId: input.storeId,
      customerId: customer.id,
      orderId: input.orderId ?? null,
      type: 'REDEEM',
      delta: -target,
      notes: ledgerNote,
    },
  })

  return {
    target,
    discountAmount,
    rewardDescription,
    ledgerNote,
  }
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
