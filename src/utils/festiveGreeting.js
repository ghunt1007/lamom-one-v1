// (v1.0.2466) คำทักทายช่วงเทศกาล (ตามวันที่ไทย YYYY-MM-DD) — ไม่ใช่ช่วงเทศกาลคืน '' ให้ใช้คำทักทายตามเวลาปกติ
export function festiveGreeting(ymd) {
  const s = String(ymd || '')
  const y = Number(s.slice(0, 4)), md = s.slice(5, 10)
  if (!y) return ''
  if (md === '12-31') return `🎆 ส่งท้ายปี ${y + 543}`
  if (md >= '01-01' && md <= '01-03') return `🎆 สวัสดีปีใหม่ ${y + 543}`
  if (md >= '04-13' && md <= '04-15') return '💦 สุขสันต์วันสงกรานต์'
  return ''
}
