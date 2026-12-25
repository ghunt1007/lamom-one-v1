// (v1.0.3084) สัญญาจ้างมีกำหนดเวลา (staff.contractEndDate) ใกล้หมด/หมดแล้วแต่ยังทำงานอยู่
// → ต่อสัญญา หรือแจ้งเลิกจ้าง (ทำงานต่อหลังสัญญาหมดโดยไม่ทำอะไร = กลายเป็นลูกจ้างไม่มีกำหนดเวลา)
const d10 = v => String(v || '').slice(0, 10)
const diff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5)
export function contractsDue(staff = [], today = '', days = 30) {
  return (staff || [])
    .filter(s => s && !s.deleted && s.status !== 'inactive' && /^\d{4}-\d{2}-\d{2}$/.test(d10(s.contractEndDate)))
    .map(s => ({ name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || String(s.name || ''), end: d10(s.contractEndDate), left: diff(d10(s.contractEndDate), d10(today)) }))
    .filter(x => x.name && x.left <= days)
    .sort((a, b) => a.left - b.left)
}
export function contractDueText(x) {
  const dmy = `${x.end.slice(8, 10)}/${x.end.slice(5, 7)}/${+x.end.slice(0, 4) + 543}`
  return x.left < 0 ? `${x.name} สัญญาจ้างหมดแล้ว ${dmy} (เลยมา ${-x.left} วัน) แต่ยังทำงานอยู่ — ต่อสัญญาหรือแจ้งสิ้นสุด`
    : `${x.name} สัญญาจ้างหมด ${dmy} (อีก ${x.left} วัน) — ต่อสัญญาหรือแจ้งล่วงหน้า`
}
