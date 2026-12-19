'use client'

import { useState } from 'react'
import {
  CheckCircle2,
  ChefHat,
  Shirt,
  ShoppingBasket,
  type LucideIcon,
} from 'lucide-react'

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
    accent: 'bg-brand-soft text-[#A93E20] ring-[#D95D39]/20',
    chip: 'bg-brand-soft text-[#A93E20]',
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
      'Textos listos para redes sociales y cupones personalizados para lanzar tus colecciones.',
    ],
    highlight: 'Stock exacto por talla y color',
    accent: 'bg-surface-subtle text-text-primary ring-border',
    chip: 'bg-surface-subtle text-text-primary',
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
      'Recepción de pedidos con dirección y referencias estructuradas (reparto operado por tu negocio).',
      'Tarjeta de sellos digital para que tus clientes frecuentes vuelvan por su recompensa.',
    ],
    highlight: 'Horarios automáticos + tarjeta de sellos',
    accent: 'bg-accent-sage-soft text-[var(--accent-sage)] ring-[var(--accent-sage)]/20',
    chip: 'bg-accent-sage-soft text-[var(--accent-sage)]',
  },
]

export function BusinessVerticalsSection() {
  const [activeId, setActiveId] = useState(VERTICALS[0].id)
  const active = VERTICALS.find((vertical) => vertical.id === activeId) ?? VERTICALS[0]
  const ActiveIcon = active.icon

  return (
    <section
      id="giros"
      className="scroll-mt-20 bg-surface-subtle py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-black uppercase tracking-[0.18em] text-[var(--accent-sage)]">
            Hecho para tu giro
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-text-primary sm:text-4xl">
            Un sistema que se adapta a cómo vendes
          </h2>
          <p className="mt-4 text-base leading-relaxed text-text-muted">
            Elige tu tipo de negocio y mira cómo cambian las etiquetas, el
            inventario y la operación para trabajar como realmente lo haces.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Giros de negocio"
          className="mt-10 grid gap-2 rounded-2xl border border-border bg-white p-2 shadow-sm sm:grid-cols-3"
        >
          {VERTICALS.map((vertical) => {
            const Icon = vertical.icon
            const isActive = vertical.id === active.id
            return (
              <button
                key={vertical.id}
                id={`vertical-tab-${vertical.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`vertical-panel-${vertical.id}`}
                onClick={() => setActiveId(vertical.id)}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-3 text-center text-xs font-bold transition-all sm:text-sm ${
                  isActive
                    ? 'bg-text-primary text-surface shadow-sm'
                    : 'text-text-muted hover:bg-surface-subtle hover:text-text-primary'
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
          aria-labelledby={`vertical-tab-${active.id}`}
          className="mt-5 grid gap-6 rounded-3xl border border-border bg-white p-6 shadow-sm sm:p-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center"
        >
          <div>
            <span
              className={`inline-flex h-14 w-14 items-center justify-center rounded-2xl ring-1 ${active.accent}`}
            >
              <ActiveIcon className="h-7 w-7" aria-hidden />
            </span>
            <h3 className="mt-5 text-2xl font-black tracking-tight text-text-primary">
              {active.label}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-text-muted sm:text-base">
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
                className="flex items-start gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5 text-sm leading-relaxed text-text-primary"
              >
                <CheckCircle2
                  className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--accent-sage)]"
                  aria-hidden
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
