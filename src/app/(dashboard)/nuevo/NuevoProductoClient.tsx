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
  const { itemSingular } = getStoreLabels(storeInfo)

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

      {creation.bgWarning && creation.step !== 'CAPTURE' && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800"
        >
          {creation.bgWarning}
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
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white px-6 py-12 text-center shadow-2xs">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-900 border-t-transparent" />
          <h2 className="mt-4 text-base font-bold text-gray-900">
            Analizando {itemSingular} y nota de voz...
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            Extrayendo precios, variantes y extras mientras preparamos tu
            foto...
          </p>

          {creation.removeBg && (
            <div className="mt-5 w-full max-w-xs text-left">
              <div className="flex items-center justify-between text-[11px] font-semibold text-gray-600">
                <span>
                  {creation.bgWarning
                    ? 'Se conservará la foto original'
                    : creation.isRemovingBg
                      ? 'Mejorando imagen y recortando fondo...'
                      : 'Imagen lista'}
                </span>
                <span>{Math.min(100, Math.max(0, creation.bgProgress))}%</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full bg-gray-900 transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(0, creation.bgProgress))}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {creation.step === 'REVIEW' && creation.draft && creation.uploadedUrls && (
        <ProductDraftEditor
          imageUrl={
            creation.selectedMainImageUrl ||
            creation.uploadedUrls.processedImage
          }
          originalImageUrl={creation.uploadedUrls.originalImage}
          cutoutFallbackImageUrl={creation.uploadedUrls.cutoutFallbackImage}
          hasCutoutImage={creation.hasCutoutImage}
          useOriginalImage={creation.preferOriginalImage}
          onToggleImageVariant={creation.setPreferOriginalImage}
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
