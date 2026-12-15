'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ArrowUpRight,
  CheckCircle2,
  ChefHat,
  Shirt,
  ShoppingBasket,
  type LucideIcon,
} from 'lucide-react'
import type { DemoStore } from '../types'

interface BusinessVerticalsSectionProps {
  demoStores: DemoStore[]
}

interface Vertical {
  id: string
  label: string
  shortLabel: string
  icon: LucideIcon
  tagline: string
  bullets: string[]
  highlight: string
  accent: string
  chip: string
}

const VERTICALS: Vertical[] = [
  {
    id: 'food',
    label: 'Cafeterías, Bares y Restaurantes',
    shortLabel: 'Cafeterías y restaurantes',
    icon: ChefHat,
    tagline:
      'Tu carta digital y tu operación de salón enlazadas, sin comandas en papel.',
    bullets: [
      'Productos preparados sin control de stock y bebidas embotelladas con inventario automático.',
      'Precios distintos por tamaño, sabor o extra, con modificadores claros para el cliente.',
      'Rondas a cocina y barra con alerta sonora, más cuenta dividida entre comensales.',
    ],
    highlight: 'Comanda → cocina en 1 toque',
    accent: 'bg-orange-50 text-orange-700 ring-orange-200',
    chip: 'bg-orange-100 text-orange-800',
  },
  {
    id: 'retail',
    label: 'Ropa, Calzado y Retail',
    shortLabel: 'Ropa, calzado y retail',
    icon: Shirt,
    tagline:
      'Muestra tu catálogo actualizado y cobra sin errores de talla, color o precio.',
    bullets: [
      'Control de stock por talla y color, con variantes agotadas ocultas para tus clientes.',
      'Precios de menudeo, mayoreo y combos con reglas automáticas por piezas o monto.',
      'Textos listos para redes sociales, cupones personalizados y flyers promocionales en PNG listos para compartir.',
    ],
    highlight: 'Stock exacto por talla y color',
    accent: 'bg-rose-50 text-rose-700 ring-rose-200',
    chip: 'bg-rose-100 text-rose-800',
  },
  {
    id: 'local',
    label: 'Abarrotes, Repostería y Comercio Local',
    shortLabel: 'Abarrotes y comercio local',
    icon: ShoppingBasket,
    tagline:
      'Atiende tu local y tu WhatsApp con horarios, pedidos a domicilio organizados y clientes que regresan.',
    bullets: [
      'Horarios automáticos de apertura y cierre, con aviso visible en tu catálogo.',
      'Recepción de pedidos con dirección y referencias estructuradas (reparto operado por tu negocio), con autollenado automático para clientes frecuentes.',
      'Tarjeta de sellos digital, cupones personalizados y flyers PNG para promociones y grupos de WhatsApp.',
    ],
    highlight: 'Autollenado de dirección + tarjeta de sellos',
    accent: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    chip: 'bg-emerald-100 text-emerald-800',
  },
]

export function BusinessVerticalsSection({
  demoStores,
}: BusinessVerticalsSectionProps) {
  const [activeId, setActiveId] = useState(VERTICALS[0].id)
  const active = VERTICALS.find((vertical) => vertical.id === activeId) ?? VERTICALS[0]
  const ActiveIcon = active.icon

  return (
    <section
      id="giros"
      className="scroll-mt-20 bg-slate-50 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-black uppercase tracking-[0.18em] text-emerald-600">
            Hecho para tu giro
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
            Un sistema que se adapta a cómo vendes
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Elige tu tipo de negocio y mira cómo cambian las etiquetas, el
            inventario y la operación para trabajar como realmente lo haces.
          </p>
        </div>

        <div className="mt-10 grid gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:grid-cols-3">
          {VERTICALS.map((vertical) => {
            const Icon = vertical.icon
            const isActive = vertical.id === active.id
            return (
              <button
                key={vertical.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`vertical-panel-${vertical.id}`}
                onClick={() => setActiveId(vertical.id)}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-3 text-center text-xs font-bold transition-all sm:text-sm ${
                  isActive
                    ? 'bg-slate-950 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span>{vertical.shortLabel}</span>
              </button>
            )
          })}
        </div>

        <div
          id={`vertical-panel-${active.id}`}
          role="tabpanel"
          className="mt-5 grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center"
        >
          <div>
            <span
              className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl ring-1 ${active.accent}`}
            >
              <ActiveIcon className="h-7 w-7" aria-hidden />
            </span>
            <h3 className="mt-5 text-2xl font-black tracking-tight text-slate-950">
              {active.label}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              {active.tagline}
            </p>
            <span
              className={`mt-5 inline-flex rounded-full px-3 py-1 text-xs font-bold ${active.chip}`}
            >
              ✓ {active.highlight}
            </span>
          </div>

          <ul className="space-y-3">
            {active.bullets.map((bullet) => (
              <li
                key={bullet}
                className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-4 py-3.5 text-sm leading-relaxed text-slate-700"
              >
                <CheckCircle2
                  className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600"
                  aria-hidden
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>

        {demoStores.length > 0 && (
          <div className="mt-6">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h3 className="text-lg font-extrabold tracking-tight text-slate-950">
                  Explorar ejemplos en vivo
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Mira cómo se siente un catálogo real desde el celular de tus
                  clientes.
                </p>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {demoStores.map((store) => (
                <Link
                  key={store.slug}
                  href={`/${store.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex flex-col justify-between gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/5 transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      aria-hidden
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 bg-cover bg-center text-sm font-black text-white shadow-sm"
                      style={
                        store.logoUrl
                          ? { backgroundImage: `url(${store.logoUrl})` }
                          : undefined
                      }
                    >
                      {!store.logoUrl &&
                        store.name
                          .split(' ')
                          .slice(0, 2)
                          .map((word) => word[0])
                          .join('')
                          .toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wide text-emerald-600">
                        {store.category}
                      </p>
                      <h4 className="mt-1 text-base font-extrabold tracking-tight text-slate-950">
                        {store.name}
                      </h4>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {store.description}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center justify-between rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white transition-colors group-hover:bg-emerald-600">
                    Ver catálogo en vivo →
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}

        <p className="mt-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-center text-xs leading-relaxed text-slate-600 sm:text-sm">
          <strong className="font-bold text-slate-900">
            La logística y entrega a domicilio son responsabilidad directa de
            cada negocio con su propio reparto.
          </strong>{' '}
          Catálogo Exprés IA gestiona únicamente la recepción del pedido con la
          dirección y referencias estructuradas del cliente, y autocompleta sus
          datos de envío cuando es un cliente frecuente registrado en la
          tarjeta de lealtad.
        </p>
      </div>
    </section>
  )
}
