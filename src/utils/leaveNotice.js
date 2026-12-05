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
