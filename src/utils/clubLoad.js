// (v1.0.3272) โหลดข้อมูลสมาชิกลูกค้า — หน้าสมาชิกกับ LAMI ใช้ชุดเดียวกัน (เซลส์เห็นเฉพาะลูกค้าของตัวเอง)
import { getSoldData, listDocs, readDoc } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { mineRows } from './sellerView.js'
import { renameBuyers } from './salesRows.js'
import { buyerValues } from './buyerValue.js'
import { normClub } from './club.js'

export async function loadClub() {
  const [sales, jobs, refs, l1, l2, cl, cfg] = await Promise.all([
    mineRows(getSoldData().catch(() => []), 'salesName'),
    listDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => null),
    listDocs('referrals', companyScopeFilters(), 'submitDate', 'desc', 1000).catch(() => null),
    listDocs('loyalty_ledger', [], 'createdAt', 'desc', 2000).catch(() => []),
    listDocs('loyalty_tier_ledger', [], 'createdAt', 'desc', 2000).catch(() => []),
    listDocs('vip_care_log', [], 'createdAt', 'desc', 2000).catch(() => []),
    readDoc('service_settings', 'club').catch(() => null),
  ])
  return {
    club: normClub(cfg), values: buyerValues(sales, jobs, refs),
    ledger: renameBuyers([...l1, ...l2].filter(e => !e.deleted), sales), care: renameBuyers(cl.filter(e => !e.deleted), sales),
  }
}
