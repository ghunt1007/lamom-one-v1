// (v1.0.2960) 📝 ใบคำขอสินเชื่อ/เช่าซื้อที่ลูกค้ากรอก → ร่างใบยื่นไฟแนนซ์ + อาชีพ/รายได้ในแฟ้มลูกค้า · ฟังก์ชันล้วน
import { occupationFromText, matchBankOption, bankNamed, docsFor } from './finDocList.js'
import { flatMonthly } from './installment.js'
import { AFFORD_PCT } from './payQuestions.js'

const key = s => String(s || '').toLowerCase().replace(/^\s*(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/[^a-z0-9ก-๙]/g, '')
const tel = v => { const d = String(v || '').replace(/\D/g, '').slice(-9); return d.length === 9 ? d : '' }
const baht = n => `${Number(n || 0).toLocaleString('en-US')} บาท`

/** ยอดจัดคิดจากราคา−ดาวน์ ถ้าใบไม่ได้เขียน · ค่างวดคิดเมื่อมีดอกเบี้ยในใบเท่านั้น */
export function loanNumbers(x, price = 0) {
  const p = x.price || price || 0, down = x.down || (p && x.loan && p > x.loan ? p - x.loan : 0), loan = x.loan || (p > down ? p - down : 0)
  const monthly = x.monthly || (p && x.rate > 0 && x.months ? flatMonthly(p, down / p * 100, x.months, x.rate).monthly : 0)
  return { price: p, down, loan, monthly }
}
/** ใบยื่นเดิมที่ยังเปิดอยู่ของคนนี้ (ธนาคารเดียวกัน หรือฝั่งใดฝั่งหนึ่งยังไม่ระบุธนาคาร) */
export function sameLoanApp(x, o) {
  if (!o || o.deleted || !['draft', 'submitted', 'pending'].includes(o.status)) return false
  const who = x.phone && tel(o.phone) ? tel(o.phone) === tel(x.phone) : !!key(x.name) && key(o.custName) === key(x.name)
  return who && (!x.bank || !o.bank || !!matchBankOption(x.bank, [o.bank]) || (!!bankNamed(x.bank) && bankNamed(x.bank) === bankNamed(o.bank)))
}
/** เติมเฉพาะช่องที่ใบเดิมยังว่าง */
export function loanFill(x, o, price) {
  const n = loanNumbers(x, price), want = { bank: x.bank, vehicle: x.model, occupation: occupationFromText(x.occupation), vehiclePrice: n.price, downPayment: n.down, loanAmount: n.loan, tenure: x.months, rate: x.rate, monthlyPayment: n.monthly, phone: x.phone }
  return Object.fromEntries(Object.entries(want).filter(([k, v]) => v && !o[k]))
}
/** อาชีพ/รายได้/ภาระผ่อน ที่แฟ้มลูกค้ายังว่าง */
export function custFill(x, c) {
  const want = { occupation: occupationFromText(x.occupation), monthlyIncome: x.income, monthlyDebt: x.debt }
  return Object.fromEntries(Object.entries(want).filter(([k, v]) => v && !c[k]))
}
/** ข้อสังเกตก่อนส่งธนาคาร */
export function loanHints(x, price = 0) {
  const n = loanNumbers(x, price), out = []
  if (!x.signed && x.signed !== null) out.push('✍️ ยังไม่เห็นลายเซ็นลูกค้า — ให้เซ็นก่อนส่งธนาคาร')
  const miss = [!x.bank && 'ธนาคาร', !n.loan && 'ยอดจัด', !x.months && 'จำนวนงวด', !x.occupation && 'อาชีพ', !x.income && 'รายได้'].filter(Boolean)
  if (miss.length) out.push(`⚠️ ในใบยังไม่มี: ${miss.join(' · ')}`)
  if (x.income && n.monthly) {
    const pct = Math.round((n.monthly + (x.debt || 0)) / x.income * 100)
    out.push(pct > AFFORD_PCT ? `⚠️ ค่างวด${x.debt ? 'รวมภาระเดิม' : ''} ${baht(n.monthly + (x.debt || 0))} = ${pct}% ของรายได้ (เกณฑ์ผ่อนไหว ${AFFORD_PCT}%) — ลองเพิ่มดาวน์หรือหาผู้ค้ำก่อนยื่น` : `✅ ค่างวด${x.debt ? 'รวมภาระเดิม' : ''} = ${pct}% ของรายได้`)
  }
  out.push(`📄 เอกสารที่ต้องแนบ: ${docsFor(occupationFromText(x.occupation)).join(' · ')}`)
  return out
}
