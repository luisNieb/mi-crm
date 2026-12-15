import { Boxes, FileSpreadsheet, Gift, Store, UtensilsCrossed } from 'lucide-react'

const FEATURES = [
  {
    title: 'Mostrador / POS',
    description:
      'Cobra en segundos con búsqueda rápida, pago en efectivo, tarjeta o transferencia y actualización inmediata del stock.',
    icon: Store,
    accent: 'bg-[#E7F0EC] text-[#4E7A69]',
  },
  {
    title: 'Mesas y Comandas',
    description:
      'Organiza mesas, envía rondas a cocina o barra con alerta sonora, genera la pre-cuenta y divide la cuenta entre comensales.',
    icon: UtensilsCrossed,
    accent: 'bg-[#FBEAE3] text-[#C24D2B]',
  },
  {
    title: 'Tarjeta de Sellos',
    description:
      'Suma sellos automáticamente en cada compra y comparte la tarjeta digital PNG de tus clientes frecuentes, sin que descarguen una app.',
    icon: Gift,
    accent: 'bg-[#F3EDE4] text-[#1B2A28]',
  },
  {
    title: 'Control de Caja e Inventario',
    description:
      'Controla stock por talla, color o bebida embotellada, y cierra turnos con arqueo de efectivo y exportación a Excel CSV.',
    icon: Boxes,
    accent: 'bg-[#E7F0EC] text-[#4E7A69]',
  },
]

export function FeaturesGridSection() {
  return (
    <section
      id="funciones"
      className="scroll-mt-20 bg-white py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-black uppercase tracking-[0.18em] text-[#4E7A69]">
            Operación diaria
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-[#1B2A28] sm:text-4xl">
            Las herramientas internas de tu negocio
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#526360]">
            Mostrador, mesas, lealtad, inventario y caja trabajando con la misma
            información en tiempo real.
          </p>
        </div>

        <div className="mx-auto mt-14 grid max-w-4xl gap-5 sm:grid-cols-2">
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <article
                key={feature.title}
                className="group rounded-3xl border border-[#E5DDD0] bg-white p-6 shadow-sm shadow-[#1B2A28]/5 transition-all hover:-translate-y-0.5 hover:border-[#4E7A69]/35 hover:shadow-md"
              >
                <span
                  className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl ${feature.accent}`}
                >
                  <Icon className="h-5.5 w-5.5" aria-hidden />
                </span>
                <h3 className="mt-5 text-base font-extrabold tracking-tight text-[#1B2A28]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#526360]">
                  {feature.description}
                </p>
              </article>
            )
          })}
        </div>

        <div className="mx-auto mt-8 flex max-w-4xl items-start gap-3 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] px-5 py-4 text-sm text-[#526360]">
          <FileSpreadsheet
            className="mt-0.5 h-5 w-5 shrink-0 text-[#4E7A69]"
            aria-hidden
          />
          <p>
            Todo lo que cobras en mostrador o mesas se refleja al momento en
            inventario, caja y sellos de lealtad.
          </p>
        </div>
      </div>
    </section>
  )
}
