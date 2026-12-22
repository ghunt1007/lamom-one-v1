// (v1.0.2829) แก้ใบเสนอเดิม / ออกใบใหม่จากใบเดิม — ยกทุกช่องของใบเดิมมาใส่ฟอร์ม ไม่ต้องพิมพ์ใหม่
const num = v => Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : 0
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')
// "S07 (2024)" ในรายการรถ = "S07" ที่คนพิมพ์
const noYear = m => norm(String(m || '').replace(/\(\d{4}\)/g, ''))

// แก้ทับใบเดิมได้เฉพาะร่างที่ลูกค้ายังไม่เคยเห็น — ใบที่ส่ง/มีลิงก์แล้วต้องออกใบใหม่ ใบเดิมจะได้ไม่เปลี่ยนตัวเลขเอง
export const quoteEditable = q => !!q && q.status === 'draft' && !q.shareToken && !q.bookingId

// หารุ่นในรายการรถ: ชื่อเต็มตรงกันก่อน แล้วค่อยใกล้เคียง (กันได้รุ่นย่อยตัวแรกแทนตัวที่เสนอไว้ ราคาคนละตัว)
export function pickVehicle(vehicles = [], label = '') {
  const q = norm(label)
  if (!q) return null
  const full = v => norm(`${v.brand} ${v.model} ${v.variant || ''}`)
  const short = v => norm(`${v.brand} ${v.model}`)
  return vehicles.find(v => full(v) === q) || vehicles.find(v => full(v).includes(q))
    || vehicles.filter(v => q.includes(full(v))).sort((a, b) => full(b).length - full(a).length)[0]
    || vehicles.find(v => q.includes(short(v)) || short(v).includes(q))
    || vehicles.find(v => { const m = noYear(v.model); return !!m && q.split(' ').includes(m) }) || null
}

export function quotePrefill(q = {}, over = {}) {
  return {
    fromQuote: q.id || '', customerId: q.customerId || null, customerName: q.customerName || '', phone: q.phone || '',
    interestedModel: [q.brand, q.model, q.variant].filter(Boolean).join(' ') || q.vehicleLabel || '', interestedColor: q.color || '',
    basePrice: num(q.basePrice), regFee: num(q.regFee), discount: num(q.discount), tradeIn: num(q.tradeIn),
    payType: q.payType || '', downPayment: num(q.downPayment), term: num(q.term), rate: q.rate ?? null,
    accessories: (Array.isArray(q.accessories) ? q.accessories : []).filter(a => a && typeof a === 'object' && a.name)
      .map(a => ({ id: a.id || null, name: String(a.name), price: num(a.price), free: !!a.free })),
    programIds: Array.isArray(q.programIds) ? q.programIds : [], financeCo: q.financeCo || '', promoUntil: q.promoUntil || '',
    salesperson: q.salesperson || '', notes: q.notes || '', ...over,
  }
}

// แยกอุปกรณ์ของใบเดิม: ที่ยังอยู่ในรายการร้าน → ติ๊กให้ · ที่เหลือ → รายการพิมพ์เอง (ไม่หายเงียบ)
export function splitAccessories(list = [], catalog = []) {
  const modes = {}, custom = []
  for (const a of list || []) {
    const hit = a.id && catalog.find(c => c.id === a.id && !(c.id in modes))
    if (hit) modes[hit.id] = a.free ? 'free' : 'paid'
    else custom.push({ name: a.name, price: num(a.price), free: !!a.free })
  }
  return { modes, custom }
}

// ลูกค้าคนนี้มีใบเสนอรุ่นเดียวกันอยู่แล้ว → ให้กดใช้ตัวเลขใบเดิมได้ (ใบล่าสุดที่ไม่ได้ปฏิเสธและยังไม่เป็นใบจอง)
const ph = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
export function earlierQuote(prefill, quotes = []) {
  if (!prefill || prefill.fromQuote) return null
  const id = prefill.customerId, phone = ph(prefill.phone), name = norm(prefill.customerName), model = norm(prefill.interestedModel)
  const same = q => id && q.customerId ? q.customerId === id : phone && ph(q.phone) ? ph(q.phone) === phone : !!name && norm(q.customerName) === name
  const car = q => { const m = noYear(q.model); return !model || (!!m && model.includes(m)) }
  const at = q => `${String(q.createdDate || '').slice(0, 10)}|${typeof q.createdAt === 'string' ? q.createdAt : ''}`
  return quotes.filter(q => q && !q.deleted && !q.bookingId && ['draft', 'sent', 'accepted'].includes(q.status) && same(q) && car(q)).sort((a, b) => at(b).localeCompare(at(a)))[0] || null
}
// ของใบเดิมทุกช่อง + ส่วนลดที่เพิ่งอนุมัติ/เงื่อนไขใหม่ที่ส่งมากับฟอร์ม · ร่างที่ยังไม่ส่ง = แก้ใบเดิม ไม่เพิ่มใบซ้ำ
export function reuseQuote(q, prefill = {}) {
  const over = quoteEditable(q) ? { editId: q.id } : {}
  if (!q.customerId && prefill.customerId) over.customerId = prefill.customerId
  if (!q.phone && prefill.phone) over.phone = prefill.phone
  if (prefill.discount > 0) over.discount = num(prefill.discount)
  if (prefill.payType === 'cash') over.payType = 'cash'
  for (const k of ['downPayment', 'term']) if (num(prefill[k]) > 0) over[k] = num(prefill[k])
  if (prefill.rate != null && prefill.rate !== '' && Number.isFinite(Number(prefill.rate))) over.rate = Number(prefill.rate)
  if (prefill.interestedColor) over.interestedColor = prefill.interestedColor
  return quotePrefill(q, over)
}
