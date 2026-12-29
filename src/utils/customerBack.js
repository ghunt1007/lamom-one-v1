// (v1.0.3388) เงินของลูกค้าที่เข้าออกร้านนอกค่ารถ: มัดจำป้ายแดง และคำขอคืนเงินที่โอนแล้ว
// ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { PLATE_SINCE, deliveredOn } from './plateList.js'
import { cancelledCash } from './carCash.js'

const n = v => Number(v) || 0
const day = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '')
const key = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '')
const near = (a, b, k = 14) => Math.abs(Date.parse(a) - Date.parse(b)) <= k * 864e5

/** มัดจำป้ายแดง: รับวันส่งมอบ คืนวันที่ลงว่าคืน · คันก่อน ธ.ค. 2569 ไม่มีที่ให้ลงว่าคืนแล้ว จึงไม่นับทั้งสองขา
 *  รับได้ทั้งใบจองและแถวยอดขาย (redDep, redDepBack) → [{ id, type, date, amt, who }] */
export function plateCash(rows = []) {
  const out = []
  for (const b of rows || []) {
    const sold = b?.delivered ? day(b.deliveryDate || b.date) : ['ส่งมอบแล้ว', 'delivered'].includes(b?.status) ? deliveredOn(b) : '', amt = n(b?.redDep ?? b?.sale?.redPlateDeposit), back = day(b?.redDepBack || b?.redDepositBackDate)
    if (!b || b.deleted || !sold || sold < PLATE_SINCE || !(amt > 0)) continue
    out.push({ id: 'in:' + b.id, type: 'income', date: sold, amt, who: b.custName || '' })
    if (back) out.push({ id: 'out:' + b.id, type: 'expense', date: back, amt, who: b.custName || '' })
  }
  return out
}

/** คำขอคืนเงินที่โอนแล้ว ไม่นับใบที่จดไว้ที่อื่นแล้ว (คืนมัดจำ คืนเงินจอง คืนมัดจำป้ายแดง คนเดียวกัน ยอดเท่ากัน) */
export function refundCash(refunds = [], { rows = [], cancelled = [], deposits = [] } = {}) {
  const known = [
    ...plateCash(rows).filter(x => x.type === 'expense'),
    ...cancelledCash(cancelled).filter(x => x.type === 'expense').map(x => ({ who: x.b.custName, amt: x.amt, date: x.date })),
    ...(deposits || []).filter(d => d && !d.deleted && d.status === 'refunded').map(d => ({ who: d.customer, amt: n(d.amount), date: day(d.refundDate) })),
  ]
  return (refunds || []).filter(r => r && !r.deleted && r.status === 'transferred' && n(r.amount) > 0 && day(r.txDate)).flatMap(r => {
    const i = known.findIndex(k => key(k.who) && key(k.who) === key(r.customer) && k.amt === n(r.amount) && near(k.date, r.txDate))
    if (i >= 0) { known.splice(i, 1); return [] }
    return [{ id: r.id, date: day(r.txDate), amt: n(r.amount), who: r.customer || '', type: r.type || 'คืนเงิน', acc: r.refundAccName || r.customer || '' }]
  })
}
