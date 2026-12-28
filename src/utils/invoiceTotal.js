// (v1.0.3285) ยอดของใบแจ้งหนี้/เอกสารการเงิน คิดที่เดียว (แยกจากไฟล์พิมพ์ เพื่อให้ส่วนอื่นใช้ได้)
export function calcDoc(doc) {
  const r2 = n => Math.round(n * 100) / 100
  const items = doc?.items || []
  const subtotal = r2(items.reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0))
  const vat = r2(items.reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0) * ((+i.vat || 0) / 100), 0))
  // ราคาจากใบจองรวม VAT แล้ว → ยอดรวม = ราคาเดิมพอดี (ไม่ปัดเศษเพี้ยน)
  return { subtotal, vat, total: doc?.grossTotal != null ? doc.grossTotal : r2(subtotal + vat) }
}

/** ราคาที่พิมพ์ + วิธีคิด VAT → รายการที่เก็บ (ราคาต่อหน่วยก่อน VAT เสมอ) · typed = ราคาที่คนพิมพ์ ใช้ตอนแก้ไข */
export function priceItems(rows, vatMode = 'add') {
  const vat = vatMode === 'none' ? 0 : 7, incl = vatMode === 'incl'
  const items = rows.map(i => ({ ...i, unit: 'ชิ้น', typed: i.price, price: incl ? i.price / 1.07 : i.price, vat }))
  return { items, vatMode, ...(incl ? { grossTotal: Math.round(rows.reduce((a, i) => a + i.qty * i.price, 0) * 100) / 100 } : {}) }
}
