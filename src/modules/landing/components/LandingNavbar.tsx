'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Menu, Sparkles, X } from 'lucide-react'
import { TRIAL_DAYS } from '@/src/modules/subsbriptions/plans'

interface LandingNavbarProps {
  isAuthenticated: boolean
  panelHref?: string
}

const NAV_LINKS = [
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#giros', label: 'Giros' },
  { href: '#funciones', label: 'Funciones' },
  { href: '#planes', label: 'Planes' },
  { href: '#faq', label: 'FAQ' },
]

export function LandingNavbar({
  isAuthenticated,
  panelHref = '/vender',
}: LandingNavbarProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const closeMenu = () => setIsMenuOpen(false)

  useEffect(() => {
    if (!isMenuOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMenuOpen])

  return (
    <header className="sticky top-0 z-50 border-b border-[#E5DDD0]/80 bg-[#FAF7F2]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="#inicio"
          onClick={closeMenu}
          className="flex min-w-0 items-center gap-2.5"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#4E7A69] text-white shadow-sm shadow-[#4E7A69]/25">
            <Sparkles className="h-4.5 w-4.5" aria-hidden />
          </span>
          <span className="truncate text-sm font-extrabold tracking-tight text-[#1B2A28] sm:text-base">
            Catálogo Exprés IA
          </span>
        </Link>

        <nav
          aria-label="Navegación principal"
          className="hidden items-center gap-7 lg:flex"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm font-medium text-[#526360] transition-colors hover:text-[#1B2A28]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {isAuthenticated ? (
            <Link
              href={panelHref}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C24D2B] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-[#A93E20]"
            >
              Ir a mi panel
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-xl px-3.5 py-2.5 text-sm font-semibold text-[#1B2A28] transition-colors hover:bg-[#F3EDE4]"
              >
                Iniciar sesión
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C24D2B] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-[#A93E20]"
              >
                Probar {TRIAL_DAYS} días gratis
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsMenuOpen((open) => !open)}
          aria-expanded={isMenuOpen}
          aria-controls="landing-mobile-menu"
          aria-label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#E5DDD0] bg-white text-[#1B2A28] lg:hidden"
        >
          {isMenuOpen ? (
            <X className="h-5 w-5" aria-hidden />
          ) : (
            <Menu className="h-5 w-5" aria-hidden />
          )}
        </button>
      </div>

      {isMenuOpen && (
        <div
          id="landing-mobile-menu"
          className="border-t border-[#E5DDD0] bg-[#FAF7F2] px-4 pb-5 pt-3 shadow-lg shadow-[#1B2A28]/5 lg:hidden"
        >
          <nav aria-label="Navegación móvil" className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={closeMenu}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[#1B2A28] transition-colors hover:bg-[#F3EDE4]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-2 border-t border-[#E5DDD0] pt-4">
            {isAuthenticated ? (
              <Link
                href={panelHref}
                onClick={closeMenu}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C24D2B] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#A93E20]"
              >
                Ir a mi panel
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={closeMenu}
                  className="rounded-xl border border-[#E5DDD0] bg-white px-4 py-3 text-center text-sm font-semibold text-[#1B2A28]"
                >
                  Iniciar sesión
                </Link>
                <Link
                  href="/register"
                  onClick={closeMenu}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C24D2B] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#A93E20]"
                >
                  Probar {TRIAL_DAYS} días gratis
                  <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
