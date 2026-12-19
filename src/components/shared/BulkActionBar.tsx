'use client'

import { useState } from 'react'
import { Button } from '@/src/components/ui/Button'

interface BulkActionBarProps {
  selectedCount: number
  itemSingular?: string
  itemPlural?: string
  isPending: boolean
  onCreateFlyer?: () => void
  onClear: () => void
  onExecute: (
    operation: 'PRICE_DELTA' | 'PRICE_PERCENTAGE' | 'SET_ACTIVE' | 'SET_INACTIVE',
    value?: number
  ) => void
}

export function BulkActionBar({
  selectedCount,
  itemSingular = 'modelo',
  itemPlural = 'modelos',
  isPending,
  onCreateFlyer,
  onClear,
  onExecute,
}: BulkActionBarProps) {
  const [deltaAmount, setDeltaAmount] = useState('')

  if (selectedCount === 0) return null

  return (
    <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 px-3 lg:bottom-6 lg:left-64 lg:right-0">
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-800 bg-gray-900 p-3.5 text-white shadow-xl">
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-800">
        <span className="text-xs font-semibold">
          {selectedCount}{' '}
          {selectedCount === 1
            ? `${itemSingular} seleccionado`
            : `${itemPlural} seleccionados`}
        </span>
        <button
          type="button"
          onClick={onClear}
          className="text-xs text-gray-400 hover:text-white cursor-pointer"
        >
          Cancelar
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={isPending}
          onClick={() => onExecute('SET_ACTIVE')}
        >
          Activar
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={isPending}
          onClick={() => onExecute('SET_INACTIVE')}
        >
          Pausar
        </Button>

        <div className="ml-auto flex items-center gap-1.5">
          <input
            type="number"
            inputMode="numeric"
            placeholder="± $ MXN"
            value={deltaAmount}
            onChange={(e) => setDeltaAmount(e.target.value)}
            className="h-9 w-24 rounded-lg bg-gray-800 px-2.5 text-xs text-white placeholder:text-gray-400 border border-gray-700"
          />
          <Button
            size="sm"
            variant="primary"
            className="bg-emerald-600 hover:bg-emerald-500"
            isLoading={isPending}
            disabled={!deltaAmount || Number(deltaAmount) === 0}
            onClick={() => {
              onExecute('PRICE_DELTA', Number(deltaAmount))
              setDeltaAmount('')
            }}
          >
            Aplicar $
          </Button>

          {onCreateFlyer && selectedCount >= 1 && selectedCount <= 4 && (
            <button
              type="button"
              disabled={isPending}
              onClick={onCreateFlyer}
              className="rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-gray-950 hover:bg-amber-300 cursor-pointer"
            >
              🎨 Flyer ({selectedCount}/4)
            </button>
          )}
        </div>
      </div>
      </div>
    </div>
  )
}