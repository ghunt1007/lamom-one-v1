import { knownRate } from './installment.js'

const baht = n => '฿' + Math.round(Number(n) || 0).toLocaleString('en-US')

// (v1.0.2835) ไฟแนนซ์ให้ยอดจัดต่ำกว่าที่ขอ → ลูกค้าต้องดาวน์เพิ่ม · เอกสารไม่บอกดาวน์/ค่างวดใหม่ = คิดให้ (เดิมข้อความลูกค้ายังเป็นดาวน์/งวดเก่า)
export function shortLoan(fin = {}, app = {}) {
  const ok = Number(fin.loanAmount) || 0, asked = Number(app.loanAmount) || 0
  if (!ok) return null
  const out = { approvedLoan: ok }, short = asked - ok
  if (short < 1000) return out
  out.askedLoan = asked
  if (!(fin.down > 0) && Number(app.downPayment) > 0) out.downPayment = Number(app.downPayment) + short
  const n = fin.months > 0 ? fin.months : Number(app.tenure) || 0
  const rate = fin.rate > 0 ? fin.rate : knownRate({ rate: app.rate, loan: asked, months: app.tenure, monthly: app.monthlyPayment })
  if (!(fin.monthly > 0) && n > 0 && rate != null) out.monthlyPayment = Math.round(ok * (1 + rate / 100 * n / 12) / n)
  return out
}
export function shortLoanLine(a = {}) {
  const short = (Number(a.askedLoan) || 0) - (Number(a.approvedLoan) || 0)
  return a.approvedLoan > 0 && short >= 1000 ? `⚠️ ให้ยอดจัด ${baht(a.approvedLoan)} ต่ำกว่าที่ขอ ${baht(a.askedLoan)} — ลูกค้าต้องดาวน์เพิ่ม ${baht(short)}${Number(a.downPayment) > 0 ? ` (ดาวน์รวม ${baht(a.downPayment)})` : ''}` : ''
}

// (v1.0.2836) ยอดที่อนุมัติจากข้อความพิมพ์: "วิภาไฟแนนซ์ผ่านแล้ว 7 แสน" / "อนุมัติยอดจัด 650,000" · 0 = ไม่ได้บอก
// ไม่นับดาวน์ ค่างวด จำนวนงวด หรือเบอร์โทร
export function finAmountFromText(t = '') {
  const s = String(t).replace(/(?:ดาวน์|เงินดาวน์|ผ่อน|งวดละ|ค่างวด|เดือนละ)\s*(?:เพิ่ม\s*)?[\d,.]+\s*(?:แสน|หมื่น|ล้าน|k|บาท|%)?/gi, ' ').replace(/\d+\s*(?:งวด|เดือน|ปี|%)/g, ' ')
  for (const m of s.matchAll(/(?<![\d-])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(แสน|หมื่น|ล้าน|k)?(?![\d-])/gi)) {
    if (!m[2] && /^0/.test(m[1])) continue
    const n = Math.round(Number(m[1].replace(/,/g, '')) * ({ แสน: 1e5, หมื่น: 1e4, ล้าน: 1e6, k: 1e3 }[String(m[2] || '').toLowerCase()] || 1))
    if (n >= 50000 && n <= 2e7) return n
  }
  return 0
}
/** ช่องที่เติมในใบยื่นเมื่อพิมพ์ผล "อนุมัติ" พร้อมยอด */
export function typedLoanPatch(text, app = {}) {
  const amt = finAmountFromText(text)
  return amt ? { loanAmount: amt, ...shortLoan({ loanAmount: amt }, app) } : {}
}
