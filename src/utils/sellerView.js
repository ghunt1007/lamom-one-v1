// (v1.0.2821) เซลส์เห็นเฉพาะลูกค้า/ใบจอง/ใบยื่นของตัวเองและลูกทีม — นโยบายเดียวกับหน้าลูกค้าและใบจอง (v1.0.467)
// ใช้กับหน้าที่ฝ่ายอื่นต้องเห็นทั้งร้าน: กรองเฉพาะบัญชีตำแหน่ง sales · การเงิน/ธุรการ/ผู้จัดการ/เจ้าของเห็นเหมือนเดิม
// รายการที่ไม่ได้ระบุผู้ดูแล = ยังเห็น (จะได้มีคนรับไปทำต่อ)
import { getState } from '../core/store.js'
import { getVisibilityScope, scopeIncludesRecord } from '../core/hierarchy.js'

/** คืนฟังก์ชัน (ชื่อผู้ดูแล, รายการ) → เห็นได้ไหม */
export async function sellerView() {
  const role = getState('role') || getState('user')?.role
  if (role !== 'sales') return () => true
  const scope = await getVisibilityScope()
  return (owner, rec) => !String(owner || '').trim() || scopeIncludesRecord(scope, owner, rec)
}

/** แถวที่เห็นได้ · key = ช่องชื่อผู้ดูแล เช่น 'salesName' (ใบจอง/ยอดขาย) 'assignedTo' (ลูกค้า) */
export async function mineRows(rows, key) {
  const [list, see] = await Promise.all([rows, sellerView()])
  return (list || []).filter(r => r && see(r[key], r))
}

/** (v1.0.3322) ใบลา/ใบเบิก: HR ผู้จัดการ (และตำแหน่งใน also) เห็นทั้งร้าน คนอื่นเห็นของตัวเองกับลูกทีม — มีเหตุผลการลาและค่าใช้จ่ายส่วนตัวอยู่ในนั้น */
export async function ownOrTeam(rows, key, also = []) {
  const u = getState('user')
  if (['owner', 'admin', 'manager', 'hr', ...also].includes(getState('role') || u?.role) || (u?.extraGrants || []).some(g => g === 'hr' || also.includes(g))) return rows
  const scope = await getVisibilityScope()
  return rows.filter(r => scopeIncludesRecord(scope, r[key], r))
}
