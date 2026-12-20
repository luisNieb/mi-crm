'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BarChart3,
  Bell,
  BellOff,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Globe,
  Loader2,
  Menu,
  Package,
  PlusCircle,
  Settings,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  hasAnyPermission,
  hasPermission,
} from '@/src/lib/permissions'
import type { StoreRole } from '@/src/generated/prisma'
import { useOrderNotificationCenter } from '@/src/modules/orders/OrderNotificationsProvider'
import { usePushNotifications } from '@/src/hooks/usePushNotifications'

interface MobileNavProps {
  storeRole: StoreRole
  storeSlug: string
  permissions?: readonly string[] | null
  userRole?: string | null
  hasTables?: boolean
  loyaltyEnabled?: boolean
  eventsEnabled?: boolean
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
  permissions = [],
  userRole = null,
  hasTables = false,
  loyaltyEnabled = false,
  eventsEnabled = false,
}: MobileNavProps) {
  const pathname = usePathname()
  const [isMoreOpen, setIsMoreOpen] = useState(false)
  const [pushGuidance, setPushGuidance] = useState<string | null>(null)
  const { activeOrdersCount } = useOrderNotificationCenter()
  const push = usePushNotifications()
  const session = { storeRole, role: userRole, permissions }
  const canSettings = hasPermission(session, 'settings')
  const canCatalog = hasPermission(session, 'products')
  const canCustomers = hasAnyPermission(session, ['pos', 'orders', 'tables'])
  const canEvents = hasAnyPermission(session, ['orders', 'tables', 'settings'])
  const isSuperAdmin = userRole === 'SUPERADMIN'
  const closeMore = () => {
    setIsMoreOpen(false)
    setPushGuidance(null)
  }
  const isPushActive = push.status === 'active'
  const isPushChecking =
    push.status === 'checking' || push.busyAction !== null
  const isPushUnavailable =
    push.status === 'blocked' ||
    push.status === 'unsupported' ||
    push.status === 'ios-install'

  const pushCardCopy = (() => {
    switch (push.status) {
      case 'active':
        return {
          title: 'Alertas activas',
          subtitle: 'Toca para desactivar en este equipo',
        }
      case 'blocked':
        return {
          title: 'Alertas bloqueadas',
          subtitle: 'Toca para ver cómo activarlas',
        }
      case 'unsupported':
        return {
          title: 'Alertas no disponibles',
          subtitle: 'Toca para ver cómo activarlas',
        }
      case 'ios-install':
        return {
          title: 'Alertas en este equipo',
          subtitle: 'Agrega la app a inicio para activarlas',
        }
      case 'checking':
        return {
          title: 'Revisando alertas…',
          subtitle: 'Un momento',
        }
      default:
        return {
          title: 'Alertas en este equipo',
          subtitle: 'Activar avisos de comandas',
        }
    }
  })()

  const handlePushCardClick = async () => {
    if (isPushChecking) return
    setPushGuidance(null)

    if (push.status === 'active') {
      await push.disableNotifications()
      return
    }

    if (push.status === 'inactive') {
      await push.enableNotifications()
      return
    }

    if (push.status === 'blocked') {
      setPushGuidance(
        'Las notificaciones están bloqueadas en este equipo. Habilítalas desde los ajustes del navegador (icono del candado junto a la dirección) y vuelve a intentarlo.'
      )
      return
    }

    if (push.status === 'unsupported') {
      setPushGuidance(
        'Este equipo no admite avisos de comandas. Prueba desde Chrome o Safari actualizado.'
      )
      return
    }

    if (push.status === 'ios-install') {
      setPushGuidance(
        'En iPhone o iPad: toca Compartir en Safari, elige “Añadir a pantalla de inicio” y abre la app desde el ícono para activar los avisos.'
      )
    }
  }

  const pushStatusGuidance =
    push.status === 'blocked'
      ? 'Las notificaciones están bloqueadas en este equipo. Habilítalas desde los ajustes del navegador (icono del candado junto a la dirección) y vuelve a intentarlo.'
      : push.status === 'unsupported'
        ? 'Este equipo no admite avisos de comandas. Prueba desde Chrome o Safari actualizado.'
        : push.status === 'ios-install'
          ? 'En iPhone o iPad: toca Compartir en Safari, elige “Añadir a pantalla de inicio” y abre la app desde el ícono para activar los avisos.'
          : null

  const pushMessage =
    pushGuidance || push.feedback?.text || pushStatusGuidance || null
  const pushMessageIsError =
    Boolean(pushGuidance) ||
    Boolean(pushStatusGuidance) ||
    push.feedback?.kind === 'error'

  useEffect(() => {
    if (!isMoreOpen) return

    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMoreOpen(false)
        setPushGuidance(null)
      }
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMoreOpen])

  const primaryItems: PrimaryItem[] = []
  if (hasPermission(session, 'products')) {
    primaryItems.push({
      href: '/inventario',
      label: 'Inventario',
      icon: Package,
    })
  }
  if (hasPermission(session, 'pos')) {
    primaryItems.push({
      href: '/vender',
      label: 'Vender',
      icon: ShoppingCart,
    })
  }
  if (hasTables && hasPermission(session, 'tables')) {
    primaryItems.push({
      href: '/mesas',
      label: 'Mesas',
      icon: UtensilsCrossed,
    })
  } else if (hasPermission(session, 'orders')) {
    primaryItems.push({
      href: '/pedidos',
      label: 'Pedidos',
      icon: ClipboardList,
      badge: activeOrdersCount,
    })
  }
  if (hasPermission(session, 'cash')) {
    primaryItems.push({
      href: '/caja',
      label: 'Caja',
      icon: Wallet,
    })
  }

  const moreItems: MenuItem[] = []
  if (hasPermission(session, 'dashboard')) {
    moreItems.push({
      href: '/dashboard',
      label: 'Dashboard',
      description: 'Balance y resumen financiero',
      icon: BarChart3,
    })
  }
  if (hasTables && hasPermission(session, 'orders')) {
    moreItems.push({
      href: '/pedidos',
      label: 'Pedidos Web',
      description: 'Pedidos desde tu catálogo',
      icon: Globe,
      badge: activeOrdersCount,
    })
  }
  if (loyaltyEnabled && canCustomers) {
    moreItems.push({
      href: '/clientes',
      label: 'Clientes y Lealtad',
      description: 'Sellos, puntos y frecuentes',
      icon: Users,
    })
  }
  if (eventsEnabled && canEvents) {
    moreItems.push({
      href: '/reservaciones',
      label: 'Reservaciones',
      description: 'Agenda y eventos privados',
      icon: CalendarDays,
    })
  }
  if (hasPermission(session, 'sales')) {
    moreItems.push({
      href: '/ventas',
      label: 'Ventas',
      description: 'Historial y pedidos',
      icon: BarChart3,
    })
    moreItems.push({
      href: '/reportes',
      label: 'Reportes',
      description: 'Análisis, cortes y CSV',
      icon: TrendingUp,
    })
  }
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
    '/reportes',
    '/nuevo',
    '/clientes',
    '/configuracion',
    ...(eventsEnabled ? ['/reservaciones'] : []),
    ...(isSuperAdmin ? ['/admin'] : []),
    ...(hasTables ? ['/pedidos'] : []),
  ]
  const isMoreActive =
    isMoreOpen || secondaryRoutes.some((route) => isActiveRoute(pathname, route))
  const hiddenOrdersBadge = hasTables ? activeOrdersCount : 0

  return (
    <>
      <nav
        aria-label="Navegación inferior"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface-elevated/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] backdrop-blur-md lg:hidden"
      >
        <div
          className="mx-auto grid h-16 w-full max-w-4xl items-stretch px-2 sm:px-6"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, primaryItems.length + 1)}, minmax(0, 1fr))`,
          }}
        >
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
                    ? 'font-bold text-status-success'
                    : 'font-medium text-text-muted hover:text-text-primary'
                }`}
              >
                <span
                  className={`relative flex h-7 w-9 items-center justify-center rounded-lg transition-colors ${
                    active ? 'bg-status-success-soft text-status-success' : 'text-current'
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
            onClick={() => {
              setPushGuidance(null)
              setIsMoreOpen(true)
            }}
            aria-haspopup="dialog"
            aria-expanded={isMoreOpen}
            className={`flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 transition-colors ${
              isMoreActive
                ? 'font-bold text-status-success'
                : 'font-medium text-text-muted hover:text-text-primary'
            }`}
          >
            <span
              className={`relative flex h-7 w-9 items-center justify-center rounded-lg transition-colors ${
                isMoreActive ? 'bg-status-success-soft text-status-success' : 'text-current'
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
            onClick={closeMore}
            className="absolute inset-0 h-full w-full cursor-default bg-slate-950/50 backdrop-blur-sm"
          />

          <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-lg overflow-hidden rounded-t-3xl border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl">
            <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-200" />

            <div className="flex items-center justify-between px-5 pb-2 pt-2">
              <div>
                <h2 className="text-base font-extrabold tracking-tight text-slate-900">
                  Más opciones
                </h2>
                <p className="text-xs text-text-muted">
                  Accesos rápidos de tu negocio
                </p>
              </div>
              <button
                type="button"
                onClick={closeMore}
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
                    onClick={closeMore}
                    className="col-span-2 flex items-center justify-between gap-3 rounded-2xl bg-emerald-600 p-4 text-white shadow-sm shadow-emerald-600/20 transition-colors active:bg-emerald-700"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                        <PlusCircle className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="min-w-0 text-left">
                        <span className="block text-sm font-extrabold">
                          + Subir producto rápido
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
                      onClick={closeMore}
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
                        <span className="mt-0.5 block text-[11px] leading-snug text-text-muted">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  )
                })}

                {isSuperAdmin && (
                  <Link
                    href="/admin"
                    onClick={closeMore}
                    aria-current={isActiveRoute(pathname, '/admin') ? 'page' : undefined}
                    className="flex min-h-[92px] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-left transition-colors active:bg-indigo-100"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                      <ShieldCheck className="h-5 w-5" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold text-indigo-950">
                        Panel Admin
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-indigo-700">
                        Tiendas, planes Pro y uso IA
                      </span>
                    </span>
                  </Link>
                )}

                <a
                  href={`/${storeSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={closeMore}
                  className="flex min-h-[92px] min-w-0 flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition-colors active:bg-slate-50"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <ExternalLink className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-slate-900">
                      Ver catálogo público
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-text-muted">
                      Abrir en una pestaña nueva
                    </span>
                  </span>
                </a>

                <button
                  type="button"
                  onClick={() => void handlePushCardClick()}
                  disabled={isPushChecking}
                  aria-pressed={isPushActive}
                  className={`flex min-h-[92px] min-w-0 cursor-pointer flex-col items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors active:bg-slate-50 disabled:cursor-wait disabled:opacity-70 ${
                    isPushActive
                      ? 'border-emerald-200 bg-emerald-50'
                      : isPushUnavailable
                        ? 'border-amber-200 bg-amber-50/60'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <span
                    className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isPushActive
                        ? 'bg-emerald-600 text-white'
                        : isPushUnavailable
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {isPushChecking ? (
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                    ) : isPushUnavailable ? (
                      <BellOff className="h-5 w-5" aria-hidden />
                    ) : (
                      <Bell className="h-5 w-5" aria-hidden />
                    )}
                    {isPushActive && (
                      <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-emerald-50">
                        <CheckCircle2 className="h-3 w-3" aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-sm font-bold ${
                        isPushActive ? 'text-emerald-900' : 'text-slate-900'
                      }`}
                    >
                      {pushCardCopy.title}
                    </span>
                    <span
                      className={`mt-0.5 block text-[11px] leading-snug ${
                        isPushActive ? 'text-status-success' : 'text-text-muted'
                      }`}
                    >
                      {pushCardCopy.subtitle}
                    </span>
                  </span>
                </button>
              </div>

              {pushMessage && (
                <div
                  role={pushMessageIsError ? 'alert' : 'status'}
                  className={`mt-3 rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
                    pushMessageIsError
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {pushMessage}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
