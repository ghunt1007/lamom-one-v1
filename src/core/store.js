import { explainToast } from './writeError.js'
import { applyMode } from '../utils/appearance.js'
// Global State Store — Reactive without framework
const listeners = {}

function readJsonLS(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}

const state = {
  user: null,
  company: null,
  role: null,
  permissions: [],
  // (v1.0.353) รองรับหลายภาษา — เมนูหลัก/ส่วนกลาง (Sidebar/Topbar/Login/Dashboard) ผ่าน src/i18n/index.js
  // ส่วนคำศัพท์ที่ใช้ซ้ำในเนื้อหาแต่ละหน้า (ปุ่ม/label/สถานะ) แปลอัตโนมัติผ่าน src/i18n/autoTranslate.js (v1.0.402)
  language: localStorage.getItem('lamom_lang') || 'th',
  sidebarCollapsed: localStorage.getItem('lamom_sidebar') === 'true',
  notifications: [],
  unreadCount: 0,
  lamiMood: 'happy',
  currentRoute: '/',
  loading: false,
  toast: null,
  // รองรับ 1 user ทำงานหลายบริษัท (org_companies docs ที่ user เป็นสมาชิกจริง)
  companies: [],
  // companyId ที่กรองอยู่ตอนนี้ — [] หมายถึง "ทั้งหมด" (ค่าเริ่มต้น ตามที่เจ้าของระบบต้องการให้เห็นข้อมูลทุกบริษัทพร้อมกันก่อน แล้วค่อยกรองทีหลัง)
  activeCompanyFilter: readJsonLS('lamom_company_filter', []),
}

export function getState(key) {
  return key ? state[key] : { ...state }
}

export function setState(key, value) {
  state[key] = value
  emit(key, value)
  emit('*', state)
}

export function on(key, fn) {
  if (!listeners[key]) listeners[key] = []
  listeners[key].push(fn)
  return () => off(key, fn)
}

export function off(key, fn) {
  if (!listeners[key]) return
  listeners[key] = listeners[key].filter(f => f !== fn)
}

function emit(key, value) {
  if (!listeners[key]) return
  listeners[key].forEach(fn => fn(value))
}

// โหมดสว่าง/มืดของธีมเดียว (src/styles/themes.css — v1.0.962)
// (v1.0.887) รองรับ 'auto' = ตามการตั้งค่ามืด/สว่างของเครื่อง (utils/appearance.js)
export function setMode(mode) {
  setState('mode', mode)
  try { localStorage.setItem('lamom_mode', mode) } catch {}
  applyMode(mode)
}

export function setLanguage(lang) {
  setState('language', lang)
  try { localStorage.setItem('lamom_lang', lang) } catch {}
}

export function toggleSidebar() {
  const next = !state.sidebarCollapsed
  setState('sidebarCollapsed', next)
  try { localStorage.setItem('lamom_sidebar', next) } catch {}
}

// (v1.0.924) นับข้อความเตือน "กรอกไม่ครบ/ไม่ถูกต้อง" — หน้าต่างกรอกข้อมูลใช้ดูว่าเพิ่งเตือนไปไหม จะได้ไม่ปิดทิ้งข้อมูลที่พิมพ์ไว้
let validationToasts = 0
export const isValidationMessage = (message, type) => type === 'error' && /^\s*❗|กรุณา|กรอก|เลือก|ไม่ถูกต้อง|ต้องระบุ|ต้องมี|ไม่ครบ/.test(String(message || ''))
export function validationToastCount() { return validationToasts }
// (v1.0.2403) ข้อความ error ภาษาอังกฤษจากระบบ (Firebase/เน็ต/โค้ด) ที่หน้าต่างๆ ต่อท้าย "บันทึกไม่สำเร็จ: ..." → แปลเป็นไทยที่รู้ว่าต้องทำอะไร
const ERR_TH = [
  [/missing or insufficient permissions|permission[-_ ]denied/i, 'ไม่มีสิทธิ์ทำรายการนี้ (ให้แอดมินเพิ่มสิทธิ์)'],
  [/unauthenticated|id ?token|auth\/(user-token-expired|requires-recent-login|invalid-user-token)/i, 'การเข้าสู่ระบบหมดอายุ — ออกจากระบบแล้วเข้าใหม่'],
  [/failed to fetch|networkerror|network[-_ ]request[-_ ]failed|load failed|\bunavailable\b|client is offline|err_internet/i, 'เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง'],
  [/deadline[-_ ]exceeded|timed? ?out/i, 'ใช้เวลานานเกินไป ลองใหม่อีกครั้ง'],
  [/resource[-_ ]exhausted|quota/i, 'ระบบใช้งานเกินโควตาชั่วคราว ลองใหม่ภายหลัง'],
  [/is not a function|cannot read propert|is not defined|undefined|null/i, 'ระบบขัดข้อง ลองใหม่อีกครั้ง (ถ้ายังไม่ได้ แจ้งแอดมิน)'],
]
export function friendlyError(message) {
  const m = String(message ?? '')
  const hit = ERR_TH.find(([re]) => re.test(m))
  if (!hit) return m
  const i = m.search(/[:：]\s/)
  const head = i > 0 && /[ก-๙]/.test(m.slice(0, i)) && !hit[0].test(m.slice(0, i)) ? m.slice(0, i) : ''
  return head ? `${head}: ${hit[1]}` : hit[1]
}
export function showToast(message, type = 'success', duration = 4000, action = null) {
  if (type === 'error') message = explainToast(message)
  if (type === 'error' && /[a-z]{3}/i.test(String(message || ''))) { const f = friendlyError(message); if (f !== message) { console.warn('[toast error]', message); message = f } }
  if (isValidationMessage(message, type)) validationToasts++
  const id = Date.now()
  const toast = { id, message, type, duration, action }
  setState('toast', toast)
  setTimeout(() => {
    if (state.toast?.id === id) setState('toast', null)
  }, duration)
}

export function setUser(user) {
  setState('user', user)
}

export function setCompany(company) {
  setState('company', company)
}

export function setCompanies(list) {
  setState('companies', list || [])
}

export function setActiveCompanyFilter(companyIds) {
  const ids = companyIds || []
  setState('activeCompanyFilter', ids)
  try { localStorage.setItem('lamom_company_filter', JSON.stringify(ids)) } catch {}
}
