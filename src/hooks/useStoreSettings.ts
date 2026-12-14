'use client'

import { useState, useTransition } from 'react'
import { BusinessType, WholesaleRuleType } from '../generated/prisma'
import { uploadProductPhoto } from '../lib/cloudinary-upload'
import { updateStoreSettingsAction } from '../app/actions/store.actions'
import { getBusinessPreset } from '../config/business-presets'
import {
  normalizeWeeklyBusinessHours,
  parseWeeklyBusinessHours,
  type BusinessHoursDay,
  type BusinessHoursDayKey,
  type WeeklyBusinessHours,
} from '../modules/storefront/business-hours'

export interface StoreSettingsInitialData {
  name: string
  slug: string
  businessType: BusinessType
  whatsappNumber: string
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
  trackStock: boolean
  businessHours?: unknown | null
  acceptOrdersWhenClosed?: boolean
}

export function useStoreSettings(initial: StoreSettingsInitialData) {
  const cleanInitialPhone =
    initial.whatsappNumber.startsWith('521') && initial.whatsappNumber.length === 13
      ? initial.whatsappNumber.slice(3)
      : initial.whatsappNumber

  const [name, setName] = useState(initial.name)
  const [businessType, setBusinessType] = useState<BusinessType>(initial.businessType)
  const [whatsappNumber, setWhatsappNumber] = useState(cleanInitialPhone)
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

  const [isUploadingLogo, setIsUploadingLogo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedSuccess, setSavedSuccess] = useState(false)
  const [isPending, startTransition] = useTransition()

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

  const handleSaveSettings = () => {
    setError(null)
    setSavedSuccess(false)

    startTransition(async () => {
      const result = await updateStoreSettingsAction({
        name,
        businessType,
        whatsappNumber,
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
        trackStock,
        businessHours: businessHoursEnabled ? businessHours : null,
        acceptOrdersWhenClosed,
      })

      if (result?.error) {
        setError(result.error)
        return
      }

      setSavedSuccess(true)
      setTimeout(() => setSavedSuccess(false), 3000)
    })
  }

  return {
    name,
    setName,
    businessType,
    handleBusinessTypeChange,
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
    handleSaveSettings,
    headerBanner,
    setHeaderBanner,
    trackStock,
    setTrackStock,
    businessHoursEnabled,
    setBusinessHoursEnabled,
    businessHours,
    updateBusinessHoursDay,
    copyMondayToAllDays,
    acceptOrdersWhenClosed,
    setAcceptOrdersWhenClosed,
  }
}