import { prisma } from '@/src/lib/prisma'
import { parseSelectedAddonsSnapshot } from '@/src/lib/addons'
import { formatMexicoDateTime } from '@/src/modules/cash-register/cash.format'
import {
  buildSalesCsv,
  type SalesExportOrder,
} from '@/src/modules/orders/sales-export'
import type {
  CashShiftReportRow,
  ReportDateRange,
  ReportExportKind,
  TopProductRow,
} from './report.types'

function escapeCsvCell(value: string | number): string {
  const text = String(value ?? '')
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

function buildCsvFromRows(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number>>
): string {
  const lines: string[] = [headers.join(',')]
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','))
  }
  return `\uFEFF${lines.join('\n')}`
}

export function parseReportExportKind(value?: string | null): ReportExportKind {
  const normalized = value?.trim().toLowerCase()
  if (normalized === 'productos') return 'productos'
  if (normalized === 'cortes') return 'cortes'
  return 'ventas'
}

export async function getOrdersForSalesExport(
  storeId: string,
  range: ReportDateRange
): Promise<SalesExportOrder[]> {
  const orders = await prisma.order.findMany({
    where: {
      storeId,
      status: 'COMPLETED',
      OR: [
        { confirmedAt: { gte: range.from, lte: range.to } },
        { confirmedAt: null, createdAt: { gte: range.from, lte: range.to } },
      ],
    },
    orderBy: [
      { confirmedAt: { sort: 'desc', nulls: 'last' } },
      { createdAt: 'desc' },
    ],
    include: {
      items: {
        select: {
          productName: true,
          color: true,
          size: true,
          quantity: true,
          unitPrice: true,
          selectedAddons: true,
        },
      },
    },
  })

  return orders.map((order) => ({
    folio: order.folio,
    customerName: order.customerName,
    source: order.source,
    paymentMethod: order.paymentMethod,
    fulfillmentType: order.fulfillmentType,
    couponCode: order.couponCode,
    discountAmount: Number(order.discountAmount ?? 0),
    deliveryFee: Number(order.deliveryFee ?? 0),
    tableName: order.tableName,
    tipAmount: Number(order.tipAmount ?? 0),
    totalAmount: Number(order.totalAmount),
    confirmedAt: order.confirmedAt ? order.confirmedAt.toISOString() : null,
    createdAt: order.createdAt.toISOString(),
    items: order.items.map((item) => ({
      productName: item.productName,
      color: item.color,
      size: item.size,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      selectedAddons: parseSelectedAddonsSnapshot(item.selectedAddons),
    })),
  }))
}

export async function buildFullRangeSalesCsv(
  storeId: string,
  range: ReportDateRange
): Promise<string> {
  const orders = await getOrdersForSalesExport(storeId, range)
  return buildSalesCsv(orders)
}

export function buildProductsReportCsv(products: TopProductRow[]): string {
  const headers = [
    'Producto',
    'Categoria',
    'Unidades Vendidas',
    'Ingreso Bruto',
    'Participacion (%)',
    'Costo Unitario',
    'Costo Estimado',
    'Margen Bruto Estimado',
  ] as const

  const rows = products.map((product) => [
    product.productName,
    product.category,
    product.unitsSold,
    product.grossRevenue.toFixed(2),
    product.sharePercent.toFixed(1),
    product.unitCost !== null ? product.unitCost.toFixed(2) : '',
    product.estimatedCost !== null ? product.estimatedCost.toFixed(2) : '',
    product.estimatedMargin !== null ? product.estimatedMargin.toFixed(2) : '',
  ])

  return buildCsvFromRows(headers, rows)
}

export function buildShiftsReportCsv(shifts: CashShiftReportRow[]): string {
  const headers = [
    'ID Turno',
    'Estado',
    'Apertura (MX)',
    'Cierre (MX)',
    'Fondo Inicial',
    'Ventas Efectivo',
    'Ventas Transferencia',
    'Ventas Tarjeta',
    'Entradas Efectivo',
    'Salidas Efectivo',
    'Esperado en Caja',
    'Contado al Cierre',
    'Diferencia',
    'Notas',
  ] as const

  const rows = shifts.map((shift) => [
    shift.id,
    shift.status === 'OPEN' ? 'Abierto' : 'Cerrado',
    formatMexicoDateTime(shift.openedAt),
    shift.closedAt ? formatMexicoDateTime(shift.closedAt) : 'En curso',
    shift.openingAmount.toFixed(2),
    shift.cashSales.toFixed(2),
    shift.transferSales.toFixed(2),
    shift.cardSales.toFixed(2),
    shift.cashIn.toFixed(2),
    shift.cashOut.toFixed(2),
    shift.expectedCash.toFixed(2),
    shift.countedCash !== null ? shift.countedCash.toFixed(2) : '',
    shift.difference !== null ? shift.difference.toFixed(2) : '',
    shift.notes ?? '',
  ])

  return buildCsvFromRows(headers, rows)
}
