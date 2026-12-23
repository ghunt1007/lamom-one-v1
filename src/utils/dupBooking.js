// (v1.0.2850) ลบใบจองที่คีย์ซ้ำ → สิ่งที่อยู่ในใบที่ลบ (เงิน/สลิป ผลไฟแนนซ์ ไฟล์แนบ ลิงก์ลูกค้า ใบเสนอ) ตามไปใบที่เหลือ
// เดิมทีมคีย์ใบจองในแอปก่อน พอใบเดียวกันมาจาก Google Sheet แล้วลบใบซ้ำ สลิปที่รอการเงินตรวจและผลไฟแนนซ์หายไปกับใบที่ลบ
import { isCancelled } from './bookingStatus.js'
import { confirmedSlips, waitingSlips, moveMoneyPatch, sameSlip, slipConfirmed } from './paySlips.js'

const key = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]+/g, '')
const tel = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
const has = v => Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : v !== undefined && v !== null && v !== ''

/** ใบที่เหลือของลูกค้าคนเดียวกัน รถคันเดียวกัน (เลขตัวถังตรง หรือรุ่นตรงและเลขตัวถังไม่ขัดกัน) · ไม่มี = null */
export function twinBooking(b, bookings) {
  if (!b) return null
  const t = tel(b.phone || b.custPhone), vin = key(b.vin), model = key(b.model)
  const rows = (bookings || []).filter(x => x && x.id && x.id !== b.id && !x.deleted && !x.rightsOnly && !isCancelled(x)
    && ((b.customerId && x.customerId === b.customerId) || (t && tel(x.phone || x.custPhone) === t)))
  const byVin = vin && rows.find(x => key(x.vin) === vin)
  return byVin || rows.find(x => model && key(x.model) === model && !(vin && key(x.vin))) || null
}

// เติมเฉพาะช่องที่ใบที่เหลือยังว่าง
const FILL = ['quotationId', 'shareToken', 'shareAt', 'deliveryDate', 'deliveryTime', 'deliveryLocation', 'prep', 'pdItems', 'pdNote', 'handoffLog', 'lastHandoff']
/** patch ของใบที่เหลือ (nb) จากใบที่ลบ (o) · ไม่มีอะไรต้องย้าย = {} */
export function dupCarryPatch(o, nb) {
  const out = {}
  if (!o || !nb) return out
  for (const k of FILL) if (has(o[k]) && !has(nb[k])) out[k] = o[k]
  if (has(o.finStatus) && !has(nb.finStatus)) for (const k of ['finStatus', 'approveDate', 'financeCo', 'finResultAt']) if (has(o[k]) && !has(nb[k])) out[k] = o[k]
  const same = (a, b) => (a?.url || a?.key || JSON.stringify(a)) === (b?.url || b?.key || JSON.stringify(b))
  const files = Array.isArray(o.files) ? o.files.filter(f => !(nb.files || []).some(x => same(x, f))) : []
  if (files.length) out.files = [...(nb.files || []), ...files]
  // เงิน: สลิปใบเดียวกันที่อยู่ในใบที่เหลือแล้วไม่นับซ้ำ
  const known = [...confirmedSlips(nb), ...waitingSlips(nb)]
  const fresh = s => !known.some(x => sameSlip(x, s)) && !slipConfirmed(nb, s)
  const paid = confirmedSlips(o).filter(fresh), wait = waitingSlips(o).filter(fresh)
  const cash = !confirmedSlips(o).length && o.paymentVerifyStatus === 'ยืนยันแล้ว' && !known.length && nb.paymentVerifyStatus !== 'ยืนยันแล้ว'
  if (paid.length || wait.length || cash) {
    const { movedFrom, ...money } = moveMoneyPatch({
      ...o, paidSlips: paid, slipsWait: wait.slice(0, -1), paymentSlip: wait[wait.length - 1] || null,
      paymentVerifyStatus: wait.length ? 'รอการเงินยืนยัน' : cash ? 'ยืนยันแล้ว' : '',
    }, nb)
    Object.assign(out, money)
  } else if (!Number(nb.bookingDeposit) && Number(o.bookingDeposit) > 0) out.bookingDeposit = Number(o.bookingDeposit)
  return out
}

/** ข้อความสั้นๆ ว่าย้ายอะไรไปบ้าง — '' ถ้าไม่มี */
export function dupCarryText(p = {}) {
  return [(p.paidSlips || p.paymentSlip || p.bookingDeposit) && 'เงินจอง/สลิป', p.finStatus && 'ผลไฟแนนซ์', p.files && 'ไฟล์แนบ', p.deliveryDate && 'วันนัดส่งมอบ'].filter(Boolean).join(' · ')
}
