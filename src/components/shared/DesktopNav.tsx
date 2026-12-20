'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Users,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { StoreRole } from '@/src/generated/prisma'
import { hasAnyPermission, hasPermission } from '@/src/lib/permissions'
import { logoutAction } from '@/src/app/actions/auth.actions'
import { useOrderNotificationCenter } from '@/src/modules/orders/OrderNotificationsProvider'
import { OrderSoundToggle } from '@/src/modules/orders/OrderSoundToggle'

interface DesktopNavProps {
  storeName: string
  storeSlug: string
  storeRole: StoreRole
  permissions?: readonly string[] | null
  userRole?: string | null
  hasTables?: boolean
  loyaltyEnabled?: boolean
  eventsEnabled?: boolean
}

interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  badge?: number
}

export function DesktopNav({
  storeName,
  storeSlug,
  storeRole,
  permissions = [],
  userRole = null,
  hasTables = false,
  loyaltyEnabled = false,
  eventsEnabled = false,
}: DesktopNavProps) {
  const pathname = usePathname()
  const [copied, setCopied] = useState(false)
  const { activeOrdersCount } = useOrderNotificationCenter()
  const session = { storeRole, role: userRole, permissions }

  const canSettings = hasPermission(session, 'settings')
  const canCatalog = hasPermission(session, 'products')
  const canCustomers = hasAnyPermission(session, ['pos', 'orders', 'tables'])
  const canEvents = hasAnyPermission(session, ['orders', 'tables', 'settings'])
  const isSuperAdmin = userRole === 'SUPERADMIN'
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

  const navItems: NavItem[] = []
  if (hasPermission(session, 'dashboard')) {
    navItems.push({
      href: '/dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
    })
  }
  if (hasPermission(session, 'pos')) {
    navItems.push({ href: '/vender', label: 'Vender', icon: ShoppingCart })
  }
  if (hasTables && hasPermission(session, 'tables')) {
    navItems.push({ href: '/mesas', label: 'Mesas', icon: UtensilsCrossed })
  }
  if (loyaltyEnabled && canCustomers) {
    navItems.push({ href: '/clientes', label: 'Clientes', icon: Users })
  }
  if (eventsEnabled && canEvents) {
    navItems.push({
      href: '/reservaciones',
      label: 'Reservaciones',
      icon: CalendarDays,
    })
  }
  if (hasPermission(session, 'orders')) {
    navItems.push({
      href: '/pedidos',
      label: 'Pedidos',
      icon: ClipboardList,
      badge: activeOrdersCount,
    })
  }
  if (hasPermission(session, 'products')) {
    navItems.push({ href: '/inventario', label: 'Inventario', icon: Package })
  }
  if (hasPermission(session, 'sales')) {
    navItems.push({ href: '/ventas', label: 'Ventas', icon: ReceiptText })
    navItems.push({ href: '/reportes', label: 'Reportes', icon: BarChart3 })
  }
  if (hasPermission(session, 'cash')) {
    navItems.push({ href: '/caja', label: 'Caja', icon: Wallet })
  }

  if (canCatalog) {
    navItems.push({ href: '/nuevo', label: 'Subir producto', icon: Sparkles })
  }
  if (canSettings) {
    navItems.push({
      href: '/configuracion',
      label: 'Ajustes',
      icon: Settings,
    })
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
          <OrderSoundToggle />
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                isActive
                  ? 'bg-slate-900 font-bold text-white'
                  : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-text-muted group-hover:text-text-primary'
                  }`}
                  aria-hidden
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge != null && item.badge > 0 && (
                <span
                  className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-extrabold ring-2 ring-white ${
                    isActive
                      ? 'bg-white text-slate-900'
                      : 'bg-red-600 text-white'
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
          className="group flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ExternalLink
            className="h-[18px] w-[18px] shrink-0 text-text-muted transition-colors group-hover:text-text-primary"
            aria-hidden
          />
          <span>{copied ? '¡Copiado!' : 'Mi Link'}</span>
        </button>

        {isSuperAdmin && (
          <Link
            href="/admin"
            className={`group mt-2 flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm transition-colors ${
              pathname === '/admin' || pathname.startsWith('/admin/')
                ? 'border-indigo-700 bg-indigo-700 font-bold text-white'
                : 'border-indigo-200 bg-indigo-50/70 font-semibold text-indigo-900 hover:bg-indigo-100'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <ShieldCheck
                className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                  pathname === '/admin' || pathname.startsWith('/admin/')
                    ? 'text-white'
                    : 'text-indigo-600 group-hover:text-indigo-800'
                }`}
                aria-hidden
              />
              <span className="truncate">Panel Admin</span>
            </span>
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                pathname === '/admin' || pathname.startsWith('/admin/')
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              ADMIN
            </span>
          </Link>
        )}
      </nav>

      <div className="mt-auto flex flex-col gap-2 border-t border-border p-4">
        <Link
          href={`/${storeSlug}`}
          target="_blank"
          className="group inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-bold text-text-primary transition-colors hover:bg-surface-subtle"
        >
          Ver catálogo
          <ExternalLink
            className="h-4 w-4 shrink-0 text-text-muted transition-colors group-hover:text-text-primary"
            aria-hidden
          />
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            className="inline-flex h-9 w-full items-center justify-center rounded-lg text-xs font-semibold text-text-muted transition-colors hover:bg-red-50 hover:text-status-danger cursor-pointer"
          >
            Salir
          </button>
        </form>
      </div>
    </>
  )
}
