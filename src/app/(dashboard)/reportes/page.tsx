import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import {
  firstSearchParam,
  type SearchParamValue,
} from '@/src/lib/pagination'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { resolveReportDateRange } from '@/src/modules/reports/report.date-range'
import { getSalesReportData } from '@/src/modules/reports/report.queries'
import { ReportsView } from '@/src/modules/reports/ReportsView'

// Depende de la sesión, las ventas y los turnos en tiempo real.
export const instant = false

interface ReportesPageProps {
  searchParams: Promise<{
    rango?: SearchParamValue
    desde?: SearchParamValue
    hasta?: SearchParamValue
  }>
}

export default async function ReportesPage({
  searchParams,
}: ReportesPageProps) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'sales')

  const params = await searchParams
  const range = resolveReportDateRange({
    rango: firstSearchParam(params.rango),
    desde: firstSearchParam(params.desde),
    hasta: firstSearchParam(params.hasta),
  })

  const reportData = await getSalesReportData(user.store.id, range)

  return <ReportsView data={reportData} />
}
