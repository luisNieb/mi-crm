import { buildEscPosTestSlip } from './escpos.encoder'
import type {
  StoreTicketSettings,
  TicketPaperWidth,
} from './ticket.types'

interface BluetoothCharacteristicLike {
  uuid: string
  properties?: {
    write?: boolean
    writeWithoutResponse?: boolean
  }
  writeValue(value: Uint8Array): Promise<void>
  writeValueWithoutResponse?(value: Uint8Array): Promise<void>
}

interface BluetoothServiceLike {
  uuid: string
  getCharacteristics(): Promise<BluetoothCharacteristicLike[]>
}

interface BluetoothServerLike {
  connected: boolean
  connect(): Promise<BluetoothServerLike>
  disconnect(): void
  getPrimaryService(service: string): Promise<BluetoothServiceLike>
  getPrimaryServices(service?: string): Promise<BluetoothServiceLike[]>
}

interface BluetoothDeviceLike {
  id?: string
  name?: string | null
  gatt?: BluetoothServerLike
  addEventListener?(type: string, listener: () => void): void
  removeEventListener?(type: string, listener: () => void): void
}

interface BluetoothApiLike {
  requestDevice(options: {
    acceptAllDevices?: boolean
    optionalServices?: string[]
    filters?: Array<{ namePrefix?: string }>
  }): Promise<BluetoothDeviceLike>
}

interface ActivePrinter {
  device: BluetoothDeviceLike
  characteristic: BluetoothCharacteristicLike
}

export const BLUETOOTH_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  // Respaldo para impresoras térmicas BLE genéricas (módulos serial/SPP).
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
] as const

const PREFERRED_WRITE_CHARACTERISTICS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  '0000ffe1-0000-1000-8000-00805f9b34fb',
  '0000ff01-0000-1000-8000-00805f9b34fb',
] as const

const DEFAULT_CHUNK_SIZE = 180
const MIN_CHUNK_SIZE = 20
const MAX_CHUNK_SIZE = 512
const DEFAULT_CHUNK_DELAY_MS = 25

let activePrinter: ActivePrinter | null = null
let activeDisconnectHandler: (() => void) | null = null
let activeHandlerDevice: BluetoothDeviceLike | null = null

function getBluetoothApi(): BluetoothApiLike | null {
  if (typeof navigator === 'undefined') return null
  const nav = navigator as Navigator & { bluetooth?: BluetoothApiLike }
  if (!nav.bluetooth || typeof nav.bluetooth.requestDevice !== 'function') {
    return null
  }
  return nav.bluetooth
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

function getBluetoothErrorMessage(
  error: unknown,
  fallback: string
): string {
  const name =
    error && typeof error === 'object' && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : ''

  switch (name) {
    case 'NotFoundError':
      return 'No se seleccionó ninguna impresora Bluetooth.'
    case 'SecurityError':
      return 'El navegador bloqueó el acceso a Bluetooth. Revisa los permisos e inténtalo de nuevo.'
    case 'NetworkError':
      return 'No se pudo conectar con la impresora. Verifica que esté encendida y cerca del dispositivo.'
    case 'NotSupportedError':
      return 'Este dispositivo no es compatible con impresión por Bluetooth.'
    case 'InvalidStateError':
      return 'El Bluetooth del dispositivo está desactivado. Actívalo e inténtalo de nuevo.'
    case 'AbortError':
      return 'La conexión con la impresora fue cancelada.'
    default:
      return fallback
  }
}

function detachActiveDisconnectListener(): void {
  if (activeHandlerDevice && activeDisconnectHandler) {
    activeHandlerDevice.removeEventListener?.(
      'gattserverdisconnected',
      activeDisconnectHandler
    )
  }
}

function clearActivePrinter(): void {
  detachActiveDisconnectListener()
  activePrinter = null
  activeDisconnectHandler = null
  activeHandlerDevice = null
}

function attachDisconnectListener(
  device: BluetoothDeviceLike,
  onDisconnected: () => void
): void {
  activeHandlerDevice = device
  activeDisconnectHandler = onDisconnected
  device.addEventListener?.('gattserverdisconnected', onDisconnected)
}

function isWritableCharacteristic(
  characteristic: BluetoothCharacteristicLike
): boolean {
  const properties = characteristic.properties
  if (properties) {
    return Boolean(properties.write || properties.writeWithoutResponse)
  }
  return (
    typeof characteristic.writeValue === 'function' ||
    typeof characteristic.writeValueWithoutResponse === 'function'
  )
}

function pickWritableCharacteristic(
  characteristics: BluetoothCharacteristicLike[]
): BluetoothCharacteristicLike | null {
  const writable = characteristics.filter(isWritableCharacteristic)
  if (writable.length === 0) return null

  const preferred = PREFERRED_WRITE_CHARACTERISTICS.find((uuid) =>
    writable.some(
      (characteristic) => characteristic.uuid.toLowerCase() === uuid
    )
  )
  if (preferred) {
    const match = writable.find(
      (characteristic) =>
        characteristic.uuid.toLowerCase() === preferred
    )
    if (match) return match
  }

  return (
    writable.find(
      (characteristic) => characteristic.properties?.writeWithoutResponse
    ) ??
    writable.find((characteristic) => characteristic.properties?.write) ??
    writable[0]
  )
}

async function findPrinterCharacteristic(
  server: BluetoothServerLike
): Promise<BluetoothCharacteristicLike | null> {
  const visited = new Set<string>()

  for (const serviceUuid of BLUETOOTH_PRINTER_SERVICES) {
    try {
      const service = await server.getPrimaryService(serviceUuid)
      visited.add(service.uuid.toLowerCase())
      const characteristic = pickWritableCharacteristic(
        await service.getCharacteristics()
      )
      if (characteristic) return characteristic
    } catch {
      // El servicio no existe en esta impresora; probamos el siguiente.
    }
  }

  try {
    const services = await server.getPrimaryServices()
    for (const service of services) {
      const key = service.uuid.toLowerCase()
      if (visited.has(key)) continue
      try {
        const characteristic = pickWritableCharacteristic(
          await service.getCharacteristics()
        )
        if (characteristic) return characteristic
      } catch {
        // Servicio sin permisos de características; continuamos.
      }
    }
  } catch {
    // Algunos navegadores no permiten enumerar todos los servicios.
  }

  return null
}

async function attachDevice(
  device: BluetoothDeviceLike,
  characteristic: BluetoothCharacteristicLike
): Promise<ActivePrinter> {
  clearActivePrinter()
  const active: ActivePrinter = { device, characteristic }
  activePrinter = active
  attachDisconnectListener(device, () => {
    if (activePrinter?.device === device) {
      activePrinter = null
      activeDisconnectHandler = null
      activeHandlerDevice = null
    }
  })
  return active
}

async function connectPrinterInternal(): Promise<ActivePrinter> {
  if (activePrinter) {
    if (activePrinter.device.gatt?.connected) return activePrinter
    clearActivePrinter()
  }

  const bluetooth = getBluetoothApi()
  if (!bluetooth) {
    throw new Error(
      'Este navegador no permite imprimir por Bluetooth. Usa la opción Imprimir.'
    )
  }

  let device: BluetoothDeviceLike
  try {
    device = await bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [...BLUETOOTH_PRINTER_SERVICES],
    })
  } catch (error) {
    throw new Error(
      getBluetoothErrorMessage(
        error,
        'No se pudo seleccionar la impresora Bluetooth. Inténtalo de nuevo.'
      )
    )
  }

  if (!device.gatt) {
    throw new Error(
      'La impresora seleccionada no permite conexión Bluetooth. Prueba con otra impresora térmica.'
    )
  }

  let server: BluetoothServerLike
  try {
    server = await device.gatt.connect()
  } catch (error) {
    throw new Error(
      getBluetoothErrorMessage(
        error,
        'No se pudo conectar con la impresora. Verifica que esté encendida y cerca del dispositivo.'
      )
    )
  }

  const characteristic = await findPrinterCharacteristic(server)
  if (!characteristic) {
    try {
      server.disconnect()
    } catch {
      // La desconexión es best-effort.
    }
    throw new Error(
      'No se encontró un servicio de impresión compatible. Verifica que sea una impresora térmica Bluetooth compatible.'
    )
  }

  return attachDevice(device, characteristic)
}

async function ensurePrinterReady(): Promise<ActivePrinter> {
  if (activePrinter && activePrinter.device.gatt?.connected) {
    return activePrinter
  }

  if (activePrinter) {
    const previousDevice = activePrinter.device
    clearActivePrinter()
    if (previousDevice.gatt) {
      try {
        const server = await previousDevice.gatt.connect()
        const characteristic = await findPrinterCharacteristic(server)
        if (characteristic) {
          return attachDevice(previousDevice, characteristic)
        }
      } catch {
        // Si no se pudo reconectar sin intervención, pedimos selección.
      }
    }
  }

  return connectPrinterInternal()
}

async function writeChunk(
  characteristic: BluetoothCharacteristicLike,
  chunk: Uint8Array
): Promise<void> {
  const prefersNoResponse = characteristic.properties
    ? Boolean(characteristic.properties.writeWithoutResponse)
    : typeof characteristic.writeValueWithoutResponse === 'function'

  if (
    prefersNoResponse &&
    typeof characteristic.writeValueWithoutResponse === 'function'
  ) {
    try {
      await characteristic.writeValueWithoutResponse(chunk)
      return
    } catch (error) {
      if (!characteristic.properties?.write) throw error
    }
  }

  await characteristic.writeValue(chunk)
}

function isDisconnectError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const name = 'name' in error ? String((error as { name?: unknown }).name) : ''
  return name === 'NetworkError' || name === 'InvalidStateError'
}

export function isBluetoothPrintSupported(): boolean {
  return getBluetoothApi() !== null
}

export function isBluetoothPrinterConnected(): boolean {
  return Boolean(activePrinter?.device.gatt?.connected)
}

export function getConnectedBluetoothPrinterName(): string | null {
  if (!activePrinter?.device.gatt?.connected) return null
  return activePrinter.device.name?.trim() || 'Impresora Bluetooth'
}

export async function connectBluetoothPrinter(): Promise<{
  deviceName: string | null
}> {
  const active = await connectPrinterInternal()
  return {
    deviceName: active.device.name?.trim() || null,
  }
}

export function disconnectBluetoothPrinter(): void {
  const device = activePrinter?.device
  clearActivePrinter()
  try {
    device?.gatt?.disconnect()
  } catch {
    // La desconexión es best-effort.
  }
}

export async function printEscPosOverBluetooth(
  bytes: Uint8Array,
  options?: { chunkSize?: number; delayMs?: number }
): Promise<void> {
  if (!bytes || bytes.byteLength === 0) {
    throw new Error('No hay información para enviar a la impresora.')
  }

  const active = await ensurePrinterReady()
  const chunkSize = Math.max(
    MIN_CHUNK_SIZE,
    Math.min(
      MAX_CHUNK_SIZE,
      Math.trunc(options?.chunkSize ?? DEFAULT_CHUNK_SIZE)
    )
  )
  const delayMs = Math.max(
    0,
    Math.trunc(options?.delayMs ?? DEFAULT_CHUNK_DELAY_MS)
  )

  try {
    for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
      if (!active.device.gatt?.connected) {
        throw new Error('La impresora Bluetooth se desconectó.')
      }
      const chunk = bytes.slice(offset, offset + chunkSize)
      await writeChunk(active.characteristic, chunk)
      if (offset + chunkSize < bytes.byteLength && delayMs > 0) {
        await sleep(delayMs)
      }
    }
  } catch (error) {
    if (!active.device.gatt?.connected || isDisconnectError(error)) {
      clearActivePrinter()
      throw new Error(
        'La impresora Bluetooth se desconectó. Vuelve a conectarla e inténtalo de nuevo.'
      )
    }
    throw new Error(
      getBluetoothErrorMessage(
        error,
        'No se pudo enviar el ticket a la impresora. Verifica que esté encendida e inténtalo de nuevo.'
      )
    )
  }
}

export async function printBluetoothTestSlip(
  settings: StoreTicketSettings,
  paperWidth?: TicketPaperWidth
): Promise<void> {
  const bytes = buildEscPosTestSlip(settings, paperWidth)
  await printEscPosOverBluetooth(bytes)
}
