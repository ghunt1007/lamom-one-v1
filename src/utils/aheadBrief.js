// (v1.0.1059) "พรุ่งนี้มีอะไรบ้าง" / "สัปดาห์นี้มีอะไรบ้าง" / "สรุปงาน 7 วันข้างหน้า" → LAMI สรุปนัดติดตามและนัดส่งมอบล่วงหน้ารายวันทันที
// นับเฉพาะลูกค้า/ใบจองที่ผู้ใช้มองเห็น (เหมือน "วันนี้มีอะไรบ้าง") · ฟังก์ชันล้วน ทดสอบได้
import { isOpenBooking } from './bookingStatus.js'
import { dmy } from './format.js'

const isDate = d => /^\d{4}-\d{2}-\d{2}/.test(d || '')
const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const WHEN = '(พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้|สัปดาห์หน้า|อาทิตย์หน้า|7\\s*วัน(?:ข้างหน้า|นี้)?)'
const Q1 = new RegExp(WHEN + '\\s*(?:ฉัน|ผม|หนู|เรา)?\\s*(?:มี|ต้อง)\\s*(?:อะไร|งานอะไร|ทำอะไร|นัดอะไร|นัดกี่|นัดไหม|งานไหม)')
// (v1.0.1108) "ฉันมีนัดอะไรพรุ่งนี้" (วันไว้ท้าย)
const Q3 = new RegExp('^(?:ฉัน|ผม|หนู|เรา)?\\s*(?:มี|ต้อง)\\s*(?:อะไร|งานอะไร|ทำอะไร|นัดอะไร|นัด)\\s*(?:บ้าง)?\\s*' + WHEN + '$')
const Q2 = new RegExp('^(?:ช่วย)?(?:สรุป|ดู|ขอดู)?\\s*(?:งาน|ตาราง|ตารางงาน|นัดหมาย|นัด|คิว)?\\s*(?:ของ)?(?:ฉัน|ผม|หนู|เรา)?\\s*' + WHEN + '$')

export function addDays(ymd, n) {
  const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const dm = ymd => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`
// (v1.0.1090) ปีตามที่ตั้งไว้ (พ.ศ./ค.ศ.) เหมือนคำตอบอื่นของ LAMI
const dmyOf = ymd => dmy(ymd)
const dow = ymd => DOW[new Date(ymd + 'T00:00:00Z').getUTCDay()]

// (v1.0.2951) นัดตามวันที่/ช่วง: "นัด 31/12" · "วันที่ 31 มีนัดไหม" · "ปีใหม่มีนัดใครไหม" · "นัดเดือนหน้า"
const SPAN = '(?:วันที่)?(\\d{1,2})(?:/(\\d{1,2})(?:/\\d{2,4})?)?|((?:ช่วง|วันหยุด)*(?:ปีใหม่|สิ้นปี))|(เดือนหน้า)'
const SP1 = new RegExp(`^(?:ขอดู|ดู|เช็ค|เช็ก)?(?:ตารางนัด|ตารางงาน|นัดหมาย|นัด|คิว)(?:ของ)?(?:ฉัน|ผม|หนู|เรา)?(?:ช่วง)?(?:${SPAN})(?:มี(?:ใคร|อะไร|กี่คน|กี่นัด))?$`)
const SP2 = new RegExp(`^(?:${SPAN})(?:ฉัน|ผม|หนู|เรา)?มี(?:นัด|คิว)(?:กับ)?(?:ใคร|อะไร|กี่คน|กี่นัด|ไหน)?(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า)?$`)
export function parseSpanAsk(q) {
  const z = String(q || '').replace(/[?？\s]+/g, '').replace(/(?:บ้าง|ครับ|ค่ะ|คะ)+$/, '')
  if (!z || z.length > 40) return null
  const m = z.match(SP1) || z.match(SP2)
  if (!m) return null
  if (m[3]) return { mode: 'span', newYear: true }
  if (m[4]) return { mode: 'span', nextMonth: true }
  const day = Number(m[1]), month = m[2] ? Number(m[2]) : 0
  if (day < 1 || day > 31 || month > 12 || (m[2] && !month) || (!m[2] && !z.includes('วันที่'))) return null
  return { mode: 'span', day, ...(month ? { month } : {}) }
}
/** ช่วงวันของคำถาม → { from, to, label } */
export function spanRange(spec, today) {
  const y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7)), p = n => String(n).padStart(2, '0')
  const last = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate()
  if (spec.newYear) { const yy = today.slice(5) <= '01-03' ? y - 1 : y; return { from: `${yy}-12-30`, to: `${yy + 1}-01-03`, label: 'ช่วงปีใหม่' } }
  const ny = mo === 12 ? y + 1 : y, nm = mo === 12 ? 1 : mo + 1
  if (spec.nextMonth) return { from: `${ny}-${p(nm)}-01`, to: `${ny}-${p(nm)}-${p(last(ny, nm))}`, label: 'เดือนหน้า' }
  let yy = y, mm = spec.month || mo
  if (!spec.month && spec.day < Number(today.slice(8, 10))) { yy = ny; mm = nm }
  else if (spec.month && mo - spec.month >= 6) yy = y + 1 // ถาม 5/1 ตอนปลายปี = ปีหน้า
  else if (spec.month && spec.month - mo >= 9) yy = y - 1
  const d = `${yy}-${p(mm)}-${p(Math.min(spec.day, last(yy, mm)))}`
  return { from: d, to: d, label: 'วันที่' }
}

// คืน null ถ้าไม่ใช่ · { mode: 'tomorrow' | 'week' | 'nextweek' | 'span' }
export function parseAheadSpec(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:บ้าง|ครับ|ค่ะ|คะ)+$/, '').trim()
  if (!s || s.length > 60) return null
  { const sp = parseSpanAsk(s); if (sp) return sp }
  // (v1.0.1118) "ช่วยสรุปลูกค้าที่ต้องตามสัปดาห์นี้" = นัดติดตามล่วงหน้า
  const fu = s.match(new RegExp('^(?:ช่วย)?\\s*(?:สรุป|ดู|ขอดู)?\\s*(?:ลูกค้า|นัด)\\s*(?:ที่)?\\s*(?:ฉัน|ผม|หนู|เรา)?\\s*(?:ต้อง|ควร)\\s*(?:ตาม|โทร)(?:หา)?\\s*' + WHEN + '$'))
  if (fu) return { mode: modeOf(fu[1]) }
  if (/โทร|ตาม(?!ที่)|ติดต่อ|ยอด|เป้า|ทีม|เซลส์|ใคร|ส่งมอบ|ลูกค้า|ลีด|สต็อก|ค่าคอม|รายได้|รถ\s*(?:ที่)?\s*(?:เข้า|ใหม่|มา)/.test(s)) return null
  const m = s.match(Q1) || s.match(Q2) || s.match(Q3)
  if (!m || s === m[1]) return null // พิมพ์แค่ "พรุ่งนี้" เฉยๆ ไม่นับเป็นคำถาม
  return { mode: modeOf(m[1]) }
}
const modeOf = w => w === 'พรุ่งนี้' ? 'tomorrow' : /^(?:สัปดาห์|อาทิตย์)หน้า$/.test(w) ? 'nextweek' : 'week'

// (v1.0.3217) appts/drives = นัดเข้าโชว์รูม + นัดทดลองขับ (เดิม LAMI นับแค่นัดโทรกับส่งมอบ ขณะที่ LINE "นัดสัปดาห์นี้" นับครบ)
export function aheadStats({ customers = [], followups = [], bookings = [], appts = [], drives = [], today, mode = 'week', spec = null }) {
  const vis = new Map(), byBooking = new Map()
  customers.forEach(c => { if (!c || c.deleted) return; vis.set(c.id, c); if (c.bookingId) byBooking.set(c.bookingId, c) })
  // (v1.0.1118) สัปดาห์หน้า = จันทร์–อาทิตย์ถัดไป
  const dw = new Date(today + 'T00:00:00Z').getUTCDay()
  const span = mode === 'span' && spec ? spanRange(spec, today) : null
  const from = span ? span.from : mode === 'tomorrow' ? addDays(today, 1) : mode === 'nextweek' ? addDays(today, ((8 - dw) % 7) || 7) : today
  const to = span ? span.to : mode === 'tomorrow' ? from : addDays(from, 6)
  const pend = followups.filter(f => f && !f.deleted && f.status === 'pending' && vis.has(f.customerId) && isDate(f.dueDate))
  const bks = bookings.filter(b => b && !b.deleted && (byBooking.has(b.id) || vis.has(b.customerId)) && (isOpenBooking(b) || b.status === 'ตัดตัวเลขรอส่งมอบ') && isDate(b.deliveryDate))
  const custName = f => { const c = vis.get(f.customerId); return [c?.firstName, c?.lastName].filter(Boolean).join(' ') || f.customerName || 'ลูกค้า' }
  const openAppts = (appts || []).filter(a => a && !a.deleted && ['scheduled', 'confirmed', ''].includes(a.status || ''))
  const openDrives = (drives || []).filter(t => t && !t.deleted && ['scheduled', 'confirmed', ''].includes(t.status || ''))
  const days = []
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const fu = pend.filter(f => f.dueDate.slice(0, 10) === d), dl = bks.filter(b => String(b.deliveryDate).slice(0, 10) === d)
    const ap = openAppts.filter(a => String(a.date || '').slice(0, 10) === d), dr = openDrives.filter(t => String(t.date || '').slice(0, 10) === d)
    days.push({ date: d, followups: fu.length, fuNames: fu.map(custName), deliveries: dl.length, delivNames: dl.map(b => b.custName || b.customerName || 'ลูกค้า'),
      appts: ap.length + dr.length, apptNames: [...ap.map(a => a.custName || a.customerName || 'ลูกค้า'), ...dr.map(t => `${t.customerName || t.custName || 'ลูกค้า'} (ทดลองขับ)`)] })
  }
  return {
    mode, from, to, days, label: span?.label || '',
    followups: days.reduce((t, x) => t + x.followups, 0), deliveries: days.reduce((t, x) => t + x.deliveries, 0), appts: days.reduce((t, x) => t + x.appts, 0),
    overdue: pend.filter(f => f.dueDate.slice(0, 10) < today).length,
  }
}

const some = (list, n) => list.slice(0, n).join(', ') + (list.length > n ? ` +${list.length - n}` : '')

export function aheadBriefText(s) {
  const tm = s.mode === 'tomorrow'
  const one = s.mode === 'span' && s.from === s.to, span = s.mode === 'span'
  const lines = [span ? `🗓️ นัด${s.label} ${one ? dmyOf(s.from) : `${dmyOf(s.from)} – ${dmyOf(s.to)}`}` : tm ? `🗓️ งานพรุ่งนี้ ${dow(s.from)} ${dmyOf(s.from)}` : `🗓️ งาน${s.mode === 'nextweek' ? 'สัปดาห์หน้า' : ' 7 วันข้างหน้า'} ${dmyOf(s.from)} – ${dmyOf(s.to)}`]
  if (tm) {
    const d = s.days[0]
    lines.push(d.followups ? `📞 นัดติดตาม ${d.followups} นัด — ${some(d.fuNames, 6)}` : '📞 ยังไม่มีนัดติดตาม')
    if (d.appts) lines.push(`🏬 ลูกค้านัดเข้าร้าน/ทดลองขับ ${d.appts} นัด — ${some(d.apptNames, 6)}`)
    if (d.deliveries) lines.push(`🚗 ส่งมอบ ${d.deliveries} คัน — ${some(d.delivNames, 6)}`)
  } else {
    lines.push(`รวม 📞 นัดติดตาม ${s.followups} นัด${s.appts ? ` · 🏬 ลูกค้านัดเข้าร้าน ${s.appts} นัด` : ''} · 🚗 ส่งมอบ ${s.deliveries} คัน`)
    s.days.filter(d => d.followups || d.deliveries || d.appts).forEach(d => {
      const parts = [d.followups ? `📞 ${d.followups} นัด (${some(d.fuNames, 3)})` : '', d.appts ? `🏬 ${d.appts} นัด (${some(d.apptNames, 3)})` : '', d.deliveries ? `🚗 ส่งมอบ ${d.deliveries} คัน (${some(d.delivNames, 3)})` : ''].filter(Boolean)
      lines.push(`• ${dow(d.date)} ${dm(d.date)} — ${parts.join(' · ')}`)
    })
    const free = s.days.filter(d => !d.followups && !d.deliveries && !d.appts)
    if (!one && s.label !== 'เดือนหน้า' && free.length && free.length < s.days.length) lines.push(`🟢 วันว่าง: ${free.map(d => `${dow(d.date)} ${dm(d.date)}`).join(', ')}`)
  }
  if (s.overdue) lines.push(`⚠️ ยังมีนัดเลยกำหนดค้างอยู่ ${s.overdue} นัด`)
  const tip = s.overdue ? 'เคลียร์นัดที่เลยกำหนดก่อน งานข้างหน้าจะไม่ทับกัน'
    : !s.followups && !s.deliveries && !s.appts ? (span ? 'ช่วงนี้ยังไม่มีนัด นัดลูกค้าไว้ล่วงหน้าได้เลย' : tm ? 'พรุ่งนี้ยังว่าง — นัดลูกค้า HOT หรือหาลีดใหม่ได้เลย' : `${s.mode === 'nextweek' ? 'สัปดาห์หน้า' : 'สัปดาห์นี้'}ยังไม่มีนัด — เริ่มนัดลูกค้าที่ยังไม่มีนัด`)
    : s.deliveries ? 'เช็กรถและเอกสารส่งมอบให้พร้อมล่วงหน้า 1 วัน' : ''
  if (tip) lines.push(`💡 ${tip}`)
  return lines.join('\n')
}

export function aheadFollowUps(s) {
  return [
    s.mode === 'tomorrow' ? 'สัปดาห์นี้มีอะไรบ้าง' : 'วันนี้มีอะไรบ้าง',
    s.overdue ? 'วันนี้ควรโทรหาใคร' : '',
    !s.followups ? 'ใครยังไม่มีนัด' : '',
    s.mode === 'tomorrow' && s.days[0].deliveries ? 'ส่งมอบพรุ่งนี้มีใครบ้าง' : '',
  ].filter(Boolean)
}
