// (v1.0.2772) ลูกค้าที่เคยบันทึก "เสียดีล" แล้วกลับมา → เลิกนับเป็นเสียดีล (เดิมค้างอยู่ หายจากรายชื่อลูกค้าและยังนับในสถิติ)
// ฟังก์ชันล้วน ใช้ทั้งเว็บและ LINE
export function unlostPatch(c, now = new Date().toISOString()) {
  return c?.isLost ? { isLost: false, lostReason: '', lostAt: null, prevLostReason: c.lostReason || '', revivedAt: now } : {}
}
export const REVIVED_LINE = '↩️ เคยบันทึกว่าเสียดีล — เอากลับเข้ารายชื่อที่ต้องตามให้แล้ว'
