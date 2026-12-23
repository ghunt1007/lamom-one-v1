// (v1.0.2901) ใบเสนอจาก LINE ก่อนแก้บั๊ก "S05 max ได้ราคารุ่นถูกสุด" — ชี้ใบที่ควรดูราคาอีกครั้ง (เตือนอย่างเดียว ไม่แก้ราคา)
// ข้อความที่พิมพ์ตอนออกใบไม่ได้เก็บไว้ จึงดูจาก: ออกทาง LINE · ยังไม่ปิดการขาย · เป็นรุ่นย่อยถูกสุดของรุ่นที่มีหลายรุ่นย่อย
const n = s => String(s || '').toLowerCase().replace(/[\s\-_.]+/g, '')

export function needsVariantCheck(q, vehicles = []) {
  if (!q || q.deleted || q.bookingId || q.via !== 'line' || q.variantOk || !q.variant) return false
  if (!['draft', 'sent', 'accepted'].includes(q.status)) return false
  const vs = vehicles.filter(v => v && Number(v.price) > 0 && n(v.model) === n(q.model) && (!q.brand || n(v.brand) === n(q.brand)))
  if (vs.length < 2) return false
  const low = Math.min(...vs.map(v => Number(v.price)))
  return vs.some(v => n(v.variant) === n(q.variant) && Number(v.price) === low) && vs.some(v => Number(v.price) > low)
}
