export const CARD_VARIANTS = [
  'classic',
  'premium',
  'compact',
  'editorial',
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

export interface CardVariantOption {
  id: CardVariant
  name: string
  description: string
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
      },
      {
        id: 'editorial',
        name: 'Editorial / Carta',
        description:
          'Diseño tipo menú de autor con imagen panorámica o enmarcada, tipografía elegante, descripción destacada y botón limpio.',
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
      },
      {
        id: 'compact',
        name: 'Compacta / Lista',
        description:
          'Fila horizontal rápida con miniatura, título, precio y botón inmediato para catálogos amplios.',
      },
    ],
  },
]
