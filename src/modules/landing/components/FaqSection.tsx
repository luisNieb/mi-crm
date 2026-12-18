import { ChevronDown } from 'lucide-react'
import {
  MONTHLY_PLAN_PRICE_MXN,
  TRIAL_DAYS,
} from '@/src/modules/subsbriptions/plans'

const formattedMonthlyPrice = MONTHLY_PLAN_PRICE_MXN.toLocaleString('es-MX')

const FAQS = [
  {
    question: '¿Necesito instalar alguna aplicación?',
    answer:
      'No. Catálogo Exprés IA funciona desde el navegador de tu celular, computadora o tablet. Solo entra a tu panel, sube tus productos y comparte tu enlace.',
  },
  {
    question: '¿Mis clientes tienen que descargar una app?',
    answer:
      'No. Tus clientes abren tu enlace o escanean tu código QR en cualquier navegador, arman su pedido y lo envían directo a tu WhatsApp. Para la tarjeta de lealtad tampoco necesitan instalar nada: reciben una imagen PNG lista para guardar.',
  },
  {
    question: '¿Cobran comisiones por venta o por pedido?',
    answer:
      'No cobramos comisiones por venta ni por pedido. Solo pagas tu plan mensual si decides continuar después de la prueba gratuita. Lo que vendas por WhatsApp, mostrador o mesas es tuyo.',
  },
  {
    question: `¿Por qué tiene un costo mensual después de los ${TRIAL_DAYS} días gratis?`,
    answer: `Tu catálogo en línea, inventario, punto de venta, mesas y tarjetas de lealtad operan en la nube las 24 horas para que tus clientes puedan pedir en cualquier momento. En lugar de cobrarte hasta un 30% de comisión por cada venta como otras plataformas, manejamos una cuota fija de $${formattedMonthlyPrice} MXN al mes (menos de $10 pesos al día) para que toda tu ganancia se quede en tu negocio.`,
  },
  {
    question: '¿La plataforma incluye repartidores para los envíos a domicilio?',
    answer:
      'No. La logística, costos y tiempos de entrega son operados directamente por tu negocio con tus propios repartidores. Catálogo Exprés IA se encarga de recibir el pedido organizado con la dirección y referencias del cliente, y si es un cliente frecuente con tarjeta de lealtad, su compra suma sellos o puntos automáticamente.',
  },
  {
    question: '¿Sirve para restaurantes, cafeterías, ropa y comercio local?',
    answer:
      'Sí. El sistema adapta etiquetas, inventario y operación según tu giro: productos preparados sin stock y mesas para comida; tallas, colores y mayoreo para ropa o calzado; horarios, recepción de pedidos a domicilio y sellos para abarrotes, repostería y comercio local.',
  },
  {
    question: `¿Cómo funciona la prueba gratuita de ${TRIAL_DAYS} días?`,
    answer: `Al crear tu cuenta tienes acceso completo durante ${TRIAL_DAYS} días: catálogo listo para publicar, POS, mesas, inventario, lealtad y caja. No necesitas tarjeta de crédito y puedes dejar todo configurado desde el primer día.`,
  },
  {
    question: '¿Qué pasa cuando termina la prueba?',
    answer:
      'Si no activas tu plan, tu catálogo se pausa automáticamente y deja de ser visible para tus clientes, pero tus productos, ventas y configuración siguen guardados. Solo pide la activación de tu plan mensual para volver a publicarlo.',
  },
  {
    question: '¿Puedo usar el sistema en mostrador y también en mesas?',
    answer:
      'Sí. Desde el mismo panel puedes vender en mostrador con el POS, abrir mesas, enviar rondas a cocina o barra, generar pre-cuenta y dividir la cuenta. Todo alimenta el mismo inventario, la caja y el programa de lealtad.',
  },
  {
    question: '¿Recibo soporte si tengo dudas para configurar mi catálogo?',
    answer:
      'Sí. Puedes contactar a soporte por WhatsApp para resolver dudas de configuración, activar tu plan o ayudarte a cargar tus primeros productos.',
  },
]

export function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-20 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="text-xs font-black uppercase tracking-[0.18em] text-[#4E7A69]">
            Preguntas frecuentes
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-[#1B2A28] sm:text-4xl">
            Todo lo que necesitas saber antes de empezar
          </h2>
        </div>

        <div className="mt-10 space-y-3">
          {FAQS.map((faq) => (
            <details
              key={faq.question}
              className="group rounded-2xl border border-[#E5DDD0] bg-[#FAF7F2] px-5 shadow-sm shadow-[#1B2A28]/5 open:border-[#4E7A69]/30 open:bg-white"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-sm font-bold text-[#1B2A28] sm:text-base [&::-webkit-details-marker]:hidden">
                {faq.question}
                <ChevronDown
                  className="h-4.5 w-4.5 shrink-0 text-[#526360] transition-transform group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <p className="border-t border-[#E5DDD0] pb-4 pt-3 text-sm leading-relaxed text-[#526360]">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
