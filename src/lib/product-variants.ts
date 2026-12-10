import type { BusinessType } from '@/src/generated/prisma'
import type { ColorVariant } from '@/src/types/catalog'

/**
 * Variante de respaldo para giros en los que las opciones son opcionales
 * (alimentos, belleza o comercio general).
 */
export const DEFAULT_PRODUCT_VARIANT: ColorVariant = {
  color: 'Estándar',
  hex: '#111827',
  sizes: [{ size: 'Único', available: true }],
}

/** Giros que pueden publicar un producto sin opciones capturadas. */
const OPTIONAL_VARIANT_BUSINESS_TYPES: readonly BusinessType[] = [
  'FOOD',
  'BEAUTY',
  'GENERAL',
]

export function allowsEmptyVariants(
  businessType?: BusinessType | null
): boolean {
  return !!businessType && OPTIONAL_VARIANT_BUSINESS_TYPES.includes(businessType)
}

/** Copia nueva para no compartir referencias con la constante. */
export function createDefaultVariant(options?: {
  /** Control de existencias activo: arranca con 1 pieza disponible. */
  withStock?: boolean
}): ColorVariant {
  return {
    color: DEFAULT_PRODUCT_VARIANT.color,
    hex: DEFAULT_PRODUCT_VARIANT.hex,
    sizes: DEFAULT_PRODUCT_VARIANT.sizes.map((size) =>
      options?.withStock ? { ...size, stock: 1 } : { ...size }
    ),
  }
}

const EXAMPLE_BY_TYPE: Record<BusinessType, string> = {
  CLOTHING: 'Rojo',
  FOOTWEAR: 'Negro',
  FOOD: 'Fresa',
  BEAUTY: 'Tono claro',
  JEWELRY: 'Oro 18k',
  GENERAL: 'Modelo A',
}

/** Ejemplo de opción 1 según el giro, para los mensajes de ayuda. */
export function variantExample(businessType?: BusinessType | null): string {
  return businessType ? EXAMPLE_BY_TYPE[businessType] ?? 'Rojo' : 'Rojo'
}

/** Mensaje amigable cuando faltan opciones antes de publicar. */
export function missingVariantMessage(
  option1Label: string,
  businessType?: BusinessType | null
): string {
  return `Agrega al menos una opción de ${option1Label} (ej. ${variantExample(
    businessType
  )}) presionando el botón + ${option1Label}.`
}
