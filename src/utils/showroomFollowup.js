// (v1.0.1017) ลูกค้าไม่มาตามนัดเข้าโชว์รูม → นัดโทรนัดใหม่วันนี้ให้เซลส์เจ้าของนัด
// ขึ้นในหน้า Follow-up, งานของฉันวันนี้ และข้อความเตือน 09:00 — ไม่ต้องจำเองว่าต้องโทรใคร
import { createDoc, updateDocData } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { buildNoShowFollowup } from './showroomFollowupPlan.js'
export { buildNoShowFollowup } from './showroomFollowupPlan.js'

export async function scheduleNoShowFollowup(a, customerId = '') {
  const f = buildNoShowFollowup(a, { customerId })
  if (!f) return false
  try {
    await createDoc('followups', { ...f, companyId: a.companyId ?? myEffectiveCompanyId() })
    await updateDocData('appointments', a.id, { noshowFollowupAt: new Date().toISOString() }).catch(() => {})
    return true
  } catch { return false }
}
