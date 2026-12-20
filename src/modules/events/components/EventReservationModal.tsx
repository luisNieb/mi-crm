'use client'

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react'

import {
  createPublicEventReservationAction,
  getPublicEventAvailabilityAction,
} from '@/src/app/actions/events.actions'
import { Button } from '@/src/components/ui/Button'
import { Input } from '@/src/components/ui/Input'
import { ResponsiveModal } from '@/src/components/ui/ResponsiveModal'
import { getMexicoDateKey } from '@/src/lib/date-mx'
import {
  computeAvailableTableCapacity,
  computeDefaultEndTime,
  generateAvailableStartSlots,
  generateTimeSlots,
  hasTimeOverlap,
  isPastCalendarDate,
  isPastDateTime,
  isValidTimeRange,
  isWithinOpeningHours,
  normalizeTimeString,
  parseTimeToMinutes,
} from '@/src/modules/events/event-rules'
import type {
  EventAvailabilityDTO,
  PublicEventReservationResultDTO,
  PublicEventsConfig,
} from '@/src/modules/events/event.types'

interface EventReservationModalProps {
  isOpen: boolean
  onClose: () => void
  storeSlug: string
  storeName: string
  config: PublicEventsConfig
}

function formatMXN(amount: number): string {
  return `$${amount.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} MXN`
}

function formatIsoDateLabel(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return isoDate.slice(0, 10)
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}

function pickClosestEndSlot(
  endOptions: readonly string[],
  preferredEndTime: string | null
): string {
  if (endOptions.length === 0) return ''
  if (!preferredEndTime) return endOptions[endOptions.length - 1]
  if (endOptions.includes(preferredEndTime)) return preferredEndTime

  const preferredMin = parseTimeToMinutes(preferredEndTime)
  if (preferredMin === null) return endOptions[endOptions.length - 1]

  let best = endOptions[0]
  for (const option of endOptions) {
    const optionMin = parseTimeToMinutes(option)
    if (optionMin !== null && optionMin <= preferredMin) {
      best = option
    }
  }
  return best
}

export function EventReservationModal({
  isOpen,
  onClose,
  storeSlug,
  storeName,
  config,
}: EventReservationModalProps) {
  const titleId = useId()
  const todayDateKey = useMemo(() => getMexicoDateKey(), [])
  const defaultStartTime = '16:00'
  const initialEndTime =
    computeDefaultEndTime(defaultStartTime, config.eventDefaultHours) ?? '19:00'

  const availableTables = useMemo(
    () => (config.tables ?? []).filter((table) => table.isActive),
    [config.tables]
  )

  const [eventType, setEventType] = useState('')
  const [spaceId, setSpaceId] = useState<string>(
    config.spaces.length === 1 ? config.spaces[0].id : ''
  )
  const [eventDate, setEventDate] = useState(todayDateKey)
  const [startTime, setStartTime] = useState(defaultStartTime)
  const [endTime, setEndTime] = useState(initialEndTime)
  const [endTimeTouched, setEndTimeTouched] = useState(false)
  const [guestCount, setGuestCount] = useState('15')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [notes, setNotes] = useState('')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdResult, setCreatedResult] =
    useState<PublicEventReservationResultDTO | null>(null)
  const [copiedSummary, setCopiedSummary] = useState(false)

  const normalizedSpaceId = spaceId.trim() || null
  const normalizedStartTime = normalizeTimeString(startTime)
  const normalizedEndTime = normalizeTimeString(endTime)

  const availabilityQueryKey =
    isOpen && eventDate && !createdResult
      ? `${storeSlug}|${eventDate}|${normalizedSpaceId ?? ''}`
      : null

  const [referenceNow] = useState(() => new Date())
  const [availabilityState, setAvailabilityState] = useState<{
    key: string
    data: EventAvailabilityDTO | null
    fetchedAt: number
  } | null>(null)

  const timeSelectionRef = useRef({
    startTime,
    endTime,
    endTimeTouched,
  })
  useEffect(() => {
    timeSelectionRef.current = { startTime, endTime, endTimeTouched }
  }, [startTime, endTime, endTimeTouched])

  useEffect(() => {
    if (!availabilityQueryKey || !eventDate) return

    let cancelled = false

    void getPublicEventAvailabilityAction({
      storeSlug,
      eventDate,
      spaceId: normalizedSpaceId,
    }).then((result) => {
      if (cancelled) return
      const nowMs = Date.now()
      const nowDate = new Date(nowMs)
      const nextData = result.success ? result.data : null
      setAvailabilityState({
        key: availabilityQueryKey,
        data: nextData,
        fetchedAt: nowMs,
      })

      if (nextData && !nextData.isClosed && !nextData.isPastDate) {
        const startOptions = generateAvailableStartSlots(
          nextData.openTime,
          nextData.closeTime,
          eventDate,
          nowDate,
          30
        )
        const allSlots = generateTimeSlots(
          nextData.openTime,
          nextData.closeTime,
          30
        )

        if (startOptions.length > 0) {
          const current = timeSelectionRef.current
          const nextStart = startOptions.includes(current.startTime)
            ? current.startTime
            : startOptions[0]
          const endOptions = allSlots.filter((slot) =>
            isValidTimeRange(nextStart, slot)
          )
          const shouldKeepEnd =
            current.endTimeTouched &&
            nextStart === current.startTime &&
            endOptions.includes(current.endTime)

          const nextEnd = shouldKeepEnd
            ? current.endTime
            : pickClosestEndSlot(
                endOptions,
                computeDefaultEndTime(
                  nextStart,
                  config.eventDefaultHours,
                  nextData.closeTime
                )
              )

          if (nextStart !== current.startTime) {
            setStartTime(nextStart)
          }
          if (nextEnd && nextEnd !== current.endTime) {
            setEndTime(nextEnd)
          }
        }
      }
    })

    return () => {
      cancelled = true
    }
  }, [
    availabilityQueryKey,
    storeSlug,
    eventDate,
    normalizedSpaceId,
    config.eventDefaultHours,
  ])

  const isLoadingAvailability = Boolean(
    availabilityQueryKey && availabilityState?.key !== availabilityQueryKey
  )
  const availability =
    availabilityQueryKey && availabilityState?.key === availabilityQueryKey
      ? availabilityState.data
      : null

  const effectiveNow = useMemo(
    () => (availabilityState ? new Date(availabilityState.fetchedAt) : referenceNow),
    [availabilityState, referenceNow]
  )

  const isPastDate =
    Boolean(availability?.isPastDate) ||
    isPastCalendarDate(eventDate, effectiveNow)

  const isClosedDay = Boolean(availability?.isClosed)

  const allTimeSlots = useMemo(() => {
    if (isClosedDay || isPastDate) return []
    return generateTimeSlots(
      availability?.openTime ?? null,
      availability?.closeTime ?? null,
      30
    )
  }, [isClosedDay, isPastDate, availability?.openTime, availability?.closeTime])

  const startTimeOptions = useMemo(() => {
    if (isClosedDay || isPastDate) return []
    return generateAvailableStartSlots(
      availability?.openTime ?? null,
      availability?.closeTime ?? null,
      eventDate,
      effectiveNow,
      30
    )
  }, [
    isClosedDay,
    isPastDate,
    availability?.openTime,
    availability?.closeTime,
    eventDate,
    effectiveNow,
  ])

  const endTimeOptions = useMemo(() => {
    if (startTimeOptions.length === 0 || !startTimeOptions.includes(startTime)) {
      return []
    }
    return allTimeSlots.filter((slot) => isValidTimeRange(startTime, slot))
  }, [allTimeSlots, startTimeOptions, startTime])

  const noSlotsLeftToday = Boolean(
    !isLoadingAvailability &&
      availability &&
      !isPastDate &&
      !isClosedDay &&
      eventDate === todayDateKey &&
      startTimeOptions.length === 0
  )

  const isSelectedTimePast = useMemo(() => {
    if (isPastDate || isClosedDay || noSlotsLeftToday) return false
    if (!startTime) return false
    return isPastDateTime(eventDate, startTime, effectiveNow)
  }, [isPastDate, isClosedDay, noSlotsLeftToday, eventDate, startTime, effectiveNow])

  const occupiedSlotsForSelection = useMemo(() => {
    if (!availability) return []
    return availability.occupiedSlots
      .filter((slot) => {
        const slotSpaceId = slot.spaceId?.trim() || null
        if (normalizedSpaceId) {
          return slotSpaceId === normalizedSpaceId
        }
        // Without a specific space, only whole-store confirmed bookings (no space and no individual tables)
        // block the entire venue; table-specific reservations reduce `availableTableCapacity` instead.
        return slotSpaceId === null && slot.tableIds.length === 0
      })
      .map((slot) => ({
        spaceId: slot.spaceId?.trim() || null,
        tableIds: slot.tableIds,
        startTime: normalizeTimeString(slot.startTime) ?? slot.startTime,
        endTime: normalizeTimeString(slot.endTime) ?? slot.endTime,
      }))
  }, [availability, normalizedSpaceId])

  const liveTableCapacity = useMemo(() => {
    if (availableTables.length === 0) {
      return availability?.availableCapacity ?? null
    }
    if (!availability) {
      return availableTables.reduce((sum, table) => sum + table.capacity, 0)
    }
    const { availableCapacity } = computeAvailableTableCapacity({
      activeTables: availableTables,
      occupiedSlots: availability.occupiedSlots,
      startTime: normalizedStartTime,
      endTime: normalizedEndTime,
      bufferMinutes: availability.bufferMinutes,
    })
    return availableCapacity
  }, [
    availableTables,
    availability,
    normalizedStartTime,
    normalizedEndTime,
  ])

  const hasNoTableCapacity = Boolean(
    !isLoadingAvailability &&
      !isPastDate &&
      !isClosedDay &&
      !noSlotsLeftToday &&
      liveTableCapacity !== null &&
      liveTableCapacity <= 0
  )

  const conflictingSlot = useMemo(() => {
    if (
      isPastDate ||
      isClosedDay ||
      noSlotsLeftToday ||
      !availability ||
      !normalizedStartTime ||
      !normalizedEndTime ||
      !isValidTimeRange(normalizedStartTime, normalizedEndTime)
    ) {
      return null
    }
    return (
      occupiedSlotsForSelection.find((slot) => {
        const slotStart = normalizeTimeString(slot.startTime)
        const slotEnd = normalizeTimeString(slot.endTime)
        if (!slotStart || !slotEnd) return false
        return hasTimeOverlap(
          normalizedStartTime,
          normalizedEndTime,
          slotStart,
          slotEnd,
          availability.bufferMinutes
        )
      }) ?? null
    )
  }, [
    isPastDate,
    isClosedDay,
    noSlotsLeftToday,
    availability,
    occupiedSlotsForSelection,
    normalizedStartTime,
    normalizedEndTime,
  ])

  const hasConflict = Boolean(conflictingSlot) || hasNoTableCapacity

  const isOutOfOpeningHours = useMemo(() => {
    if (isPastDate || isClosedDay || noSlotsLeftToday || !availability) {
      return false
    }
    if (
      !normalizedStartTime ||
      !normalizedEndTime ||
      !isValidTimeRange(normalizedStartTime, normalizedEndTime)
    ) {
      return false
    }
    return !isWithinOpeningHours(
      normalizedStartTime,
      normalizedEndTime,
      availability.openTime,
      availability.closeTime
    )
  }, [
    isPastDate,
    isClosedDay,
    noSlotsLeftToday,
    availability,
    normalizedStartTime,
    normalizedEndTime,
  ])

  const selectedSpace = useMemo(
    () => config.spaces.find((space) => space.id === spaceId) ?? null,
    [config.spaces, spaceId]
  )

  const effectiveGuestLimit = useMemo(() => {
    const limits: number[] = []
    if (selectedSpace) limits.push(selectedSpace.capacity)
    if (liveTableCapacity !== null) limits.push(liveTableCapacity)
    if (config.eventMaxGuests !== null) limits.push(config.eventMaxGuests)
    if (limits.length === 0) return null
    return Math.min(...limits)
  }, [selectedSpace, liveTableCapacity, config.eventMaxGuests])

  const parsedGuestCount = Number(guestCount)
  const exceedsAvailableCapacity = Boolean(
    !hasConflict &&
      effectiveGuestLimit !== null &&
      Number.isFinite(parsedGuestCount) &&
      parsedGuestCount > effectiveGuestLimit
  )

  const guestHelperText = useMemo(() => {
    const hints: string[] = []
    if (selectedSpace) {
      hints.push(
        `Espacio "${selectedSpace.name}": hasta ${selectedSpace.capacity} ${selectedSpace.capacity === 1 ? 'persona' : 'personas'}`
      )
    }
    if (liveTableCapacity !== null && liveTableCapacity > 0) {
      hints.push(
        `Capacidad disponible en este horario: hasta ${liveTableCapacity} ${liveTableCapacity === 1 ? 'persona' : 'personas'}`
      )
    }
    if (config.eventMaxGuests !== null) {
      hints.push(`Máximo por evento: ${config.eventMaxGuests}`)
    }
    return hints.length > 0 ? `${hints.join(' · ')}.` : undefined
  }, [selectedSpace, liveTableCapacity, config.eventMaxGuests])

  const isTimeSelectionDisabled =
    isLoadingAvailability || isPastDate || isClosedDay || noSlotsLeftToday

  const isSubmitDisabled =
    isSubmitting ||
    isTimeSelectionDisabled ||
    isSelectedTimePast ||
    hasConflict ||
    exceedsAvailableCapacity ||
    isOutOfOpeningHours ||
    startTimeOptions.length === 0 ||
    !normalizedStartTime ||
    !normalizedEndTime ||
    !isValidTimeRange(normalizedStartTime, normalizedEndTime)

  if (!isOpen) return null

  const resetAndClose = () => {
    if (isSubmitting) return
    setError(null)
    setCreatedResult(null)
    setCopiedSummary(false)
    setAvailabilityState(null)
    onClose()
  }

  const handleStartTimeChange = (nextStart: string) => {
    setError(null)
    setStartTime(nextStart)

    const nextEndOptions = allTimeSlots.filter((slot) =>
      isValidTimeRange(nextStart, slot)
    )
    if (!endTimeTouched || !nextEndOptions.includes(endTime)) {
      const computed = computeDefaultEndTime(
        nextStart,
        config.eventDefaultHours,
        availability?.closeTime ?? null
      )
      const snapped = pickClosestEndSlot(nextEndOptions, computed)
      if (snapped) {
        setEndTime(snapped)
      } else if (computed) {
        setEndTime(computed)
      }
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (hasConflict || isSubmitDisabled || !normalizedStartTime || !normalizedEndTime) {
      return
    }
    setError(null)
    setIsSubmitting(true)

    try {
      const result = await createPublicEventReservationAction({
        storeSlug,
        spaceId: normalizedSpaceId,
        customerName,
        customerPhone,
        eventType,
        eventDate,
        startTime: normalizedStartTime,
        endTime: normalizedEndTime,
        guestCount: Number(guestCount),
        notes: notes.trim() || null,
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      setCreatedResult(result.data)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopyMessage = async () => {
    if (!createdResult) return
    try {
      await navigator.clipboard.writeText(createdResult.whatsappMessage)
      setCopiedSummary(true)
      window.setTimeout(() => setCopiedSummary(false), 2000)
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  return (
    <ResponsiveModal
      onClose={resetAndClose}
      preventClose={isSubmitting}
      ariaLabelledBy={titleId}
      size="lg"
      padded={false}
      backdropClassName="z-[95]"
      panelClassName="border border-border bg-surface-elevated text-text-primary"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-text-muted">
            {storeName}
          </p>
          <h2
            id={titleId}
            className="mt-0.5 text-lg font-extrabold tracking-tight text-text-primary"
          >
            {createdResult ? 'Solicitud recibida' : 'Reservar evento'}
          </h2>
        </div>

        <button
          type="button"
          onClick={resetAndClose}
          disabled={isSubmitting}
          aria-label="Cerrar ventana"
          className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-subtle text-text-muted transition-colors hover:bg-border hover:text-text-primary disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {/* Body */}
      {createdResult ? (
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-5">
          <div className="flex items-start gap-3 rounded-2xl border border-border bg-status-success-soft p-4">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-status-success"
              aria-hidden
            />
            <div>
              <p className="text-sm font-bold text-status-success">
                Tu solicitud quedó registrada como pendiente
              </p>
              <p className="mt-0.5 text-xs text-text-muted">
                {createdResult.whatsappUrl ? (
                  'Envía el resumen por WhatsApp para que el negocio confirme disponibilidad y cierre tu reservación.'
                ) : (
                  <>
                    El negocio revisará tu solicitud y se comunicará contigo al
                    teléfono que registraste (
                    <span className="font-semibold text-text-primary">
                      {createdResult.reservation.customerPhone}
                    </span>
                    ) para confirmar disponibilidad.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 rounded-2xl border border-border bg-surface p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-text-muted">
                Evento
              </span>
              <span className="font-bold text-text-primary">
                {createdResult.reservation.eventType}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                Fecha
              </span>
              <span className="text-right font-semibold capitalize text-text-primary">
                {formatIsoDateLabel(createdResult.reservation.eventDate)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
                <Clock className="h-3.5 w-3.5" aria-hidden />
                Horario
              </span>
              <span className="font-semibold text-text-primary">
                {createdResult.reservation.startTime} –{' '}
                {createdResult.reservation.endTime}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
                <Users className="h-3.5 w-3.5" aria-hidden />
                Invitados
              </span>
              <span className="font-semibold text-text-primary">
                {createdResult.reservation.guestCount}{' '}
                {createdResult.reservation.guestCount === 1
                  ? 'persona'
                  : 'personas'}
              </span>
            </div>

            {createdResult.reservation.spaceName && (
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
                  <MapPin className="h-3.5 w-3.5" aria-hidden />
                  Espacio
                </span>
                <span className="font-semibold text-text-primary">
                  {createdResult.reservation.spaceName}
                </span>
              </div>
            )}

            {createdResult.reservation.tables.length > 0 && (
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
                  <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden />
                  {createdResult.reservation.tables.length === 1
                    ? 'Mesa'
                    : 'Mesas'}
                </span>
                <span className="text-right font-semibold text-text-primary">
                  {createdResult.reservation.tables
                    .map((table) => table.name)
                    .join(', ')}
                </span>
              </div>
            )}

            {createdResult.reservation.depositAmount !== null &&
              createdResult.reservation.depositAmount > 0 && (
                <div className="flex items-center justify-between gap-3 border-t border-border pt-2.5">
                  <span className="text-xs font-medium text-text-muted">
                    Anticipo sugerido
                  </span>
                  <span className="font-bold text-text-primary">
                    {formatMXN(createdResult.reservation.depositAmount)}
                  </span>
                </div>
              )}
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            {createdResult.whatsappUrl ? (
              <Button
                type="button"
                variant="whatsapp"
                size="lg"
                fullWidth
                onClick={() => {
                  window.open(
                    createdResult.whatsappUrl!,
                    '_blank',
                    'noopener,noreferrer'
                  )
                }}
              >
                <MessageCircle className="h-5 w-5" aria-hidden />
                Enviar resumen por WhatsApp
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => void handleCopyMessage()}
              >
                <Copy className="h-4 w-4" aria-hidden />
                {copiedSummary ? '¡Resumen copiado!' : 'Copiar resumen'}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="md"
              fullWidth
              onClick={resetAndClose}
            >
              Volver al catálogo
            </Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs font-semibold text-status-danger"
              >
                {error}
              </div>
            )}

            {config.eventDepositRequired && (
              <div className="flex items-start gap-2.5 rounded-xl border border-border bg-status-warning-soft px-3.5 py-2.5 text-xs text-status-warning">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <p className="font-medium">
                  {config.eventDepositDefaultAmount !== null &&
                  config.eventDepositDefaultAmount > 0
                    ? `Esta reservación requiere un anticipo sugerido de ${formatMXN(config.eventDepositDefaultAmount)} para confirmar tu fecha.`
                    : 'Este negocio solicita un anticipo para confirmar tu fecha.'}
                </p>
              </div>
            )}

            <Input
              id="public-event-type"
              label="Tipo de evento"
              placeholder="Ej. Cumpleaños, reunión familiar, aniversario"
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              required
            />

            {config.spaces.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="public-event-space"
                  className="text-sm font-medium text-text-primary"
                >
                  Espacio (opcional)
                </label>
                <select
                  id="public-event-space"
                  value={spaceId}
                  onChange={(e) => {
                    setError(null)
                    setSpaceId(e.target.value)
                  }}
                  className="h-11 w-full rounded-xl border border-border-strong bg-surface-elevated px-3.5 text-base text-text-primary focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1"
                >
                  <option value="">Sin espacio específico</option>
                  {config.spaces.map((space) => (
                    <option key={space.id} value={space.id}>
                      {space.name} (hasta {space.capacity}{' '}
                      {space.capacity === 1 ? 'persona' : 'personas'})
                    </option>
                  ))}
                </select>
                {selectedSpace?.description && (
                  <p className="text-xs text-text-muted">
                    {selectedSpace.description}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                id="public-event-date"
                label="Fecha"
                type="date"
                min={todayDateKey}
                value={eventDate}
                onChange={(e) => {
                  setError(null)
                  setEventDate(e.target.value)
                }}
                required
              />

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="public-event-start"
                  className="text-sm font-medium text-text-primary"
                >
                  Hora inicio
                </label>
                <select
                  id="public-event-start"
                  value={startTimeOptions.includes(startTime) ? startTime : ''}
                  onChange={(e) => handleStartTimeChange(e.target.value)}
                  disabled={
                    isTimeSelectionDisabled || startTimeOptions.length === 0
                  }
                  required
                  className="h-11 w-full rounded-xl border border-border-strong bg-surface-elevated px-3.5 text-base text-text-primary focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {startTimeOptions.length === 0 ? (
                    <option value="">No disponible</option>
                  ) : (
                    startTimeOptions.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="public-event-end"
                  className="text-sm font-medium text-text-primary"
                >
                  Hora fin
                </label>
                <select
                  id="public-event-end"
                  value={endTimeOptions.includes(endTime) ? endTime : ''}
                  onChange={(e) => {
                    setError(null)
                    setEndTimeTouched(true)
                    setEndTime(e.target.value)
                  }}
                  disabled={
                    isTimeSelectionDisabled || endTimeOptions.length === 0
                  }
                  required
                  className="h-11 w-full rounded-xl border border-border-strong bg-surface-elevated px-3.5 text-base text-text-primary focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {endTimeOptions.length === 0 ? (
                    <option value="">No disponible</option>
                  ) : (
                    endTimeOptions.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {!isLoadingAvailability &&
              availability &&
              !isPastDate &&
              !isClosedDay &&
              availability.openTime &&
              availability.closeTime && (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
                  <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span>
                    Horario de atención este día: {availability.openTime} –{' '}
                    {availability.closeTime}
                  </span>
                </p>
              )}

            {isLoadingAvailability ? (
              <div className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs text-text-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden />
                <span>Consultando disponibilidad para esta fecha...</span>
              </div>
            ) : isPastDate ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs font-semibold text-status-danger"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  No es posible reservar en una fecha que ya pasó. Elige otra
                  fecha.
                </span>
              </div>
            ) : isClosedDay ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs font-semibold text-status-danger"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>La tienda no abre este día. Elige otra fecha.</span>
              </div>
            ) : noSlotsLeftToday ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs font-semibold text-status-danger"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  Ya no hay horarios disponibles para hoy. Elige otra fecha.
                </span>
              </div>
            ) : occupiedSlotsForSelection.length > 0 ? (
              <div className="space-y-2 rounded-xl border border-border bg-surface px-3.5 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-text-primary">
                    <Clock className="h-3.5 w-3.5 text-text-muted" aria-hidden />
                    Horarios ocupados ese día
                  </p>
                  {availability && availability.bufferMinutes > 0 && (
                    <span className="text-[11px] font-medium text-text-muted">
                      Margen de {availability.bufferMinutes} min entre eventos
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {occupiedSlotsForSelection.map((slot, index) => (
                    <span
                      key={`${slot.startTime}-${slot.endTime}-${index}`}
                      className="inline-flex items-center rounded-lg border border-border bg-surface-elevated px-2.5 py-1 text-xs font-semibold text-text-primary"
                    >
                      {slot.startTime} – {slot.endTime}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {!isClosedDay && isOutOfOpeningHours && availability && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs font-semibold text-status-danger"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>
                  El horario elegido está fuera del horario de atención (
                  {availability.openTime} – {availability.closeTime}).
                </span>
              </div>
            )}

            {hasConflict && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs text-status-danger"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <div>
                  <p className="font-bold">
                    Esta zona no está disponible en ese horario
                  </p>
                  <p className="mt-0.5 font-medium opacity-90">
                    {conflictingSlot
                      ? `Existe un evento confirmado de ${conflictingSlot.startTime} a ${conflictingSlot.endTime}${
                          availability && availability.bufferMinutes > 0
                            ? ` (más ${availability.bufferMinutes} min de margen)`
                            : ''
                        }. Elige otro horario o espacio.`
                      : 'Todas las mesas están ocupadas en este horario. Elige otro horario o fecha.'}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Input
                id="public-event-guests"
                label="Número de invitados"
                type="number"
                inputMode="numeric"
                min={1}
                max={effectiveGuestLimit ?? 10000}
                value={guestCount}
                onChange={(e) => {
                  setError(null)
                  setGuestCount(e.target.value)
                }}
                error={
                  exceedsAvailableCapacity && effectiveGuestLimit !== null
                    ? `La capacidad disponible en este horario es de hasta ${effectiveGuestLimit} ${effectiveGuestLimit === 1 ? 'persona' : 'personas'}.`
                    : undefined
                }
                helperText={guestHelperText}
                required
              />
              {availableTables.length > 0 && !exceedsAvailableCapacity && (
                <p className="text-xs text-text-muted">
                  El establecimiento asignará y juntará las mesas según tu
                  número de invitados.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                id="public-event-customer-name"
                label="Tu nombre"
                placeholder="Ej. Ana López"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                required
              />
              <Input
                id="public-event-customer-phone"
                label="WhatsApp / Teléfono"
                type="tel"
                inputMode="tel"
                placeholder="10 dígitos"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="public-event-notes"
                className="text-sm font-medium text-text-primary"
              >
                Notas adicionales (opcional)
              </label>
              <textarea
                id="public-event-notes"
                rows={3}
                maxLength={600}
                placeholder="Decoración, menú especial, montaje o cualquier detalle importante..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-border-strong bg-surface-elevated px-3.5 py-2.5 text-base text-text-primary placeholder:text-text-muted focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1"
              />
            </div>
          </div>

          <div className="space-y-2.5 border-t border-border bg-surface px-5 py-3.5">
            {hasConflict && (
              <p
                role="alert"
                className="text-xs font-semibold text-status-danger"
              >
                Esta zona no está disponible en ese horario. Ajusta la hora o el
                espacio para continuar.
              </p>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={isSubmitting}
                onClick={resetAndClose}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isSubmitting}
                disabled={isSubmitDisabled || hasConflict}
              >
                <CalendarDays className="h-4 w-4" aria-hidden />
                Solicitar reservación
              </Button>
            </div>
          </div>
        </form>
      )}
    </ResponsiveModal>
  )
}
