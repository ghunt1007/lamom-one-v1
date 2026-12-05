// (v1.0.1006) ส่งแจ้งเตือนในแอปถึง "ฝ่าย" หรือ "คนที่ชื่อ X" — POST /notify
//
// ปัญหาเดิม: หน้าในแอป (เช่น เซลส์แจ้งตรวจยอดโอน, ถอนจองรอคืนเงิน, ผลอนุมัติไฟแนนซ์) สร้างแจ้งเตือนแบบไม่ระบุผู้รับ
// (ไม่มี userId) — กฎความปลอดภัยให้อ่านได้เฉพาะแจ้งเตือนของตัวเองหรือแอดมิน แปลว่าฝ่ายการเงิน/เซลส์ที่ควรได้รับ
// มองไม่เห็นเลย เห็นแต่เจ้าของ/แอดมิน และเซลส์อ่านรายชื่อผู้ใช้เพื่อหา uid เองไม่ได้
// ตอนนี้แอปยังสร้างฉบับไม่ระบุผู้รับไว้เหมือนเดิม (เจ้าของ/แอดมินเห็น) แล้วเรียก worker นี้ให้สร้างสำเนาถึงทุกคน
// ในฝ่ายที่เกี่ยวข้อง (ยกเว้นเจ้าของ/แอดมิน ที่เห็นฉบับรวมอยู่แล้ว และคนที่กดส่งเอง) — ไม่ต้องแก้กฎ Firestore

import { ackHintLine } from './handoffAck.js'

export const NOTIFY_ROLES = ['finance', 'hr', 'manager', 'service', 'sales']
const SKIP_ROLES = ['owner', 'admin']
const MAX_TARGETS = 50

const clip = (s, n) => String(s ?? '').trim().slice(0, n)
export const normName = n => String(n || '').toLowerCase().replace(/^คุณ/, '').replace(/[\s.]/g, '')

// ตรวจและตัดข้อมูลที่ส่งมา — คืน null ถ้าไม่มีหัวข้อหรือไม่ได้ระบุผู้รับเลย
export function cleanNotify(b = {}) {
  const title = clip(b.title, 120)
  const roles = (Array.isArray(b.roles) ? b.roles : []).filter(r => NOTIFY_ROLES.includes(r))
  const names = (Array.isArray(b.names) ? b.names : []).map(n => clip(n, 60)).filter(Boolean).slice(0, 10)
  if (!title || (!roles.length && !names.length)) return null
  const link = typeof b.link === 'string' && b.link.startsWith('/') && !b.link.startsWith('//') ? clip(b.link, 200) : ''
  // exclude = uid ที่แอปส่งถึงโดยตรงไปแล้ว (เช่น เจ้าของคำขอ) — กันได้ 2 ฉบับ
  const exclude = (Array.isArray(b.exclude) ? b.exclude : []).map(u => clip(u, 128)).filter(Boolean).slice(0, 50)
  // (v1.0.1816) apprRef = "collection/id" ของคำขอ → ปุ่ม ✅/❌ ในแจ้งเตือนของทุกคนที่ได้รับ
  const apprRef = typeof b.apprRef === 'string' && /^[a-z_]{3,40}\/[A-Za-z0-9_-]{1,64}$/.test(b.apprRef) ? b.apprRef : ''
  return { title, body: clip(b.body, 1000), link, type: clip(b.type, 20) || 'system', roles, names, exclude, ...(apprRef ? { apprRef } : {}) }
}

// (v1.0.1816) ประเภทแจ้งเตือนที่ส่ง LINE ถึงคนที่ลงทะเบียนไว้ด้วย (งานแจ้งฝ่าย · ประกาศ · คำขอ/ผลอนุมัติ)
export const LINE_NOTIFY_TYPES = ['handoff', 'announce', 'approval', 'hr', 'finance']

// เลือก uid ผู้รับ: ตำแหน่งตรงกับ roles หรือชื่อตรงกับ names (ชื่อในระบบ/ชื่อจริง/ชื่อเล่นในทะเบียนพนักงาน)
// (v1.0.1718) ชื่อทั้งหมดที่ใช้เรียกผู้ใช้คนหนึ่ง (ชื่อในระบบ/ชื่อต้น/ชื่อเล่น/ชื่อจริงในทะเบียนพนักงาน) — ใช้จับคู่กับชื่อที่ลงทะเบียน LINE
export function userNames(u, staff = []) {
  const s = (staff || []).find(x => x && x.uid === u.id && !x.deleted) || {}
  const dn = String(u.displayName || '')
  return [dn, dn.split(/\s+/)[0], s.nickname, s.firstName, `${s.firstName || ''}${s.lastName || ''}`].map(normName).filter(Boolean)
}
// งาน "แจ้งฝ่าย" ส่งถึง LINE ด้วย: ผู้รับที่ลงทะเบียน LINE กับ LAMOM แล้ว (line_sales_targets) และชื่อตรงกัน
export function handoffLineTargets(uids = [], users = [], staff = [], lineTargets = [], names = []) {
  const want = new Set()
  for (const u of users) if (uids.includes(u.id)) userNames(u, staff).forEach(n => want.add(n))
  // (v1.0.1726) ชื่อที่ระบุตรงๆ (ผู้รับผิดชอบฝ่าย/เซลส์) ได้ LINE ด้วย แม้เป็นตำแหน่งแอดมินที่ไม่ได้สำเนาในแอป
  // (v1.0.1836) + ชื่อเล่น/ชื่อจริงจากทะเบียนพนักงาน — ใบลา/OT เก็บชื่อเต็ม แต่ลงทะเบียน LINE ด้วยชื่อเล่น (และกลับกัน)
  for (const n of names || []) {
    const k = normName(n); if (!k) continue
    want.add(k)
    for (const x of staff || []) {
      if (!x || x.deleted) continue
      const al = [x.nickname, x.firstName, `${x.firstName || ''}${x.lastName || ''}`].map(normName).filter(Boolean)
      if (al.includes(k)) al.forEach(a => want.add(a))
    }
  }
  const seen = new Set(), out = []
  for (const t of lineTargets || []) {
    if (!t?.userId || seen.has(t.userId)) continue
    if (want.has(normName(t.name))) { seen.add(t.userId); out.push(t.userId) }
  }
  return out.slice(0, 20)
}
export function handoffLineText(n, appUrl = '') {
  const base = String(appUrl || '').split(',')[0].trim().replace(/\/$/, '')
  // (v1.0.1724) + วิธีรับเรื่องใน LINE ("รับ BK1000")
  return [n.title, n.body, base && n.link ? '👉 ' + base + n.link : '', ackHintLine(n.title)].filter(Boolean).join('\n').slice(0, 1500)
}

export function notifyTargets(users = [], staff = [], { roles = [], names = [], exclude = [] } = {}, senderUid = '') {
  const skip = new Set([senderUid, ...exclude])
  const want = new Set(names.map(normName).filter(Boolean))
  const staffByUid = new Map(staff.filter(s => s.uid && !s.deleted).map(s => [s.uid, s]))
  const namesOf = u => {
    const s = staffByUid.get(u.id) || {}
    const dn = String(u.displayName || '')
    return [dn, dn.split(/\s+/)[0], s.nickname, s.firstName, `${s.firstName || ''}${s.lastName || ''}`].map(normName).filter(Boolean)
  }
  const out = []
  for (const u of users) {
    if (!u?.id || skip.has(u.id) || u.deleted || u.active === false) continue
    if (SKIP_ROLES.includes(u.role) || u.role === 'pending' || u.role === 'viewer') continue
    if (roles.includes(u.role) || (want.size && namesOf(u).some(n => want.has(n)))) out.push(u.id)
    if (out.length >= MAX_TARGETS) break
  }
  return out
}

// คำสั่งเขียน Firestore (commit) — 1 เอกสารต่อผู้รับ ฟิลด์เหมือนที่แอปสร้างเอง + userId
export function notificationWrites(projectId, uids, n, nowIso, newId) {
  return uids.map(uid => ({
    update: {
      name: `projects/${projectId}/databases/(default)/documents/notifications/${newId()}`,
      fields: {
        userId: { stringValue: uid },
        type: { stringValue: n.type },
        title: { stringValue: n.title },
        body: { stringValue: n.body },
        link: { stringValue: n.link },
        read: { booleanValue: false },
        createdAt: { stringValue: nowIso },
        via: { stringValue: 'team-notify' },
        ...(n.apprRef ? { apprRef: { stringValue: n.apprRef } } : {}),
      },
    },
    currentDocument: { exists: false },
  }))
}

// deps: { uid, projectId, getAccessToken, runQuery(token, collection, fields), fetch }
export async function handleNotify(body, deps) {
  const n = cleanNotify(body)
  if (!n) return { status: 400, body: { error: 'ต้องมีหัวข้อและผู้รับ (roles หรือ names)' } }
  const token = await deps.getAccessToken()
  const [users, staff] = await Promise.all([
    deps.runQuery(token, 'users', ['role', 'displayName', 'active', 'deleted']),
    n.names.length ? deps.runQuery(token, 'staff', ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []) : [],
  ])
  const uids = notifyTargets(users, staff, n, deps.uid)
  if (!uids.length) return { status: 200, body: { sent: 0 } }
  const writes = notificationWrites(deps.projectId, uids, n, new Date().toISOString(), () => crypto.randomUUID().replace(/-/g, '').slice(0, 20))
  const res = await deps.fetch(`https://firestore.googleapis.com/v1/projects/${deps.projectId}/databases/(default)/documents:commit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes }),
  })
  if (!res.ok) return { status: 502, body: { error: `เขียนแจ้งเตือนไม่สำเร็จ (${res.status})` } }
  // (v1.0.1718) งานแจ้งฝ่าย → ส่ง LINE ถึงคนที่ลงทะเบียน LINE ไว้ด้วย (พลาดได้ ไม่กระทบแจ้งเตือนในแอป)
  let line = 0
  // hr/finance: เฉพาะคำขอที่ต้องอนุมัติ (apprRef) หรือผลส่งถึงตัวคน (ไม่มี roles) — แจ้งเตือนฝ่ายทั่วไปยังอยู่ในแอปอย่างเดียว
  const wantLine = LINE_NOTIFY_TYPES.includes(n.type) && (!['hr', 'finance'].includes(n.type) || !!n.apprRef || !n.roles.length)
  if (wantLine && deps.pushLine && deps.lineTargets) {
    try {
      // งานแจ้งฝ่ายส่งเสมอ · ประเภทอื่นหยุดส่ง LINE เมื่อโควตาเดือนนี้ใกล้หมด (ในแอปยังได้)
      if (n.type !== 'handoff' && deps.quotaLow && await deps.quotaLow().catch(() => false)) return { status: 200, body: { sent: uids.length, line: 0, quotaLow: true } }
      const to = handoffLineTargets(uids, users, n.names.length ? staff : await deps.runQuery(token, 'staff', ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []), await deps.lineTargets(), n.names.filter(x => { const me = users.find(u => u.id === deps.uid); return !me || !userNames(me, staff).includes(normName(x)) }))
      const text = handoffLineText(n, deps.appUrl)
      // (v1.0.1847) คำขอที่ต้องอนุมัติจากแอป → เจ้าของได้ LINE พร้อมรหัส + ปุ่ม ✅/❌ (เหมือนคำขอที่ยื่นทาง LINE)
      const owner = n.apprRef && deps.ownerTarget ? await deps.ownerTarget().catch(() => '') : ''
      const code = String(n.apprRef || '').split('/')[1]?.replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toLowerCase() || ''
      for (const u of to) { if (owner && u === owner) continue; try { const r = await deps.pushLine(u, text); if (r?.sent) line++ } catch {} }
      if (owner && code) { try { const r = await deps.pushLine(owner, `${text}\n↳ ตอบ: อนุมัติ ${code} / ไม่อนุมัติ ${code}`, { quick: true }); if (r?.sent) line++ } catch {} }
    } catch {}
  }
  return { status: 200, body: { sent: uids.length, line } }
}
