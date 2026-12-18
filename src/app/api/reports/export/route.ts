import { NextRequest, NextResponse } from 'next/server'

import { getCurrentUser } from '@/src/lib/auth'
import { hasPermission } from '@/src/lib/permissions'
import { resolveReportDateRange } from '@/src/modules/reports/report.date-range'
import {
  buildFullRangeSalesCsv,
  buildProductsReportCsv,
  buildShiftsReportCsv,
  parseReportExportKind,
} from '@/src/modules/reports/report.export'
import { getSalesReportData } from '@/src/modules/reports/report.queries'

function sanitizeFilenameSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || 'tienda'
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }
  if (!hasPermission(user, 'sales')) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 403 })
  }

  try {
    const { searchParams } = req.nextUrl
    const range = resolveReportDateRange({
      rango: searchParams.get('rango'),
      desde: searchParams.get('desde'),
      hasta: searchParams.get('hasta'),
    })
    const kind = parseReportExportKind(searchParams.get('tipo'))
    const storeSlug = sanitizeFilenameSegment(user.store.slug)
    const rangeSuffix =
      range.fromKey === range.toKey
        ? range.fromKey
        : `${range.fromKey}_a_${range.toKey}`

    let csv = ''
    let filename = `reporte-${kind}-${storeSlug}-${rangeSuffix}.csv`

    if (kind === 'ventas') {
      csv = await buildFullRangeSalesCsv(user.store.id, range)
      filename = `ventas-${storeSlug}-${rangeSuffix}.csv`
    } else {
      const reportData = await getSalesReportData(user.store.id, range)
      if (kind === 'productos') {
        csv = buildProductsReportCsv(reportData.topProducts)
        filename = `productos-${storeSlug}-${rangeSuffix}.csv`
      } else {
        csv = buildShiftsReportCsv(reportData.cashShifts.shifts)
        filename = `cortes-caja-${storeSlug}-${rangeSuffix}.csv`
      }
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch {
    return NextResponse.json(
      { error: 'No se pudo generar la exportación CSV.' },
      { status: 500 }
    )
  }
}
