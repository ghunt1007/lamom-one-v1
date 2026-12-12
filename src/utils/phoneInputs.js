// (v1.0.2151) ช่องเบอร์โทรเปิดแป้นตัวเลขบนมือถือ — 28 ช่องในแอป (ฟอร์มใบเสนอ จองรถ ไฟแนนซ์ ฯลฯ) เป็น input ธรรมดา
// มือถือเลยเปิดแป้น ก-ฮ ต้องสลับไปแป้นตัวเลขเองทุกครั้ง → ดูช่องที่หน้าตาเป็นเบอร์โทร แล้วใส่ inputmode="tel" ให้อัตโนมัติ
// ไม่เปลี่ยน type (ค่ายังเป็นข้อความ ใส่ขีด/เว้นวรรคได้เหมือนเดิม) · ช่องที่รับ "เบอร์ หรือ LINE ID" ไม่แตะ
const PHONE_PH = /^\s*(0[0-9xX]{1,2}[-xX ]|08|09|06|02)/
const PHONE_ID = /(^|[-_])(phone|tel|mobile)([-_]|$)|phone$|Phone$|tel$/

export function looksLikePhoneInput({ type = '', id = '', name = '', placeholder = '', inputmode = '' } = {}) {
  if (inputmode) return false
  if (type && !['text', 'search', ''].includes(type)) return false
  if (/line|อีเมล|email|@|:/i.test(placeholder)) return false
  return PHONE_PH.test(placeholder) || PHONE_ID.test(id) || PHONE_ID.test(name)
}

function fix(root) {
  root.querySelectorAll?.('input:not([inputmode]):not([data-ph-done])').forEach(el => {
    el.dataset.phDone = '1'
    if (looksLikePhoneInput({ type: el.getAttribute('type') || '', id: el.id, name: el.name, placeholder: el.getAttribute('placeholder') || '' })) {
      el.setAttribute('inputmode', 'tel')
      if (!el.getAttribute('autocomplete')) el.setAttribute('autocomplete', 'off')
    }
  })
}

let obs = null
export function initPhoneInputs() {
  if (obs || !globalThis.document?.body) return
  fix(document.body)
  let pending = false
  obs = new MutationObserver(() => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; fix(document.body) }) })
  obs.observe(document.body, { childList: true, subtree: true })
}
