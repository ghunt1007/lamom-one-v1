// (v1.0.3071) ใบลารออนุมัติ: ใครในฝ่ายเดียวกันลาวันเดียวกันอยู่แล้ว (อนุมัติแล้ว/รออนุมัติ)
// ให้ผู้อนุมัติเห็นก่อนกด — กันฝ่ายขาดคนพร้อมกันหลายคน
const d10 = v => String(v || '').slice(0, 10)
export function leaveOverlap(l, leaves = [], deptOf = x => x?.dept || '') {
  const from = d10(l?.from), to = d10(l?.to) || from
  if (!from) return []
  const me = String(l?.staff || '').trim(), dept = String(deptOf(l) || '').trim()
  const seen = new Set(), out = []
  for (const o of leaves || []) {
    if (!o || o.id === l.id || o.deleted || !['approved', 'pending'].includes(o.status)) continue
    const n = String(o.staff || '').trim()
    if (!n || n === me || seen.has(n)) continue
    if (dept && String(deptOf(o) || '').trim() !== dept) continue
    const of = d10(o.from), ot = d10(o.to) || of
    if (!of || of > to || ot < from) continue
    seen.add(n); out.push({ name: n, status: o.status })
  }
  return out
}
export function overlapText(list = [], dept = '') {
  if (!list.length) return ''
  const names = list.slice(0, 3).map(x => x.name + (x.status === 'pending' ? ' (รออนุมัติ)' : '')).join(', ')
  return `👥 ช่วงนี้${dept ? `ฝ่าย${String(dept).replace(/^ฝ่าย/, '')}` : ''}ลาอยู่แล้ว ${list.length} คน: ${names}${list.length > 3 ? ` และอีก ${list.length - 3} คน` : ''}`
}
