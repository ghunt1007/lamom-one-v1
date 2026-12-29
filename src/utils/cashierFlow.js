// (v1.0.3285) จุดรับเงินเดียว: รวมทุกอย่างที่รอเก็บเงิน (บิล ใบแจ้งหนี้ ลูกหนี้ งานซ่อมที่เพิ่งเสร็จ) และบอกว่าต้องอัปเดตอะไรเมื่อรับเงิน
import { calcDoc } from './invoiceTotal.js'
import { openDebts, payPatch } from './debtRows.js'
import { isClosedJob, closedDay } from './serviceRev.js'
import { jobTotal } from './partsFlow.js'
import { ymdBangkok } from './format.js'
import { addMonthsYmd } from './nextService.js'
import { rentDue, rentId } from './lease.js'

const r2 = n => Math.round((Number(n) || 0) * 100) / 100
const JOB_DAYS = 7

/** ใบแจ้งหนี้เก่าทุกใบถูกบันทึกเป็น "ฉบับร่าง" โดยไม่ได้เลือก จึงนับเป็นรอชำระ · ร่างจริงมี isDraft */
export function invoiceStatus(d, today) {
  if (d.status === 'paid' || d.status === 'cancelled') return d.status
  if (d.type !== 'invoice') return d.isDraft ? 'draft' : 'issued'
  if (d.isDraft) return 'draft'
  return d.dueDate && d.dueDate < today ? 'overdue' : 'sent'
}
export const isOpenInvoice = d => !!d && !d.deleted && d.type === 'invoice' && ['sent', 'overdue'].includes(invoiceStatus(d, '9999-12-31'))
export const invoiceLeft = d => Math.max(0, r2(calcDoc(d).total - (Number(d.paidSoFar) || 0)))
/** ยอดงานแต่งรถหลังหักส่วนลด */
export const customTotal = o => Math.max(0, r2((o.items || []).reduce((a, i) => a + (Number(i.qty) || 0) * (Number(i.unitPrice) || 0), 0) - (Number(o.discount) || 0)))
const itemText = d => (d.items || []).map(i => i.desc).filter(Boolean).join(', ')

/** รอบวางบิลที่ยังเก็บไม่ครบ · ใบที่จ่ายแยกไปแล้วไม่นับซ้ำ · ทุกใบจ่ายครบ = เก็บแล้ว */
export function runState(run, invoices, today) {
  const docs = invoices.filter(i => (run.invoiceIds || []).includes(i.id)), open = docs.filter(isOpenInvoice)
  const left = Math.max(0, r2(open.reduce((a, d) => a + invoiceLeft(d), 0) - (Number(run.paidSoFar) || 0)))
  const done = run.status === 'collected' || (docs.length > 0 && !open.length)
  return { docs, open, left: done ? 0 : left, status: done ? 'collected' : run.dueDate && run.dueDate < today ? 'overdue' : 'submitted' }
}

export function waitingRows({ bills = [], invoices = [], debts = [], txns = [], jobs = [], runs = [], custom = [], plans = [], leases = [], rents = [], sales = [], want = '', today }) {
  const out = [], billed = new Set()
  const add = (src, doc, x) => { if (x.amount > 0) out.push({ key: `${src}:${doc.id}`, src, id: doc.id, doc, due: '', late: false, phone: '', desc: '', count: true, ...x }) }
  for (const b of bills) if (!b.deleted) { if (b.invoiceId) billed.add(b.invoiceId); add('bill', b, { customer: b.customer, phone: b.phone || '', desc: b.desc && b.desc !== '—' ? b.desc : '', amount: r2(b.amount) }) }
  // (v1.0.3322) ของแต่งที่เซลส์ขาย — เปิดบิลเองไม่ได้ตามกฎ จึงรอเก็บจากรายการขายโดยตรง
  for (const s of sales) if (s.awaitPay && !s.deleted && !s.cancelled && !s.paidAt) add('acc', s, { customer: s.customerName || 'ลูกค้าหน้าร้าน', phone: s.phone || '', desc: ['ของแต่ง', (s.items || []).map(i => `${i.name} ×${i.qty}`).join(', '), s.soldBy].filter(Boolean).join(' · '), amount: r2((Number(s.total) || 0) - (Number(s.paidSoFar) || 0)) })
  for (const r of runs) if (!r.deleted) {
    const st = runState(r, invoices, today)
    if (!(st.left > 0)) continue
    st.open.forEach(d => billed.add(d.id))
    add('run', { ...r, open: st.open }, { customer: r.customerName, phone: st.open.find(d => d.custPhone)?.custPhone || '', desc: `${r.runNo || 'วางบิล'} รวม ${st.open.length} ใบ`, amount: st.left, due: r.dueDate || '', late: st.status === 'overdue' })
  }
  for (const d of invoices) if (isOpenInvoice(d) && !billed.has(d.id)) add('invoice', d, { customer: d.custName, phone: d.custPhone || '', desc: [d.no, itemText(d)].filter(Boolean).join(' '), amount: invoiceLeft(d), due: d.dueDate || '', late: !!d.dueDate && d.dueDate < today })
  for (const d of openDebts(debts)) add('debt', d, { customer: d.customer, phone: d.phone, desc: [d.type, d.note].filter(Boolean).join(' '), amount: r2(d.amount), due: d.dueDate, late: d.late })
  for (const t of txns) if (!t.deleted && t.status === 'pending') add('txn', t, { customer: t.customer, desc: [t.ref, t.desc !== '—' && t.desc].filter(Boolean).join(' '), amount: r2(t.amount) })
  // งานซ่อมไม่มีช่องบอกว่าจ่ายแล้วมาก่อน จึงขึ้นเฉพาะที่เพิ่งเสร็จ และไม่รวมในยอดค้าง
  const from = jobs.length ? new Date(Date.parse(today) - JOB_DAYS * 864e5).toISOString().slice(0, 10) : ''
  for (const j of jobs) if (isClosedJob(j) && !j.paidAt && closedDay(j) >= from) add('job', j, { customer: j.custName || j.customer, phone: j.phone || j.custPhone || '', desc: [j.jobNo, j.plate, j.desc].filter(Boolean).join(' '), amount: r2(jobTotal(j) - (Number(j.paidSoFar) || 0)), count: false })
  // งานแต่งรถเก่าไม่เคยบันทึกว่าจ่ายแล้ว จึงขึ้นเฉพาะงานที่ยังไม่ส่งมอบ และไม่รวมในยอดค้าง
  for (const o of custom) if (!o.deleted && !o.paidAt && !['delivered', 'cancelled'].includes(o.status)) add('custom', o, { customer: o.customerName, phone: o.phone || '', desc: [o.orderNo, 'แต่งรถ', o.vehicleModel].filter(Boolean).join(' '), amount: r2(customTotal(o) - (Number(o.paidSoFar) || 0)), count: false })
  // (v1.0.3287) งวดผ่อนกับร้าน ขึ้นก่อนครบกำหนด 7 วัน · รวมในยอดรอเก็บเมื่อถึงวันแล้ว · want = เปิดมารับล่วงหน้า
  const soon = plans.length ? new Date(Date.parse(today) + 7 * 864e5).toISOString().slice(0, 10) : ''
  for (const p of plans) if (!p.deleted && p.status !== 'completed' && (Number(p.paid) || 0) < (Number(p.totalInst) || 1) && ((p.nextDate || today) <= soon || want === 'inst:' + p.id)) add('inst', p, { customer: p.customer, phone: p.phone || '', desc: [`งวด ${(Number(p.paid) || 0) + 1}/${p.totalInst || 1}`, p.model].filter(Boolean).join(' '), amount: r2((Number(p.monthly) || 0) - (Number(p.paidSoFar) || 0)), due: p.nextDate || '', late: !!p.nextDate && p.nextDate < today, count: (p.nextDate || today) <= today })
  // (v1.0.3292) ค่าเช่ารถรายเดือนของสัญญาเช่า หนึ่งแถวต่อเดือนที่ยังเก็บไม่ครบ
  for (const l of leases) for (const r of rentDue(l, rents, today)) add('rent', l, { key: `rent:${rentId(l, r.month)}`, customer: l.company, phone: l.phone || '', desc: `ค่าเช่า ${l.model || 'รถ'} ${l.qty} คัน เดือน ${r.month.slice(5)}/${Number(r.month.slice(0, 4)) + 543}`, amount: r.amount, due: r.due, late: r.late, count: r.due <= today, month: r.month, paidSoFar: r.paidSoFar })
  return out.sort((a, b) => b.late - a.late || b.count - a.count || String(a.due || '9999').localeCompare(String(b.due || '9999')))
}

/** รับเงิน amt ของแถวนี้ → รายการที่ต้องบันทึก (จ่ายไม่ครบ = ยอดที่เหลือยังรอเก็บ) */
export function payWrites(row, amt, today, by = '') {
  const left = r2(row.amount - amt), done = left <= 0, d = row.doc, soFar = r2((Number(d.paidSoFar) || 0) + amt)
  if (row.src === 'debt') return [{ col: d.col, id: d.id, patch: payPatch(d, amt, today, by) }]
  if (row.src === 'invoice') return [{ col: 'invoices', id: d.id, patch: { paidSoFar: soFar, ...(done ? { status: 'paid', paidDate: today } : {}) } }]
  if (row.src === 'run') return done
    ? [...d.open.map(i => ({ col: 'invoices', id: i.id, patch: { status: 'paid', paidDate: today, paidSoFar: calcDoc(i).total } })), { col: 'billing_runs', id: d.id, patch: { status: 'collected', collectedDate: today, paidSoFar: soFar } }]
    : [{ col: 'billing_runs', id: d.id, patch: { paidSoFar: soFar } }]
  if (row.src === 'txn') return [{ col: 'payment_transactions', id: d.id, patch: done ? { status: 'success', atCashier: true, paidDate: today } : { amount: left } }]
  if (row.src === 'custom') return [{ col: 'custom_orders', id: d.id, patch: { paidSoFar: soFar, ...(done ? { paidAt: today } : {}) } }]
  if (row.src === 'rent') return [{ col: 'lease_rents', id: rentId(d, row.month), set: true, patch: { leaseId: d.id, company: d.company || '', month: row.month, paidSoFar: r2(row.paidSoFar + amt), ...(done ? { paidAt: today } : {}) } }]
  if (row.src === 'inst') {
    if (!done) return [{ col: 'installment_plans', id: d.id, patch: { paidSoFar: soFar } }]
    const paid = (Number(d.paid) || 0) + 1, end = paid >= (Number(d.totalInst) || 1)
    return [{ col: 'installment_plans', id: d.id, patch: { paid, paidSoFar: 0, status: end ? 'completed' : 'current', overdue: 0, nextDate: end ? '' : addMonthsYmd(d.nextDate || today, 1), paidHistory: [...(Array.isArray(d.paidHistory) ? d.paidHistory : []), { date: today, amount: Number(d.monthly) || 0 }] } }]
  }
  if (row.src === 'acc') return [{ col: 'accessory_sales', id: d.id, patch: { paidSoFar: soFar, ...(done ? { paidAt: today } : {}) } }]
  if (row.src === 'job') return [{ col: 'job_cards', id: d.id, patch: { paidSoFar: soFar, ...(done ? { paidAt: today } : {}) } }]
  return [done ? { col: 'cashier_pending_bills', id: d.id, remove: true } : { col: 'cashier_pending_bills', id: d.id, patch: { amount: left, paidSoFar: soFar } },
    ...(d.invoiceId ? [{ col: 'invoices', id: d.invoiceId, patch: done ? { status: 'paid', paidDate: today } : { paidSoFar: soFar } }] : [])]
}

/** เงินที่รับในวันนั้น รวมรายการสำเร็จจากหน้ารับชำระออนไลน์เดิม (ที่ไม่ได้ผ่านแคชเชียร์) */
export function dayMoney({ payments = [], txns = [], day }) {
  const OLD = { 'QR Code': 'transfer', 'โอนธนาคาร': 'transfer', 'บัตรเครดิต': 'card' }
  const rows = payments.filter(p => !p.deleted && ymdBangkok(p.time) === day)
    .concat(txns.filter(t => !t.deleted && t.status === 'success' && !t.atCashier && ymdBangkok(t.date) === day).map(t => ({ ...t, time: t.date, old: true, method: OLD[t.method] || 'transfer' })))
  const by = {}
  for (const p of rows) by[p.method] = r2((by[p.method] || 0) + (Number(p.amount) || 0))
  return { rows, by, total: r2(rows.reduce((a, p) => a + (Number(p.amount) || 0), 0)), cash: by.cash || 0 }
}
