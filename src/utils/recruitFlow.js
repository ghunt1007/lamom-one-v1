// (v1.0.3349) ขั้นรับสมัครงาน: ใครรอนาน นัดสัมภาษณ์เมื่อไร รับครบหรือยัง
import { formatDate } from './format.js'
export const DOING = ['new', 'screening', 'interview1', 'interview2', 'offer']
const day = s => Date.parse(String(s || '').slice(0, 10) + 'T00:00:00Z') / 864e5
/** อยู่ขั้นนี้มากี่วัน · ใบเก่าที่ไม่ได้จดวันย้าย นับจากวันสมัคร */
export const stageDays = (a, today) => Math.max(0, day(today) - day(a.stageAt || a.appliedDate) || 0)
export const interviewText = a => [formatDate(a.interviewDate), a.interviewTime && `${a.interviewTime} น.`, a.interviewer && `กับ${a.interviewer}`].filter(Boolean).join(' ')
export const hiredOf = (rows, jobId) => rows.filter(a => !a.deleted && a.jobId === jobId && a.status === 'hired').length
