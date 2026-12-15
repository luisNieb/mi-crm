'use server'

import { revalidatePath } from 'next/cache'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'
import {
  LookupOrRegisterCustomerSchema,
  UpdateCustomerProfileSchema,
  UpdateLoyaltySettingsSchema,
  type LookupOrRegisterCustomerInput,
  type UpdateCustomerProfileInput,
  type UpdateLoyaltySettingsInput,
} from './loyalty.schema'
import { serializeCustomerSnapshot } from './loyalty.service'
import type {
  LookupOrRegisterCustomerResult,
  LoyaltySettingsActionResult,
  UpdateCustomerProfileResult,
} from './loyalty.types'
import { formatPhone } from './loyalty.phone'

const customerSnapshotSelect = {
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

    assertStorePermission(user.storeRole, 'manage_settings')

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

    await assertStoreOperational(store.id)

    const existing = await prisma.customer.findUnique({
      where: {
        storeId_phone: {
          storeId: store.id,
          phone: data.phone,
        },
      },
      select: customerSnapshotSelect,
    })

    if (existing) {
      return {
        success: true,
        found: true,
        customer: serializeCustomerSnapshot(existing),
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
      select: customerSnapshotSelect,
    })

    return {
      success: true,
      found: true,
      customer: serializeCustomerSnapshot(customer),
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
  | {
      found: true
      customer: {
        id: string
        name: string
        phone: string
        deliveryAddress: string | null
        deliveryReferences: string | null
      }
    }
  | { found: false }
  | { error: string }
> {
  try {
    const parsed = LookupOrRegisterCustomerSchema.safeParse({
      storeSlug,
      phone: rawPhone,
    })
    if (!parsed.success) return { found: false }

    const store = await prisma.store.findUnique({
      where: { slug: parsed.data.storeSlug },
      select: { id: true },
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
        deliveryReferences: true,
      },
    })

    if (!customer) return { found: false }

    return {
      found: true,
      customer: {
        ...customer,
        phone: formatPhone(customer.phone),
      },
    }
  } catch {
    return { found: false }
  }
}
