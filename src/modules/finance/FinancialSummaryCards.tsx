'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { FinancialSummary } from './finance.types'

type SummaryCardKey = 'sales' | 'investments' | 'expenses' | 'balance'

function formatMoney(value: number): string {
  const sign = value < 0 ? '-' : ''
  return `${sign}$${Math.abs(value).toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

interface FinancialSummaryCardsProps {
  summary: FinancialSummary
  className?: string
  /** Layout compacto en 2 columnas para el tab de balance en /caja. */
  compact?: boolean
  /** Oculta la tarjeta de efectivo en cajón cuando ya se muestra en el turno. */
  showExpectedCash?: boolean
}

function MobileDetailToggle({
  isExpanded,
  onToggle,
  colorClass,
}: {
  isExpanded: boolean
  onToggle: () => void
  colorClass: string
}) {
  return (
    <button
      type="button"
      aria-expanded={isExpanded}
      onClick={onToggle}
      className={`mt-auto inline-flex w-fit cursor-pointer items-center gap-1 pt-2 text-[11px] font-bold md:hidden ${colorClass}`}
    >
      <span>{isExpanded ? 'Ocultar' : 'Ver detalle'}</span>
      {isExpanded ? (
        <ChevronUp className="h-3.5 w-3.5" aria-hidden />
      ) : (
        <ChevronDown className="h-3.5 w-3.5" aria-hidden />
      )}
    </button>
  )
}

export function FinancialSummaryCards({
  summary,
  className = '',
  compact = false,
  showExpectedCash = true,
}: FinancialSummaryCardsProps) {
  const [expandedCards, setExpandedCards] = useState<
    Record<SummaryCardKey, boolean>
  >({
    sales: false,
    investments: false,
    expenses: false,
    balance: false,
  })

  const toggleCard = (key: SummaryCardKey) => {
    setExpandedCards((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const { sales, investments, expenses, expectedCash, netBalance } = summary
  const balancePositive = netBalance >= 0
  const cardPadding = compact ? 'p-3' : 'p-3 md:p-4'
  const amountClass = compact
    ? 'mt-1 truncate text-lg font-bold tabular-nums md:text-xl md:font-extrabold'
    : 'mt-1 truncate text-lg font-bold tabular-nums md:text-2xl md:font-extrabold'
  const detailGap = compact ? 'mt-2' : 'mt-2.5 md:mt-3'

  return (
    <section className={`flex flex-col gap-3 ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-gray-900">
            Resumen financiero
          </h2>
          <p className="text-[11px] text-gray-500">
            {summary.range.label} · Ingresos, inversiones y gastos de la tienda.
          </p>
        </div>
      </div>

      <div
        className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${
          compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 xl:grid-cols-4'
        }`}
      >
        <article
          className={`flex min-w-0 flex-col rounded-2xl border border-emerald-200 bg-emerald-50/70 ${cardPadding}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-800 md:text-[11px]">
            <span className="md:hidden">Ingresos</span>
            <span className="hidden md:inline">Ingresos por ventas</span>
          </span>
          <p className={`${amountClass} text-emerald-950`}>
            {formatMoney(sales.total)}
          </p>
          <p className="mt-0.5 text-[10px] text-emerald-700">
            {sales.ordersCount} {sales.ordersCount === 1 ? 'venta' : 'ventas'}{' '}
            completadas
          </p>
          <div
            className={`${detailGap} ${
              expandedCards.sales ? 'flex' : 'hidden'
            } flex-col gap-1 border-t border-emerald-200/70 pt-2 text-[11px] text-emerald-900 md:flex`}
          >
            <div className="flex justify-between gap-2">
              <span>Mostrador</span>
              <span className="font-bold tabular-nums">
                {formatMoney(sales.byChannel.counter)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Mesas</span>
              <span className="font-bold tabular-nums">
                {formatMoney(sales.byChannel.tables)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Pedidos web</span>
              <span className="font-bold tabular-nums">
                {formatMoney(sales.byChannel.catalog)}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 border-t border-emerald-200/70 pt-1.5 text-[10px] text-emerald-700">
              <span>Efectivo {formatMoney(sales.cash)}</span>
              <span>· Transf. {formatMoney(sales.transfer)}</span>
              <span>· Tarjeta {formatMoney(sales.card)}</span>
            </div>
          </div>
          <MobileDetailToggle
            isExpanded={expandedCards.sales}
            onToggle={() => toggleCard('sales')}
            colorClass="text-emerald-800 hover:text-emerald-950"
          />
        </article>

        <article
          className={`flex min-w-0 flex-col rounded-2xl border border-amber-200 bg-amber-50/70 ${cardPadding}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wide text-amber-800 md:text-[11px]">
            <span className="md:hidden">Inversión</span>
            <span className="hidden md:inline">
              Inversión en mercancía e insumos
            </span>
          </span>
          <p className={`${amountClass} text-amber-950`}>
            {formatMoney(investments.total)}
          </p>
          <p className="mt-0.5 text-[10px] text-amber-700">
            {investments.count} {investments.count === 1 ? 'compra' : 'compras'}{' '}
            · {investments.unitsAdded} uds.
          </p>
          <div
            className={`${detailGap} ${
              expandedCards.investments ? 'flex' : 'hidden'
            } flex-col gap-1 border-t border-amber-200/70 pt-2 text-[11px] text-amber-900 md:flex`}
          >
            <div className="flex justify-between gap-2">
              <span>Altas iniciales</span>
              <span className="font-bold tabular-nums">
                {formatMoney(investments.initial)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Reabastecimientos</span>
              <span className="font-bold tabular-nums">
                {formatMoney(investments.restocks)}
              </span>
            </div>
          </div>
          <MobileDetailToggle
            isExpanded={expandedCards.investments}
            onToggle={() => toggleCard('investments')}
            colorClass="text-amber-800 hover:text-amber-950"
          />
        </article>

        <article
          className={`flex min-w-0 flex-col rounded-2xl border border-rose-200 bg-rose-50/70 ${cardPadding}`}
        >
          <span className="text-[10px] font-bold uppercase tracking-wide text-rose-800 md:text-[11px]">
            <span className="md:hidden">Gastos</span>
            <span className="hidden md:inline">Gastos operativos diversos</span>
          </span>
          <p className={`${amountClass} text-rose-950`}>
            {formatMoney(expenses.total)}
          </p>
          <p className="mt-0.5 text-[10px] text-rose-700">
            {expenses.count}{' '}
            {expenses.count === 1 ? 'gasto registrado' : 'gastos registrados'}
          </p>
          <div
            className={`${detailGap} ${
              expandedCards.expenses ? 'flex' : 'hidden'
            } flex-col gap-1 border-t border-rose-200/70 pt-2 text-[11px] text-rose-900 md:flex`}
          >
            {expenses.byCategory.length === 0 ? (
              <span className="text-rose-700/80">Sin gastos en el periodo.</span>
            ) : (
              expenses.byCategory.slice(0, 4).map((item) => (
                <div key={item.category} className="flex justify-between gap-2">
                  <span className="truncate">{item.category}</span>
                  <span className="shrink-0 font-bold tabular-nums">
                    {formatMoney(item.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
          <MobileDetailToggle
            isExpanded={expandedCards.expenses}
            onToggle={() => toggleCard('expenses')}
            colorClass="text-rose-800 hover:text-rose-950"
          />
        </article>

        <article
          className={`flex min-w-0 flex-col rounded-2xl border ${cardPadding} ${
            balancePositive
              ? 'border-sky-200 bg-sky-50/70'
              : 'border-red-200 bg-red-50/70'
          }`}
        >
          <span
            className={`text-[10px] font-bold uppercase tracking-wide md:text-[11px] ${
              balancePositive ? 'text-sky-800' : 'text-red-800'
            }`}
          >
            Balance neto
          </span>
          <p
            className={`${amountClass} ${
              balancePositive ? 'text-sky-950' : 'text-red-950'
            }`}
          >
            {formatMoney(netBalance)}
          </p>
          <p
            className={`mt-0.5 text-[10px] ${
              balancePositive ? 'text-sky-700' : 'text-red-700'
            }`}
          >
            Ingresos − Inversiones − Gastos
          </p>
          <div
            className={`${detailGap} ${
              expandedCards.balance ? 'flex' : 'hidden'
            } flex-col gap-1 border-t pt-2 text-[11px] md:flex ${
              balancePositive
                ? 'border-sky-200/70 text-sky-900'
                : 'border-red-200/70 text-red-900'
            }`}
          >
            <div className="flex justify-between gap-2">
              <span>Ingresos</span>
              <span className="font-bold tabular-nums">
                {formatMoney(sales.total)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Inversión</span>
              <span className="font-bold tabular-nums">
                -{formatMoney(investments.total)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Gastos</span>
              <span className="font-bold tabular-nums">
                -{formatMoney(expenses.total)}
              </span>
            </div>
          </div>
          <MobileDetailToggle
            isExpanded={expandedCards.balance}
            onToggle={() => toggleCard('balance')}
            colorClass={
              balancePositive
                ? 'text-sky-800 hover:text-sky-950'
                : 'text-red-800 hover:text-red-950'
            }
          />
        </article>
      </div>

      {showExpectedCash && (
        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-gray-700">
                Efectivo esperado en caja
              </h3>
              <p className="mt-0.5 text-[11px] text-gray-500">
                Fondo inicial + Ventas en efectivo + Entradas − Salidas
                descontadas de caja.
              </p>
            </div>
            {expectedCash.hasOpenShift ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Turno abierto
              </span>
            ) : (
              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-gray-600">
                Sin turno abierto
              </span>
            )}
          </div>

          {expectedCash.hasOpenShift ? (
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded-xl bg-gray-50 p-2.5">
                <span className="block text-[10px] font-semibold text-gray-500">
                  Fondo inicial
                </span>
                <span className="font-bold text-gray-900">
                  {formatMoney(expectedCash.openingAmount)}
                </span>
              </div>
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <span className="block text-[10px] font-semibold text-emerald-700">
                  Ventas en efectivo
                </span>
                <span className="font-bold text-emerald-800">
                  +{formatMoney(expectedCash.cashSales)}
                </span>
              </div>
              <div className="rounded-xl bg-red-50 p-2.5">
                <span className="block text-[10px] font-semibold text-red-700">
                  Salidas descontadas
                </span>
                <span className="font-bold text-red-700">
                  -{formatMoney(expectedCash.cashOut)}
                </span>
              </div>
              <div className="rounded-xl bg-sky-50 p-2.5">
                <span className="block text-[10px] font-semibold text-sky-700">
                  Esperado en cajón
                </span>
                <span className="text-base font-extrabold text-sky-900">
                  {formatMoney(expectedCash.expectedCash)}
                </span>
              </div>
              <p className="col-span-2 text-[10px] text-gray-500 sm:col-span-4">
                Incluye entradas de efectivo por{' '}
                {formatMoney(expectedCash.cashIn)}. Salidas del turno: gastos
                operativos {formatMoney(expectedCash.operatingExpensesFromCash)}{' '}
                · compras de inventario{' '}
                {formatMoney(expectedCash.restockPurchasesFromCash)}.
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-gray-500">
              Abre un turno en Caja para calcular el efectivo esperado en el
              cajón.
            </p>
          )}
        </article>
      )}
    </section>
  )
}
