// (v1.0.3312) บัญชีถูกระงับ หมดอายุ หรือถูกสั่งออกจากเครื่องนี้ → ออกทันที
// เดิมปุ่ม "Logout" ในหน้าความปลอดภัยแค่ลบรายการออกจากตาราง เครื่องนั้นยังใช้งานต่อได้ และการระงับบัญชีมีผลตอนเข้าระบบครั้งถัดไป
const time = v => { const d = typeof v?.toDate === 'function' ? v.toDate() : v ? new Date(v) : null; return d && !isNaN(d) ? d.getTime() : 0 }
/** profile = เอกสาร users ของตัวเอง · คืนเหตุผลที่ต้องออก หรือ '' */
export function accountStop(profile = {}, sessionId = '', now = Date.now()) {
  if (profile.active === false) return 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ'
  const end = time(profile.accessExpiresAt)
  if (end && end < now) return 'สิทธิ์การใช้งานของคุณหมดอายุแล้ว กรุณาติดต่อผู้ดูแลระบบ'
  if (sessionId && (profile.kickedSessions || []).includes(sessionId)) return 'ผู้ดูแลระบบให้เครื่องนี้ออกจากระบบ เข้าระบบใหม่ได้ด้วยรหัสผ่าน'
  return ''
}
/** เก็บรหัสเครื่องที่สั่งออก 50 รายการล่าสุด */
export const withKicked = (user = {}, ids = []) => [...new Set([...ids, ...(user.kickedSessions || [])])].slice(0, 50)

export const DORMANT_DAYS = 60
/** เครื่องที่ยังเข้าอยู่: ไม่ถูกสั่งออก ไม่ได้กดออกเอง · เข้าครั้งล่าสุดของแต่ละเครื่อง (คนเดียวกัน เครื่องเดียวกัน) */
export function liveSessions(sessions = []) {
  const seen = new Map()
  for (const s of [...sessions].filter(s => s && !s.deleted && !s.endedAt).sort((a, b) => time(b.lastActive) - time(a.lastActive))) {
    const k = [s.uid, s.device, s.ip].join('|')
    if (!seen.has(k)) seen.set(k, { ...s, ids: [] })
    seen.get(k).ids.push(s.id)
  }
  return [...seen.values()]
}
/** บัญชีที่เปิดอยู่แต่ไม่ได้เข้าเกิน 60 วัน (ไม่มีประวัติเข้า = ไม่รู้ ไม่นับ) */
export function dormantUsers(users = [], sessions = [], now = Date.now()) {
  const last = new Map()
  for (const s of sessions) if (s?.uid) last.set(s.uid, Math.max(last.get(s.uid) || 0, time(s.lastActive)))
  return users.filter(u => u && !u.deleted && u.active !== false && u.role !== 'pending' && last.get(u.uid || u.id) && now - last.get(u.uid || u.id) > DORMANT_DAYS * 864e5)
    .map(u => ({ ...u, days: Math.floor((now - last.get(u.uid || u.id)) / 864e5) }))
}

/** ผลตรวจจากบัญชีจริง · left/dormant = null แปลว่าอ่านไม่ได้ ไม่แสดงข้อนั้น */
export function securityChecks({ users = [], left = null, dormant = null } = {}, now = Date.now()) {
  const live = users.filter(u => u && !u.deleted && u.active !== false && u.role !== 'pending')
  const name = u => u.displayName || u.name || u.email || '-'
  const list = a => a.slice(0, 5).map(name).join(', ') + (a.length > 5 ? ` และอีก ${a.length - 5} คน` : '')
  const go = '/settings/users-manage', out = []
  const add = (rows, bad, good) => out.push({ bad: rows.length > 0, title: rows.length ? bad(rows.length) : good, detail: rows.length ? list(rows) : '', go })
  if (left) add(left, n => `พ้นสภาพแล้วแต่ยังเข้าระบบได้ ${n} คน`, 'คนที่พ้นสภาพแล้วเข้าระบบไม่ได้')
  add(users.filter(u => u && !u.deleted && u.role === 'pending'), n => `สมัครเข้ามารออนุมัติ ${n} คน`, 'ไม่มีบัญชีรออนุมัติ')
  if (dormant) add(dormant, n => `ไม่ได้เข้าเกิน ${DORMANT_DAYS} วัน แต่บัญชียังเปิด ${n} คน`, `ไม่มีบัญชีที่ทิ้งไว้เกิน ${DORMANT_DAYS} วัน`)
  add(live.filter(u => { const e = time(u.accessExpiresAt); return e && e < now }), n => `สิทธิ์หมดอายุแล้ว ${n} คน`, 'ไม่มีบัญชีที่สิทธิ์หมดอายุ')
  const top = live.filter(u => ['owner', 'admin'].includes(u.role))
  out.push({ bad: false, title: `มีสิทธิ์สูงสุด (เจ้าของ/แอดมิน) ${top.length} คน`, detail: list(top), go })
  return out
}
