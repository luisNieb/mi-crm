import { StoreSettingsForm } from '@/src/components/shared/StoreSettingsForm'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { redirect } from 'next/navigation'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import type { TeamMemberItem } from '@/src/modules/team/team.types'
import { normalizePermissions } from '@/src/lib/permissions'
import { listStoreTablesForSetup } from '@/src/modules/tables/table.queries'
import { normalizeCardVariant } from '@/src/modules/catalog/card-variants'
import {
  normalizeCatalogPattern,
  normalizePatternHexColor,
  normalizePatternIntensity,
} from '@/src/modules/catalog/background-patterns'
import {
  normalizeBrandColor,
  normalizeMobileColumns,
  normalizeStoreNameColor,
  normalizeSurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import { serializeStoreAssistantSettings } from '@/src/modules/catalog-ai/catalog-ai.context'
import { getRecentUnresolvedAssistantQueries } from '@/src/modules/catalog-ai/catalog-ai.analytics'
import { getPausedWhatsappConversations } from '@/src/modules/catalog-ai/catalog-ai.handoff'
import { isStorePro } from '@/src/modules/subsbriptions/subscription'
import {
  getEventSettings,
  listEventSpaces,
} from '@/src/modules/events/event.service'

// Depende de la sesión y de la configuración de la tienda: render por request
export const instant = false

export default async function ConfiguracionPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'settings')

  const [
    store,
    coupons,
    tables,
    unresolvedQueries,
    pausedWhatsappConversations,
    eventSettings,
    eventSpaces,
  ] = await Promise.all([
      prisma.store.findUnique({
        where: { id: user.store.id },
        include: {
          staff: {
            orderBy: { createdAt: 'asc' },
              select: {
              id: true,
              name: true,
              username: true,
              active: true,
              permissions: true,
              createdAt: true,
            },
          },
          assistantConfig: {
            select: {
              enabled: true,
              welcomeMessage: true,
              customInstructions: true,
              quickReplyChips: true,
              monthlyMessageLimit: true,
              monthlyMessagesUsed: true,
              usageResetAt: true,
            },
          },
        },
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
      listStoreTablesForSetup(user.store.id),
      getRecentUnresolvedAssistantQueries(user.store.id),
      getPausedWhatsappConversations(user.store.id),
      getEventSettings(user.store.id),
      listEventSpaces(user.store.id),
    ])

  if (!store) {
    redirect('/login')
  }

  const initialTeamMembers: TeamMemberItem[] = store.staff.map((member) => ({
    id: member.id,
    name: member.name,
    username: member.username,
    active: member.active,
    permissions: normalizePermissions(member.permissions),
    createdAt: member.createdAt.toISOString(),
  }))

  return (
    <div className="mx-auto w-full max-w-7xl pb-24">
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
          whatsappEnabled: store.whatsappEnabled,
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
          coverUrl: store.coverUrl,
          headerStyle: store.headerStyle,
          storeNameColor: normalizeStoreNameColor(store.storeNameColor),
          tagline: store.tagline,
          cardVariant: normalizeCardVariant(store.cardVariant),
          bgPattern: normalizeCatalogPattern(store.bgPattern),
          bgPatternColor: normalizePatternHexColor(store.bgPatternColor),
          bgPatternIntensity: normalizePatternIntensity(
            store.bgPatternIntensity
          ),
          brandColor: normalizeBrandColor(store.brandColor),
          surfaceTheme: normalizeSurfaceTheme(store.surfaceTheme),
          mobileColumns: normalizeMobileColumns(store.mobileColumns),
          announcementText: store.announcementText || '',
          trackStock: store.trackStock,
          businessHours: store.businessHours,
          acceptOrdersWhenClosed: store.acceptOrdersWhenClosed,
          hasDelivery: store.hasDelivery,
          deliveryFee: store.deliveryFee,
          hasTables: store.hasTables,
          ticketPaperWidth: store.ticketPaperWidth === '58mm' ? '58mm' : '80mm',
          ticketFooterMessage: store.ticketFooterMessage ?? '',
          showLogoOnTicket: store.showLogoOnTicket,
        }}
        initialTeamMembers={initialTeamMembers}
        initialTables={tables}
        initialEventSettings={eventSettings}
        initialEventSpaces={eventSpaces}
        initialLoyalty={{
          loyaltyEnabled: store.loyaltyEnabled,
          loyaltyType: store.loyaltyType === 'POINTS' ? 'POINTS' : 'STAMPS',
          loyaltyTarget: store.loyaltyTarget,
          loyaltyRewardDescription: store.loyaltyRewardDescription ?? '',
          loyaltyRewardDiscount: store.loyaltyRewardDiscount ?? 0,
        }}
        initialAssistant={serializeStoreAssistantSettings({
          plan: store.plan,
          config: store.assistantConfig,
        })}
        initialUnresolvedQueries={
          isStorePro(store.plan) ? unresolvedQueries : []
        }
        initialPausedWhatsappConversations={
          isStorePro(store.plan) ? pausedWhatsappConversations : []
        }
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