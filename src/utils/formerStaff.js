// (v1.0.3089) ชื่อที่ลงทะเบียน LINE ตรงกับพนักงานที่ลาออกแล้ว (และไม่ตรงกับคนที่ยังทำงาน) → ไม่ส่งข้อมูลลูกค้า/งานให้อีก
import { normName } from './salesMetrics.js'
const keys = s => [normName(`${s.firstName || ''} ${s.lastName || ''}`), normName(s.nickname), normName(s.firstName)].filter(Boolean)
export function isFormerSeller(name, staff = []) {
  const n = normName(name)
  if (!n) return false
  const hit = (staff || []).filter(s => s && !s.deleted && keys(s).includes(n))
  return hit.length > 0 && hit.every(s => s.status === 'inactive')
}
