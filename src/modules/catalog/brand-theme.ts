import type { CSSProperties } from 'react'

export type SurfaceTheme = 'light' | 'dark'
export type MobileColumns = 1 | 2

export const SURFACE_THEMES = [
  { id: 'light', label: 'Claro', description: 'Superficies blancas y luminosas' },
  {
    id: 'dark',
    label: 'Nocturno / Oscuro',
    description: 'Superficies slate-900 con texto claro y bordes sutiles',
  },
] as const

export const MOBILE_COLUMN_OPTIONS: {
  id: MobileColumns
  label: string
  description: string
}[] = [
  { id: 1, label: '1 columna', description: 'Detalle amplio' },
  { id: 2, label: '2 columnas', description: 'Cuadrícula visual' },
]

export const DEFAULT_BRAND_COLOR = '#0f172a'
const DARK_TEXT_COLOR = '#0f172a'
const LIGHT_TEXT_COLOR = '#ffffff'
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/

export const STORE_NAME_COLOR_PRESETS = [
  { id: 'auto', label: 'Automático', hex: null },
  { id: 'white', label: 'Blanco', hex: '#FFFFFF' },
  { id: 'dark', label: 'Oscuro', hex: '#111827' },
] as const

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_REGEX.test(value)
}

/**
 * Normaliza el color personalizado del nombre de la tienda.
 * Devuelve un hex de 6 dígitos en mayúsculas (`#FFFFFF`) o `null` para modo automático.
 */
export function normalizeStoreNameColor(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return isHexColor(trimmed) ? trimmed.toUpperCase() : null
}

export function normalizeBrandColor(value: unknown): string {
  return isHexColor(value) ? value.toLowerCase() : DEFAULT_BRAND_COLOR
}

export function normalizeSurfaceTheme(value: unknown): SurfaceTheme {
  return value === 'dark' ? 'dark' : 'light'
}

export function normalizeMobileColumns(value: unknown): MobileColumns {
  return Number(value) === 2 ? 2 : 1
}

function hexToRgb(hexColor: string): [number, number, number] {
  const safeHex = isHexColor(hexColor) ? hexColor : DEFAULT_BRAND_COLOR
  return [
    parseInt(safeHex.slice(1, 3), 16),
    parseInt(safeHex.slice(3, 5), 16),
    parseInt(safeHex.slice(5, 7), 16),
  ]
}

function channelToLinear(channel: number): number {
  const normalized = channel / 255
  return normalized <= 0.03928
    ? normalized / 12.92
    : Math.pow((normalized + 0.055) / 1.055, 2.4)
}

export function getRelativeLuminance(hexColor: string): number {
  const [red, green, blue] = hexToRgb(hexColor)
  return (
    0.2126 * channelToLinear(red) +
    0.7152 * channelToLinear(green) +
    0.0722 * channelToLinear(blue)
  )
}

/**
 * Calcula el ratio de contraste WCAG entre dos colores hex de 6 dígitos (1..21).
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA)
  const lumB = getRelativeLuminance(hexB)
  const lighter = Math.max(lumA, lumB)
  const darker = Math.min(lumA, lumB)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * Elige texto blanco u oscuro según la luminancia relativa del color de marca
 * para mantener un contraste legible en botones y badges.
 */
export function getContrastingTextColor(
  brandColor: string
): '#ffffff' | '#0f172a' {
  const backgroundLuminance = getRelativeLuminance(brandColor)
  const whiteContrast = 1.05 / (backgroundLuminance + 0.05)
  const darkLuminance = getRelativeLuminance(DARK_TEXT_COLOR)
  const darkContrast =
    (backgroundLuminance + 0.05) / (darkLuminance + 0.05)

  return whiteContrast >= darkContrast
    ? LIGHT_TEXT_COLOR
    : DARK_TEXT_COLOR
}

export const getContrastTextColor = getContrastingTextColor

export interface BrandCssVariables {
  '--brand-primary': string
  '--brand-primary-fg': string
}

export function getBrandCssVars(brandColor: string): BrandCssVariables {
  const primary = normalizeBrandColor(brandColor)
  return {
    '--brand-primary': primary,
    '--brand-primary-fg': getContrastingTextColor(primary),
  }
}

export function getCatalogThemeStyle(
  brandColor: string,
  surfaceTheme: SurfaceTheme | string = 'light'
): CSSProperties {
  const theme = normalizeSurfaceTheme(surfaceTheme)
  return {
    ...getBrandCssVars(brandColor),
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  } as CSSProperties
}

export const getBrandThemeStyle = getCatalogThemeStyle

export interface SurfaceThemeClasses {
  isDark: boolean
  text: string
  heading: string
  body: string
  muted: string
  faint: string
  card: string
  cardSoft: string
  panel: string
  panelSoft: string
  border: string
  imageBg: string
  input: string
  chip: string
  chipActive: string
  bar: string
  closeButton: string
  subtleBadge: string
}

export function getSurfaceThemeClasses(
  surfaceTheme: SurfaceTheme | string | null | undefined
): SurfaceThemeClasses {
  const isDark = normalizeSurfaceTheme(surfaceTheme) === 'dark'

  if (isDark) {
    return {
      isDark,
      text: 'text-slate-100',
      heading: 'text-slate-50',
      body: 'text-slate-300',
      muted: 'text-slate-400',
      faint: 'text-slate-500',
      card: 'border-slate-700/80 bg-slate-900',
      cardSoft: 'border-slate-700/70 bg-slate-800/70',
      panel: 'bg-slate-900',
      panelSoft: 'bg-slate-800/70',
      border: 'border-slate-700/70',
      imageBg: 'bg-slate-800',
      input:
        'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500 focus:border-slate-400',
      chip: 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500',
      chipActive: 'border-transparent',
      bar: 'border-slate-700 bg-slate-900',
      closeButton: 'bg-slate-800 text-slate-300 hover:bg-slate-700',
      subtleBadge: 'bg-slate-800 text-slate-200',
    }
  }

  return {
    isDark,
    text: 'text-slate-900',
    heading: 'text-slate-900',
    body: 'text-slate-600',
    muted: 'text-slate-500',
    faint: 'text-slate-400',
    card: 'border-slate-200 bg-white',
    cardSoft: 'border-slate-200 bg-slate-50',
    panel: 'bg-white',
    panelSoft: 'bg-slate-50',
    border: 'border-slate-200',
    imageBg: 'bg-slate-100',
    input:
      'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-slate-900',
    chip: 'border-slate-200 bg-white text-slate-700 hover:border-slate-400',
    chipActive: 'border-transparent',
    bar: 'border-slate-200 bg-white',
    closeButton: 'bg-slate-100 text-slate-600 hover:bg-slate-200',
    subtleBadge: 'bg-slate-100 text-slate-700',
  }
}
