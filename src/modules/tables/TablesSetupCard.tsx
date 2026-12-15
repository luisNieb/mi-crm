'use client'

import { Button } from '@/src/components/ui/Button'
import { useTablesSetup } from './useTablesSetup'
import type { StoreTableSetupItem } from './table.types'

interface TablesSetupCardProps {
  initialTables: StoreTableSetupItem[]
}

const STATUS_LABELS: Record<
  StoreTableSetupItem['status'],
  { label: string; className: string }
> = {
  AVAILABLE: {
    label: 'Disponible',
    className: 'bg-emerald-100 text-emerald-700',
  },
  OCCUPIED: {
    label: 'Ocupada',
    className: 'bg-amber-100 text-amber-800',
  },
  BILL_REQUESTED: {
    label: 'Cuenta pedida',
    className: 'bg-rose-100 text-rose-700',
  },
  INACTIVE: {
    label: 'En pausa',
    className: 'bg-gray-200 text-gray-600',
  },
}

function stopFormSubmit(event: React.KeyboardEvent<HTMLInputElement>) {
  if (event.key === 'Enter') {
    event.preventDefault()
  }
}

export function TablesSetupCard({ initialTables }: TablesSetupCardProps) {
  const tables = useTablesSetup(initialTables)

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-gray-900">
          Mesas y salón
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Configura las mesas, barras o terrazas disponibles para abrir
          cuentas y enviar rondas a cocina.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
          <p className="text-xs font-bold text-gray-900">Crear mesa</p>
          <div className="mt-2 flex flex-col gap-2">
            <div>
              <label
                htmlFor="table-name"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                Nombre
              </label>
              <input
                id="table-name"
                type="text"
                value={tables.name}
                onChange={(event) => tables.setName(event.target.value)}
                onKeyDown={stopFormSubmit}
                placeholder="Ej. Mesa 1, Barra 2, Terraza"
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400"
              />
            </div>
            <div>
              <label
                htmlFor="table-capacity"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                Capacidad (personas)
              </label>
              <input
                id="table-capacity"
                type="number"
                min={1}
                max={100}
                value={tables.capacity}
                onChange={(event) => tables.setCapacity(event.target.value)}
                onKeyDown={stopFormSubmit}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900"
              />
            </div>
            <Button
              type="button"
              size="sm"
              isLoading={tables.isCreating}
              onClick={() => void tables.addTable()}
            >
              Agregar mesa
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
          <p className="text-xs font-bold text-gray-900">
            Generar mesas rápidas
          </p>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Crea mesas numeradas automáticamente omitiendo las que ya existen
            (máximo 30 por lote).
          </p>
          <div className="mt-2 flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <label
                htmlFor="bulk-tables-count"
                className="mb-1 block text-[11px] font-semibold text-gray-600"
              >
                Cantidad (1 a N)
              </label>
              <input
                id="bulk-tables-count"
                type="number"
                min={1}
                max={30}
                value={tables.bulkCount}
                onChange={(event) => tables.setBulkCount(event.target.value)}
                onKeyDown={stopFormSubmit}
                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={tables.isBulkCreating}
              onClick={() => void tables.generateTables()}
            >
              Generar
            </Button>
          </div>
        </div>
      </div>

      {tables.error && (
        <p className="mt-3 rounded-lg bg-red-50 px-2.5 py-2 text-[11px] font-semibold text-red-600">
          {tables.error}
        </p>
      )}
      {tables.success && (
        <p className="mt-3 rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] font-semibold text-emerald-700">
          ✓ {tables.success}
        </p>
      )}

      <div className="mt-4 border-t border-gray-100 pt-4">
        <h3 className="text-xs font-bold text-gray-900">
          Mesas configuradas ({tables.tables.length})
        </h3>

        {tables.tables.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-gray-200 p-3 text-center text-[11px] text-gray-500">
            Aún no tienes mesas. Crea una o genera un lote rápido.
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {tables.tables.map((table) => {
              const badge = STATUS_LABELS[table.status]
              const isBusy = tables.busyTableId === table.id
              const cannotModify =
                table.status === 'OCCUPIED' ||
                table.status === 'BILL_REQUESTED' ||
                table.hasOpenSession
              const isEditing = tables.editingId === table.id

              return (
                <div
                  key={table.id}
                  className={`rounded-xl border px-3 py-2.5 ${
                    table.status === 'INACTIVE'
                      ? 'border-gray-200 bg-white opacity-75'
                      : 'border-gray-200 bg-gray-50'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex flex-col gap-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <input
                          type="text"
                          aria-label={`Nombre de ${table.name}`}
                          value={tables.editName}
                          onChange={(event) =>
                            tables.setEditName(event.target.value)
                          }
                          onKeyDown={stopFormSubmit}
                          className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900 sm:col-span-2"
                        />
                        <input
                          type="number"
                          min={1}
                          max={100}
                          aria-label={`Capacidad de ${table.name}`}
                          value={tables.editCapacity}
                          onChange={(event) =>
                            tables.setEditCapacity(event.target.value)
                          }
                          onKeyDown={stopFormSubmit}
                          className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void tables.saveEdit(table)}
                          className="rounded-lg bg-gray-900 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
                        >
                          {isBusy ? 'Guardando...' : 'Guardar cambios'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={tables.cancelEdit}
                          className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-xs font-bold text-gray-900">
                              {table.name}
                            </p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10px] text-gray-500">
                            Capacidad: {table.capacity}{' '}
                            {table.capacity === 1 ? 'persona' : 'personas'}
                          </p>
                        </div>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => tables.startEdit(table)}
                          className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50 cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || cannotModify}
                          title={
                            cannotModify
                              ? 'Cierra la cuenta de la mesa para pausarla'
                              : undefined
                          }
                          onClick={() => void tables.togglePause(table)}
                          className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          {table.status === 'INACTIVE' ? 'Activar' : 'Pausar'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || cannotModify}
                          title={
                            cannotModify
                              ? 'No se puede eliminar una mesa con cuenta abierta'
                              : undefined
                          }
                          onClick={() => void tables.removeTable(table)}
                          className="rounded-lg border border-red-100 bg-red-50 px-2.5 py-1 text-[10px] font-bold text-red-600 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          Eliminar
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
