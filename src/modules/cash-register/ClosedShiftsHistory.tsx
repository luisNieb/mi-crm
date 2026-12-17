'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState, useTransition } from 'react'

import { Button } from '@/src/components/ui/Button'
import { formatMexicoDateKey, formatMexicoDateTime, formatMoney } from './cash.format'
import {
  RECENT_CLOSED_SHIFTS_LIMIT,
  type SerializedCashShift,
  type ShiftSummary,
} from './cash.types'

interface ClosedShiftsHistoryProps {
  closedShifts: SerializedCashShift[]
  /** Día filtrado (`YYYY-MM-DD`) o `null` cuando se ven los últimos 3. */
  selectedDate: string | null
  todayDateKey: string
  /** Total de cortes cerrados del negocio (sin importar el filtro). */
  closedShiftsTotal: number
  /** `grid` para el historial a dos columnas; `stack` en una sola. */
  layout?: 'grid' | 'stack'
  onPrint: (shift: SerializedCashShift) => void
}

function DifferenceBadge({ difference }: { difference: number | null }) {
  if (difference === null) {
    return (
      <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-gray-600">
        Sin diferencia registrada
      </span>
    )
  }

  if (difference > 0) {
    return (
      <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-800">
        Sobrante +{formatMoney(Math.abs(difference))}
      </span>
    )
  }

  if (difference < 0) {
    return (
      <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-bold text-red-700">
        Faltante -{formatMoney(Math.abs(difference))}
      </span>
    )
  }

  return (
    <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-bold text-gray-700">
      Caja cuadrada
    </span>
  )
}

function ClosedShiftCard({
  shift,
  onPrint,
}: {
  shift: SerializedCashShift
  onPrint: () => void
}) {
  const summary: ShiftSummary = shift.summary

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-gray-900">
            Corte Z · {formatMexicoDateTime(shift.closedAt ?? shift.openedAt)}
          </h3>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Abierto {formatMexicoDateTime(shift.openedAt)}
            {shift.closedAt
              ? ` · Cerrado ${formatMexicoDateTime(shift.closedAt)}`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <DifferenceBadge difference={summary.difference} />
          <Button type="button" variant="outline" size="sm" onClick={onPrint}>
            Imprimir Corte Z
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-gray-50 p-3 text-xs sm:grid-cols-4">
        <div>
          <span className="block text-[10px] font-semibold text-gray-500">
            Fondo inicial
          </span>
          <span className="font-bold text-gray-900">
            {formatMoney(summary.openingAmount)}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold text-gray-500">
            Esperado
          </span>
          <span className="font-bold text-gray-900">
            {formatMoney(summary.expectedCash)}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold text-gray-500">
            Contado
          </span>
          <span className="font-bold text-gray-900">
            {summary.countedCash !== null
              ? formatMoney(summary.countedCash)
              : '—'}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold text-gray-500">
            Diferencia
          </span>
          <span
            className={`font-bold ${
              summary.difference && summary.difference < 0
                ? 'text-red-600'
                : summary.difference && summary.difference > 0
                  ? 'text-emerald-700'
                  : 'text-gray-900'
            }`}
          >
            {summary.difference !== null
              ? `${summary.difference > 0 ? '+' : summary.difference < 0 ? '-' : ''}${formatMoney(
                  Math.abs(summary.difference)
                )}`
              : '—'}
          </span>
        </div>
      </div>

      <p className="text-[11px] text-gray-500">
        Efectivo {formatMoney(summary.cashSalesTotal)} · Transferencias{' '}
        {formatMoney(summary.transferSalesTotal)} · Tarjetas{' '}
        {formatMoney(summary.cardSalesTotal)} · Entradas{' '}
        {formatMoney(summary.cashInTotal)} · Salidas{' '}
        {formatMoney(summary.cashOutTotal)}
      </p>

      {shift.notes && (
        <p className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-[11px] italic text-amber-900">
          📝 {shift.notes}
        </p>
      )}
    </div>
  )
}

/**
 * Historial de cortes con filtro por fecha. Sin fecha muestra los últimos 3
 * cortes; al elegir un día consulta ese día completo en hora de México.
 */
export function ClosedShiftsHistory({
  closedShifts,
  selectedDate,
  todayDateKey,
  closedShiftsTotal,
  layout = 'stack',
  onPrint,
}: ClosedShiftsHistoryProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  // Muestra de inmediato la fecha elegida mientras el servidor responde. Se
  // descarta sola en cuanto la URL entrega el nuevo `selectedDate`.
  const [optimisticDate, setOptimisticDate] = useState<{
    from: string | null
    to: string | null
  } | null>(null)
  const displayedDate =
    optimisticDate && optimisticDate.from === selectedDate
      ? optimisticDate.to
      : selectedDate

  const goToDate = (dateKey: string | null) => {
    const params = new URLSearchParams(searchParams.toString())
    if (dateKey) {
      params.set('date', dateKey)
    } else {
      params.delete('date')
    }
    const query = params.toString()
    const href = query ? `${pathname}?${query}` : pathname
    setOptimisticDate({ from: selectedDate, to: dateKey })
    // `replace` evita llenar el historial con cada cambio de fecha.
    startTransition(() => {
      router.replace(href, { scroll: false })
    })
  }

  const hasDateFilter = selectedDate !== null
  const historyHint = selectedDate
    ? `${closedShifts.length} ${
        closedShifts.length === 1 ? 'corte' : 'cortes'
      } el ${formatMexicoDateKey(selectedDate)}`
    : closedShiftsTotal > closedShifts.length
      ? `Mostrando los últimos ${RECENT_CLOSED_SHIFTS_LIMIT} cortes · Filtra por fecha para ver anteriores`
      : null

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-gray-900">
          Historial de cortes
        </h2>
        {isPending && (
          <span className="text-[11px] font-semibold text-gray-500">
            Actualizando…
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-2 shadow-2xs">
        <label
          htmlFor="cash-history-date"
          className="flex flex-col gap-1 text-[11px] font-semibold text-gray-600"
        >
          <span>Filtrar por fecha</span>
          <input
            id="cash-history-date"
            type="date"
            value={displayedDate ?? ''}
            max={todayDateKey}
            disabled={isPending}
            onChange={(event) => {
              const nextDate = event.target.value
              goToDate(nextDate || null)
            }}
            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm font-semibold text-gray-900 focus:border-gray-900 focus:outline-none disabled:opacity-60"
          />
        </label>

        {hasDateFilter && (
          <button
            type="button"
            onClick={() => goToDate(null)}
            disabled={isPending}
            className="inline-flex h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border border-gray-300 bg-white px-3 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-50 disabled:pointer-events-none disabled:opacity-60"
          >
            Limpiar filtro
          </button>
        )}

        <p className="pb-2 text-[11px] text-gray-500 sm:ml-auto">
          {historyHint}
        </p>
      </div>

      {closedShifts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center">
          {hasDateFilter ? (
            <>
              <p className="text-sm font-bold text-gray-800">
                No se encontraron cortes cerrados para esta fecha.
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Prueba con otro día o vuelve a la vista de los últimos 3 cortes.
              </p>
              <button
                type="button"
                onClick={() => goToDate(null)}
                disabled={isPending}
                className="mt-3 inline-flex h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-xl border border-gray-300 bg-white px-3.5 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-50 disabled:pointer-events-none disabled:opacity-60"
              >
                Ver últimos 3
              </button>
            </>
          ) : (
            <>
              <p className="text-sm font-bold text-gray-800">
                Aún no hay cortes cerrados
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Cuando cierres tu primer turno aparecerá aquí con el detalle de
                tu arqueo.
              </p>
            </>
          )}
        </div>
      ) : (
        <div
          className={`${
            layout === 'grid'
              ? 'grid grid-cols-1 gap-3 lg:grid-cols-2'
              : 'flex flex-col gap-3'
          } transition-opacity ${isPending ? 'opacity-60' : 'opacity-100'}`}
          aria-busy={isPending}
        >
          {closedShifts.map((shift) => (
            <ClosedShiftCard
              key={shift.id}
              shift={shift}
              onPrint={() => onPrint(shift)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
