'use client'

import { useRef, useState, useTransition } from 'react'
import { BusinessType, WholesaleRuleType } from '../generated/prisma'
import {
  normalizeCardVariant,
  type CardVariant,
} from '../modules/catalog/card-variants'
import {
  DEFAULT_BG_PATTERN,
  DEFAULT_BG_PATTERN_COLOR,
  DEFAULT_BG_PATTERN_INTENSITY,
  normalizeCatalogPattern,
  normalizePatternHexColor,
  normalizePatternIntensity,
  type CatalogPattern,
  type PatternIntensity,
} from '../modules/catalog/background-patterns'
import {
  DEFAULT_BRAND_COLOR,
  normalizeBrandColor,
  normalizeMobileColumns,
  normalizeStoreNameColor,
  normalizeSurfaceTheme,
  type MobileColumns,
  type SurfaceTheme,
} from '../modules/catalog/brand-theme'
import {
  normalizeCatalogHeaderStyle,
  type CatalogHeaderStyle,
} from '../modules/catalog/header-styles'
import { uploadCatalogCover, uploadProductPhoto } from '../lib/cloudinary-upload'
import {
  discardUnsavedStoreCoverAction,
  updateDeliverySettingsAction,
  updateStoreSettingsAction,
  updateTablesEnabledAction,
} from '../app/actions/store.actions'
import { getBusinessPreset } from '../config/business-presets'
import type { TicketPaperWidth } from '../modules/tickets/ticket.types'
import {
  normalizeWeeklyBusinessHours,
  parseWeeklyBusinessHours,
  type BusinessHoursDay,
  type BusinessHoursDayKey,
  type WeeklyBusinessHours,
} from '../modules/storefront/business-hours'

/**
 * Normaliza lo capturado en el costo de envío:
 * - elimina ceros a la izquierda ("020" -> "20", "00" -> "0"),
 * - conserva "0" cuando el valor es cero,
 * - permite decimales con punto y un estado vacío mientras se edita.
 */
export function normalizeDeliveryFeeInput(raw: string): string {
  const negative = raw.trim().startsWith('-')
  const cleaned = raw.replace(',', '.').replace(/[^\d.]/g, '')
  if (!cleaned) return negative ? '-' : ''

  const [integerRaw, ...decimalParts] = cleaned.split('.')
  const hasDecimalPoint = cleaned.includes('.')
  const integerDigits = (integerRaw ?? '').replace(/\D/g, '')
  const integerPart = integerDigits.replace(/^0+(?=\d)/, '')

  let normalized: string
  if (!hasDecimalPoint) {
    normalized = integerPart
  } else {
    const decimalDigits = (decimalParts[0] ?? '').replace(/\D/g, '')
    normalized = `${integerPart || '0'}.${decimalDigits}`
  }

  if (!normalized) return negative ? '-' : ''
  return negative ? `-${normalized}` : normalized
}

function finalizeDeliveryFeeInput(raw: string): string {
  const normalized = normalizeDeliveryFeeInput(raw).replace(/\.$/, '')
  return normalized === '' || normalized === '-' ? '0' : normalized
}

function parseDeliveryFee(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed || trimmed === '-') return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function cleanInitialPhone(value: string | null | undefined): string {
  const safeValue = value ?? ''
  return safeValue.startsWith('521') && safeValue.length === 13
    ? safeValue.slice(3)
    : safeValue
}

function normalizeCoverUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

function getInitialDeliveryFee(initial: StoreSettingsInitialData): number {
  return typeof initial.deliveryFee === 'number' &&
    Number.isFinite(initial.deliveryFee)
    ? initial.deliveryFee
    : 0
}

interface SettingsSnapshot {
  name: string
  businessType: BusinessType
  whatsappEnabled: boolean
  whatsappNumber: string
  primaryColor: string
  logoUrl: string | null
  address: string
  shippingInfo: string
  instagramUrl: string
  facebookUrl: string
  tiktokUrl: string
  headerBanner: string
  coverUrl: string | null
  headerStyle: CatalogHeaderStyle
  storeNameColor: string | null
  tagline: string
  cardVariant: CardVariant
  bgPattern: CatalogPattern
  bgPatternColor: string
  bgPatternIntensity: PatternIntensity
  brandColor: string
  surfaceTheme: SurfaceTheme
  mobileColumns: MobileColumns
  announcementText: string
  wholesaleRuleType: WholesaleRuleType
  wholesaleMinPieces: number
  wholesaleMinAmount: number
  option1Label: string
  option2Label: string
  retailPriceLabel: string
  wholesalePriceLabel: string
  enableOrderNotes: boolean
  trackStock: boolean
  businessHoursEnabled: boolean
  businessHours: WeeklyBusinessHours
  acceptOrdersWhenClosed: boolean
  hasDelivery: boolean
  deliveryFee: string
  hasTables: boolean
  ticketPaperWidth: TicketPaperWidth
  ticketFooterMessage: string
  showLogoOnTicket: boolean
}

function createSettingsSnapshot(
  initial: StoreSettingsInitialData
): SettingsSnapshot {
  const initialDeliveryFee = getInitialDeliveryFee(initial)
  return {
    name: initial.name,
    businessType: initial.businessType,
    whatsappEnabled: initial.whatsappEnabled ?? true,
    whatsappNumber: cleanInitialPhone(initial.whatsappNumber),
    primaryColor: initial.primaryColor,
    logoUrl: initial.logoUrl,
    address: initial.address || '',
    shippingInfo: initial.shippingInfo || '',
    instagramUrl: initial.instagramUrl || '',
    facebookUrl: initial.facebookUrl || '',
    tiktokUrl: initial.tiktokUrl || '',
    headerBanner: initial.headerBanner || 'boutique-waves',
    coverUrl: normalizeCoverUrl(initial.coverUrl),
    headerStyle: normalizeCatalogHeaderStyle(initial.headerStyle),
    storeNameColor: normalizeStoreNameColor(initial.storeNameColor),
    tagline: (initial.tagline || '').trim(),
    cardVariant: normalizeCardVariant(initial.cardVariant),
    bgPattern: normalizeCatalogPattern(initial.bgPattern ?? DEFAULT_BG_PATTERN),
    bgPatternColor: normalizePatternHexColor(
      initial.bgPatternColor ?? DEFAULT_BG_PATTERN_COLOR
    ),
    bgPatternIntensity: normalizePatternIntensity(
      initial.bgPatternIntensity ?? DEFAULT_BG_PATTERN_INTENSITY
    ),
    brandColor: normalizeBrandColor(initial.brandColor ?? DEFAULT_BRAND_COLOR),
    surfaceTheme: normalizeSurfaceTheme(initial.surfaceTheme),
    mobileColumns: normalizeMobileColumns(initial.mobileColumns),
    announcementText: (initial.announcementText || '').trim(),
    wholesaleRuleType: initial.wholesaleRuleType,
    wholesaleMinPieces: initial.wholesaleMinPieces || 6,
    wholesaleMinAmount: initial.wholesaleMinAmount ?? 1500,
    option1Label: initial.option1Label || 'Color',
    option2Label: initial.option2Label || 'Talla',
    retailPriceLabel: initial.retailPriceLabel || 'Menudeo',
    wholesalePriceLabel: initial.wholesalePriceLabel || 'Mayoreo',
    enableOrderNotes: initial.enableOrderNotes ?? false,
    trackStock: initial.trackStock ?? false,
    businessHoursEnabled: parseWeeklyBusinessHours(initial.businessHours) !== null,
    businessHours: normalizeWeeklyBusinessHours(initial.businessHours),
    acceptOrdersWhenClosed: initial.acceptOrdersWhenClosed ?? true,
    hasDelivery: initial.hasDelivery ?? false,
    deliveryFee: finalizeDeliveryFeeInput(String(initialDeliveryFee)),
    hasTables: initial.hasTables ?? false,
    ticketPaperWidth:
      initial.ticketPaperWidth === '58mm' ? '58mm' : '80mm',
    ticketFooterMessage: (initial.ticketFooterMessage || '').trim(),
    showLogoOnTicket: initial.showLogoOnTicket ?? true,
  }
}

function cloneBusinessHours(
  hours: WeeklyBusinessHours
): WeeklyBusinessHours {
  return {
    '0': { ...hours['0'] },
    '1': { ...hours['1'] },
    '2': { ...hours['2'] },
    '3': { ...hours['3'] },
    '4': { ...hours['4'] },
    '5': { ...hours['5'] },
    '6': { ...hours['6'] },
  }
}

export interface StoreSettingsInitialData {
  name: string
  slug: string
  businessType: BusinessType
  whatsappEnabled?: boolean
  whatsappNumber: string | null
  primaryColor: string
  logoUrl: string | null
  address: string | null
  shippingInfo: string | null
  instagramUrl: string | null
  facebookUrl: string | null
  tiktokUrl: string | null
  wholesaleRuleType: WholesaleRuleType
  wholesaleMinPieces: number
  wholesaleMinAmount: number | null
  option1Label: string
  option2Label: string
  retailPriceLabel: string
  wholesalePriceLabel: string
  enableOrderNotes: boolean
  viewsCount: number
  whatsappClicks: number
  headerBanner: string
  coverUrl?: string | null
  headerStyle?: string | null
  storeNameColor?: string | null
  tagline?: string | null
  cardVariant?: CardVariant
  bgPattern?: CatalogPattern
  bgPatternColor?: string
  bgPatternIntensity?: PatternIntensity
  brandColor?: string
  surfaceTheme?: SurfaceTheme
  mobileColumns?: MobileColumns
  announcementText?: string | null
  trackStock: boolean
  businessHours?: unknown | null
  acceptOrdersWhenClosed?: boolean
  hasDelivery?: boolean
  deliveryFee?: number
  hasTables?: boolean
  ticketPaperWidth?: TicketPaperWidth | string | null
  ticketFooterMessage?: string | null
  showLogoOnTicket?: boolean
}

export function useStoreSettings(initial: StoreSettingsInitialData) {
  const [savedSnapshot, setSavedSnapshot] = useState<SettingsSnapshot>(() =>
    createSettingsSnapshot(initial)
  )

  const [name, setName] = useState(initial.name)
  const [businessType, setBusinessType] = useState<BusinessType>(initial.businessType)
  const [whatsappEnabled, setWhatsappEnabled] = useState(
    initial.whatsappEnabled ?? true
  )
  const [whatsappNumber, setWhatsappNumber] = useState(() =>
    cleanInitialPhone(initial.whatsappNumber)
  )
  const [primaryColor, setPrimaryColor] = useState(initial.primaryColor)
  const [logoUrl, setLogoUrl] = useState<string | null>(initial.logoUrl)
  const [address, setAddress] = useState(initial.address || '')
  const [shippingInfo, setShippingInfo] = useState(initial.shippingInfo || '')

  const [instagramUrl, setInstagramUrl] = useState(initial.instagramUrl || '')
  const [facebookUrl, setFacebookUrl] = useState(initial.facebookUrl || '')
  const [tiktokUrl, setTiktokUrl] = useState(initial.tiktokUrl || '')
  const [headerBanner, setHeaderBanner] = useState<string>(
    initial.headerBanner || 'boutique-waves'
  )
  const [coverUrl, setCoverUrlState] = useState<string | null>(() =>
    normalizeCoverUrl(initial.coverUrl)
  )
  const coverUrlRef = useRef<string | null>(normalizeCoverUrl(initial.coverUrl))
  const [headerStyle, setHeaderStyle] = useState<CatalogHeaderStyle>(() =>
    normalizeCatalogHeaderStyle(initial.headerStyle)
  )
  const [storeNameColor, setStoreNameColor] = useState<string | null>(() =>
    normalizeStoreNameColor(initial.storeNameColor)
  )
  const [tagline, setTagline] = useState(initial.tagline || '')
  const [isUploadingCover, setIsUploadingCover] = useState(false)
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null)
  const [cardVariant, setCardVariant] = useState<CardVariant>(() =>
    normalizeCardVariant(initial.cardVariant)
  )
  const [bgPattern, setBgPattern] = useState<CatalogPattern>(() =>
    normalizeCatalogPattern(initial.bgPattern ?? DEFAULT_BG_PATTERN)
  )
  const [bgPatternColor, setBgPatternColor] = useState(() =>
    normalizePatternHexColor(
      initial.bgPatternColor ?? DEFAULT_BG_PATTERN_COLOR
    )
  )
  const [bgPatternIntensity, setBgPatternIntensity] =
    useState<PatternIntensity>(() =>
      normalizePatternIntensity(
        initial.bgPatternIntensity ?? DEFAULT_BG_PATTERN_INTENSITY
      )
    )
  const [brandColor, setBrandColor] = useState(() =>
    normalizeBrandColor(initial.brandColor ?? DEFAULT_BRAND_COLOR)
  )
  const [surfaceTheme, setSurfaceTheme] = useState<SurfaceTheme>(() =>
    normalizeSurfaceTheme(initial.surfaceTheme)
  )
  const [mobileColumns, setMobileColumns] = useState<MobileColumns>(() =>
    normalizeMobileColumns(initial.mobileColumns)
  )
  const [announcementText, setAnnouncementText] = useState(
    initial.announcementText || ''
  )

  const [wholesaleRuleType, setWholesaleRuleType] = useState<WholesaleRuleType>(
    initial.wholesaleRuleType
  )
  const [wholesaleMinPieces, setWholesaleMinPieces] = useState<number>(
    initial.wholesaleMinPieces || 6
  )
  const [wholesaleMinAmount, setWholesaleMinAmount] = useState<number>(
    initial.wholesaleMinAmount ?? 1500
  )

  const [option1Label, setOption1Label] = useState(initial.option1Label || 'Color')
  const [option2Label, setOption2Label] = useState(initial.option2Label || 'Talla')
  const [retailPriceLabel, setRetailPriceLabel] = useState(
    initial.retailPriceLabel || 'Menudeo'
  )
  const [wholesalePriceLabel, setWholesalePriceLabel] = useState(
    initial.wholesalePriceLabel || 'Mayoreo'
  )
  const [enableOrderNotes, setEnableOrderNotes] = useState(
    initial.enableOrderNotes ?? false
  )

  const [trackStock, setTrackStock] = useState(initial.trackStock ?? false)

  const [businessHoursEnabled, setBusinessHoursEnabled] = useState(
    () => parseWeeklyBusinessHours(initial.businessHours) !== null
  )
  const [businessHours, setBusinessHours] = useState<WeeklyBusinessHours>(() =>
    normalizeWeeklyBusinessHours(initial.businessHours)
  )
  const [acceptOrdersWhenClosed, setAcceptOrdersWhenClosed] = useState(
    initial.acceptOrdersWhenClosed ?? true
  )
  const initialDeliveryFee = getInitialDeliveryFee(initial)
  const [hasDelivery, setHasDeliveryState] = useState(
    initial.hasDelivery ?? false
  )
  const [deliveryFee, setDeliveryFeeState] = useState(
    String(initialDeliveryFee)
  )
  const [savedHasDelivery, setSavedHasDelivery] = useState(
    initial.hasDelivery ?? false
  )
  const [savedDeliveryFee, setSavedDeliveryFee] = useState(initialDeliveryFee)
  const [isSavingDelivery, setIsSavingDelivery] = useState(false)
  const [deliverySaveError, setDeliverySaveError] = useState<string | null>(
    null
  )
  const deliverySavingRef = useRef(false)

  const [ticketPaperWidth, setTicketPaperWidth] = useState<TicketPaperWidth>(
    initial.ticketPaperWidth === '58mm' ? '58mm' : '80mm'
  )
  const [ticketFooterMessage, setTicketFooterMessage] = useState(
    initial.ticketFooterMessage || ''
  )
  const [showLogoOnTicket, setShowLogoOnTicket] = useState(
    initial.showLogoOnTicket ?? true
  )

  const [hasTables, setHasTablesState] = useState(
    initial.hasTables ?? false
  )
  const [savedHasTables, setSavedHasTables] = useState(
    initial.hasTables ?? false
  )
  const [isSavingTables, setIsSavingTables] = useState(false)
  const [tablesSaveError, setTablesSaveError] = useState<string | null>(null)
  const tablesSavingRef = useRef(false)

  const [isUploadingLogo, setIsUploadingLogo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedSuccess, setSavedSuccess] = useState(false)
  const [isPending, startTransition] = useTransition()

  const parsedDeliveryFee = parseDeliveryFee(deliveryFee)
  const effectiveDeliveryFee =
    deliveryFee.trim() === '' ? 0 : parsedDeliveryFee
  const isDeliveryFeeValid =
    effectiveDeliveryFee !== null && effectiveDeliveryFee >= 0
  const isDeliveryDirty =
    hasDelivery !== savedHasDelivery ||
    !isDeliveryFeeValid ||
    effectiveDeliveryFee !== savedDeliveryFee

  const currentSnapshot: SettingsSnapshot = {
    name,
    businessType,
    whatsappEnabled,
    whatsappNumber,
    primaryColor,
    logoUrl,
    address,
    shippingInfo,
    instagramUrl,
    facebookUrl,
    tiktokUrl,
    headerBanner,
    coverUrl,
    headerStyle,
    storeNameColor: normalizeStoreNameColor(storeNameColor),
    tagline: tagline.trim(),
    cardVariant,
    bgPattern,
    bgPatternColor,
    bgPatternIntensity,
    brandColor,
    surfaceTheme,
    mobileColumns,
    announcementText: announcementText.trim(),
    wholesaleRuleType,
    wholesaleMinPieces,
    wholesaleMinAmount,
    option1Label,
    option2Label,
    retailPriceLabel,
    wholesalePriceLabel,
    enableOrderNotes,
    trackStock,
    businessHoursEnabled,
    businessHours,
    acceptOrdersWhenClosed,
    hasDelivery,
    deliveryFee: finalizeDeliveryFeeInput(deliveryFee),
    hasTables,
    ticketPaperWidth,
    ticketFooterMessage: ticketFooterMessage.trim(),
    showLogoOnTicket,
  }
  const isDirty =
    JSON.stringify(currentSnapshot) !== JSON.stringify(savedSnapshot)

  const setHasDelivery = (next: boolean) => {
    setHasDeliveryState(next)
    setDeliverySaveError(null)
  }

  const handleDeliveryFeeChange = (raw: string) => {
    setDeliveryFeeState(normalizeDeliveryFeeInput(raw))
    setDeliverySaveError(null)
  }

  const persistDeliverySettings = async (
    nextHasDelivery: boolean,
    nextFee: number
  ) => {
    if (deliverySavingRef.current) return
    deliverySavingRef.current = true
    setIsSavingDelivery(true)
    setDeliverySaveError(null)

    try {
      const result = await updateDeliverySettingsAction({
        hasDelivery: nextHasDelivery,
        deliveryFee: nextFee,
      })

      if (result?.error) {
        setDeliverySaveError(result.error)
        return
      }

      setSavedHasDelivery(nextHasDelivery)
      setSavedDeliveryFee(nextFee)
      setDeliveryFeeState(String(nextFee))
      setSavedSnapshot((previous) => ({
        ...previous,
        hasDelivery: nextHasDelivery,
        deliveryFee: finalizeDeliveryFeeInput(String(nextFee)),
      }))
    } catch {
      setDeliverySaveError(
        'No se pudo guardar el costo de envío. Revisa tu conexión.'
      )
    } finally {
      deliverySavingRef.current = false
      setIsSavingDelivery(false)
    }
  }

  const saveDeliverySettings = async () => {
    if (deliverySavingRef.current) return

    const finalized = finalizeDeliveryFeeInput(deliveryFee)
    setDeliveryFeeState(finalized)
    const numericFee = parseDeliveryFee(finalized)

    if (numericFee === null || numericFee < 0) {
      setDeliverySaveError(
        'Ingresa un costo de envío válido (0 o mayor).'
      )
      return
    }

    if (hasDelivery === savedHasDelivery && numericFee === savedDeliveryFee) {
      return
    }

    await persistDeliverySettings(hasDelivery, numericFee)
  }

  const handleDeliveryFeeBlur = () => {
    void saveDeliverySettings()
  }

  const persistTablesEnabled = async (next: boolean) => {
    if (tablesSavingRef.current) return
    tablesSavingRef.current = true
    setIsSavingTables(true)
    setTablesSaveError(null)

    try {
      const result = await updateTablesEnabledAction(next)
      if (result?.error) {
        setTablesSaveError(result.error)
        setHasTablesState(savedHasTables)
        return
      }
      setSavedHasTables(next)
      setHasTablesState(next)
      setSavedSnapshot((previous) => ({
        ...previous,
        hasTables: next,
      }))
    } catch {
      setTablesSaveError(
        'No se pudo guardar la configuración de mesas. Revisa tu conexión.'
      )
      setHasTablesState(savedHasTables)
    } finally {
      tablesSavingRef.current = false
      setIsSavingTables(false)
    }
  }

  const setHasTables = (next: boolean) => {
    setHasTablesState(next)
    setTablesSaveError(null)
    void persistTablesEnabled(next)
  }

  const handleBusinessTypeChange = (nextType: BusinessType) => {
    setBusinessType(nextType)
    const preset = getBusinessPreset(nextType)
    setOption1Label(preset.option1Label)
    setOption2Label(preset.option2Label)
    setRetailPriceLabel(preset.retailPriceLabel)
    setWholesalePriceLabel(preset.wholesalePriceLabel)
    setTrackStock(preset.defaultTrackStock)
    setEnableOrderNotes(preset.defaultEnableOrderNotes)
  }

  const updateBusinessHoursDay = (
    day: BusinessHoursDayKey,
    patch: Partial<BusinessHoursDay>
  ) => {
    setBusinessHours((previous) => ({
      ...previous,
      [day]: { ...previous[day], ...patch },
    }))
  }

  const copyMondayToAllDays = () => {
    setBusinessHours((previous) => {
      const monday = previous['1']
      return {
        '0': { ...monday },
        '1': { ...monday },
        '2': { ...monday },
        '3': { ...monday },
        '4': { ...monday },
        '5': { ...monday },
        '6': { ...monday },
      }
    })
  }

  const setCoverUrl = (next: string | null) => {
    coverUrlRef.current = next
    setCoverUrlState(next)
  }

  const discardUnsavedCover = (url: string | null) => {
    if (!url || url === savedSnapshot.coverUrl) return
    void discardUnsavedStoreCoverAction(url).catch(() => {
      // La limpieza es best-effort: no debe interrumpir la edición.
    })
  }

  const handleLogoUpload = async (file: File) => {
    setError(null)
    setIsUploadingLogo(true)
    try {
      const uploaded = await uploadProductPhoto(file, { removeBackground: false })
      setLogoUrl(uploaded.originalImage)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo subir el logotipo.')
    } finally {
      setIsUploadingLogo(false)
    }
  }

  const handleCoverUpload = async (file: File) => {
    setError(null)
    setCoverUploadError(null)
    setIsUploadingCover(true)
    const previousCoverUrl = coverUrlRef.current

    try {
      const uploaded = await uploadCatalogCover(file)
      setCoverUrl(uploaded.coverUrl)
      discardUnsavedCover(previousCoverUrl)
    } catch (err) {
      setCoverUploadError(
        err instanceof Error ? err.message : 'No se pudo subir la portada.'
      )
    } finally {
      setIsUploadingCover(false)
    }
  }

  const handleRemoveCover = () => {
    const previousCoverUrl = coverUrlRef.current
    setCoverUrl(null)
    discardUnsavedCover(previousCoverUrl)
    setCoverUploadError(null)
  }

  const handleSaveSettings = () => {
    setError(null)
    setSavedSuccess(false)

    const finalizedDeliveryFee = finalizeDeliveryFeeInput(deliveryFee)
    const numericDeliveryFee = parseDeliveryFee(finalizedDeliveryFee)
    if (numericDeliveryFee === null || numericDeliveryFee < 0) {
      setError('El costo de envío debe ser un número mayor o igual a 0.')
      return
    }

    const snapshotToSave: SettingsSnapshot = {
      ...currentSnapshot,
      deliveryFee: finalizedDeliveryFee,
    }

    startTransition(async () => {
      const result = await updateStoreSettingsAction({
        name,
        businessType,
        whatsappEnabled,
        whatsappNumber: whatsappNumber.trim() || null,
        primaryColor,
        logoUrl: logoUrl || null,
        address: address.trim() || null,
        shippingInfo: shippingInfo.trim() || null,
        instagramUrl: instagramUrl.trim() || null,
        facebookUrl: facebookUrl.trim() || null,
        tiktokUrl: tiktokUrl.trim() || null,
        wholesaleRuleType,
        wholesaleMinPieces,
        wholesaleMinAmount:
          wholesaleRuleType === 'MIN_AMOUNT' ? wholesaleMinAmount : null,
        option1Label,
        option2Label,
        retailPriceLabel,
        wholesalePriceLabel,
        enableOrderNotes,
        headerBanner,
        coverUrl: coverUrl || null,
        headerStyle,
        storeNameColor: normalizeStoreNameColor(storeNameColor),
        tagline: tagline.trim() || null,
        cardVariant,
        bgPattern,
        bgPatternColor,
        bgPatternIntensity,
        brandColor,
        surfaceTheme,
        mobileColumns,
        announcementText: announcementText.trim() || null,
        trackStock,
        businessHours: businessHoursEnabled ? businessHours : null,
        acceptOrdersWhenClosed,
        hasDelivery,
        deliveryFee: numericDeliveryFee,
        hasTables,
        ticketPaperWidth,
        ticketFooterMessage: ticketFooterMessage.trim() || null,
        showLogoOnTicket,
      })

      if (result?.error) {
        setError(result.error)
        return
      }

      setSavedHasDelivery(hasDelivery)
      setSavedDeliveryFee(numericDeliveryFee)
      setDeliveryFeeState(finalizedDeliveryFee)
      setDeliverySaveError(null)
      setAnnouncementText(announcementText.trim())
      setTagline(tagline.trim())
      setSavedHasTables(hasTables)
      setTablesSaveError(null)
      setSavedSnapshot(snapshotToSave)
      setSavedSuccess(true)
      setTimeout(() => setSavedSuccess(false), 3000)
    })
  }

  const discardChanges = () => {
    const saved = savedSnapshot
    discardUnsavedCover(coverUrlRef.current)
    setName(saved.name)
    setBusinessType(saved.businessType)
    setWhatsappEnabled(saved.whatsappEnabled)
    setWhatsappNumber(saved.whatsappNumber)
    setPrimaryColor(saved.primaryColor)
    setLogoUrl(saved.logoUrl)
    setAddress(saved.address)
    setShippingInfo(saved.shippingInfo)
    setInstagramUrl(saved.instagramUrl)
    setFacebookUrl(saved.facebookUrl)
    setTiktokUrl(saved.tiktokUrl)
    setHeaderBanner(saved.headerBanner)
    setCoverUrl(saved.coverUrl)
    setHeaderStyle(saved.headerStyle)
    setStoreNameColor(saved.storeNameColor)
    setTagline(saved.tagline)
    setCoverUploadError(null)
    setCardVariant(saved.cardVariant)
    setBgPattern(saved.bgPattern)
    setBgPatternColor(saved.bgPatternColor)
    setBgPatternIntensity(saved.bgPatternIntensity)
    setBrandColor(saved.brandColor)
    setSurfaceTheme(saved.surfaceTheme)
    setMobileColumns(saved.mobileColumns)
    setAnnouncementText(saved.announcementText)
    setWholesaleRuleType(saved.wholesaleRuleType)
    setWholesaleMinPieces(saved.wholesaleMinPieces)
    setWholesaleMinAmount(saved.wholesaleMinAmount)
    setOption1Label(saved.option1Label)
    setOption2Label(saved.option2Label)
    setRetailPriceLabel(saved.retailPriceLabel)
    setWholesalePriceLabel(saved.wholesalePriceLabel)
    setEnableOrderNotes(saved.enableOrderNotes)
    setTrackStock(saved.trackStock)
    setBusinessHoursEnabled(saved.businessHoursEnabled)
    setBusinessHours(cloneBusinessHours(saved.businessHours))
    setAcceptOrdersWhenClosed(saved.acceptOrdersWhenClosed)
    setHasDeliveryState(saved.hasDelivery)
    setDeliveryFeeState(saved.deliveryFee)
    setSavedHasDelivery(saved.hasDelivery)
    setSavedDeliveryFee(parseDeliveryFee(saved.deliveryFee) ?? 0)
    setHasTablesState(saved.hasTables)
    setSavedHasTables(saved.hasTables)
    setTicketPaperWidth(saved.ticketPaperWidth)
    setTicketFooterMessage(saved.ticketFooterMessage)
    setShowLogoOnTicket(saved.showLogoOnTicket)
    setError(null)
    setSavedSuccess(false)
    setDeliverySaveError(null)
    setTablesSaveError(null)
  }

  return {
    name,
    setName,
    businessType,
    handleBusinessTypeChange,
    whatsappEnabled,
    setWhatsappEnabled,
    whatsappNumber,
    setWhatsappNumber,
    primaryColor,
    setPrimaryColor,
    logoUrl,
    setLogoUrl,
    isUploadingLogo,
    handleLogoUpload,
    address,
    setAddress,
    shippingInfo,
    setShippingInfo,
    instagramUrl,
    setInstagramUrl,
    facebookUrl,
    setFacebookUrl,
    tiktokUrl,
    setTiktokUrl,
    wholesaleRuleType,
    setWholesaleRuleType,
    wholesaleMinPieces,
    setWholesaleMinPieces,
    wholesaleMinAmount,
    setWholesaleMinAmount,
    option1Label,
    setOption1Label,
    option2Label,
    setOption2Label,
    retailPriceLabel,
    setRetailPriceLabel,
    wholesalePriceLabel,
    setWholesalePriceLabel,
    enableOrderNotes,
    setEnableOrderNotes,
    error,
    savedSuccess,
    isPending,
    isDirty,
    handleSaveSettings,
    discardChanges,
    headerBanner,
    setHeaderBanner,
    coverUrl,
    isUploadingCover,
    coverUploadError,
    handleCoverUpload,
    handleRemoveCover,
    headerStyle,
    setHeaderStyle,
    storeNameColor,
    setStoreNameColor,
    tagline,
    setTagline,
    cardVariant,
    setCardVariant,
    bgPattern,
    setBgPattern,
    bgPatternColor,
    setBgPatternColor,
    bgPatternIntensity,
    setBgPatternIntensity,
    brandColor,
    setBrandColor,
    surfaceTheme,
    setSurfaceTheme,
    mobileColumns,
    setMobileColumns,
    announcementText,
    setAnnouncementText,
    trackStock,
    setTrackStock,
    businessHoursEnabled,
    setBusinessHoursEnabled,
    businessHours,
    updateBusinessHoursDay,
    copyMondayToAllDays,
    acceptOrdersWhenClosed,
    setAcceptOrdersWhenClosed,
    hasDelivery,
    setHasDelivery,
    deliveryFee,
    setDeliveryFee: handleDeliveryFeeChange,
    handleDeliveryFeeBlur,
    saveDeliverySettings,
    isDeliveryDirty,
    isSavingDelivery,
    deliverySaveError,
    hasTables,
    setHasTables,
    isSavingTables,
    tablesSaveError,
    ticketPaperWidth,
    setTicketPaperWidth,
    ticketFooterMessage,
    setTicketFooterMessage,
    showLogoOnTicket,
    setShowLogoOnTicket,
  }
}