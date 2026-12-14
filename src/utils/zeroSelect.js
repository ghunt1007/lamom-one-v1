// (v1.0.2412) ช่องตัวเลขที่ค่าเป็น 0 (ราคา/ส่วนลด/อุปกรณ์เสริม ฯลฯ) — แตะแล้วเลือกเลข 0 ให้เลย พิมพ์ทับได้ทันที
// เดิมต้องลบ 0 เอง ไม่งั้นพิมพ์ 900000 ได้ "0900000" (มือถือเลือกข้อความในช่องยาก)
export function isZeroNumberField(el) {
  if (!el || el.tagName !== 'INPUT' || el.readOnly || el.disabled) return false
  const numeric = el.type === 'number' || el.inputMode === 'numeric' || el.inputMode === 'decimal'
  return numeric && /^0(\.0+)?$/.test(String(el.value).trim())
}
let on = false
export function initZeroSelect() {
  if (on || typeof document === 'undefined') return
  on = true
  document.addEventListener('focusin', e => { const t = e.target; if (isZeroNumberField(t)) setTimeout(() => { try { t.select() } catch { /* */ } }, 0) }, true)
}
