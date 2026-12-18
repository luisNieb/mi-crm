import { formatMoney } from '@/src/modules/cash-register/cash.format'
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
      <span className="mt-1.5 inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
        Sin ventas previas ({formatPrev(delta.previous)})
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
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${pillClass}`}
      >
        {sign}
        {delta.deltaPercent.toFixed(1)}%
      </span>
      <span className="text-[10px] text-gray-500">
        vs {formatPrev(delta.previous)}
      </span>
    </div>
  )
}

export function ReportKpiCards({ kpis, previousLabel }: ReportKpiCardsProps) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-extrabold text-gray-900">
          Indicadores clave de ventas
        </h2>
        <span className="text-[11px] text-gray-500">
          Comparado contra periodo anterior ({previousLabel})
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
            Ingresos realizados
          </span>
          <p className="mt-1 text-2xl font-extrabold text-emerald-950">
            {formatMoney(kpis.revenue.current)}
          </p>
          <DeltaBadge delta={kpis.revenue} formatPrev={formatMoney} />
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
            Ventas cerradas
          </span>
          <p className="mt-1 text-2xl font-extrabold text-gray-900">
            {kpis.ordersCount.current.toLocaleString('es-MX')}
          </p>
          <DeltaBadge
            delta={kpis.ordersCount}
            formatPrev={(v) => v.toLocaleString('es-MX')}
          />
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
            Ticket promedio
          </span>
          <p className="mt-1 text-2xl font-extrabold text-gray-900">
            {formatMoney(kpis.averageTicket.current)}
          </p>
          <DeltaBadge delta={kpis.averageTicket} formatPrev={formatMoney} />
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-bold uppercase tracking-wide text-gray-600">
            Unidades vendidas
          </span>
          <p className="mt-1 text-2xl font-extrabold text-gray-900">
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
