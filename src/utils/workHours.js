// (v1.0.3298) เวลาทำงานของร้านและกะ — ตารางกะกับหน้าลงเวลาใช้ชุดเดียวกัน ร้านตั้งเองที่ service_settings/workhours
// ยังไม่ตั้ง = ไม่บอกเวลา และไม่ตัดสินว่าใครมาสาย
import { holidayAppliesTo } from './leavePolicy.js'

export const SHIFTS = {
  morning: { label: 'เช้า', color: 'warning', icon: '🌅' },
  day: { label: 'กลางวัน', color: 'primary', icon: '☀️' },
  afternoon: { label: 'บ่าย', color: 'accent', icon: '🌆' },
  off: { label: 'หยุด', color: 'success', icon: '🏖' },
}
export const WORK_SHIFTS = ['day', 'morning', 'afternoon']

const HM = /^([01]?\d|2[0-3]):([0-5]\d)$/
const hm = v => { const m = HM.exec(String(v ?? '').trim()); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '' }
const mins = v => { const t = hm(v); return t ? +t.slice(0, 2) * 60 + +t.slice(3) : null }

/** ค่าที่อ่านจาก Firestore → { day, morning, afternoon: {start,end}|null, grace } */
export function normHours(d) {
  const out = { grace: Number(d?.grace) > 0 ? Math.round(Number(d.grace)) : 0 }
  for (const k of WORK_SHIFTS) { const start = hm(d?.[k]?.start), end = hm(d?.[k]?.end); out[k] = start && end ? { start, end } : null }
  return out
}
export const hoursReady = h => !!h?.day
export const shiftTime = (h, key) => h?.[key] ? `${h[key].start}-${h[key].end}` : ''

/** กะของพนักงานในวันนั้น: ที่จัดไว้ → วันหยุดของฝ่าย → วันหยุดประจำสัปดาห์ → กลางวัน · s = { realDept, weeklyOff } */
export function shiftOf(s, date, { assigned, holidays = [] } = {}) {
  if (SHIFTS[assigned]) return assigned
  if (holidays.some(h => h.type !== 'special' && holidayAppliesTo(h, s.realDept))) return 'off'
  return (s.weeklyOff || []).includes(new Date(date + 'T00:00:00Z').getUTCDay()) ? 'off' : 'day'
}

/** สายกี่นาที · 0 = ไม่สาย (รวมเวลาผ่อนผัน) · null = ร้านยังไม่ได้ตั้งเวลา หรือเป็นวันหยุดของเขา */
export function lateMinutes(h, key, checkIn) {
  const start = mins(h?.[key]?.start), at = mins(checkIn)
  if (start == null || at == null) return null
  return at - start > (h.grace || 0) ? at - start : 0
}
/** ลาครึ่งเช้า/ครึ่งบ่ายที่อนุมัติแล้ว ไม่ตัดสินว่าสาย */
export const statusOf = (h, key, checkIn, { half = false } = {}) => !half && lateMinutes(h, key, checkIn) > 0 ? 'late' : 'present'

/** ตรวจฟอร์มตั้งเวลา → { data, bad } */
export function checkHours(v) {
  const data = { grace: Math.max(0, Math.round(Number(v.grace) || 0)) }
  for (const k of WORK_SHIFTS) {
    const a = String(v[k]?.start || '').trim(), b = String(v[k]?.end || '').trim(), n = SHIFTS[k].label
    if (!a && !b) { if (k === 'day') return { bad: 'ใส่เวลาทำงานปกติ' }; data[k] = null; continue }
    if (!hm(a) || !hm(b)) return { bad: `ใส่เวลาเข้าและออกของกะ${n}ให้ครบ` }
    if (mins(b) <= mins(a)) return { bad: `กะ${n}: เวลาออกต้องหลังเวลาเข้า` }
    data[k] = { start: hm(a), end: hm(b) }
  }
  return { data }
}
