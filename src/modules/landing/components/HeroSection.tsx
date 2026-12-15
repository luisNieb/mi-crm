import Link from 'next/link'
import {
  ArrowRight,
  CheckCircle2,
  ChefHat,
  MessageCircle,
  QrCode,
  Smartphone,
  Sparkles,
  Star,
} from 'lucide-react'
import type { DemoStore } from '../types'

interface HeroSectionProps {
  demoStores: DemoStore[]
}

const TRUST_POINTS = [
  'Sin tarjeta de crédito',
  'Sin comisiones por venta',
  'Listo en minutos',
]

function getDemoCtaLabel(store: DemoStore): string {
  const category = store.category.toLowerCase()
  if (
    store.slug.toLowerCase() === 'florencia' ||
    category.includes('restaurante') ||
    category.includes('cafeter') ||
    category.includes('alimentos')
  ) {
    return 'Demo Restaurante'
  }
  if (
    category.includes('ropa') ||
    category.includes('moda') ||
    category.includes('calzado') ||
    category.includes('retail')
  ) {
    return 'Demo Tienda'
  }
  if (category.includes('bebida')) {
    return 'Demo Tienda / Bebidas'
  }
  return `Demo ${store.category}`
}

export function HeroSection({ demoStores }: HeroSectionProps) {
  const hasMultipleDemos = demoStores.length > 1
  const singleDemo = demoStores.length === 1 ? demoStores[0] : null
  return (
    <section
      id="inicio"
      className="relative overflow-hidden bg-slate-950 text-white"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-emerald-500/25 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 top-24 h-80 w-80 rounded-full bg-sky-500/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl"
      />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-14 sm:px-6 sm:pb-24 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-8 lg:pb-28 lg:pt-24">
        <div className="text-center lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-1.5 text-[11px] font-bold tracking-wide text-emerald-200 sm:text-xs">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            5 días gratis · Acceso completo · 0% comisiones por venta
          </span>

          <h1 className="mt-6 text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.4rem]">
            Vende por WhatsApp, mostrador y mesas desde un solo sistema fácil de usar
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg lg:mx-0">
            Toma una foto de tu producto y obtén al instante su título,
            descripción y opciones listas para publicar. Tus clientes piden por
            WhatsApp mientras tú cobras en mostrador, controlas mesas y
            fidelizas con tarjeta de sellos.
          </p>

          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row lg:justify-start">
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition-transform hover:-translate-y-0.5 hover:bg-emerald-300 sm:text-base"
            >
              Comenzar prueba de 5 días
              <ArrowRight className="h-4.5 w-4.5" aria-hidden />
            </Link>

            {singleDemo && (
              <a
                href={`/${singleDemo.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/10 sm:text-base"
              >
                Ver catálogo demo en vivo
                <QrCode className="h-4.5 w-4.5" aria-hidden />
              </a>
            )}

            {!singleDemo && !hasMultipleDemos && (
              <a
                href="#giros"
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/10 sm:text-base"
              >
                Ver catálogos demo
                <QrCode className="h-4.5 w-4.5" aria-hidden />
              </a>
            )}
          </div>

          {hasMultipleDemos && (
            <div className="mt-4 flex flex-col items-center gap-2.5 lg:items-start">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Catálogos demo en vivo
              </span>
              <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
                {demoStores.map((store) => (
                  <a
                    key={store.slug}
                    href={`/${store.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-left text-xs font-bold text-white backdrop-blur-sm transition-colors hover:border-emerald-400/40 hover:bg-white/10"
                  >
                    <QrCode
                      className="h-4 w-4 shrink-0 text-emerald-300"
                      aria-hidden
                    />
                    <span>
                      <span className="block">{getDemoCtaLabel(store)}</span>
                      <span className="block text-[10px] font-medium text-slate-400 group-hover:text-slate-300">
                        {store.name}
                      </span>
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-slate-400 lg:justify-start">
            {TRUST_POINTS.map((point) => (
              <li key={point} className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
        </div>

        {/* Composición visual: catálogo móvil + comanda de mesa + lealtad */}
        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div
            aria-hidden
            className="absolute inset-x-10 top-10 h-72 rounded-[2.5rem] bg-gradient-to-br from-emerald-400/30 to-sky-500/20 blur-2xl"
          />

          <div className="relative flex items-center justify-center py-4 sm:py-8">
            {/* Vista móvil del catálogo */}
            <div className="relative z-10 w-[238px] rounded-[2.4rem] border-[7px] border-slate-800 bg-slate-900 p-2 shadow-2xl shadow-black/40 sm:w-[252px]">
              <div className="mx-auto mb-1.5 h-4 w-20 rounded-full bg-slate-800" />
              <div className="overflow-hidden rounded-[1.8rem] bg-slate-50 text-slate-900">
                <div className="bg-gradient-to-r from-rose-500 to-orange-400 px-3 pb-4 pt-5 text-white">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-sm font-black">
                      CK
                    </span>
                    <div>
                      <p className="text-xs font-extrabold">Café Kuricá</p>
                      <p className="text-[9px] text-white/80">Abierto · Pedidos a domicilio</p>
                    </div>
                  </div>
                  <div className="mt-3 flex gap-1.5 text-[8px] font-semibold">
                    <span className="rounded-full bg-white/20 px-2 py-0.5">Cafés</span>
                    <span className="rounded-full bg-white/20 px-2 py-0.5">Postres</span>
                    <span className="rounded-full bg-white/20 px-2 py-0.5">Combos</span>
                  </div>
                </div>

                <div className="space-y-2.5 p-3">
                  {[
                    { emoji: '☕', name: 'Cappuccino artesanal', price: '$65', meta: 'Grande · Deslactosada' },
                    { emoji: '🥐', name: 'Croissant de mantequilla', price: '$42', meta: 'Recién horneado' },
                  ].map((product) => (
                    <div
                      key={product.name}
                      className="flex gap-2.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm"
                    >
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-2xl">
                        {product.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[10px] font-bold">{product.name}</p>
                        <p className="mt-0.5 truncate text-[8px] text-slate-500">{product.meta}</p>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="text-[11px] font-black text-rose-600">{product.price}</span>
                          <span className="rounded-lg bg-slate-900 px-1.5 py-0.5 text-[7px] font-bold text-white">
                            + Agregar
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="flex items-center justify-between rounded-2xl bg-slate-900 px-3 py-2.5 text-white">
                    <div className="flex items-center gap-1.5">
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-400" aria-hidden />
                      <div>
                        <p className="text-[8px] font-bold">Pedido por WhatsApp</p>
                        <p className="text-[7px] text-slate-400">2 artículos · $107</p>
                      </div>
                    </div>
                    <span className="rounded-lg bg-emerald-400 px-2 py-1 text-[7px] font-black text-slate-950">
                      Enviar
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tarjeta de comanda de mesa */}
            <div className="absolute -right-1 top-0 z-20 w-[168px] rotate-3 rounded-2xl border border-white/60 bg-white p-3 text-slate-900 shadow-2xl shadow-black/30 sm:-right-4 sm:w-[184px]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold text-slate-900">
                  <ChefHat className="h-3.5 w-3.5 text-orange-500" aria-hidden />
                  Mesa 4 · Comanda
                </span>
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[7px] font-black text-amber-700">
                  EN CURSO
                </span>
              </div>
              <div className="mt-2.5 space-y-1.5 text-[9px]">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">2 × Cappuccino</span>
                  <span className="font-bold">$130</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">1 × Croissant</span>
                  <span className="font-bold">$42</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-600">1 × Agua mineral</span>
                  <span className="font-bold">$28</span>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-dashed border-slate-200 pt-2 text-[10px] font-black">
                <span>Total</span>
                <span>$200</span>
              </div>
              <div className="mt-2 rounded-lg bg-orange-50 px-2 py-1 text-center text-[7px] font-bold text-orange-700">
                Ronda enviada a barra ✓
              </div>
            </div>

            {/* Tarjeta digital de lealtad */}
            <div className="absolute -bottom-3 -left-1 z-20 w-[176px] -rotate-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 p-3.5 text-white shadow-2xl shadow-black/30 sm:-left-4 sm:w-[192px]">
              <div className="flex items-center justify-between">
                <span className="text-[8px] font-bold uppercase tracking-widest text-emerald-100">
                  Tarjeta de lealtad
                </span>
                <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" aria-hidden />
              </div>
              <p className="mt-1.5 text-[13px] font-black">María López</p>
              <div className="mt-2.5 flex gap-1.5">
                {[1, 2, 3, 4, 5].map((stamp) => (
                  <span
                    key={stamp}
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-black ${
                      stamp <= 4
                        ? 'bg-white text-emerald-700'
                        : 'border border-dashed border-white/50 text-white/60'
                    }`}
                  >
                    {stamp <= 4 ? '✓' : '★'}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-[8px] font-semibold text-emerald-50">
                1 sello para tu bebida gratis 🎁
              </p>
              <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-black/15 px-2 py-1 text-[7px] font-semibold">
                <Smartphone className="h-3 w-3" aria-hidden />
                Tarjeta PNG lista para compartir
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
