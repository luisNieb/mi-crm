'use client'

import { useRef } from 'react'
import { Check, ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import {
  CATALOG_HEADER_STYLES,
  type CatalogHeaderStyle,
} from '@/src/modules/catalog/header-styles'

interface HeaderStyleSelectorProps {
  headerStyle: CatalogHeaderStyle
  coverUrl: string | null
  tagline: string
  isUploadingCover: boolean
  coverUploadError: string | null
  onChangeHeaderStyle: (value: CatalogHeaderStyle) => void
  onUploadCover: (file: File) => void
  onRemoveCover: () => void
  onChangeTagline: (value: string) => void
}

function HeaderMiniPreview({ style }: { style: CatalogHeaderStyle }) {
  if (style === 'minimal') {
    return (
      <div className="flex h-20 flex-col justify-center gap-2 rounded-lg border border-gray-200 bg-white p-2.5">
        <div className="flex items-center gap-2">
          <span className="h-5 w-5 rounded-md bg-gray-900" />
          <div className="min-w-0 flex-1">
            <div className="h-1.5 w-2/3 rounded bg-gray-800" />
            <div className="mt-1 h-1 w-1/2 rounded bg-gray-200" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1">
          <span className="h-4 rounded bg-gray-100" />
          <span className="h-4 rounded bg-gray-100" />
          <span className="h-4 rounded bg-gray-100" />
        </div>
      </div>
    )
  }

  if (style === 'floating') {
    return (
      <div className="h-20 overflow-hidden rounded-lg border border-gray-200 bg-white p-2">
        <div className="h-9 rounded-md bg-gradient-to-r from-slate-800 via-slate-600 to-slate-400" />
        <div className="-mt-3.5 flex items-end gap-2 px-1">
          <span className="h-7 w-7 rounded-full border-2 border-white bg-gray-900 shadow-sm" />
          <div className="min-w-0 flex-1 pb-1">
            <div className="h-1.5 w-2/3 rounded bg-gray-800" />
            <div className="mt-1 h-1 w-1/3 rounded bg-gray-200" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative h-20 overflow-hidden rounded-lg border border-gray-200 bg-white p-2">
      <div className="relative h-full overflow-hidden rounded-md bg-gradient-to-br from-gray-900 via-gray-700 to-gray-500">
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
        <div className="absolute inset-x-2 bottom-2 flex items-end gap-1.5">
          <span className="h-5 w-5 rounded-md border border-white/40 bg-white/20" />
          <div className="min-w-0 flex-1">
            <div className="h-1.5 w-2/3 rounded bg-white/90" />
            <div className="mt-1 h-1 w-3/4 rounded bg-white/45" />
            <div className="mt-1.5 flex gap-1">
              <span className="h-2.5 w-8 rounded-full bg-white/25" />
              <span className="h-2.5 w-8 rounded-full bg-white/25" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function HeaderStyleSelector({
  headerStyle,
  coverUrl,
  tagline,
  isUploadingCover,
  coverUploadError,
  onChangeHeaderStyle,
  onUploadCover,
  onRemoveCover,
  onChangeTagline,
}: HeaderStyleSelectorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-gray-900">
          Cabecera del catálogo
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Elige cómo se presenta tu negocio en la parte superior del catálogo
          público.
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Diseño de cabecera del catálogo"
        className="grid gap-3 sm:grid-cols-3"
      >
        {CATALOG_HEADER_STYLES.map((style) => {
          const active = headerStyle === style.id
          return (
            <button
              key={style.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChangeHeaderStyle(style.id)}
              className={`relative cursor-pointer rounded-xl border p-2.5 text-left transition-all ${
                active
                  ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900/10'
                  : 'border-gray-200 bg-white hover:border-gray-300'
              }`}
            >
              <HeaderMiniPreview style={style.id} />
              <span className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-gray-900">
                  {style.label}
                </span>
                {active && (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-gray-900 text-white">
                    <Check className="h-2.5 w-2.5" aria-hidden />
                  </span>
                )}
              </span>
              <span className="mt-1 block text-[10px] leading-relaxed text-gray-500">
                {style.description}
              </span>
              <span className="mt-2 flex flex-wrap gap-1">
                {style.usesCoverUrl && (
                  <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-bold text-gray-600">
                    Portada
                  </span>
                )}
                {style.usesTagline && (
                  <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-bold text-gray-600">
                    Eslogan
                  </span>
                )}
                {!style.usesCoverUrl && (
                  <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-bold text-gray-600">
                    Sin portada
                  </span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      <div className="border-t border-gray-100 pt-4">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
            Portada panorámica
          </p>
          <p className="text-[11px] text-gray-500">
            Se muestra en los diseños Portada con Logo Flotante y Hero
            Comercial. Recomendado: 1400 × 500 px.
          </p>
        </div>

        <div className="mt-3 overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt="Portada actual del catálogo"
              className="aspect-[16/5] w-full object-cover sm:aspect-[3/1]"
            />
          ) : (
            <div className="flex aspect-[16/5] w-full flex-col items-center justify-center gap-1.5 text-gray-400 sm:aspect-[3/1]">
              <ImagePlus className="h-6 w-6" aria-hidden />
              <span className="text-[11px] font-medium">
                Sin portada: se usará un degradado con tu color de marca
              </span>
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onUploadCover(file)
              event.target.value = ''
            }}
            className="hidden"
          />
          <button
            type="button"
            disabled={isUploadingCover}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-800 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isUploadingCover ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-400 border-t-transparent" />
                Subiendo...
              </>
            ) : coverUrl ? (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                Reemplazar portada
              </>
            ) : (
              <>
                <ImagePlus className="h-3.5 w-3.5" aria-hidden />
                Subir portada
              </>
            )}
          </button>

          {coverUrl && !isUploadingCover && (
            <button
              type="button"
              onClick={onRemoveCover}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
              Quitar
            </button>
          )}
        </div>

        {coverUploadError && (
          <p className="mt-2 text-xs font-medium text-red-600">
            {coverUploadError}
          </p>
        )}
      </div>

      {headerStyle === 'hero' && (
        <div className="border-t border-gray-100 pt-4">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="catalog-tagline"
              className="text-xs font-bold uppercase tracking-wide text-gray-500"
            >
              Eslogan comercial
            </label>
            <span className="text-[10px] font-semibold text-gray-400">
              {tagline.length}/120
            </span>
          </div>
          <input
            id="catalog-tagline"
            type="text"
            maxLength={120}
            value={tagline}
            onChange={(event) => onChangeTagline(event.target.value)}
            placeholder="Café de especialidad y pan recién horneado"
            className="mt-2 h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
          />
          <p className="mt-1.5 text-[11px] text-gray-500">
            Aparece debajo del nombre del negocio en el Hero Comercial.
          </p>
        </div>
      )}
    </section>
  )
}
