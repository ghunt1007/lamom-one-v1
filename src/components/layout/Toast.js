import { on } from '../../core/store.js'
import { escHtml } from '../../utils/escape.js'
import { hintFields } from '../../utils/fieldHint.js'

const ICONS = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' }
// (v1.0.986) ข้อความที่ขึ้นต้นด้วยอีโมจิอยู่แล้ว (เช่น "✅ บันทึกแล้ว", "📋 คัดลอกแล้ว") ใช้อีโมจินั้นเป็นไอคอนแทน
// เดิมขึ้นซ้อนกันเป็น "✅ ✅ บันทึกแล้ว" ทั่วทั้งแอป
const LEAD_EMOJI = /^\s*(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\uFE0F?\u20E3)*)\s*/u
export function toastParts(type, message) {
  const msg = String(message ?? '')
  const m = LEAD_EMOJI.exec(msg)
  return m && m[0].length < msg.length ? { icon: m[1], text: msg.slice(m[0].length) } : { icon: ICONS[type] || 'ℹ️', text: msg }
}

export function ToastContainer(container) {
  const wrap = document.createElement('div')
  wrap.className = 'toast-container'
  container.appendChild(wrap)

  const unsub = on('toast', (toast) => {
    if (!toast) return
    // (v1.0.2759) ข้อความเดิมซ้ำ → แทนที่อันเก่า ไม่ซ้อนกันจนบังจอมือถือ
    for (const old of wrap.children) if (old.__msg === toast.message) { old.remove(); break }
    const el = document.createElement('div')
    el.__msg = toast.message
    el.className = `toast ${toast.type || 'info'} animate-fade`
    const { icon, text } = toastParts(toast.type, toast.message)
    el.innerHTML = `
      <span class="toast-icon">${icon}</span>
      <span class="toast-msg">${escHtml(text)}</span>
      ${toast.action ? `<button class="btn btn-sm btn-secondary toast-act" style="flex:none">${escHtml(toast.action.label)}</button>` : ''}
      <button class="toast-close" aria-label="ปิด">✕</button>
    `
    el.querySelector('.toast-close').addEventListener('click', () => el.remove())
    el.querySelector('.toast-act')?.addEventListener('click', () => { el.remove(); toast.action.run() })
    wrap.appendChild(el)
    if (toast.type === 'error' || toast.type === 'warning') try { hintFields(toast.message) } catch { /* ชี้ช่องไม่ได้ ข้อความยังขึ้นตามปกติ */ }
    setTimeout(() => el.remove(), Math.max(4500, toast.duration || 0))
  })

  return () => unsub()
}
