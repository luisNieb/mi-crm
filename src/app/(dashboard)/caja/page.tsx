import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { hasPermission } from '@/src/lib/permissions'
import { prisma } from '@/src/lib/prisma'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { getActiveCashShift } from '@/src/modules/cash-register/cash.queries'
import { CashRegisterView } from '@/src/modules/cash-register/CashRegisterView'
import { getFinancialSummary } from '@/src/modules/finance/finance.queries'
import { mapStoreToTicketSettings } from '@/src/modules/tickets/ticket.mappers'

// Depende de la sesión, del turno abierto y de las ventas en tiempo real.
export const instant = false

export default async function CajaPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'cash')

  const [activeShift, financialSummary, store] = await Promise.all([
    getActiveCashShift(user.store.id),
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
      canViewReports={hasPermission(user, 'sales')}
      financialSummary={financialSummary}
      ticketSettings={mapStoreToTicketSettings(store)}
    />
  )
}
