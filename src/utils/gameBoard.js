// (v1.0.3308) แต้ม ภารกิจ และอันดับ นับจากงานจริงของแต่ละคน (เดิมภารกิจกดเสร็จเองได้ และติ๊กครั้งเดียวเสร็จทั้งร้าน) · ไฟล์ล้วน
import { ymdBangkok } from './format.js'
export const MEASURES = {
  contact: ['คุยกับลูกค้าแล้วบันทึก', 'ครั้ง', '💬', '/crm/followup'], prospect: ['ยกระดับลูกค้าเป็นสนใจจริง', 'คน', '📇', '/crm/customers'], booking: ['ใบจองใหม่', 'ใบ', '📝', '/crm/bookings'],
  delivery: ['ส่งมอบรถ', 'คัน', '🚗', '/crm/bookings'], task: ['งานที่ทำเสร็จ', 'งาน', '✅', '/tasks'],
}
export const LEVELS = [[0, '🥚', 'เพิ่งเริ่ม'], [1000, '🐣', 'กำลังโต'], [3000, '🐥', 'มือฉมัง'], [6000, '🤖', 'ตัวท็อป'], [10000, '🦄', 'ตำนาน']]
export function levelOf(points = 0) {
  const i = LEVELS.findLastIndex(l => points >= l[0]), next = LEVELS[i + 1]
  return { icon: LEVELS[i][1], name: LEVELS[i][2], no: i + 1, left: next ? next[0] - points : 0, next: next?.[2] || '', pct: next ? Math.round((points - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) * 100) : 100 }
}
/** เหตุการณ์ได้แต้ม → วัดอะไร */
export function measureOf(e) {
  const c = e?.sourceCollection
  return c === 'comm_logs' || c === 'followups' ? 'contact' : c === 'customers' ? 'prospect' : c === 'tasks' ? 'task' : c === 'bookings' ? /ส่งมอบ/.test(e.reason || '') ? 'delivery' : 'booking' : ''
}
const mon = today => { const d = new Date(Date.parse(today)); return new Date(d.getTime() - (d.getUTCDay() + 6) % 7 * 864e5).toISOString().slice(0, 10) }
const dayOf = e => ymdBangkok(e.createdAt) || ''
/** events = เหตุการณ์ของฉัน */
export function missionRows(missions = [], events = [], today = '') {
  const claimed = new Set(events.filter(e => e.sourceCollection === 'daily_missions').map(e => e.sourceId)), days = events.map(e => ({ m: measureOf(e), d: dayOf(e), id: `${e.sourceCollection}${e.sourceId}` }))
  return missions.filter(m => m && !m.deleted && MEASURES[m.measure] && Number(m.target) > 0).map(m => {
    const from = m.period === 'weekly' ? mon(today) : today, key = `${m.id}|${from}`, target = Number(m.target)
    const count = new Set(days.filter(x => x.m === m.measure && x.d >= from && x.d <= today).map(x => x.id)).size
    return { ...m, count, target, key, done: count >= target, claimed: claimed.has(key), pct: Math.min(100, Math.round(count / target * 100)) }
  }).sort((a, b) => a.claimed - b.claimed || b.done - a.done || (a.period === 'weekly') - (b.period === 'weekly') || b.pct - a.pct)
}
export function streakOf(events = [], today = '') {
  const days = new Set(events.map(dayOf)), back = i => new Date(Date.parse(today) - i * 864e5).toISOString().slice(0, 10)
  let n = 0, i = days.has(today) ? 0 : 1 // วันนี้ยังไม่ได้ทำ = ยังไม่ขาดช่วง
  while (days.has(back(i))) { n++; i++ }
  return n
}
/** อันดับตามช่วง · แต้มเท่ากันได้อันดับเดียวกัน · ไม่มีแต้มไม่ขึ้นอันดับ · รถนับช่วงเดียวกับแต้ม */
export function rankBoard({ events = [], sales = [], today = '', period = 'month' }) {
  const pre = period === 'month' ? today.slice(0, 7) : period === 'year' ? today.slice(0, 4) : '', m = new Map()
  const at = n => { const k = String(n || '').trim(); if (!m.has(k)) m.set(k, { name: k, points: 0, cars: 0 }); return m.get(k) }
  for (const e of events) if (e.userName && Number(e.points) > 0 && dayOf(e).startsWith(pre)) at(e.userName).points += Number(e.points)
  for (const s of sales) if (s.delivered && s.salesName && String(s.soldDate || s.date || '').startsWith(pre)) { const r = m.get(String(s.salesName).trim()); if (r) r.cars++ }
  const rows = [...m.values()].filter(r => r.points > 0).sort((a, b) => b.points - a.points || b.cars - a.cars || a.name.localeCompare(b.name, 'th'))
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].points === r.points ? rows[i - 1].rank : i + 1 })
  return rows
}
