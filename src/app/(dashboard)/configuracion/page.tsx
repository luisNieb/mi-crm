import { StoreSettingsForm } from '@/src/components/shared/StoreSettingsForm'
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

  const [store, cloudBanners, coupons] = await Promise.all([
    prisma.store.findUnique({ where: { id: user.store.id } }),
    prisma.bannerTemplate.findMany({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, categoryHint: true, imageUrl: true },
    }),
    prisma.coupon.findMany({
      where: { storeId: user.store.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        code: true,
        discountType: true,
        value: true,
        minOrderAmount: true,
        expiresAt: true,
        maxUses: true,
        usedCount: true,
        active: true,
        createdAt: true,
      },
    }),
  ])

  if (!store) {
    redirect('/login')
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-24 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-1">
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
          businessHours: store.businessHours,
          acceptOrdersWhenClosed: store.acceptOrdersWhenClosed,
          hasDelivery: store.hasDelivery,
          deliveryFee: store.deliveryFee,
        }}
        cloudBanners={cloudBanners}
        initialCoupons={coupons.map((coupon) => ({
          id: coupon.id,
          code: coupon.code,
          discountType: coupon.discountType,
          value: coupon.value,
          minOrderAmount: coupon.minOrderAmount,
          expiresAt: coupon.expiresAt ? coupon.expiresAt.toISOString() : null,
          maxUses: coupon.maxUses,
          usedCount: coupon.usedCount,
          active: coupon.active,
          createdAt: coupon.createdAt.toISOString(),
        }))}
      />
    </div>
  )
}