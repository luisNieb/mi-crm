import Link from 'next/link'
import { redirect } from 'next/navigation'
import { CalendarDays, Settings } from 'lucide-react'

import { getCurrentUser } from '@/src/lib/auth'
import {
  canManageSettings,
  guardStorePageAny,
} from '@/src/modules/auth/store-permissions'
import { ReservationsDashboardClient } from '@/src/modules/events/components/ReservationsDashboardClient'
import {
  getEventSettings,
  listEventReservations,
  listEventSpaces,
  listEventTables,
} from '@/src/modules/events/event.service'

export const instant = false

export default async function ReservacionesPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  guardStorePageAny(user, ['orders', 'tables', 'settings'])

  const [settings, spaces, tables, reservations] = await Promise.all([
    getEventSettings(user.store.id),
    listEventSpaces(user.store.id),
    listEventTables(user.store.id, { activeOnly: true }),
    listEventReservations(user.store.id),
  ])

  if (!settings.eventsEnabled) {
    const canConfigure = canManageSettings(user)
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center rounded-2xl border border-border bg-surface-elevated px-6 py-12 text-center shadow-2xs">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-subtle text-text-muted">
          <CalendarDays className="h-6 w-6" aria-hidden />
        </div>
        <h1 className="mt-3 text-lg font-extrabold text-text-primary">
          Reservaciones de eventos desactivadas
        </h1>
        <p className="mt-1 max-w-md text-xs text-text-muted sm:text-sm">
          Activa el módulo de reservaciones de eventos en la configuración de tu
          tienda para recibir solicitudes y gestionar tu agenda.
        </p>
        {canConfigure && (
          <Link
            href="/configuracion"
            className="mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 text-sm font-semibold text-brand-primary-fg transition-colors hover:bg-brand-primary-hover"
          >
            <Settings className="h-4 w-4" aria-hidden />
            Ir a Configuración
          </Link>
        )}
      </div>
    )
  }

  return (
    <ReservationsDashboardClient
      storeName={user.store.name}
      initialSettings={settings}
      initialSpaces={spaces}
      initialTables={tables}
      initialReservations={reservations}
    />
  )
}
