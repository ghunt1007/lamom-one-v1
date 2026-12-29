// (v1.0.3344) 🐢 แผนของรถค้างสต็อก: ทุกคันที่ค้างเกิน 60 วันต้องมีคำตอบและวันกลับมาดู · ไฟล์ล้วน
import { stockAgeDays } from './stockAge.js'
import { formatCurrency } from './format.js'

export const AGE_ACTS = { cut: '🎁 ลดราคาเพิ่ม', media: '📸 ถ่ายรูปและลงประกาศใหม่', move: '🔁 ย้ายสาขาหรือขายส่ง', hold: '⏸ ถือต่อ มีเหตุผล' }
const isFree = v => !v.status || v.status === 'available'

/** '' ไม่ต้องมีแผน · 'none' ยังไม่มีแผน · 'due' ถึงวันกลับมาดูแล้ว · 'ok' มีแผนอยู่ */
export function planState(v, today, over = 60) {
  const d = stockAgeDays(v?.arrivedAt, today)
  if (!v || !isFree(v) || d == null || d <= over) return ''
  const p = v.agePlan
  return !p?.act ? 'none' : p.review && p.review <= today ? 'due' : 'ok'
}

/** ส่วนลดเฉพาะคันที่ตั้งไว้ ให้เซลส์เห็นตอนเลือกรถ · '' = ไม่มี */
export const promoNote = v => Number(v?.promoDisc) > 0 && isFree(v) ? `🎁 คันนี้ลดเพิ่ม ${formatCurrency(v.promoDisc)}` : ''
