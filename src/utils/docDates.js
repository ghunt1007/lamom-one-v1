// (v1.0.2871) 📌 วันกำหนดในประกาศ/แคมเปญ (ส่งเอกสารเคลมภายใน 5/1, ประชุมเซลส์ 25/12 10:00, ตัดยอดสิ้นเดือน) → งานในปฏิทินของคนที่โยนเอกสาร
// ฟังก์ชันล้วน ใช้ทั้งเว็บ (DocReader.js) และ LINE (workers/lineDoc.js, workers/daily-report.js)
import { looseText, looseDate, looseTime } from './looseRead.js'

export const DATE_CATEGORIES = ['campaign', 'finance_rate', 'knowledge', 'sales_target', 'other']
const MAX = 6
export const DATES_PROMPT = `18) ถ้า category เป็น campaign, finance_rate, knowledge, sales_target หรือ other และเอกสารมีวันที่ "ทีมเราต้องทำ/ต้องส่ง/ต้องไป" (ส่งเอกสารเคลม ส่งรายงาน ประชุม อบรม งานอีเวนต์ วันตัดยอด วันปิดรับสมัคร) ให้ใส่ "dates":[{"what":"สิ่งที่ต้องทำสั้นๆ","date":"YYYY-MM-DD","time":"HH:MM ถ้ามี"}] (สูงสุด ${MAX})
ไม่นับ: วันเริ่ม/วันจบแคมเปญ (อยู่ใน validFrom/validTo แล้ว) วันที่ออกเอกสาร วันที่ผ่านไปแล้ว · ไม่มี = "dates":[]`

const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}`

/** คำตอบ AI → [{ what, date, time }] เรียงตามวัน (ตัดซ้ำ/ไม่มีวัน/ประเภทที่ไม่เกี่ยว) */
export function cleanDates(raw, category = '') {
  if (!DATE_CATEGORIES.includes(category) || !Array.isArray(raw)) return []
  const seen = new Set(), out = []
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue
    const what = looseText(x.what || x.title).slice(0, 100), date = looseDate(x.date)
    if (!what || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) continue
    const k = date + key(what)
    if (seen.has(k)) continue
    seen.add(k); out.push({ what, date, ...(looseTime(x.time) ? { time: looseTime(x.time) } : {}) })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).slice(0, MAX)
}

/** เฉพาะที่ยังไม่ผ่าน และไม่ไกลเกิน 1 ปี (ปีอ่านผิด) */
export const datesAhead = (r = {}, today = '') => (r.dates || []).filter(d => d && d.date >= today && Date.parse(d.date) - Date.parse(today) <= 400 * 86400000)

export const dateLine = d => `${dmy(d.date)}${d.time ? ` ${d.time} น.` : ''} — ${d.what}`
export const datesText = (r, today) => { const l = datesAhead(r, today); return l.length ? `📌 วันที่ต้องทำ:\n${l.map(d => '• ' + dateLine(d)).join('\n')}` : '' }

/** → งาน (tasks) ที่ยังไม่มี · existing = งานที่มีอยู่ กันโยนประกาศเดิมซ้ำ */
export function datesTasks(r, { today = '', who = '', existing = [] } = {}) {
  const has = new Set((existing || []).filter(t => t && !t.deleted && t.status !== 'cancelled').map(t => `${String(t.dueDate || '').slice(0, 10)}|${key(t.assignedTo)}|${key(t.title)}`))
  return datesAhead(r, today).map(d => ({
    title: `📌 ${d.what}${d.time ? ` (${d.time} น.)` : ''}`, desc: `จากเอกสาร: ${r.title || '-'}`, priority: 'high', status: 'todo', dueDate: d.date, assignedTo: who,
  })).filter(t => !has.has(`${t.dueDate}|${key(who)}|${key(t.title)}`))
}

/** LINE "งาน": งานในปฏิทินของคนนี้ที่เลยกำหนด/วันนี้/พรุ่งนี้ */
export function dueTasksText(tasks = [], { today = '', name = '' } = {}) {
  const me = key(name); if (!me) return ''
  const next = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10)
  const l = (tasks || []).filter(t => t && !t.deleted && !['done', 'cancelled'].includes(t.status) && key(t.assignedTo) === me && t.dueDate && String(t.dueDate).slice(0, 10) <= next)
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
  if (!l.length) return ''
  return [`✅ งานในปฏิทิน ${l.length} งาน`, ...l.slice(0, 8).map(t => { const d = String(t.dueDate).slice(0, 10); return `• ${t.title || 'งาน'}${t.time ? ` (${t.time} น.)` : ''} — ${d < today ? `⚠️ เลยกำหนด ${dmy(d)}` : d === today ? 'วันนี้' : 'พรุ่งนี้'}` }), ...(l.length > 8 ? [`+${l.length - 8} งาน`] : [])].join('\n')
}

/** (v1.0.2927) งานส่วนตัวในข้อความ LINE ตอนเช้า: เลยกำหนดไม่เกิน 7 วัน ถึงพรุ่งนี้ · due = มีงานของวันนี้จริง (คนที่ไม่มีงานขายจะได้ข้อความเฉพาะวันที่มีงาน) */
export function morningTasks(tasks = [], { today = '', name = '' } = {}) {
  const from = new Date(Date.parse(today) - 7 * 86400000).toISOString().slice(0, 10)
  const mine = (tasks || []).filter(t => t && String(t.dueDate || '').slice(0, 10) >= from)
  return { text: dueTasksText(mine, { today, name }), due: !!dueTasksText(mine.filter(t => String(t.dueDate).slice(0, 10) === today), { today, name }) }
}
