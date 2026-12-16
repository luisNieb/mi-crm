import { ensureHex } from '@/src/lib/color-hex'
import { roundUnitPrice } from '@/src/lib/pricing'
import type { ColorVariant, SizeVariant } from '@/src/types/catalog'

import type {
  MenuImportAddon,
  MenuImportItem,
  MenuImportVariantGroup,
} from './menu-import.schema'

const MAX_COMBINED_OPTIONS = 36

type CombinedOption = {
  label: string
  priceDelta: number
}

function optionPriceDelta(delta?: number): number {
  return typeof delta === 'number' && Number.isFinite(delta) && delta > 0
    ? delta
    : 0
}

/** Combina los grupos 2+ en etiquetas de "talla" con su aumento acumulado. */
function combineRemainingGroups(
  groups: MenuImportVariantGroup[]
): CombinedOption[] {
  let combos: CombinedOption[] = [{ label: '', priceDelta: 0 }]

  for (const group of groups) {
    const next: CombinedOption[] = []
    for (const combo of combos) {
      for (const option of group.options) {
        const label = combo.label
          ? `${combo.label} · ${option.name}`
          : option.name
        next.push({
          label,
          priceDelta: combo.priceDelta + optionPriceDelta(option.priceDelta),
        })
        if (next.length >= MAX_COMBINED_OPTIONS) break
      }
      if (next.length >= MAX_COMBINED_OPTIONS) break
    }
    combos = next
  }

  return combos
}

function buildSizeVariant(
  basePrice: number,
  label: string,
  priceDelta: number
): SizeVariant {
  const totalPrice = roundUnitPrice(basePrice + priceDelta)
  return {
    size: label,
    available: true,
    ...(priceDelta > 0 ? { priceOverride: totalPrice } : {}),
  }
}

/**
 * Adapta los grupos de opciones detectados en un menú a la matriz de variantes
 * que ya usan catálogo, POS, mesas y pedidos.
 *
 * - Sin grupos: el producto se vende como platillo único (`variants: []`).
 * - Un grupo: una variante con el nombre del grupo y sus opciones como medidas.
 * - Dos o más grupos: las opciones del primer grupo son las variantes y el
 *   resto se combinan en las medidas, sumando sus diferencias de precio.
 */
export function buildMenuProductVariants(
  item: Pick<MenuImportItem, 'price' | 'variants'>
): ColorVariant[] {
  const groups = (item.variants ?? []).filter(
    (group) => group.options.length > 0
  )
  if (groups.length === 0) return []

  const basePrice = roundUnitPrice(Math.max(0, item.price))

  if (groups.length === 1) {
    const [group] = groups
    return [
      {
        color: group.groupName,
        hex: ensureHex(null, group.groupName),
        sizes: group.options.map((option) =>
          buildSizeVariant(
            basePrice,
            option.name,
            optionPriceDelta(option.priceDelta)
          )
        ),
      },
    ]
  }

  const [firstGroup, ...restGroups] = groups
  const combinedOptions = combineRemainingGroups(restGroups)

  return firstGroup.options.map((colorOption) => {
    const colorDelta = optionPriceDelta(colorOption.priceDelta)
    return {
      color: colorOption.name,
      hex: ensureHex(null, colorOption.name),
      sizes: combinedOptions.map((combined) =>
        buildSizeVariant(
          basePrice,
          combined.label,
          colorDelta + combined.priceDelta
        )
      ),
    }
  })
}

/** Extras detectados en el menú, listos para persistir como ProductAddon. */
export function buildMenuProductAddons(
  item: Pick<MenuImportItem, 'addons'>
): Array<{ name: string; price: number; isAvailable: boolean }> {
  const addons: MenuImportAddon[] = item.addons ?? []
  const seen = new Set<string>()
  const result: Array<{ name: string; price: number; isAvailable: boolean }> = []

  for (const addon of addons) {
    const name = addon.name.trim()
    if (!name) continue
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const rawPrice = Number(addon.price)
    const price =
      Number.isFinite(rawPrice) && rawPrice > 0
        ? roundUnitPrice(rawPrice)
        : 0
    result.push({ name, price, isAvailable: true })
  }

  return result
}
