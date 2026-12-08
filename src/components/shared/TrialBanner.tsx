interface TrialBannerProps {
  daysRemaining: number | null
  storeName: string
}

/**
 * Aviso para el comerciante cuando su tienda sigue en periodo de prueba.
 * Se oculta solo cuando la tienda ya es de pago (ACTIVE).
 */
export function TrialBanner({ daysRemaining, storeName }: TrialBannerProps) {
  const days = daysRemaining ?? 0
  const isLastChance = days <= 3

  return (
    <div
      role="status"
      className={`rounded-xl border px-3.5 py-2.5 text-xs ${
        isLastChance
          ? 'border-red-200 bg-red-50 text-red-800'
          : 'border-amber-200 bg-amber-50 text-amber-900'
      }`}
    >
      <p className="font-bold">
        {isLastChance ? '⚠️ Últimos días de prueba' : '⏳ Periodo de prueba'}
        <span className="font-semibold"> · te quedan {days} día{days === 1 ? '' : 's'}</span>
      </p>
      <p className="mt-0.5 opacity-80">
        {isLastChance
          ? `Si tu prueba termina, el catálogo de ${storeName} se pausará automáticamente.`
          : `Disfruta ${storeName} sin costo. Activa tu plan antes de que termine la prueba para no pausar tu catálogo.`}
      </p>
    </div>
  )
}
