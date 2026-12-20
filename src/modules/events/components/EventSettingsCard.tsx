'use client'

import { useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  CalendarDays,
  Check,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react'

import {
  createEventSpaceAction,
  deleteEventSpaceAction,
  updateEventSettingsAction,
  updateEventSpaceAction,
} from '@/src/app/actions/events.actions'
import { Button } from '@/src/components/ui/Button'
import { Input } from '@/src/components/ui/Input'
import { Switch } from '@/src/components/ui/Switch'
import type {
  EventSettingsDTO,
  EventSpaceDTO,
} from '@/src/modules/events/event.types'

interface EventSettingsCardProps {
  initialSettings: EventSettingsDTO
  initialSpaces: EventSpaceDTO[]
}

function stopParentFormSubmit(event: KeyboardEvent<HTMLElement>) {
  if (event.key === 'Enter') {
    event.preventDefault()
  }
}

export function EventSettingsCard({
  initialSettings,
  initialSpaces,
}: EventSettingsCardProps) {
  const router = useRouter()

  // Settings state
  const [eventsEnabled, setEventsEnabled] = useState(
    initialSettings.eventsEnabled
  )
  const [eventBufferMinutes, setEventBufferMinutes] = useState(
    String(initialSettings.eventBufferMinutes)
  )
  const [eventDefaultHours, setEventDefaultHours] = useState(
    String(initialSettings.eventDefaultHours)
  )
  const [eventMaxGuests, setEventMaxGuests] = useState(
    initialSettings.eventMaxGuests !== null
      ? String(initialSettings.eventMaxGuests)
      : ''
  )
  const [eventDepositRequired, setEventDepositRequired] = useState(
    initialSettings.eventDepositRequired
  )
  const [eventDepositDefaultAmount, setEventDepositDefaultAmount] = useState(
    initialSettings.eventDepositDefaultAmount !== null
      ? String(initialSettings.eventDepositDefaultAmount)
      : ''
  )
  const [isSavingSettings, setIsSavingSettings] = useState(false)
  const [settingsFeedback, setSettingsFeedback] = useState<{
    kind: 'success' | 'error'
    text: string
  } | null>(null)

  // Spaces state
  const [spaces, setSpaces] = useState<EventSpaceDTO[]>(initialSpaces)
  const [newName, setNewName] = useState('')
  const [newCapacity, setNewCapacity] = useState('20')
  const [newDescription, setNewDescription] = useState('')
  const [isCreatingSpace, setIsCreatingSpace] = useState(false)

  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editCapacity, setEditCapacity] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editIsActive, setEditIsActive] = useState(true)
  const [busySpaceId, setBusySpaceId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const [spacesFeedback, setSpacesFeedback] = useState<{
    kind: 'success' | 'error'
    text: string
  } | null>(null)

  const buildSettingsPayload = (nextEnabled: boolean) => ({
    eventsEnabled: nextEnabled,
    eventBufferMinutes: Number(eventBufferMinutes),
    eventDefaultHours: Number(eventDefaultHours),
    eventMaxGuests: eventMaxGuests.trim() === '' ? null : Number(eventMaxGuests),
    eventDepositRequired,
    eventDepositDefaultAmount:
      eventDepositRequired && eventDepositDefaultAmount.trim() !== ''
        ? Number(eventDepositDefaultAmount)
        : eventDepositDefaultAmount.trim() === ''
          ? null
          : Number(eventDepositDefaultAmount),
  })

  const saveSettings = async (nextEnabled = eventsEnabled) => {
    if (isSavingSettings) return
    setSettingsFeedback(null)
    setIsSavingSettings(true)

    try {
      const result = await updateEventSettingsAction(
        buildSettingsPayload(nextEnabled)
      )
      if (!result.success) {
        setSettingsFeedback({ kind: 'error', text: result.error })
        if (nextEnabled !== eventsEnabled) {
          setEventsEnabled(eventsEnabled)
        }
        return
      }

      const saved = result.data
      setEventsEnabled(saved.eventsEnabled)
      setEventBufferMinutes(String(saved.eventBufferMinutes))
      setEventDefaultHours(String(saved.eventDefaultHours))
      setEventMaxGuests(
        saved.eventMaxGuests !== null ? String(saved.eventMaxGuests) : ''
      )
      setEventDepositRequired(saved.eventDepositRequired)
      setEventDepositDefaultAmount(
        saved.eventDepositDefaultAmount !== null
          ? String(saved.eventDepositDefaultAmount)
          : ''
      )
      setSettingsFeedback({
        kind: 'success',
        text: 'Configuración de eventos guardada.',
      })
      router.refresh()
    } finally {
      setIsSavingSettings(false)
    }
  }

  const handleToggleEnabled = (checked: boolean) => {
    setEventsEnabled(checked)
    void saveSettings(checked)
  }

  const handleCreateSpace = async () => {
    if (isCreatingSpace) return
    setSpacesFeedback(null)
    setIsCreatingSpace(true)

    try {
      const result = await createEventSpaceAction({
        name: newName,
        capacity: Number(newCapacity),
        description: newDescription.trim() || null,
        isActive: true,
      })

      if (!result.success) {
        setSpacesFeedback({ kind: 'error', text: result.error })
        return
      }

      setSpaces((prev) =>
        [...prev, result.data].sort((a, b) => {
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
          return a.name.localeCompare(b.name, 'es')
        })
      )
      setNewName('')
      setNewCapacity('20')
      setNewDescription('')
      setSpacesFeedback({
        kind: 'success',
        text: `Espacio "${result.data.name}" agregado.`,
      })
    } finally {
      setIsCreatingSpace(false)
    }
  }

  const startEditingSpace = (space: EventSpaceDTO) => {
    setSpacesFeedback(null)
    setConfirmDeleteId(null)
    setEditingSpaceId(space.id)
    setEditName(space.name)
    setEditCapacity(String(space.capacity))
    setEditDescription(space.description ?? '')
    setEditIsActive(space.isActive)
  }

  const cancelEditingSpace = () => {
    setEditingSpaceId(null)
  }

  const handleSaveSpaceEdit = async (spaceId: string) => {
    if (busySpaceId) return
    setSpacesFeedback(null)
    setBusySpaceId(spaceId)

    try {
      const result = await updateEventSpaceAction(spaceId, {
        name: editName,
        capacity: Number(editCapacity),
        description: editDescription.trim() || null,
        isActive: editIsActive,
      })
      if (!result.success) {
        setSpacesFeedback({ kind: 'error', text: result.error })
        return
      }

      setSpaces((prev) =>
        prev
          .map((item) => (item.id === spaceId ? result.data : item))
          .sort((a, b) => {
            if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
            return a.name.localeCompare(b.name, 'es')
          })
      )
      setEditingSpaceId(null)
      setSpacesFeedback({
        kind: 'success',
        text: `Espacio "${result.data.name}" actualizado.`,
      })
    } finally {
      setBusySpaceId(null)
    }
  }

  const handleToggleSpaceActive = async (space: EventSpaceDTO) => {
    if (busySpaceId) return
    setSpacesFeedback(null)
    setBusySpaceId(space.id)

    try {
      const result = await updateEventSpaceAction(space.id, {
        name: space.name,
        capacity: space.capacity,
        description: space.description,
        isActive: !space.isActive,
      })
      if (!result.success) {
        setSpacesFeedback({ kind: 'error', text: result.error })
        return
      }

      setSpaces((prev) =>
        prev
          .map((item) => (item.id === space.id ? result.data : item))
          .sort((a, b) => {
            if (a.isActive !== b.isActive) return a.isActive ? -1 : 1
            return a.name.localeCompare(b.name, 'es')
          })
      )
      setSpacesFeedback({
        kind: 'success',
        text: result.data.isActive
          ? `Espacio "${result.data.name}" activado.`
          : `Espacio "${result.data.name}" pausado.`,
      })
    } finally {
      setBusySpaceId(null)
    }
  }

  const handleDeleteSpace = async (space: EventSpaceDTO) => {
    if (busySpaceId) return
    setSpacesFeedback(null)
    setBusySpaceId(space.id)

    try {
      const result = await deleteEventSpaceAction(space.id)
      if (!result.success) {
        setSpacesFeedback({ kind: 'error', text: result.error })
        return
      }

      setSpaces((prev) => prev.filter((item) => item.id !== space.id))
      setConfirmDeleteId(null)
      if (editingSpaceId === space.id) {
        setEditingSpaceId(null)
      }
      setSpacesFeedback({
        kind: 'success',
        text: `Espacio "${space.name}" eliminado.`,
      })
    } finally {
      setBusySpaceId(null)
    }
  }

  return (
    <section
      className="rounded-2xl border border-border bg-surface-elevated p-4 shadow-2xs"
      onKeyDown={stopParentFormSubmit}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-subtle text-text-primary">
            <CalendarDays className="h-4.5 w-4.5" aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-text-primary">
              Reservaciones de eventos
            </h2>
            <p className="mt-0.5 text-xs text-text-muted">
              Permite que tus clientes soliciten fechas para eventos privados
              desde tu catálogo y gestiona tu agenda en el panel.
            </p>
          </div>
        </div>

        <Switch
          checked={eventsEnabled}
          onChange={handleToggleEnabled}
          disabled={isSavingSettings}
          label="Activar reservaciones de eventos"
        />
      </div>

      {!eventsEnabled && settingsFeedback && (
        <p
          role={settingsFeedback.kind === 'error' ? 'alert' : 'status'}
          className={`mt-3 text-xs font-semibold ${
            settingsFeedback.kind === 'error'
              ? 'text-status-danger'
              : 'text-status-success'
          }`}
        >
          {settingsFeedback.text}
        </p>
      )}

      {eventsEnabled && (
        <div className="mt-4 space-y-5 border-t border-border pt-4">
          {/* Parámetros generales */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                id="event-buffer-minutes"
                label="Margen entre eventos (min)"
                type="number"
                inputMode="numeric"
                min={0}
                max={240}
                value={eventBufferMinutes}
                onChange={(e) => setEventBufferMinutes(e.target.value)}
                helperText="Tiempo de limpieza o montaje."
              />

              <Input
                id="event-default-hours"
                label="Duración predeterminada (h)"
                type="number"
                inputMode="numeric"
                min={1}
                max={24}
                value={eventDefaultHours}
                onChange={(e) => setEventDefaultHours(e.target.value)}
                helperText="Sugerida al elegir hora de inicio."
              />

              <Input
                id="event-max-guests"
                label="Máx. invitados (opcional)"
                type="number"
                inputMode="numeric"
                min={1}
                max={10000}
                placeholder="Sin límite"
                value={eventMaxGuests}
                onChange={(e) => setEventMaxGuests(e.target.value)}
                helperText="Tope general por reservación."
              />
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold text-text-primary">
                    Requerir anticipo para confirmar
                  </p>
                  <p className="mt-0.5 text-[11px] text-text-muted">
                    Muestra un aviso de anticipo al cliente y registra su estado
                    de pago en cada reserva.
                  </p>
                </div>
                <Switch
                  checked={eventDepositRequired}
                  onChange={setEventDepositRequired}
                  disabled={isSavingSettings}
                  label="Requerir anticipo"
                />
              </div>

              {eventDepositRequired && (
                <div className="mt-3 max-w-xs">
                  <Input
                    id="event-deposit-default-amount"
                    label="Monto de anticipo sugerido ($ MXN)"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    placeholder="Ej. 500"
                    value={eventDepositDefaultAmount}
                    onChange={(e) =>
                      setEventDepositDefaultAmount(e.target.value)
                    }
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-h-5">
                {settingsFeedback && (
                  <p
                    role={
                      settingsFeedback.kind === 'error' ? 'alert' : 'status'
                    }
                    className={`text-xs font-semibold ${
                      settingsFeedback.kind === 'error'
                        ? 'text-status-danger'
                        : 'text-status-success'
                    }`}
                  >
                    {settingsFeedback.text}
                  </p>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                isLoading={isSavingSettings}
                onClick={() => void saveSettings(eventsEnabled)}
              >
                Guardar ajustes de eventos
              </Button>
            </div>
          </div>

          {/* Espacios / salones */}
          <div className="space-y-3 border-t border-border pt-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-text-primary">
                Espacios o salones disponibles
              </h3>
              <p className="mt-0.5 text-xs text-text-muted">
                Opcional. Si agregas espacios (ej. Terraza, Salón privado), cada
                uno tendrá su propia capacidad y agenda sin empalmes.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface p-3.5">
              <p className="text-xs font-bold text-text-primary">
                Agregar espacio
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  id="new-event-space-name"
                  label="Nombre"
                  placeholder="Ej. Terraza, Salón principal"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
                <Input
                  id="new-event-space-capacity"
                  label="Capacidad (personas)"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10000}
                  value={newCapacity}
                  onChange={(e) => setNewCapacity(e.target.value)}
                />
                <Input
                  id="new-event-space-description"
                  label="Descripción (opcional)"
                  placeholder="Ej. Área techada con sonido"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                />
              </div>

              <div className="mt-3 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  isLoading={isCreatingSpace}
                  disabled={newName.trim().length === 0}
                  onClick={() => void handleCreateSpace()}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  Agregar espacio
                </Button>
              </div>
            </div>

            {spacesFeedback && (
              <p
                role={spacesFeedback.kind === 'error' ? 'alert' : 'status'}
                className={`text-xs font-semibold ${
                  spacesFeedback.kind === 'error'
                    ? 'text-status-danger'
                    : 'text-status-success'
                }`}
              >
                {spacesFeedback.text}
              </p>
            )}

            {spaces.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-surface px-4 py-4 text-center text-xs text-text-muted">
                Aún no tienes espacios registrados. Las reservaciones usarán la
                agenda general de tu negocio.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {spaces.map((space) => {
                  const isEditing = editingSpaceId === space.id
                  const isBusy = busySpaceId === space.id
                  const isConfirmingDelete = confirmDeleteId === space.id

                  return (
                    <li
                      key={space.id}
                      className="rounded-xl border border-border bg-surface p-3.5"
                    >
                      {isEditing ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <Input
                              id={`edit-space-name-${space.id}`}
                              label="Nombre"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                            />
                            <Input
                              id={`edit-space-capacity-${space.id}`}
                              label="Capacidad"
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={10000}
                              value={editCapacity}
                              onChange={(e) => setEditCapacity(e.target.value)}
                            />
                            <Input
                              id={`edit-space-description-${space.id}`}
                              label="Descripción"
                              value={editDescription}
                              onChange={(e) =>
                                setEditDescription(e.target.value)
                              }
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                              <Switch
                                checked={editIsActive}
                                onChange={setEditIsActive}
                                disabled={isBusy}
                                label={`Espacio ${space.name} activo`}
                              />
                              <span className="text-xs font-medium text-text-primary">
                                {editIsActive ? 'Activo' : 'Pausado'}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                onClick={cancelEditingSpace}
                              >
                                <X className="h-3.5 w-3.5" aria-hidden />
                                Cancelar
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                isLoading={isBusy}
                                onClick={() =>
                                  void handleSaveSpaceEdit(space.id)
                                }
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden />
                                Guardar
                              </Button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-bold text-text-primary">
                                {space.name}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2.5 py-0.5 text-[11px] font-semibold text-text-primary">
                                <Users className="h-3 w-3" aria-hidden />
                                {space.capacity}{' '}
                                {space.capacity === 1 ? 'persona' : 'personas'}
                              </span>
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  space.isActive
                                    ? 'bg-status-success-soft text-status-success'
                                    : 'bg-surface-subtle text-text-muted'
                                }`}
                              >
                                {space.isActive ? 'Activo' : 'Pausado'}
                              </span>
                            </div>
                            {space.description && (
                              <p className="mt-1 text-xs text-text-muted">
                                {space.description}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {isConfirmingDelete ? (
                              <>
                                <span className="text-xs font-semibold text-status-danger">
                                  ¿Eliminar espacio?
                                </span>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="danger"
                                  isLoading={isBusy}
                                  onClick={() => void handleDeleteSpace(space)}
                                >
                                  Sí, eliminar
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(null)}
                                >
                                  Cancelar
                                </Button>
                              </>
                            ) : (
                              <>
                                <Switch
                                  checked={space.isActive}
                                  onChange={() =>
                                    void handleToggleSpaceActive(space)
                                  }
                                  disabled={isBusy}
                                  label={
                                    space.isActive
                                      ? `Pausar ${space.name}`
                                      : `Activar ${space.name}`
                                  }
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() => startEditingSpace(space)}
                                  aria-label={`Editar ${space.name}`}
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                                  Editar
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(space.id)}
                                  aria-label={`Eliminar ${space.name}`}
                                  className="text-status-danger hover:bg-status-danger-soft"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
