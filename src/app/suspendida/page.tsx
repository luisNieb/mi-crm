import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/src/lib/auth'
import { evaluateTrialState } from '@/src/modules/subsbriptions/subscription'
import { TRIAL_DAYS } from '@/src/modules/subsbriptions/plans'
import { logoutAction } from '../actions/auth.actions'

// Depende de la sesión actual: se renderiza por request
export const instant = false

export default async function SuspendedPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  const access = evaluateTrialState(
    user.store.status,
    user.store.trialEndsAt,
    user.store.createdAt
  )

  // Si la tienda sigue operando, esta pantalla no tiene sentido
  if (access.status !== 'SUSPENDED') {
    redirect('/inventario')
  }

  const trialEnded = access.isTrialExpired || user.store.status === 'TRIAL'

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-2xs">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-2xl">
          ⏸️
        </div>

        <h1 className="mt-4 text-lg font-extrabold text-gray-900">
          El catálogo de {user.store.name} está en pausa
        </h1>

        <p className="mt-2 text-sm text-gray-600">
          {trialEnded
            ? `Tu prueba gratuita de ${TRIAL_DAYS} días ha finalizado. Tus productos y tu catálogo siguen guardados; solo dejaron de ser visibles para tus clientes.`
            : 'Tu suscripción está suspendida. Tus productos y tu catálogo siguen guardados; solo dejaron de ser visibles para tus clientes.'}
        </p>

        <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
          Para reactivar tu cuenta y volver a publicar tu catálogo, contacta a
          soporte y activa tu plan.
        </p>

        <div className="mt-6 flex flex-col gap-2">
          <Link
            href={`/${user.store.slug}`}
            className="rounded-xl border border-gray-200 px-4 py-2.5 text-center text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Ver mi catálogo (pausado)
          </Link>

          {user.role === 'SUPERADMIN' && (
            <Link
              href="/admin"
              className="rounded-xl border border-gray-200 px-4 py-2.5 text-center text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              Ir al panel maestro
            </Link>
          )}

          <form action={logoutAction}>
            <button
              type="submit"
              className="w-full rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-gray-800 cursor-pointer"
            >
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
