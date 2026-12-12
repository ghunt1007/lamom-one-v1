// (v1.0.2171) มือถือ: กดปุ่มย้อนกลับ (Android/ปัดกลับ) ตอนมีหน้าต่างเปิดอยู่ = ปิดหน้าต่างนั้น ไม่ออกจากหน้า
// เดิมย้อนกลับแล้วหลุดไปหน้าก่อนหน้าเลย (ตัวกรอง/ตำแหน่งเลื่อนหาย) — ทุกหน้าต่างที่แปะบน body ได้ผลอัตโนมัติ
// เปิดหน้าต่าง → ใส่ประวัติหลอก (URL เดิม) 1 ขั้น · ปิดเอง (✕/บันทึก) → ถอยประวัติหลอกออกเงียบๆ
const SEL = '.modal-overlay, .mm-overlay, #show-cust'
const stack = []   // id ของหน้าต่างที่ใส่ประวัติไว้ (บนสุด = ท้าย)
let skip = 0       // จำนวน popstate ที่เราถอยเอง (ไม่ใช่ผู้ใช้กด)
let seq = 0

const isMobile = () => globalThis.document?.documentElement?.dataset?.device === 'mobile'

export function onAdded(el, { mobile = isMobile(), hist = globalThis.history, loc = globalThis.location } = {}) {
  if (!mobile || !el?.matches?.(SEL)) return false
  if (!el.id) el.id = 'mb-' + (++seq)
  if (stack.includes(el.id)) return false
  try { hist.pushState({ __modal: el.id }, '', loc.href) } catch { return false }
  stack.push(el.id)
  return true
}

export function onRemoved(el, { hist = globalThis.history } = {}) {
  const i = el?.id ? stack.indexOf(el.id) : -1
  if (i < 0) return false
  stack.splice(i, 1)
  if (hist.state?.__modal === el.id) { skip++; try { hist.back() } catch { skip-- } return true }
  return false
}

// เรียกต้น handler popstate ของ router — true = จัดการแล้ว ไม่ต้องวาดหน้าใหม่
export function consumeModalBack(e, doc = globalThis.document) {
  if (e?.isTrusted && skip > 0) { skip--; return true }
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
