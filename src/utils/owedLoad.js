// (v1.0.3355) โหลดเงินที่คนอื่นค้างร้านทุกก้อน ใช้ทั้งหน้าลูกหนี้และ LAMI · อ่านชุดไหนไม่ได้ให้บอก ไม่นับเป็นศูนย์เงียบ ๆ
import { listLive } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { listInsurance } from './insuranceLoad.js'
import { loadLaborRate } from './laborRate.js'
import { owedToUs } from './owedToUs.js'
import { todayBangkok } from './format.js'

export async function loadOwed() {
  const f = companyScopeFilters(), missing = []
  const get = (c, by, name, flt = f) => listLive(c, flt, by, 'desc', 3000).catch(() => { missing.push(name); return undefined })
  const [invoices, bookings, policies, programs, claims, laborRate] = await Promise.all([get('invoices', 'date', 'ใบแจ้งหนี้'), get('bookings', 'createdAt', 'ใบจอง'), listInsurance({ withOld: true }).catch(() => { missing.push('ประกัน'); return [] }), get('sales_programs', 'dateFrom', 'แคมเปญ', []), get('warranty_claims', 'submitted', 'เคลมรับประกัน', []), loadLaborRate().catch(() => 0)])
  return { ...owedToUs({ invoices, bookings, policies, programs, claims, laborRate: laborRate || 0 }, todayBangkok()), missing }
}
