'use client'

import { Button } from "../ui/Button"
import { getStoreLabels, StoreLabelInfo } from "../../lib/store-labels"



interface VoiceRecorderCardProps {
  storeInfo?: StoreLabelInfo | null
  isRecording: boolean
  audioUrl: string | null
  durationSeconds: number
  micError: string | null
  textNote: string
  onTextNoteChange: (val: string) => void
  onStartRecording: () => void
  onStopRecording: () => void
  onResetAudio: () => void
}

function formatSeconds(sec: number) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${s < 10 ? '0' : ''}${s}`
}

export function VoiceRecorderCard({
  storeInfo,
  isRecording,
  audioUrl,
  durationSeconds,
  micError,
  textNote,
  onTextNoteChange,
  onStartRecording,
  onStopRecording,
  onResetAudio,
}: VoiceRecorderCardProps) {
  const { opt1, opt2, retailLabel, wholesaleLabel, isFood } =
    getStoreLabels(storeInfo)

  const example = isFood
    ? `Frappé de fresa, 65 ${retailLabel.toLowerCase()}, 110 ${wholesaleLabel.toLowerCase()}, en 12 oz y 16 oz`
    : `Conjunto licra colombiana, 280 ${retailLabel.toLowerCase()}, 220 ${wholesaleLabel.toLowerCase()}, en negro y rosa, ${opt2.toLowerCase()} chica, mediana y grande`

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-3">
      <div>
        <h2 className="text-sm font-bold text-gray-900">
          2. Dicta precios, {opt1.toLowerCase()} y {opt2.toLowerCase()}
        </h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Ej: &ldquo;{example}&rdquo;
        </p>
      </div>

      {micError && (
        <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
          {micError}
        </p>
      )}

      {/* Control de Micrófono */}
      {!audioUrl ? (
        <button
          type="button"
          onClick={isRecording ? onStopRecording : onStartRecording}
          className={`flex h-16 items-center justify-center gap-3 rounded-2xl font-semibold text-sm transition-all cursor-pointer select-none ${
            isRecording
              ? 'bg-red-600 text-white animate-pulse shadow-md'
              : 'bg-gray-900 text-white hover:bg-gray-800 active:scale-[0.98]'
          }`}
        >
          <span className="text-xl">{isRecording ? '⏹️' : '🎙️'}</span>
          <span>
            {isRecording
              ? `Grabando (${formatSeconds(durationSeconds)}) — Toca para terminar`
              : 'Grabar nota de voz'}
          </span>
        </button>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
          <audio src={audioUrl} controls className="h-9 flex-1" />
          <Button type="button" size="sm" variant="ghost" onClick={onResetAudio}>
            Borrar
          </Button>
        </div>
      )}

      {/* Campo de texto complementario o alternativo */}
      <textarea
        rows={2}
        placeholder={`O escribe aquí notas adicionales (precio, ${opt1.toLowerCase()}, ${opt2.toLowerCase()})...`}
        value={textNote}
        onChange={(e) => onTextNoteChange(e.target.value)}
        className="w-full rounded-xl border border-gray-300 bg-white p-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
      />
    </section>
  )
}