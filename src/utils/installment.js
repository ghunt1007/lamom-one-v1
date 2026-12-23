// ค่างวดรถแบบดอกเบี้ยคงที่ (flat rate) ตามที่ไฟแนนซ์รถในไทยใช้ — สูตรเดียวกับหน้า Loan Calculator
// (ยอดจัด + ยอดจัด × ดอกเบี้ย% × ปี) ÷ จำนวนงวด · ตัวเลขเบื้องต้น อัตราจริงขึ้นกับการอนุมัติ
export function flatMonthly(price, downPct, months, ratePct) {
  const p = Number(price) || 0, m = Number(months) || 0
  if (p <= 0 || m <= 0) return { down: 0, loan: 0, monthly: 0 }
  const down = Math.round(p * (Number(downPct) || 0) / 100)
  const loan = p - down
  const monthly = Math.round((loan + loan * (Number(ratePct) || 0) / 100 * (m / 12)) / m)
  return { down, loan, monthly }
}

// ไฟแนนซ์ไม่ผ่าน → เสนอแผนใหม่ที่ดาวน์มากขึ้น (ยอดจัดน้อยลง) ให้เซลส์คุยกับลูกค้า/ยื่นไฟแนนซ์ใหม่
// total = ราคารวมหลังส่วนลด+อุปกรณ์ · currentDown = เงินดาวน์เดิม (บาท) · คืนแถวละ 1 ระดับดาวน์ พร้อมค่างวด 72/84 งวด
export function replanOptions(total, currentDown = 0, ratePct = 2.79) {
  const t = Number(total) || 0
  if (t <= 0) return []
  const cur = Math.max(0, Math.round((Number(currentDown) || 0) / t * 100))
  const pcts = [...new Set([25, 30, 40, 50].filter(p => p > cur))].slice(0, 3)
  return pcts.map(p => ({
    pct: p,
    down: flatMonthly(t, p, 72, ratePct).down,
    loan: flatMonthly(t, p, 72, ratePct).loan,
    m72: flatMonthly(t, p, 72, ratePct).monthly,
    m84: flatMonthly(t, p, 84, ratePct).monthly,
    more: Math.max(0, flatMonthly(t, p, 72, ratePct).down - (Number(currentDown) || 0)),
  }))
}

export function replanText(rows, ratePct = 2.79) {
  const fmt = n => Number(n).toLocaleString('th-TH')
  if (!rows.length) return ''
  return ['ทางเลือกการผ่อนแบบใหม่ (ตัวเลขประมาณการ ดอกเบี้ย ' + ratePct + '% ต่อปี อัตราจริงขึ้นกับไฟแนนซ์อนุมัติ)',
    ...rows.map(r => `• ดาวน์ ${r.pct}% (${fmt(r.down)} บาท) ยอดจัด ${fmt(r.loan)} บาท → ผ่อน 72 งวด ${fmt(r.m72)} บาท/เดือน หรือ 84 งวด ${fmt(r.m84)} บาท/เดือน`),
  ].join('\n')
}

// (v1.0.2825) ดอกเบี้ย 0% มีจริง (โปรผ่อน 0%) แต่ช่องที่เป็น 0 ก็แปลว่า "ไม่ได้ระบุ" ได้ → แยกด้วยค่างวด
// คิดย้อนจากยอดจัด/งวด/ค่างวด · คืน % ต่อปีแบบคงที่ (0 = ผ่อน 0% จริง) · null = ตัวเลขไม่พอ/ไม่สมเหตุผล
export function inferRate(loan, months, monthly) {
  const l = Number(loan) || 0, n = Number(months) || 0, m = Number(monthly) || 0
  if (l <= 0 || n <= 0 || m <= 0) return null
  const r = (m * n / l - 1) / (n / 12) * 100
  if (r < -0.15 || r > 20) return null
  return r < 0.15 ? 0 : Math.round(r * 100) / 100
}
/** ดอกเบี้ยที่ใช้ได้: ระบุมา > 0 ใช้เลย · ว่าง/0 → คิดย้อนจากค่างวด · null = ไม่รู้ (ให้ผู้เรียกใช้ค่าเริ่มต้นเอง) */
export function knownRate({ rate, loan, months, monthly } = {}) {
  return Number(rate) > 0 ? Number(rate) : inferRate(loan, months, monthly)
}
export const bookingRate = (b = {}) => knownRate({ rate: b.interestRate, loan: b.financeAmount, months: b.installments, monthly: b.monthly })
export const quoteRate = (q = {}) => knownRate({ rate: q.rate, loan: (Number(q.finalPrice) || 0) - (Number(q.downPayment) || 0), months: q.term, monthly: q.monthlyPayment })

// (v1.0.2826) ลูกค้าซื้อเงินสด: ใบเสนอเก็บ payType 'cash' · ใบจองใช้ 'ซื้อสด' เหมือนใน Sheet
export const isCashQuote = q => q?.payType === 'cash'
export const CASH_BOOKING = { finStatus: 'ซื้อสด', financeCo: 'ซื้อสด', down: 0, financeAmount: 0, installments: 0, interestRate: 0, monthly: 0 }
