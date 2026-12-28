// (v1.0.3282) รายได้ศูนย์บริการ นิยามเดียวทั้งโปรแกรม: นับเฉพาะงานที่ปิดแล้ว (เสร็จ/ส่งคืน) ในเดือนที่ซ่อมเสร็จ = ค่าแรง + อะไหล่
import { toDate } from './format.js'
import { jobTotal } from './partsFlow.js'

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
