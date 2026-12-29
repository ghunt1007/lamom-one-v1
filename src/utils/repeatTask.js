// (v1.0.3344) 🔁 งานประจำ: ปิดงานรอบนี้แล้วรอบถัดไปขึ้นเอง · และรายการย่อยในงาน · ไฟล์ล้วน (แอปและ LINE ใช้ร่วมกัน)
export const REPEATS = { daily: 'ทุกวัน', weekly: 'ทุกสัปดาห์', monthly: 'ทุกเดือน', monthend: 'ทุกสิ้นเดือน', quarterly: 'ทุก 3 เดือน', yearly: 'ทุกปี' }
const DAY = 86400000
const iso = t => new Date(t).toISOString().slice(0, 10)

/** วันครบกำหนดรอบถัดไป · day = วันที่ตั้งไว้แต่แรก (31 ไม่เลื่อนเป็น 28 ถาวรหลังเดือนกุมภาพันธ์) */
export function nextDue(due, repeat, { day = 0, today = '' } = {}) {
  const d = String(due || '').slice(0, 10)
  if (!REPEATS[repeat] || !/^\d{4}-\d\d-\d\d$/.test(d)) return ''
  if (repeat === 'daily' || repeat === 'weekly') {
    const step = (repeat === 'daily' ? 1 : 7) * DAY
    let t = Date.parse(d) + step
    // ค้างมาหลายรอบ = ข้ามไปรอบที่ยังไม่ผ่าน ไม่ต้องไล่ปิดทีละรอบ
    if (today && iso(t) < today) t += Math.ceil((Date.parse(today) - t) / step) * step
    return iso(t)
  }
  // รายเดือนขึ้นไปไม่ข้ามรอบ: งานอย่างยื่นภาษีที่ค้างต้องเห็นครบทุกเดือน
  const [y, m, dd] = d.split('-').map(Number), add = { monthly: 1, monthend: 1, quarterly: 3, yearly: 12 }[repeat]
  const last = new Date(Date.UTC(y, m - 1 + add + 1, 0))
  return iso(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), repeat === 'monthend' ? last.getUTCDate() : Math.min(day || dd, last.getUTCDate())))
}

/** งานรอบถัดไปจากงานที่เพิ่งปิด · null = ไม่ใช่งานประจำ หรือเคยสร้างรอบถัดไปแล้ว */
export function nextTask(t, today) {
  if (!t || t.deleted || t._nextMade) return null
  const dueDate = nextDue(t.dueDate, t.repeat, { day: t.repeatDay, today })
  if (!dueDate) return null
  return {
    title: t.title || '', desc: t.desc || '', department: t.originDept || t.department || 'general', originDept: t.originDept || t.department || 'general', priority: t.priority || 'medium',
    assignedTo: t.assignedTo || '', time: t.time || '', repeat: t.repeat, repeatDay: t.repeatDay || Number(String(t.dueDate).slice(8, 10)),
    steps: (t.steps || []).map(s => ({ t: s.t, done: false })), companyId: t.companyId ?? null, status: 'todo', dueDate,
  }
}

/** ข้อความบรรทัดละข้อ → รายการย่อย · ข้อเดิมที่ติ๊กแล้วยังติ๊กอยู่ */
export const parseSteps = (text, old = []) => [...new Set(String(text || '').split('\n').map(x => x.replace(/^[\s•*-]+/, '').trim()).filter(Boolean))].slice(0, 30).map(t => ({ t, done: !!old.find(o => o.t === t)?.done }))

/** งานค้างรายคน มากไปน้อย: [{ name, n, late }] */
export function loadByPerson(tasks, today) {
  const m = new Map()
  for (const t of tasks) {
    if (!t || t.deleted || ['done', 'cancelled'].includes(t.status)) continue
    const k = String(t.assignedTo || '').trim(), r = m.get(k) || { name: k, n: 0, late: 0 }
    r.n++; if (t.dueDate && String(t.dueDate).slice(0, 10) < today) r.late++
    m.set(k, r)
  }
  return [...m.values()].sort((a, b) => !a.name - !b.name || b.n - a.n)
}
