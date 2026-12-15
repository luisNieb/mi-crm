import type { ColorVariant } from '@/src/types/catalog'

/**
 * Paleta base para los nombres de color más comunes en el catálogo.
 * Nos permite asignar un hexadecimal legible cuando el nombre viene de un
 * texto libre (ej. "Rojo vino") o cuando Gemini no devuelve el campo hex.
 */
const NAMED_COLORS: Record<string, string> = {
  negro: '#111827',
  blanco: '#FFFFFF',
  gris: '#9CA3AF',
  rojo: '#DC2626',
  vino: '#7F1D1D',
  rosa: '#EC4899',
  rosamexicano: '#E4007C',
  coral: '#F87171',
  naranja: '#F97316',
  amarillo: '#FACC15',
  mostaza: '#CA8A04',
  verde: '#16A34A',
  verdeolivo: '#556B2F',
  verdemilitar: '#4B5320',
  azul: '#2563EB',
  azulmarino: '#1E3A8A',
  celeste: '#7DD3FC',
  turquesa: '#14B8A6',
  morado: '#7C3AED',
  lila: '#C4B5FD',
  beige: '#E7D8C9',
  cafe: '#78350F',
  marron: '#6B4423',
  camel: '#C19A6B',
  dorado: '#D4AF37',
  oro: '#D4AF37',
  oro18k: '#D4AF37',
  plata: '#C0C0C0',
  plata925: '#C0C0C0',
  acero: '#71797E',
  aceroinoxidable: '#71797E',
  cobre: '#B87333',
  transparente: '#E5E7EB',
  multicolor: '#F59E0B',
}

function normalizeColorName(name: string): string {
  const words = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)

  if (words.length === 0) return ''

  // Probamos primero el nombre compuesto (ej. "rosa mexicano") y luego la primera palabra
  const joined = words.join('')
  if (NAMED_COLORS[joined]) return joined
  return words[0]
}

function hslToHex(h: number, s: number, l: number): string {
  const saturation = s / 100
  const lightness = l / 100
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1))
  const match = lightness - chroma / 2
  const [r, g, b] =
    h < 60
      ? [chroma, x, 0]
      : h < 120
        ? [x, chroma, 0]
        : h < 180
          ? [0, chroma, x]
          : h < 240
            ? [0, x, chroma]
            : h < 300
              ? [x, 0, chroma]
              : [chroma, 0, x]

  return (
    '#' +
    [r, g, b]
      .map((channel) =>
        Math.round((channel + match) * 255)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
      .toUpperCase()
  )
}

/**
 * Devuelve un hexadecimal válido para un nombre de color.
 * Para nombres desconocidos genera un tono estable a partir del texto,
 * de modo que "Fucsia" siempre muestre el mismo color.
 */
export function colorNameToHex(name: string): string {
  const key = normalizeColorName(name)
  if (!key) return '#9CA3AF'

  const named = NAMED_COLORS[key]
  if (named) return named

  let hash = 0
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return hslToHex(Math.abs(hash) % 360, 65, 45)
}

const HEX_REGEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

/** Garantiza un hex válido de 6 dígitos: usa el recibido o lo deriva del nombre. */
export function ensureHex(hex: string | null | undefined, colorName: string): string {
  const trimmed = hex?.trim() ?? ''
  if (!HEX_REGEX.test(trimmed)) return colorNameToHex(colorName)

  const normalized = trimmed.toUpperCase()
  if (normalized.length === 4) {
    // "#ABC" -> "#AABBCC"
    return `#${normalized[1]}${normalized[1]}${normalized[2]}${normalized[2]}${normalized[3]}${normalized[3]}`
  }
  return normalized
}

/**
 * Normaliza variantes leídas de la BD. Productos creados antes de existir el
 * campo `hex` llegan sin él, así que lo rellenamos sin tocar los demás datos.
 */
export function normalizeStoredVariants(raw: unknown): ColorVariant[] {
  if (!Array.isArray(raw)) return []

  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((variant) => {
      const color = typeof variant.color === 'string' ? variant.color : 'Único'
      const sizes = Array.isArray(variant.sizes)
        ? variant.sizes
            .filter(
              (size): size is Record<string, unknown> =>
                Boolean(size) && typeof size === 'object'
            )
            .map((size) => ({
              size: typeof size.size === 'string' ? size.size : 'Unitalla',
              available: typeof size.available === 'boolean' ? size.available : true,
              ...(typeof size.stock === 'number' ? { stock: size.stock } : {}),
              ...(typeof size.priceOverride === 'number' &&
              Number.isFinite(size.priceOverride) &&
              size.priceOverride > 0
                ? { priceOverride: size.priceOverride }
                : {}),
            }))
        : []

      return {
        color,
        hex: ensureHex(typeof variant.hex === 'string' ? variant.hex : null, color),
        sizes,
      }
    })
}
