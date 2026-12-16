'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Globe,
  Menu,
  Package,
  PlusCircle,
  Settings,
  ShoppingCart,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  canManageCatalog,
  canManageSettings,
} from '@/src/modules/auth/store-permissions'
import type { StoreRole } from '@/src/generated/prisma'
import { useOrderNotificationCenter } from '@/src/modules/orders/OrderNotificationsProvider'

interface MobileNavProps {
  storeRole: StoreRole
  storeSlug: string
  hasTables?: boolean
  loyaltyEnabled?: boolean
}

interface PrimaryItem {
  href: string
  label: string
  icon: LucideIcon
  badge?: number
}

interface MenuItem {
  href: string
  label: string
  description: string
  icon: LucideIcon
  badge?: number
  external?: boolean
}

function isActiveRoute(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

function formatBadge(count: number): string {
  return count > 99 ? '99+' : String(count)
}

export function MobileNav({
  storeRole,
  storeSlug,
  hasTables = false,
  loyaltyEnabled = false,
}: MobileNavProps) {
  const pathname = usePathname()
  const [isMoreOpen, setIsMoreOpen] = useState(false)
  const { activeOrdersCount } = useOrderNotificationCenter()
  const canSettings = canManageSettings(storeRole)
  const canCatalog = canManageCatalog(storeRole)

  useEffect(() => {
    if (!isMoreOpen) return

    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMoreOpen(false)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMoreOpen])

  const thirdItem: PrimaryItem = hasTables
    ? {
        href: '/mesas',
        label: 'Mesas',
        icon: UtensilsCrossed,
      }
    : {
        href: '/pedidos',
        label: 'Pedidos',
        icon: ClipboardList,
        badge: activeOrdersCount,
      }

  const primaryItems: PrimaryItem[] = [
    {
      href: '/inventario',
      label: 'Inventario',
      icon: Package,
    },
    {
      href: '/vender',
      label: 'Vender',
      icon: ShoppingCart,
    },
    thirdItem,
    {
      href: '/caja',
      label: 'Caja',
      icon: Wallet,
    },
  ]

  const moreItems: MenuItem[] = [
    {
      href: '/dashboard',
      label: 'Dashboard',
      description: 'Balance y resumen financiero',
      icon: BarChart3,
    },
  ]
  if (hasTables) {
    moreItems.push({
      href: '/pedidos',
      label: 'Pedidos Web',
      description: 'Pedidos desde tu catálogo',
      icon: Globe,
      badge: activeOrdersCount,
    })
  }
  if (loyaltyEnabled) {
    moreItems.push({
      href: '/clientes',
      label: 'Clientes y Lealtad',
      description: 'Sellos, puntos y frecuentes',
      icon: Users,
    })
  }
  moreItems.push({
    href: '/ventas',
    label: 'Ventas',
    description: 'Historial y reportes',
    icon: BarChart3,
  })
  // `BarChart3` se reutiliza en el acceso a Dashboard y Ventas.
  if (canSettings) {
    moreItems.push({
      href: '/configuracion',
      label: 'Configuración',
      description: 'Ajustes de tu negocio',
      icon: Settings,
    })
  }

  const secondaryRoutes = [
    '/dashboard',
    '/ventas',
    '/nuevo',
    '/clientes',
    '/configuracion',
    ...(hasTables ? ['/pedidos'] : []),
  ]
  const isMoreActive =
    isMoreOpen || secondaryRoutes.some((route) => isActiveRoute(pathname, route))
  const hiddenOrdersBadge = hasTables ? activeOrdersCount : 0

  return (
    <>
      <nav
        aria-label="Navegación inferior"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid h-16 w-full max-w-lg grid-cols-5 items-stretch px-1">
          {primaryItems.map((item) => {
            const Icon = item.icon
            const active = isActiveRoute(pathname, item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
                  active
                    ? 'font-bold text-emerald-600'
                    : 'font-medium text-slate-500 hover:text-slate-800'
                }`}
              >
                <span
                  className={`relative flex h-7 w-9 items-center justify-center rounded-lg transition-colors ${
                    active ? 'bg-emerald-50 text-emerald-600' : 'text-current'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" aria-hidden />
                  {item.badge != null && item.badge > 0 && (
                    <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white ring-2 ring-white">
                      {formatBadge(item.badge)}
                    </span>
                  )}
                </span>
                <span className="w-full truncate text-center text-[11px] leading-none">
                  {item.label}
                </span>
              </Link>
            )
          })}

          <button
            type="button"
            onClick={() => setIsMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isMoreOpen}
            className={`flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
              isMoreActive
                ? 'font-bold text-emerald-600'
                : 'font-medium text-slate-500 hover:text-slate-800'
            }`}
          >
            <span
              className={`relative flex h-7 w-9 items-center justify-center rounded-lg transition-colors ${
                isMoreActive ? 'bg-emerald-50 text-emerald-600' : 'text-current'
              }`}
            >
              <Menu className="h-5 w-5 shrink-0" aria-hidden />
              {hiddenOrdersBadge > 0 && (
                <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white ring-2 ring-white">
                  {formatBadge(hiddenOrdersBadge)}
                </span>
              )}
            </span>
            <span className="w-full truncate text-center text-[11px] leading-none">
              Más
            </span>
          </button>
        </div>
      </nav>

      {isMoreOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Más opciones"
        >
          <button
            type="button"
            aria-label="Cerrar menú Más"
            onClick={() => setIsMoreOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-slate-950/50 backdrop-blur-sm"
          />

          <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-lg overflow-hidden rounded-t-3xl border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl">
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-200" />

            <div className="flex items-center justify-between px-5 pb-2 pt-2">
              <div>
                <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                  Más opciones
                </h2>
                <p className="text-xs text-slate-500">
                  Accesos rápidos de tu negocio
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsMoreOpen(false)}
                aria-label="Cerrar"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>

            <div className="max-h-[70dvh] overflow-y-auto overflow-x-hidden px-4 pb-5 pt-2">
              <div className="grid grid-cols-2 gap-3">
                {canCatalog && (
                  <Link
                    href="/nuevo"
                    onClick={() => setIsMoreOpen(false)}
                    className="col-span-2 flex items-center justify-between gap-3 rounded-2xl bg-emerald-600 p-4 text-white shadow-sm shadow-emerald-600/20 transition-colors active:bg-emerald-700"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                        <PlusCircle className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="min-w-0 text-left">
                        <span className="block text-sm font-extrabold">
                          + Subir producto con IA
                        </span>
                        <span className="mt-0.5 block text-xs text-emerald-100">
                          Toma una foto y publícalo en segundos
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
                  </Link>
                )}

                {moreItems.map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setIsMoreOpen(false)}
                      aria-current={
                        isActiveRoute(pathname, item.href) ? 'page' : undefined
                      }
                      className="flex min-h-[92px] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition-colors active:bg-slate-50"
                    >
                      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                        <Icon className="h-5 w-5" aria-hidden />
                        {item.badge != null && item.badge > 0 && (
                          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-extrabold leading-none text-white ring-2 ring-white">
                            {formatBadge(item.badge)}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-slate-900">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  )
                })}

                <a
                  href={`/${storeSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setIsMoreOpen(false)}
                  className="flex min-h-[92px] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition-colors active:bg-slate-50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <ExternalLink className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-slate-900">
                      Ver catálogo público
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                      Abrir en una pestaña nueva
                    </span>
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
