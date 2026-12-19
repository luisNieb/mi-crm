'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, Sparkles, X } from 'lucide-react'

interface LandingNavbarProps {
  desktopAuth: ReactNode
  mobileAuth: ReactNode
}

const NAV_LINKS = [
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#giros', label: 'Giros' },
  { href: '#funciones', label: 'Funciones' },
  { href: '#planes', label: 'Planes' },
  { href: '#faq', label: 'FAQ' },
]

export function LandingNavbar({
  desktopAuth,
  mobileAuth,
}: LandingNavbarProps) {
  const pathname = usePathname()
  const [openPathname, setOpenPathname] = useState<string | null>(null)
  const isMenuOpen = openPathname === pathname
  const closeMenu = () => setOpenPathname(null)

  useEffect(() => {
    if (!isMenuOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenPathname(null)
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
          className="flex min-w-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E7A69] focus-visible:ring-offset-2"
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
              className="rounded-md px-1.5 py-1 text-sm font-medium text-[#526360] transition-colors hover:text-[#1B2A28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E7A69] focus-visible:ring-offset-2"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">{desktopAuth}</div>

        <button
          type="button"
          onClick={() =>
            setOpenPathname((current) => (current === pathname ? null : pathname))
          }
          aria-expanded={isMenuOpen}
          aria-controls="landing-mobile-menu"
          aria-label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#E5DDD0] bg-white text-[#1B2A28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E7A69] focus-visible:ring-offset-2 lg:hidden"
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
          <div className="mx-auto max-w-xl">
            <nav aria-label="Navegación móvil" className="flex flex-col gap-1">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={closeMenu}
                  className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[#1B2A28] transition-colors hover:bg-[#F3EDE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E7A69] focus-visible:ring-offset-2"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="mt-4 flex flex-col gap-2 border-t border-[#E5DDD0] pt-4">
              {mobileAuth}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
