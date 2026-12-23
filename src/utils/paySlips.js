// (v1.0.2840) 💸 ลูกค้าโอนหลายครั้ง (เงินจอง แล้วค่อยเงินดาวน์ หรือแบ่งโอน) ในใบจองใบเดียว
// เดิมใบจองจำได้สลิปเดียว: การเงินยืนยันเงินจองแล้ว สลิปเงินดาวน์ที่ตามมาไม่เข้าคิวตรวจ และสลิปใหม่ทับสลิปที่ยังไม่ได้ตรวจ
// ฟิลด์ใบจอง: paymentSlip = สลิปล่าสุด · slipsWait = สลิปก่อนหน้าที่ยังรอตรวจ · paidSlips = สลิปที่การเงินยืนยันแล้ว
const n = v => Number(v) || 0
const list = v => Array.isArray(v) ? v.filter(s => s && typeof s === 'object') : []
const OK = 'ยืนยันแล้ว', WAIT = 'รอการเงินยืนยัน'

/** สลิปใบเดียวกันไหม: อ้างอิงตรง → ใช่ · อ้างอิงคนละเลข → ไม่ · ไม่มีอ้างอิง → ยอดและเวลาโอนตรงกัน */
export function sameSlip(a, b) {
  if (!a || !b) return false
  if (Math.abs(n(a.amount) - n(b.amount)) >= 1) return false
  if (a.ref && b.ref) return a.ref === b.ref
  return !a.paidAt || !b.paidAt || a.paidAt === b.paidAt || String(a.paidAt).slice(0, 10) === String(b.paidAt) || String(b.paidAt).slice(0, 10) === String(a.paidAt)
}
/** สลิปที่การเงินต้องตรวจตอนนี้ (เก่าก่อน) */
export const waitingSlips = b => b?.paymentVerifyStatus === WAIT ? [...list(b.slipsWait), ...(b.paymentSlip ? [b.paymentSlip] : [])] : []
/** สลิปที่ยืนยันแล้ว (รวมใบเก่าก่อนมี paidSlips) */
export function confirmedSlips(b) {
  const done = list(b?.paidSlips)
  return b?.paymentVerifyStatus === OK && b.paymentSlip && !done.some(s => sameSlip(s, b.paymentSlip)) ? [...done, b.paymentSlip] : done
}
export const slipSum = slips => Math.round(list(slips).reduce((s, x) => s + n(x.amount), 0) * 100) / 100

/** สลิปนี้การเงินยืนยันไปแล้วหรือยัง (ใบที่ยืนยันเองโดยไม่มีสลิป = เงินจองยอดนั้น) */
export function slipConfirmed(b, slip) {
  const done = confirmedSlips(b)
  if (done.some(s => sameSlip(s, slip))) return true
  return b?.paymentVerifyStatus === OK && !done.length && (!(n(slip?.amount) > 0) || Math.abs(n(slip.amount) - n(b.bookingDeposit)) < 1)
}
/** patch ใบจองเมื่อมีสลิปใหม่เข้ามา */
export function addSlipPatch(b, slip, today = '') {
  const wait = waitingSlips(b).filter(s => !sameSlip(s, slip)), done = confirmedSlips(b)
  return {
    paymentVerifyStatus: WAIT,
    paymentVerifyRequestedAt: b.paymentVerifyStatus === WAIT && b.paymentVerifyRequestedAt ? b.paymentVerifyRequestedAt : today,
    paymentSlip: slip,
    ...(wait.length || list(b.slipsWait).length ? { slipsWait: wait.slice(-10) } : {}),
    ...(done.length ? { paidSlips: done.slice(-20) } : {}),
  }
}
/** ยอดสลิปนี้ (หรือรวมทุกใบที่รอ/ที่เคยโอน) ตรงกับเงินจองหรือเงินดาวน์ไหม */
export function slipFits(b, slip) {
  const due = [n(b?.bookingDeposit), n(b?.down), n(b?.bookingDeposit) + n(b?.down)].filter(v => v > 0)
  const wait = slipSum(waitingSlips(b))
  return [n(slip?.amount), wait, wait + slipSum(confirmedSlips(b))].some(v => due.some(d => Math.abs(d - v) < 1))
}
/** ยกเลิกสลิปที่เพิ่งบันทึก: เอาออกเฉพาะใบนั้น ใบอื่นที่ตามมา/ที่ยืนยันแล้วไม่หาย · null = ไม่ต้องแก้ */
export function removeSlipPatch(b, slip, before = {}) {
  if (!b || !slip) return before
  const wait = waitingSlips(b)
  if (!wait.some(s => sameSlip(s, slip))) return null
  const rest = wait.filter(s => !sameSlip(s, slip))
  if (rest.length) return { paymentSlip: rest[rest.length - 1], slipsWait: rest.slice(0, -1) }
  const { paidSlips, ...back } = before
  return { ...back, ...(paidSlips !== undefined && !list(b.paidSlips).length ? { paidSlips } : {}) }
}
/** patch เมื่อการเงินกดยืนยัน — ย้ายสลิปที่รอทั้งหมดไปเป็นยืนยันแล้ว */
export function confirmSlipsPatch(b, today = '') {
  const wait = waitingSlips(b)
  return {
    paymentVerifyStatus: OK, paymentVerifiedAt: today,
    ...(wait.length ? { paidSlips: [...confirmedSlips(b), ...wait.map(s => ({ ...s, okAt: today }))].slice(-20), slipsWait: [] } : {}),
  }
}
/** "รับแล้ว ฿155,000 (2 ครั้ง)" — '' ถ้ามีไม่ถึง 2 ครั้ง */
export function paidSlipsText(b) {
  const done = confirmedSlips(b)
  return done.length > 1 ? `รับแล้ว ${slipSum(done).toLocaleString('en-US')} บาท (${done.length} ครั้ง)` : ''
}
/** (v1.0.2844) เงินที่ลูกค้าจ่ายมาแล้วจริง (ใช้ตอนถอนจอง): เงินจองในใบ หรือยอดสลิปที่การเงินยืนยันรวมกัน แล้วแต่ยอดไหนมากกว่า */
export const paidTotal = b => Math.max(n(b?.bookingDeposit), slipSum(confirmedSlips(b)))
