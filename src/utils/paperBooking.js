// (v1.0.2774) 📝 ใบจองกระดาษที่ AI อ่านแล้ว แต่ในแอปยังไม่มีใบจอง → ฟอร์มจองที่เติมให้ครบ ตรวจแล้วกดบันทึกครั้งเดียว
// ใช้เลขที่ใบจองจากกระดาษ เพื่อให้จับคู่กับ Google Sheet ได้ตอนซิงก์ (ไม่เกิดใบซ้ำ)
import { knownRate } from './installment.js'
import { modelMatches } from './salesAi.js'
import { colorMatch } from './stockLeads.js'

export const PAPER_BOOKING_KEY = 'lamom_booking_prefill'
const flat = s => String(s || '').toLowerCase().replace(/[\s\-_/.()]/g, '')
const nameKey = s => flat(s).replace(/^(นางสาว|นาย|นาง|คุณ|mr|mrs|ms|เซลส์|sale)/, '')
const p9 = p => String(p || '').replace(/\D/g, '').slice(-9)
const pos = v => (Number(v) > 0 ? Math.round(Number(v)) : 0)

/** ชื่อเซลส์ในกระดาษ (มักมีแค่ชื่อเล่น/ชื่อต้น) → ชื่อในระบบ · ตรงมากกว่า 1 คน = ไม่เดา */
export function sellerFromPaper(name, staff = []) {
  const k = nameKey(name)
  if (k.length < 2) return ''
  const names = [...new Set((staff || []).map(s => String((typeof s === 'string' ? s : s?.name) || '').trim()).filter(Boolean))]
  const exact = names.filter(n => nameKey(n) === k)
  const hits = exact.length ? exact : names.filter(n => nameKey(n).startsWith(k) || k.startsWith(nameKey(n)) || nameKey(n).endsWith(k))
  return hits.length === 1 ? hits[0] : ''
}

/** รุ่นในกระดาษ → รุ่น/รุ่นย่อยในแค็ตตาล็อก (ไม่เจอ = ใช้คำในกระดาษ ให้คนเลือกเอง) */
export function vehicleFromPaper(bf = {}, vehicles = []) {
  const text = [bf.brand, bf.model, bf.variant].filter(Boolean).join(' ').trim()
  if (!text) return { brand: '', model: '', variant: '', matched: false }
  const hits = modelMatches(text, vehicles, 30)
  if (!hits.length) return { brand: bf.brand || '', model: String(bf.model || '').trim(), variant: String(bf.variant || '').trim(), matched: false }
  // รุ่นย่อย: คำในกระดาษตรงก่อน ไม่มีคำ → ราคาตรง → ไม่เดา (เก็บคำในกระดาษไว้)
  const t = flat(text), same = hits.filter(v => v.model === hits[0].model)
  const byWord = same.filter(v => flat(v.variant) && t.includes(flat(v.variant))).sort((a, b) => flat(b.variant).length - flat(a.variant).length)[0]
  // คำรุ่นย่อยในกระดาษที่ไม่ตรงแค็ตตาล็อก: เก็บคำนั้นไว้ ไม่เปลี่ยนเป็นรุ่นอื่นเพราะราคาบังเอิญเท่ากัน
  const said = String(bf.variant || '').trim() || String(bf.model || '').replace(new RegExp([hits[0].brand, String(hits[0].model).replace(/\s*\(\d{4}\)\s*$/, '')].filter(Boolean).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi'), ' ').replace(/\(?\b20\d\d\b\)?/g, ' ').replace(/\s+/g, ' ').trim()
  const byPrice = !said && bf.price > 0 ? same.filter(v => Math.abs((Number(v.price) || 0) - bf.price) < 1) : []
  const v = byWord || (byPrice.length === 1 ? byPrice[0] : null) || (!said && same.length === 1 ? same[0] : null)
  return { brand: hits[0].brand || '', model: hits[0].model || '', variant: v ? v.variant || '' : said, price: v ? Number(v.price) || 0 : 0, matched: true }
}

/** ค่าที่เติมให้ฟอร์มจอง 4 ขั้น — c = แฟ้มลูกค้าที่ผูกแล้ว (ไม่มีก็ใช้ชื่อ/เบอร์จากกระดาษ) */
export function paperBookingPrefill(bf, { customer = null, docCustomer = null, vehicles = [], staff = [], today = '', me = '' } = {}) {
  if (!bf || !(bf.model || bf.price > 0 || bf.bookingNo)) return null
  const c = customer, d = docCustomer || {}
  const car = vehicleFromPaper(bf, vehicles)
  const price = pos(bf.price) || car.price || 0
  const discount = pos(bf.discount) < price ? pos(bf.discount) : 0
  const down = pos(bf.down) < price ? pos(bf.down) : 0
  const months = pos(bf.months) >= 6 && pos(bf.months) <= 96 ? pos(bf.months) : 0
  const old = today ? new Date(Date.parse(today + 'T00:00:00Z') - 180 * 864e5).toISOString().slice(0, 10) : ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(bf.date || '') && (!today || (bf.date <= today && bf.date >= old)) ? bf.date : ''
  return {
    fromPaper: true,
    custName: (c ? [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.name : d.name) || '',
    phone: c?.phone || d.phone || '',
    customerId: c?.id || null,
    salesName: sellerFromPaper(bf.sales, staff) || c?.assignedTo || me || '',
    brand: car.brand, model: car.model, variant: car.variant,
    colorOut: String(bf.color || '').trim(),
    price, discount, down,
    bookingDeposit: pos(bf.deposit),
    ...(months ? { installments: months } : {}),
    ...(/(?:ซื้อ|เงิน|จ่าย)\s*สด|^\s*สด\s*$|^cash$/i.test(bf.financeCo || '') ? { cash: true, down: 0 } : bf.financeCo ? { financeCo: String(bf.financeCo).trim() } : {}),
    ...(bf.bookingNo ? { bookingNo: String(bf.bookingNo).trim() } : {}),
    ...(date ? { bookingDate: date } : {}),
    ...(discount ? { sale: { items: [], discount } } : {}),
  }
}

/** เปิดฟอร์มที่ขั้นไหน: ข้อมูลครบ = ขั้นยืนยันเลย (กดครั้งเดียวจบ) */
export function paperStartStep(w = {}) {
  if (!w.custName) return 1
  if (!w.model || !(w.price > 0) || (w.askCar && !w.quotationId)) return 2 // รุ่นมาจาก "รุ่นที่สนใจ" ไม่ใช่เอกสาร → ให้ดูรุ่น/ราคาก่อน
  if (!(w.bookingDeposit > 0) && !w.rightsOnly) return 3
  return 4
}

/** ลูกค้ามีใบเสนอราคารุ่นเดียวกันค้างอยู่ → ผูกใบเสนอ + เก็บของแถม/ค่าจดทะเบียน/ดอกเบี้ย แต่ราคา ส่วนลด ดาวน์ ยึดตามกระดาษที่ลูกค้าเซ็น */
export function mergeQuoteIntoPaper(w, f) {
  if (!f?.model || !w || w.quotationId) return null
  if (w.model) {
    const a = flat(f.model), b = flat(w.model)
    if (!a.includes(b) && !b.includes(a)) return null
  }
  const color = w.colorOut && f.colorOut && colorMatch(w.colorOut, f.colorOut) ? w.colorOut : (w.colorOut || f.colorOut || '')
  const discount = w.discount || f.discount || 0
  return {
    ...(w.model ? {} : { brand: f.brand || '', model: f.model }),
    quotationId: f.quotationId || null, colorOut: color, variant: w.variant || f.variant || '',
    price: w.price || f.price || 0, discount, down: w.down || f.down || 0, accessories: f.accessories || 0, ...(f.tradeIn ? { tradeIn: f.tradeIn } : {}),
    installments: w.installments || f.installments || 60, interestRate: f.interestRate ?? w.interestRate ?? 2.99,
    ...(f.cash && !w.down ? { cash: true } : {}),
    sale: { ...(f.sale || { items: [] }), discount: discount || '' },
  }
}

/** (v1.0.2775) สลิปเงินจองที่ยังไม่มีใบจอง → ฟอร์มจอง + แจ้งการเงินตรวจยอดในทีเดียว */
export function slipBookingPrefill(slip, c, opts = {}) {
  if (!slip || !c?.id || !(slip.amount > 0)) return null
  const today = opts.today || ''
  const day = String(slip.paidAt || '').slice(0, 10)
  const pre = paperBookingPrefill({ model: c.interestedModel || '', color: c.interestedColor || '', price: 0, deposit: slip.amount, date: day, bookingNo: '' }, { ...opts, customer: c })
    || { fromPaper: true, custName: [c.firstName, c.lastName].filter(Boolean).join(' ').trim(), phone: c.phone || '', customerId: c.id, salesName: c.assignedTo || opts.me || '', brand: '', model: '', variant: '', colorOut: '', price: 0, discount: 0, down: 0, bookingDeposit: Math.round(slip.amount) }
  return { ...pre, paperFrom: 'สลิปเงินจอง', askCar: true, extra: {
    paymentVerifyStatus: 'รอการเงินยืนยัน', paymentVerifyRequestedAt: today,
    paymentSlip: { amount: Number(slip.amount) || 0, paidAt: slip.paidAt || '', bank: slip.bank || '', ref: slip.ref || '', toName: slip.toName || '', via: 'ai-doc' },
  } }
}

/** (v1.0.2775) ไฟแนนซ์อนุมัติแล้วแต่ยังไม่มีใบจอง → ฟอร์มจองจากใบยื่น (รุ่น ราคา ดาวน์ งวด ดอกเบี้ย ธนาคาร) */
export function finBookingPrefill(app, c, opts = {}) {
  if (!app || app.bookingId || !c?.id) return null
  const pre = paperBookingPrefill({ model: app.vehicle || c.interestedModel || '', color: c.interestedColor || '', price: Number(app.vehiclePrice) || 0, down: Number(app.downPayment) || 0, months: Number(app.tenure) || 0, financeCo: app.bank || '' }, { ...opts, customer: c })
  if (!pre) return null
  const rate = knownRate({ rate: app.rate, loan: app.loanAmount, months: app.tenure || app.term, monthly: app.monthlyPayment }) // ผ่อน 0% ก็เป็น 0 จริง
  return { ...pre, ...(rate != null ? { interestRate: rate } : {}), paperFrom: 'ใบยื่นไฟแนนซ์', finAppId: app.id || '' }
}
