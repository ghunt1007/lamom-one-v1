// (v1.0.3050) กฎกระทรวง ฉบับที่ 3 (พ.ศ. 2541): ชั่วโมงล่วงเวลา + ทำงานในวันหยุด + ล่วงเวลาวันหยุด รวมกันไม่เกิน 36 ชม./สัปดาห์
// สัปดาห์ = จันทร์–อาทิตย์ · นับใบ OT ที่รออนุมัติ/อนุมัติแล้ว/จ่ายแล้วของคนนั้น
export const OT_WEEK_MAX = 36
const nk = s => String(s || '').replace(/\s+/g, ' ').trim()

export function weekOf(date) {
  const t = Date.parse(String(date).slice(0, 10) + 'T00:00:00Z')
  if (Number.isNaN(t)) return null
  const dow = (new Date(t).getUTCDay() + 6) % 7 // จันทร์ = 0
  const mon = new Date(t - dow * 864e5).toISOString().slice(0, 10)
  const sun = new Date(t + (6 - dow) * 864e5).toISOString().slice(0, 10)
  return { mon, sun }
}

export function otWeekHours(records = [], staff, date) {
  const w = weekOf(date)
  if (!w) return { hours: 0, mon: '', sun: '', over: 0 }
  const key = nk(staff)
  const hours = (records || []).filter(o => o && !o.deleted && nk(o.staff) === key && ['pending', 'approved', 'paid'].includes(o.status)
    && String(o.date || '').slice(0, 10) >= w.mon && String(o.date || '').slice(0, 10) <= w.sun)
    .reduce((a, o) => a + (Number(o.hours) || 0), 0)
  return { hours, ...w, over: Math.max(0, hours - OT_WEEK_MAX) }
}

export function otWeekWarn(x) {
  if (!x || !x.over) return ''
  const dm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  return `⚠️ สัปดาห์ ${dm(x.mon)}–${dm(x.sun)} รวม OT/ทำงานวันหยุด ${x.hours} ชม. เกินกฎหมาย ${OT_WEEK_MAX} ชม./สัปดาห์ (${x.over} ชม.)`
}
