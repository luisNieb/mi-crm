import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { MONTHLY_PLAN_PRICE_MXN, TRIAL_DAYS } from '@/src/modules/subsbriptions/plans'

const PLAN_CONDITIONS = [
  '0% de comisiones por venta o pedido',
  'Sin contrato ni plazos forzosos',
  'Tus productos se conservan si pausas tu catálogo',
]

export function PricingSection() {
  const monthlyPrice = MONTHLY_PLAN_PRICE_MXN.toLocaleString('es-MX')

  return (
    <section
      id="planes"
      className="scroll-mt-20 bg-surface-subtle py-20 sm:py-24"
    >
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-black uppercase tracking-[0.18em] text-[var(--accent-sage)]">
            Después de la prueba
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-text-primary sm:text-4xl">
            Un solo plan mensual para seguir vendiendo
          </h2>
          <p className="mt-4 text-base leading-relaxed text-text-muted">
            Cuando terminen tus {TRIAL_DAYS} días gratis, continúa con acceso
            completo por una tarifa plana, clara y sin comisiones por venta.
          </p>
        </div>

        <article className="mx-auto mt-12 max-w-2xl rounded-[2rem] border border-border bg-white p-7 shadow-xl shadow-[#1B2A28]/5 sm:p-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <span className="inline-flex items-center rounded-full bg-accent-sage-soft px-3 py-1 text-[11px] font-black uppercase tracking-wide text-[var(--accent-sage)]">
                Plan mensual
              </span>
              <h3 className="mt-4 text-xl font-extrabold tracking-tight text-text-primary sm:text-2xl">
                Tu negocio activo, mes a mes
              </h3>
            </div>
          </div>

          <div className="mt-7 flex items-end gap-1.5 border-y border-border py-6">
            <span className="text-5xl font-black tracking-tight text-text-primary sm:text-6xl">
              ${monthlyPrice}
            </span>
            <span className="pb-2 text-sm font-semibold text-text-muted">
              MXN / mes
            </span>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-text-muted sm:text-base">
            Incluye acceso completo a todo lo que ya probaste durante tus{' '}
            {TRIAL_DAYS} días gratis, con una cuota fija que se adapta a tu
            negocio.
          </p>

          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            {PLAN_CONDITIONS.map((condition) => (
              <li
                key={condition}
                className="flex items-start gap-2 rounded-2xl bg-surface px-3.5 py-3 text-xs font-medium leading-relaxed text-text-primary"
              >
                <Check
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-sage)]"
                  aria-hidden
                />
                <span>{condition}</span>
              </li>
            ))}
          </ul>

          <Link
            href="/register"
            className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-primary px-5 py-3.5 text-sm font-extrabold text-brand-primary-fg shadow-lg shadow-[#C24D2B]/20 transition-transform hover:-translate-y-0.5 hover:bg-brand-primary-hover sm:text-base"
          >
            Comenzar prueba de {TRIAL_DAYS} días
            <ArrowRight className="h-4.5 w-4.5" aria-hidden />
          </Link>
          <p className="mt-3 text-center text-[11px] text-text-muted">
            Sin tarjeta de crédito · Cancela cuando quieras
          </p>
        </article>
      </div>
    </section>
  )
}
