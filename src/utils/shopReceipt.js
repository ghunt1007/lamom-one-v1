// (v1.0.2957) 🧾 ใบเสร็จรับเงินที่ร้านออกให้ลูกค้า (เงินจอง/ดาวน์/ค่ารถ) → ใบจองของลูกค้าคนนั้น · ฟังก์ชันล้วน (เว็บ + LINE)
// เงินสด/รูดบัตรไม่มีสลิปโอน ใบเสร็จจึงเป็นหลักฐานเดียวที่ทำให้การเงินเห็นยอดในคิวตรวจ
import { addSlipPatch, waitingSlips, confirmedSlips } from './paySlips.js'

const n = v => Number(v) || 0
const near = (a, b) => Math.abs(n(a) - n(b)) < 1
const no = v => String(v || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()
export const PAY_BY = { cash: 'เงินสด', transfer: 'เงินโอน', card: 'บัตรเครดิต', cheque: 'เช็ค' }
export const RECEIPT_FOR = { deposit: 'เงินจอง', down: 'เงินดาวน์', car: 'ค่ารถ', gear: 'ของแต่ง', other: 'อื่นๆ' }

/**
 * ใบเสร็จ x กับใบจอง b → { patch, before, state }
 * state: 'dup' ใบเสร็จนี้เคยใส่แล้ว · 'linked' เงินก้อนเดียวกับสลิปที่มีอยู่ (ใส่เลขใบเสร็จให้ ไม่นับเงินซ้ำ) · 'queued' เข้าคิวให้การเงินยืนยัน
 */
export function receiptPlan(x, b, today = '') {
  const slips = [...confirmedSlips(b), ...waitingSlips(b)]
  if (x.no && slips.some(s => no(s.receiptNo) === no(x.no))) return { patch: {}, before: {}, state: 'dup' }
  const day = String(x.date || '').slice(0, 10)
  const fits = s => near(s.amount, x.amount) && !s.receiptNo && (!day || !s.paidAt || Math.abs(Date.parse(String(s.paidAt).slice(0, 10)) - Date.parse(day)) <= 7 * 864e5)
  const tag = s => ({ ...s, receiptNo: x.no })
  const pack = patch => ({ patch, before: Object.fromEntries(Object.keys(patch).map(k => [k, b[k] ?? null])) })
  const hit = slips.find(fits)
  if (hit) {
    if (!x.no) return { patch: {}, before: {}, state: 'dup' }
    const swap = s => s && near(s.amount, hit.amount) && s.paidAt === hit.paidAt && (s.ref || '') === (hit.ref || '') && !s.receiptNo ? tag(s) : s
    const patch = {}
    if (b.paymentSlip && swap(b.paymentSlip) !== b.paymentSlip) patch.paymentSlip = swap(b.paymentSlip)
    for (const k of ['paidSlips', 'slipsWait']) if (Array.isArray(b[k]) && b[k].some(s => swap(s) !== s)) patch[k] = b[k].map(swap)
    return { ...pack(patch), state: 'linked' }
  }
  // การเงินยืนยันเงินจองไว้แล้วโดยไม่มีสลิป และใบเสร็จเป็นเงินจองยอดเดียวกัน = ก้อนเดิม
  if (b.paymentVerifyStatus === 'ยืนยันแล้ว' && !slips.length && near(b.bookingDeposit, x.amount)) return { ...pack({ paymentSlip: { amount: x.amount, paidAt: day, via: 'receipt', receiptNo: x.no, by: x.by } }), state: 'linked' }
  const patch = addSlipPatch(b, { amount: x.amount, paidAt: day, bank: PAY_BY[x.by] || '', ref: '', toName: '', via: 'receipt', receiptNo: x.no, by: x.by }, today)
  return { ...pack(patch), state: 'queued' }
}
