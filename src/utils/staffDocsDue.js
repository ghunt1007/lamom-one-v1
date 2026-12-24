// (v1.0.3036) เอกสารพนักงานหมดอายุแล้ว / ใกล้หมด (within วัน) — ไม่นับของคนที่พ้นสภาพ · ใช้ทั้งหน้า HR และ LINE 09:00
const add = (t, n) => new Date(Date.parse(t + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
export function staffDocsDue(docs = [], staff = [], today = '', within = 30) {
  const gone = new Set((staff || []).filter(x => x && x.status === 'inactive').map(x => `${x.firstName || ''} ${x.lastName || ''}`.trim()))
  const lim = add(today, within)
  const live = (docs || []).filter(d => d && !d.deleted && d.expiry && !gone.has(String(d.staff || '').trim()))
  const exp = live.filter(d => String(d.expiry).slice(0, 10) < today)
  const soon = live.filter(d => { const e = String(d.expiry).slice(0, 10); return e >= today && e <= lim })
  const label = d => `${d.staff || ''} ${d.name || ''}`.trim()
  return { expired: exp, soon, labels: [...exp, ...soon].map(label) }
}
// บรรทัด LINE 09:00 (เจ้าของ): เฉพาะที่หมดแล้ว หรือเหลือ ≤ 7 วัน
export function staffDocsLine(docs = [], staff = [], today = '') {
  const r = staffDocsDue(docs, staff, today, 7)
  const n = r.expired.length + r.soon.length
  if (!n) return ''
  return `📁 เอกสารพนักงาน${r.expired.length ? ` หมดอายุ ${r.expired.length}` : ''}${r.soon.length ? ` ใกล้หมด (7 วัน) ${r.soon.length}` : ''}: ${r.labels.slice(0, 3).join(', ')}${n > 3 ? ' …' : ''}`
}
