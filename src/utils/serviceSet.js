// (v1.0.2934) เซลส์พิมพ์ "นัดเข้าศูนย์มานะ พรุ่งนี้ 10 โมง แอร์ไม่เย็น" / "มานะจะเอารถเข้าเช็คระยะ 28/12" → ลงนัดในหน้านัดหมายศูนย์บริการ
// ฟังก์ชันล้วน ใช้ทั้ง LINE (type 'svcset') และ LAMI (kind 'svcset')
import { suggestNextDue } from './nextFollowup.js'
import { extractThaiTime } from '../../workers/thaiClock.js'
import { DATE } from './selfRemind.js'
import { thaiHours } from './salesPhrase.js'
import { dmy } from './format.js'

const JOB = '(?:เข้า\\s*ศูนย์(?:บริการ)?|เช็[คก]\\s*ระยะ|เซอร์วิส|ซ่อม(?:รถ)?)'
const BY_VERB = new RegExp(`^(?:ช่วย\\s*)?(?:นัด|จอง(?:คิว)?|ลง(?:นัด|คิว)?|เลื่อน(?:นัด)?)\\s*(?:รถ)?\\s*(?:เข้า|ไป)?\\s*(${JOB}(?:\\s*${JOB})?)\\s*(?:รถ)?(?:ของ|ให้)?\\s*(?:คุณ\\s*)?(.*)$`)
const BY_NAME = new RegExp(`^(?:คุณ\\s*)?([ก-๙]{2,20}?(?:\\s[ก-๙]{2,20}?)?)\\s*(?:จะ|ขอ|อยาก)?\\s*(?:นัด|จอง(?:คิว)?)?\\s*(?:นำ|เอา)?\\s*(?:รถ)?\\s*(?:มา|ไป|เข้า)?\\s*(${JOB}(?:\\s*${JOB})?)\\s*(.*)$`)
const NOT_NAME = /^(?:ลูกค้า|ใคร|ทุก|วัน|พรุ่ง|มะรืน|สัปดาห์|อาทิตย์|เดือน|ของ|ที่|มี|กี่|ทั้ง|ทีม|งาน|รถ|คิว|ช่าง|นัด|จอง|เลื่อน|ยกเลิก|ฉัน|ผม|หนู|เรา|เตือน|อย่า|จด|ลง|ช่วย|เสาร์|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|ค่า|ราคา)/
const NAME = /^(?:[ก-๙]{2,20}(?:\s[ก-๙]{2,20})?|0\d{8,9})$/

export function parseServiceSet(t = '', today = '') {
  const raw = thaiHours(String(t).trim()).replace(/\s*(?:ครับ|ค่ะ|คะ|จ้า|(?<!มา|ถา|[ชธฒต])นะ)+$/, '')
  if (!today || raw.length > 140 || /[?？\n]|ใคร|ไหม|มั้ย|กี่|บ้าง|หรือยัง|เมื่อไหร่|วันไหน|เท่าไ|แล้ว|ยกเลิก|ไม่มา|มีอะไร/.test(raw)) return null
  const v = raw.match(BY_VERB), n = v ? null : raw.match(BY_NAME)
  if (!v && !n) return null
  let job = v ? v[1] : n[2], rest = v ? v[2] : n[3], q = n ? n[1].trim() : ''
  const d = rest.match(DATE)
  if (!d) return null
  const date = suggestNextDue(d[0], today)?.dueDate
  if (!date) return null
  let before = rest.slice(0, d.index), after = rest.slice(d.index + d[0].length)
  const tm = extractThaiTime(after) || null
  if (tm) after = tm.text
  if (v) { // ชื่ออยู่หน้าวัน ("นัดเข้าศูนย์มานะ พรุ่งนี้") · คำที่เหลือ = อาการ
    const w = before.trim().replace(/\s*(?:วันที่|วัน|เป็น|ไป|มา|ตอน)+$/, '').trim().split(/\s+/)
    q = NAME.test(w.slice(0, 2).join(' ')) && w.length === 2 ? w.join(' ') : w[0] || ''
    before = w.slice(q.split(' ').length).join(' ')
  }
  q = q.replace(/^คุณ\s*/, '')
  if (!NAME.test(q) || NOT_NAME.test(q)) return null
  const note = `${before} ${after}`.replace(/^\s*(?:วันที่|เวลา|ตอน|น\.)\s*|\s+/g, ' ').replace(/^(?:เรื่อง|เพราะ|อาการ)\s*/, '').trim().slice(0, 200)
  return { q, date, time: tm?.time || '', type: typeOf(`${job} ${note}`), note }
}

const typeOf = s => /ติดตั้ง|ติดฟิล์ม|ฟิล์ม|กล้อง|เคลือบ/.test(s) ? 'ติดตั้งอุปกรณ์' : /20[,.]?000|2\s*หมื่น/.test(s) ? 'เช็กระยะ 20,000 km' : /เช็[คก]\s*ระยะ|10[,.]?000/.test(s) ? 'เช็กระยะ 10,000 km'
  : /ซ่อม|เสีย|ไม่เย็น|เสียง|พัง|ไฟเตือน|รั่ว|ปัญหา|สั่น|ไม่ติด|ไม่ได้/.test(s) ? 'แก้ไขปัญหา / ซ่อม' : 'ตรวจสภาพรถ'

const p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
const nm = v => String(v || '').replace(/^(?:คุณ|นางสาว|นาง|นาย|น\.ส\.)\s*/, '').replace(/\s+/g, '')
const full = c => [c?.firstName, c?.lastName].filter(Boolean).join(' ').trim()

/** แถวนัดของลูกค้าคนนี้ · มีนัดที่ยังไม่ถึงอยู่แล้ว = เลื่อนนัดเดิม ({ id, patch }) ไม่สร้างซ้ำ */
export function serviceSetPlan(cmd, c, { bookings = [], appts = [], today = '' } = {}) {
  const tel = p9(c.phone), mine = (phone, name, id) => (id && id === c.id) || (tel.length === 9 && p9(phone) === tel) || (!(tel.length === 9 && p9(phone).length === 9) && !!c.lastName && nm(name) === nm(full(c)))
  const old = (appts || []).filter(a => a && !a.deleted && a.status === 'scheduled' && String(a.date || '').slice(0, 10) >= today && mine(a.phone, a.custName, a.customerId))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0]
  if (old) return { id: old.id, from: String(old.date).slice(0, 10), patch: { date: cmd.date, time: cmd.time || old.time || '09:00', ...(cmd.note ? { note: [old.note, cmd.note].filter(Boolean).join(' · ').slice(0, 300) } : {}) } }
  const cars = (bookings || []).filter(b => b && !b.deleted && !['ถอนจอง', 'ยกเลิก'].includes(b.status) && mine(b.phone, b.custName, b.customerId))
  const b = cars.filter(x => x.status === 'ส่งมอบแล้ว').sort((x, y) => String(y.deliveryDate || '').localeCompare(String(x.deliveryDate || '')))[0] || cars[0]
  return { row: { custName: full(c), customerId: c.id || '', phone: c.phone || b?.phone || '', model: b?.model || '', plate: b?.whitePlate || b?.redPlate || '', date: cmd.date, time: cmd.time || '09:00', type: cmd.type, tech: '', km: 0, note: cmd.note || '', status: 'scheduled' }, noCar: !b }
}

export function serviceSetText(cmd, c, plan) {
  const time = plan.patch?.time || plan.row?.time
  return [`🔧 ${plan.id ? `เลื่อนนัดเข้าศูนย์ ${full(c)} จาก ${dmy(plan.from)} เป็น` : `ลงนัดเข้าศูนย์ ${full(c)}`} ${dmy(cmd.date)} ${time} น. แล้ว`,
    plan.row && [plan.row.type, plan.row.model, plan.row.plate].filter(Boolean).join(' · '),
    cmd.note && `📝 ${cmd.note}`, !cmd.time && !plan.id && '⏰ ยังไม่บอกเวลา ใส่ 09:00 ไว้ก่อน — บอกเวลาใหม่ได้เลย',
    plan.noCar && '⚠️ ยังไม่พบรถของลูกค้าคนนี้ในใบจอง — แจ้งรุ่น/ทะเบียนให้ศูนย์ด้วย', '📌 ศูนย์เห็นในหน้านัดหมายแล้ว — โทรยืนยันคิวกับศูนย์ก่อนบอกลูกค้า'].filter(Boolean).join('\n')
}
