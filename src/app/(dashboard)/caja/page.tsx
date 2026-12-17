import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { getCashRegisterState } from '@/src/modules/cash-register/cash.queries'
import { CashRegisterView } from '@/src/modules/cash-register/CashRegisterView'
import { getFinancialSummary } from '@/src/modules/finance/finance.queries'
import { guardStorePage } from '@/src/modules/auth/store-permissions'

// Depende de la sesión, del turno abierto y de las ventas en tiempo real.
export const instant = false

export default async function CajaPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'cash')

  const [{ activeShift, closedShifts }, financialSummary] = await Promise.all([
    getCashRegisterState(user.store.id),
    getFinancialSummary(user.store.id),
  ])

  return (
    <CashRegisterView
      activeShift={activeShift}
      closedShifts={closedShifts}
      financialSummary={financialSummary}
    />
  )
}
