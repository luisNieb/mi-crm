import { Suspense } from 'react'
import type { Metadata } from 'next'

import { TRIAL_DAYS } from '@/src/modules/subsbriptions/plans'
import { resolveDemoStores } from '@/src/modules/landing/demo-stores'
import { LandingNavbar } from '@/src/modules/landing/components/LandingNavbar'
import {
  LandingAuthCtaLinks,
  LandingNavbarAuthCta,
} from '@/src/modules/landing/components/LandingNavbarAuth'
import { HeroSection } from '@/src/modules/landing/components/HeroSection'
import { HowItWorksSection } from '@/src/modules/landing/components/HowItWorksSection'
import { CatalogCustomizationSection } from '@/src/modules/landing/components/CatalogCustomizationSection'
import { BusinessVerticalsSection } from '@/src/modules/landing/components/BusinessVerticalsSection'
import { FeaturesGridSection } from '@/src/modules/landing/components/FeaturesGridSection'
import { PricingSection } from '@/src/modules/landing/components/PricingSection'
import { FaqSection } from '@/src/modules/landing/components/FaqSection'
import { LandingFooter } from '@/src/modules/landing/components/LandingFooter'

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

export default async function Home() {
  const demoStores = await resolveDemoStores()

  return (
    <div className="landing-theme min-h-dvh scroll-smooth bg-surface text-text-primary">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-xl focus:bg-[#4E7A69] focus:px-4 focus:py-2.5 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#1B2A28] focus:ring-offset-2"
      >
        Saltar al contenido
      </a>
      <LandingNavbar
        desktopAuth={
          <Suspense
            fallback={
              <LandingAuthCtaLinks
                variant="desktop"
                isAuthenticated={false}
              />
            }
          >
            <LandingNavbarAuthCta variant="desktop" />
          </Suspense>
        }
        mobileAuth={
          <Suspense
            fallback={
              <LandingAuthCtaLinks
                variant="mobile"
                isAuthenticated={false}
              />
            }
          >
            <LandingNavbarAuthCta variant="mobile" />
          </Suspense>
        }
      />
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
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
