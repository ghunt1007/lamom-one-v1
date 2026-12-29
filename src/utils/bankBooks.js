// (v1.0.3385) ทุกอย่างที่ร้านรู้ว่าต้องเห็นในบัญชีธนาคาร นอกเหนือจากจุดรับเงิน ใบเบิก และบิลผู้ขาย
// ค่ารถจากไฟแนนซ์ (โอนแล้วและยังรอ) เงินจองที่คืน เงินเดือนรายคน ค่าคอมที่รับ เงินจากค่าย มัดจำ และรายการที่กรอกเอง
// ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { finPayWaiting } from './finPayDoc.js'
import { commIncome, brandCash } from './partnerIncome.js'
import { cancelledCash } from './carCash.js'
import { taxCash } from './taxPaid.js'
import { refundCash } from './customerBack.js'
import { normPayroll, netOf } from './payrollRecord.js'
import { ymdBangkok } from './format.js'

const n = v => Number(v) || 0
const day = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '')
const car = b => [b.custName || b.customerName, b.model, b.bookingNo].filter(Boolean).join(' · ')

export function bankBooks({ bookings = [], policies = [], programs = [], warranty = [], payroll = [], deposits = [], loans = [], refunds = [], taxes = [], manual = [] } = {}, today) {
  const out = [], live = l => (l || []).filter(x => x && !x.deleted)
  const add = (kind, id, amount, date, name, desc, x = {}) => { if (amount && date) out.push({ id, kind, amount: Math.round(amount * 100) / 100, date, name: name || '', no: '', desc, ...x }) }
  for (const b of live(bookings)) if (n(b.finPaidAmount) > 0) add('fin', 'fin:' + b.id, n(b.finPaidAmount), day(b.finPaidDate), b.custName, `${b.financeCo || 'ไฟแนนซ์'} ${car(b)}`, { no: b.finPaidRef || '' })
  for (const w of finPayWaiting(bookings, today)) add('finwait', 'fin:' + w.b.id, n(w.b.financeAmount), w.at, w.b.custName, `${w.b.financeCo || 'ไฟแนนซ์'} ${car(w.b)}`, { bookingId: w.b.id })
  for (const c of cancelledCash(bookings)) if (c.type === 'expense') add('refund', 'rf:' + c.b.id, -c.amt, c.date, c.b.refundAccName || c.b.custName, `คืนเงินจอง ${car(c.b)}`)
  for (const r of refundCash(refunds, { rows: bookings, cancelled: bookings, deposits })) add('refund', 'rq:' + r.id, -r.amt, r.date, r.acc, `${r.type} ${r.who}`)
  for (const c of commIncome(bookings, policies)) add('comm', 'comm:' + c.id, c.net, c.date, c.who, c.desc + (c.tax ? ' หลังหักภาษี' : ''))
  for (const c of brandCash(warranty, programs)) add('brand', 'brand:' + c.id, c.amt, c.date, '', c.desc)
  for (const r of live(payroll).filter(r => r.status === 'paid')) { const p = normPayroll(r); add('wage', 'wage:' + r.id, -netOf(p), day(r.paidAt), r.staffName || r.name, `เงินเดือน ${r.staffName || r.name || ''}`) }
  for (const t of taxCash(taxes)) add('tax', 'tax:' + t.id, -t.amt, t.date, '', t.title)
  for (const l of live(loans)) if (l.paidOutAt && l.paidOutBy !== 'cash') add('loan', 'loan:' + l.id, -n(l.amount), day(l.paidOutAt), l.staff, `ให้พนักงานเบิก ${l.staff || ''}`)
  for (const d of live(deposits)) {
    if (d.method === 'โอน') add('dep', 'dep:' + d.id, n(d.amount), day(d.date), d.customer, `มัดจำ ${d.model || ''} ${d.customer || ''}`)
    if (d.status === 'refunded') add('depout', 'depout:' + d.id, -n(d.amount), day(d.refundDate), d.customer, `คืนมัดจำ ${d.customer || ''}`)
  }
  // รายการที่ผูกกับบิลผู้ขายมีอยู่ในบิลแล้ว
  for (const m of live(manual)) if (!m.poId) add('manual', 'cf:' + m.id, (m.type === 'income' ? 1 : -1) * n(m.amount), day(m.date) || ymdBangkok(m.date), '', m.desc || 'รายการที่กรอกเอง')
  return out
}
/** เงินค่ารถที่รออยู่เข้าบัญชีแล้ว → ที่ต้องลงในใบจอง */
export const finArrived = t => ({ finPaidAmount: n(t.amount), finPaidDate: day(t.date), finPaidRef: '', finWaitNext: '' })
