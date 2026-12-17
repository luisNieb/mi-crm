import Link from 'next/link'
import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { FinancialSummaryCards } from '@/src/modules/finance/FinancialSummaryCards'
import {
  getFinancialSummary,
  getLowStockInventory,
} from '@/src/modules/finance/finance.queries'

// Depende de la sesión, de las ventas, caja e inventario en tiempo real.
export const instant = false

export default async function DashboardPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'dashboard')

  const [financialSummary, lowStockItems] = await Promise.all([
    getFinancialSummary(user.store.id),
    getLowStockInventory(user.store.id),
  ])

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 pb-10 pt-1">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-extrabold text-gray-900">Dashboard</h1>
          <p className="text-xs text-gray-500">
            Balance financiero e inventario de {user.store.name}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/caja"
            className="inline-flex items-center rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50"
          >
            Ir a Caja
          </Link>
          <Link
            href="/inventario"
            className="inline-flex items-center rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50"
          >
            Ir a Inventario
          </Link>
        </div>
      </div>

      <FinancialSummaryCards summary={financialSummary} />

      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-gray-900">
              Alertas de stock bajo
            </h2>
            <p className="mt-0.5 text-[11px] text-gray-500">
              Productos e insumos internos que llegaron a su umbral de reorden.
            </p>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">
            {lowStockItems.length}{' '}
            {lowStockItems.length === 1 ? 'alerta' : 'alertas'}
          </span>
        </div>

        {lowStockItems.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-3 py-4 text-center text-xs text-gray-500">
            Todo el inventario está por encima de su umbral de stock bajo.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                  item.stock === 0
                    ? 'border-red-200 bg-red-50'
                    : 'border-amber-200 bg-amber-50'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-gray-900">
                    {item.name}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-gray-500">
                    {item.isInternalSupply ? (
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 font-bold text-violet-700">
                        Insumo interno
                      </span>
                    ) : (
                      <span className="rounded bg-gray-200 px-1.5 py-0.5 font-semibold text-gray-700">
                        Venta al público
                      </span>
                    )}
                    {item.category ? <span>· {item.category}</span> : null}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <span
                    className={`block text-sm font-extrabold ${
                      item.stock === 0 ? 'text-red-700' : 'text-amber-900'
                    }`}
                  >
                    {item.stock}
                  </span>
                  <span className="text-[9px] font-semibold text-gray-500">
                    mínimo {item.threshold}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
