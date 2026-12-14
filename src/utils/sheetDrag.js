// (v1.0.2366) มือถือ: ปัดหัวหน้าต่างลงเพื่อปิด เหมือนแอปทั่วไป (หน้าต่างทุกอันในแอป + แผ่นเมนู/สร้างใหม่)
// จับได้เฉพาะ "หัว" (แถบจับ/หัวหน้าต่าง) — ไม่ชนการเลื่อนเนื้อหาข้างใน · ปัดลงเกิน 90px หรือปัดเร็ว = ปิด (กดปุ่ม ✕ เดิมให้ ผลเหมือนกดเอง)
export const CLOSE_PX = 90

// ตัดสินใจตอนปล่อยนิ้ว (ฟังก์ชันล้วน ทดสอบได้): dy = ระยะลากลง (px), ms = เวลาที่ลาก
export function shouldClose(dy, ms) {
  if (!(dy > 0)) return false
  return dy >= CLOSE_PX || (dy >= 40 && ms > 0 && dy / ms > 0.6)
}

const HANDLE = '.modal-header, .mm-grab, .mm-head'
const SHEET = '.modal, .mm-sheet'
const CLOSE_BTN = '.modal-close-btn, .modal-close, .mm-close'

let on = false
export function initSheetDrag() {
  if (on || globalThis.document?.documentElement?.dataset?.device !== 'mobile') return
  on = true
  let sheet = null, y0 = 0, t0 = 0, dy = 0
  document.addEventListener('touchstart', e => {
    const h = e.touches.length === 1 && e.target.closest?.(HANDLE)
    if (!h || e.target.closest('button, a, input, select, textarea')) { sheet = null; return }
    sheet = h.closest(SHEET)
    if (!sheet || !sheet.querySelector(CLOSE_BTN)) { sheet = null; return }
    y0 = e.touches[0].clientY; t0 = Date.now(); dy = 0
  }, { passive: true })
  document.addEventListener('touchmove', e => {
    if (!sheet) return
    dy = Math.max(0, e.touches[0].clientY - y0)
    sheet.style.transition = 'none'
    sheet.style.transform = dy ? `translateY(${dy}px)` : ''
  }, { passive: true })
  const end = () => {
    if (!sheet) return
    const s = sheet; sheet = null
    s.style.transition = 'transform .18s ease'
    if (shouldClose(dy, Date.now() - t0)) {
      s.style.transform = 'translateY(100%)'
      try { navigator.vibrate?.(8) } catch { /* ไม่มีการสั่น */ }
      setTimeout(() => s.querySelector(CLOSE_BTN)?.click(), 140)
    } else {
      s.style.transform = ''
      setTimeout(() => { s.style.transition = '' }, 200)
    }
  }
  document.addEventListener('touchend', end)
  document.addEventListener('touchcancel', end)
}
