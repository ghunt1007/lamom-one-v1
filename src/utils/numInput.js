import { showToast } from '../core/store.js'
// (v1.0.978) อ่านตัวเลขจากช่องกรอก — ช่องว่างใช้ค่าเริ่มต้น แต่ "0" คือ 0 จริง
// (เดิมเขียน +el.value || ค่าเริ่มต้น ทำให้ดอกเบี้ย 0%, คะแนน 0, วงเงิน 0, รางวัล 0 กลายเป็นค่าเริ่มต้นเงียบๆ)
export function numOr(v, dflt = 0) {
  const s = String(v ?? '').replace(/,/g, '').trim()
  if (s === '') return dflt
  const n = Number(s)
  return Number.isFinite(n) ? n : dflt
}
export const numVal = (sel, dflt = 0, root = document) => numOr(root.querySelector(sel)?.value, dflt)

/** (v1.0.3271) ช่องที่ต้องมีคนกรอกเอง — ว่างหรือเกินช่วง = เตือน โฟกัสช่อง แล้วคืน null (ไม่เติมเลขให้เอง) */
export function needNum(sel, label, { min = 0, max = Infinity, root = document } = {}) {
  const el = root.querySelector(sel), n = numOr(el?.value, null)
  if (n !== null && n >= min && n <= max) return n
  showToast(`❗ ใส่${label}${max < Infinity ? ` (${min}-${max})` : ''}`, 'error')
  el?.focus()
  return null
}
