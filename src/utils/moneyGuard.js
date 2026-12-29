// (v1.0.3330) ถามก่อนบันทึกรายจ่าย เมื่อเจอว่าอาจจ่ายซ้ำ หรือวันที่อยู่ในเดือนที่ปิดงบแล้ว · คนกดยืนยันได้เสมอ ระบบไม่ห้าม
import { listLive, listDocs } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { confirmDialog } from './modal.js'
import { escHtml } from './escape.js'
import { formatCurrency, formatDate } from './format.js'
import { monFull } from './monthShort.js'
import { loadMoney } from './moneyLoad.js'
import { budgetOver } from './budgetBook.js'
import { spendItems, doublesOf } from './moneyReview.js'

export const loadSpend = async () => spendItems(await loadMoney(['claims', 'petty', 'approvals', 'manual']))

/** ข้อความสั้นไว้บนการ์ด: "น่าจะซ้ำกับใบเบิก วิภา 03/12/2569" */
export const doubleNote = d => `น่าจะซ้ำกับ${d.from}${d.who ? ` ของ${d.who}` : ''} ${formatDate(d.date)}`
export const doubleBadge = (item, all) => { const d = item && doublesOf(item, all)[0]; return d ? `<div style="font-size:0.75rem;color:var(--warning);margin-top:3px;overflow-wrap:anywhere">⚠️ ${escHtml(doubleNote(d))}</div>` : '' }

/** เดือนที่ปิดงบแล้ว · คนที่ไม่มีสิทธิ์ดูงบ = ไม่รู้ ไม่ถาม */
const isClosed = async ym => { try { return (await listLive('financial_closings', companyScopeFilters(), 'period', 'desc', 200)).some(c => c.period === ym) } catch { return false } }

/** งบของปี + รายจ่ายจริง → ฟังก์ชันตรวจทีละใบ · ยังไม่ตั้งงบ = ไม่เตือน */
export async function budgetGuard(year) {
  const doc = (await listDocs('budget_planning', [['year', '==', +year], ...companyScopeFilters()], 'createdAt', 'asc', 1).catch(() => []))[0]
  if (!doc) return () => null
  const raw = await loadMoney(['claims', 'petty', 'partners', 'approvals', 'bills', 'manual'])
  return item => budgetOver(doc, raw, item)
}

/** true = บันทึกต่อได้ · all = รายจ่ายที่โหลดไว้แล้ว (ไม่ส่งมาจะโหลดให้) */
export async function okToSpend(item, { all, action = 'บันทึก', closed = true } = {}) {
  const [list, shut] = await Promise.all([all || loadSpend().catch(() => []), closed && item.date ? isClosed(item.date.slice(0, 7)) : false])
  const d = doublesOf(item, list)[0]
  if (d && !await confirmDialog({ title: '⚠️ อาจจ่ายซ้ำ', message: `มียอด <b>${formatCurrency(d.amt)}</b> เรื่องคล้ายกันอยู่แล้ว<br>${escHtml(d.from)}${d.who ? ` ของ${escHtml(d.who)}` : ''} วันที่ ${formatDate(d.date)}${d.text ? `<br>"${escHtml(d.text)}"` : ''}`, confirmText: `คนละรายการ ${action}ต่อ`, cancelText: 'กลับไปดู' })) return false
  const o = action === 'อนุมัติ' && item.date ? await budgetGuard(item.date.slice(0, 4)).then(f => f(item)).catch(() => null) : null
  if (o && !await confirmDialog({ title: '🧮 จะเกินงบที่ตั้งไว้', message: `${escHtml(o.label)} ${monFull(item.date.slice(0, 7))} ตั้งงบไว้ ${formatCurrency(o.budget)} ใช้ไปแล้ว ${formatCurrency(o.spent)}<br>ถ้าอนุมัติ ${formatCurrency(item.amt)} จะเกินงบ <b>${formatCurrency(o.over)}</b>`, confirmText: 'อนุมัติต่อ', cancelText: 'กลับไปดู' })) return false
  if (shut && !await confirmDialog({ title: '🔒 เดือนนี้ปิดงบแล้ว', message: `${monFull(item.date.slice(0, 7))} ปิดงบไปแล้ว ถ้า${action}รายการวันที่ ${formatDate(item.date)} กำไรของเดือนนั้นจะไม่ตรงกับที่ปิดไว้`, confirmText: `${action}ต่อ`, cancelText: 'กลับไปแก้วันที่' })) return false
  return true
}
