// (v1.0.3313) แชตในทีม: รายชื่อ จำนวนยังไม่อ่าน ถูกใจ และเตือนผู้รับ
const ms = v => { const d = v?.toDate ? v.toDate() : v ? new Date(v) : null; return d && !isNaN(d) ? d.getTime() : 0 }
const ROLE_TH = { owner: 'เจ้าของ', admin: 'แอดมิน', manager: 'ผู้จัดการ', sales: 'ฝ่ายขาย', service: 'ฝ่ายบริการ', finance: 'การเงิน', hr: 'บุคคล', staff: 'พนักงาน' }
export const roleTh = r => ROLE_TH[String(r || '').toLowerCase()] || String(r || '')

/** เพื่อนร่วมงานที่ทักได้: ทะเบียนพนักงานที่ผูกบัญชีแล้ว + รายชื่อผู้ใช้ (ถ้าอ่านได้) ไม่ซ้ำ ไม่รวมตัวเองและคนที่พ้นสภาพ */
export function chatPeople(staff = [], users = [], myUid = '') {
  const out = new Map()
  const off = new Set([...users.filter(u => u.active === false || u.deleted || u.role === 'pending').map(u => u.uid || u.id), ...staff.filter(s => s.uid && s.status === 'inactive').map(s => s.uid)])
  for (const u of users) { const id = u.uid || u.id; if (id) out.set(id, { uid: id, name: u.displayName || u.email || '-', lastActive: u.lastActive }) }
  for (const s of staff) {
    if (!s.uid || s.deleted) continue
    const name = [s.firstName, s.lastName].filter(Boolean).join(' ') || s.name || out.get(s.uid)?.name || '-'
    out.set(s.uid, { ...out.get(s.uid), uid: s.uid, name: s.nickname ? `${s.nickname} (${name})` : name })
  }
  return [...out.values()].filter(p => p.uid !== myUid && !off.has(p.uid)).sort((a, b) => a.name.localeCompare(b.name, 'th'))
}
/** ข้อความของคนอื่นที่มาหลังเปิดอ่านครั้งล่าสุด */
export const unreadOf = (rows = [], channel, seenAt, myUid) => rows.filter(m => m.channel === channel && !m.deleted && m.authorUid !== myUid && m.authorUid && ms(m.createdAt) > ms(seenAt)).length
export const toggleLike = (likes, uid) => (likes || []).includes(uid) ? likes.filter(u => u !== uid) : [...(likes || []), uid]
/** เตือนเมื่อเราไม่ได้ส่งอะไรในห้องนี้มา 10 นาที */
export const shouldPing = (before = [], myUid, now = Date.now()) => !before.some(m => m.authorUid === myUid && now - ms(m.createdAt) < 600000)
