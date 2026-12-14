import { ReactNode, Suspense } from 'react'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { evaluateTrialState } from '@/src/modules/subsbriptions/subscription'
import { logoutAction } from '../actions/auth.actions'
import { MobileNav } from '@/src/components/shared/MobileNav'
import { TrialBanner } from '@/src/components/shared/TrialBanner'
import { DashboardMain } from '@/src/components/shared/DashboardMain'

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
  const ordersBadgeCount = await prisma.order.count({
    where: {
      storeId: user.store.id,
      status: { in: ['PENDING', 'PREPARING'] },
    },
  })
  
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

  return (
    <div className="min-h-dvh bg-gray-50 pb-24">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-4">
          <h1 className="truncate text-base font-bold text-gray-900">
            {user.store.name}
          </h1>
          <div className="flex items-center gap-3">
            <Link
              href={`/${user.store.slug}`}
              target="_blank"
              className="rounded-lg bg-gray-100 px-2.5 py-1.5 text-xs font-semibold text-gray-800 hover:bg-gray-200"
            >
              Ver catálogo ↗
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

      {access.status === 'TRIAL' && (
        <div className="mx-auto max-w-lg px-4 pt-3">
          <TrialBanner
            daysRemaining={access.daysRemaining}
            storeName={user.store.name}
          />
        </div>
      )}

      <DashboardMain>{children}</DashboardMain>
      <MobileNav storeSlug={user.store.slug} ordersBadgeCount={ordersBadgeCount} />
    </div>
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