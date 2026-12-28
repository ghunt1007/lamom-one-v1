/** (v1.0.3263) หน้าจัดคิวนัดเข้าศูนย์: นัดจริงตั้งแต่วันนี้ไป (service_appointments) + คนรอคิว (reschedule_appointments) */
const MAP = { customer: 'custName', phone: 'phone', model: 'model', service: 'type', date: 'date', slot: 'time', bay: 'bay' }
/** ชื่อช่องของหน้านี้ → ชื่อช่องของนัดเข้าศูนย์ (เฉพาะช่องที่ส่งมา) */
export const toRealAppt = r => Object.fromEntries(Object.entries(MAP).filter(([k]) => r[k] !== undefined).map(([k, v]) => [v, r[k]]))

const DONE = ['done', 'completed', 'noshow', 'no_show']
export function rescheduleRows(own = [], real = [], today) {
  return [
    ...(own || []).filter(a => a && !a.deleted).map(a => ({ ...a })),
    ...(real || []).filter(a => a && !a.deleted && String(a.date || '') >= today && !DONE.includes(a.status))
      .map(a => ({ id: a.id, _real: true, customer: a.custName || '', phone: a.phone || '', model: a.model || '', service: a.type || '', date: a.date, slot: a.time || '', bay: a.bay || '', status: a.status === 'cancelled' ? 'cancelled' : 'confirmed' })),
  ].filter(a => a.status === 'waitlist' || String(a.date || '') >= today).sort((a, b) => `${a.date} ${a.slot}`.localeCompare(`${b.date} ${b.slot}`))
}

/** จับคู่คนรอคิวกับช่องที่ถูกยกเลิกและยังว่างจริง: วันที่ลูกค้าขอก่อน > บริการเดียวกัน > ช่องซ่อมเดียวกัน > ที่เหลือ */
export function matchWaitlist(rows) {
  const key = a => `${a.date}|${a.slot}|${a.bay}`
  const taken = new Set(rows.filter(a => a.status === 'confirmed' || a.status === 'rescheduled').map(key))
  const free = [...new Map(rows.filter(a => a.status === 'cancelled' && !taken.has(key(a))).map(a => [key(a), a])).values()]
  const out = []
  for (const w of rows.filter(a => a.status === 'waitlist')) {
    if (!free.length) break
    const score = c => (c.date === w.date ? 4 : 0) + (c.service === w.service ? 2 : 0) + (c.bay === w.bay ? 1 : 0)
    const best = free.reduce((a, c) => score(c) > score(a) ? c : a)
    free.splice(free.indexOf(best), 1); out.push({ w, slot: best })
  }
  return out
}
