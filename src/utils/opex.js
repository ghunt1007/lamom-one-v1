import { ymdBangkok } from './format.js'
import { billMonth, billTotal } from './utilityBill.js'
// (v1.0.1098) ค่าใช้จ่ายดำเนินงานจริงที่เบิกผ่านระบบ: เบิกพนักงาน (อนุมัติ/จ่ายแล้ว) + เงินสดย่อยจ่ายออก (อนุมัติแล้ว)
// ใช้ร่วมกันระหว่างหน้า P&L และ LAMI · ไม่รวมเงินเดือน (ยังไม่มีแหล่งข้อมูลรายเดือนที่รวมได้ตรงๆ)
export const OPEX_LABELS = {
  fuel: '⛽ น้ำมัน', meals: '🍽 ค่าอาหาร', transport: '🚌 ค่าเดินทาง', phone: '📱 ค่าโทรศัพท์', accom: '🏨 ที่พัก',
  marketing: '📣 ค่าการตลาด', office: '🖊 เครื่องเขียน', supplies: '📎 ของใช้สำนักงาน', refresh: '☕ รับรองลูกค้า',
  postage: '📮 ไปรษณีย์/เอกสาร', repair: '🔨 ซ่อมเล็กน้อย', utility: '⚡ ค่าไฟ น้ำ เน็ต', partner: '🤝 ค่าแนะนำพาร์ทเนอร์', other: '📋 อื่นๆ',
}
// คืน [{ month: 'YYYY-MM', cat, label, amt }]
// (v1.0.3292) partners = ค่าแนะนำที่จ่ายพาร์ทเนอร์แล้ว (partner_commissions) เดิมจ่ายไปแล้วไม่เคยขึ้นเป็นค่าใช้จ่าย
export const partnerPay = c => Math.round((Number(c.dealValue) || 0) * (Number(c.rate) || 0) / 100)
// บิลที่รู้แค่เดือน ลงวันสุดท้ายของเดือนนั้น
const lastDay = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).toISOString().slice(0, 10)
export function opexEntries(claims = [], petty = [], partners = [], bills = []) {
  const out = []
  const add = (d, cat, amt, who) => { const s = typeof d === 'string' && !d.includes('T') ? d.slice(0, 10) : ymdBangkok(d), month = s.slice(0, 7); if (month) out.push({ month, date: s.length === 10 ? s : lastDay(month), cat, label: OPEX_LABELS[cat] || OPEX_LABELS.other, amt: Number(amt) || 0, who: String(who || '').trim() }) }
  claims.filter(c => c && !c.deleted && (c.status === 'approved' || c.status === 'paid')).forEach(c => add(c.date, c.cat, c.amount, c.staffName))
  partners.filter(c => c && !c.deleted && c.status === 'paid').forEach(c => add(ymdBangkok(c.paidAt || c.updatedAt || c.date), 'partner', partnerPay(c), c.partner))
  // (v1.0.3293) ค่าไฟ น้ำ เน็ต ลงตามเดือนของบิล
  bills.filter(b => b && !b.deleted && billMonth(b)).forEach(b => add(billMonth(b), 'utility', billTotal(b)))
  petty.filter(p => p && !p.deleted && p.type === 'out' && p.status === 'approved').forEach(p => add(p.time, p.cat, p.amount, p.by && p.by !== '—' ? p.by : ''))
  return out
}

// (v1.0.3060) เงินเดือนที่กดจ่ายแล้ว (ค่าจ้าง + ประกันสังคมส่วนบริษัท) เป็นค่าใช้จ่ายรายเดือน — รูปแบบเดียวกับ opexEntries
export const PAYROLL_LABEL = '👥 เงินเดือน + ประกันสังคมบริษัท'
export function payrollOpexEntries(records = []) {
  const n = v => Number(v) || 0
  const out = []
  for (const r of records || []) {
    if (!r || r.deleted || r.status !== 'paid') continue
    const month = String(r.month || '').slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(month)) continue
    // หน้า Payroll: allowance รวมคอม/โบนัสแล้ว · deduction = ภาษี (ไม่ใช่ค่าใช้จ่ายบริษัท) · deductions = หักวันลา/อื่นๆ
    const amt = r.commission != null
      ? n(r.base) + n(r.commission) + n(r.bonus) + n(r.ot) - n(r.deductions) + n(r.sso ?? r.ssf)
      : n(r.base) + n(r.allowance) + n(r.ot) - n(r.deductions) + n(r.ssf)
    if (amt > 0) out.push({ month, date: ymdBangkok(r.paidAt) || lastDay(month), cat: 'payroll', label: PAYROLL_LABEL, amt, who: '' })
  }
  return out
}
