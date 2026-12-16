'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import type { Prisma } from '@/src/generated/prisma'
import { prisma } from '@/src/lib/prisma'
import { getCurrentUser } from '@/src/lib/auth'
import { formatAiErrorMessage } from '@/src/lib/ai-errors'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'

import {
  BulkCreateMenuProductsSchema,
  ExtractMenuImagesSchema,
  normalizeCategoryName,
  type ExtractedMenu,
  type ExtractMenuImagesInput,
} from './menu-import.schema'
import {
  buildMenuProductAddons,
  buildMenuProductVariants,
} from './menu-import.mapper'
import {
  extractMenuFromImages,
  MenuImportFormatError,
} from './menu-import.service'

const DEFAULT_ACTION_ERROR =
  'No pudimos completar la acción. Revisa tu conexión e intenta de nuevo.'

export type ExtractMenuFromImageResult =
  | { success: true; menu: ExtractedMenu }
  | { success: false; error: string }

export type BulkCreateMenuProductsResult =
  | {
      success: true
      createdProducts: number
      createdCategories: number
      totalCategories: number
    }
  | { success: false; error: string }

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

function validationFailure(error: z.ZodError): { success: false; error: string } {
  return {
    success: false,
    error: error.issues[0]?.message || 'Revisa los datos e intenta de nuevo.',
  }
}

async function getAuthorizedCatalogStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) throw new Error('No autorizado')

  assertStorePermission(user.storeRole, 'manageCatalog')
  const { store } = await assertStoreOperational(user.store.id)
  return store
}

/**
 * Analiza de 1 a 3 fotos de menú con Gemini y devuelve los platillos
 * detectados. Las fotos nunca se suben a Cloudinary ni se guardan.
 */
export async function extractMenuFromImageAction(
  input: ExtractMenuImagesInput
): Promise<ExtractMenuFromImageResult> {
  const parsed = ExtractMenuImagesSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  try {
    const store = await getAuthorizedCatalogStore()
    const menu = await extractMenuFromImages({
      images: parsed.data.images,
      storeName: store.name,
      businessType: store.businessType,
    })
    return { success: true, menu }
  } catch (error) {
    console.error('[MENU_IMPORT_EXTRACT_ERROR]:', error)
    if (error instanceof MenuImportFormatError) {
      return { success: false, error: error.message }
    }
    return { success: false, error: formatAiErrorMessage(error) }
  }
}

/**
 * Crea en una sola transacción todos los platillos revisados, emparejando o
 * creando las categorías normalizadas de la tienda en el orden del menú.
 */
export async function bulkCreateMenuProductsAction(
  input: unknown
): Promise<BulkCreateMenuProductsResult> {
  const parsed = BulkCreateMenuProductsSchema.safeParse(input)
  if (!parsed.success) return validationFailure(parsed.error)

  const menu = parsed.data

  try {
    const store = await getAuthorizedCatalogStore()

    const result = await prisma.$transaction(async (tx) => {
      const [existingCategories, existingProductCategoryRows] =
        await Promise.all([
          tx.category.findMany({
            where: { storeId: store.id },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            select: {
              id: true,
              name: true,
              normalizedName: true,
              sortOrder: true,
            },
          }),
          tx.product.findMany({
            where: {
              storeId: store.id,
              isInternalSupply: false,
              category: { not: null },
            },
            distinct: ['category'],
            select: { category: true },
          }),
        ])

      const categoryByNormalizedName = new Map(
        existingCategories.map((category) => [
          category.normalizedName,
          category,
        ])
      )

      // Productos anteriores guardan la categoría como texto libre; si el menú
      // usa la misma categoría normalizada, respetamos su nombre ya existente.
      const legacyCategoryNameByNormalized = new Map<string, string>()
      for (const row of existingProductCategoryRows) {
        const legacyName = row.category?.trim()
        if (!legacyName) continue
        const normalizedLegacy = normalizeCategoryName(legacyName)
        if (!legacyCategoryNameByNormalized.has(normalizedLegacy)) {
          legacyCategoryNameByNormalized.set(normalizedLegacy, legacyName)
        }
      }

      let nextSortOrder =
        existingCategories.reduce(
          (max, category) => Math.max(max, category.sortOrder),
          -1
        ) + 1
      let createdCategories = 0
      let createdProducts = 0
      const totalCategories = new Set(categoryByNormalizedName.keys())

      for (const category of menu.categories) {
        const displayName =
          legacyCategoryNameByNormalized.get(
            normalizeCategoryName(category.name)
          ) ?? category.name.trim()
        const normalizedName = normalizeCategoryName(displayName)

        let categoryRecord = categoryByNormalizedName.get(normalizedName)
        if (!categoryRecord) {
          const created = await tx.category.create({
            data: {
              storeId: store.id,
              name: displayName,
              normalizedName,
              sortOrder: nextSortOrder,
            },
            select: {
              id: true,
              name: true,
              normalizedName: true,
              sortOrder: true,
            },
          })
          categoryRecord = created
          categoryByNormalizedName.set(normalizedName, created)
          totalCategories.add(normalizedName)
          nextSortOrder += 1
          createdCategories += 1
        }

        const productCategoryName = categoryRecord.name

        for (const item of category.items) {
          const variants = buildMenuProductVariants(item)
          const addons = buildMenuProductAddons(item)

          await tx.product.create({
            data: {
              storeId: store.id,
              name: item.name.trim(),
              description: item.description?.trim() || null,
              category: productCategoryName,
              retailPrice: item.price,
              wholesalePrice: 0,
              originalImage: null,
              processedImage: null,
              secondaryImageUrl: null,
              variants: variants as unknown as Prisma.InputJsonValue,
              trackStock: false,
              isActive: true,
              ...(addons.length > 0
                ? {
                    addons: {
                      create: addons.map((addon, index) => ({
                        name: addon.name,
                        price: addon.price,
                        isAvailable: addon.isAvailable,
                        sortOrder: index,
                      })),
                    },
                  }
                : {}),
            },
          })
          createdProducts += 1
        }
      }

      return {
        createdProducts,
        createdCategories,
        totalCategories: totalCategories.size,
      }
    })

    revalidatePath('/productos')
    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)

    return { success: true, ...result }
  } catch (error) {
    console.error('[MENU_IMPORT_BULK_CREATE_ERROR]:', error)
    return { success: false, error: failureMessage(error) }
  }
}
