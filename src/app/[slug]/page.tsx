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
  normalizeStoreNameColor,
  normalizeSurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import { PublicCatalogClient } from '@/src/components/shared/PublicCatalogClient'
import { CatalogHeader } from '@/src/modules/catalog/components/CatalogHeader'
import { normalizeCatalogHeaderStyle } from '@/src/modules/catalog/header-styles'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { resolvePriceLabels } from '@/src/lib/store-labels'
import { evaluateTrialState, isStorePro } from '@/src/modules/subsbriptions/subscription'
import { resolveQuickReplyChips } from '@/src/modules/catalog-ai/catalog-ai.quick-replies'
import {
  evaluateStoreSchedule,
  parseWeeklyBusinessHours,
} from '@/src/modules/storefront/business-hours'
import {
  listEventSpaces,
  listEventTables,
} from '@/src/modules/events/event.service'
import type { PublicEventsConfig } from '@/src/modules/events/event.types'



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
      whatsappEnabled: true,
      whatsappNumber: true,
      retailPriceLabel: true,
      wholesalePriceLabel: true,
    },
  })

  if (!store) {
    return { title: 'Catálogo no encontrado' }
  }

  const { retailPriceLabel, wholesalePriceLabel } = resolvePriceLabels(store)
  const orderChannel =
    store.whatsappEnabled && store.whatsappNumber?.trim()
      ? 'y haz tu pedido por WhatsApp.'
      : 'y haz tu pedido en línea.'

  return {
    title: `${store.name} | Catálogo Digital`,
    description:
      store.shippingInfo ||
      store.address ||
      `Consulta precios de ${retailPriceLabel.toLowerCase()} y ${wholesalePriceLabel.toLowerCase()} de ${store.name} ${orderChannel}`,
  }
}

export default async function PublicCatalogPage({ params }: CatalogPageProps) {
  const { slug } = await params

  const store = await prisma.store.findUnique({
    where: { slug },
    include: {
      assistantConfig: {
        select: {
          enabled: true,
          welcomeMessage: true,
          quickReplyChips: true,
        },
      },
      products: {
        where: { isActive: true, isInternalSupply: false },
        orderBy: { createdAt: 'desc' },
        include: {
          addons: {
            where: { isAvailable: true },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          },
        },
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

  // La portada y el estilo de cabecera ahora viven en la configuración de la
  // tienda. El banner legado (headerBanner) se conserva solo por compatibilidad.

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
    secondaryImageUrl: p.secondaryImageUrl,
    trackStock: p.trackStock,
    variants: normalizeStoredVariants(p.variants),
    addons: p.addons.map((addon) => ({
      id: addon.id,
      name: addon.name,
      price: Number(addon.price),
      isAvailable: addon.isAvailable,
      sortOrder: addon.sortOrder,
    })),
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

  const [activeEventSpaces, activeEventTables] = store.eventsEnabled
    ? await Promise.all([
        listEventSpaces(store.id, { activeOnly: true }),
        listEventTables(store.id, { activeOnly: true }),
      ])
    : [[], []]

  const eventsConfig: PublicEventsConfig = {
    eventsEnabled: store.eventsEnabled,
    eventDefaultHours: store.eventDefaultHours,
    eventMaxGuests: store.eventMaxGuests,
    eventDepositRequired: store.eventDepositRequired,
    eventDepositDefaultAmount:
      store.eventDepositDefaultAmount !== null
        ? Number(store.eventDepositDefaultAmount)
        : null,
    spaces: activeEventSpaces,
    tables: activeEventTables,
  }

  return (
    <div
      data-theme={surfaceTheme}
      className="min-h-screen"
      style={{ ...catalogBackgroundStyle, ...catalogThemeStyle }}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-gray-900 focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:ring-offset-2"
      >
        Saltar al contenido
      </a>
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
      <CatalogHeader
        headerStyle={normalizeCatalogHeaderStyle(store.headerStyle)}
        coverUrl={store.coverUrl}
        storeNameColor={normalizeStoreNameColor(store.storeNameColor)}
        tagline={store.tagline}
        surfaceTheme={surfaceTheme}
        primaryColor={store.primaryColor}
        storeSlug={store.slug}
        store={{
          name: store.name,
          logoUrl: store.logoUrl,
          address: store.address,
          shippingInfo: store.shippingInfo,
          whatsappEnabled: store.whatsappEnabled,
          whatsappNumber: store.whatsappNumber,
          instagramUrl: store.instagramUrl,
          facebookUrl: store.facebookUrl,
          tiktokUrl: store.tiktokUrl,
          businessHours: parseWeeklyBusinessHours(store.businessHours),
          schedule,
          wholesaleBannerText,
        }}
        loyalty={{
          loyaltyEnabled: store.loyaltyEnabled,
          loyaltyType: store.loyaltyType === 'POINTS' ? 'POINTS' : 'STAMPS',
          loyaltyTarget: store.loyaltyTarget,
          loyaltyRewardDescription: store.loyaltyRewardDescription,
          loyaltyRewardDiscount: store.loyaltyRewardDiscount,
        }}
        events={eventsConfig}
        hasDelivery={store.hasDelivery}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-4xl px-4 pt-4 focus:outline-none"
      >
        <PublicCatalogClient
          storeId={store.id}
          storeSlug={store.slug}
          whatsappEnabled={
            store.whatsappEnabled && Boolean(store.whatsappNumber?.trim())
          }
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
          events={eventsConfig}
          assistant={{
            enabled:
              isStorePro(store.plan) &&
              Boolean(store.assistantConfig?.enabled),
            welcomeMessage: store.assistantConfig?.welcomeMessage ?? null,
            quickReplyChips: resolveQuickReplyChips(
              store.assistantConfig?.quickReplyChips
            ),
          }}
        />
      </main>
    </div>
  )
}