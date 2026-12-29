// (v1.0.3394) ค่าซ่อมก้อนใหญ่ = จังหวะที่ลูกค้าเริ่มคิดเปลี่ยนรถ (งานสำรวจของ Cox Automotive ปี 2025 ชี้จุดนี้) → ส่งให้ฝ่ายขายประเมินเทิร์น
// ไม่ส่งข้อความหาลูกค้าเอง ให้คนโทรคุย
import { createDoc, listDocs, updateDocData } from '../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../core/companyScope.js'
import { formatCurrency, todayBangkok } from './format.js'
import { myName } from './myName.js'
import { notifyTeam } from './teamNotify.js'

export const BIG_REPAIR = 50000
/** ยังไม่เปิดงาน ยังไม่เคยส่งต่อ มีเบอร์ให้โทร และค่าซ่อมถึงเกณฑ์ */
export const canOfferTrade = e => Number(e?.grand) >= BIG_REPAIR && !e.jobNo && !e.tradeId && String(e.phone || '').replace(/\D/g, '').length >= 9

export const tradeFromRepair = (e, today, by, companyId = null) => ({
  customer: e.customer || 'ลูกค้า', customerId: e.customerId || '', phone: e.phone || '', oldCar: e.model || 'ยังไม่ระบุรุ่น', year: null, plate: e.plate || '—', mileage: Number(e.mileage) || 0, grade: '-',
  marketPrice: 0, offerPrice: 0, outstandingLoan: 0, stillFinanced: false, accidentHistory: false, status: 'appraisal', newCar: '—', date: today, createdBy: by, via: 'service',
  note: `ใบประเมินซ่อม ${formatCurrency(e.grand)}${e.desc ? ` ${e.desc}` : ''} ลองคุยเรื่องเปลี่ยนรถ`, companyId: e.companyId || companyId,
})

/** คืน ชื่อเซลส์ที่ขายคันนี้ ('' = ไม่พบ ส่งให้ผู้จัดการ) */
export async function offerTrade(e) {
  const id = await createDoc('trade_ins', tradeFromRepair(e, todayBangkok(), myName(), myEffectiveCompanyId()))
  await updateDocData('repair_estimates', e.id, { tradeId: id }).catch(() => {})
  const mine = (await listDocs('bookings', [...companyScopeFilters(), ['phone', '==', e.phone]], 'createdAt', 'desc', 5).catch(() => [])).find(b => !b.deleted && b.salesName)
  await Promise.resolve(notifyTeam({ type: 'customer', title: `🚗 ค่าซ่อม ${formatCurrency(e.grand)} น่าชวนเทิร์น`, body: `${e.customer || 'ลูกค้า'} ${e.model || ''} ${e.phone}`.replace(/\s+/g, ' '), link: '/dms/tradein', ...(mine ? { names: [mine.salesName] } : { roles: ['manager'] }) })).catch(() => {})
  return { id, seller: mine?.salesName || '' }
}
