// (v1.0.2321) ช่องกรอก/ตัวเลือกที่ไม่มีป้ายชื่อ (โปรแกรมอ่านหน้าจอบอกแค่ "ช่องแก้ไข" ไม่รู้ว่าช่องอะไร)
// ใส่ aria-label ให้อัตโนมัติจากสิ่งที่ผู้ใช้เห็นอยู่แล้ว: placeholder → ป้ายข้อความที่อยู่ติดกันก่อนหน้า → ตัวเลือกแรกของ select
// ไม่แตะช่องที่มีป้ายอยู่แล้ว (aria-label / title / <label for> / อยู่ใน <label>)
export function guessLabel({ placeholder = '', prevText = '', firstOption = '' } = {}) {
  const clean = s => String(s || '').replace(/\s+/g, ' ').replace(/[*:：]+\s*$/, '').trim()
  const p = clean(placeholder)
  if (p) return p.slice(0, 80)
  const t = clean(prevText)
  if (t && t.length <= 60) return t
  const o = clean(firstOption)
  return o ? o.slice(0, 80) : ''
}

function hasLabel(e) {
  return e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title ||
    (e.id && document.querySelector('label[for="' + (window.CSS?.escape ? CSS.escape(e.id) : e.id) + '"]')) || e.closest('label')
}

function scan() {
  document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([data-al]), select:not([data-al]), textarea:not([data-al])').forEach(e => {
    e.setAttribute('data-al', '1')
    if (hasLabel(e)) return
    const prev = e.previousElementSibling
    const prevText = prev && !prev.matches('input,select,textarea,button') ? prev.textContent : ''
    const label = guessLabel({ placeholder: e.getAttribute('placeholder'), prevText, firstOption: e.tagName === 'SELECT' ? e.options?.[0]?.textContent : '' })
    if (label) e.setAttribute('aria-label', label)
  })
}

let started = false
export function initAutoLabels() {
  if (started || typeof MutationObserver === 'undefined') return
  started = true
  let t = null
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(scan, 250) })
    .observe(document.body, { childList: true, subtree: true })
}
