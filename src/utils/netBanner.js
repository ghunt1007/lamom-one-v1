import { onSlowWrites, slowWrites } from '../core/writeError.js'
// (v1.0.2165) แถบ "ไม่มีสัญญาณ" — เซลส์ใช้มือถือนอกโชว์รูม/ในลานจอด สัญญาณหลุดบ่อย
// ตอนออฟไลน์ ข้อมูลที่กดบันทึกจะค้างรอส่ง (ปุ่มหมุนค้าง) — บอกให้รู้ว่าเป็นเพราะสัญญาณ ไม่ใช่แอปค้าง
// และบอกเมื่อกลับมาออนไลน์ (ระบบส่งที่ค้างไว้ให้เองถ้ายังไม่ปิดแอป)
export function netBannerText(online, wasOffline, slow = 0) {
  if (online && slow) return `📶 สัญญาณอ่อน กำลังส่งข้อมูลอยู่ ${slow} รายการ — อย่าเพิ่งปิดแอป`
  if (!online) return '📵 ไม่มีสัญญาณอินเทอร์เน็ต — ที่กดบันทึกจะส่งให้เองเมื่อสัญญาณกลับมา (อย่าเพิ่งปิดแอป)'
  return wasOffline ? '✅ กลับมาออนไลน์แล้ว' : ''
}

export function initNetBanner(doc = globalThis.document, win = globalThis.window) {
  if (!doc || !win) return
  let bar = null, wasOffline = false, wasSlow = false, timer = 0
  const show = (text, ok) => {
    if (!bar) {
      bar = doc.createElement('div')
      bar.id = 'net-banner'
      bar.setAttribute('role', 'status')
      doc.body.appendChild(bar)
    }
    bar.textContent = text
    bar.className = ok ? 'ok' : ''
    bar.hidden = !text
  }
  const update = () => {
    const online = win.navigator.onLine !== false, slow = slowWrites()
    clearTimeout(timer)
    const sent = online && !slow && wasSlow && !wasOffline
    show(sent ? '✅ ส่งข้อมูลครบแล้ว' : netBannerText(online, wasOffline, slow), online && !slow)
    if (online && !slow && (wasOffline || wasSlow)) timer = setTimeout(() => show('', true), 2500)
    wasOffline = !online; wasSlow = slow > 0
  }
  onSlowWrites(update)
  // (v1.0.2757) ยังส่งไม่เสร็จแล้วจะปิดหน้า → เบราว์เซอร์ถามก่อน (ปิดเลย = ข้อมูลที่ค้างหาย)
  win.addEventListener('beforeunload', e => { if (slowWrites()) { e.preventDefault(); e.returnValue = '' } })
  win.addEventListener('online', update)
  win.addEventListener('offline', update)
  if (win.navigator.onLine === false) update()
}
