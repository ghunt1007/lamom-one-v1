// (v1.0.2927) เตือนงานส่วนตัวที่ไม่ใช่การโทรหาลูกค้า: "เตือนพรุ่งนี้ 9 โมง ส่งเอกสาร" · "จดไว้ว่าต้องสั่งฟิล์ม" · "เพิ่มงาน สั่งฟิล์ม ศุกร์นี้"
// → งาน (tasks) ของคนพิมพ์ · ขึ้นในหน้างาน ปฏิทิน LINE "งาน" รายงานเช้า และแถบเตือนก่อนถึงเวลา · ฟังก์ชันล้วน ใช้ทั้ง LAMI และ LINE
import { suggestNextDue, callbackDay } from './nextFollowup.js'
import { extractThaiTime } from '../../workers/thaiClock.js'
import { thaiHours } from './salesPhrase.js'
import { dmy } from './format.js'

const START = /^(?:ช่วย\s*)?(?:เตือน(?:ความจำ)?|อย่าลืม|(?:จด|บันทึก)(?:ไว้)?(?:ว่า)?(?=\s*(?:ฉัน|ผม|หนู|พี่)?\s*ต้อง)|(?:เพิ่ม|ลง|สร้าง)งาน(?:ใหม่)?|todo|remind(?:\s*me)?)\s*/i
const FILL = /^(?:(?:ฉัน|ผม|หนู|พี่|เรา|ด้วย|หน่อย|ว่า|ให้|ต้อง|ไว้|ที|ใน|วันที่(?!\s*\d)|ตอน|เวลา|เรื่อง|[:\-–])\s*)+/
export const DATE = /(?:อีก\s*)?\d{1,2}\s*วัน(?!ที่)|(?:วันที่\s*)?\d{1,2}\s*\/\s*\d{1,2}(?:\s*\/\s*\d{2,4})?|(?:วันที่\s*)?\d{1,2}\s*(?:ม\.ค\.?|ก\.พ\.?|มี\.ค\.?|เม\.ย\.?|พ\.ค\.?|มิ\.ย\.?|ก\.ค\.?|ส\.ค\.?|ก\.ย\.?|ต\.ค\.?|พ\.ย\.?|ธ\.ค\.?|(?:มกรา|กุมภา|มีนา|เมษา|พฤษภา|มิถุนา|กรกฎา|สิงหา|กันยา|ตุลา|พฤศจิกา|ธันวา)(?:คม|พันธ์|ยน)?)|วันที่\s*\d{1,2}|วันนี้|เย็นนี้|บ่ายนี้|พรุ่งนี้|มะรืน(?:นี้)?|หลังปีใหม่|(?:ต้น)?เดือนหน้า|(?:สิ้น|ปลาย)เดือน(?:นี้)?|(?:สัปดาห์|อาทิตย์|วีค)หน้า|วัน(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(?:นี้|หน้า|ที่จะถึง)?|(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(?:นี้|หน้า)|(?<=^|\s)(?:จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์)(?=\s|$)/
// โทร/ตาม/ทัก/นัด ลูกค้า = นัดติดตาม (คำสั่งเดิม) ไม่ใช่งานส่วนตัว
const CALL = /^(?:โทร|ตาม|ทัก|นัด|คุยกับ|เลื่อน|ยกเลิก)(?!(?:ช่าง|ศูนย์|ไฟแนนซ์|แบงก์|ธนาคาร|ประกัน|อู่|ร้าน|หัวหน้า|บอส|แม่|พ่อ|แฟน|ประชุม|หา\s*(?:ช่าง|ศูนย์|ไฟแนนซ์|แบงก์|ธนาคาร|ประกัน|อู่|ร้าน|หัวหน้า|บอส|แม่|พ่อ|แฟน)))/
const ASK = /[?？]|ไหม|มั้ย|ใคร|กี่|บ้าง|อะไร|หรือยัง|รึยัง|เท่าไหร่|เมื่อไหร่|ลูกค้าที่|ทุกคน/

/** → { title, date, time } | null */
export function parseSelfRemind(text = '', today = '', now = new Date()) {
  const raw = String(text).trim().replace(/\s*(?:ครับ|ค่ะ|คะ|จ้า|(?<!มา|ถา|[ชธฒต])นะ)+$/, '')
  if (!raw || raw.length > 160 || /\n/.test(raw) || !START.test(raw) || ASK.test(raw)) return null
  let s = thaiHours(raw.replace(START, '')).replace(FILL, '')
  // "อีก 30 นาที" / "อีก 2 ชั่วโมง"
  let date = '', time = ''
  // "เตือนประกันใกล้หมด" ไม่บอกวัน/เวลา = อาจถามรายการ ไม่ใช่ตั้งเตือน
  const clear = !/^(?:ช่วย\s*)?เตือน(?!ความจำ|\s|ฉัน|ผม|หนู|พี่|ว่า|ให้)/.test(raw)
  const soon = s.match(/(?:ใน)?อีก\s*(\d{1,3})\s*(นาที|ชั่วโมง|ชม\.?)/)
  if (soon) {
    const at = new Date(+now + 7 * 36e5 + +soon[1] * (soon[2] === 'นาที' ? 6e4 : 36e5)).toISOString()
    date = at.slice(0, 10); time = at.slice(11, 16); s = s.replace(soon[0], ' ')
  } else {
    const d = s.match(DATE)
    if (d) { date = suggestNextDue(d[0], today)?.dueDate || ''; if (!date) return null; s = `${s.slice(0, d.index)} ${s.slice(d.index + d[0].length)}` }
    const t = extractThaiTime(s.replace(/\s+/g, ' ').trim())
    if (t) { time = t.time; s = t.text }
    if (!date && !time && !clear) return null
    if (!date) date = time ? callbackDay(time, today, now) : today
  }
  const title = s.replace(/\s+/g, ' ').trim().replace(FILL, '').replace(/\s*(?:ตอน|เวลา|ภายใน|ก่อน|วันที่|ใน)$/, '').trim()
  if (title.length < 3 || /^ลูกค้า/.test(title) || CALL.test(title)) return null
  if (/^(?:แล้ว|ยัง|บ้าง|มีใคร|ใครบ้าง|กี่\S*|อะไร(?:บ้าง)?|เท่าไหร่|ไหม|มั้ย)$/.test(title)) return null // (v1.0.3175) "เตือนพรุ่งนี้ยัง" = คำถาม ไม่ใช่เรื่องที่ต้องเตือน
  return { title: title.slice(0, 120), date, time }
}

export const remindTask = (r, who = '') => ({
  title: r.title, desc: '', priority: 'medium', status: 'todo', dueDate: r.date, ...(r.time ? { time: r.time } : {}), assignedTo: who, department: '', originDept: '', createdAt: new Date().toISOString(),
})
export const remindWhen = r => `${dmy(r.date)}${r.time ? ` ${r.time} น.` : ''}`

/** "งานเสร็จ สั่งฟิล์ม" / "เสร็จงาน สั่งฟิล์ม" / "ปิดงาน สั่งฟิล์ม" → คำค้นชื่องาน */
export function parseTaskDone(text = '') {
  const m = String(text).trim().match(/^(?:งานเสร็จ|เสร็จงาน|ปิดงาน|ทำงานเสร็จ)(?:แล้ว)?\s*[:\-]?\s*(\S.{1,80})$/)
  return m && !ASK.test(m[1]) ? m[1].replace(/\s*(?:แล้ว|ครับ|ค่ะ|คะ)+$/, '').trim() : ''
}
const key = s => String(s || '').toLowerCase().replace(/[\s📌]/g, '')
/** งานที่ยังไม่เสร็จของคนนี้ที่ชื่อตรงคำค้น */
export const openTasksLike = (tasks = [], q = '', name = '') => (tasks || []).filter(t => t && !t.deleted && !['done', 'cancelled'].includes(t.status)
  && key(t.assignedTo) === key(name) && key(q) && key(t.title).includes(key(q)))
