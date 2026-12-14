import { useState } from 'react'
import { useApp } from '../store/AppContext'

export function Finance() {
  const { state, capability, payInvoice } = useApp()
  const isAdmin = capability === 'admin'
  const [amounts, setAmounts] = useState<Record<string, number>>({})

  return (
    <div className="stack">
      <p className="muted">Invoices are created when a quotation is delivered. Recording a payment reduces what the customer still owes.</p>
      <section className="panel">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Amount</th>
                <th>Paid</th>
                <th>Balance</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {state.invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>{invoice.customer}</td>
                  <td>{invoice.amount}</td>
                  <td>{invoice.paid}</td>
                  <td>{invoice.amount - invoice.paid}</td>
                  <td>
                    {isAdmin && invoice.paid < invoice.amount && (
                      <span className="toolbar">
                        <input className="field" type="number" min={1} value={amounts[invoice.id] ?? invoice.amount - invoice.paid} onChange={(e) => setAmounts({ ...amounts, [invoice.id]: Number(e.target.value) })} />
                        <button className="btn btn-primary btn-sm" onClick={() => payInvoice(invoice.id, amounts[invoice.id] ?? invoice.amount - invoice.paid)}>Record payment</button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!state.invoices.length && <div className="empty">No invoices yet. Deliver a quotation to create one.</div>}
      </section>
    </div>
  )
}
