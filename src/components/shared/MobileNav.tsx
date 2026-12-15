'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  canManageCatalog,
  canManageSettings,
} from '@/src/modules/auth/store-permissions'
import type { StoreRole } from '@/src/generated/prisma'

interface MobileNavProps {
  ordersBadgeCount: number
  storeRole: StoreRole
  hasTables?: boolean
  loyaltyEnabled?: boolean
}

export function MobileNav({
  ordersBadgeCount,
  storeRole,
  hasTables = false,
  loyaltyEnabled = false,
}: MobileNavProps) {
  const pathname = usePathname()
  const canSettings = canManageSettings(storeRole)
  const canCatalog = canManageCatalog(storeRole)

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden">
      <div className="mx-auto flex h-16 max-w-lg items-center justify-around gap-0.5 overflow-x-auto px-1 no-scrollbar">
        <Link
          href="/inventario"
          className={`flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium transition-colors ${
            pathname === '/inventario' ? 'text-gray-900 font-semibold' : 'text-gray-500'
          }`}
        >
          <span className="text-lg leading-none">📦</span>
          <span>Inventario</span>
        </Link>

        {canCatalog && (
          <Link
            href="/nuevo"
            className="-mt-5 flex h-14 shrink-0 items-center gap-1.5 rounded-full bg-gray-900 px-4 text-sm font-semibold text-white shadow-lg active:scale-95 transition-transform"
          >
            <span className="text-lg leading-none">+</span>
            <span>Subir IA</span>
          </Link>
        )}

        <Link
          href="/vender"
          className={`flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium transition-colors ${
            pathname === '/vender' ? 'text-gray-900 font-semibold' : 'text-gray-500'
          }`}
        >
          <span className="text-lg leading-none">🛒</span>
          <span>Vender</span>
        </Link>

        {hasTables && (
          <Link
            href="/mesas"
            className={`flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium transition-colors ${
              pathname === '/mesas' || pathname.startsWith('/mesas/')
                ? 'text-gray-900 font-semibold'
                : 'text-gray-500'
            }`}
          >
            <span className="text-lg leading-none">🪑</span>
            <span>Mesas</span>
          </Link>
        )}

        {loyaltyEnabled && (
          <Link
            href="/clientes"
            className={`flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium transition-colors ${
              pathname === '/clientes' || pathname.startsWith('/clientes/')
                ? 'text-gray-900 font-semibold'
                : 'text-gray-500'
            }`}
          >
            <span className="text-lg leading-none">👥</span>
            <span>Clientes</span>
          </Link>
        )}

        <Link
          href="/caja"
          className={`flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium transition-colors ${
            pathname === '/caja' ? 'text-gray-900 font-semibold' : 'text-gray-500'
          }`}
        >
          <span className="text-lg leading-none">💰</span>
          <span>Caja</span>
        </Link>

        <Link
          href="/pedidos"
          className={`relative flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium transition-colors ${
            pathname === '/pedidos' ? 'text-gray-900 font-semibold' : 'text-gray-500'
          }`}
        >
          <span className="text-lg leading-none">🍳</span>
          <span>Pedidos</span>
          {ordersBadgeCount > 0 && (
            <span className="absolute right-1 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-extrabold text-white">
              {ordersBadgeCount > 99 ? '99+' : ordersBadgeCount}
            </span>
          )}
        </Link>

        {/* <button
          type="button"
          onClick={handleCopyLink}
          className="flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium text-gray-600 hover:text-gray-900 cursor-pointer"
        >
          <span className="text-lg leading-none">{copied ? '✅' : '🔗'}</span>
          <span>{copied ? '¡Copiado!' : 'Mi Link'}</span>
        </button> */}

        {canSettings && (
          <Link
            href="/configuracion"
            className={`flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium transition-colors ${
              pathname === '/configuracion' ? 'text-gray-900 font-semibold' : 'text-gray-500'
            }`}
          >
            <span className="text-lg leading-none">⚙️</span>
            <span>Ajustes</span>
          </Link>
        )}

         <Link
          href="/ventas"
          className={`flex shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[10px] font-medium transition-colors ${
            pathname === '/ventas' ? 'text-gray-900 font-semibold' : 'text-gray-500'
          }`}
        >
          <span className="text-lg leading-none">✨</span>
          <span>Ventas</span>
        </Link>


      </div>
    </nav>
  )
}