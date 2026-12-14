import { StoreSettingsForm } from '@/src/components/shared/StoreSettingsForm'
import { PushNotificationToggle } from '@/src/components/shared/PushNotificationToggle'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { redirect } from 'next/navigation'

// Depende de la sesión y de la configuración de la tienda: render por request
export const instant = false

export default async function ConfiguracionPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  const [store, cloudBanners] = await Promise.all([
    prisma.store.findUnique({ where: { id: user.store.id } }),
    prisma.bannerTemplate.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, categoryHint: true, imageUrl: true },
    }),
  ])

  if (!store) {
    redirect('/login')
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h1 className="text-lg font-bold text-gray-900">Ajustes de mi tienda</h1>
        <p className="text-xs text-gray-500">
          Configura tu giro, etiquetas de precios, WhatsApp y apariencia pública.
        </p>
      </div>

      <StoreSettingsForm
        initialData={{
          name: store.name,
          slug: store.slug,
          businessType: store.businessType,
          whatsappNumber: store.whatsappNumber,
          primaryColor: store.primaryColor,
          logoUrl: store.logoUrl,
          address: store.address,
          shippingInfo: store.shippingInfo,
          instagramUrl: store.instagramUrl,
          facebookUrl: store.facebookUrl,
          tiktokUrl: store.tiktokUrl,
          wholesaleRuleType: store.wholesaleRuleType,
          wholesaleMinPieces: store.wholesaleMinPieces,
          wholesaleMinAmount: store.wholesaleMinAmount
            ? Number(store.wholesaleMinAmount)
            : null,
          option1Label: store.option1Label,
          option2Label: store.option2Label,
          retailPriceLabel: store.retailPriceLabel,
          wholesalePriceLabel: store.wholesalePriceLabel,
          enableOrderNotes: store.enableOrderNotes,
          viewsCount: store.viewsCount,
          whatsappClicks: store.whatsappClicks,
          headerBanner: store.headerBanner || '',
          trackStock: store.trackStock,
        }}
        cloudBanners={cloudBanners}
      />

      <PushNotificationToggle />
    </div>
  )
}