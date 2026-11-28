// (v1.0.1582) ใบจองนี้ถึงขั้นไหนแล้ว ตั้งแต่จองจนส่งมอบ: "🧭 จอง 01/11 → ยื่นไฟแนนซ์ 03/11 → อนุมัติ 05/11 → ถัดไป: เซ็นสัญญา"
// ใช้วันที่จาก Sheet · ขั้นที่ร้านไม่เคยกรอกเลย (ทุกใบว่าง) ไม่นับ เพื่อไม่ให้ "ถัดไป" ค้างผิด · ซื้อสดข้ามขั้นไฟแนนซ์
// ใช้ได้ทั้งเว็บและ worker — ห้าม import ไฟล์ที่ผูกกับเบราว์เซอร์
import { dmy } from './format.js'
import { isFinancePassed, isCashBooking } from './finance.js'
import { isCancelled } from './bookingStatus.js'

export const JOURNEY_STEPS = [
  { f: 'bookingDate', label: 'จอง' },
  { f: 'submitDate', label: 'ยื่นไฟแนนซ์', fin: true },
  { f: 'approveDate', label: 'อนุมัติ', fin: true, passed: true },
  { f: 'signDate', label: 'เซ็นสัญญา', fin: true },
  { f: 'allocateDate', label: 'Allocate' },
  { f: 'cutDate', label: 'ตัดตัวเลข' },
  { f: 'actualDeliveryDate', label: 'ส่งมอบ' },
]
const ymd = v => { const s = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '' }
const ddmm = s => dmy(s).slice(0, 5)

export function bookingJourney(b, bookings = []) {
  if (!b || b.deleted || isCancelled(b)) return null
  const live = (bookings || []).filter(x => x && !x.deleted)
  const used = JOURNEY_STEPS.filter(s => s.f === 'bookingDate' || s.f === 'actualDeliveryDate' || live.some(x => ymd(x[s.f])) || ymd(b[s.f]))
  const cash = isCashBooking(b)
  const delivered = b.status === 'ส่งมอบแล้ว'
  const steps = used.filter(s => !(cash && s.fin)).map(s => {
    const d = ymd(b[s.f])
    const done = !!d || (s.passed && isFinancePassed(b)) || (s.f === 'actualDeliveryDate' && delivered)
    return { label: s.label, date: d, done }
  })
  const lastDone = steps.map(s => s.done).lastIndexOf(true)
  // ขั้นก่อนหน้าขั้นที่ทำแล้ว ถือว่าผ่านมาแล้ว (ไม่มีวันที่ใน Sheet ก็ตาม)
  steps.forEach((s, i) => { if (i < lastDone) s.done = true })
  const next = steps.find(s => !s.done) || null
  return { steps, next: next ? next.label : '', done: steps.filter(s => s.done).length, total: steps.length }
}

export function bookingJourneyLine(b, bookings = []) {
  const j = bookingJourney(b, bookings)
  if (!j) return ''
  const shown = j.steps.filter(s => s.done).map(s => s.date ? `${s.label} ${ddmm(s.date)}` : `${s.label} ✓`)
  if (!shown.length) return ''
  return `🧭 ${shown.join(' → ')}${j.next ? ` → ถัดไป: ${j.next}` : ' ✅'}`
}
