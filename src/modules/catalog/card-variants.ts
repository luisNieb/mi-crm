export const CARD_VARIANTS = [
  'classic',
  'editorial',
  'minimal',
  'premium',
  'compact',
  'wholesale',
  'boutique',
] as const

export type CardVariant = (typeof CARD_VARIANTS)[number]

export const DEFAULT_CARD_VARIANT: CardVariant = 'classic'

export function isCardVariant(value: unknown): value is CardVariant {
  return (
    typeof value === 'string' &&
    (CARD_VARIANTS as readonly string[]).includes(value)
  )
}

export function normalizeCardVariant(value: unknown): CardVariant {
  return isCardVariant(value) ? value : DEFAULT_CARD_VARIANT
}

export type RecommendedColumns = '1' | '2' | '1-2'

export interface CardVariantOption {
  id: CardVariant
  name: string
  description: string
  recommendedColumns: RecommendedColumns
  columnsHint: string
}

export interface CardVariantGroup {
  id: 'food' | 'retail'
  title: string
  options: CardVariantOption[]
}

export const CARD_VARIANT_GROUPS: CardVariantGroup[] = [
  {
    id: 'food',
    title: 'Gastronomía, Cafeterías y Bares',
    options: [
      {
        id: 'classic',
        name: 'Clásica',
        description:
          'Foto superior, título, descripción y opciones siempre visibles.',
        recommendedColumns: '1-2',
        columnsHint: 'Ideal en 1 o 2 columnas',
      },
      {
        id: 'editorial',
        name: 'Editorial / Carta',
        description:
          'Diseño tipo menú de autor con imagen panorámica o enmarcada, tipografía elegante, descripción destacada y botón limpio.',
        recommendedColumns: '1',
        columnsHint: 'Recomendado a 1 columna',
      },
      {
        id: 'minimal',
        name: 'Carta Minimalista',
        description:
          'Ideal para menús extensos o productos sin fotografía: tipografía limpia, precio a la derecha y variantes en píldoras.',
        recommendedColumns: '1',
        columnsHint: 'Recomendado a 1 columna',
      },
    ],
  },
  {
    id: 'retail',
    title: 'Moda, Joyería, Retail y Abarrotes',
    options: [
      {
        id: 'premium',
        name: 'Premium Visual',
        description:
          'Foto completa mostrando solo el precio; al pulsar despliega los detalles, variantes y compra dentro de la misma tarjeta.',
        recommendedColumns: '2',
        columnsHint: 'Recomendado a 2 columnas',
      },
      {
        id: 'compact',
        name: 'Compacta / Lista',
        description:
          'Fila horizontal rápida con miniatura, título, precio y botón inmediato para catálogos amplios.',
        recommendedColumns: '1',
        columnsHint: 'Recomendado a 1 columna',
      },
      {
        id: 'boutique',
        name: 'Vitrina / Boutique',
        description:
          'Vitrina limpia tipo e-commerce con foto cuadrada, nombre y precio; ideal para ropa, calzado y accesorios. Al tocar abre el detalle con galería y carrito.',
        recommendedColumns: '2',
        columnsHint: 'Recomendado a 2 columnas',
      },
      {
        id: 'wholesale',
        name: 'Mayoreo / Volumen',
        description:
          'Destaca precio individual vs. precio por paquete o volumen, con ahorro visible y cantidad rápida.',
        recommendedColumns: '1',
        columnsHint: 'Recomendado a 1 columna',
      },
    ],
  },
]

export function getCardVariantOption(
  value: CardVariant
): CardVariantOption | undefined {
  for (const group of CARD_VARIANT_GROUPS) {
    const option = group.options.find((item) => item.id === value)
    if (option) return option
  }
  return undefined
}
