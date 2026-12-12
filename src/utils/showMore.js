// (v1.0.2172) มือถือ: รายการการ์ดยาวมาก (เช่น ศูนย์บัญชาการ 45 ใบ ยาวกว่า 10 จอ) → แสดง N รายการแรก + ปุ่ม "ดูเพิ่มอีก"
// รายการเรียงตามความสำคัญอยู่แล้ว รายการบนสุดคือที่ต้องทำก่อน · กดแต่ละครั้งเปิดเพิ่มอีก N
export function moreLabel(hidden, step) {
  return hidden > step ? `ดูเพิ่มอีก ${step} รายการ (เหลือ ${hidden})` : `ดูอีก ${hidden} รายการ`
}

// memo = อ็อบเจ็กต์ที่หน้าเก็บไว้ ({}) — จำว่ากดดูเพิ่มไปแล้วกี่รายการ วาดใหม่ (เปลี่ยนสถานะ/ติ๊ก) ไม่เด้งกลับไปเหลือ N
export function limitChildren(box, n = 15, { step = n, memo = null } = {}) {
  if (!box) return
  // วาดซ้ำเร็วๆ (โหลดข้อมูลหลายรอบ) → เรียกซ้ำกับกล่องเดิมได้ ไม่ซ้อนปุ่ม
  ;[...box.children].filter(c => c.classList.contains('sm-more')).forEach(c => c.remove())
  const items = [...box.children].filter(c => !c.classList.contains('sm-more'))
  if (items.length <= n) return
  let shown = Math.max(n, memo?.shown || 0)
  const doc = box.ownerDocument
  const btn = doc.createElement('button')
  btn.type = 'button'
  btn.className = 'btn btn-secondary sm-more'
  btn.style.cssText = 'display:block;width:calc(100% - 24px);margin:10px 12px'
  // ในตาราง (การ์ดลูกค้าเป็น <tr>) ปุ่มต้องอยู่ใน <tr><td>
  let holder = btn
  if (box.tagName === 'TBODY') { holder = doc.createElement('tr'); holder.className = 'sm-more'; const td = doc.createElement('td'); td.colSpan = 99; td.appendChild(btn); holder.appendChild(td) }
  const apply = () => {
    // ซ่อนแบบ inline !important — การ์ดบางหน้ากำหนด display เอง (hidden attribute ถูก CSS ทับได้)
    items.forEach((c, i) => { if (i >= shown) c.style.setProperty('display', 'none', 'important'); else c.style.removeProperty('display') })
    const hidden = items.length - shown
    if (hidden <= 0) { holder.remove(); return }
    btn.textContent = '⬇️ ' + moreLabel(hidden, step)
  }
  btn.addEventListener('click', () => { shown += step; if (memo) memo.shown = shown; apply() })
  box.appendChild(holder)
  apply()
}
