// (v1.0.3299) ผลงานช่างรายเดือนจากใบงานจริง — งานที่ปิด ค่าแรง เวลาที่ใช้ รถที่กลับมาซ้ำ คะแนนจากลูกค้า
// ไม่มีคะแนน/เกรดสมมติ: ข้อมูลไม่พอ = null
import { isClosedJob, closedDay } from './serviceRev.js'
import { ymdBangkok } from './format.js'

export const BACK_DAYS = 30
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
const key = v => String(v || '').replace(/[\s-]+/g, '').toUpperCase()
const tel = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
const openDay = j => ymdBangkok(j.createdAt) || ''
export const NO_TECH = 'ยังไม่ระบุช่าง'
const nameOf = j => String(j.techName || '').trim().replace(/\s+/g, ' ') || NO_TECH

/** รถคันเดิมเปิดงานใหม่ภายใน 30 วันหลังงานนี้ปิด (ไม่นับงานเรียกคืนจากผู้ผลิต) */
export function cameBack(job, jobs) {
  const end = closedDay(job), v = key(job.vin), p = key(job.plate)
  if (!end || !(v || p)) return null
  return jobs.find(x => x !== job && x.id !== job.id && !x.deleted && x.status !== 'cancelled' && x.type !== 'recall' && ((v && key(x.vin) === v) || (p && key(x.plate) === p)) && openDay(x) >= end && days(end, openDay(x)) <= BACK_DAYS && (openDay(x) > end || String(x.jobNo || '') > String(job.jobNo || ''))) || null
}

/** คะแนนที่ลูกค้าให้งานบริการ → งานที่ปิดล่าสุดของเบอร์นั้น ไม่เกิน 30 วันก่อนให้คะแนน */
export function scoresByJob(jobs, csat) {
  const out = new Map(), closed = jobs.filter(isClosedJob)
  for (const c of csat || []) {
    const t = tel(c.phone), at = String(c.date || '').slice(0, 10), n = Number(c.csat)
    if (c.deleted || c.kind !== 'service' || !(n >= 1 && n <= 5) || !t || !at) continue
    const j = closed.filter(x => tel(x.phone) === t && closedDay(x) <= at && days(closedDay(x), at) <= BACK_DAYS).sort((a, b) => closedDay(b).localeCompare(closedDay(a)))[0]
    if (j) (out.get(j.id) || out.set(j.id, []).get(j.id)).push(n)
  }
  return out
}

/** @returns ช่างแต่ละคนของเดือน: งานที่ปิดในเดือนนั้น + งานที่ยังเปิดอยู่ตอนนี้ · เรียงงานที่ปิดมากก่อน */
export function techFacts(jobs, csat, month) {
  const live = (jobs || []).filter(j => j && !j.deleted && j.status !== 'cancelled'), scores = scoresByJob(live, csat), by = new Map()
  const row = j => { const n = nameOf(j); if (!by.has(n)) by.set(n, { name: n, closed: [], open: [], labor: 0, spans: [], back: [], scores: [] }); return by.get(n) }
  for (const j of live) {
    if (!isClosedJob(j)) { row(j).open.push(j); continue }
    if (!closedDay(j).startsWith(month)) continue
    const r = row(j), a = openDay(j), again = cameBack(j, live)
    r.closed.push(j); r.labor += Number(j.labor) || 0
    if (a && closedDay(j) >= a) r.spans.push(days(a, closedDay(j)))
    if (again) r.back.push({ job: j, again })
    r.scores.push(...(scores.get(j.id) || []))
  }
  const avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null
  return [...by.values()].map(r => ({ ...r, avgDays: avg(r.spans), score: avg(r.scores) }))
    .sort((a, b) => (a.name === NO_TECH) - (b.name === NO_TECH) || b.closed.length - a.closed.length || b.open.length - a.open.length || a.name.localeCompare(b.name, 'th'))
}
/** จำนวนงานที่ปิดของช่างคนนั้น 6 เดือนล่าสุดนับถึง month */
export function techTrend(jobs, name, month) {
  const [y, m] = month.split('-').map(Number)
  return Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(y, m - 6 + i, 1)).toISOString().slice(0, 7); return { month: d, n: (jobs || []).filter(j => isClosedJob(j) && nameOf(j) === name && closedDay(j).startsWith(d)).length } })
}
export const spanText = n => n == null ? '—' : n < 0.5 ? 'เสร็จในวัน' : `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} วัน`

/** คำตอบ LAMI: ผลงานช่างเดือนนี้ / รถกลับมาซ้ำ */
export function techText(rows, monthLabel, { back = false } = {}) {
  const techs = rows.filter(r => r.name !== NO_TECH), all = rows.flatMap(r => r.back.map(x => ({ ...x, tech: r.name })))
  if (back) return all.length ? [`🔁 รถที่กลับมาภายใน ${BACK_DAYS} วันหลังปิดงาน ${monthLabel} ${all.length} คัน`, ...all.slice(0, 12).map(({ job, again, tech }) => `• ${[job.plate, job.model].filter(Boolean).join(' ') || job.jobNo || 'ไม่ระบุรถ'} — ${tech} · รอบใหม่: ${again.desc || again.symptom || 'ไม่ได้ระบุอาการ'}`), 'ℹ️ อาจเป็นคนละอาการ ดูใบงานก่อนสรุป'].join('\n')
    : `👍 งานที่ปิด${monthLabel} ยังไม่มีรถกลับมาภายใน ${BACK_DAYS} วัน`
  const done = techs.filter(r => r.closed.length)
  if (!done.length) return `🔧 ${monthLabel} ยังไม่มีงานที่ปิดแล้วและใส่ชื่อช่าง`
  const none = rows.find(r => r.name === NO_TECH)
  return [`🔧 ผลงานช่าง ${monthLabel}`, ...done.slice(0, 12).map((r, i) => `${i + 1}. ${r.name} — ปิด ${r.closed.length} งาน · ค่าแรง ฿${Math.round(r.labor).toLocaleString('en-US')} · เฉลี่ย ${spanText(r.avgDays)}${r.score != null ? ` · ลูกค้าให้ ${r.score.toFixed(1)}/5` : ''}${r.back.length ? ` · 🔁 กลับมา ${r.back.length}` : ''}`), ...(none?.closed.length ? [`ℹ️ อีก ${none.closed.length} งานยังไม่ได้ใส่ชื่อช่าง`] : [])].join('\n')
}
