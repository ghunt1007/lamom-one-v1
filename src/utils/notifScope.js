// (v1.0.1003) แจ้งเตือน: กฎ Firestore ให้อ่านได้เฉพาะของตัวเอง (userId) — เจ้าของ/แอดมินอ่านได้ทั้งหมด
// เดิมทุกหน้าดึงแบบไม่กรอง → พนักงานที่ไม่ใช่แอดมินโดนปฏิเสธทั้งชุด กระดิ่ง 🔔 กดแล้วไม่เปิด หน้าแจ้งเตือนว่าง
import { getState } from '../core/store.js'

// คืนตัวกรองสำหรับ listDocs/watchDocs · null = ยังไม่รู้ว่าเป็นใคร (ไม่ต้องดึง)
export function notifFilters(user = getState('user'), role = getState('role')) {
  const r = role || user?.role
  if (['owner', 'admin'].includes(r)) return []
  return user?.uid ? [['userId', '==', user.uid]] : null
}

// (v1.0.1006) เจ้าของ/แอดมินดึงได้ทุกฉบับ — แต่ตอนนี้แจ้งเตือนถึงฝ่าย (การเงิน/เซลส์) มีสำเนาส่วนตัวของแต่ละคนด้วย
// (utils/teamNotify.js) ให้แสดงเฉพาะฉบับรวม (ไม่มี userId) + ของตัวเอง ไม่งั้นกระดิ่งเจ้าของเห็นเรื่องเดียวซ้ำหลายฉบับ
export function mineOrGeneral(rows = [], user = getState('user')) {
  const uid = user?.uid
  return dropMuted(rows.filter(n => !n.userId || n.userId === uid), mutedKeys(user))
}

// (v1.0.3312) ปิดเรื่องที่ไม่อยากเห็นบนกระดิ่งได้จริง รายคน (เดิมหน้าตั้งค่ามีสวิตช์ 52 ตัวที่ไม่มีผลอะไรเลย)
// เรื่องที่ต้องรู้เสมอ เช่น ขออนุมัติ ประสานงาน งานที่มอบให้ ประกาศ คำเตือน ปิดไม่ได้
export const MUTE_GROUPS = {
  lead: ['🧲 ลูกค้าใหม่', ['lead']], booking: ['📝 จองรถและยอดขาย', ['booking', 'sale']], finance: ['💳 การเงินและไฟแนนซ์', ['finance', 'expense']], service: ['🔧 งานซ่อมและบริการ', ['service']],
  insurance: ['🛡 ประกัน', ['insurance']], stock: ['📦 สต็อกรถ', ['stock']], hr: ['👤 ลาและงานบุคคล', ['hr']], marketing: ['🎪 แคมเปญและโปรโมชั่น', ['marketing']], reminder: ['⏰ เตือนความจำ', ['reminder']],
}
let muted = { uid: '', keys: [] }
export const mutedKeys = (user = getState('user')) => muted.uid && muted.uid === user?.uid ? muted.keys : []
export const setMuted = (uid, keys = []) => { muted = { uid: uid || '', keys: keys.filter(k => MUTE_GROUPS[k]) } }
/** ขออนุมัติที่รอเราตอบ (apprRef) ขึ้นเสมอ แม้ปิดหมวดนั้นไว้ */
export function dropMuted(rows, keys) {
  if (!keys.length) return rows
  const off = new Set(keys.flatMap(k => MUTE_GROUPS[k]?.[1] || []))
  return rows.filter(n => !off.has(n.type) || n.apprRef)
}
/** โหลดค่าของคนนี้ครั้งเดียว · โหลดไม่ได้ = เห็นทุกเรื่อง */
export async function loadMuted(user = getState('user')) {
  if (!user?.uid || muted.uid === user.uid) return
  try { const { listDocs } = await import('../core/db.js'), rows = await listDocs('user_settings', [['uid', '==', user.uid]], 'updatedAt', 'desc', 1); setMuted(user.uid, rows[0]?.mutedNotifs || []) } catch { /* เห็นทุกเรื่อง */ }
}
