'use client'

import { useState } from 'react'

import {
  createStoreStaffAction,
  deleteStoreStaffAction,
  toggleStoreStaffAction,
  updateStoreStaffPermissionsAction,
} from '@/src/modules/team/team.actions'
import type { StoreStaffItem } from '@/src/modules/team/team.types'
import { normalizeStaffUsername } from '@/src/modules/team/team.utils'
import {
  DEFAULT_COLLABORATOR_PERMISSIONS,
  type AppPermission,
} from '@/src/lib/permissions'

export function useTeamMembers(
  initialMembers: StoreStaffItem[],
  storeSlug: string
) {
  const [members, setMembers] = useState<StoreStaffItem[]>(initialMembers)
  const [name, setName] = useState('')
  const [username, setUsernameState] = useState('')
  const [password, setPassword] = useState('')
  const [permissions, setPermissions] = useState<AppPermission[]>([
    ...DEFAULT_COLLABORATOR_PERMISSIONS,
  ])
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null)
  const [editingPermissions, setEditingPermissions] = useState<AppPermission[]>(
    []
  )
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null)
  const [copiedMemberId, setCopiedMemberId] = useState<string | null>(null)
  const [createdPasswords, setCreatedPasswords] = useState<
    Record<string, string>
  >({})

  const togglePermission = (permission: AppPermission) => {
    setError(null)
    setPermissions((previous) =>
      previous.includes(permission)
        ? previous.filter((entry) => entry !== permission)
        : [...previous, permission]
    )
  }

  const startEditPermissions = (member: StoreStaffItem) => {
    setError(null)
    setSuccess(null)
    setEditingMemberId(member.id)
    setEditingPermissions([...member.permissions])
  }

  const cancelEditPermissions = () => {
    setEditingMemberId(null)
    setEditingPermissions([])
  }

  const toggleEditingPermission = (permission: AppPermission) => {
    setError(null)
    setEditingPermissions((previous) =>
      previous.includes(permission)
        ? previous.filter((entry) => entry !== permission)
        : [...previous, permission]
    )
  }

  const saveMemberPermissions = async (member: StoreStaffItem) => {
    if (busyMemberId) return
    setError(null)
    setSuccess(null)
    setBusyMemberId(member.id)
    try {
      const result = await updateStoreStaffPermissionsAction(
        member.id,
        editingPermissions
      )
      if ('error' in result) {
        setError(result.error)
        return
      }
      setMembers((previous) =>
        previous.map((item) =>
          item.id === member.id
            ? { ...item, permissions: result.permissions }
            : item
        )
      )
      setEditingMemberId(null)
      setEditingPermissions([])
      setSuccess(`Permisos actualizados para ${member.username}.`)
    } catch {
      setError('No se pudieron actualizar los permisos del colaborador.')
    } finally {
      setBusyMemberId(null)
    }
  }

  const setUsername = (value: string) => {
    setUsernameState(normalizeStaffUsername(value))
    setError(null)
  }

  const addMember = async () => {
    if (isAdding) return
    setError(null)
    setSuccess(null)

    if (name.trim().length < 2) {
      setError('Escribe el nombre del colaborador (mínimo 2 caracteres).')
      return
    }
    if (!/^[a-z0-9]{3,30}$/.test(username)) {
      setError(
        'El usuario debe tener al menos 3 caracteres y solo letras y números.'
      )
      return
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }

    const passwordToStore = password
    setIsAdding(true)
    try {
      const result = await createStoreStaffAction({
        name: name.trim(),
        username,
        password,
        permissions,
      })

      if ('error' in result) {
        setError(result.error)
        return
      }

      setMembers((previous) => [...previous, result.staff])
      setCreatedPasswords((previous) => ({
        ...previous,
        [result.staff.id]: passwordToStore,
      }))
      setName('')
      setUsernameState('')
      setPassword('')
      setPermissions([...DEFAULT_COLLABORATOR_PERMISSIONS])
      setSuccess(
        `Acceso creado para ${result.staff.name} (${result.staff.username}).`
      )
    } catch {
      setError('No se pudo crear el acceso. Revisa tu conexión.')
    } finally {
      setIsAdding(false)
    }
  }

  const toggleMember = async (member: StoreStaffItem) => {
    if (busyMemberId) return
    setError(null)
    setSuccess(null)
    setBusyMemberId(member.id)
    try {
      const result = await toggleStoreStaffAction(member.id)
      if ('error' in result) {
        setError(result.error)
        return
      }

      setMembers((previous) =>
        previous.map((item) =>
          item.id === member.id ? { ...item, active: result.active } : item
        )
      )
      setSuccess(
        result.active
          ? `Acceso reactivado para ${member.username}.`
          : `Acceso pausado para ${member.username}.`
      )
    } catch {
      setError('No se pudo actualizar el acceso del colaborador.')
    } finally {
      setBusyMemberId(null)
    }
  }

  const removeMember = async (member: StoreStaffItem) => {
    if (busyMemberId) return
    if (
      !window.confirm(
        `¿Revocar el acceso de ${member.name} (${member.username})?`
      )
    ) {
      return
    }

    setError(null)
    setSuccess(null)
    setBusyMemberId(member.id)
    try {
      const result = await deleteStoreStaffAction(member.id)
      if ('error' in result) {
        setError(result.error)
        return
      }

      setMembers((previous) =>
        previous.filter((item) => item.id !== member.id)
      )
      setSuccess('Acceso revocado correctamente.')
    } catch {
      setError('No se pudo revocar el acceso. Revisa tu conexión.')
    } finally {
      setBusyMemberId(null)
    }
  }

  const copyAccess = async (member: StoreStaffItem) => {
    setError(null)
    const origin =
      typeof window !== 'undefined' ? window.location.origin : ''
    const password = createdPasswords[member.id]
    const lines = [
      `Colaborador: ${member.name}`,
      `Usuario: ${member.username}`,
      `Tienda: ${storeSlug}`,
      ...(password ? [`Contraseña: ${password}`] : []),
      `Ingresa en: ${origin}/login?modo=colaborador`,
    ]

    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopiedMemberId(member.id)
      setSuccess('Datos de acceso copiados.')
      window.setTimeout(() => {
        setCopiedMemberId((previous) =>
          previous === member.id ? null : previous
        )
      }, 2000)
    } catch {
      setError('No se pudieron copiar los datos de acceso.')
    }
  }

  return {
    members,
    name,
    setName,
    username,
    setUsername,
    password,
    setPassword,
    permissions,
    togglePermission,
    editingMemberId,
    editingPermissions,
    startEditPermissions,
    cancelEditPermissions,
    toggleEditingPermission,
    saveMemberPermissions,
    error,
    success,
    isAdding,
    busyMemberId,
    copiedMemberId,
    addMember,
    toggleMember,
    removeMember,
    copyAccess,
  }
}
