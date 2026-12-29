// (v1.0.3282) รายได้ศูนย์บริการ นิยามเดียวทั้งโปรแกรม: นับเฉพาะงานที่ปิดแล้ว (เสร็จ/ส่งคืน) ในเดือนที่ซ่อมเสร็จ = ค่าแรง + อะไหล่
import { toDate } from './format.js'
import { jobTotal, jobParts, partsSum } from './partsFlow.js'

const CLOSED = new Set(['done', 'delivered', 'completed', 'เสร็จ', 'ส่งมอบแล้ว'])
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' })

export const isClosedJob = j => !!j && !j.deleted && CLOSED.has(String(j.status || '').trim())

/** วันที่ซ่อมเสร็จ (เวลาไทย) — ใบเก่าที่ไม่มีเวลาปิดงาน ใช้วันที่แก้ไขล่าสุด */
export function closedDay(j) {
  const v = j?.doneAt || j?.completedAt || j?.updatedAt || j?.createdAt
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const d = v ? toDate(v) : null
  return d && Number.isFinite(d.getTime()) ? DAY.format(d) : ''
}

/** งานที่ปิดในช่วง (prefix = '2026-12' หรือ '2026-12-28') */
export const closedIn = (jobs, prefix) => (jobs || []).filter(j => isClosedJob(j) && closedDay(j).startsWith(prefix))
export const serviceRevenue = jobs => (jobs || []).reduce((a, j) => a + jobTotal(j), 0)

/** (v1.0.3368) งานซ่อมกับอะไหล่จ่ายค่าใช้จ่ายของร้านได้กี่ % (ศูนย์บริการทั่วโลกใช้ดูว่าร้านอยู่ได้แค่ไหนในเดือนที่ขายรถได้น้อย)
 *  atLeast = ยังมีอะไหล่ที่ไม่รู้ต้นทุน ตัวเลขจริงสูงกว่านี้ · ไม่มีค่าใช้จ่ายหรือไม่มีงาน = null */
export function serviceCover(split, opex) {
  const got = split ? split.labor + split.partsGross : 0
  return got > 0 && opex > 0 ? { got, opex, pct: Math.round(got / opex * 100), atLeast: split.blind > 0 } : null
}
/** (v1.0.3377) กำไรงานซ่อมที่ปิดแล้ว = ค่าแรง + กำไรอะไหล่ที่รู้ต้นทุน เข้ากำไรขาดทุนของร้าน (ค่าจ้างช่างอยู่ในเงินเดือนแล้ว)
 *  อะไหล่ที่ยังไม่ใส่ต้นทุนไม่นับเป็นกำไร · [{ id, date, month, amt, desc, kind }] */
export const serviceIncome = (jobs = []) => (jobs || []).filter(j => isClosedJob(j) && closedDay(j)).map(j => { const s = serviceSplit([j]), date = closedDay(j)
  return { id: j.id, date, month: date.slice(0, 7), amt: s.labor + s.partsGross, desc: `กำไรงานซ่อม ${j.jobNo || j.plate || ''}`.trim(), kind: 'service' } }).filter(e => e.amt)
/** (v1.0.3340) แยกค่าแรงกับอะไหล่ · partsGross คิดเฉพาะอะไหล่ที่รู้ต้นทุน · blind = ยอดขายอะไหล่ที่ยังไม่มีต้นทุน */
export function serviceSplit(jobs = []) {
  const r = { jobs: jobs.length, labor: 0, parts: 0, partsGross: 0, blind: 0 }
  for (const j of jobs) {
    const sold = partsSum(j), rows = jobParts(j).filter(p => p.cost > 0 && p.price > 0), known = rows.reduce((a, p) => a + p.price * p.qty, 0)
    r.labor += Number(j.labor) || 0; r.parts += sold; r.blind += Math.max(0, sold - known)
    r.partsGross += known - rows.reduce((a, p) => a + p.cost * p.qty, 0)
  }
  return r
}
