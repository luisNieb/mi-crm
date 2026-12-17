import {
  formatTicketAddons,
  formatTicketDateTime,
  formatTicketMoney,
} from '../ticket.formatters'
import type { PrecheckTicketData, StoreTicketSettings } from '../ticket.types'
import {
  TicketDivider,
  TicketMetaRow,
  TicketStoreHeader,
} from './TicketChrome'

interface TablePrecheckTicketProps {
  ticket: PrecheckTicketData
  settings: StoreTicketSettings
}

export function TablePrecheckTicket({
  ticket,
  settings,
}: TablePrecheckTicketProps) {
  return (
    <article className="ticket-content">
      <TicketStoreHeader
        settings={settings}
        title="PRECUENTA"
        subtitle={ticket.tableName}
      />

      <TicketDivider />

      <section className="ticket-meta">
        <TicketMetaRow label="Mesa" value={ticket.tableName} />
        <TicketMetaRow
          label="Referencia"
          value={ticket.guestName || 'Sin referencia'}
        />
        <TicketMetaRow
          label="Personas"
          value={String(ticket.guestsCount)}
        />
        {ticket.openedByName && (
          <TicketMetaRow label="Mesero" value={ticket.openedByName} />
        )}
        <TicketMetaRow
          label="Apertura"
          value={formatTicketDateTime(ticket.openedAt)}
        />
        <TicketMetaRow
          label="Impresión"
          value={formatTicketDateTime(ticket.generatedAt)}
        />
      </section>

      <TicketDivider />

      <section className="ticket-items" aria-label="Consumo">
        {ticket.items.map((item, index) => (
          <div className="ticket-item" key={`${item.id ?? item.productName}-${index}`}>
            <div className="ticket-item-top">
              <span className="ticket-item-name">
                <strong>{item.quantity}x</strong> {item.productName}
                {item.roundNumber > 1 && (
                  <span className="ticket-round"> · R{item.roundNumber}</span>
                )}
              </span>
              <span className="ticket-item-amount">
                {formatTicketMoney(item.lineTotal)}
              </span>
            </div>
            {item.variantLabel && (
              <p className="ticket-item-detail">{item.variantLabel}</p>
            )}
            {item.selectedAddons.length > 0 && (
              <p className="ticket-item-addons">
                {formatTicketAddons(item.selectedAddons)}
              </p>
            )}
            {item.notes && (
              <p className="ticket-item-note">Nota: {item.notes}</p>
            )}
          </div>
        ))}
      </section>

      <TicketDivider />

      <section className="ticket-totals">
        <TicketMetaRow
          label="Subtotal"
          value={formatTicketMoney(ticket.subtotal)}
        />
        <div className="ticket-total-row">
          <span>TOTAL</span>
          <span>{formatTicketMoney(ticket.total)} MXN</span>
        </div>
      </section>

      {ticket.suggestedTips.length > 0 && (
        <>
          <TicketDivider />
          <section className="ticket-tips">
            <p className="ticket-section-title">Propina sugerida</p>
            {ticket.suggestedTips.map((tip) => (
              <TicketMetaRow
                key={tip.percent}
                label={`${tip.percent}%`}
                value={`${formatTicketMoney(tip.amount)} · Total ${formatTicketMoney(
                  tip.total
                )}`}
              />
            ))}
          </section>
        </>
      )}

      <TicketDivider />
      <p className="ticket-disclaimer">{ticket.note}</p>
    </article>
  )
}
