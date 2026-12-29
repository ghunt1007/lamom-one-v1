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
const QUIET = ['notifications', 'error_log', 'audit_log']
const mark = { start: 0, fail: 0 }
export const writeMark = () => mark // formKeep ใช้ดูว่าฟอร์มที่เพิ่งปิดบันทึกแล้วหรือยัง
export function tagWrite(promise, col) {
  if (!QUIET.includes(col)) mark.start = Date.now()
  if (!QUIET.includes(col)) watchWrite(promise)
  return promise.catch(e => {
    if (!QUIET.includes(col)) {
      mark.fail = Date.now()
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

// (v1.0.2757) สัญญาณอ่อน: มือถือยังบอกว่า "ออนไลน์" แต่ข้อมูลส่งไม่ออก — Firestore จะค้างรอเงียบๆ ไม่ขึ้น error
//   นับรายการที่กำลังส่ง ค้างเกิน SLOW_MS → แถบด้านบนบอก (netBanner) และเตือนก่อนปิดหน้า
export const SLOW_MS = 6000
const pending = new Set()
let onChange = () => {}
export const slowWrites = () => [...pending].filter(x => x.slow).length
export function onSlowWrites(fn) { onChange = fn }
export function watchWrite(promise, ms = SLOW_MS) {
  const x = { slow: false }
  pending.add(x)
  const t = setTimeout(() => { x.slow = true; onChange(slowWrites()) }, ms)
  const done = () => { clearTimeout(t); pending.delete(x); if (x.slow) onChange(slowWrites()) }
  promise.then(done, done)
}
