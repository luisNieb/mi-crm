import Link from 'next/link'
import {
  formatMexicoDateTime,
  formatMoney,
} from '@/src/modules/cash-register/cash.format'
import type { CashShiftsSummary } from './report.types'

interface ReportCashShiftsTableProps {
  cashShifts: CashShiftsSummary
}

export function ReportCashShiftsTable({
  cashShifts,
}: ReportCashShiftsTableProps) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-gray-900">
            Cortes y movimientos de caja
          </h2>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Arqueos de turnos en el periodo: entradas, salidas y diferencias al cierre.
          </p>
        </div>

        <Link
          href="/caja"
          className="inline-flex items-center rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-bold text-gray-700 hover:bg-gray-100"
        >
          Ir a Caja →
        </Link>
      </div>

      {/* Totales de movimientos del periodo */}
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
            {cashShifts.totalDifference > 0 ? '+' : ''}
            {formatMoney(cashShifts.totalDifference)}
          </span>
        </div>
      </div>

      {cashShifts.shifts.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-3 py-6 text-center text-xs text-gray-500">
          No hay turnos de caja registrados en este periodo.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                <th className="py-2 pr-3">Turno</th>
                <th className="py-2 pr-3 text-right">Fondo</th>
                <th className="py-2 pr-3 text-right">Efectivo</th>
                <th className="py-2 pr-3 text-right">Transf. / Tarj.</th>
                <th className="py-2 pr-3 text-right">Movs.</th>
                <th className="py-2 pr-3 text-right">Esperado</th>
                <th className="py-2 pr-3 text-right">Contado</th>
                <th className="py-2 text-right">Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {cashShifts.shifts.map((shift) => {
                const diff = shift.difference
                const diffLabel =
                  diff === null
                    ? '—'
                    : diff === 0
                      ? 'Cuadrado'
                      : `${diff > 0 ? '+' : ''}${formatMoney(diff)}`

                return (
                  <tr key={shift.id} className="align-top hover:bg-gray-50/80">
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
                    <td className="py-2.5 pr-3 text-right text-gray-700">
                      {formatMoney(shift.openingAmount)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-emerald-700">
                      {formatMoney(shift.cashSales)}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-gray-700">
                      {formatMoney(shift.transferSales + shift.cardSales)}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-[11px]">
                      <span className="block text-emerald-700">
                        +{formatMoney(shift.cashIn)}
                      </span>
                      <span className="block text-rose-700">
                        -{formatMoney(shift.cashOut)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-bold text-gray-900">
                      {formatMoney(shift.expectedCash)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-gray-800">
                      {shift.countedCash !== null
                        ? formatMoney(shift.countedCash)
                        : '—'}
                    </td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          diff === null
                            ? 'bg-gray-100 text-gray-500'
                            : diff === 0
                              ? 'bg-sky-100 text-sky-800'
                              : diff > 0
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {diffLabel}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
