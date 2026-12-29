// Module-level access control — maps sidebar groups/routes to a role's permitted modules
import { listDocs } from './db.js'

export const MODULES = [
  { key: 'sales',      label: 'การขาย',        prefixes: ['/crm'] },
  { key: 'dms',        label: 'โชว์รูม',        prefixes: ['/dms'] },
  { key: 'service',    label: 'บริการ',        prefixes: ['/service'] },
  { key: 'finance',    label: 'การเงิน',        prefixes: ['/finance'] },
  { key: 'insurance',  label: 'ประกัน',        prefixes: ['/insurance'] },
  { key: 'marketing',  label: 'การตลาด',       prefixes: ['/marketing'] },
  { key: 'hr',         label: 'องค์กร',        prefixes: ['/hr', '/training', '/analytics', '/gamification'] },
  { key: 'documents',  label: 'เอกสาร',        prefixes: ['/documents'] },
  { key: 'ai',         label: 'AI & งาน',      prefixes: ['/ai', '/tasks', '/calendar', '/notes'] },
  { key: 'comms',      label: 'สื่อสาร',        prefixes: ['/comms'] },
  { key: 'quality',    label: 'คุณภาพ',        prefixes: ['/quality'] },
  { key: 'b2b',        label: 'B2B & Partner', prefixes: ['/b2b'] },
  { key: 'settings',   label: 'ระบบ',          prefixes: ['/settings', '/integrations', '/migration'] },
]

// (v1.0.3322) หน้าของตัวเองที่ทุกตำแหน่งต้องใช้ (ลา ลงเวลา เบิก ประกาศ บัญชี เรียนรู้) เปิดได้เสมอ
// เดิมอยู่ในกลุ่ม "องค์กร/ระบบ" ตำแหน่งที่ไม่ได้ติ๊กกลุ่มนั้นจึงส่งใบลา ลงเวลา หรือเปลี่ยนรหัสของตัวเองไม่ได้
export const SELF_PATHS = ['/hr/leave', '/hr/attendance', '/hr/shift', '/hr/expense', '/hr/announcements', '/hr/memo', '/hr/mood-survey', '/hr/grievances', '/settings/my-account', '/settings/notifications', '/training', '/gamification', '/finance/loan-calc', '/quality/sop', '/settings/about']
// หน้าที่ใช้ร่วมกันสองฝ่าย: มีกลุ่มใดกลุ่มหนึ่งก็เปิดได้
const SHARED_PATHS = {
  '/finance/application': 'finance|sales', '/finance/refund': 'finance|sales',
  // (v1.0.3323) งานดูแลลูกค้าเก่าที่ 'งานของฉัน' พาเซลส์ไป (โทรนัดเช็กระยะ ต่อประกัน) เดิมกดแล้วเด้งกลับหน้าแรก
  '/service/appointment': 'service|sales', '/service/reminders': 'service|sales',
  '/analytics/delivery-forecast': 'hr|sales',
  '/insurance/renewal': 'insurance|sales', '/insurance/compare': 'insurance|sales', '/insurance/ncb': 'insurance|sales',
}
const under = (path, p) => path === p || path.startsWith(p + '/')

// Paths not covered by any module (dashboard, notifications, login, etc.) are always allowed
export function getModuleForPath(path) {
  if (SELF_PATHS.some(p => under(path, p))) return null
  const m = MODULES.find(m => m.prefixes.some(p => under(path, p))) || null
  return m && SHARED_PATHS[path] ? { ...m, key: SHARED_PATHS[path] } : m
}

// (v1.0.520) extraGrants — สิทธิ์เสริมรายบุคคลนอกเหนือจาก role (เพิ่มเท่านั้น ไม่แทนที่) ค่าที่เป็นไปได้:
// 'finance'/'hr'/'sales'/'service' เท่านั้น (ไม่รวม manager/admin — ดูเหตุผลใน firestore.rules myGrants()) ผูกกับ
// module เดียวกับที่ role นั้นเปิดใช้งานตามปกติ ใช้แพทเทิร์นเดียวกับ firestore.rules myGrants()/isFinance()
export const GRANT_MODULE_MAP = { finance: 'finance', hr: 'hr', sales: 'sales', service: 'service' }

let cache = null
let cachePromise = null
// (v1.0.3326) เจ้าของเลือก 29/12/2569: เซลส์ไม่เห็นต้นทุน/กำไรของรถ เว้นแต่เอาติ๊กออกเองที่ /settings/roles (hideCost: false)
export const costHidden = r => typeof r?.hideCost === 'boolean' ? r.hideCost : r?.id === 'sales'
let hideCost = {}

export async function loadRolePermissions(force = false) {
  if (cache && !force) return cache
  if (cachePromise && !force) return cachePromise
  cachePromise = (async () => {
    try {
      const docs = await listDocs('roles', [], 'id', 'asc', 100)
      cache = {}
      docs.forEach(d => { cache[d.id] = d.modules || [] })
      hideCost = Object.fromEntries(docs.map(d => [d.id, costHidden(d)]))
    } catch (e) { cache = {} }
    return cache
  })()
  return cachePromise
}

export function invalidateRolePermissionsCache() { cache = null; cachePromise = null }

// Synchronous check using whatever is currently cached — call loadRolePermissions() first to warm the cache
export function hasModuleAccess(role, moduleKey, extraGrants) {
  if (!moduleKey) return true // ungated paths (dashboard, etc.)
  if (!role) return true // no role info yet — fail open rather than lock out during load
  if (!cache) return true // permissions not loaded yet — fail open, real check happens after load
  const modules = cache[role]
  if (modules === undefined) return true // role has no configured restriction — default full access
  const keys = moduleKey.split('|')
  if (modules.includes('*') || keys.some(k => modules.includes(k))) return true
  // (v1.0.520) role เดิมไม่ผ่าน — เช็คสิทธิ์เสริมรายบุคคล (extraGrants) เพิ่มอีกชั้น ก่อนตัดสิทธิ์จริง
  if (extraGrants?.some(g => keys.includes(GRANT_MODULE_MAP[g]))) return true
  return false
}

/** (v1.0.3322) ตำแหน่งนี้เห็นต้นทุนรถไหม — เจ้าของติ๊กซ่อนรายตำแหน่งที่ /settings/roles · ยังไม่เคยตั้ง = เซลส์ไม่เห็น ตำแหน่งอื่นเห็น · มีสิทธิ์เสริมการเงิน = เห็น */
export const roleSeesCost = (role, extraGrants) => !(hideCost[role] ?? costHidden({ id: role })) || !!extraGrants?.includes?.('finance')
