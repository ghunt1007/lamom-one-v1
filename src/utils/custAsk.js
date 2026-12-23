// (v1.0.2867) ถามเจาะเรื่องเดียวของลูกค้าคนหนึ่ง: "วิภาจองสีอะไร" · "วิภารับรถวันไหน" · "ป้ายวิภามายัง" · "ใครเป็นเซลส์ของวิภา"
// → { who, topic } แล้วตอบบรรทัดแรกตรงคำถาม (custAskLine) ก่อนการ์ดลูกค้า · ฟังก์ชันล้วน ใช้ทั้ง LAMI และ LINE
import { payAskName } from './payAsk.js'
import { dmy } from './format.js'
import { carOf } from './carLabel.js'
import { bookingColor, bookingDiscount } from './bookingFields.js'
import { quoteStatusLine } from './customerSalesLines.js'
import { bookingNextStep } from './bookingNext.js'

const WHO = '(?:คุณ|ลูกค้า)?\\s*([ก-๙][ก-๙.]{1,24}(?: [ก-๙.]{2,24})?)'
const LAZY = '(?:คุณ|ลูกค้า)?\\s*([ก-๙][ก-๙.]{1,24}?(?: [ก-๙.]{2,24}?)?)'
const MUCH = '(?:เท่าไหร่|เท่าไร|เท่าไหร|กี่บาท|กี่เปอร์เซ็นต์|กี่%)'
const WHEN = '(?:วันไหน|เมื่อไหร่|เมื่อไร|วันที่เท่าไหร่|กี่โมง)'
const YET = '(?:แล้ว)?\\s*(?:หรือ|รึ)?\\s*(?:ยัง|ไหม|มั้ย)'
const R = (s, topic) => [new RegExp(`^${s}$`), topic]
const RULES = [
  R(`${LAZY}\\s*(?:จอง|เอา|ซื้อ|สั่ง)\\s*(?:รถ)?\\s*(?:รุ่น|สี|คัน|ตัว)\\s*(?:อะไร|ไหน)(?:ไป|ไว้|บ้าง)?`, 'car'),
  R(`${LAZY}\\s*(?:จะ|นัด|ได้)*\\s*(?:รับรถ|ออกรถ|ส่งมอบ|รับมอบ)\\s*(?:รถ)?\\s*${WHEN}`, 'delivery'),
  R(`(?:นัด)?(?:ส่งมอบ|รับรถ)\\s*${LAZY}\\s*${WHEN}`, 'delivery'),
  R(`${LAZY}\\s*(?:จะ)?\\s*(?:เอา|รับ|ได้|ออก)รถ\\s*(?:ก่อน|ภายใน|ทัน)?\\s*(?:ปีใหม่|สิ้นปี|สิ้นเดือน|เดือนนี้|สงกรานต์|ปีนี้)\\s*(?:ทัน|ได้)?\\s*(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า)`, 'delivery'),
  R(`รถ(?:ของ)?\\s*${LAZY}\\s*(?:จะ)?\\s*(?:มา|ถึง|เข้า)(?:ถึง)?\\s*${WHEN}`, 'delivery'),
  R(`(?:งาน|ใบจอง|เคส|เรื่อง)(?:ของ)?\\s*${LAZY}\\s*(?:ถึงไหน|ไปถึงไหน|อยู่ขั้นไหน|เป็นไง|เป็นยังไง)(?:แล้ว|บ้าง)?`, 'next'),
  R(`${LAZY}\\s*(?:ต้อง)?\\s*(?:ค้าง|ขาด|ทำ|เหลือ)\\s*(?:อะไร|ไร)\\s*(?:ต่อ|อีก|บ้าง|อยู่)*`, 'next'),
  R(`(?:ที่อยู่)\\s*(?:ของ)?\\s*${LAZY}`, 'address'),
  R(`${LAZY}\\s*อยู่\\s*(?:จังหวัด|ที่|บ้าน|แถว)?\\s*(?:ไหน|อะไร)`, 'address'),
  R(`${LAZY}\\s*(?:ไลน์|LINE|line)\\s*(?:อะไร|ไอดีอะไร)`, 'line'),
  R(`(?:ขอ)?\\s*(?:ไลน์|LINE|line)\\s*(?:ไอดี|id)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:อะไร)?`, 'line'),
  R(`${LAZY}\\s*(?:มาจาก|รู้จักเรา(?:จาก)?|เข้ามา(?:ทาง|จาก))\\s*(?:ช่องทาง)?\\s*(?:ไหน|ไหนมา|อะไร)`, 'source'),
  R(`${LAZY}\\s*จอง\\s*(?:รถ|ไว้|ไป)?\\s*(?:ตั้งแต่)?\\s*${WHEN}`, 'booked'),
  R(`${LAZY}\\s*(?:วาง|จ่าย)?\\s*(?:เงิน)?ดาวน์\\s*(?:ไว้|ไป)?\\s*${MUCH}`, 'loan'),
  R(`${LAZY}\\s*(?:จัด(?:ไฟแนนซ์)?|ยอดจัด|กู้)\\s*(?:ไว้|ไป)?\\s*${MUCH}`, 'loan'),
  R(`${LAZY}\\s*(?:ได้|มี)?\\s*(?:ของแถม|แถม)\\s*(?:มี)?\\s*(?:อะไร|ไร)?\\s*(?:ไป)?(?:บ้าง)?`, 'gift'),
  R(`(?:ของแถม)(?:ของ)?\\s*${LAZY}\\s*(?:มี|ได้)?\\s*(?:อะไร|ไร)\\s*(?:บ้าง)?`, 'gift'),
  R(`${LAZY}\\s*(?:ได้|ให้)?\\s*(?:ส่วนลด|ลด)\\s*(?:ไป)?\\s*${MUCH}`, 'discount'),
  R(`ส่วนลด(?:ของ)?\\s*${LAZY}\\s*${MUCH}`, 'discount'),
  R(`ใคร\\s*(?:เป็น)?\\s*(?:เซลส์|เซลล์|เซล|คนขาย|ดูแล|ผู้ดูแล)\\s*(?:ของ|ให้)?\\s*${WHO}`, 'seller'),
  R(`(?:เซลส์|เซลล์|เซล|ผู้ดูแล)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:คือ)?\\s*ใคร`, 'seller'),
  R(`(?:ทะเบียน|ป้าย(?:ขาว|ทะเบียน|แดง)?)\\s*(?:ของ|รถ)?\\s*${LAZY}\\s*(?:มา|ได้|ออก|เสร็จ)?\\s*(?:${YET}|อะไร|เลขอะไร|${WHEN})`, 'plate'),
  R(`${LAZY}\\s*(?:ได้|รับ)\\s*ป้าย(?:ขาว|ทะเบียน)?\\s*${YET}`, 'plate'),
  R(`ประกัน\\s*(?:รถ)?(?:ของ)?\\s*${LAZY}\\s*(?:หมด|ขาด|ครบ)(?:อายุ)?\\s*${WHEN}`, 'insurance'),
  R(`${LAZY}\\s*ประกัน\\s*(?:หมด|ขาด|ครบ)(?:อายุ)?\\s*${WHEN}`, 'insurance'),
  R(`(?:วันเกิด)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:${WHEN})?`, 'birthday'),
  R(`${LAZY}\\s*(?:เกิด|วันเกิด)\\s*${WHEN}`, 'birthday'),
  R(`ใบเสนอ(?:ราคา)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:อยู่ไหน|ถึงไหนแล้ว|เป็นไง(?:บ้าง)?|ส่ง${YET})`, 'quote'),
  R(`${LAZY}\\s*(?:เปิด|ดู|อ่าน|ตอบ|เห็น)\\s*ใบเสนอ(?:ราคา)?\\s*${YET}`, 'quote'),
]
// ไม่ใช่ชื่อลูกค้า (ถามภาพรวม / ถามตัวเอง / ชื่อรุ่นรถภาษาไทย / คำของคำสั่งอื่น)
const OTHER = /ใคร|คนไหน|ทุกคน|กี่คน|^เรา|^ฉัน|^ผม|^หนู|^พี่|ร้าน|บริษัท|วันนี้|พรุ่งนี้|เดือน|ปีนี้|สัปดาห์|อาทิตย์|ค่า|คอม|ผ่อน|งวด|ประกัน|ภาษี|ไฟแนนซ์|เซลส์|เซลล์|ดาวน์|จอง|ดอกเบี้ย|ราคา|รถ|รุ่น|^สี(?:ขาว|ดำ|เทา|แดง)|คัน|ต้อง|จ่าย|โอน|โปร|แคมเปญ|ลูกค้า|ส่วน|เฉลี่ย|ตอนนี้|ปกติ|ถ้า|ขับ|ใบ|ป้าย|ทะเบียน|แดง|ขาว|หมด|ยัง|ดีพอล|ไอออน|เจคู|บีวาย|ฮอนด้า|โตโยต้า|เปอร์|เฉพาะ|มัดจำ|เงิน|นัด|ควร|ทำไม|ส่งมอบ|เบอร์|เอกสาร|สต็อก|อุปกรณ์|(?:ได้|รับ|มี|ไม่)$|^(?:ต่อ|ไม่|เปิด|ดู|อ่าน|ส่ง|ลิงก์|ลิงค์)/

/** "วิภาจองสีอะไร" → { who:'วิภา', topic:'car' } · ไม่ใช่คำถามแบบนี้ = null */
export function custAsk(q) {
  const raw = String(q || '').replace(/\s+/g, ' ').trim()
  const pay = payAskName(raw)
  if (pay) return { who: pay, topic: 'pay' }
  const s = raw.replace(/[?？!]+$/, '').replace(/(?:\s|นะ|ครับ|ค่ะ|คะ|เนี่ย|อ่ะ|อะ(?!ไร))+$/, '').trim()
  if (s.length < 7 || s.length > 80) return null
  for (const [rx, topic] of RULES) {
    const who = s.match(rx)?.[1]?.replace(/\s*(?:จะ|นัด|ได้)$/, '').trim()
    if (who && who.length >= 2 && !OTHER.test(who)) return { who, topic }
  }
  return null
}

const n = v => Number(String(v ?? '').replace(/,/g, '')) || 0
const baht = v => '฿' + Math.round(n(v)).toLocaleString('en-US')
const day = v => { const d = v?.toDate ? new Date(v.toDate().getTime() + 7 * 36e5).toISOString() : String(v || ''); return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : '' }
const GONE = ['ถอนจอง', 'ยกเลิก']
const filled = v => { const s = String(v ?? '').trim(); return !!s && !/^(?:n|no|false|-|0|ไม่|ยัง)$/i.test(s) }

/** บรรทัดคำตอบตรงคำถาม · c = ลูกค้า · b = ใบจองล่าสุด · quotes = ใบเสนอราคาของลูกค้า · policies = ประกันของลูกค้า ('' = ไม่มีอะไรจะตอบเพิ่ม) */
export function custAskLine(topic, { c = {}, b = null, quotes = null, policies = null, today = '' } = {}) {
  const none = 'ℹ️ ยังไม่มีใบจอง'
  const bk = b && !b.deleted ? b : null
  const gone = bk && GONE.includes(bk.status) ? ` (ใบนี้${bk.status}แล้ว)` : ''
  if (topic === 'seller') return `👤 ผู้ดูแล: ${String(c.assignedTo || '').trim() || 'ยังไม่มี'}${bk?.salesName && String(bk.salesName).trim() !== String(c.assignedTo || '').trim() ? ` · เซลส์ในใบจอง: ${bk.salesName}` : ''}`
  if (topic === 'birthday') return day(c.birthDate) ? `🎂 วันเกิด ${dmy(day(c.birthDate))}` : '🎂 ยังไม่มีวันเกิดในระบบ — โยนรูปบัตรประชาชนให้ AI ระบบเติมให้เอง'
  if (topic === 'address') { const a = String(c.address || bk?.address || '').trim(); return a ? `🏠 ที่อยู่: ${a}` : '🏠 ยังไม่มีที่อยู่ในระบบ — โยนรูปบัตรประชาชนให้ AI ระบบเติมให้เอง' }
  if (topic === 'line') return String(c.lineId || '').trim() ? `💬 LINE ID: ${c.lineId}` : '💬 ยังไม่มี LINE ID ในระบบ'
  if (topic === 'source') return `🧭 มาจาก: ${String(c.source || bk?.source || '').trim() || 'ยังไม่ระบุช่องทาง'}`
  if (topic === 'next') { const nx = bk && !gone ? bookingNextStep(bk, today) : null; return nx?.text ? `👉 ขั้นต่อไป: ${nx.text}${bk.status ? ` (ตอนนี้ ${bk.status})` : ''}` : '' }
  if (topic === 'quote') return quotes == null ? '' : quoteStatusLine(quotes) || '🧾 ยังไม่เคยทำใบเสนอราคา'
  if (topic === 'insurance') {
    const p = (policies || []).filter(x => x && !x.deleted && x.status !== 'cancelled' && day(x.expiryDate)).sort((x, y) => day(y.expiryDate).localeCompare(day(x.expiryDate)))[0]
    if (p) return `🛡 ประกัน${p.insurer ? ' ' + p.insurer : ''} หมด ${dmy(day(p.expiryDate))}${today && day(p.expiryDate) < today ? ' (หมดแล้ว)' : ''}`
    return '🛡 ยังไม่มีวันหมดประกันในระบบ — โยนรูปหน้ากรมธรรม์ให้ AI ระบบเติมให้เอง'
  }
  if (topic === 'car') {
    if (!bk) return `${none}${c.interestedModel ? ` · สนใจ ${c.interestedModel}${c.interestedColor ? ' สี' + String(c.interestedColor).replace(/^สี/, '') : ''}` : ''}`
    const col = bookingColor(bk)
    return `🚗 จอง ${carOf(bk) || 'ยังไม่ระบุรุ่น'} · สี${col ? String(col).replace(/^สี/, '') : 'ยังไม่ระบุ'}${bk.colorIn ? ` / ภายใน${String(bk.colorIn).replace(/^สี/, '')}` : ''}${gone}`
  }
  if (!bk) return none
  if (topic === 'booked') return `📝 จอง ${day(bk.bookingDate) ? dmy(day(bk.bookingDate)) : 'ยังไม่ระบุวัน'}${gone}`
  if (topic === 'delivery') {
    if (gone) return `ℹ️ ใบจอง${bk.status}แล้ว`
    const done = bk.status === 'ส่งมอบแล้ว', d = done ? day(bk.actualDeliveryDate) || day(bk.deliveryDate) : day(bk.deliveryDate)
    if (done) return `✅ รับรถแล้ว${d ? ' ' + dmy(d) : ''}`
    if (d) return `📅 นัดรับรถ ${dmy(d)}${bk.deliveryTime ? ` เวลา ${bk.deliveryTime} น.` : ''}${today && d < today ? ' ⚠️ เลยวันนัดแล้ว ยังไม่ปิดส่งมอบ' : ''}`
    const w = day(bk.deliveryWish?.date)
    return `📅 ยังไม่ได้นัดวันรับรถ · ${filled(bk.vin) || ['ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'].includes(bk.status) ? 'มีรถแล้ว' : 'ยังไม่ได้รถ'}${bk.status ? ` (${bk.status})` : ''}${w ? ` · ลูกค้าอยากรับ ${dmy(w)}` : ''}`
  }
  if (topic === 'loan') {
    const price = n(bk.price), down = n(bk.down)
    if (!down && !n(bk.financeAmount)) return '💵 ใบจองยังไม่ได้ใส่เงินดาวน์/ยอดจัด'
    return `💵 ${[down && `ดาวน์ ${baht(down)}${price > 0 ? ` (${Math.round(down / price * 100)}%)` : ''}`, n(bk.financeAmount) && `ยอดจัด ${baht(bk.financeAmount)}`, n(bk.monthly) && `ผ่อน ${baht(bk.monthly)}/เดือน`, n(bk.installments) && `${n(bk.installments)} งวด`, n(bk.interestRate) && `ดอกเบี้ย ${n(bk.interestRate)}%`].filter(Boolean).join(' · ')}${gone}`
  }
  if (topic === 'gift') {
    const it = (bk.sale?.items || []).filter(i => i && String(i.name || '').trim())
    const g = it.filter(i => !(n(i.salePrice) > 0)).map(i => String(i.name).trim()), sold = it.filter(i => n(i.salePrice) > 0).map(i => String(i.name).trim())
    return g.length ? `🎁 ของแถม: ${g.join(' · ')}${sold.length ? `\n🛠 ของแต่งที่ซื้อเพิ่ม: ${sold.join(' · ')}` : ''}` : '🎁 ใบจองยังไม่ได้ใส่ของแถม — เพิ่มที่ใบจอง แท็บข้อมูลการขาย'
  }
  if (topic === 'discount') { const d = bookingDiscount(bk); return d ? `💰 ส่วนลด ${baht(d)}${gone}` : '💰 ใบจองไม่ได้ใส่ส่วนลด' }
  if (topic === 'plate') {
    if (filled(bk.whitePlate)) return `🪪 ป้ายขาว ${bk.whitePlate}${filled(bk.whitePlateReceived) ? ' · ลูกค้ารับป้ายแล้ว' : ' · ลูกค้ายังไม่มารับป้าย'}`
    return `🪪 ยังไม่ได้ป้ายขาว${filled(bk.registration) ? ' (จดทะเบียนแล้ว รอป้าย)' : ''}${filled(bk.redPlate) ? ` · ใช้ป้ายแดง ${bk.redPlate}` : ''}`
  }
  return ''
}
/** ช่องใบจองที่คำตอบใช้ (LINE ดึงเฉพาะช่องที่ขอ) */
export const CUST_ASK_FIELDS = ['colorOut', 'color', 'colorIn', 'variant', 'deliveryTime', 'deliveryWish', 'monthly', 'installments', 'interestRate', 'discount', 'whitePlate', 'redPlate', 'whitePlateReceived', 'registration', 'phone', 'address', 'source', 'signDate', 'finRecheck', 'payType']
