// (v1.0.2928) LINE เซลส์: "นัดส่งมอบวิภา จันทร์นี้ 10 โมง" / "เลื่อนส่งมอบวิภาไป 28/12 บ่าย 2" → { q, date, time }
// ฟังก์ชันล้วน · คำสั่งเดียวกับ LAMI (kind 'deliv') ที่ลงวันส่งมอบในใบจองให้
import { suggestNextDue } from './nextFollowup.js'
import { extractThaiTime } from '../../workers/thaiClock.js'
import { DATE } from './selfRemind.js'
import { thaiHours } from './salesPhrase.js'

const HEAD = /^(?:ช่วย\s*)?(?:นัด|เลื่อน(?:นัด)?|กำหนด|ลง)\s*(?:วัน)?\s*(?:ส่งมอบ|รับรถ|ส่งรถ|ออกรถ)\s*(?:รถ)?\s*(?:ของ|ให้)?\s*(?:คุณ\s*)?/
const NOT_NAME = /^(?:ลูกค้า|ใคร|ทุก|วัน|พรุ่ง|มะรืน|สัปดาห์|อาทิตย์|เดือน|ของ|ที่|มี|กี่|ทั้ง|ทีม|รอ|แล้ว|ไม่|ฉัน|ผม|หนู|เรา|เสาร์|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์)/

export function parseDeliverySet(t = '', today = '') {
  const raw = thaiHours(String(t).trim()).replace(/\s*(?:ครับ|ค่ะ|คะ|จ้า|(?<!มา|ถา|[ชธฒต])นะ)+$/, '')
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
