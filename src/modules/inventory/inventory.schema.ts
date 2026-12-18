import { z } from 'zod'

export const MAX_PRODUCT_NAME_LENGTH = 120
export const MAX_PRODUCT_DESCRIPTION_LENGTH = 500

export const ProductNameSchema = z
  .string()
  .trim()
  .min(1, 'Escribe el nombre del producto o insumo.')
  .max(
    MAX_PRODUCT_NAME_LENGTH,
    `El nombre no puede superar los ${MAX_PRODUCT_NAME_LENGTH} caracteres.`
  )

export const ProductDescriptionSchema = z
  .string()
  .trim()
  .max(
    MAX_PRODUCT_DESCRIPTION_LENGTH,
    `La descripción no puede superar los ${MAX_PRODUCT_DESCRIPTION_LENGTH} caracteres.`
  )
  .optional()
  .nullable()
  .transform((value) => {
    const trimmed = value?.trim()
    return trimmed ? trimmed : null
  })

export const UpdateProductDetailsSchema = z.object({
  productId: z.string().min(1, 'Producto inválido.'),
  name: ProductNameSchema,
  description: ProductDescriptionSchema,
  trackStock: z.boolean({ error: 'El tipo de inventario no es válido.' }),
})

export type UpdateProductDetailsInput = z.input<
  typeof UpdateProductDetailsSchema
>
