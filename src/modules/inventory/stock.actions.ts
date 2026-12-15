'use server'

import { getCurrentUser } from '@/src/lib/auth'
import { ColorVariant } from '@/src/types/catalog'
import { ensureHex } from '@/src/lib/color-hex'
import { normalizePriceOverride } from '@/src/lib/pricing'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { assertStoreOperational } from '../subsbriptions/subscription'
import { Prisma } from '@/src/generated/prisma'
import { prisma } from '@/src/lib/prisma'
import { canManageCatalog } from '../auth/store-permissions'


const UpdateProductStockSchema = z.object({
  productId: z.string().min(1),
  variants: z.array(
    z.object({
      color: z.string(),
      hex: z.string().optional(),
      sizes: z.array(
        z.object({
          size: z.string(),
          available: z.boolean(),
          stock: z.number().int().min(0).optional(),
          priceOverride: z.number().nonnegative().nullable().optional(),
        })
      ),
    })
  ),
})

export async function updateProductVariantsStockAction(input: {
  productId: string
  variants: ColorVariant[]
}) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }
    if (!canManageCatalog(user.storeRole)) {
      return {
        error: 'Solo el propietario puede modificar el inventario.',
      }
    }

    const { store } = await assertStoreOperational(user.store.id)

    const parsed = UpdateProductStockSchema.safeParse(input)
    if (!parsed.success) {
      return { error: 'Datos de existencias inválidos.' }
    }

    const product = await prisma.product.findFirst({
      where: { id: parsed.data.productId, storeId: store.id },
      select: { id: true, trackStock: true },
    })
    if (!product) {
      return { error: 'Producto no encontrado.' }
    }

    const effectiveTrackStock = store.trackStock && product.trackStock

    // Sincronizar disponibilidad automática solo si ambos niveles controlan stock
    const normalizedVariants: ColorVariant[] = parsed.data.variants.map((v) => ({
      ...v,
      hex: ensureHex(v.hex, v.color),
      sizes: v.sizes.map((s) => {
        const cleanStock = typeof s.stock === 'number' ? Math.max(0, s.stock) : 0
        return {
          ...s,
          stock: cleanStock,
          available: effectiveTrackStock
            ? cleanStock > 0
            : product.trackStock
              ? s.available
              : true,
          priceOverride: normalizePriceOverride(s.priceOverride),
        }
      }),
    }))

    const updated = await prisma.product.updateMany({
      where: {
        id: parsed.data.productId,
        storeId: store.id,
      },
      data: {
        variants: normalizedVariants as unknown as Prisma.InputJsonValue,
      },
    })

    if (updated.count === 0) {
      return { error: 'Producto no encontrado.' }
    }

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath(`/${store.slug}`)
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el inventario.',
    }
  }
}