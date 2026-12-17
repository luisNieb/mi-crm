'use client'

import { Button } from '@/src/components/ui/Button'
import { PasswordInput } from '@/src/components/shared/PasswordInput'
import { useTeamMembers } from '@/src/hooks/useTeamMembers'
import {
  GRANTABLE_COLLABORATOR_PERMISSIONS,
  PERMISSION_LABELS,
} from '@/src/lib/permissions'
import type { StoreStaffItem } from './team.types'

interface TeamMembersCardProps {
  initialMembers: StoreStaffItem[]
  storeSlug: string
}

export function TeamMembersCard({
  initialMembers,
  storeSlug,
}: TeamMembersCardProps) {
  const team = useTeamMembers(initialMembers, storeSlug)

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div>
        <h2 className="text-sm font-bold text-gray-900">Equipo de trabajo</h2>
        <p className="mt-0.5 text-xs text-gray-500">
          Crea accesos con usuario y contraseña para tus colaboradores (rol
          STAFF). No necesitan registrarse con correo.
        </p>
      </div>

      <div
        className="mt-4 flex flex-col gap-3"
        onKeyDown={(event) => {
          if (
            event.key === 'Enter' &&
            (event.target as HTMLElement | null)?.tagName === 'INPUT'
          ) {
            event.preventDefault()
            void team.addMember()
          }
        }}
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="staff-name"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Nombre
            </label>
            <input
              id="staff-name"
              type="text"
              value={team.name}
              onChange={(event) => team.setName(event.target.value)}
              placeholder="Ej. Ana Pérez"
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400"
            />
          </div>

          <div>
            <label
              htmlFor="staff-username"
              className="mb-1 block text-[11px] font-semibold text-gray-600"
            >
              Usuario
            </label>
            <input
              id="staff-username"
              type="text"
              value={team.username}
              onChange={(event) => team.setUsername(event.target.value)}
              placeholder="Ej. ana"
              autoCapitalize="none"
              autoCorrect="off"
              className="h-10 w-full rounded-xl border border-gray-300 bg-white px-3 text-xs text-gray-900 placeholder:text-gray-400"
            />
            <p className="mt-1 text-[10px] text-gray-500">
              {team.username || 'usuario'} · {storeSlug}
            </p>
          </div>
        </div>

        <PasswordInput
          label="Contraseña"
          value={team.password}
          onChange={(event) => team.setPassword(event.target.value)}
          placeholder="Mínimo 6 caracteres"
          autoComplete="new-password"
          className="h-10 text-xs"
        />

        <div>
          <p className="text-[11px] font-semibold text-gray-600">
            Secciones permitidas
          </p>
          <p className="mt-0.5 text-[10px] text-gray-500">
            Elige a qué partes del panel puede entrar este colaborador.
          </p>
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {GRANTABLE_COLLABORATOR_PERMISSIONS.map((permission) => {
              const checked = team.permissions.includes(permission.id)
              return (
                <label
                  key={permission.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                    checked
                      ? 'border-emerald-200 bg-emerald-50'
                      : 'border-gray-200 bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => team.togglePermission(permission.id)}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600"
                  />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold text-gray-800">
                      {permission.label}
                    </span>
                    <span className="block text-[10px] text-gray-500">
                      {permission.description}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
          <p className="mt-1.5 text-[10px] text-gray-400">
            Configuración siempre queda reservada para el propietario.
          </p>
        </div>

        {team.error && (
          <p className="rounded-lg bg-red-50 px-2.5 py-2 text-[11px] font-semibold text-red-600">
            {team.error}
          </p>
        )}
        {team.success && (
          <p className="rounded-lg bg-emerald-50 px-2.5 py-2 text-[11px] font-semibold text-emerald-700">
            ✓ {team.success}
          </p>
        )}

        <Button
          type="button"
          size="sm"
          isLoading={team.isAdding}
          onClick={() => void team.addMember()}
        >
          Crear acceso
        </Button>
      </div>

      <div className="mt-4 border-t border-gray-100 pt-4">
        <h3 className="text-xs font-bold text-gray-900">
          Equipo activo ({team.members.length})
        </h3>

        {team.members.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-gray-200 p-3 text-center text-[11px] text-gray-500">
            Aún no has creado accesos de colaboradores.
          </p>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {team.members.map((member) => {
              const isBusy = team.busyMemberId === member.id
              const isCopied = team.copiedMemberId === member.id
              return (
                <div
                  key={member.id}
                  className={`rounded-xl border px-3 py-2.5 ${
                    member.active
                      ? 'border-gray-200 bg-gray-50'
                      : 'border-gray-200 bg-white opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-xs font-bold text-gray-900">
                          {member.name}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            member.active
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {member.active ? 'Activo' : 'Pausado'}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[10px] text-gray-500">
                        @{member.username} · {storeSlug}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {member.permissions.length === 0 ? (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-500">
                        Sin secciones asignadas
                      </span>
                    ) : (
                      member.permissions.map((permission) => (
                        <span
                          key={permission}
                          className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-gray-600 ring-1 ring-gray-200"
                        >
                          {PERMISSION_LABELS[permission]}
                        </span>
                      ))
                    )}
                  </div>

                  {team.editingMemberId === member.id ? (
                    <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5">
                      <p className="text-[11px] font-bold text-gray-800">
                        Secciones permitidas
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {GRANTABLE_COLLABORATOR_PERMISSIONS.map(
                          (permission) => {
                            const checked =
                              team.editingPermissions.includes(permission.id)
                            return (
                              <label
                                key={permission.id}
                                className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 bg-white px-2 py-1.5"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    team.toggleEditingPermission(permission.id)
                                  }
                                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600"
                                />
                                <span className="min-w-0">
                                  <span className="block text-[11px] font-bold text-gray-800">
                                    {permission.label}
                                  </span>
                                  <span className="block text-[10px] text-gray-500">
                                    {permission.description}
                                  </span>
                                </span>
                              </label>
                            )
                          }
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void team.saveMemberPermissions(member)
                          }
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? 'Guardando…' : 'Guardar secciones'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={team.cancelEditPermissions}
                          className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => team.startEditPermissions(member)}
                        className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
                      >
                        Editar secciones
                      </button>
                      <button
                        type="button"
                        onClick={() => void team.copyAccess(member)}
                        className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 cursor-pointer"
                      >
                        {isCopied ? '¡Copiado!' : 'Copiar acceso'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void team.toggleMember(member)}
                        className="rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 cursor-pointer disabled:opacity-50"
                      >
                        {member.active ? 'Pausar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void team.removeMember(member)}
                        className="rounded-lg border border-red-100 bg-red-50 px-2.5 py-1 text-[10px] font-bold text-red-600 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                      >
                        Revocar
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
