// แถบเมนูล่างสำหรับมือถือ (จอแคบกว่า 768px) — เซลส์ใช้มือถือเป็นหลัก ปุ่มที่ใช้บ่อยสุดอยู่ใต้นิ้วโป้ง
// งานวันนี้ · ลูกค้า · ➕ สร้างใหม่ (ปุ่มกลางเด่น) · ใบจอง · ☰ เมนู — จอใหญ่ซ่อนด้วย CSS (.bottom-nav ใน layout.css)
// (v1.0.2146) ➕ เปิดแผ่น "สร้างใหม่" (ลีด ใบเสนอ จอง ไฟแนนซ์ ทดลองขับ นัด ค่างวด LAMI) · ☰ เปิดเมนูมือถือเต็มจอ
// LAMI ย้ายไปปุ่ม 🤖 มุมขวาบน (อยู่ทุกหน้า) และใน ☰ เมนู / ➕ สร้างใหม่
import { getState, on } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { getModuleForPath, hasModuleAccess, loadRolePermissions } from '../../core/permissions.js'

export const BOTTOM_ITEMS = [
  { icon: '☀️', label: 'งานวันนี้', path: '/crm/my-day' },
  { icon: '👥', label: 'ลูกค้า', path: '/crm/customers' },
  { icon: '➕', label: 'สร้างใหม่', action: 'create' },
  { icon: '📝', label: 'จองรถ', path: '/crm/bookings' },
  { icon: '☰', label: 'เมนู', action: 'menu' },
]
// (v1.0.1794) เจ้าของ/ผู้จัดการ/การเงิน/ธุรการ ใช้ศูนย์บัญชาการเป็นหลัก → ปุ่มที่ 2 เป็น 🛰️ ศูนย์ แทน 👥 ลูกค้า (เซลส์เหมือนเดิม)
export const HUB_ROLES = ['owner', 'manager', 'finance', 'admin']
export function bottomItemsFor(role) {
  if (!HUB_ROLES.includes(role)) return BOTTOM_ITEMS
  return BOTTOM_ITEMS.map(it => it.path === '/crm/customers' ? { icon: '🛰️', label: 'ศูนย์', path: '/crm/command' } : it)
}

// (v1.0.2355) แตะปุ่มของหน้าที่เปิดอยู่ซ้ำ → เลื่อนกลับบนสุดแบบแอปทั่วไป (เดิมไม่เกิดอะไร)
export function scrollPageTop() {
  const smooth = !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  const opt = { top: 0, behavior: smooth ? 'smooth' : 'auto' }
  for (const el of [document.getElementById('main-content'), document.querySelector('.main-wrap'), document.scrollingElement]) {
    if (el && el.scrollTop > 0) el.scrollTo?.(opt)
  }
}

// (v1.0.2383) กำลังพิมพ์ในช่องของหน้า (ค้นหา/แชต LAMI/ฟอร์มในหน้า) → ซ่อนแถบล่างชั่วคราว
// ในแอป Android (และบางเครื่อง) คีย์บอร์ดดันแถบล่างขึ้นมาทับช่องที่กำลังพิมพ์ · พิมพ์เสร็จ/แตะที่อื่น แถบกลับมาเอง
const TEXTY = /^(text|search|tel|email|url|number|password|)$/
export function isTypingTarget(el) {
  if (!el || !el.tagName) return false
  if (el.isContentEditable || el.tagName === 'TEXTAREA') return true
  return el.tagName === 'INPUT' && TEXTY.test((el.getAttribute('type') || '').toLowerCase()) && !el.readOnly
}
let typingWatch = false
function watchTyping() {
  if (typingWatch || typeof document === 'undefined') return
  typingWatch = true
  const root = document.documentElement
  document.addEventListener('focusin', e => { if (isTypingTarget(e.target) && !e.target.closest?.('.modal-overlay')) root.setAttribute('data-typing', '') }, true)
  document.addEventListener('focusout', () => setTimeout(() => { if (!isTypingTarget(document.activeElement)) root.removeAttribute('data-typing') }, 120), true)
}

// (v1.0.2399) iPhone: คีย์บอร์ดไม่ย่อหน้าเว็บ (Android ย่อให้แล้วด้วย interactive-widget ใน index.html) — หน้าต่างฟอร์ม
// ที่ขึ้นจากด้านล่างจึงจมใต้คีย์บอร์ด ปุ่ม บันทึก มองไม่เห็น · คีย์บอร์ดเปิด (จอที่มองเห็นเตี้ยกว่าหน้าเว็บ > 120px)
// → ย่อกรอบหน้าต่างให้พอดีส่วนที่มองเห็น (--vv-top/--vv-h ใน mobile.css)
export function keyboardInset(innerH, vvH) {
  const kb = Math.round((innerH || 0) - (vvH || 0))
  return kb > 120 ? kb : 0
}
let kbWatch = false
function watchKeyboard() {
  const vv = typeof window !== 'undefined' && window.visualViewport
  if (kbWatch || !vv) return
  kbWatch = true
  const root = document.documentElement
  const upd = () => {
    if (keyboardInset(window.innerHeight, vv.height)) {
      root.style.setProperty('--vv-h', Math.round(vv.height) + 'px')
      root.style.setProperty('--vv-top', Math.round(vv.offsetTop) + 'px')
      root.setAttribute('data-kb', '')
    } else if (root.hasAttribute('data-kb')) root.removeAttribute('data-kb')
  }
  vv.addEventListener('resize', upd)
  vv.addEventListener('scroll', upd)
}

export function BottomNav(container) {
  watchTyping()
  watchKeyboard()
  const nav = document.createElement('nav')
  nav.className = 'bottom-nav'
  container.appendChild(nav)
  function render() {
    const route = getState('currentRoute') || window.location.pathname
    const u = getState('user') || {}
    // เมนูตามสิทธิ์เดียวกับ Sidebar — ปุ่ม Lead ใช้สิทธิ์หน้าลูกค้า; เหลือน้อยกว่า 2 ปุ่มก็ไม่ต้องแสดงแถบ
    const ok = it => it.action === 'menu' || hasModuleAccess(u.role, getModuleForPath(it.path || '/crm/customers')?.key, u.extraGrants)
    const list = bottomItemsFor(getState('role') || u.role)
    const items = list.map((it, i) => ({ it, i })).filter(x => ok(x.it))
    nav.style.visibility = items.length < 2 ? 'hidden' : ''
    nav.innerHTML = items.map(({ it, i }) => it.action === 'create'
      ? `<button class="bottom-nav-item bottom-nav-main" data-i="${i}" aria-label="สร้างใหม่ (ลีด ใบเสนอ จอง ไฟแนนซ์)"><span class="bottom-nav-plus" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span><span>${it.label}</span></button>`
      : `<button class="bottom-nav-item${route === it.path ? ' active' : ''}" data-i="${i}"${route === it.path ? ' aria-current="page"' : ''}><span class="bottom-nav-icon">${it.icon}</span><span>${it.label}</span></button>`).join('')
    nav.querySelectorAll('.bottom-nav-item').forEach(b => b.addEventListener('click', () => {
      const it = bottomItemsFor(getState('role') || (getState('user') || {}).role)[+b.dataset.i]
      try { navigator.vibrate?.(6) } catch { /* เครื่องไม่มีการสั่น */ } // (v1.0.2367) สั่นเบาๆ ตอนแตะ ให้รู้สึกเหมือนแอป (Android)
      if (it.action === 'create') import('./MobileMenu.js').then(m => m.openQuickCreate())
      else if (it.action === 'menu') import('./MobileMenu.js').then(m => m.openMobileMenu())
      else if (b.classList.contains('active')) scrollPageTop()
      else navigate(it.path)
    }))
  }
  render()
  loadRolePermissions().then(render).catch(() => {})
  on('currentRoute', render)
  on('user', render)
  on('role', render)
}
