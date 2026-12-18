'use server'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { StorePlan, SubscriptionStatus } from '@/src/generated/prisma'
import { invalidateCatalogAiContextCache } from '@/src/modules/catalog-ai/catalog-ai.context'
import {
  AddAssistantMessagesSchema,
  type AddAssistantMessagesInput,
} from '@/src/modules/catalog-ai/catalog-ai.schema'
import {
  PRO_ASSISTANT_MONTHLY_LIMIT,
  isStorePro,
} from '@/src/modules/subsbriptions/plans'



async function requireSuperAdmin() {
  const user = await getCurrentUser()
  if (!user || user.role !== 'SUPERADMIN') {
    throw new Error('Acceso denegado: se requiere rol de Super Administrador.')
  }
  return user
}

const CreateBannerSchema = z.object({
  name: z.string().min(2, 'Escribe un nombre para el banner').max(60),
  categoryHint: z.string().min(2).max(40),
  imageUrl: z.string().url('URL de imagen inválida'),
})

export async function createBannerTemplateAction(input: {
  name: string
  categoryHint: string
  imageUrl: string
}) {
  try {
    await requireSuperAdmin()
    const parsed = CreateBannerSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const banner = await prisma.bannerTemplate.create({
      data: {
        name: parsed.data.name,
        categoryHint: parsed.data.categoryHint,
        imageUrl: parsed.data.imageUrl,
        isActive: true,
      },
    })

    revalidatePath('/admin')
    revalidatePath('/configuracion')
    return { banner }
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Error al guardar el banner.',
    }
  }
}

export async function toggleBannerStatusAction(bannerId: string, isActive: boolean) {
  try {
    await requireSuperAdmin()
    await prisma.bannerTemplate.update({
      where: { id: bannerId },
      data: { isActive },
    })
    revalidatePath('/admin')
    revalidatePath('/configuracion')
    return { success: true }
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'No se pudo actualizar el banner.',
    }
  }
}

export async function deleteBannerTemplateAction(bannerId: string) {
  try {
    await requireSuperAdmin()
    await prisma.bannerTemplate.delete({
      where: { id: bannerId },
    })
    revalidatePath('/admin')
    revalidatePath('/configuracion')
    return { success: true }
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'No se pudo eliminar el banner.',
    }
  }
}

const StoreIdSchema = z.string().trim().min(1, 'Tienda inválida.')

const UpdateAssistantLimitSchema = z.object({
  storeId: StoreIdSchema,
  monthlyMessageLimit: z.coerce
    .number('Ingresa un límite válido.')
    .int('El límite debe ser un número entero.')
    .min(0, 'El límite no puede ser negativo.')
    .max(100000, 'El límite máximo permitido es 100,000 mensajes.'),
})

export async function toggleStoreStatusAction(
  storeId: string,
  status: SubscriptionStatus
) {
  try {
    await requireSuperAdmin()
    const parsedId = StoreIdSchema.safeParse(storeId)
    const parsedStatus = z.nativeEnum(SubscriptionStatus).safeParse(status)
    if (!parsedId.success || !parsedStatus.success) {
      return { error: 'Estado o tienda inválidos.' }
    }

    const updated = await prisma.store.update({
      where: { id: parsedId.data },
      data: { status: parsedStatus.data },
      select: { slug: true },
    })

    invalidateCatalogAiContextCache(parsedId.data)
    revalidatePath('/admin')
    revalidatePath('/configuracion')
    revalidatePath('/[slug]', 'page')
    revalidatePath(`/${updated.slug}`)
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo cambiar el estado de la tienda.',
    }
  }
}

export async function toggleStorePlanAction(storeId: string, plan: StorePlan) {
  try {
    await requireSuperAdmin()
    const parsedId = StoreIdSchema.safeParse(storeId)
    const parsedPlan = z.nativeEnum(StorePlan).safeParse(plan)
    if (!parsedId.success || !parsedPlan.success) {
      return { error: 'Plan o tienda inválidos.' }
    }

    const updated = await prisma.store.update({
      where: { id: parsedId.data },
      data: { plan: parsedPlan.data },
      select: { slug: true },
    })

    invalidateCatalogAiContextCache(parsedId.data)
    revalidatePath('/admin')
    revalidatePath('/configuracion')
    revalidatePath('/[slug]', 'page')
    revalidatePath(`/${updated.slug}`)
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el plan de la tienda.',
    }
  }
}

export async function updateStoreAssistantLimitAction(
  storeId: string,
  monthlyMessageLimit: number
) {
  try {
    await requireSuperAdmin()
    const parsed = UpdateAssistantLimitSchema.safeParse({
      storeId,
      monthlyMessageLimit,
    })
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? 'Límite mensual inválido.',
      }
    }

    const store = await prisma.store.findUnique({
      where: { id: parsed.data.storeId },
      select: { id: true },
    })
    if (!store) {
      return { error: 'Tienda no encontrada.' }
    }

    await prisma.storeAssistantConfig.upsert({
      where: { storeId: store.id },
      create: {
        storeId: store.id,
        enabled: false,
        monthlyMessageLimit: parsed.data.monthlyMessageLimit,
      },
      update: {
        monthlyMessageLimit: parsed.data.monthlyMessageLimit,
      },
    })

    invalidateCatalogAiContextCache(store.id)
    revalidatePath('/admin')
    revalidatePath('/configuracion')
    return {
      success: true,
      monthlyMessageLimit: parsed.data.monthlyMessageLimit,
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el límite mensual del asistente IA.',
    }
  }
}

export async function addStoreAssistantMessagesAction(
  input: AddAssistantMessagesInput
) {
  try {
    await requireSuperAdmin()
    const parsed = AddAssistantMessagesSchema.safeParse(input)
    if (!parsed.success) {
      return {
        error:
          parsed.error.issues[0]?.message ?? 'Paquete de mensajes inválido.',
      }
    }

    const store = await prisma.store.findUnique({
      where: { id: parsed.data.storeId },
      select: { id: true, plan: true },
    })
    if (!store) {
      return { error: 'Tienda no encontrada.' }
    }
    if (!isStorePro(store.plan)) {
      return {
        error:
          'Solo las tiendas con Plan Pro pueden recibir paquetes adicionales de mensajes IA.',
      }
    }

    const updated = await prisma.storeAssistantConfig.upsert({
      where: { storeId: store.id },
      create: {
        storeId: store.id,
        enabled: false,
        monthlyMessageLimit:
          PRO_ASSISTANT_MONTHLY_LIMIT + parsed.data.messagesToAdd,
      },
      update: {
        monthlyMessageLimit: { increment: parsed.data.messagesToAdd },
      },
      select: {
        monthlyMessageLimit: true,
      },
    })

    invalidateCatalogAiContextCache(store.id)
    revalidatePath('/admin')
    revalidatePath('/configuracion')
    return {
      success: true as const,
      monthlyMessageLimit: updated.monthlyMessageLimit,
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo agregar el paquete de mensajes IA.',
    }
  }
}