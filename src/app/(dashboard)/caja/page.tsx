import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { getCashRegisterState } from '@/src/modules/cash-register/cash.queries'
import { CashRegisterView } from '@/src/modules/cash-register/CashRegisterView'
import { getFinancialSummary } from '@/src/modules/finance/finance.queries'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { prisma } from '@/src/lib/prisma'
import { mapStoreToTicketSettings } from '@/src/modules/tickets/ticket.mappers'
import {
  getMexicoDateKey,
  tryParseMexicoDateKey,
} from '@/src/lib/date-mx'
import {
  firstSearchParam,
  type SearchParamValue,
} from '@/src/lib/pagination'

// Depende de la sesión, del turno abierto y de las ventas en tiempo real.
export const instant = false

interface CajaPageProps {
  // En Next.js 15+ `searchParams` llega como Promise.
  searchParams: Promise<{
    date?: SearchParamValue
  }>
}

export default async function CajaPage({ searchParams }: CajaPageProps) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'cash')

  const params = await searchParams
  const requestedDate = firstSearchParam(params.date)
  // ?date=YYYY-MM-DD se interpreta como un día completo en hora de México.
  // Sin fecha (o con una fecha inválida) se muestran los últimos 3 cortes.
  const selectedDay = tryParseMexicoDateKey(requestedDate)

  const [{ activeShift, closedShifts, closedShiftsTotal }, financialSummary, store] =
    await Promise.all([
      getCashRegisterState(user.store.id, {
        closedShiftsDate: selectedDay
          ? { start: selectedDay.start, end: selectedDay.end }
          : null,
      }),
      getFinancialSummary(user.store.id),
      prisma.store.findUniqueOrThrow({
        where: { id: user.store.id },
        select: {
          name: true,
          primaryColor: true,
          businessType: true,
          whatsappNumber: true,
          logoUrl: true,
          address: true,
          option1Label: true,
          option2Label: true,
          retailPriceLabel: true,
          wholesalePriceLabel: true,
          ticketPaperWidth: true,
          ticketFooterMessage: true,
          showLogoOnTicket: true,
        },
      }),
    ])

  return (
    <CashRegisterView
      activeShift={activeShift}
      closedShifts={closedShifts}
      closedShiftsTotal={closedShiftsTotal}
      selectedDate={selectedDay?.dateKey ?? null}
      todayDateKey={getMexicoDateKey()}
      financialSummary={financialSummary}
      ticketSettings={mapStoreToTicketSettings(store)}
    />
  )
}
