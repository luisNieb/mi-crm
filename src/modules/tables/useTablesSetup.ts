'use client'

import { useState } from 'react'

import {
  bulkCreateStoreTablesAction,
  createStoreTableAction,
  deleteStoreTableAction,
  updateStoreTableAction,
} from './table.actions'
import type { StoreTableSetupItem } from './table.types'

function parseCapacity(raw: string): number {
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) ? parsed : 0
}

export function useTablesSetup(initialTables: StoreTableSetupItem[]) {
  const [tables, setTables] = useState<StoreTableSetupItem[]>(initialTables)
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState('4')
  const [bulkCount, setBulkCount] = useState('5')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [isBulkCreating, setIsBulkCreating] = useState(false)
  const [busyTableId, setBusyTableId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editCapacity, setEditCapacity] = useState('4')

  const addTable = async () => {
    if (isCreating) return
    setError(null)
    setSuccess(null)

    if (!name.trim()) {
      setError('Escribe el nombre de la mesa (ej. Mesa 1, Barra 2).')
      return
    }

    setIsCreating(true)
    try {
      const result = await createStoreTableAction({
        name: name.trim(),
        capacity: parseCapacity(capacity),
      })
      if ('error' in result) {
        setError(result.error)
        return
      }

      setTables((previous) => [...previous, result.table])
      setName('')
      setCapacity('4')
      setSuccess(`Mesa "${result.table.name}" agregada.`)
    } catch {
      setError('No se pudo crear la mesa. Revisa tu conexión.')
    } finally {
      setIsCreating(false)
    }
  }

  const generateTables = async () => {
    if (isBulkCreating) return
    setError(null)
    setSuccess(null)

    const count = Number.parseInt(bulkCount, 10)
    if (!Number.isFinite(count) || count < 1 || count > 30) {
      setError('Ingresa una cantidad entre 1 y 30 mesas.')
      return
    }

    setIsBulkCreating(true)
    try {
      const result = await bulkCreateStoreTablesAction(count)
      if ('error' in result) {
        setError(result.error)
        return
      }

      setTables((previous) => [...previous, ...result.tables])
      setSuccess(
        result.tables.length === 1
          ? `Se generó ${result.tables[0].name}.`
          : `Se generaron ${result.tables.length} mesas.`
      )
    } catch {
      setError('No se pudieron generar las mesas. Revisa tu conexión.')
    } finally {
      setIsBulkCreating(false)
    }
  }

  const startEdit = (table: StoreTableSetupItem) => {
    setError(null)
    setSuccess(null)
    setEditingId(table.id)
    setEditName(table.name)
    setEditCapacity(String(table.capacity))
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditName('')
    setEditCapacity('4')
  }

  const saveEdit = async (table: StoreTableSetupItem) => {
    if (busyTableId) return
    setError(null)
    setSuccess(null)

    if (!editName.trim()) {
      setError('El nombre de la mesa es obligatorio.')
      return
    }

    setBusyTableId(table.id)
    try {
      const result = await updateStoreTableAction(table.id, {
        name: editName.trim(),
        capacity: parseCapacity(editCapacity),
        status: table.status,
      })
      if ('error' in result) {
        setError(result.error)
        return
      }

      setTables((previous) =>
        previous.map((item) =>
          item.id === table.id ? result.table : item
        )
      )
      cancelEdit()
      setSuccess(`Mesa "${result.table.name}" actualizada.`)
    } catch {
      setError('No se pudo actualizar la mesa. Revisa tu conexión.')
    } finally {
      setBusyTableId(null)
    }
  }

  const togglePause = async (table: StoreTableSetupItem) => {
    if (busyTableId) return
    setError(null)
    setSuccess(null)

    if (
      table.status !== 'INACTIVE' &&
      (table.status === 'OCCUPIED' ||
        table.status === 'BILL_REQUESTED' ||
        table.hasOpenSession)
    ) {
      setError(
        'No puedes pausar una mesa ocupada o con cuenta pedida. Primero cierra la cuenta.'
      )
      return
    }

    const nextStatus = table.status === 'INACTIVE' ? 'AVAILABLE' : 'INACTIVE'

    setBusyTableId(table.id)
    try {
      const result = await updateStoreTableAction(table.id, {
        name: table.name,
        capacity: table.capacity,
        status: nextStatus,
      })
      if ('error' in result) {
        setError(result.error)
        return
      }

      setTables((previous) =>
        previous.map((item) =>
          item.id === table.id ? result.table : item
        )
      )
      setSuccess(
        nextStatus === 'INACTIVE'
          ? `Mesa "${table.name}" pausada.`
          : `Mesa "${table.name}" reactivada.`
      )
    } catch {
      setError('No se pudo actualizar el estado de la mesa.')
    } finally {
      setBusyTableId(null)
    }
  }

  const removeTable = async (table: StoreTableSetupItem) => {
    if (busyTableId) return
    setError(null)
    setSuccess(null)

    if (table.hasOpenSession) {
      setError('No puedes eliminar una mesa con sesiones abiertas.')
      return
    }

    if (
      !window.confirm(
        `¿Eliminar "${table.name}"? Esta acción no se puede deshacer.`
      )
    ) {
      return
    }

    setBusyTableId(table.id)
    try {
      const result = await deleteStoreTableAction(table.id)
      if ('error' in result) {
        setError(result.error)
        return
      }

      setTables((previous) =>
        previous.filter((item) => item.id !== table.id)
      )
      if (editingId === table.id) cancelEdit()
      setSuccess(`Mesa "${table.name}" eliminada.`)
    } catch {
      setError('No se pudo eliminar la mesa. Revisa tu conexión.')
    } finally {
      setBusyTableId(null)
    }
  }

  return {
    tables,
    name,
    setName,
    capacity,
    setCapacity,
    bulkCount,
    setBulkCount,
    error,
    success,
    isCreating,
    isBulkCreating,
    busyTableId,
    editingId,
    editName,
    setEditName,
    editCapacity,
    setEditCapacity,
    addTable,
    generateTables,
    startEdit,
    cancelEdit,
    saveEdit,
    togglePause,
    removeTable,
  }
}
