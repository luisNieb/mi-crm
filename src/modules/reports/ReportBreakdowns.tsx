import { formatMoney } from '@/src/modules/cash-register/cash.format'
import { ReportInfoTooltip } from './ReportInfoTooltip'
import type {
  ChannelBreakdownItem,
  FulfillmentBreakdownItem,
  PaymentMethodBreakdownItem,
  TopCategoryRow,
  TopProductRow,
} from './report.types'

interface ReportBreakdownsProps {
  byPaymentMethod: PaymentMethodBreakdownItem[]
  byChannel: ChannelBreakdownItem[]
  byFulfillment: FulfillmentBreakdownItem[]
  topProducts: TopProductRow[]
  topCategories: TopCategoryRow[]
}

function ProgressRow({
  label,
  ordersCount,
  revenue,
  sharePercent,
  barColor,
}: {
  label: string
  ordersCount: number
  revenue: number
  sharePercent: number
  barColor: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-semibold text-gray-800">{label}</span>
        <span className="shrink-0 font-bold text-gray-900">
          {formatMoney(revenue)}{' '}
          <span className="text-[10px] font-medium text-gray-500">
            ({ordersCount} · {sharePercent.toFixed(1)}%)
          </span>
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
        <div
          className={`h-full rounded-full ${barColor}`}
          style={{ width: `${Math.min(100, Math.max(0, sharePercent))}%` }}
        />
      </div>
    </div>
  )
}

export function ReportBreakdowns({
  byPaymentMethod,
  byChannel,
  byFulfillment,
  topProducts,
  topCategories,
}: ReportBreakdownsProps) {
  const top15Products = topProducts.slice(0, 15)
  const hasAnyCost = top15Products.some((p) => p.estimatedMargin !== null)

  return (
    <section className="flex flex-col gap-4">
      {/* Métodos de pago, canales y entrega */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <h3 className="text-sm font-extrabold text-gray-900">
            Métodos de pago
          </h3>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Distribución de ingresos cerrados.
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {byPaymentMethod.map((item) => (
              <ProgressRow
                key={item.method}
                label={item.label}
                ordersCount={item.ordersCount}
                revenue={item.revenue}
                sharePercent={item.sharePercent}
                barColor={
                  item.method === 'CASH'
                    ? 'bg-emerald-500'
                    : item.method === 'TRANSFER'
                      ? 'bg-sky-500'
                      : 'bg-indigo-500'
                }
              />
            ))}
          </div>
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <h3 className="text-sm font-extrabold text-gray-900">
            Canales de venta
          </h3>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Mostrador POS, mesas y catálogo público.
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {byChannel.map((item) => (
              <ProgressRow
                key={item.channel}
                label={item.label}
                ordersCount={item.ordersCount}
                revenue={item.revenue}
                sharePercent={item.sharePercent}
                barColor={
                  item.channel === 'POS'
                    ? 'bg-slate-800'
                    : item.channel === 'TABLES'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }
              />
            ))}
          </div>
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <h3 className="text-sm font-extrabold text-gray-900">
            Tipo de entrega
          </h3>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Consumo local / retiro vs envío a domicilio.
          </p>
          <div className="mt-3 flex flex-col gap-3">
            {byFulfillment.map((item) => (
              <ProgressRow
                key={item.type}
                label={item.label}
                ordersCount={item.ordersCount}
                revenue={item.revenue}
                sharePercent={item.sharePercent}
                barColor={
                  item.type === 'PICKUP' ? 'bg-teal-500' : 'bg-violet-500'
                }
              />
            ))}
          </div>
        </article>
      </div>

      {/* Top productos + Categorías */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs xl:col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-extrabold text-gray-900">
                  Productos más vendidos
                </h3>
                <ReportInfoTooltip
                  label="Productos más vendidos"
                  text="El precio unitario de cada partida ya incluye los extras seleccionados. El margen estimado solo aparece si el producto tiene un costo unitario configurado."
                />
              </div>
              <p className="text-[11px] text-gray-500">
                Ingreso bruto por artículo (incluye extras; antes de descuentos globales).
              </p>
            </div>
            <span className="text-[11px] font-semibold text-gray-500">
              Top {Math.min(15, topProducts.length)} de {topProducts.length}
            </span>
          </div>

          {top15Products.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-3 py-6 text-center text-xs text-gray-500">
              Aún no hay productos vendidos en este periodo.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                    <th className="py-2 pr-3">Producto</th>
                    <th className="py-2 pr-3">Categoría</th>
                    <th className="py-2 pr-3 text-right">Uds.</th>
                    <th className="py-2 pr-3 text-right">Ingreso</th>
                    {hasAnyCost && (
                      <th className="py-2 pr-3 text-right">Margen est.</th>
                    )}
                    <th className="py-2 text-right">Part.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {top15Products.map((product) => (
                    <tr
                      key={`${product.productId ?? 'name'}-${product.productName}`}
                      className="hover:bg-gray-50/80"
                    >
                      <td className="py-2.5 pr-3 font-bold text-gray-900">
                        {product.productName}
                      </td>
                      <td className="py-2.5 pr-3 text-gray-500">
                        {product.category}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-gray-700">
                        {product.unitsSold.toLocaleString('es-MX')}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-extrabold text-gray-900">
                        {formatMoney(product.grossRevenue)}
                      </td>
                      {hasAnyCost && (
                        <td className="py-2.5 pr-3 text-right font-semibold text-emerald-700">
                          {product.estimatedMargin !== null
                            ? formatMoney(product.estimatedMargin)
                            : '—'}
                        </td>
                      )}
                      <td className="py-2.5 text-right text-gray-500">
                        {product.sharePercent.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <h3 className="text-sm font-extrabold text-gray-900">
            Ventas por categoría
          </h3>
          <p className="mt-0.5 text-[11px] text-gray-500">
            Participación en ingresos brutos por línea.
          </p>

          {topCategories.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-gray-200 bg-gray-50 px-3 py-6 text-center text-xs text-gray-500">
              Sin categorías registradas en este periodo.
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-3">
              {topCategories.slice(0, 10).map((cat) => (
                <ProgressRow
                  key={cat.category}
                  label={`${cat.category} (${cat.unitsSold} uds)`}
                  ordersCount={cat.productsCount}
                  revenue={cat.grossRevenue}
                  sharePercent={cat.sharePercent}
                  barColor="bg-emerald-600"
                />
              ))}
            </div>
          )}
        </article>
      </div>
    </section>
  )
}
