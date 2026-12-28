// (v1.0.3288) ประวัติราคาจดเองเมื่อมีคนแก้ราคาในตารางราคา (เดิมต้องพิมพ์แยก และขึ้นว่า "รออนุมัติ" ทั้งที่ไม่มีที่ให้อนุมัติ)
export const sellPrice = m => Number(m?.promotionPrice) || Number(m?.basePrice) || 0

export function priceChange(before, after, { by = '', today, reason = '' }) {
  const oldPrice = sellPrice(before), newPrice = sellPrice(after)
  if (!newPrice || oldPrice === newPrice) return null
  const why = reason || (!oldPrice ? 'เพิ่มรุ่นใหม่' : Number(before.basePrice) !== Number(after.basePrice) ? 'ปรับราคาปกติ' : Number(after.promotionPrice) ? 'ตั้งราคาโปร' : 'จบราคาโปร')
  return { model: String(after.model || '').toLowerCase().startsWith(String(after.brand || '').toLowerCase()) ? String(after.model || '') : `${after.brand} ${after.model}`, modelId: after.id || '', date: today, oldPrice: oldPrice || newPrice, newPrice, change: oldPrice ? newPrice - oldPrice : 0, basePrice: Number(after.basePrice) || 0, promotionPrice: Number(after.promotionPrice) || null, reason: why, by, auto: true }
}
