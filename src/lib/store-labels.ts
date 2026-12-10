import { getBusinessPreset } from '@/src/config/business-presets'
import type { BusinessType } from '@/src/generated/prisma'

export interface StoreLabelInfo {
  businessType?: BusinessType | null
  option1Label?: string | null
  option2Label?: string | null
  retailPriceLabel?: string | null
  wholesalePriceLabel?: string | null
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
