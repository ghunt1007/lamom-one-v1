// (v1.0.2406) มือถือ: แถวปุ่ม/แท็บที่เลื่อนซ้าย-ขวาได้ ขอบด้านที่ยังมีปุ่มซ่อนอยู่จะจางลง — บอกว่า "ปัดดูต่อได้"
// เดิมปุ่มสุดท้ายถูกตัดครึ่งเฉยๆ หลายคนไม่รู้ว่ามีปุ่มอื่นอีก
import { isPhoneLayout } from './phoneLayout.js'

export const FADE_SEL = '[data-ml0], .chip-scroll, .view-tabs, .cust-stats, .md-jump, .bk-brand-row, .tk-filters, .wk-journey, .split-strip, [style*="overflow-x:auto"], [style*="overflow-x: auto"]'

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
  if (l || r) kbFocus(el)
}
// (v1.0.2463) กล่องเลื่อนได้ที่ไม่มีปุ่ม/ลิงก์ข้างใน → ใช้คีย์บอร์ดเลื่อนได้ (Tab แล้วกดลูกศร)
function kbFocus(el) {
  if (!el.hasAttribute('tabindex') && ![...el.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].some(x => x.offsetParent)) el.setAttribute('tabindex', '0')
}
function focusScrollY(main) {
  main.querySelectorAll('div').forEach(el => {
    if (el.hasAttribute('tabindex') || el.scrollHeight <= el.clientHeight + 4 || el.clientHeight < 40 || el.closest('.modal-overlay')) return
    const o = getComputedStyle(el).overflowY
    if (o === 'auto' || o === 'scroll') kbFocus(el)
  })
}

// แถวที่เลื่อนข้างได้จริง (overflow-x auto/scroll) และกว้างเกินกรอบ — ไม่ต้องไล่ใส่ชื่อ class ทีละหน้า
function scrollsX(el) {
  if (el.scrollWidth <= el.clientWidth + 4 || el.clientWidth < 120) return false
  const o = getComputedStyle(el).overflowX
  return o === 'auto' || o === 'scroll'
}
// (v1.0.2414) กลุ่มปุ่มกรองที่ตั้ง margin-left:auto (ชิดขวาบนจอคอม) พอบนมือถือตกไปขึ้นบรรทัดใหม่
// จะลอยชิดขวาและปุ่มท้ายล้นจอ → ให้ชิดซ้ายและเป็นแถวปัดซ้าย-ขวาแทน
export function isWrappedGroup(rect, firstSiblingRect, nButtons) {
  return nButtons >= 2 && !!firstSiblingRect && rect.top >= firstSiblingRect.bottom - 2
}
function fixRightGroups(main) {
  main.querySelectorAll('[style*="margin-left:auto"], [style*="margin-left: auto"]').forEach(el => {
    if (el.hasAttribute('data-ml0') || !el.offsetParent || el.closest('.modal-overlay, table')) return
    const n = el.querySelectorAll(':scope > button, :scope > .btn, :scope > a.btn').length
    const first = [...el.parentElement.children].find(x => x !== el && x.offsetParent)
    if (isWrappedGroup(el.getBoundingClientRect(), first?.getBoundingClientRect(), n)) el.setAttribute('data-ml0', '')
  })
}
function scan() {
  const main = document.getElementById('main-content'); if (!main) return
  focusScrollY(main)
  if (!isPhoneLayout()) return
  fixRightGroups(main)
  main.querySelectorAll(':is(' + FADE_SEL + '), [data-fade-l], [data-fade-r]').forEach(mark)
  main.querySelectorAll('div, nav').forEach(el => { if (!el.matches(FADE_SEL) && !el.hasAttribute('data-fade-r') && !el.hasAttribute('data-fade-l') && scrollsX(el)) mark(el) })
}

let started = false
export function initScrollFade() {
  if (started || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return
  started = true
  let t = null
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 300) }).observe(document.body, { childList: true, subtree: true })
  document.addEventListener('scroll', e => { const el = e.target; if (el && el.nodeType === 1 && (el.hasAttribute('data-fade-l') || el.hasAttribute('data-fade-r') || el.matches?.(FADE_SEL) || el.closest?.('#main-content'))) mark(el) }, { capture: true, passive: true })
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(scan, 300) })
}
