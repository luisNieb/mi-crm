import {
  formatTicketAddons,
  formatTicketDateTime,
  formatTicketMoney,
  formatTicketTime,
} from '../ticket.formatters'
import type { SaleTicketData, StoreTicketSettings } from '../ticket.types'
import {
  TicketDivider,
  TicketFooter,
  TicketMetaRow,
  TicketStoreHeader,
} from './TicketChrome'

interface SaleReceiptTicketProps {
  ticket: SaleTicketData
  settings: StoreTicketSettings
}

export function SaleReceiptTicket({
  ticket,
  settings,
}: SaleReceiptTicketProps) {
  const saleDateTime = ticket.confirmedAt ?? ticket.createdAt

  return (
    <article className="ticket-content">
      <TicketStoreHeader
        settings={settings}
        title="TICKET DE VENTA"
        subtitle={ticket.folioLabel}
      />

      <TicketDivider />

      <section className="ticket-meta">
        <TicketMetaRow
          label="Fecha"
          value={formatTicketDateTime(saleDateTime)}
        />
        <TicketMetaRow label="Hora" value={formatTicketTime(saleDateTime)} />
        <TicketMetaRow label="Canal" value={ticket.channelLabel} />
        {ticket.tableName && (
          <TicketMetaRow label="Mesa" value={ticket.tableName} />
        )}
        <TicketMetaRow label="Cliente" value={ticket.customerName} />
        {ticket.customerPhone && (
          <TicketMetaRow label="Teléfono" value={ticket.customerPhone} />
        )}
        {ticket.isWholesale && (
          <TicketMetaRow
            label="Precio"
            value={settings.wholesalePriceLabel}
          />
        )}
      </section>

      <TicketDivider />

      <section className="ticket-items" aria-label="Artículos">
        {ticket.items.map((item, index) => (
          <div className="ticket-item" key={`${item.id ?? item.productName}-${index}`}>
            <div className="ticket-item-top">
              <span className="ticket-item-name">
                <strong>{item.quantity}x</strong> {item.productName}
              </span>
              <span className="ticket-item-amount">
                {formatTicketMoney(item.lineTotal)}
              </span>
            </div>
            <p className="ticket-item-detail">
              {settings.option1Label}: {item.color} · {settings.option2Label}:{' '}
              {item.size}
            </p>
            <p className="ticket-item-detail">
              {item.quantity} × {formatTicketMoney(item.unitPrice)}
            </p>
            {item.selectedAddons.length > 0 && (
              <p className="ticket-item-addons">
                {formatTicketAddons(item.selectedAddons)}
              </p>
            )}
          </div>
        ))}
      </section>

      <TicketDivider />

      <section className="ticket-totals">
        <TicketMetaRow
          label={`Subtotal (${ticket.totalPieces} ${
            ticket.totalPieces === 1 ? 'pieza' : 'piezas'
          })`}
          value={formatTicketMoney(ticket.subtotal)}
        />
        {ticket.discountAmount > 0 && (
          <TicketMetaRow
            label={
              ticket.couponCode
                ? `Descuento (${ticket.couponCode})`
                : 'Descuento'
            }
            value={`-${formatTicketMoney(ticket.discountAmount)}`}
          />
        )}
        {ticket.deliveryFee > 0 && (
          <TicketMetaRow
            label="Envío"
            value={`+${formatTicketMoney(ticket.deliveryFee)}`}
          />
        )}
        {ticket.tipAmount > 0 && (
          <TicketMetaRow
            label="Propina"
            value={`+${formatTicketMoney(ticket.tipAmount)}`}
          />
        )}
        <div className="ticket-total-row">
          <span>TOTAL</span>
          <span>{formatTicketMoney(ticket.totalAmount)} MXN</span>
        </div>
      </section>

      <TicketDivider />

      <section className="ticket-payment">
        <TicketMetaRow label="Pago" value={ticket.paymentMethodLabel} />
        {ticket.paymentMethod === 'CASH' && ticket.cashReceived !== null && (
          <TicketMetaRow
            label="Recibido"
            value={formatTicketMoney(ticket.cashReceived)}
          />
        )}
        {ticket.paymentMethod === 'CASH' && ticket.changeGiven !== null && (
          <TicketMetaRow
            label="Cambio"
            value={formatTicketMoney(ticket.changeGiven)}
          />
        )}
        <TicketMetaRow label="Estado" value={ticket.statusLabel} />
      </section>

      {ticket.fulfillmentType === 'DELIVERY' && (
        <>
          <TicketDivider />
          <section className="ticket-box">
            <p className="ticket-section-title">Entrega a domicilio</p>
            <p>Recibe: {ticket.deliveryRecipient || '—'}</p>
            <p>Teléfono: {ticket.deliveryPhone || '—'}</p>
            <p>
              Dirección:{' '}
              {[ticket.deliveryStreet, ticket.deliveryCity]
                .filter(Boolean)
                .join(', ') || '—'}
            </p>
            {ticket.deliveryReferences && (
              <p>Referencias: {ticket.deliveryReferences}</p>
            )}
          </section>
        </>
      )}

      {ticket.notes && (
        <>
          <TicketDivider />
          <p className="ticket-note">Nota: {ticket.notes}</p>
        </>
      )}

      <TicketDivider />
      <TicketFooter
        settings={settings}
        fallback="¡Gracias por su compra!"
      />
    </article>
  )
}
