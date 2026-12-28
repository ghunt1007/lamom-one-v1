// (v1.0.3305) ใครทำอะไรอยู่ในศูนย์: ช่างแต่ละคนกับงานซ่อมที่ค้าง นัดเข้าศูนย์ของวัน และวันนี้มาทำงานไหม — จากใบงาน นัด และตารางเวรจริง · ไฟล์ล้วน
import { isClosedJob } from './serviceRev.js'
import { shiftOf } from './workHours.js'
import { leaveCalendarDays, staffName, weeklyOffOf } from './leavePolicy.js'

const alive = r => (r || []).filter(x => x && !x.deleted)
const key = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/^(นางสาว|นาง|นาย|คุณ|ช่าง)\s*/, '')
export const isTech = s => /บริการ|ช่าง|service|tech/i.test(`${s.dept || ''} ${s.position || ''} ${s.role || ''}`) && !['inactive', 'resigned'].includes(s.status) && s.active !== false
export const openJob = j => !!j && !j.deleted && j.status !== 'cancelled' && !isClosedJob(j)
const OPEN_APPT = a => !['completed', 'done', 'cancelled', 'no_show', 'noshow'].includes(a.status)

export function techBoard({ staff = [], jobs = [], appts = [], shifts = [], leaves = [], holidays = [], day }) {
  const people = new Map(), aliases = new Map()
  for (const s of alive(staff).filter(isTech)) {
    const name = staffName(s)
    if (!name) continue
    const off = leaves.find(l => l.status === 'approved' && !l.half && [name, s.nickname].filter(Boolean).some(n => key(n) === key(l.staff)) && leaveCalendarDays(l, holidays, s.dept, weeklyOffOf(s)).includes(day))
    const shift = shiftOf({ realDept: s.dept, weeklyOff: weeklyOffOf(s) }, day, { assigned: shifts.find(x => !x.deleted && x.staffId === s.id && x.date === day)?.shift, holidays: alive(holidays).filter(h => h.date === day) })
    people.set(key(name), { name, position: s.position || '', shift: off ? 'leave' : shift, away: !!off || shift === 'off', jobs: [], appts: [] })
    for (const a of [s.nickname, s.firstName]) if (key(a)) aliases.set(key(a), aliases.has(key(a)) ? '' : key(name)) // ชื่อเล่นซ้ำกัน = ไม่เดา
  }
  const none = { jobs: [], appts: [] }
  // ชื่อช่างในใบงานที่ไม่ตรงกับทะเบียนพนักงาน (ช่างนอก/พิมพ์เอง) ยังต้องเห็นงาน
  const at = n => { const k = key(n); if (!k) return none; const hit = people.get(k) || people.get(aliases.get(k)); if (hit) return hit; const p = { name: String(n).trim(), position: '', shift: '', away: false, jobs: [], appts: [] }; people.set(k, p); return p }
  for (const j of alive(jobs).filter(openJob)) at(j.techName).jobs.push(j)
  for (const a of alive(appts).filter(a => String(a.date || '').slice(0, 10) === day && OPEN_APPT(a))) at(a.tech).appts.push(a)
  const old = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')), time = (a, b) => String(a.time || '99').localeCompare(String(b.time || '99'))
  const list = [...people.values()], load = p => p.jobs.length + p.appts.length
  for (const p of [none, ...list]) { p.jobs.sort(old); p.appts.sort(time) }
  list.sort((a, b) => (a.away && !load(a)) - (b.away && !load(b)) || load(b) - load(a) || a.name.localeCompare(b.name, 'th'))
  return { list, none, working: list.filter(p => p.shift && !p.away), free: list.filter(p => p.shift && !p.away && !p.jobs.length && !p.appts.length), covered: list.filter(p => p.away && load(p)) }
}
