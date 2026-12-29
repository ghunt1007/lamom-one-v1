// (v1.0.3354) เงินเคลมค่าย: งานรับประกันที่ซ่อมเสร็จแล้วแต่ลืมเปิดเคลม และเคลมที่ค่ายยังไม่จ่าย · ไฟล์ล้วน
import { normJobStatus } from './jobStatus.js'
import { ymdBangkok } from './format.js'

const key = v => String(v || '').replace(/[\s-]/g, '').toUpperCase()
const ymd = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ymdBangkok(v) || '')
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
export const LATE_DAYS = 30

/** ใบงานประเภท "ซ่อมรับประกัน" ที่เสร็จแล้ว ไม่มีเคลม · เคลมเก่าไม่มีเลขใบงาน จึงเทียบทะเบียนกับวันที่ใกล้กันด้วย */
export function unclaimedJobs(jobs = [], claims = [], today = '', days = 180) {
  return (jobs || []).flatMap(j => {
    if (!j || j.deleted || j.noClaim || j.type !== 'warranty' || !['done', 'delivered'].includes(normJobStatus(j.status))) return []
    const at = ymd(j.doneAt || j.deliveredAt || j.createdAt)
    if (!at || at > today || gap(at, today) > days) return []
    const had = (claims || []).some(c => c && !c.deleted && (c.jobNo ? c.jobNo === j.jobNo : key(c.plate) && key(c.plate) === key(j.plate) && ymd(c.submitted) && Math.abs(gap(at, ymd(c.submitted))) <= 45))
    return had ? [] : [{ job: j, at, days: gap(at, today) }]
  }).sort((a, b) => b.days - a.days)
}

/** อยู่ในขั้นนี้มากี่วัน (เฉพาะที่ยังรอค่าย) · ไม่รู้วันที่ = null */
export function claimWait(c, today) {
  const at = c?.status === 'submitted' ? ymd(c.submitted) : c?.status === 'approved' ? ymd(c.approvedAt || c.submitted) : ''
  return at && at <= today ? gap(at, today) : null
}
/** ยอดที่ค่ายจ่ายจริง ถ้าไม่ได้ลงไว้ใช้ยอดที่เบิก */
export const claimGot = (c, value) => (c.reimbursedAmount === 0 || Number(c.reimbursedAmount) > 0 ? Number(c.reimbursedAmount) : value)
