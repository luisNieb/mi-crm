'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import type { StoreRole } from '@/src/generated/prisma'
import {
  canManageCatalog,
  canManageSettings,
} from '@/src/modules/auth/store-permissions'
import { logoutAction } from '@/src/app/actions/auth.actions'

interface DesktopNavProps {
  storeName: string
  storeSlug: string
  storeRole: StoreRole
  ordersBadgeCount: number
  hasTables?: boolean
  loyaltyEnabled?: boolean
}

interface NavItem {
  href: string
  label: string
  icon: string
  badge?: number
}

export function DesktopNav({
  storeName,
  storeSlug,
  storeRole,
  ordersBadgeCount,
  hasTables = false,
  loyaltyEnabled = false,
}: DesktopNavProps) {
  const pathname = usePathname()
  const [copied, setCopied] = useState(false)

  const canSettings = canManageSettings(storeRole)
  const canCatalog = canManageCatalog(storeRole)
  const roleLabel = storeRole === 'OWNER' ? 'Propietario' : 'Colaborador'

  const handleCopyLink = async () => {
    const publicUrl = `${window.location.origin}/${storeSlug}`
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // El portapapeles puede estar bloqueado; no interrumpimos la navegación.
    }
  }

  const navItems: NavItem[] = [
    { href: '/vender', label: 'Vender', icon: '🛒' },
    ...(hasTables
      ? [{ href: '/mesas', label: 'Mesas', icon: '🪑' }]
      : []),
    ...(loyaltyEnabled
      ? [{ href: '/clientes', label: 'Clientes', icon: '👥' }]
      : []),
    {
      href: '/pedidos',
      label: 'Pedidos',
      icon: '🍳',
      badge: ordersBadgeCount,
    },
    { href: '/inventario', label: 'Inventario', icon: '📦' },
    { href: '/ventas', label: 'Ventas', icon: '✨' },
    { href: '/caja', label: 'Caja', icon: '💰' },
  ]

  if (canCatalog) {
    navItems.push({ href: '/nuevo', label: 'Subir IA', icon: '➕' })
  }
  if (canSettings) {
    navItems.push({ href: '/configuracion', label: 'Ajustes', icon: '⚙️' })
  }

  return (
    <>
      <div className="border-b border-gray-200 px-4 py-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-gray-900">
              {storeName}
            </p>
            <span className="mt-1 inline-flex rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-bold text-gray-600">
              {roleLabel}
            </span>
          </div>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                isActive
                  ? 'bg-gray-900 font-bold text-white'
                  : 'font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="text-base leading-none">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge != null && item.badge > 0 && (
                <span
                  className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-extrabold ${
                    isActive
                      ? 'bg-white text-gray-900'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </Link>
          )
        })}

        <button
          type="button"
          onClick={handleCopyLink}
          className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 cursor-pointer"
        >
          <span className="text-base leading-none">
            {copied ? '✅' : '🔗'}
          </span>
          <span>{copied ? '¡Copiado!' : 'Mi Link'}</span>
        </button>
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-gray-200 p-4">
        <Link
          href={`/${storeSlug}`}
          target="_blank"
          className="inline-flex h-9 items-center justify-center rounded-lg border border-gray-200 bg-gray-50 px-3 text-xs font-bold text-gray-800 transition-colors hover:bg-gray-100"
        >
          Ver catálogo ↗
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            className="inline-flex h-9 w-full items-center justify-center rounded-lg text-xs font-semibold text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
          >
            Salir
          </button>
        </form>
      </div>
    </>
  )
}
