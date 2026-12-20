'use client'

import { useState } from 'react'
import {
  CalendarDays,
  Clock,
  ExternalLink,
  Info,
  MapPin,
  MessageCircle,
  Music2,
  Tag,
  X,
} from 'lucide-react'
import {
  BUSINESS_HOURS_DAY_NAMES,
  type StoreScheduleStatus,
  type WeeklyBusinessHours,
} from '@/src/modules/storefront/business-hours'
import {
  getSurfaceThemeClasses,
  normalizeStoreNameColor,
  normalizeSurfaceTheme,
  type SurfaceTheme,
} from '@/src/modules/catalog/brand-theme'
import type { CatalogHeaderStyle } from '@/src/modules/catalog/header-styles'
import { CustomerLoyaltyModal } from '@/src/modules/loyalty/CustomerLoyaltyModal'
import type { LoyaltyProgramConfig } from '@/src/modules/loyalty/loyalty.types'
import { EventReservationModal } from '@/src/modules/events/components/EventReservationModal'
import type { PublicEventsConfig } from '@/src/modules/events/event.types'

export interface CatalogHeaderStoreInfo {
  name: string
  logoUrl: string | null
  address: string | null
  shippingInfo: string | null
  whatsappEnabled: boolean
  whatsappNumber: string | null
  instagramUrl: string | null
  facebookUrl: string | null
  tiktokUrl: string | null
  businessHours: WeeklyBusinessHours | null
  schedule: StoreScheduleStatus
  wholesaleBannerText: string
}

interface CatalogHeaderProps {
  headerStyle: CatalogHeaderStyle
  coverUrl: string | null
  storeNameColor?: string | null
  tagline: string | null
  surfaceTheme: SurfaceTheme
  primaryColor: string
  storeSlug: string
  store: CatalogHeaderStoreInfo
  loyalty: LoyaltyProgramConfig
  events?: PublicEventsConfig
  hasDelivery: boolean
}

const BUSINESS_HOURS_DISPLAY_ORDER = ['1', '2', '3', '4', '5', '6', '0'] as const

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase() || 'TI'
  )
}

function getCoverStyle(
  coverUrl: string | null,
  primaryColor: string,
  variant: 'floating' | 'hero' = 'hero'
): React.CSSProperties {
  if (coverUrl) {
    return {
      backgroundImage: `url("${coverUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  }

  if (variant === 'floating') {
    // Respaldo luminoso: color de marca mezclado con un tono cálido claro para
    // que la cabecera se sienta acogedora antes de subir una foto de portada.
    return {
      backgroundColor: '#fdf6ec',
      backgroundImage: [
        'radial-gradient(120% 140% at 12% 0%, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 62%)',
        `linear-gradient(120deg, color-mix(in srgb, var(--brand-primary, ${primaryColor}) 52%, #fff4e6) 0%, color-mix(in srgb, var(--brand-primary, ${primaryColor}) 28%, #ffffff) 100%)`,
      ].join(', '),
    }
  }

  return {
    backgroundImage: `linear-gradient(135deg, var(--brand-primary, ${primaryColor}) 0%, #1B2A28 100%)`,
  }
}

function StoreLogo({
  name,
  logoUrl,
  className,
  textClassName = 'text-lg',
}: {
  name: string
  logoUrl: string | null
  className: string
  textClassName?: string
}) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={name}
        className={`shrink-0 bg-white object-cover ${className}`}
      />
    )
  }

  return (
    <div
      style={{
        backgroundColor: 'var(--brand-primary, #111827)',
        color: 'var(--brand-primary-fg, #ffffff)',
      }}
      className={`flex shrink-0 items-center justify-center font-extrabold uppercase ${textClassName} ${className}`}
    >
      {getInitials(name)}
    </div>
  )
}

function StatusPill({
  schedule,
  variant,
  isDark,
}: {
  schedule: StoreScheduleStatus
  variant: 'surface' | 'overlay'
  isDark: boolean
}) {
  if (!schedule.hasSchedule || !schedule.statusLabel) return null

  if (variant === 'overlay') {
    return (
      <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-white/25 bg-white/15 px-2.5 py-1 text-[10px] font-extrabold text-white backdrop-blur-sm">
        <span
          aria-hidden
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            schedule.isOpen ? 'bg-emerald-300' : 'bg-amber-300'
          }`}
        />
        <span className="truncate">{schedule.statusLabel}</span>
      </span>
    )
  }

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
        schedule.isOpen
          ? isDark
            ? 'bg-emerald-500/15 text-emerald-300'
            : 'bg-emerald-100 text-emerald-800'
          : isDark
            ? 'bg-amber-500/15 text-amber-300'
            : 'bg-amber-100 text-amber-800'
      }`}
    >
      <span
        aria-hidden
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
          schedule.isOpen ? 'bg-emerald-500' : 'bg-amber-500'
        }`}
      />
      <span className="truncate">{schedule.statusLabel}</span>
    </span>
  )
}

function InfoTrigger({
  onClick,
  variant,
  className = '',
}: {
  onClick: () => void
  variant: 'surface' | 'overlay'
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Ver información del negocio"
      title="Información del negocio"
      className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${
        variant === 'overlay'
          ? 'border border-white/25 bg-white/15 text-white backdrop-blur-sm hover:bg-white/25'
          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
      } ${className}`}
    >
      <Info className="h-4 w-4" aria-hidden />
    </button>
  )
}

function ActionPill({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof MapPin
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur-sm transition-colors hover:bg-white/25"
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </button>
  )
}

function StoreInfoDialog({
  isOpen,
  onClose,
  store,
  theme,
}: {
  isOpen: boolean
  onClose: () => void
  store: CatalogHeaderStoreInfo
  theme: ReturnType<typeof getSurfaceThemeClasses>
}) {
  if (!isOpen) return null

  const whatsappNumber = store.whatsappNumber?.trim()
  const showWhatsApp = store.whatsappEnabled && Boolean(whatsappNumber)
  const whatsappHref = showWhatsApp
    ? `https://wa.me/${whatsappNumber?.replace(/\D/g, '')}`
    : null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Información de ${store.name}`}
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4"
    >
      <button
        type="button"
        aria-label="Cerrar información del negocio"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />

      <div
        className={`relative max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border p-5 shadow-2xl sm:rounded-3xl ${theme.panel} ${theme.border}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[11px] font-black uppercase tracking-[0.16em] ${theme.muted}`}>
              Información del negocio
            </p>
            <h2 className={`mt-1 truncate text-xl font-extrabold ${theme.heading}`}>
              {store.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className={`inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors ${theme.closeButton}`}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {store.address && (
            <div className={`flex items-start gap-3 rounded-2xl border p-3.5 ${theme.cardSoft}`}>
              <MapPin className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${theme.muted}`} aria-hidden />
              <div>
                <p className={`text-xs font-bold ${theme.heading}`}>Ubicación</p>
                <p className={`mt-0.5 text-sm leading-relaxed ${theme.body}`}>
                  {store.address}
                </p>
              </div>
            </div>
          )}

          {store.businessHours && (
            <div className={`rounded-2xl border p-3.5 ${theme.cardSoft}`}>
              <div className="flex items-center justify-between gap-3">
                <p className={`inline-flex items-center gap-1.5 text-xs font-bold ${theme.heading}`}>
                  <Clock className="h-4 w-4" aria-hidden />
                  Horarios
                </p>
                {store.schedule.statusLabel && (
                  <StatusPill
                    schedule={store.schedule}
                    variant="surface"
                    isDark={theme.isDark}
                  />
                )}
              </div>
              <dl className="mt-3 space-y-1.5">
                {BUSINESS_HOURS_DISPLAY_ORDER.map((dayKey) => {
                  const day = store.businessHours?.[dayKey]
                  if (!day) return null
                  return (
                    <div
                      key={dayKey}
                      className={`flex items-center justify-between gap-3 text-xs ${theme.body}`}
                    >
                      <dt>{BUSINESS_HOURS_DAY_NAMES[dayKey]}</dt>
                      <dd className="font-semibold">
                        {day.enabled ? `${day.open} – ${day.close}` : 'Cerrado'}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </div>
          )}

          {store.shippingInfo && (
            <div className={`flex items-start gap-3 rounded-2xl border p-3.5 ${theme.cardSoft}`}>
              <Tag className={`mt-0.5 h-4.5 w-4.5 shrink-0 ${theme.muted}`} aria-hidden />
              <div>
                <p className={`text-xs font-bold ${theme.heading}`}>Envíos</p>
                <p className={`mt-0.5 text-sm leading-relaxed ${theme.body}`}>
                  {store.shippingInfo}
                </p>
              </div>
            </div>
          )}

          <div className={`rounded-2xl border p-3.5 ${theme.cardSoft}`}>
            <p className={`text-xs font-bold ${theme.heading}`}>Mayoreo</p>
            <p className={`mt-0.5 text-sm leading-relaxed ${theme.body}`}>
              {store.wholesaleBannerText}
            </p>
          </div>

          {(store.instagramUrl || store.facebookUrl || store.tiktokUrl) && (
            <div className="flex flex-wrap gap-2">
              {store.instagramUrl && (
                <a
                  href={store.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${theme.chip}`}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  Instagram
                </a>
              )}
              {store.facebookUrl && (
                <a
                  href={store.facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${theme.chip}`}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  Facebook
                </a>
              )}
              {store.tiktokUrl && (
                <a
                  href={store.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${theme.chip}`}
                >
                  <Music2 className="h-3.5 w-3.5" aria-hidden />
                  TikTok
                </a>
              )}
            </div>
          )}

          {showWhatsApp && whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--brand-primary-fg)',
              }}
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              Escribir por WhatsApp
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

export function CatalogHeader({
  headerStyle,
  coverUrl,
  storeNameColor = null,
  tagline,
  surfaceTheme,
  primaryColor,
  storeSlug,
  store,
  loyalty,
  events,
  hasDelivery,
}: CatalogHeaderProps) {
  const [isInfoOpen, setIsInfoOpen] = useState(false)
  const [isEventModalOpen, setIsEventModalOpen] = useState(false)
  const normalizedTheme = normalizeSurfaceTheme(surfaceTheme)
  const theme = getSurfaceThemeClasses(normalizedTheme)
  const coverStyle = getCoverStyle(coverUrl, primaryColor)
  const floatingCoverStyle = getCoverStyle(coverUrl, primaryColor, 'floating')
  const normalizedTagline = tagline?.trim() || null
  const customStoreNameColor = normalizeStoreNameColor(storeNameColor)
  const customStoreNameStyle = customStoreNameColor
    ? { color: customStoreNameColor }
    : undefined

  const loyaltyButton = loyalty.loyaltyEnabled ? (
    <CustomerLoyaltyModal
      storeSlug={storeSlug}
      storeName={store.name}
      primaryColor={primaryColor}
      loyaltyType={loyalty.loyaltyType}
      loyaltyTarget={loyalty.loyaltyTarget}
      rewardDescription={loyalty.loyaltyRewardDescription}
      rewardDiscount={loyalty.loyaltyRewardDiscount}
      hasDelivery={hasDelivery}
      triggerVariant={theme.isDark ? 'overlay' : 'surface'}
    />
  ) : null

  const infoDialog = (
    <StoreInfoDialog
      isOpen={isInfoOpen}
      onClose={() => setIsInfoOpen(false)}
      store={store}
      theme={theme}
    />
  )

  const eventTriggerOverlay =
    events?.eventsEnabled ? (
      <ActionPill
        icon={CalendarDays}
        label="Reservar evento"
        onClick={() => setIsEventModalOpen(true)}
      />
    ) : null

  const eventTriggerSurface =
    events?.eventsEnabled ? (
      <button
        type="button"
        onClick={() => setIsEventModalOpen(true)}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border-strong bg-surface-elevated px-3 py-1.5 text-xs font-semibold text-text-primary transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        <CalendarDays className="h-3.5 w-3.5 text-text-muted" aria-hidden />
        <span>Reservar evento</span>
      </button>
    ) : null

  const eventReservationModal =
    events?.eventsEnabled ? (
      <EventReservationModal
        isOpen={isEventModalOpen}
        onClose={() => setIsEventModalOpen(false)}
        storeSlug={storeSlug}
        storeName={store.name}
        config={events}
      />
    ) : null

  if (headerStyle === 'hero') {
    return (
      <>
        <header className="relative overflow-hidden">
          <div className="relative h-48 w-full sm:h-60" style={coverStyle}>
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/25 to-transparent"
            />
            <div className="absolute inset-0 flex items-end">
              <div className="mx-auto w-full max-w-4xl px-4 pb-5 sm:pb-6">
                <div className="flex items-end gap-3">
                  <StoreLogo
                    name={store.name}
                    logoUrl={store.logoUrl}
                    className="h-16 w-16 rounded-2xl border-2 border-white/70 shadow-lg sm:h-20 sm:w-20"
                    textClassName="text-lg sm:text-xl"
                  />
                  <div className="min-w-0 flex-1 pb-0.5">
                    <h1
                      style={customStoreNameStyle}
                      className={`truncate text-2xl font-extrabold tracking-tight sm:text-3xl ${
                        customStoreNameColor ? '' : 'text-white'
                      }`}
                    >
                      {store.name}
                    </h1>
                    {normalizedTagline && (
                      <p className="mt-1 line-clamp-2 text-sm font-medium text-white/85">
                        {normalizedTagline}
                      </p>
                    )}
                  </div>
                  {loyaltyButton && (
                    <div className="hidden shrink-0 sm:block">
                      {loyaltyButton}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <StatusPill
                    schedule={store.schedule}
                    variant="overlay"
                    isDark
                  />
                  {store.address && (
                    <ActionPill
                      icon={MapPin}
                      label="Ubicación"
                      onClick={() => setIsInfoOpen(true)}
                    />
                  )}
                  {store.businessHours && (
                    <ActionPill
                      icon={Clock}
                      label="Horarios"
                      onClick={() => setIsInfoOpen(true)}
                    />
                  )}
                  {eventTriggerOverlay}
                  <InfoTrigger
                    onClick={() => setIsInfoOpen(true)}
                    variant="overlay"
                  />
                </div>

                {loyaltyButton && (
                  <div className="mt-3 sm:hidden">{loyaltyButton}</div>
                )}
              </div>
            </div>
          </div>
        </header>
        {infoDialog}
        {eventReservationModal}
      </>
    )
  }

  if (headerStyle === 'floating') {
    return (
      <>
        <header className={`border-b ${theme.border} ${theme.panel}`}>
          <div
            className="relative z-0 h-36 w-full overflow-hidden sm:h-48"
            style={floatingCoverStyle}
          >
            <div
              aria-hidden
              className={`absolute inset-0 ${
                coverUrl
                  ? 'bg-gradient-to-t from-black/60 via-black/25 to-transparent'
                  : 'bg-gradient-to-t from-black/10 via-transparent to-white/10'
              }`}
            />
            <InfoTrigger
              onClick={() => setIsInfoOpen(true)}
              variant="overlay"
              className="absolute right-4 top-4"
            />
          </div>

          <div className="mx-auto max-w-4xl px-4 pb-4">
            <div className="relative z-10 -mt-10 flex items-end gap-3 sm:-mt-12">
              <StoreLogo
                name={store.name}
                logoUrl={store.logoUrl}
                className={`h-20 w-20 rounded-full shadow-lg ring-4 sm:h-24 sm:w-24 ${
                  theme.isDark ? 'ring-slate-900' : 'ring-white'
                }`}
                textClassName="text-xl sm:text-2xl"
              />
              <div className="min-w-0 flex-1 pb-1">
                <h1
                  style={customStoreNameStyle}
                  className={`truncate text-xl font-extrabold tracking-tight sm:text-2xl ${
                    customStoreNameColor ? '' : theme.heading
                  }`}
                >
                  {store.name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <StatusPill
                    schedule={store.schedule}
                    variant="surface"
                    isDark={theme.isDark}
                  />
                  {eventTriggerSurface}
                  {loyaltyButton}
                </div>
              </div>
            </div>
          </div>
        </header>
        {infoDialog}
        {eventReservationModal}
      </>
    )
  }

  return (
    <>
      <header className={`border-b ${theme.border} ${theme.panel}`}>
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-4 py-4">
          <StoreLogo
            name={store.name}
            logoUrl={store.logoUrl}
            className={`h-12 w-12 rounded-2xl border ${
              theme.isDark ? 'border-slate-700' : 'border-slate-200'
            }`}
            textClassName="text-base"
          />
          <div className="min-w-0 flex-1">
            <h1
              style={customStoreNameStyle}
              className={`truncate text-lg font-extrabold tracking-tight ${
                customStoreNameColor ? '' : theme.heading
              }`}
            >
              {store.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <StatusPill
                schedule={store.schedule}
                variant="surface"
                isDark={theme.isDark}
              />
              {eventTriggerSurface && (
                <div className="sm:hidden">{eventTriggerSurface}</div>
              )}
            </div>
          </div>
          {eventTriggerSurface && (
            <div className="hidden sm:block">{eventTriggerSurface}</div>
          )}
          {loyaltyButton}
          <InfoTrigger
            onClick={() => setIsInfoOpen(true)}
            variant="surface"
          />
        </div>
      </header>
      {infoDialog}
      {eventReservationModal}
    </>
  )
}
