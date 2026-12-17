export type SearchParamValue = string | string[] | undefined

/** Toma el primer valor cuando Next entrega un parámetro repetido. */
export function firstSearchParam(value: SearchParamValue): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

/** Convierte un parámetro de URL en una página válida (enteros >= 1). */
export function parsePageParam(value: SearchParamValue, fallback = 1): number {
  const raw = firstSearchParam(value)
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.floor(parsed)
}

/**
 * Limita el tamaño de página a una lista blanca para evitar consultas
 * arbitrariamente grandes desde la URL.
 */
export function parseLimitParam(
  value: SearchParamValue,
  allowed: readonly number[],
  fallback: number
): number {
  const raw = firstSearchParam(value)
  const parsed = raw ? Number.parseInt(raw, 10) : Number.NaN
  if (!Number.isFinite(parsed) || !allowed.includes(parsed)) return fallback
  return parsed
}
