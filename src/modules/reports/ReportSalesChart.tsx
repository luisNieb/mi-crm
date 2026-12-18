'use client'

import { useState } from 'react'
import { formatMoney } from '@/src/modules/cash-register/cash.format'
import type { DailySalesPoint, HourlySalesPoint } from './report.types'

interface ReportSalesChartProps {
  dailySeries: DailySalesPoint[]
  hourlySeries: HourlySalesPoint[]
}

export function ReportSalesChart({
  dailySeries,
  hourlySeries,
}: ReportSalesChartProps) {
  const [mode, setMode] = useState<'daily' | 'hourly'>(() =>
    dailySeries.length <= 1 ? 'hourly' : 'daily'
  )
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)

  const points =
    mode === 'daily'
      ? dailySeries.map((point) => ({
          key: point.dateKey,
          label: point.label,
          shortLabel: point.label,
          revenue: point.revenue,
          ordersCount: point.ordersCount,
        }))
      : hourlySeries.map((point) => ({
          key: String(point.hour),
          label: `${String(point.hour).padStart(2, '0')}:00 – ${String(point.hour).padStart(2, '0')}:59`,
          shortLabel: point.label,
          revenue: point.revenue,
          ordersCount: point.ordersCount,
        }))

  const maxRevenue = points.reduce(
    (max, item) => (item.revenue > max ? item.revenue : max),
    0
  )

  const peakIndex = points.reduce(
    (bestIdx, item, idx) =>
      item.revenue > (points[bestIdx]?.revenue ?? -1) ? idx : bestIdx,
    0
  )

  const activeIndex =
    selectedIndex !== null && selectedIndex < points.length
      ? selectedIndex
      : maxRevenue > 0
        ? peakIndex
        : null
  const activePoint = activeIndex !== null ? points[activeIndex] : null

  const chartHeight = 164
  const barSlotWidth = mode === 'daily' ? Math.max(22, Math.min(44, 620 / Math.max(1, points.length))) : 26
  const svgWidth = Math.max(600, points.length * barSlotWidth)
  const labelStride =
    mode === 'hourly'
      ? 3
      : points.length <= 10
        ? 1
        : points.length <= 20
          ? 2
          : Math.ceil(points.length / 10)

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-gray-900">
            Tendencia de ventas
          </h2>
          <p className="text-[11px] text-gray-500">
            {mode === 'daily'
              ? 'Ingresos por día en hora de México.'
              : 'Distribución por hora del día (America/Mexico_City).'}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-gray-200 bg-gray-50 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('daily')
              setSelectedIndex(null)
            }}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              mode === 'daily'
                ? 'bg-gray-900 text-white'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Por día
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('hourly')
              setSelectedIndex(null)
            }}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
              mode === 'hourly'
                ? 'bg-gray-900 text-white'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Por hora (MX)
          </button>
        </div>
      </div>

      {maxRevenue <= 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-10 text-center text-xs text-gray-500">
          No hay ventas completadas en este periodo para graficar.
        </div>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
            {activePoint ? (
              <>
                <span className="font-bold text-slate-700">
                  {activeIndex === peakIndex && selectedIndex === null
                    ? 'Pico del periodo · '
                    : ''}
                  {activePoint.label}
                </span>
                <span className="font-extrabold text-emerald-700">
                  {formatMoney(activePoint.revenue)}{' '}
                  <span className="font-semibold text-slate-500">
                    ({activePoint.ordersCount}{' '}
                    {activePoint.ordersCount === 1 ? 'venta' : 'ventas'})
                  </span>
                </span>
              </>
            ) : (
              <span className="text-slate-500">
                Toca o pasa el cursor sobre una barra para ver el detalle.
              </span>
            )}
          </div>

          <div className="mt-3 overflow-x-auto pb-1">
            <svg
              viewBox={`0 0 ${svgWidth} ${chartHeight + 32}`}
              className="h-52 w-full min-w-[540px]"
              role="img"
              aria-label={
                mode === 'daily'
                  ? 'Gráfica de ingresos por día'
                  : 'Gráfica de ingresos por hora'
              }
            >
              {/* Líneas guía horizontales */}
              {[0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = Math.round(chartHeight - chartHeight * ratio) + 6
                return (
                  <line
                    key={ratio}
                    x1={0}
                    y1={y}
                    x2={svgWidth}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                    strokeWidth={1}
                  />
                )
              })}

              {points.map((point, index) => {
                const xCenter = index * barSlotWidth + barSlotWidth / 2
                const barWidth = Math.max(8, Math.min(24, barSlotWidth * 0.62))
                const barHeight =
                  point.revenue > 0
                    ? Math.max(4, (point.revenue / maxRevenue) * (chartHeight - 10))
                    : 2
                const y = chartHeight - barHeight + 6
                const isActive = activeIndex === index
                const showTick =
                  index % labelStride === 0 || index === points.length - 1

                return (
                  <g
                    key={point.key}
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => setSelectedIndex(index)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={index * barSlotWidth}
                      y={0}
                      width={barSlotWidth}
                      height={chartHeight + 28}
                      fill="transparent"
                    />
                    <rect
                      x={xCenter - barWidth / 2}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx={4}
                      fill={
                        point.revenue === 0
                          ? '#e2e8f0'
                          : isActive
                            ? '#059669'
                            : '#34d399'
                      }
                    />
                    {showTick && (
                      <text
                        x={xCenter}
                        y={chartHeight + 22}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={isActive ? 700 : 500}
                        fill={isActive ? '#0f172a' : '#64748b'}
                      >
                        {point.shortLabel}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          </div>
        </>
      )}
    </section>
  )
}
