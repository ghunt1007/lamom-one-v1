// (v1.0.3005) เอกสารยื่นรายเดือนจากรอบเงินเดือนที่จ่ายแล้ว — ฟังก์ชันล้วน มีเทสใน payrollFiling.test.js
//  • ภ.ง.ด.1 (ใบแนบ): เงินได้ ม.40(1) ที่จ่าย + ภาษีหัก ณ ที่จ่าย · ยื่นภายในวันที่ 7 ของเดือนถัดไป (ออนไลน์ได้ถึงวันที่ 15)
//  • สปส.1-10 ส่วนที่ 2: ค่าจ้างที่ใช้คิดเงินสมทบ (ขั้นต่ำ 1,650 ถึงเพดานตามปี) + เงินสมทบลูกจ้าง/นายจ้างฝ่ายละ 5% · ภายในวันที่ 15 ของเดือนถัดไป
//  • รายการโอนเงินเดือน: ธนาคาร/เลขบัญชี/ยอดสุทธิ
// เป็นไฟล์ช่วยกรอก ไม่ได้ยื่นแทน — นักบัญชี/ผู้ยื่นตรวจตัวเลขก่อนยื่นทุกครั้ง
import { ssoCeiling, SSO_FLOOR } from './socialSecurity.js'

const n = v => Number(v) || 0
export const dueDates = month => {
  const [y, m] = month.split('-').map(Number)
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1
  const f = d => `${String(d).padStart(2, '0')}/${String(nm).padStart(2, '0')}/${ny + 543}`
  return { pnd1: f(7), pnd1Online: f(15), sso: f(15) }
}
const dmy = iso => { const d = String(iso || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d.slice(8)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}` : '' }
const nid = v => String(v || '').replace(/\D/g, '')

export function buildMonthlyFiling({ rows = [], pii = {}, month = '' } = {}) {
  const paid = (rows || []).filter(r => r && r.status === 'paid')
  const ceil = ssoCeiling(month.slice(0, 4))
  const missingId = [], missingBank = []
  const pnd1 = [], sso = [], bank = []
  let income = 0, tax = 0, ssoWage = 0, ssoEmp = 0, net = 0
  paid.forEach((r, i) => {
    const p = pii[r.id] || {}
    const id = nid(p.nationalId)
    if (id.length !== 13) missingId.push(r.name)
    const inc = n(r.base) + n(r.ot) + n(r.allowance) - n(r.deductions)
    const wage = Math.max(0, n(r.base) - n(r.deductions))
    const t = n(r.deduction), e = n(r.ssf)
    const nt = inc - t - e - n(r.loan) + n(r.reimburse)
    income += inc; tax += t; net += nt
    pnd1.push({ 'ลำดับ': i + 1, 'เลขประจำตัวผู้เสียภาษี': id, 'ชื่อ-สกุล': r.name, 'วันที่จ่าย': dmy(r.paidAt), 'เงินได้ที่จ่าย': inc, 'ภาษีที่หัก': t, 'เงื่อนไข': 1 })
    if (e > 0) {
      const base = Math.min(Math.max(wage, SSO_FLOOR), ceil)
      ssoWage += base; ssoEmp += e
      sso.push({ 'ลำดับ': sso.length + 1, 'เลขประจำตัวประชาชน': id, 'ชื่อ-สกุล': r.name, 'ค่าจ้างที่จ่ายจริง': wage, 'ค่าจ้างคิดเงินสมทบ': base, 'เงินสมทบลูกจ้าง': e, 'เงินสมทบนายจ้าง': e })
    }
    const acc = String(p.bankAccount || '').trim()
    if (!acc) missingBank.push(r.name)
    bank.push({ 'ลำดับ': i + 1, 'ชื่อ-สกุล': r.name, 'ธนาคาร': p.bankName || '', 'เลขบัญชี': acc, 'ยอดโอน': nt })
  })
  return {
    count: paid.length, pending: (rows || []).filter(r => r && r.status !== 'paid').length,
    pnd1, sso, bank, missingId, missingBank, due: month ? dueDates(month) : null,
    totals: { income, tax, ssoWage, ssoEmployee: ssoEmp, ssoEmployer: ssoEmp, ssoTotal: ssoEmp * 2, net },
  }
}
