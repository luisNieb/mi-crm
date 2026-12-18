import { Camera, QrCode, LayoutDashboard } from 'lucide-react'

const STEPS = [
  {
    number: '01',
    title: 'Sube tus fotos',
    description:
      'La IA redacta el título, la descripción y las variantes a partir de tu foto, y sugiere precios listos para publicar.',
    icon: Camera,
    accent: 'bg-[#E7F0EC] text-[#4E7A69] ring-[#4E7A69]/20',
  },
  {
    number: '02',
    title: 'Comparte tu enlace o QR',
    description:
      'Tu catálogo se abre en el navegador sin instalar apps. Tus clientes arman su pedido y lo envían directo a tu WhatsApp.',
    icon: QrCode,
    accent: 'bg-[#FBEAE3] text-[#C24D2B] ring-[#D95D39]/20',
  },
  {
    number: '03',
    title: 'Activa tu cuenta y vende',
    description:
      'Completa tu registro, empieza tu prueba gratuita y deja tu negocio listo para recibir pedidos desde el primer día.',
    icon: LayoutDashboard,
    accent: 'bg-[#F3EDE4] text-[#1B2A28] ring-[#E5DDD0]',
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
          <span className="text-xs font-black uppercase tracking-[0.18em] text-[#4E7A69]">
            Cómo funciona
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-[#1B2A28] sm:text-4xl">
            De una foto a tu catálogo publicado en tres pasos
          </h2>
          <p className="mt-4 text-base leading-relaxed text-[#526360]">
            Sin configuraciones complicadas ni equipo técnico. Empieza hoy y
            ten tu catálogo funcionando en minutos.
          </p>
        </div>

        <div className="relative mt-14">
          <div
            aria-hidden
            className="absolute left-[16%] right-[16%] top-10 hidden border-t-2 border-dashed border-[#E5DDD0] md:block"
          />
          <ol className="relative grid gap-6 md:grid-cols-3 md:gap-5">
            {STEPS.map((step) => {
              const Icon = step.icon
              return (
                <li
                  key={step.number}
                  className="relative flex flex-col rounded-3xl border border-[#E5DDD0] bg-white p-6 shadow-sm shadow-[#1B2A28]/5 transition-shadow hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`flex h-14 w-14 items-center justify-center rounded-2xl ring-1 ${step.accent}`}
                    >
                      <Icon className="h-6 w-6" aria-hidden />
                    </span>
                    <span className="text-4xl font-black text-[#E5DDD0]">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-extrabold tracking-tight text-[#1B2A28]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#526360]">
                    {step.description}
                  </p>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}
