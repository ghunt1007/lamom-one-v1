// (v1.0.2990) ปุ่มก้าวถัดไปของลูกค้าที่ส่งเอกสารแล้ว — ใช้ร่วมกันหน้าโยนเอกสารและหน้าลูกค้า
// คืน { path, key, prefill } (เก็บ prefill ใน sessionStorage แล้วเปิดหน้านั้น) · { copy } · { call }
import { carWanted } from './carWanted.js'
import { customerFullName } from './customerPick.js'
import { finPlanFromCustomer } from './docReader.js'
import { finAppPrefillFromDoc, finDocsMissingText } from './finDocList.js'
import { slipBookingPrefill, finBookingPrefill, PAPER_BOOKING_KEY } from './paperBooking.js'

export const WORK_BTN = { book: '📝 ทำใบจอง', finance: '🏦 ยื่นไฟแนนซ์', retry: '🏦 ยื่นธนาคารอื่น', quote: '🧾 ทำใบเสนอ', docs: '📋 ข้อความขอเอกสาร', call: '📞 โทร' }

export function docWorkGo(r, { today = '', vehicles = [], staff = [], me = '' } = {}) {
  const c = r.c, file = { path: `/crm/customers?id=${encodeURIComponent(c.id)}` }
  if (r.step === 'book') {
    const vp = r.app ? null : r.fin ? finPlanFromCustomer(r.fin, c, { today }) : null, o = { vehicles, staff, today, me }
    const prefill = r.slip ? slipBookingPrefill(r.slip, c, o) : finBookingPrefill(r.app || { ...vp?.app, ...vp?.data }, c, o)
    return prefill ? { path: '/crm/bookings?fromDoc=1', key: PAPER_BOOKING_KEY, prefill } : file
  }
  if (r.step === 'finance' || r.step === 'retry') return { path: '/finance/application', key: 'lamom_finance_prefill', prefill: r.pre || finAppPrefillFromDoc(c, '', []) }
  if (r.step === 'quote') return { path: '/crm/quotation', key: 'lamom_quote_prefill', prefill: { customerId: c.id, customerName: customerFullName(c), phone: c.phone || '', email: c.email || '', lineId: c.lineId || '', interestedModel: carWanted(c) } }
  if (r.step === 'docs') return { copy: finDocsMissingText(r.miss || [], c.firstName || '') }
  return c.phone ? { call: true } : file
}
