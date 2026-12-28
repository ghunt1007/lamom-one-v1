// (v1.0.3265) โหลดเสียงลูกค้าทุกช่องทางครั้งเดียว ใช้ทั้งหน้า ความพึงพอใจ และ ความเห็นลูกค้า
import { listLive, updateDocData, createDoc } from '../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../core/companyScope.js'
import { voiceRows } from './voiceRows.js'

export async function listVoices() {
  const g = (c, f, o) => listLive(c, f, o, 'desc', 500).catch(() => [])
  const [csat, reviews, feedback, responses] = await Promise.all([
    g('csat', [], 'createdAt'), g('customer_reviews', [], 'date'), g('customer_feedback', companyScopeFilters(), 'createdAt'), g('feedback_responses', companyScopeFilters(), 'createdAt'),
  ])
  return voiceRows({ csat, reviews, feedback, responses })
}

/** บันทึกคำตอบลงที่เดิมของแถวนั้น — ทุกหน้าจึงเห็นว่าตอบแล้วตรงกัน */
export async function saveVoiceReply(r, text) {
  if (r.src === 'customer_feedback') await createDoc('feedback_responses', { feedbackId: r.id, customerName: r.customerName, response: text, companyId: myEffectiveCompanyId() })
  else await updateDocData(r.src, r.id, { replied: true, replyText: text })
}
