// (v1.0.3353) ค่าคอมที่ไฟแนนซ์และบริษัทประกันต้องจ่ายร้าน แต่ยังไม่มีคนลงว่าเงินเข้าแล้ว
// เริ่มนับจากธันวาคม 2569 เพราะก่อนหน้านั้นไม่เคยมีที่ให้ลง จะขึ้นเป็นค้างทั้งหมดทั้งที่ได้เงินแล้ว
import { isDelivered } from './bookingStatus.js'

export const COMM_SINCE = '2026-12-01'
const n = v => Number(v) || 0
const day = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '')

// ต่ออายุกรมธรรม์ในแถวเดิม: วันที่รับค่าคอมเป็นของปีก่อน ปีใหม่ยังต้องรอรับ
const paid = (r, at) => { const d = day(r.commPaidDate); return !!d && Date.parse(d) >= Date.parse(at) - 60 * 864e5 }

/** → [{ key, kind, payer, month, sum, days, rows: [{ kind, id, col, name, amt, at }] }] ค้างนานสุดก่อน */
export function commOwed({ bookings = [], policies = [] } = {}, today = '', since = COMM_SINCE) {
  const items = []
  const add = (kind, r, payer, name, amt, at) => { if (!r.deleted && amt > 0 && at && at >= since && at <= today && !paid(r, at)) items.push({ kind, id: r.id, col: r._col || '', payer: String(payer || '').trim() || 'ไม่ระบุบริษัท', name: name || '-', amt, at }) }
  for (const b of bookings) if (b && !b.rightsOnly && isDelivered(b)) add('fin', b, b.financeCo, b.custName || b.bookingNo, n(b.comFinance), day(b.cutDate) || day(b.actualDeliveryDate))
  for (const p of policies) if (p && p.status !== 'cancelled') add('ins', p, p.insurer || p.company, p.customerName || p.custName, n(p.commission), day(p.startDate))
  const by = {}
  for (const i of items) { const month = i.at.slice(0, 7), key = `${i.kind}|${i.payer}|${month}`; (by[key] ||= { key, kind: i.kind, payer: i.payer, month, sum: 0, days: 0, rows: [] }).rows.push(i) }
  return Object.values(by).map(g => {
    g.rows.sort((a, b) => a.at.localeCompare(b.at))
    g.sum = g.rows.reduce((t, r) => t + r.amt, 0)
    g.days = Math.round((Date.parse(today) - Date.parse(g.rows[0].at)) / 864e5)
    return g
  }).sort((a, b) => b.days - a.days || b.sum - a.sum)
}

/** ช่องว่าง = ยังไม่ได้เงินของคันนั้น · 0 = บริษัทไม่จ่ายแล้ว ปิดไปเลย */
export function commReceipt(rows = [], values = []) {
  const got = rows.map((r, i) => ({ ...r, got: String(values[i] ?? '').trim() === '' ? null : n(values[i]) })).filter(r => r.got != null)
  const paid = got.reduce((t, r) => t + r.got, 0), want = got.reduce((t, r) => t + r.amt, 0)
  return { got, paid, want, diff: paid - want, bad: got.some(r => r.got < 0), left: rows.length - got.length }
}

/** แบ่งภาษีที่ถูกหักลงรายคันตามยอดที่ได้ ผลรวมต้องเท่ายอดบนใบพอดีถึงสตางค์ */
export function splitTax(got = [], tax = 0) {
  const paid = got.reduce((t, r) => t + r.got, 0), all = Math.round(n(tax) * 100)
  let left = all
  return got.map((r, i) => { const x = !paid ? 0 : i === got.length - 1 ? left : Math.min(left, Math.round(all * r.got / paid)); left -= x; return x / 100 })
}
/** ถูกหักภาษีไว้แต่ยังไม่ได้ใบ 50 ทวิ → รวมตามบริษัทและวันที่รับเงิน (ใบนี้ใช้เครดิตภาษีสิ้นปีของร้าน) */
export function taxDocsWaiting({ bookings = [], policies = [] } = {}) {
  const by = {}
  const add = (kind, r, payer) => { const d = day(r?.commPaidDate); if (!r || r.deleted || !d || !(n(r.commWht) > 0) || r.commWhtDoc) return; const p = String(payer || '').trim() || 'ไม่ระบุบริษัท', k = `${kind}|${p}|${d}`; const g = by[k] ||= { kind, payer: p, date: d, tax: 0, rows: [] }; g.tax = Math.round((g.tax + n(r.commWht)) * 100) / 100; g.rows.push({ kind, id: r.id, col: r._col || '' }) }
  for (const b of bookings) add('fin', b, b?.financeCo)
  for (const p of policies) add('ins', p, p?.insurer || p?.company)
  return Object.values(by).sort((a, b) => a.date.localeCompare(b.date))
}
