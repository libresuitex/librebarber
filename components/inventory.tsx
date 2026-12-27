'use client'
import { Empty } from './empty'
import { Barcode } from './barcode'
import { useState } from 'react'
import Image from 'next/image'
import { api, useAction } from './ui'
import type { Product } from '@/lib/inventory'
import type { InventoryData } from '@/lib/inventory'
import { money } from '@/lib/model'
import { useLoad, LoadState } from './ui'
export default function Inventory() {
  const [tab, openTab] = useState('Stock')
  const [selected, select] = useState('')
  const [category, filter] = useState('')
  const [search, find] = useState('')
  const l = useLoad<InventoryData>('inventory')
  if (!l.data || l.error) return <LoadState {...l} />
  const d = l.data
  const categories = [...new Set(d.items.map((i) => i.category).filter(Boolean))]
  const low = d.items.filter((i) => i.tracked && i.quantity <= i.threshold)
  const visible = d.items.filter(
    (i) =>
      (!category || category === i.category) &&
      (i.name + ' ' + i.description + ' ' + (i.barcode ?? ''))
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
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
      <nav className="inv-tabs" aria-label="Inventory tools">
        {['Stock', 'Suppliers', 'Reports', 'Usage', 'History', 'Orders'].map((x) => (
          <button aria-pressed={tab === x} key={x} onClick={() => openTab(x)}>
            {x}
          </button>
        ))}
      </nav>
      {tab === 'Orders' && <Orders d={d} refresh={l.refresh} />}
      {tab === 'History' && <History d={d} />}
      {tab === 'Usage' && <Usage d={d} refresh={l.refresh} />}
      {tab === 'Reports' && <InventoryReport />}
      {tab === 'Suppliers' && (
        <section className="panel">
          <h2>Suppliers</h2>
          <SupplierEditor refresh={l.refresh} />
          {d.suppliers.map((s) => (
            <details key={s.id + s.revision}>
              <summary>
                {s.name} · {s.contact}
              </summary>
              <SupplierEditor supplier={s} refresh={l.refresh} />
            </details>
          ))}
        </section>
      )}
      {tab === 'Stock' && (
        <>
          <div className="inv-head">
            <button
              className="btn small"
              onClick={() => {
                filter('')
                find('')
                select('new')
              }}
            >
              Add item
            </button>
          </div>
          {low.length > 0 && (
            <details className="panel">
              <summary>{low.length} low or empty · Review stock</summary>
              {low.map((i) => (
                <div className="inv-row" key={i.id}>
                  {i.name} · {i.quantity} {i.unit} left
                  <button
                    className="link"
                    onClick={() => {
                      find('')
                      filter('')
                      select(i.id)
                      requestAnimationFrame(() =>
                        document.getElementById(i.id)?.scrollIntoView({ block: 'center' }),
                      )
                    }}
                  >
                    Restock
                  </button>
                </div>
              ))}
            </details>
          )}
          {selected === 'new' && <Editor refresh={l.refresh} close={() => select('')} />}
          <section className="panel">
            <h2>Stock on hand</h2>
            <div className="inv-fields">
              <label>
                Search items
                <input type="search" value={search} onChange={(e) => find(e.target.value)} />
              </label>
              <label>
                Filter by category
                <select value={category} onChange={(e) => filter(e.target.value)}>
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <datalist id="categories">
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </datalist>
            {d.items.length > 0 && !visible.length && (
              <Empty title="No matching items">
                <button
                  className="link"
                  onClick={() => {
                    filter('')
                    find('')
                  }}
                >
                  Clear filters
                </button>
              </Empty>
            )}
            {!d.items.length && selected !== 'new' && (
              <Empty title="Your stock list is empty">
                <p>Add a retail product or a supply to begin.</p>
                <button onClick={() => select('new')} className="link">
                  Create first item
                </button>
              </Empty>
            )}
            {visible.map((i) => (
              <div id={i.id} key={i.id}>
                <div className="inv-row">
                  <div>
                    <b>{i.name}</b> <small>{i.category}</small>
                    {i.tracked && i.quantity <= i.threshold && (
                      <strong style={{ color: '#9f390c' }}>{i.quantity ? ' · Low' : ' · Empty'}</strong>
                    )}
                  </div>
                  <span>{i.tracked ? i.quantity + ' ' + i.unit : 'Untracked'}</span>
                  <span>{cash(Number(i.worth))}</span>
                  <button className="link" onClick={() => select(i.id === selected ? '' : i.id)}>
                    {i.id === selected ? 'Close' : 'Manage'}
                  </button>
                </div>
                {selected === i.id && (
                  <section>
                    {!i.supply && <p>Price · {cash(i.price)}</p>}
                    {i.quantity > 0 && (
                      <p>
                        Average cost per {i.unit} · {cash(Math.round(Number(i.worth) / i.quantity))}
                        {!i.supply &&
                          ' · Estimated margin ' +
                            (100 * (1 - Number(i.worth) / i.quantity / i.price)).toFixed(1) +
                            '%'}
                      </p>
                    )}
                    {i.tracked && <Adjust key={i.revision} item={i} refresh={l.refresh} />}
                    <details>
                      <summary>Edit item</summary>
                      <Editor key={i.revision} item={i} refresh={l.refresh} close={() => select('')} />
                    </details>
                  </section>
                )}
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  )
}

type Refresh = () => Promise<void>
const minor = (v: FormDataEntryValue | null) => Math.round(Number(v) * 100)
async function picture(file: File) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 360 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', 0.82)
}
function Editor({ item, refresh, close }: { item?: Product; refresh: Refresh; close: () => void }) {
  const a = useAction()
  const [supply, set] = useState(item?.supply ?? false)
  const photo = useLoad<{ photo?: string }>('inventory-photo', { id: item?.id }, 0, !!item?.hasphoto)
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        void a.run(async () => {
          const file = data.get('image') as File
          await api('inventory', {
            command: 'item',
            id: item?.id,
            revision: item?.revision,
            supply,
            name: data.get('name'),
            unit: item?.unit ?? data.get('unit') ?? 'pcs',
            price: supply ? 0 : minor(data.get('price')),
            threshold: Number(data.get('threshold')),
            barcode: data.get('barcode'),
            category: data.get('category'),
            description: data.get('description'),
            tracked: supply || item?.tracked || data.has('tracked'),
            photo: file.size ? await picture(file) : data.has('remove') ? '' : undefined,
          })
          await refresh()
          close()
        })
      }}
    >
      <Barcode initial={item?.barcode ?? ''} />
      <label>
        Low stock alert at
        <input type="number" min="0" name="threshold" defaultValue={item?.threshold ?? 0} />
      </label>
      <label>
        Category
        <input list="categories" name="category" maxLength={50} defaultValue={item?.category} />
      </label>
      <div className="inv-fields">
        <label>
          Item name
          <input required maxLength={80} name="name" defaultValue={item?.name} />
        </label>
        {!item && (
          <label>
            Item type
            <select
              value={supply ? 'supply' : 'retail'}
              onChange={(e) => set(e.target.value === 'supply')}
            >
              <option value="retail">Retail product</option>
              <option value="supply">Shop supply</option>
            </select>
          </label>
        )}
        {supply ? (
          !item && (
            <label>
              Unit
              <select name="unit">
                <option>pcs</option>
                <option>ml</option>
                <option>g</option>
              </select>
            </label>
          )
        ) : (
          <label>
            Selling price
            <input
              type="number"
              name="price"
              required
              min=".01"
              step=".01"
              defaultValue={item && item.price / 100}
            />
          </label>
        )}
      </div>
      {!supply && !item?.tracked && (
        <label>
          <input type="checkbox" name="tracked" defaultChecked={!item} /> Track quantities from now on
        </label>
      )}
      <label>
        Description
        <input maxLength={400} name="description" defaultValue={item?.description} />
      </label>
      {photo.data?.photo && (
        <>
          <Image unoptimized src={photo.data.photo} width={120} height={120} alt={item?.name ?? ''} />
          <label>
            <input type="checkbox" name="remove" /> Remove photo
          </label>
        </>
      )}
      <label>
        Product photo
        <input type="file" accept="image/jpeg,image/png,image/webp" name="image" />
      </label>
      {a.feedback}
      <div className="inv-head">
        <button type="button" className="link" onClick={close}>
          Cancel
        </button>
        <button className="btn small" disabled={a.busy}>
          Save item
        </button>
      </div>
    </form>
  )
}

function Adjust({ item, refresh }: { item: Product; refresh: Refresh }) {
  const [kind, setKind] = useState('receive')
  const a = useAction()
  return (
    <details>
      <summary>Receive stock or record a loss</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          void a.run(async () => {
            await api('inventory', {
              command: kind === 'receive' ? 'receive' : 'loss',
              kind,
              id: item.id,
              revision: item.revision,
              qty: Number(data.get('qty')),
              total: minor(data.get('total')),
              note: data.get('note'),
            })
            await refresh()
          })
        }}
      >
        <label>
          Movement
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="receive">Receive stock</option>
            <option value="damaged">Damaged</option>
            <option value="expired">Expired</option>
            <option value="missing">Missing</option>
          </select>
        </label>
        <div className="inv-fields">
          <label>
            Quantity ({item.unit})<input type="number" min="1" required name="qty" />
          </label>
          {kind === 'receive' && (
            <label>
              Total cost for this batch
              <input type="number" min="0" step="0.01" required name="total" />
            </label>
          )}
        </div>
        <label>
          Note
          <input name="note" required={kind !== 'receive'} maxLength={180} />
        </label>
        {a.feedback}
        <button disabled={a.busy} className="btn small">
          {kind === 'receive' ? 'Add stock' : 'Record loss'}
        </button>
      </form>
    </details>
  )
}

function SupplierEditor({
  supplier,
  refresh,
}: {
  supplier?: InventoryData['suppliers'][number]
  refresh: Refresh
}) {
  const action = useAction()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget,
          data = new FormData(form)
        void action.run(async () => {
          await api('inventory', { command: 'supplier', ...supplier, ...Object.fromEntries(data) })
          if (!supplier) form.reset()
          await refresh()
        }, 'Saved.')
      }}
    >
      <div className="inv-fields">
        <label>
          Supplier name
          <input name="name" defaultValue={supplier?.name} maxLength={80} required />
        </label>
        <label>
          Contact details
          <input name="contact" maxLength={160} defaultValue={supplier?.contact} required />
        </label>
      </div>
      <label>
        Order notes
        <input name="notes" maxLength={400} defaultValue={supplier?.notes} />
      </label>
      {action.feedback}
      <button className="btn small" disabled={action.busy}>
        {supplier ? 'Save supplier' : 'Add supplier'}
      </button>
    </form>
  )
}

function Orders({ d, refresh }: { d: InventoryData; refresh: Refresh }) {
  const a = useAction()
  const [lines, change] = useState([0])
  const [key, replace] = useState('')
  const items = d.items.filter((i) => i.tracked)
  return (
    <section className="panel">
      <h2>Purchase orders</h2>
      {!d.suppliers.length || !items.length ? (
        <p>Add a supplier and a tracked item first.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget,
              data = new FormData(form)
            const id = key || crypto.randomUUID()
            replace(id)
            void a.run(async () => {
              await api('inventory', {
                command: 'order',
                id,
                supplier: data.get('supplier'),
                lines: lines.map((k) => ({
                  id: data.get('item' + k),
                  qty: Number(data.get('qty' + k)),
                  total: minor(data.get('total' + k)),
                })),
              })
              replace('')
              form.reset()
              change([0])
              await refresh()
            })
          }}
        >
          <label>
            Supplier
            <select name="supplier">
              {d.suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {lines.map((k) => (
            <div key={k} className="inv-fields">
              <label>
                Item
                <select name={'item' + k}>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.unit})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Quantity
                <input required type="number" min="1" name={'qty' + k} />
              </label>
              <label>
                Line total
                <input required type="number" step=".01" min="0" name={'total' + k} />
              </label>
              {k > 0 && (
                <button
                  type="button"
                  className="link"
                  onClick={() => change(lines.filter((j) => j !== k))}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          <div className="inv-head">
            <button
              type="button"
              disabled={lines.length >= 40}
              className="link"
              onClick={() => change([...lines, Math.max(...lines) + 1])}
            >
              Add line
            </button>
            <button disabled={a.busy} className="btn small">
              Save order
            </button>
          </div>
          <p>
            Orders stay here. Contact your supplier separately. Receive only when the full delivery
            arrives.
          </p>
        </form>
      )}
      {a.feedback}
      {d.orders.map((o) => (
        <details key={o.id}>
          <summary>
            {o.name} · {o.id.slice(0, 8)} · {o.status} ·{' '}
            {money(
              o.lines.reduce((s, x) => s + x.total, 0),
              d.currency,
            )}
          </summary>
          <p>{new Date(o.created).toLocaleString('en-GB', { timeZone: d.zone })}</p>
          {o.lines.map((x) => (
            <p key={x.id}>
              {x.name} · {x.qty} {x.unit} · {money(x.total, d.currency)}
            </p>
          ))}
          {o.status === 'ordered' && (
            <div className="inv-row">
              {['received', 'cancelled'].map((status) => (
                <button
                  key={status}
                  className="btn secondary small"
                  disabled={a.busy}
                  onClick={() =>
                    void a.run(async () => {
                      await api('inventory', { command: 'resolve', status, id: o.id })
                      await refresh()
                    })
                  }
                >
                  {status === 'received' ? 'Receive full order' : 'Cancel order'}
                </button>
              ))}
            </div>
          )}
        </details>
      ))}
    </section>
  )
}

function History({ d }: { d: InventoryData }) {
  const [id, choose] = useState(''),
    [offset, page] = useState(0)
  const l = useLoad<Awaited<ReturnType<typeof import('@/lib/inventory').movements>>>(
    'inventory-history',
    { id: id || null, offset },
  )
  return (
    <section className="panel stack">
      <h2>Stock movements</h2>
      <label>
        Item history
        <select
          value={id}
          onChange={(e) => {
            choose(e.target.value)
            page(0)
          }}
        >
          <option value="">All items</option>
          {d.items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
      </label>
      {!l.data || l.error ? (
        <LoadState {...l} />
      ) : (
        <>
          {!l.data.rows.length && <p>No movements recorded.</p>}
          {l.data.rows.slice(0, 30).map((x) => (
            <div className="inv-row" key={x.id}>
              <div>
                <b>
                  {x.name} · {x.kind}
                </b>
                <p>
                  {new Date(x.created).toLocaleString('en-GB', { timeZone: d.zone })} · {x.actor}
                </p>
                <small>
                  {x.note} {x.source?.slice(0, 8)}
                </small>
              </div>
              <div>
                {x.delta > 0 ? '+' : ''}
                {x.delta} {x.unit} · {money(Number(x.cost), d.currency)}
                <p>
                  Balance {x.balance} {x.unit}
                </p>
              </div>
            </div>
          ))}
          <div className="inv-head">
            <button className="link" disabled={!offset} onClick={() => page(offset - 30)}>
              Newer
            </button>
            <button
              className="link"
              disabled={l.data.rows.length <= 30}
              onClick={() => page(offset + 30)}
            >
              Older
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function Usage({ d, refresh }: { d: InventoryData; refresh: Refresh }) {
  const a = useAction()
  const supplies = d.items.filter((i) => i.supply)
  return (
    <section className="panel">
      <h2>Supplies per service</h2>
      <p>
        Deduct these amounts when staff complete a cut or sell an extra service. Keep enough stock to
        finish each visit.
      </p>
      {!supplies.length ? (
        <p>Add a shop supply in Stock first.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            void a.run(async () => {
              await api('inventory', {
                command: 'recipe',
                ...Object.fromEntries(data),
                amount: Number(data.get('amount')),
              })
              await refresh()
            }, 'Usage saved.')
          }}
        >
          <div className="inv-fields">
            <label>
              Service
              <select name="service">
                {d.services.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Supply
              <select name="product">
                {supplies.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} ({x.unit})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Amount per service
              <input type="number" required min="1" name="amount" />
            </label>
          </div>
          <button className="btn small" disabled={a.busy}>
            Save usage
          </button>
        </form>
      )}
      {a.feedback}
      {d.recipes.map((x) => {
        const item = supplies.find((i) => i.id === x.product)
        return (
          <div className="inv-row" key={x.service + x.product}>
            {d.services.find((s) => s.id === x.service)?.name} · {item?.name} · {x.amount} {item?.unit}
            <button
              className="link"
              disabled={a.busy}
              onClick={() =>
                void a.run(async () => {
                  await api('inventory', { command: 'recipe', ...x, amount: 0 })
                  await refresh()
                })
              }
            >
              Remove
            </button>
          </div>
        )
      })}
    </section>
  )
}

function InventoryReport() {
  const l =
    useLoad<Awaited<ReturnType<typeof import('@/lib/inventory').stockReport>>>('inventory-report')
  const a = useAction()
  if (!l.data || l.error) return <LoadState {...l} />
  const { rows, currency } = l.data
  function download() {
    void a.run(async () => {
      const { default: write } = await import('write-excel-file/browser')
      const data = rows.map((x) => [
        x.name,
        x.category,
        x.barcode ?? '',
        x.unit,
        x.quantity,
        Number(x.worth) / 100,
        x.quantity ? Number(x.worth) / x.quantity / 100 : '',
        Number(x.purchases) / 100,
        Number(x.losses) / 100,
        Number(x.used) / 100,
        Number(x.sold),
        Number(x.revenue) / 100,
        Number(x.cogs) / 100,
        (Number(x.revenue) - Number(x.cogs)) / 100,
      ])
      await write(
        [
          ['Inventory · ' + currency + ' · All time'],
          [
            'Item',
            'Category',
            'Barcode',
            'Unit',
            'On hand',
            'Stock value',
            'Average cost',
            'Purchase cost',
            'Loss cost',
            'Consumed cost',
            'Units sold (net)',
            'Net revenue',
            'Cost of goods',
            'Gross profit',
          ],
          ...data,
        ],
        { columns: Array.from({ length: 14 }, (_, i) => ({ width: i === 0 ? 32 : 20 })) },
      ).toFile('LibreBarber-inventory.xlsx')
    })
  }
  return (
    <section className="panel stack">
      <h2>Inventory report</h2>
      <p>
        Current stock and all-time performance since tracking began. The workbook includes purchase
        costs, supplies used, losses and gross profit in {currency}.
      </p>
      <button className="btn small" disabled={a.busy || !rows.length} onClick={download}>
        Download inventory Excel
      </button>
      {a.feedback}
      {!rows.length && <p>Start tracking an item to see its report.</p>}
      {rows.map((x) => (
        <div key={x.name} className="inv-row">
          <b>{x.name}</b>
          <span>
            {x.quantity} {x.unit}
          </span>
          <span>Purchased · {money(Number(x.purchases), currency)}</span>
          <span>Gross profit · {money(Number(x.revenue) - Number(x.cogs), currency)}</span>
        </div>
      ))}
    </section>
  )
}
