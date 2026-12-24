// (v1.0.3007) คำถามเจ้าของ/HR ทาง LINE และ LAMI — ฟังก์ชันล้วน มีเทสใน hrAsk.test.js
//  • "ต้องยื่นภาษีอะไรบ้าง" · "กำหนดยื่นประกันสังคม" · "ภงด1 ยื่นวันไหน" → กำหนดยื่นประจำ 45 วันข้างหน้า
//  • "ใครยังเหลือพักร้อน" · "พักร้อนเหลือใครบ้าง" → พนักงานที่ยังมีวันพักร้อนปีนี้
import { upcomingDeadlines, dmyTh } from './taxDeadlines.js'
import { leaveBalance, staffName } from './leavePolicy.js'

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
