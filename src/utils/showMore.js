// (v1.0.2172) มือถือ: รายการการ์ดยาวมาก (เช่น ศูนย์บัญชาการ 45 ใบ ยาวกว่า 10 จอ) → แสดง N รายการแรก + ปุ่ม "ดูเพิ่มอีก"
// รายการเรียงตามความสำคัญอยู่แล้ว รายการบนสุดคือที่ต้องทำก่อน · กดแต่ละครั้งเปิดเพิ่มอีก N
export function moreLabel(hidden, step) {
  return hidden > step ? `ดูเพิ่มอีก ${step} รายการ (เหลือ ${hidden})` : `ดูอีก ${hidden} รายการ`
}

export function limitChildren(box, n = 15, { step = n } = {}) {
  if (!box) return
  const items = [...box.children].filter(c => !c.classList.contains('sm-more'))
  if (items.length <= n) return
  let shown = n
  const btn = box.ownerDocument.createElement('button')
  btn.type = 'button'
  btn.className = 'btn btn-secondary sm-more'
  btn.style.cssText = 'display:block;width:calc(100% - 24px);margin:10px 12px'
  const apply = () => {
    items.forEach((c, i) => { c.hidden = i >= shown })
    const hidden = items.length - shown
    if (hidden <= 0) { btn.remove(); return }
    btn.textContent = '⬇️ ' + moreLabel(hidden, step)
  }
  btn.addEventListener('click', () => { shown += step; apply() })
  box.appendChild(btn)
  apply()
}
