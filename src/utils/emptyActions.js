// (v1.0.2311) หน้าว่างกดได้ทันที: กล่อง "ยังไม่มี..." (.empty-state) ในหน้าที่มีปุ่มหลัก "+ เพิ่ม/สร้าง/ใหม่" บนหัวหน้า
// แต่กล่องว่างยังไม่มีปุ่มของตัวเอง → ใส่ปุ่มเดียวกันไว้ในกล่องว่าง (กดแล้วเท่ากับกดปุ่มบนหัวหน้า) ไม่ต้องเลื่อนขึ้นไปหา
// ไม่ใส่ในป๊อปอัป · ไม่ใส่ถ้าหัวหน้ามีปุ่มหลักหลายปุ่ม (ไม่รู้ว่าควรเป็นปุ่มไหน)
export function isCreateLabel(t) {
  const s = String(t || '').replace(/\s+/g, ' ').trim()
  return s.length > 0 && s.length <= 40 && /^(\+|➕)|เพิ่ม|สร้าง|ใหม่|นัด/.test(s)
}

export function pickHeroAction(page) {
  const btns = [...(page?.querySelectorAll('.fx-hero .btn-primary') || [])].filter(b => !b.disabled && b.offsetParent !== null && isCreateLabel(b.textContent))
  if (btns.length === 1) return btns[0]
  if (btns.length > 1) return null
  // (v1.0.2379) ปุ่มหลักไม่ใช่ปุ่มสร้าง (เช่น 🛒 ตะกร้า) แต่ปุ่ม "+ เพิ่ม..." ถูกพับไว้ในเมนู ⋯ บนมือถือ
  // → ใช้ปุ่ม "+ ..." ปุ่มเดียวในหัวหน้า (รวมที่อยู่ในเมนู ⋯) กล่องว่างจะได้มีปุ่มเพิ่มให้กดเลย
  const plus = [...(page?.querySelectorAll('.fx-hero .page-actions button.btn, .fx-hero .pa-menu-list button.btn') || [])]
    .filter(b => !b.disabled && !b.classList.contains('pa-menu-btn') && /^(\+|➕)\s*\S/.test(String(b.textContent || '').trim()))
  return plus.length === 1 ? plus[0] : null
}

function scan() {
  const page = document.querySelector('#main-content .page-content.fx-page')
  if (!page) return
  const empties = [...page.querySelectorAll('.empty-state')].filter(e => !e.closest('.modal-overlay') && !e.querySelector('button, a.btn') && !e.dataset.fxAct && e.querySelector('.empty-title'))
  // หลายกล่องว่างในหน้าเดียว (เช่น แยกตามแหล่ง) = ไม่แน่ใจว่าปุ่มหลักตรงกับกล่องไหน → ไม่ใส่
  if (empties.length !== 1 || page.querySelectorAll('.empty-state').length !== 1) return
  const hero = pickHeroAction(page)
  if (!hero) return
  empties.forEach(e => {
    e.dataset.fxAct = '1'
    // ข้อความในกล่องว่างที่บอกให้กด "➕ ..." — ปุ่มจริงใช้ "+" แล้ว (อีโมจิ ➕ ขึ้นสีเทาบนมือถือ) ให้ตรงกับปุ่มที่เห็น
    e.querySelectorAll('.empty-desc').forEach(d => { if (d.textContent.includes('➕')) d.textContent = d.textContent.replace(/➕\s*/g, '+ ') })
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'btn btn-primary fx-empty-act'
    b.textContent = hero.textContent.replace(/\s+/g, ' ').replace(/^➕\s*/, '+ ').trim()
    b.addEventListener('click', () => { const h = pickHeroAction(document.querySelector('#main-content .page-content.fx-page')); (h || hero).click() })
    e.appendChild(b)
  })
}

let started = false
export function initEmptyActions() {
  if (started || typeof MutationObserver === 'undefined') return
  started = true
  let t = null
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 200) })
    .observe(document.body, { childList: true, subtree: true })
}
