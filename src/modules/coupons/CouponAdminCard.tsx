'use client'

import { MEXICO_TIME_ZONE } from '@/src/lib/date-mx'
import { Button } from '@/src/components/ui/Button'
import { useCouponAdmin } from '@/src/hooks/useCouponAdmin'
import type { CouponAdminItem } from './coupon.types'

interface CouponAdminCardProps {
  coupons: CouponAdminItem[]
  storeName: string
  storeSlug: string
}

function formatCouponValue(coupon: CouponAdminItem): string {
  return coupon.discountType === 'PERCENT'
    ? `${coupon.value}%`
    : `$${coupon.value.toLocaleString('es-MX')}`
}

function formatExpiration(value: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: MEXICO_TIME_ZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

export function CouponAdminCard({
  coupons,
  storeName,
  storeSlug,
}: CouponAdminCardProps) {
  const c = useCouponAdmin({ storeName, storeSlug })

  return (
    <>
      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-gray-900">
          Cupones Promocionales
        </h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Crea códigos de descuento para tus clientes en el catálogo público.
        </p>
      </div>

      <div
        className="mt-4 flex flex-col gap-3"
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            (event.target as HTMLElement | null)?.tagName === 'INPUT'
          ) {
            event.preventDefault()
            void c.submitCreate()
          }
        }}
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
              Código
            </label>
            <input
              type="text"
              value={c.code}
              onChange={(event) => c.setCode(event.target.value.toUpperCase())}
              placeholder="Ej. BIENVENIDA10"
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-semibold uppercase text-gray-900 placeholder:font-normal placeholder:normal-case"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
              Tipo
            </label>
            <select
              value={c.discountType}
              onChange={(event) =>
                c.setDiscountType(
                  event.target.value as 'PERCENT' | 'FIXED'
                )
              }
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-2 text-xs font-semibold text-gray-900"
            >
              <option value="PERCENT">Porcentaje (%)</option>
              <option value="FIXED">Monto fijo ($)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
              Valor
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={c.value}
              onChange={(event) => c.setValue(event.target.value)}
              placeholder={c.discountType === 'PERCENT' ? '10' : '50'}
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
              Compra mínima
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={c.minOrderAmount}
              onChange={(event) => c.setMinOrderAmount(event.target.value)}
              placeholder="Opcional"
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
              Límite de usos
            </label>
            <input
              type="number"
              min={1}
              step="1"
              value={c.maxUses}
              onChange={(event) => c.setMaxUses(event.target.value)}
              placeholder="Opcional"
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-2.5 text-xs text-gray-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-gray-600">
              Vence
            </label>
            <input
              type="date"
              value={c.expiresAt}
              onChange={(event) => c.setExpiresAt(event.target.value)}
              className="h-9 w-full rounded-lg border border-gray-300 bg-white px-2 text-xs text-gray-900"
            />
          </div>
        </div>

        {c.error && (
          <p className="rounded-lg bg-red-50 px-2.5 py-2 text-[11px] font-semibold text-red-600">
            {c.error}
          </p>
        )}

        {c.success && (
          <p className="rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] font-semibold text-emerald-700">
            ✓ {c.success}
          </p>
        )}

        <Button
          type="button"
          size="sm"
          isLoading={c.isSubmitting}
          onClick={() => void c.submitCreate()}
        >
          Crear cupón
        </Button>
      </div>

      <div className="mt-4 border-t border-gray-100 pt-4">
        <h3 className="text-xs font-bold text-gray-900">
          Cupones existentes ({coupons.length})
        </h3>

        {coupons.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-gray-200 p-3 text-center text-[11px] text-gray-500">
            Aún no has creado cupones.
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {coupons.map((coupon) => {
              const isBusy = c.busyCouponId === coupon.id
              return (
                <div
                  key={coupon.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                    coupon.active
                      ? 'border-gray-200 bg-gray-50'
                      : 'border-gray-200 bg-white opacity-70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-gray-900 px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-white">
                        {coupon.code}
                      </span>
                      <span className="text-xs font-bold text-gray-900">
                        {formatCouponValue(coupon)}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          coupon.active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-gray-200 text-gray-600'
                        }`}
                      >
                        {coupon.active ? 'Activo' : 'Pausado'}
                      </span>
                    </div>
                    <p className="mt-1 text-[10px] text-gray-500">
                      {coupon.minOrderAmount != null &&
                        `Mín. $${coupon.minOrderAmount.toLocaleString('es-MX')} · `}
                      {coupon.usedCount}
                      {coupon.maxUses != null
                        ? `/${coupon.maxUses}`
                        : ''}{' '}
                      {coupon.usedCount === 1 ? 'uso' : 'usos'}
                      {coupon.expiresAt
                        ? ` · Vence ${formatExpiration(coupon.expiresAt)}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void c.openFlyerPreview(coupon)}
                      className="rounded-lg border border-indigo-100 bg-indigo-50 px-2.5 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                    >
                      Flyer
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void c.toggleCoupon(coupon.id)}
                      className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
                    >
                      {coupon.active ? 'Pausar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void c.removeCoupon(coupon.id)}
                      className="rounded-lg border border-red-100 bg-red-50 px-2.5 py-1 text-[10px] font-bold text-red-600 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
      </section>

      {c.flyerCoupon && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Flyer del cupón ${c.flyerCoupon.code}`}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div className="flex max-h-[92dvh] w-full max-w-sm flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-gray-900">
                  Flyer del cupón · {c.flyerCoupon.code}
                </h3>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Listo para compartir en estados de WhatsApp e Instagram.
                </p>
              </div>
              <button
                type="button"
                onClick={c.closeFlyerPreview}
                aria-label="Cerrar vista previa"
                className="rounded-lg px-2 py-1 text-xs font-bold text-gray-500 hover:bg-gray-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="my-3 flex flex-1 flex-col overflow-y-auto">
              <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-gray-200 bg-gray-100 p-3">
                {c.isGeneratingFlyer ? (
                  <div className="flex flex-col items-center gap-2 py-10 text-xs text-gray-500">
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-gray-400 border-t-transparent" />
                    Generando flyer...
                  </div>
                ) : c.flyerError ? (
                  <p className="px-4 py-8 text-center text-xs font-medium text-red-600">
                    {c.flyerError}
                  </p>
                ) : c.flyerPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={c.flyerPreviewUrl}
                    alt={`Flyer promocional del cupón ${c.flyerCoupon.code}`}
                    className="max-h-[58dvh] w-auto rounded-xl object-contain shadow-md"
                  />
                ) : null}
              </div>
              <p className="mt-2 text-center text-[10px] text-gray-400">
                Formato historia 9:16 · 1080 × 1920 px
              </p>
            </div>

            <div className="flex gap-2 border-t border-gray-100 pt-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={!c.flyerBlob || c.isGeneratingFlyer}
                onClick={c.downloadCouponFlyer}
              >
                Descargar PNG
              </Button>
              <Button
                type="button"
                className="flex-1"
                isLoading={c.isSharingFlyer}
                disabled={!c.flyerBlob || c.isGeneratingFlyer}
                onClick={() => void c.shareCouponFlyer()}
              >
                Compartir
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
