'use client'

import { Button } from '@/src/components/ui/Button'
import type { LoyaltySettings } from './loyalty.types'
import { useLoyaltySettings } from './useLoyaltySettings'

interface LoyaltySettingsCardProps {
  initialSettings: LoyaltySettings
}

export function LoyaltySettingsCard({
  initialSettings,
}: LoyaltySettingsCardProps) {
  const l = useLoyaltySettings(initialSettings)

  return (
    <section
      className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs"
      onKeyDown={(event) => {
        if (
          event.key === 'Enter' &&
          (event.target as HTMLElement | null)?.tagName === 'INPUT'
        ) {
          event.preventDefault()
          void l.handleSave()
        }
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-gray-900">
            Programa de lealtad y tarjeta digital
          </h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Fideliza a tus clientes con sellos o puntos y una tarjeta digital
            que pueden guardar en su celular.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={l.loyaltyEnabled}
          aria-label="Programa de lealtad y tarjeta digital"
          onClick={() => l.setLoyaltyEnabled(!l.loyaltyEnabled)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
            l.loyaltyEnabled ? 'bg-gray-900' : 'bg-gray-200'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              l.loyaltyEnabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {l.loyaltyEnabled && (
        <div className="mt-4 flex flex-col gap-3.5">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold text-gray-600">
              Modalidad
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => l.setLoyaltyType('STAMPS')}
                aria-pressed={l.loyaltyType === 'STAMPS'}
                className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  l.loyaltyType === 'STAMPS'
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
                }`}
              >
                <span className="block text-xs font-bold">
                  Tarjeta de sellos
                </span>
                <span
                  className={`mt-0.5 block text-[10px] ${
                    l.loyaltyType === 'STAMPS'
                      ? 'text-white/75'
                      : 'text-gray-500'
                  }`}
                >
                  1 sello por compra
                </span>
              </button>

              <button
                type="button"
                onClick={() => l.setLoyaltyType('POINTS')}
                aria-pressed={l.loyaltyType === 'POINTS'}
                className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  l.loyaltyType === 'POINTS'
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50'
                }`}
              >
                <span className="block text-xs font-bold">Puntos</span>
                <span
                  className={`mt-0.5 block text-[10px] ${
                    l.loyaltyType === 'POINTS'
                      ? 'text-white/75'
                      : 'text-gray-500'
                  }`}
                >
                  1 punto por cada $100 de compra
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="loyalty-target"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                {l.loyaltyType === 'STAMPS'
                  ? 'Meta de sellos para recompensa'
                  : 'Meta de puntos para recompensa'}
              </label>
              <input
                id="loyalty-target"
                type="number"
                min={1}
                max={1000}
                step={1}
                value={l.target}
                onChange={(event) => l.setTarget(event.target.value)}
                placeholder={l.loyaltyType === 'STAMPS' ? '5' : '100'}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-900"
              />
              <p className="mt-1 text-[10px] text-gray-500">
                {l.loyaltyType === 'STAMPS'
                  ? 'Ej. 5 sellos para una recompensa.'
                  : 'Ej. 100 puntos para una recompensa.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="loyalty-discount"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                Descuento monetario opcional ($)
              </label>
              <input
                id="loyalty-discount"
                type="number"
                min={0}
                step="0.5"
                value={l.rewardDiscount}
                onChange={(event) => l.setRewardDiscount(event.target.value)}
                placeholder="0"
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900"
              />
              <p className="mt-1 text-[10px] text-gray-500">
                Ej. 50 para $50 de descuento al canjear.
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor="loyalty-reward-description"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Descripción de la recompensa
            </label>
            <input
              id="loyalty-reward-description"
              type="text"
              maxLength={160}
              value={l.rewardDescription}
              onChange={(event) => l.setRewardDescription(event.target.value)}
              placeholder={
                l.loyaltyType === 'STAMPS'
                  ? 'Bebida mediana gratis'
                  : '$50 de descuento'
              }
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400"
            />
            <p className="mt-1 text-[10px] text-gray-500">
              Se muestra en la tarjeta digital de tus clientes.
            </p>
          </div>
        </div>
      )}

      {l.error && (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
          {l.error}
        </p>
      )}

      {l.success && (
        <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          ✓ {l.success}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
            l.isDirty ? 'text-amber-600' : 'text-emerald-600'
          }`}
        >
          {l.isDirty ? 'Cambios sin guardar' : '✓ Guardado'}
        </span>

        <Button
          type="button"
          size="sm"
          isLoading={l.isPending}
          disabled={!l.isDirty || l.isPending}
          onClick={() => void l.handleSave()}
        >
          Guardar lealtad
        </Button>
      </div>
    </section>
  )
}
