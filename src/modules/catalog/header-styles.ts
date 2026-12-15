export type CatalogHeaderStyle = 'minimal' | 'floating' | 'hero'

export interface CatalogHeaderStyleOption {
  id: CatalogHeaderStyle
  label: string
  description: string
  usesCoverUrl: boolean
  usesTagline: boolean
}

export const DEFAULT_CATALOG_HEADER_STYLE: CatalogHeaderStyle = 'minimal'

export const CATALOG_HEADER_STYLES: CatalogHeaderStyleOption[] = [
  {
    id: 'minimal',
    label: 'Minimalista',
    description:
      'Solo logo y nombre del negocio. Carga ultrarrápida y lleva directo a los productos.',
    usesCoverUrl: false,
    usesTagline: false,
  },
  {
    id: 'floating',
    label: 'Portada con Logo Flotante',
    description:
      'Banner superior panorámico con logo circular superpuesto y nombre del negocio.',
    usesCoverUrl: true,
    usesTagline: false,
  },
  {
    id: 'hero',
    label: 'Hero Comercial',
    description:
      'Banner con degradado, logo, eslogan corto y acceso rápido a ubicación y horarios.',
    usesCoverUrl: true,
    usesTagline: true,
  },
]

export const CATALOG_HEADER_STYLE_IDS = CATALOG_HEADER_STYLES.map(
  (style) => style.id
) as CatalogHeaderStyle[]

export function normalizeCatalogHeaderStyle(
  value: unknown
): CatalogHeaderStyle {
  return value === 'floating' || value === 'hero'
    ? value
    : DEFAULT_CATALOG_HEADER_STYLE
}

export function getCatalogHeaderStyleOption(
  value: unknown
): CatalogHeaderStyleOption {
  const id = normalizeCatalogHeaderStyle(value)
  return (
    CATALOG_HEADER_STYLES.find((style) => style.id === id) ??
    CATALOG_HEADER_STYLES[0]
  )
}
