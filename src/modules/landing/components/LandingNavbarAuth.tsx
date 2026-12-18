import { cache } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

import { getCurrentUser } from '@/src/lib/auth'
import { getDefaultRouteForSession } from '@/src/lib/permissions'
import { TRIAL_DAYS } from '@/src/modules/subsbriptions/plans'

type AuthCtaVariant = 'desktop' | 'mobile'

const resolveLandingAuth = cache(async () => {
  const user = await getCurrentUser().catch(() => null)
  return {
    isAuthenticated: Boolean(user),
    panelHref: getDefaultRouteForSession(user),
  }
})

export function LandingAuthCtaLinks({
  variant,
  isAuthenticated,
  panelHref = '/vender',
}: {
  variant: AuthCtaVariant
  isAuthenticated: boolean
  panelHref?: string
}) {
  const isMobile = variant === 'mobile'

  if (isAuthenticated) {
    return (
      <Link
        href={panelHref}
        className={
          isMobile
            ? 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C24D2B] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#A93E20]'
            : 'inline-flex items-center gap-1.5 rounded-xl bg-[#C24D2B] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-[#A93E20]'
        }
      >
        Ir a mi panel
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    )
  }

  return (
    <>
      <Link
        href="/login"
        className={
          isMobile
            ? 'rounded-xl border border-[#E5DDD0] bg-white px-4 py-3 text-center text-sm font-semibold text-[#1B2A28]'
            : 'rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#1B2A28] transition-colors hover:bg-[#F3EDE4]'
        }
      >
        Iniciar sesión
      </Link>
      <Link
        href="/register"
        className={
          isMobile
            ? 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C24D2B] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#A93E20]'
            : 'inline-flex items-center gap-1.5 rounded-xl bg-[#C24D2B] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-[#A93E20]'
        }
      >
        Probar {TRIAL_DAYS} días gratis
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </>
  )
}

export async function LandingNavbarAuthCta({
  variant,
}: {
  variant: AuthCtaVariant
}) {
  const { isAuthenticated, panelHref } = await resolveLandingAuth()

  return (
    <LandingAuthCtaLinks
      variant={variant}
      isAuthenticated={isAuthenticated}
      panelHref={panelHref}
    />
  )
}
