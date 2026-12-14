'use client'

import { StoreSettingsInitialData, useStoreSettings } from '@/src/hooks/useStoreSettings'
import { FormEvent } from 'react'
import { Input } from '../ui/Input'
import { BusinessTypeSelector } from './BusinessTypeSelector'
import { WholesaleRuleConfigurator } from './WholesaleRuleConfiguration'
import { CloudBannerOption, StoreBrandingCard } from './StoreBrandingCard'
import { Button } from '../ui/Button'
import { StoreQrCard } from './StoreQrCard'
import { SocialLinksCard } from './SocialLinksCard'
import { PushNotificationToggle } from './PushNotificationToggle'
import { getStoreLabels } from '@/src/lib/store-labels'
import { BusinessHoursCard } from '@/src/modules/storefront/BusinessHoursCard'
import { CouponAdminCard } from '@/src/modules/coupons/CouponAdminCard'
import type { CouponAdminItem } from '@/src/modules/coupons/coupon.types'


interface StoreSettingsFormProps {
  initialData: StoreSettingsInitialData
  cloudBanners?: CloudBannerOption[]
  initialCoupons?: CouponAdminItem[]
}


export function StoreSettingsForm({
  initialData,
  cloudBanners,
  initialCoupons = [],
}: StoreSettingsFormProps) {
  const s = useStoreSettings(initialData)

  // Etiquetas dinámicas según el giro y las etiquetas que el usuario edita aquí mismo.
  const labels = getStoreLabels({
    businessType: s.businessType,
    option1Label: s.option1Label,
    option2Label: s.option2Label,
    retailPriceLabel: s.retailPriceLabel,
    wholesalePriceLabel: s.wholesalePriceLabel,
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    s.handleSaveSettings()
  }

  return (
    <form
      onSubmit={onSubmit}
      className="grid grid-cols-1 items-start gap-6 pb-6 lg:grid-cols-12"
    >
      {/* Columna izquierda: métricas, QR y notificaciones siempre a la mano */}
      <div className="space-y-6 lg:sticky lg:top-6 lg:col-span-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
            <span className="text-xs text-gray-500">Visitas al catálogo</span>
            <p className="mt-1 text-2xl font-extrabold text-gray-900">
              {initialData.viewsCount.toLocaleString('es-MX')}
            </p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
            <span className="text-xs text-gray-500">Pedidos a WhatsApp</span>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700">
              {initialData.whatsappClicks.toLocaleString('es-MX')}
            </p>
          </div>
        </div>

        <StoreQrCard
          storeSlug={initialData.slug}
          storeName={s.name}
          primaryColor={s.primaryColor}
        />

        <PushNotificationToggle />
      </div>

      {/* Columna derecha: formulario principal de la tienda */}
      <div className="space-y-6 lg:col-span-7">
        {s.error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
          >
            {s.error}
          </div>
        )}

        {s.savedSuccess && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800"
          >
            ✓ Cambios guardados y publicados en /{initialData.slug}
          </div>
        )}

        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-4">
          <h2 className="text-sm font-bold text-gray-900">Datos del Negocio</h2>

          <Input
            label="Nombre de la tienda"
            value={s.name}
            onChange={(e) => s.setName(e.target.value)}
            required
          />

          <Input
            label="WhatsApp donde llegan los pedidos"
            type="tel"
            inputMode="numeric"
            placeholder="445 123 4567"
            helperText="A 10 dígitos (se agrega 521 automáticamente para México)."
            value={s.whatsappNumber}
            onChange={(e) => s.setWhatsappNumber(e.target.value)}
            required
          />

          <BusinessTypeSelector
            value={s.businessType}
            onChange={s.handleBusinessTypeChange}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Etiqueta opción 1"
              placeholder="Ej. Color"
              value={s.option1Label}
              onChange={(e) => s.setOption1Label(e.target.value)}
              required
            />
            <Input
              label="Etiqueta opción 2"
              placeholder="Ej. Talla"
              value={s.option2Label}
              onChange={(e) => s.setOption2Label(e.target.value)}
              required
            />

            <Input
              label="Etiqueta precio base"
              placeholder="Ej. Menudeo o Individual"
              value={s.retailPriceLabel}
              onChange={(e) => s.setRetailPriceLabel(e.target.value)}
              required
            />
            <Input
              label="Etiqueta precio volumen"
              placeholder="Ej. Mayoreo o Combo"
              value={s.wholesalePriceLabel}
              onChange={(e) => s.setWholesalePriceLabel(e.target.value)}
              required
            />
          </div>

          <Input
            label="Dirección o ubicación del local (opcional)"
            placeholder="Ej. Calle Hidalgo #120, Zona Centro"
            value={s.address}
            onChange={(e) => s.setAddress(e.target.value)}
          />

          <Input
            label="Información de envíos (opcional)"
            placeholder="Ej. Envíos a todo México por Estafeta y Paquetexpress"
            value={s.shippingInfo}
            onChange={(e) => s.setShippingInfo(e.target.value)}
          />
        </section>

        <SocialLinksCard
          instagramUrl={s.instagramUrl}
          facebookUrl={s.facebookUrl}
          tiktokUrl={s.tiktokUrl}
          onChangeInstagram={s.setInstagramUrl}
          onChangeFacebook={s.setFacebookUrl}
          onChangeTiktok={s.setTiktokUrl}
        />

        <WholesaleRuleConfigurator
          labels={labels}
          ruleType={s.wholesaleRuleType}
          minPieces={s.wholesaleMinPieces}
          minAmount={s.wholesaleMinAmount}
          onChangeRuleType={s.setWholesaleRuleType}
          onChangeMinPieces={s.setWholesaleMinPieces}
          onChangeMinAmount={s.setWholesaleMinAmount}
        />

        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              Control de existencias (Stock)
            </h2>
            <p className="mt-0.5 text-xs text-gray-500">
              Lleva conteo exacto por {labels.opt1.toLowerCase()} y{' '}
              {labels.opt2.toLowerCase()}. Se descuenta automáticamente al confirmar
              una venta y oculta opciones en 0.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={s.trackStock}
            aria-label="Control de existencias"
            onClick={() => s.setTrackStock(!s.trackStock)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${s.trackStock ? 'bg-gray-900' : 'bg-gray-200'
              }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${s.trackStock ? 'translate-x-6' : 'translate-x-1'
                }`}
            />
          </button>
        </section>

        <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-gray-900">
              Notas del cliente en el carrito
            </h2>
            <p className="mt-0.5 text-xs text-gray-500">
              Permite que el cliente agregue instrucciones antes de enviar su pedido
              por WhatsApp (ej. hora de recolección, tipo de leche o dedicatoria).
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={s.enableOrderNotes}
            aria-label="Notas del cliente en el carrito"
            onClick={() => s.setEnableOrderNotes(!s.enableOrderNotes)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${s.enableOrderNotes ? 'bg-gray-900' : 'bg-gray-200'
              }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${s.enableOrderNotes ? 'translate-x-6' : 'translate-x-1'
                }`}
            />
          </button>
        </section>

        <BusinessHoursCard
          enabled={s.businessHoursEnabled}
          onToggleEnabled={() =>
            s.setBusinessHoursEnabled(!s.businessHoursEnabled)
          }
          hours={s.businessHours}
          onChangeDay={s.updateBusinessHoursDay}
          onCopyMondayToAll={s.copyMondayToAllDays}
          acceptOrdersWhenClosed={s.acceptOrdersWhenClosed}
          onToggleAcceptOrdersWhenClosed={() =>
            s.setAcceptOrdersWhenClosed(!s.acceptOrdersWhenClosed)
          }
        />

        <StoreBrandingCard
          storeName={s.name}
          primaryColor={s.primaryColor}
          logoUrl={s.logoUrl}
          isUploadingLogo={s.isUploadingLogo}
          headerBanner={s.headerBanner}
          cloudBanners={cloudBanners}
          onChangeBanner={s.setHeaderBanner}
          onChangeColor={s.setPrimaryColor}
          onUploadLogo={s.handleLogoUpload}
          onRemoveLogo={() => s.setLogoUrl(null)}
        />

        <CouponAdminCard
          coupons={initialCoupons}
          storeName={s.name}
          storeSlug={initialData.slug}
        />

        <Button type="submit" fullWidth size="lg" isLoading={s.isPending}>
          Guardar configuración
        </Button>
      </div>
    </form>
  )
}