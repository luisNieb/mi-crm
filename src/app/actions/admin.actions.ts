'use server'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { SubscriptionStatus } from '@/src/generated/prisma'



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

export async function toggleStoreStatusAction(
  storeId: string,
  status: SubscriptionStatus
) {
  try {
    await requireSuperAdmin()
    await prisma.store.update({
      where: { id: storeId },
      data: { status },
    })
    revalidatePath('/admin')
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