import { z } from 'zod'

export const SizeVariantSchema = z.object({
  size: z
    .string()
    .describe(
      'Talla (ej. S, M, L, Unitalla), número de calzado (ej. 23, 24.5) o medida (ej. 45 cm, Ajustable).'
    ),
  available: z
    .boolean()
    .default(true)
    .describe(
      'Disponibilidad inicial; siempre true al crear un modelo nuevo a menos que el usuario diga lo contrario.'
    ),
  stock: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe(
      'Cantidad de piezas disponibles en existencia si el usuario menciona inventario numérico (ej. "tengo 5 piezas"); omitir si no menciona cantidad.'
    ),
  priceOverride: z
    .number()
    .nonnegative()
    .nullable()
    .optional()
    .describe(
      'Precio específico opcional para esta talla/variante (ej. Grande $80). Null o 0 usa el precio general del producto.'
    ),
})

export const ColorVariantSchema = z.object({
  color: z
    .string()
    .describe(
      'Color de la prenda/calzado o acabado/material en joyería (ej. Negro, Oro 18k, Plata .925).'
    ),
  hex: z.string().describe('Color en hexadecimal'),
  sizes: z
    .array(SizeVariantSchema)
    .min(1, 'Debes agregar al menos una variante antes de publicar.')
    .describe(
      'Lista de tallas, números o medidas disponibles para este color/acabado.'
    ),
})

export const ProductAddonDraftSchema = z.object({
  id: z.string().optional(),
  name: z
    .string()
    .trim()
    .min(1, 'El nombre del extra es obligatorio.')
    .max(80, 'El nombre del extra es demasiado largo.'),
  price: z
    .number()
    .finite('El precio del extra no es válido.')
    .nonnegative('El precio del extra no puede ser negativo.')
    .max(100000, 'El precio del extra es demasiado alto.'),
  isAvailable: z.boolean().default(true),
  sortOrder: z.number().int().optional(),
})

export const ParsedProductSchema = z.object({
  name: z
    .string()
    .describe(
      'Nombre comercial corto y claro del producto (ej. "Conjunto Deportivo Licra Colombiana").'
    ),
  description: z
    .string()
    .describe(
      'Descripción breve y persuasiva (máximo 2 líneas) destacando material, corte o estilo.'
    ),
  category: z
    .string()
    .describe(
      'Categoría general en singular o plural corto (ej. "Conjuntos", "Blusas", "Tenis", "Collares").'
    ),
  retailPrice: z
    .number()
    .nonnegative()
    .describe(
      'Precio de venta al menudeo (1 pieza) en pesos mexicanos. Si solo dan un precio, usa ese mismo.'
    ),
  wholesalePrice: z
    .number()
    .nonnegative()
    .describe(
      'Precio de venta por volumen o paquete en pesos mexicanos. Puede ser 0 si el giro no maneja precio por volumen (ej. alimentos/cafetería). Si no mencionan precio por volumen, usa el mismo que retailPrice.'
    ),
  variants: z
    .array(ColorVariantSchema)
    .min(1, 'Debes agregar al menos una variante antes de publicar.')
    .describe('Matriz de colores/acabados y sus respectivas tallas/números.'),
  addons: z
    .array(ProductAddonDraftSchema)
    .max(40, 'Un producto tiene demasiados extras.')
    .optional()
    .default([])
    .describe(
      'Extras o modificadores opcionales con costo adicional (ej. Extra queso +$15, Orilla de queso +$20, Leche deslactosada $0).'
    ),
})

export type ParsedProduct = z.infer<typeof ParsedProductSchema>
export type ProductAddonDraft = z.infer<typeof ProductAddonDraftSchema>
export type ColorVariant = z.infer<typeof ColorVariantSchema>
export type SizeVariant = z.infer<typeof SizeVariantSchema>