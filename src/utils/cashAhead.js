// (v1.0.3330) เงินที่ต้องจ่ายข้างหน้า: ใช้เฉพาะที่รู้จริงจากข้อมูลร้าน (เงินเดือน ค่าใช้จ่ายประจำ คำขอเบิกที่รออนุมัติ)
// เงินที่ยังไม่ได้รับ (ใบแจ้งหนี้) บอกแยก ไม่เอามาบวกให้ดูพอ · ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { payrollOpexEntries } from './opex.js'
import { regularCosts, spendItems, addMonth } from './moneyReview.js'
import { payDateOf } from './payDue.js'
import { loanWaits } from './payrollAuto.js'
import { chequesWaiting } from './chequeIn.js'
import { refundStatusOf, refundDue } from './financeQueue.js'

const DAY = 864e5
const plus = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * DAY).toISOString().slice(0, 10)
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0)

/** invoices = [{ due, left, name }] · balance = ยอดคงเหลือวันนี้ (null = ยังไม่ตั้งยอดยกมา)
 *  → { rows: [{ date, label, amt, guess, after }], out, low: { date, after } | null, coming, late } */
export function cashAhead(raw = {}, { today, days = 30, payDay = 'last', balance = null, invoices = [], bills = [] }) {
  const end = plus(today, days), ym = today.slice(0, 7), months = [], rows = []
  for (let m = ym; m <= end.slice(0, 7); m = addMonth(m, 1)) months.push(m)
  const wages = payrollOpexEntries(raw.payroll), last = wages.map(e => e.month).sort().pop()
  const lastSum = last ? sum(wages.filter(e => e.month === last), e => e.amt) : 0
  // เดือนก่อนที่ยังไม่กดจ่ายก็ยังต้องจ่าย
  if (lastSum) for (const m of [addMonth(ym, -1), ...months]) {
    const date = payDateOf(m, payDay)
    if (m > last && date <= end) rows.push({ date: date < today ? today : date, label: `เงินเดือน ${m.slice(5)}/${+m.slice(0, 4) + 543}`, amt: Math.round(lastSum), guess: 'เท่ารอบที่จ่ายล่าสุด' })
  }
  for (const m of months) for (const c of regularCosts(raw, m, ym)) {
    const lastDay = +payDateOf(m, 'last').slice(8), date = `${m}-${String(Math.min(c.day, lastDay)).padStart(2, '0')}`
    if (date <= end) rows.push({ date: date < today ? today : date, label: c.label.replace(/^\S+\s/, ''), amt: c.usual, guess: 'เฉลี่ย 3 เดือนก่อน' })
  }
  // (v1.0.3334) บิลผู้ขายที่ยังไม่จ่าย · เลยกำหนดแล้ว = ต้องจ่ายวันนี้
  for (const b of bills) if (b.due <= end) rows.push({ date: b.due < today ? today : b.due, label: `${b.plain ? '' : 'บิล '}${b.who}${b.no ? ` ${b.no}` : ''}`, amt: b.amt, guess: b.due < today ? 'เลยกำหนดแล้ว' : b.plain ? 'ตามยอดหนี้ที่ลงไว้' : 'ตามบิลที่ลงไว้' })
  // (v1.0.3406) รายจ่ายที่ลงวันที่ล่วงหน้าไว้ เช่น เช็คที่ออกให้ผู้ขายแล้ว เงินยังไม่ออกจากบัญชี
  for (const m of raw.manual || []) if (!m.deleted && m.type === 'expense' && String(m.date) > today && String(m.date).slice(0, 10) <= end && Number(m.amount) > 0) rows.push({ date: String(m.date).slice(0, 10), label: m.desc || 'รายจ่ายที่ลงไว้ล่วงหน้า', amt: Number(m.amount), guess: 'ลงวันที่ไว้แล้ว' })
  // ที่อนุมัติแล้วหักจากยอดคงเหลือไปแล้ว จึงนับเฉพาะที่ยังรอ
  const wait = spendItems({ claims: (raw.claims || []).filter(r => r.status === 'pending'), petty: (raw.petty || []).filter(r => r.status === 'pending'), approvals: (raw.approvals || []).filter(r => r.status === 'pending') })
  if (wait.length) rows.push({ date: today, label: `คำขอเบิกที่รออนุมัติ ${wait.length} รายการ`, amt: sum(wait, w => w.amt), guess: 'ถ้าอนุมัติทั้งหมด' })
  // (v1.0.3390) อนุมัติแล้วแต่ยังไม่ได้โอน: เงินคืนลูกค้า และเงินที่พนักงานขอเบิก
  const back = [...(raw.cancelled || []).filter(b => b && !b.deleted && b.status === 'ถอนจอง' && !b.newBookingNo && !b.rightsOnly && refundStatusOf(b) === 'รอคืนเงิน').map(refundDue), ...(raw.refunds || []).filter(r => r && !r.deleted && r.status === 'approved').map(r => Number(r.amount) || 0)].filter(a => a > 0)
  if (back.length) rows.push({ date: today, label: `เงินที่ต้องคืนลูกค้า ${back.length} ราย`, amt: sum(back, a => a), guess: 'ยังไม่ได้กดว่าโอนแล้ว' })
  const lend = (raw.loans || []).filter(l => l && !l.deleted && loanWaits(l))
  if (lend.length) rows.push({ date: today, label: `เงินที่พนักงานเบิก ${lend.length} ราย`, amt: sum(lend, l => Number(l.amount) || 0), guess: 'อนุมัติแล้ว ยังไม่ได้โอน' })
  rows.sort((a, b) => a.date.localeCompare(b.date) || b.amt - a.amt)
  let left = balance, low = null
  for (const r of rows) if (left != null) { left -= r.amt; r.after = left; if (!low && left < 0) low = { date: r.date, after: left } }
  // (v1.0.3402) เช็คที่รับมาแล้วรอเข้าบัญชี = เงินที่จะเข้า
  const due = [...invoices, ...chequesWaiting(raw.payments, today).map(c => ({ due: c.date < today ? today : c.date, left: Number(c.p.amount) || 0 }))].filter(i => i.left > 0 && i.due && i.due <= end)
  return { rows, out: sum(rows, r => r.amt), end, left, low, coming: sum(due.filter(i => i.due >= today), i => i.left), late: sum(due.filter(i => i.due < today), i => i.left) }
}
