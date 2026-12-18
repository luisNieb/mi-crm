'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { parseMexicoDateKey } from '@/src/lib/date-mx'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'
import { invalidateCatalogAiContextCache } from '@/src/modules/catalog-ai/catalog-ai.context'
import { validateAndCalculateCoupon } from './coupon.calculations'
import type { CouponCartValidationResult } from './coupon.types'

const CreateCouponInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'El código debe tener al menos 2 caracteres.')
    .max(30, 'El código es demasiado largo.')
    .transform((value) => value.toUpperCase()),
  discountType: z.enum(['PERCENT', 'FIXED']),
  value: z
    .number()
    .finite('Ingresa un valor de descuento válido.')
    .positive('El valor del descuento debe ser mayor a 0.'),
  minOrderAmount: z.number().finite().min(0).optional().nullable(),
  maxUses: z.number().int().positive().optional().nullable(),
  expiresAt: z.string().trim().optional().nullable(),
})

export interface CreateCouponInput {
  code: string
  discountType: 'PERCENT' | 'FIXED'
  value: number
  minOrderAmount?: number | null
  maxUses?: number | null
  expiresAt?: string | null
}

export type CreateCouponResult =
  | { success: true; couponId: string }
  | { error: string }

export type CouponMutationResult = { success: true } | { error: string }

async function getAuthorizedStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }

  assertStorePermission(user, 'settings')
  const { store } = await assertStoreOperational(user.store.id)
  return store
}

function parseExpirationDate(value?: string | null): Date | null | undefined {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return parseMexicoDateKey(trimmed).end
  }

  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return undefined
  return parsed
}

export async function createCouponAction(
  input: CreateCouponInput
): Promise<CreateCouponResult> {
  try {
    const store = await getAuthorizedStore()
    const parsed = CreateCouponInputSchema.safeParse(input)

    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    if (parsed.data.discountType === 'PERCENT' && parsed.data.value > 100) {
      return { error: 'El porcentaje no puede ser mayor a 100%.' }
    }

    const expiresAt =
      parsed.data.expiresAt === undefined
        ? null
        : parseExpirationDate(parsed.data.expiresAt)
    if (expiresAt === undefined) {
      return { error: 'La fecha de vencimiento no es válida.' }
    }

    const existing = await prisma.coupon.findFirst({
      where: { storeId: store.id, code: parsed.data.code },
      select: { id: true },
    })

    if (existing) {
      return { error: 'Ya existe un cupón con ese código.' }
    }

    const coupon = await prisma.coupon.create({
      data: {
        storeId: store.id,
        code: parsed.data.code,
        discountType: parsed.data.discountType,
        value: parsed.data.value,
        minOrderAmount: parsed.data.minOrderAmount ?? null,
        expiresAt,
        maxUses: parsed.data.maxUses ?? null,
      },
      select: { id: true },
    })

    invalidateCatalogAiContextCache(store.id)
    revalidatePath('/configuracion')
    return { success: true, couponId: coupon.id }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo crear el cupón.',
    }
  }
}

export async function toggleCouponAction(
  couponId: string
): Promise<CouponMutationResult> {
  try {
    const store = await getAuthorizedStore()
    if (!couponId || typeof couponId !== 'string') {
      return { error: 'Cupón inválido.' }
    }

    const coupon = await prisma.coupon.findFirst({
      where: { id: couponId, storeId: store.id },
      select: { id: true, active: true },
    })

    if (!coupon) {
      return { error: 'Cupón no encontrado.' }
    }

    await prisma.coupon.update({
      where: { id: coupon.id },
      data: { active: !coupon.active },
    })

    invalidateCatalogAiContextCache(store.id)
    revalidatePath('/configuracion')
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el cupón.',
    }
  }
}

export async function deleteCouponAction(
  couponId: string
): Promise<CouponMutationResult> {
  try {
    const store = await getAuthorizedStore()
    if (!couponId || typeof couponId !== 'string') {
      return { error: 'Cupón inválido.' }
    }

    const deleted = await prisma.coupon.deleteMany({
      where: { id: couponId, storeId: store.id },
    })

    if (deleted.count === 0) {
      return { error: 'Cupón no encontrado.' }
    }

    invalidateCatalogAiContextCache(store.id)
    revalidatePath('/configuracion')
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar el cupón.',
    }
  }
}

/**
 * Acción pública para validar un cupón en tiempo real desde el carrito.
 */
export async function validateCouponForCartAction(
  storeSlug: string,
  codeInput: string,
  subtotal: number
): Promise<CouponCartValidationResult> {
  const normalizedCode =
    typeof codeInput === 'string' ? codeInput.trim().toUpperCase() : ''
  const safeSubtotal =
    Number.isFinite(subtotal) && subtotal > 0
      ? Math.round((subtotal + Number.EPSILON) * 100) / 100
      : 0

  const invalid = (error: string): CouponCartValidationResult => ({
    valid: false,
    error,
    discountAmount: 0,
    finalTotal: safeSubtotal,
    code: normalizedCode,
  })

  try {
    const slug = typeof storeSlug === 'string' ? storeSlug.trim() : ''
    if (!slug) return invalid('Tienda no encontrada.')
    if (!normalizedCode) return invalid('Ingresa un código de cupón.')

    const store = await prisma.store.findUnique({
      where: { slug },
      select: { id: true },
    })
    if (!store) return invalid('Tienda no encontrada.')

    const coupon = await prisma.coupon.findFirst({
      where: { storeId: store.id, code: normalizedCode },
    })
    if (!coupon) return invalid('Cupón no encontrado.')

    const result = validateAndCalculateCoupon(coupon, safeSubtotal, new Date())
    if (!result.valid) {
      return {
        ...result,
        code: normalizedCode,
      }
    }

    return {
      ...result,
      code: normalizedCode,
      coupon: {
        discountType: coupon.discountType,
        value: coupon.value,
        minOrderAmount: coupon.minOrderAmount,
        expiresAt: coupon.expiresAt ? coupon.expiresAt.toISOString() : null,
        maxUses: coupon.maxUses,
        usedCount: coupon.usedCount,
        active: coupon.active,
      },
    }
  } catch {
    return invalid('No se pudo validar el cupón. Intenta de nuevo.')
  }
}
