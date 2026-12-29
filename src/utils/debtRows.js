// (v1.0.3283) ลูกหนี้ที่เดียว: เดิมมี 2 หน้า 2 ชุดข้อมูล (debts กับ debt_settlements) หน้าหนึ่งบอกไม่มีหนี้ อีกหน้ามี
// สถานะคิดจากวันครบกำหนดทุกครั้ง — เดิมบันทึก "ยังไม่ครบกำหนด" ตอนสร้างแล้วไม่เคยเปลี่ยน หนี้ค้าง 60+ วันจึงขึ้น 0 เสมอ
// ไฟล์ล้วน ใช้ใน worker ได้
import { formatDate } from './format.js'
const iso = s => /^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10) : ''
const day = s => Date.parse(s + 'T00:00:00Z') / 864e5
const num = v => Number(v) || 0
const dmy = formatDate

export const DEBT_STATUS = {
  overdue90: { label: 'ค้างเกิน 60 วัน', color: 'danger', icon: '🚨' },
  overdue60: { label: 'ค้าง 31-60 วัน', color: 'danger', icon: '⚠️' },
  overdue30: { label: 'ค้าง 1-30 วัน', color: 'warning', icon: '⏰' },
  current: { label: 'ยังไม่ถึงกำหนด', color: 'secondary', icon: '📅' },
  paid: { label: 'ชำระแล้ว', color: 'success', icon: '✅' },
  written: { label: 'ตัดหนี้สูญแล้ว', color: 'secondary', icon: '🗂' },
}
const OLD_STATUS = { overdue_7: 'overdue30', overdue_30: 'overdue30', overdue_60: 'overdue60', bad_debt: 'overdue90' }
const OLD_TYPE = { retail: 'รายย่อย', b2b: 'บริษัท', gov: 'ราชการ' }

/** ค้างมากี่วัน (0 = ยังไม่ถึงกำหนด หรือไม่ได้ใส่วันครบกำหนด) */
export function debtDays(due, today) { const n = iso(due) ? day(iso(today)) - day(iso(due)) : 0; return n > 0 ? n : 0 }

/** แถวจากชุดไหนก็ได้ → รูปเดียวกัน · col = ชุดที่ต้องบันทึกกลับ */
export function normDebt(d, today) {
  const old = d.used != null || d.status === 'settled'
  const amount = num(old ? d.used : d.amount), dueDate = iso(d.dueDate) || (old ? iso(d.oldest) : '')
  const days = debtDays(dueDate, today)
  const status = d.status === 'written' ? 'written' : d.status === 'paid' || d.status === 'settled' || !amount ? 'paid'
    : dueDate ? (days > 60 ? 'overdue90' : days > 30 ? 'overdue60' : days > 0 ? 'overdue30' : 'current')
      : OLD_STATUS[d.status] || (DEBT_STATUS[d.status] ? d.status : 'current')
  return { ...d, col: old ? 'debt_settlements' : 'debts', amount, dueDate, days, status, late: status.startsWith('overdue'), type: OLD_TYPE[d.type] || d.type || '', note: d.note || d.notes || '', phone: d.phone || '', promise: iso(d.promiseDate), creditLimit: num(d.creditLimit) }
}
export const debtRows = (raw, today) => (raw || []).filter(d => d && !d.deleted).map(d => normDebt(d, today))
export const openDebts = rows => rows.filter(d => d.status !== 'paid' && d.status !== 'written')
const sum = rows => rows.reduce((a, d) => a + d.amount, 0)

/** เงินที่เก็บได้ในเดือน ym */
export const collectedIn = (rows, ym) => rows.reduce((a, d) => a + (d.paidMonth === ym ? num(d.paidThisMonth) : 0), 0)

export function debtSummary(rows, today) {
  const open = openDebts(rows), late = open.filter(d => d.late), old = open.filter(d => d.status === 'overdue90')
  return { n: open.length, total: sum(open), late: late.length, lateSum: sum(late), old: old.length, oldSum: sum(old), collected: collectedIn(rows, today.slice(0, 7)) }
}

/** ควรตามวันนี้: นัดจ่ายถึงกำหนดแล้ว หรือเลยกำหนดและไม่ได้ตามมา 3 วันแล้ว · ค้างนานขึ้นก่อน */
export const toChase = (rows, today) => openDebts(rows).filter(d => d.promise ? d.promise <= today : d.late && !(iso(d.lastContact) && day(today) - day(iso(d.lastContact)) < 3)).sort((a, b) => b.days - a.days || b.amount - a.amount)

/** รับเงิน amt → ค่าที่ต้องบันทึก (ตามชื่อช่องของชุดเดิม) */
export function payPatch(d, amt, today, by = '') {
  const left = Math.round((d.amount - amt) * 100) / 100, ym = today.slice(0, 7), done = left <= 0
  const base = { paidMonth: ym, paidThisMonth: (d.paidMonth === ym ? num(d.paidThisMonth) : 0) + amt, payments: [...(d.payments || []), { date: today, amount: amt, by }], promiseDate: '' }
  return d.col === 'debt_settlements' ? { ...base, used: Math.max(0, left), ...(done ? { status: 'settled' } : {}) } : { ...base, amount: done ? 0 : left, ...(done ? { status: 'paid' } : {}) }
}
export const editPatch = (d, f) => d.col === 'debt_settlements'
  ? { customer: f.customer, phone: f.phone, dueDate: f.dueDate, creditLimit: f.creditLimit, used: f.amount, notes: f.note, note: f.note, ...(f.amount > 0 && d.status === 'paid' ? { status: 'current' } : {}) }
  : { customer: f.customer, phone: f.phone, dueDate: f.dueDate, creditLimit: f.creditLimit, amount: f.amount, type: f.type, note: f.note, ...(f.amount > 0 && d.status === 'paid' ? { status: 'current' } : {}) }

/** บรรทัดในข้อความ LINE เช้า (เจ้าของ/การเงิน) · ไม่มีรายที่ต้องตาม = '' */
export function debtMorningLine(raw, today) {
  const list = toChase(debtRows(raw, today), today)
  if (!list.length) return ''
  const why = d => d.promise === today ? 'นัดจ่ายวันนี้' : d.promise ? `ผิดนัด ${dmy(d.promise)}` : `ค้าง ${d.days} วัน`
  return `💳 ลูกหนี้ที่ควรตามวันนี้ ${list.length} ราย รวม ${sum(list).toLocaleString('en-US')} บาท: ${list.slice(0, 3).map(d => `${d.customer || 'ลูกค้า'} (${why(d)})`).join(' · ')}${list.length > 3 ? ` และอีก ${list.length - 3} ราย` : ''}`
}

/** ข้อความทวงแบบสุภาพ ให้คนกดคัดลอกไปส่งเอง */
export function debtMessage(d, shop = '') {
  const who = /^(?:บริษัท|บจก|บมจ|หจก|ห้าง|ร้าน|คุณ|สำนัก|กรม|องค์การ|เทศบาล|อบต)/.test(d.customer || '') ? d.customer : `คุณ${d.customer || 'ลูกค้า'}`
  const when = !d.dueDate ? '' : d.days > 0 ? ` ครบกำหนดเมื่อ ${dmy(d.dueDate)}` : ` ครบกำหนด ${dmy(d.dueDate)}`
  return [`เรียน ${who}`, `${shop || 'ทางร้าน'}ขอแจ้งยอดค้างชำระ${d.type && !Object.values(OLD_TYPE).includes(d.type) && d.type !== 'อื่นๆ' ? d.type : ''} ${d.amount.toLocaleString('en-US')} บาท${when}`,
    d.days > 0 ? 'หากชำระแล้วต้องขออภัย และรบกวนส่งหลักฐานการโอนมาทางแชทนี้' : 'รบกวนชำระภายในวันดังกล่าว แล้วส่งหลักฐานการโอนมาทางแชทนี้', 'หากต้องการเลื่อนหรือแบ่งชำระ แจ้งได้เลย ขอบคุณมาก'].join('\n')
}
