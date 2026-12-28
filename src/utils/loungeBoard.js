// (v1.0.3305) ลูกค้าที่นั่งรอรถอยู่ที่ศูนย์ อ่านสถานะจากใบสั่งซ่อมจริง (เดิมพิมพ์ทะเบียนและเลื่อนสถานะแยกอีกชุด) · ไฟล์ล้วน
import { openJob } from './techBoard.js'
import { toDate } from './format.js'
export const LOUNGE_STAGE = [['checkin', '📥', 'รับรถแล้ว'], ['diagnosing', '🔍', 'กำลังตรวจ'], ['inprogress', '🔧', 'กำลังซ่อม'], ['qc', '✔️', 'ตรวจงาน'], ['done', '🎉', 'พร้อมรับรถ']]
const AT = { waiting: 0, checkin: 0, diagnosing: 1, inprogress: 2, waiting_parts: 2, qc: 3, done: 4 }
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' })
const TIME = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const bkkDay = d => DAY.format(d), bkkTime = d => TIME.format(d)

export function loungeBoard(jobs = [], now = new Date()) {
  const today = bkkDay(now), clock = bkkTime(now)
  const alive = (jobs || []).filter(j => j && !j.deleted && !['cancelled', 'delivered', 'ส่งมอบแล้ว'].includes(j.status))
  const list = alive.filter(j => j.lounge?.at && !j.lounge.left && bkkDay(new Date(j.lounge.at)) === today).map(j => {
    const stage = AT[j.status] ?? (openJob(j) ? 0 : 4), ready = stage === 4
    return { j, stage, ready, label: j.status === 'waiting_parts' ? 'รออะไหล่' : LOUNGE_STAGE[stage][2], icon: j.status === 'waiting_parts' ? '📦' : LOUNGE_STAGE[stage][1], mins: Math.max(0, Math.round((now - new Date(j.lounge.at)) / 6e4)), late: !ready && !!j.lounge.eta && clock > j.lounge.eta }
  }).sort((a, b) => b.ready - a.ready || b.late - a.late || b.mins - a.mins)
  const here = new Set(list.map(x => x.j.id))
  const pick = alive.filter(j => !here.has(j.id) && (openJob(j) || j.status === 'done')).sort((a, b) => (toDate(b.createdAt)?.getTime() || 0) - (toDate(a.createdAt)?.getTime() || 0))
  const waiting = list.filter(x => !x.ready)
  return { list, pick, waiting: waiting.length, call: list.filter(x => x.ready && !x.j.lounge.called).length, late: waiting.filter(x => x.late).length, avg: waiting.length ? Math.round(waiting.reduce((a, x) => a + x.mins, 0) / waiting.length) : null }
}
export const minsText = n => n < 60 ? `${n} นาที` : `${Math.floor(n / 60)} ชม.${n % 60 ? ` ${n % 60} นาที` : ''}`
