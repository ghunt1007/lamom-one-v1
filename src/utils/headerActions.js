// (v1.0.961) หัวหน้าทุกหน้า: ปุ่มรองเยอะเกิน (≥3 ปุ่ม) รวมไว้ใต้ปุ่มเดียว "⋯ เพิ่มเติม" ให้หัวหน้าโล่ง ดูง่าย
// ปุ่มหลัก (btn-primary) และปุ่มเน้น (secondary/warning/success/danger) ยังอยู่ข้างนอกเหมือนเดิม
// ย้ายปุ่มเดิมทั้งตัวเข้าไปในเมนู (ไม่สร้างใหม่) → ทุกปุ่มยังทำงานเหมือนเดิม (listener / id ติดไปด้วย)
// หน้าที่มีปุ่ม "⋯ อื่นๆ" ของตัวเอง (.pa-more-btn) ใช้ปุ่มที่หน้านั้นติด .pa-more ไว้แทน
// ใช้ MutationObserver แบบเดียวกับ tableTools → ไม่ต้องแก้ทีละหน้า (ทั้งระบบ 330+ หน้า)

const EMPHASIS = ['btn-primary', 'btn-secondary', 'btn-warning', 'btn-success', 'btn-danger', 'pa-more-btn']
const hasCls = (cls, c) => (' ' + String(cls).replace(/\s+/g, ' ') + ' ').includes(' ' + c + ' ')
export const MIN_TO_GROUP = 3

// เลือกปุ่มที่จะย้ายเข้าเมนู (ฟังก์ชันล้วน ทดสอบได้): items = [{ cls, hidden }]
// (v1.0.2146) มือถือ: เหลือนอกเมนูแค่ปุ่มหลัก (btn-primary) ปุ่มอื่นทั้งหมด (≥2) เข้า "⋯" → หัวหน้าเหลือแถวเดียว
export function pickOverflow(items, { ownMenu = false, mobile = false } = {}) {
  const idx = []
  const keep = mobile ? ['btn-primary', 'pa-more-btn'] : EMPHASIS
  items.forEach((it, i) => {
    if (it.hidden) return
    if (mobile ? !keep.some(c => hasCls(it.cls, c)) : ownMenu ? hasCls(it.cls, 'pa-more') : !EMPHASIS.some(c => hasCls(it.cls, c))) idx.push(i)
  })
  // (v1.0.2352) มือถือ: ถ้ามีปุ่มหลักอยู่แล้ว ปุ่มรองแม้ปุ่มเดียวก็เข้า "⋯" → ชื่อหน้า + ⋯ + ปุ่มหลัก อยู่แถวเดียว
  if (mobile && idx.length === 1 && items.some(it => !it.hidden && hasCls(it.cls, 'btn-primary'))) return idx
  return idx.length >= (mobile ? 2 : MIN_TO_GROUP) ? idx : []
}

// (v1.0.2817) แผ่นเมนูต้องย้ายไปอยู่ใต้ body ตอนเปิด — หัวหน้าบางหน้ามีเอฟเฟกต์ที่ตัดส่วนเกินทิ้ง กด ⋯ แล้วเมนูไม่ขึ้นให้เห็น
const SHEET = '(max-width: 640px), (max-height: 500px) and (pointer: coarse)'
const floating = new Map() // แผ่นเมนู → เจ้าของ
function dock(except) {
  floating.forEach((menu, list) => {
    if (menu === except && menu.isConnected) return
    list.classList.remove('pa-float')
    list.removeAttribute('style')
    if (menu.isConnected) menu.appendChild(list); else list.remove()
    floating.delete(list)
  })
}

function closeAll(except) {
  dock(except)
  document.querySelectorAll('.pa-menu.open').forEach(m => { if (m !== except) { m.classList.remove('open'); m.querySelector('.pa-menu-btn')?.setAttribute('aria-expanded', 'false') } })
}

export function groupHeaderActions(actions) {
  if (!actions || actions.dataset.paAuto) return
  actions.dataset.paAuto = '1'
  const kids = [...actions.children].filter(el => el.matches('button.btn, a.btn'))
  const ownMenu = kids.some(el => el.classList.contains('pa-more-btn'))
  const mobile = globalThis.document?.documentElement?.dataset?.device === 'mobile'
  const pick = pickOverflow(kids.map(el => ({ cls: el.className, hidden: el.hidden || el.style.display === 'none' })), { ownMenu, mobile })
  if (!pick.length) return
  const menu = document.createElement('div')
  menu.className = 'pa-menu'
  menu.innerHTML = `<button type="button" class="btn btn-ghost btn-sm pa-menu-btn" aria-haspopup="true" aria-expanded="false" title="เมนูเพิ่มเติม"${mobile ? ' aria-label="เมนูหน้านี้"' : ''}>${mobile ? '<span class="pa-dots" aria-hidden="true">⋯</span>' : '⋯ เพิ่มเติม'}</button><div class="pa-menu-list" role="menu"></div>`
  const list = menu.lastElementChild
  // เมนูอยู่ตำแหน่งปุ่มแรกที่ถูกย้าย (ปุ่มเน้น/ปุ่มหลักยังอยู่ขวาสุดเหมือนเดิม)
  actions.insertBefore(menu, kids[pick[0]])
  pick.forEach(i => { const el = kids[i]; el.classList.remove('pa-more'); el.setAttribute('role', 'menuitem'); list.appendChild(el) })
  if (ownMenu) kids.find(el => el.classList.contains('pa-more-btn'))?.remove()
  const btn = menu.firstElementChild
  btn.addEventListener('click', e => {
    e.stopPropagation()
    const open = !menu.classList.contains('open')
    closeAll(menu)
    menu.classList.toggle('open', open)
    btn.setAttribute('aria-expanded', String(open))
    if (!open) dock()
    else {
      // มือถือ = แผ่นเต็มกว้างเหนือแถบล่าง (CSS) · จอใหญ่ = ใต้ปุ่ม ชิดขวาของปุ่ม และไม่เลยขอบล่าง
      if (!globalThis.matchMedia?.(SHEET).matches) {
        const r = btn.getBoundingClientRect(), top = Math.round(r.bottom + 6)
        list.style.cssText = `position:fixed;top:${top}px;left:auto;right:${Math.max(12, Math.round(document.documentElement.clientWidth - r.right))}px;max-height:${Math.max(160, Math.min(460, innerHeight - top - 12))}px`
      }
      list.classList.add('pa-float'); document.body.appendChild(list); floating.set(list, menu)
    }
  })
  // กดรายการแล้วปิดเมนู (ปุ่มเดิมทำงานต่อเองตามปกติ)
  list.addEventListener('click', () => setTimeout(() => closeAll(), 0))
}

function scan(root) {
  if (root.matches?.('.page-header .page-actions')) groupHeaderActions(root)
  root.querySelectorAll?.('.page-header .page-actions:not([data-pa-auto])').forEach(groupHeaderActions)
}

let observer = null
export function initHeaderActions() {
  if (observer) return
  scan(document.body)
  document.addEventListener('click', () => closeAll())
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll() })
  // จอใหญ่: เลื่อนหน้าแล้วเมนูจะลอยห่างจากปุ่ม → ปิด (เลื่อนในตัวเมนูเองไม่ปิด)
  document.addEventListener('scroll', e => { if (floating.size && !e.target?.classList?.contains('pa-menu-list')) closeAll() }, { capture: true, passive: true })
  let pending = false
  observer = new MutationObserver(() => {
    if (pending) return
    pending = true
    requestAnimationFrame(() => { pending = false; floating.forEach(m => { if (!m.isConnected) dock() }); scan(document.body) })
  })
  observer.observe(document.body, { childList: true, subtree: true })
}
