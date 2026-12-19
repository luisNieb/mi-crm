'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Sparkles } from 'lucide-react'
import { StorePlan, SubscriptionStatus } from '@/src/generated/prisma'
import { useAdminPanel } from '@/src/hooks/useAdminPanel'
import {
  ASSISTANT_MESSAGE_ADDON_PACKS,
  type AssistantMessageAddonPack,
} from '@/src/modules/catalog-ai/catalog-ai.addon-packs'
import { Input } from '@/src/components/ui/Input'
import { Button } from '@/src/components/ui/Button'


export interface AdminStoreItem {
  id: string
  name: string
  slug: string
  businessType: string
  whatsappNumber: string | null
  status: SubscriptionStatus
  plan: StorePlan
  trialEndsAt: string | null
  trialDaysRemaining: number | null
  trialEnded: boolean
  viewsCount: number
  whatsappClicks: number
  productsCount: number
  ownerName: string | null
  ownerEmail: string
  createdAt: string
  assistantEnabled: boolean
  assistantMessagesUsed: number
  assistantMessageLimit: number
}

// Etiqueta y estilos del estado de suscripción de cada tienda
function getStoreStatusBadge(store: AdminStoreItem) {
  if (store.status === 'ACTIVE') {
    return {
      label: 'ACTIVA',
      className: 'bg-emerald-100 text-emerald-800',
    }
  }

  if (store.status === 'TRIAL') {
    if (store.trialEnded || (store.trialDaysRemaining ?? 0) <= 0) {
      return {
        label: 'PRUEBA VENCIDA',
        className: 'bg-red-100 text-red-700',
      }
    }

    return {
      label: `PRUEBA · ${store.trialDaysRemaining}d restantes`,
      className: 'bg-amber-100 text-amber-800',
    }
  }

  return {
    label: 'SUSPENDIDA',
    className: 'bg-red-100 text-red-700',
  }
}

// Formatea "2026-12-19T..." -> "19/12/2026" sin depender de la zona horaria
function formatTrialEnd(isoDate: string | null) {
  if (!isoDate) return null
  const [year, month, day] = isoDate.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

export interface AdminBannerItem {
  id: string
  name: string
  categoryHint: string
  imageUrl: string
  isActive: boolean
}

export function AdminDashboardClient({
  stores,
  banners,
}: {
  stores: AdminStoreItem[]
  banners: AdminBannerItem[]
}) {
  const admin = useAdminPanel()
  const fileRef = useRef<HTMLInputElement>(null)
  const [editingLimitStoreId, setEditingLimitStoreId] = useState<string | null>(
    null
  )
  const [limitDraft, setLimitDraft] = useState('')
  const [isSavingLimit, setIsSavingLimit] = useState(false)
  const [toppingUpTarget, setToppingUpTarget] = useState<{
    storeId: string
    pack: AssistantMessageAddonPack
  } | null>(null)
  const [limitOverrides, setLimitOverrides] = useState<
    Record<string, { limit: number; baseLimit: number }>
  >({})
  const [addonFeedbackByStore, setAddonFeedbackByStore] = useState<
    Record<string, { kind: 'success' | 'error'; message: string }>
  >({})

  const activeStoresCount = stores.filter((s) => s.status === 'ACTIVE').length
  const proStoresCount = stores.filter((s) => s.plan === 'PRO').length
  const totalViews = stores.reduce((acc, s) => acc + s.viewsCount, 0)
  const totalLeads = stores.reduce((acc, s) => acc + s.whatsappClicks, 0)

  const getDisplayedAssistantLimit = (store: AdminStoreItem): number => {
    const override = limitOverrides[store.id]
    return override && override.baseLimit === store.assistantMessageLimit
      ? override.limit
      : store.assistantMessageLimit
  }

  const startEditingLimit = (store: AdminStoreItem) => {
    setEditingLimitStoreId(store.id)
    setLimitDraft(String(getDisplayedAssistantLimit(store)))
  }

  const submitLimitUpdate = async (store: AdminStoreItem) => {
    const parsed = Number(limitDraft.trim())
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100000) {
      return
    }
    setIsSavingLimit(true)
    const ok = await admin.handleUpdateAssistantLimit(store.id, parsed)
    setIsSavingLimit(false)
    if (ok) {
      setLimitOverrides((prev) => ({
        ...prev,
        [store.id]: {
          limit: parsed,
          baseLimit: store.assistantMessageLimit,
        },
      }))
      setEditingLimitStoreId(null)
    }
  }

  const handleTopUpMessages = async (
    store: AdminStoreItem,
    pack: AssistantMessageAddonPack
  ) => {
    if (toppingUpTarget) return
    setToppingUpTarget({ storeId: store.id, pack })
    setAddonFeedbackByStore((prev) => {
      if (!prev[store.id]) return prev
      const next = { ...prev }
      delete next[store.id]
      return next
    })

    const result = await admin.handleAddAssistantMessages(store.id, pack)
    setToppingUpTarget(null)

    if ('error' in result) {
      setAddonFeedbackByStore((prev) => ({
        ...prev,
        [store.id]: { kind: 'error', message: result.error },
      }))
      return
    }

    setLimitOverrides((prev) => ({
      ...prev,
      [store.id]: {
        limit: result.monthlyMessageLimit,
        baseLimit: store.assistantMessageLimit,
      },
    }))
    setAddonFeedbackByStore((prev) => ({
      ...prev,
      [store.id]: {
        kind: 'success',
        message: `+${pack.toLocaleString('es-MX')} msgs aplicados · Nuevo límite: ${result.monthlyMessageLimit.toLocaleString('es-MX')}`,
      },
    }))
  }

  return (
    <div className="flex flex-col gap-6 pb-12">
      {/* KPIs Globales del SaaS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <span className="text-xs text-gray-500">Tiendas Activas</span>
          <p className="mt-1 text-2xl font-extrabold text-gray-900">
            {activeStoresCount} <span className="text-xs font-normal text-gray-500">/ {stores.length}</span>
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-indigo-600">
            {proStoresCount} en Plan Pro
          </p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <span className="text-xs text-gray-500">Banners Cloudinary</span>
          <p className="mt-1 text-2xl font-extrabold text-indigo-600">
            {banners.filter((b) => b.isActive).length}
          </p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <span className="text-xs text-gray-500">Visitas Totales</span>
          <p className="mt-1 text-2xl font-extrabold text-gray-900">
            {totalViews.toLocaleString('es-MX')}
          </p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
          <span className="text-xs text-gray-500">Pedidos WhatsApp</span>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">
            {totalLeads.toLocaleString('es-MX')}
          </p>
        </div>
      </div>

      {admin.error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          {admin.error}
        </div>
      )}

      {admin.successMsg && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800"
        >
          {admin.successMsg}
        </div>
      )}

      {/* SECCIÓN 1: Gestor de Banners en Cloudinary */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs flex flex-col gap-4">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            Galería de Banners Oficiales (Cloudinary)
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Sube fotografías horizontales (ej. 1200×400px). Aparecerán automáticamente en los ajustes de todos tus clientes.
          </p>
        </div>

        {/* Formulario para subir un nuevo banner */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-gray-100 bg-gray-50 p-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Nombre del banner"
            placeholder="Ej. Colección Otoño Boutique"
            value={admin.bannerName}
            onChange={(e) => admin.setBannerName(e.target.value)}
          />
          <Input
            label="Etiqueta / Giro"
            placeholder="Ej. Ropa y Moda"
            value={admin.categoryHint}
            onChange={(e) => admin.setCategoryHint(e.target.value)}
          />
          <div className="relative flex flex-col justify-end gap-1.5">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              aria-label="Seleccionar imagen del banner"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) admin.handleSelectBannerFile(file)
              }}
              className="sr-only"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => fileRef.current?.click()}
            >
              {admin.previewUrl ? 'Cambiar imagen' : 'Elegir imagen'}
            </Button>
          </div>
        </div>

        {admin.previewUrl && (
          <div className="flex flex-col gap-3 rounded-xl border border-gray-200 p-3">
            <div className="relative h-28 w-full overflow-hidden rounded-lg bg-gray-900">
              <img
                src={admin.previewUrl}
                alt="Vista previa"
                className="h-full w-full object-cover opacity-80"
              />
              <div className="absolute inset-0 flex items-center px-4 text-white">
                <div>
                  <p className="text-sm font-extrabold">{admin.bannerName || 'Nombre de Tienda'}</p>
                  <span className="text-[11px] bg-black/40 px-2 py-0.5 rounded">
                    Vista previa con filtro oscuro
                  </span>
                </div>
              </div>
            </div>
            <Button
              type="button"
              isLoading={admin.isUploading}
              onClick={admin.handleUploadNewBanner}
            >
              Subir a Cloudinary y publicar banner
            </Button>
          </div>
        )}

        {/* Listado de banners subidos */}
        {banners.length === 0 ? (
          <p className="text-xs text-gray-500 italic">
            Aún no has subido banners personalizados a Cloudinary.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {banners.map((banner) => (
              <div
                key={banner.id}
                className={`overflow-hidden rounded-xl border ${
                  banner.isActive ? 'border-gray-200' : 'border-gray-200 opacity-55'
                }`}
              >
                <div className="relative h-24 w-full bg-gray-100">
                  <Image
                    src={banner.imageUrl}
                    alt={banner.name}
                    fill
                    sizes="(min-width: 640px) 33vw, 100vw"
                    className="object-cover"
                  />
                  <span className="absolute top-2 left-2 rounded bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                    {banner.categoryHint}
                  </span>
                </div>
                <div className="p-2.5 flex items-center justify-between gap-2 bg-white">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-gray-900">
                      {banner.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {banner.isActive ? 'Visible para clientes' : 'Oculto'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={admin.isPending}
                      onClick={() =>
                        admin.handleToggleBanner(banner.id, !banner.isActive)
                      }
                      className="min-h-9 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 cursor-pointer"
                    >
                      {banner.isActive ? 'Ocultar' : 'Activar'}
                    </button>
                    <button
                      type="button"
                      disabled={admin.isPending}
                      onClick={() => admin.handleDeleteBanner(banner.id)}
                      aria-label={`Eliminar banner ${banner.name}`}
                      className="min-h-9 min-w-9 rounded-lg border border-red-100 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 cursor-pointer"
                    >
                      <span aria-hidden="true">✕</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECCIÓN 2: Directorio de Clientes Activos */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs flex flex-col gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">
            Clientes y Tiendas Registradas ({stores.length})
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Monitorea actividad, productos publicados y estado de suscripción de cada comercio.
          </p>
        </div>

        <div className="flex flex-col divide-y divide-gray-100">
          {stores.map((store) => {
            const badge = getStoreStatusBadge(store)
            const trialEnd = formatTrialEnd(store.trialEndsAt)
            const isEditingLimit = editingLimitStoreId === store.id
            const displayedLimit = getDisplayedAssistantLimit(store)
            const addonFeedback = addonFeedbackByStore[store.id]
            const isRowToppingUp = toppingUpTarget?.storeId === store.id
            const parsedDraft = Number(limitDraft.trim())
            const isDraftValid =
              limitDraft.trim() !== '' &&
              Number.isInteger(parsedDraft) &&
              parsedDraft >= 0 &&
              parsedDraft <= 100000

            return (
              <div
                key={store.id}
                className="flex flex-col justify-between gap-3 py-3.5 lg:flex-row lg:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/${store.slug}`}
                      target="_blank"
                      className="truncate rounded text-sm font-bold text-gray-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2"
                    >
                      {store.name} ↗
                    </Link>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        store.plan === 'PRO'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {store.plan === 'PRO' ? 'PRO' : 'BÁSICO'}
                    </span>
                    {store.plan === 'PRO' ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          store.assistantEnabled
                            ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Sparkles className="h-2.5 w-2.5" aria-hidden />
                        {store.assistantEnabled ? 'IA Activa' : 'IA Pausada'} ·{' '}
                        {store.assistantMessagesUsed.toLocaleString('es-MX')} /{' '}
                        {displayedLimit.toLocaleString('es-MX')} msgs
                      </span>
                    ) : (
                      <span className="rounded-full bg-gray-50 px-2 py-0.5 text-xs font-medium text-gray-500">
                        IA: Solo Pro
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Dueño: {store.ownerName} ({store.ownerEmail}) · WhatsApp:{' '}
                    {store.whatsappNumber?.trim() || 'No configurado'}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {store.productsCount} productos · {store.viewsCount} visitas · {store.whatsappClicks} pedidos WA
                    {store.status === 'TRIAL' && trialEnd && (
                      <> · Prueba termina: {trialEnd}</>
                    )}
                  </p>

                  {addonFeedback && (
                    <p
                      role={addonFeedback.kind === 'error' ? 'alert' : 'status'}
                      aria-live={
                        addonFeedback.kind === 'error' ? undefined : 'polite'
                      }
                      className={`mt-1.5 text-[11px] font-semibold ${
                        addonFeedback.kind === 'error'
                          ? 'text-red-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {addonFeedback.kind === 'success' ? '✓ ' : ''}
                      {addonFeedback.message}
                    </p>
                  )}

                  {isEditingLimit && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-2">
                      <label
                        htmlFor={`limit-input-${store.id}`}
                        className="text-[11px] font-semibold text-indigo-900"
                      >
                        Límite mensual IA:
                      </label>
                      <input
                        id={`limit-input-${store.id}`}
                        type="number"
                        min={0}
                        max={100000}
                        step={50}
                        value={limitDraft}
                        onChange={(e) => setLimitDraft(e.target.value)}
                        className="h-9 w-24 rounded-lg border border-indigo-300 bg-white px-2 text-xs font-semibold text-gray-900 focus:border-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                      />
                      <Button
                        type="button"
                        size="sm"
                        isLoading={isSavingLimit}
                        disabled={!isDraftValid || isSavingLimit || isRowToppingUp}
                        onClick={() => void submitLimitUpdate(store)}
                      >
                        Guardar
                      </Button>
                      <button
                        type="button"
                        disabled={isSavingLimit}
                        onClick={() => setEditingLimitStoreId(null)}
                        className="min-h-9 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {store.plan === 'PRO' &&
                    ASSISTANT_MESSAGE_ADDON_PACKS.map((pack) => {
                      const isPackLoading =
                        isRowToppingUp && toppingUpTarget?.pack === pack
                      return (
                        <Button
                          key={pack}
                          type="button"
                          size="sm"
                          variant="outline"
                          isLoading={isPackLoading}
                          disabled={
                            admin.isPending || isSavingLimit || isRowToppingUp
                          }
                          onClick={() => void handleTopUpMessages(store, pack)}
                          title={`Sumar +${pack.toLocaleString('es-MX')} mensajes IA este mes`}
                        >
                          +{pack.toLocaleString('es-MX')}
                        </Button>
                      )
                    })}
                  {store.plan === 'PRO' && !isEditingLimit && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={admin.isPending || isSavingLimit || isRowToppingUp}
                      onClick={() => startEditingLimit(store)}
                    >
                      Cupo IA
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={admin.isPending || isSavingLimit || isRowToppingUp}
                    onClick={() =>
                      admin.handleToggleStorePlan(
                        store.id,
                        store.plan === 'PRO' ? 'BASIC' : 'PRO'
                      )
                    }
                  >
                    {store.plan === 'PRO' ? 'Quitar Pro' : 'Activar Pro'}
                  </Button>
                  <select
                    aria-label={`Estado de suscripción para ${store.name}`}
                    value={store.status}
                    disabled={admin.isPending || isSavingLimit || isRowToppingUp}
                    onChange={(e) =>
                      admin.handleToggleStoreStatus(
                        store.id,
                        e.target.value as SubscriptionStatus
                      )
                    }
                    className="h-9 min-h-9 cursor-pointer rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-semibold text-gray-800 focus:border-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 focus-visible:ring-offset-2 disabled:opacity-50"
                  >
                    <option value="TRIAL">Prueba</option>
                    <option value="ACTIVE">Activa</option>
                    <option value="SUSPENDED">Suspendida</option>
                  </select>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}