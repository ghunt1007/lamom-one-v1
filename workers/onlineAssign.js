// (v1.0.3411) แจกลีดออนไลน์ใหม่ให้ทีมขายออนไลน์อัตโนมัติ (วนคิว) — เปิดที่ system_integrations/inbox_auto.onlineAssign
// ทีม = ชื่อใน master_data.salesStaffChannel ที่ตั้งเป็น 'online' · คิวจำคนล่าสุดที่ system_integrations/online_lead_rr
// ใช้กับลีดใหม่ที่ยังไม่มีผู้ดูแลจาก ฟอร์มรับลีด / webhook / Facebook-IG / LINE (ลีดจากบัญชีของเซลส์หรือ QR นามบัตรมีเจ้าของอยู่แล้ว ไม่แตะ)
import { normName } from '../src/utils/onlineTeam.js'

export const ONLINE_LEAD_SOURCES = ['facebook', 'line', 'tiktok', 'instagram', 'website', 'google', 'email']
const fsBase = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
async function call(fetchImpl, url, init) { try { return await fetchImpl(url, init) } catch { return null } }

/** ชื่อสมาชิกทีมออนไลน์จาก map ชื่อ→ช่องทาง (ไม่ซ้ำ เรียงตามชื่อ) */
export function onlineNames(channelMap = {}) {
  const seen = new Set()
  return Object.entries(channelMap || {}).filter(([n, ch]) => ch === 'online' && String(n).trim())
    .map(([n]) => String(n).trim()).filter(n => { const k = normName(n); if (seen.has(k)) return false; seen.add(k); return true })
    .sort((a, b) => a.localeCompare(b, 'th'))
}

/** คนถัดจากคนล่าสุดในคิว (ไม่เจอคนล่าสุด = คนแรก) */
export function nextInQueue(names = [], last = '') {
  if (!names.length) return ''
  const i = names.findIndex(n => normName(n) === normName(last))
  return names[(i + 1) % names.length]
}

/** ชื่อเล่นใน master data → ชื่อเต็มในรายชื่อพนักงาน (assignedTo ใช้ชื่อเต็ม) + บริษัทของคนนั้น */
export function matchStaff(name, staff = []) {
  const k = normName(name)
  const full = s => `${s.firstName || ''} ${s.lastName || ''}`.trim()
  const s = (staff || []).find(x => x && !x.deleted && x.status !== 'inactive' && (normName(full(x)) === k || (x.nickname && normName(x.nickname) === k)))
  if (!s) return { name, companyId: '' }
  return { name: full(s) || name, companyId: (Array.isArray(s.companyIds) && s.companyIds[0]) || s.companyId || '' }
}

const val = v => v?.stringValue ?? v?.booleanValue ?? (v?.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, val(x)])) : v?.arrayValue ? (v.arrayValue.values || []).map(val) : undefined)
const obj = d => Object.fromEntries(Object.entries(d?.fields || {}).map(([k, v]) => [k, val(v)]))

/** เลือกคนรับลีดถัดไป แล้วจำไว้ในคิว — คืน { name, companyId } หรือ null (ไม่มีทีม/อ่านไม่ได้) */
export async function pickOnlineSeller(env, token, fetchImpl = fetch, now = new Date().toISOString(), { exclude = '' } = {}) {
  const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  const q = await call(fetchImpl, `${fsBase(env)}:runQuery`, { method: 'POST', headers: H, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'master_data' }], limit: 1 } }) })
  if (!q?.ok) return null
  const md = obj((await q.json().catch(() => [])).find?.(r => r.document)?.document)
  const names = onlineNames(md.salesStaffChannel)
  if (!names.length) return null
  const rr = await call(fetchImpl, `${fsBase(env)}/system_integrations/online_lead_rr`, { headers: H })
  const last = rr?.ok ? obj(await rr.json().catch(() => ({}))).lastName || '' : ''
  const sq = await call(fetchImpl, `${fsBase(env)}:runQuery`, { method: 'POST', headers: H, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'staff' }], select: { fields: ['firstName', 'lastName', 'nickname', 'companyId', 'companyIds', 'status', 'deleted'].map(f => ({ fieldPath: f })) }, limit: 1000 } }) })
  const staff = sq?.ok ? (await sq.json().catch(() => [])).filter?.(r => r.document).map(r => obj(r.document)) || [] : []
  // (v1.0.3418) ส่งต่อ: ข้ามคนเดิม (เทียบทั้งชื่อในทีมและชื่อเต็ม) · ทีมมีคนเดียว = ไม่มีใครให้ส่งต่อ
  const same = n => exclude && (normName(n) === normName(exclude) || normName(matchStaff(n, staff).name) === normName(exclude))
  let pick = nextInQueue(names, last)
  if (same(pick)) pick = nextInQueue(names, pick)
  if (same(pick)) return null
  await call(fetchImpl, `${fsBase(env)}/system_integrations/online_lead_rr`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { lastName: { stringValue: pick }, at: { timestampValue: now } } }) })
  return matchStaff(pick, staff)
}
