import type { CSSProperties } from 'react'

export const CATALOG_PATTERNS = [
  { id: 'none', label: 'Liso limpio' },
  { id: 'dots', label: 'Puntos minimalistas' },
  { id: 'grid', label: 'Cuadrícula arquitectónica' },
  { id: 'diagonal', label: 'Líneas diagonales suaves' },
  { id: 'zigzag', label: 'ZigZag moderno' },
  { id: 'rhombus', label: 'Rombos / Damero sutil' },
  { id: 'waves', label: 'Ondas radiales' },
  { id: 'cubes', label: 'Patrón geométrico isométrico' },
  { id: 'checkerboard', label: 'Tablero' },
  { id: 'stripes', label: 'Rayas Verticales' },
  { id: 'polka', label: 'Lunares' },
  { id: 'cross', label: 'Cruces Minimalistas' },
  { id: 'houndstooth', label: 'Pata de Gallo' },
  { id: 'terrazzo', label: 'Terrazo' },
  { id: 'blueprint', label: 'Plano Doble' },
  { id: 'diamonds', label: 'Diamantes' },
] as const

export type CatalogPatternId = (typeof CATALOG_PATTERNS)[number]['id']
export type CatalogPattern = CatalogPatternId

export const PATTERN_PRESET_COLORS = [
  '#0f172a',
  '#1d4ed8',
  '#0f766e',
  '#15803d',
  '#b45309',
  '#be123c',
  '#7c3aed',
  '#475569',
] as const

export const PATTERN_INTENSITIES = [
  { id: 'subtle', label: 'Suave', opacity: 0.045 },
  { id: 'medium', label: 'Media', opacity: 0.085 },
  { id: 'bold', label: 'Marcada', opacity: 0.14 },
] as const

export type PatternIntensity = (typeof PATTERN_INTENSITIES)[number]['id']

export const DEFAULT_BG_PATTERN: CatalogPattern = 'none'
export const DEFAULT_BG_PATTERN_COLOR = '#0f172a'
export const DEFAULT_BG_PATTERN_INTENSITY: PatternIntensity = 'subtle'

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_REGEX.test(value)
}

export function normalizePatternHexColor(value: unknown): string {
  return isValidHexColor(value)
    ? value.toLowerCase()
    : DEFAULT_BG_PATTERN_COLOR
}

export function normalizeCatalogPattern(value: unknown): CatalogPattern {
  return typeof value === 'string' &&
    CATALOG_PATTERNS.some((pattern) => pattern.id === value)
    ? (value as CatalogPattern)
    : DEFAULT_BG_PATTERN
}

export function normalizePatternIntensity(value: unknown): PatternIntensity {
  return typeof value === 'string' &&
    PATTERN_INTENSITIES.some((intensity) => intensity.id === value)
    ? (value as PatternIntensity)
    : DEFAULT_BG_PATTERN_INTENSITY
}

function getIntensityOpacity(value: unknown): number {
  const intensity = PATTERN_INTENSITIES.find((item) => item.id === value)
  return intensity?.opacity ?? 0.045
}

function hexToRgba(hex: string, opacity: number): string {
  const safeHex = isValidHexColor(hex) ? hex : DEFAULT_BG_PATTERN_COLOR
  const red = parseInt(safeHex.slice(1, 3), 16)
  const green = parseInt(safeHex.slice(3, 5), 16)
  const blue = parseInt(safeHex.slice(5, 7), 16)
  return `rgba(${red}, ${green}, ${blue}, ${opacity})`
}

export function getCatalogBackgroundStyle(
  pattern: string,
  hexColor: string,
  intensity: string,
  surfaceTheme: 'light' | 'dark' = 'light'
): CSSProperties {
  const baseStyle: CSSProperties = {
    backgroundColor: surfaceTheme === 'dark' ? '#0b1120' : '#f8fafc',
    backgroundImage: 'none',
    backgroundSize: 'auto',
    backgroundPosition: '0 0',
  }

  const normalizedPattern = normalizeCatalogPattern(pattern)
  if (normalizedPattern === 'none') return baseStyle

  const color = hexToRgba(hexColor, getIntensityOpacity(intensity))

  switch (normalizedPattern) {
    case 'dots':
      return {
        ...baseStyle,
        backgroundImage: `radial-gradient(${color} 1.5px, transparent 1.5px)`,
        backgroundSize: '18px 18px',
        backgroundPosition: '0 0',
      }

    case 'grid':
      return {
        ...baseStyle,
        backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`,
        backgroundSize: '28px 28px, 28px 28px',
        backgroundPosition: '-1px -1px, -1px -1px',
      }

    case 'diagonal':
      return {
        ...baseStyle,
        backgroundImage: `repeating-linear-gradient(45deg, ${color} 0, ${color} 1px, transparent 1px, transparent 12px)`,
        backgroundSize: 'auto',
        backgroundPosition: '0 0',
      }

    case 'zigzag':
      return {
        ...baseStyle,
        backgroundImage: `linear-gradient(135deg, ${color} 25%, transparent 25%), linear-gradient(225deg, ${color} 25%, transparent 25%), linear-gradient(45deg, ${color} 25%, transparent 25%), linear-gradient(315deg, ${color} 25%, transparent 25%)`,
        backgroundSize: '22px 22px',
        backgroundPosition: '11px 0, 11px 0, 0 0, 0 0',
      }

    case 'rhombus':
      return {
        ...baseStyle,
        backgroundImage: `repeating-linear-gradient(45deg, ${color} 0, ${color} 1px, transparent 1px, transparent 18px), repeating-linear-gradient(-45deg, ${color} 0, ${color} 1px, transparent 1px, transparent 18px)`,
        backgroundSize: 'auto',
        backgroundPosition: '0 0',
      }

    case 'waves':
      return {
        ...baseStyle,
        backgroundImage: `radial-gradient(circle at 50% 100%, transparent 9px, ${color} 10px, ${color} 10.5px, transparent 11px), radial-gradient(circle at 0% 100%, transparent 9px, ${color} 10px, ${color} 10.5px, transparent 11px), radial-gradient(circle at 100% 100%, transparent 9px, ${color} 10px, ${color} 10.5px, transparent 11px)`,
        backgroundSize: '32px 16px',
        backgroundPosition: '0 0, 0 0, 0 0',
      }

    case 'cubes':
      return {
        ...baseStyle,
        backgroundImage: `linear-gradient(30deg, ${color} 12%, transparent 12.5%, transparent 87%, ${color} 87.5%, ${color}), linear-gradient(150deg, ${color} 12%, transparent 12.5%, transparent 87%, ${color} 87.5%, ${color}), linear-gradient(30deg, ${color} 12%, transparent 12.5%, transparent 87%, ${color} 87.5%, ${color}), linear-gradient(150deg, ${color} 12%, transparent 12.5%, transparent 87%, ${color} 87.5%, ${color}), linear-gradient(60deg, ${color} 25%, transparent 25.5%, transparent 75%, ${color} 75%, ${color})`,
        backgroundSize: '40px 70px',
        backgroundPosition: '0 0, 0 0, 20px 35px, 20px 35px, 0 0',
      }

    case 'checkerboard':
      return {
        ...baseStyle,
        backgroundImage: `conic-gradient(${color} 90deg, transparent 90deg 180deg, ${color} 180deg 270deg, transparent 270deg)`,
        backgroundSize: '24px 24px',
        backgroundPosition: '0 0',
      }

    case 'stripes':
      return {
        ...baseStyle,
        backgroundImage: `repeating-linear-gradient(90deg, ${color} 0, ${color} 3px, transparent 3px, transparent 16px)`,
        backgroundSize: 'auto',
        backgroundPosition: '0 0',
      }

    case 'polka':
      return {
        ...baseStyle,
        backgroundImage: `radial-gradient(${color} 1.5px, transparent 1.6px), radial-gradient(${color} 1.5px, transparent 1.6px)`,
        backgroundSize: '22px 22px',
        backgroundPosition: '0 0, 11px 11px',
      }

    case 'cross':
      return {
        ...baseStyle,
        backgroundImage: `linear-gradient(${color}, ${color}), linear-gradient(${color}, ${color})`,
        backgroundSize: '10px 2px, 2px 10px',
        backgroundPosition: 'center, center',
      }

    case 'houndstooth':
      return {
        ...baseStyle,
        backgroundImage: `linear-gradient(135deg, ${color} 25%, transparent 25%), linear-gradient(225deg, ${color} 25%, transparent 25%), linear-gradient(315deg, ${color} 25%, transparent 25%), linear-gradient(45deg, ${color} 25%, transparent 25%)`,
        backgroundSize: '20px 20px',
        backgroundPosition: '0 0, 10px 0, 10px 10px, 0 10px',
      }

    case 'terrazzo':
      return {
        ...baseStyle,
        backgroundImage: `radial-gradient(${color} 0 2px, transparent 2.5px), radial-gradient(${color} 0 1.5px, transparent 2px), radial-gradient(${color} 0 1px, transparent 1.5px), radial-gradient(${color} 0 2.5px, transparent 3px)`,
        backgroundSize: '46px 46px, 34px 34px, 24px 24px, 56px 56px',
        backgroundPosition: '0 0, 17px 9px, 7px 19px, 29px 31px',
      }

    case 'blueprint': {
      const softColor = hexToRgba(
        hexColor,
        getIntensityOpacity(intensity) * 0.55
      )
      return {
        ...baseStyle,
        backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px), linear-gradient(${softColor} 1px, transparent 1px), linear-gradient(90deg, ${softColor} 1px, transparent 1px)`,
        backgroundSize: '80px 80px, 80px 80px, 16px 16px, 16px 16px',
        backgroundPosition: '-1px -1px, -1px -1px, -1px -1px, -1px -1px',
      }
    }

    case 'diamonds':
      return {
        ...baseStyle,
        backgroundImage: `repeating-linear-gradient(45deg, ${color} 0, ${color} 1px, transparent 1px, transparent 12px), repeating-linear-gradient(-45deg, ${color} 0, ${color} 1px, transparent 1px, transparent 12px), repeating-linear-gradient(45deg, ${color} 0, ${color} 1px, transparent 1px, transparent 24px), repeating-linear-gradient(-45deg, ${color} 0, ${color} 1px, transparent 1px, transparent 24px)`,
        backgroundSize: 'auto',
        backgroundPosition: '0 0',
      }
  }
}
