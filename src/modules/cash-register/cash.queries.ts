import { prisma } from '@/src/lib/prisma'
import { calculateShiftSummary } from './cash.calculations'
import type {
  CashMovementType,
  CashOrderForCalculation,
  CashRegisterState,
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
 * Obtiene el turno abierto (si existe) y los últimos cortes cerrados con su
 * arqueo ya calculado. Una sola consulta de órdenes cubre toda la ventana
 * necesaria para los turnos recientes.
 */
export async function getCashRegisterState(
  storeId: string
): Promise<CashRegisterState> {
  const [activeShift, closedShifts] = await Promise.all([
    prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      include: {
        movements: { orderBy: { createdAt: 'desc' } },
      },
    }),
    prisma.cashShift.findMany({
      where: { storeId, status: 'CLOSED' },
      orderBy: { closedAt: 'desc' },
      take: 10,
      include: {
        movements: { orderBy: { createdAt: 'desc' } },
      },
    }),
  ])

  if (!activeShift && closedShifts.length === 0) {
    return { activeShift: null, closedShifts: [] }
  }

  const openings = [
    activeShift?.openedAt,
    ...closedShifts.map((shift) => shift.openedAt),
  ].filter((date): date is Date => Boolean(date))

  const rangeStart = openings.reduce((earliest, date) =>
    date < earliest ? date : earliest
  )

  const shiftIds = [
    activeShift?.id,
    ...closedShifts.map((shift) => shift.id),
  ].filter((id): id is string => Boolean(id))

  const orders = await prisma.order.findMany({
    where: {
      storeId,
      status: 'COMPLETED',
      OR: [
        ...(shiftIds.length > 0
          ? [{ cashShiftId: { in: shiftIds } }]
          : []),
        { confirmedAt: { gte: rangeStart } },
        { confirmedAt: null, createdAt: { gte: rangeStart } },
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

  const now = new Date()

  return {
    activeShift: activeShift
      ? serializeShift(storeId, activeShift, calculationOrders, now)
      : null,
    closedShifts: closedShifts.map((shift) =>
      serializeShift(storeId, shift, calculationOrders, now)
    ),
  }
}
