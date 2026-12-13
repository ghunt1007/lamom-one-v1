// (v1.0.2343) กด Tab ในหน้าต่างป๊อปอัป แล้วโฟกัสวนอยู่ในหน้าต่าง ไม่หลุดไปที่หน้าหลังฉาก (คนใช้คีย์บอร์ด/โปรแกรมอ่านจอ)
// คืน index ถัดไป (วนรอบ) — ถ้าตอนนี้อยู่นอกรายการ: Tab → ตัวแรก, Shift+Tab → ตัวสุดท้าย
export function nextFocusIndex(len, cur, shift) {
  if (!len) return -1
  if (cur < 0) return shift ? len - 1 : 0
  return shift ? (cur - 1 + len) % len : (cur + 1) % len
}

const SEL = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

export function trapTab(e) {
  if (e.key !== 'Tab') return
  const top = [...document.querySelectorAll('.modal-overlay')].pop()
  if (!top) return
  const list = [...top.querySelectorAll(SEL)].filter(el => el.offsetParent !== null || el === document.activeElement)
  if (!list.length) return
  const cur = list.indexOf(document.activeElement)
  const inside = top.contains(document.activeElement)
  // อยู่กลางรายการ → ให้เบราว์เซอร์จัดการเอง (ลำดับปกติ) · ดักเฉพาะตอนจะหลุดขอบ หรือหลุดไปแล้ว
  const atEdge = cur === -1 || (e.shiftKey ? cur === 0 : cur === list.length - 1)
  if (inside && !atEdge) return
  e.preventDefault()
  list[nextFocusIndex(list.length, inside ? cur : -1, e.shiftKey)].focus()
}
