// (v1.0.2758) กันกดบันทึกซ้ำตอนสัญญาณช้า: ปุ่มที่กำลัง "สร้างรายการใหม่" อยู่ กดซ้ำจะไม่สร้างซ้ำ
//   ดักที่เดียวทั้งแอป — เฉพาะ createDoc (ไม่แตะปุ่ม +/− หรือปุ่มสลับสถานะที่กดรัวได้)
const WINDOW_MS = 3000
const busy = new Map() // ปุ่ม → จำนวนรายการที่กำลังสร้าง
let last = null
export function noteTap(btn, now = Date.now()) { last = btn ? { btn, at: now } : null }
export function guardCreate(promise, now = Date.now()) {
  const btn = last && now - last.at < WINDOW_MS ? last.btn : null
  if (!btn) return promise
  busy.set(btn, (busy.get(btn) || 0) + 1)
  const done = () => { const n = (busy.get(btn) || 1) - 1; if (n) busy.set(btn, n); else busy.delete(btn) }
  promise.then(done, done)
  return promise
}
export const isBusy = btn => busy.has(btn)
export function initTapGuard(doc = globalThis.document, onBlocked = () => {}) {
  doc?.addEventListener('click', e => {
    const btn = e.target?.closest?.('button.btn')
    if (!btn) return noteTap(null)
    if (isBusy(btn)) { e.preventDefault(); e.stopImmediatePropagation(); onBlocked(); return }
    noteTap(btn)
  }, true)
}
