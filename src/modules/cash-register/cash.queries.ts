import { prisma } from '@/src/lib/prisma'
import { calculateShiftSummary } from './cash.calculations'
import type {
  CashMovementType,
  CashOrderForCalculation,
  CashShiftStatus,
  SerializedCashShift,
} from './cash.types'

interface RawShiftMovement {
  id: string
  type: CashMovementType
  amount: number
  reason: string
  createdAt: Date
}

interface RawCashShift {
  id: string
  status: CashShiftStatus
  openingAmount: number
  openedAt: Date
  closedAt: Date | null
  notes: string | null
  countedCash: number | null
  movements: RawShiftMovement[]
}

function serializeShift(
  storeId: string,
  shift: RawCashShift,
  orders: CashOrderForCalculation[],
  now: Date
): SerializedCashShift {
  const summary = calculateShiftSummary(
    {
      id: shift.id,
      storeId,
      openingAmount: shift.openingAmount,
      openedAt: shift.openedAt,
      closedAt: shift.closedAt,
      countedCash: shift.countedCash,
    },
    orders,
    shift.movements.map((movement) => ({
      type: movement.type,
      amount: movement.amount,
    })),
    now
  )

  return {
    id: shift.id,
    status: shift.status,
    openingAmount: shift.openingAmount,
    openedAt: shift.openedAt.toISOString(),
    closedAt: shift.closedAt ? shift.closedAt.toISOString() : null,
    notes: shift.notes,
    movements: shift.movements.map((movement) => ({
      id: movement.id,
      type: movement.type,
      amount: movement.amount,
      reason: movement.reason,
      createdAt: movement.createdAt.toISOString(),
    })),
    summary,
  }
}

/**
 * Obtiene únicamente el turno abierto actual (si existe) con su arqueo en vivo.
 * El historial de cortes cerrados vive en `/reportes`.
 */
export async function getActiveCashShift(
  storeId: string
): Promise<SerializedCashShift | null> {
  const activeShift = await prisma.cashShift.findFirst({
    where: { storeId, status: 'OPEN' },
    orderBy: { openedAt: 'desc' },
    include: {
      movements: { orderBy: { createdAt: 'desc' } },
    },
  })

  if (!activeShift) {
    return null
  }

  const now = new Date()

  const orders = await prisma.order.findMany({
    where: {
      storeId,
      status: 'COMPLETED',
      OR: [
        { cashShiftId: activeShift.id },
        { confirmedAt: { gte: activeShift.openedAt, lte: now } },
        {
          confirmedAt: null,
          createdAt: { gte: activeShift.openedAt, lte: now },
        },
      ],
    },
    select: {
      status: true,
      totalAmount: true,
      paymentMethod: true,
      confirmedAt: true,
      createdAt: true,
      cashShiftId: true,
    },
  })

  const calculationOrders: CashOrderForCalculation[] = orders.map((order) => ({
    storeId,
    status: order.status,
    totalAmount: Number(order.totalAmount),
    paymentMethod: order.paymentMethod,
    confirmedAt: order.confirmedAt,
    createdAt: order.createdAt,
    cashShiftId: order.cashShiftId,
  }))

  return serializeShift(storeId, activeShift, calculationOrders, now)
}
