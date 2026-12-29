import { keepForm } from './formKeep.js'
import { enhanceMics } from './micInput.js'
import { validationToastCount, showToast } from '../core/store.js'
import { unhandledWriteText } from '../core/writeError.js'
// Modal & Dialog utilities

// (v1.0.2354) หัวหน้าต่างที่ขึ้นต้นด้วย ➕ (อีโมจิสีเทาหม่น) → ไอคอน + สีขาวบนกล่องไล่สีธีม ดูชัดและทันสมัย
export function plusTitle(html) {
  return String(html ?? '').replace(/^(\s*)(?:➕\uFE0F?\s*|\+\s+)/, '$1<span class="mt-plus" aria-hidden="true">+</span>')
}

export function openModal({ title, body, footer = '', size = 'md', onClose, onConfirm, confirmText = '✅ บันทึก', cancelText = 'ยกเลิก' } = {}) {
  const id = 'modal-' + Date.now()
  // ถ้ามี onConfirm และไม่ได้ส่ง footer มาเอง → สร้างปุ่มยืนยัน/ยกเลิกให้อัตโนมัติ
  const autoFooter = !footer && typeof onConfirm === 'function'
    ? `<button class="btn btn-secondary" id="${id}-cancel">${cancelText}</button>
       <button class="btn btn-primary" id="${id}-confirm">${confirmText}</button>`
    : footer
  const div = document.createElement('div')
  div.id = id
  div.className = 'modal-overlay'
  div.innerHTML = `
    <div class="modal modal-${size}" role="dialog" aria-modal="true" aria-labelledby="${id}-title" tabindex="-1">
      <div class="modal-header">
        <span class="modal-title" id="${id}-title">${plusTitle(safeInlineHtml(title))}</span>
        <button class="modal-close modal-close-btn" id="${id}-close" aria-label="ปิด">✕</button>
      </div>
      <div class="modal-body">${body}</div>
      ${autoFooter ? `<div class="modal-footer">${autoFooter}</div>` : ''}
    </div>
  `
  div.querySelector(`#${id}-close`).addEventListener('click', () => { div.remove(); onClose?.() })
  div.addEventListener('click', e => { if (e.target === div) { div.remove(); onClose?.() } })
  div.querySelector(`#${id}-cancel`)?.addEventListener('click', () => { div.remove(); onClose?.() })
  div.querySelector(`#${id}-confirm`)?.addEventListener('click', async () => {
    const btn = div.querySelector(`#${id}-confirm`)
    if (btn) { btn.disabled = true; btn.textContent = '⏳ ...' }
    try {
      const warned = validationToastCount()
      const result = await onConfirm?.()
      // กรอกไม่ครบแล้วระบบเตือน (เช่น "❗ กรุณากรอกชื่อ") แต่โค้ดหน้านั้นลืม return false → อย่าปิดหน้าต่าง ข้อมูลที่พิมพ์ไว้จะหายหมด
      if (result !== false && !(result === undefined && validationToastCount() > warned)) div.remove()
    } catch (e) {
      // onConfirm threw — keep modal open so user can retry
      // (v1.0.2758) เดิมเงียบ — บันทึกไม่ผ่านต้องบอก (หน้าต่างยังเปิดอยู่ ข้อมูลที่พิมพ์ไม่หาย)
      console.error('[modal]', e)
      showToast(unhandledWriteText(e) || '⚠️ ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง', 'error')
    } finally {
      if (btn && document.body.contains(btn)) { btn.disabled = false; btn.textContent = confirmText }
    }
  })
  // (v1.0.2323) การเข้าถึง: ย้ายโฟกัสเข้าหน้าต่าง (โปรแกรมอ่านจอ/คีย์บอร์ดเริ่มที่หน้าต่างนี้ — โฟกัสกล่อง ไม่ใช่ช่องกรอก จึงไม่เด้งคีย์บอร์ดมือถือ)
  // ปิดหน้าต่างแล้วโฟกัสกลับไปที่ปุ่มที่กดเปิด ไม่ว่าจะปิดด้วยวิธีไหน (✕ / Esc / คลิกนอก / โค้ดหน้าเรียก remove)
  const opener = document.activeElement
  document.body.appendChild(div)
  enhanceMics(div)
  const kept = size === 'sm' || typeof MutationObserver === 'undefined' ? null : keepForm(div, title)
  try { div.querySelector('.modal')?.focus({ preventScroll: true }) } catch { /* เบราว์เซอร์เก่า */ }
  if (typeof MutationObserver !== 'undefined') {
    const mo = new MutationObserver(() => {
      if (document.body.contains(div)) return
      mo.disconnect()
      kept?.()
      if (opener && opener !== document.body && document.body.contains(opener) && !document.querySelector('.modal-overlay')) { try { opener.focus({ preventScroll: true }) } catch { /* ข้าม */ } }
    })
    mo.observe(document.body, { childList: true })
    // (v1.0.3144) ข้อความเตือนใต้ช่อง (.input-error) ที่อยู่นอกจอ เช่นเลขบัตรผิดในฟอร์มพนักงานยาวๆ
    // เดิมกดบันทึกแล้วเหมือนไม่มีอะไรเกิดขึ้น → เลื่อนไปที่ช่องนั้นและวางเคอร์เซอร์ให้
    // ทำเฉพาะหลังกดปุ่มในหน้าต่าง (ไม่แย่งเคอร์เซอร์ตอนกำลังพิมพ์ช่องอื่น)
    let btnAt = 0
    div.addEventListener('click', e => { if (e.target?.closest?.('button')) btnAt = Date.now() }, true)
    const eo = new MutationObserver(recs => {
      if (Date.now() - btnAt > 2000) return
      for (const r of recs) {
        const t = r.target.nodeType === 3 ? r.target.parentElement : r.target
        const er = t?.closest?.('.input-error')
        if (!er || !er.textContent.trim()) continue
        scrollToFieldError(er)
        break
      }
    })
    eo.observe(div, { childList: true, characterData: true, subtree: true })
  }
  return { id, el: div, close: () => div.remove() }
}

// เลื่อนให้เห็นข้อความเตือนใต้ช่อง ถ้ายังไม่อยู่ในจอ แล้ววางเคอร์เซอร์ที่ช่องของมัน
export function scrollToFieldError(er) {
  try {
    const r = er.getBoundingClientRect()
    const box = er.closest('.modal-body')?.getBoundingClientRect()
    const top = box ? box.top : 0, bottom = box ? box.bottom : (window.innerHeight || 0)
    const inView = r.height > 0 && r.top >= top && r.bottom <= bottom
    const field = er.closest('.input-group')?.querySelector('input:not([type=hidden]),select,textarea')
    if (!inView) er.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
    if (field && globalThis.document?.activeElement !== field) field.focus?.({ preventScroll: true })
  } catch { /* เบราว์เซอร์เก่า */ }
}

// กันข้อความลูกค้า/พนักงานที่มีแท็ก HTML แฝงมากลายเป็นโค้ดในกล่องยืนยัน: อนุญาตเฉพาะ <strong> <b> <em> <br>
// แบบไม่มี attribute ที่เหลือแปลง "<" เป็น &lt; (ไม่แตะ & เพื่อให้ข้อความที่ escape มาแล้วยังแสดงถูก)
export function safeInlineHtml(s) {
  return String(s ?? '').replace(/<(?!\/?(?:strong|b|em|br)\s*\/?>)/gi, '&lt;')
}

export function confirmDialog({ title = 'ยืนยัน', message, confirmText = 'ยืนยัน', cancelText = 'ยกเลิก', danger = false } = {}) {
  return new Promise(resolve => {
    const { el, close } = openModal({
      title: safeInlineHtml(title),
      size: 'sm',
      onClose: () => resolve(false), // (v1.0.2324) ปิดด้วย ✕ / Esc / คลิกนอก = ไม่ยืนยัน (เดิม Promise ค้างไม่มีคำตอบ)
      body: `<p style="color:var(--text-2)">${safeInlineHtml(message)}</p>`,
      footer: `
        <button class="btn btn-secondary" id="modal-cancel">${cancelText}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="modal-confirm">${confirmText}</button>
      `
    })
    el.querySelector('#modal-cancel').addEventListener('click', () => { close(); resolve(false) })
    el.querySelector('#modal-confirm').addEventListener('click', () => { close(); resolve(true) })
  })
}

// (v1.0.1043) กล่องถามค่าเดียว แทน prompt() ของเบราว์เซอร์ (ในแอป Android prompt()/confirm() ไม่ขึ้นเลย)
// คืนข้อความที่พิมพ์ หรือ null เมื่อยกเลิก · กด Enter = ตกลง
export function promptDialog({ title = 'กรอกข้อมูล', label = '', value = '', type = 'text', placeholder = '', confirmText = '✅ ตกลง' } = {}) {
  return new Promise(resolve => {
    let done = false
    const finish = v => { if (!done) { done = true; resolve(v) } }
    const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
    const { el } = openModal({
      title, size: 'sm', confirmText,
      body: `<div class="input-group">${label ? `<label class="input-label">${safeInlineHtml(label)}</label>` : ''}
        <input class="input" id="prompt-dialog-input" type="${type === 'number' ? 'number' : 'text'}" ${type === 'number' ? 'inputmode="decimal" step="any"' : ''} value="${esc(value)}" placeholder="${esc(placeholder)}"></div>`,
      onClose: () => finish(null),
      onConfirm: () => { finish(el.querySelector('#prompt-dialog-input').value) },
    })
    el.style.zIndex = '10050' // อยู่เหนือหน้าจอเต็ม (เช่น Personal AI)
    const inp = el.querySelector('#prompt-dialog-input')
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); el.querySelector('.modal-footer .btn-primary')?.click() } })
    setTimeout(() => { inp.focus(); inp.select?.() }, 50)
  })
}
