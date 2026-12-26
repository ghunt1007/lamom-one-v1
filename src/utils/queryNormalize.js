// (v1.0.1518) ทีมขายพิมพ์คำอังกฤษปนไทยบ่อย ("booking today", "test drive tomorrow", "who to call")
// → แปลงคำอังกฤษที่รู้จักเป็นภาษาไทยก่อนส่งให้ตัวตอบทันทีของ LAMI (คำถามที่ไม่มีคำพวกนี้คืนค่าเดิม)
// ฟังก์ชันล้วน · ไม่แตะชื่อรุ่นรถ (S07 / AION V / ATTO 3) เพราะแปลงเฉพาะคำที่อยู่ในรายการเท่านั้น
import { howtoAsk } from './saleHowto.js'

const MAP = [
  [/\bwho\s+(?:should\s+i|to)\s+call(?:\s+today)?\b/gi, 'วันนี้ควรโทรหาใคร'],
  // (v1.0.1656) ขั้นเตรียมส่งมอบ/ไฟแนนซ์เป็นภาษาอังกฤษ
  [/\binsurance\s+(?:notified|notice|notification)\b/gi, 'แจ้งประกันหรือยัง'],
  [/\bnotice\s*(?:no\.?|numbers?)\b/gi, 'เลขรับแจ้ง'],
  [/\bred\s*plates?\s+(?:pending|not\s+(?:yet|done))\b/gi, 'คันไหนยังไม่ทำป้ายแดง'],
  [/\bred\s*plates?\b/gi, 'ป้ายแดง'],
  [/\bwhite\s*plates?\b/gi, 'ป้ายขาว'],
  [/\b(?:finance|loans?)\s+(?:rejected|declined|failed|not\s+approved)\b/gi, 'ไฟแนนซ์ไม่ผ่าน'],
  [/\bwho\s+(?:has\s+not|hasn'?t|did\s+not|didn'?t)\s+book(?:ed)?(?:\s+(?:any(?:thing)?|yet))?\b/gi, 'เซลส์คนไหนยังไม่มียอดจอง'],
  [/\b(?:delivery\s+prep(?:aration)?|pre-?delivery)\b/gi, 'เตรียมส่งมอบ'],
  [/\bregistration\b/gi, 'จดทะเบียน'],
  [/\binsurance\b/gi, 'ประกัน'],
  [/\bcall\s*list\b/gi, 'วันนี้ควรโทรหาใคร'],
  [/\btest\s*-?\s*drives?\b/gi, 'ทดลองขับ'],
  // (v1.0.1532) เพิ่มคำที่ทีมพิมพ์บ่อย
  [/\b(?:who\s+is\s+)?waiting\s+for\s+(?:the\s+)?cars?\b/gi, 'ใครรอรถ'],
  [/\btop\s+sell(?:er|ers|ing)\b/gi, 'เซลส์คนไหนขายดีสุด'],
  [/\boverdue\s+follow\s*-?\s*ups?\b/gi, 'นัดเลยกำหนด'],
  [/\bfollow\s*-?\s*ups?\s+today\b/gi, 'วันนี้ควรโทรหาใคร'],
  [/\bpending\s+finance\b/gi, 'ใครรอไฟแนนซ์'],
  [/\b(?:pending|open)\s+(?:quotations?|quotes?)\b/gi, 'ใบเสนอราคาค้างอยู่กี่ใบ'],
  [/\bfollow\s*-?\s*ups?\b/gi, 'นัดติดตาม'],
  [/\boverdue\b/gi, 'เลยกำหนด'],
  [/\bpending\b/gi, 'รอ'],
  [/\bbooths?\b/gi, 'บูธ'],
  // (v1.0.1542)
  [/\bwho\s+is\s+(?:on\s+)?leave\b|\bwho(?:'s|\s+is)?\s+off\b/gi, 'ใครลา'],
  [/\bon\s+leave\b/gi, 'ลา'],
  [/\bwho\s+is\s+late\b/gi, 'ใครมาสาย'],
  [/\b(?:today'?s?\s+appointments?|appointments?\s+today)\b/gi, 'วันนี้มีนัดอะไร'],
  [/\bappointments?\b/gi, 'นัด'],
  [/\bquotations?\b|\bquotes?\b/gi, 'ใบเสนอราคา'],
  [/\bpayroll\b|\bsalar(?:y|ies)\b/gi, 'สรุปเงินเดือน'],
  [/\bexpenses?\b/gi, 'ค่าใช้จ่าย'],
  [/\bprofit\b/gi, 'กำไร'],
  [/\bwalk\s*-?\s*ins?\b/gi, 'walk-in'],
  [/\bhot\s+leads?\b/gi, 'ลูกค้า hot'],
  [/\bnew\s+leads?\b/gi, 'ลูกค้าใหม่'],
  [/\bleads?\b/gi, 'ลูกค้า'],
  [/\bcustomers?\b/gi, 'ลูกค้า'],
  [/\bbookings?\b/gi, 'ยอดจอง'],
  [/\bdeliver(?:y|ies|ed)\b/gi, 'ส่งมอบ'],
  [/\bsales\b/gi, 'ยอดขาย'],
  [/\btarget\b/gi, 'เป้า'],
  [/\bcommissions?\b/gi, 'ค่าคอม'],
  [/\bstock\b/gi, 'สต็อก'],
  [/\bfinance\b/gi, 'ไฟแนนซ์'],
  [/\brefunds?\b/gi, 'คืนเงินจอง'],
  [/\bthis\s+month\b/gi, 'เดือนนี้'],
  [/\blast\s+month\b/gi, 'เดือนก่อน'],
  [/\bnext\s+month\b/gi, 'เดือนหน้า'],
  [/\bthis\s+week\b/gi, 'สัปดาห์นี้'],
  [/\blast\s+week\b/gi, 'สัปดาห์ที่แล้ว'],
  [/\bnext\s+week\b/gi, 'สัปดาห์หน้า'],
  [/\btoday\b/gi, 'วันนี้'],
  [/\btomorrow\b/gi, 'พรุ่งนี้'],
  [/\byesterday\b/gi, 'เมื่อวาน'],
  [/\bthis\s+year\b/gi, 'ปีนี้'],
]
const ANY = /\b(?:insurance|notice|red|white|loans?|delivery|pre-?delivery|registration|waiting|top|follow|overdue|pending|booths?|who|call|test|walk|hot|new|leads?|customers?|bookings?|deliver\w*|sales|target|commissions?|stock|finance|refunds?|this|last|next|today|tomorrow|yesterday|leave|off|late|appointments?|quotations?|quotes?|payroll|salar\w*|expenses?|profit|open|today's)\b/i

// (v1.0.1598) คำไทยพิมพ์ผิดที่เจอบ่อย: "เเ" (สระเอ 2 ตัว) = "แ" · พรุ้งนี้/พุ่งนี้ = พรุ่งนี้ · เมื้อวาน = เมื่อวาน · ไม = ไหม (ท้ายประโยค)
const QUICK = [
  // (v1.0.3160) ภาษาพิมพ์เร็ว: เปน · ไดกี่คัน · มีไรบ้าง · มั่ง · สต็อค/สต๊อก · คำลงท้าย อะ/อ่ะ/น้า
  [/เปน/g, 'เป็น'],
  [/\bhow\s+many\s+cars?\s+(?:were\s+|did\s+we\s+|have\s+we\s+)?(?:sold|sell|delivered|deliver)\s*(?:this\s+month)?/gi, 'เดือนนี้ส่งมอบกี่คัน'],
  [/ได(?=\s*(?:กี่|ยัง|แล้ว|ไหม|มั้ย|เท่า))/g, 'ได้'],
  [/(?<=มี|ทำ|ขาย|จอง|นัด|ค้าง)ไร(?=\s*(?:บ้าง|มั่ง)?$)/g, 'อะไร'],
  [/มั่ง$/, 'บ้าง'],
  [/^(เบอร์|เบอร์โทร|ข้อมูล)\s*(?:ของ)?\s*([^\s\d]{2,20}?)\s*(?:คือ)?\s*(?:อะไร|เท่าไหร่|เท่าไร)$/, '$1$2'], // (v1.0.3161) "เบอร์มาลีอะไร"
  [/^ขอ\s*(?:ดู)?\s*รายชื่อ\s*(?=ลูกค้า|ใบจอง|รถ|เซลส์|พนักงาน)/, ''], // (v1.0.3161) "ขอรายชื่อลูกค้าที่รอไฟแนนซ์"
  [/สต๊อก|สต๊อค|สต็อค|สต้อก|สตอค|สตอก/g, 'สต็อก'],
  [/(?<=ไหม|มั้ย|บ้าง|ยัง|ไง|ไหน|ใคร|คัน|เท่าไหร่|เท่าไร|อะไร|วันนี้|แล้ว|ด้วย)\s*(?:อะ|อ่ะ|อ่า|น้า+)$/, ''],
]
const TYPO = [
  [/เเ/g, 'แ'],
  [/พรุ้งนี้|พรุ่งนี่|พุ่งนี้|พรุงนี้|พรุ่งนิ้/g, 'พรุ่งนี้'],
  [/เมื้อวาน|เมือวาน/g, 'เมื่อวาน'],
  [/(วัน|เดือน|ปี|สัปดาห์|อาทิตย์)นี่/g, '$1นี้'],
  [/ไฟแนน(?:ซ์|ท์|ส์|ซ|ส)?/g, 'ไฟแนนซ์'],
  [/เช็ก/g, 'เช็ค'],
  [/ฮอต/g, 'hot'],
  [/เซลล์/g, 'เซลส์'],
  [/(\S)ไม(?:ครับ|คะ|ค่ะ)?$/, '$1ไหม'],
  ...QUICK,
]
// (v1.0.1600) คำนำ/คำลงท้ายสุภาพไม่มีผลกับความหมาย แต่ทำให้รูปแบบที่ขึ้นต้นด้วย "ใคร…" ไม่ตรง → ตัดออก
const POLITE_HEAD = /^(?:(?:ช่วย|รบกวน)\s*(?:บอก|ดู|เช็ค|หา|สรุป)?\s*(?:ให้)?\s*(?:หน่อย|ที)?\s*(?:ว่า)?|บอก\s*(?:ให้)?\s*หน่อย\s*(?:ว่า)?|อยาก\s*รู้\s*(?:ว่า)?|ขอ\s*ถาม\s*(?:หน่อย)?\s*(?:ว่า)?|ดู(?=\s*นัด))\s*/
const POLITE_TAIL = /\s*(?:(?:ให้)?\s*หน่อย)?\s*(?:ครับผม|ครับ|ค่ะ|คะ|จ้า|จ้ะ|(?<!มา|ถา|[ชธฒต])นะ)+$|\s*(?:ให้)?\s*หน่อย$/
// เว้นวรรคทุกคำแบบพิมพ์ทีละคำ — ต้องมีคำเชื่อมสั้นๆ อย่างน้อยครึ่งหนึ่ง (ไม่ต่อข้อความที่ระบบแปลงมาแล้ว เช่น "โทรแล้ว วิภา …")
const GLUE = /^(?:ที่|ยัง|ไม่|มี|ได้|กี่|คน|คัน|ไหม|บ้าง|ใคร|ของ|วัน|นี้|จะ|แล้ว|ให้|ไป|มา|ไหน|อะไร|เท่าไหร่|ต้อง|ใบ|รถ|ลูกค้า|จอง|โทร)$/
function joinSpaced(s) {
  const w = String(s).trim().split(/\s+/)
  return w.length >= 4 && w.every(x => /^[ก-๙]{1,7}$/.test(x)) && w.filter(x => GLUE.test(x)).length * 2 >= w.length ? w.join('') : s
}
// (v1.0.3160) ใช้กับ LINE ด้วย — คำพิมพ์เร็ว + เว้นวรรคทุกคำ
export function quickTypos(s) {
  let out = String(s ?? '')
  for (const [re, to] of QUICK) out = out.replace(re, to)
  out = joinSpaced(out)
  return out
}
function fixTypos(s) {
  let out = s
  // (v1.0.3160) "ลูกค้า ที่ ยัง ไม่ จอง" เว้นวรรคทุกคำ → ต่อกัน (คำไทยสั้นๆ ≥ 4 คำ)
  out = joinSpaced(out)
  for (const [re, to] of TYPO) out = out.replace(re, to)
  const t = out.replace(POLITE_HEAD, '').replace(POLITE_TAIL, '').trim()
  return t.length >= 6 ? t : out
}

// (v1.0.2872) ประโยคพูดของเซลส์ที่ LINE เข้าใจ → LAMI เข้าใจด้วย ("วิภาขอดาวน์ 25%" → "ผ่อน วิภา ดาวน์ 25%" · "ขอเบอร์วิภา" → "สรุปวิภา")
import { reminderToPlan } from './planPhrase.js'
import { parseSelfRemind } from './selfRemind.js'
import { ymdBangkok } from './format.js'
import { nameJoinFix, salesPhraseRewrite, quoteEdit } from './salesPhrase.js'
import { thaiMoney } from './thaiNumerals.js'
import { isRivalBrandQuestion } from './rivalBrands.js'
import { thaiCarWords } from './variantPick.js'
const LOOKUP = /^(?:(?:ขอ|เอา)\s*)?(?:เบอร์|ข้อมูล|แฟ้ม)(?:โทร(?:ศัพท์)?)?\s*(?:ของ|ลูกค้า)?\s*([^\s\d]{2,20}(?:\s+[^\s\d]{2,20})?)$|^(?:ค้น)?หา\s*(?:ลูกค้า)?\s+([^\s\d]{2,20})$/
export function lamiPhrase(s) {
  const m = s.match(LOOKUP), w = m && (m[1] || m[2])
  if (w && !/ไฟแนนซ์|แบงก์|ธนาคาร|ร้าน|โชว์รูม|ศูนย์|เซลส์|ลูกค้า|ทีม|รถ|บัญชี|เมนู|หน้า|ใคร|อะไร|ไหน|วันนี้|เดือน|^ซ้ำ|^ผิด|^หาย|^ไม่|^ที่|^ยัง|^ขาด|^ราคา|^เก่า|^ใหม่|^ล่าสุด|^แพง|^ถูก|สุด$/.test(w)) return `${w}ถึงไหนแล้ว`
  if (/(?<!\d)0\d{1,2}[- ]?\d{3}[- ]?\d{3,4}(?!\d)/.test(s) && /^(?:มี)?ลูกค้า\s*(?:ใหม่|walk\s*-?\s*in|วอล์?คอิน|เข้าร้าน)/i.test(s)) return s.replace(/^(?:มี)?ลูกค้า\s*(?:ใหม่|walk\s*-?\s*in|วอล์?คอิน|เข้าร้าน)\s*(?:ชื่อ)?\s*/i, 'ลูกค้าใหม่ ')
  // (v1.0.2910)
  if (/เทิร์น/.test(s) && /ยังไม่(?:ได้)?\s*(?:ตี|ประเมิน|ให้|เสนอ)\s*ราคา/.test(s)) return 'รถเทิร์นค้างประเมินกี่คัน'
  if (/รถ/.test(s) && /ถึงแล้ว|มาแล้ว|เข้าแล้ว/.test(s) && /ยังไม่(?:ได้)?\s*นัด\s*(?:วัน)?\s*(?:มา)?\s*(?:รับ|ส่ง)/.test(s)) return 'ใครยังไม่นัดส่งมอบ'
  if (/^ขอดูใบจอง/.test(s)) return s.replace(/^ขอดู/, 'เปิด')
  // (v1.0.2898) "วิภาทดลองขับ S05 max พรุ่งนี้ 10 โมง" = นัดทดลองขับ (มีเวลา ไม่ใช่คำถาม/ผลที่ขับแล้ว)
  { const td = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ขอ|จะ|อยาก)?\s*(?:มา)?\s*(?:ทดลองขับ|เทสไดร์ฟ)\s*(.*(?:โมง|ทุ่ม|บ่าย|เที่ยง|\d{1,2}[:.]\d{2}).*)$/)
    if (td && !/ใคร|ลูกค้า|กี่|บ้าง|ไหม|มั้ย|แล้ว|เมื่อ|เลื่อน|ยกเลิก|คิว|^(?:นัด|ขอ|ผล|มี|ตาราง|วันนี้|พรุ่งนี้)/.test(s)) return `นัดทดลองขับ ${td[1]} ${td[2]}` }
  if (/^[^\s\d]{2,20}\s*มี\s*งาน\s*ค้าง\s*(?:อะไร|กี่\S+)?\s*(?:บ้าง)?$/.test(s) && !/^(?:ฉัน|ผม|หนู|เรา|ใคร|วันนี้|ร้าน|ทีม|ฝ่าย|ตอนนี้)/.test(s)) return 'ทีมวันนี้เป็นไง' // (v1.0.2911) งานค้างรายเซลส์ = สรุปงานของทีมรายคน
  const qe = quoteEdit(s); if (qe) return `แก้ใบเสนอ${qe[1]} ${qe[2]}` // (v1.0.2897)
  if (/^เลื่อนส่งมอบ.{2,30}(?:ไป|เป็น).*(?:\d|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์|พรุ่งนี้|มะรืน)/.test(s)) return s // (v1.0.2973) มีวันแล้ว = ลงวันในใบจอง ไม่ใช่แค่จด
  if (/^(?:มี)?ลูกค้า\s*(?:ของ)?\s*(?:ฉัน|ผม|หนู|เรา)\s*(?:ที่)?\s*(?:ต้อง|ควร)\s*(?:โทร|ตาม|ติดต่อ)\s*(?:หา)?\s*(?:วันนี้)?\s*(?:มีใคร)?\s*(?:บ้าง)?$/.test(s)) return 'วันนี้ควรโทรหาใคร' // (v1.0.3127)
  if (isRivalBrandQuestion(s)) return s // (v1.0.3116) "คู่แข่งหลักคือใคร" ไม่ใช่ค้นชื่อลูกค้า
  const r = salesPhraseRewrite(s)
  if (r === 'ยังไม่ยื่นไฟแนนซ์') return 'ใบจองที่ยังไม่ได้ยื่นไฟแนนซ์' // (v1.0.3116) เดิมตอบรายการรอผลไฟแนนซ์ (ยื่นแล้ว) ซึ่งตรงข้ามกับที่ถาม
  if (r && /^หา /.test(r)) return `ข้อมูล${r.slice(3)}` // (v1.0.2888)
  if (r && r.length >= 6) return r
  // (v1.0.2881) "พรุ่งนี้โทรวิภา 10 โมง" / "วิภาจะมาดูรถเสาร์นี้" → การ์ดนัด (LINE เข้าใจอยู่แล้ว)
  const v = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:จะ|นัด)\s*(?:เข้า)?มา\s*(?:ดูรถ|โชว์รูม|ที่ร้าน|ร้าน)\s*((?:วันนี้|พรุ่งนี้|มะรืน|(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)|วันที่).*)$/)
  if (v && !/ใคร|ลูกค้า|กี่|บ้าง|ไหม|มั้ย/.test(s)) return `นัด ${v[1]} ${v[2]} ดูรถ`
  if (/^พรุ่งนี้\s*(?:ฉัน|ผม|หนู|เรา)?\s*(?:ต้อง|ควร)?\s*(?:โทร|ตาม|ติดตาม)(?:หา)?\s*ใคร(?:บ้าง)?$/.test(s)) return 'งานพรุ่งนี้'
  return reminderToPlan(s) || s
}

// (v1.0.2927) "จดไว้ว่าต้องสั่งฟิล์ม" / "เตือนพรุ่งนี้ 9 โมง ส่งเอกสาร" = งานส่วนตัว ใช้คำเดิมทั้งประโยค
const isSelfRemind = q => !!parseSelfRemind(q, ymdBangkok(new Date()))
// (v1.0.2993) "ซื้อสดใช้เอกสารอะไร" มีคำตอบพร้อมส่งอยู่แล้ว — เดิมถูกแปลงเป็น "ซื้อสดขาดเอกสารอะไร" แล้วหาคำตอบไม่เจอ
// (v1.0.3202) "พี่ ยอดวันนี้ค้าบ" / "แอดมิน สต็อก S07 เหลือกี่คัน" / "…ครับ 🙏" — ตัดคำเรียก/คำลงท้ายก่อนอ่านคำถาม
const stripAddress = q => /\n/.test(String(q ?? '').trim()) ? q : String(q ?? '').trim()
  .replace(/^(?:(?:พี่|แอดมิน|admin|บอท|bot)\s+|(?:น้อง\s*)?(?:ลามิ|lami)\s*[,:]?\s*|รบกวน(?:หน่อย)?\s*)/i, '')
  .replace(/(?:\s*(?:ค้าบ|คับ|ครับผม|ครับ|ค่ะ|คะ|(?<![ก-๙])ค่า|(?<!ห)น้า|จ้า|จ้ะ|นะคะ|นะครับ)|\s*[🙏😊👍!~]+|\s*\.{2,})+\s*$/u, '').trim() || String(q ?? '').trim()
// (v1.0.3203) "มาลีเลือกสียัง" = ถามสีที่ลูกค้าเลือก · "มาลีเทิร์นหรือยัง" = ถามรถเก่า
const custYetAsk = q => String(q).replace(/^((?:คุณ)?[ก-๙]{2,15}?)\s*(?:เลือก|อยากได้)สี\s*(?:(?:หรือ|แล้ว|ได้)\s*)?ยัง$/, '$1เลือกสีอะไร').replace(/^((?:คุณ)?[ก-๙]{2,15}?)\s*(?:เทิร์น|เทรด)\s*(?:(?:หรือ|แล้ว|ได้)\s*)?ยัง$/, '$1เทิร์นรถอะไร')
export const normalizeQuery = q0 => { const q = custYetAsk(stripAddress(q0)); return isSelfRemind(q) || howtoAsk(q) ? String(q).trim() : lamiPhrase(nameJoinFix(normalizeWords(q))) }
// ข้อความที่จดเก็บไว้ ใช้คำเดิมของคนพิมพ์
const noteText = q => /^\s*(?:จด|บันทึก|โน้ต|note|แจ้ง|ประกาศ|ตอบ)/i.test(String(q ?? ''))
function normalizeWords(q) {
  // (v1.0.1615) เลขไทย ๐–๙ → 0–9 ก่อนจับรูปประโยค ("ค้างเกิน ๓๐ วัน" · "S๐๗")
  const s = noteText(q) ? thaiCarWords(fixTypos(String(q ?? '').replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0E50)))) : thaiMoney(thaiCarWords(fixTypos(String(q ?? '').replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0E50)))))
  if (!ANY.test(s)) return s
  let out = s
  for (const [re, th] of MAP) out = out.replace(re, ` ${th} `)
  out = out.replace(/\s+/g, ' ').trim()
  // "ยอดจอง ยอดขาย" ซ้อนกันจากการแปลงคำติดกัน → เหลือคำเดียว
  return out.replace(/(ยอด(?:จอง|ขาย)) ยอด(?:จอง|ขาย)/g, '$1')
}
