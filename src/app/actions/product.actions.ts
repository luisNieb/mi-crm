'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import type { Prisma } from '@/src/generated/prisma'
import { prisma } from '@/src/lib/prisma'
import { ColorVariantSchema, ParsedProductSchema } from '@/src/types/catalog'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { normalizePriceOverride } from '@/src/lib/pricing'
import {
  deleteCloudinaryImageByUrl,
  extractCloudinaryPublicId,
} from '@/src/lib/cloudinary'
import { getCurrentUser } from '@/src/lib/auth'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'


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

// Helper para obtener la tienda activa verificada y operativa (incluye validación de prueba gratuita)
async function getAuthorizedStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) throw new Error('No autorizado')

  assertStorePermission(user, 'products')
  const { store } = await assertStoreOperational(user.store.id)
  return store
}

const nullableImageUrlSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      return trimmed === '' ? null : trimmed
    }
    return value
  },
  z.string().url('La imagen no es válida.').nullable()
)

// 1. Guardar nuevo producto generado por IA (o manual)
const CreateProductInputSchema = ParsedProductSchema.extend({
  originalImage: z.string().url(),
  processedImage: z.string().url(),
  secondaryImageUrl: nullableImageUrlSchema.optional(),
  trackStock: z.boolean().optional().default(true),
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
    const productTrackStock = data.trackStock ?? true

    const normalizedVariants = data.variants.map((variant) => ({
      ...variant,
      sizes: variant.sizes.map((sizeObj) => {
        const priceOverride = normalizePriceOverride(sizeObj.priceOverride)

        if (!productTrackStock) {
          return {
            ...sizeObj,
            stock: 0,
            available: true,
            priceOverride,
          }
        }

        if (!store.trackStock) {
          return {
            ...sizeObj,
            priceOverride,
          }
        }

        const cleanStock =
          typeof sizeObj.stock === 'number'
            ? Math.max(0, Math.floor(sizeObj.stock))
            : 0

        return {
          ...sizeObj,
          stock: cleanStock,
          available: cleanStock > 0,
          priceOverride,
        }
      }),
    }))

    const addonsForCreate = (data.addons ?? [])
      .map((addon) => ({
        name: addon.name.trim(),
        price: Math.max(0, Math.round((addon.price + Number.EPSILON) * 100) / 100),
        isAvailable: addon.isAvailable ?? true,
      }))
      .filter((addon) => addon.name.length > 0)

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
        secondaryImageUrl: data.secondaryImageUrl ?? null,
        variants: normalizedVariants,
        trackStock: productTrackStock,
        ...(addonsForCreate.length > 0
          ? {
              addons: {
                create: addonsForCreate.map((addon, index) => ({
                  ...addon,
                  sortOrder: index,
                })),
              },
            }
          : {}),
      },
    })

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)
    return { success: true, productId: product.id }
  } catch (error) {
    return failure(error)
  }
}

// 2. Actualizar las fotografías de un producto existente
const UpdateProductImageSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  imageUrl: z.string().url('La imagen no es válida.').optional(),
  originalImage: z.string().url('La imagen original no es válida.').optional(),
  secondaryImageUrl: nullableImageUrlSchema.optional(),
})

export type UpdateProductImageActionResult = ActionResult<{
  imageUrl: string | null
  secondaryImageUrl: string | null
}>

export async function updateProductImageAction(
  input: z.infer<typeof UpdateProductImageSchema>
): Promise<UpdateProductImageActionResult> {
  const parsed = UpdateProductImageSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const { productId, imageUrl, originalImage, secondaryImageUrl } = parsed.data

  try {
    const store = await getAuthorizedStore()

    const product = await prisma.product.findFirst({
      where: { id: productId, storeId: store.id },
      select: {
        id: true,
        originalImage: true,
        processedImage: true,
        secondaryImageUrl: true,
        isInternalSupply: true,
      },
    })

    if (!product) {
      return { success: false, error: 'Producto no encontrado.' }
    }

    // Los insumos internos no usan imágenes: ignoramos cualquier URL enviada,
    // limpiamos residuos previos y nunca persistimos nuevos assets.
    if (product.isInternalSupply) {
      if (
        product.originalImage ||
        product.processedImage ||
        product.secondaryImageUrl
      ) {
        await prisma.product.update({
          where: { id: product.id },
          data: {
            originalImage: null,
            processedImage: null,
            secondaryImageUrl: null,
          },
        })

        const staleUrls = new Set(
          [
            product.originalImage,
            product.processedImage,
            product.secondaryImageUrl,
          ].filter((url): url is string => Boolean(url))
        )
        for (const url of staleUrls) {
          await deleteCloudinaryImageByUrl(url)
        }
      }

      revalidatePath('/inventario')
      revalidatePath('/vender')
      revalidatePath(`/${store.slug}`)

      return { success: true, imageUrl: null, secondaryImageUrl: null }
    }

    const previousImageUrl = product.processedImage
    const previousOriginalImage = product.originalImage
    const previousSecondaryImageUrl = product.secondaryImageUrl
    const nextImageUrl = imageUrl ?? previousImageUrl
    const nextOriginalImage =
      imageUrl !== undefined && originalImage
        ? originalImage
        : previousOriginalImage
    const nextSecondaryImageUrl =
      secondaryImageUrl === undefined
        ? previousSecondaryImageUrl
        : secondaryImageUrl

    await prisma.product.update({
      where: { id: product.id },
      data: {
        ...(imageUrl !== undefined ? { processedImage: imageUrl } : {}),
        ...(imageUrl !== undefined && originalImage ? { originalImage } : {}),
        ...(secondaryImageUrl !== undefined
          ? { secondaryImageUrl: nextSecondaryImageUrl }
          : {}),
      },
    })

    // Liberamos el espacio de las fotos anteriores solo si realmente cambiaron.
    const staleMainUrls = new Set<string>()
    if (previousImageUrl && previousImageUrl !== nextImageUrl) {
      staleMainUrls.add(previousImageUrl)
    }
    if (
      previousOriginalImage &&
      previousOriginalImage !== nextOriginalImage &&
      previousOriginalImage !== nextImageUrl
    ) {
      staleMainUrls.add(previousOriginalImage)
    }
    for (const staleUrl of staleMainUrls) {
      await deleteCloudinaryImageByUrl(staleUrl)
    }

    if (
      previousSecondaryImageUrl &&
      previousSecondaryImageUrl !== nextSecondaryImageUrl
    ) {
      await deleteCloudinaryImageByUrl(previousSecondaryImageUrl)
    }

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath(`/${store.slug}`)

    return {
      success: true,
      imageUrl: nextImageUrl,
      secondaryImageUrl: nextSecondaryImageUrl,
    }
  } catch (error) {
    return failure(error)
  }
}

/**
 * Limpia una imagen temporal subida durante el alta/edición de un producto que
 * el usuario reemplazó o descartó antes de publicar. Nunca elimina una imagen
 * que ya está persistida en algún producto de la tienda.
 */
export async function discardUnsavedProductImageAction(
  imageUrl: string
): Promise<ActionResult> {
  try {
    const parsed = z
      .string()
      .url('La imagen no es válida.')
      .safeParse(imageUrl)
    if (!parsed.success) return validationFailure(parsed.error)

    const store = await getAuthorizedStore()
    const publicId = extractCloudinaryPublicId(parsed.data)
    const expectedPrefix = `catalogo-expres/${store.slug}/`

    if (!publicId || !publicId.startsWith(expectedPrefix)) {
      return { success: false, error: 'La imagen no pertenece a esta tienda.' }
    }

    const storeImages = await prisma.product.findMany({
      where: { storeId: store.id },
      select: {
        processedImage: true,
        originalImage: true,
        secondaryImageUrl: true,
      },
    })

    const isAlreadyPersisted = storeImages.some((product) =>
      [
        product.processedImage,
        product.originalImage,
        product.secondaryImageUrl,
      ].some((url) => extractCloudinaryPublicId(url) === publicId)
    )

    if (isAlreadyPersisted) {
      return { success: true }
    }

    await deleteCloudinaryImageByUrl(parsed.data)
    return { success: true }
  } catch (error) {
    return failure(error)
  }
}

// 2.5. Eliminar un producto y liberar sus imágenes de Cloudinary
export async function deleteProductAction(
  productId: string
): Promise<ActionResult> {
  const parsed = z
    .object({ productId: z.string().min(1, 'Producto inválido.') })
    .safeParse({ productId })
  if (!parsed.success) return validationFailure(parsed.error)

  try {
    const store = await getAuthorizedStore()
    const product = await prisma.product.findFirst({
      where: { id: parsed.data.productId, storeId: store.id },
      select: {
        id: true,
        processedImage: true,
        originalImage: true,
        secondaryImageUrl: true,
      },
    })

    if (!product) {
      return { success: false, error: 'Producto no encontrado.' }
    }

    await prisma.product.delete({ where: { id: product.id } })

    const deletedPublicIds = new Set<string>()
    for (const url of [
      product.processedImage,
      product.originalImage,
      product.secondaryImageUrl,
    ]) {
      const publicId = extractCloudinaryPublicId(url)
      if (!publicId || deletedPublicIds.has(publicId)) continue
      deletedPublicIds.add(publicId)
      await deleteCloudinaryImageByUrl(url)
    }

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)

    return { success: true }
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

// 3.5. Activar/desactivar control de existencias por producto
export async function toggleProductTrackStockAction(
  productId: string
): Promise<ActionResult<{ trackStock: boolean }>> {
  try {
    const store = await getAuthorizedStore()

    const product = await prisma.product.findFirst({
      where: { id: productId, storeId: store.id },
      select: { id: true, trackStock: true, variants: true },
    })
    if (!product) {
      return { success: false, error: 'Producto no encontrado.' }
    }

    const nextTrackStock = !product.trackStock
    let nextVariants: Prisma.InputJsonValue | undefined

    if (!nextTrackStock) {
      const normalized = normalizeStoredVariants(product.variants).map(
        (variant) => ({
          ...variant,
          sizes: variant.sizes.map((size) => ({
            ...size,
            available: true,
          })),
        })
      )
      nextVariants = normalized as unknown as Prisma.InputJsonValue
    }

    await prisma.product.update({
      where: { id: product.id },
      data: {
        trackStock: nextTrackStock,
        ...(nextVariants ? { variants: nextVariants } : {}),
      },
    })

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)
    return { success: true, trackStock: nextTrackStock }
  } catch (error) {
    return failure(error)
  }
}

// 3.6. Editar descripción y tipo de inventario (con stock / preparado)
const UpdateProductDetailsSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  description: z
    .string()
    .trim()
    .max(500, 'La descripción no puede superar los 500 caracteres.')
    .optional()
    .nullable(),
  trackStock: z.boolean({ error: 'El tipo de inventario no es válido.' }),
})

export type UpdateProductDetailsResult = ActionResult<{
  description: string | null
  trackStock: boolean
}>

export async function updateProductDetailsAction(input: {
  productId: string
  description: string | null
  trackStock: boolean
}): Promise<UpdateProductDetailsResult> {
  const parsed = UpdateProductDetailsSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const { productId, description, trackStock } = parsed.data
  const nextDescription = description?.trim() || null

  try {
    const store = await getAuthorizedStore()

    const product = await prisma.product.findFirst({
      where: { id: productId, storeId: store.id },
      select: { id: true, trackStock: true, variants: true },
    })
    if (!product) {
      return { success: false, error: 'Producto no encontrado.' }
    }

    // Al pasar a "Preparado / Sin stock" todas las tallas quedan disponibles:
    // el producto se surte al momento y no depende de existencias.
    let nextVariants: Prisma.InputJsonValue | undefined
    if (product.trackStock && !trackStock) {
      const normalized = normalizeStoredVariants(product.variants).map(
        (variant) => ({
          ...variant,
          sizes: variant.sizes.map((size) => ({
            ...size,
            available: true,
          })),
        })
      )
      nextVariants = normalized as unknown as Prisma.InputJsonValue
    }

    await prisma.product.update({
      where: { id: product.id },
      data: {
        description: nextDescription,
        trackStock,
        ...(nextVariants ? { variants: nextVariants } : {}),
      },
    })

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath('/pedidos')
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)
    return { success: true, description: nextDescription, trackStock }
  } catch (error) {
    return failure(error)
  }
}

// 3.75. Editar precio específico opcional de una variante/talla
const UpdateVariantPriceSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  colorName: z.string().trim().min(1, 'Opción inválida.'),
  sizeName: z.string().trim().min(1, 'Talla inválida.'),
  priceOverride: z
    .number()
    .finite('El precio no es válido.')
    .nonnegative('El precio no puede ser negativo.')
    .nullable()
    .optional(),
})

export async function updateProductVariantPriceAction(
  productId: string,
  colorName: string,
  sizeName: string,
  priceOverride: number | null
): Promise<ActionResult<{ variants: z.infer<typeof ColorVariantSchema>[] }>> {
  const parsed = UpdateVariantPriceSchema.safeParse({
    productId,
    colorName,
    sizeName,
    priceOverride,
  })
  if (!parsed.success) return validationFailure(parsed.error)

  try {
    const store = await getAuthorizedStore()

    const product = await prisma.product.findFirst({
      where: { id: parsed.data.productId, storeId: store.id },
      select: { id: true, variants: true },
    })
    if (!product) {
      return { success: false, error: 'Producto no encontrado.' }
    }

    const normalizedColor = parsed.data.colorName.trim().toLowerCase()
    const normalizedSize = parsed.data.sizeName.trim().toLowerCase()
    const nextOverride = normalizePriceOverride(parsed.data.priceOverride)
    let found = false

    const updatedVariants = normalizeStoredVariants(product.variants).map(
      (variant) => {
        if (variant.color.trim().toLowerCase() !== normalizedColor) {
          return variant
        }
        return {
          ...variant,
          sizes: variant.sizes.map((sizeObj) => {
            if (sizeObj.size.trim().toLowerCase() !== normalizedSize) {
              return sizeObj
            }
            found = true
            return { ...sizeObj, priceOverride: nextOverride }
          }),
        }
      }
    )

    if (!found) {
      return { success: false, error: 'Variante no encontrada.' }
    }

    await prisma.product.update({
      where: { id: product.id },
      data: {
        variants: updatedVariants as unknown as Prisma.InputJsonValue,
      },
    })

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath('/pedidos')
    revalidatePath(`/${store.slug}`)
    return { success: true, variants: updatedVariants }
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
