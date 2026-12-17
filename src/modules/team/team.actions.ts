'use server'

import { revalidatePath } from 'next/cache'
import bcrypt from 'bcryptjs'
import { z } from 'zod'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { assertStorePermission } from '@/src/modules/auth/store-permissions'
import {
  APP_PERMISSION_IDS,
  DEFAULT_COLLABORATOR_PERMISSIONS,
  normalizePermissions,
  type AppPermission,
} from '@/src/lib/permissions'
import { normalizeStaffUsername } from './team.utils'
import type { StoreStaffItem } from './team.types'

const PermissionsSchema = z.array(z.enum(APP_PERMISSION_IDS))

const CreateStoreStaffSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres.')
    .max(80, 'El nombre es demasiado largo.'),
  username: z
    .string()
    .transform((value) => normalizeStaffUsername(value))
    .refine(
      (value) => /^[a-z0-9]{3,30}$/.test(value),
      'El usuario debe tener al menos 3 caracteres y solo letras y números.'
    ),
  password: z
    .string()
    .min(6, 'La contraseña debe tener al menos 6 caracteres.')
    .max(100, 'La contraseña es demasiado larga.'),
  permissions: PermissionsSchema.optional(),
})

export interface CreateStoreStaffInput {
  name: string
  username: string
  password: string
  permissions?: AppPermission[]
}

export type CreateStoreStaffResult =
  | { success: true; staff: StoreStaffItem }
  | { error: string }

export type ToggleStoreStaffResult =
  | { success: true; active: boolean }
  | { error: string }

export type DeleteStoreStaffResult = { success: true } | { error: string }

export type UpdateStoreStaffPermissionsResult =
  | { success: true; permissions: AppPermission[] }
  | { error: string }

export async function createStoreStaffAction(
  input: CreateStoreStaffInput
): Promise<CreateStoreStaffResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }
    assertStorePermission(user, 'settings')

    const parsed = CreateStoreStaffSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const { name, username, password } = parsed.data
    const permissions = normalizePermissions(
      parsed.data.permissions ?? DEFAULT_COLLABORATOR_PERMISSIONS
    )

    const existing = await prisma.storeStaff.findUnique({
      where: {
        storeId_username: {
          storeId: user.store.id,
          username,
        },
      },
      select: { id: true },
    })

    if (existing) {
      return { error: 'Ese usuario ya está en uso en esta tienda.' }
    }

    const passwordHash = await bcrypt.hash(password, 10)
    const created = await prisma.storeStaff.create({
      data: {
        storeId: user.store.id,
        name,
        username,
        passwordHash,
        active: true,
        permissions,
      },
      select: {
        id: true,
        name: true,
        username: true,
        active: true,
        permissions: true,
        createdAt: true,
      },
    })

    revalidatePath('/configuracion')

    return {
      success: true,
      staff: {
        id: created.id,
        name: created.name,
        username: created.username,
        active: created.active,
        permissions: normalizePermissions(created.permissions),
        createdAt: created.createdAt.toISOString(),
      },
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo crear el acceso del colaborador.',
    }
  }
}

export async function toggleStoreStaffAction(
  staffId: string
): Promise<ToggleStoreStaffResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }
    assertStorePermission(user, 'settings')

    if (!staffId || typeof staffId !== 'string') {
      return { error: 'Colaborador inválido.' }
    }

    const staff = await prisma.storeStaff.findFirst({
      where: { id: staffId, storeId: user.store.id },
      select: { id: true, active: true },
    })
    if (!staff) {
      return { error: 'Colaborador no encontrado.' }
    }

    const updated = await prisma.storeStaff.update({
      where: { id: staff.id },
      data: { active: !staff.active },
      select: { active: true },
    })

    revalidatePath('/configuracion')
    return { success: true, active: updated.active }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el acceso del colaborador.',
    }
  }
}

export async function updateStoreStaffPermissionsAction(
  staffId: string,
  permissions: string[]
): Promise<UpdateStoreStaffPermissionsResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }
    assertStorePermission(user, 'settings')

    const parsed = z
      .object({
        staffId: z.string().min(1, 'Colaborador inválido.'),
        permissions: PermissionsSchema,
      })
      .safeParse({ staffId, permissions })
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? 'Revisa los permisos.',
      }
    }

    const staff = await prisma.storeStaff.findFirst({
      where: { id: parsed.data.staffId, storeId: user.store.id },
      select: { id: true },
    })
    if (!staff) {
      return { error: 'Colaborador no encontrado.' }
    }

    const normalized = normalizePermissions(parsed.data.permissions)
    const updated = await prisma.storeStaff.update({
      where: { id: staff.id },
      data: { permissions: normalized },
      select: { permissions: true },
    })

    revalidatePath('/configuracion')
    return {
      success: true,
      permissions: normalizePermissions(updated.permissions),
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudieron actualizar los permisos del colaborador.',
    }
  }
}

export async function deleteStoreStaffAction(
  staffId: string
): Promise<DeleteStoreStaffResult> {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado.' }
    }
    assertStorePermission(user, 'settings')

    if (!staffId || typeof staffId !== 'string') {
      return { error: 'Colaborador inválido.' }
    }

    const deleted = await prisma.storeStaff.deleteMany({
      where: { id: staffId, storeId: user.store.id },
    })
    if (deleted.count === 0) {
      return { error: 'Colaborador no encontrado.' }
    }

    revalidatePath('/configuracion')
    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar el acceso del colaborador.',
    }
  }
}
