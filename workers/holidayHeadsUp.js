// (v1.0.2419) รายงาน LINE 09:00/18:00 บอกวันหยุดข้างหน้า (จากหน้าปฏิทินวันหยุดในแอป)
// วันหยุดราชการ/ธนาคาร (type national) → ธนาคาร/ไฟแนนซ์ปิด: เบิกเงิน ยื่นไฟแนนซ์ ส่งมอบที่ต้องรอเงิน ต้องเคลียร์ก่อน
const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const pad = n => String(n).padStart(2, '0')
function addDays(ymd, n) { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
function label(ymd) {
  const d = new Date(ymd + 'T00:00:00Z')
  return `${DOW[d.getUTCDay()]} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear() + 543}`
}

// holidays = [{ date, name, type, showroomOpen, deleted }] · คืนอาร์เรย์บรรทัด (ว่าง = ไม่มีวันหยุดใกล้ๆ)
export function holidayHeadsUp(holidays = [], today, { days = 3, includeToday = false } = {}) {
  if (!today) return []
  const by = new Map()
  for (const h of holidays || []) {
    if (!h || h.deleted || !h.date) continue
    const d = String(h.date).slice(0, 10)
    if (!by.has(d)) by.set(d, [])
    by.get(d).push(h)
  }
  const rows = []
  for (let i = includeToday ? 0 : 1; i <= days; i++) {
    const d = addDays(today, i)
    const hs = by.get(d)
    if (!hs) continue
    const when = i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : i === 2 ? 'มะรืน' : ''
    const names = [...new Set(hs.map(h => String(h.name || 'วันหยุด').trim()))].join(' / ')
    const closed = hs.some(h => h.showroomOpen === false)
    rows.push({ d, bank: hs.some(h => h.type === 'national'), text: `${when ? when + ' ' : ''}${label(d)} ${names}${closed ? ' (โชว์รูมปิด)' : ''}` })
  }
  if (!rows.length) return []
  const bankSoon = rows.some(r => r.bank && r.d !== today)
  return [
    `🎌 วันหยุด: ${rows.map(r => r.text).join(' · ')}`,
    ...(bankSoon ? ['   ธนาคาร/ไฟแนนซ์ปิด — เบิกเงิน ยื่นไฟแนนซ์ และส่งมอบที่ต้องรอเงินเข้า เคลียร์ให้จบก่อนวันหยุด'] : []),
  ]
}
