// (v1.0.1932) แจ้งเตือนงานขายในหน้า CRM Dashboard: ใบเสนอที่ต้องตาม · ทดลองขับแล้วยังไม่มีใบเสนอ · ส่วนลดอนุมัติแล้วยังไม่ออกใบ
// ตัวเลขชุดเดียวกับข้อความ 09:00 / งานของฉันวันนี้ (ฟังก์ชันล้วน)
import { quoteFollowItems, tdNeedQuote } from './quoteQuestions.js'
import { approvedNoQuote } from './quoteLineCmd.js'
import { finApprovedNoBooking } from './finDocList.js'

export function crmSalesAlerts({ quotes = [], drives = [], negs = [], customers = [], bookings = [], today = '', finApps = null } = {}) {
  const out = []
  const qf = quoteFollowItems(quotes, today, { bookings: bookings || [], customers })
  if (qf.length) out.push({ type: 'warning', icon: '📄', nav: '/crm/quotation?status=chase', msg: `ใบเสนอราคาต้องตาม: ${qf.length} ใบ (ตกลงแล้วยังไม่จอง/ใกล้หมดอายุ/ส่งแล้วเงียบ)${(n => n ? ` · 🎯 แคมเปญจะหมดใน 3 วัน ${n} ใบ` : '')(qf.filter(q => q._why === 'promo').length)}` })
  const tq = tdNeedQuote(drives, quotes, today, { customers, bookings: bookings || [] })
  if (tq.length) out.push({ type: 'warning', icon: '🧾', nav: '/crm/my-day', msg: `ทดลองขับแล้ว (สนใจ) ยังไม่มีใบเสนอราคา: ${tq.length} ราย` })
  const dq = approvedNoQuote(negs, quotes, today)
  if (dq.length) out.push({ type: 'warning', icon: '💰', nav: '/crm/price-negotiation', msg: `ส่วนลดอนุมัติแล้ว ยังไม่ออกใบเสนอ: ${dq.length} ราย` })
  // (v1.0.2120) ไฟแนนซ์ผ่านแล้วยังไม่ทำใบจอง — ขึ้นบนสุด
  const fo = finApps ? finApprovedNoBooking(finApps, { bookings: bookings || [], customers, today }) : []
  if (fo.length) out.unshift({ type: 'warning', icon: '✅', nav: '/finance/application', msg: `ไฟแนนซ์ผ่านแล้ว ยังไม่ทำใบจอง: ${fo.length} ราย (${fo.slice(0, 3).map(x => String(x.a.custName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(/\s+/)[0]).join(', ')}${fo.length > 3 ? ' …' : ''})` })
  return out
}
