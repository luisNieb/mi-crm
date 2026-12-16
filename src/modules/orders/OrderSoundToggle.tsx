'use client'

import { Play, Volume2, VolumeX } from 'lucide-react'

import { useOrderNotificationCenter } from './OrderNotificationsProvider'

interface OrderSoundToggleProps {
  className?: string
}

export function OrderSoundToggle({ className = '' }: OrderSoundToggleProps) {
  const {
    isSoundEnabled,
    needsAudioUnlock,
    toggleSound,
    playTestSound,
  } = useOrderNotificationCenter()

  return (
    <div
      className={`inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-gray-200 bg-white p-0.5 shadow-2xs ${className}`}
    >
      <button
        type="button"
        onClick={toggleSound}
        aria-pressed={isSoundEnabled}
        aria-label={
          isSoundEnabled
            ? 'Silenciar alerta de pedidos'
            : 'Activar alerta de pedidos'
        }
        title={
          isSoundEnabled
            ? needsAudioUnlock
              ? 'Sonido activado · toca para probar o silenciar'
              : 'Silenciar alerta de pedidos'
            : 'Activar sonido y probar timbre'
        }
        className={`relative inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition-colors ${
          isSoundEnabled
            ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
            : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
        }`}
      >
        {isSoundEnabled ? (
          <Volume2 className="h-3.5 w-3.5" aria-hidden />
        ) : (
          <VolumeX className="h-3.5 w-3.5" aria-hidden />
        )}
        {isSoundEnabled && needsAudioUnlock && (
          <span
            aria-hidden
            className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500"
          />
        )}
      </button>

      <button
        type="button"
        onClick={() => void playTestSound()}
        aria-label="Probar timbre de pedidos"
        title="Probar timbre"
        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-800"
      >
        <Play className="h-3 w-3" aria-hidden />
      </button>
    </div>
  )
}
