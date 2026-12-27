'use client'
import type { InventoryData } from '@/lib/inventory'
import { money } from '@/lib/model'
import { useLoad, LoadState } from './ui'
export default function Inventory() {
  const l = useLoad<InventoryData>('inventory')
  if (!l.data || l.error) return <LoadState {...l} />
  const d = l.data
  const cash = (n: number) => money(n, d.currency)
  return (
    <div className="inventory">
      <header className="inv-head">
        <div>
          <div className="eyebrow">Owner · Stock</div>
          <h1>Inventory</h1>
        </div>
        <button className="btn secondary small" onClick={() => void l.refresh()}>
          Refresh stock
        </button>
      </header>
      <section className="inv-summary">
        <div>
          Items<strong>{d.items.length}</strong>
        </div>
        <div>
          Tracked<strong>{d.items.filter((i) => i.tracked).length}</strong>
        </div>
        <div>
          Stock value<strong>{cash(d.items.reduce((n, i) => n + Number(i.worth), 0))}</strong>
        </div>
      </section>
      <section className="panel">
        <h2>Stock on hand</h2>
        {!d.items.length && <p>No products yet. Add your first item in Checkout.</p>}
        {d.items.map((i) => (
          <div key={i.id} className="inv-row">
            <b>{i.name}</b>
            <span>{i.tracked ? i.quantity + ' ' + i.unit : 'Untracked'}</span>
            <span>{cash(Number(i.worth))}</span>
          </div>
        ))}
      </section>
    </div>
  )
}
