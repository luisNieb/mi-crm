'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { prisma } from '@/src/lib/prisma'
import { getCurrentUser } from '@/src/lib/auth'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import {
  calculateCashDifference,
  calculateShiftSummary,
} from './cash.calculations'
import type {
  AddCashMovementActionResult,
  CloseShiftActionResult,
  OpenShiftActionResult,
} from './cash.types'

const OpenShiftSchema = z.object({
  openingAmount: z
    .number()
    .finite('Ingresa un fondo inicial válido.')
    .min(0, 'El fondo inicial no puede ser negativo.'),
  notes: z.string().trim().max(300).optional(),
})

const CashMovementSchema = z.object({
  type: z.enum(['IN', 'OUT']),
  amount: z
    .number()
    .finite('Ingresa un monto válido.')
    .positive('El monto debe ser mayor a 0.'),
  reason: z
    .string()
    .trim()
    .min(1, 'El motivo del movimiento es obligatorio.')
    .max(200, 'El motivo es demasiado largo.'),
})

const CloseShiftSchema = z.object({
  countedCash: z
    .number()
    .finite('Ingresa el efectivo contado.')
    .min(0, 'El efectivo contado no puede ser negativo.'),
  notes: z.string().trim().max(300).optional(),
})

async function getAuthorizedStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }

  const { store } = await assertStoreOperational(user.store.id)
  return store
}

export async function openShiftAction(
  openingAmount: number,
  notes?: string
): Promise<OpenShiftActionResult> {
  try {
    const store = await getAuthorizedStore()
    const parsed = OpenShiftSchema.safeParse({
      openingAmount,
      notes: notes?.trim() || undefined,
    })

    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const shift = await prisma.$transaction(async (tx) => {
      const openShift = await tx.cashShift.findFirst({
        where: { storeId: store.id, status: 'OPEN' },
        select: { id: true },
      })

      if (openShift) {
        throw new Error('Ya hay un turno de caja abierto para esta tienda.')
      }

      return tx.cashShift.create({
        data: {
          storeId: store.id,
          openingAmount: parsed.data.openingAmount,
          notes: parsed.data.notes ?? null,
        },
        select: { id: true },
      })
    })

    revalidatePath('/caja')
    return { success: true, shiftId: shift.id }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo abrir el turno de caja.',
    }
  }
}

export async function addCashMovementAction(
  type: 'IN' | 'OUT',
  amount: number,
  reason: string
): Promise<AddCashMovementActionResult> {
  try {
    const store = await getAuthorizedStore()
    const parsed = CashMovementSchema.safeParse({ type, amount, reason })

    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const movement = await prisma.$transaction(async (tx) => {
      const openShift = await tx.cashShift.findFirst({
        where: { storeId: store.id, status: 'OPEN' },
        select: { id: true },
      })

      if (!openShift) {
        throw new Error('No hay un turno de caja abierto.')
      }

      return tx.cashMovement.create({
        data: {
          shiftId: openShift.id,
          type: parsed.data.type,
          amount: parsed.data.amount,
          reason: parsed.data.reason,
        },
        select: { id: true },
      })
    })

    revalidatePath('/caja')
    return { success: true, movementId: movement.id }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el movimiento de efectivo.',
    }
  }
}

export async function closeShiftAction(
  countedCash: number,
  notes?: string
): Promise<CloseShiftActionResult> {
  try {
    const store = await getAuthorizedStore()
    const parsed = CloseShiftSchema.safeParse({
      countedCash,
      notes: notes?.trim() || undefined,
    })

    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const result = await prisma.$transaction(async (tx) => {
      const openShift = await tx.cashShift.findFirst({
        where: { storeId: store.id, status: 'OPEN' },
        orderBy: { openedAt: 'desc' },
      })

      if (!openShift) {
        throw new Error('No hay un turno de caja abierto.')
      }

      const closedAt = new Date()

      const orders = await tx.order.findMany({
        where: {
          storeId: store.id,
          status: 'COMPLETED',
          OR: [
            {
              confirmedAt: { gte: openShift.openedAt, lte: closedAt },
            },
            {
              confirmedAt: null,
              createdAt: { gte: openShift.openedAt, lte: closedAt },
            },
          ],
        },
        select: {
          status: true,
          totalAmount: true,
          paymentMethod: true,
          confirmedAt: true,
          createdAt: true,
        },
      })

      const movements = await tx.cashMovement.findMany({
        where: { shiftId: openShift.id },
        select: { type: true, amount: true },
      })

      const summary = calculateShiftSummary(
        {
          storeId: store.id,
          openingAmount: openShift.openingAmount,
          openedAt: openShift.openedAt,
          closedAt,
        },
        orders.map((order) => ({
          storeId: store.id,
          status: order.status,
          totalAmount: Number(order.totalAmount),
          paymentMethod: order.paymentMethod,
          confirmedAt: order.confirmedAt,
          createdAt: order.createdAt,
        })),
        movements,
        closedAt
      )

      const expectedCash = summary.expectedCash
      const counted = parsed.data.countedCash
      const difference = calculateCashDifference(counted, expectedCash)

      await tx.cashShift.update({
        where: { id: openShift.id },
        data: {
          status: 'CLOSED',
          expectedCash,
          countedCash: counted,
          difference,
          closedAt,
          notes: parsed.data.notes ?? openShift.notes ?? null,
        },
      })

      return { expectedCash, countedCash: counted, difference }
    })

    revalidatePath('/caja')
    return { success: true, ...result }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo cerrar el turno de caja.',
    }
  }
}
