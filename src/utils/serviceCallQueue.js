// (v1.0.2227) คิวโทรตามลูกค้าเช็คระยะ — รายการเตือนที่ยังไม่จองคิว มีเบอร์ และครบกำหนดภายใน 7 วัน (เกินกำหนดก่อน)
// pure: ใช้ได้ทั้งหน้าเว็บและเทสต์
const DAY = 86400000
const dayNum = s => { const t = Date.parse(String(s || '').slice(0, 10) + 'T00:00:00Z'); return Number.isFinite(t) ? Math.round(t / DAY) : NaN }
const digits = p => String(p || '').replace(/\D/g, '')

export function serviceDueWhy(dueDate, today) {
  const d = dayNum(dueDate) - dayNum(today)
  if (!Number.isFinite(d)) return ''
  if (d < 0) return `❗ เกินกำหนด ${-d} วัน`
  if (d === 0) return '🔔 ครบกำหนดวันนี้'
  return `🗓 อีก ${d} วันครบกำหนด`
}

export function serviceCallQueue(reminders, today, { days = 7 } = {}) {
  const t = dayNum(today)
  return (reminders || [])
    .filter(r => r && !r.deleted && !r.booked && digits(r.phone).length >= 9 && Number.isFinite(dayNum(r.dueDate)) && dayNum(r.dueDate) - t <= days)
    .map(r => ({ r, over: dayNum(r.dueDate) < t ? 1 : 0, due: dayNum(r.dueDate) }))
    .sort((a, b) => b.over - a.over || (a.r.contacted ? 1 : 0) - (b.r.contacted ? 1 : 0) || a.due - b.due)
    .map(({ r }) => ({
      c: { _pseudo: true, _noLog: true, id: r.id, customerId: '', name: r.customer || 'ลูกค้า', phone: r.phone, interestedModel: [r.model, r.plate].filter(Boolean).join(' · '), notes: r.detail || '' },
      why: serviceDueWhy(r.dueDate, today),
    }))
}
