'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

import { Button } from '@/src/components/ui/Button'

export function VentasHeader() {
  const router = useRouter()
  const [isRefreshing, startRefresh] = useTransition()

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h1 className="text-lg font-extrabold text-gray-900">
          Ventas y Pedidos WhatsApp
        </h1>

        <div className="flex items-center gap-2">
          <Link
            href="/vender"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-gray-900 px-3 text-xs font-bold text-white transition-colors hover:bg-gray-800"
          >
            + Nueva venta
          </Link>

          {/* Refresco manual: el dashboard ya se actualiza solo cada 15s, pero el
              dueño puede forzarlo al instante cuando lo necesite. */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={isRefreshing}
            onClick={() => startRefresh(() => router.refresh())}
            className="shrink-0 text-[11px] font-semibold text-gray-600"
          >
            {isRefreshing ? 'Actualizando…' : '↻ Actualizar'}
          </Button>
        </div>
      </div>

      <p className="text-xs text-gray-500">
        Confirma tus ventas cerradas, ajusta piezas y controla tus ingresos.
      </p>
    </div>
  )
}
