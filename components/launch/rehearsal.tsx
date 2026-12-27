import { useWords } from '@/components/words'
import { useState } from 'react'
import { ticket } from '@/lib/ticket'
import { money, type Service } from '@/lib/model'

// Deliberately has no network or persistent storage. Use the same cent math as checkout.
export function Rehearsal({ services }: { services: Service[] }) {
  const words = useWords()

  const [stage, advance] = useState(0)
  const [service, choose] = useState(services[0]?.id)
  const [product, add] = useState(true)
  const [wallet, pay] = useState(false)
  const [count, setCount] = useState('')
  const [closed, close] = useState(false)
  const selected = services.find((s) => s.id === service)
  if (!selected) return null
  const items = [{ kind: 'service' as const, id: service, name: selected.name, price: selected.price }]
  const lines = product
    ? [...items, { kind: 'product' as const, id: 'sample', name: 'Sample clay', price: 10000 }]
    : items
  const bill = ticket(lines, 0, { gcash: wallet ? ticket(lines, 0).due : 0 })
  const difference = Math.round(Number(count) * 100) - bill.cash
  const tasks = [
    'Open drawer',
    'Book sample guest',
    'Check in guest',
    'Start haircut',
    'Complete haircut',
    'Record practice payment',
  ]
  function restart() {
    advance(0)
    add(true)
    pay(false)
    setCount('')
    close(false)
  }
  return (
    <details className="panel">
      <summary>{words('Practice a full shift')}</summary>
      <div className="stack mt-4">
        <p>
          {words(
            'Practice only. Start with an empty drawer and three jars of clay. Leaving this step discards the exercise.',
          )}
        </p>
        <progress aria-label="Practice shift" max={7} value={closed ? 7 : stage} />
        <strong aria-live="polite">
          {
            [
              'Opening',
              'Choose a service',
              'Booked',
              'Waiting',
              'In service',
              'Ready for checkout',
              'Count your drawer',
              'Shift closed',
            ][closed ? 7 : stage]
          }
        </strong>
        {stage === 1 ? (
          <label>
            {words('Sample haircut')}
            <select value={service} onChange={(e) => choose(e.target.value)}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          stage > 1 && (
            <span>
              {selected.name} · {money(selected.price)}
            </span>
          )
        )}
        {stage === 5 && (
          <>
            <label className="check">
              <input type="checkbox" checked={product} onChange={(e) => add(e.target.checked)} />{' '}
              {words('Sell one clay ·')} {money(10000)}
            </label>
            <label className="check">
              <input type="checkbox" checked={wallet} onChange={(e) => pay(e.target.checked)} />{' '}
              {words('Simulate verified digital payment instead of cash')}
            </label>
            <b>
              {words('Due')} {money(bill.due)}
            </b>
          </>
        )}
        {stage < 6 ? (
          <button type="button" className="btn secondary" onClick={() => advance(stage + 1)}>
            {tasks[stage]}
          </button>
        ) : (
          <>
            <p>
              {words('One visit · Cash')} {money(bill.cash)} · Digital {money(bill.gcash)} ·{' '}
              {product ? 2 : 3} {words('jars left')}
            </p>
            {closed ? (
              <strong role="status">
                {difference === 0 ? 'Drawer balanced' : 'Difference ' + money(difference)}
              </strong>
            ) : (
              <>
                <label>
                  {words('Practice cash count')}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={count}
                    onChange={(e) => setCount(e.target.value)}
                  />
                </label>
                <button
                  className="btn"
                  disabled={!count || Number(count) < 0 || !Number.isSafeInteger(difference)}
                  onClick={() => close(true)}
                >
                  {words('Close practice shift')}
                </button>
              </>
            )}
          </>
        )}
        {stage > 0 && (
          <button className="link" onClick={restart}>
            {words('Restart exercise')}
          </button>
        )}
      </div>
    </details>
  )
}
