'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { prisma } from '@/src/lib/prisma'
import { ColorVariantSchema, ParsedProductSchema } from '@/src/types/catalog'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { getCurrentUser } from '@/src/lib/auth'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'


// Helper para obtener la tienda verificada y operativa (incluye validación de trial de 15 días)
async function getAuthorizedStore() {
  const user = await getCurrentUser()
  if (!user) throw new Error('No autorizado')

  const ownedStore = await prisma.store.findUnique({
    where: { ownerId: user.id },
    select: { id: true },
  })

  if (!ownedStore) throw new Error('Tienda no encontrada')

  const { store } = await assertStoreOperational(ownedStore.id)
  return store
}

// 1. Guardar nuevo producto generado por IA (o manual)
const CreateProductInputSchema = ParsedProductSchema.extend({
  originalImage: z.string().url(),
  processedImage: z.string().url(),
})

export async function createProductAction(
  input: z.infer<typeof CreateProductInputSchema>
) {
  const store = await getAuthorizedStore()
  const data = CreateProductInputSchema.parse(input)

  const normalizedVariants = data.variants.map((variant) => ({
    ...variant,
    sizes: variant.sizes.map((sizeObj) => {
      if (!store.trackStock) {
        return sizeObj
      }

      const cleanStock =
        typeof sizeObj.stock === 'number'
          ? Math.max(0, Math.floor(sizeObj.stock))
          : 0

      return {
        ...sizeObj,
        stock: cleanStock,
        available: cleanStock > 0,
      }
    }),
  }))

  const product = await prisma.product.create({
    data: {
      storeId: store.id,
      name: data.name,
      description: data.description,
      category: data.category,
      retailPrice: data.retailPrice,
      wholesalePrice: data.wholesalePrice,
      originalImage: data.originalImage,
      processedImage: data.processedImage,
      variants: normalizedVariants,
    },
  })

  revalidatePath('/inventario')
  revalidatePath(`/${store.slug}`)
  return { success: true, productId: product.id }
}

// 2. Switch maestro rápido (Encender/Apagar modelo completo con 1 toque)
export async function toggleProductActiveAction(
  productId: string,
  isActive: boolean
) {
  const store = await getAuthorizedStore()

  await prisma.product.updateMany({
    where: { id: productId, storeId: store.id },
    data: { isActive },
  })

  revalidatePath('/inventario')
  revalidatePath(`/${store.slug}`)
  return { success: true }
}

// 3. Toggle táctil de una talla o medida específica dentro de un color
export async function toggleVariantSizeAction(
  productId: string,
  colorName: string,
  sizeName: string
) {
  const store = await getAuthorizedStore()

  const product = await prisma.product.findFirst({
    where: { id: productId, storeId: store.id },
    select: { variants: true },
  })

  if (!product) throw new Error('Producto no encontrado')

  const variants = z
    .array(ColorVariantSchema)
    .parse(normalizeStoredVariants(product.variants))

  const updatedVariants = variants.map((variant) => {
    if (variant.color !== colorName) return variant
    return {
      ...variant,
      sizes: variant.sizes.map((s) =>
        s.size === sizeName ? { ...s, available: !s.available } : s
      ),
    }
  })

  await prisma.product.update({
    where: { id: productId },
    data: { variants: updatedVariants },
  })

  revalidatePath('/inventario')
  revalidatePath(`/${store.slug}`)
  return { success: true, variants: updatedVariants }
}

// 4. Edición inline rápida de precios (precio base / precio por volumen)
const UpdateProductPricesSchema = z.object({
  productId: z.string().min(1),
  retailPrice: z.number().min(0, 'El precio no puede ser negativo'),
  wholesalePrice: z.number().min(0, 'El precio no puede ser negativo'),
})

export async function updateProductPricesAction(
  productId: string,
  retailPrice: number,
  wholesalePrice: number
) {
  const store = await getAuthorizedStore()
  const data = UpdateProductPricesSchema.parse({
    productId,
    retailPrice,
    wholesalePrice,
  })

  await prisma.product.updateMany({
    where: { id: data.productId, storeId: store.id },
    data: {
      retailPrice: data.retailPrice,
      wholesalePrice: data.wholesalePrice,
    },
  })

  revalidatePath('/inventario')
  revalidatePath(`/${store.slug}`)
  return { success: true }
}

// 5. Edición masiva en lote para 30+ modelos (Subir/bajar precio o pausar en grupo)
const BulkUpdateSchema = z.object({
  productIds: z.array(z.string()).min(1),
  operation: z.enum([
    'PRICE_DELTA',
    'PRICE_PERCENTAGE',
    'SET_ACTIVE',
    'SET_INACTIVE',
  ]),
  value: z.number().optional(),
})

export async function bulkUpdateProductsAction(
  input: z.infer<typeof BulkUpdateSchema>
) {
  const store = await getAuthorizedStore()
  const { productIds, operation, value } = BulkUpdateSchema.parse(input)

  if (operation === 'SET_ACTIVE' || operation === 'SET_INACTIVE') {
    await prisma.product.updateMany({
      where: { id: { in: productIds }, storeId: store.id },
      data: { isActive: operation === 'SET_ACTIVE' },
    })
  } else if (typeof value === 'number') {
    const products = await prisma.product.findMany({
      where: { id: { in: productIds }, storeId: store.id },
      select: { id: true, retailPrice: true, wholesalePrice: true },
    })

    await prisma.$transaction(
      products.map((p) => {
        const currentRetail = Number(p.retailPrice)
        const currentWholesale = Number(p.wholesalePrice)

        const newRetail =
          operation === 'PRICE_DELTA'
            ? Math.max(0, currentRetail + value)
            : Math.max(0, Math.round(currentRetail * (1 + value / 100)))

        const newWholesale =
          operation === 'PRICE_DELTA'
            ? Math.max(0, currentWholesale + value)
            : Math.max(0, Math.round(currentWholesale * (1 + value / 100)))

        return prisma.product.update({
          where: { id: p.id },
          data: { retailPrice: newRetail, wholesalePrice: newWholesale },
        })
      })
    )
  }

  revalidatePath('/inventario')
  revalidatePath(`/${store.slug}`)
  return { success: true }
}