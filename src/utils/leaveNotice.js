// (v1.0.1784) 🏖 คำขอลา — แจ้ง HR/ผู้จัดการตอนยื่น และแจ้งผลกลับพนักงานตอนอนุมัติ/ไม่อนุมัติ (ในแอป + LINE ที่ลงทะเบียนไว้)
const dmy = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : '-' }
const TYPE = { sick: 'ลาป่วย', personal: 'ลากิจ', annual: 'ลาพักร้อน', maternity: 'ลาคลอด', ordain: 'ลาบวช', unpaid: 'ลาไม่รับค่าจ้าง' }

export function leaveNotice(l = {}) {
  const span = l.from && l.to && l.from !== l.to ? `${dmy(l.from)}–${dmy(l.to)}` : dmy(l.from)
  const what = `${TYPE[l.type] || 'ลา'} ${span}${l.days ? ` (${l.days} วัน)` : ''}`
  const link = '/hr/leave'
  if (l.status === 'approved' || l.status === 'rejected') {
    const ok = l.status === 'approved'
    return { type: 'hr', link, roles: [], uids: l.byUid ? [l.byUid] : [], names: l.staff ? [String(l.staff).trim()] : [],
      title: `${ok ? '✅ อนุมัติ' : '❌ ไม่อนุมัติ'}${what}: ${l.staff || ''}`.trim(),
      body: ok ? `อนุมัติโดย ${l.approvedBy || 'ผู้จัดการ'}` : 'ติดต่อผู้จัดการ/HR ถ้ามีข้อสงสัย' }
  }
  return { type: 'hr', link, roles: ['hr', 'manager'], uids: [], names: [],
    title: `🏖 ขอ${what}: ${l.staff || ''}`.trim(),
    body: String(l.reason || '').slice(0, 200) }
}

// (v1.0.1785) คำขออื่นของพนักงาน (OT / เบิกเงินล่วงหน้า) — รูปแบบเดียวกัน: ยื่น → HR/ผู้จัดการ · ผล → พนักงานคนนั้น
export function requestNotice({ what = '', staff = '', status = 'pending', link = '', detail = '', byUid = '', type = 'hr', roles = ['hr', 'manager'], resultLink = '' } = {}) {
  if (status === 'approved' || status === 'rejected') {
    const ok = status === 'approved'
    return { type, link: resultLink || link, roles: [], uids: byUid ? [byUid] : [], names: staff ? [String(staff).trim()] : [],
      title: `${ok ? '✅ อนุมัติ' : '❌ ไม่อนุมัติ'}${what}: ${staff}`.trim(), body: detail }
  }
  return { type, link, roles, uids: [], names: [], title: `📝 ขอ${what}: ${staff}`.trim(), body: detail }
}

// (v1.0.1792) ใบลารออนุมัติ พร้อมรหัสสั้นให้เจ้าของตอบ "อนุมัติ รหัส" ใน LINE (รหัส = 5 ตัวแรกของ id)
export const leaveCode = id => String(id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 5).toLowerCase()
export function pendingLeaveText(rows = [], { max = 8 } = {}) {
  const p = (rows || []).filter(l => l && !l.deleted && l.status === 'pending').sort((a, b) => String(a.from || '').localeCompare(String(b.from || '')))
  if (!p.length) return ''
  return [`🏖 ใบลารออนุมัติ ${p.length} รายการ`, ...p.slice(0, max).map(l => {
    const span = l.from && l.to && l.from !== l.to ? `${dmy(l.from)}–${dmy(l.to)}` : dmy(l.from)
    const c = leaveCode(l.id)
    return `• ${l.staff || 'พนักงาน'} · ${TYPE[l.type] || 'ลา'} ${span}${l.days ? ` (${l.days} วัน)` : ''}${c ? `\n   ↳ ตอบ: อนุมัติ ${c} / ไม่อนุมัติ ${c}` : ''}`
  }), ...(p.length > max ? [`… อีก ${p.length - max} รายการ`] : [])].join('\n')
}

// (v1.0.1822) พนักงานขอลาทาง LINE: "ขอลาป่วย วันนี้ ไม่สบาย" · "ขอลากิจ พรุ่งนี้ ไปธุระ" · "ขอลาพักร้อน 20/12 ถึง 22/12 เที่ยว"
const LTYPE = { ป่วย: 'sick', กิจ: 'personal', พักร้อน: 'annual', ไม่รับค่าจ้าง: 'unpaid' }
function lineDate(s, today) {
  const t0 = new Date(today + 'T00:00:00Z')
  const plus = n => { const d = new Date(t0); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
  if (s === 'วันนี้') return today
  if (s === 'พรุ่งนี้') return plus(1)
  if (s === 'มะรืน' || s === 'มะรืนนี้') return plus(2)
  const m = String(s).match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/)
  if (!m) return ''
  const dd = +m[1], mm = +m[2]
  if (dd < 1 || dd > 31 || mm < 1 || mm > 12) return ''
  let y = m[3] ? +m[3] : +today.slice(0, 4)
  if (m[3] && y < 100) y += y > 50 ? 2500 : 2000
  if (y > 2400) y -= 543
  let iso = `${y}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
  if (!m[3] && iso < plus(-60)) iso = `${y + 1}${iso.slice(4)}` // ไม่บอกปี + เลยมานาน = ปีหน้า
  return iso
}
export function parseLeaveRequest(t = '', today = '') {
  const D = '(วันนี้|พรุ่งนี้|มะรืน(?:นี้)?|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)'
  const m = String(t).trim().match(new RegExp(`^ขอลา(ป่วย|กิจ|พักร้อน|ไม่รับค่าจ้าง)?\\s*${D}(?:\\s*(?:-|–|ถึง)\\s*${D})?\\s*(.*)$`))
  if (!m || !today) return null
  const from = lineDate(m[2], today), to = m[3] ? lineDate(m[3], today) : from
  if (!from || !to || to < from) return null
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1
  if (days > 30) return null
  const type = LTYPE[m[1] || 'กิจ']
  return { type, from, to, days, reason: String(m[4] || '').trim().slice(0, 200) || 'แจ้งทาง LINE' }
}
