import Link from 'next/link'
import { ArrowRight, MessageCircle, Sparkles } from 'lucide-react'
import { TRIAL_DAYS } from '@/src/modules/subsbriptions/plans'

const FOOTER_LINKS = [
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#giros', label: 'Giros' },
  { href: '#funciones', label: 'Funciones' },
  { href: '#planes', label: 'Planes' },
  { href: '#faq', label: 'Preguntas frecuentes' },
]

export function LandingFooter() {
  const supportPhone =
    process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '5214450000000'
  const whatsappHref = `https://wa.me/${supportPhone}?text=${encodeURIComponent(
    'Hola, quiero información sobre Catálogo Exprés IA.'
  )}`

  return (
    <footer className="bg-slate-950 text-white">
      {/* CTA final */}
      <div className="border-b border-white/10">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-emerald-400/25 bg-gradient-to-br from-emerald-500/20 via-slate-900 to-slate-900 px-6 py-10 text-center sm:px-10 sm:py-14">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/20 blur-3xl"
            />
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              {TRIAL_DAYS} días gratis · acceso completo
            </span>
            <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-black tracking-tight sm:text-4xl">
              Tu catálogo listo para vender, hoy mismo
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Sube tus primeros productos en minutos, comparte tu enlace y
              empieza a recibir pedidos por WhatsApp sin pagar comisiones.
            </p>
            <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-6 py-3.5 text-sm font-extrabold text-slate-950 transition-transform hover:-translate-y-0.5 hover:bg-emerald-300 sm:text-base"
              >
                Comenzar prueba de {TRIAL_DAYS} días
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition-colors hover:bg-white/10 sm:text-base"
              >
                <MessageCircle className="h-4 w-4 text-emerald-300" aria-hidden />
                Hablar con soporte
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-[1.2fr_1fr_1fr]">
          <div>
            <Link href="#inicio" className="inline-flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white">
                <Sparkles className="h-4.5 w-4.5" aria-hidden />
              </span>
              <span className="text-base font-extrabold tracking-tight">
                Catálogo Exprés IA
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
              Catálogo profesional, pedidos por WhatsApp, POS, mesas,
              inventario, lealtad y caja para comercios que quieren vender más
              simples.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
              Producto
            </h3>
            <ul className="mt-4 space-y-2.5">
              {FOOTER_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-sm text-slate-300 transition-colors hover:text-white"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
              Acceso
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link
                  href="/login"
                  className="text-sm text-slate-300 transition-colors hover:text-white"
                >
                  Iniciar sesión
                </Link>
              </li>
              <li>
                <Link
                  href="/register"
                  className="text-sm text-slate-300 transition-colors hover:text-white"
                >
                  Crear mi catálogo
                </Link>
              </li>
              <li>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-slate-300 transition-colors hover:text-white"
                >
                  Soporte por WhatsApp
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Catálogo Exprés IA. Todos los derechos reservados.</p>
          <p>Hecho para comercios de México · 0% comisiones por venta</p>
        </div>
      </div>
    </footer>
  )
}
