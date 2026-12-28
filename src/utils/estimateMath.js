// (v1.0.3267) ใบประเมินราคาซ่อม — คำนวณยอด และแปลงเป็นใบงาน · ฟังก์ชันล้วน
const num = v => Number(v) || 0
export function estimateTotals({ parts = [], hours = 0, rate = 0, discount = 0, vatOn = true } = {}) {
  const partsTotal = parts.reduce((a, p) => a + num(p.price) * num(p.qty), 0), laborTotal = Math.round(num(hours) * num(rate))
  const subtotal = partsTotal + laborTotal, discountAmt = Math.round(subtotal * Math.min(100, Math.max(0, num(discount))) / 100)
  const vat = vatOn ? Math.round((subtotal - discountAmt) * 0.07) : 0
  return { partsTotal, laborTotal, subtotal, discountAmt, vat, grand: subtotal - discountAmt + vat }
}
/** ใบประเมิน → ค่าตั้งต้นของใบงานซ่อม (ส่วนลดหักจากค่าแรงก่อน เพื่อให้ยอดก่อน VAT ตรงกับใบประเมิน) */
export function jobFromEstimate(e = {}) {
  const parts = (e.items || []).filter(Boolean).map(i => ({ partId: i.partId || '', name: i.name || 'อะไหล่', qty: num(i.qty) || 1, price: num(i.price), cost: num(i.cost), unit: i.unit || '' }))
  const off = num(e.discountAmt), labor = num(e.laborTotal), cut = Math.min(off, labor)
  let left = off - cut
  if (left > 0) { const sum = parts.reduce((a, p) => a + p.price * p.qty, 0); if (sum > 0) { const k = Math.max(0, sum - left) / sum; parts.forEach(p => { p.price = Math.round(p.price * k * 100) / 100 }) } }
  return { estimateId: e.id || '', custName: e.customer || '', phone: e.phone || '', plate: e.plate || '', model: e.model || '', brand: e.brand || '', customerId: e.customerId || null, labor: labor - cut, parts,
    desc: e.desc || parts.map(p => p.name).join(', ') }
}
