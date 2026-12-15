'use client'

import {
  Check,
  Columns2,
  Lightbulb,
  Palette,
  RectangleVertical,
} from 'lucide-react'
import {
  MOBILE_COLUMN_OPTIONS,
  SURFACE_THEMES,
  getContrastingTextColor,
  type MobileColumns,
  type SurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import {
  getCardVariantOption,
  type CardVariant,
} from '@/src/modules/catalog/card-variants'

interface CatalogIdentityCardProps {
  cardVariant: CardVariant
  brandColor: string
  patternColor: string
  surfaceTheme: SurfaceTheme
  mobileColumns: MobileColumns
  announcementText: string
  onChangeBrandColor: (value: string) => void
  onChangeSurfaceTheme: (value: SurfaceTheme) => void
  onChangeMobileColumns: (value: MobileColumns) => void
  onChangeAnnouncementText: (value: string) => void
}

const BRAND_SWATCHES = [
  '#0f172a',
  '#1d4ed8',
  '#0f766e',
  '#15803d',
  '#b45309',
  '#be123c',
  '#7c3aed',
  '#475569',
]

export function CatalogIdentityCard({
  cardVariant,
  brandColor,
  patternColor,
  surfaceTheme,
  mobileColumns,
  announcementText,
  onChangeBrandColor,
  onChangeSurfaceTheme,
  onChangeMobileColumns,
  onChangeAnnouncementText,
}: CatalogIdentityCardProps) {
  const buttonTextColor = getContrastingTextColor(brandColor)
  const previewAnnouncement =
    announcementText.trim() || 'Envío gratis en pedidos mayores a $300'
  const selectedVariant = getCardVariantOption(cardVariant)
  const recommendedColumns = selectedVariant?.recommendedColumns
  const suggestedColumns: MobileColumns | null =
    recommendedColumns === '1'
      ? 1
      : recommendedColumns === '2'
        ? 2
        : null
  const showColumnMismatch =
    suggestedColumns !== null && mobileColumns !== suggestedColumns

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900">
          <Palette className="h-4 w-4 text-gray-500" aria-hidden />
          Identidad y Tema del Catálogo
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Define los colores de acción, el tema de las tarjetas y cómo se ve tu
          catálogo en el celular.
        </p>
      </div>

      {/* Color de botones y acentos */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
          Color de botones y acentos
        </p>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          {BRAND_SWATCHES.map((swatch) => {
            const active = brandColor.toLowerCase() === swatch
            return (
              <button
                key={swatch}
                type="button"
                onClick={() => onChangeBrandColor(swatch)}
                aria-label={`Color de marca ${swatch}`}
                aria-pressed={active}
                style={{ backgroundColor: swatch }}
                className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 transition-transform hover:scale-105 ${
                  active
                    ? 'border-gray-900 ring-2 ring-gray-900/15'
                    : 'border-white shadow-sm ring-1 ring-gray-200'
                }`}
              >
                {active && (
                  <Check
                    className="h-4 w-4"
                    style={{ color: getContrastingTextColor(swatch) }}
                    aria-hidden
                  />
                )}
              </button>
            )
          })}

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5">
            <input
              type="color"
              value={brandColor}
              onChange={(event) => onChangeBrandColor(event.target.value)}
              aria-label="Color de marca personalizado"
              className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
            />
            <span className="text-[11px] font-semibold uppercase text-gray-600">
              {brandColor}
            </span>
          </label>

          <button
            type="button"
            onClick={() => onChangeBrandColor(patternColor)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-gray-700 transition-colors hover:bg-gray-50"
          >
            <span
              className="h-3.5 w-3.5 rounded-full ring-1 ring-gray-200"
              style={{ backgroundColor: patternColor }}
              aria-hidden
            />
            Usar el mismo color del patrón
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <span
            style={{ backgroundColor: brandColor, color: buttonTextColor }}
            className="rounded-lg px-3 py-1.5 text-xs font-bold shadow-sm"
          >
            Agregar al pedido
          </span>
          <span className="text-[11px] text-gray-500">
            Texto automático para mantener buen contraste
          </span>
        </div>
      </div>

      {/* Tema de tarjetas */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
          Tema de tarjetas
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-3">
          {SURFACE_THEMES.map((theme) => {
            const active = surfaceTheme === theme.id
            const isDark = theme.id === 'dark'
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onChangeSurfaceTheme(theme.id)}
                className={`cursor-pointer rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900/10'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <div
                  className={`rounded-lg border p-2 ${
                    isDark
                      ? 'border-slate-700 bg-slate-900'
                      : 'border-gray-200 bg-white'
                  }`}
                >
                  <div
                    className={`h-2 w-2/3 rounded ${
                      isDark ? 'bg-slate-200' : 'bg-gray-800'
                    }`}
                  />
                  <div
                    className={`mt-1.5 h-1.5 w-full rounded ${
                      isDark ? 'bg-slate-700' : 'bg-gray-200'
                    }`}
                  />
                  <div
                    className="mt-2 h-3 w-1/2 rounded"
                    style={{ backgroundColor: brandColor }}
                  />
                </div>
                <p className="mt-2 text-xs font-bold text-gray-900">
                  {theme.label}
                </p>
                <p className="mt-0.5 text-[10px] leading-snug text-gray-500">
                  {theme.description}
                </p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Columnas en celular */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
          Columnas en celular
        </p>
        <div className="mt-2.5 grid grid-cols-2 gap-3">
          {MOBILE_COLUMN_OPTIONS.map((option) => {
            const active = mobileColumns === option.id
            const Icon = option.id === 1 ? RectangleVertical : Columns2
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onChangeMobileColumns(option.id)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900/10'
                    : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    active
                      ? 'bg-gray-900 text-white'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span>
                  <span className="block text-xs font-bold text-gray-900">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-gray-500">
                    {option.description}
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        {showColumnMismatch && suggestedColumns !== null && (
          <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-1.5 font-medium">
              <Lightbulb
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                aria-hidden
              />
              {suggestedColumns === 1
                ? 'Este estilo luce mejor a 1 columna para evitar recortes en textos y precios'
                : 'Este estilo luce más equilibrado a 2 columnas en móvil'}
            </p>
            <button
              type="button"
              onClick={() => onChangeMobileColumns(suggestedColumns)}
              className="shrink-0 cursor-pointer self-start rounded-lg bg-amber-900 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-amber-800 sm:self-auto"
            >
              Cambiar a {suggestedColumns}{' '}
              {suggestedColumns === 1 ? 'columna' : 'columnas'}
            </button>
          </div>
        )}
      </div>

      {/* Cinta promocional */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="announcementText"
            className="text-xs font-bold uppercase tracking-wide text-gray-500"
          >
            Cinta promocional superior
          </label>
          <span className="text-[10px] font-semibold text-gray-400">
            {announcementText.length}/90
          </span>
        </div>
        <input
          id="announcementText"
          type="text"
          maxLength={90}
          value={announcementText}
          onChange={(event) => onChangeAnnouncementText(event.target.value)}
          placeholder="Ej. Envío gratis en pedidos mayores a $300"
          className="mt-2 h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
        />
        <p className="mt-1.5 text-[11px] text-gray-500">
          Opcional. Aparece como una cinta delgada arriba de tu catálogo.
        </p>

        <div className="mt-3 overflow-hidden rounded-xl border border-gray-200">
          <div
            style={{
              backgroundColor: brandColor,
              color: buttonTextColor,
            }}
            className="px-3 py-2 text-center text-[11px] font-bold"
          >
            {previewAnnouncement}
          </div>
          <div className="flex items-center gap-2 bg-white px-3 py-2.5">
            <span
              style={{ backgroundColor: brandColor }}
              className="h-7 w-7 rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <div className="h-2 w-1/2 rounded bg-gray-800" />
              <div className="mt-1 h-1.5 w-3/4 rounded bg-gray-200" />
            </div>
            <span
              style={{
                backgroundColor: brandColor,
                color: buttonTextColor,
              }}
              className="rounded-md px-2 py-1 text-[9px] font-bold"
            >
              Ver
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
