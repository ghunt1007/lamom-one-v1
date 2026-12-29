// (v1.0.3341) อ่านข้อมูลไม่สำเร็จต้องบอก — เดิมหลายหน้าขึ้น "0 คัน" "฿0" เหมือนไม่มีข้อมูลจริง ทั้งที่เน็ตหลุดหรือระบบตอบไม่ทัน
// db.js เรียก noteReadFail ทุกครั้งที่อ่านพลาด · router เรียก resetReadFails ตอนเปลี่ยนหน้า
import { colLabel } from '../utils/collectionLabels.js'

// งานเบื้องหลังที่ไม่กระทบตัวเลขบนหน้า · อ่านไม่ได้เพราะตำแหน่งไม่มีสิทธิ์ = ปกติ ไม่ต้องเตือน
const QUIET = /^(audit_log|error_log|notifications|gamification_|staff_points|rag_chunks|security_|user_settings|kb_reads)/
const fails = new Set()
let bar = null, timer = 0

export function shouldWarn(col, err) {
  return !QUIET.test(col) && !['permission-denied', 'unauthenticated', 'cancelled'].includes(String(err?.code || '').replace(/^firestore\//, ''))
}
export function readFailText(cols) {
  const names = [...new Set(cols.map(colLabel))]
  return `โหลด${names.slice(0, 3).join(' ')}${names.length > 3 ? ` และอีก ${names.length - 3} อย่าง` : ''}ไม่สำเร็จ ตัวเลขในหน้านี้อาจไม่ครบ`
}

export function noteReadFail(col, err) {
  if (!shouldWarn(col, err)) return
  fails.add(col)
  clearTimeout(timer); timer = setTimeout(show, 400) // รวมหลายรายการเป็นแถบเดียว
}
/** ผลที่มาจากเครื่อง (ติดต่อระบบไม่ได้) ไม่ใช่ข้อมูลล่าสุดจากระบบ */
export function checkSnap(col, snap) { if (snap?.metadata?.fromCache) noteReadFail(col, { code: 'unavailable' }); return snap }

export function resetReadFails() { fails.clear(); clearTimeout(timer); if (bar) bar.hidden = true }

function show() {
  const doc = globalThis.document
  if (!doc?.body || !fails.size) return
  if (!bar) {
    bar = doc.createElement('div'); bar.id = 'read-fail'; bar.setAttribute('role', 'alert')
    bar.innerHTML = '<span></span><button type="button" class="btn btn-sm btn-primary">โหลดใหม่</button><button type="button" class="btn btn-sm btn-ghost" aria-label="ปิด">✕</button>'
    const [retry, close] = bar.querySelectorAll('button')
    retry.addEventListener('click', () => { resetReadFails(); globalThis.dispatchEvent(new PopStateEvent('popstate')) })
    close.addEventListener('click', () => { bar.hidden = true })
    doc.body.appendChild(bar)
  }
  bar.firstChild.textContent = '⚠️ ' + readFailText([...fails])
  bar.hidden = false
}
