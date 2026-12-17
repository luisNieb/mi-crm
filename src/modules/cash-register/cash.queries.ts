import { prisma } from '@/src/lib/prisma'
import type { Prisma } from '@/src/generated/prisma'
import { calculateShiftSummary } from './cash.calculations'
import {
  RECENT_CLOSED_SHIFTS_LIMIT,
  type CashMovementType,
  type CashOrderForCalculation,
  type CashRegisterState,
  type CashShiftStatus,
  type SerializedCashShift,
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

export interface CashRegisterStateOptions {
  /**
   * Ventana (hora de México) de la fecha que se quiere consultar. Sin ventana
   * se devuelven solo los últimos `RECENT_CLOSED_SHIFTS_LIMIT` cortes.
   */
  closedShiftsDate?: { start: Date; end: Date } | null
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
 * Obtiene el turno abierto (si existe) y los cortes cerrados con su arqueo ya
 * calculado. Sin filtro de fecha solo trae los últimos 3 cortes para mantener
 * la vista ligera; con fecha trae todos los cortes de ese día mexicano.
 * Una sola consulta de órdenes cubre toda la ventana necesaria.
 */
export async function getCashRegisterState(
  storeId: string,
  options: CashRegisterStateOptions = {}
): Promise<CashRegisterState> {
  const dateWindow = options.closedShiftsDate ?? null

  const closedShiftsWhere: Prisma.CashShiftWhereInput = {
    storeId,
    status: 'CLOSED',
    ...(dateWindow
      ? { closedAt: { gte: dateWindow.start, lte: dateWindow.end } }
      : {}),
  }

  const [activeShift, closedShifts, closedShiftsTotal] = await Promise.all([
    prisma.cashShift.findFirst({
      where: { storeId, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      include: {
        movements: { orderBy: { createdAt: 'desc' } },
      },
    }),
    prisma.cashShift.findMany({
      where: closedShiftsWhere,
      orderBy: { closedAt: 'desc' },
      // Sin fecha: solo los últimos cortes; con fecha: todo el día elegido.
      take: dateWindow ? undefined : RECENT_CLOSED_SHIFTS_LIMIT,
      include: {
        movements: { orderBy: { createdAt: 'desc' } },
      },
    }),
    prisma.cashShift.count({ where: { storeId, status: 'CLOSED' } }),
  ])

  if (!activeShift && closedShifts.length === 0) {
    return { activeShift: null, closedShifts: [], closedShiftsTotal }
  }

  const now = new Date()

  const openings = [
    activeShift?.openedAt,
    ...closedShifts.map((shift) => shift.openedAt),
  ].filter((date): date is Date => Boolean(date))

  const rangeStart = openings.reduce((earliest, date) =>
    date < earliest ? date : earliest
  )

  // Las órdenes sin vínculo explícito solo cuentan dentro de la ventana de un
  // turno, así que no hace falta leer más allá del último cierre (o de ahora
  // cuando hay un turno abierto).
  const rangeEnd = activeShift
    ? now
    : closedShifts.reduce<Date>(
        (latest, shift) =>
          shift.closedAt && shift.closedAt > latest ? shift.closedAt : latest,
        rangeStart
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
        { confirmedAt: { gte: rangeStart, lte: rangeEnd } },
        { confirmedAt: null, createdAt: { gte: rangeStart, lte: rangeEnd } },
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

  return {
    activeShift: activeShift
      ? serializeShift(storeId, activeShift, calculationOrders, now)
      : null,
    closedShifts: closedShifts.map((shift) =>
      serializeShift(storeId, shift, calculationOrders, now)
    ),
    closedShiftsTotal,
  }
}
