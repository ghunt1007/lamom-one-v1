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
export function replanOptions(total, currentDown = 0, ratePct = null) {
  const t = Number(total) || 0
  if (t <= 0 || ratePct == null || ratePct === '') return [] // ไม่รู้ดอกเบี้ย = ยังคิดไม่ได้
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

export function replanText(rows, ratePct) {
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
// (v1.0.2955) ตารางค่างวดสำเร็จรูป (ราคา × ดาวน์ × งวด = ค่างวด ไม่เขียนดอกเบี้ย) → ดอกเบี้ยต่อปีของแต่ละช่อง ใช้คำนวณใบเสนอได้ทันที
// ช่องเดียวกันจากหลายราคา (ปัดเศษต่างกันนิดหน่อย) = ค่ากลาง · ต่างกันจริง = ใช้ตัวสูงกว่า แล้วบอกในหมายเหตุ · คืน {} ถ้าไม่มีอะไรต้องแก้
export function ratesFromPays(p = {}) {
  const N = v => Number(String(v ?? '').replace(/[,%฿\s]|บาท/g, '')) || 0
  const rows = Array.isArray(p.rates) ? p.rates.filter(r => r && typeof r === 'object') : []
  // เขียน 0% ไว้และไม่มีราคาให้คิดย้อน = เชื่อว่า 0% จริง · มีราคา = คิดย้อนตรวจ (ผู้อ่านอาจใส่ 0 แทน "ไม่ได้เขียน")
  const zero = r => String(r.rate ?? '').trim() !== '' && N(r.rate) === 0 && !(N(r.price) || N(p.price))
  if (!rows.some(r => N(r.monthly) > 0 && !(N(r.rate) > 0) && !zero(r))) return {}
  const g = new Map(), keep = [], bad = []
  for (const r of rows) {
    const price = N(r.price) || N(p.price), pct = N(r.down) > 100 ? (price > 0 ? Math.round(N(r.down) / price * 1000) / 10 : 0) : N(r.down), months = Math.round(N(r.months))
    if (N(r.rate) > 0 || zero(r) || !(N(r.monthly) > 0)) { keep.push({ down: pct, months, rate: r.rate }); continue }
    const rate = price > 0 && months > 0 ? inferRate(price - price * pct / 100, months, N(r.monthly)) : null
    if (rate == null) { bad.push(months); continue }
    const k = `${pct}|${months}`
    g.set(k, [...(g.get(k) || []), rate])
  }
  let mixed = false
  for (const [k, l] of g) {
    l.sort((a, b) => a - b)
    const wide = l[l.length - 1] - l[0] > 0.1, [down, months] = k.split('|').map(Number)
    mixed = mixed || wide
    keep.push({ down, months, rate: wide ? l[l.length - 1] : l[Math.floor(l.length / 2)] })
  }
  const note = [p.note, g.size && 'ดอกเบี้ยคิดย้อนจากค่างวดในตาราง (ปัดเศษ) — เทียบกับไฟแนนซ์ก่อนใช้', mixed && 'บางรุ่นดอกเบี้ยต่ำกว่านี้', bad.length && `อ่านดอกเบี้ยไม่ได้ ${bad.length} ช่อง`].filter(Boolean).join(' · ')
  return { rates: keep, note }
}
export const bookingRate = (b = {}) => knownRate({ rate: b.interestRate, loan: b.financeAmount, months: b.installments, monthly: b.monthly })
export const quoteRate = (q = {}) => knownRate({ rate: q.rate, loan: (Number(q.finalPrice) || 0) - (Number(q.downPayment) || 0), months: q.term, monthly: q.monthlyPayment })

// (v1.0.2826) ลูกค้าซื้อเงินสด: ใบเสนอเก็บ payType 'cash' · ใบจองใช้ 'ซื้อสด' เหมือนใน Sheet
export const isCashQuote = q => q?.payType === 'cash'
export const CASH_BOOKING = { finStatus: 'ซื้อสด', financeCo: 'ซื้อสด', down: 0, financeAmount: 0, installments: 0, interestRate: 0, monthly: 0 }
