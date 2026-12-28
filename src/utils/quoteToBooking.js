import { quoteRate, isCashQuote, CASH_BOOKING } from './installment.js'
import { flatPay, rateVal } from './shopRate.js'
// (2026-11-02) ใบเสนอราคา → ใบจอง โดยไม่ต้องพิมพ์ซ้ำ
// เดิมเซลส์ทำใบเสนอราคาแล้วต้องกรอกลูกค้า/รุ่น/ราคา/ส่วนลด/ของแถม/ไฟแนนซ์ใหม่หมดตอนจอง และกรอกอีกรอบในข้อมูลเอกสารขาย
// ตอนนี้กด "📝 จองเลย" ในใบเสนอราคา → ฟอร์มจองเปิดพร้อมค่าครบ และของแถม/ส่วนลด/ค่าจดทะเบียนลง bookings.sale ให้เลย

const num = v => Number(v) || 0

// หา brand/model/variant จาก vehicleLabel ("BRAND MODEL VARIANT") ของใบเสนอราคารุ่นเก่าที่ไม่ได้เก็บแยก
export function vehicleOfQuote(q, vehicles = []) {
  if (q?.brand || q?.model) return { brand: q.brand || '', model: q.model || '', variant: q.variant || '' }
  const label = String(q?.vehicleLabel || '').replace(/\s+/g, ' ').trim().toLowerCase()
  const v = label && vehicles.find(x => `${x.brand} ${x.model} ${x.variant}`.replace(/\s+/g, ' ').trim().toLowerCase() === label)
  if (v) return { brand: v.brand || '', model: v.model || '', variant: v.variant || '' }
  const [brand = '', model = '', ...rest] = String(q?.vehicleLabel || '').split(/\s+/).filter(x => x && x !== 'undefined')
  return { brand, model, variant: rest.join(' ') }
}

export function quoteToWizard(q, vehicles = []) {
  if (!q) return null
  const acc = Array.isArray(q.accessories) ? q.accessories : []
  const paid = acc.filter(a => !a.free)
  const items = acc.filter(a => a?.name).map(a => ({
    name: a.name, detail: '', cost: '',
    giftValue: a.free ? num(a.price) || '' : '',
    salePrice: a.free ? '' : num(a.price) || '',
    campaign: false,
  }))
  const note = [q.tradeIn ? `รถเทิร์น ${num(q.tradeIn).toLocaleString('th-TH')} บาท` : '', q.notes || ''].filter(Boolean).join(' · ')
  return {
    custName: q.customerName || '',
    phone: q.phone || '',
    customerId: q.customerId || null,
    ...(q.salesperson ? { salesName: q.salesperson } : {}),
    ...vehicleOfQuote(q, vehicles),
    colorOut: q.color || '',
    price: num(q.basePrice),
    discount: num(q.discount),
    accessories: paid.reduce((s, a) => s + num(a.price), 0),
    down: num(q.downPayment),
    ...(q.term ? { installments: num(q.term) } : {}),
    ...(quoteRate(q) != null ? { interestRate: quoteRate(q) } : {}),
    ...(isCashQuote(q) ? { cash: true, down: 0 } : {}),
    ...(num(q.tradeIn) > 0 ? { tradeIn: num(q.tradeIn) } : {}),
    quotationId: q.id || null,
    sale: { items, discount: num(q.discount) || '', regFee: num(q.regFee) || '', ...(num(q.tradeIn) > 0 ? { tradeIn: num(q.tradeIn) } : {}), note },
  }
}

// (v1.0.2759) จองลูกค้าที่มีใบเสนอราคาค้างอยู่ → ใบล่าสุดที่ยังไม่จอง/ไม่ปฏิเสธ (ภายใน 60 วัน) เอามาเติมให้เอง
const digits = p => String(p || '').replace(/\D/g, '').slice(-9)
const dayOf = q => String(q.createdDate || (typeof q.createdAt === 'string' ? q.createdAt : q.createdAt?.seconds ? new Date(q.createdAt.seconds * 1000).toISOString() : '')).slice(0, 10)
export function openQuoteFor(quotes = [], { customerId = null, phone = '' } = {}, today = '', days = 60) {
  const k = digits(phone)
  const from = today ? new Date(Date.parse(today) - days * 86400000).toISOString().slice(0, 10) : ''
  return (quotes || [])
    .filter(q => q && !q.deleted && !q.bookingId && q.status !== 'rejected'
      && ((customerId && q.customerId === customerId) || (k.length === 9 && digits(q.phone) === k))
      && (!from || !dayOf(q) || dayOf(q) >= from))
    .sort((a, b) => dayOf(b).localeCompare(dayOf(a)))[0] || null
}

/** (v1.0.2773) จองเร็วจากหน้าลูกค้า: ช่องที่ได้จากใบเสนอ (f = quoteToWizard) คิดยอดจัด/ค่างวดแบบเดียวกับฟอร์มจอง 4 ขั้น */
export function quickBookingFields(f, price) {
  const p = num(price) || f.price, net = p - num(f.discount) + num(f.accessories) - num(f.tradeIn), fin = Math.max(net - num(f.down), 0)
  const term = f.installments || 60, rate = rateVal(f.interestRate) // (v1.0.3274) ไม่รู้ดอกเบี้ย = ไม่คิดค่างวด
  return {
    brand: f.brand || '', model: f.model, variant: f.variant || '', ...(f.colorOut ? { colorOut: f.colorOut } : {}),
    price: p, down: num(f.down), financeAmount: fin, installments: term, interestRate: rate ?? 0,
    monthly: flatPay(fin, rate, term),
    ...(f.cash ? CASH_BOOKING : {}),
    quotationId: f.quotationId || null, sale: { ...f.sale, ...(f.cash ? {} : { loanShift: num(f.accessories) - num(f.discount) - num(f.tradeIn) }) },
  }
}

/** (v1.0.2827) ส่วนลด/ของแต่งที่พิมพ์ในฟอร์มจอง 4 ขั้น → เก็บลงข้อมูลเอกสารขาย (เดิมหักในยอดจัดแต่ไม่ได้บันทึกว่าลดเท่าไร) */
export function wizardSale(w = {}) {
  const items = [...(w.sale?.items || [])], extra = num(w.accessories) - items.reduce((t, i) => t + num(i.salePrice), 0)
  if (extra > 0) items.push({ name: 'อุปกรณ์เสริม', detail: '', cost: '', giftValue: '', salePrice: extra, campaign: false })
  if (!w.sale && !num(w.discount) && !items.length) return null
  return { ...(w.sale || {}), items, discount: num(w.discount) || '', ...(w.cash ? {} : { loanShift: num(w.accessories) - num(w.discount) - num(w.tradeIn) }) }
}
