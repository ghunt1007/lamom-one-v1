// (v1.0.3031) เช็กลิสต์ปิดงบอัตโนมัติจากข้อมูลในระบบ (ไม่ต้องติ๊กเอง) — ฟังก์ชันล้วน มีเทส
// month = 'YYYY-MM' ที่จะปิด · payroll = payroll_records ของเดือนนั้น · claims = expense_claims · done = key ที่กด "ยื่นแล้ว" ในปฏิทินยื่นภาษี
export function monthCloseChecks({ month = '', payroll = [], claims = [], done = [] } = {}) {
  const doneSet = new Set(done || [])
  const recs = (payroll || []).filter(r => r && !r.deleted && r.month === month)
  const paid = recs.filter(r => r.status === 'paid').length
  const pendClaims = (claims || []).filter(c => c && !c.deleted && c.status === 'pending' && String(c.date || '').slice(0, 7) <= month).length
  const out = [
    { key: 'payroll', label: 'จ่ายเงินเดือน', link: '/finance/payroll', ok: recs.length > 0 && paid === recs.length,
      detail: !recs.length ? 'ยังไม่ได้บันทึกเงินเดือนเดือนนี้' : paid === recs.length ? `จ่ายครบ ${paid} คน` : `จ่ายแล้ว ${paid}/${recs.length} คน` },
    { key: 'claims', label: 'ใบเบิกค่าใช้จ่ายรออนุมัติ', link: '/hr/expense', ok: pendClaims === 0, detail: pendClaims ? `ค้าง ${pendClaims} ใบ` : 'ไม่มีค้าง' },
  ]
  const F = [['pnd1', 'ภ.ง.ด.1', '/finance/payroll'], ['pnd3', 'ภ.ง.ด.3/53', '/finance/withholding-tax'], ['pp30', 'ภ.พ.30', '/finance/vat'], ['sso', 'สปส.1-10', '/finance/payroll'],
    ...(recs.some(r => Number(r.ewf) > 0) ? [['ewf', 'กองทุนสงเคราะห์ลูกจ้าง', '/finance/payroll']] : [])]
  F.forEach(([k, label, link]) => {
    const ok = doneSet.has(`${k}-${month}`)
    out.push({ key: k, label: `ยื่น ${label}`, link, ok, detail: ok ? 'ยื่นแล้ว' : 'ยังไม่ได้กด “ยื่นแล้ว” ในปฏิทินยื่นภาษี' })
  })
  return { items: out, okCount: out.filter(x => x.ok).length }
}
