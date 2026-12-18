import { formatMoney } from '@/src/modules/cash-register/cash.format'
import { ReportInfoTooltip } from './ReportInfoTooltip'
import type { ReportKpiDelta, ReportKpis } from './report.types'

interface ReportKpiCardsProps {
  kpis: ReportKpis
  previousLabel: string
}

function DeltaBadge({
  delta,
  formatPrev,
}: {
  delta: ReportKpiDelta
  formatPrev: (value: number) => string
}) {
  if (delta.deltaPercent === null) {
    return (
      <span className="mt-1.5 inline-flex max-w-full flex-wrap items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold leading-tight text-gray-600">
        Sin previas ({formatPrev(delta.previous)})
      </span>
    )
  }

  const isPositive = delta.deltaPercent > 0
  const isNeutral = delta.deltaPercent === 0
  const sign = isPositive ? '+' : ''
  const pillClass = isNeutral
    ? 'bg-gray-100 text-gray-700'
    : isPositive
      ? 'bg-emerald-100 text-emerald-800'
      : 'bg-rose-100 text-rose-800'

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span
        className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${pillClass}`}
      >
        {sign}
        {delta.deltaPercent.toFixed(1)}%
      </span>
      <span className="truncate text-[10px] text-gray-500 tabular-nums">
        vs {formatPrev(delta.previous)}
      </span>
    </div>
  )
}

export function ReportKpiCards({ kpis, previousLabel }: ReportKpiCardsProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-sm font-extrabold text-gray-900">
            Indicadores clave de ventas
          </h2>
          <ReportInfoTooltip
            label="Regla de fechas y variación %"
            text="Se consideran ventas completadas según su fecha de cobro (o creación si no tiene confirmación). Cada % compara este rango contra el periodo inmediato anterior de la misma duración."
          />
        </div>
        <span className="text-[11px] text-gray-500">
          Comparado contra periodo anterior ({previousLabel})
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <article className="min-w-0 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 sm:p-4">
          <div className="flex items-start justify-between gap-1.5">
            <span className="min-w-0 text-[10px] font-bold uppercase tracking-wide text-emerald-800 sm:text-[11px]">
              Ingresos realizados
            </span>
            <ReportInfoTooltip
              label="Ingresos realizados"
              text="Suma total cobrada de pedidos completados (descuentos ya aplicados, con envíos y propinas). Se toma la fecha de cobro o creación si no tiene confirmación."
            />
          </div>
          <p className="mt-1 truncate text-lg font-extrabold tabular-nums text-emerald-950 sm:text-2xl">
            {formatMoney(kpis.revenue.current)}
          </p>
          <DeltaBadge delta={kpis.revenue} formatPrev={formatMoney} />
        </article>

        <article className="min-w-0 rounded-2xl border border-gray-200 bg-white p-3 shadow-2xs sm:p-4">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-gray-600 sm:text-[11px]">
            Ventas cerradas
          </span>
          <p className="mt-1 truncate text-lg font-extrabold tabular-nums text-gray-900 sm:text-2xl">
            {kpis.ordersCount.current.toLocaleString('es-MX')}
          </p>
          <DeltaBadge
            delta={kpis.ordersCount}
            formatPrev={(v) => v.toLocaleString('es-MX')}
          />
        </article>

        <article className="min-w-0 rounded-2xl border border-gray-200 bg-white p-3 shadow-2xs sm:p-4">
          <div className="flex items-start justify-between gap-1.5">
            <span className="min-w-0 text-[10px] font-bold uppercase tracking-wide text-gray-600 sm:text-[11px]">
              Ticket promedio
            </span>
            <ReportInfoTooltip
              label="Ticket promedio"
              text="Monto promedio por venta cerrada (Ingresos realizados ÷ Ventas cerradas)."
            />
          </div>
          <p className="mt-1 truncate text-lg font-extrabold tabular-nums text-gray-900 sm:text-2xl">
            {formatMoney(kpis.averageTicket.current)}
          </p>
          <DeltaBadge delta={kpis.averageTicket} formatPrev={formatMoney} />
        </article>

        <article className="min-w-0 rounded-2xl border border-gray-200 bg-white p-3 shadow-2xs sm:p-4">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-gray-600 sm:text-[11px]">
            Unidades vendidas
          </span>
          <p className="mt-1 truncate text-lg font-extrabold tabular-nums text-gray-900 sm:text-2xl">
            {kpis.unitsSold.current.toLocaleString('es-MX')}
          </p>
          <DeltaBadge
            delta={kpis.unitsSold}
            formatPrev={(v) => v.toLocaleString('es-MX')}
          />
        </article>
      </div>

      {/* Cinta de control operativo: descuentos, propinas, envíos y cancelaciones */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
            Descuentos / Cupones
          </span>
          <span className="mt-0.5 block text-sm font-extrabold text-gray-900">
            {formatMoney(kpis.discountsTotal)}
          </span>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
            Propinas
          </span>
          <span className="mt-0.5 block text-sm font-extrabold text-gray-900">
            {formatMoney(kpis.tipsTotal)}
          </span>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white px-3.5 py-2.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
            Cargos de envío
          </span>
          <span className="mt-0.5 block text-sm font-extrabold text-gray-900">
            {formatMoney(kpis.deliveryFeesTotal)}
          </span>
        </div>

        <div
          className={`rounded-xl border px-3.5 py-2.5 ${
            kpis.cancelledCount > 0
              ? 'border-rose-200 bg-rose-50/70'
              : 'border-gray-200 bg-white'
          }`}
        >
          <span
            className={`block text-[10px] font-semibold uppercase tracking-wide ${
              kpis.cancelledCount > 0 ? 'text-rose-700' : 'text-gray-500'
            }`}
          >
            Cancelaciones
          </span>
          <span
            className={`mt-0.5 block text-sm font-extrabold ${
              kpis.cancelledCount > 0 ? 'text-rose-900' : 'text-gray-900'
            }`}
          >
            {kpis.cancelledCount}{' '}
            <span className="text-xs font-semibold">
              ({formatMoney(kpis.cancelledAmount)})
            </span>
          </span>
        </div>
      </div>
    </section>
  )
}
