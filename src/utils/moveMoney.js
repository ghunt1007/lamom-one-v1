// (v1.0.2848) ถอนใบเก่าเพื่อย้ายไปจองใบใหม่ → ย้ายเงินที่จ่ายไว้ไปใบใหม่ · ใบใหม่ยังไม่เข้าแอป = จำไว้ (moveMoney) แล้วย้ายให้ตอนใบใหม่เข้ามา
import { listDocs, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { moveMoneyPatch } from './paySlips.js'

const no = v => String(v || '').toLowerCase().replace(/[\s\-_/.]/g, '')
/** ใบเก่าที่ถอนไว้และรอย้ายเงินมาใบ nb (ฟังก์ชันล้วน) */
export const movedInto = (rows, nb) => (rows || []).filter(o => o && !o.deleted && o.moveMoney === true && o.id !== nb?.id && o.status === 'ถอนจอง' && (!no(o.newBookingNo) || no(o.newBookingNo) === no(nb?.bookingNo)))

/** ย้ายเงินใบ o → nb (แก้ทั้งสองใบ) */
export async function moveMoney(o, nb) {
  const patch = moveMoneyPatch(o, nb)
  await updateDocData('bookings', nb.id, { ...patch, __fromSheet: true })
  Object.assign(nb, patch)
  const old = { moveMoney: false, newBookingNo: nb.bookingNo || o.newBookingNo || '', ...(o.paymentVerifyStatus === 'รอการเงินยืนยัน' ? { paymentVerifyStatus: '', paymentSlip: null, slipsWait: [] } : {}) }
  await updateDocData('bookings', o.id, { ...old, __fromSheet: true })
  Object.assign(o, old)
  return patch
}
/** เรียกหลังใบจองใหม่เข้าแอป · ไม่ throw */
export async function carryMovedMoney(nb) {
  if (!nb?.id || !nb.customerId || nb.rightsOnly) return 0
  try {
    const rows = await listDocs('bookings', [...companyScopeFilters(), ['customerId', '==', nb.customerId]], 'createdAt', 'desc', 20)
    const cur = rows.find(x => x.id === nb.id) || nb, olds = movedInto(rows, cur)
    for (const o of olds) await moveMoney(o, cur)
    return olds.length
  } catch { return 0 }
}
