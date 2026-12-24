// (v1.0.3037) วันเกิด / ครบรอบทำงานของพนักงานใน within วันข้างหน้า (รวมวันนี้) — ครบ 1 ปีบอกว่าได้สิทธิ์พักร้อนตามกฎหมาย
// staff ต้องผสาน staff_pii (birthDate) แล้ว ถ้าไม่มีสิทธิ์เห็น PII จะมีแค่ครบรอบทำงาน
const toUtc = s => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z')
function nextOf(md, today) {
  const y = Number(today.slice(0, 4))
  let d = `${y}-${md}`
  if (md === '02-29' && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0))) d = `${y}-02-28`
  if (d < today) d = `${y + 1}-${md === '02-29' ? '02-28' : md}`
  return d
}
export function staffDates(staff = [], today = '', within = 7) {
  const out = []
  const name = s => (s.nickname ? `${s.firstName || ''} (${s.nickname})` : `${s.firstName || ''} ${s.lastName || ''}`).trim() || s.name || '-'
  for (const s of staff || []) {
    if (!s || s.deleted || s.status === 'inactive') continue
    for (const [kind, src] of [['birthday', s.birthDate], ['work', s.startDate]]) {
      if (!/^\d{4}-\d{2}-\d{2}/.test(String(src || ''))) continue
      const date = nextOf(String(src).slice(5, 10), today)
      const days = Math.round((toUtc(date) - toUtc(today)) / 864e5)
      const years = Number(date.slice(0, 4)) - Number(String(src).slice(0, 4))
      if (days <= within && years >= 1) out.push({ id: s.id, name: name(s), kind, date, days, years })
    }
  }
  return out.sort((a, b) => a.days - b.days || a.name.localeCompare(b.name))
}
export function staffDateText(x) {
  const when = x.days === 0 ? 'วันนี้' : x.days === 1 ? 'พรุ่งนี้' : `${x.date.slice(8, 10)}/${x.date.slice(5, 7)}`
  return x.kind === 'birthday' ? `🎂 ${x.name} วันเกิด ${when}` : `🎉 ${x.name} ทำงานครบ ${x.years} ปี ${when}${x.years === 1 ? ' — ได้สิทธิ์ลาพักร้อนแล้ว' : ''}`
}
