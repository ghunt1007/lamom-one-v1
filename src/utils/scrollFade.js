// (v1.0.2406) มือถือ: แถวปุ่ม/แท็บที่เลื่อนซ้าย-ขวาได้ ขอบด้านที่ยังมีปุ่มซ่อนอยู่จะจางลง — บอกว่า "ปัดดูต่อได้"
// เดิมปุ่มสุดท้ายถูกตัดครึ่งเฉยๆ หลายคนไม่รู้ว่ามีปุ่มอื่นอีก
import { isPhoneLayout } from './phoneLayout.js'

export const FADE_SEL = '.chip-scroll, .view-tabs, .cust-stats, .md-jump, .bk-brand-row, .tk-filters, .wk-journey, .split-strip, [style*="overflow-x:auto"], [style*="overflow-x: auto"]'

// คืน [มีซ่อนทางซ้าย, มีซ่อนทางขวา]
export function fadeSides(scrollLeft, clientWidth, scrollWidth) {
  if (scrollWidth - clientWidth <= 4) return [false, false]
  return [scrollLeft > 4, scrollLeft + clientWidth < scrollWidth - 4]
}

function mark(el) {
  if (el.closest('.modal-overlay, table')) return
  const [l, r] = fadeSides(el.scrollLeft, el.clientWidth, el.scrollWidth)
  if (l) el.setAttribute('data-fade-l', ''); else el.removeAttribute('data-fade-l')
  if (r) el.setAttribute('data-fade-r', ''); else el.removeAttribute('data-fade-r')
}

function scan() {
  if (!isPhoneLayout()) return
  document.querySelectorAll('#main-content :is(' + FADE_SEL + ')').forEach(mark)
}

let started = false
export function initScrollFade() {
  if (started || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return
  started = true
  let t = null
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 300) }).observe(document.body, { childList: true, subtree: true })
  document.addEventListener('scroll', e => { const el = e.target; if (el && el.nodeType === 1 && (el.hasAttribute('data-fade-l') || el.hasAttribute('data-fade-r') || el.matches?.(FADE_SEL))) mark(el) }, { capture: true, passive: true })
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(scan, 300) })
}
