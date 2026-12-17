import {
  formatTicketDateTime,
  formatTicketMoney,
  formatTicketSignedMoney,
} from '../ticket.formatters'
import type {
  ShiftReportTicketData,
  StoreTicketSettings,
} from '../ticket.types'
import {
  TicketDivider,
  TicketFooter,
  TicketMetaRow,
  TicketStoreHeader,
} from './TicketChrome'

interface ShiftReportTicketProps {
  ticket: ShiftReportTicketData
  settings: StoreTicketSettings
}

function describeDifference(difference: number | null): string {
  if (difference === null) return 'Sin arqueo'
  if (difference > 0) return `Sobrante ${formatTicketSignedMoney(difference)}`
  if (difference < 0) return `Faltante ${formatTicketSignedMoney(difference)}`
  return 'Caja cuadrada'
}

export function ShiftReportTicket({
  ticket,
  settings,
}: ShiftReportTicketProps) {
  const title =
    ticket.reportType === 'X' ? 'CORTE X · EN VIVO' : 'CORTE Z · CIERRE'

  return (
    <article className="ticket-content">
      <TicketStoreHeader settings={settings} title={title} />

      <TicketDivider />

      <section className="ticket-meta">
        <TicketMetaRow
          label="Turno"
          value={ticket.isLive ? 'Abierto' : 'Cerrado'}
        />
        <TicketMetaRow
          label="Apertura"
          value={formatTicketDateTime(ticket.openedAt)}
        />
        {ticket.closedAt && (
          <TicketMetaRow
            label="Cierre"
            value={formatTicketDateTime(ticket.closedAt)}
          />
        )}
        <TicketMetaRow
          label="Generado"
          value={formatTicketDateTime(ticket.generatedAt)}
        />
      </section>

      <TicketDivider />

      <section className="ticket-totals">
        <TicketMetaRow
          label="Fondo inicial"
          value={formatTicketMoney(ticket.openingAmount)}
        />
        <TicketMetaRow
          label="Ventas en efectivo"
          value={`+${formatTicketMoney(ticket.cashSalesTotal)}`}
        />
        <TicketMetaRow
          label="Ventas por transferencia"
          value={`+${formatTicketMoney(ticket.transferSalesTotal)}`}
        />
        <TicketMetaRow
          label="Ventas con tarjeta"
          value={`+${formatTicketMoney(ticket.cardSalesTotal)}`}
        />
        <TicketMetaRow
          label="Total de ventas"
          value={formatTicketMoney(ticket.totalSales)}
        />
        <TicketMetaRow
          label="Entradas de efectivo"
          value={`+${formatTicketMoney(ticket.cashInTotal)}`}
        />
        <TicketMetaRow
          label="Salidas / gastos"
          value={`-${formatTicketMoney(ticket.cashOutTotal)}`}
        />
      </section>

      <TicketDivider />

      <section className="ticket-totals">
        <div className="ticket-total-row">
          <span>EFECTIVO ESPERADO</span>
          <span>{formatTicketMoney(ticket.expectedCash)}</span>
        </div>
        <TicketMetaRow
          label="Efectivo contado"
          value={
            ticket.countedCash !== null
              ? formatTicketMoney(ticket.countedCash)
              : '—'
          }
        />
        <TicketMetaRow
          label="Diferencia"
          value={describeDifference(ticket.difference)}
          strong
        />
      </section>

      {ticket.movements.length > 0 && (
        <>
          <TicketDivider />
          <section className="ticket-items">
            <p className="ticket-section-title">Movimientos de efectivo</p>
            {ticket.movements.map((movement, index) => (
              <div className="ticket-row" key={index}>
                <span>
                  {movement.type === 'IN' ? '+' : '-'} {movement.reason}
                </span>
                <span>{formatTicketMoney(movement.amount)}</span>
              </div>
            ))}
          </section>
        </>
      )}

      {ticket.notes && (
        <>
          <TicketDivider />
          <p className="ticket-note">Notas: {ticket.notes}</p>
        </>
      )}

      <TicketDivider />
      <TicketFooter settings={settings} />
    </article>
  )
}
