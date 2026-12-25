// (v1.0.2928) LINE เซลส์: "นัดส่งมอบวิภา จันทร์นี้ 10 โมง" / "เลื่อนส่งมอบวิภาไป 28/12 บ่าย 2" → { q, date, time }
// ฟังก์ชันล้วน · คำสั่งเดียวกับ LAMI (kind 'deliv') ที่ลงวันส่งมอบในใบจองให้
import { suggestNextDue } from './nextFollowup.js'
import { extractThaiTime } from '../../workers/thaiClock.js'
import { DATE } from './selfRemind.js'
import { thaiHours } from './salesPhrase.js'

const HEAD = /^(?:ช่วย\s*)?(?:นัด|เลื่อน(?:นัด)?|เปลี่ยน(?:นัด)?|ย้าย(?:นัด)?|แก้|กำหนด|ลง)\s*(?:วัน)?\s*(?:ส่งมอบ|รับรถ|ส่งรถ|ออกรถ)\s*(?:รถ)?\s*(?:ของ|ให้)?\s*(?:คุณ\s*)?/
const NOT_NAME = /^(?:ลูกค้า|ใคร|ทุก|วัน|พรุ่ง|มะรืน|สัปดาห์|อาทิตย์|เดือน|ของ|ที่|มี|กี่|ทั้ง|ทีม|รอ|แล้ว|ไม่|ฉัน|ผม|หนู|เรา|เสาร์|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์)/

// (v1.0.2934) "มานะนัดรับรถ 28/12 บ่ายโมง" (ชื่อขึ้นก่อน) = คำสั่งเดียวกัน · story = ไม่เจอใบจองให้จดเป็นโน้ตแทน
const NAME_HEAD = /^(?:คุณ\s*)?([ก-๙]{2,20}?(?:\s[ก-๙]{2,20}?)?)\s*(?:นัด|กำหนด)?\s*(?:วัน)?(?:รับรถ|ส่งมอบ(?:รถ)?|ออกรถ)\s*(?=วัน|\d|พรุ่ง|มะรืน|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์|อีก)(.+)$/
const NOT_STORY = /(?:จะ|ขอ|อยาก|นัด|เลื่อน|กำหนด|ลง|รอ|ยัง|ไม่|เตรียม|คิว|รถ|วัน|ตาราง|ข้อความ|ยืนยัน|จด|เตือน|พร้อม|ก่อน|หลัง)$|ใคร|ลูกค้า|ลิงก์|ลิงค์|ข้อความ/
export function parseDeliverySet(t = '', today = '') {
  const n = String(t).trim().match(NAME_HEAD)
  if (n && !HEAD.test(String(t).trim()) && !NOT_STORY.test(n[1]) && !NOT_NAME.test(n[1])) { const r = parseDeliverySet(`นัดรับรถ ${n[1]} ${n[2]}`, today); return r && r.q === n[1] ? { ...r, story: true } : null }
  let raw0 = String(t).trim()
  // (v1.0.3152) "ส่งมอบรถมาลีวันที่ 30" (ไม่มีคำว่านัด) = นัดส่งมอบ
  if (/^(?:ส่งมอบ|ส่งรถ)(?:รถ)?\s*(?:ให้|ของ)?\s*(?:คุณ)?[ก-๙]/.test(raw0) && !/แล้ว/.test(raw0)) raw0 = 'นัดส่งมอบ ' + raw0.replace(/^(?:ส่งมอบ|ส่งรถ)(?:รถ)?\s*(?:ให้|ของ)?\s*/, '')
  const raw = thaiHours(raw0).replace(/\s*(?:ครับ|ค่ะ|คะ|จ้า|(?<!มา|ถา|[ชธฒต])นะ)+$/, '')
  if (!HEAD.test(raw) || raw.length > 90 || /[?？]|ใคร|ไหม|มั้ย|กี่|บ้าง|หรือยัง|เมื่อไหร่|วันไหน|แล้ว|ยกเลิก/.test(raw)) return null
  let s = raw.replace(HEAD, '')
  const d = s.match(DATE)
  if (!d) return null
  const date = suggestNextDue(d[0], today)?.dueDate
  if (!date) return null
  s = `${s.slice(0, d.index)} ${s.slice(d.index + d[0].length)}`.replace(/\s+/g, ' ').trim()
  const tm = extractThaiTime(s)
  const q = (tm ? tm.text : s).replace(/\s*(?:ไป|เป็น|มา|วันที่|ตอน|เวลา)+(?:เป็น)?\s*$/, '').trim()
  if (q.length < 2 || q.length > 40 || NOT_NAME.test(q) || !/^(?:[ก-๙A-Za-z.]+(?: [ก-๙A-Za-z.\d]+)?|0\d{8,9}|[A-Za-z]{1,5}-?\d{3,})$/.test(q)) return null
  return { q, date, time: tm?.time || '' }
}
