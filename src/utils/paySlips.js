// (v1.0.2840) 💸 ลูกค้าโอนหลายครั้ง (เงินจอง แล้วค่อยเงินดาวน์ หรือแบ่งโอน) ในใบจองใบเดียว
// เดิมใบจองจำได้สลิปเดียว: การเงินยืนยันเงินจองแล้ว สลิปเงินดาวน์ที่ตามมาไม่เข้าคิวตรวจ และสลิปใหม่ทับสลิปที่ยังไม่ได้ตรวจ
// ฟิลด์ใบจอง: paymentSlip = สลิปล่าสุด · slipsWait = สลิปก่อนหน้าที่ยังรอตรวจ · paidSlips = สลิปที่การเงินยืนยันแล้ว
import { dmy } from './format.js'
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
    ...(b.payReject ? { payReject: null } : {}),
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
    paymentVerifyStatus: OK, paymentVerifiedAt: today, ...(b?.payReject ? { payReject: null } : {}),
    ...(wait.length ? { paidSlips: [...confirmedSlips(b), ...wait.map(s => ({ ...s, okAt: today }))].slice(-20), slipsWait: [] } : {}),
  }
}
/** (v1.0.2847) การเงินไม่พบเงินเข้า → เอาสลิปที่รอออกจากคิว บอกเซลส์ · เงินก้อนที่ยืนยันไปแล้วยังอยู่ */
export function rejectSlipsPatch(b, today = '', reason = '') {
  const done = confirmedSlips(b), amount = slipSum(waitingSlips(b)) || n(b?.bookingDeposit)
  return {
    paymentVerifyStatus: done.length ? OK : 'ไม่พบยอดโอน', paymentSlip: done.length ? done[done.length - 1] : null, slipsWait: [],
    payReject: { at: today, amount, reason: String(reason || '').trim().slice(0, 200) },
  }
}
/** "การเงินไม่พบยอดโอน 5,000 บาท (เหตุผล)" — '' ถ้าไม่มี */
export const rejectText = b => b?.payReject ? `การเงินไม่พบยอดโอน ${n(b.payReject.amount).toLocaleString('en-US')} บาท${b.payReject.reason ? ` (${b.payReject.reason})` : ''}` : ''
/** "รับแล้ว ฿155,000 (2 ครั้ง)" — '' ถ้ามีไม่ถึง 2 ครั้ง */
export function paidSlipsText(b) {
  const done = confirmedSlips(b)
  return done.length > 1 ? `รับแล้ว ${slipSum(done).toLocaleString('en-US')} บาท (${done.length} ครั้ง)` : ''
}
/** (v1.0.2844) เงินที่ลูกค้าจ่ายมาแล้วจริง (ใช้ตอนถอนจอง): เงินจองในใบ หรือยอดสลิปที่การเงินยืนยันรวมกัน แล้วแต่ยอดไหนมากกว่า */
export const paidTotal = b => Math.max(n(b?.bookingDeposit), slipSum(confirmedSlips(b)))

// (v1.0.2848) ย้ายไปจองใบใหม่ → เงินที่จ่ายไว้ตามไปใบใหม่ ไม่ใช่เปิดเรื่องคืนเงิน
/** patch ของใบใหม่ (nb) · เงินที่ยืนยันแล้ว/สลิปที่รอตรวจของใบเก่า (o) ย้ายไปด้วย */
export function moveMoneyPatch(o, nb) {
  const from = o?.bookingNo || '', tag = s => ({ ...s, from: s.from || from })
  let done = confirmedSlips(o).map(tag)
  if (!done.length && o?.paymentVerifyStatus === OK && n(o.bookingDeposit) > 0) done = [tag({ amount: n(o.bookingDeposit), paidAt: String(o.paymentVerifiedAt || '').slice(0, 10) })]
  const add = (base, more) => [...base, ...more.filter(s => !base.some(x => sameSlip(x, s) && (x.from || '') === (s.from || '')))]
  const paid = add(confirmedSlips(nb), done), wait = add(waitingSlips(nb), waitingSlips(o).map(tag))
  const out = { movedFrom: from }
  if (!n(nb?.bookingDeposit) && n(o?.bookingDeposit) > 0) out.bookingDeposit = n(o.bookingDeposit)
  if (paid.length) out.paidSlips = paid.slice(-20)
  if (wait.length) Object.assign(out, { paymentVerifyStatus: WAIT, paymentVerifyRequestedAt: nb?.paymentVerifyRequestedAt || o.paymentVerifyRequestedAt || '', paymentSlip: wait[wait.length - 1], slipsWait: wait.slice(0, -1) })
  else if (paid.length) Object.assign(out, { paymentVerifyStatus: OK, paymentVerifiedAt: nb?.paymentVerifiedAt || o.paymentVerifiedAt || '', paymentSlip: paid[paid.length - 1] })
  return out
}

/**
 * (v1.0.2857) ใบที่ถอนไปแล้วเปิดกลับมาใหม่ → ล้างเรื่องคืนเงินเก่า · เงินที่คืนลูกค้าหรือย้ายไปใบอื่นแล้วไม่นับว่ารับไว้ในใบนี้อีก
 * ไม่งั้นเอกสารจะหักเงินที่ไม่มีอยู่จริง และถ้าถอนอีกรอบระบบจะคิดว่าคืนเงินแล้ว
 */
export function reopenPatch(b, newStatus) {
  if (b?.status !== 'ถอนจอง' || !newStatus || ['ถอนจอง', 'ยกเลิก'].includes(newStatus)) return {}
  const refunded = b.refundStatus === 'คืนเงินแล้ว' || String(b.depositRefunded || '').trim().toUpperCase() === 'Y'
  const moved = b.moveMoney === false && !!b.newBookingNo // moveMoney() ตั้งเป็น false หลังย้ายสำเร็จ
  return {
    refundStatus: '', depositRefunded: '', refundAmount: 0, refundDeduct: 0, refundedAt: '', newBookingNo: '', moveMoney: null,
    ...(refunded || moved ? { paymentVerifyStatus: '', paymentVerifiedAt: '', paymentSlip: null, slipsWait: [], paidSlips: [] } : {}),
  }
}

/** (v1.0.2963) วิธีจ่ายที่ AI อ่านได้ → card | cheque | cashier | '' (โอน/ไม่บอก) */
export function payMethod(v = '') {
  const s = String(v || '').toLowerCase()
  return /cashier|แคชเชียร์|ดราฟ|draft/.test(s) ? 'cashier' : /cheque|check|เช็ค/.test(s) ? 'cheque' : /card|บัตร|edc/.test(s) ? 'card' : ''
}
/**
 * (v1.0.2858) ผู้รับเงินในสลิปเป็นบัญชีบุคคล (นาย/นาง/น.ส./MR…) ไม่ใช่บัญชีบริษัท และไม่ใช่ตัวลูกค้าเอง → ข้อความเตือน · '' = ปกติ/ไม่เห็นชื่อผู้รับ
 * กันลูกค้าโอนผิดบัญชีหรือโอนเข้าบัญชีส่วนตัว
 * (v1.0.2963) + เช็ค/แคชเชียร์เช็ค/รูดบัตร ต้องตรวจยอดเข้าก่อน
 */
export function slipPayeeWarn(slip, custName = '') {
  const how = slip?.method, on = /^\d{4}-/.test(String(slip?.paidAt || '')) ? dmy(String(slip.paidAt).slice(0, 10)) : ''
  if (how === 'cheque') return `⚠️ จ่ายด้วยเช็ค${on ? ` ลงวันที่ ${on}` : ''} รอธนาคารเคลียร์เงินเข้าบัญชีก่อนค่อยยืนยันยอด`
  if (how === 'cashier') return '⚠️ แคชเชียร์เช็ค นำเข้าบัญชีและเช็กกับธนาคารผู้ออกก่อนยืนยันยอด'
  if (how === 'card') return '⚠️ รูดบัตร เทียบยอดกับเครื่องรูดบัตรก่อนยืนยัน'
  const to = String(slip?.toName || '').trim()
  if (!/^(?:นาย|นาง|น\.\s*ส\.|คุณ|mrs?\b|ms\b|miss\b)/i.test(to) || /บริษัท|บจก|บมจ|หจก|จำกัด|co\.|ltd|company/i.test(to)) return ''
  const bare = v => String(v || '').replace(/^\s*(?:นางสาว|นาย|นาง|น\.\s*ส\.|คุณ|mrs?\b\.?|ms\b\.?|miss\b)\s*/i, '').replace(/[*x.…\s]/gi, '').toLowerCase()
  const a = bare(to), c = bare(custName)
  if (a && c && (c.startsWith(a) || a.startsWith(c))) return ''
  return `⚠️ โอนเข้าบัญชีบุคคล "${to}" ไม่ใช่บัญชีบริษัท ตรวจก่อนยืนยัน`
}
