'use client'
import { useWords } from '@/components/words'
import { Empty } from './empty'
import { Barcode } from './barcode'
import { recoverDraft } from '@/lib/counter-draft'
import { useState, useEffect } from 'react'
import type { Register } from '@/lib/pos'
import { api, ApiError, useAction } from './ui'
import { ticket, type Line, type Sale } from '@/lib/ticket'
import { receiptText } from '@/lib/ticket'
import { money } from '@/lib/model'
import { useLoad, LoadState } from './ui'
type Pending = {
  command: 'pay'
  day: string
  drawer?: string
  input: {
    id: string
    due: number
    currency: string
    booking?: string
    extras: Pick<Line, 'kind' | 'price' | 'id'>[]
  } & Record<string, unknown>
}
function readPending(key: string): Pending | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null')
    if (value?.command === 'pay' && typeof value.input?.id === 'string') return value
  } catch {
    /* storage unavailable */
  }
}
export default function Pos({ today, uid }: { today: string; uid: string }) {
  const words = useWords()

  const storage = 'register:pending:' + uid
  const [pending, hold] = useState(() => readPending(storage))
  const [checked, check] = useState(false)
  const [receipt, showReceipt] = useState<Sale>()
  const recovery = useAction()
  function store(value?: Pending) {
    try {
      if (value) sessionStorage.setItem(storage, JSON.stringify(value))
      else sessionStorage.removeItem(storage)
    } catch {
      /* in-memory recovery still works */
    }
  }
  async function submit(payment: Pending) {
    store(payment)
    try {
      const { sale } = await api<Register>('pos', payment)
      if (!sale) throw new Error('No receipt returned.')
      store()
      return sale
    } catch (error) {
      if (error instanceof ApiError && [400, 403, 409, 422].includes(error.status)) {
        store()
      } else hold(payment)
      throw error
    }
  }
  const [params] = useState(
    () => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search),
  )
  const requested = params.get('day') || ''
  const initial = params.get('visit') || ''
  const [day, setDay] = useState(/^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : today)
  const [history, browse] = useState(false)
  const [search, query] = useState('')
  const [page, turn] = useState(0)
  const l = useLoad<Register>('pos', { day, history, search, page })
  function resume(sale?: Sale) {
    store()
    hold(undefined)
    check(false)
    showReceipt(sale)
    void l.refresh()
  }
  if (pending)
    return (
      <section className="panel stack">
        <h2>{words('Payment interrupted')}</h2>
        <p>
          {money(pending.input.due, pending.input.currency)}{' '}
          {words('· Do not collect payment again. Check for a receipt first.')}
        </p>
        <button
          className="btn"
          disabled={recovery.busy}
          onClick={() =>
            void recovery.run(async () => {
              check(false)
              const { sale } = await api<Register>('pos', { command: 'lookup', id: pending.input.id })
              if (sale) resume(sale)
              else check(true)
            })
          }
        >
          {words('Check payment')}
        </button>
        {checked && (
          <>
            <p role="status">
              {words(
                'No receipt found. If you already collected the money, retry saving the same payment.',
              )}
            </p>
            <button
              className="btn secondary"
              disabled={recovery.busy}
              onClick={() =>
                void recovery.run(async () => {
                  check(false)
                  resume(await submit(pending))
                })
              }
            >
              {words('Retry saving payment')}
            </button>
            <button className="link" disabled={recovery.busy} onClick={() => resume()}>
              {words('Discard unsaved payment')}
            </button>
          </>
        )}
        {recovery.feedback}
      </section>
    )
  if (receipt)
    return (
      <section className="panel stack">
        <Receipt sale={receipt} />
        <button className="btn" onClick={() => showReceipt(undefined)}>
          {words('Return to checkout')}
        </button>
      </section>
    )
  return (
    <div className="register">
      <header className="pos-row">
        <div>
          <div className="eyebrow">{words('Front desk')}</div>
          <h1>{words('Checkout')}</h1>
        </div>
        <button className="btn secondary small" onClick={() => browse(!history)}>
          {history ? 'New sale' : 'Transaction history'}
        </button>
        {!history && (
          <label>
            {words('Visit date')}
            <input type="date" value={day} onChange={(e) => setDay(e.target.value || today)} />
          </label>
        )}
        <button className="btn secondary small" onClick={() => void l.refresh()}>
          {words('Refresh list')}
        </button>
      </header>
      {l.data && !l.error && <Drawer d={l.data} refresh={l.refresh} />}
      {history && (
        <form
          className="pos-row"
          onSubmit={(e) => {
            e.preventDefault()
            query(String(new FormData(e.currentTarget).get('q')).trim())
            turn(0)
          }}
        >
          <label>
            {words('Receipt ID or booking code')}
            <input defaultValue={search} name="q" maxLength={100} />
          </label>
          <button className="btn small">{words('Search')}</button>
        </form>
      )}
      {l.data && !l.error && l.data.day === day ? (
        history ? (
          <History key={search + page} d={l.data} page={page} turn={turn} refresh={l.refresh} />
        ) : l.data.drawer ? (
          <Counter
            draftKey={storage + ':' + day + ':' + l.data.drawer}
            submit={submit}
            initial={day === requested ? initial : ''}
            key={day + l.data.drawer}
            d={l.data}
            refresh={l.refresh}
          />
        ) : (
          <p>{words('Open your shift to take payments. You can still look up receipts.')}</p>
        )
      ) : (
        <LoadState {...l} />
      )}
    </div>
  )
}
function minor(value: string) {
  return Math.round(Number(value) * 100)
}
function Amount({
  label,
  value,
  set,
  placeholder,
}: {
  label: string
  value: string
  set: (s: string) => void
  placeholder?: string
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        value={value}
        placeholder={placeholder ?? '0.00'}
        min="0"
        max="10000000"
        step="0.01"
        onChange={(e) => set(e.target.value)}
      />
    </label>
  )
}
function Counter({
  draftKey,
  submit,
  initial,
  d,
  refresh,
}: {
  draftKey: string
  submit: (payment: Pending) => Promise<Sale>
  initial: string
  d: Register
  refresh: () => Promise<void>
}) {
  const words = useWords()

  const [id, pick] = useState(initial)
  const visit = d.visits.find((v) => v.id === id)
  const [sale, show] = useState<Sale>()
  const action = useAction()
  const [key, rotate] = useState<string>(() => crypto.randomUUID())
  const [extras, setExtras] = useState<Line[]>([])
  const items: Line[] = visit
    ? [{ kind: 'service', id: visit.id, name: visit.title, price: visit.price }]
    : []
  items.push(...extras)
  const [received, setReceived] = useState('')
  const [wallet, setWallet] = useState('')
  const [verified, verify] = useState(false)
  const [discount, reprice] = useState('')
  const [percent, toggle] = useState(false)
  const [perk, redeem] = useState('')
  const reward = visit?.offers.find((x) => x.key === perk)
  const [tip, setTip] = useState('')
  const options = {
    tip: minor(tip),
    discount: minor(discount),
    percent,
    gcash: minor(wallet),
    verified,
    received: received === '' ? undefined : minor(received),
  }
  const bill = ticket(
    items,
    visit?.credit ?? 0,
    reward ? { ...options, discount: reward.amount } : options,
  )
  function reset(value = '') {
    pick(value)
    redeem('')
    setTip('')
    reprice('')
    toggle(false)
    setWallet('')
    verify(false)
    setReceived('')
    setExtras([])
    rotate(crypto.randomUUID())
    show(undefined)
  }
  const [offline, markOffline] = useState(() => !navigator.onLine)
  const [saved, markSaved] = useState(() => {
    try {
      return !!sessionStorage.getItem(draftKey)
    } catch {
      return false
    }
  })
  const [missing, warn] = useState(false)
  function clearDraft() {
    try {
      sessionStorage.removeItem(draftKey)
    } catch {
      /* storage blocked */
    }
    markSaved(false)
  }
  useEffect(() => {
    const lost = () => markOffline(true)
    const online = () => markOffline(false)
    window.addEventListener('offline', lost)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('offline', lost)
      window.removeEventListener('online', online)
    }
  }, [])
  useEffect(() => {
    if (saved || action.busy || !id) return
    try {
      if (!visit && !extras.length) {
        sessionStorage.removeItem(draftKey)
        return
      }
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          id,
          expires: Date.now() + 30 * 60000,
          price: visit?.price ?? 0,
          credit: visit?.credit ?? 0,
          currency: d.currency,
          extras: extras.map(({ kind, id, price }) => ({ kind, id, price })),
        }),
      )
    } catch {
      warn(true)
    }
  }, [draftKey, d.currency, id, extras, visit, saved, action.busy])
  function restore() {
    try {
      const draft = recoverDraft(sessionStorage.getItem(draftKey) || 'null', d)
      if (draft) {
        reset(draft.id)
        setExtras(draft.lines)
        markSaved(false)
        action.say(words('Items restored. Review the total and enter payment details again.'))
        return
      }
    } catch {
      /* expired or inaccessible */
    }
    action.fail(words('Ticket changed or expired. Check the current visit, prices and stock.'))
  }
  function pay() {
    if (!navigator.onLine || saved) return
    clearDraft()
    void action.run(async () => {
      const result = await submit({
        day: d.day,
        command: 'pay',
        drawer: d.drawer,
        input: {
          perk,
          ...options,
          extras: extras.map(({ kind, id, price }) => ({ kind, id, price })),
          id: key,
          booking: visit?.id,
          due: bill.due,
          currency: d.currency,
        },
      })
      reset()
      show(result)
      await refresh()
    })
  }
  const cash = (n: number) => money(n, d.currency)
  return (
    <div className="pos-grid">
      <section className="panel stack">
        <h2>{words('Start a sale')}</h2>
        {offline && (
          <p className="alert" role="status">
            {words('Offline. Keep editing items. Reconnect before collecting payment.')}
          </p>
        )}
        {missing && (
          <p role="status">{words('Keep this tab open. The browser could not save your draft.')}</p>
        )}
        {saved && (
          <section className="info stack smallgap">
            <strong>{words('Unfinished ticket in this tab')}</strong>
            <small>
              {words('Restore items against current stock and prices. No payment will be submitted.')}
            </small>
            <button disabled={offline} className="link" onClick={restore}>
              {words('Review saved ticket')}
            </button>
            <button className="link" onClick={clearDraft}>
              {words('Discard saved ticket')}
            </button>
          </section>
        )}
        {id && id !== 'retail' && !visit && (
          <p role="status">
            {words(
              'This visit is no longer waiting for checkout. Check transaction history before taking payment.',
            )}
          </p>
        )}
        <label>
          Booking
          <select
            disabled={action.busy}
            value={id === 'retail' ? id : (visit?.id ?? '')}
            onChange={(e) => {
              if (!saved) clearDraft()
              reset(e.target.value)
            }}
          >
            <option value="">{words('Choose a visit')}</option>
            <option value="retail">{words('Product sale only')}</option>
            {d.visits.map((v) => (
              <option key={v.id} value={v.id}>
                {v.code} · {v.assigned} · {v.title}
              </option>
            ))}
          </select>
        </label>
        {!id && !d.visits.length && (
          <Empty title="No visits waiting">
            <p>{words('Mark a cut completed on the calendar first.')}</p>
            <a className="link" href="/staff/calendar">
              {words('Open calendar')}
            </a>
          </Empty>
        )}
        {(visit || id === 'retail') && (
          <>
            <h2>{words('Add items')}</h2>
            {d.catalog.some((x) => x.barcode) && (
              <Barcode
                lookup={(code) => {
                  const item = d.catalog.find((x) => x.kind === 'product' && x.barcode === code)
                  if (!item) return 'No product matches this code.'
                  if (action.busy || extras.length >= 40) return 'Cannot add another item.'
                  if (
                    item.available != null &&
                    extras.filter((x) => x.id === item.id).length >= item.available
                  )
                    return 'No more units available.'
                  setExtras([...extras, item])
                  return 'Added ' + item.name
                }}
              />
            )}
            {id === 'retail' && !d.catalog.some((x) => x.kind === 'product') && (
              <p>
                {d.owner
                  ? 'Open Manage products to add your first item.'
                  : 'Ask the owner to add products.'}
              </p>
            )}
            {d.catalog
              .filter((x) => visit || x.kind === 'product')
              .map((item) => (
                <button
                  key={item.kind + item.id}
                  disabled={
                    action.busy ||
                    extras.length >= 40 ||
                    (item.available != null &&
                      extras.filter((x) => x.id === item.id && x.kind === item.kind).length >=
                        item.available)
                  }
                  className="btn secondary small"
                  onClick={() => setExtras([...extras, item])}
                >
                  + {item.name} · {cash(item.price)}
                  {item.available != null && ' · ' + item.available + ' in stock'}
                </button>
              ))}
          </>
        )}
        {d.owner && <Products d={d} refresh={refresh} />}
      </section>
      <section className="panel stack">
        <h2>{words('Current ticket')}</h2>
        {!items.length && !sale && (
          <p>{words('Choose a completed visit or select Product sale only and add an item.')}</p>
        )}
        {action.feedback}
        {sale && <Receipt sale={sale} />}{' '}
        {items.map((item, i) => (
          <div key={i} className="ticket-line">
            {item.name}
            <b>{cash(item.price)}</b>
            {(i > 0 || !visit) && (
              <button
                className="link"
                disabled={action.busy}
                onClick={() => setExtras(extras.filter((_, index) => index !== i - (visit ? 1 : 0)))}
              >
                {words('Remove')}
              </button>
            )}
          </div>
        ))}
        {(visit || id === 'retail') && items.length > 0 && (
          <>
            <div className="ticket-line">
              {words('Verified deposit')}
              <b>−{cash(bill.credit)}</b>
            </div>
            {!!visit?.offers.length && (
              <label>
                {words('Customer reward')}
                <select
                  value={perk}
                  onChange={(e) => {
                    redeem(e.target.value)
                    reprice('')
                    toggle(false)
                  }}
                >
                  <option value="">{words('Keep rewards')}</option>
                  {visit.offers.map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.label} · −{cash(x.amount)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {d.owner && !perk && (
              <details>
                <summary>
                  {words('Discount ·')} {cash(bill.discount)}
                </summary>
                <label>
                  {words('Discount type')}
                  <select
                    value={percent ? 'percent' : 'fixed'}
                    onChange={(e) => {
                      reprice('')
                      toggle(e.target.value === 'percent')
                    }}
                  >
                    <option value="fixed">{words('Fixed amount')}</option>
                    <option value="percent">{words('Percentage')}</option>
                  </select>
                </label>
                <Amount label={percent ? 'Percent off' : 'Amount off'} value={discount} set={reprice} />
              </details>
            )}
            {bill.due < bill.tip && (
              <p role="alert">{words('Reduce the discount to keep the verified deposit covered.')}</p>
            )}
            {visit && <Amount label={'Tip for ' + visit.assigned} value={tip} set={setTip} />}
            <div className="pos-row total">
              {words('Due')} <span>{cash(bill.due)}</span>
            </div>
            {d.currency === 'PHP' && (
              <>
                <Amount
                  label="GCash received"
                  value={wallet}
                  set={(s) => {
                    setWallet(s)
                    verify(false)
                  }}
                />
                {bill.gcash > 0 && (
                  <>
                    <label>
                      <span>
                        <input
                          type="checkbox"
                          checked={verified}
                          onChange={(e) => verify(e.target.checked)}
                        />{' '}
                        {words('I verified this payment in the wallet')}
                      </span>
                    </label>
                    <p>
                      {bill.cash < 0
                        ? 'GCash exceeds the amount due.'
                        : 'Cash remaining · ' + cash(bill.cash)}
                    </p>
                  </>
                )}
              </>
            )}
            <Amount
              label="Cash received"
              value={received}
              set={setReceived}
              placeholder={'Exact · ' + cash(bill.cash)}
            />
            <div className="pos-row">
              {bill.change < 0 ? 'Still due' : 'Change'}
              <strong>{cash(Math.abs(bill.change))}</strong>
            </div>
            <button
              className="btn"
              disabled={
                action.busy ||
                offline ||
                saved ||
                bill.due < bill.tip ||
                bill.cash < 0 ||
                (bill.gcash > 0 && !verified) ||
                bill.change < 0
              }
              onClick={pay}
            >
              {words('Complete payment')}
            </button>
          </>
        )}
      </section>
    </div>
  )
}

function Products({ d, refresh }: { d: Register; refresh: () => Promise<void> }) {
  const words = useWords()

  const a = useAction()
  return (
    <details>
      <summary>{words('Manage products')}</summary>
      <p>
        {words('Add untracked products here. Open')}{' '}
        <a href="/staff/inventory" className="link">
          {words('Inventory')}
        </a>{' '}
        {words('for stock counts and barcodes.')}
      </p>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const form = e.currentTarget,
            data = new FormData(form)
          void a.run(async () => {
            await api('pos', {
              command: 'product',
              name: data.get('name'),
              price: Math.round(Number(data.get('price')) * 100),
            })
            form.reset()
            await refresh()
          })
        }}
      >
        <label>
          {words('Product name')}
          <input name="name" required maxLength={80} />
        </label>
        <label>
          {words('Unit price')}
          <input name="price" required type="number" step="0.01" min="0.01" />
        </label>
        <button className="btn small" disabled={a.busy}>
          {words('Add product')}
        </button>
      </form>
      {a.feedback}
      {d.catalog
        .filter((x) => x.kind === 'product' && x.available == null)
        .map((item) => (
          <div className="ticket-line" key={item.id}>
            {item.name} · {money(item.price, d.currency)}
            <button
              disabled={a.busy}
              className="link"
              onClick={() =>
                void a.run(async () => {
                  await api('pos', { command: 'retire', id: item.id })
                  await refresh()
                })
              }
            >
              {words('Retire')}
            </button>
          </div>
        ))}
    </details>
  )
}

function Receipt({ sale }: { sale: Sale }) {
  const words = useWords()

  const text = receiptText(sale)
  const [width, setWidth] = useState('standard')
  return (
    <article className="stack">
      <h3 role="status">
        {sale.correction === 'refund'
          ? 'Counter payment refunded'
          : sale.correction === 'void'
            ? 'Voided'
            : 'Payment recorded'}
      </h3>
      <pre className="sale-slip" data-paper={width}>
        {text}
      </pre>
      <a
        className="link"
        download={'receipt-' + sale.id + '.txt'}
        href={'data:text/plain;charset=utf-8,' + encodeURIComponent(text)}
      >
        {words('Download receipt')}
      </a>
      <label>
        {words('Paper size')}
        <select value={width} onChange={(e) => setWidth(e.target.value)}>
          <option value="standard">{words('Standard')}</option>
          <option value="80">{words('80 mm roll')}</option>
          <option value="58">{words('58 mm roll')}</option>
        </select>
      </label>
      <button className="btn secondary small" onClick={() => window.print()}>
        {words('Print receipt')}
      </button>
    </article>
  )
}

function History({
  d,
  page,
  turn,
  refresh,
}: {
  d: Register
  page: number
  turn: (n: number) => void
  refresh: () => Promise<void>
}) {
  const words = useWords()

  const [id, pick] = useState('')
  const selected = d.history.find((s) => s.id === id)
  return (
    <div className="pos-grid">
      <section className="panel stack">
        <h2>{d.owner ? 'All transactions' : 'My transactions'}</h2>
        {!d.history.length && <p>{words('No matching transactions.')}</p>}
        {d.history.slice(0, 20).map((s) => (
          <button
            className="ticket-line"
            key={s.id}
            aria-pressed={id === s.id}
            onClick={() => pick(s.id)}
          >
            <span>
              {s.correction && s.correction.toUpperCase() + ' · '}
              {s.receipt.code || s.id.slice(0, 8)} ·{' '}
              {new Date(s.created).toLocaleString('en-GB', { timeZone: s.receipt.zone })}
            </span>
            <b>{money(s.receipt.due, s.receipt.currency)}</b>
          </button>
        ))}
        <div className="pos-row">
          <button className="link" disabled={!page} onClick={() => turn(page - 1)}>
            {words('Previous')}
          </button>
          {words('Page')} {page + 1}
          <button className="link" disabled={d.history.length <= 20} onClick={() => turn(page + 1)}>
            {words('Next')}
          </button>
        </div>
        <button className="link" onClick={() => void refresh()}>
          {words('Reload transactions')}
        </button>
      </section>
      <section className="panel stack">
        {selected ? (
          <>
            <Receipt sale={selected} />
            {selected.correction ? (
              <p>
                {words('Reason ·')} {selected.reason}
              </p>
            ) : (
              d.owner &&
              d.drawer && (
                <Correction drawer={d.drawer} key={selected.id} sale={selected} refresh={refresh} />
              )
            )}
          </>
        ) : (
          <p>{words('Select a payment to view or reprint its receipt.')}</p>
        )}
      </section>
    </div>
  )
}

function Correction({
  drawer,
  sale,
  refresh,
}: {
  drawer: string
  sale: Sale
  refresh: () => Promise<void>
}) {
  const words = useWords()

  const a = useAction()
  const [kind, choose] = useState('')
  return (
    <details>
      <summary>{words('Correct payment')}</summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const restock = new FormData(e.currentTarget).has('restock')
          const reason = new FormData(e.currentTarget).get('reason')
          void a.run(async () => {
            await api('pos', {
              command: 'correct',
              restock,
              drawer,
              id: sale.id,
              kind,
              reason,
              confirm: true,
            })
            await refresh()
          })
        }}
      >
        <label>
          {words('Action')}
          <select required value={kind} onChange={(e) => choose(e.target.value)}>
            <option value="">{words('Select correction')}</option>
            <option value="void">{words('Void entry made by mistake')}</option>
            {sale.receipt.due > 0 && (
              <option value="refund">{words('Record full counter refund')}</option>
            )}
          </select>
        </label>
        {kind && (
          <>
            <p>
              {kind === 'void'
                ? 'This reopens a linked booking for checkout.'
                : 'Return the counter payment and tip using the original methods first.'}{' '}
              {words('No money moves automatically. The verified deposit stays separate.')}
            </p>
            <label>
              {words('Reason')}
              <input required name="reason" maxLength={200} />
            </label>
            {kind === 'refund' && sale.receipt.items.some((x) => x.available != null) && (
              <label>
                <span>
                  <input type="checkbox" name="restock" />{' '}
                  {words('All tracked products returned in sellable condition')}
                </span>
              </label>
            )}
            <label key={kind}>
              <span>
                <input type="checkbox" required />{' '}
                {kind === 'refund' ? 'I returned the money.' : 'No money was collected.'}
              </span>
            </label>
            <button className="btn" disabled={a.busy}>
              {words('Confirm')} {kind}
            </button>
          </>
        )}
        {a.feedback}
      </form>
    </details>
  )
}

function Drawer({ d, refresh }: { d: Register; refresh: () => Promise<void> }) {
  const words = useWords()

  const a = useAction(),
    cash = (n: number) => money(n, d.currency)
  function form(id?: string) {
    return (
      <form
        className="pos-row"
        onSubmit={(e) => {
          e.preventDefault()
          const amount = minor(String(new FormData(e.currentTarget).get('amount')))
          void a.run(async () => {
            await api('pos', { command: id ? 'close' : 'open', amount, drawer: id })
            await refresh()
          })
        }}
      >
        <label>
          {id ? 'Cash counted including float' : 'Opening cash'}
          <input
            required
            name="amount"
            type="number"
            min="0"
            max="10000000"
            step="0.01"
            placeholder="0.00"
          />
        </label>
        <button disabled={a.busy} className="btn small">
          {id ? 'Close shift' : 'Open shift'}
        </button>
      </form>
    )
  }
  return (
    <section className="panel stack">
      {!d.drawer && form()}
      {a.feedback}
      <details>
        <summary>{d.drawer ? 'Shift open · Close or review' : 'Review shifts'}</summary>
        <p>
          {words('Open drawers and shifts closed on')} {d.day}
          {words('. Counts include opening cash.')}
        </p>
        {d.shifts.map((s) => (
          <div key={s.id} className="stack">
            <b>
              {s.name} {words('· Opening')} {cash(s.opening)}
            </b>
            {s.closed ? (
              <p>
                {words('Expected')} {cash(Number(s.expected))} {words('· Counted')}{' '}
                {cash(Number(s.counted))} {words('· Difference')}{' '}
                {cash(Number(s.counted) - Number(s.expected))}
              </p>
            ) : (
              form(s.id)
            )}
          </div>
        ))}
      </details>
    </section>
  )
}
