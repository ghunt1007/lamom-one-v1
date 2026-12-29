// (v1.0.3378) เทียบสาขาจากข้อมูลจริง · เดิมอ่านช่องที่ไม่มีอยู่จริง ทุกคันจึงกองที่ "สาขาหลัก" และยอดรวมทั้งปีขึ้นว่าเป็นเดือนนี้
// สาขา = บริษัทหรือโชว์รูมที่ตั้งไว้ในโปรแกรม (companyId) · ฟังก์ชันล้วน
import { soldRows } from './salesRows.js'
import { closedIn, serviceRevenue } from './serviceRev.js'

const num = v => Number(v) || 0
export const NO_BRANCH = 'ยังไม่ระบุสาขา'
/** ym = '2026-12' หรือ '2026' → [{ id, name, booked, sold, revenue, service, staff, perStaff }] ขายมากก่อน */
export function branchRows({ sales = [], jobs = [], staff = [], companies = [] } = {}, ym) {
  const m = new Map(), row = id => { const k = id || ''; if (!m.has(k)) m.set(k, { id: k, name: k ? companies.find(c => c.id === k)?.name || 'สาขาที่ไม่มีชื่อ' : NO_BRANCH, booked: 0, sold: 0, revenue: 0, service: 0, staff: 0 }); return m.get(k) }
  for (const c of companies) if (c && !c.deleted) row(c.id)
  for (const s of soldRows(sales)) if (String(s.date || '').startsWith(ym)) { const r = row(s.companyId); r.sold++; r.revenue += num(s.salePrice) }
  for (const s of sales) if (String(s.bookingDate || '').startsWith(ym)) row(s.companyId).booked++
  for (const j of closedIn(jobs, ym)) row(j.companyId).service += serviceRevenue([j])
  for (const p of staff) if (p && !p.deleted && !['resigned', 'inactive'].includes(p.status)) row(p.companyId).staff++
  return [...m.values()].filter(r => r.id || r.booked || r.sold || r.revenue || r.service).map(r => ({ ...r, perStaff: r.staff ? Math.round(r.sold / r.staff * 10) / 10 : null })).sort((a, b) => b.sold - a.sold || b.revenue - a.revenue)
}
