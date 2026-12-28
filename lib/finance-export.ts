import type { Report } from './finance'

const identity = (text: string) => text
export function reportRows(r: Report, words = identity) {
  const rows: (string | number)[][] = []
  const line = (group: string, label: string, value: number | null, unit = r.currency) =>
    rows.push([
      words(group),
      ['Barber', 'Service', 'Tips', 'Commission est.', 'Missing rate', 'Start hour', 'By day'].includes(
        group,
      )
        ? label
        : words(label),
      value === null ? words('Incomplete') : unit === r.currency ? value / 100 : value,
      unit === r.currency ? unit : words(unit),
    ])
  line('Sales', 'Completed services', r.sales)
  line('Sales', 'Net sales', r.net)
  line('Register', 'Products', r.register.products)
  line('Tracked retail', 'Net sales', r.register.trackedRevenue)
  line('Tracked retail', 'Cost of goods sold', r.register.productCost)
  line('Tracked retail', 'Gross profit', r.register.productProfit)
  line('Register', 'Extra services', r.register.extras)
  line('Register', 'Discounts', r.register.discounts)
  line('Register', 'Refunds excluding tips', r.register.refunds)
  line('Register', 'Tips', r.register.tips)
  for (const x of r.register.barbers) line('Tips', x.name, x.amount)
  line('Sales', 'Completed visits', r.count, 'cuts')
  line('Sales', 'Deposits applied', r.deposits)
  line('Balances', 'Unpaid', r.outstanding)
  line('Balances', 'Unrecorded', r.unrecorded)
  line('Goals', 'Sales target', r.target.total)
  line('Goals', 'Days with targets', r.target.count, 'days')
  for (const d of r.days) line('By day', d.day, d.sales)
  for (const [group, list] of [
    ['Barber', r.barbers],
    ['Service', r.services],
    ['Start hour', r.hours],
  ] as const) {
    for (const v of list) {
      line(group, v.label, v.sales)
      line(group, v.label, v.count, 'cuts')
    }
  }
  for (const v of r.commissions) {
    line('Commission est.', v.label, v.due)
    line('Missing rate', v.label, v.missing, 'cuts')
  }
  for (const x of r.expenses) line('Expenses', x.category, x.total)
  line('Expenses', 'Total', r.spend)
  for (const x of r.losses) {
    line('Missed', x.state, x.count, 'visits')
    line('Excluded sales', x.state, x.value)
  }
  line('Customers', 'Linked', r.retention.linked, 'accounts')
  line('Customers', 'Returning', r.retention.returning, 'accounts')
  line('Customers', 'Guest visits', r.retention.guests, 'visits')
  line('GCash', 'Deposits verified', r.gcash.verified)
  line('GCash', 'Refunds recorded', r.gcash.refunded)
  line('GCash', 'At counter', r.gcash.counter)
  for (const [name, v] of [
    ['Cash', r.drawer],
    ['GCash', r.gcash],
  ] as const) {
    line(name, 'Expected', v.expected)
    line(name, 'Counted', v.actual)
    line(name, 'Difference', v.difference)
  }
  return rows
}

export async function downloadReport(r: Report, format: 'xlsx' | 'pdf', words = identity) {
  const rows = reportRows(r, words)
  const name = 'LibreBarber-' + r.start + '_' + r.end + '.' + format
  const title = r.start + ' ' + words('to') + ' ' + r.end + ' · ' + r.zone
  const headings = ['Group', 'Item', 'Value', 'Unit'].map(words)
  if (format === 'xlsx') {
    const { default: write } = await import('write-excel-file/browser')
    await write([[title], headings.map((value) => ({ value, fontWeight: 'bold' as const })), ...rows], {
      columns: [22, 45, 22, 16].map((width) => ({ width })),
    }).toFile(name)
    return
  }
  // Browser fonts preserve shop names and accents without shipping a font bundle.
  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const canvas = document.createElement('canvas')
  canvas.width = 1240
  canvas.height = 1754
  const ctx = canvas.getContext('2d')!
  for (let offset = 0; offset < rows.length; offset += 32) {
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 1240, 1754)
    ctx.fillStyle = '#142342'
    ctx.font = 'bold 44px sans-serif'
    ctx.fillText('LibreBarber  /  ' + words('Owner report'), 60, 90)
    ctx.font = '26px sans-serif'
    ctx.fillText(title, 60, 144)
    ctx.fillText(String(1 + offset / 32), 1120, 144)
    ;[headings, ...rows.slice(offset, offset + 32)].forEach((row, i) => {
      ctx.fillStyle = i === 0 ? '#2044d9' : i % 2 ? '#f1f4fc' : 'white'
      ctx.fillRect(50, 190 + i * 45, 1140, 45)
      ctx.fillStyle = i ? '#142342' : 'white'
      ctx.font = '23px sans-serif'
      row.forEach((cell, j) =>
        ctx.fillText(
          typeof cell === 'number' && row[3] === r.currency ? cell.toFixed(2) : String(cell),
          [65, 320, 820, 1040][j],
          221 + i * 45,
          [245, 480, 205, 140][j],
        ),
      )
    })
    const page = doc.addPage([595, 842])
    page.drawImage(await doc.embedPng(canvas.toDataURL()), { width: 595, height: 842 })
  }
  const href = URL.createObjectURL(
    new Blob([Uint8Array.from(await doc.save())], { type: 'application/pdf' }),
  )
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 30000)
}
