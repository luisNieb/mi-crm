'use client'

import { CameraCaptureCard } from "@/src/components/shared/CameraCaptureCard"
import { ProductDraftEditor } from "@/src/components/shared/ProductDraftEditor"
import { VoiceRecorderCard } from "@/src/components/shared/VoiceRecorderCard"
import { Button } from "@/src/components/ui/Button"
import { useProductCreation } from "@/src/hooks/useProductCreation"
import { useVoiceRecorder } from "@/src/hooks/useVoiceRecorder"
import { getStoreLabels, StoreLabelInfo } from "@/src/lib/store-labels"

export function NuevoProductoClient({
  trackStock,
  storeInfo,
}: {
  trackStock: boolean
  storeInfo?: StoreLabelInfo | null
}) {
  const voice = useVoiceRecorder()
  const creation = useProductCreation(storeInfo?.businessType, trackStock)
  const { opt1, opt2, itemSingular } = getStoreLabels(storeInfo)

  return (
    <div className="flex flex-col gap-4 pb-6">
      <div>
        <h1 className="text-lg font-bold text-gray-900">
          Subir nuevo {itemSingular}
        </h1>
        <p className="text-xs text-gray-500">
          Toma una foto, dicta los datos y la IA armará la ficha por ti.
        </p>
      </div>

      {creation.error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {creation.error}
        </div>
      )}

      {creation.step === 'CAPTURE' && (
        <>
          <CameraCaptureCard
            itemLabel={itemSingular}
            previewUrl={creation.previewUrl}
            removeBg={creation.removeBg}
            onToggleRemoveBg={creation.setRemoveBg}
            onSelectFile={creation.handleSelectImage}
          />

          <VoiceRecorderCard
            storeInfo={storeInfo}
            isRecording={voice.isRecording}
            audioUrl={voice.audioUrl}
            durationSeconds={voice.durationSeconds}
            micError={voice.micError}
            textNote={creation.textNote}
            onTextNoteChange={creation.setTextNote}
            onStartRecording={voice.startRecording}
            onStopRecording={voice.stopRecording}
            onResetAudio={voice.resetAudio}
          />

          <Button
            type="button"
            fullWidth
            size="lg"
            disabled={!creation.imageFile || voice.isRecording}
            onClick={() => creation.analyzeWithAI(voice.audioBlob)}
          >
            ✨ Generar ficha con IA
          </Button>
        </>
      )}

      {creation.step === 'ANALYZING' && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white px-6 py-16 text-center shadow-2xs">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-900 border-t-transparent" />
          <h2 className="mt-4 text-base font-bold text-gray-900">
            Analizando {itemSingular} y nota de voz...
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Subiendo foto optimizada y extrayendo precios, {opt1.toLowerCase()} y{' '}
            {opt2.toLowerCase()} con Gemini.
          </p>
        </div>
      )}

      {creation.step === 'REVIEW' && creation.draft && creation.uploadedUrls && (
        <ProductDraftEditor
          imageUrl={creation.uploadedUrls.processedImage}
          secondaryPreviewUrl={creation.secondaryPreviewUrl}
          secondaryImageUrl={creation.secondaryImageUrl}
          isUploadingSecondary={creation.isUploadingSecondary}
          secondaryError={creation.secondaryError}
          onSelectSecondaryImage={(file) =>
            void creation.handleSelectSecondaryImage(file)
          }
          onRemoveSecondaryImage={creation.handleRemoveSecondaryImage}
          draft={creation.draft}
          isSaving={creation.isSaving}
          trackStock={trackStock}
          storeInfo={storeInfo}
          onChange={creation.setDraft}
          onBack={creation.handleBackToCapture}
          onPublish={(finalDraft, productTrackStock) =>
            creation.publishProduct(
              finalDraft,
              () => voice.resetAudio(),
              productTrackStock
            )
          }
        />
      )}
    </div>
  )
}
