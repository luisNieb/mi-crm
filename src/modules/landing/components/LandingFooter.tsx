import { cacheLife } from 'next/cache'
import Link from 'next/link'
import { Sparkles } from 'lucide-react'

const FOOTER_LINKS = [
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#giros', label: 'Giros' },
  { href: '#funciones', label: 'Funciones' },
  { href: '#planes', label: 'Planes' },
  { href: '#faq', label: 'Preguntas frecuentes' },
]

export async function LandingFooter() {
  'use cache'
  cacheLife('days')

  const supportPhone =
    process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '5214451057644'
  const whatsappHref = `https://wa.me/${supportPhone}?text=${encodeURIComponent(
    'Hola, quiero información sobre Catálogo Exprés IA.'
  )}`

  return (
    <footer className="border-t border-[#E5DDD0] bg-[#F3EDE4] text-[#1B2A28]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-[1.2fr_1fr_1fr]">
          <div>
            <Link href="#inicio" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#4E7A69] text-white">
                <Sparkles className="h-4.5 w-4.5" aria-hidden />
              </span>
              <span className="text-base font-extrabold tracking-tight">
                Catálogo Exprés IA
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#526360]">
              Catálogo profesional, pedidos por WhatsApp, POS, mesas,
              inventario, lealtad y caja para comercios que quieren vender más
              simple.
            </p>
          </div>

          <div>
            <h2 className="text-xs font-black uppercase tracking-[0.18em] text-[#526360]">
              Producto
            </h2>
            <ul className="mt-4 space-y-2.5">
              {FOOTER_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-sm text-[#1B2A28] transition-colors hover:text-[#4E7A69]"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-black uppercase tracking-[0.18em] text-[#526360]">
              Acceso
            </h2>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link
                  href="/login"
                  className="text-sm text-[#1B2A28] transition-colors hover:text-[#4E7A69]"
                >
                  Iniciar sesión
                </Link>
              </li>
              <li>
                <Link
                  href="/register"
                  className="text-sm text-[#1B2A28] transition-colors hover:text-[#4E7A69]"
                >
                  Crear mi catálogo
                </Link>
              </li>
              <li>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-[#1B2A28] transition-colors hover:text-[#4E7A69]"
                >
                  Soporte por WhatsApp
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-[#E5DDD0] pt-6 text-xs text-[#526360] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Catálogo Exprés IA. Todos los derechos reservados.</p>
          <p>Hecho para comercios de México · 0% comisiones por venta</p>
        </div>
      </div>
    </footer>
  )
}
