// (v1.0.2225) เปิดลิงก์ในแอป (เช่น LINE 09:00 "โทรไล่ทีละคน" หรือทางลัดไอคอนแอป) ตอนยังไม่ได้เข้าสู่ระบบ
// → จำหน้าที่ตั้งใจจะไปไว้ เข้าสู่ระบบเสร็จพาไปหน้านั้นต่อ (เดิมไปหน้าแรกเสมอ ลิงก์เสียเปล่า)
const KEY = 'lamom_after_login'
export function safeAppPath(p) {
  const s = String(p || '')
  return /^\/(?!\/)[^\s\\]*$/.test(s) && !/^\/login\b/.test(s) && s !== '/' ? s.slice(0, 300) : ''
}
export function rememberAfterLogin(p) {
  const s = safeAppPath(p)
  try { if (s) globalThis.sessionStorage?.setItem(KEY, s) } catch { /* ไม่ได้ก็ไปหน้าแรกตามเดิม */ }
}
export function takeAfterLogin() {
  try { const s = safeAppPath(globalThis.sessionStorage?.getItem(KEY)); globalThis.sessionStorage?.removeItem(KEY); return s } catch { return '' }
}
