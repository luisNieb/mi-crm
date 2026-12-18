'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  Calendar,
  ChevronDown,
  Download,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/src/components/ui/Button'
import { SalesAssistantModal } from '@/src/modules/analytics-ai/SalesAssistantModal'
import { FinancialSummaryCards } from '@/src/modules/finance/FinancialSummaryCards'
import { formatShortMexicoDateKey } from './report.date-range'
import { ReportBreakdowns } from './ReportBreakdowns'
import { ReportCashShiftsTable } from './ReportCashShiftsTable'
import { ReportInfoTooltip } from './ReportInfoTooltip'
import { ReportKpiCards } from './ReportKpiCards'
import { ReportSalesChart } from './ReportSalesChart'
import type {
  ReportExportKind,
  ReportPreset,
  SalesReportData,
} from './report.types'

interface ReportsViewProps {
  data: SalesReportData
}

const PRESET_OPTIONS: ReadonlyArray<{
  value: Exclude<ReportPreset, 'custom'>
  label: string
}> = [
  { value: 'hoy', label: 'Hoy' },
  { value: 'ayer', label: 'Ayer' },
  { value: '7d', label: '7 días' },
  { value: '30d', label: '30 días' },
  { value: 'mes', label: 'Este mes' },
]

const EXPORT_OPTIONS: ReadonlyArray<{
  kind: ReportExportKind
  label: string
  description: string
}> = [
  {
    kind: 'ventas',
    label: 'Ventas',
    description: 'Órdenes completadas y detalle',
  },
  {
    kind: 'productos',
    label: 'Productos',
    description: 'Ranking, unidades y margen',
  },
  {
    kind: 'cortes',
    label: 'Cortes de caja',
    description: 'Turnos, arqueos y diferencias',
  },
]

function buildExportUrl(
  data: SalesReportData,
  kind: ReportExportKind
): string {
  const params = new URLSearchParams()
  params.set('rango', data.range.preset)
  if (data.range.preset === 'custom') {
    params.set('desde', data.range.fromKey)
    params.set('hasta', data.range.toKey)
  }
  params.set('tipo', kind)
  return `/api/reports/export?${params.toString()}`
}

export function ReportsView({ data }: ReportsViewProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [isCustomOpen, setIsCustomOpen] = useState(
    data.range.preset === 'custom'
  )
  const [customFrom, setCustomFrom] = useState(data.range.fromKey)
  const [customTo, setCustomTo] = useState(data.range.toKey)
  const [isAiModalOpen, setIsAiModalOpen] = useState(false)
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false)
  const exportMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isExportMenuOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target || exportMenuRef.current?.contains(target)) return
      setIsExportMenuOpen(false)
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsExportMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isExportMenuOpen])

  const shortRangeText =
    data.range.fromKey === data.range.toKey
      ? formatShortMexicoDateKey(data.range.fromKey)
      : `${formatShortMexicoDateKey(data.range.fromKey)} – ${formatShortMexicoDateKey(data.range.toKey)}`

  const navigatePreset = (preset: Exclude<ReportPreset, 'custom'>) => {
    setIsCustomOpen(false)
    startTransition(() => {
      router.push(`/reportes?rango=${preset}`)
    })
  }

  const handleApplyCustom = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!customFrom || !customTo) return
    const params = new URLSearchParams({
      rango: 'custom',
      desde: customFrom,
      hasta: customTo,
    })
    startTransition(() => {
      router.push(`/reportes?${params.toString()}`)
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 pb-10 pt-1">
      {/* Encabezado y acciones */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-gray-900">Reportes</h1>
          <p className="text-xs text-gray-500">
            Analítica de ventas, productos, balance financiero y cortes de{' '}
            {data.storeName}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsAiModalOpen(true)}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-800 transition-colors hover:bg-indigo-100"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Analista IA
          </button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isPending}
            onClick={() => startTransition(() => router.refresh())}
            className="text-xs font-semibold text-gray-700"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            Actualizar
          </Button>
        </div>
      </div>

      {/* Barra de filtros de fechas + exportaciones CSV */}
      <section className="flex flex-col gap-2.5 rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs sm:gap-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="-mx-1 flex flex-nowrap items-center gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {PRESET_OPTIONS.map((option) => {
              const active =
                !isCustomOpen && data.range.preset === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  disabled={isPending}
                  onClick={() => navigatePreset(option.value)}
                  className={`shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}

            <button
              type="button"
              onClick={() => {
                setCustomFrom(data.range.fromKey)
                setCustomTo(data.range.toKey)
                setIsCustomOpen((prev) => !prev)
              }}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                isCustomOpen || data.range.preset === 'custom'
                  ? 'bg-slate-900 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden />
              Personalizado
            </button>
          </div>

          {/* Exportación CSV consolidada del rango completo */}
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:shrink-0 sm:justify-end">
            <p className="min-w-0 truncate text-[11px] text-gray-500 sm:hidden">
              <strong className="font-semibold text-gray-800">
                {shortRangeText}
              </strong>{' '}
              ({data.range.daysCount}{' '}
              {data.range.daysCount === 1 ? 'día' : 'días'}) · vs.{' '}
              {data.range.previousLabel}
            </p>

            <div
              ref={exportMenuRef}
              className="relative flex shrink-0 items-center gap-1.5"
            >
              <ReportInfoTooltip
                label="Exportación CSV completa"
                text="Descarga todos los registros coincidentes del rango seleccionado (no solo una vista previa), listos para Excel en UTF-8."
              />

              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={isExportMenuOpen}
                onClick={() => setIsExportMenuOpen((prev) => !prev)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden />
                <span>Exportar CSV</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    isExportMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden
                />
              </button>

              {isExportMenuOpen && (
                <div
                  role="menu"
                  aria-label="Opciones de exportación CSV"
                  className="absolute right-0 top-full z-40 mt-1.5 w-56 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg"
                >
                  {EXPORT_OPTIONS.map((option) => (
                    <a
                      key={option.kind}
                      href={buildExportUrl(data, option.kind)}
                      download
                      role="menuitem"
                      onClick={() => setIsExportMenuOpen(false)}
                      className="flex items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-gray-50"
                    >
                      <Download
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                        aria-hidden
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-gray-900">
                          {option.label}
                        </span>
                        <span className="block text-[10px] text-gray-500">
                          {option.description}
                        </span>
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="hidden flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500 sm:flex">
          <span>
            Periodo activo:{' '}
            <strong className="text-gray-800">{data.range.label}</strong> (
            {data.range.fromKey}
            {data.range.fromKey !== data.range.toKey
              ? ` a ${data.range.toKey}`
              : ''}
            , {data.range.daysCount}{' '}
            {data.range.daysCount === 1 ? 'día' : 'días'} · hora de México)
          </span>
          <span>Comparando contra: {data.range.previousLabel}</span>
        </div>

        {isCustomOpen && (
          <form
            onSubmit={handleApplyCustom}
            className="flex flex-wrap items-end gap-2.5 border-t border-gray-100 pt-3"
          >
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-gray-600">
              Desde
              <input
                type="date"
                required
                value={customFrom}
                max={customTo || undefined}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-900"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] font-semibold text-gray-600">
              Hasta
              <input
                type="date"
                required
                value={customTo}
                min={customFrom || undefined}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-900"
              />
            </label>
            <Button
              type="submit"
              size="sm"
              isLoading={isPending}
              className="text-xs font-bold"
            >
              Aplicar rango
            </Button>
          </form>
        )}
      </section>

      {/* KPIs principales + control operativo */}
      <ReportKpiCards
        kpis={data.kpis}
        previousLabel={data.range.previousLabel}
      />

      {/* Gráfica de tendencia diaria y por hora */}
      <ReportSalesChart
        dailySeries={data.dailySeries}
        hourlySeries={data.hourlySeries}
      />

      {/* Desglose financiero del periodo (ingresos, inversiones, gastos, balance) */}
      <FinancialSummaryCards
        summary={data.financialSummary}
        showExpectedCash={false}
      />

      {/* Métodos de pago, canales, entregas, top productos y categorías */}
      <ReportBreakdowns
        byPaymentMethod={data.byPaymentMethod}
        byChannel={data.byChannel}
        byFulfillment={data.byFulfillment}
        topProducts={data.topProducts}
        topCategories={data.topCategories}
      />

      {/* Cortes y movimientos de caja */}
      <ReportCashShiftsTable cashShifts={data.cashShifts} />

      {isAiModalOpen && (
        <SalesAssistantModal onClose={() => setIsAiModalOpen(false)} />
      )}
    </div>
  )
}
