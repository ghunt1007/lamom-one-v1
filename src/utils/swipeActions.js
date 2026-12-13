// (v1.0.2325) ปัดการ์ดบนมือถือ = กดปุ่มในการ์ด (ทางลัด ไม่ใช่ฟังก์ชันใหม่ — กดปุ่มเดิมที่อยู่ในการ์ดอยู่แล้ว
// ผลลัพธ์จึงเหมือนกดเองทุกอย่าง: เปิดฟอร์ม/กล่องยืนยันเดิม) · ใช้เฉพาะจอสัมผัส · เลื่อนขึ้นลงยังทำงานปกติ
export const SWIPE_MIN = 72 // ปัดเกินเท่านี้ (px) ถึงจะนับ — สั้นกว่านี้ = ปล่อยกลับที่เดิม

// ตัดสินใจจากระยะที่ลากแล้ว: ต้องลากแนวนอนชัดเจน (มากกว่าแนวตั้ง 1.5 เท่า) และไกลพอ
export function swipeDecision(dx, dy, min = SWIPE_MIN) {
  if (Math.abs(dx) < min || Math.abs(dx) < Math.abs(dy) * 1.5) return null
  return dx > 0 ? 'right' : 'left'
}

const isTouch = () => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window)

// root: กล่องที่มีการ์ด · card: selector ของการ์ด · right/left: { btn: selector ปุ่มในการ์ด, label: 'ข้อความที่โผล่ตอนปัด' (ไม่ใส่ = ใช้ข้อความบนปุ่ม) }
export function attachSwipe(root, card, { right, left } = {}) {
  if (!root || !isTouch()) return
  root.querySelectorAll(card).forEach(el => {
    if (el.dataset.swOn) return
    root.classList.add('sw-list')
    const has = side => side && el.querySelector(side.btn)
    if (!has(right) && !has(left)) return
    el.dataset.swOn = '1'
    el.classList.add('sw-card')
    let x0 = 0, y0 = 0, dx = 0, dy = 0, track = null
    const reset = () => { el.style.transform = ''; el.removeAttribute('data-sw'); el.classList.remove('sw-ready') }
    el.addEventListener('touchstart', e => {
      if (e.touches.length !== 1 || e.target.closest('input,textarea,select,a[href^="tel:"]')) { track = false; return }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = dy = 0; track = null
    }, { passive: true })
    el.addEventListener('touchmove', e => {
      if (track === false) return
      dx = e.touches[0].clientX - x0; dy = e.touches[0].clientY - y0
      if (track === null) { if (Math.abs(dy) > 10) { track = false; return } if (Math.abs(dx) > 10) track = true; else return }
      const side = dx > 0 ? right : left
      if (!has(side)) { reset(); return }
      el.dataset.sw = dx > 0 ? 'right' : 'left'
      el.dataset.swLabel = side.label || el.querySelector(side.btn)?.textContent.trim() || ''
      el.style.transform = `translateX(${Math.max(-110, Math.min(110, dx * 0.6))}px)`
      el.classList.toggle('sw-ready', !!swipeDecision(dx, dy))
    }, { passive: true })
    const end = () => {
      const d = track ? swipeDecision(dx, dy) : null
      track = null; reset()
      const side = d === 'right' ? right : d === 'left' ? left : null
      const b = side && el.querySelector(side.btn)
      if (b) { try { navigator.vibrate?.(12) } catch { /* ไม่มีการสั่น */ } b.click() }
    }
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', () => { track = null; reset() })
  })
}
