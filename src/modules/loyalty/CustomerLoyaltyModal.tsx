'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  ChevronDown,
  CreditCard,
  Download,
  Gift,
  MapPin,
  Phone,
  User,
  X,
} from 'lucide-react'

import { downloadLoyaltyCardPng } from './card-canvas'
import {
  calculateLoyaltyProgress,
  getRewardSummary,
  loyaltyUnitLabel,
} from './loyalty.progress'
import type { LoyaltyType } from './loyalty.types'
import { useCustomerLoyalty } from './useCustomerLoyalty'

interface CustomerLoyaltyModalProps {
  storeSlug: string
  storeName: string
  primaryColor: string
  loyaltyType: LoyaltyType
  loyaltyTarget: number
  rewardDescription: string | null
  rewardDiscount: number
  hasDelivery: boolean
  /** Estilo del botón disparador: sobre foto/degradado oscuro o sobre superficie clara. */
  triggerVariant?: 'overlay' | 'surface'
}

export function CustomerLoyaltyModal({
  storeSlug,
  storeName,
  primaryColor,
  loyaltyType,
  loyaltyTarget,
  rewardDescription,
  rewardDiscount,
  hasDelivery,
  triggerVariant = 'overlay',
}: CustomerLoyaltyModalProps) {
  const l = useCustomerLoyalty({ storeSlug, hasDelivery })
  const [isDownloading, setIsDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)

  const handleDownload = async () => {
    if (!l.customer || isDownloading) return
    setDownloadError(null)
    setIsDownloading(true)
    try {
      await downloadLoyaltyCardPng({
        storeName,
        primaryColor,
        loyaltyType,
        loyaltyTarget,
        rewardDescription,
        rewardDiscount,
        customer: l.customer,
      })
    } catch (error) {
      setDownloadError(
        error instanceof Error
          ? error.message
          : 'No se pudo guardar la tarjeta.'
      )
    } finally {
      setIsDownloading(false)
    }
  }

  const handleClose = () => {
    setProfileOpen(false)
    setDownloadError(null)
    l.closeModal()
  }

  const progress = l.customer
    ? calculateLoyaltyProgress({
        loyaltyType,
        target: loyaltyTarget,
        stampsCount: l.customer.stampsCount,
        pointsBalance: l.customer.pointsBalance,
      })
    : null

  const rewardSummary = getRewardSummary({
    loyaltyType,
    rewardDescription,
    rewardDiscount,
  })

  return (
    <>
      <button
        type="button"
        onClick={l.openModal}
        aria-haspopup="dialog"
        className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold shadow-xs backdrop-blur-sm transition-colors ${
          triggerVariant === 'surface'
            ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            : 'border-white/35 bg-white/15 text-white hover:bg-white/25'
        }`}
      >
        <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
        Mi Tarjeta
      </button>

      {l.isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Mi Tarjeta"
        >
          <button
            type="button"
            aria-label="Cerrar tarjeta"
            onClick={handleClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm cursor-default"
          />

          <div className="relative flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Programa de lealtad
                </p>
                <h2 className="truncate text-base font-extrabold text-gray-900">
                  {storeName}
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4">
              {l.error && (
                <p
                  role="alert"
                  className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                >
                  {l.error}
                </p>
              )}

              {l.info && !l.error && (
                <p className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  ✓ {l.info}
                </p>
              )}

              {l.step === 'phone' && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    void l.submitPhone()
                  }}
                  className="flex flex-col gap-3"
                >
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">
                      Consulta tu tarjeta
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      Ingresa tu número de teléfono a 10 dígitos para ver tus
                      sellos o puntos.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="loyalty-phone"
                      className="mb-1 block text-[11px] font-semibold text-gray-600"
                    >
                      Teléfono (10 dígitos)
                    </label>
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                        aria-hidden="true"
                      />
                      <input
                        id="loyalty-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={l.phone}
                        onChange={(event) => l.setPhone(event.target.value)}
                        placeholder="Ej. 5512345678"
                        className="h-11 w-full rounded-xl border border-gray-300 bg-white pl-9 pr-3 text-sm font-semibold text-gray-900 placeholder:font-normal placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={l.isSubmitting}
                    style={{ backgroundColor: primaryColor }}
                    className="inline-flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {l.isSubmitting ? 'Consultando...' : 'Ver mi tarjeta'}
                  </button>
                </form>
              )}

              {l.step === 'register' && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault()
                    void l.registerCustomer()
                  }}
                  className="flex flex-col gap-3"
                >
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">
                      Crea tu tarjeta digital
                    </h3>
                    <p className="mt-1 text-xs text-gray-500">
                      No encontramos una tarjeta con este teléfono. Completa tus
                      datos para empezar a acumular.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="loyalty-register-name"
                      className="mb-1 block text-[11px] font-semibold text-gray-600"
                    >
                      Nombre *
                    </label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                        aria-hidden="true"
                      />
                      <input
                        id="loyalty-register-name"
                        type="text"
                        autoComplete="name"
                        value={l.name}
                        onChange={(event) => l.setName(event.target.value)}
                        placeholder="Ej. Ana Pérez"
                        className="h-11 w-full rounded-xl border border-gray-300 bg-white pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="loyalty-register-phone"
                      className="mb-1 block text-[11px] font-semibold text-gray-600"
                    >
                      Teléfono (10 dígitos) *
                    </label>
                    <input
                      id="loyalty-register-phone"
                      type="tel"
                      inputMode="tel"
                      value={l.phone}
                      readOnly
                      className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-gray-700"
                    />
                    <button
                      type="button"
                      onClick={l.backToPhone}
                      className="mt-1 text-[11px] font-semibold text-gray-500 underline cursor-pointer"
                    >
                      Cambiar teléfono
                    </button>
                  </div>

                  {hasDelivery && (
                    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3">
                      <p className="mb-2 text-[11px] font-semibold text-gray-600">
                        Guarda tu dirección para tus próximos pedidos a
                        domicilio
                      </p>
                      <div className="flex flex-col gap-2.5">
                        <div>
                          <label
                            htmlFor="loyalty-register-address"
                            className="mb-1 block text-[11px] font-semibold text-gray-600"
                          >
                            Dirección de entrega (opcional)
                          </label>
                          <div className="relative">
                            <MapPin
                              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                              aria-hidden="true"
                            />
                            <input
                              id="loyalty-register-address"
                              type="text"
                              value={l.deliveryAddress}
                              onChange={(event) =>
                                l.setDeliveryAddress(event.target.value)
                              }
                              placeholder="Ej. Av. Juárez #123, Morelia, Mich."
                              className="h-10 w-full rounded-xl border border-gray-300 bg-white pl-9 pr-3 text-xs text-gray-900 placeholder:text-gray-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="loyalty-register-references"
                            className="mb-1 block text-[11px] font-semibold text-gray-600"
                          >
                            Referencias (opcional)
                          </label>
                          <input
                            id="loyalty-register-references"
                            type="text"
                            value={l.deliveryReferences}
                            onChange={(event) =>
                              l.setDeliveryReferences(event.target.value)
                            }
                            placeholder="Ej. Portón azul frente al parque"
                            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={l.isSubmitting}
                    style={{ backgroundColor: primaryColor }}
                    className="inline-flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {l.isSubmitting ? 'Creando tarjeta...' : 'Crear mi tarjeta'}
                  </button>
                </form>
              )}

              {l.step === 'card' && l.customer && progress && (
                <div className="flex flex-col gap-4">
                  {/* Tarjeta digital estilizada */}
                  <div
                    className="relative overflow-hidden rounded-3xl p-5 text-white shadow-xl"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(135deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,0.42) 100%)',
                      }}
                    />
                    <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-white/10" />
                    <div className="pointer-events-none absolute -bottom-20 -left-10 h-52 w-52 rounded-full bg-black/10" />

                    <div className="relative">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-white/70">
                            Tarjeta de lealtad
                          </p>
                          <h3 className="truncate text-lg font-extrabold">
                            {storeName}
                          </h3>
                        </div>
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20">
                          <Gift className="h-4 w-4" aria-hidden="true" />
                        </div>
                      </div>

                      <div className="mt-5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-white/65">
                          Titular
                        </p>
                        <p className="mt-0.5 truncate text-xl font-extrabold">
                          {l.customer.name}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-white/80">
                          Tel. {l.customer.phone}
                        </p>
                      </div>

                      <div className="mt-5 rounded-2xl border border-white/20 bg-white/10 p-3.5 backdrop-blur-sm">
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-white/70">
                            Mi progreso
                          </span>
                          <span className="text-[11px] font-extrabold">
                            {Math.min(progress.current, progress.target)} de{' '}
                            {progress.target}{' '}
                            {progress.type === 'STAMPS' ? 'sellos' : 'puntos'}
                          </span>
                        </div>

                        {progress.type === 'STAMPS' ? (
                          progress.target <= 60 ? (
                            <div
                              className="grid gap-1.5"
                              style={{
                                gridTemplateColumns: `repeat(${
                                  progress.target <= 10 ? 5 : 10
                                }, minmax(0, 1fr))`,
                              }}
                            >
                              {Array.from({ length: progress.target }).map(
                                (_, index) => {
                                  const filled =
                                    index <
                                    Math.min(progress.current, progress.target)
                                  return (
                                    <div
                                      key={index}
                                      className={`flex aspect-square items-center justify-center rounded-lg border ${
                                        filled
                                          ? 'border-white bg-white text-gray-900'
                                          : 'border-white/25 bg-white/10 text-transparent'
                                      }`}
                                    >
                                      <Check
                                        className="h-3.5 w-3.5"
                                        strokeWidth={3}
                                        aria-hidden="true"
                                      />
                                    </div>
                                  )
                                }
                              )}
                            </div>
                          ) : (
                            <div className="h-3 w-full overflow-hidden rounded-full bg-white/20">
                              <div
                                className="h-full rounded-full bg-white"
                                style={{
                                  width: `${Math.round(progress.ratio * 100)}%`,
                                }}
                              />
                            </div>
                          )
                        ) : (
                          <div>
                            <div className="h-3 w-full overflow-hidden rounded-full bg-white/20">
                              <div
                                className="h-full rounded-full bg-white transition-all"
                                style={{
                                  width: `${Math.round(progress.ratio * 100)}%`,
                                }}
                              />
                            </div>
                            <p className="mt-2 text-[11px] font-medium text-white/80">
                              {progress.current} puntos acumulados
                            </p>
                          </div>
                        )}

                        <div className="mt-3 border-t border-white/15 pt-3">
                          {progress.isRewardReady ? (
                            <p className="flex items-center gap-1.5 text-xs font-extrabold text-amber-200">
                              <Gift className="h-4 w-4" aria-hidden="true" />
                              ¡Tu recompensa está lista!
                            </p>
                          ) : (
                            <p className="text-xs font-semibold text-white/90">
                              Te faltan {progress.remaining}{' '}
                              {loyaltyUnitLabel(
                                progress.type,
                                progress.remaining
                              )}{' '}
                              para tu recompensa
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-white/75">
                            <span className="font-bold text-white/90">
                              Recompensa:
                            </span>{' '}
                            {rewardSummary}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    disabled={isDownloading}
                    style={{ backgroundColor: primaryColor }}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {isDownloading
                      ? 'Generando PNG...'
                      : 'Guardar tarjeta PNG'}
                  </button>

                  {downloadError && (
                    <p className="text-[11px] font-medium text-red-600">
                      {downloadError}
                    </p>
                  )}

                  {/* Sección colapsable de datos */}
                  <div className="rounded-2xl border border-gray-200 bg-gray-50">
                    <button
                      type="button"
                      onClick={() => setProfileOpen((previous) => !previous)}
                      aria-expanded={profileOpen}
                      className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left cursor-pointer"
                    >
                      <span className="text-xs font-bold text-gray-800">
                        Mis datos de envío
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-gray-500 transition-transform ${
                          profileOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {profileOpen && (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault()
                          void l.saveProfile()
                        }}
                        className="flex flex-col gap-3 border-t border-gray-200 px-4 py-3"
                      >
                        <div>
                          <label
                            htmlFor="loyalty-profile-name"
                            className="mb-1 block text-[11px] font-semibold text-gray-600"
                          >
                            Nombre
                          </label>
                          <input
                            id="loyalty-profile-name"
                            type="text"
                            value={l.name}
                            onChange={(event) => l.setName(event.target.value)}
                            className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900"
                          />
                        </div>

                        {hasDelivery && (
                          <>
                            <div>
                              <label
                                htmlFor="loyalty-profile-address"
                                className="mb-1 block text-[11px] font-semibold text-gray-600"
                              >
                                Dirección de entrega
                              </label>
                              <input
                                id="loyalty-profile-address"
                                type="text"
                                value={l.deliveryAddress}
                                onChange={(event) =>
                                  l.setDeliveryAddress(event.target.value)
                                }
                                placeholder="Ej. Av. Juárez #123, Morelia, Mich."
                                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="loyalty-profile-references"
                                className="mb-1 block text-[11px] font-semibold text-gray-600"
                              >
                                Referencias
                              </label>
                              <input
                                id="loyalty-profile-references"
                                type="text"
                                value={l.deliveryReferences}
                                onChange={(event) =>
                                  l.setDeliveryReferences(event.target.value)
                                }
                                placeholder="Ej. Portón azul frente al parque"
                                className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400"
                              />
                            </div>
                          </>
                        )}

                        <button
                          type="submit"
                          disabled={l.isSavingProfile}
                          className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-gray-900 px-4 text-xs font-bold text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          {l.isSavingProfile
                            ? 'Guardando...'
                            : 'Guardar mis datos'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>,
          document.body
        )}
    </>
  )
}
