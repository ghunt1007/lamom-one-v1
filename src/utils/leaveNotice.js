// (v1.0.1784) 🏖 คำขอลา — แจ้ง HR/ผู้จัดการตอนยื่น และแจ้งผลกลับพนักงานตอนอนุมัติ/ไม่อนุมัติ (ในแอป + LINE ที่ลงทะเบียนไว้)
const dmy = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543}` : '-' } // (v1.0.2935) พ.ศ. เหมือนทั้งแอป
const TYPE = { sick: 'ลาป่วย', personal: 'ลากิจ', annual: 'ลาพักร้อน', maternity: 'ลาคลอด', paternity: 'ลาช่วยภรรยาคลอด', military: 'ลารับราชการทหาร', ordain: 'ลาบวช', unpaid: 'ลาไม่รับค่าจ้าง' }

const HALF = { am: 'ครึ่งเช้า', pm: 'ครึ่งบ่าย' }
export function leaveNotice(l = {}) {
  const span = l.from && l.to && l.from !== l.to ? `${dmy(l.from)}–${dmy(l.to)}` : dmy(l.from)
  const what = `${TYPE[l.type] || 'ลา'} ${span}${l.days ? ` (${l.days} วัน${HALF[l.half] ? ' ' + HALF[l.half] : ''})` : ''}`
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
  let days = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1
  if (days > 30) return null
  const type = LTYPE[m[1] || 'กิจ']
  // (v1.0.3001) ลาครึ่งวัน: "ขอลากิจ พรุ่งนี้ ครึ่งเช้า ไปธนาคาร" · "ขอลาป่วย วันนี้ ครึ่งวันบ่าย"
  let reason = String(m[4] || '').trim(), half = ''
  const hm = from === to && reason.match(/^ครึ่ง\s*(?:วัน)?\s*(เช้า|บ่าย)?\s*/)
  if (hm) { half = hm[1] === 'บ่าย' ? 'pm' : 'am'; days = 0.5; reason = reason.slice(hm[0].length).trim() }
  return { type, from, to, days, ...(half ? { half } : {}), reason: reason.slice(0, 200) || 'แจ้งทาง LINE' }
}

// (v1.0.1823) "ใบลาของฉัน" / "เหลือวันลากี่วัน" — ใบลาปีนี้ของคนนั้น: รออนุมัติ · ใช้ไปกี่วัน/สิทธิ์ (ตามหน้า ลางาน) · ลาที่จะถึง
// (v1.0.3001) ตามกฎหมายแรงงานฉบับที่ 9 พ.ศ. 2568 (สิทธิ์จริงของแต่ละคนส่งเข้ามาทาง opts.totals)
export const LEAVE_MAX = { sick: 30, personal: 3, annual: 6, maternity: 120, paternity: 15, ordain: 15 }
export function isMyLeaveQuestion(t = '') {
  const s = String(t).replace(/\s+/g, '')
  if (s.length > 40) return false
  return /^(?:ใบลา|วันลา|การลา)ของ(?:ฉัน|ผม|หนู|เรา)|(?:ฉัน|ผม|หนู)ลา(?:ไป)?(?:กี่|แล้วกี่)วัน|(?:เหลือ|ยังเหลือ)(?:วัน)?ลา(?:ได้)?(?:อีก)?กี่วัน|วันลา(?:ยัง)?เหลือ|สิทธิ์ลา(?:ของ(?:ฉัน|ผม|หนู))?(?:ยัง)?เหลือ|ใบลา(?:ที่)?(?:ฉัน|ผม|หนู)?ขอ(?:ไป)?.{0,4}อนุมัติ(?:หรือ)?ยัง|^(?:ฉัน|ผม|หนู|เรา)(?:ยัง)?เหลือ(?:วัน)?(?:ลา|พักร้อน|ลาพักร้อน|ลาป่วย|ลากิจ)(?:อีก)?(?:กี่วัน|เท่าไหร่|เท่าไร|ไหม|มั้ย)?$/.test(s) // (v1.0.3109) +"ฉันเหลือวันลาเท่าไหร่"
}
// (v1.0.2446) วันลาที่ตกในปี y — ใบลาคร่อมปี (เช่น 30/12–02/01) แบ่งวันตามปีจริง ไม่ยกทั้งใบไปไว้ปีที่เริ่มลา
// นับเรียงจากวันแรก: วันลาที่ยื่นถูกใช้กับวันปฏิทินต้นใบก่อน ผลรวมทุกปี = จำนวนวันลาที่ยื่นเสมอ
export function leaveDaysInYear(l, y) {
  const from = String(l?.from || '').slice(0, 10), to = String(l?.to || l?.from || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return 0
  const yy = String(y), days = Number(l?.days) || 1
  const end = /^\d{4}-\d{2}-\d{2}$/.test(to) && to >= from ? to : from
  if (from.slice(0, 4) === yy && end.slice(0, 4) === yy) return days
  const a = from > `${yy}-01-01` ? from : `${yy}-01-01`, b = end < `${yy}-12-31` ? end : `${yy}-12-31`
  if (a > b) return 0
  const span = Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1
  const before = Math.max(0, Math.round((Date.parse(a) - Date.parse(from)) / 864e5)) // วันปฏิทินของใบนี้ที่อยู่ก่อนปี y
  return Math.max(0, Math.min(span, days - Math.min(before, days)))
}
export function myLeaveText(rows = [], names = [], today = '', { totals = null } = {}) {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const keys = new Set((names || []).map(k).filter(Boolean))
  if (!keys.size || !today) return ''
  const y = today.slice(0, 4)
  const mine = (rows || []).filter(l => l && !l.deleted && keys.has(k(l.staff)) && leaveDaysInYear(l, y) > 0)
  const pend = mine.filter(l => l.status === 'pending').sort((a, b) => String(a.from).localeCompare(String(b.from)))
  const ok = mine.filter(l => l.status === 'approved')
  const used = {}
  for (const l of ok) used[l.type] = (used[l.type] || 0) + leaveDaysInYear(l, y)
  const span = l => l.from && l.to && l.from !== l.to ? `${dmy(l.from)}–${dmy(l.to)}` : dmy(l.from)
  const out = [`🏖 วันลาของคุณ ปี ${Number(y) + 543}`]
  const tot = t => (totals && Number.isFinite(Number(totals[t])) ? Number(totals[t]) : LEAVE_MAX[t])
  for (const t of ['sick', 'annual', 'personal']) {
    if (t === 'annual' && totals && !tot(t) && totals.annualEligibleOn) { out.push(`• ${TYPE[t]}: ยังไม่ครบ 1 ปี ได้สิทธิ์ตั้งแต่ ${dmy(totals.annualEligibleOn)}${used[t] ? ` (ใช้ไป ${used[t]} วัน)` : ''}`); continue }
    out.push(`• ${TYPE[t]}: ใช้ ${used[t] || 0}/${tot(t)} วัน · เหลือ ${Math.max(0, tot(t) - (used[t] || 0))}${t === 'annual' && totals?.annualCarry ? ` (รวมยกมาจากปีก่อน ${totals.annualCarry} วัน)` : ''}`)
  }
  for (const t of Object.keys(used)) if (!['sick', 'personal', 'annual'].includes(t)) out.push(`• ${TYPE[t] || t}: ใช้ ${used[t]} วัน`)
  if (pend.length) out.push(`⏳ รออนุมัติ ${pend.length}:`, ...pend.slice(0, 5).map(l => `  - ${TYPE[l.type] || 'ลา'} ${span(l)} (${l.days || 1} วัน${HALF[l.half] ? ' ' + HALF[l.half] : ''})`))
  const next = ok.filter(l => String(l.to || l.from) >= today).sort((a, b) => String(a.from).localeCompare(String(b.from)))
  if (next.length) out.push('📅 ลาที่จะถึง:', ...next.slice(0, 3).map(l => `  - ${TYPE[l.type] || 'ลา'} ${span(l)}`))
  const rej = mine.filter(l => l.status === 'rejected').length
  if (rej) out.push(`❌ ไม่อนุมัติ ${rej} ใบ`)
  out.push('(ยื่นลาได้เลย: พิมพ์ "ขอลาป่วย วันนี้ เหตุผล")')
  return out.join('\n')
}

// (v1.0.1824) ขอ OT ทาง LINE: "ขอ OT วันนี้ 2 ชม. เคลียร์งานส่งรถ" · "ขอโอที พรุ่งนี้ 3 ชั่วโมง" · "ขอ OT 1.5 ชม" (ไม่บอกวัน = วันนี้)
export function parseOtRequest(t = '', today = '') {
  const D = '(วันนี้|พรุ่งนี้|เมื่อวาน|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)'
  const m = String(t).trim().match(new RegExp(`^ขอ\\s*(?:OT|โอที)\\s*(?:${D}\\s*)?(\\d+(?:\\.\\d)?)\\s*(?:ชม\\.?|ชั่วโมง|h)\\s*(.*)$`, 'i'))
  if (!m || !today) return null
  let date = today
  if (m[1] === 'เมื่อวาน') { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); date = d.toISOString().slice(0, 10) }
  else if (m[1]) date = lineDate(m[1], today)
  const hours = Number(m[2])
  if (!date || !(hours >= 0.5 && hours <= 8) || Math.round(hours * 2) !== hours * 2) return null
  return { date, hours, reason: String(m[3] || '').trim().slice(0, 200) || 'แจ้งทาง LINE' }
}

// (v1.0.1827) ขอเบิกค่าใช้จ่ายทาง LINE: "ขอเบิกค่าน้ำมัน 500 ไปส่งรถลูกค้า" · "ขอเบิก ค่าอาหาร 350" · "ขอเบิก 200 ค่าจอดรถ"
const CLAIM_WORDS = [[/^(?:น้ำมัน|ค่าน้ำมัน)/, 'fuel'], [/^(?:ค่า)?(?:อาหาร|ข้าว)/, 'meals'], [/^(?:ค่า)?(?:เดินทาง|แท็กซี่|รถ(?:ไฟ|ทัวร์|เมล์)|ทางด่วน|จอดรถ|วิน)/, 'transport'], [/^(?:ค่า)?โทรศัพท์/, 'phone'], [/^(?:ค่า)?ที่พัก/, 'accom'], [/^(?:ค่า)?การตลาด/, 'marketing'], [/^(?:ค่า)?เครื่องเขียน/, 'office']]
export const CLAIM_LABEL = { fuel: 'ค่าน้ำมัน', meals: 'ค่าอาหาร', transport: 'ค่าเดินทาง', phone: 'ค่าโทรศัพท์', accom: 'ค่าที่พัก', marketing: 'ค่าการตลาด', office: 'ค่าเครื่องเขียน', other: 'ค่าใช้จ่ายอื่นๆ' }
export function parseClaimRequest(t = '') {
  // (v1.0.2932) "เบิก 500 ค่าทางด่วน" / "เบิกค่าทางด่วน 500" (ไม่มีคำว่า ขอ) · ถามยอด ("เบิกค่าน้ำมันเดือนนี้เท่าไหร่") ไม่นับ
  const s0 = String(t).trim(), s = !/ไหม|มั้ย|เท่าไ|กี่|ใคร|เดือน|ปีนี้|บ้าง|แล้ว|ไม่|[?？]/.test(s0) && /^เบิก(?:เงิน|ค่าใช้จ่าย)?\s*(?:ค่า\S[^\d]{0,25}\d|\d)/.test(s0) ? s0.replace(/^เบิก(?:เงิน|ค่าใช้จ่าย)?\s*/, 'ขอเบิก ') : s0
  if (!/^ขอเบิก/.test(s) || /^ขอเบิกเงิน(?:ล่วงหน้า|เดือน)/.test(s)) return null
  const rest = s.replace(/^ขอเบิก\s*/, '')
  let m = /^\d/.test(rest) ? null : rest.match(/^(\S[^\d]{0,30}?)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:บาท|฿)?\s*(.*)$/)
  let what = m ? m[1].trim() : '', amt = m ? m[2] : '', desc = m ? m[3] : ''
  if (!m) { m = rest.match(/^([\d,]+(?:\.\d{1,2})?)\s*(?:บาท|฿)?\s*(.+)$/); if (!m) return null; amt = m[1]; what = m[2].trim(); desc = '' }
  const amount = Number(String(amt).replace(/,/g, ''))
  if (!(amount > 0) || amount > 20000) return null
  const cat = (CLAIM_WORDS.find(([re]) => re.test(what)) || [, 'other'])[1]
  const text = [what, desc].map(x => String(x || '').trim()).filter(Boolean).join(' ').slice(0, 200)
  return { cat, amount, desc: text || CLAIM_LABEL[cat] }
}

// (v1.0.1830) ใครลาวันนี้ (อนุมัติแล้ว + รออนุมัติ) — สำหรับการ์ด "วันนี้ทั้งร้าน" ในศูนย์บัญชาการ
export function onLeaveToday(rows = [], today = '') {
  if (!today) return []
  const seen = new Set()
  return (rows || []).filter(l => l && !l.deleted && (l.status === 'approved' || l.status === 'pending') && String(l.from || '') <= today && String(l.to || l.from || '') >= today)
    .sort((a, b) => (a.status === 'pending') - (b.status === 'pending'))
    .filter(l => { const k = String(l.staff || '').trim(); if (!k || seen.has(k)) return false; seen.add(k); return true })
    .map(l => ({ staff: String(l.staff).trim(), label: TYPE[l.type] || 'ลา', pending: l.status === 'pending' }))
}
