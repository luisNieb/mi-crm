'use client'

import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'
import { Button } from '@/src/components/ui/Button'
import { useCashRegister } from '@/src/hooks/useCashRegister'
import type {
  SerializedCashShift,
  ShiftSummary,
} from './cash.types'

interface CashRegisterViewProps {
  activeShift: SerializedCashShift | null
  closedShifts: SerializedCashShift[]
}

function formatMoney(value: number): string {
  return `$${value.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function formatMexicoDateTime(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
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

function ShiftSummaryRows({ summary }: { summary: ShiftSummary }) {
  return (
    <div className="flex flex-col gap-2 text-xs">
      <div className="flex items-center justify-between text-gray-600">
        <span>Fondo inicial</span>
        <span className="font-semibold text-gray-900">
          {formatMoney(summary.openingAmount)}
        </span>
      </div>
      <div className="flex items-center justify-between text-gray-600">
        <span>Ventas en efectivo</span>
        <span className="font-semibold text-emerald-700">
          +{formatMoney(summary.cashSalesTotal)}
        </span>
      </div>
      <div className="flex items-center justify-between text-gray-600">
        <span>Entradas de efectivo</span>
        <span className="font-semibold text-emerald-700">
          +{formatMoney(summary.cashInTotal)}
        </span>
      </div>
      <div className="flex items-center justify-between text-gray-600">
        <span>Salidas de efectivo</span>
        <span className="font-semibold text-red-600">
          -{formatMoney(summary.cashOutTotal)}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between border-t border-gray-100 pt-3">
        <span className="text-sm font-bold text-gray-900">
          Efectivo esperado en caja
        </span>
        <span className="text-lg font-extrabold text-gray-900">
          {formatMoney(summary.expectedCash)}
        </span>
      </div>
    </div>
  )
}

function ClosedShiftCard({ shift }: { shift: SerializedCashShift }) {
  const summary = shift.summary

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
        <DifferenceBadge difference={summary.difference} />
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

export function CashRegisterView({
  activeShift,
  closedShifts,
}: CashRegisterViewProps) {
  const expectedCash = activeShift?.summary.expectedCash ?? 0
  const {
    activeModal,
    openMovementModal,
    openCloseModal,
    closeModal,
    openingAmount,
    setOpeningAmount,
    openingNotes,
    setOpeningNotes,
    movementAmount,
    setMovementAmount,
    movementReason,
    setMovementReason,
    countedCash,
    setCountedCash,
    closeNotes,
    setCloseNotes,
    isSubmitting,
    error,
    notice,
    dismissNotice,
    liveDifference,
    submitOpenShift,
    submitCashMovement,
    submitCloseShift,
  } = useCashRegister(expectedCash)

  const isMovementModal =
    activeModal === 'MOVEMENT_IN' || activeModal === 'MOVEMENT_OUT'
  const movementType = activeModal === 'MOVEMENT_IN' ? 'IN' : 'OUT'

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-1">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold text-gray-900">Caja</h1>
            <p className="text-xs text-gray-500">
              Abre tu turno, registra movimientos de efectivo y realiza tu corte
              de caja.
            </p>
          </div>
          {activeShift && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Turno abierto · {formatMexicoDateTime(activeShift.openedAt)}
            </span>
          )}
        </div>

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800"
          >
            <span>✅ {notice}</span>
            <button
              type="button"
              onClick={dismissNotice}
              aria-label="Cerrar aviso"
              className="shrink-0 cursor-pointer text-emerald-600 hover:text-emerald-800"
            >
              ✕
            </button>
          </div>
        )}

        {error && !activeModal && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {!activeShift ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,480px)_1fr] lg:items-start">
            <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
              <h2 className="text-base font-extrabold text-gray-900">
                Abrir turno
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Ingresa el fondo inicial con el que empiezas a operar la caja.
                Todas las ventas en efectivo de este turno se sumarán al arqueo.
              </p>

              <form
                className="mt-4 flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  void submitOpenShift()
                }}
              >
                <div>
                  <label
                    htmlFor="opening-amount"
                    className="mb-1 block text-[11px] font-semibold text-gray-600"
                  >
                    Fondo inicial en caja ($ MXN)
                  </label>
                  <input
                    id="opening-amount"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={openingAmount}
                    onChange={(event) => setOpeningAmount(event.target.value)}
                    placeholder="0.00"
                    className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="opening-notes"
                    className="mb-1 block text-[11px] font-semibold text-gray-600"
                  >
                    Notas (opcional)
                  </label>
                  <input
                    id="opening-notes"
                    type="text"
                    value={openingNotes}
                    onChange={(event) => setOpeningNotes(event.target.value)}
                    placeholder="Ej. Turno matutino, fondo de cambio..."
                    className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                  />
                </div>

                {error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  size="lg"
                  fullWidth
                  isLoading={isSubmitting}
                  className="bg-emerald-600 hover:bg-emerald-700"
                >
                  Abrir turno
                </Button>
              </form>
            </section>

            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-extrabold text-gray-900">
                Historial reciente de cortes
              </h2>
              {closedShifts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center">
                  <p className="text-sm font-bold text-gray-800">
                    Aún no hay cortes cerrados
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    Cuando cierres tu primer turno aparecerá aquí con el detalle
                    de tu arqueo.
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {closedShifts.map((shift) => (
                    <ClosedShiftCard key={shift.id} shift={shift} />
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:items-start">
              <div className="flex flex-col gap-4 lg:col-span-2">
                <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-gray-900">
                        Arqueo en vivo (Corte X)
                      </h2>
                      <p className="mt-0.5 text-[11px] text-gray-500">
                        Resumen en tiempo real del turno abierto.
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">
                      Turno en curso
                    </span>
                  </div>

                  <div className="mt-4">
                    <ShiftSummaryRows summary={activeShift.summary} />
                  </div>
                </section>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4">
                    <span className="text-[11px] font-semibold text-sky-800">
                      Ventas por Transferencia
                    </span>
                    <p className="mt-1 text-xl font-extrabold text-sky-950">
                      {formatMoney(activeShift.summary.transferSalesTotal)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-sky-700">
                      No se suman al efectivo esperado en caja.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4">
                    <span className="text-[11px] font-semibold text-violet-800">
                      Ventas con Tarjeta
                    </span>
                    <p className="mt-1 text-xl font-extrabold text-violet-950">
                      {formatMoney(activeShift.summary.cardSalesTotal)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-violet-700">
                      Se liquidan con la terminal bancaria, no en efectivo.
                    </p>
                  </div>
                </div>

                <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
                  <h2 className="text-sm font-extrabold text-gray-900">
                    Movimientos de efectivo del turno
                  </h2>
                  {activeShift.movements.length === 0 ? (
                    <p className="mt-2 text-xs text-gray-500">
                      Aún no has registrado entradas ni salidas de efectivo.
                    </p>
                  ) : (
                    <div className="mt-3 flex flex-col gap-2">
                      {activeShift.movements.map((movement) => (
                        <div
                          key={movement.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-gray-50 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-gray-900">
                              {movement.type === 'IN' ? 'Entrada' : 'Salida'} ·{' '}
                              {movement.reason}
                            </p>
                            <p className="text-[10px] text-gray-500">
                              {formatMexicoDateTime(movement.createdAt)}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 text-xs font-extrabold ${
                              movement.type === 'IN'
                                ? 'text-emerald-700'
                                : 'text-red-600'
                            }`}
                          >
                            {movement.type === 'IN' ? '+' : '-'}
                            {formatMoney(movement.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <aside className="flex flex-col gap-4">
                <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
                  <h2 className="text-sm font-extrabold text-gray-900">
                    Operaciones de caja
                  </h2>
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    Registra movimientos o cierra el turno actual.
                  </p>

                  <div className="mt-3 flex flex-col gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      fullWidth
                      className="border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      onClick={() => openMovementModal('IN')}
                    >
                      ＋ Registrar entrada de efectivo
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      fullWidth
                      className="border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                      onClick={() => openMovementModal('OUT')}
                    >
                      − Registrar salida de efectivo
                    </Button>
                    <Button
                      type="button"
                      fullWidth
                      className="mt-1 bg-gray-900 hover:bg-gray-800"
                      onClick={openCloseModal}
                    >
                      🔒 Cerrar turno (Corte Z)
                    </Button>
                  </div>

                  <div className="mt-3 rounded-xl bg-gray-50 p-3 text-[10px] leading-relaxed text-gray-500">
                    <p>
                      <strong className="text-emerald-700">Entradas:</strong>{' '}
                      cambio, fondo adicional o cobros en efectivo.
                    </p>
                    <p className="mt-1">
                      <strong className="text-red-600">Salidas:</strong> compra
                      de insumos, retiro de efectivo o cambio.
                    </p>
                  </div>

                  {activeShift.notes && (
                    <p className="mt-3 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-[11px] italic text-amber-900">
                      📝 {activeShift.notes}
                    </p>
                  )}
                </section>

                <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
                  <h2 className="text-sm font-extrabold text-gray-900">
                    Desglose del turno
                  </h2>
                  <div className="mt-3 flex flex-col gap-1.5 text-[11px] text-gray-600">
                    <div className="flex justify-between">
                      <span>Efectivo en ventas</span>
                      <span className="font-semibold text-gray-900">
                        {formatMoney(activeShift.summary.cashSalesTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Entradas (+)</span>
                      <span className="font-semibold text-emerald-700">
                        {formatMoney(activeShift.summary.cashInTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Salidas (-)</span>
                      <span className="font-semibold text-red-600">
                        {formatMoney(activeShift.summary.cashOutTotal)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-gray-100 pt-1.5">
                      <span className="font-bold text-gray-900">Esperado</span>
                      <span className="font-extrabold text-gray-900">
                        {formatMoney(activeShift.summary.expectedCash)}
                      </span>
                    </div>
                  </div>
                </section>
              </aside>
            </div>

            <section className="flex flex-col gap-3">
              <h2 className="text-sm font-extrabold text-gray-900">
                Historial de cortes recientes
              </h2>
              {closedShifts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-6 text-center text-xs text-gray-500">
                  Aún no hay cortes cerrados.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {closedShifts.map((shift) => (
                    <ClosedShiftCard key={shift.id} shift={shift} />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {isMovementModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-gray-900">
                  {activeModal === 'MOVEMENT_IN'
                    ? 'Registrar entrada de efectivo'
                    : 'Registrar salida de efectivo'}
                </h3>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  {activeModal === 'MOVEMENT_IN'
                    ? 'Suma efectivo a la caja del turno actual.'
                    : 'Resta efectivo de la caja del turno actual.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar"
                className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              className="mt-4 flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault()
                void submitCashMovement(movementType)
              }}
            >
              <div>
                <label
                  htmlFor="movement-amount"
                  className="mb-1 block text-[11px] font-semibold text-gray-600"
                >
                  Monto ($ MXN)
                </label>
                <input
                  id="movement-amount"
                  type="number"
                  inputMode="decimal"
                  min={0.01}
                  step="0.01"
                  value={movementAmount}
                  onChange={(event) => setMovementAmount(event.target.value)}
                  placeholder="0.00"
                  className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="movement-reason"
                  className="mb-1 block text-[11px] font-semibold text-gray-600"
                >
                  Motivo
                </label>
                <input
                  id="movement-reason"
                  type="text"
                  value={movementReason}
                  onChange={(event) => setMovementReason(event.target.value)}
                  placeholder={
                    movementType === 'IN'
                      ? 'Ej. Cambio, fondo adicional, cobro pendiente...'
                      : 'Ej. Compra de insumos, retiro, cambio...'
                  }
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                />
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600">
                  {error}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  disabled={isSubmitting}
                  onClick={closeModal}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  className={`flex-1 ${
                    movementType === 'IN'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                  isLoading={isSubmitting}
                >
                  {movementType === 'IN' ? 'Registrar entrada' : 'Registrar salida'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {activeModal === 'CLOSE' && activeShift && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-gray-900">
                  Cerrar turno (Corte Z)
                </h3>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Cuenta el efectivo físico en caja e ingrésalo para calcular la
                  diferencia.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar"
                className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 overflow-y-auto">
              <div className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <ShiftSummaryRows summary={activeShift.summary} />
              </div>

              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  void submitCloseShift()
                }}
              >
                <div>
                  <label
                    htmlFor="counted-cash"
                    className="mb-1 block text-[11px] font-semibold text-gray-600"
                  >
                    Efectivo contado ($ MXN)
                  </label>
                  <input
                    id="counted-cash"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={countedCash}
                    onChange={(event) => setCountedCash(event.target.value)}
                    placeholder="0.00"
                    className="h-11 w-full rounded-xl border border-gray-300 bg-white px-3.5 text-sm font-semibold text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                  />
                </div>

                <div
                  className={`rounded-xl border px-3.5 py-3 text-xs font-semibold ${
                    liveDifference === null
                      ? 'border-gray-200 bg-gray-50 text-gray-500'
                      : liveDifference > 0
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : liveDifference < 0
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : 'border-gray-200 bg-gray-50 text-gray-700'
                  }`}
                >
                  {liveDifference === null ? (
                    'Ingresa el efectivo contado para ver el sobrante o faltante.'
                  ) : liveDifference > 0 ? (
                    <div className="flex items-center justify-between gap-2">
                      <span>Sobrante en caja</span>
                      <span className="text-sm font-extrabold">
                        +{formatMoney(liveDifference)}
                      </span>
                    </div>
                  ) : liveDifference < 0 ? (
                    <div className="flex items-center justify-between gap-2">
                      <span>Faltante en caja</span>
                      <span className="text-sm font-extrabold">
                        -{formatMoney(liveDifference)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span>Caja cuadrada</span>
                      <span className="text-sm font-extrabold">
                        {formatMoney(0)}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="close-notes"
                    className="mb-1 block text-[11px] font-semibold text-gray-600"
                  >
                    Notas del cierre (opcional)
                  </label>
                  <input
                    id="close-notes"
                    type="text"
                    value={closeNotes}
                    onChange={(event) => setCloseNotes(event.target.value)}
                    placeholder="Ej. Cierre sin incidencias, falta cambio..."
                    className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                  />
                </div>

                {error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-600">
                    {error}
                  </p>
                )}

                <div className="flex gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1"
                    disabled={isSubmitting}
                    onClick={closeModal}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    className="flex-1 bg-gray-900 hover:bg-gray-800"
                    isLoading={isSubmitting}
                  >
                    Confirmar cierre
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
