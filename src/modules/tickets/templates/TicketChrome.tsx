import type { StoreTicketSettings } from '../ticket.types'

interface TicketStoreHeaderProps {
  settings: StoreTicketSettings
  title: string
  subtitle?: string
}

export function TicketStoreHeader({
  settings,
  title,
  subtitle,
}: TicketStoreHeaderProps) {
  const showLogo = settings.showLogoOnTicket && Boolean(settings.logoUrl)

  return (
    <header className="ticket-header">
      {showLogo && settings.logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={settings.logoUrl}
          alt={`Logo de ${settings.name}`}
          className="ticket-logo"
        />
      )}
      <h1 className="ticket-store-name">{settings.name}</h1>
      {settings.address && (
        <p className="ticket-store-meta">{settings.address}</p>
      )}
      {settings.whatsappNumber && (
        <p className="ticket-store-meta">WhatsApp: {settings.whatsappNumber}</p>
      )}
      <p className="ticket-title">{title}</p>
      {subtitle && <p className="ticket-subtitle">{subtitle}</p>}
    </header>
  )
}

export function TicketDivider() {
  return <div className="ticket-divider" aria-hidden="true" />
}

export function TicketFooter({
  settings,
  fallback,
}: {
  settings: StoreTicketSettings
  fallback?: string
}) {
  const message = settings.ticketFooterMessage?.trim() || fallback
  if (!message) return null
  return <footer className="ticket-footer">{message}</footer>
}

export function TicketMetaRow({
  label,
  value,
  strong = false,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className={`ticket-row${strong ? ' ticket-row-strong' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}
