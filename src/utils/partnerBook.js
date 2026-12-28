// (v1.0.3293) พาร์ทเนอร์สมุดเดียว: รวมสองทะเบียนเดิม (b2b_partners, b2b_corporate_partners) และนับดีลจริงจากค่าแนะนำที่บันทึก
// เดิมช่องลีด/ปิดได้/รายได้ของพาร์ทเนอร์เป็น 0 ตลอด เพราะไม่มีหน้าไหนไปเพิ่ม
import { partnerPay } from './opex.js'
const n = v => Number(v) || 0
const key = v => String(v || '').replace(/^(บริษัท|บจก\.?|หจก\.?|ร้าน|คุณ)\s*/, '').replace(/\s*(จำกัด|\(มหาชน\))/g, '').replace(/\s+/g, '').toLowerCase()

/** แถวจากทะเบียนองค์กรเดิม → หน้าตาเดียวกับทะเบียนพาร์ทเนอร์ */
export const fromCorporate = r => ({ ...r, _col: 'b2b_corporate_partners', commissionRate: r.commissionRate ?? r.commission_rate, joinDate: r.joinDate || r.since || '', oldDeals: Array.isArray(r.deals) ? r.deals : [] })

/** คนเดียวกันอยู่สองทะเบียน = แสดงแถวเดียว (ยึดทะเบียนพาร์ทเนอร์) แต่ดีลเดิมไม่หาย */
export function mergePartners(partners = [], corporate = []) {
  const out = partners.map(p => ({ ...p, _col: 'b2b_partners', oldDeals: [] }))
  for (const c of corporate.map(fromCorporate)) {
    const same = out.find(p => key(p.name) && key(p.name) === key(c.name))
    if (same) { same.oldDeals = [...same.oldDeals, ...c.oldDeals]; same.twin = { id: c.id, col: c._col } } else out.push(c)
  }
  return out
}

/** ดีลที่พาร์ทเนอร์คนนี้พามา: รายการค่าแนะนำที่ไม่ถูกปฏิเสธ + ดีลที่เคยจดไว้ในทะเบียนเดิม (ไม่นับที่ยกเลิก) */
export function partnerStats(p, fees = []) {
  const mine = fees.filter(f => !f.deleted && f.status !== 'rejected' && key(f.partner) === key(p.name)), old = (p.oldDeals || []).filter(d => d.status !== 'cancelled')
  const closed = old.filter(d => ['contracted', 'completed'].includes(d.status))
  return {
    deals: mine.length + closed.length, talking: old.length - closed.length, value: mine.reduce((a, f) => a + n(f.dealValue), 0) + closed.reduce((a, d) => a + n(d.value), 0),
    owed: mine.filter(f => f.status !== 'paid').reduce((a, f) => a + partnerPay(f), 0), paid: mine.filter(f => f.status === 'paid').reduce((a, f) => a + partnerPay(f), 0),
  }
}
