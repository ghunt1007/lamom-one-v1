// (v1.0.2451) ภาษีหัก ณ ที่จ่ายเงินเดือน (ภงด.1) แบบประมาณการ — วิธีกรมสรรพากร: เงินได้เดือนนี้ × 12
// หักค่าใช้จ่าย 50% ไม่เกิน 100,000 · ลดหย่อนส่วนตัว 60,000 + ประกันสังคมที่จ่ายทั้งปี · อัตราก้าวหน้า แล้วหาร 12
// ใช้เป็นตัวช่วยกรอก ไม่ใช่ตัวเลขสุดท้าย — ลดหย่อนอื่น (คู่สมรส บุตร ประกันชีวิต ฯลฯ) ให้บัญชีปรับเอง
export const PIT_BRACKETS = [[150000, 0], [300000, 0.05], [500000, 0.10], [750000, 0.15], [1000000, 0.20], [2000000, 0.25], [5000000, 0.30], [Infinity, 0.35]]
export function annualPit(net) {
  let tax = 0, lo = 0
  for (const [hi, r] of PIT_BRACKETS) {
    if (net > lo) tax += (Math.min(net, hi) - lo) * r
    lo = hi
  }
  return tax
}
export function monthlyWithholding({ income = 0, ssf = 0, personal = 60000 } = {}) {
  const yearly = Math.max(0, Number(income) || 0) * 12
  if (!yearly) return 0
  const expense = Math.min(yearly * 0.5, 100000)
  const net = Math.max(0, yearly - expense - personal - Math.max(0, Number(ssf) || 0) * 12)
  return Math.round(annualPit(net) / 12)
}

// (v1.0.3030) ภาษีหักของโบนัส (เงินได้ไม่ประจำ) วิธีสรรพากร: ภาษีทั้งปีของ (เงินเดือนประจำ × 12 + โบนัส) − ภาษีทั้งปีของเงินเดือนประจำ × 12
// income = เงินได้ประจำต่อเดือน (ไม่รวมโบนัส) → คืนภาษีเดือนนี้ = ภาษีประจำเดือน + ภาษีโบนัสทั้งก้อน
export function withholdingWithBonus({ income = 0, bonus = 0, ssf = 0, personal = 60000 } = {}) {
  const regular = monthlyWithholding({ income, ssf, personal })
  const b = Math.max(0, Number(bonus) || 0)
  if (!b) return regular
  const tax = y => { const expense = Math.min(y * 0.5, 100000); return annualPit(Math.max(0, y - expense - personal - Math.max(0, Number(ssf) || 0) * 12)) }
  const yearly = Math.max(0, Number(income) || 0) * 12
  return regular + Math.round(tax(yearly + b) - tax(yearly))
}
