'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import {
  BookOpen,
  Camera,
  Check,
  LayoutGrid,
  List,
  Palette,
  type LucideIcon,
} from 'lucide-react'
import type {
  PublicAddToCart,
  PublicProduct,
} from '@/src/modules/catalog/product.types'
import type { CardVariant } from '@/src/modules/catalog/card-variants'
import {
  CATALOG_PATTERNS,
  getCatalogBackgroundStyle,
  type CatalogPatternId,
} from '@/src/modules/catalog/background-patterns'

const PreviewProductCard = dynamic(() =>
  import('@/src/modules/catalog/ProductCard').then((mod) => mod.ProductCard)
)

const CARD_STYLES: {
  id: CardVariant
  label: string
  description: string
  icon: LucideIcon
}[] = [
  {
    id: 'classic',
    label: 'Clásica',
    description: 'Ideal para comida rápida y comercio general',
    icon: LayoutGrid,
  },
  {
    id: 'editorial',
    label: 'Editorial',
    description: 'Estilo carta de autor para cafeterías y restaurantes',
    icon: BookOpen,
  },
  {
    id: 'premium',
    label: 'Premium Visual',
    description:
      'Foto protagonista con despliegue interno para moda y repostería',
    icon: Camera,
  },
  {
    id: 'compact',
    label: 'Compacta',
    description: 'Lista rápida para abarrotes y catálogos extensos',
    icon: List,
  },
]

const FEATURED_PATTERN_IDS: CatalogPatternId[] = [
  'none',
  'dots',
  'diamonds',
  'terrazzo',
  'houndstooth',
  'waves',
  'checkerboard',
  'blueprint',
]

const FEATURED_PATTERN_LABELS: Partial<Record<CatalogPatternId, string>> = {
  none: 'Liso',
  dots: 'Puntos',
  diamonds: 'Diamantes',
  terrazzo: 'Terrazo',
  houndstooth: 'Pata de Gallo',
  waves: 'Ondas',
  checkerboard: 'Tablero',
  blueprint: 'Plano Doble',
}

const FEATURED_PATTERNS = FEATURED_PATTERN_IDS.map((id) => ({
  id,
  label:
    FEATURED_PATTERN_LABELS[id] ??
    CATALOG_PATTERNS.find((pattern) => pattern.id === id)?.label ??
    id,
}))

const PATTERN_COLORS = [
  { label: 'Pizarra', hex: '#0f172a' },
  { label: 'Café / Tierra', hex: '#78350f' },
  { label: 'Esmeralda', hex: '#047857' },
  { label: 'Terracota', hex: '#c2410c' },
  { label: 'Índigo', hex: '#4338ca' },
]

const DEMO_PRODUCT_IMAGE = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 750">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f6e7d3"/>
        <stop offset="1" stop-color="#c98d5f"/>
      </linearGradient>
      <linearGradient id="bag" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#78350f"/>
        <stop offset="1" stop-color="#451a03"/>
      </linearGradient>
    </defs>
    <rect width="600" height="750" fill="url(#bg)"/>
    <circle cx="500" cy="110" r="190" fill="#ffffff" opacity="0.16"/>
    <circle cx="90" cy="630" r="170" fill="#7c2d12" opacity="0.12"/>
    <ellipse cx="300" cy="648" rx="190" ry="34" fill="#451a03" opacity="0.18"/>
    <rect x="190" y="170" width="220" height="420" rx="34" fill="url(#bag)"/>
    <rect x="220" y="145" width="160" height="42" rx="16" fill="#92400e"/>
    <rect x="225" y="285" width="150" height="150" rx="22" fill="#fef3c7"/>
    <circle cx="300" cy="342" r="34" fill="#92400e"/>
    <path d="M300 316c22 0 34 16 34 32 0 20-16 34-34 34s-34-14-34-34c0-16 12-32 34-32z" fill="#451a03"/>
    <path d="M300 324c-5 12-5 24 0 36" stroke="#fef3c7" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="248" y="398" width="104" height="10" rx="5" fill="#78350f" opacity="0.55"/>
    <rect x="264" y="418" width="72" height="7" rx="3.5" fill="#78350f" opacity="0.35"/>
  </svg>`
)}`

const DEMO_PRODUCT: PublicProduct = {
  id: 'demo-cafe-especialidad',
  name: 'Café de especialidad',
  description:
    'Tostado artesanal con notas a chocolate, cacao y cítricos. Ideal para espresso o prensa francesa.',
  category: 'Cafetería',
  retailPrice: 185,
  wholesalePrice: 165,
  processedImage: DEMO_PRODUCT_IMAGE,
  trackStock: false,
  variants: [
    {
      color: 'Tueste medio',
      hex: '#a16207',
      sizes: [
        { size: '250 g', available: true },
        { size: '500 g', available: true, priceOverride: 320 },
      ],
    },
    {
      color: 'Tueste oscuro',
      hex: '#78350f',
      sizes: [
        { size: '250 g', available: true },
        { size: '500 g', available: true, priceOverride: 320 },
      ],
    },
  ],
}

export function CatalogCustomizationSection() {
  const [cardStyle, setCardStyle] = useState<CardVariant>('classic')
  const [pattern, setPattern] = useState<CatalogPatternId>('dots')
  const [patternColor, setPatternColor] = useState(PATTERN_COLORS[0].hex)
  const [previewCartCount, setPreviewCartCount] = useState(2)

  const handlePreviewAddToCart: PublicAddToCart = (_item, quantity = 1) => {
    setPreviewCartCount((count) => count + Math.max(1, quantity))
  }

  const previewBackground = getCatalogBackgroundStyle(
    pattern,
    patternColor,
    'subtle'
  )
  const selectedStyle =
    CARD_STYLES.find((style) => style.id === cardStyle) ?? CARD_STYLES[0]
  const selectedPattern =
    FEATURED_PATTERNS.find((item) => item.id === pattern) ?? FEATURED_PATTERNS[0]

  return (
    <section
      id="personalizacion"
      className="scroll-mt-20 bg-[#FAF7F2] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#E7F0EC] px-3 py-1 text-[11px] font-black uppercase tracking-[0.16em] text-[#36594C]">
            <Palette className="h-3.5 w-3.5" aria-hidden />
            Diseño a tu medida
          </span>
          <h2 className="mt-4 text-3xl font-black tracking-tight text-[#1B2A28] sm:text-4xl">
            Prueba en vivo tarjetas, patrones y colores
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#526360]">
            Elige entre 4 estilos de tarjeta y combínalos con 16 fondos y
            colores personalizados. Todo se actualiza al instante en la vista
            previa.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
          {/* Controles */}
          <div className="space-y-5 lg:col-span-7">
            <div className="rounded-3xl border border-[#E5DDD0] bg-white p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.16em] text-[#526360]">
                    1. Estilo de tarjeta
                  </p>
                  <h3 className="mt-1 text-base font-extrabold text-[#1B2A28]">
                    ¿Cómo quieres mostrar tus productos?
                  </h3>
                </div>
              </div>

              <fieldset className="mt-4">
                <legend className="sr-only">Estilo de tarjeta</legend>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {CARD_STYLES.map((style) => {
                    const Icon = style.icon
                    const active = cardStyle === style.id
                    return (
                      <label
                        key={style.id}
                        className={`relative flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#4E7A69] has-[:focus-visible]:ring-offset-2 ${
                          active
                            ? 'border-[#4E7A69] bg-[#F4F9F7] shadow-md shadow-[#1B2A28]/5 ring-2 ring-[#4E7A69]/15'
                            : 'border-[#E5DDD0] bg-white hover:border-[#4E7A69]/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name="catalog-card-style"
                          value={style.id}
                          checked={active}
                          onChange={() => setCardStyle(style.id)}
                          className="sr-only"
                        />
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                            active
                              ? 'bg-[#4E7A69] text-white'
                              : 'bg-[#F3EDE4] text-[#526360]'
                          }`}
                        >
                          <Icon className="h-4.5 w-4.5" aria-hidden />
                        </span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-sm font-extrabold text-[#1B2A28]">
                            {style.label}
                            {active && (
                              <Check
                                className="h-3.5 w-3.5 text-[#4E7A69]"
                                aria-hidden
                              />
                            )}
                          </span>
                          <span className="mt-1 block text-[11px] leading-relaxed text-[#526360]">
                            {style.description}
                          </span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            </div>

            <div className="rounded-3xl border border-[#E5DDD0] bg-white p-5 sm:p-6">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-[#526360]">
                2. Fondo del catálogo
              </p>
              <h3 className="mt-1 text-base font-extrabold text-[#1B2A28]">
                Combina patrón y color de tu marca
              </h3>

              <fieldset className="mt-4">
                <legend className="sr-only">Patrón de fondo</legend>
                <div className="grid grid-cols-4 gap-2">
                  {FEATURED_PATTERNS.map((item) => {
                    const active = pattern === item.id
                    return (
                      <label
                        key={item.id}
                        style={getCatalogBackgroundStyle(
                          item.id,
                          patternColor,
                          'medium'
                        )}
                        className={`relative h-16 cursor-pointer overflow-hidden rounded-xl border text-left transition-all has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#4E7A69] has-[:focus-visible]:ring-offset-2 ${
                          active
                            ? 'border-[#4E7A69] ring-2 ring-[#4E7A69]/25'
                            : 'border-[#E5DDD0] hover:border-[#4E7A69]/50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="catalog-background-pattern"
                          value={item.id}
                          checked={active}
                          onChange={() => setPattern(item.id)}
                          className="sr-only"
                        />
                        {active && (
                          <span className="absolute right-1.5 top-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[#4E7A69] text-white">
                            <Check className="h-2.5 w-2.5" aria-hidden />
                          </span>
                        )}
                        <span className="absolute inset-x-1 bottom-1 truncate rounded-md bg-white/95 px-1 py-0.5 text-center text-[9px] font-bold text-[#1B2A28] shadow-sm">
                          {item.label}
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
              <p className="mt-2 text-[11px] font-medium text-[#526360]">
                y 8 estilos más en tu panel
              </p>

              <div className="mt-5">
                <p className="text-xs font-bold text-[#1B2A28]">
                  3. Color del patrón
                </p>
                <div className="mt-2.5 grid grid-cols-5 gap-2">
                  {PATTERN_COLORS.map((colorOption) => {
                    const active =
                      patternColor.toLowerCase() ===
                      colorOption.hex.toLowerCase()
                    return (
                      <button
                        key={colorOption.hex}
                        type="button"
                        aria-label={`Color ${colorOption.label}`}
                        aria-pressed={active}
                        onClick={() => setPatternColor(colorOption.hex)}
                        className="group flex cursor-pointer flex-col items-center gap-1.5"
                      >
                        <span
                          style={{ backgroundColor: colorOption.hex }}
                          className={`flex h-8 w-8 items-center justify-center rounded-full transition-transform group-hover:scale-105 ${
                            active
                              ? 'ring-2 ring-[#1B2A28] ring-offset-2'
                              : 'ring-1 ring-[#E5DDD0] ring-offset-2'
                          }`}
                        >
                          {active && (
                            <Check className="h-4 w-4 text-white" aria-hidden />
                          )}
                        </span>
                        <span className="text-center text-[10px] font-semibold leading-tight text-[#526360]">
                          {colorOption.label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Vista previa en vivo */}
          <div className="lg:sticky lg:top-24 lg:col-span-5">
            <div className="rounded-3xl border border-[#E5DDD0] bg-[#F3EDE4] p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-xs font-black uppercase tracking-[0.16em] text-[#526360]">
                  Vista previa en vivo
                </p>
                <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-[#1B2A28] shadow-sm">
                  {selectedStyle.label} · {selectedPattern.label}
                </span>
              </div>

              <div className="relative mx-auto w-full max-w-[320px] rounded-[2.5rem] border-[9px] border-[#1B2A28] bg-[#1B2A28] p-1.5 shadow-2xl shadow-[#1B2A28]/20">
                <div className="mx-auto mb-1.5 h-1.5 w-16 rounded-full bg-[#3A4B47]" />
                <div
                  style={previewBackground}
                  className="flex h-[560px] flex-col overflow-y-auto rounded-[1.9rem] p-3 no-scrollbar"
                >
                  <div className="mb-3 flex items-center justify-between rounded-2xl border border-[#E5DDD0] bg-white px-3 py-2 shadow-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        style={{ backgroundColor: patternColor }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[10px] font-black text-white"
                      >
                        CK
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-extrabold text-[#1B2A28]">
                          Café Kuricá
                        </p>
                        <p className="truncate text-[9px] text-[#526360]">
                          Catálogo en línea
                        </p>
                      </div>
                    </div>
                    <span
                      aria-live="polite"
                      aria-label={`Carrito de prueba con ${previewCartCount} artículos`}
                      className="rounded-full bg-[#1B2A28] px-2 py-1 text-[9px] font-bold text-white"
                    >
                      {previewCartCount}
                    </span>
                  </div>

                  <div className="flex-1">
                    <PreviewProductCard
                      key={cardStyle}
                      product={DEMO_PRODUCT}
                      cardVariant={cardStyle}
                      primaryColor={patternColor}
                      option1Label="Tueste"
                      option2Label="Presentación"
                      retailPriceLabel="Precio"
                      wholesalePriceLabel="Mayoreo"
                      trackStock={false}
                      onAddToCart={handlePreviewAddToCart}
                    />
                  </div>
                </div>
              </div>

              <p className="mt-4 text-center text-xs leading-relaxed text-[#526360]">
                {cardStyle === 'premium'
                  ? 'Toca la tarjeta para ver cómo se despliega la compra dentro de ella.'
                  : cardStyle === 'compact'
                    ? 'Ideal cuando tienes muchos productos y quieres una lectura rápida.'
                    : cardStyle === 'editorial'
                      ? 'Una presentación tipo carta que hace lucir cada platillo o producto.'
                      : 'La opción más versátil para vender desde cualquier giro.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
