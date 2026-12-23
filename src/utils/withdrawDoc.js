// (v1.0.2777) 📤 ใบคำขอยกเลิก/ถอนจองที่ลูกค้าเซ็น → หาใบจองในแอป บอกว่าถอนแล้วหรือยัง + เติมฟอร์มถอนจองให้ (เหตุผล วันที่ ยอดหัก)
import { paidTotal } from './paySlips.js'
import { dmy } from './format.js'
import { trustNo, ownerDiff } from './bookingMatch.js'
import { classifyLostReason } from './lostReason.js'

export const WITHDRAW_PREFILL_KEY = 'lamom_withdraw_prefill'
const flat = s => String(s || '').toLowerCase().replace(/[\s\-_/.]/g, '')
const p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
const nm = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()
const gone = b => ['ถอนจอง', 'ยกเลิก'].includes(b?.status)
const baht = n => Number(n || 0).toLocaleString('en-US')
const CATS = ['finance', 'model', 'competitor', 'price', 'changed_mind', 'moved', 'timing', 'no_contact']

/** หาใบจอง: เลขใบจอง > ลูกค้าคนเดียวกัน (ใบที่ยังไม่ถอนก่อน แล้วค่อยใบที่ถอนล่าสุด) */
export function withdrawFormCheck(w, c, bookings = []) {
  if (!w) return null
  const live = (bookings || []).filter(b => b && !b.deleted)
  let b = trustNo(w.bookingNo ? live.find(x => flat(x.bookingNo) && flat(x.bookingNo) === flat(w.bookingNo)) : null, c, live)
  let many = false
  if (!b && c) {
    const full = nm([c.firstName, c.lastName].filter(Boolean).join(' ') || c.name)
    const mine = live.filter(x => x.status !== 'ส่งมอบแล้ว' && ((x.customerId && x.customerId === c.id) || (p9(c.phone).length === 9 && p9(x.phone || x.custPhone) === p9(c.phone)) || (full && nm(x.custName) === full)))
      .sort((a, z) => (gone(a) ? 1 : 0) - (gone(z) ? 1 : 0) || String(z.bookingDate || '').localeCompare(String(a.bookingDate || '')))
    many = mine.filter(x => !gone(x)).length > 1
    b = mine[0] || null
  }
  if (!b) return { booking: null, withdrawn: false, diffs: [] }
  const diffs = ownerDiff(b, c)
  if (w.bookingNo && b.bookingNo && flat(w.bookingNo) !== flat(b.bookingNo)) diffs.push({ label: 'เลขที่ใบจอง', paper: w.bookingNo, app: b.bookingNo })
  return { booking: b, withdrawn: gone(b), many, diffs }
}

export function withdrawCheckLines(chk, w = {}) {
  if (!chk) return []
  const why = w.reason ? ` · เหตุผล: ${w.reason}` : ''
  if (!chk.booking) return [`ℹ️ ยังไม่พบใบจอง${w.bookingNo ? ` ${w.bookingNo}` : ''} ในแอป${why}`]
  const b = chk.booking, no = b.bookingNo || ''
  if (chk.withdrawn) {
    const wait = b.refundStatus === 'รอคืนเงิน'
    return [`✅ ใบจอง ${no} ถอนจองในแอปแล้ว${b.cancelDate ? ` (${dmy(String(b.cancelDate).slice(0, 10))})` : ''}${wait ? ` · 💸 รอการเงินคืนเงินลูกค้า${Number(b.refundAmount) > 0 ? ` ${baht(b.refundAmount)} บาท` : ''}` : b.refundStatus ? ` · ${b.refundStatus}` : ''}`]
  }
  return [`📤 ลูกค้าขอถอนจอง${w.date ? ` (${dmy(w.date)})` : ''} แต่ใบจอง ${no} ในแอปยังเป็น "${b.status || '-'}"${why}`,
    ...(chk.many ? ['⚠️ ลูกค้ามีหลายใบจอง — ตรวจเลขใบจองให้ตรงก่อนถอน'] : []),
    ...(chk.diffs || []).map(d => `⚠️ ${d.label}ไม่ตรง: ในใบ ${d.paper} / ในแอป ${d.app} — ตรวจให้แน่ใจก่อนถอน`),
    ...(w.signed ? [] : ['✍️ ยังไม่เห็นลายเซ็นลูกค้าในใบนี้'])]
}

export function withdrawNoteLine(w = {}) {
  return [`📤 ขอถอนจอง${w.bookingNo ? ` ${w.bookingNo}` : ''}${w.date ? ` ${dmy(w.date)}` : ''}`, w.reason && `เหตุผล ${w.reason}`, w.refund > 0 && `ขอคืน ${baht(w.refund)} บาท`, w.signed && 'ลูกค้าเซ็นแล้ว'].filter(Boolean).join(' · ')
}

/** ค่าที่เติมในฟอร์ม ❌ ถอนจอง · deposit = เงินจองในแอป (คำนวณยอดหักจากยอดที่ขอคืนในใบ) */
export function withdrawPrefill(w = {}, booking = {}, today = '') {
  const cat = classifyLostReason(w.reason)
  const dep = paidTotal(booking)
  return {
    id: booking.id || '',
    date: w.date && (!today || w.date <= today) ? w.date : '',
    reason: String(w.reason || '').trim(),
    category: w.competitor ? 'competitor' : w.reason ? (CATS.includes(cat) ? cat : 'other') : '',
    competitor: String(w.competitor || '').trim(),
    deduct: w.refund > 0 && dep > w.refund ? dep - w.refund : 0,
  }
}
