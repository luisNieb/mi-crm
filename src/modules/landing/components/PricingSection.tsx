import Link from 'next/link'
import {
  ArrowRight,
  Check,
  Gift,
  Megaphone,
  Percent,
  Smartphone,
  Sparkles,
  Store,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react'
import { MONTHLY_PLAN_PRICE_MXN, TRIAL_DAYS } from '@/src/modules/subsbriptions/plans'

const INCLUDED_FEATURES = [
  'Catálogo público rápido y profesional con pedidos por WhatsApp',
  'POS de mostrador y control de inventario selectivo',
  'Salón y mesas con rondas y cuenta dividida',
  'Cortes de caja y exportación a Excel CSV',
  'Programa de lealtad con tarjeta digital PNG',
  'Recepción de pedidos a domicilio con dirección y referencias (reparto por tu negocio)',
]

export function PricingSection() {
  const monthlyPrice = MONTHLY_PLAN_PRICE_MXN.toLocaleString('es-MX')

  return (
    <section
      id="planes"
      className="scroll-mt-20 bg-slate-950 py-20 text-white sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-black uppercase tracking-[0.18em] text-emerald-300">
            Planes transparentes
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
            Empieza gratis y decide sin letras chiquitas
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            Prueba todas las funciones durante {TRIAL_DAYS} días. Después
            continúa con un solo plan mensual y cero comisiones por pedido.
          </p>
        </div>

        <div className="mx-auto mt-14 grid max-w-4xl gap-6 lg:grid-cols-2">
          {/* Prueba gratuita */}
          <article className="relative flex flex-col rounded-3xl border border-emerald-400/40 bg-gradient-to-b from-emerald-400/15 to-white/5 p-7 shadow-xl shadow-emerald-950/30">
            <span className="absolute right-5 top-5 inline-flex items-center gap-1 rounded-full bg-emerald-400 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-slate-950">
              <Sparkles className="h-3 w-3" aria-hidden />
              Ideal para empezar
            </span>
            <h3 className="text-lg font-extrabold">Prueba Gratuita de {TRIAL_DAYS} Días</h3>
            <p className="mt-2 text-sm text-slate-300">
              Todas las funciones incluidas, sin tarjeta de crédito.
            </p>

            <div className="mt-6 flex items-end gap-1.5">
              <span className="text-5xl font-black tracking-tight">$0</span>
              <span className="pb-1.5 text-sm font-semibold text-slate-300">
                / {TRIAL_DAYS} días
              </span>
            </div>

            <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-200">
              {INCLUDED_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <Link
              href="/register"
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-5 py-3.5 text-sm font-extrabold text-slate-950 transition-colors hover:bg-emerald-300"
            >
              Comenzar prueba de {TRIAL_DAYS} días
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <p className="mt-3 text-center text-[11px] text-slate-400">
              Sin tarjeta de crédito · Cancela cuando quieras
            </p>
          </article>

          {/* Plan mensual */}
          <article className="flex flex-col rounded-3xl border border-white/10 bg-white/[0.04] p-7 backdrop-blur-sm">
            <h3 className="text-lg font-extrabold">Plan Mensual</h3>
            <p className="mt-2 text-sm text-slate-300">
              Para seguir vendiendo con tu catálogo siempre activo.
            </p>

            <div className="mt-6 flex items-end gap-1.5">
              <span className="text-5xl font-black tracking-tight">
                ${monthlyPrice}
              </span>
              <span className="pb-1.5 text-sm font-semibold text-slate-300">
                MXN / mes
              </span>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-emerald-200 sm:text-sm">
              Empieza hoy con 5 días gratis con acceso total · Cancela cuando
              quieras sin plazos forzosos.
            </p>

            <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-200">
              {INCLUDED_FEATURES.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
                  <span>{feature}</span>
                </li>
              ))}
              <li className="flex items-start gap-2.5 font-semibold text-white">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
                <span>0% comisiones por venta o pedido</span>
              </li>
            </ul>

            <Link
              href="/register"
              className="mt-7 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-5 py-3.5 text-sm font-extrabold text-slate-950 transition-colors hover:bg-emerald-300"
            >
              Probar 5 días gratis ahora
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <p className="mt-3 text-center text-[11px] text-slate-400">
              Tus productos se conservan aunque pause tu catálogo
            </p>
          </article>
        </div>

        {/* Bloque de valor y retorno de inversión */}
        <div className="mx-auto mt-16 max-w-5xl">
          <div className="text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-emerald-200">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden />
              Valor real para tu negocio
            </span>
            <h3 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">
              ¿Por qué $199 al mes es la mejor inversión para tu negocio?
            </h3>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Una cuota fija, clara y pensada para que cada venta se quede
              contigo, no para quitarle margen a tu negocio.
            </p>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-2">
            {/* Pilar 1 */}
            <article className="flex flex-col rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-7">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/15 text-emerald-300">
                  <TrendingUp className="h-5 w-5" aria-hidden />
                </span>
                <h4 className="text-base font-extrabold leading-snug text-white sm:text-lg">
                  1. Menos de $10 pesos al día (se paga solo con 2 ventas)
                </h4>
              </div>
              <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-300">
                No es un gasto fijo: es una herramienta que produce ventas. Con
                que cierres 2 o 3 pedidos en todo el mes gracias a tu catálogo
                en línea, tus flyers o tus cupones, tu suscripción ya quedó
                cubierta. El resto del mes es ganancia limpia para tu caja.
              </p>
              <div className="mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm font-bold text-emerald-200">
                $199 al mes ≈ menos de $10 pesos al día
              </div>
            </article>

            {/* Pilar 2 */}
            <article className="flex flex-col rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-7">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-300">
                  <Percent className="h-5 w-5" aria-hidden />
                </span>
                <h4 className="text-base font-extrabold leading-snug text-white sm:text-lg">
                  2. 0% de comisiones por venta vs. plataformas tradicionales
                </h4>
              </div>

              <div className="mt-5 flex-1 space-y-3">
                <div className="rounded-2xl border border-red-400/20 bg-red-400/[0.07] p-4">
                  <p className="text-xs font-black uppercase tracking-wide text-red-300">
                    Apps tradicionales de pedidos
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                    Te cobran entre{' '}
                    <strong className="font-bold text-white">
                      25% y 35% de comisión por cada venta
                    </strong>{' '}
                    (si vendes $10,000 MXN, te quitan hasta $3,500 MXN cada
                    mes).
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4">
                  <p className="text-xs font-black uppercase tracking-wide text-emerald-300">
                    Catálogo Exprés IA
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                    <strong className="font-bold text-white">
                      Tarifa plana de $199 MXN/mes y $0 de comisión
                    </strong>
                    . Vendas $5,000 o $50,000 MXN, toda la venta entra íntegra
                    a tu negocio.
                  </p>
                </div>
              </div>
            </article>

            {/* Pilar 3 */}
            <article className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 sm:p-7 lg:col-span-2">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                  <Sparkles className="h-5 w-5" aria-hidden />
                </span>
                <h4 className="text-base font-extrabold leading-snug text-white sm:text-lg">
                  3. 4 herramientas en un solo pago (sin comprar equipos caros)
                </h4>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                  <Store className="h-5 w-5 text-emerald-300" aria-hidden />
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                    Catálogo web con pedidos por WhatsApp y autollenado de
                    dirección.
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                  <UtensilsCrossed
                    className="h-5 w-5 text-orange-300"
                    aria-hidden
                  />
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                    Punto de venta para mostrador y control de mesas con cuenta
                    dividida.
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                  <Gift className="h-5 w-5 text-rose-300" aria-hidden />
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                    Programa de lealtad con tarjeta digital de sellos o puntos.
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                  <Megaphone
                    className="h-5 w-5 text-sky-300"
                    aria-hidden
                  />
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
                    Generador de flyers promocionales, cupones y textos listos
                    para redes sociales.
                  </p>
                </div>
              </div>

              <p className="mt-5 flex items-start gap-2.5 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3.5 text-sm font-semibold leading-relaxed text-emerald-100">
                <Smartphone
                  className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-300"
                  aria-hidden
                />
                Funciona en el celular, tablet o computadora que ya tienes, con
                respaldo en la nube las 24 horas.
              </p>
            </article>
          </div>
        </div>

        <p className="mx-auto mt-8 max-w-2xl text-center text-xs leading-relaxed text-slate-400">
          Precios en pesos mexicanos (MXN). No cobramos comisión por cada venta
          ni por recibir pedidos por WhatsApp. El periodo de prueba incluye
          acceso completo durante {TRIAL_DAYS} días.
        </p>
      </div>
    </section>
  )
}
