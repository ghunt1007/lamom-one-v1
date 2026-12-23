// (v1.0.2867) ประโยคที่เซลส์พิมพ์จริงแต่ LINE ยังไม่เข้าใจ → เขียนใหม่เป็นคำสั่งที่มีอยู่แล้ว (null = ไม่ใช่) · ฟังก์ชันล้วน
import { dmy } from './format.js'
import { carOf } from './carLabel.js'
import { SHOWROOM_DEFAULT } from './showroomDefault.js'

const NAME = '(?:คุณ\\s*)?([^\\s\\d]{2,20}?)'
const HOURS = { หนึ่ง: 1, สอง: 2, สาม: 3, สี่: 4, ห้า: 5, หก: 6, เจ็ด: 7, แปด: 8, เก้า: 9, สิบ: 10, สิบเอ็ด: 11 }
const HR = '(สิบเอ็ด|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ)'
/** "บ่ายสอง" → "บ่าย 2" · "สิบโมงครึ่ง" → "10 โมงครึ่ง" */
export const thaiHours = s => String(s || '')
  .replace(new RegExp(`(บ่าย)\\s*${HR}(?=\\s|โมง|ครึ่ง|$)`, 'g'), (_, b, h) => ` ${b} ${HOURS[h]}`)
  .replace(new RegExp(`${HR}\\s*(โมง)`, 'g'), (_, h, m) => ` ${HOURS[h]} ${m}`)
  .replace(/\s+/g, ' ').trim()

export function salesPhraseRewrite(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (!s || s.length > 100) return null
  let m
  const hr = thaiHours(s)
  if (hr !== s && /โทร|นัด|ตาม|ทัก|เลื่อน|ทดลองขับ/.test(s)) return hr
  // "ส่งใบเสนอราคาให้วิภาหน่อย" / "สรุปวันนี้ให้หน่อย"
  if ((m = s.match(/^(.{4,}?)\s*(?:ให้)?\s*(?:หน่อย(?:สิ|ซิ|ได้ไหม|ได้มั้ย)?|ให้ที)$/)) && !/(?:อีก|นิด|เล็ก)$/.test(m[1])) return m[1].trim()
  if ((m = s.match(/^จด\s*(?:ไว้)?ว่า\s*([^\s\d].{6,})$/))) return m[1]
  // ไฟแนนซ์ออกใบสั่งซื้อแล้ว
  const PO = '(?:PO|P\\.O\\.|พีโอ|ใบสั่งซื้อ)'
  if (!/[?？]|ไหม|มั้ย|ยัง|ใคร/.test(s)) {
    if ((m = s.match(new RegExp(`^(?:ไฟแนนซ์|แบงก์|แบงค์|ธนาคาร)?\\s*(?:ออก|ส่ง|ได้|ได้รับ)?\\s*${PO}\\s*(?:ของ|ให้)?\\s*${NAME}\\s*(?:มา|ออก)?\\s*แล้ว$`, 'i')))) return `${m[1]}ไฟแนนซ์ออก PO แล้ว`
    // เลื่อนวันรับรถ (ชื่ออยู่ท้าย)
    if ((m = s.match(new RegExp(`^เลื่อน\\s*(?:วัน|นัด)?\\s*(?:ส่งมอบ|รับรถ|ส่งรถ)\\s*(?:รถ)?\\s*(?:ของ|ให้)?\\s*${NAME}\\s*(?:ไป|เป็น)\\s*(?:เป็น)?\\s*(.+)$`)))) return `${m[1]}ขอเลื่อนวันรับรถเป็น ${m[2]}`
    if ((m = s.match(new RegExp(`^${NAME}\\s*ขอ\\s*เปลี่ยน(รุ่น|สี)\\s*(?:เป็น)?\\s*(.+)$`)))) return `${m[1]}เปลี่ยน${m[2]}เป็น ${m[3]}`
    if ((m = s.match(new RegExp(`^(?:ให้|ตี)ราคา\\s*รถ(?:เก่า|เทิร์น)*\\s*(?:ของ|ให้)?\\s*${NAME}\\s*([\\d,.]+\\s*(?:แสน|หมื่น|ล้าน|k)?)$`, 'i')))) return `รถเทิร์น${m[1]} ${m[2]}`
  }
  if ((m = s.match(new RegExp(`^${NAME}\\s*(?:ต้อง)?\\s*(?:เตรียม|เอา)\\s*(?:อะไร|เอกสารอะไร)\\s*(?:มา|ไป)?\\s*(?:บ้าง)?\\s*(?:ใน)?\\s*(?:วัน|ตอน)(?:รับ|ออก)รถ(?:บ้าง)?$`)))) return `ข้อความนัดรับรถ ${m[1]}`
  // (v1.0.2869) งานของฉัน / ใบเสนอ / ค่างวดของลูกค้า / ส่งเคสระบุธนาคาร / ลีดที่บอกชื่อ+เบอร์
  if (/^(?:วันนี้)?\s*(?:ฉัน|ผม|หนู|เรา)?\s*(?:ต้อง|ควร)ทำ(?:อะไร|งานอะไร)(?:บ้าง|ก่อน)?(?:วันนี้)?$/.test(s.replace(/\s+/g, ''))) return 'งาน'
  if (/^(?:ใคร|ลูกค้าคนไหน|คนไหน)?จองแล้ว(?:แต่)?ยังไม่(?:ได้)?(?:ยื่น|ส่ง)(?:ไฟแนนซ์|เคส)(?:บ้าง)?$/.test(s.replace(/\s+/g, ''))) return 'ยังไม่ยื่นไฟแนนซ์'
  if (/ฮอต|ฮ็อต|ร้อน|ของ(?:ฉัน|ผม|หนู|เรา)/.test(s) && /^(?:ลูกค้า|ใคร)\s*(?:ที่)?\s*(?:ฮอต|ฮ็อต|hot|ร้อน)\s*(?:ของ(?:ฉัน|ผม|หนู|เรา))?\s*(?:มี)?\s*(?:ใคร|อยู่)?(?:บ้าง|กี่คน)?$/i.test(s)) return 'ลูกค้า HOT มีใครบ้าง'
  if ((m = s.match(new RegExp(`^(?:แก้|ปรับ|ทำ|ออก|สร้าง)\\s*ใบ\\s*เสนอ\\s*(?:ราคา)?\\s*(?:ใหม่)?\\s*(?:ของ|ให้)?\\s*${NAME}\\s*(?:เป็น)?\\s*((?:[A-Za-z]|ดาวน์|ลด|ส่วนลด|เงินสด|ซื้อสด|\\d).*)$`))) && !/^(?:ราคา|ให้|ของ|ใหม่)/.test(m[1])) { const o = `ออกใบเสนอ ${m[1]} ${m[2]}`; return o === s ? null : o }
  if ((m = s.match(new RegExp(`^${NAME}\\s*(?:ขอ|อยากได้|เอา)\\s*ใบ\\s*เสนอ\\s*(?:ราคา)?\\s*(?:ใบ)?(?:ใหม่|อีกใบ|อีกที)$`)))) return `ออกใบเสนอ ${m[1]}`
  if ((m = s.match(new RegExp(`^${NAME}\\s*(?:ขอ|อยาก|จะ)\\s*(ผ่อน|ดาวน์)\\s*(\\d{1,3}(?:\\s*%|\\s*(?:งวด|เดือน|เปอร์เซ็นต์)|\\s*(?:แสน|หมื่น))|\\d{5,7})$`)))) return `ผ่อน ${m[1]} ${m[2] === 'ดาวน์' ? 'ดาวน์ ' : ''}${m[3].replace(/เปอร์เซ็นต์/, '%')}`
  if ((m = s.match(new RegExp(`^${NAME}\\s*(?:ยื่น|ส่ง)\\s*(กสิกร|กรุงศรี|ทีทีบี|ttb|ไทยพาณิชย์|scb|ธนชาต|เกียรตินาคิน|kkp|ทิสโก้|tisco|กรุงไทย|ktb|kbank|ลีสซิ่ง\\S*|แอสเซท\\S*|ayudhya|bay)\\s*(?:ไป)?แล้ว$`, 'i')))) return `${m[1]}ส่งไฟแนนซ์แล้ว ${m[2]}`
  if ((m = s.match(new RegExp(`^ส่ง\\s*(?:รายการ|ลิสต์|เช็คลิสต์)\\s*เอกสาร(?:ไฟแนนซ์)?\\s*(?:ให้|ของ)\\s*${NAME}$`)))) return `${m[1]}ขาดเอกสารอะไร`
  if ((m = s.match(/^(?:คุณ\s*)?([ก-๙][ก-๙ ]{1,30}?)\s*(0\d{1,2}[- ]?\d{3}[- ]?\d{3,4})\s*(?:โทร(?:เข้า)?มา|ทัก(?:ไลน์|แชต|แชท)?มา|ถาม|สนใจ|อยากได้|มาดู|ดู|ขอ)(.*)$/)) && !/^(?:โทร|นัด|หา|เลื่อน|ลีด|จด|ลูกค้า|เบอร์|เปลี่ยน|ร้อน|อุ่น|เย็น|เสีย|มี|ไม่)/.test(m[1])) return `ลีดใหม่ ${m[1].trim()} ${m[2]} ${m[3].replace(/^(?:ถาม|สนใจ|ราคา|เรื่อง|ดู|\s)+/, '')}`.trim()
  // สต็อก: "S07 มีรถพร้อมส่งไหม" / "มี S07 สีขาวพร้อมส่งไหม" / "รถขาวพร้อมส่งมีกี่คัน"
  if ((m = s.match(/^(?:มี\s*)?(?:รถ\s*)?((?:deepal|aion|jaecoo|byd)?\s*[A-Za-z][\w+-]*\d*[\w+ -]*?)?\s*(?:สี\s*)?(ขาว|ดำ|เทา|เงิน|แดง|น้ำเงิน|ฟ้า|เขียว|ม่วง|ครีม)?\s*(?:มี)?\s*(?:รถ)?\s*(?:พร้อมส่ง|พร้อมขาย|พร้อมส่งมอบ|ว่าง)\s*(?:มี|เหลือ|อยู่)*\s*(?:กี่คัน|ไหม|มั้ย|บ้าง|ป่าว|หรือเปล่า|รึเปล่า)$/i)) && (m[1] || m[2])) return `สต็อก ${[m[1]?.trim(), m[2] && 'สี' + m[2]].filter(Boolean).join(' ')}`
  return null
}

/** "ลูกค้าใหม่วันนี้ใครบ้าง" / "วันนี้มีลูกค้าใหม่กี่คน" → 0 วันนี้ · 1 เมื่อวาน · null = ไม่ใช่ */
export function newCustToday(t = '') {
  const s = String(t).replace(/\s+/g, '').replace(/[?？]$/, '')
  if (s.length > 40 || !/^(?:(?:วันนี้|เมื่อวาน)(?:มี|ได้)?(?:ลูกค้า|ลีด)(?:ใหม่|เข้า)(?:มา|เข้า)*|(?:มี|ได้)?(?:ลูกค้า|ลีด)(?:ใหม่|เข้า)(?:มา|เข้า)*(?:วันนี้|เมื่อวาน))(?:มี)?(?:กี่คน|กี่ราย|ใครบ้าง|มีใครบ้าง|เท่าไหร่|เท่าไร|ไหม|มั้ย)$/.test(s)) return null
  return /เมื่อวาน/.test(s) ? 1 : 0
}
export function newCustText(customers = [], today, back = 0) {
  const d = new Date(Date.parse(today + 'T00:00:00Z') - back * 864e5).toISOString().slice(0, 10)
  const on = v => { const ms = v?.toDate ? +v.toDate() : Date.parse(v); return ms ? new Date(ms + 7 * 36e5).toISOString().slice(0, 10) : '' }
  const rows = customers.filter(c => c && !c.deleted && on(c.createdAt) === d)
  const label = back ? 'เมื่อวาน' : 'วันนี้'
  if (!rows.length) return `🆕 ${label}ยังไม่มีลูกค้าใหม่ (${dmy(d)})`
  const wait = rows.filter(c => !c.lastContactAt && !c.isLost).length
  return [`🆕 ลูกค้าใหม่${label} ${rows.length} คน (${dmy(d)})${wait ? ` · ยังไม่มีใครโทร ${wait} คน` : ''}`,
    ...rows.slice(0, 15).map(c => `• ${[c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ'}${c.phone ? ' · ' + c.phone : ''}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''} · 👤 ${String(c.assignedTo || '').trim() || 'ยังไม่มีผู้ดูแล'}${!c.lastContactAt && !c.isLost ? ' · 📞 ยังไม่โทร' : ''}`),
    ...(rows.length > 15 ? [`… อีก ${rows.length - 15} คน`] : [])].join('\n')
}

/** "ขอเลขบัญชีบริษัท" / "เลขบัญชีโอนเงินจอง" */
export const isBankAccountAsk = t => /^(?:ขอ|ส่ง)?(?:เลข(?:ที่)?บัญชี|บัญชี)(?:ของ)?(?:บริษัท|ร้าน|โชว์รูม|เรา)?(?:สำหรับ|ที่|ไว้)?(?:รับ|ให้ลูกค้า)?(?:โอน)?(?:เงิน)?(?:จอง|มัดจำ|ดาวน์)?(?:เลข)?(?:อะไร|ไหน)?$/.test(String(t || '').replace(/\s+/g, '').replace(/[?？]$/, '')) && String(t).replace(/\s+/g, '').length >= 8
export function bankAccountText(companies = []) {
  const list = companies.filter(c => c && !c.deleted && String(c.bankAccount || '').trim())
  const rows = list.length ? list : [SHOWROOM_DEFAULT]
  return ['🏦 บัญชีรับโอนของบริษัท (ก๊อปส่งลูกค้าได้)', ...rows.slice(0, 4).map(c => `\n${c.bankName || ''}\nเลขที่บัญชี ${c.bankAccount}\nชื่อบัญชี ${c.bankAccountName || c.name || ''}`), '\nโอนแล้วส่งรูปสลิปมาในแชตนี้ ระบบบันทึกและแจ้งการเงินให้ครับ'].join('\n')
}

/** "จองวันนี้ได้รถเมื่อไหร่" / "รถใช้เวลากี่วันถึงจะได้" / "S07 รอรถกี่วัน" → { model } */
export function leadTimeAsk(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim().replace(/[?？]$/, '')
  if (s.length > 70 || /ใคร|คนไหน|กี่คัน|เฉลี่ย/.test(s)) return null
  const hit = /(?:^|\s|ถ้า)จอง\s*(?:วันนี้|ตอนนี้|เลย).{0,14}(?:ได้รถ|รับรถ|ส่งมอบ|รอ).{0,10}(?:เมื่อไหร่|เมื่อไร|กี่วัน|วันไหน|นานไหม|นานมั้ย|ทันไหม|ทันมั้ย)|(?:ได้รถ|ส่งมอบ|รับรถ)\s*(?:ทัน|เมื่อไหร่|เมื่อไร|กี่วัน)\S*\s*(?:ถ้า|หาก)\s*จอง|(?:ใช้เวลา|รอ(?:รถ)?)\s*(?:กี่วัน|นานแค่ไหน|นานเท่าไหร่|นานไหม|นานมั้ย|กี่เดือน)/.test(s)
  if (!hit || /ไฟแนนซ์|อนุมัติ|ป้าย|ทะเบียน|ซ่อม|เช็ค|ผล|โอน|คืน|เอกสาร/.test(s)) return null
  const m = s.match(/\b((?:deepal|aion|jaecoo)?\s*(?:[A-Za-z]{1,3}\s*\d{1,2}|hunter|lumin)\s*(?:[A-Za-z]{2,8})?)/i)
  return { model: m ? m[1].trim() : '' }
}
const ymd = v => { const d = String(v || ''); return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : '' }
/** วันจอง → วันส่งมอบจริง 180 วันล่าสุด (มัธยฐาน + ช่วงที่คนส่วนใหญ่ได้) แยกรุ่น · freeOf(รุ่น) = จำนวนรถว่างในสต็อก */
export function leadTimeText(bookings = [], { model = '', today = '', stock = [] } = {}) {
  const from = new Date(Date.parse(today + 'T00:00:00Z') - 180 * 864e5).toISOString().slice(0, 10)
  const sq = v => String(v || '').toLowerCase().replace(/[\s-]+/g, ''), want = sq(model)
  const rows = bookings.filter(b => b && !b.deleted && b.status === 'ส่งมอบแล้ว').map(b => ({ m: carOf({ brand: b.brand, model: b.model }) || 'ไม่ระบุรุ่น', a: ymd(b.bookingDate), z: ymd(b.actualDeliveryDate) || ymd(b.deliveryDate) }))
    .filter(r => r.a && r.z && r.z >= from && r.z >= r.a && (!want || sq(r.m).includes(want))).map(r => ({ ...r, d: Math.round((Date.parse(r.z) - Date.parse(r.a)) / 864e5) })).filter(r => r.d <= 365)
  const free = stock.filter(v => v && !v.deleted && v.status === 'available' && (!want || sq(`${v.brand || ''}${v.model || ''}`).includes(want))).length
  const freeLine = free ? `🚗 ตอนนี้มีรถว่างในสต็อก${model ? ' ' + model : ''} ${free} คัน — เลือกคันนี้ได้เร็วกว่า` : `🚗 ตอนนี้ไม่มีรถว่างในสต็อก${model ? ' ' + model : ''} — ต้องรอรถเข้า`
  if (rows.length < 3) return `⏱ ยังมีข้อมูลส่งมอบ${model ? ` ${model} ` : ''}ไม่พอคำนวณ (${rows.length} คันใน 180 วัน)\n${freeLine}`
  const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))]
  const st = list => { const d = list.map(r => r.d).sort((x, y) => x - y); return { n: d.length, mid: q(d, 0.5), hi: q(d, 0.8) } }
  const all = st(rows), plus = n => dmy(new Date(Date.parse(today + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10))
  const by = Object.entries(rows.reduce((o, r) => ((o[r.m] ||= []).push(r), o), {})).filter(([, l]) => l.length >= 3).sort((a, b) => b[1].length - a[1].length).slice(0, 6)
  return [`⏱ จองแล้วได้รถใน ${all.mid} วัน (ค่ากลาง${model ? ' ' + model : 'ทุกรุ่น'} · ${all.n} คัน ใน 180 วันล่าสุด)`,
    `📅 ถ้าจองวันนี้: น่าจะได้ราว ${plus(all.mid)} · 8 ใน 10 คนได้ภายใน ${plus(all.hi)}`, freeLine,
    ...(!model && by.length > 1 ? ['แยกรุ่น:', ...by.map(([m, l]) => { const x = st(l); return `• ${m} — ${x.mid} วัน (${x.n} คัน)` })] : []),
    'ℹ️ เป็นสถิติของร้าน ไม่ใช่วันที่รับปากลูกค้าได้'].join('\n')
}

/** "เปิดใบจองวิภา" / "ทำใบจองวิภา" / "จองให้วิภา S07" → ชื่อ */
export function bookingOpenAsk(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (s.length > 70 || /[?？]|ไหม|มั้ย|ใคร|กี่|ทั้งหมด|เดือน|วันนี้|ค้าง|ยัง/.test(s)) return ''
  const m = s.match(new RegExp(`^(?:ขอ)?\\s*(?:ดู|เปิด|ทำ|สร้าง|ออก|แก้)\\s*ใบ\\s*จอง\\s*(?:รถ)?\\s*(?:ของ|ให้)?\\s*${NAME}$`)) || s.match(new RegExp(`^(?:เปิด|ทำ|ลง)?\\s*จอง(?:รถ)?\\s*ให้\\s*${NAME}(?:\\s+.*)?$`))
  return m && !/^(?:ใหม่|ลูกค้า|เลย|ที่|ให้|ของ)$/.test(m[1]) ? m[1] : ''
}
/** "วิภาไม่พอใจ" / "วิภาร้องเรียนเรื่องรถมีรอย" = เล่าเรื่องลูกค้าคนนี้ (จดโน้ต) ไม่ใช่ถามผลประเมินทั้งร้าน */
export const isUnhappyStory = t => { const m = String(t || '').trim().match(new RegExp(`^${NAME}\\s*(?:ไม่(?:ค่อย)?พอใจ|ร้องเรียน|บ่น|โวย|โกรธ|ตำหนิ)(?:.*)$`)); return !!m && !/^(?:ลูกค้า|มี|ใคร|คน|เรื่อง|ใบ|ที่|เคส|ไม่|รายการ|ข้อ)/.test(m[1]) && !/ใคร|กี่|ไหม|มั้ย|บ้าง$|[?？]/.test(t) }

/** "วิภายกเลิกจอง" / "ถอนจองวิภา" → ชื่อ (เปิดฟอร์มถอนจองของใบนั้น) */
export function withdrawAsk(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim()
  if (s.length > 60 || /[?？]|ไหม|มั้ย|ใคร|กี่|บ้าง|เดือน|ปี|สัปดาห์|วันนี้มี|รายการ|เหตุผล|สถิติ|เสี่ยง/.test(s)) return ''
  const NOT = /^(?:ลูกค้า|ใบ|คน|ขอ|จะ|การ|ไม่|ยัง|เคส|รอ|คืน|ที่|ยอด)/
  const m = s.match(new RegExp(`^${NAME}\\s*(?:ขอ|จะ|อยาก)?\\s*(?:(?:ยกเลิก|ถอน)\\s*(?:การ|ใบ)?จอง(?:รถ)?(?:แล้ว)?|(?:ได้)?คืน\\s*(?:เงิน)?\\s*(?:จอง|มัดจำ))$`)) || s.match(new RegExp(`^(?:ขอ)?(?:ยกเลิก|ถอน)\\s*(?:การ|ใบ)?จอง(?:รถ)?\\s*(?:ของ|ให้)?\\s*${NAME}$`))
  return m && !NOT.test(m[1]) ? m[1] : ''
}
