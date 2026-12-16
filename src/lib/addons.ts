/**
 * Utilidades puras para modificadores / extras con costo adicional.
 * Se comparten entre cliente (catálogo, POS, mesas) y servidor (acciones,
 * cálculo de precios) para no duplicar reglas de negocio.
 */

export interface SelectedAddonSnapshot {
  id: string
  name: string
  price: number
}

export interface ProductAddonOption {
  id: string
  name: string
  price: number
  isAvailable?: boolean
  sortOrder?: number
}

export interface SelectedAddonRef {
  id: string
}

export function roundAddonMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Normaliza el JSON de snapshots guardado en OrderItem / TableSessionItem. */
export function parseSelectedAddonsSnapshot(
  value: unknown
): SelectedAddonSnapshot[] {
  if (!Array.isArray(value)) return []
  const addons: SelectedAddonSnapshot[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const record = entry as Record<string, unknown>
    const id = typeof record.id === 'string' ? record.id.trim() : ''
    const name = typeof record.name === 'string' ? record.name.trim() : ''
    if (!id || !name) continue
    const rawPrice = record.price
    const price =
      typeof rawPrice === 'number'
        ? rawPrice
        : typeof rawPrice === 'string' || typeof rawPrice === 'bigint'
          ? Number(rawPrice)
          : rawPrice && typeof rawPrice === 'object' && 'toString' in rawPrice
            ? Number(rawPrice.toString())
            : 0
    addons.push({
      id,
      name,
      price: Number.isFinite(price) ? roundAddonMoney(Math.max(0, price)) : 0,
    })
  }
  return addons
}

/** Suma de precios de extras por unidad. */
export function getAddonsUnitTotal(
  addons: Array<{ price: number }> | null | undefined
): number {
  if (!addons || addons.length === 0) return 0
  return roundAddonMoney(
    addons.reduce((sum, addon) => {
      const price = Number(addon.price)
      return sum + (Number.isFinite(price) ? Math.max(0, price) : 0)
    }, 0)
  )
}

/** Clave estable para distinguir líneas con distintos extras seleccionados. */
export function getAddonsKey(
  addons: Array<{ id: string }> | null | undefined
): string {
  if (!addons || addons.length === 0) return ''
  return addons
    .map((addon) => addon.id)
    .filter(Boolean)
    .sort()
    .join(',')
}

export function formatAddonPrice(price: number): string {
  const value = Number.isFinite(price) ? Math.max(0, price) : 0
  return `+$${value.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** Etiqueta compacta: `+ Extra pepperoni ($15.00), + Extra salsa ($10.00)` */
export function formatSelectedAddonsInline(
  addons: Array<{ name?: string | null; price?: number | null }> | null | undefined
): string {
  if (!addons || addons.length === 0) return ''
  return addons
    .map((addon) => {
      const name = addon.name?.trim() || 'Extra'
      const rawPrice = Number(addon.price ?? 0)
      const price = Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0
      return `+ ${name} ($${price.toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })})`
    })
    .join(', ')
}

/**
 * Resuelve los IDs enviados por el cliente contra los extras reales del
 * producto en base de datos. Ignora nombre/precio del cliente y devuelve el
 * snapshot inmutable con la verdad del servidor.
 */
export function resolveAddonSnapshots(
  availableAddons: Array<{
    id: string
    name: string
    price: number | string | { toString(): string }
    isAvailable?: boolean
  }>,
  requested: Array<{ id: string }> | null | undefined,
  productName?: string
): { ok: true; addons: SelectedAddonSnapshot[] } | { ok: false; error: string } {
  if (!requested || requested.length === 0) {
    return { ok: true, addons: [] }
  }

  const byId = new Map(
    availableAddons.map((addon) => [
      addon.id,
      {
        id: addon.id,
        name: addon.name,
        price: Number(addon.price),
        isAvailable: addon.isAvailable !== false,
      },
    ])
  )

  const seen = new Set<string>()
  const addons: SelectedAddonSnapshot[] = []

  for (const entry of requested) {
    const id = typeof entry?.id === 'string' ? entry.id.trim() : ''
    if (!id || seen.has(id)) continue
    seen.add(id)

    const addon = byId.get(id)
    if (!addon || !addon.isAvailable) {
      const productSuffix = productName ? ` para "${productName}"` : ''
      return {
        ok: false,
        error: `Uno de los extras seleccionados${productSuffix} ya no está disponible.`,
      }
    }

    const price = Number.isFinite(addon.price)
      ? roundAddonMoney(Math.max(0, addon.price))
      : 0
    addons.push({ id: addon.id, name: addon.name, price })
  }

  return { ok: true, addons }
}
