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
