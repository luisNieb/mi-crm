'use client'

import { AlertTriangle, CheckCircle2, Type } from 'lucide-react'
import {
  STORE_NAME_COLOR_PRESETS,
  getContrastRatio,
  normalizeStoreNameColor,
  type SurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import type { CatalogHeaderStyle } from '@/src/modules/catalog/header-styles'

interface StoreNameColorFieldProps {
  storeName: string
  storeNameColor: string | null
  headerStyle: CatalogHeaderStyle
  coverUrl: string | null
  brandColor: string
  surfaceTheme: SurfaceTheme
  onChange: (hex: string | null) => void
}

const BANNER_SCRIM_REFERENCE_COLOR = '#1f2937'

function getEffectiveContrastBackground(
  hasBannerOverlay: boolean,
  surfaceTheme: SurfaceTheme
): string {
  if (hasBannerOverlay) {
    // Referencia conservadora del área inferior de la portada con degradado oscuro
    return BANNER_SCRIM_REFERENCE_COLOR
  }
  return surfaceTheme === 'dark' ? '#0f172a' : '#ffffff'
}

export function StoreNameColorField({
  storeName,
  storeNameColor,
  headerStyle,
  coverUrl,
  brandColor,
  surfaceTheme,
  onChange,
}: StoreNameColorFieldProps) {
  const normalizedColor = normalizeStoreNameColor(storeNameColor)
  const isDarkSurface = surfaceTheme === 'dark'
  const isHero = headerStyle === 'hero'
  const hasCoverBanner = Boolean(coverUrl?.trim())
  const hasBannerOverlay =
    isHero || (headerStyle === 'floating' && hasCoverBanner)
  const displayName = storeName.trim() || 'Tu tienda'

  // Mantiene paridad con CatalogHeader: Hero usa blanco por defecto;
  // floating y minimal usan el color de texto del tema cuando no hay color personalizado.
  const autoColor = isHero ? '#FFFFFF' : isDarkSurface ? '#F8FAFC' : '#0F172A'
  const effectiveTextColor = normalizedColor ?? autoColor
  const pickerValue = normalizedColor ?? autoColor

  const referenceBg = getEffectiveContrastBackground(
    hasBannerOverlay,
    surfaceTheme
  )
  const contrastRatio = normalizedColor
    ? getContrastRatio(normalizedColor, referenceBg)
    : null
  const autoContrastRatio =
    normalizedColor === null
      ? getContrastRatio(autoColor, referenceBg)
      : null
  const hasLowContrast = contrastRatio !== null && contrastRatio < 4.5
  const hasLowAutoContrast =
    autoContrastRatio !== null && autoContrastRatio < 4.5
  const contrastSurfaceLabel = hasBannerOverlay
    ? 'sobre portada con degradado oscuro'
    : 'sobre el fondo actual'

  const previewCoverStyle: React.CSSProperties = coverUrl
    ? {
        backgroundImage: `url("${coverUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : {
        backgroundImage: `linear-gradient(135deg, ${brandColor} 0%, #1B2A28 100%)`,
      }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900">
          <Type className="h-4 w-4 text-gray-500" aria-hidden />
          Color del nombre de la tienda
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Personaliza el color del título en la cabecera de tu catálogo para
          asegurar buena legibilidad sobre tu portada o tema.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Opciones rápidas para color del nombre de la tienda"
          className="flex flex-wrap items-center gap-2"
        >
          {STORE_NAME_COLOR_PRESETS.map((preset) => {
            const isSelected = normalizedColor === preset.hex
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange(preset.hex)}
                className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 ${
                  isSelected
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'
                }`}
              >
                {preset.hex && (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: preset.hex }}
                    className={`h-3.5 w-3.5 rounded-full border ${
                      preset.hex === '#FFFFFF'
                        ? 'border-gray-300'
                        : 'border-white/30'
                    }`}
                  />
                )}
                <span>{preset.label}</span>
              </button>
            )
          })}
        </div>

        <label
          htmlFor="store-name-color-picker"
          className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-gray-300 bg-gray-50 px-2.5 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-100 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gray-900 has-[:focus-visible]:ring-offset-2"
        >
          <input
            id="store-name-color-picker"
            type="color"
            aria-label="Color personalizado del nombre de la tienda"
            value={pickerValue}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
            className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
          />
          <span className="font-mono text-[11px] uppercase">
            {normalizedColor ?? 'Auto'}
          </span>
        </label>
      </div>

      {/* Mini vista previa */}
      <div className="overflow-hidden rounded-xl border border-gray-200">
        {hasBannerOverlay ? (
          <div
            className={
              headerStyle === 'floating'
                ? isDarkSurface
                  ? 'bg-slate-900'
                  : 'bg-white'
                : undefined
            }
          >
            <div
              className={`relative flex items-end px-3.5 pb-3 ${
                headerStyle === 'floating' ? 'h-24' : 'h-20'
              }`}
              style={previewCoverStyle}
            >
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/25 to-transparent"
              />
              <div className="relative z-10 flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: brandColor }}
                  className={`flex shrink-0 items-center justify-center text-[10px] font-extrabold text-white ${
                    headerStyle === 'floating'
                      ? `h-10 w-10 rounded-full ring-2 ${
                          isDarkSurface ? 'ring-slate-900' : 'ring-white'
                        }`
                      : 'h-8 w-8 rounded-lg border border-white/60'
                  }`}
                >
                  {displayName.slice(0, 2).toUpperCase()}
                </span>
                <span
                  style={{ color: effectiveTextColor }}
                  className="truncate text-base font-extrabold tracking-tight"
                >
                  {displayName}
                </span>
              </div>
            </div>
            {headerStyle === 'floating' && (
              <div className="flex items-center gap-2 px-3.5 py-2">
                <span className="h-4 w-20 rounded-full bg-emerald-500/15" />
                <span
                  className={`h-4 w-16 rounded-full ${
                    isDarkSurface ? 'bg-slate-800' : 'bg-slate-100'
                  }`}
                />
              </div>
            )}
          </div>
        ) : headerStyle === 'floating' ? (
          <div className={isDarkSurface ? 'bg-slate-900' : 'bg-white'}>
            <div className="relative h-10 w-full" style={previewCoverStyle} />
            <div className="relative -mt-4 flex items-end gap-2.5 px-3.5 pb-3">
              <span
                aria-hidden="true"
                style={{ backgroundColor: brandColor }}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold text-white ring-2 ${
                  isDarkSurface ? 'ring-slate-900' : 'ring-white'
                }`}
              >
                {displayName.slice(0, 2).toUpperCase()}
              </span>
              <span
                style={{ color: effectiveTextColor }}
                className="truncate pb-0.5 text-sm font-extrabold tracking-tight"
              >
                {displayName}
              </span>
            </div>
          </div>
        ) : (
          <div
            className={`flex items-center gap-2.5 px-3.5 py-3 ${
              isDarkSurface ? 'bg-slate-900' : 'bg-white'
            }`}
          >
            <span
              aria-hidden="true"
              style={{ backgroundColor: brandColor }}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold text-white"
            >
              {displayName.slice(0, 2).toUpperCase()}
            </span>
            <span
              style={{ color: effectiveTextColor }}
              className="truncate text-sm font-extrabold tracking-tight"
            >
              {displayName}
            </span>
          </div>
        )}
      </div>

      {/* Sugerencia de contraste */}
      {normalizedColor === null ? (
        hasLowAutoContrast ? (
          <p
            role="status"
            className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-900"
          >
            <AlertTriangle
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
              aria-hidden
            />
            <span>
              Modo automático usa texto oscuro ({autoContrastRatio.toFixed(1)}:1){' '}
              {contrastSurfaceLabel}. Elige <strong>Blanco</strong> para mejorar
              la legibilidad.
            </span>
          </p>
        ) : (
          <p className="text-[11px] text-gray-500">
            {hasBannerOverlay
              ? 'Modo automático: usa texto claro sobre portada con degradado oscuro.'
              : `Modo automático: usa el color de texto del tema (${isDarkSurface ? 'claro' : 'oscuro'}) sobre fondo sólido.`}
          </p>
        )
      ) : hasLowContrast ? (
        <p
          role="status"
          className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-medium text-amber-900"
        >
          <AlertTriangle
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
            aria-hidden
          />
          <span>
            Contraste bajo ({contrastRatio.toFixed(1)}:1) {contrastSurfaceLabel}
            . Prueba otro color o elige{' '}
            <strong>{hasBannerOverlay ? 'Blanco' : 'Automático'}</strong>.
          </span>
        </p>
      ) : (
        <p
          role="status"
          className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            Buen contraste ({contrastRatio?.toFixed(1)}:1){' '}
            {contrastSurfaceLabel}.
          </span>
        </p>
      )}
    </section>
  )
}
