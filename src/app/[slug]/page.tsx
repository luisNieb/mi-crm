import { notFound } from 'next/navigation'
import { Metadata } from 'next'
import { prisma } from '@/src/lib/prisma'
import { trackStoreEventAction } from '../actions/store.actions'
import type { PublicProduct } from '@/src/modules/catalog/product.types'
import { normalizeCardVariant } from '@/src/modules/catalog/card-variants'
import { getCatalogBackgroundStyle } from '@/src/modules/catalog/background-patterns'
import {
  getCatalogThemeStyle,
  normalizeBrandColor,
  normalizeMobileColumns,
  normalizeSurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import { PublicCatalogClient } from '@/src/components/shared/PublicCatalogClient'
import { getHeaderPreset } from '@/src/lib/header-presets'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { resolvePriceLabels } from '@/src/lib/store-labels'
import { evaluateTrialState } from '@/src/modules/subsbriptions/subscription'
import { evaluateStoreSchedule } from '@/src/modules/storefront/business-hours'
import { CustomerLoyaltyModal } from '@/src/modules/loyalty/CustomerLoyaltyModal'



interface CatalogPageProps {
  params: Promise<{ slug: string }>
}

// El catálogo depende de datos por tienda (no hay shell estático útil),
// así que permitimos que la ruta se renderice de forma bloqueante.
export const instant = false

export async function generateMetadata({
  params,
}: CatalogPageProps): Promise<Metadata> {
  const { slug } = await params
  const store = await prisma.store.findUnique({
    where: { slug },
    select: {
      name: true,
      shippingInfo: true,
      address: true,
      businessType: true,
      retailPriceLabel: true,
      wholesalePriceLabel: true,
    },
  })

  if (!store) {
    return { title: 'Catálogo no encontrado' }
  }

  const { retailPriceLabel, wholesalePriceLabel } = resolvePriceLabels(store)

  return {
    title: `${store.name} | Catálogo Digital`,
    description:
      store.shippingInfo ||
      store.address ||
      `Consulta precios de ${retailPriceLabel.toLowerCase()} y ${wholesalePriceLabel.toLowerCase()} de ${store.name} y haz tu pedido por WhatsApp.`,
  }
}

export default async function PublicCatalogPage({ params }: CatalogPageProps) {
  const { slug } = await params

  const store = await prisma.store.findUnique({
    where: { slug },
    include: {
      products: {
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  })

  if (!store) {
    notFound()
  }

  const access = evaluateTrialState(
    store.status,
    store.trialEndsAt,
    store.createdAt
  )

  // Si la prueba gratuita venció, sincronizamos el estado y pausamos el catálogo público
  if (store.status === 'TRIAL' && access.isTrialExpired) {
    await prisma.store.update({
      where: { id: store.id },
      data: { status: 'SUSPENDED' },
    })
  }

  if (store.status === 'SUSPENDED' || access.status === 'SUSPENDED') {
    notFound()
  }

  // Resolver si el banner es una plantilla dinámica subida por SuperAdmin a Cloudinary
  let customCloudBannerUrl: string | null = null
  if (store.headerBanner?.startsWith('cloud:')) {
    const bannerId = store.headerBanner.replace('cloud:', '')
    const template = await prisma.bannerTemplate.findUnique({
      where: { id: bannerId },
      select: { imageUrl: true, isActive: true },
    })
    if (template?.isActive) {
      customCloudBannerUrl = template.imageUrl
    }
  }

  const bannerPreset = getHeaderPreset(store.headerBanner)
  const finalBannerImage = customCloudBannerUrl || bannerPreset.imageUrl
  const finalOverlayClass = customCloudBannerUrl
    ? 'bg-gradient-to-t from-black/80 via-black/55 to-black/45'
    : bannerPreset.overlayClass

  void trackStoreEventAction(store.id, 'VIEW')

  const serializedProducts: PublicProduct[] = store.products.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    category: p.category,
    retailPrice: Number(p.retailPrice),
    wholesalePrice: Number(p.wholesalePrice),
    processedImage: p.processedImage,
    originalImage: p.originalImage,
    trackStock: p.trackStock,
    variants: normalizeStoredVariants(p.variants),
  }))

  // Etiquetas con respaldo en el preset del giro: corrige tiendas FOOD que
  // aún conservan "Menudeo" / "Mayoreo" de la migración inicial.
  const priceLabels = resolvePriceLabels(store)
  const schedule = evaluateStoreSchedule(
    store.businessHours,
    store.acceptOrdersWhenClosed
  )

  const wholesaleBannerText =
    store.wholesaleRuleType === 'MIN_PIECES'
      ? `${priceLabels.wholesalePriceLabel} desde ${store.wholesaleMinPieces} ${
          store.businessType === 'FOOD' ? 'productos' : 'piezas'
        }`
      : store.wholesaleRuleType === 'PER_MODEL'
        ? `${priceLabels.wholesalePriceLabel} llevando ${store.wholesaleMinPieces}+ del mismo modelo`
        : `${priceLabels.wholesalePriceLabel} en compras desde $${Number(
            store.wholesaleMinAmount ?? 0
          ).toLocaleString('es-MX')} MXN`

  const surfaceTheme = normalizeSurfaceTheme(store.surfaceTheme)
  const brandColor = normalizeBrandColor(store.brandColor)
  const mobileColumns = normalizeMobileColumns(store.mobileColumns)
  const catalogBackgroundStyle = getCatalogBackgroundStyle(
    store.bgPattern,
    store.bgPatternColor,
    store.bgPatternIntensity,
    surfaceTheme
  )
  const catalogThemeStyle = getCatalogThemeStyle(brandColor, surfaceTheme)
  const announcementText = store.announcementText?.trim()

  return (
    <div
      className="min-h-screen"
      style={{ ...catalogBackgroundStyle, ...catalogThemeStyle }}
    >
      {announcementText && (
        <div
          style={{
            backgroundColor: 'var(--brand-primary)',
            color: 'var(--brand-primary-fg)',
          }}
          className="px-4 py-2 text-center text-xs font-bold tracking-wide sm:text-sm"
        >
          {announcementText}
        </div>
      )}
      <header
        style={{ backgroundColor: store.primaryColor }}
        className="relative overflow-hidden text-white shadow-xs"
      >
        {/* Capa 1: Patrón CSS (estático o animado) cuando no hay foto */}
        {!finalBannerImage && (
          <div
            style={bannerPreset.patternStyle}
            className={`pointer-events-none absolute inset-0 ${
              bannerPreset.patternClass || ''
            }`}
          />
        )}

        {/* Capa 2: Fotografía de portada (Cloudinary dinámico o preset local) */}
        {finalBannerImage && (
          <img
            src={finalBannerImage}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        )}

        {/* Capa 3: Degradado de contraste para asegurar legibilidad del texto */}
        <div
          className={`pointer-events-none absolute inset-0 ${finalOverlayClass}`}
        />

        {/* Contenido de la tienda */}
        <div className="relative z-10 mx-auto max-w-2xl px-4 py-6">
          <div className="flex items-center gap-3.5">
            {store.logoUrl ? (
              <img
                src={store.logoUrl}
                alt={store.name}
                className="h-14 w-14 rounded-2xl border-2 border-white/30 object-cover bg-white"
              />
            ) : (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 text-xl font-extrabold uppercase">
                {store.name.slice(0, 2)}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-extrabold tracking-tight">
                {store.name}
              </h1>
              {store.address && (
                <p className="mt-0.5 truncate text-xs text-white/85">
                  📍 {store.address}
                </p>
              )}
              {schedule.hasSchedule && schedule.statusLabel && (
                <span
                  className={`mt-1.5 inline-flex max-w-full items-center gap-1 truncate rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    schedule.isOpen
                      ? 'bg-emerald-400 text-emerald-950'
                      : 'bg-amber-300 text-amber-950'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      schedule.isOpen ? 'bg-emerald-800' : 'bg-amber-800'
                    }`}
                  />
                  {schedule.statusLabel}
                </span>
              )}
            </div>

            {store.loyaltyEnabled && (
              <CustomerLoyaltyModal
                storeSlug={store.slug}
                storeName={store.name}
                primaryColor={store.primaryColor}
                loyaltyType={
                  store.loyaltyType === 'POINTS' ? 'POINTS' : 'STAMPS'
                }
                loyaltyTarget={store.loyaltyTarget}
                rewardDescription={store.loyaltyRewardDescription}
                rewardDiscount={store.loyaltyRewardDiscount}
                hasDelivery={store.hasDelivery}
              />
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg bg-black/25 px-2.5 py-1 font-semibold backdrop-blur-2xs">
              🏷️ {wholesaleBannerText}
            </span>
            {store.shippingInfo && (
              <span className="rounded-lg bg-white/15 px-2.5 py-1 backdrop-blur-2xs">
                🚚 {store.shippingInfo}
              </span>
            )}
          </div>

          {(store.instagramUrl || store.facebookUrl || store.tiktokUrl) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              {store.instagramUrl && (
                <a
                  href={store.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full bg-white/20 px-3 py-1 font-medium text-white hover:bg-white/30 backdrop-blur-2xs"
                >
                  Instagram ↗
                </a>
              )}
              {store.facebookUrl && (
                <a
                  href={store.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full bg-white/20 px-3 py-1 font-medium text-white hover:bg-white/30 backdrop-blur-2xs"
                >
                  Facebook ↗
                </a>
              )}
              {store.tiktokUrl && (
                <a
                  href={store.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full bg-white/20 px-3 py-1 font-medium text-white hover:bg-white/30 backdrop-blur-2xs"
                >
                  TikTok ↗
                </a>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-4">
        <PublicCatalogClient
          storeId={store.id}
          storeSlug={store.slug}
          primaryColor={brandColor}
          cardVariant={normalizeCardVariant(store.cardVariant)}
          surfaceTheme={surfaceTheme}
          mobileColumns={mobileColumns}
          wholesaleConfig={{
            storeName: store.name,
            businessType: store.businessType,
            whatsappNumber: store.whatsappNumber,
            wholesaleRuleType: store.wholesaleRuleType,
            wholesaleMinPieces: store.wholesaleMinPieces,
            wholesaleMinAmount: store.wholesaleMinAmount
              ? Number(store.wholesaleMinAmount)
              : null,
            option1Label: store.option1Label,
            option2Label: store.option2Label,
            retailPriceLabel: priceLabels.retailPriceLabel,
            wholesalePriceLabel: priceLabels.wholesalePriceLabel,
            enableOrderNotes: store.enableOrderNotes,
          }}
          trackStock={store.trackStock}
          products={serializedProducts}
          schedule={schedule}
          hasDelivery={store.hasDelivery}
          deliveryFee={store.deliveryFee}
          loyalty={{
            loyaltyEnabled: store.loyaltyEnabled,
            loyaltyType: store.loyaltyType === 'POINTS' ? 'POINTS' : 'STAMPS',
            loyaltyTarget: store.loyaltyTarget,
            loyaltyRewardDescription: store.loyaltyRewardDescription,
            loyaltyRewardDiscount: store.loyaltyRewardDiscount,
          }}
        />
      </main>
    </div>
  )
}