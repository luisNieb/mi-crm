import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { evaluateTrialState } from '@/src/modules/subsbriptions/subscription'
import { serializeStoreAssistantSettings } from '@/src/modules/catalog-ai/catalog-ai.context'
import { AdminDashboardClient } from '@/src/components/shared/AdminDashboardClient'

// Panel protegido: depende de sesión y BD, así que se renderiza por request
export const instant = false


export default async function AdminPage() {
  const user = await getCurrentUser()
  if (!user || user.role !== 'SUPERADMIN') {
    redirect('/inventario')
  }

  const [stores, banners] = await Promise.all([
    prisma.store.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        owner: { select: { name: true, email: true } },
        assistantConfig: {
          select: {
            enabled: true,
            welcomeMessage: true,
            customInstructions: true,
            monthlyMessageLimit: true,
            monthlyMessagesUsed: true,
            usageResetAt: true,
          },
        },
        _count: { select: { products: true } },
      },
    }),
    prisma.bannerTemplate.findMany({
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const serializedStores = stores.map((s) => {
    const access = evaluateTrialState(s.status, s.trialEndsAt, s.createdAt)
    const assistant = serializeStoreAssistantSettings({
      plan: s.plan,
      config: s.assistantConfig,
    })

    return {
      id: s.id,
      name: s.name,
      slug: s.slug,
      businessType: s.businessType,
      whatsappNumber: s.whatsappNumber,
      status: s.status,
      plan: s.plan,
      trialEndsAt: s.trialEndsAt ? s.trialEndsAt.toISOString() : null,
      trialDaysRemaining: access.daysRemaining,
      trialEnded: access.isTrialExpired,
      viewsCount: s.viewsCount,
      whatsappClicks: s.whatsappClicks,
      productsCount: s._count.products,
      ownerName: s.owner.name || 'Sin nombre',
      ownerEmail: s.owner.email,
      createdAt: s.createdAt.toISOString(),
      assistantEnabled: assistant.enabled,
      assistantMessagesUsed: assistant.monthlyMessagesUsed,
      assistantMessageLimit: assistant.monthlyMessageLimit,
    }
  })

  return (
    <div className="min-h-dvh bg-gray-50">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-gray-900 px-2 py-0.5 text-xs font-bold text-white">
              ADMIN
            </span>
            <h1 className="text-base font-bold text-gray-900">
              Catálogo Exprés IA — Control Maestro
            </h1>
          </div>
          <Link
            href="/inventario"
            className="text-xs font-semibold text-gray-600 hover:text-gray-900"
          >
            ← Volver a mi tienda
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pt-6">
        <AdminDashboardClient stores={serializedStores} banners={banners} />
      </main>
    </div>
  )
}