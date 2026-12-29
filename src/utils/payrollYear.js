// (v1.0.2427) สรุปเงินเดือนทั้งปีรายคน จาก payroll_records ที่กด "จ่าย" แล้วในหน้า Payroll
// ใช้ส่งนักบัญชีทำ ภ.ง.ด.1ก / ใบ 50 ทวิ ประจำปีของพนักงาน — รวมเฉพาะตัวเลขที่บันทึกจริง ไม่คำนวณภาษีเอง
export function payrollYearSummary(records, year) {
  const y = String(year)
  const by = {}
  let unpaid = 0
  for (const r of records || []) {
    const m = String(r?.month || '')
    if (m.slice(0, 4) !== y || r.deleted) continue
    if (r.status !== 'paid') { unpaid++; continue }
    const k = r.staffId || r.staffName || '?'
    const s = by[k] || (by[k] = { staffId: r.staffId || '', name: r.staffName || '-', months: [], base: 0, ot: 0, allowance: 0, leave: 0, loan: 0, reimburse: 0, tax: 0, ssf: 0, ewf: 0 })
    if (!s.months.includes(m)) s.months.push(m)
    s.base += Number(r.base) || 0
    s.ot += Number(r.ot) || 0
    s.allowance += Number(r.allowance) || 0
    s.tax += Number(r.deduction) || 0
    s.loan += Number(r.loan) || 0
    s.reimburse += Number(r.reimburse) || 0 // (v1.0.3019) ไม่ใช่เงินได้ — เพิ่มแค่ยอดโอน
    s.leave += Number(r.deductions) || 0 // (v1.0.3002) หักวันลาไม่ได้ค่าจ้าง = เงินได้ลดลง
    s.ssf += Number(r.ssf) || 0
    s.ewf += Number(r.ewf) || 0
    if (r.staffName) s.name = r.staffName
  }
  const rows = Object.values(by).map(s => {
    s.months.sort()
    const income = s.base + s.ot + s.allowance - s.leave
    return { ...s, income, net: income - s.tax - s.ssf - s.ewf - s.loan + s.reimburse }
  }).sort((a, b) => b.income - a.income)
  const total = rows.reduce((t, r) => ({ income: t.income + r.income, tax: t.tax + r.tax, ssf: t.ssf + r.ssf, ewf: t.ewf + r.ewf, net: t.net + r.net }), { income: 0, tax: 0, ssf: 0, ewf: 0, net: 0 })
  return { rows, total, unpaid }
}

// ปีที่ควรเปิดก่อน: ม.ค.–ก.พ. = ปีก่อน (ช่วงยื่น ภ.ง.ด.1ก / แจก 50 ทวิ ภายในสิ้น ก.พ.) · นอกนั้น = ปีนี้
export function payrollYearDefault(today) {
  const y = Number(String(today).slice(0, 4)), m = Number(String(today).slice(5, 7))
  return m <= 2 ? y - 1 : y
}

// (v1.0.3010) ใบ 50 ทวิ ประจำปีของพนักงาน (เงินได้ ม.40(1)) จากแถวสรุปทั้งปี
// pii = staff_pii ของคนนั้น (เลขบัตร/ที่อยู่) · existing = ใบที่เคยออกไว้แล้วของคนนั้นปีนั้น (ใช้เลขเดิม ไม่ออกซ้ำ)
export const SALARY_CERT_LABEL = 'เงินเดือน ค่าจ้าง เบี้ยเลี้ยง โบนัส ฯลฯ ตามมาตรา 40(1)'
export function yearSalaryCert(row, year, pii = {}, existing = null) {
  const y = Number(year)
  const p = pii || {}
  return {
    ...(existing?.id ? { id: existing.id } : {}),
    certNo: existing?.certNo || '',
    yearKey: `${row.staffId || row.name}-${y}`,
    staffId: row.staffId || '',
    payeeName: row.name,
    payeeTaxId: String(p.nationalId || '').replace(/\D/g, ''),
    payeeAddress: p.address || '',
    incomeType: 'salary',
    incomeTypeLabel: SALARY_CERT_LABEL,
    year: y,
    paymentDate: `${y}-12-31`,
    amountPaid: Math.round((Number(row.income) || 0) * 100) / 100,
    taxWithheld: Math.round((Number(row.tax) || 0) * 100) / 100,
    sso: Math.round((Number(row.ssf) || 0) * 100) / 100,
    taxRate: null,
    months: (row.months || []).length,
  }
}

// (v1.0.3024) ใบแนบ ภ.ง.ด.1ก (สรุปเงินได้ ม.40(1) ทั้งปีรายคน) — ยื่นภายในสิ้น ก.พ. ของปีถัดไป
// pii = { [staffId]: staff_pii } · คนที่ไม่มีเลขบัตร 13 หลักอยู่ใน missingId · ไฟล์ช่วยกรอก นักบัญชีตรวจก่อนยื่น
export function buildPnd1Kor(rows, pii = {}, year) {
  const y = Number(year)
  const missingId = []
  const list = (rows || []).filter(r => (Number(r.income) || 0) > 0 || (Number(r.tax) || 0) > 0).map((r, i) => {
    const p = (pii || {})[r.staffId] || {}
    const id = String(p.nationalId || '').replace(/\D/g, '')
    if (id.length !== 13) missingId.push(r.name)
    return { 'ลำดับ': i + 1, 'เลขประจำตัวผู้เสียภาษี': id, 'ชื่อ-สกุล': r.name, 'ที่อยู่': p.address || '', 'เงินได้ทั้งปี': Math.round((Number(r.income) || 0) * 100) / 100, 'ภาษีที่หักทั้งปี': Math.round((Number(r.tax) || 0) * 100) / 100, 'เงื่อนไข': 1 }
  })
  const feb = (y + 1) % 4 === 0 ? 29 : 28
  return {
    list, missingId,
    totals: { income: list.reduce((a, r) => a + r['เงินได้ทั้งปี'], 0), tax: list.reduce((a, r) => a + r['ภาษีที่หักทั้งปี'], 0) },
    due: `${feb}/02/${y + 1 + 543}`,
  }
}

// (v1.0.3029) กท.20ก (แบบแสดงค่าจ้างประจำปี กองทุนเงินทดแทน) — ยื่นภายในสิ้น ก.พ. ของปีถัดไป
// ให้แค่ค่าจ้างที่จ่ายจริงทั้งปีรายคน · เพดานค่าจ้างและอัตราเงินสมทบตามประกาศ สปส./ประเภทกิจการ ไม่คิดให้ (เปลี่ยนได้ตามปี)
export function buildKt20(rows) {
  const list = (rows || []).filter(r => (Number(r.income) || 0) > 0).map((r, i) => ({ 'ลำดับ': i + 1, 'ชื่อ-สกุล': r.name, 'จำนวนเดือน': (r.months || []).length, 'ค่าจ้างที่จ่ายจริงทั้งปี': Math.round((Number(r.income) || 0) * 100) / 100 }))
  return { list, totals: { wage: list.reduce((a, r) => a + r['ค่าจ้างที่จ่ายจริงทั้งปี'], 0) } }
}
