// (v1.0.2109) รถเทิร์นที่ประเมินแล้วของลูกค้า → ใส่มูลค่าเทิร์นอินในใบเสนอราคาให้เอง (สุทธิหลังหักหนี้ค้าง)
// หาจาก customerId ก่อน แล้วค่อยชื่อ (ไม่สนช่องว่าง/คำนำหน้า) · ข้ามที่ลูกค้าปฏิเสธ/ขายต่อแล้ว/ยังไม่มีราคาเสนอ
import { personKey } from './personKey.js'
const norm = personKey
export function tradeInForCustomer(rows = [], { customerId = '', name = '' } = {}) {
  const ok = (rows || []).filter(t => t && !t.deleted && Number(t.offerPrice) > 0 && !['declined', 'sold'].includes(t.status))
  const nm = norm(name)
  const hits = ok.filter(t => (customerId && t.customerId === customerId) || (!t.customerId && nm.length >= 2 && norm(t.customer) === nm))
  if (!hits.length) return null
  const t = hits.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
  const offer = Math.round(Number(t.offerPrice) || 0), loan = Math.round(Number(t.outstandingLoan) || 0)
  return { id: t.id, offer, loan, net: Math.max(offer - loan, 0), car: String(t.oldCar || '').replace(/^—$/, '').trim(), status: t.status }
}

// (v1.0.2113) บรรทัดรถเทิร์นในสรุปลูกค้า (LINE "หา วิภา" / LAMI "วิภาถึงไหนแล้ว")
const TI_ST = { appraisal: 'รอประเมิน', offered: 'เสนอราคาแล้ว', accepted: 'ลูกค้าตกลง', received: 'รับรถแล้ว' }
export function tradeInLine(rows = [], c = {}) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ')
  const nm = v => String(v || '').replace(/\s+/g, '')
  const t = (rows || []).filter(r => r && !r.deleted && !['declined', 'sold'].includes(r.status) && ((c.id && r.customerId === c.id) || (!r.customerId && name && nm(r.customer) === nm(name))))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
  if (!t) return ''
  const car = String(t.oldCar || '').replace(/^—$/, '').trim()
  const offer = Number(t.offerPrice) || 0, loan = Number(t.outstandingLoan) || 0
  const baht = v => '฿' + Math.round(v).toLocaleString('en-US')
  return `🔄 รถเทิร์น${car ? ' ' + car : ''} · ${TI_ST[t.status] || t.status || ''}${offer ? ` · เสนอ ${baht(offer)}${loan ? ` (สุทธิ ${baht(Math.max(offer - loan, 0))})` : ''}` : ''}`
}

// (v1.0.2114) รถเทิร์นที่ยังไม่ได้เสนอราคา (รอประเมิน) เกิน N วัน — 09:00 + งานของฉันวันนี้ · นานสุดก่อน
export function tradeInsWaiting(rows = [], today = '', minDays = 2) {
  const n0 = Date.parse(String(today).slice(0, 10))
  return (rows || []).filter(t => t && !t.deleted && t.status === 'appraisal' && !(Number(t.offerPrice) > 0))
    .map(t => { const d = Date.parse(String(t.date || '').slice(0, 10)); return { t, days: Number.isFinite(d) && Number.isFinite(n0) ? Math.round((n0 - d) / 86400000) : null } })
    .filter(x => x.days != null && x.days >= minDays).sort((a, b) => b.days - a.days)
}
// (v1.0.2873) ใบแจ้งยอดปิดบัญชีรถเก่าใกล้หมดอายุ (เหลือ ≤3 วัน หรือหมดไปแล้วไม่เกิน 14 วัน) และยังไม่รับรถ → ขอยอดใหม่จากไฟแนนซ์เดิม
export function payoffExpiring(rows = [], today = '', ahead = 3) {
  const n0 = Date.parse(String(today).slice(0, 10))
  return (rows || []).filter(t => t && !t.deleted && (['appraisal', 'offered', 'accepted'].includes(t.status) || (t.status === 'received' && t.receivedDate && !t.payoffPaidDate)) && Number(t.outstandingLoan) > 0 && /^\d{4}-\d{2}-\d{2}/.test(String(t.payoffUntil || '')))
    .map(t => ({ t, left: Math.round((Date.parse(String(t.payoffUntil).slice(0, 10)) - n0) / 86400000) }))
    .filter(x => x.left <= ahead && x.left >= -14).sort((a, b) => a.left - b.left)
}
export const payoffLeftText = left => left < 0 ? 'หมดอายุแล้ว' : left === 0 ? 'หมดวันนี้' : `เหลือ ${left} วัน`

export function tradeInMorningLines(rows = [], today = '', max = 6) {
  const pay = payoffExpiring(rows, today)
  const payLines = pay.length ? [`🏦 ยอดปิดบัญชีรถเก่าใกล้หมดอายุ ${pay.length} ราย — ขอยอดใหม่จากไฟแนนซ์เดิม`, ...pay.slice(0, max).map(({ t, left }) => `  • ${String(t.customer || 'ลูกค้า').trim()} · ${Math.round(Number(t.outstandingLoan)).toLocaleString('en-US')} บาท · ${payoffLeftText(left)}`), ...(pay.length > max ? [`  …อีก ${pay.length - max} ราย`] : [])] : []
  const list = tradeInsWaiting(rows, today)
  if (!list.length) return payLines
  const first = n => String(n || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  const car = t => String(t.oldCar || '').replace(/^—$/, '').trim()
  return [`🔄 รถเทิร์นยังไม่ได้ให้ราคา ${list.length} ราย — ขอรูปรถ/ประเมินให้ลูกค้า`, ...list.slice(0, max).map(({ t, days }) => `  • ${first(t.customer)}${car(t) ? ` (${car(t)})` : ''} · ${days} วัน`),
    ...(list.length > max ? [`  …อีก ${list.length - max} ราย`] : []), `  💡 ได้ราคาแล้วพิมพ์: "รถเทิร์น${first(list[0].t.customer)} 3 แสน"`, ...payLines]
}

// (v1.0.2129) ป้ายรถเทิร์นบนการ์ด Pipeline — รอประเมิน / เสนอ ฿xxxk / ตกลง · ไม่มี = null
export function tradeInBadge(rows = [], c = {}) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ')
  const nm = v => String(v || '').replace(/\s+/g, '')
  const t = (rows || []).filter(r => r && !r.deleted && !['declined', 'sold'].includes(r.status) && ((c.id && r.customerId === c.id) || (!r.customerId && name && nm(r.customer) === nm(name))))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
  if (!t) return null
  const net = Math.max((Number(t.offerPrice) || 0) - (Number(t.outstandingLoan) || 0), 0)
  const k = v => v >= 1e6 ? `${Math.round(v / 1e5) / 10}M` : `${Math.round(v / 1000)}k`
  const title = tradeInLine([t], c).replace(/^🔄 /, '')
  if (['accepted', 'received'].includes(t.status)) return { text: `🚘 เทิร์นตกลง${net ? ' ฿' + k(net) : ''}`, color: 'success', title }
  if (Number(t.offerPrice) > 0) return { text: `🚘 เทิร์น ฿${k(net)}`, color: 'primary', title }
  return { text: '🚘 รอประเมินเทิร์น', color: 'warning', title }
}

// (v1.0.2140) LINE "หา วิภา" / LAMI: ขั้นต่อไปของรถเทิร์น — รอประเมิน→ให้ราคา · เสนอแล้ว→ถามผล (คำสั่ง LINE)
export function tradeInTip(rows = [], c = {}) {
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ')
  const nm = v => String(v || '').replace(/\s+/g, '')
  const t = (rows || []).filter(r => r && !r.deleted && !['declined', 'sold'].includes(r.status) && ((c.id && r.customerId === c.id) || (!r.customerId && name && nm(r.customer) === nm(name))))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
  if (!t) return ''
  const first = String(c.firstName || '').trim().split(/\s+/)[0] || 'ลูกค้า'
  if (t.status === 'appraisal' || !(Number(t.offerPrice) > 0)) return `💡 รถเทิร์นยังไม่ได้ให้ราคา → ได้ราคาแล้วพิมพ์: "รถเทิร์น${first} 3 แสน"`
  if (t.status === 'offered') return `💡 เสนอราคาเทิร์นแล้ว → ลูกค้าตอบแล้วพิมพ์: "${first}ตกลงราคาเทิร์น" / "${first}ไม่เทิร์นแล้ว"`
  return ''
}
