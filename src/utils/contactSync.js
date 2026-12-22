// (v1.0.2813) แก้เบอร์/ชื่อลูกค้าแล้ว งานที่ยังค้าง (นัดโทร ทดลองขับ โชว์รูม ใบเสนอ ใบยื่น) ใช้ของใหม่ตาม
// เดิมแต่ละใบจำเบอร์เก่าไว้ → ปุ่มโทรกดไปเบอร์เก่า และ SMS ยืนยันนัดไปหาคนอื่น · ใช้ทั้งเว็บและ LINE
// ไม่แตะใบจอง (Google Sheet เป็นหลัก) และไม่แก้ประวัติที่จบไปแล้ว
export const CONTACT_COLS = {
  followups: { name: 'customerName', open: ['pending'] },
  test_drives: { name: 'customerName', open: ['scheduled', 'confirmed'] },
  appointments: { name: 'custName', open: ['scheduled', 'confirmed'] },
  quotations: { name: 'customerName', open: ['draft', 'sent'] },
  finance_applications: { name: 'custName', open: ['draft', 'preparing', 'submitted', 'pending', 'approved'] },
}
const k9 = p => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
const nk = n => String(n || '').replace(/\s+/g, '').toLowerCase()
const full = c => [c?.firstName, c?.lastName].filter(Boolean).join(' ').trim()

export function contactChanged(before, after) {
  return (!!k9(after?.phone) && k9(before?.phone) !== k9(after?.phone)) || (!!full(after) && !!full(before) && nk(full(before)) !== nk(full(after)))
}

/** ค่าที่ต้องแก้ในเอกสารหนึ่งใบ — แก้เฉพาะใบที่ยังใช้เบอร์/ชื่อเดิมของลูกค้า (เบอร์ที่ตั้งใจใส่ต่างออกไป เช่น เบอร์แฟน คงไว้) */
export function contactDocPatch(col, d, before, after) {
  const def = CONTACT_COLS[col]
  if (!def || !d || d.deleted || !def.open.includes(d.status)) return null
  const p = {}
  if (k9(after.phone) && k9(d.phone) === k9(before.phone) && k9(d.phone) !== k9(after.phone)) p.phone = after.phone
  if (full(after) && full(before) && nk(d[def.name]) === nk(full(before)) && String(d[def.name]).trim() !== full(after)) p[def.name] = full(after)
  return Object.keys(p).length ? p : null
}
export const contactNote = n => n ? ` · นัด/ใบเสนอที่ค้าง ${n} รายการใช้ข้อมูลใหม่แล้ว` : ''
