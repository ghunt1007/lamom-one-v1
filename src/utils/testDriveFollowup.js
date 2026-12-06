// บันทึกผลทดลองขับแล้ว → นัดโทรตามวันถัดไปให้เซลส์ที่ดูแล (สนใจมาก/อาจจะ/ยังไม่ระบุ = ชวนปิดการขาย, ไม่มา = นัดใหม่)
// ไม่สร้างถ้าลูกค้าจองแล้ว ไม่สนใจ หรือยกเลิกนัด — ขึ้นในหน้า Follow-up, งานของฉันวันนี้ และเตือน 9 โมง
import { createDoc } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { buildTestDriveFollowup } from './testDriveFollowupPlan.js'
export { TEST_DRIVE_PURPOSE, buildTestDriveFollowup } from './testDriveFollowupPlan.js'

export async function scheduleTestDriveFollowup(td, fields) {
  const f = buildTestDriveFollowup(td, fields)
  if (!f) return false
  try { await createDoc('followups', { ...f, companyId: td.companyId ?? myEffectiveCompanyId() }); return true } catch { return false }
}
