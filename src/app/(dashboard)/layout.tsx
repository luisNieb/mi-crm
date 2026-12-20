import { ReactNode, Suspense } from 'react'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { evaluateTrialState } from '@/src/modules/subsbriptions/subscription'
import { logoutAction } from '../actions/auth.actions'
import { MobileNav } from '@/src/components/shared/MobileNav'
import { DesktopNav } from '@/src/components/shared/DesktopNav'
import { TrialBanner } from '@/src/components/shared/TrialBanner'
import { DashboardMain } from '@/src/components/shared/DashboardMain'
import { getActiveOrdersCount } from '@/src/modules/orders/order.active-count'
import { OrderNotificationsProvider } from '@/src/modules/orders/OrderNotificationsProvider'
import { OrderSoundToggle } from '@/src/modules/orders/OrderSoundToggle'

// El panel depende de la sesión y del estado de suscripción de la tienda
export const instant = false


async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  const access = evaluateTrialState(
    user.store.status,
    user.store.trialEndsAt,
    user.store.createdAt
  )

  // Pedidos que requieren acción del negocio: por confirmar o por preparar.
  const { pendingCount, preparingCount, latestOrderId } =
    await getActiveOrdersCount(user.store.id)
  
  // Si la prueba venció, sincronizamos el estado en BD y bloqueamos el panel
  if (user.store.status === 'TRIAL' && access.isTrialExpired) {
    await prisma.store.update({
      where: { id: user.store.id },
      data: { status: 'SUSPENDED' },
    })
  }

  if (access.status === 'SUSPENDED') {
    redirect('/suspendida')
  }

  const storeRole = user.storeRole ?? 'STAFF'

  return (
    <OrderNotificationsProvider
      initialPendingCount={pendingCount}
      initialPreparingCount={preparingCount}
      initialLatestOrderId={latestOrderId}
    >
      <div className="min-h-screen bg-gray-50 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:flex lg:pb-0">
        <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-gray-200 lg:bg-white">
          <DesktopNav
            storeName={user.store.name}
            storeSlug={user.store.slug}
            storeRole={storeRole}
            permissions={user.permissions}
            userRole={user.role}
            hasTables={user.store.hasTables}
            loyaltyEnabled={user.store.loyaltyEnabled}
            eventsEnabled={user.store.eventsEnabled}
          />
        </aside>

        <div className="flex min-h-screen w-full min-w-0 flex-col lg:pl-64">
          <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-md lg:hidden">
            <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-4 sm:px-6">
              <h1 className="min-w-0 flex-1 truncate text-base font-bold text-gray-900">
                {user.store.name}
              </h1>
              <div className="flex shrink-0 items-center gap-2">
                <OrderSoundToggle />
                <Link
                  href={`/${user.store.slug}`}
                  target="_blank"
                  className="rounded-lg bg-gray-100 px-2.5 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-200"
                >
                  Catálogo ↗
                </Link>
                <form action={logoutAction}>
                  <button
                    type="submit"
                    className="text-xs font-medium text-gray-500 hover:text-red-600 cursor-pointer"
                  >
                    Salir
                  </button>
                </form>
              </div>
            </div>
          </header>

          <DashboardMain>
            {access.status === 'TRIAL' && (
              <div className="mb-4">
                <TrialBanner
                  daysRemaining={access.daysRemaining}
                  storeName={user.store.name}
                />
              </div>
            )}
            {children}
          </DashboardMain>

          <MobileNav
            storeRole={storeRole}
            storeSlug={user.store.slug}
            permissions={user.permissions}
            userRole={user.role}
            hasTables={user.store.hasTables}
            loyaltyEnabled={user.store.loyaltyEnabled}
            eventsEnabled={user.store.eventsEnabled}
          />
        </div>
      </div>
    </OrderNotificationsProvider>
  )
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-gray-50 text-sm text-gray-500">
          Cargando panel...
        </div>
      }
    >
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  )
}
