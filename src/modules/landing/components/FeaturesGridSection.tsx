import {
  Boxes,
  CreditCard,
  FileSpreadsheet,
  Gift,
  LayoutGrid,
  MapPin,
  Megaphone,
  Share2,
  Sparkles,
  Store,
  Ticket,
  UtensilsCrossed,
} from 'lucide-react'

const MARKETING_TOOLS = [
  {
    title: 'Textos listos para tus redes sociales',
    description:
      'Obtén mensajes persuasivos redactados automáticamente para publicar en Facebook, Instagram y estados de WhatsApp.',
    icon: Megaphone,
  },
  {
    title: 'Cupones personalizados',
    description:
      'Crea códigos de descuento por porcentaje o monto fijo y aplícalos directamente en el carrito web de tus clientes.',
    icon: Ticket,
  },
  {
    title: 'Flyers promocionales listos para compartir',
    description:
      'Genera imágenes promocionales en PNG con tus productos y cupones para difundir en grupos de WhatsApp e historias.',
    icon: Share2,
  },
]

const FEATURES = [
  {
    title: 'Catálogo Rápido y Profesional',
    description:
      'Sube una foto y el sistema sugiere automáticamente el nombre, descripción y variantes para que publiques sin escribir de más. También recibe pedidos con dirección y referencias del cliente.',
    icon: Sparkles,
    accent: 'bg-emerald-50 text-emerald-700',
  },
  {
    title: 'POS Mostrador',
    description:
      'Vende en segundos con búsqueda rápida, cobro en efectivo, tarjeta o transferencia y actualización inmediata de stock.',
    icon: Store,
    accent: 'bg-sky-50 text-sky-700',
  },
  {
    title: 'Salón y Mesas',
    description:
      'Organiza mesas, envía rondas a cocina o barra, genera pre-cuenta y divide la cuenta entre varios comensales.',
    icon: UtensilsCrossed,
    accent: 'bg-orange-50 text-orange-700',
  },
  {
    title: 'Inventario Selectivo',
    description:
      'Controla stock solo donde importa: tallas, colores o bebidas embotelladas, sin frenar los productos preparados.',
    icon: Boxes,
    accent: 'bg-violet-50 text-violet-700',
  },
  {
    title: 'Lealtad con Tarjeta Digital PNG',
    description:
      'Suma sellos o puntos automáticamente, comparte una tarjeta digital PNG y autocompleta la dirección de envío de tus clientes frecuentes.',
    icon: Gift,
    accent: 'bg-rose-50 text-rose-700',
  },
  {
    title: 'Cortes de Caja + Excel CSV',
    description:
      'Abre y cierra turnos con arqueo de efectivo y descarga tus ventas del día en CSV compatible con Excel.',
    icon: FileSpreadsheet,
    accent: 'bg-amber-50 text-amber-700',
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
          <span className="text-xs font-black uppercase tracking-[0.18em] text-emerald-600">
            Todo en un solo panel
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
            Las herramientas que tu negocio usa todos los días
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Catálogo, punto de venta, mesas, inventario, lealtad y caja
            trabajando con la misma información, sin comisiones por pedido.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <article
                key={feature.title}
                className="group rounded-3xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-900/5 transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
              >
                <span
                  className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl ${feature.accent}`}
                >
                  <Icon className="h-5.5 w-5.5" aria-hidden />
                </span>
                <h3 className="mt-5 text-base font-extrabold tracking-tight text-slate-950">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {feature.description}
                </p>
              </article>
            )
          })}
        </div>

        {/* Bloque prominente de marketing y promociones */}
        <div className="mt-8 overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-6 shadow-sm shadow-emerald-900/5 sm:p-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-white">
              <Megaphone className="h-3.5 w-3.5" aria-hidden />
              Marketing incluido
            </span>
            <h3 className="mt-3 text-2xl font-black tracking-tight text-slate-950">
              Atrae más clientes sin diseñar ni escribir desde cero
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Además de vender, tu sistema te ayuda a promocionar productos,
              lanzar descuentos y mantener activas tus redes sociales.
            </p>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {MARKETING_TOOLS.map((tool) => {
              const Icon = tool.icon
              return (
                <article
                  key={tool.title}
                  className="rounded-2xl border border-white bg-white/85 p-5 shadow-sm shadow-slate-900/5"
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h4 className="mt-3 text-sm font-extrabold tracking-tight text-slate-950">
                    {tool.title}
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {tool.description}
                  </p>
                </article>
              )
            })}
          </div>
        </div>

        {/* Alcance real de los envíos a domicilio */}
        <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-5 sm:flex-row sm:items-start">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-emerald-700 ring-1 ring-slate-200">
            <MapPin className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-slate-950">
              Pedidos a domicilio con el reparto de tu negocio
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
              La logística y entrega a domicilio son responsabilidad directa de
              cada negocio con su propio reparto. Catálogo Exprés IA gestiona
              únicamente la recepción del pedido con la dirección y referencias
              estructuradas del cliente, y autocompleta esos datos cuando es un
              cliente frecuente con tarjeta de lealtad.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs font-semibold text-slate-600">
          <span className="inline-flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-emerald-600" aria-hidden />
            Panel desde cualquier navegador
          </span>
          <span className="inline-flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-emerald-600" aria-hidden />
            0% comisiones por venta
          </span>
          <span className="inline-flex items-center gap-2">
            <Gift className="h-4 w-4 text-emerald-600" aria-hidden />
            Clientes sin descargar app
          </span>
          <span className="inline-flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-600" aria-hidden />
            Envíos con el reparto de tu negocio
          </span>
        </div>
      </div>
    </section>
  )
}
