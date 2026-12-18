'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import {
  assertAnyStorePermission,
  assertStorePermission,
} from '@/src/modules/auth/store-permissions'
import { invalidateCatalogAiContextCache } from '@/src/modules/catalog-ai/catalog-ai.context'
import {
  AdjustCustomerLoyaltySchema,
  LookupOrRegisterCustomerSchema,
  QuickCreateCustomerSchema,
  SearchCustomersForPosSchema,
  UpdateCustomerProfileSchema,
  UpdateLoyaltySettingsSchema,
  type AdjustCustomerLoyaltyInput,
  type LookupOrRegisterCustomerInput,
  type QuickCreateCustomerInput,
  type UpdateCustomerProfileInput,
  type UpdateLoyaltySettingsInput,
} from './loyalty.schema'
import {
  customerSnapshotSelect,
  normalizeLoyaltyType,
  serializeCustomerSnapshot,
} from './loyalty.service'
import { loyaltyUnitLabel } from './loyalty.progress'
import {
  LOYALTY_LOOKUP_RATE_LIMIT_MESSAGE,
  checkLoyaltyLookupRateLimit,
  extractClientIpFromHeaders,
  toPublicCheckoutCustomer,
  toPublicCustomerLoyaltySnapshot,
} from './loyalty.privacy'
import type {
  AdjustCustomerLoyaltyResult,
  CheckoutCustomerLookupCustomer,
  LookupOrRegisterCustomerResult,
  LoyaltySettingsActionResult,
  QuickCreateCustomerResult,
  SearchCustomersForPosResult,
  UpdateCustomerProfileResult,
} from './loyalty.types'

function actionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim()
  }
  return fallback
}

export async function updateLoyaltySettingsAction(
  input: UpdateLoyaltySettingsInput
): Promise<LoyaltySettingsActionResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }

    assertStorePermission(user, 'settings')

    const parsed = UpdateLoyaltySettingsSchema.safeParse(input)
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? 'Revisa la configuración.',
      }
    }

    const { store } = await assertStoreOperational(user.store.id)
    const data = parsed.data

    const updated = await prisma.store.update({
      where: { id: store.id },
      data: {
        loyaltyEnabled: data.loyaltyEnabled,
        loyaltyType: data.loyaltyType,
        loyaltyTarget: data.loyaltyTarget,
        loyaltyRewardDescription: data.loyaltyRewardDescription?.trim() || null,
        loyaltyRewardDiscount: data.loyaltyRewardDiscount ?? 0,
      },
      select: { slug: true },
    })

    invalidateCatalogAiContextCache(store.id)
    revalidatePath('/configuracion')
    revalidatePath(`/${updated.slug}`)

    return { success: true }
  } catch (error) {
    return {
      error: actionErrorMessage(
        error,
        'No se pudo guardar la configuración de lealtad.'
      ),
    }
  }
}

/**
 * Acción pública del catálogo: busca a un cliente por teléfono dentro de la
 * tienda. Si no existe y se envía nombre, lo registra (solo con lealtad activa).
 */
export async function lookupOrRegisterCustomerAction(
  input: LookupOrRegisterCustomerInput
): Promise<LookupOrRegisterCustomerResult> {
  try {
    const parsed = LookupOrRegisterCustomerSchema.safeParse(input)
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? 'Datos inválidos.',
      }
    }

    const data = parsed.data
    const requestHeaders = await headers()
    const rateCheck = checkLoyaltyLookupRateLimit(
      extractClientIpFromHeaders(requestHeaders),
      data.storeSlug
    )
    if (!rateCheck.allowed) {
      return { error: LOYALTY_LOOKUP_RATE_LIMIT_MESSAGE }
    }

    const store = await prisma.store.findUnique({
      where: { slug: data.storeSlug },
      select: {
        id: true,
        hasDelivery: true,
        loyaltyEnabled: true,
        loyaltyType: true,
        loyaltyTarget: true,
        loyaltyRewardDescription: true,
        loyaltyRewardDiscount: true,
      },
    })

    if (!store) {
      return { error: 'Tienda no encontrada.' }
    }

    await assertStoreOperational(store.id)

    const existing = await prisma.customer.findUnique({
      where: {
        storeId_phone: {
          storeId: store.id,
          phone: data.phone,
        },
      },
      select: {
        id: true,
        name: true,
        phone: true,
        deliveryAddress: true,
        stampsCount: true,
        pointsBalance: true,
      },
    })

    if (existing) {
      return {
        success: true,
        found: true,
        customer: toPublicCustomerLoyaltySnapshot(existing, store),
      }
    }

    if (!data.name) {
      return { success: true, found: false }
    }

    if (!store.loyaltyEnabled) {
      return {
        error: 'El programa de lealtad no está activo en esta tienda.',
      }
    }

    const customer = await prisma.customer.create({
      data: {
        storeId: store.id,
        phone: data.phone,
        name: data.name,
        deliveryAddress: store.hasDelivery ? data.deliveryAddress : null,
        deliveryReferences: store.hasDelivery ? data.deliveryReferences : null,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        deliveryAddress: true,
        stampsCount: true,
        pointsBalance: true,
      },
    })

    return {
      success: true,
      found: true,
      customer: toPublicCustomerLoyaltySnapshot(customer, store),
    }
  } catch (error) {
    return {
      error: actionErrorMessage(
        error,
        'No se pudo consultar tu tarjeta. Intenta de nuevo.'
      ),
    }
  }
}

/**
 * Acción pública del catálogo: actualiza los datos de perfil/envío de un
 * cliente existente identificado por tienda + teléfono.
 */
export async function updateCustomerProfileAction(
  input: UpdateCustomerProfileInput
): Promise<UpdateCustomerProfileResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }

    assertAnyStorePermission(user, ['settings', 'pos', 'orders', 'tables'])

    const parsed = UpdateCustomerProfileSchema.safeParse(input)
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? 'Datos inválidos.',
      }
    }

    const data = parsed.data
    const store = await prisma.store.findUnique({
      where: { slug: data.storeSlug },
      select: {
        id: true,
        hasDelivery: true,
        loyaltyEnabled: true,
      },
    })

    if (!store) {
      return { error: 'Tienda no encontrada.' }
    }

    if (store.id !== user.store.id) {
      return { error: 'No autorizado.' }
    }

    await assertStoreOperational(store.id)

    if (!store.loyaltyEnabled) {
      return {
        error: 'El programa de lealtad no está activo en esta tienda.',
      }
    }

    const existing = await prisma.customer.findUnique({
      where: {
        storeId_phone: {
          storeId: store.id,
          phone: data.phone,
        },
      },
      select: { id: true },
    })

    if (!existing) {
      return { error: 'No encontramos una tarjeta registrada con ese teléfono.' }
    }

    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data: {
        name: data.name,
        ...(store.hasDelivery
          ? {
              deliveryAddress: data.deliveryAddress,
              deliveryReferences: data.deliveryReferences,
            }
          : {}),
      },
      select: customerSnapshotSelect,
    })

    return {
      success: true,
      customer: serializeCustomerSnapshot(updated),
    }
  } catch (error) {
    return {
      error: actionErrorMessage(
        error,
        'No se pudieron actualizar tus datos. Intenta de nuevo.'
      ),
    }
  }
}

/**
 * Búsqueda pública segura para autollenado del checkout. Devuelve solo el
 * resumen mínimo del cliente registrado en la tienda.
 */
export async function lookupCustomerForCheckoutAction(
  storeSlug: string,
  rawPhone: string
): Promise<
  | { found: true; customer: CheckoutCustomerLookupCustomer }
  | { found: false }
  | { error: string }
> {
  try {
    const parsed = LookupOrRegisterCustomerSchema.safeParse({
      storeSlug,
      phone: rawPhone,
    })
    if (!parsed.success) return { found: false }

    const requestHeaders = await headers()
    const rateCheck = checkLoyaltyLookupRateLimit(
      extractClientIpFromHeaders(requestHeaders),
      parsed.data.storeSlug
    )
    if (!rateCheck.allowed) {
      return { error: LOYALTY_LOOKUP_RATE_LIMIT_MESSAGE }
    }

    const store = await prisma.store.findUnique({
      where: { slug: parsed.data.storeSlug },
      select: {
        id: true,
        loyaltyEnabled: true,
        loyaltyType: true,
        loyaltyTarget: true,
        loyaltyRewardDescription: true,
        loyaltyRewardDiscount: true,
      },
    })
    if (!store) return { found: false }

    const customer = await prisma.customer.findUnique({
      where: {
        storeId_phone: {
          storeId: store.id,
          phone: parsed.data.phone,
        },
      },
      select: {
        id: true,
        name: true,
        phone: true,
        deliveryAddress: true,
        stampsCount: true,
        pointsBalance: true,
      },
    })

    if (!customer) return { found: false }

    return {
      found: true,
      customer: toPublicCheckoutCustomer(customer, store),
    }
  } catch {
    return { found: false }
  }
}

/**
 * Búsqueda de clientes para el selector rápido de POS/mesas (por nombre o
 * teléfono). Requiere rol operativo y acota siempre a la tienda de la sesión.
 */
export async function searchCustomersForPosAction(
  query: string
): Promise<SearchCustomersForPosResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }
    assertAnyStorePermission(user, ['pos', 'orders', 'tables'])

    const parsed = SearchCustomersForPosSchema.safeParse(query)
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? 'Búsqueda inválida.',
      }
    }

    const { store } = await assertStoreOperational(user.store.id)
    const trimmed = parsed.data
    const digits = trimmed.replace(/\D/g, '')

    const customers = await prisma.customer.findMany({
      where: {
        storeId: store.id,
        ...(trimmed
          ? {
              OR: [
                {
                  name: { contains: trimmed, mode: 'insensitive' as const },
                },
                ...(digits ? [{ phone: { contains: digits } }] : []),
              ],
            }
          : {}),
      },
      orderBy: trimmed
        ? [{ name: 'asc' }]
        : [{ lastVisitAt: { sort: 'desc', nulls: 'last' } }, { name: 'asc' }],
      take: 12,
      select: customerSnapshotSelect,
    })

    return {
      success: true,
      customers: customers.map(serializeCustomerSnapshot),
    }
  } catch (error) {
    return {
      error: actionErrorMessage(
        error,
        'No se pudieron buscar clientes. Intenta de nuevo.'
      ),
    }
  }
}

/**
 * Alta rápida de cliente desde POS/mesas con teléfono y nombre.
 */
export async function quickCreateCustomerAction(
  input: QuickCreateCustomerInput
): Promise<QuickCreateCustomerResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }
    assertAnyStorePermission(user, ['pos', 'orders', 'tables'])

    const parsed = QuickCreateCustomerSchema.safeParse(input)
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? 'Revisa los datos del cliente.',
      }
    }

    const { store } = await assertStoreOperational(user.store.id)

    const existing = await prisma.customer.findUnique({
      where: {
        storeId_phone: {
          storeId: store.id,
          phone: parsed.data.phone,
        },
      },
      select: customerSnapshotSelect,
    })

    if (existing) {
      return {
        success: true,
        existing: true,
        customer: serializeCustomerSnapshot(existing),
      }
    }

    const created = await prisma.customer.create({
      data: {
        storeId: store.id,
        phone: parsed.data.phone,
        name: parsed.data.name,
      },
      select: customerSnapshotSelect,
    })

    revalidatePath('/clientes')

    return {
      success: true,
      existing: false,
      customer: serializeCustomerSnapshot(created),
    }
  } catch (error) {
    return {
      error: actionErrorMessage(
        error,
        'No se pudo crear el cliente. Intenta de nuevo.'
      ),
    }
  }
}

/**
 * Ajuste manual de sellos/puntos con auditoría. Exclusivo del propietario.
 */
export async function adjustCustomerLoyaltyAction(
  input: AdjustCustomerLoyaltyInput
): Promise<AdjustCustomerLoyaltyResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }

    assertStorePermission(user, 'settings')

    const parsed = AdjustCustomerLoyaltySchema.safeParse(input)
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? 'Ajuste inválido.',
      }
    }

    const { store } = await assertStoreOperational(user.store.id)
    const loyaltyType = normalizeLoyaltyType(store.loyaltyType)

    const updated = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: parsed.data.customerId, storeId: store.id },
        select: { id: true, stampsCount: true, pointsBalance: true },
      })
      if (!customer) {
        throw new Error('Cliente no encontrado.')
      }

      const current =
        loyaltyType === 'STAMPS'
          ? customer.stampsCount
          : customer.pointsBalance
      const next = current + parsed.data.delta
      if (next < 0) {
        throw new Error(
          'El ajuste no puede dejar un saldo negativo para el cliente.'
        )
      }

      const saved = await tx.customer.update({
        where: { id: customer.id },
        data:
          loyaltyType === 'STAMPS'
            ? { stampsCount: next }
            : { pointsBalance: next },
        select: customerSnapshotSelect,
      })

      const manualNote =
        parsed.data.notes?.trim() ||
        `Ajuste manual (${parsed.data.delta > 0 ? '+' : ''}${
          parsed.data.delta
        } ${loyaltyUnitLabel(loyaltyType, Math.abs(parsed.data.delta))})`

      await tx.loyaltyTransaction.create({
        data: {
          storeId: store.id,
          customerId: customer.id,
          type: 'ADJUST',
          delta: parsed.data.delta,
          notes: manualNote,
        },
      })

      return saved
    })

    revalidatePath('/clientes')

    return {
      success: true,
      customer: serializeCustomerSnapshot(updated),
    }
  } catch (error) {
    return {
      error: actionErrorMessage(
        error,
        'No se pudo aplicar el ajuste de lealtad.'
      ),
    }
  }
}
