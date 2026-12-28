// (v1.0.3284) ประเมินผลงาน: รวมพนักงานทุกคนกับผลที่ประเมินแล้วของงวดนั้น และดึงข้อเท็จจริงจากระบบมาประกอบ
import { matchSeller } from './handover.js'
import { soldInReviewPeriod } from './salesRows.js'
import { isClosedJob, closedDay } from './serviceRev.js'
import { ymdBangkok } from './format.js'

export const REVIEW_WEIGHT = { kpiScore: 0.5, behaviorScore: 0.3, attendanceScore: 0.2 }
export const RATING = {
  5: { label: 'ดีเยี่ยม', color: 'success' }, 4: { label: 'ดีมาก', color: 'primary' }, 3: { label: 'ดี', color: 'primary' },
  2: { label: 'พอใช้', color: 'warning' }, 1: { label: 'ต้องปรับปรุง', color: 'danger' },
}
export function overallOf(s) {
  const overall = Math.round(Object.entries(REVIEW_WEIGHT).reduce((a, [k, w]) => a + (Number(s[k]) || 0) * w, 0) * 10) / 10
  return { overall, rating: overall >= 90 ? 5 : overall >= 80 ? 4 : overall >= 70 ? 3 : overall >= 60 ? 2 : 1 }
}
export const quarterOf = today => `Q${Math.ceil(Number(today.slice(5, 7)) / 3)}/${today.slice(0, 4)}`
/** งวดให้เลือก: ใหม่ไปเก่า ตั้งแต่ไตรมาสนี้ย้อนถึงต้นปีที่แล้ว (งวดที่ยังไม่มาถึงไม่ขึ้น) */
export function reviewPeriods(today) {
  const y = Number(today.slice(0, 4)), q = Math.ceil(Number(today.slice(5, 7)) / 3), out = []
  for (const yr of [y, y - 1]) { out.push(`ประจำปี ${yr}`); for (let i = yr === y ? q : 4; i; i--) out.push(`Q${i}/${yr}`) }
  return out
}
export function periodRange(period) {
  const y = /(\d{4})$/.exec(period || '')?.[1], q = Number(/^Q([1-4])\//.exec(period || '')?.[1])
  if (!y) return null
  const p = n => String(n).padStart(2, '0')
  return q ? { from: `${y}-${p(q * 3 - 2)}-01`, to: `${y}-${p(q * 3)}-31` } : { from: `${y}-01-01`, to: `${y}-12-31` }
}
const nameOf = s => `${s.firstName || ''} ${s.lastName || ''}`.trim() || String(s.name || '').trim()

/** ลงเวลาในงวด: วันมาทำงาน / มาตรงเวลา / สาย / ขาด — วันลาไม่นับเป็นข้อเสีย */
export function attendanceFacts(rows, staff, period) {
  const r = periodRange(period), name = nameOf(staff)
  if (!r) return null
  const mine = (rows || []).filter(a => !a.deleted && a.date >= r.from && a.date <= r.to && (a.staffId ? a.staffId === staff.id : a.staffName === name))
  const n = st => mine.filter(a => a.status === st).length, present = n('present'), late = n('late'), absent = n('absent'), days = present + late + absent
  return days ? { days, present, late, absent, leave: n('leave'), pct: Math.round(present / days * 100) } : null
}

/** นับแถวในงวดต่อชื่อที่บันทึกไว้ แล้วหาว่าเป็นของพนักงานคนไหน (ชื่อเต็ม ชื่อเล่น หรือชื่อหน้าที่ตรงเป๊ะ) */
function perName(rows, nameOfRow, dayOf, range) {
  const by = new Map()
  for (const x of rows) {
    const n = String(nameOfRow(x) || '').trim(), d = dayOf(x)
    if (n && range && d >= range.from && d <= range.to) by.set(n, [...(by.get(n) || []), x])
  }
  const names = [...by.keys()].map(name => ({ name }))
  return (name, nick) => by.get(matchSeller(names, name, nick)?.name) || []
}

export function reviewRows({ staff = [], reviews = [], attendance = [], sold = [], customers = [], jobs = [], voice = [], evals = [], period }) {
  const inPeriod = reviews.filter(r => !r.deleted && r.period === period), used = new Set()
  const sellers = [...new Set(sold.map(s => s.salesName).filter(Boolean))].map(name => ({ name }))
  const carsOf = (name, nick) => { const m = matchSeller(sellers, name, nick); return m ? soldInReviewPeriod(sold, m.name, period) : 0 }
  const range = periodRange(period)
  const leadsOf = perName(customers.filter(c => !c.deleted), c => c.assignedTo, c => ymdBangkok(c.createdAt), range)
  const jobsOf = perName(jobs.filter(isClosedJob), j => j.techName, closedDay, range)
  const voiceOf = perName(voice.filter(v => v.score != null), v => v.salesperson, v => v.date, range)
  // (v1.0.3288) ผลประเมินรายวัน/สัปดาห์/เดือน (หน้าประเมินรายบุคคล) ที่อยู่ในงวดนี้
  const evalOf = id => { const v = evals.filter(e => !e.deleted && id && e.staffId === id && range && Number(e.overallScore) > 0 && e.periodType !== 'weekly' && String(e.periodValue || '').length > 4 && `${e.periodValue}-15`.slice(0, 10) >= range.from && `${e.periodValue}-15`.slice(0, 10) <= range.to); return v.length ? { n: v.length, avg: Math.round(v.reduce((a, e) => a + Number(e.overallScore), 0) / v.length) } : null }
  const facts = (name, nick) => { const v = voiceOf(name, nick); return { cars: carsOf(name, nick), leads: leadsOf(name, nick).length, jobs: jobsOf(name, nick).length, stars: v.length ? { n: v.length, avg: v.reduce((a, x) => a + x.score, 0) / v.length } : null } }
  const rows = staff.filter(s => !s.deleted && nameOf(s)).map(s => {
    const name = nameOf(s), review = inPeriod.find(r => !used.has(r.id) && (r.staffId ? r.staffId === s.id : r.name === name)) || null
    if (review) used.add(review.id)
    return { staff: s, name, dept: s.dept || review?.dept || '', role: s.position || review?.role || '', review, ...facts(name, s.nickname), att: attendanceFacts(attendance, s, period), evals: evalOf(s.id), gone: s.status === 'inactive' || s.status === 'resigned' }
  }).filter(r => r.review || !r.gone)
  // ผลประเมินเก่าที่พิมพ์ชื่อเอง ไม่ตรงกับรายชื่อพนักงาน ต้องไม่หาย
  for (const r of inPeriod) if (!used.has(r.id)) rows.push({ staff: null, name: r.name || 'ไม่ระบุชื่อ', dept: r.dept || '', role: r.role || '', review: r, ...facts(r.name || ''), att: null, gone: false })
  return rows.sort((a, b) => !!a.review - !!b.review || (a.review ? b.review.overallScore - a.review.overallScore : 0) || a.name.localeCompare(b.name, 'th'))
}
