// (v1.0.2109) รถเทิร์นที่ประเมินแล้วของลูกค้า → ใส่มูลค่าเทิร์นอินในใบเสนอราคาให้เอง (สุทธิหลังหักหนี้ค้าง)
// หาจาก customerId ก่อน แล้วค่อยชื่อ (ไม่สนช่องว่าง/คำนำหน้า) · ข้ามที่ลูกค้าปฏิเสธ/ขายต่อแล้ว/ยังไม่มีราคาเสนอ
const norm = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()
export function tradeInForCustomer(rows = [], { customerId = '', name = '' } = {}) {
  const ok = (rows || []).filter(t => t && !t.deleted && Number(t.offerPrice) > 0 && !['declined', 'sold'].includes(t.status))
  const nm = norm(name)
  const hits = ok.filter(t => (customerId && t.customerId === customerId) || (!t.customerId && nm.length >= 2 && norm(t.customer) === nm))
  if (!hits.length) return null
  const t = hits.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
  const offer = Math.round(Number(t.offerPrice) || 0), loan = Math.round(Number(t.outstandingLoan) || 0)
  return { id: t.id, offer, loan, net: Math.max(offer - loan, 0), car: String(t.oldCar || '').replace(/^—$/, '').trim(), status: t.status }
}
