// (v1.0.3296) รถที่ตรวจรับผ่านแล้ว → เข้าสต็อก · เลขตัวถังที่มีในสต็อกอยู่แล้วเติมข้อมูลที่ขาดให้คันเดิม ไม่สร้างคันซ้ำ
const vinKey = v => String(v || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()

/** → { id, merged } · บันทึกไม่สำเร็จจะ throw ให้หน้าที่เรียกไม่เปลี่ยนสถานะเป็น "รับเข้าสต็อกแล้ว" */
export async function receiveToStock({ createDoc, updateDocData }, v, { stock = [], today, companyId }) {
  const key = vinKey(v.vin), old = key.length >= 6 ? stock.find(s => s && !s.deleted && vinKey(s.vin) === key) : null
  if (old) {
    const fill = Object.fromEntries(Object.entries({ color: v.color, variant: v.variant, year: v.year, cost: v.cost, arrivedAt: v.arrivedDate || today }).filter(([k, x]) => x && !old[k]))
    if (['incoming', 'transit'].includes(old.status)) fill.status = 'available'
    if (Object.keys(fill).length) await updateDocData('vehicles', old.id, fill)
    return { id: old.id, merged: true }
  }
  const id = await createDoc('vehicles', {
    brand: v.brand || '', model: v.model || '', variant: v.variant || '', color: v.color || '', vin: v.vin || '', year: v.year || '',
    price: 0, cost: v.cost || 0, status: 'available', mileage: 0, location: v.branch || '', arrivedAt: v.arrivedDate || today,
    ...(v.orderId ? { orderId: v.orderId } : {}), ...(v.orderDate ? { orderDate: v.orderDate } : {}),
    notes: v.notes || `รับเข้าจากหน้ารับรถเข้าสต็อก${v.supplier ? ' (' + v.supplier + ')' : ''}`, companyId: v.companyId || companyId,
  })
  return { id, merged: false }
}
