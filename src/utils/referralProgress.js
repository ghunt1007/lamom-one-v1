// (v1.0.2958) 🤝 เพื่อนที่ถูกแนะนำมาจองหรือรับรถหรือยัง → รู้ทันทีว่าจ่ายค่าแนะนำได้หรือยัง (คิดจากใบจองจริง ไม่ต้องไปค้นเอง)
import { dmy } from './format.js'
const tel = v => { const d = String(v || '').replace(/\D/g, '').slice(-9); return d.length === 9 ? d : '' }
const key = s => String(s || '').toLowerCase().replace(/^\s*(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/[^a-z0-9ก-๙]/g, '')
const GONE = ['ถอนจอง', 'ยกเลิก']

/** → null (ยังไม่จอง) · { state: 'delivered' | 'booked' | 'gone', text, id, status } */
export function referralProgress(r, bookings = []) {
  const p = tel(r?.refereePhone), n = key(r?.referee), from = String(r?.submitDate || '').slice(0, 10)
  const live = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly)
  let hit = p ? live.filter(b => tel(b.phone) === p) : []
  // ไม่มีเบอร์: ชื่อ-นามสกุลเต็มตรงเท่านั้น
  if (!hit.length && !p && n.length >= 6 && /\s/.test(String(r?.referee || '').trim())) hit = live.filter(b => key(b.custName) === n)
  // ใบที่จองก่อนถูกแนะนำ = ไม่ใช่ผลจากการแนะนำ
  hit = hit.filter(b => !from || !b.bookingDate || String(b.bookingDate).slice(0, 10) >= from)
  const b = hit.find(x => x.status === 'ส่งมอบแล้ว') || hit.find(x => !GONE.includes(x.status)) || hit[0]
  if (!b) return null
  const no = b.bookingNo ? ` ${b.bookingNo}` : '', state = b.status === 'ส่งมอบแล้ว' ? 'delivered' : GONE.includes(b.status) ? 'gone' : 'booked'
  const day = String(b.actualDeliveryDate || b.deliveryDate || '').slice(0, 10)
  return { state, id: b.id, status: b.status, text: state === 'delivered' ? `✅ เพื่อนรับรถแล้ว${no}${day ? ` · ${dmy(day)}` : ''}` : state === 'gone' ? `❌ เพื่อน${b.status}${no}` : `📝 เพื่อนจองแล้ว${no} · ${b.status || 'รอรถ'}` }
}
/** ใครควรอยู่บนสุด: เพื่อนรับรถแล้วแต่ยังไม่จ่ายค่าแนะนำ */
export const referralReady = (r, bookings) => ['pending', 'qualified'].includes(r?.status) && referralProgress(r, bookings)?.state === 'delivered'
