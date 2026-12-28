// (v1.0.3307) บันทึกเสียงคุยกับลูกค้า → ผลการคุยลงแฟ้มลูกค้าจริง · ไฟล์ล้วน
import { matchCustomers, customerFullName } from './customerPick.js'
const bare = s => String(s || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, ' ').trim()
/** ลูกค้าของบันทึกนี้: รหัสที่ผูกไว้ > ชื่อตรงกันคนเดียว */
export function noteCustomer(n, custs = []) {
  if (n.customerId) return custs.find(c => c.id === n.customerId) || null
  const k = bare(n.customer), hit = k ? custs.filter(c => !c.deleted && bare(customerFullName(c)) === k) : []
  return hit.length === 1 ? hit[0] : null
}
/** เซลส์เห็นเฉพาะที่ตัวเองอัดหรือของลูกค้าตัวเอง · ผู้จัดการเห็นหมด */
export const visibleNotes = (notes = [], custs = [], { boss = false, me = '' } = {}) => notes.filter(n => n && !n.deleted && (boss || (me && n.by === me) || !!noteCustomer(n, custs)))
/** สรุปที่ใช้ได้จริงจาก AI · ฟังไม่ออกหรือตอบไม่ครบ = null ให้คนพิมพ์เอง */
export function voiceResult(ai) {
  const s = String(ai?.summary || '').trim()
  if (!ai || ai.demo || !s || /ฟังไฟล์เสียงไม่ออก|วิเคราะห์ไม่สำเร็จ/.test(s)) return null
  return { summary: s, followUps: (ai.followUps || []).map(x => String(x).trim()).filter(Boolean), sentiment: ['hot', 'warm', 'cold'].includes(ai.sentiment) ? ai.sentiment : '', tags: ai.tags || [] }
}
export { matchCustomers, customerFullName }
