// (v1.0.2146) แยกหน้าตา มือถือ / คอม อัตโนมัติ
// เจ้าของ: "เปิดในเครื่องคอมให้เป็นหน้าตาแบบนึง เปิดในมือถือก็ให้เป็นอีกแบบนึงซึ่งเหมาะกับมือถือ"
// ตั้ง <html data-device="mobile|desktop"> ตามความกว้างจอ (เกณฑ์เดียวกับ CSS เดิม: ≤768px หรือมือถือแนวนอนสูง ≤500px)
// แล้ว src/styles/mobile.css จัดหน้าตามือถือทั้งระบบ (ตัวใหญ่ ปุ่มกดง่าย หัวหน้ากะทัดรัด) — หมุนจอ/ย่อหน้าต่างก็สลับเอง
import { setState } from './store.js'

export const MOBILE_MAX_W = 768

// ฟังก์ชันล้วน (ทดสอบได้)
export function detectDevice({ width = 1280, height = 800, coarse = false } = {}) {
  if (width <= MOBILE_MAX_W) return 'mobile'
  if (coarse && height <= 500) return 'mobile'
  return 'desktop'
}

export function currentDevice(win = globalThis.window) {
  if (!win) return 'desktop'
  const coarse = !!win.matchMedia?.('(pointer: coarse)')?.matches
  return detectDevice({ width: win.innerWidth, height: win.innerHeight, coarse })
}

export const isMobile = () => globalThis.document?.documentElement?.dataset.device === 'mobile'

// (v1.0.2159) ติดตั้งเป็นแอปบนหน้าจอ — เก็บคำขอติดตั้งของ Chrome ไว้ให้ปุ่ม "📲 ติดตั้งแอป" ใน ☰ เมนูมือถือ
let installEvt = null
export const isStandalone = (win = globalThis.window) => !!(win?.matchMedia?.('(display-mode: standalone)')?.matches || win?.navigator?.standalone)
export const canPromptInstall = () => !!installEvt
export async function promptInstall() {
  if (!installEvt) return 'unavailable'
  const e = installEvt; installEvt = null
  try { e.prompt(); const r = await e.userChoice; return r?.outcome || 'dismissed' } catch { return 'dismissed' }
}
// ฟังก์ชันล้วน: วิธีติดตั้งตามเครื่อง (ไม่มีคำขอจากเบราว์เซอร์)
export function installHowTo(ua = '') {
  if (/iphone|ipad|ipod/i.test(ua)) return ['เปิดลิงก์แอปใน Safari', 'แตะปุ่ม แชร์ (สี่เหลี่ยมมีลูกศรขึ้น) ด้านล่าง', 'เลือก "เพิ่มไปยังหน้าจอโฮม" แล้วกด เพิ่ม']
  if (/android/i.test(ua)) return ['เปิดลิงก์แอปใน Chrome', 'แตะ ⋮ มุมขวาบน', 'เลือก "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"']
  return ['เปิดแอปใน Chrome หรือ Edge', 'กดไอคอนติดตั้ง (จอมีลูกศร) ท้ายช่องที่อยู่เว็บ', 'กด ติดตั้ง']
}

let inited = false
export function initDeviceMode(win = globalThis.window) {
  const root = win?.document?.documentElement
  if (!root) return
  const apply = () => {
    const d = currentDevice(win)
    if (root.dataset.device !== d) {
      root.dataset.device = d
      setState('device', d)
    }
  }
  apply()
  if (inited) return
  inited = true
  let t = 0
  win.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(apply, 120) })
  win.addEventListener('orientationchange', () => setTimeout(apply, 200))
  win.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e })
  win.addEventListener('appinstalled', () => { installEvt = null })
}
