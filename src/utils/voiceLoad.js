// (v1.0.3265) โหลดเสียงลูกค้าทุกช่องทางครั้งเดียว ใช้ทั้งหน้า ความพึงพอใจ และ ความเห็นลูกค้า
import { listLive, updateDocData, createDoc } from '../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../core/companyScope.js'
import { voiceRows } from './voiceRows.js'

export async function listVoices() {
  const g = (c, f, o) => listLive(c, f, o, 'desc', 500).catch(() => [])
  const [csat, reviews, mkReviews, feedback, responses] = await Promise.all([
    g('csat', [], 'createdAt'), g('customer_reviews', [], 'date'), g('marketing_reviews', [], 'time'), g('customer_feedback', companyScopeFilters(), 'createdAt'), g('feedback_responses', companyScopeFilters(), 'createdAt'),
  ])
  return voiceRows({ csat, reviews, mkReviews, feedback, responses })
}

/** บันทึกคำตอบลงที่เดิมของแถวนั้น — ทุกหน้าจึงเห็นว่าตอบแล้วตรงกัน */
export async function saveVoiceReply(r, text) {
  if (r.src === 'customer_feedback') await createDoc('feedback_responses', { feedbackId: r.id, customerName: r.customerName, response: text, companyId: myEffectiveCompanyId() })
  else if (r.src === 'marketing_reviews') await updateDocData(r.src, r.id, { reply: text, status: 'replied' })
  else await updateDocData(r.src, r.id, { replied: true, replyText: text })
}

/** รีวิวใหม่ลงที่เดียว (marketing_reviews) — ที่เดียวกับที่ AI อ่านรูปรีวิวและ LAMI ใช้ตอบ */
export const REVIEW_PLATFORMS = { google: '🔵 Google', facebook: '📘 Facebook', tiktok: '🎵 TikTok', internal: '⭐ ในร้าน / โทรศัพท์ / LINE' }
export const addReview = ({ author, platform = 'google', rating, text = '', model = '', phone = '', customerId = '', bookingId = '' }) =>
  createDoc('marketing_reviews', { author, platform, rating, text, time: new Date().toISOString(), status: 'pending', reply: null, ...(model ? { model } : {}), ...(phone ? { phone } : {}), ...(customerId ? { customerId } : {}), ...(bookingId ? { bookingId } : {}) })
