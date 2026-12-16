'use client'

import { Check, Columns2 } from 'lucide-react'
import type { BusinessType } from '@/src/generated/prisma'
import {
  CARD_VARIANT_GROUPS,
  type CardVariant,
} from '@/src/modules/catalog/card-variants'

interface CardVariantSelectorProps {
  value: CardVariant
  onChange: (value: CardVariant) => void
  businessType?: BusinessType
}

function VariantPreview({ variant }: { variant: CardVariant }) {
  if (variant === 'minimal') {
    return (
      <div className="flex h-20 flex-col justify-between rounded-lg border border-gray-200 bg-white p-2">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 shrink-0 rounded-full bg-slate-300" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="h-2 w-3/4 rounded bg-slate-400" />
            <div className="h-1.5 w-1/2 rounded bg-slate-200" />
          </div>
          <div className="h-2.5 w-8 rounded bg-slate-600" />
        </div>
        <div className="flex items-center justify-between">
          <div className="h-3 w-10 rounded-full bg-slate-200" />
          <div className="h-4 w-9 rounded-full bg-gray-900" />
        </div>
      </div>
    )
  }

  if (variant === 'wholesale') {
    return (
      <div className="h-20 overflow-hidden rounded-lg border border-gray-200 bg-white p-1.5">
        <div className="flex gap-1.5">
          <div className="h-7 w-7 shrink-0 rounded-md bg-slate-300" />
          <div className="min-w-0 flex-1 space-y-1 pt-0.5">
            <div className="h-2 w-4/5 rounded bg-slate-400" />
            <div className="h-1.5 w-1/2 rounded bg-slate-200" />
          </div>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-md bg-emerald-50 p-1">
          <div className="h-3 rounded bg-white" />
          <div className="h-3 rounded bg-emerald-200" />
        </div>
        <div className="mt-1.5 flex justify-end">
          <div className="h-4 w-12 rounded-md bg-gray-900" />
        </div>
      </div>
    )
  }

  if (variant === 'premium') {
    return (
      <div className="relative h-20 overflow-hidden rounded-lg border border-gray-200 bg-gradient-to-br from-slate-200 to-slate-300">
        <div className="absolute inset-x-2 bottom-2 flex items-center justify-between rounded-full bg-white/90 px-2 py-1 text-[8px] font-bold text-gray-800">
          <span>$65</span>
          <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-gray-900 text-[8px] text-white">
            +
          </span>
        </div>
      </div>
    )
  }

  if (variant === 'boutique') {
    return (
      <div className="h-20 overflow-hidden rounded-lg border border-gray-200 bg-white p-1.5">
        <div className="flex h-11 items-center justify-center rounded-md bg-slate-100">
          <div className="h-8 w-8 rounded-md bg-slate-300" />
        </div>
        <div className="mt-1.5 space-y-1 px-0.5">
          <div className="h-1.5 w-2/3 rounded bg-slate-300" />
          <div className="h-2 w-1/3 rounded bg-slate-800" />
        </div>
      </div>
    )
  }

  if (variant === 'compact') {
    return (
      <div className="flex h-20 items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2">
        <div className="h-11 w-11 shrink-0 rounded-md bg-slate-300" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="h-2 w-4/5 rounded bg-slate-300" />
          <div className="h-2 w-2/5 rounded bg-slate-400" />
        </div>
        <div className="h-6 w-6 shrink-0 rounded-full bg-gray-900" />
      </div>
    )
  }

  if (variant === 'editorial') {
    return (
      <div className="h-20 overflow-hidden rounded-lg border border-stone-200 bg-stone-50">
        <div className="h-9 w-full bg-stone-300" />
        <div className="space-y-1 p-1.5">
          <div className="h-1.5 w-1/3 rounded bg-stone-300" />
          <div className="h-2 w-3/4 rounded bg-stone-500" />
          <div className="flex items-center justify-between pt-1">
            <div className="h-2 w-1/4 rounded bg-stone-400" />
            <div className="h-4 w-12 rounded-full bg-stone-900" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-20 overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="h-11 w-full bg-slate-300" />
      <div className="space-y-1 p-1.5">
        <div className="h-2 w-3/4 rounded bg-slate-400" />
        <div className="h-1.5 w-full rounded bg-slate-200" />
        <div className="flex items-center justify-between pt-0.5">
          <div className="h-2 w-1/4 rounded bg-slate-500" />
          <div className="h-3.5 w-9 rounded bg-gray-900" />
        </div>
      </div>
    </div>
  )
}

export function CardVariantSelector({
  value,
  onChange,
  businessType,
}: CardVariantSelectorProps) {
  const recommendedGroup =
    businessType === 'FOOD' ? 'food' : businessType ? 'retail' : null

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-gray-900">
          Estilo de tarjetas del catálogo
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Elige cómo se presentarán tus productos en el catálogo público.
        </p>
      </div>

      {CARD_VARIANT_GROUPS.map((group) => (
        <div key={group.id} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-gray-500">
              {group.title}
            </h3>
            {recommendedGroup === group.id && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                Recomendado para tu giro
              </span>
            )}
          </div>

          <div
            role="radiogroup"
            aria-label={group.title}
            className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
              group.options.length > 3 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
            }`}
          >
            {group.options.map((option) => {
              const active = value === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange(option.id)}
                  className={`relative flex cursor-pointer flex-col gap-3 rounded-xl border p-3 text-left transition-all ${
                    active
                      ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900/10'
                      : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/60'
                  }`}
                >
                  {active && (
                    <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-gray-900 text-white">
                      <Check className="h-3.5 w-3.5" aria-hidden />
                    </span>
                  )}
                  <VariantPreview variant={option.id} />
                  <div>
                    <p className="pr-6 text-sm font-bold text-gray-900">
                      {option.name}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-gray-500">
                      {option.description}
                    </p>
                    <span
                      className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      <Columns2 className="h-3 w-3 shrink-0" aria-hidden />
                      {option.columnsHint}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </section>
  )
}
