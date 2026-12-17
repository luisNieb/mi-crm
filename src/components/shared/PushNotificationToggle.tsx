'use client'

import { Bell, BellOff, CheckCircle2, Loader2, Send, Smartphone } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import {
  usePushNotifications,
  type PushStatus,
} from '@/src/hooks/usePushNotifications'

const STATUS_LABEL: Record<PushStatus, string> = {
  checking: 'Revisando dispositivo…',
  unsupported: 'No soportado',
  blocked: 'Bloqueado',
  'ios-install': 'Requiere instalar la app',
  inactive: 'Compatible · desactivadas',
  active: 'Activas en este dispositivo',
}

const STATUS_TONE: Record<PushStatus, string> = {
  checking: 'border-gray-200 bg-gray-50 text-gray-600',
  unsupported: 'border-red-200 bg-red-50 text-red-700',
  blocked: 'border-red-200 bg-red-50 text-red-700',
  'ios-install': 'border-amber-200 bg-amber-50 text-amber-800',
  inactive: 'border-gray-200 bg-gray-50 text-gray-700',
  active: 'border-emerald-200 bg-emerald-50 text-emerald-800',
}

export function PushNotificationToggle() {
  const push = usePushNotifications()
  const {
    status,
    busyAction,
    feedback,
    isActive,
    canEnable,
    vapidConfigured,
    enableNotifications,
    disableNotifications,
    sendTestNotification,
  } = push

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs">
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-700'
          }`}
        >
          {isActive ? (
            <Bell className="h-5 w-5" />
          ) : (
            <Smartphone className="h-5 w-5" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-gray-900">
              Notificaciones push
            </h2>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[status]}`}
            >
              {status === 'checking' && (
                <Loader2 className="h-3 w-3 animate-spin" />
              )}
              {isActive && <CheckCircle2 className="h-3 w-3" />}
              {STATUS_LABEL[status]}
            </span>
          </div>

          <p className="mt-1 text-xs text-gray-500">
            Recibe un aviso en este celular cada vez que entre un pedido o
            comanda desde tu catálogo público, mostrador o mesas.
          </p>

          {status === 'checking' && (
            <p className="mt-2 text-xs text-gray-500">
              Comprobando permisos y compatibilidad del navegador…
            </p>
          )}

          {status === 'unsupported' && (
            <p className="mt-2 text-xs text-red-700">
              Este navegador no soporta notificaciones push. Usa Chrome, Edge o
              Safari actualizado (iOS 16.4 o superior).
            </p>
          )}

          {status === 'blocked' && (
            <p className="mt-2 text-xs text-red-700">
              Las notificaciones están bloqueadas para este sitio. Ábrelas desde
              el candado de la barra de direcciones o en los ajustes del
              navegador y vuelve a intentarlo.
            </p>
          )}

          {status === 'ios-install' && (
            <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <p className="font-semibold">En iPhone o iPad:</p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>Toca el botón Compartir de Safari.</li>
                <li>Elige “Añadir a pantalla de inicio”.</li>
                <li>Abre la app desde el icono y activa aquí las notificaciones.</li>
              </ol>
            </div>
          )}

          {!vapidConfigured && (
            <p className="mt-2 text-xs text-amber-700">
              Las alertas no están disponibles en este momento. Intenta más
              tarde.
            </p>
          )}

          {feedback && (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={`mt-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                feedback.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {isActive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={disableNotifications}
                isLoading={busyAction === 'disable'}
                disabled={busyAction !== null}
              >
                <BellOff className="h-4 w-4" />
                Desactivar notificaciones
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={enableNotifications}
                isLoading={busyAction === 'enable'}
                disabled={!canEnable}
              >
                <Bell className="h-4 w-4" />
                Activar notificaciones
              </Button>
            )}

            {isActive && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={sendTestNotification}
                isLoading={busyAction === 'test'}
                disabled={busyAction !== null}
              >
                <Send className="h-4 w-4" />
                Probar notificación
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
