// (v1.0.2998) 🚪 นัดลูกค้าที่ตรงกับวันที่โชว์รูมปิด → รู้ก่อนลูกค้ามาเก้อ
// ใช้ 3 ที่: โยนประกาศวันหยุดให้ AI (docLinks.js) · ถามใน LAMI/LINE "ใครนัดวันร้านปิด" · ฟังก์ชันล้วน
import { isOpenBooking } from './bookingStatus.js'

const day = v => String(v || '').slice(0, 10)
const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
const hm = v => { const m = String(v || '').match(/^(\d{1,2}):(\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '' }
const DONE = ['done', 'completed', 'cancelled', 'no_show', 'noshow']
const live = l => (l || []).filter(x => x && !x.deleted)

/** วันที่โชว์รูมปิดตั้งแต่วันนี้ → Map(วันที่ → ชื่อวันหยุด) */
export function closedDays(holidays = [], today = '') {
  return new Map(live(holidays).filter(h => h.showroomOpen === false && day(h.date) >= today).map(h => [day(h.date), String(h.name || 'วันหยุด').trim()]))
}

/** → [{ date, time, name, what, seller, phone }] เรียงตามวัน */
export function closedClash(days, { bookings = [], drives = [], appts = [] } = {}) {
  const on = v => days.has(day(v)), out = []
  for (const b of live(bookings)) if (isOpenBooking(b) && on(b.deliveryDate)) out.push({ date: day(b.deliveryDate), time: hm(b.deliveryTime), name: b.custName || b.customerName || 'ลูกค้า', what: 'ส่งมอบ', seller: b.salesName || '', phone: b.phone || '' })
  for (const t of live(drives)) if (!DONE.includes(t.status) && on(t.date)) out.push({ date: day(t.date), time: hm(t.time), name: t.customerName || 'ลูกค้า', what: 'ทดลองขับ', seller: t.staff || '', phone: t.phone || '' })
  for (const a of live(appts)) if (!DONE.includes(a.status) && on(a.date)) out.push({ date: day(a.date), time: hm(a.time), name: a.custName || 'ลูกค้า', what: 'มาโชว์รูม', seller: a.salesperson || '', phone: a.phone || '' })
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
}

export const clashLine = x => [`• ${dmy(x.date)}${x.time ? ` ${x.time} น.` : ''} ${x.what} ${x.name}`, x.seller && `เซลส์ ${x.seller}`].filter(Boolean).join(' · ')
const cut = (l, n = 10) => [...l.slice(0, n).map(clashLine), ...(l.length > n ? [`…และอีก ${l.length - n} นัด`] : [])]

/** ต่อท้ายผลบันทึกประกาศวันหยุด */
export const clashLines = l => l.length ? [`⚠️ มีนัดลูกค้าตรงวันที่ร้านปิด ${l.length} นัด — ควรโทรเลื่อน`, ...cut(l)] : []

/** แจ้งเซลส์เจ้าของนัดคนละครั้ง */
export function clashSellers(l) {
  const by = new Map()
  for (const x of l) if (x.seller) by.set(x.seller, [...(by.get(x.seller) || []), x])
  return [...by].slice(0, 20).map(([n, xs]) => ({ names: [n], type: 'calendar', title: `🚪 ร้านปิดตรงกับนัดลูกค้าของคุณ ${xs.length} นัด`, body: [...xs.slice(0, 5).map(clashLine), 'โทรเลื่อนนัดให้ลูกค้าก่อนครับ'].join('\n'), link: '/calendar' }))
}

/** "ใครนัดวันร้านปิด" · "นัดที่ตรงวันหยุดร้าน" */
export function closedDayAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/[?？]+$/, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|บ้าง|หน่อย|นะ)+$/, '')
  if (s.length < 8 || s.length > 45) return null
  const SHUT = '(?:วัน)?(?:ที่)?(?:ร้าน|โชว์รูม|เรา)(?:ปิด|หยุด)', HOL = 'วันหยุด(?:ของ)?(?:ร้าน|โชว์รูม)'
  return new RegExp(`^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน)?|นัด(?:ลูกค้า|ส่งมอบ)?(?:ไหน|ใคร)?)(?:ที่)?(?:มี)?(?:นัด(?:ส่งมอบ|ลูกค้า)?|รับรถ)?(?:ไว้)?(?:ตรง|ชน)?(?:กับ)?(?:ใน)?(?:${SHUT}|${HOL})(?:ไหม|มั้ย)?$`).test(s) ? { kind: 'closedday' } : null
}
export function closedDayAnswer({ holidays = [], bookings = [], drives = [], appts = [] } = {}, today = '') {
  const days = closedDays(holidays, today)
  if (!days.size) return { n: 0, text: '🚪 ยังไม่มีวันที่ตั้งว่าโชว์รูมปิด\n💡 โยนรูปประกาศวันหยุดให้ AI ระบบลงให้เอง' }
  const l = closedClash(days, { bookings, drives, appts }), next = [...days].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 5).map(([d, n]) => `${dmy(d)} ${n}`).join(' · ')
  return { n: l.length, text: [l.length ? `🚪 นัดลูกค้าตรงวันที่ร้านปิด ${l.length} นัด — ควรโทรเลื่อน` : '✅ ไม่มีนัดลูกค้าตรงวันที่ร้านปิด', ...cut(l, 15), `📅 วันปิด: ${next}`].join('\n') }
}
