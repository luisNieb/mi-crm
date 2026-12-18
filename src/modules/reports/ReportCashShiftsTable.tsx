'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronUp } from 'lucide-react'
import {
  formatMexicoDateTime,
  formatMoney,
} from '@/src/modules/cash-register/cash.format'
import { ReportInfoTooltip } from './ReportInfoTooltip'
import type { CashShiftsSummary } from './report.types'

const INITIAL_VISIBLE_SHIFTS = 3

interface ReportCashShiftsTableProps {
  cashShifts: CashShiftsSummary
}

function getDifferenceDisplay(difference: number | null) {
  if (difference === null) {
    return {
      label: '—',
      badgeClass: 'bg-gray-100 text-gray-500',
      textClass: 'text-gray-500',
    }
  }
  if (difference === 0) {
    return {
      label: 'Cuadrado',
      badgeClass: 'bg-sky-100 text-sky-800',
      textClass: 'text-sky-800',
    }
  }
  if (difference > 0) {
    return {
      label: `+${formatMoney(difference)}`,
      badgeClass: 'bg-emerald-100 text-emerald-800',
      textClass: 'text-emerald-700',
    }
  }
  return {
    label: `-${formatMoney(Math.abs(difference))}`,
    badgeClass: 'bg-rose-100 text-rose-800',
    textClass: 'text-rose-700',
  }
}

export function ReportCashShiftsTable({
  cashShifts,
}: ReportCashShiftsTableProps) {
  const [showAllShifts, setShowAllShifts] = useState(false)
  const [expandedMovements, setExpandedMovements] = useState<
    Record<string, boolean>
  >({})

  const hasMoreShifts = cashShifts.shifts.length > INITIAL_VISIBLE_SHIFTS
  const visibleShifts = showAllShifts
    ? cashShifts.shifts
    : cashShifts.shifts.slice(0, INITIAL_VISIBLE_SHIFTS)

  const toggleShiftMovements = (shiftId: string) => {
    setExpandedMovements((prev) => ({
      ...prev,
      [shiftId]: !prev[shiftId],
    }))
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-gray-900">
            Cortes y movimientos de caja
          </h2>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Arqueos de turnos en el periodo: entradas, salidas y diferencias al
            cierre.
          </p>
        </div>

        <Link
          href="/caja"
          className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100"
        >
          Ir a Caja →
        </Link>
      </div>

      {/* Totales de movimientos calculados sobre TODOS los turnos del periodo */}
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl bg-gray-50 px-3 py-2">
          <span className="block text-[10px] font-semibold text-gray-500">
            Turnos en periodo
          </span>
          <span className="text-sm font-extrabold text-gray-900">
            {cashShifts.shiftsCount}{' '}
            <span className="text-[11px] font-semibold text-gray-500">
              ({cashShifts.closedCount} cerrados)
            </span>
          </span>
        </div>

        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <span className="block text-[10px] font-semibold text-emerald-700">
            Entradas de caja
          </span>
          <span className="text-sm font-extrabold text-emerald-900">
            +{formatMoney(cashShifts.totalCashIn)}
          </span>
        </div>

        <div className="rounded-xl bg-rose-50 px-3 py-2">
          <span className="block text-[10px] font-semibold text-rose-700">
            Salidas de caja
          </span>
          <span className="text-sm font-extrabold text-rose-900">
            -{formatMoney(cashShifts.totalCashOut)}
          </span>
        </div>

        <div
          className={`rounded-xl px-3 py-2 ${
            cashShifts.totalDifference === 0
              ? 'bg-sky-50'
              : cashShifts.totalDifference > 0
                ? 'bg-emerald-50'
                : 'bg-amber-50'
          }`}
        >
          <span className="block text-[10px] font-semibold text-gray-600">
            Diferencia acumulada
          </span>
          <span
            className={`text-sm font-extrabold ${
              cashShifts.totalDifference < 0
                ? 'text-rose-800'
                : cashShifts.totalDifference > 0
                  ? 'text-emerald-800'
                  : 'text-sky-900'
            }`}
          >
            {cashShifts.totalDifference > 0
              ? `+${formatMoney(cashShifts.totalDifference)}`
              : cashShifts.totalDifference < 0
                ? `-${formatMoney(Math.abs(cashShifts.totalDifference))}`
                : formatMoney(0)}
          </span>
        </div>
      </div>

      {cashShifts.shifts.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-3 py-6 text-center text-xs text-gray-500">
          No hay turnos de caja registrados en este periodo.
        </p>
      ) : (
        <>
          {/* Vista móvil en tarjetas (sin desbordamiento horizontal) */}
          <div className="mt-3 flex flex-col gap-3 md:hidden">
            {visibleShifts.map((shift) => {
              const diffDisplay = getDifferenceDisplay(shift.difference)
              const isExpanded = Boolean(expandedMovements[shift.id])

              return (
                <article
                  key={shift.id}
                  className="rounded-xl border border-gray-200 bg-gray-50/70 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            shift.status === 'OPEN'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-gray-200 text-gray-700'
                          }`}
                        >
                          {shift.status === 'OPEN' ? 'Abierto' : 'Cerrado'}
                        </span>
                        <span className="text-xs font-bold text-gray-900">
                          {formatMexicoDateTime(shift.openedAt)}
                        </span>
                      </div>
                      {shift.closedAt && (
                        <p className="mt-0.5 text-[10px] text-gray-500">
                          Cierre: {formatMexicoDateTime(shift.closedAt)}
                        </p>
                      )}
                    </div>

                    <span
                      className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${diffDisplay.badgeClass}`}
                    >
                      {diffDisplay.label}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl border border-gray-200/80 bg-white p-2.5 text-xs">
                    <div>
                      <span className="block text-[10px] font-semibold text-gray-500">
                        Fondo
                      </span>
                      <span className="font-bold text-gray-900 tabular-nums">
                        {formatMoney(shift.openingAmount)}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[10px] font-semibold text-gray-500">
                        Efectivo
                      </span>
                      <span className="font-bold text-emerald-700 tabular-nums">
                        {formatMoney(shift.cashSales)}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[10px] font-semibold text-gray-500">
                        Transf. / Tarjeta
                      </span>
                      <span className="font-bold text-gray-800 tabular-nums">
                        {formatMoney(shift.transferSales + shift.cardSales)}
                      </span>
                    </div>

                    <div>
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-gray-500">
                        Esperado
                        <ReportInfoTooltip
                          label="Esperado en caja"
                          text="Fondo inicial + ventas en efectivo del turno + entradas manuales − salidas de efectivo."
                        />
                      </span>
                      <span className="font-extrabold text-gray-900 tabular-nums">
                        {formatMoney(shift.expectedCash)}
                      </span>
                    </div>

                    <div>
                      <span className="block text-[10px] font-semibold text-gray-500">
                        Contado
                      </span>
                      <span className="font-bold text-gray-800 tabular-nums">
                        {shift.countedCash !== null
                          ? formatMoney(shift.countedCash)
                          : '—'}
                      </span>
                    </div>

                    <div>
                      <span className="flex items-center gap-1 text-[10px] font-semibold text-gray-500">
                        Diferencia
                        <ReportInfoTooltip
                          label="Diferencia de corte"
                          text="Contado − Esperado. Un valor negativo (-) indica faltante y uno positivo (+) indica sobrante en caja."
                        />
                      </span>
                      <span
                        className={`font-extrabold tabular-nums ${diffDisplay.textClass}`}
                      >
                        {diffDisplay.label}
                      </span>
                    </div>
                  </div>

                  {shift.movements.length > 0 && (
                    <div className="mt-2">
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleShiftMovements(shift.id)}
                        className="inline-flex w-full cursor-pointer items-center justify-between rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-gray-700 transition-colors hover:bg-gray-50"
                      >
                        <span>
                          {isExpanded
                            ? 'Ocultar movimientos'
                            : `Ver movimientos (${shift.movements.length})`}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5 text-gray-500" aria-hidden />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 text-gray-500" aria-hidden />
                        )}
                      </button>

                      {isExpanded && (
                        <ul className="mt-2 space-y-1.5 rounded-lg border border-gray-200 bg-white p-2.5 text-[11px]">
                          {shift.movements.map((mov) => (
                            <li
                              key={mov.id}
                              className="flex items-start justify-between gap-2 border-b border-gray-100 pb-1.5 last:border-b-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-gray-800">
                                  {mov.reason}
                                </p>
                                <p className="text-[10px] text-gray-400">
                                  {formatMexicoDateTime(mov.createdAt)}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 font-bold tabular-nums ${
                                  mov.type === 'IN'
                                    ? 'text-emerald-700'
                                    : 'text-rose-700'
                                }`}
                              >
                                {mov.type === 'IN' ? '+' : '-'}
                                {formatMoney(mov.amount)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          {/* Vista escritorio en tabla completa */}
          <div className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <th className="py-2 pr-3">Turno</th>
                  <th className="py-2 pr-3 text-right">Fondo</th>
                  <th className="py-2 pr-3 text-right">Efectivo</th>
                  <th className="py-2 pr-3 text-right">Transf. / Tarj.</th>
                  <th className="py-2 pr-3 text-right">Movs.</th>
                  <th className="py-2 pr-3 text-right">
                    <span className="inline-flex items-center justify-end gap-1">
                      Esperado
                      <ReportInfoTooltip
                        label="Esperado en caja"
                        text="Fondo inicial + ventas en efectivo del turno + entradas manuales − salidas de efectivo."
                      />
                    </span>
                  </th>
                  <th className="py-2 pr-3 text-right">Contado</th>
                  <th className="py-2 text-right">
                    <span className="inline-flex items-center justify-end gap-1">
                      Diferencia
                      <ReportInfoTooltip
                        label="Diferencia de corte"
                        text="Contado − Esperado. Un valor negativo (-) indica faltante y uno positivo (+) indica sobrante en caja."
                      />
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleShifts.map((shift) => {
                  const diffDisplay = getDifferenceDisplay(shift.difference)

                  return (
                    <tr
                      key={shift.id}
                      className="align-top hover:bg-gray-50/80"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              shift.status === 'OPEN'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-gray-100 text-gray-700'
                            }`}
                          >
                            {shift.status === 'OPEN' ? 'Abierto' : 'Cerrado'}
                          </span>
                          <span className="font-semibold text-gray-900">
                            {formatMexicoDateTime(shift.openedAt)}
                          </span>
                        </div>
                        {shift.closedAt && (
                          <p className="mt-0.5 text-[10px] text-gray-500">
                            Cierre: {formatMexicoDateTime(shift.closedAt)}
                          </p>
                        )}
                        {shift.movements.length > 0 && (
                          <ul className="mt-1.5 space-y-0.5 text-[10px] text-gray-600">
                            {shift.movements.slice(0, 4).map((mov) => (
                              <li key={mov.id}>
                                <span
                                  className={
                                    mov.type === 'IN'
                                      ? 'font-bold text-emerald-700'
                                      : 'font-bold text-rose-700'
                                  }
                                >
                                  {mov.type === 'IN' ? '+' : '-'}
                                  {formatMoney(mov.amount)}
                                </span>{' '}
                                · {mov.reason}
                              </li>
                            ))}
                            {shift.movements.length > 4 && (
                              <li className="text-gray-400">
                                +{shift.movements.length - 4} movimientos más
                              </li>
                            )}
                          </ul>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-gray-700 tabular-nums">
                        {formatMoney(shift.openingAmount)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-emerald-700 tabular-nums">
                        {formatMoney(shift.cashSales)}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-gray-700 tabular-nums">
                        {formatMoney(shift.transferSales + shift.cardSales)}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-[11px] tabular-nums">
                        <span className="block text-emerald-700">
                          +{formatMoney(shift.cashIn)}
                        </span>
                        <span className="block text-rose-700">
                          -{formatMoney(shift.cashOut)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-bold text-gray-900 tabular-nums">
                        {formatMoney(shift.expectedCash)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-gray-800 tabular-nums">
                        {shift.countedCash !== null
                          ? formatMoney(shift.countedCash)
                          : '—'}
                      </td>
                      <td className="py-2.5 text-right">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${diffDisplay.badgeClass}`}
                        >
                          {diffDisplay.label}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {hasMoreShifts && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                onClick={() => setShowAllShifts((prev) => !prev)}
                className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border border-gray-200 bg-gray-50 px-4 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-100"
              >
                {showAllShifts
                  ? 'Mostrar menos'
                  : `Ver todos los cortes (${cashShifts.shifts.length})`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
