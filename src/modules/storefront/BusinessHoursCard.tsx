'use client'

import {
  BUSINESS_HOURS_DAY_NAMES,
  type BusinessHoursDay,
  type BusinessHoursDayKey,
  type WeeklyBusinessHours,
} from './business-hours'

interface BusinessHoursCardProps {
  enabled: boolean
  onToggleEnabled: () => void
  hours: WeeklyBusinessHours
  onChangeDay: (
    day: BusinessHoursDayKey,
    patch: Partial<BusinessHoursDay>
  ) => void
  onCopyMondayToAll: () => void
  acceptOrdersWhenClosed: boolean
  onToggleAcceptOrdersWhenClosed: () => void
}

const DISPLAY_ORDER: BusinessHoursDayKey[] = ['1', '2', '3', '4', '5', '6', '0']

export function BusinessHoursCard({
  enabled,
  onToggleEnabled,
  hours,
  onChangeDay,
  onCopyMondayToAll,
  acceptOrdersWhenClosed,
  onToggleAcceptOrdersWhenClosed,
}: BusinessHoursCardProps) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900">
            Horarios de Atención
          </h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Muestra en tu catálogo si estás abierto o cerrado y controla los
            pedidos fuera de horario.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Activar horario comercial"
          onClick={onToggleEnabled}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
            enabled ? 'bg-gray-900' : 'bg-gray-200'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {enabled && (
        <div className="mt-4 flex flex-col gap-2">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onCopyMondayToAll}
              className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
            >
              Copiar lunes a toda la semana
            </button>
          </div>

          {DISPLAY_ORDER.map((dayKey) => {
            const day = hours[dayKey]
            return (
              <div
                key={dayKey}
                className="grid grid-cols-[88px_1fr] items-center gap-2 rounded-xl border border-gray-100 bg-gray-50/70 px-2.5 py-2 sm:grid-cols-[88px_auto_1fr_1fr]"
              >
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-800">
                  <input
                    type="checkbox"
                    checked={day.enabled}
                    onChange={(event) =>
                      onChangeDay(dayKey, { enabled: event.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-gray-900"
                  />
                  {BUSINESS_HOURS_DAY_NAMES[dayKey]}
                </label>

                <span className="hidden text-[10px] text-gray-400 sm:inline">
                  ·
                </span>

                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={day.open}
                    disabled={!day.enabled}
                    aria-label={`Apertura ${BUSINESS_HOURS_DAY_NAMES[dayKey]}`}
                    onChange={(event) =>
                      onChangeDay(dayKey, { open: event.target.value })
                    }
                    className="h-8 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 text-[11px] text-gray-900 disabled:opacity-40"
                  />
                  <span className="text-[10px] text-gray-400">a</span>
                </div>

                <input
                  type="time"
                  value={day.close}
                  disabled={!day.enabled}
                  aria-label={`Cierre ${BUSINESS_HOURS_DAY_NAMES[dayKey]}`}
                  onChange={(event) =>
                    onChangeDay(dayKey, { close: event.target.value })
                  }
                  className="h-8 min-w-0 rounded-lg border border-gray-300 bg-white px-2 text-[11px] text-gray-900 disabled:opacity-40"
                />
              </div>
            )
          })}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
        <div>
          <p className="text-xs font-bold text-gray-900">
            Permitir pedidos programados cuando esté cerrado
          </p>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Si lo desactivas, el carrito bloqueará pedidos cuando la tienda esté
            cerrada.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={acceptOrdersWhenClosed}
          aria-label="Permitir pedidos programados cuando esté cerrado"
          onClick={onToggleAcceptOrdersWhenClosed}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
            acceptOrdersWhenClosed ? 'bg-gray-900' : 'bg-gray-200'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              acceptOrdersWhenClosed ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
    </section>
  )
}
