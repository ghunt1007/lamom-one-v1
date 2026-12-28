// (v1.0.3239) LINE จำคำถามก่อนหน้า — "ยอดจองเดือนนี้" → "แล้วเดือนก่อนล่ะ" · "มาลีจองรุ่นอะไร" → "เขาเบอร์อะไร"
// · "ค่างวด S07 ดาวน์ 20%" → "ดาวน์ 30% ล่ะ" — ใช้ followUpAsk ตัวเดียวกับ LAMI ในแอป
// เก็บคำถามล่าสุดของแต่ละคนใน line_last_ask/{userId} (เก็บ 10 นาที) · อ่านเฉพาะข้อความสั้นที่หน้าตาเป็นคำถามต่อ
import { followUpAsk, namedIn } from '../src/utils/lamiFollow.js'

export const FOLLOW_TTL_MS = 10 * 60 * 1000
const PERIOD_RE = /วันนี้|เมื่อวาน|พรุ่งนี้|สัปดาห์|อาทิตย์|เดือน|ปีนี้|ปีก่อน|ปีที่แล้ว/
const clean = t => String(t || '').replace(/\s+/g, ' ').trim()

/** ข้อความนี้น่าจะเป็นคำถามต่อ (ถึงจะไปอ่านคำถามก่อนหน้า) */
export function looksFollowUp(text) {
  const s = clean(text)
  if (!s || s.length > 30 || /\n/.test(String(text))) return false
  return /^(?:แล้ว|ส่วน|งั้น)|(?:ล่ะ|หละ|หล่ะ)(?:ครับ|คะ|ค่ะ)?[?？]*$|^(?:เขา|คนนี้|ลูกค้าคนนี้|แก)\s*\S/.test(s)
}

/** คำถามนี้ใช้เป็นฐานของคำถามต่อได้ไหม (ช่วงเวลา / ชื่อลูกค้า / ค่างวด) */
export function worthRemembering(text) {
  const s = clean(text)
  if (!s || s.length > 60 || /\n/.test(String(text))) return false
  return PERIOD_RE.test(s) || /ค่างวด|ผ่อน|ดาวน์|งวด/.test(s) || !!namedIn(s)
}

/** ฟังก์ชันล้วน: คำถามต่อ + คำถามก่อนหน้า (ที่ยังไม่หมดอายุ) → คำถามเต็ม หรือ '' */
export function resolveFollowUp(text, prev, nowMs = Date.now()) {
  if (!prev?.text || !looksFollowUp(text)) return ''
  const at = Date.parse(prev.at || '')
  if (!Number.isFinite(at) || nowMs - at > FOLLOW_TTL_MS || nowMs < at - 60000) return ''
  const out = followUpAsk(text, prev.text)
  return out && clean(out) !== clean(text) ? out : ''
}

const base = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/line_last_ask`

export async function readLastAsk(env, token, userId, fetchImpl = fetch) {
  if (!token || !userId) return null
  try {
    const r = await fetchImpl(`${base(env)}/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${token}` } })
    if (!r?.ok) return null
    const d = await r.json()
    return { text: d.fields?.text?.stringValue || '', at: d.fields?.at?.stringValue || '' }
  } catch { return null }
}

export async function saveLastAsk(env, token, userId, text, nowMs = Date.now(), fetchImpl = fetch) {
  if (!token || !userId || !worthRemembering(text)) return false
  try {
    const r = await fetchImpl(`${base(env)}/${encodeURIComponent(userId)}`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { text: { stringValue: clean(text) }, at: { stringValue: new Date(nowMs).toISOString() } } }),
    })
    return !!r?.ok
  } catch { return false }
}
