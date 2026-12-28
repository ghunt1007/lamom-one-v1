// (v1.0.1898) LINE: "ออกใบเสนอ <ลูกค้า> <รุ่น> [ลด 20000] [ดาวน์ 20%] [72 งวด]" → ใบเสนอราคา (ร่าง) ในระบบ
// ทุกใบที่เสนอลูกค้าถูกบันทึก → เตือนตามผล 09:00 / ตอบผลใน LINE ได้ · ฟังก์ชันล้วน ทดสอบได้
import { QUOTE_REG_FEE } from './regFee.js'
import { flatPay, rateVal } from './shopRate.js'
import { variantIn } from './variantPick.js'
import { carLabel } from './carLabel.js'

const num = s => Number(String(s).replace(/,/g, ''))
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '')

export function parseQuoteCreate(t = '') {
  const t0 = String(t).trim().replace(/\s+/g, ' ')
  // (v1.0.2031) "ทำใบเสนอให้วิภา S07" / ชื่อขึ้นก่อน "วิภาขอใบเสนอ (S07)"
  // (v1.0.2935) รุ่นขึ้นก่อน + เบอร์ลูกค้าใหม่: "ทำใบเสนอ S07 ให้สมปอง 0891112222 ดาวน์ 20%"
  { const x = t0.match(/^((?:ออก|ทำ|สร้าง)\s?ใบ\s?เสนอ(?:ราคา)?)\s+([A-Za-z][^ก-๙]*?)\s*(?:สี\S+\s+)?ให้\s*(?:กับ)?\s*((?:คุณ\s*)?[ก-๙]{2,30}(?:\s[ก-๙]{2,30})?)\s*(0\d[\d-]{7,10})\s*(.*)$/)
    if (x) return parseQuoteCreate(`${x[1]} ${x[3]} ${x[4]} ${x[2]} ${x[5]}`) }
  // (v1.0.2944) "แก้ใบเสนอวิภา ลด 10000" · "แก้ใบเสนอวิภา ลดเพิ่ม 10000" = ออกใบใหม่จากใบเดิม (ลดเพิ่ม = บวกจากส่วนลดเดิม)
  { const x = t0.match(/^(?:แก้|แก้ไข|ปรับ)\s?ใบ\s?เสนอ(?:ราคา)?\s*(?:ของ|ให้)?\s*(?:คุณ\s*)?([ก-๙]{2,20}?)\s*((?:ส่วนลด|ลด|ดาวน์|เงินสด)[\s\S]*|\d{2,3}\s*งวด)$/)
    if (x) return parseQuoteCreate(`ออกใบเสนอ ${x[1]} ${x[2]}`) }
  let m = t0.match(/^(?:ออก|ทำ|สร้าง|ขอ)\s?ใบ\s?เสนอ(?:ราคา)?(?:\s*(?:ใหม่|อีกใบ))?(?:\s+|\s*ให้\s*(?:คุณ\s*)?)(.+)$/)
  if (!m) { const nf = t0.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ขอ|อยากได้|ต้องการ)\s?ใบ\s?เสนอ(?:ราคา)?(?:\s+(.+))?$/); if (nf && !/^(?:ใคร|ลูกค้า|ผม|ฉัน|หนู|เรา|พี่|น้อง|เขา|เค้า|ยัง|มี|คน)/.test(nf[1])) m = [nf[0], `${nf[1]} ${nf[2] || ''}`.trim()] }
  if (!m || /ไหม|มั้ย|ยังไง|อย่างไร|กี่|ใคร|บ้าง|[?？]/.test(m[1])) return null
  let rest = ' ' + m[1] + ' '
  const more = /\sลด(?:เพิ่ม(?:อีก)?|อีก)\s*\d/.test(rest)
  if (more) rest = rest.replace(/(\sลด)(?:เพิ่ม(?:อีก)?|อีก)/, '$1')
  const take = re => { const x = rest.match(re); if (x) rest = rest.replace(x[0], ' '); return x }
  const cash = !!take(/\s(?:(?:ซื้อ|จ่าย|ชำระ)\s?(?:เงิน)?สด|เงินสด|สด(?=\s*$))(?=\s)/)
  const rt = take(/\s(?:ดอก(?:เบี้ย)?)\s*(\d{1,2}(?:\.\d+)?)\s*%?(?=\s)/) // (v1.0.3274) "ดอก 2.5"
  const rate = rt && +rt[1] <= 15 ? +rt[1] : null
  const dc = take(/\s(?:ส่วนลด|ลด)\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(หมื่น|แสน|k|บาท)?(?=\s)/i)
  const discount = dc ? Math.round(num(dc[1]) * ({ หมื่น: 1e4, แสน: 1e5, k: 1e3, K: 1e3 }[dc[2]] || 1)) : null
  const dp = take(/\sดาวน์\s*(\d{1,2}(?:\.\d+)?)\s*%(?=\s)/) || take(/\sดาวน์\s*([1-9]\d)(?=\s+(?!หมื่น|แสน|ล้าน|k\b|บาท|\d+\s*%)|\s*$)/i) // (v1.0.2964) \"ดาวน์ 20 72 งวด\" = 20%
  // (v1.0.2018) ดาวน์เป็นบาท: "ดาวน์ 2 แสน" / "ดาวน์ 200,000" / "ดาวน์ 150k"
  const da = dp ? null : take(/\sดาวน์\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(หมื่น|แสน|ล้าน|k|บาท)?(?=\s)/i)
  const downAmount = da ? Math.round(num(da[1]) * ({ หมื่น: 1e4, แสน: 1e5, ล้าน: 1e6, k: 1e3, K: 1e3 }[da[2]] || 1)) : null
  const tm = take(/\s(\d{2,3})\s*(?:งวด|เดือน)(?=\s)/)
  const months = tm ? +tm[1] : null
  if (months != null && (months < 12 || months > 96)) return null
  const words = rest.trim().replace(/^คุณ\s*/, '')
  if (!words) return { bad: true }
  // (v1.0.2031) ชื่ออย่างเดียว → ใช้รุ่นที่ลูกค้าสนใจในแอป (ตรวจตอนออกใบ)
  const nameOnly = words.split(' ').length < 2
  if (downAmount != null && downAmount < 1000) return { bad: true } // "ดาวน์ 20" ไม่มี % = ไม่ชัด
  return { words, discount, ...(more && discount ? { more: true } : {}), downPct: dp ? +dp[1] : null, months, ...(cash ? { cash: true } : {}), ...(rate != null ? { rate } : {}), ...(downAmount ? { downAmount } : {}), ...(nameOnly ? { nameOnly: true } : {}) }
}

// แยก "ชื่อลูกค้า" กับ "รุ่นรถ": หาจุดแบ่งแรกที่ส่วนหลังเจอรุ่นในแคตตาล็อก (findModels ส่งเข้ามาเพื่อไม่ผูกกับโมดูลอื่น)
export function splitNameModel(words = '', catalog = [], findModels) {
  const tok = String(words).trim().split(/\s+/)
  for (let i = 1; i < tok.length; i++) {
    const model = findModels(tok.slice(i).join(' '), catalog)[0]
    if (model) return { name: tok.slice(0, i).join(' '), model, modelText: tok.slice(i).join(' ') }
  }
  return null
}

// รุ่นย่อยที่พิมพ์มา ไม่งั้นรุ่นเริ่มต้น (ราคาต่ำสุด) — เหมือนคิดค่างวด
export function pickVariant(catalog = [], model = '', text = '') {
  const vs = catalog.filter(v => v && String(v.model).trim() === model && Number(v.price) > 0).sort((a, b) => a.price - b.price)
  return variantIn(text, vs) || vs[0] || null
}

export const QUOTE_DEFAULT_DOWN = 25
export const QUOTE_DEFAULT_MONTHS = 60

// คำนวณเหมือนหน้า ใบเสนอราคา (finalPrice = ราคา + ค่าจด − ส่วนลด · ค่างวด flat)
// approvedDiscount = ส่วนลดที่ผู้จัดการอนุมัติแล้วให้ลูกค้าคนนี้/รุ่นนี้ (v1.0.1905) → ใช้ได้ถึงยอดนั้นแม้เกิน 15%
export function quoteRecordFromLine({ customer = {}, name = '', v, discount = 0, downPct, downAmount = 0, months, rate, sales = '', today, validUntil, approvedDiscount = 0, tradeIn = 0, cash = false, regFee = QUOTE_REG_FEE }) {
  const price = Number(v?.price) || 0
  if (!price) return null
  if (discount < 0 || discount > Math.max(price * 0.15, Number(approvedDiscount) || 0)) return null
  // (v1.0.2110) มูลค่ารถเทิร์นที่ประเมินแล้ว (สุทธิ) หักจากราคา เหมือนฟอร์มในแอป
  const ti = Number(tradeIn) > 0 && Number(tradeIn) < price ? Math.round(Number(tradeIn)) : 0
  const finalPrice = price + regFee - discount - ti
  const pct = downPct ?? QUOTE_DEFAULT_DOWN
  const term = months ?? QUOTE_DEFAULT_MONTHS
  if (!cash && downAmount && (downAmount < 0 || downAmount >= finalPrice)) return null
  const downPayment = downAmount ? Math.round(downAmount) : Math.round(finalPrice * pct / 100 / 1000) * 1000
  const loan = finalPrice - downPayment
  const monthlyPayment = flatPay(loan, rate, term) // ไม่รู้ดอกเบี้ย = 0 ยังไม่คิดค่างวด
  const pay = cash ? { payType: 'cash', downPayment: 0, term: 0, rate: null, monthlyPayment: 0 } : { downPayment, term, rate: rateVal(rate), monthlyPayment }
  const custName = [customer.firstName, customer.lastName].filter(Boolean).join(' ').trim() || String(name).replace(/^คุณ\s*/, '').trim()
  return {
    customerId: customer.id || null, customerName: custName, phone: customer.phone || '',
    vehicleLabel: carLabel(v.brand, v.model, v.variant) || `${v.brand || ''} ${v.model || ''} ${v.variant || ''}`.trim(),
    brand: v.brand || '', model: v.model || '', variant: v.variant || '', basePrice: price, color: String(customer.interestedColor || '').replace(/^สี\s*/, ''),
    regFee, ...pay, accessories: [], discount, tradeIn: ti, finalPrice,
    programIds: [], financeCo: '', status: 'draft', createdDate: today, validUntil,
    salesperson: sales, notes: 'ออกจาก LINE', via: 'line', variantOk: true, // (v1.0.2901) ออกหลังแก้เรื่องรุ่นย่อยแล้ว
  }
}

// (v1.0.1905) ส่วนลดที่อนุมัติแล้ว (price_negotiations status approved) ของลูกค้าชื่อนี้ + รุ่นนี้ · ใหม่สุดก่อน · 60 วัน
// ชื่อลูกค้าเทียบคำแรก (ไม่สนคำนำหน้า "คุณ") · รุ่นเทียบแบบไม่สนช่องว่าง/ตัวพิมพ์ (รุ่นว่าง = ใช้ได้ทุกรุ่น)
export function approvedDiscountFor(rows, { name = '', model = '', sales = '', today = '', customerId = '', phone = '', norm = x => String(x || '').trim() } = {}) {
  const first = x => String(x || '').replace(/^คุณ\s*/, '').trim().split(/\s+/)[0].toLowerCase()
  const nm = x => String(x || '').toLowerCase().replace(/[\s-]/g, '')
  const ph = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
  const want = first(name), m = nm(model)
  if (!want && !customerId && !ph(phone)) return null
  // (v1.0.1992) คำขอที่ผูกลูกค้า (customerId/เบอร์) จับคู่ด้วยข้อมูลนั้นก่อน · ไม่ผูก = เทียบชื่อคำแรกเหมือนเดิม
  const same = r => (r.customerId && customerId) ? r.customerId === customerId : (ph(r.phone) && ph(phone)) ? ph(r.phone) === ph(phone) : (!!want && first(r.customer) === want)
  const since = today ? new Date(Date.parse(today + 'T00:00:00Z') - 60 * 864e5).toISOString().slice(0, 10) : ''
  const hit = (rows || []).filter(r => r && !r.deleted && r.status === 'approved' && same(r)
    && (!sales || !r.sales || norm(r.sales) === norm(sales))
    && (!m || !nm(r.model) || nm(r.model).includes(m) || m.includes(nm(r.model)))
    && (!since || String(r.date || '') >= since))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  return hit[0] ? { discount: Number(hit[0].discount) || 0, id: hit[0].id || '', date: hit[0].date || '' } : null
}

// (v1.0.1922) ส่วนลดอนุมัติแล้ว (≤ days วัน) แต่ยังไม่มีใบเสนอราคาของลูกค้าคนนี้ที่ออกตั้งแต่วันขอ → เตือนเซลส์ออกใบเสนอ
// จับคู่ชื่อคำแรก (ไม่สนคำว่า "คุณ") · ใบที่ไม่เอาแล้ว/ยกเลิกไม่นับ
export function approvedNoQuote(negs = [], quotes = [], today = '', { days = 7 } = {}) {
  const first = x => String(x || '').replace(/^คุณ\s*/, '').trim().split(/\s+/)[0].toLowerCase()
  const since = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const qs = (quotes || []).filter(q => q && !q.deleted && !['cancelled'].includes(q.status))
  const ph = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
  const sameCust = (q, n) => (q.customerId && n.customerId) ? q.customerId === n.customerId : (ph(q.phone) && ph(n.phone)) ? ph(q.phone) === ph(n.phone) : first(q.customerName) === first(n.customer)
  const seen = new Set()
  return (negs || []).filter(n => n && !n.deleted && n.status === 'approved' && String(n.date || '') >= since && first(n.customer))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .filter(n => { const k = (n.customerId || first(n.customer)) + '|' + String(n.sales || '').trim(); if (seen.has(k)) return false; seen.add(k); return true })
    // (v1.0.1993) คำขอที่ผูกลูกค้า → เทียบใบเสนอด้วย customerId/เบอร์ (ชื่อซ้ำคนละคนไม่ถือว่ามีใบแล้ว)
    .filter(n => !qs.some(q => sameCust(q, n) && String(q.createdDate || '').slice(0, 10) >= String(n.date || '')))
    .map(n => ({ name: String(n.customer || '').replace(/^คุณ\s*/, '').trim(), model: n.model || '', discount: Number(n.discount) || 0, date: n.date || '', sales: n.sales || '' }))
}

export const QUOTE_CREATE_HELP = '📄 ออกใบเสนอราคาใน LINE:\n• ออกใบเสนอ สมชาย S07\n• ออกใบเสนอ สมชาย S07 ลด 20000 ดาวน์ 20% 72 งวด\n• ออกใบเสนอ สมชาย S07 เงินสด\n(ไม่บอกดาวน์/งวด = ดาวน์ 25% 60 งวด · ส่วนลดเกิน 15% ให้ขอส่วนลดก่อน)'
