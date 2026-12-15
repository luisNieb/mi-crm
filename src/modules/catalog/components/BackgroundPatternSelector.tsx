'use client'

import { Check } from 'lucide-react'
import {
  CATALOG_PATTERNS,
  PATTERN_INTENSITIES,
  PATTERN_PRESET_COLORS,
  getCatalogBackgroundStyle,
  type CatalogPattern,
  type PatternIntensity,
} from '@/src/modules/catalog/background-patterns'

interface BackgroundPatternSelectorProps {
  pattern: CatalogPattern
  color: string
  intensity: PatternIntensity
  onChangePattern: (value: CatalogPattern) => void
  onChangeColor: (value: string) => void
  onChangeIntensity: (value: PatternIntensity) => void
}

export function BackgroundPatternSelector({
  pattern,
  color,
  intensity,
  onChangePattern,
  onChangeColor,
  onChangeIntensity,
}: BackgroundPatternSelectorProps) {
  const previewStyle = getCatalogBackgroundStyle(pattern, color, intensity)

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-gray-900">
          Fondo del catálogo
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Personaliza el patrón que se muestra detrás de tus productos en el
          catálogo público.
        </p>
      </div>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
          Patrón
        </p>
        <div
          role="radiogroup"
          aria-label="Patrón de fondo del catálogo"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {CATALOG_PATTERNS.map((option) => {
            const active = pattern === option.id
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChangePattern(option.id)}
                style={getCatalogBackgroundStyle(option.id, color, intensity)}
                className={`relative h-16 cursor-pointer overflow-hidden rounded-xl border text-left transition-all ${
                  active
                    ? 'border-gray-900 ring-2 ring-gray-900/20'
                    : 'border-gray-200 hover:border-gray-400'
                }`}
              >
                {active && (
                  <span className="absolute right-1.5 top-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-gray-900 text-white">
                    <Check className="h-3 w-3" aria-hidden />
                  </span>
                )}
                <span className="absolute inset-x-1.5 bottom-1.5 truncate rounded-md bg-white/95 px-1.5 py-1 text-[10px] font-bold text-gray-800 shadow-sm">
                  {option.label}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
            Color del patrón
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {PATTERN_PRESET_COLORS.map((presetColor) => {
              const active = color.toLowerCase() === presetColor
              return (
                <button
                  key={presetColor}
                  type="button"
                  onClick={() => onChangeColor(presetColor)}
                  aria-label={`Color ${presetColor}`}
                  aria-pressed={active}
                  style={{ backgroundColor: presetColor }}
                  className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 transition-transform hover:scale-105 ${
                    active
                      ? 'border-gray-900 ring-2 ring-gray-900/15'
                      : 'border-white shadow-sm ring-1 ring-gray-200'
                  }`}
                >
                  {active && (
                    <Check className="h-4 w-4 text-white" aria-hidden />
                  )}
                </button>
              )
            })}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5">
              <input
                type="color"
                value={color}
                onChange={(event) => onChangeColor(event.target.value)}
                aria-label="Color personalizado del patrón"
                className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="text-[11px] font-semibold uppercase text-gray-600">
                {color}
              </span>
            </label>
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
            Intensidad
          </p>
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-gray-100 p-1">
            {PATTERN_INTENSITIES.map((option) => {
              const active = intensity === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onChangeIntensity(option.id)}
                  className={`cursor-pointer rounded-lg px-2 py-2 text-xs font-bold transition-colors ${
                    active
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  <span className="block">{option.label}</span>
                  <span className="block text-[9px] font-medium text-gray-400">
                    {Math.round(option.opacity * 1000) / 10}%
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">
          Vista previa en vivo
        </p>
        <div
          style={previewStyle}
          className="flex min-h-44 items-center justify-center rounded-2xl border border-gray-200 p-4"
        >
          <div className="w-40 rounded-2xl border border-gray-200 bg-white p-2.5 shadow-md">
            <div className="h-24 w-full rounded-xl bg-gradient-to-br from-amber-200 via-orange-200 to-rose-200" />
            <p className="mt-2 line-clamp-1 text-xs font-extrabold text-gray-900">
              Producto de ejemplo
            </p>
            <p className="mt-0.5 line-clamp-1 text-[10px] text-gray-500">
              Así se verá tu catálogo
            </p>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-sm font-black text-gray-900">$65</span>
              <span className="rounded-full bg-gray-900 px-2.5 py-1 text-[9px] font-bold text-white">
                Agregar
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
