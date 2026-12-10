import { getBusinessPreset } from '@/src/config/business-presets'
import type { BusinessType } from '@/src/generated/prisma'

export interface StoreLabelInfo {
  businessType?: BusinessType | null
  option1Label?: string | null
  option2Label?: string | null
  retailPriceLabel?: string | null
  wholesalePriceLabel?: string | null
}

// Etiquetas genéricas que la migración inicial dejó guardadas en todas las tiendas.
const MIGRATION_RETAIL_LABEL = 'Menudeo'
const MIGRATION_WHOLESALE_LABEL = 'Mayoreo'

export interface StorePriceLabels {
  retailPriceLabel: string
  wholesalePriceLabel: string
}

/**
 * Resuelve las etiquetas de precios del catálogo público.
 * Cuando una tienda de alimentos (FOOD) todavía conserva los valores de
 * migración ("Menudeo" / "Mayoreo"), usamos las etiquetas del preset del giro
 * ("Individual" / "Combo / Paquete"). Un campo vacío también cae al preset.
 */
export function resolvePriceLabels(
  store?: StoreLabelInfo | null
): StorePriceLabels {
  const preset = getBusinessPreset(store?.businessType ?? undefined)
  const isFood = store?.businessType === 'FOOD'

  const retail = store?.retailPriceLabel?.trim()
  const wholesale = store?.wholesalePriceLabel?.trim()

  const isMigrationRetail =
    !!retail && retail.toLowerCase() === MIGRATION_RETAIL_LABEL.toLowerCase()
  const isMigrationWholesale =
    !!wholesale &&
    wholesale.toLowerCase() === MIGRATION_WHOLESALE_LABEL.toLowerCase()

  return {
    retailPriceLabel:
      !retail || (isFood && isMigrationRetail)
        ? preset.retailPriceLabel
        : retail,
    wholesalePriceLabel:
      !wholesale || (isFood && isMigrationWholesale)
        ? preset.wholesalePriceLabel
        : wholesale,
  }
}

/**
 * Resuelve las etiquetas visibles de la tienda con respaldo en el preset del giro.
 * Se usa en las vistas de alta y edición de productos.
 */
export function getStoreLabels(store?: StoreLabelInfo | null) {
  const preset = getBusinessPreset(store?.businessType ?? undefined)
  const isFood = store?.businessType === 'FOOD'

  return {
    opt1: store?.option1Label?.trim() || preset.option1Label,
    opt2: store?.option2Label?.trim() || preset.option2Label,
    retailLabel: store?.retailPriceLabel?.trim() || preset.retailPriceLabel,
    wholesaleLabel:
      store?.wholesalePriceLabel?.trim() || preset.wholesalePriceLabel,
    isFood,
    itemSingular: isFood ? 'producto' : 'modelo',
    itemPlural: isFood ? 'productos' : 'modelos',
    stockUnitPlural: isFood ? 'porciones' : 'piezas',
  }
}
