// (v1.0.2773) ชื่อช่องจริงของใบจอง — ใบจองเก็บสีที่ colorOut, เบอร์ที่ phone, ทะเบียนที่ whitePlate/redPlate, ส่วนลดใน sale
// หลายหน้าเคยอ่าน b.color / b.custPhone / b.plate / b.discount ซึ่งว่างเสมอ (สรุปสีขายดีขึ้น "ไม่ระบุสี", ใบส่งมอบไม่มีเบอร์)
const num = v => Number(String(v ?? '').replace(/,/g, '')) || 0
export const bookingColor = b => String(b?.colorOut || b?.color || '').trim()
export const bookingPhone = b => String(b?.phone || b?.custPhone || '').trim()
export const bookingPlate = b => String(b?.whitePlate || b?.plate || b?.redPlate || '').trim()
export const bookingDiscount = b => num(b?.sale?.discount) || num(b?.discount)
/** ของแต่งที่ขาย (ไม่รวมของแถม) */
export const bookingAccessories = b => (b?.sale?.items || []).reduce((n, i) => n + num(i?.salePrice), 0) || num(b?.accessories)
