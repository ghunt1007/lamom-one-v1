// (v1.0.3027) ข้อมูลพนักงานที่ขาดแล้วงานเอกสารสะดุด: เลขบัตร (ภ.ง.ด.1/สปส.1-10/50 ทวิ), บัญชีธนาคาร (ไฟล์โอนเงินเดือน), วันเริ่มงาน (สิทธิ์ลา/ทดลองงาน/ค่าชดเชย)
// staff = ทะเบียนที่ผสาน staff_pii แล้ว · withPii=false (ไม่มีสิทธิ์เห็น PII) → ตรวจแค่วันเริ่มงาน
export function staffGapsOf(s, withPii = true) {
  const miss = []
  if (withPii && String(s.nationalId || '').replace(/\D/g, '').length !== 13) miss.push('เลขบัตร')
  if (withPii && !String(s.bankAccount || '').trim()) miss.push('บัญชีธนาคาร')
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(s.startDate || ''))) miss.push('วันเริ่มงาน')
  return miss
}

export function staffGaps(staff = [], withPii = true) {
  const name = s => `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || '-'
  const list = (staff || []).filter(s => s && !s.deleted && s.status !== 'inactive')
    .map(s => ({ id: s.id, name: name(s), missing: staffGapsOf(s, withPii) })).filter(x => x.missing.length)
  const counts = {}
  list.forEach(x => x.missing.forEach(m => { counts[m] = (counts[m] || 0) + 1 }))
  return { list, counts }
}
