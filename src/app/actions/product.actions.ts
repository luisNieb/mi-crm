'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { prisma } from '@/src/lib/prisma'
import { ColorVariantSchema, ParsedProductSchema } from '@/src/types/catalog'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { deleteCloudinaryImageByUrl } from '@/src/lib/cloudinary'
import { getCurrentUser } from '@/src/lib/auth'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'


const DEFAULT_ACTION_ERROR =
  'No pudimos completar la acción. Revisa tu conexión e intenta de nuevo.'
const DEFAULT_VALIDATION_ERROR = 'Revisa los datos e intenta de nuevo.'

export type ActionFailure = { success: false; error: string }
export type ActionResult<T extends object = object> =
  | ({ success: true } & T)
  | ActionFailure

// Nunca exponemos mensajes técnicos (Prisma, Zod internals, stacks) en la UI.
function failureMessage(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message?.trim()
    const isTechnical =
      !message ||
      /\bprisma\b/i.test(message) ||
      /^invalid `/i.test(message) ||
      message.includes('\n')
    if (!isTechnical) return message
  }
  return DEFAULT_ACTION_ERROR
}

function failure(error: unknown): ActionFailure {
  return { success: false, error: failureMessage(error) }
}

function validationFailure(error: z.ZodError): ActionFailure {
  return {
    success: false,
    error: error.issues[0]?.message || DEFAULT_VALIDATION_ERROR,
  }
}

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

export type CreateProductActionResult = ActionResult<{ productId: string }>

export async function createProductAction(
  input: z.infer<typeof CreateProductInputSchema>
): Promise<CreateProductActionResult> {
  const parsed = CreateProductInputSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const data = parsed.data

  try {
    const store = await getAuthorizedStore()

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
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)
    return { success: true, productId: product.id }
  } catch (error) {
    return failure(error)
  }
}

// 2. Actualizar la fotografía de un producto existente
const UpdateProductImageSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  imageUrl: z.string().url('La imagen no es válida.'),
  originalImage: z.string().url('La imagen original no es válida.').optional(),
})

export type UpdateProductImageActionResult = ActionResult<{ imageUrl: string }>

export async function updateProductImageAction(
  input: z.infer<typeof UpdateProductImageSchema>
): Promise<UpdateProductImageActionResult> {
  const parsed = UpdateProductImageSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const { productId, imageUrl, originalImage } = parsed.data

  try {
    const store = await getAuthorizedStore()

    const product = await prisma.product.findFirst({
      where: { id: productId, storeId: store.id },
      select: { id: true, processedImage: true },
    })

    if (!product) {
      return { success: false, error: 'Producto no encontrado.' }
    }

    const previousImageUrl = product.processedImage

    await prisma.product.update({
      where: { id: product.id },
      data: {
        processedImage: imageUrl,
        ...(originalImage ? { originalImage } : {}),
      },
    })

    // Liberamos el espacio de la foto anterior solo si realmente cambió.
    if (previousImageUrl && previousImageUrl !== imageUrl) {
      await deleteCloudinaryImageByUrl(previousImageUrl)
    }

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath(`/${store.slug}`)

    return { success: true, imageUrl }
  } catch (error) {
    return failure(error)
  }
}

// 3. Switch maestro rápido (Encender/Apagar modelo completo con 1 toque)
export async function toggleProductActiveAction(
  productId: string,
  isActive: boolean
): Promise<ActionResult> {
  try {
    const store = await getAuthorizedStore()

    await prisma.product.updateMany({
      where: { id: productId, storeId: store.id },
      data: { isActive },
    })

    revalidatePath('/inventario')
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)
    return { success: true }
  } catch (error) {
    return failure(error)
  }
}

// 4. Toggle táctil de una talla o medida específica dentro de un color
export async function toggleVariantSizeAction(
  productId: string,
  colorName: string,
  sizeName: string
): Promise<ActionResult<{ variants: z.infer<typeof ColorVariantSchema>[] }>> {
  try {
    const store = await getAuthorizedStore()

    const product = await prisma.product.findFirst({
      where: { id: productId, storeId: store.id },
      select: { variants: true },
    })

    if (!product) {
      return { success: false, error: 'Producto no encontrado.' }
    }

    const parsed = z
      .array(ColorVariantSchema)
      .safeParse(normalizeStoredVariants(product.variants))

    if (!parsed.success) {
      return {
        success: false,
        error:
          'No pudimos leer las variantes guardadas de este producto. Intenta de nuevo.',
      }
    }

    const updatedVariants = parsed.data.map((variant) => {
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
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)
    return { success: true, variants: updatedVariants }
  } catch (error) {
    return failure(error)
  }
}

// 5. Edición inline rápida de precios (precio base / precio por volumen)
const UpdateProductPricesSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  retailPrice: z.number().min(0, 'El precio no puede ser negativo'),
  wholesalePrice: z.number().min(0, 'El precio no puede ser negativo'),
})

export async function updateProductPricesAction(
  productId: string,
  retailPrice: number,
  wholesalePrice: number
): Promise<ActionResult> {
  const parsed = UpdateProductPricesSchema.safeParse({
    productId,
    retailPrice,
    wholesalePrice,
  })

  if (!parsed.success) return validationFailure(parsed.error)

  const data = parsed.data

  try {
    const store = await getAuthorizedStore()

    await prisma.product.updateMany({
      where: { id: data.productId, storeId: store.id },
      data: {
        retailPrice: data.retailPrice,
        wholesalePrice: data.wholesalePrice,
      },
    })

    revalidatePath('/inventario')
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)
    return { success: true }
  } catch (error) {
    return failure(error)
  }
}

// 6. Edición masiva en lote para 30+ modelos (Subir/bajar precio o pausar en grupo)
const BulkUpdateSchema = z
  .object({
    productIds: z
      .array(z.string().min(1))
      .min(1, 'Selecciona al menos un producto.'),
    operation: z.enum(
      ['PRICE_DELTA', 'PRICE_PERCENTAGE', 'SET_ACTIVE', 'SET_INACTIVE'],
      { error: 'La operación masiva no es válida.' }
    ),
    value: z.number().optional(),
  })
  .superRefine((data, ctx) => {
    const needsValue =
      data.operation === 'PRICE_DELTA' ||
      data.operation === 'PRICE_PERCENTAGE'
    if (needsValue && typeof data.value !== 'number') {
      ctx.addIssue({
        code: 'custom',
        message: 'Indica el monto o porcentaje a aplicar.',
      })
    }
  })

export async function bulkUpdateProductsAction(
  input: z.infer<typeof BulkUpdateSchema>
): Promise<ActionResult> {
  const parsed = BulkUpdateSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const { productIds, operation, value } = parsed.data

  try {
    const store = await getAuthorizedStore()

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
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)
    return { success: true }
  } catch (error) {
    return failure(error)
  }
}
