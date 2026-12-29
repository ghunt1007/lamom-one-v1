// (v1.0.3368) รายการเงินที่ถูกลบหรือยกเลิกในเดือน · แนวตรวจภายในของโชว์รูม: ดูทุกเดือนว่าใบไหนถูกยกเลิก ใครทำ และเพราะอะไร
// ชี้ให้ดูเท่านั้น · ใบเบิกที่ยังไม่อนุมัติแล้วเจ้าตัวลบเองไม่นับ เพราะเงินยังไม่ออก
import { ymdBangkok } from './format.js'
import { calcDoc } from './invoiceTotal.js'

/** ชุดข้อมูล: [คอลเลกชัน, ชื่อที่คนเรียก, ลิงก์, อ่านรายละเอียด, สถานะที่แปลว่ายกเลิก] */
export const REMOVED_SETS = [
  ['cash_flow', 'รายการเงินสด', '/finance/cashflow', r => r.desc],
  ['cashier_payments', 'รับเงิน', '/finance/cashier', r => r.customer || r.desc],
  ['cashier_pending_bills', 'บิลรอเก็บ', '/finance/cashier', r => r.customer || r.desc],
  ['petty_cash', 'เงินสดย่อย', '/finance/petty-cash', r => r.desc || r.by],
  ['expense_claims', 'ใบเบิก', '/hr/expense', r => r.staffName],
  ['invoices', 'ใบแจ้งหนี้', '/finance/invoice', r => [r.no, r.custName].filter(Boolean).join(' '), 'cancelled'],
  ['accessory_sales', 'ขายของแต่ง', '/finance/cashier', r => r.customer || r.custName],
]
const PAID = ['approved', 'paid', 'transferred']

/** docs = { ชื่อคอลเลกชัน: แถว } → [{ kind, link, text, amount, by, day }] ใหม่สุดก่อน */
export function removedMoney(docs = {}, ym) {
  const out = []
  for (const [col, kind, link, say, off] of REMOVED_SETS) for (const r of docs[col] || []) {
    if (!(r.deleted || (off && r.status === off) || r.cancelled)) continue
    if (col === 'expense_claims' && !PAID.includes(r.status)) continue
    const at = r.deleted ? r.deletedAt : r.cancelledAt, day = at ? ymdBangkok(at) : ''
    if (!day || !day.startsWith(ym)) continue
    const amount = Math.abs(Number(col === 'invoices' ? calcDoc(r).total : r.amount ?? r.total) || 0)
    if (amount) out.push({ kind, link, text: String(say(r) || '').trim(), amount, by: (r.deleted ? r.deletedBy : r.cancelledBy) || '', day })
  }
  return out.sort((a, b) => b.day.localeCompare(a.day))
}
