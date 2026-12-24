// (v1.0.3011) แจ้งเข้า/แจ้งออกประกันสังคม (พ.ร.บ.ประกันสังคม)
// · พนักงานใหม่: สปส.1-03 ภายใน 30 วันนับจากวันเริ่มงาน
// · พนักงานออก: สปส.6-09 ภายในวันที่ 15 ของเดือนถัดจากเดือนที่ออก
// ทำเครื่องหมายแล้ว = staff.ssoInAt / offboarding_staff.ssoOutAt (วันที่กด ✓ แจ้งแล้ว)

const dayMs = 864e5
const ymd = d => new Date(d).toISOString().slice(0, 10)
const toUtc = s => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z')

export function ssoInDue(startDate) {
  const t = toUtc(startDate)
  return Number.isFinite(t) ? ymd(t + 30 * dayMs) : ''
}

export function ssoOutDue(lastDay) {
  const m = /^(\d{4})-(\d{2})/.exec(String(lastDay || ''))
  if (!m) return ''
  let y = +m[1], mo = +m[2] + 1
  if (mo > 12) { mo = 1; y++ }
  return `${y}-${String(mo).padStart(2, '0')}-15`
}

const fullName = s => `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || s.nickname || '-'

// รายการที่ยังไม่ได้แจ้ง เรียงตามวันครบกำหนด · เริ่มงานภายใน 60 วัน / ออกภายใน 75 วัน (เก่ากว่านั้นถือว่าจัดการไปแล้ว)
export function ssoRegList({ staff = [], offboard = [], today }) {
  const now = toUtc(today)
  const out = []
  for (const s of staff) {
    if (!s || s.deleted || s.ssoInAt || s.status === 'inactive' || !s.startDate) continue
    const st = toUtc(s.startDate)
    if (!Number.isFinite(st) || st > now || now - st > 60 * dayMs) continue
    const due = ssoInDue(s.startDate)
    out.push({ kind: 'in', id: s.id, name: fullName(s), date: String(s.startDate).slice(0, 10), due, daysLeft: Math.round((toUtc(due) - now) / dayMs) })
  }
  for (const o of offboard) {
    if (!o || o.deleted || o.ssoOutAt || !o.lastDay) continue
    const ld = toUtc(o.lastDay)
    if (!Number.isFinite(ld) || ld > now || now - ld > 75 * dayMs) continue
    const due = ssoOutDue(o.lastDay)
    out.push({ kind: 'out', id: o.id, name: o.name || '-', date: String(o.lastDay).slice(0, 10), due, daysLeft: Math.round((toUtc(due) - now) / dayMs) })
  }
  return out.sort((a, b) => a.due.localeCompare(b.due))
}

const dm = s => `${s.slice(8, 10)}/${s.slice(5, 7)}/${+s.slice(0, 4) + 543}`

// บรรทัดเตือนใน LINE 09:00: เฉพาะที่ครบกำหนดภายใน 3 วันหรือเลยแล้ว
export function ssoDueLine(list, within = 3) {
  const soon = (list || []).filter(x => x.daysLeft <= within)
  if (!soon.length) return ''
  return '🛡 แจ้งประกันสังคม: ' + soon.map(x => `${x.kind === 'in' ? 'แจ้งเข้า' : 'แจ้งออก'} ${x.name} ${x.daysLeft < 0 ? `(เลยกำหนด ${-x.daysLeft} วัน)` : x.daysLeft === 0 ? '(วันนี้)' : `(ภายใน ${dm(x.due)})`}`).join(' · ')
}
