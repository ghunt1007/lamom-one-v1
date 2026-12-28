const n = v => Number(v) || 0
export const fleetValue = d => Math.round(n(d.units) * n(d.unitPrice) * (1 - n(d.discount) / 100))
const key = v => String(v || '').replace(/บริษัท|จำกัด|\(มหาชน\)|หจก\.?|บจก\.?|บมจ\.?|[\s.]/g, '').toLowerCase()
/** ที่บริษัทนี้ซื้อกับร้านไปแล้ว และที่กำลังคุย นับจากดีลจริง (เดิมช่องรายได้ของลูกค้าองค์กรเป็น 0 ตลอด) */
export function companyDeals(company, deals = []) {
  const k = key(company), mine = k ? deals.filter(d => d && !d.deleted && key(d.company) === k) : [], won = mine.filter(d => d.status === 'won')
  return { units: won.reduce((a, d) => a + n(d.units), 0), revenue: won.reduce((a, d) => a + fleetValue(d), 0), open: mine.filter(d => !['won', 'lost'].includes(d.status)).length }
}
