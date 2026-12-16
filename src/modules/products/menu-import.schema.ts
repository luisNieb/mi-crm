import { z } from 'zod'

const MAX_CATEGORIES = 40
const MAX_ITEMS_PER_CATEGORY = 150
const MAX_TOTAL_ITEMS = 300
const MAX_VARIANT_GROUPS = 4
const MAX_VARIANT_OPTIONS = 12
const MAX_ADDONS_PER_ITEM = 30

/** Normaliza el nombre de una categoría para compararla sin acentos ni mayúsculas. */
export function normalizeCategoryName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const optionalDescriptionSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string') {
      const trimmed = value.trim()
      return trimmed === '' ? null : trimmed
    }
    return value
  },
  z
    .string()
    .trim()
    .max(500, 'La descripción de un platillo es demasiado larga.')
    .nullable()
    .optional()
)

export const MenuImportVariantOptionSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'La opción de variante necesita un nombre.')
      .max(80, 'El nombre de la opción es demasiado largo.'),
    priceDelta: z.preprocess(
      (value) => (value === null ? undefined : value),
      z
        .number()
        .finite('El aumento de precio no es válido.')
        .min(0, 'El aumento de precio no puede ser negativo.')
        .max(100000, 'El aumento de precio es demasiado alto.')
        .optional()
    ),
  })
  .strict()

export const MenuImportVariantGroupSchema = z
  .object({
    groupName: z
      .string()
      .trim()
      .min(1, 'El grupo de variantes necesita un nombre.')
      .max(60, 'El nombre del grupo es demasiado largo.'),
    options: z
      .array(MenuImportVariantOptionSchema)
      .min(1, 'Cada grupo de variantes necesita al menos una opción.')
      .max(MAX_VARIANT_OPTIONS, 'Un grupo tiene demasiadas opciones.'),
  })
  .strict()

export const MenuImportAddonSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'El extra necesita un nombre.')
      .max(80, 'El nombre del extra es demasiado largo.'),
    price: z.preprocess(
      (value) => (value === null || value === undefined ? 0 : value),
      z
        .number()
        .finite('El precio del extra no es válido.')
        .min(0, 'El precio del extra no puede ser negativo.')
        .max(100000, 'El precio del extra es demasiado alto.')
    ),
  })
  .strict()

export const MenuImportItemSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'El platillo necesita un nombre.')
      .max(140, 'El nombre del platillo es demasiado largo.'),
    description: optionalDescriptionSchema,
    price: z
      .number()
      .finite('El precio no es válido.')
      .min(0, 'El precio no puede ser negativo.')
      .max(1000000, 'El precio es demasiado alto.'),
    variants: z.preprocess(
      (value) => (value === null ? [] : value),
      z
        .array(MenuImportVariantGroupSchema)
        .max(MAX_VARIANT_GROUPS, 'Un platillo tiene demasiados grupos de variantes.')
        .optional()
    ),
    addons: z.preprocess(
      (value) => (value === null || value === undefined ? [] : value),
      z
        .array(MenuImportAddonSchema)
        .max(MAX_ADDONS_PER_ITEM, 'Un platillo tiene demasiados extras.')
        .optional()
    ),
  })
  .strict()

export const MenuImportCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'La categoría necesita un nombre.')
      .max(80, 'El nombre de la categoría es demasiado largo.'),
    items: z
      .array(MenuImportItemSchema)
      .min(1, 'Cada categoría debe incluir al menos un platillo.')
      .max(MAX_ITEMS_PER_CATEGORY, 'Una categoría tiene demasiados platillos.'),
  })
  .strict()

export const ExtractedMenuSchema = z
  .object({
    categories: z
      .array(MenuImportCategorySchema)
      .min(1, 'No se detectaron platillos en las fotos. Intenta con fotos más claras.')
      .max(MAX_CATEGORIES, 'El menú tiene demasiadas categorías.'),
  })
  .strict()
  .superRefine((menu, ctx) => {
    const totalItems = menu.categories.reduce(
      (sum, category) => sum + category.items.length,
      0
    )
    if (totalItems > MAX_TOTAL_ITEMS) {
      ctx.addIssue({
        code: 'custom',
        message: 'El menú tiene demasiados platillos para importar a la vez.',
      })
    }
  })

/** Lista revisada que envía el modal antes de crear los productos. */
export const BulkCreateMenuProductsSchema = ExtractedMenuSchema

export const ExtractMenuImagesSchema = z
  .object({
    images: z
      .array(
        z
          .object({
            base64: z
              .string()
              .min(10, 'La imagen no es válida.')
              .max(8_000_000, 'La imagen es demasiado pesada.'),
            mimeType: z.enum(['image/jpeg', 'image/webp'], {
              error: 'Formato de imagen no soportado.',
            }),
          })
          .strict()
      )
      .min(1, 'Sube al menos una foto del menú.')
      .max(3, 'Puedes analizar hasta 3 fotos del menú a la vez.'),
  })
  .strict()

export type MenuImportAddon = z.infer<typeof MenuImportAddonSchema>
export type MenuImportVariantOption = z.infer<
  typeof MenuImportVariantOptionSchema
>
export type MenuImportVariantGroup = z.infer<typeof MenuImportVariantGroupSchema>
export type MenuImportItem = z.infer<typeof MenuImportItemSchema>
export type MenuImportCategory = z.infer<typeof MenuImportCategorySchema>
export type ExtractedMenu = z.infer<typeof ExtractedMenuSchema>
export type BulkCreateMenuProductsInput = z.infer<
  typeof BulkCreateMenuProductsSchema
>
export type ExtractMenuImagesInput = z.infer<typeof ExtractMenuImagesSchema>
export type MenuImagePayload = ExtractMenuImagesInput['images'][number]
