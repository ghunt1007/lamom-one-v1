// (v1.0.3007) คำถามเจ้าของ/HR ทาง LINE และ LAMI — ฟังก์ชันล้วน มีเทสใน hrAsk.test.js
//  • "ต้องยื่นภาษีอะไรบ้าง" · "กำหนดยื่นประกันสังคม" · "ภงด1 ยื่นวันไหน" → กำหนดยื่นประจำ 45 วันข้างหน้า
//  • "ใครยังเหลือพักร้อน" · "พักร้อนเหลือใครบ้าง" → พนักงานที่ยังมีวันพักร้อนปีนี้
import { upcomingDeadlines, dmyTh } from './taxDeadlines.js'
import { leaveBalance, staffName } from './leavePolicy.js'
import { ssoRegList } from './ssoReg.js'
import { probationList } from './probation.js'
import { payDueText } from './payDue.js'
import { contractsDue, contractDueText } from './contractDue.js'
import { warningUntil } from './warningLetter.js'
import { loanInstallment, loanWaits } from './payrollAuto.js'
import { EXIT_TYPES } from './severance.js'

const z = t => String(t || '').replace(/\s+/g, '').replace(/(?:ครับ|ค่ะ|คะ|จ้า|นะ)+$/, '')

export function isTaxDueAsk(t = '') {
  const s = z(t)
  if (s.length > 40) return false
  if (/^(?:ขอ|ยื่น)?(?:ภงด|ภ\.ง\.ด\.?|ภพ30|ภ\.พ\.30|สปส|ประกันสังคม)[\d.\-ก/]*(?:ต้อง)?(?:ยื่น|ส่ง|จ่าย)?(?:ภายใน)?(?:วันไหน|วันที่เท่าไหร่|เมื่อไหร่|เมื่อไร|กี่โมง)$/.test(s)) return true
  return /(?:ต้อง)?(?:ยื่น|นำส่ง)(?:ภาษี|ประกันสังคม)(?:อะไร(?:บ้าง)?|เมื่อไหร่|เมื่อไร|วันไหน)|กำหนด(?:การ)?ยื่น(?:ภาษี|ประกันสังคม)?(?:อะไร)?(?:บ้าง)?$|ภาษีที่ต้องยื่น|ใกล้กำหนดยื่น/.test(s)
}

export function taxDueText(today, done = [], { days = 45 } = {}) {
  const list = upcomingDeadlines(today, days, new Set(done || []))
  if (!list.length) return `🧾 ${days} วันข้างหน้าไม่มีกำหนดยื่นที่ยังค้าง`
  return [`🧾 กำหนดยื่น ${days} วันข้างหน้า`, ...list.map(x => `• ${x.title} — ${dmyTh(x.date)}${x.online ? ` (ออนไลน์ถึง ${dmyTh(x.online)})` : ''}${x.daysLeft < 0 ? ' ⚠️ เลยวันยื่นกระดาษ' : x.daysLeft <= 3 ? ` ⏰ อีก ${x.daysLeft} วัน` : ''}`), '(ยื่นแล้วกด ✓ ที่หน้า ปฏิทินยื่นภาษี จะไม่เตือนซ้ำ)'].join('\n')
}

export function isAnnualLeftAsk(t = '') {
  const s = z(t)
  if (s.length > 40) return false
  return /^(?:ใคร|พนักงาน(?:คนไหน|ที่)?|มีใคร)(?:ยัง)?(?:เหลือ|ไม่ได้ใช้|ยังไม่ใช้)(?:วัน)?(?:ลา)?พักร้อน(?:อยู่)?(?:บ้าง|กี่คน|กี่วัน)?$/.test(s)
    || /^(?:วัน)?(?:ลา)?พักร้อน(?:ที่)?(?:ยัง)?เหลือ(?:ของ)?(?:ใคร|ทุกคน|ทั้งร้าน|ทีม)(?:บ้าง)?$/.test(s)
}

export function annualLeftText({ staff = [], leaves = [], policy = {}, today = '' } = {}) {
  const y = +String(today).slice(0, 4)
  const rows = (staff || []).filter(s => s && !s.deleted && s.status !== 'inactive').map(s => {
    const name = staffName(s)
    return { name, b: leaveBalance({ name, leaves, year: y, policy, startDate: s.startDate || '' }).annual }
  }).filter(r => r.name && r.b.total && r.b.left > 0).sort((a, b) => b.b.left - a.b.left)
  if (!rows.length) return `🏖 ปี ${y + 543} ไม่มีใครเหลือวันพักร้อน (หรือยังไม่ครบ 1 ปี)`
  const cm = Number(policy?.annualCarryMax) || 0
  const daysLeft = Math.round((Date.parse(`${y}-12-31`) - Date.parse(String(today).slice(0, 10))) / 864e5)
  return [`🏖 ยังเหลือพักร้อนปี ${y + 543}: ${rows.length} คน · อีก ${Math.max(0, daysLeft)} วันสิ้นปี`,
    ...rows.slice(0, 25).map(r => `• ${r.name} เหลือ ${r.b.left} จาก ${r.b.total} วัน${cm ? ` (ยกไปได้ ${Math.min(cm, r.b.left)})` : ''}`),
    ...(rows.length > 25 ? [`… และอีก ${rows.length - 25} คน`] : []),
    cm ? `ยกไปปีหน้าได้คนละไม่เกิน ${cm} วัน ที่เหลือควรให้ใช้ก่อน 31/12 หรือจ่ายเป็นเงิน` : 'บริษัทยังไม่ได้ตั้งให้ยกวันพักร้อน — ที่เหลือควรให้ใช้ก่อน 31/12 หรือจ่ายเป็นเงิน'].join('\n')
}

// (v1.0.3017) "งาน HR ที่ต้องทำ" · "ใครต้องแจ้งประกันสังคม" · "ใครใกล้ครบทดลองงาน" → แจ้งเข้า/ออกประกันสังคม + ทดลองงานใกล้ 120 วัน
export function isHrDueAsk(t = '') {
  const s = z(t)
  if (s.length > 40) return false
  return /^(?:มี)?งาน(?:ฝ่าย)?(?:HR|hr|บุคคล)(?:ที่)?(?:ต้องทำ|ค้าง)(?:อะไร)?(?:บ้าง)?$/.test(s)
    || /^(?:ใคร|มีใคร)(?:ยัง)?(?:ต้อง|ไม่ได้)?แจ้ง(?:เข้า|ออก)?(?:\/(?:เข้า|ออก))?ประกันสังคม(?:บ้าง)?$/.test(s)
    || /^(?:ใคร|มีใคร)(?:ใกล้)?(?:ครบ|หมด)(?:ทดลองงาน|โปร)(?:บ้าง)?$/.test(s)
    // (v1.0.3096) "สัญญาใครใกล้หมด" · "ใครสัญญาจ้างจะหมดบ้าง"
    || /^(?:สัญญา(?:จ้าง)?(?:ของ)?(?:ใคร|พนักงานคนไหน)|(?:ใคร|มีใคร)สัญญา(?:จ้าง)?)(?:ใกล้|จะ)?(?:หมด|ครบ)(?:อายุ)?(?:แล้ว)?(?:บ้าง)?$/.test(s)
}

// payDue = ผลจาก payrollDue() (ถ้ามี) — ใกล้/เลยวันจ่ายแต่ยังกดจ่ายไม่ครบ
export function hrDueText({ staff = [], offboard = [], today = '', payDue = null, payKnown = true } = {}) {
  const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
  const sso = ssoRegList({ staff, offboard, today })
  const pro = probationList(staff, today, 45)
  const con = contractsDue(staff, today, 30) // (v1.0.3084)
  if (!sso.length && !pro.length && !payDue && !con.length) return `✅ ตอนนี้ไม่มีงานแจ้งประกันสังคม และไม่มีพนักงานทดลองงานใกล้ครบ 120 วัน${payKnown ? ' ไม่มีเงินเดือนค้างกดจ่าย' : '\n💰 การจ่ายเงินเดือนให้ถามการเงินหรือผู้จัดการ'}`
  const out = ['👥 งาน HR ที่ต้องทำ']
  if (payDue) out.push(payDueText(payDue) + (payDue.unpaid.length <= 6 ? `\n• ${payDue.unpaid.join(', ')}` : ''))
  if (sso.length) out.push('🛡 แจ้งประกันสังคม', ...sso.map(x => `• ${x.kind === 'in' ? 'แจ้งเข้า สปส.1-03' : 'แจ้งออก สปส.6-09'} ${x.name} — ${x.daysLeft < 0 ? `เลยกำหนด ${-x.daysLeft} วัน` : `ภายใน ${dmy(x.due)}`}`))
  if (pro.length) out.push('⏳ ทดลองงาน (เลิกจ้างหลังครบ 120 วันต้องจ่ายค่าชดเชย)', ...pro.map(x => `• ${x.name} — ครบ 120 วัน ${dmy(x.day120)}${x.passed120 ? ' (ครบแล้ว ยังไม่บรรจุ)' : x.leftDecide < 0 ? ' (เลยเวลาบอกล่วงหน้าแล้ว)' : ` · ตัดสินใจภายใน ${dmy(x.decideBy)}`}`))
  if (con.length) out.push('📝 สัญญาจ้างใกล้หมด', ...con.map(x => '• ' + contractDueText(x)))
  return out.join('\n')
}

// (v1.0.3092) "ใครมีใบเตือนบ้าง" · "ใบเตือนที่ยังมีผล" — นับเฉพาะหนังสือเตือนที่ยังไม่ครบ 1 ปี (ม.119(4))
export function isWarningAsk(t = '') {
  const s = z(t)
  if (s.length > 40) return false
  return /^(?:ใคร|มีใคร|พนักงานคนไหน)(?:โดน|ได้|มี|ติด)(?:ใบ|หนังสือ)เตือน(?:อยู่)?(?:บ้าง)?$/.test(s)
    || /^(?:ใบ|หนังสือ)เตือน(?:ที่)?(?:ยัง)?(?:มีผล|ไม่หมดอายุ|ค้าง)(?:อยู่)?(?:มี)?(?:ใคร|ของใคร)?(?:บ้าง)?$/.test(s)
}

export function warningsText(records = [], today = '') {
  const live = records.filter(r => r && warningUntil(r) >= today)
  if (!live.length) return '✅ ตอนนี้ไม่มีพนักงานที่มีใบเตือนยังมีผล (หนังสือเตือนมีผล 1 ปีนับจากวันที่ออก)'
  const by = {}
  live.forEach(r => { const k = String(r.staff || '-').trim(); (by[k] = by[k] || []).push(r) })
  const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
  const rows = Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([n, rs]) => `• ${n} — ${rs.length} ฉบับ · ใบล่าสุดมีผลถึง ${dmy(rs.map(warningUntil).sort().pop())}`)
  return ['⚠️ ใบเตือนที่ยังมีผล ' + live.length + ' ฉบับ', ...rows, '💡 ถ้าทำผิดซ้ำเรื่องเดียวกับที่เตือนไว้ภายในเวลานี้ เลิกจ้างได้โดยไม่ต้องจ่ายค่าชดเชย (ม.119(4)) — ปรึกษา HR ก่อนทุกครั้ง'].join('\n')
}

// (v1.0.3096) "ใครลาออกเดือนนี้" · "ปีนี้มีคนลาออกกี่คน" — จากทะเบียนพ้นสภาพ (offboarding_staff · HR/ผู้จัดการ)
export function resignAskSpec(t = '') {
  const s = z(t)
  if (s.length > 40 || !/ลาออก|พ้นสภาพ|ออกจากงาน/.test(s) || /ขอลาออก|ใบลาออก|วิธี|ยังไง|อย่างไร/.test(s)) return null
  if (!/^(?:ใคร|มีใคร|พนักงาน(?:คนไหน|ที่)?|มีพนักงาน|มีคน|คน)?(?:ลาออก|พ้นสภาพ|ออกจากงาน)(?:ไป)?(?:แล้ว)?(?:เดือนนี้|เดือนที่แล้ว|เดือนก่อน|ปีนี้|ปีที่แล้ว)?(?:กี่คน|บ้าง|ใครบ้าง)?(?:บ้าง)?$/.test(s)
    && !/^(?:เดือนนี้|เดือนที่แล้ว|เดือนก่อน|ปีนี้|ปีที่แล้ว)(?:มี)?(?:ใคร|พนักงาน|คน)?(?:ลาออก|พ้นสภาพ)(?:กี่คน|บ้าง|ใครบ้าง)?(?:บ้าง)?$/.test(s)) return null
  return { kind: 'resigned', period: /ปีที่แล้ว/.test(s) ? 'lastyear' : /ปีนี้/.test(s) ? 'year' : /เดือน(?:ที่แล้ว|ก่อน)/.test(s) ? 'lastmonth' : 'month' }
}

export function resignedText(offboard = [], today = '', period = 'month') {
  const y = today.slice(0, 4), ym = today.slice(0, 7)
  const [yy, mm] = ym.split('-').map(Number), pm = mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, '0')}`
  const key = period === 'year' ? y : period === 'lastyear' ? String(+y - 1) : period === 'lastmonth' ? pm : ym
  const label = { year: `ปี ${+y + 543}`, lastyear: `ปี ${+y + 542}`, lastmonth: 'เดือนที่แล้ว', month: 'เดือนนี้' }[period]
  const rows = offboard.filter(o => o && !o.deleted && String(o.lastDay || '').startsWith(key)).sort((a, b) => String(a.lastDay).localeCompare(String(b.lastDay)))
  if (!rows.length) return `✅ ${label} ไม่มีพนักงานพ้นสภาพในทะเบียน (หน้า Offboarding)`
  const dmy = d => `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
  return [`👋 พนักงานพ้นสภาพ${label} ${rows.length} คน`, ...rows.map(o => `• ${o.name || '-'}${o.dept ? ` (${o.dept})` : ''} — วันสุดท้าย ${dmy(String(o.lastDay))}${' · ' + (EXIT_TYPES[o.exitType || 'resign'] || o.exitType)}`)].join('\n')
}

// (v1.0.3096) "ใครค้างเงินกู้" · "ใครเบิกเงินล่วงหน้าบ้าง" — ยอดคงค้างของ staff_loans ที่อนุมัติแล้ว + คำขอรออนุมัติ
export function isLoanAsk(t = '') {
  const s = z(t)
  if (s.length > 40) return false
  return /^(?:ใคร|มีใคร|พนักงาน(?:คนไหน)?)(?:ยัง)?(?:ค้าง|ติด|มี|เบิก|กู้|ผ่อน)(?:หนี้)?(?:เงินกู้|เงินเบิก|เงินล่วงหน้า|เงินยืม|เบิกล่วงหน้า|กู้)?(?:ล่วงหน้า)?(?:อยู่|ค้าง)?(?:บ้าง)?$/.test(s) && /กู้|เบิก|ล่วงหน้า|ยืม/.test(s)
    || /^(?:ยอด)?(?:เงินกู้|เงินเบิก(?:ล่วงหน้า)?|เงินยืม)(?:พนักงาน)?(?:ที่)?(?:ค้าง|คงค้าง|เหลือ)(?:อยู่)?(?:เท่าไหร่|เท่าไร|กี่บาท|ของใคร|บ้าง)?$/.test(s)
}

export function loansText(loans = []) {
  const live = loans.filter(l => l && !l.deleted)
  const fmt = n => Math.round(n).toLocaleString('en-US')
  const open = live.filter(l => l.status === 'approved' && !loanWaits(l)).map(l => {
    const n = Math.max(1, Math.round(Number(l.installments)) || 1), done = Math.max(0, Math.round(Number(l.paidInstallments) || 0))
    let left = 0
    for (let i = done; i < n; i++) left += loanInstallment({ ...l, paidInstallments: i })
    return { l, n, done, left }
  }).filter(x => x.left > 0)
  const pend = live.filter(l => l.status === 'pending')
  const wait = live.filter(loanWaits)
  if (!open.length && !pend.length && !wait.length) return '✅ ไม่มีพนักงานค้างเงินกู้/เงินเบิกล่วงหน้า'
  const out = []
  if (open.length) out.push(`💸 ค้างชำระ ${open.length} รายการ รวม ฿${fmt(open.reduce((a, x) => a + x.left, 0))}`, ...open.sort((a, b) => b.left - a.left).map(x => `• ${x.l.staff || '-'} — เหลือ ฿${fmt(x.left)} (งวด ${x.done}/${x.n} · หักงวดละ ฿${fmt(loanInstallment(x.l))})`))
  if (wait.length) out.push(`💸 อนุมัติแล้วรอโอน ${wait.length} รายการ`, ...wait.map(l => `• ${l.staff || '-'} ฿${fmt(Number(l.amount) || 0)}`))
  if (pend.length) out.push(`⏳ รออนุมัติ ${pend.length} รายการ`, ...pend.map(l => `• ${l.staff || '-'} ขอ ฿${fmt(Number(l.amount) || 0)}`))
  return out.join('\n')
}
