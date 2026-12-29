// (v1.0.3392) ใบลดหนี้จากผู้ขาย (คืนของ ของไม่ครบ คิดราคาเกิน) เก็บในใบสั่งซื้อต้นทาง: credits [{ id, no, date, amt, vat, why, backDate, cashId }]
// ใช้ไปแล้วหรือยัง ดูจากใบที่จ่าย: paidCredits [id] กับ paidCut จึงบันทึกจบในใบเดียว ไม่มีทางหักซ้ำ · ไฟล์ล้วน
import { vendorKey } from './vendorBook.js'

const n = v => Number(v) || 0
const r2 = v => Math.round(v * 100) / 100
const live = l => (l || []).filter(p => p && !p.deleted && p.status !== 'cancelled')
// ใบสั่งอะไหล่กับใบสั่งซื้อทั่วไปอยู่คนละหน้า หักข้ามกันแล้วอีกหน้าจะไม่เห็น จึงแยกกัน
const book = p => vendorKey(p.supplier) + (p._col === 'parts_orders' ? '|p' : '')

export const CREDIT_WHY = { back: 'คืนของ', short: 'ของไม่ครบหรือเสียหาย', price: 'คิดราคาเกิน', other: 'ส่วนลดหรืออื่นๆ' }

/** ทุกใบลดหนี้ พร้อมใบต้นทาง และใช้ไปกับใบไหนแล้ว */
export function creditRows(orders = []) {
  const usedBy = new Map()
  for (const p of live(orders)) for (const id of p.paidCredits || []) usedBy.set(id, p)
  return live(orders).flatMap(po => (po.credits || []).map(c => ({ ...c, amt: n(c.amt), po, used: usedBy.get(c.id) || null }))).filter(c => c.amt > 0)
}
export const openCredits = orders => creditRows(orders).filter(c => !c.used && !c.backDate)

/** ใบลดหนี้ที่ยังไม่ใช้ หักกับบิลไหน: บิลต้นทางก่อน ถ้าจ่ายไปแล้วใช้บิลค้างจ่ายที่ใกล้ครบกำหนดที่สุดของผู้ขายรายเดียวกัน
 *  → { of: Map(poId → { sum, list }), wait: [ใบที่ยังไม่มีบิลให้หัก] } */
export function creditPlan(orders = []) {
  const of = new Map(), wait = []
  const open = live(orders).filter(p => n(p.billAmount) > 0 && !p.paidDate).sort((a, b) => String(a.dueDate || a.billDate || '').localeCompare(String(b.dueDate || b.billDate || '')))
  for (const c of openCredits(orders).sort((a, b) => String(a.date).localeCompare(String(b.date)))) {
    const fits = p => n(p.billAmount) - (of.get(p.id)?.sum || 0) >= c.amt - 0.005
    const to = [...open.filter(p => p.id === c.po.id), ...open.filter(p => p.id !== c.po.id && book(p) === book(c.po))].find(fits)
    if (!to) { wait.push(c); continue }
    const g = of.get(to.id) || { sum: 0, list: [] }
    g.sum = r2(g.sum + c.amt); g.list.push(c); of.set(to.id, g)
  }
  return { of, wait }
}
/** ยอดที่จ่ายจริงของบิลที่จ่ายแล้ว */
export const paidNet = p => r2(n(p?.billAmount) - n(p?.paidCut))

/** ตรวจก่อนบันทึก · คืนข้อความ ว่าง = ใช้ได้ */
export function creditProblem(po, c, orders = []) {
  const same = v => String(v || '').replace(/[\s\-/.]/g, '').toLowerCase()
  const others = (po.credits || []).filter(x => x.id !== c.id)
  if (!(n(c.amt) > 0)) return 'ใส่ยอดในใบลดหนี้'
  if (n(c.amt) + others.reduce((a, x) => a + n(x.amt), 0) > n(po.billAmount) + 0.005) return 'ใบลดหนี้รวมกันมากกว่ายอดบิล'
  if (po.billDate && c.date < po.billDate) return 'วันที่ได้รับใบลดหนี้ต้องไม่ก่อนวันที่ในบิล'
  if (creditRows(orders).some(x => x.id !== c.id && same(x.no) === same(c.no) && book(x.po) === book(po))) return 'เลขที่ใบลดหนี้นี้เคยลงแล้ว'
  return ''
}

/** (v1.0.3394) คืนอะไหล่แล้วผู้ขายลดหนี้ให้ → ลงใบลดหนี้ในใบสั่งอะไหล่ที่มีของชิ้นนั้น (ไม่เจอชิ้น ใช้บิลล่าสุดของรายเดียวกัน)
 *  บันทึกซ้ำหรือแก้ยอดได้ เพราะผูกด้วยเลขรายการคืน · คืน { writes: [{ po, credits }], note } */
export function returnCredit(r, orders = [], by = '') {
  const id = `rma-${r.id}`, name = v => String(v || '').replace(/\s+/g, '').toLowerCase()
  const has = creditRows(orders).find(c => c.id === id), want = r.settledAs === 'credit' && n(r.settledAmount) > 0
  if (has?.used || has?.backDate) return { writes: [], note: n(r.settledAmount) === has.amt && want ? '' : 'ใบลดหนี้นี้ใช้ไปแล้ว ยอดในบิลไม่เปลี่ยน' }
  const drop = has ? [{ po: has.po, credits: has.po.credits.filter(c => c.id !== id) }] : []
  if (!want) return { writes: drop, note: '' }
  const row = p => ({ id, no: r.settledNo || `คืน ${r.partName}`.trim(), date: r.settledDate, amt: n(r.settledAmount), vat: p.billVat !== 'no' && !!r.settledNo, why: 'back', by })
  const fits = p => !creditProblem({ ...p, credits: (p.credits || []).filter(c => c.id !== id) }, row(p), orders)
  const mine = live(orders).filter(p => n(p.billAmount) > 0 && vendorKey(p.supplier) === vendorKey(r.supplier)).sort((a, b) => String(b.billDate || '').localeCompare(String(a.billDate || '')))
  const holds = p => (p.items || []).some(i => (r.partId && i.partId === r.partId) || (r.partNo && name(i.partNo) === name(r.partNo)) || name(i.name) === name(r.partName))
  const po = has && fits(has.po) ? has.po : [...mine.filter(holds), ...mine.filter(p => !holds(p))].find(fits)
  if (!po) return { writes: [], note: 'ยังไม่มีบิลของผู้ขายรายนี้ให้หัก ลงบิลแล้วกด ➖ ใบลดหนี้ ที่ใบสั่งอะไหล่' }
  const keep = (po.credits || []).filter(c => c.id !== id)
  return { writes: [...drop.filter(d => d.po.id !== po.id), { po, credits: [...keep, row(po)] }], note: '' }
}
