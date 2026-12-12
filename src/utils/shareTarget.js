// (v1.0.2170) แชร์ข้อความจากแอปอื่นเข้า LAMOM One (Android ที่ติดตั้งแอปบนหน้าจอหลักแล้ว)
// เช่น กดค้างข้อความลูกค้าใน LINE/Messenger → แชร์ → LAMOM ONE → เปิดฟอร์มเพิ่มลีดแล้วกรอกชื่อ/เบอร์/รุ่นให้เอง
// manifest.json share_target → GET /share?title=&text=&url=
const KEY = 'lamom_share_in'

export function sharedText(search = '') {
  const p = new URLSearchParams(search)
  const parts = ['title', 'text', 'url'].map(k => String(p.get(k) || '').trim()).filter(Boolean)
  return [...new Set(parts)].join('\n').slice(0, 2000)
}

// เรียกตอนเปิดแอป (ก่อนล็อกอิน) — เก็บข้อความไว้ แล้วเปลี่ยน URL เป็นหน้าแรก (ล็อกอินเสร็จจะยังอยู่)
export function captureShare(loc = globalThis.location, store = globalThis.sessionStorage, hist = globalThis.history) {
  if (!loc || loc.pathname !== '/share') return ''
  const t = sharedText(loc.search)
  try { if (t) store.setItem(KEY, t) } catch { /* เก็บไม่ได้ก็ข้าม */ }
  try { hist.replaceState({}, '', '/') } catch { /* */ }
  return t
}

export function takeShared(store = globalThis.sessionStorage) {
  try { const t = store.getItem(KEY) || ''; store.removeItem(KEY); return t } catch { return '' }
}
