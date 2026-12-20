'use client'

import { useId, useMemo, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  StickyNote,
  User,
  Users,
  UtensilsCrossed,
  X,
  XCircle,
} from 'lucide-react'

import {
  assignEventReservationTablesAction,
  confirmEventReservationAction,
  createManualEventReservationAction,
  updateEventDepositAction,
  updateEventReservationStatusAction,
} from '@/src/app/actions/events.actions'
import { Button } from '@/src/components/ui/Button'
import { Input } from '@/src/components/ui/Input'
import { ResponsiveModal } from '@/src/components/ui/ResponsiveModal'
import { Switch } from '@/src/components/ui/Switch'
import { PaginationBar } from '@/src/components/shared/PaginationBar'
import { getMexicoDateKey } from '@/src/lib/date-mx'
import {
  buildEventReservationWhatsAppUrl,
  computeDefaultEndTime,
  computeEventReservationSummary,
  extractCalendarDateKey,
  hasTimeOverlap,
  isValidTimeRange,
} from '@/src/modules/events/event-rules'
import type {
  EventReservationDTO,
  EventReservationStatus,
  EventSettingsDTO,
  EventSpaceDTO,
  EventTableDTO,
} from '@/src/modules/events/event.types'

interface ReservationsDashboardClientProps {
  storeName: string
  initialSettings: EventSettingsDTO
  initialSpaces: EventSpaceDTO[]
  initialTables?: EventTableDTO[]
  initialReservations: EventReservationDTO[]
}

type StatusTabId = 'PENDING' | 'CONFIRMED' | 'HISTORY'
type DateFilterMode = 'TODAY' | 'ALL' | 'CUSTOM'

const RESERVATIONS_PAGE_SIZE = 6

const STATUS_BADGE: Record<
  EventReservationStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: 'Pendiente',
    className: 'bg-status-warning-soft text-status-warning',
  },
  CONFIRMED: {
    label: 'Confirmada',
    className: 'bg-status-success-soft text-status-success',
  },
  COMPLETED: {
    label: 'Completada',
    className: 'bg-surface-subtle text-text-primary',
  },
  CANCELLED: {
    label: 'Cancelada',
    className: 'bg-status-danger-soft text-status-danger',
  },
}

function formatMXN(amount: number): string {
  return `$${amount.toLocaleString('es-MX', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} MXN`
}

function formatEventDateShort(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return isoDate.slice(0, 10)
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function buildOwnerFollowUpUrl(
  storeName: string,
  reservation: EventReservationDTO
): string | null {
  const statusHint =
    reservation.status === 'CONFIRMED'
      ? 'tu reservación ya está confirmada'
      : reservation.status === 'PENDING'
        ? 'recibimos tu solicitud de reservación'
        : 'te escribimos sobre tu reservación'

  const dateText = formatEventDateShort(reservation.eventDate)
  const locationNames = [
    reservation.spaceName,
    ...reservation.tables.map((table) => table.name),
  ].filter((name): name is string => Boolean(name))
  const locationPart =
    locationNames.length > 0 ? ` en ${locationNames.join(' · ')}` : ''
  const message = `Hola ${reservation.customerName}, te escribimos de ${storeName}: ${statusHint} para tu evento "${reservation.eventType}" el ${dateText} de ${reservation.startTime} a ${reservation.endTime}${locationPart}.`

  return buildEventReservationWhatsAppUrl(reservation.customerPhone, message)
}

function getBookedTableIdsForSlot(params: {
  reservations: readonly EventReservationDTO[]
  eventDate: string
  startTime: string
  endTime: string
  bufferMinutes: number
  excludeReservationId?: string
}): Set<string> {
  const booked = new Set<string>()
  const targetDateKey = extractCalendarDateKey(params.eventDate)
  if (!targetDateKey || !isValidTimeRange(params.startTime, params.endTime)) {
    return booked
  }

  for (const reservation of params.reservations) {
    if (reservation.status !== 'CONFIRMED') continue
    if (
      params.excludeReservationId &&
      reservation.id === params.excludeReservationId
    ) {
      continue
    }
    if (reservation.tables.length === 0) continue
    if (extractCalendarDateKey(reservation.eventDate) !== targetDateKey) {
      continue
    }

    if (
      hasTimeOverlap(
        params.startTime,
        params.endTime,
        reservation.startTime,
        reservation.endTime,
        params.bufferMinutes
      )
    ) {
      for (const table of reservation.tables) {
        booked.add(table.id)
      }
    }
  }

  return booked
}

function MultiTableSelector({
  tables,
  selectedTableIds,
  bookedTableIds,
  guestCount,
  onToggleTable,
  disabled = false,
}: {
  tables: readonly EventTableDTO[]
  selectedTableIds: readonly string[]
  bookedTableIds: ReadonlySet<string>
  guestCount: number
  onToggleTable: (tableId: string) => void
  disabled?: boolean
}) {
  const selectedSet = new Set(selectedTableIds)
  const combinedCapacity = tables.reduce(
    (sum, table) => (selectedSet.has(table.id) ? sum + table.capacity : sum),
    0
  )
  const safeGuests = Number.isFinite(guestCount) && guestCount > 0 ? guestCount : 1
  const missingSeats =
    selectedTableIds.length > 0 ? Math.max(0, safeGuests - combinedCapacity) : 0

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-text-primary">
          Mesas a asignar (puedes juntar varias)
        </span>
        {selectedTableIds.length > 0 && (
          <span
            className={`text-xs font-bold ${
              missingSeats > 0 ? 'text-status-danger' : 'text-status-success'
            }`}
          >
            Capacidad combinada: {combinedCapacity}{' '}
            {combinedCapacity === 1 ? 'persona' : 'personas'}
          </span>
        )}
      </div>

      <div
        role="group"
        aria-label="Seleccionar mesas para juntar"
        className="flex flex-wrap gap-2"
      >
        {tables.map((table) => {
          const isSelected = selectedSet.has(table.id)
          const isBooked = bookedTableIds.has(table.id)
          const chipDisabled = disabled || (isBooked && !isSelected)

          return (
            <button
              key={table.id}
              type="button"
              aria-pressed={isSelected}
              disabled={chipDisabled}
              onClick={() => onToggleTable(table.id)}
              className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed ${
                isBooked && !isSelected
                  ? 'border-border bg-surface-subtle text-text-muted opacity-60'
                  : isSelected && isBooked
                    ? 'border-status-danger bg-status-danger-soft text-status-danger'
                    : isSelected
                      ? 'border-brand-primary bg-brand-primary text-brand-primary-fg shadow-2xs'
                      : 'border-border-strong bg-surface-elevated text-text-primary hover:bg-surface'
              }`}
            >
              {isSelected ? (
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />
              ) : (
                <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden />
              )}
              <span>{table.name}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  isSelected && !isBooked
                    ? 'bg-white/20 text-brand-primary-fg'
                    : 'bg-surface-subtle text-text-muted'
                }`}
              >
                {table.capacity} pers.
              </span>
              {isBooked && (
                <span className="rounded-full bg-status-danger-soft px-1.5 py-0.5 text-[10px] font-bold text-status-danger">
                  Ocupada
                </span>
              )}
            </button>
          )
        })}
      </div>

      {selectedTableIds.length === 0 ? (
        <p className="text-xs text-text-muted">
          Opcional. Toca una o más mesas para unirlas y alcanzar los{' '}
          {safeGuests} {safeGuests === 1 ? 'invitado' : 'invitados'}.
        </p>
      ) : missingSeats > 0 ? (
        <p className="text-xs font-semibold text-status-danger">
          Faltan {missingSeats} {missingSeats === 1 ? 'lugar' : 'lugares'} para{' '}
          {safeGuests} {safeGuests === 1 ? 'invitado' : 'invitados'}. Agrega
          otra mesa o ajusta el número de personas.
        </p>
      ) : (
        <p className="text-xs font-medium text-status-success">
          Capacidad suficiente para {safeGuests}{' '}
          {safeGuests === 1 ? 'invitado' : 'invitados'}.
        </p>
      )}
    </div>
  )
}

function sortReservations(
  list: EventReservationDTO[]
): EventReservationDTO[] {
  return [...list].sort((a, b) => {
    const dateCompare = a.eventDate.localeCompare(b.eventDate)
    if (dateCompare !== 0) return dateCompare
    const timeCompare = a.startTime.localeCompare(b.startTime)
    if (timeCompare !== 0) return timeCompare
    return b.createdAt.localeCompare(a.createdAt)
  })
}

export function ReservationsDashboardClient({
  storeName,
  initialSettings,
  initialSpaces,
  initialTables = [],
  initialReservations,
}: ReservationsDashboardClientProps) {
  const manualModalTitleId = useId()
  const tablesModalTitleId = useId()
  const todayDateKey = useMemo(() => getMexicoDateKey(), [])

  const [reservations, setReservations] = useState<EventReservationDTO[]>(() =>
    sortReservations(initialReservations)
  )
  const [activeTab, setActiveTab] = useState<StatusTabId>('PENDING')
  const [dateMode, setDateMode] = useState<DateFilterMode>('TODAY')
  const [selectedDate, setSelectedDate] = useState<string>(todayDateKey)
  const [searchQuery, setSearchQuery] = useState('')
  const [spaceFilter, setSpaceFilter] = useState<string>('ALL')
  const [currentPage, setCurrentPage] = useState(1)

  const [busyReservationId, setBusyReservationId] = useState<string | null>(
    null
  )
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState<{
    kind: 'success' | 'error'
    text: string
  } | null>(null)

  // Manual reservation modal state
  const [isManualModalOpen, setIsManualModalOpen] = useState(false)
  const defaultStartTime = '16:00'
  const defaultEndTime =
    computeDefaultEndTime(
      defaultStartTime,
      initialSettings.eventDefaultHours
    ) ?? '19:00'

  const [manualEventType, setManualEventType] = useState('')
  const [manualSpaceId, setManualSpaceId] = useState('')
  const [manualTableIds, setManualTableIds] = useState<string[]>([])
  const [manualEventDate, setManualEventDate] = useState(todayDateKey)
  const [manualStartTime, setManualStartTime] = useState(defaultStartTime)
  const [manualEndTime, setManualEndTime] = useState(defaultEndTime)
  const [manualEndTouched, setManualEndTouched] = useState(false)
  const [manualGuestCount, setManualGuestCount] = useState('15')
  const [manualCustomerName, setManualCustomerName] = useState('')
  const [manualCustomerPhone, setManualCustomerPhone] = useState('')
  const [manualNotes, setManualNotes] = useState('')
  const [manualDepositAmount, setManualDepositAmount] = useState(
    initialSettings.eventDepositRequired &&
      initialSettings.eventDepositDefaultAmount !== null
      ? String(initialSettings.eventDepositDefaultAmount)
      : ''
  )
  const [manualDepositPaid, setManualDepositPaid] = useState(false)
  const [manualStatus, setManualStatus] = useState<'PENDING' | 'CONFIRMED'>(
    'CONFIRMED'
  )
  const [isSubmittingManual, setIsSubmittingManual] = useState(false)
  const [manualError, setManualError] = useState<string | null>(null)

  // Confirm & assign tables modal state
  const [tablesModalTarget, setTablesModalTarget] = useState<{
    reservation: EventReservationDTO
    mode: 'confirm' | 'edit'
  } | null>(null)
  const [modalSelectedTableIds, setModalSelectedTableIds] = useState<string[]>(
    []
  )
  const [isSavingTablesModal, setIsSavingTablesModal] = useState(false)
  const [tablesModalError, setTablesModalError] = useState<string | null>(null)

  const activeDateKey = useMemo(() => {
    if (dateMode === 'TODAY') return todayDateKey
    if (dateMode === 'CUSTOM') return extractCalendarDateKey(selectedDate)
    return null
  }, [dateMode, todayDateKey, selectedDate])

  const dateScopedReservations = useMemo(() => {
    if (!activeDateKey) return reservations
    return reservations.filter(
      (item) => extractCalendarDateKey(item.eventDate) === activeDateKey
    )
  }, [reservations, activeDateKey])

  const summary = useMemo(
    () => computeEventReservationSummary(dateScopedReservations, todayDateKey),
    [dateScopedReservations, todayDateKey]
  )

  const historyCount = summary.cancelledCount + summary.completedCount

  const filteredReservations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    return dateScopedReservations.filter((item) => {
      const matchesTab =
        activeTab === 'PENDING'
          ? item.status === 'PENDING'
          : activeTab === 'CONFIRMED'
            ? item.status === 'CONFIRMED'
            : item.status === 'CANCELLED' || item.status === 'COMPLETED'

      if (!matchesTab) return false

      if (spaceFilter !== 'ALL') {
        if (spaceFilter === 'NONE' && item.spaceId !== null) return false
        if (spaceFilter !== 'NONE' && item.spaceId !== spaceFilter) return false
      }

      if (!query) return true

      return (
        item.customerName.toLowerCase().includes(query) ||
        item.customerPhone.toLowerCase().includes(query) ||
        item.eventType.toLowerCase().includes(query) ||
        (item.spaceName?.toLowerCase().includes(query) ?? false) ||
        item.tables.some((table) =>
          table.name.toLowerCase().includes(query)
        ) ||
        (item.notes?.toLowerCase().includes(query) ?? false)
      )
    })
  }, [dateScopedReservations, activeTab, spaceFilter, searchQuery])

  const totalPages = Math.max(
    1,
    Math.ceil(filteredReservations.length / RESERVATIONS_PAGE_SIZE)
  )
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)

  const paginatedReservations = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * RESERVATIONS_PAGE_SIZE
    return filteredReservations.slice(
      startIndex,
      startIndex + RESERVATIONS_PAGE_SIZE
    )
  }, [filteredReservations, safeCurrentPage])

  const hasSecondaryFilters =
    searchQuery.trim().length > 0 || spaceFilter !== 'ALL'
  const hasNonDefaultFilters =
    hasSecondaryFilters || dateMode !== 'TODAY' || activeTab !== 'PENDING'

  const handleTabChange = (nextTab: StatusTabId) => {
    setActiveTab(nextTab)
    setCurrentPage(1)
  }

  const handleDateModeChange = (nextMode: DateFilterMode) => {
    setDateMode(nextMode)
    if (nextMode === 'TODAY') {
      setSelectedDate(todayDateKey)
    }
    setCurrentPage(1)
  }

  const handleCustomDateChange = (nextDate: string) => {
    const trimmed = nextDate.trim()
    if (!trimmed) {
      setDateMode('TODAY')
      setSelectedDate(todayDateKey)
      setCurrentPage(1)
      return
    }
    setSelectedDate(trimmed)
    setDateMode(trimmed === todayDateKey ? 'TODAY' : 'CUSTOM')
    setCurrentPage(1)
  }

  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    setCurrentPage(1)
  }

  const handleSpaceFilterChange = (value: string) => {
    setSpaceFilter(value)
    setCurrentPage(1)
  }

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const clearFilters = () => {
    setActiveTab('PENDING')
    setSearchQuery('')
    setSpaceFilter('ALL')
    setDateMode('TODAY')
    setSelectedDate(todayDateKey)
    setCurrentPage(1)
  }

  const updateLocalReservation = (updated: EventReservationDTO) => {
    setReservations((prev) =>
      sortReservations(
        prev.map((item) => (item.id === updated.id ? updated : item))
      )
    )
  }

  const clearCardError = (reservationId: string) => {
    setCardErrors((prev) => {
      if (!(reservationId in prev)) return prev
      const next = { ...prev }
      delete next[reservationId]
      return next
    })
  }

  const openTablesModal = (
    reservation: EventReservationDTO,
    mode: 'confirm' | 'edit'
  ) => {
    setTablesModalError(null)
    setModalSelectedTableIds(reservation.tables.map((table) => table.id))
    setTablesModalTarget({ reservation, mode })
  }

  const closeTablesModal = () => {
    if (isSavingTablesModal) return
    setTablesModalTarget(null)
    setTablesModalError(null)
  }

  const handleToggleModalTable = (tableId: string) => {
    setTablesModalError(null)
    setModalSelectedTableIds((prev) =>
      prev.includes(tableId)
        ? prev.filter((id) => id !== tableId)
        : [...prev, tableId]
    )
  }

  const handleSubmitTablesModal = async () => {
    if (!tablesModalTarget || isSavingTablesModal) return
    const { reservation, mode } = tablesModalTarget
    setTablesModalError(null)
    setBanner(null)
    clearCardError(reservation.id)
    setIsSavingTablesModal(true)

    try {
      const result =
        mode === 'confirm'
          ? await confirmEventReservationAction(
              reservation.id,
              modalSelectedTableIds
            )
          : await assignEventReservationTablesAction({
              reservationId: reservation.id,
              tableIds: modalSelectedTableIds,
            })

      if (!result.success) {
        setTablesModalError(result.error)
        return
      }

      updateLocalReservation(result.data)
      setTablesModalTarget(null)
      setBanner({
        kind: 'success',
        text:
          mode === 'confirm'
            ? `Reservación de ${result.data.customerName} confirmada.`
            : `Mesas actualizadas para ${result.data.customerName}.`,
      })
    } finally {
      setIsSavingTablesModal(false)
    }
  }

  const handleConfirmReservation = async (reservation: EventReservationDTO) => {
    if (initialTables.length > 0) {
      openTablesModal(reservation, 'confirm')
      return
    }

    if (busyReservationId) return
    setBanner(null)
    clearCardError(reservation.id)
    setBusyReservationId(reservation.id)

    try {
      const result = await confirmEventReservationAction(reservation.id)
      if (!result.success) {
        setCardErrors((prev) => ({ ...prev, [reservation.id]: result.error }))
        setBanner({ kind: 'error', text: result.error })
        return
      }

      updateLocalReservation(result.data)
      setBanner({
        kind: 'success',
        text: `Reservación de ${result.data.customerName} confirmada.`,
      })
    } finally {
      setBusyReservationId(null)
    }
  }

  const handleStatusChange = async (
    reservation: EventReservationDTO,
    nextStatus: EventReservationStatus
  ) => {
    if (busyReservationId) return
    setBanner(null)
    clearCardError(reservation.id)
    setBusyReservationId(reservation.id)

    try {
      const result = await updateEventReservationStatusAction({
        reservationId: reservation.id,
        status: nextStatus,
      })
      if (!result.success) {
        setCardErrors((prev) => ({ ...prev, [reservation.id]: result.error }))
        setBanner({ kind: 'error', text: result.error })
        return
      }

      updateLocalReservation(result.data)
      const label =
        nextStatus === 'COMPLETED'
          ? 'marcada como completada'
          : nextStatus === 'CANCELLED'
            ? 'cancelada'
            : 'actualizada'
      setBanner({
        kind: 'success',
        text: `Reservación de ${result.data.customerName} ${label}.`,
      })
    } finally {
      setBusyReservationId(null)
    }
  }

  const handleToggleDepositPaid = async (reservation: EventReservationDTO) => {
    if (busyReservationId) return
    setBanner(null)
    clearCardError(reservation.id)
    setBusyReservationId(reservation.id)

    try {
      const nextPaid = !reservation.depositPaid
      const result = await updateEventDepositAction({
        reservationId: reservation.id,
        depositAmount: reservation.depositAmount,
        depositPaid: nextPaid,
      })
      if (!result.success) {
        setCardErrors((prev) => ({ ...prev, [reservation.id]: result.error }))
        setBanner({ kind: 'error', text: result.error })
        return
      }

      updateLocalReservation(result.data)
      setBanner({
        kind: 'success',
        text: nextPaid
          ? `Anticipo marcado como pagado (${result.data.customerName}).`
          : `Anticipo marcado como pendiente (${result.data.customerName}).`,
      })
    } finally {
      setBusyReservationId(null)
    }
  }

  const openManualModal = () => {
    setManualError(null)
    setManualEventType('')
    setManualSpaceId('')
    setManualTableIds([])
    setManualEventDate(todayDateKey)
    setManualStartTime(defaultStartTime)
    setManualEndTime(defaultEndTime)
    setManualEndTouched(false)
    setManualGuestCount('15')
    setManualCustomerName('')
    setManualCustomerPhone('')
    setManualNotes('')
    setManualDepositAmount(
      initialSettings.eventDepositRequired &&
        initialSettings.eventDepositDefaultAmount !== null
        ? String(initialSettings.eventDepositDefaultAmount)
        : ''
    )
    setManualDepositPaid(false)
    setManualStatus('CONFIRMED')
    setIsManualModalOpen(true)
  }

  const closeManualModal = () => {
    if (isSubmittingManual) return
    setIsManualModalOpen(false)
  }

  const handleManualStartTimeChange = (nextStart: string) => {
    setManualError(null)
    setManualStartTime(nextStart)
    if (!manualEndTouched) {
      const computed = computeDefaultEndTime(
        nextStart,
        initialSettings.eventDefaultHours
      )
      if (computed) setManualEndTime(computed)
    }
  }

  const handleToggleManualTable = (tableId: string) => {
    setManualError(null)
    setManualTableIds((prev) =>
      prev.includes(tableId)
        ? prev.filter((id) => id !== tableId)
        : [...prev, tableId]
    )
  }

  const handleCreateManual = async (event: FormEvent) => {
    event.preventDefault()
    if (isSubmittingManual) return
    setManualError(null)
    setIsSubmittingManual(true)

    try {
      const result = await createManualEventReservationAction({
        spaceId: manualSpaceId || null,
        tableIds: manualTableIds,
        customerName: manualCustomerName,
        customerPhone: manualCustomerPhone,
        eventType: manualEventType,
        eventDate: manualEventDate,
        startTime: manualStartTime,
        endTime: manualEndTime,
        guestCount: Number(manualGuestCount),
        notes: manualNotes.trim() || null,
        depositAmount:
          manualDepositAmount.trim() === ''
            ? null
            : Number(manualDepositAmount),
        depositPaid: manualDepositPaid,
        status: manualStatus,
      })

      if (!result.success) {
        setManualError(result.error)
        return
      }

      setReservations((prev) => sortReservations([...prev, result.data]))
      setActiveTab(
        result.data.status === 'CONFIRMED' ? 'CONFIRMED' : 'PENDING'
      )
      const createdDateKey = extractCalendarDateKey(result.data.eventDate)
      if (createdDateKey && activeDateKey && createdDateKey !== activeDateKey) {
        setSelectedDate(createdDateKey)
        setDateMode(createdDateKey === todayDateKey ? 'TODAY' : 'CUSTOM')
      }
      setCurrentPage(1)
      setBanner({
        kind: 'success',
        text: `Reserva manual creada para ${result.data.customerName}.`,
      })
      setIsManualModalOpen(false)
    } finally {
      setIsSubmittingManual(false)
    }
  }

  const selectedManualSpace = useMemo(
    () => initialSpaces.find((space) => space.id === manualSpaceId) ?? null,
    [initialSpaces, manualSpaceId]
  )

  const manualBookedTableIds = useMemo(
    () =>
      getBookedTableIdsForSlot({
        reservations,
        eventDate: manualEventDate,
        startTime: manualStartTime,
        endTime: manualEndTime,
        bufferMinutes: initialSettings.eventBufferMinutes,
      }),
    [
      reservations,
      manualEventDate,
      manualStartTime,
      manualEndTime,
      initialSettings.eventBufferMinutes,
    ]
  )

  const modalBookedTableIds = useMemo(() => {
    if (!tablesModalTarget) return new Set<string>()
    const { reservation } = tablesModalTarget
    return getBookedTableIdsForSlot({
      reservations,
      eventDate: reservation.eventDate,
      startTime: reservation.startTime,
      endTime: reservation.endTime,
      bufferMinutes: initialSettings.eventBufferMinutes,
      excludeReservationId: reservation.id,
    })
  }, [reservations, tablesModalTarget, initialSettings.eventBufferMinutes])

  const manualCombinedTableCapacity = useMemo(() => {
    const selectedSet = new Set(manualTableIds)
    return initialTables.reduce(
      (sum, table) => (selectedSet.has(table.id) ? sum + table.capacity : sum),
      0
    )
  }, [initialTables, manualTableIds])

  const manualGuestHelperText = useMemo(() => {
    const hints: string[] = []
    if (selectedManualSpace) {
      hints.push(`Espacio: máx. ${selectedManualSpace.capacity} personas`)
    }
    if (manualTableIds.length > 0) {
      hints.push(
        `Capacidad combinada: ${manualCombinedTableCapacity} ${manualCombinedTableCapacity === 1 ? 'persona' : 'personas'}`
      )
    }
    if (initialSettings.eventMaxGuests !== null) {
      hints.push(`Máximo general: ${initialSettings.eventMaxGuests}`)
    }
    return hints.length > 0 ? `${hints.join(' · ')}.` : undefined
  }, [
    selectedManualSpace,
    manualTableIds.length,
    manualCombinedTableCapacity,
    initialSettings.eventMaxGuests,
  ])

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 pb-24">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-text-primary">
            Reservaciones de eventos
          </h1>
          <p className="mt-0.5 text-xs text-text-muted sm:text-sm">
            Confirma solicitudes, evita empalmes de horario y controla anticipos
            en un solo lugar.
          </p>
        </div>

        <Button
          type="button"
          size="md"
          onClick={openManualModal}
          className="w-full sm:w-auto"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Nueva reserva manual
        </Button>
      </div>

      {/* Summary KPI pills */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
        <button
          type="button"
          onClick={() => handleTabChange('PENDING')}
          className={`flex cursor-pointer flex-col rounded-2xl border p-3.5 text-left transition-colors ${
            activeTab === 'PENDING'
              ? 'border-status-warning bg-status-warning-soft/70'
              : 'border-border bg-surface-elevated hover:bg-surface'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-status-warning">
            Pendientes
          </span>
          <span className="mt-1 text-2xl font-extrabold text-text-primary">
            {summary.pendingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('CONFIRMED')}
          className={`flex cursor-pointer flex-col rounded-2xl border p-3.5 text-left transition-colors ${
            activeTab === 'CONFIRMED'
              ? 'border-status-success bg-status-success-soft/70'
              : 'border-border bg-surface-elevated hover:bg-surface'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-status-success">
            Confirmadas
          </span>
          <span className="mt-1 text-2xl font-extrabold text-text-primary">
            {summary.confirmedCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('HISTORY')}
          className={`flex cursor-pointer flex-col rounded-2xl border p-3.5 text-left transition-colors ${
            activeTab === 'HISTORY'
              ? 'border-border-strong bg-surface-subtle'
              : 'border-border bg-surface-elevated hover:bg-surface'
          }`}
        >
          <span className="text-[11px] font-bold uppercase tracking-wide text-text-muted">
            Completadas
          </span>
          <span className="mt-1 text-2xl font-extrabold text-text-primary">
            {summary.completedCount}
          </span>
        </button>
      </div>

      {/* Global action feedback */}
      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold sm:text-sm ${
            banner.kind === 'error'
              ? 'border-status-danger/30 bg-status-danger-soft text-status-danger'
              : 'border-status-success/30 bg-status-success-soft text-status-success'
          }`}
        >
          <span className="flex items-start gap-2">
            {banner.kind === 'error' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            )}
            <span>{banner.text}</span>
          </span>
          <button
            type="button"
            aria-label="Ocultar aviso"
            onClick={() => setBanner(null)}
            className="shrink-0 cursor-pointer rounded-lg p-1 opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}

      {/* Date filter + Tabs + Search + Space filter */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface-elevated p-3.5 shadow-2xs">
        {/* Date Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div
            role="group"
            aria-label="Filtrar reservaciones por fecha"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              aria-pressed={dateMode === 'TODAY'}
              onClick={() => handleDateModeChange('TODAY')}
              className={`inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors sm:text-sm ${
                dateMode === 'TODAY'
                  ? 'border-brand-primary bg-brand-primary text-brand-primary-fg shadow-2xs'
                  : 'border-border-strong bg-surface text-text-primary hover:bg-surface-subtle'
              }`}
            >
              <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
              <span>Hoy</span>
            </button>

            <button
              type="button"
              aria-pressed={dateMode === 'ALL'}
              onClick={() => handleDateModeChange('ALL')}
              className={`inline-flex h-10 cursor-pointer items-center rounded-xl border px-3.5 text-xs font-bold transition-colors sm:text-sm ${
                dateMode === 'ALL'
                  ? 'border-brand-primary bg-brand-primary text-brand-primary-fg shadow-2xs'
                  : 'border-border-strong bg-surface text-text-primary hover:bg-surface-subtle'
              }`}
            >
              Todas
            </button>

            <input
              type="date"
              aria-label="Filtrar por fecha específica"
              value={dateMode === 'CUSTOM' ? selectedDate : ''}
              onChange={(e) => handleCustomDateChange(e.target.value)}
              className={`h-10 rounded-xl border px-3 text-xs font-semibold transition-colors focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring sm:text-sm ${
                dateMode === 'CUSTOM'
                  ? 'border-brand-primary bg-surface-elevated text-text-primary'
                  : 'border-border-strong bg-surface text-text-muted'
              }`}
            />
          </div>

          <p className="text-xs font-medium text-text-muted">
            {dateMode === 'TODAY'
              ? `Mostrando hoy (${formatEventDateShort(todayDateKey)})`
              : dateMode === 'CUSTOM' && activeDateKey
                ? `Fecha: ${formatEventDateShort(activeDateKey)}`
                : `Todas las fechas (${reservations.length})`}
          </p>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Filtrar reservaciones por estado"
            className="flex flex-wrap gap-1.5 rounded-xl bg-surface p-1"
          >
            {(
              [
                {
                  id: 'PENDING' as const,
                  label: 'Pendientes',
                  count: summary.pendingCount,
                },
                {
                  id: 'CONFIRMED' as const,
                  label: 'Confirmadas',
                  count: summary.confirmedCount,
                },
                {
                  id: 'HISTORY' as const,
                  label: 'Canceladas / Historial',
                  count: historyCount,
                },
              ] as const
            ).map((tab) => {
              const isSelected = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleTabChange(tab.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors sm:text-sm ${
                    isSelected
                      ? 'bg-brand-primary text-brand-primary-fg shadow-2xs'
                      : 'text-text-muted hover:bg-surface-elevated hover:text-text-primary'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      isSelected
                        ? 'bg-white/20 text-brand-primary-fg'
                        : 'bg-surface-subtle text-text-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1 sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Buscar cliente, teléfono o evento..."
                aria-label="Buscar reservaciones"
                className="h-10 w-full rounded-xl border border-border-strong bg-surface-elevated pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              />
            </div>

            {initialSpaces.length > 0 && (
              <select
                aria-label="Filtrar por espacio"
                value={spaceFilter}
                onChange={(e) => handleSpaceFilterChange(e.target.value)}
                className="h-10 rounded-xl border border-border-strong bg-surface-elevated px-3 text-sm text-text-primary focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <option value="ALL">Todos los espacios</option>
                <option value="NONE">Sin espacio asignado</option>
                {initialSpaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name}
                  </option>
                ))}
              </select>
            )}

            {hasNonDefaultFilters && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearFilters}
              >
                Limpiar filtros
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Reservations Grid or Empty State */}
      {filteredReservations.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-elevated px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-subtle text-text-muted">
            <CalendarDays className="h-6 w-6" aria-hidden />
          </div>
          <h2 className="mt-3 text-base font-bold text-text-primary">
            {hasSecondaryFilters
              ? 'No encontramos reservaciones con estos filtros'
              : dateMode === 'TODAY'
                ? activeTab === 'PENDING'
                  ? 'No hay solicitudes pendientes para hoy'
                  : activeTab === 'CONFIRMED'
                    ? 'No hay eventos confirmados para hoy'
                    : 'Sin reservaciones en el historial de hoy'
                : dateMode === 'CUSTOM' && activeDateKey
                  ? `Sin reservaciones para el ${formatEventDateShort(activeDateKey)}`
                  : activeTab === 'PENDING'
                    ? 'No hay solicitudes pendientes'
                    : activeTab === 'CONFIRMED'
                      ? 'No hay eventos confirmados todavía'
                      : 'Sin reservaciones en el historial'}
          </h2>
          <p className="mt-1 max-w-md text-xs text-text-muted sm:text-sm">
            {hasSecondaryFilters
              ? 'Prueba ajustando la búsqueda o limpia los filtros para volver a la vista de hoy.'
              : dateMode === 'TODAY' && reservations.length > 0
                ? 'Tienes reservaciones registradas en otras fechas. Puedes ver todas o elegir otro día.'
                : 'Cuando un cliente envíe una solicitud desde tu catálogo o registres una reserva manual, aparecerá aquí.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {hasSecondaryFilters ? (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={clearFilters}
              >
                Limpiar filtros
              </Button>
            ) : (
              <>
                {dateMode !== 'ALL' && reservations.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={() => handleDateModeChange('ALL')}
                  >
                    Ver todas ({reservations.length})
                  </Button>
                )}
                {dateMode === 'CUSTOM' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={clearFilters}
                  >
                    Limpiar filtros
                  </Button>
                )}
                <Button type="button" size="md" onClick={openManualModal}>
                  <Plus className="h-4 w-4" aria-hidden />
                  Nueva reserva manual
                </Button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {paginatedReservations.map((reservation) => {
            const badge = STATUS_BADGE[reservation.status]
            const isBusy = busyReservationId === reservation.id
            const cardError = cardErrors[reservation.id]
            const whatsappHref = buildOwnerFollowUpUrl(storeName, reservation)
            const canConfirm =
              reservation.status === 'PENDING' ||
              reservation.status === 'CANCELLED'
            const canComplete = reservation.status === 'CONFIRMED'
            const canCancel =
              reservation.status === 'PENDING' ||
              reservation.status === 'CONFIRMED'

            return (
              <article
                key={reservation.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface-elevated p-4 shadow-2xs"
              >
                <div className="space-y-3">
                  {/* Top row: event type & status */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-extrabold text-text-primary">
                        {reservation.eventType}
                      </h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-text-muted">
                        <span className="inline-flex items-center gap-1 capitalize">
                          <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                          {formatEventDateShort(reservation.eventDate)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-text-primary">
                          <Clock className="h-3.5 w-3.5" aria-hidden />
                          {reservation.startTime} – {reservation.endTime}
                        </span>
                      </p>
                    </div>

                    <span
                      className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  {/* Space & guests */}
                  <div className="flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface px-2.5 py-1 text-xs font-semibold text-text-primary">
                      <Users
                        className="h-3.5 w-3.5 text-text-muted"
                        aria-hidden
                      />
                      {reservation.guestCount}{' '}
                      {reservation.guestCount === 1 ? 'persona' : 'personas'}
                    </span>

                    {reservation.spaceName && (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface px-2.5 py-1 text-xs font-semibold text-text-primary">
                        <MapPin
                          className="h-3.5 w-3.5 text-text-muted"
                          aria-hidden
                        />
                        {reservation.spaceName}
                      </span>
                    )}

                    {reservation.tables.map((table) => (
                      <span
                        key={table.id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-surface px-2.5 py-1 text-xs font-semibold text-text-primary"
                      >
                        <UtensilsCrossed
                          className="h-3.5 w-3.5 text-text-muted"
                          aria-hidden
                        />
                        {table.name}
                      </span>
                    ))}
                  </div>

                  {/* Customer info */}
                  <div className="space-y-1 rounded-xl border border-border bg-surface p-3 text-xs">
                    <p className="flex items-center gap-2 font-bold text-text-primary">
                      <User
                        className="h-3.5 w-3.5 shrink-0 text-text-muted"
                        aria-hidden
                      />
                      <span className="truncate">
                        {reservation.customerName}
                      </span>
                    </p>
                    <p className="flex items-center gap-2 text-text-muted">
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span>{reservation.customerPhone}</span>
                    </p>
                  </div>

                  {/* Deposit status & toggle */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-text-muted">
                        <DollarSign className="h-3.5 w-3.5" aria-hidden />
                        Anticipo
                      </p>
                      <p className="text-xs font-bold text-text-primary">
                        {reservation.depositAmount !== null &&
                        reservation.depositAmount > 0
                          ? formatMXN(reservation.depositAmount)
                          : 'Sin monto fijo'}
                        <span
                          className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            reservation.depositPaid
                              ? 'bg-status-success-soft text-status-success'
                              : 'bg-status-warning-soft text-status-warning'
                          }`}
                        >
                          {reservation.depositPaid ? 'Pagado' : 'Pendiente'}
                        </span>
                      </p>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => void handleToggleDepositPaid(reservation)}
                      className="shrink-0 text-xs"
                    >
                      {reservation.depositPaid
                        ? 'Quitar pagado'
                        : 'Marcar anticipo pagado'}
                    </Button>
                  </div>

                  {/* Notes */}
                  {reservation.notes && (
                    <div className="flex items-start gap-2 rounded-xl bg-surface-subtle px-3 py-2 text-xs text-text-muted">
                      <StickyNote
                        className="mt-0.5 h-3.5 w-3.5 shrink-0"
                        aria-hidden
                      />
                      <p className="leading-relaxed text-text-primary">
                        {reservation.notes}
                      </p>
                    </div>
                  )}

                  {/* Per-card server error / overlap conflict */}
                  {cardError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-status-danger/30 bg-status-danger-soft px-3 py-2.5 text-xs font-semibold text-status-danger"
                    >
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden
                      />
                      <span>{cardError}</span>
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  {canConfirm && (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      isLoading={isBusy}
                      onClick={() => void handleConfirmReservation(reservation)}
                      className="flex-1"
                    >
                      <Check className="h-4 w-4" aria-hidden />
                      Confirmar
                    </Button>
                  )}

                  {canComplete && initialTables.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => openTablesModal(reservation, 'edit')}
                    >
                      <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden />
                      Mesas
                    </Button>
                  )}

                  {canComplete && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      isLoading={isBusy}
                      onClick={() =>
                        void handleStatusChange(reservation, 'COMPLETED')
                      }
                      className="flex-1"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden />
                      Completada
                    </Button>
                  )}

                  {canCancel && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() =>
                        void handleStatusChange(reservation, 'CANCELLED')
                      }
                      className="text-status-danger hover:bg-status-danger-soft"
                    >
                      <XCircle className="h-4 w-4" aria-hidden />
                      Cancelar
                    </Button>
                  )}

                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[#047857] px-3 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#065F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2"
                    >
                      <MessageCircle className="h-4 w-4" aria-hidden />
                      WhatsApp
                    </a>
                  )}
                </div>
              </article>
            )
          })}
          </div>

          <PaginationBar
            page={safeCurrentPage}
            pageSize={RESERVATIONS_PAGE_SIZE}
            totalItems={filteredReservations.length}
            onPageChange={handlePageChange}
          />
        </div>
      )}

      {/* Manual Reservation Modal */}
      {isManualModalOpen && (
        <ResponsiveModal
          onClose={closeManualModal}
          preventClose={isSubmittingManual}
          ariaLabelledBy={manualModalTitleId}
          size="lg"
          padded={false}
          panelClassName="border border-border bg-surface-elevated text-text-primary"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2
                id={manualModalTitleId}
                className="text-lg font-extrabold tracking-tight text-text-primary"
              >
                Nueva reserva manual
              </h2>
              <p className="mt-0.5 text-xs text-text-muted">
                Registra un evento acordado por teléfono, WhatsApp o en persona.
              </p>
            </div>
            <button
              type="button"
              onClick={closeManualModal}
              disabled={isSubmittingManual}
              aria-label="Cerrar ventana"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-subtle text-text-muted transition-colors hover:bg-border hover:text-text-primary"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <form
            onSubmit={handleCreateManual}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <Input
                id="manual-event-type"
                label="Tipo de evento"
                placeholder="Ej. Cumpleaños, junta empresarial, posada"
                value={manualEventType}
                onChange={(e) => setManualEventType(e.target.value)}
                required
              />

              {initialSpaces.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="manual-event-space"
                    className="text-sm font-medium text-text-primary"
                  >
                    Espacio (opcional)
                  </label>
                  <select
                    id="manual-event-space"
                    value={manualSpaceId}
                    onChange={(e) => {
                      setManualError(null)
                      setManualSpaceId(e.target.value)
                    }}
                    className="h-11 w-full rounded-xl border border-border-strong bg-surface-elevated px-3.5 text-base text-text-primary focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <option value="">Sin espacio específico</option>
                    {initialSpaces.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.name} (máx. {space.capacity}{' '}
                        {space.capacity === 1 ? 'persona' : 'personas'})
                        {!space.isActive ? ' · Pausado' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {initialTables.length > 0 && (
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <MultiTableSelector
                    tables={initialTables}
                    selectedTableIds={manualTableIds}
                    bookedTableIds={manualBookedTableIds}
                    guestCount={Number(manualGuestCount)}
                    onToggleTable={handleToggleManualTable}
                    disabled={isSubmittingManual}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  id="manual-event-date"
                  label="Fecha"
                  type="date"
                  value={manualEventDate}
                  onChange={(e) => {
                    setManualError(null)
                    setManualEventDate(e.target.value)
                  }}
                  required
                />
                <Input
                  id="manual-event-start"
                  label="Hora inicio"
                  type="time"
                  value={manualStartTime}
                  onChange={(e) => handleManualStartTimeChange(e.target.value)}
                  required
                />
                <Input
                  id="manual-event-end"
                  label="Hora fin"
                  type="time"
                  value={manualEndTime}
                  onChange={(e) => {
                    setManualError(null)
                    setManualEndTouched(true)
                    setManualEndTime(e.target.value)
                  }}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id="manual-event-guests"
                  label="Invitados"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10000}
                  value={manualGuestCount}
                  onChange={(e) => setManualGuestCount(e.target.value)}
                  helperText={manualGuestHelperText}
                  required
                />

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="manual-event-status"
                    className="text-sm font-medium text-text-primary"
                  >
                    Estado inicial
                  </label>
                  <select
                    id="manual-event-status"
                    value={manualStatus}
                    onChange={(e) => {
                      setManualError(null)
                      setManualStatus(
                        e.target.value === 'PENDING' ? 'PENDING' : 'CONFIRMED'
                      )
                    }}
                    className="h-11 w-full rounded-xl border border-border-strong bg-surface-elevated px-3.5 text-base text-text-primary focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                  >
                    <option value="CONFIRMED">Confirmada</option>
                    <option value="PENDING">Pendiente</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  id="manual-customer-name"
                  label="Nombre del cliente"
                  placeholder="Ej. Carlos Méndez"
                  value={manualCustomerName}
                  onChange={(e) => setManualCustomerName(e.target.value)}
                  required
                />
                <Input
                  id="manual-customer-phone"
                  label="Teléfono / WhatsApp"
                  type="tel"
                  inputMode="tel"
                  placeholder="10 dígitos"
                  value={manualCustomerPhone}
                  onChange={(e) => setManualCustomerPhone(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-surface p-3.5 sm:grid-cols-2 sm:items-end">
                <Input
                  id="manual-deposit-amount"
                  label="Anticipo ($ MXN, opcional)"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={manualDepositAmount}
                  onChange={(e) => setManualDepositAmount(e.target.value)}
                />

                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated px-3 py-2.5">
                  <span className="text-xs font-semibold text-text-primary">
                    Anticipo pagado
                  </span>
                  <Switch
                    checked={manualDepositPaid}
                    onChange={setManualDepositPaid}
                    label="Anticipo pagado"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="manual-event-notes"
                  className="text-sm font-medium text-text-primary"
                >
                  Notas (opcional)
                </label>
                <textarea
                  id="manual-event-notes"
                  rows={3}
                  maxLength={600}
                  placeholder="Detalles de montaje, menú acordado o observaciones..."
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="w-full rounded-xl border border-border-strong bg-surface-elevated px-3.5 py-2.5 text-base text-text-primary placeholder:text-text-muted focus:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                />
              </div>
            </div>

            <div className="border-t border-border bg-surface px-5 py-3.5 space-y-3">
              {manualError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs font-semibold text-status-danger"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden
                  />
                  <span>{manualError}</span>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={isSubmittingManual}
                  onClick={closeManualModal}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="md"
                  isLoading={isSubmittingManual}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  Guardar reservación
                </Button>
              </div>
            </div>
          </form>
        </ResponsiveModal>
      )}

      {/* Confirm / Assign Tables Modal */}
      {tablesModalTarget && (
        <ResponsiveModal
          onClose={closeTablesModal}
          preventClose={isSavingTablesModal}
          ariaLabelledBy={tablesModalTitleId}
          size="md"
          padded={false}
          panelClassName="border border-border bg-surface-elevated text-text-primary"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <h2
                id={tablesModalTitleId}
                className="text-lg font-extrabold tracking-tight text-text-primary"
              >
                {tablesModalTarget.mode === 'confirm'
                  ? 'Confirmar y asignar mesas'
                  : 'Asignar mesas'}
              </h2>
              <p className="mt-0.5 truncate text-xs text-text-muted">
                {tablesModalTarget.reservation.customerName} ·{' '}
                {tablesModalTarget.reservation.eventType} ·{' '}
                {tablesModalTarget.reservation.guestCount}{' '}
                {tablesModalTarget.reservation.guestCount === 1
                  ? 'persona'
                  : 'personas'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeTablesModal}
              disabled={isSavingTablesModal}
              aria-label="Cerrar ventana"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface-subtle text-text-muted transition-colors hover:bg-border hover:text-text-primary"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs font-semibold text-text-primary">
              <span className="inline-flex items-center gap-1 capitalize">
                <CalendarDays
                  className="h-3.5 w-3.5 text-text-muted"
                  aria-hidden
                />
                {formatEventDateShort(tablesModalTarget.reservation.eventDate)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-text-muted" aria-hidden />
                {tablesModalTarget.reservation.startTime} –{' '}
                {tablesModalTarget.reservation.endTime}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-text-muted" aria-hidden />
                {tablesModalTarget.reservation.guestCount}{' '}
                {tablesModalTarget.reservation.guestCount === 1
                  ? 'persona'
                  : 'personas'}
              </span>
            </div>

            <MultiTableSelector
              tables={initialTables}
              selectedTableIds={modalSelectedTableIds}
              bookedTableIds={modalBookedTableIds}
              guestCount={tablesModalTarget.reservation.guestCount}
              onToggleTable={handleToggleModalTable}
              disabled={isSavingTablesModal}
            />
          </div>

          <div className="space-y-3 border-t border-border bg-surface px-5 py-3.5">
            {tablesModalError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs font-semibold text-status-danger"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden
                />
                <span>{tablesModalError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={isSavingTablesModal}
                onClick={closeTablesModal}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                size="md"
                isLoading={isSavingTablesModal}
                onClick={() => void handleSubmitTablesModal()}
              >
                <Check className="h-4 w-4" aria-hidden />
                {tablesModalTarget.mode === 'confirm'
                  ? 'Confirmar reservación'
                  : 'Guardar mesas'}
              </Button>
            </div>
          </div>
        </ResponsiveModal>
      )}
    </div>
  )
}
