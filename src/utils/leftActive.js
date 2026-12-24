// (v1.0.3079) พนักงานที่พ้นสภาพแล้ว (staff.status = inactive) แต่บัญชีเข้าระบบที่ผูกไว้ (staff.uid) ยังใช้งานได้
// → เสี่ยงข้อมูลลูกค้า/เงินเดือนรั่ว ให้เจ้าของ/แอดมินกดระงับทีเดียว
export function leftButActive(staff = [], users = []) {
  const byId = new Map((users || []).filter(u => u && u.id).map(u => [u.id, u]))
  const seen = new Set()
  return (staff || [])
    .filter(s => s && !s.deleted && s.status === 'inactive' && s.uid)
    .map(s => ({ s, u: byId.get(s.uid) }))
    .filter(({ u }) => u && u.active !== false && !u.deleted)
    .filter(({ u }) => !seen.has(u.id) && seen.add(u.id))
    .map(({ s, u }) => ({ uid: u.id, name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.name || u.displayName || '-', email: u.email || '' }))
}
