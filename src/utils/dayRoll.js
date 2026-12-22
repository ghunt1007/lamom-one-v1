// (v1.0.2798) เปิดแอปค้างข้ามคืน → เช้ามาหน้าจอยังเป็นงานของเมื่อวาน (นัดวันนี้/เลยกำหนดผิดวัน)
// ข้ามวัน (เวลาไทย) แล้วกลับมาเปิดแอป → วาดหน้าเดิมใหม่ให้เอง · กำลังพิมพ์/มีหน้าต่างเปิด/มีไฟล์กำลังอ่าน = รอจนว่างก่อน
import { todayBangkok } from './format.js'
import { isBusy } from './appUpdate.js'

/** มีช่องที่กรอกไว้แต่ยังไม่บันทึกในหน้าไหม (ค่าต่างจากตอนเปิดหน้า) */
export function hasDraft(doc = globalThis.document) {
  const root = doc?.getElementById?.('main-content')
  if (!root) return false
  return [...root.querySelectorAll('input, textarea')].some(e => e.type === 'checkbox' || e.type === 'radio' ? e.checked !== e.defaultChecked
    : e.type === 'file' ? !!e.files?.length : String(e.value || '') !== String(e.defaultValue || ''))
}

/** คืน tick() → true เมื่อเพิ่งวาดใหม่ (แยกไว้ให้ทดสอบได้) */
export function makeDayRoll({ refresh, today = todayBangkok, busy = () => isBusy() || hasDraft(), path = () => location.pathname, visible = () => document.visibilityState === 'visible' }) {
  let day = today()
  return () => {
    const now = today()
    if (now === day || !visible() || busy() || path() === '/ai/doc-reader') return false
    day = now
    refresh()
    return true
  }
}

export function initDayRoll(refresh) {
  const tick = makeDayRoll({ refresh })
  document.addEventListener('visibilitychange', tick)
  setInterval(tick, 60e3)
}
