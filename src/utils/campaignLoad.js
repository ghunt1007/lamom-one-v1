import { listLive, listAllDocs } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { todayBangkok } from './format.js'
import { CAMPAIGN_COLS, unifyCampaigns, withResults } from './campaignBook.js'

/** แคมเปญทั้งหมดพร้อมผลจริง (ลูกค้าและใบจองส่งมาได้ถ้าหน้านั้นมีอยู่แล้ว) */
export async function loadCampaigns({ customers, bookings } = {}) {
  const f = companyScopeFilters(), today = todayBangkok()
  const [cus, bks, ...cols] = await Promise.all([
    customers || listAllDocs('customers', f, 'createdAt', 'desc').catch(() => []), bookings || listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []),
    ...CAMPAIGN_COLS.map(c => listLive(c, [], 'startDate', 'desc', 500).catch(() => [])),
  ])
  return withResults(unifyCampaigns(Object.fromEntries(CAMPAIGN_COLS.map((c, i) => [c, cols[i]])), today), { customers: cus, bookings: bks }, today)
}
