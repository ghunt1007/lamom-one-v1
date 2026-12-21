// (v1.0.2171) มือถือ: กดปุ่มย้อนกลับ (Android/ปัดกลับ) ตอนมีหน้าต่างเปิดอยู่ = ปิดหน้าต่างนั้น ไม่ออกจากหน้า
// เดิมย้อนกลับแล้วหลุดไปหน้าก่อนหน้าเลย (ตัวกรอง/ตำแหน่งเลื่อนหาย) — ทุกหน้าต่างที่แปะบน body ได้ผลอัตโนมัติ
// เปิดหน้าต่าง → ใส่ประวัติหลอก (URL เดิม) 1 ขั้น · ปิดเอง (✕/บันทึก) → ถอยประวัติหลอกออกเงียบๆ
const SEL = '.modal-overlay, .mm-overlay, #show-cust'
// เก็บสถานะบน globalThis — กันกรณีโมดูลถูกโหลดซ้ำ 2 ชุด (import ตรงจาก router + import แบบ dynamic จาก main)
const S = globalThis.__lamomModalBack || (globalThis.__lamomModalBack = { stack: [], skip: 0, seq: 0, wait: [] })
if (!S.after) S.after = []
const stack = S.stack   // id ของหน้าต่างที่ใส่ประวัติไว้ (บนสุด = ท้าย)

const isMobile = () => globalThis.document?.documentElement?.dataset?.device === 'mobile'

export function onAdded(el, { mobile = isMobile(), hist = globalThis.history, loc = globalThis.location } = {}) {
  if (!mobile || !el?.matches?.(SEL)) return false
  if (!el.id) el.id = 'mb-' + (++S.seq)
  if (stack.includes(el.id) || S.wait.includes(el.id)) return false
  // ปิดหน้าต่างหนึ่งแล้วเปิดอีกหน้าต่างทันที (เช่น รายละเอียด → บันทึกผล) — รอให้ถอยประวัติของอันเก่าเสร็จก่อน ค่อยใส่ของอันใหม่
  if (S.skip > 0) { S.wait.push(el.id); return true }
  try { hist.pushState({ __modal: el.id }, '', loc.href) } catch { return false }
  stack.push(el.id)
  return true
}

function flushWait(hist = globalThis.history, loc = globalThis.location, doc = globalThis.document) {
  const ids = S.wait.splice(0)
  for (const id of ids) {
    if (!doc?.getElementById?.(id)) continue
    try { hist.pushState({ __modal: id }, '', loc.href); stack.push(id) } catch { /* */ }
  }
}

export function onRemoved(el, { hist = globalThis.history } = {}) {
  const w = el?.id ? S.wait.indexOf(el.id) : -1
  if (w >= 0) { S.wait.splice(w, 1); return false }
  const i = el?.id ? stack.indexOf(el.id) : -1
  if (i < 0) return false
  stack.splice(i, 1)
  if (hist.state?.__modal === el.id) { S.skip++; try { hist.back() } catch { S.skip-- } return true }
  return false
}

// เรียกต้น handler popstate ของ router — true = จัดการแล้ว ไม่ต้องวาดหน้าใหม่
export function consumeModalBack(e, doc = globalThis.document) {
  if (e?.isTrusted && S.skip > 0) { S.skip--; if (!S.skip) { flushWait(undefined, undefined, doc); runAfter() } return true }
  if (!e?.isTrusted) return false
  while (stack.length) {
    const id = stack.pop()
    const el = doc.getElementById(id)
    if (el) { el.remove(); return true }
  }
  return false
}

export function initModalBack(doc = globalThis.document) {
  if (!doc?.body || typeof MutationObserver === 'undefined') return
  new MutationObserver(muts => {
    for (const m of muts) {
      m.addedNodes.forEach(n => { if (n.nodeType === 1) onAdded(n) })
      m.removedNodes.forEach(n => { if (n.nodeType === 1) onRemoved(n) })
    }
  }).observe(doc.body, { childList: true })
}

export const _stack = stack

// (v1.0.2695) ปิดหน้าต่างแล้วไปหน้าอื่นทันที (มือถือ) — การถอยประวัติหลอกของหน้าต่างมาถึงทีหลัง แล้วดึงกลับหน้าเดิม
// → รอให้ถอยเสร็จก่อน ค่อยไปหน้าใหม่ (กันค้าง: ไม่เกิน 400ms)
function runAfter() { const fns = S.after.splice(0); for (const f of fns) { try { f() } catch { /* */ } } }
export function modalBackPending() { return S.skip > 0 }
export function afterModalBack(fn, ms = 400) {
  let done = false
  const go = () => { if (done) return; done = true; fn() }
  S.after.push(go)
  setTimeout(() => { const i = S.after.indexOf(go); if (i >= 0) S.after.splice(i, 1); go() }, ms)
}
