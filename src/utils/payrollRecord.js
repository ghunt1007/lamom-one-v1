// (v1.0.2437) payroll_records มี 2 รูปแบบ: หน้า Payroll (staffName/allowance/deduction/ssf/month, status pending|paid)
// กับรูปแบบเก่าของหน้า Payroll Detail (name/commission/bonus/tax/sso/deductions) — แปลงเป็นแบบเดียวกัน ไม่ขึ้น ฿NaN
const n = v => Number(v) || 0
export function normPayroll(r = {}) {
  return {
    ...r,
    name: String(r.name || r.staffName || '').trim() || '-',
    dept: r.dept || r.department || '-',
    month: String(r.month || '').slice(0, 7),
    base: n(r.base),
    // (v1.0.3032) หน้า Payroll รวมโบนัสไว้ใน allowance แล้ว (มี bonus แยกไว้บอก) — หักออกไม่ให้นับซ้ำ
    commission: r.commission != null ? n(r.commission) : n(r.allowance) - (r.allowance != null ? n(r.bonus) : 0),
    bonus: n(r.bonus),
    ot: n(r.ot),
    tax: n(r.tax ?? r.deduction),
    sso: n(r.sso ?? r.ssf),
    ewf: n(r.ewf), // (v1.0.3338) กองทุนสงเคราะห์ลูกจ้าง
    deductions: n(r.deductions),
    loan: n(r.loan),
    reimburse: n(r.reimburse), // (v1.0.3019) เบิกค่าใช้จ่ายคืนพร้อมเงินเดือน (ไม่ใช่เงินได้)
    status: r.status || 'pending',
  }
}
export const netOf = s => s.base + s.commission + s.bonus + s.ot - s.tax - s.sso - (s.ewf || 0) - s.deductions - (s.loan || 0) + (s.reimburse || 0)
