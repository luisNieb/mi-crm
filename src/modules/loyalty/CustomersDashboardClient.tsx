'use client'

import { MessageCircle, Search, SlidersHorizontal, X } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { loyaltyUnitLabel } from './loyalty.progress'
import type {
  CustomerSnapshot,
  LoyaltyProgramConfig,
} from './loyalty.types'
import { useCustomersManager, type CustomerRow } from './useCustomersManager'

interface CustomersDashboardClientProps {
  initialCustomers: CustomerSnapshot[]
  loyalty: LoyaltyProgramConfig
  storeName: string
  primaryColor: string
  isOwner: boolean
}

function formatMoney(value: number): string {
  return `$${value.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

function formatLastVisit(value: string | null): string {
  if (!value) return 'Sin visitas'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Sin visitas'
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function ProgressCell({
  row,
  loyalty,
}: {
  row: CustomerRow
  loyalty: LoyaltyProgramConfig
}) {
  const unitLabel = loyaltyUnitLabel(loyalty.loyaltyType, loyalty.loyaltyTarget)
  return (
    <div className="min-w-[120px]">
      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-gray-800">
        <span>
          {Math.min(row.progress.current, row.progress.target)} /{' '}
          {row.progress.target} {unitLabel}
        </span>
        {row.progress.isRewardReady && (
          <span className="rounded-full border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-900">
            Recompensa lista
          </span>
        )}
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.round(row.progress.ratio * 100)}%`,
            backgroundColor: row.progress.isRewardReady
              ? '#d97706'
              : '#111827',
          }}
        />
      </div>
    </div>
  )
}

function CustomerActions({
  row,
  isOwner,
  onAdjust,
}: {
  row: CustomerRow
  isOwner: boolean
  onAdjust: (customer: CustomerSnapshot) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {row.whatsappUrl ? (
        <a
          href={row.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#20bd5a]"
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          WhatsApp
        </a>
      ) : (
        <span className="rounded-lg bg-gray-100 px-2.5 py-1.5 text-[11px] font-semibold text-gray-400">
          Sin teléfono
        </span>
      )}
      {isOwner && (
        <button
          type="button"
          onClick={() => onAdjust(row)}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-gray-700 hover:bg-gray-50 cursor-pointer"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Ajustar
        </button>
      )}
    </div>
  )
}

export function CustomersDashboardClient({
  initialCustomers,
  loyalty,
  storeName,
  primaryColor,
  isOwner,
}: CustomersDashboardClientProps) {
  const m = useCustomersManager({ initialCustomers, loyalty, storeName })

  return (
    <div className="mx-auto w-full max-w-7xl pb-8">
      <div className="mb-5 flex flex-col gap-1">
        <h1 className="text-lg font-extrabold text-gray-900">Clientes</h1>
        <p className="text-xs text-gray-500">
          Directorio de clientes de {storeName} y su progreso en el programa de
          lealtad.
        </p>
      </div>

      {m.feedback && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          ✓ {m.feedback}
        </div>
      )}

      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-semibold text-gray-500">
            Clientes registrados
          </span>
          <p className="mt-1 text-2xl font-extrabold text-gray-900">
            {m.summary.total.toLocaleString('es-MX')}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-2xs">
          <span className="text-[11px] font-semibold text-amber-700">
            Recompensas listas para canjear
          </span>
          <p className="mt-1 text-2xl font-extrabold text-amber-800">
            {m.summary.rewardsReady.toLocaleString('es-MX')}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-2xs">
          <span className="text-[11px] font-semibold text-emerald-700">
            Compras recurrentes
          </span>
          <p className="mt-1 text-2xl font-extrabold text-emerald-800">
            {m.summary.recurring.toLocaleString('es-MX')}
          </p>
          <p className="mt-0.5 text-[10px] font-medium text-emerald-700">
            Clientes con 2 o más compras
          </p>
        </div>
      </div>

      <div className="mb-4">
        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={m.search}
            onChange={(event) => m.setSearch(event.target.value)}
            placeholder="Buscar por nombre o teléfono..."
            className="h-10 w-full rounded-xl border border-gray-300 bg-white pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
          />
        </div>
      </div>

      {m.filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
          {m.rows.length === 0
            ? 'Aún no hay clientes registrados. Se registran desde la tarjeta digital o al cobrar con lealtad.'
            : 'No encontramos clientes con ese nombre o teléfono.'}
        </div>
      ) : (
        <>
          {/* Tabla en escritorio */}
          <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-2xs md:block">
            <table className="min-w-full divide-y divide-gray-200 text-left">
              <thead className="bg-gray-50">
                <tr className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Teléfono</th>
                  <th className="px-4 py-3">Dirección guardada</th>
                  <th className="px-4 py-3">Progreso</th>
                  <th className="px-4 py-3">Total comprado</th>
                  <th className="px-4 py-3">Última visita</th>
                  <th className="px-4 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {m.filteredRows.map((row) => (
                  <tr key={row.id} className="align-top text-xs text-gray-700">
                    <td className="px-4 py-3">
                      <p className="font-extrabold text-gray-900">
                        {row.name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-gray-400">
                        {row.ordersCount}{' '}
                        {row.ordersCount === 1 ? 'compra' : 'compras'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium">
                      {row.phone}
                    </td>
                    <td className="max-w-[200px] px-4 py-3 text-[11px] text-gray-600">
                      {row.deliveryAddress || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <ProgressCell row={row} loyalty={loyalty} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-bold text-gray-900">
                      {formatMoney(row.totalSpent)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[11px] text-gray-600">
                      {formatLastVisit(row.lastVisitAt)}
                    </td>
                    <td className="px-4 py-3">
                      <CustomerActions
                        row={row}
                        isOwner={isOwner}
                        onAdjust={m.openAdjust}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas en móvil */}
          <div className="flex flex-col gap-3 md:hidden">
            {m.filteredRows.map((row) => (
              <div
                key={row.id}
                className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-gray-900">
                      {row.name}
                    </p>
                    <p className="text-[11px] font-medium text-gray-500">
                      {row.phone}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-700">
                    {formatMoney(row.totalSpent)}
                  </span>
                </div>

                {row.deliveryAddress && (
                  <p className="mt-2 rounded-lg bg-gray-50 px-2.5 py-1.5 text-[11px] text-gray-600">
                    📍 {row.deliveryAddress}
                  </p>
                )}

                <div className="mt-3">
                  <ProgressCell row={row} loyalty={loyalty} />
                </div>

                <p className="mt-2 text-[10px] text-gray-500">
                  Última visita: {formatLastVisit(row.lastVisitAt)} ·{' '}
                  {row.ordersCount}{' '}
                  {row.ordersCount === 1 ? 'compra' : 'compras'}
                </p>

                <div className="mt-3 border-t border-gray-100 pt-3">
                  <CustomerActions
                    row={row}
                    isOwner={isOwner}
                    onAdjust={m.openAdjust}
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {m.adjustTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ajustar lealtad del cliente"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-gray-900">
                  Ajustar lealtad
                </h2>
                <p className="mt-0.5 text-xs text-gray-500">
                  {m.adjustTarget.name} · {m.adjustTarget.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={m.closeAdjust}
                disabled={m.isAdjusting}
                aria-label="Cerrar ajuste"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-40 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 rounded-xl bg-gray-50 px-3 py-2 text-[11px] font-semibold text-gray-700">
              Saldo actual:{' '}
              {loyalty.loyaltyType === 'STAMPS'
                ? `${m.adjustTarget.stampsCount} sellos`
                : `${m.adjustTarget.pointsBalance} puntos`}{' '}
              · Meta: {loyalty.loyaltyTarget}{' '}
              {loyaltyUnitLabel(loyalty.loyaltyType, loyalty.loyaltyTarget)}
            </p>

            <div className="mt-3 flex flex-col gap-2.5">
              <div>
                <label
                  htmlFor="customer-adjust-delta"
                  className="mb-1 block text-[11px] font-semibold text-gray-600"
                >
                  Ajuste (positivo o negativo)
                </label>
                <input
                  id="customer-adjust-delta"
                  type="number"
                  step={1}
                  value={m.adjustDelta}
                  onChange={(event) => m.setAdjustDelta(event.target.value)}
                  placeholder={`Ej. ${
                    loyalty.loyaltyType === 'STAMPS' ? '1 o -1' : '10 o -10'
                  }`}
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400"
                />
              </div>
              <div>
                <label
                  htmlFor="customer-adjust-notes"
                  className="mb-1 block text-[11px] font-semibold text-gray-600"
                >
                  Motivo del ajuste (opcional)
                </label>
                <input
                  id="customer-adjust-notes"
                  type="text"
                  maxLength={200}
                  value={m.adjustNotes}
                  onChange={(event) => m.setAdjustNotes(event.target.value)}
                  placeholder="Ej. Compra anterior, corrección..."
                  className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400"
                />
              </div>
            </div>

            {m.adjustError && (
              <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-600">
                {m.adjustError}
              </p>
            )}

            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={m.closeAdjust}
                disabled={m.isAdjusting}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                fullWidth
                isLoading={m.isAdjusting}
                style={{ backgroundColor: primaryColor }}
                onClick={() => void m.submitAdjust()}
              >
                Aplicar ajuste
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
