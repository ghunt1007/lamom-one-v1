// ส่งใบเสนอราคาให้ลูกค้าแล้ว → นัดโทรถามผลอีก 2 วันให้เซลส์ที่ทำใบเสนอราคา (ขึ้นในหน้า Follow-up, งานของฉันวันนี้, เตือน 9 โมง)
import { createDoc } from '../core/db.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { todayBangkok, formatCurrency } from './format.js'
import { buildQuoteFollowup as planQuoteFollowup } from './quoteFollowupPlan.js'

// (v1.0.1915) ตัวคำนวณย้ายไป quoteFollowupPlan.js (worker LINE ใช้ร่วม) — ที่นี่ใส่วันนี้/รูปแบบเงินของแอป
export { QUOTE_FOLLOWUP_DAYS } from './quoteFollowupPlan.js'
export function buildQuoteFollowup(q, today = todayBangkok()) { return planQuoteFollowup(q, today, formatCurrency) }

export async function scheduleQuoteFollowup(q) {
  const f = buildQuoteFollowup(q)
  if (!f) return false
  try { await createDoc('followups', { ...f, companyId: q.companyId ?? myEffectiveCompanyId() }); return true } catch { return false }
}
