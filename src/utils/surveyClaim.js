// (v1.0.3292) นัดช่างประกัน ↔ เคลมประกัน: รถคันเดียวกันที่เคลมยังไม่จบ (เดิมต้องไปแก้สถานะและวงเงินซ้ำอีกหน้า)
const plate = v => String(v || '').replace(/[\s\-—]/g, '')
/** เคลมที่ยังไม่จบของรถคันนี้ · มีมากกว่าหนึ่งเคลม = ไม่เดา คืน null */
export function claimOf(appt, claims = []) {
  const p = plate(appt?.plate)
  if (!p) return null
  const hit = claims.filter(c => plate(c.plate) === p && ['reported', 'surveying'].includes(c.status))
  return hit.length === 1 ? hit[0] : null
}
/** สิ่งที่ต้องแก้ในเคลมเมื่อสถานะนัดเปลี่ยน (null = ไม่ต้องแก้) */
export function claimPatch(claim, appt) {
  if (!claim) return null
  if (appt.status === 'done' && appt.estimateApproved > 0) return { status: 'approved', approved: appt.estimateApproved }
  return ['confirmed', 'done'].includes(appt.status) && claim.status === 'reported' ? { status: 'surveying' } : null
}
