'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import type { Prisma } from '@/src/generated/prisma'
import { getCurrentUser } from '@/src/lib/auth'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { prisma } from '@/src/lib/prisma'
import { ProductAddonDraftSchema, type ColorVariant } from '@/src/types/catalog'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'

import { getRawTotalProductStock } from './stock.service'
import type {
  CreateInventoryItemActionResult,
  CreateInventoryItemInput,
  ProductAddonInput,
  ProductAddonRecord,
  RestockProductActionResult,
  RestockProductInput,
  UpdateProductAddonsActionResult,
} from './inventory.types'

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

async function getAuthorizedInventoryStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }

  assertStorePermission(user.storeRole, 'manageCatalog')
  const { store } = await assertStoreOperational(user.store.id)
  return store
}

const nullableImageUrl = z.preprocess(
  (value) => {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      return trimmed === '' ? null : trimmed
    }
    if (value === undefined) return null
    return value
  },
  z.string().url('La imagen no es válida.').nullable()
)

const CreateInventoryItemBaseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Escribe el nombre del producto o insumo.')
    .max(120, 'El nombre es demasiado largo.'),
  description: z
    .string()
    .trim()
    .max(500, 'La descripción es demasiado larga.')
    .optional()
    .nullable(),
  category: z
    .string()
    .trim()
    .max(80, 'La categoría es demasiado larga.')
    .optional()
    .nullable(),
  isInternalSupply: z.boolean(),
  retailPrice: z
    .number()
    .finite('El precio no es válido.')
    .nonnegative('El precio no puede ser negativo.')
    .optional(),
  wholesalePrice: z
    .number()
    .finite('El precio no es válido.')
    .nonnegative('El precio no puede ser negativo.')
    .optional(),
  originalImage: nullableImageUrl.optional(),
  processedImage: nullableImageUrl.optional(),
  trackStock: z.boolean().default(true),
  lowStockThreshold: z
    .number()
    .int('El umbral debe ser un número entero.')
    .min(0, 'El umbral no puede ser negativo.')
    .max(99999, 'El umbral es demasiado alto.')
    .optional()
    .nullable(),
  initialStock: z
    .number()
    .int('La cantidad inicial debe ser un número entero.')
    .min(0, 'La cantidad inicial no puede ser negativa.')
    .optional(),
  initialTotalCost: z
    .number()
    .finite('El costo inicial no es válido.')
    .nonnegative('El costo inicial no puede ser negativo.')
    .optional(),
  deductInitialCostFromCash: z.boolean().optional().default(false),
  addons: z
    .array(ProductAddonDraftSchema)
    .max(40, 'Un producto tiene demasiados extras.')
    .optional()
    .default([]),
})

// Los insumos internos nunca persisten ni validan imágenes ni extras:
// cualquier dato enviado por el cliente se ignora antes de guardar.
const CreateInventoryItemSchema = z.preprocess((input) => {
  if (
    input &&
    typeof input === 'object' &&
    (input as { isInternalSupply?: unknown }).isInternalSupply === true
  ) {
    return {
      ...(input as Record<string, unknown>),
      originalImage: null,
      processedImage: null,
      addons: [],
    }
  }
  return input
}, CreateInventoryItemBaseSchema)

export async function createInventoryItemAction(
  input: CreateInventoryItemInput
): Promise<CreateInventoryItemActionResult> {
  const parsed = CreateInventoryItemSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Revisa los datos e intenta de nuevo.',
    }
  }

  const data = parsed.data
  const initialStock = data.trackStock ? Math.floor(data.initialStock ?? 0) : 0
  const initialTotalCost = roundCurrency(data.initialTotalCost ?? 0)
  const hasInitialCost = typeof data.initialTotalCost === 'number'
  const deductInitialCost =
    Boolean(data.deductInitialCostFromCash) && initialTotalCost > 0

  if (initialTotalCost > 0 && initialStock <= 0) {
    return {
      success: false,
      error: 'Indica una cantidad inicial mayor a 0 para registrar la inversión.',
    }
  }

  if (deductInitialCost && !data.trackStock) {
    return {
      success: false,
      error: 'Activa el control de existencias para registrar una compra inicial.',
    }
  }

  try {
    const store = await getAuthorizedInventoryStore()

    const retailPrice = data.isInternalSupply ? 0 : roundCurrency(data.retailPrice ?? 0)
    const wholesalePrice = data.isInternalSupply
      ? 0
      : roundCurrency(data.wholesalePrice ?? 0)
    const computedUnitCost =
      initialStock > 0 && hasInitialCost
        ? roundCurrency(initialTotalCost / initialStock)
        : null

    const variantStock = data.trackStock ? initialStock : 0
    const variants: ColorVariant[] = [
      {
        color: 'Estándar',
        hex: '#111827',
        sizes: [
          {
            size: 'Único',
            available: data.trackStock ? variantStock > 0 : true,
            stock: variantStock,
            priceOverride: null,
          },
        ],
      },
    ]

    const result = await prisma.$transaction(async (tx) => {
      let openShiftId: string | null = null

      if (deductInitialCost) {
        const openShift = await tx.cashShift.findFirst({
          where: { storeId: store.id, status: 'OPEN' },
          orderBy: { openedAt: 'desc' },
          select: { id: true },
        })
        if (!openShift) {
          throw new Error(
            'No hay un turno de caja abierto para descontar la compra inicial.'
          )
        }
        openShiftId = openShift.id
      }

      const addonsForCreate = data.isInternalSupply
        ? []
        : data.addons
            .map((addon) => ({
              name: addon.name.trim(),
              price: roundCurrency(Math.max(0, addon.price)),
              isAvailable: addon.isAvailable ?? true,
            }))
            .filter((addon) => addon.name.length > 0)

      const product = await tx.product.create({
        data: {
          storeId: store.id,
          name: data.name,
          description: data.description?.trim() || null,
          category: data.category?.trim() || null,
          retailPrice,
          wholesalePrice,
          originalImage: data.isInternalSupply ? null : (data.originalImage ?? null),
          processedImage: data.isInternalSupply ? null : (data.processedImage ?? null),
          secondaryImageUrl: null,
          variants: variants as unknown as Prisma.InputJsonValue,
          isInternalSupply: data.isInternalSupply,
          unitCost: computedUnitCost,
          lowStockThreshold: data.lowStockThreshold ?? null,
          trackStock: data.trackStock,
          isActive: true,
          ...(addonsForCreate.length > 0
            ? {
                addons: {
                  create: addonsForCreate.map((addon, index) => ({
                    name: addon.name,
                    price: addon.price,
                    isAvailable: addon.isAvailable,
                    sortOrder: index,
                  })),
                },
              }
            : {}),
        },
        select: { id: true },
      })

      if (initialStock > 0) {
        const restockTotalCost = hasInitialCost ? initialTotalCost : 0
        await tx.inventoryRestock.create({
          data: {
            storeId: store.id,
            productId: product.id,
            quantityAdded: initialStock,
            totalCost: restockTotalCost,
            unitCost:
              initialStock > 0
                ? roundCurrency(restockTotalCost / initialStock)
                : 0,
            deductedFromCash: deductInitialCost,
            cashSessionId: deductInitialCost ? openShiftId : null,
            isInitial: true,
            notes: 'Alta inicial de inventario',
          },
        })

        if (deductInitialCost && openShiftId && restockTotalCost > 0) {
          await tx.cashMovement.create({
            data: {
              shiftId: openShiftId,
              type: 'OUT',
              amount: restockTotalCost,
              reason: `Compra inicial: ${data.name} (x${initialStock})`,
            },
          })
        }
      }

      return product
    })

    revalidatePath('/inventario')
    revalidatePath('/caja')
    revalidatePath('/dashboard')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath(`/${store.slug}`)

    return { success: true, productId: result.id }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo crear el producto o insumo.',
    }
  }
}

const RestockProductSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  quantityAdded: z
    .number()
    .int('La cantidad debe ser un número entero.')
    .positive('La cantidad debe ser mayor a 0.'),
  totalCost: z
    .number()
    .finite('El costo no es válido.')
    .nonnegative('El costo no puede ser negativo.'),
  notes: z
    .string()
    .trim()
    .max(300, 'Las notas son demasiado largas.')
    .optional()
    .nullable(),
  deductFromCash: z.boolean().optional().default(false),
  color: z.string().trim().max(80).optional().nullable(),
  size: z.string().trim().max(80).optional().nullable(),
})

export async function restockProductAction(
  input: RestockProductInput
): Promise<RestockProductActionResult> {
  const parsed = RestockProductSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Revisa los datos e intenta de nuevo.',
    }
  }

  const data = parsed.data
  const quantity = Math.floor(data.quantityAdded)
  const totalCost = roundCurrency(data.totalCost)
  const unitCost = roundCurrency(totalCost / quantity)
  const deductFromCash = Boolean(data.deductFromCash) && totalCost > 0

  try {
    const store = await getAuthorizedInventoryStore()

    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: data.productId, storeId: store.id },
        select: {
          id: true,
          name: true,
          variants: true,
          trackStock: true,
          isInternalSupply: true,
        },
      })
      if (!product) {
        throw new Error('Producto o insumo no encontrado.')
      }

      let openShiftId: string | null = null
      if (deductFromCash) {
        const openShift = await tx.cashShift.findFirst({
          where: { storeId: store.id, status: 'OPEN' },
          orderBy: { openedAt: 'desc' },
          select: { id: true },
        })
        if (!openShift) {
          throw new Error(
            'No hay un turno de caja abierto para descontar la compra.'
          )
        }
        openShiftId = openShift.id
      }

      const variants = normalizeStoredVariants(product.variants)
      const normalizedColor = data.color?.trim().toLowerCase() || ''
      const normalizedSize = data.size?.trim().toLowerCase() || ''

      if (variants.length === 0) {
        variants.push({
          color: 'Estándar',
          hex: '#111827',
          sizes: [
            {
              size: 'Único',
              available: true,
              stock: quantity,
              priceOverride: null,
            },
          ],
        })
      } else {
        const variant = normalizedColor
          ? variants.find(
              (item) => item.color.trim().toLowerCase() === normalizedColor
            )
          : variants[0]

        if (!variant) {
          throw new Error('La variante seleccionada no existe.')
        }

        if (variant.sizes.length === 0) {
          variant.sizes.push({
            size: 'Único',
            available: true,
            stock: quantity,
            priceOverride: null,
          })
        } else {
          const sizeObj = normalizedSize
            ? variant.sizes.find(
                (item) => item.size.trim().toLowerCase() === normalizedSize
              )
            : variant.sizes[0]

          if (!sizeObj) {
            throw new Error('La variante seleccionada no existe.')
          }

          const currentStock =
            typeof sizeObj.stock === 'number' ? Math.max(0, sizeObj.stock) : 0
          sizeObj.stock = currentStock + quantity
          sizeObj.available = true
        }
      }

      await tx.product.update({
        where: { id: product.id },
        data: {
          variants: variants as unknown as Prisma.InputJsonValue,
          unitCost,
        },
      })

      const restock = await tx.inventoryRestock.create({
        data: {
          storeId: store.id,
          productId: product.id,
          quantityAdded: quantity,
          totalCost,
          unitCost,
          deductedFromCash: deductFromCash,
          cashSessionId: deductFromCash ? openShiftId : null,
          isInitial: false,
          notes: data.notes?.trim() || null,
        },
        select: { id: true },
      })

      if (deductFromCash && openShiftId && totalCost > 0) {
        await tx.cashMovement.create({
          data: {
            shiftId: openShiftId,
            type: 'OUT',
            amount: totalCost,
            reason: `Reabastecimiento: ${product.name} (x${quantity})`,
          },
        })
      }

      return {
        restockId: restock.id,
        newTotalStock: getRawTotalProductStock(variants),
      }
    })

    revalidatePath('/inventario')
    revalidatePath('/caja')
    revalidatePath('/dashboard')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath(`/${store.slug}`)

    return {
      success: true,
      restockId: result.restockId,
      newTotalStock: result.newTotalStock,
      unitCost,
    }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : 'No se pudo reabastecer el producto.',
    }
  }
}

const UpdateProductAddonsSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  addons: z
    .array(ProductAddonDraftSchema)
    .max(40, 'Un producto tiene demasiados extras.')
    .default([]),
})

/**
 * Sincroniza la lista completa de extras de un producto de venta en una sola
 * transacción: actualiza existentes por id, crea nuevos y elimina los quitados.
 * El orden enviado se guarda en `sortOrder`.
 */
export async function updateProductAddonsAction(input: {
  productId: string
  addons: ProductAddonInput[]
}): Promise<UpdateProductAddonsActionResult> {
  const parsed = UpdateProductAddonsSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      error:
        parsed.error.issues[0]?.message ||
        'Revisa los datos e intenta de nuevo.',
    }
  }

  try {
    const store = await getAuthorizedInventoryStore()
    const product = await prisma.product.findFirst({
      where: { id: parsed.data.productId, storeId: store.id },
      select: { id: true, isInternalSupply: true },
    })
    if (!product) {
      return { success: false, error: 'Producto no encontrado.' }
    }
    if (product.isInternalSupply) {
      return {
        success: false,
        error: 'Los insumos internos no pueden tener extras.',
      }
    }

    const normalizedAddons = parsed.data.addons
      .map((addon, index) => ({
        id: addon.id,
        name: addon.name.trim(),
        price: roundCurrency(Math.max(0, addon.price)),
        isAvailable: addon.isAvailable ?? true,
        sortOrder: index,
      }))
      .filter((addon) => addon.name.length > 0)

    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.productAddon.findMany({
        where: { productId: product.id },
        select: { id: true },
      })
      const existingIds = new Set(existing.map((addon) => addon.id))
      const keptIds = new Set(
        normalizedAddons
          .map((addon) => addon.id)
          .filter((id): id is string => Boolean(id && existingIds.has(id)))
      )

      if (keptIds.size < existingIds.size) {
        await tx.productAddon.deleteMany({
          where: {
            productId: product.id,
            id: { notIn: Array.from(keptIds) },
          },
        })
      }

      const result: ProductAddonRecord[] = []
      for (const addon of normalizedAddons) {
        if (addon.id && existingIds.has(addon.id)) {
          const updated = await tx.productAddon.update({
            where: { id: addon.id },
            data: {
              name: addon.name,
              price: addon.price,
              isAvailable: addon.isAvailable,
              sortOrder: addon.sortOrder,
            },
          })
          result.push({
            id: updated.id,
            name: updated.name,
            price: Number(updated.price),
            isAvailable: updated.isAvailable,
            sortOrder: updated.sortOrder,
          })
        } else {
          const created = await tx.productAddon.create({
            data: {
              productId: product.id,
              name: addon.name,
              price: addon.price,
              isAvailable: addon.isAvailable,
              sortOrder: addon.sortOrder,
            },
          })
          result.push({
            id: created.id,
            name: created.name,
            price: Number(created.price),
            isAvailable: created.isAvailable,
            sortOrder: created.sortOrder,
          })
        }
      }

      return result
    })

    revalidatePath('/inventario')
    revalidatePath('/vender')
    revalidatePath('/mesas')
    revalidatePath('/pedidos')
    revalidatePath('/dashboard')
    revalidatePath(`/${store.slug}`)

    return { success: true, addons: saved }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error ? err.message : 'No se pudieron guardar los extras.',
    }
  }
}
