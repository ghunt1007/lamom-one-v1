// (v1.0.2712) 📥 ลากไฟล์มาวาง "ที่ไหนก็ได้" ในแอป → AI อ่านให้เลย (ไม่ต้องเปิดเมนูโยนเอกสารก่อน)
// - อยู่หน้าโยนเอกสารอยู่แล้ว → ส่งเข้าคิวอ่านทันที
// - อยู่หน้าอื่น → เปิดหน้าโยนเอกสาร แล้วอ่านไฟล์ที่วาง (อยู่ในแฟ้มลูกค้า = ผูกกับลูกค้าคนนั้นให้)
// - กล่องวางไฟล์ของหน้าอื่น (นำเข้า Excel ฯลฯ) ยังทำงานเหมือนเดิม: ถ้ากล่องนั้นรับไฟล์เอง (preventDefault) จะไม่แย่ง
// แก้: ข้อความบนจอ = OVERLAY_TEXT

export const DOC_READER_PATH = '/ai/doc-reader'
export const OVERLAY_TEXT = '📥 วางไฟล์ที่นี่ — AI อ่านและจัดเก็บให้'

let target = null // ฟังก์ชันรับไฟล์ของหน้าโยนเอกสาร (ตอนเปิดอยู่)
let pending = null // ไฟล์ที่วางจากหน้าอื่น รอหน้าโยนเอกสารมารับ

export function setDropTarget(fn) { target = typeof fn === 'function' ? fn : null }
/** หน้าโยนเอกสารเรียกตอนเปิด: เอาไฟล์ที่วางค้างไว้ (ภายใน 2 นาที) แล้วล้างทิ้ง */
export function takeDropped() {
  const p = pending; pending = null
  return p && Date.now() - p.at < 120000 ? p.files : []
}

/** ปลายทางเมื่อวางไฟล์จากหน้าอื่น (ฟังก์ชันล้วน) — อยู่ในแฟ้มลูกค้า (?id=) → ผูกลูกค้าให้ */
export function dropRoute(pathname = '', search = '') {
  const q = new URLSearchParams(search || '')
  const id = q.get('id') || ''
  if (/^\/crm\/customers\/?$/.test(pathname) && /^[\w-]{1,64}$/.test(id)) return `${DOC_READER_PATH}?customer=${encodeURIComponent(id)}`
  return DOC_READER_PATH
}

/** ลากของจากนอกเบราว์เซอร์ที่เป็นไฟล์ (ไม่ใช่ลากการ์ด/ข้อความในหน้า) */
export function isFileDrag(e) {
  const t = e?.dataTransfer?.types
  return !!t && Array.from(t).includes('Files')
}

export function initGlobalDrop({ navigate, canOpen = () => true } = {}) {
  if (typeof window === 'undefined' || window.__lamomGlobalDrop) return
  window.__lamomGlobalDrop = true
  let overlay = null, depth = 0, hideT = 0
  const show = () => {
    if (!overlay) {
      overlay = document.createElement('div')
      overlay.className = 'gdrop-overlay'
      overlay.setAttribute('aria-hidden', 'true')
      overlay.innerHTML = `<div class="gdrop-box">${OVERLAY_TEXT}</div>`
      document.body.appendChild(overlay)
    }
    overlay.hidden = false
  }
  const hide = () => { depth = 0; if (overlay) overlay.hidden = true }
  const allowed = () => { try { return !!canOpen(DOC_READER_PATH) } catch { return false } }
  const ownInput = e => !!e.target?.closest?.('input[type="file"]') // วางลงช่องเลือกไฟล์ของหน้าเอง = ให้ช่องนั้นรับ
  window.addEventListener('dragenter', e => { if (!isFileDrag(e) || !allowed()) return; depth++; clearTimeout(hideT) })
  // ฟังตอนท้าย (bubble) — กล่องวางไฟล์ของหน้าเอง preventDefault ไปแล้ว = ไม่แย่ง
  window.addEventListener('dragover', e => {
    if (!isFileDrag(e) || !allowed() || ownInput(e)) return
    if (e.defaultPrevented) { if (overlay) overlay.hidden = true; return }
    e.preventDefault()
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    show(); clearTimeout(hideT); hideT = setTimeout(hide, 400)
  })
  window.addEventListener('dragleave', e => { if (!isFileDrag(e)) return; depth = Math.max(0, depth - 1); if (!depth) { clearTimeout(hideT); hideT = setTimeout(hide, 80) } })
  window.addEventListener('drop', e => {
    if (!isFileDrag(e)) return
    hide()
    if (e.defaultPrevented || !allowed() || ownInput(e)) return
    const files = Array.from(e.dataTransfer?.files || [])
    e.preventDefault() // กันเบราว์เซอร์เปิดไฟล์ทับแอป
    if (!files.length) return
    hand(files)
  })
  // (v1.0.2721) แคปหน้าจอแล้วกด Ctrl+V หน้าไหนก็ได้ (ไม่ได้อยู่ในช่องพิมพ์) → AI อ่านเหมือนลากมาวาง
  window.addEventListener('paste', e => {
    if (e.defaultPrevented || !allowed()) return
    if (e.target?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return
    const files = pastedFiles(e.clipboardData)
    if (!files.length) return
    e.preventDefault()
    hand(files)
  })
  function hand(files) {
    if (target && target(files) !== false) return
    pending = { files, at: Date.now() }
    const to = dropRoute(location.pathname, location.search)
    document.querySelectorAll('.modal-overlay').forEach(m => m.remove()) // ปิดหน้าต่างที่เปิดค้าง (เช่น แฟ้มลูกค้า) ก่อนไปหน้าโยนเอกสาร
    navigate(to)
  }
}

/** ไฟล์/รูปใน clipboard (รูปแคปจอชื่อ image.png → ตั้งชื่อใหม่ให้ไม่ซ้ำ) */
export function pastedFiles(cd, now = Date.now()) {
  return Array.from(cd?.files || []).map((f, i) => f.name && f.name !== 'image.png' ? f : new File([f], `รูปที่วาง-${now}-${i + 1}.png`, { type: f.type || 'image/png' }))
}
