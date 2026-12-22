// (v1.0.2754) บันทึกข้อมูลไม่ผ่าน → บอกสาเหตุให้คนใช้เข้าใจ
//   • หน้าที่ขึ้น "บันทึกไม่สำเร็จ" อยู่แล้ว: เติมเหตุผลต่อท้าย (ไม่มีสิทธิ์ / เน็ตหลุด)
//   • ปุ่มที่ไม่มีใครดัก error: เดิมกดแล้วเงียบ → errorMonitor ขึ้นข้อความนี้ให้
let last = { why: '', at: 0 }

export function writeWhy(e) {
  const s = `${e?.code || ''} ${e?.message || ''}`
  if (/permission-denied|insufficient permissions/i.test(s)) return 'บัญชีนี้ไม่มีสิทธิ์บันทึกเรื่องนี้ ให้ผู้จัดการทำให้'
  if (/unavailable|network|offline|deadline-exceeded|Failed to fetch/i.test(s)) return 'เช็กอินเทอร์เน็ตแล้วลองใหม่'
  return ''
}
// ครอบการเขียนใน db.js: ติดป้ายว่าเป็น error จากการบันทึก แล้วโยนต่อเหมือนเดิม
export function tagWrite(promise, col) {
  return promise.catch(e => {
    if (!['notifications', 'error_log', 'audit_log'].includes(col)) {
      last = { why: writeWhy(e), at: Date.now() }
      try { e.dbWrite = col } catch { /* error บางชนิดแก้ไม่ได้ */ }
    }
    throw e
  })
}
export function explainToast(message, now = Date.now()) {
  if (!last.why || now - last.at > 1500 || !/^\W*(?:บันทึก|ลบ|แก้ไข|อัป?เดต|อัพเดต)ไม่สำเร็จ(?:\s*(?:ลองใหม่(?:อีกครั้ง)?))?$/.test(String(message || '').trim())) return message
  return `${String(message).trim().replace(/\s*ลองใหม่(?:อีกครั้ง)?$/, '')} — ${last.why}`
}
export const unhandledWriteText = e => e?.dbWrite ? `⚠️ บันทึกไม่สำเร็จ — ${writeWhy(e) || 'ลองใหม่อีกครั้ง'}` : ''
