import { Camera, QrCode, LayoutDashboard } from 'lucide-react'

const STEPS = [
  {
    number: '01',
    title: 'Sube tus fotos y publica en segundos',
    description:
      'El sistema redacta automáticamente el título, la descripción y las variantes (color, talla, tamaño) a partir de tu foto, y sugiere precios listos para vender.',
    icon: Camera,
    accent: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  {
    number: '02',
    title: 'Comparte tu enlace o QR',
    description:
      'Tu catálogo público se abre en el navegador, sin instalar apps. Tus clientes arman su pedido y lo envían directo a tu WhatsApp.',
    icon: QrCode,
    accent: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  {
    number: '03',
    title: 'Opera todo en tiempo real',
    description:
      'Cobra en mostrador, toma pedidos en mesas con rondas a cocina, controla inventario, cierra caja y suma sellos de lealtad.',
    icon: LayoutDashboard,
    accent: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
]

export function HowItWorksSection() {
  return (
    <section
      id="como-funciona"
      className="scroll-mt-20 bg-white py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-black uppercase tracking-[0.18em] text-emerald-600">
            Cómo funciona
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
            De una foto a una venta cobrada en tres pasos
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Sin configuraciones complicadas ni equipo técnico. Empieza hoy y
            ten tu catálogo y tu punto de venta funcionando en el mismo lugar.
          </p>
        </div>

        <ol className="relative mt-14 grid gap-6 md:grid-cols-3 md:gap-5">
          <div
            aria-hidden
            className="absolute left-[16%] right-[16%] top-10 hidden border-t-2 border-dashed border-slate-200 md:block"
          />
          {STEPS.map((step) => {
            const Icon = step.icon
            return (
              <li
                key={step.number}
                className="relative flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-900/5 transition-shadow hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`flex h-14 w-14 items-center justify-center rounded-2xl ring-1 ${step.accent}`}
                  >
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <span className="text-4xl font-black text-slate-100">
                    {step.number}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-extrabold tracking-tight text-slate-950">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {step.description}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
