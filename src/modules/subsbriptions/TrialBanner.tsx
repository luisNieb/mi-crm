'use client'

import { TRIAL_DAYS } from './plans'

interface TrialBannerProps {
  storeName: string
  daysRemaining: number
}

export function TrialBanner({ storeName, daysRemaining }: TrialBannerProps) {
  const supportPhone =
    process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '5214450000000'
  const whatsappHref = `https://wa.me/${supportPhone}?text=${encodeURIComponent(
    `Hola, quiero activar el plan completo para mi tienda "${storeName}" en Catálogo Exprés IA.`
  )}`

  const isUrgent = daysRemaining <= 2

  return (
    <div
      className={`border-b px-4 py-2 text-xs ${
        isUrgent
          ? 'border-amber-200 bg-amber-50 text-amber-900'
          : 'border-indigo-100 bg-indigo-50/80 text-indigo-900'
      }`}
    >
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2">
        <p className="font-medium">
          {daysRemaining === 1
            ? `⏳ Hoy vence tu prueba gratuita de ${TRIAL_DAYS} días.`
            : `🎁 Te quedan ${daysRemaining} días de prueba gratuita.`}
        </p>
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-lg bg-gray-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-gray-800"
        >
          Activar plan ↗
        </a>
      </div>
    </div>
  )
}