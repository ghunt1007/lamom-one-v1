// (v1.0.2356) แตะตรงไหนของการ์ดก็ "เปิดดู" ได้ (เดิมต้องเล็งปุ่ม ดู เล็กๆ บนมือถือ)
// กดปุ่มเดิมในการ์ดให้ → ผลเหมือนกดเองทุกอย่าง · แตะปุ่ม/ลิงก์/ช่องกรอกในการ์ด = ทำงานของปุ่มนั้นตามปกติ
// การปัดการ์ด (swipeActions) ไม่ทำให้เกิด click จึงไม่ชนกัน
export const SKIP_TAP = 'button, a, input, select, textarea, label, summary, details, [role="button"], [contenteditable]'

export function shouldOpen(target) {
  return !target?.closest?.(SKIP_TAP)
}

export function tapToOpen(root, cardSel, btnSel) {
  if (!root) return
  root.querySelectorAll(cardSel).forEach(card => {
    if (card.dataset.tapOn || !card.querySelector(btnSel)) return
    card.dataset.tapOn = '1'
    card.classList.add('tap-card')
    card.addEventListener('click', e => {
      if (!shouldOpen(e.target)) return
      if (String(globalThis.getSelection?.() || '').length) return // กำลังลากเลือกข้อความ (เช่น คัดลอกเบอร์) ไม่ต้องเปิด
      card.querySelector(btnSel)?.click()
    })
  })
}

// (v1.0.2362) ทุกตารางที่มือถือแสดงเป็นการ์ด (table.tbl-cards): ถ้าแถวมีปุ่ม "ดู" → แตะทั้งการ์ดเปิดได้เลย (ทั้งระบบ ไม่ต้องแก้ทีละหน้า)
export const VIEW_LABEL = /^(?:📋|👁️?|📄|🔍)?\s*ดู(?:ใบ|รายละเอียด|เพิ่มเติม)?$/
export function isViewLabel(t) { return VIEW_LABEL.test(String(t ?? '').replace(/\s+/g, ' ').trim()) }

function scanRows(root) {
  root.querySelectorAll?.('table.tbl-cards tbody tr:not([data-tap-on])').forEach(tr => {
    const btn = [...tr.querySelectorAll('button')].find(b => isViewLabel(b.textContent))
    tr.dataset.tapOn = '1'
    if (!btn) return
    tr.classList.add('tap-card')
    tr.addEventListener('click', e => {
      if (!shouldOpen(e.target) || String(globalThis.getSelection?.() || '').length) return
      btn.click()
    })
  })
}

let rowObs = null
export function initTapRows() {
  if (rowObs || globalThis.document?.documentElement?.dataset?.device !== 'mobile') return
  scanRows(document.body)
  let pending = false
  rowObs = new MutationObserver(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; scanRows(document.body) }) })
  rowObs.observe(document.body, { childList: true, subtree: true })
}
