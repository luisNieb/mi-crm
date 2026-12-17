import {
  formatAddonNames,
  formatTicketDateTime,
  formatTicketTime,
} from '../ticket.formatters'
import type { ComandaTicketData, StoreTicketSettings } from '../ticket.types'
import {
  TicketDivider,
  TicketMetaRow,
  TicketStoreHeader,
} from './TicketChrome'

interface KitchenComandaTicketProps {
  ticket: ComandaTicketData
  settings: StoreTicketSettings
}

export function KitchenComandaTicket({
  ticket,
  settings,
}: KitchenComandaTicketProps) {
  return (
    <article className="ticket-content ticket-comanda">
      <TicketStoreHeader
        settings={settings}
        title="COMANDA DE PREPARACIÓN"
        subtitle={ticket.folioLabel}
      />

      <TicketDivider />

      <section className="ticket-comanda-highlight">
        <p className="ticket-comanda-folio">{ticket.folioLabel}</p>
        <p className="ticket-comanda-channel">{ticket.channelLabel}</p>
        {ticket.tableName && (
          <p className="ticket-comanda-table">{ticket.tableName}</p>
        )}
        <p className="ticket-comanda-time">
          {formatTicketTime(ticket.createdAt)} ·{' '}
          {formatTicketDateTime(ticket.createdAt)}
        </p>
      </section>

      <TicketDivider />

      <section className="ticket-meta">
        <TicketMetaRow label="Cliente" value={ticket.customerName} />
        <TicketMetaRow label="Estado" value={ticket.statusLabel} />
      </section>

      <TicketDivider />

      <section className="ticket-items" aria-label="Preparación">
        {ticket.items.map((item, index) => (
          <div className="ticket-item ticket-comanda-item" key={`${item.id ?? item.productName}-${index}`}>
            <div className="ticket-comanda-item-top">
              <span className="ticket-comanda-qty">{item.quantity}x</span>
              <span className="ticket-comanda-name">{item.productName}</span>
            </div>
            <p className="ticket-item-detail">
              {item.color} · {item.size}
            </p>
            {item.selectedAddons.length > 0 && (
              <p className="ticket-comanda-addons">
                EXTRAS: {formatAddonNames(item.selectedAddons)}
              </p>
            )}
            {item.notes && (
              <p className="ticket-item-note">NOTA: {item.notes}</p>
            )}
          </div>
        ))}
      </section>

      <TicketDivider />

      {ticket.notes && (
        <p className="ticket-note ticket-note-strong">
          NOTA DEL CLIENTE: {ticket.notes}
        </p>
      )}

      <p className="ticket-muted">
        Total de piezas: {ticket.totalPieces}
      </p>
    </article>
  )
}
