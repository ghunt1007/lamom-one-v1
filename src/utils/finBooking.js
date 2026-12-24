// (v1.0.2781) 🏦 ผลไฟแนนซ์ → ใบจองของลูกค้าคนเดียวกัน
// เดิมผลอนุมัติ/ไม่ผ่าน (กดในหน้าไฟแนนซ์, โยนหนังสือแจ้งผล, พิมพ์ใน LINE/LAMI) บันทึกแค่ "ใบยื่น"
// ใบจองยังค้าง "รอผล" → งานวันนี้/ปฏิทิน/รายงาน 09:00 เตือนให้ตามผลไฟแนนซ์ที่ออกแล้ว
// ฟังก์ชันล้วน ใช้ทั้งเว็บและ LINE — ไม่แตะใบซื้อสด/ถอนจอง/ใบที่เลยขั้นไฟแนนซ์แล้ว
import { FIN_PASSED_STATUSES, isCashBooking } from './finance.js'
import { isCancelled, isDelivered } from './bookingStatus.js'
import { matchBankOption } from './finDocList.js'
import { openBookingsOf, bestCar } from './bookingMatch.js'

const DAY = /^\d{4}-\d{2}-\d{2}/
const EARLY = ['', 'รอส่ง', 'รอผล']
export const FIN_BOOKING_FIELDS = ['bookingNo', 'custName', 'customerId', 'phone', 'custPhone', 'status', 'finStatus', 'financeCo', 'approveDate', 'signDate', 'submitDate', 'financeAmount', 'installments', 'interestRate', 'monthly', 'contractNo', 'firstDueDate', 'brand', 'model', 'variant', 'finRecheck', 'rightsOnly', 'deleted']
const sameBank = (a, b) => !a || !b || String(a).trim() === String(b).trim() || !!matchBankOption(a, [b]) || !!matchBankOption(b, [a])
const tel = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
const sameCust = (a, b) => (a.customerId && b.customerId) ? a.customerId === b.customerId : !!tel(a.phone) && tel(a.phone) === tel(b.phone)

/** ใบจองของใบยื่นนี้: ผูกไว้ตรงๆ → ใบที่ยังไม่ปิดของลูกค้าคนเดียวกัน */
export function bookingOfFinApp(app = {}, c = {}, bookings = []) {
  const live = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly)
  const linked = app?.bookingId ? live.find(b => b.id === app.bookingId && !isCancelled(b)) : null // ใบเดิมถอนไปแล้ว → หาใบใหม่ของลูกค้าคนเดียวกัน (v1.0.2795)
  if (linked) return linked
  const mine = openBookingsOf({ customerId: app?.customerId || c?.id, phone: app?.phone || c?.phone }, live)
  // (v1.0.2839) จองหลายคัน: ใบที่ใช้ไฟแนนซ์เจ้านี้/ยอดจัดเท่ากันมาก่อน แล้วดูว่ารุ่นตรงใบยื่นไหม
  const near = b => (app?.bank && b.financeCo && sameBank(b.financeCo, app.bank) ? 2 : 0) + (Number(app?.loanAmount) > 0 && Math.abs(Number(app.loanAmount) - Number(b.financeAmount)) < 1 ? 1 : 0)
  return bestCar(mine.length > 1 ? [...mine].sort((x, y) => near(y) - near(x)) : mine, app?.vehicle)
}

/** result: approved | rejected | submitted · คืน { booking, patch, before } หรือ null (ไม่ต้องแก้ใบจอง) */
export function finBookingPlan(result, app = {}, { c = {}, bookings = [], apps = [], today = '', now = new Date().toISOString() } = {}) {
  if (!['approved', 'rejected', 'submitted'].includes(result)) return null
  const b = bookingOfFinApp(app, c, bookings)
  if (!b || isCancelled(b) || isDelivered(b) || isCashBooking(b)) return null
  const fin = String(b.finStatus || '').trim(), bank = String(app?.bank || '').trim()
  const patch = {}
  if (result === 'approved') {
    const signed = DAY.test(app?.signedDate || '') && (sameBank(b.financeCo, bank) || fin !== 'ผ่าน') // (v1.0.2864)
    if ([...EARLY, 'ไม่ผ่าน', ...(signed || app?.poDate ? ['รอเซ็นต์', 'รอเซ็นสัญญา', 'รอโยกหัว'] : [])].includes(fin)) patch.finStatus = 'ผ่าน'
    if (!DAY.test(b.approveDate || '') && today) patch.approveDate = today
    if (signed && (!DAY.test(b.signDate || '') || b.signDate > String(app.signedDate).slice(0, 10))) patch.signDate = String(app.signedDate).slice(0, 10)
    if (bank && (!b.financeCo || (fin !== 'ผ่าน' && !sameBank(b.financeCo, bank)))) patch.financeCo = bank
    const short = (Number(b.financeAmount) || 0) - (Number(app?.approvedLoan) || 0), lessLoan = Number(app?.approvedLoan) > 0 && short >= 1000
    if (fin === 'ผ่าน' && !sameBank(b.financeCo, bank)) { // (v1.0.2838) ใบจองใช้อีกเจ้าที่ผ่านไปแล้ว: เจ้านี้ให้น้อย → ไม่เตือน · เจ้านี้ให้ครบแต่เจ้าเดิมให้ไม่เต็ม → ชวนเปลี่ยน
      if (b.finRecheck && !lessLoan) patch.finRecheck = `${bank} อนุมัติด้วย ส่วน ${b.financeCo} ยังติด: ${String(b.finRecheck).split(' — ')[0]} — คุยลูกค้าว่าจะใช้เจ้าไหน แล้วแก้ช่องบริษัทไฟแนนซ์`
    } else if (lessLoan) { // (v1.0.2835) ยอดจัดในใบจองเกินที่ไฟแนนซ์ให้
      const t = `ไฟแนนซ์ให้ยอดจัด ฿${Number(app.approvedLoan).toLocaleString('en-US')} ต่ำกว่าในใบจอง ฿${short.toLocaleString('en-US')} — คุยลูกค้าเพิ่มดาวน์ แล้วแก้เงินดาวน์ในใบจอง`
      if (b.finRecheck !== t) patch.finRecheck = t
    } else if (b.finRecheck) patch.finRecheck = '' // อนุมัติรอบใหม่หลังเปลี่ยนรุ่น/ยอด
    // (v1.0.2859) เจ้าที่ใบจองใช้: เติมยอดจัด/งวด/ดอกเบี้ย/ค่างวดที่ใบจองยังว่าง (เอกสารขายใช้ช่องพวกนี้) ไม่ทับของเดิม
    if (sameBank(b.financeCo, bank)) {
      const fill = { financeAmount: app?.approvedLoan || app?.loanAmount, installments: app?.tenure, interestRate: app?.rate, monthly: app?.monthlyPayment }
      for (const [k, v] of Object.entries(fill)) if (!(Number(b[k]) > 0) && Number(v) > 0) patch[k] = Number(v)
      for (const k of ['contractNo', 'firstDueDate']) if (app?.[k] && b[k] !== app[k]) patch[k] = app[k] // (v1.0.2954)
    }
  } else if (FIN_PASSED_STATUSES.includes(b.status) || fin === 'ผ่าน') return null
  else if (result === 'rejected') {
    // ยังยื่นธนาคารอื่นค้างอยู่/ผ่านแล้ว หรือใบจองใช้ไฟแนนซ์เจ้าอื่น → ใบจองยังไม่ใช่ "ไม่ผ่าน"
    if (!EARLY.includes(fin) || !sameBank(b.financeCo, bank)) return null
    if ((apps || []).some(a => a && !a.deleted && a.id !== app.id && ['submitted', 'pending', 'approved'].includes(a.status) && ((app.bookingId && a.bookingId === app.bookingId) || sameCust({ customerId: app.customerId || c?.id, phone: app.phone || c?.phone }, a)))) return null
    patch.finStatus = 'ไม่ผ่าน'
    if (bank && !b.financeCo) patch.financeCo = bank
  } else {
    if (['', 'รอส่ง', 'ไม่ผ่าน'].includes(fin)) patch.finStatus = 'รอผล'
    if ((!DAY.test(b.submitDate || '') || fin === 'ไม่ผ่าน') && today) patch.submitDate = today
    if (bank && (!b.financeCo || fin === 'ไม่ผ่าน') && b.financeCo !== bank) patch.financeCo = bank
  }
  if (!Object.keys(patch).length) return null
  patch.finResultAt = now // การซิงก์ Sheet จะไม่ย้อนเป็น "รอผล" (bookingImport.js)
  const m0 = Number(b.monthly) || 0, m1 = Number(app?.monthlyPayment) || 0
  const monthlyDiff = result === 'approved' && m0 > 0 && m1 > 0 && Math.abs(m0 - m1) >= 50 && sameBank(b.financeCo, bank) ? { from: m0, to: m1 } : null
  return { booking: b, patch, before: Object.fromEntries(Object.keys(patch).map(k => [k, b[k] ?? ''])), ...(monthlyDiff ? { monthlyDiff } : {}) }
}

// (v1.0.2794) ยื่นไฟแนนซ์ก่อนจอง (ใบยื่นมีผลแล้ว/รอผลอยู่) → ใบจองที่เพิ่งสร้างต้องรู้ด้วย ไม่งั้นเตือนให้ส่งเคส/ตามผลซ้ำ
const NEW_BOOKING_DAYS = 120
/** ใบยื่นของลูกค้าคนนี้ที่ยังไม่ผูกใบจองอื่น: อนุมัติแล้วก่อน แล้วค่อยใบที่รอผล · ใบล่าสุดก่อน */
export function finAppForNewBooking(b = {}, apps = [], today = '', gone = new Set()) {
  const day = a => String(a.approvedDate || a.submittedDate || '').slice(0, 10)
  const old = DAY.test(today) ? new Date(Date.parse(today + 'T00:00:00Z') - NEW_BOOKING_DAYS * 864e5).toISOString().slice(0, 10) : ''
  return (apps || []).filter(a => a && !a.deleted && ['approved', 'submitted', 'pending'].includes(a.status) && (!a.bookingId || a.bookingId === b.id || gone.has(a.bookingId)) && sameCust(a, b) && sameBank(b.financeCo, a.bank) && (!DAY.test(day(a)) || !old || day(a) >= old))
    .sort((x, y) => (y.status === 'approved') - (x.status === 'approved') || day(y).localeCompare(day(x)))[0] || null
}
/** คืน { app, plan } — plan null = ใบจองไม่ต้องแก้ (แค่ผูกใบยื่น) · null = ไม่มีใบยื่น */
/** gone = รหัสใบจองที่ถอน/ลบไปแล้ว (ใบยื่นของใบนั้นย้ายมาใบใหม่ได้) */
export function newBookingFinPlan(b, apps, { today = '', gone, now = new Date().toISOString() } = {}) {
  if (!b?.id || b.rightsOnly || isCancelled(b) || isDelivered(b) || isCashBooking(b)) return null
  const app = finAppForNewBooking(b, apps, today, gone)
  if (!app) return null
  const ok = app.status === 'approved', on = String((ok ? app.approvedDate : app.submittedDate) || '').slice(0, 10)
  return { app, plan: finBookingPlan(ok ? 'approved' : 'submitted', { ...app, bookingId: b.id }, { bookings: [b], today: DAY.test(on) ? on : today, now }) }
}

export function finBookingLine(plan) {
  if (!plan) return ''
  const st = plan.patch.finStatus
  return `📝 ใบจอง ${plan.booking.bookingNo || ''} ${st ? `ช่องไฟแนนซ์เป็น "${st}" แล้ว` : `เติม${plan.patch.signDate ? 'วันเซ็นสัญญา' : 'ข้อมูลไฟแนนซ์'}แล้ว`}${plan.patch.financeCo ? ` (${plan.patch.financeCo})` : ''} — แก้ใน Google Sheet ให้ตรงด้วย` + (plan.monthlyDiff ? `\n⚠️ ค่างวดที่ไฟแนนซ์ให้ ฿${Math.round(plan.monthlyDiff.to).toLocaleString('en-US')} ไม่เท่าในใบจอง ฿${Math.round(plan.monthlyDiff.from).toLocaleString('en-US')} — แจ้งลูกค้าก่อนนัดเซ็นสัญญา` : '')
}
