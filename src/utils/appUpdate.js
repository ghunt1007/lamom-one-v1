// (v1.0.2188) อัปเดตแอปเองเมื่อมีเวอร์ชันใหม่ — มือถือที่ติดตั้งแอปไว้ไม่มีปุ่มรีเฟรช และแอปค้างอยู่เบื้องหลังได้หลายวัน
// กลับมาเปิดแอป (หรือทุก 30 นาที) → เช็ก /version.json · ใหม่กว่า + ไม่มีหน้าต่าง/ช่องที่กำลังพิมพ์ → รีโหลดเงียบๆ
// ถ้ากำลังทำอะไรอยู่ ขึ้นแถบ "✨ มีเวอร์ชันใหม่ แตะเพื่ออัปเดต" แทน (ไม่ทำให้ที่พิมพ์ไว้หาย)
import { version as MINE } from '../../package.json'

export function isNewer(remote, mine = MINE) {
  const a = String(remote || '').split('.').map(n => parseInt(n, 10) || 0)
  const b = String(mine || '').split('.').map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0)
  }
  return false
}

export function isBusy(doc = globalThis.document) {
  if (!doc) return true
  if (doc.querySelector('.modal-overlay, .mm-overlay, #show-cust, .lami-panel.open')) return true
  const a = doc.activeElement
  return !!a && !!(a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes(a.type)) || a.isContentEditable)
}

let lastCheck = 0
let bar = null
async function check() {
  if (Date.now() - lastCheck < 60e3) return
  lastCheck = Date.now()
  let v = ''
  try { const r = await fetch('/version.json', { cache: 'no-store' }); if (r.ok) v = (await r.json())?.v || '' } catch { return }
  if (!isNewer(v)) return
  if (!isBusy()) { location.reload(); return }
  if (bar) return
  bar = document.createElement('button')
  bar.type = 'button'
  bar.id = 'app-update-bar'
  bar.textContent = '✨ มีเวอร์ชันใหม่ — แตะเพื่ออัปเดต'
  bar.addEventListener('click', () => location.reload())
  document.body.appendChild(bar)
}

export function initAppUpdate() {
  if (import.meta.env?.DEV) return
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
  setInterval(() => { if (document.visibilityState === 'visible') check() }, 30 * 60e3)
}
