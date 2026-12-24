// (v1.0.3015) ทดลองงาน: ทำงานครบ 120 วันเมื่อไร ถ้าเลิกจ้างต้องจ่ายค่าชดเชย (พ.ร.บ.คุ้มครองแรงงาน ม.118 — 30 วัน)
// และการเลิกจ้างต้องบอกล่วงหน้าอย่างน้อย 1 รอบจ่ายค่าจ้าง (ม.17) → ควรตัดสินใจ "บรรจุ/ไม่ผ่าน" ก่อนวันครบ 120 วันราว 30 วัน
const dayMs = 864e5
const toUtc = s => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z')
const ymd = t => new Date(t).toISOString().slice(0, 10)

export function probationDates(startDate) {
  const st = toUtc(startDate)
  if (!Number.isFinite(st)) return null
  return { day120: ymd(st + 119 * dayMs), decideBy: ymd(st + 89 * dayMs) } // วันเริ่มงาน = วันที่ 1
}

// พนักงานสถานะทดลองงานที่ใกล้/เลยจุดตัดสินใจ (ภายใน within วัน) เรียงตามวันครบ 120 วัน
export function probationList(staff = [], today, within = 21) {
  const now = toUtc(today)
  const fullName = s => `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || '-'
  return (staff || []).filter(s => s && !s.deleted && s.status === 'probation' && s.startDate).map(s => {
    const d = probationDates(s.startDate)
    if (!d) return null
    const left120 = Math.round((toUtc(d.day120) - now) / dayMs)
    const leftDecide = Math.round((toUtc(d.decideBy) - now) / dayMs)
    return { id: s.id, name: fullName(s), startDate: String(s.startDate).slice(0, 10), ...d, left120, leftDecide, passed120: left120 < 0 }
  }).filter(x => x && x.leftDecide <= within).sort((a, b) => a.day120.localeCompare(b.day120))
}

// บรรทัดเตือน LINE 09:00 (เจ้าของ): ใกล้ถึงวันต้องตัดสินใจ (≤3 วัน) จนถึงวันครบ 120 วัน
export function probationLine(list) {
  const dm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  const soon = (list || []).filter(x => x.leftDecide <= 3 && x.left120 >= 0)
  if (!soon.length) return ''
  return '⏳ ทดลองงานใกล้ครบ 120 วัน: ' + soon.map(x => `${x.name} (ครบ ${dm(x.day120)})`).join(' · ') + ' — บรรจุหรือแจ้งไม่ผ่านก่อนวันครบ ไม่งั้นเลิกจ้างต้องจ่ายค่าชดเชย'
}
