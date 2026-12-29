// (v1.0.3337) ใบสั่งซื้อทุกแบบที่มีบิลผู้ขาย: ใบสั่งซื้อทั่วไป + ใบสั่งอะไหล่ที่ลงบิลแล้ว · ใบอะไหล่อ่านไม่ได้ = คืนเฉพาะใบสั่งซื้อ
import { listAllDocs, listLive } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { partsBills } from './payables.js'

export async function loadPurchases() {
  const [po, parts] = await Promise.all([listAllDocs('purchase_orders', companyScopeFilters(), 'requestDate', 'desc'), listLive('parts_orders', [], 'createdDate', 'desc', 1000).catch(() => [])])
  return [...po.filter(p => !p.deleted), ...partsBills(parts)]
}
