// (v1.0.3310) ฟอร์มที่ร้านสร้างเอง (หน้า /documents/form-builder) → ลูกค้าเปิด public/form.html?id=... กรอกได้จริง
// GET /form/view?id= → หัวข้อและช่อง (ไม่มีข้อมูลลูกค้า) · POST /form/reply → เก็บใน form_responses + เข้ารายชื่อลูกค้าเมื่อฟอร์มตั้งไว้
import { cleanFields, checkAnswers, contactOf, answerText } from '../src/utils/publicForm.js'
import { createLead, formRateOk, readSeller, tell, ON_SITE_MAX } from './leadIntake.js'

const base = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
const from = v => !v ? undefined : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue : v.arrayValue ? (v.arrayValue.values || []).map(from) : v.mapValue ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, from(x)])) : v.timestampValue ?? null
const to = v => v == null ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v } : Array.isArray(v) ? { arrayValue: { values: v.map(to) } } : v instanceof Date ? { timestampValue: v.toISOString() } : typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, to(x)])) } } : { stringValue: String(v) }
const gone = { status: 404, body: { ok: false, error: 'ฟอร์มนี้ปิดรับแล้ว หรือลิงก์ไม่ถูกต้อง' } }

async function readForm(env, token, id, fetchImpl) {
  if (!/^[A-Za-z0-9_-]{6,60}$/.test(id || '')) return null
  let r; try { r = await fetchImpl(`${base(env)}/forms/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } }) } catch { r = null }
  if (!r) return undefined
  if (r.status === 404) return null
  if (!r.ok) return undefined
  const f = from({ mapValue: { fields: (await r.json()).fields || {} } })
  const fields = cleanFields(f.fields)
  return f.deleted || !f.active || !fields.length ? null : { ...f, id, fields }
}
const busy = { status: 503, body: { ok: false, error: 'ระบบยังไม่พร้อม กรุณาลองใหม่อีกครั้ง' } }

export async function handleFormView(url, getToken, env, deps = {}, ip = '') {
  if (!formRateOk('fv:' + ip, deps.now || Date.now(), { max: 200 })) return { status: 429, body: { ok: false, error: 'เปิดถี่เกินไป กรุณารอสักครู่' } }
  const token = await getToken(); if (!token) return busy
  const f = await readForm(env, token, url.searchParams.get('id'), deps.fetch || fetch)
  if (f === undefined) return busy
  return f ? { status: 200, body: { ok: true, name: String(f.name || '').slice(0, 150), desc: String(f.desc || '').slice(0, 500), thanks: String(f.thanks || '').slice(0, 300), lead: !!f.asLead, fields: f.fields } } : gone
}

export async function handleFormReply(request, getToken, env, deps = {}) {
  const fetchImpl = deps.fetch || fetch, now = deps.now || Date.now(), raw = await request.text(), ip = request.headers.get('CF-Connecting-IP') || ''
  if (raw.length > 30000) return { status: 413, body: { ok: false, error: 'คำตอบยาวเกินไป' } }
  let b; try { b = JSON.parse(raw) } catch { b = null }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { status: 400, body: { ok: false, error: 'ส่งข้อมูลไม่ถูกต้อง' } }
  if (String(b.website || '').trim()) return { status: 200, body: { ok: true } } // ช่องล่อบอต
  if (!formRateOk('fr:' + ip, now, { max: ON_SITE_MAX })) return { status: 429, body: { ok: false, error: 'ส่งถี่เกินไป กรุณาลองใหม่ภายหลัง' } }
  const token = await getToken(); if (!token) return busy
  const f = await readForm(env, token, String(b.id || ''), fetchImpl)
  if (f === undefined) return busy
  if (!f) return gone
  const { rows, error, field } = checkAnswers(f.fields, b.answers)
  if (error) return { status: 400, body: { ok: false, error, field: field || '' } }
  const who = contactOf(rows), seller = b.s ? await readSeller(env, token, b.s, fetchImpl).catch(() => null) : null, at = new Date(now)
  let lead = null, made = null
  if (f.asLead && who.name && who.phone) {
    const p = who.name.split(/\s+/), note = rows.filter(r => r.value !== who.name && r.value !== who.phone).map(r => `${r.label}: ${answerText(r)}`).join(' · ').slice(0, 600)
    lead = { first: p[0], last: p.slice(1).join(' '), phone: who.phone, email: who.email, lineId: '', model: '', note: [`ฟอร์ม "${f.name}"`, note].filter(Boolean).join(' · '), source: 'website', account: '', assignedTo: seller?.name || '', companyId: f.companyId || seller?.companyId || '' }
    made = await createLead(env, token, lead, { tags: ['ฟอร์ม ' + String(f.name || '').slice(0, 60)], extra: { pdpaContactAt: at.toISOString(), marketingConsent: 'no', formId: f.id }, fetchImpl })
  }
  const doc = { formId: f.id, formName: f.name || '', answers: rows, name: who.name, phone: who.phone, sellerName: made?.owner || seller?.name || '', customerId: made?.id || '', companyId: f.companyId || '', createdAt: at }
  let w; try { w = await fetchImpl(`${base(env)}/form_responses`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: to(doc).mapValue.fields }) }) } catch { w = null }
  if (made && !made.error) await tell(deps, lead, made)
  return w?.ok || (made && !made.error) ? { status: 200, body: { ok: true } } : { status: 500, body: { ok: false, error: 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' } }
}
