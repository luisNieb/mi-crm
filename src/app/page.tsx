import type { Metadata } from 'next'
import { getCurrentUser } from '@/src/lib/auth'
import { getDefaultRouteForSession } from '@/src/lib/permissions'
import { prisma } from '@/src/lib/prisma'
import { TRIAL_DAYS } from '@/src/modules/subsbriptions/plans'
import { evaluateTrialState } from '@/src/modules/subsbriptions/subscription'
import { LandingNavbar } from '@/src/modules/landing/components/LandingNavbar'
import { HeroSection } from '@/src/modules/landing/components/HeroSection'
import { HowItWorksSection } from '@/src/modules/landing/components/HowItWorksSection'
import { CatalogCustomizationSection } from '@/src/modules/landing/components/CatalogCustomizationSection'
import { BusinessVerticalsSection } from '@/src/modules/landing/components/BusinessVerticalsSection'
import { FeaturesGridSection } from '@/src/modules/landing/components/FeaturesGridSection'
import { PricingSection } from '@/src/modules/landing/components/PricingSection'
import { FaqSection } from '@/src/modules/landing/components/FaqSection'
import { LandingFooter } from '@/src/modules/landing/components/LandingFooter'
import type { DemoStore } from '@/src/modules/landing/types'

// La landing consulta la sesión para mostrar el CTA correcto y detecta una
// tienda demo pública en el servidor.
export const instant = false

function getSiteUrl(): URL {
  try {
    return new URL(
      process.env.NEXT_PUBLIC_APP_URL || 'https://catalogoexpresia.com'
    )
  } catch {
    return new URL('https://catalogoexpresia.com')
  }
}

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: {
    default: 'Catálogo Exprés IA | Vende por WhatsApp, mostrador y mesas',
    template: '%s | Catálogo Exprés IA',
  },
  description:
    `Crea tu catálogo profesional desde una foto o un audio, recibe pedidos por WhatsApp y opera mostrador, mesas, inventario, caja y lealtad. Prueba gratis ${TRIAL_DAYS} días, sin tarjeta y con 0% comisiones por venta.`,
  keywords: [
    'catálogo digital para negocios',
    'pedidos por WhatsApp',
    'punto de venta para negocios',
    'sistema para restaurantes y cafeterías',
    'catálogo para ropa y retail',
    'tarjeta de lealtad digital',
    'POS mostrador y mesas',
  ],
  applicationName: 'Catálogo Exprés IA',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: 'website',
    locale: 'es_MX',
    url: '/',
    siteName: 'Catálogo Exprés IA',
    title: 'Catálogo Exprés IA | Vende por WhatsApp, mostrador y mesas',
    description:
      `Catálogo profesional, pedidos por WhatsApp, POS, mesas, inventario, lealtad y caja en un solo sistema. Prueba gratuita de ${TRIAL_DAYS} días y 0% comisiones por venta.`,
    images: [
      {
        url: '/icon-512.png',
        width: 512,
        height: 512,
        alt: 'Catálogo Exprés IA',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Catálogo Exprés IA | Vende por WhatsApp, mostrador y mesas',
    description:
      `Catálogo profesional, pedidos por WhatsApp, POS, mesas y lealtad. Prueba ${TRIAL_DAYS} días gratis, sin tarjeta de crédito.`,
    images: ['/icon-512.png'],
  },
}

const DEMO_STORE_SELECT = {
  slug: true,
  name: true,
  businessType: true,
  logoUrl: true,
  shippingInfo: true,
  address: true,
  status: true,
  trialEndsAt: true,
  createdAt: true,
} as const

type DemoStoreRow = {
  slug: string
  name: string
  businessType: string
  logoUrl: string | null
  shippingInfo: string | null
  address: string | null
  status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED'
  trialEndsAt: Date | null
  createdAt: Date
}

function getDemoCategory(businessType: string, slug: string): string {
  if (slug.toLowerCase() === 'florencia') return 'Restaurante y Alimentos'

  switch (businessType) {
    case 'FOOD':
      return 'Cafetería y Alimentos'
    case 'CLOTHING':
      return 'Ropa y Moda'
    case 'FOOTWEAR':
      return 'Calzado y Moda'
    case 'BEAUTY':
      return 'Belleza y Cuidado Personal'
    case 'JEWELRY':
      return 'Joyería y Accesorios'
    default:
      return 'Comercio Local'
  }
}

function toDemoStore(row: DemoStoreRow): DemoStore {
  const category = getDemoCategory(row.businessType, row.slug)
  return {
    slug: row.slug,
    name: row.name,
    category,
    description: row.shippingInfo?.trim() || row.address?.trim() || category,
    logoUrl: row.logoUrl,
  }
}

function isPubliclyOperational(row: DemoStoreRow): boolean {
  if (row.status === 'SUSPENDED') return false
  return (
    evaluateTrialState(row.status, row.trialEndsAt, row.createdAt).status !==
    'SUSPENDED'
  )
}

function parseConfiguredDemoSlugs(): string[] {
  const listSlugs = (process.env.NEXT_PUBLIC_DEMO_STORE_SLUGS ?? '')
    .split(',')
    .map((slug) => slug.trim().replace(/^\/+/, ''))
    .filter(Boolean)

  const singleSlug = (process.env.NEXT_PUBLIC_DEMO_STORE_SLUG ?? '')
    .trim()
    .replace(/^\/+/, '')

  const slugs = [...listSlugs]
  if (singleSlug) slugs.push(singleSlug)
  slugs.push('florencia')

  return Array.from(new Set(slugs))
}

async function resolveDemoStores(): Promise<DemoStore[]> {
  const requestedSlugs = parseConfiguredDemoSlugs()

  try {
    const rows = await prisma.store.findMany({
      where: {
        slug: { in: requestedSlugs },
        status: { in: ['ACTIVE', 'TRIAL'] },
      },
      select: DEMO_STORE_SELECT,
    })

    const rowsBySlug = new Map(rows.map((row) => [row.slug, row]))
    const resolved: DemoStore[] = []

    for (const slug of requestedSlugs) {
      const row = rowsBySlug.get(slug)
      if (!row || !isPubliclyOperational(row)) continue
      resolved.push(toDemoStore(row))
    }

    // Si solo hay un demo explícito (o ninguno), completa con la tienda
    // pública más reciente para conservar el catálogo demo previo.
    if (resolved.length < 2) {
      const extraRows = await prisma.store.findMany({
        where: {
          status: { in: ['ACTIVE', 'TRIAL'] },
          slug: { notIn: resolved.map((store) => store.slug) },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: DEMO_STORE_SELECT,
      })

      const sortedExtras = [...extraRows].sort(
        (a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE')
      )
      const fallback = sortedExtras.find(isPubliclyOperational)
      if (fallback) {
        resolved.push(toDemoStore(fallback))
      }
    }

    return resolved
  } catch {
    // Si la base de datos no está disponible, la landing sigue funcionando.
    return []
  }
}

export default async function Home() {
  const [user, demoStores] = await Promise.all([
    getCurrentUser().catch(() => null),
    resolveDemoStores(),
  ])

  const isAuthenticated = Boolean(user)
  const panelHref = getDefaultRouteForSession(user)

  return (
    <div className="min-h-dvh scroll-smooth bg-[#FAF7F2] text-[#1B2A28]">
      <LandingNavbar
        isAuthenticated={isAuthenticated}
        panelHref={panelHref}
      />
      <main>
        <HeroSection demoStores={demoStores} />
        <HowItWorksSection />
        <CatalogCustomizationSection />
        <BusinessVerticalsSection />
        <FeaturesGridSection />
        <PricingSection />
        <FaqSection />
      </main>
      <LandingFooter />
    </div>
  )
}
