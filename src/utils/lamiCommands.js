// (v1.0.1031) LAMI "สั่งงานได้จริง" — พิมพ์สั่งเป็นประโยค เช่น
//   "นัดสมชายพรุ่งนี้ 10 โมง โทรคุยเรื่องไฟแนนซ์"  → 📅 นัดติดตามสมชาย 11/11/2569 10:00 (กด ✅ ทำเลย ครั้งเดียว)
//   "มานี hot" / "ปรับ ปิติ เป็น warm"              → 🔥 เปลี่ยนความสนใจ
//   "นัดลองขับ ดวงใจ เสาร์นี้บ่าย 2"                → 🚗 เปิดฟอร์มนัดลองขับที่กรอกให้แล้ว
//   "โทรหา สมหญิง"                                 → 📞 โทร
//   "ลีดใหม่ สมศักดิ์ 0812345678 สนใจ S07"          → ➕ เปิดฟอร์ม Lead ที่กรอกชื่อ/เบอร์/รุ่นให้แล้ว
//   "โทรหาสมชายแล้ว สนใจผ่อน 0%" / "มานี ไม่รับสาย"    → ✅ บันทึกว่าติดต่อแล้ว ปิดนัดที่ถึงกำหนด แล้วเสนอนัดถัดไป
//   "สมชาย จองแล้ว" / "เปิดใบจอง มานี"               → 📝 เปิดหน้าลูกค้าพร้อมฟอร์มสร้างใบจอง (ยังต้องกรอกเงินจองเอง)
//   "จด สมชาย ชอบสีขาว รอโบนัสสิ้นปี"                → 📝 บันทึกลงไทม์ไลน์ลูกค้า
// ตัดสินใจในเครื่องล้วน (ไม่ต้องรอ AI · ใช้ได้แม้ AI ไม่ว่าง) ทำเฉพาะลูกค้าที่ผู้ใช้มองเห็นอยู่แล้ว
import { parseNameHandoff, parseUrgentCommand, parsePlainHandoffCommand } from '../../workers/handoffAck.js'
import { colorSaid, carSaid } from './quickBooking.js'
import { splitInterest, carWanted, variantWord, wantedPrice } from './carWanted.js'
import { contactNote } from './contactSync.js'
import { parseRenameCmd, renamedOf, RENAME_SHEET_NOTE } from './renameCmd.js'
import { englishShorthand } from './englishShorthand.js'
import { custAsk } from './custAsk.js'
import { parseClaimRequest, CLAIM_LABEL, requestNotice } from './leaveNotice.js'
import { parseApptCmd, runApptCmd, openApptsOf } from './apptCmd.js'
import { parseSelfRemind, remindTask, remindWhen } from './selfRemind.js'
import { parseCarChange, carChangeText } from './carChange.js'
import { parseGiftCmd, giftText } from './giftForm.js'
import { openBookingsOf } from './bookingMatch.js'
import { parseServiceSet, serviceSetPlan, serviceSetText } from './serviceSet.js'
import { complaintFromStory, complaintRecord } from './docComplaint.js'
import { isAskingAbout } from './salesPhrase.js'
import { splitNameFirst, nameFirstDeliveryStory, parsePrefCmd, parseTradeInPrice, parseTradeInResult, parseTradeInCmd } from './namePhrase.js'
import { finAmountFromText, typedLoanPatch, shortLoanLine } from './shortLoan.js'
import { parseCustFacts, noBirth, factsIn, factsLabel, PROFILE } from './custFacts.js'
import { parseOccupationCmd, parseFinApplyCmd, finResultFromText, finSubmitFromText, bankNamed, bankResults } from './finDocList.js'
import { parsePaySpec } from './payQuestions.js'
import { mentionedCustomers } from './aiActions.js'
import { suggestNextDue, callbackDay, spanToDays } from './nextFollowup.js'
import { dmy, ymdBangkok } from './format.js'
import { detectLeadIntent } from './searchIntent.js'

// คำไทยต้องมี เป็น/ลูกค้า นำหน้า — กัน "เย็นนี้/ตอนเย็น/4 โมงเย็น" (เวลา) ถูกอ่านเป็น Cold
// (v1.0.2064) "วิภาสนใจมาก"/"ร้อนมาก" = hot · "ไม่ค่อยสนใจ"/"สนใจน้อย"/"เย็นลง" = cold (เหมือน LINE)
const TEMP = [[/ไม่ค่อยสนใจ|สนใจน้อย|เย็นลง|เย็นแล้ว|cold|❄|(?:เป็น|ลูกค้า)\s*เย็น/i, 'cold', '🔵 Cold'], [/hot|🔥|ร้อนมาก|สนใจมาก|(?:เป็น|ลูกค้า)\s*ร้อน/i, 'hot', '🔴 Hot'], [/warm|(?:เป็น|ลูกค้า)\s*อุ่น/i, 'warm', '🟡 Warm']]
const NEW_LEAD = /^(?:เพิ่ม\s*(?:ลีด|lead|ลูกค้า)|ลีดใหม่|lead\s*ใหม่|ลูกค้าใหม่|new\s*lead|\+\s*lead)/i
export const WHEN = /\d{1,2}\s*(?:ม\.\s?ค|ก\.\s?พ|มี\.\s?ค|เม\.\s?ย|พ\.\s?ค|มิ\.\s?ย|ก\.\s?ค|ส\.\s?ค|ก\.\s?ย|ต\.\s?ค|พ\.\s?ย|ธ\.\s?ค|มกรา|กุมภา|มีนา|เมษา|พฤษภา|มิถุนา|กรกฎา|สิงหา|กันยา|ตุลา|พฤศจิกา|ธันวา)|วันนี้|หลังปีใหม่|ปีหน้า|พรุ่งนี้|มะรืน|สัปดาห์|อาทิตย์หน้า|วันอาทิตย์|อาทิตย์นี้|เดือน|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|\d+\s*วัน|\d{1,2}\s*\/\s*\d|โมง|ทุ่ม|บ่าย|เย็นนี้|เช้า|\d{1,2}[:.]\d{2}/
const fullName = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'

// เวลาในประโยค → 'HH:MM' 24 ชม. ('' ถ้าไม่ได้บอก) · "บ่าย 2" = 14:00 · "2 ทุ่ม" = 20:00 · "10 โมง" = 10:00
// เลขไทย/คำอ่านตัวเลข → เลขอารบิก เฉพาะที่ติดกับคำบอกเวลา (พิมพ์ด้วยเสียงมักได้ "บ่ายสองโมง" / "สิบโมงครึ่ง")
export { thaiNumerals } from './thaiNumerals.js'
import { thaiNumerals } from './thaiNumerals.js'

export function timeIn(q) {
  const t = thaiNumerals(q)
  let m = t.match(/(?<!\d)([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d)/)
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`
  m = t.match(/บ่าย\s*(\d{1,2})(?:\s*โมง)?(?:\s*ครึ่ง)?/)
  if (m && +m[1] >= 1 && +m[1] <= 5) return `${12 + +m[1]}:${/ครึ่ง/.test(m[0]) ? '30' : '00'}`
  m = t.match(/(\d{1,2})\s*ทุ่ม(\s*ครึ่ง)?/)
  if (m && +m[1] >= 1 && +m[1] <= 5) return `${18 + +m[1]}:${m[2] ? '30' : '00'}`
  m = t.match(/(\d{1,2})\s*โมง(?:เช้า|เย็น)?(\s*ครึ่ง)?/)
  if (m) {
    let h = +m[1]
    if (/โมงเย็น/.test(m[0]) && h < 7) h += 12
    else if (h >= 1 && h <= 6 && !/เช้า/.test(m[0])) h += 12 // "4 โมง" = 16:00 (เวลาทำงานโชว์รูม)
    if (h <= 23) return `${String(h).padStart(2, '0')}:${m[2] ? '30' : '00'}`
  }
  if (/เที่ยง(?!คืน)/.test(t)) return '12:00'
  return ''
}

// ข้อความโน้ต = ประโยคที่ตัดคำสั่ง (จด/โน้ต/บันทึกว่า) และชื่อลูกค้าออก
export function noteText(s, c) {
  let t = String(s || '').replace(/^(?:ช่วย\s*)?(?:จด(?:ไว้|โน้ต)?|โน้ต|note|บันทึก(?:ว่า|โน้ต)?)\s*(?:ว่า|ไว้)?\s*/i, '')
  for (const n of [[c.firstName, c.lastName].filter(Boolean).join(' '), c.firstName, c.nickname].filter(x => x && String(x).length >= 2)) {
    const i = t.indexOf(n)
    if (i >= 0 && i < 12) { t = (t.slice(0, i) + t.slice(i + n.length)); break }
  }
  return t.replace(/^\s*(?:คุณ|ลูกค้า)?\s*[:\-–,]?\s*(?:ว่า)?\s*/, '').trim().slice(0, 500)
}

// (v1.0.1034) "สั่งอะไรได้บ้าง" → ตอบทันทีพร้อมตัวอย่างจากชื่อลูกค้าจริง (ไม่ต้องรอ AI)
export function isCommandHelp(q) {
  return /สั่ง(?:งาน)?(?:อะไร|ไร)ได้|สั่ง(?:งาน)?ยังไง|สั่ง(?:งาน)?อย่างไร|วิธีสั่ง|ทำอะไรให้ได้บ้าง|ช่วยอะไรได้บ้าง|คำสั่ง(?:มี)?อะไร|(?:ดู)?คำสั่งทั้งหมด|(?:lami|ลามิ|ลามี่|คุณ|เธอ|ai)\s*(?:ทำ|ช่วย)อะไร(?:ให้)?ได้|^(?:ทำ|ช่วย)อะไร(?:ให้)?ได้(?:บ้าง)?$|ถามอะไรได้(?:บ้าง)?|ใช้(?:lami|ลามิ)?(?:ยังไง|อย่างไร)$|วิธีใช้\s*(?:lami|ลามิ)/i.test(String(q || ''))
}
// ชื่อตัวอย่างจากลูกค้าจริง: ลูกค้า Hot ก่อน · ชื่อสั้นคำเดียว (ไม่ใช่ "ลูกค้า…")
export function exampleName(list = []) {
  const ok = x => x && !x.isLost && !x.deleted && /^[ก-๙A-Za-z]{2,10}$/.test(String(x.firstName || '')) && !/^ลูกค้า/.test(x.firstName)
  return (list.find(x => ok(x) && x.temperature === 'hot') || list.find(ok))?.firstName || 'สมชาย'
}
// (v1.0.1100) คำตอบสั้นสำหรับ "LAMI ทำอะไรได้บ้าง" — ฉบับเต็ม (ยาวมากบนมือถือ) ดูได้ด้วย "ดูคำสั่งทั้งหมด"
export const isFullHelp = q => /ทั้งหมด|ครบทุก|ฉบับเต็ม|ละเอียด/.test(String(q || ''))
export function commandHelpBrief(n = 'สมชาย') {
  return {
    text: [
      '🪄 LAMI ช่วยได้ 2 แบบ — พิมพ์หรือพูดเป็นประโยคธรรมดาได้เลย',
      '✅ สั่งงาน (กด ✅ ทำเลย ครั้งเดียวจบ)',
      `• "นัด${n}พรุ่งนี้ 10 โมง" · "${n} hot" · "${n} ไม่รับสาย"`,
      `• "จด ${n} ชอบสีขาว" · "${n} จองแล้ว" · "ลีดใหม่ สมศักดิ์ 0812345678 สนใจ S07"`,
      '❓ ถามข้อมูลจริงได้ทันที',
      '• งาน: "วันนี้มีอะไรบ้าง" · "วันนี้ควรโทรหาใคร"',
      '• ยอด: "ยอดเดือนนี้เป็นไง" · "ค่าคอมเดือนนี้เท่าไหร่"',
      `• ลูกค้า: "ลูกค้า hot มีใครบ้าง" · "${n}ถึงไหนแล้ว"`,
      '• ใบจอง: "ใครรอไฟแนนซ์" · "นัดส่งมอบสัปดาห์นี้มีใครบ้าง"',
      '• รถ: "S07 สีขาวมีไหม" · "ราคา AION V เท่าไหร่" · "ผ่อน S07 เดือนละเท่าไหร่"',
      '💡 พิมพ์หรือแตะ "ดูคำสั่งทั้งหมด" เพื่อดูตัวอย่างครบทุกหมวด',
    ].join('\n'),
    next: ['วันนี้มีอะไรบ้าง', 'วันนี้ควรโทรหาใคร', 'ดูคำสั่งทั้งหมด'],
  }
}
export function commandHelpText(n = 'สมชาย') {
  return [
    '🪄 พิมพ์หรือพูดสั่งเป็นประโยคได้เลย แล้วกด ✅ ทำเลย ครั้งเดียวจบ:',
    `• 📅 นัด: "นัด${n}พรุ่งนี้ 10 โมง" · "ทักไลน์${n}ศุกร์นี้บ่ายสอง"`,
    `• ✅ ติดต่อแล้ว: "โทรหา${n}แล้ว สนใจผ่อน 0%" · "${n} ไม่รับสาย" (ปิดนัดที่ถึงกำหนด + เสนอนัดถัดไป)`,
    `• 🔥 ความสนใจ: "${n} hot" · "${n} hot นัดพรุ่งนี้ 10 โมง" (นัด + ปรับในคำสั่งเดียว)`,
    `• 📝 จดโน้ต: "จด ${n} ชอบสีขาว รอโบนัส"`,
    `• 🚗 ลองขับ: "นัดลองขับ ${n} เสาร์บ่าย 2"`,
    `• 📝 จอง: "${n} จองแล้ว" (เปิดฟอร์มจองที่กรอกชื่อ/รุ่นให้)`,
    `• 🧾 ใบจอง: "${n} ตัดตัวเลขแล้ว" · "${n} ส่งมอบแล้ว" · "${n} ไฟแนนซ์ผ่าน" · "${n} รถมาแล้ว" · "${n} ถอนจอง" (เปิดใบจองแล้วเปลี่ยนสถานะให้)`,
    '• ➕ ลูกค้าใหม่: "ลีดใหม่ สมศักดิ์ 0812345678 สนใจ S07"',
    '• 👥 ทีละหลายคน: "นัดโทรลูกค้า hot ทุกคนพรุ่งนี้ 10 โมง" · "นัดลูกค้าที่เงียบเกิน 7 วันทั้งหมด พรุ่งนี้" (กด ✅ ทำทั้งหมด ครั้งเดียว)',
    `• 🚗 วันส่งมอบ: "นัดส่งมอบ${n} ศุกร์นี้ 10 โมง" · "เลื่อนส่งมอบ${n}ไป 20/11"`,
    `• 📅 เลื่อน/ยกเลิกนัด: "เลื่อนนัด${n}ไปศุกร์ 10 โมง" · "ยกเลิกนัด${n}"`,
    `• 📞 โทร: "โทรหา ${n}"`,
    `• 📄 ใบเสนอราคา/LINE: "ทำใบเสนอราคาให้${n} S07" · "ส่งไลน์หา${n}" · "${n}มาโชว์รูมแล้ว" · "${n}ทดลองขับแล้ว"`,
    `• ✏️ แก้ข้อมูลลูกค้า: "${n}เบอร์ 0812345678" · "${n}สนใจ AION V" · "${n}เสียดีล ซื้อยี่ห้ออื่น" · "มอบ${n}ให้เซลส์ สอง"`,
    `• 👤 ถามถึงลูกค้า: "${n}ถึงไหนแล้ว" · "สรุป${n}" (ขั้น ความสนใจ ติดต่อล่าสุด นัดถัดไป ใบจอง + คำแนะนำ)`,
    '• ☀️ งานวันนี้: "วันนี้มีอะไรบ้าง" · "สรุปวันนี้" (นัดวันนี้ เลยกำหนด ส่งมอบ ลีดใหม่ + ปุ่มถามต่อ)',
    '• 📊 ยอดขาย: "ยอดเดือนนี้เป็นไง" · "ถึงเป้าหรือยัง" · "เซลส์คนไหนขายดีสุด" · "ยอดเดือนก่อนเป็นไง" · "ยอดเดือนนี้ของสมชาย" · "ยอดจองวันนี้" · "รถรุ่นไหนขายดีสุดเดือนนี้" · "ปีนี้ขายได้กี่คัน" · "ยอดไตรมาสนี้" · "ใครถอนจองเดือนนี้" · "เซลส์คนไหนยังไม่มีใบจองเดือนนี้" · "ไฟแนนซ์ไหนอนุมัติเยอะสุด" (ส่งมอบ จองใหม่ เทียบเดือนก่อน เป้า อันดับ)',
    '• 📆 สรุปช่วงเวลา: "ยอดวันนี้" · "สรุปสัปดาห์นี้" · "เดือนไหนขายดีสุด" · "ใครจองเดือนนี้บ้าง" · "เงินจองที่ร้านถืออยู่" · "ลูกค้า VIP มีใครบ้าง" · "ดอกเบี้ยไฟแนนซ์เท่าไหร่" (พิมพ์อังกฤษปนได้ เช่น booking today)',
    '• 🗓️ งานล่วงหน้า: "พรุ่งนี้มีอะไรบ้าง" · "สัปดาห์นี้มีอะไรบ้าง" (นัดติดตาม + นัดส่งมอบรายวัน)',
    '• 🎪 เวรบูธ/เอกสาร: "บูธสัปดาห์นี้ใครเข้ากะ" · "ใครรอเซ็นสัญญา" · "ลูกค้าที่ต้องโทรตามเอกสาร" · "รถที่ตัดแล้วยังไม่ส่งมอบ"',
    '• 📝 ค้นโน้ต: "ลูกค้าที่รอโบนัส" · "ใครบอกว่าแพง" · "หาโน้ต สีขาว"',
    `• 🔄 รถเทิร์น/เบอร์: "${n}มีรถเก่ามาเทิร์น" · "เปลี่ยนเบอร์${n}เป็น 0812345678"`,
    '• 📋 ช่องใน Sheet: "ใบจองที่ยังไม่ได้ allocate" · "ใครยังไม่ได้แจ้งประกัน" · "ใครยังไม่ได้สายชาร์จ" · "ใครควรโทรหลังส่งมอบ" · "QR ลีดของฉัน"',
    '• 💰 รายได้/ค่าคอม: "ค่าคอมเดือนนี้เท่าไหร่" · "รายได้เดือนก่อน" (รวมจากตัวเลขที่กรอกตอนส่งมอบ)',
    '• 👥 งานของทีม (หัวหน้า): "ทีมวันนี้เป็นไง" · "ใครมีนัดค้างเยอะสุด" (นัดเลยกำหนด/วันนี้ ลูกค้า HOT ไม่มีนัด รายเซลส์)',
    '• 🚙 สต็อก: "S07 สีขาวมีไหม" · "มีรถอะไรพร้อมขาย" · "รถค้างสต็อกนานมีคันไหน" (แยกรุ่น/สี จากสต็อกจริง)',
    '• 🧮 ค่างวด: "S07 ดาวน์ 20% ผ่อน 60 งวดเท่าไหร่" · "ผ่อน AION V เดือนละเท่าไหร่" · "ราคา 899,000 ดาวน์ 25% 72 งวด"',
    '• 🚗 ราคา/สเปครถ: "ราคา AION V เท่าไหร่" · "S05 วิ่งได้กี่กิโล" · "เทียบ AION V กับ S07"',
    '• 🔎 แนะนำรถ: "รถไฟฟ้าไม่เกิน 1 ล้าน" · "SUV 7 ที่นั่ง งบ 1.2 ล้าน"',
    '• 📅 งานประจำวัน: "นัดทดลองขับวันนี้มีใครบ้าง" · "ลูกค้าทัก LINE รอตอบไหม" · "งานที่เลยกำหนดมีอะไรบ้าง" · "walk in วันนี้กี่คน" · "ร้องเรียนค้างไหม" · "ลูกค้าใหม่เดือนนี้กี่คน" · "ลูกค้าจากเฟสบุ๊คเดือนนี้กี่คน" · "ลูกค้าที่ทดลองขับแล้วยังไม่จอง" · "ลูกค้าที่นัดแล้วไม่มา" · "ลูกค้าของฉันมีกี่คน" · "ลูกค้าคนไหนมีโอกาสปิดสูงสุด" · "ลูกค้าที่ยังไม่มีเบอร์โทร" · "ลูกค้าที่ส่งมอบเดือนที่แล้ว" · "เมื่อวานมีอะไรเกิดขึ้นบ้าง" · "ลูกค้าที่ควรขอให้แนะนำเพื่อน" · "ออกบูธครั้งไหนได้ลีดเยอะสุด" · "แคมเปญไหนได้ลูกค้าเยอะสุด" · "ลูกค้าที่ยังไม่มีผู้ดูแล" · "เสียดีลเดือนนี้กี่ราย" · "ลูกค้าคนไหนยังไม่ได้ทดลองขับ" · "ลูกค้าคนไหนคุยนานแล้วยังไม่ปิด" · "ใครจองรุ่น S05 บ้าง" · "นัดส่งมอบสัปดาห์หน้ามีใครบ้าง" · "อัตราปิดการขายเดือนนี้" · "ใครมีรถเก่ามาเทิร์น" · "ลูกค้าที่ไม่ได้รับสายมีใครบ้าง" · "เซลส์คนไหนมีลูกค้า hot เยอะสุด" · "รถคันไหนยังไม่ได้ทำ PDI" · "รถรุ่นไหนเหลือน้อย" · "รถที่กำลังจะมาถึงมีกี่คัน" · "ใครลางานวันนี้" · "ค่าใช้จ่ายเดือนนี้เท่าไหร่" · "กำไรเดือนนี้เท่าไหร่" · "ความพึงพอใจลูกค้าเดือนนี้" · "ลูกค้าคนไหนให้คะแนนต่ำ"',
    '• 🗂 งานออฟฟิศ: "บิลที่ต้องจ่ายอาทิตย์นี้" · "สัญญาไหนใกล้หมด" · "ดีลองค์กรมีอะไรบ้าง" · "รีวิวที่ยังไม่ได้ตอบ" · "ผลโฆษณาเดือนนี้"',
    '• 🔧 ศูนย์บริการ: "รถเข้าศูนย์วันนี้กี่คัน" · "อะไหล่ไหนใกล้หมด" · "รายได้ศูนย์บริการเดือนนี้" · "เคลมประกันค้างกี่เรื่อง" · "งานซ่อมค้างอยู่กี่งาน" · "เตือนเข้าศูนย์เดือนนี้มีใครบ้าง"',
    '• 🛡 ประกัน: "ลูกค้าที่ประกันจะหมดเดือนนี้" · "พ.ร.บ. ใกล้หมดมีใครบ้าง" · "รับประกันรถคันไหนใกล้หมด"',
    '• 📄 ใบเสนอราคา: "ใบเสนอราคาค้างอยู่กี่ใบ" · "ใบเสนอราคาไหนใกล้หมดอายุ"',
    '• 🎁 โปร: "โปรเดือนนี้มีอะไรบ้าง" · "S07 มีโปรอะไร" · "โปรไหนใกล้หมด"',
    '• 📝 ถามหาใบจอง: "ใบจองค้างกี่ใบ" · "รอเบิกรถมีใครบ้าง" · "ได้รถแล้วรอสั่งแต่งกี่คัน" · "ใครรอไฟแนนซ์" · "ใครรอรถ" · "ใครยังไม่นัดส่งมอบ" · "ใบจองไหนค้างนานสุด" · "ใบจองไหนยังไม่มีเลขตัวถัง" · "ใครยังไม่วางมัดจำ"',
    '• 🛰️ ประสานงานฝ่าย: "ค้างที่ฝ่ายไหน" · "งานค้างฝ่ายการเงิน" · "งานฝ่ายฉัน" · "คันไหนส่งมอบไม่ทัน" · "ฝ่ายไหนรับเรื่องช้า" · "ประชุมเช้า"',
    '• 🔮 คาดการณ์ & ข้อมูลช่วยขาย: "คาดการณ์เดือนนี้" · "เดือนนี้จะส่งมอบได้กี่คัน" · "ทดลองขับแล้วจองจริงกี่ %" · "ควรโทรช่วงไหน" · "โทรเร็วช่วยปิดการขายไหม" · "รุ่นไหนคนสนใจเยอะสุด" · "ใบจองไหนเสี่ยงถอน" · "ส่วนลดเฉลี่ยเท่าไหร่" (ส่วนลดเฉพาะเจ้าของ/ผู้จัดการ · ข้อมูลไม่พอจะบอกตรงๆ ไม่เดา)',
    '• 📊 แยกตามกลุ่ม: "ยอดขายแยกตามรุ่นปีนี้" · "ลูกค้าแยกตามจังหวัด" · "ใบจองแยกตามสีเดือนนี้" (กดเปิดเป็นกราฟได้)',
    '• 🔎 ถามหารายชื่อ: "ลูกค้า hot มีใครบ้าง" · "ใครเงียบเกิน 7 วัน" · "ใครยังไม่มีนัด" · "ลูกค้าสนใจ S05 มีใครบ้าง"',
    '',
    '💡 ในหน้าลูกค้า ใช้ช่อง 🪄 สั่งเร็ว ได้โดยไม่ต้องพิมพ์ชื่อ · กด Ctrl K แล้วพิมพ์คำสั่งเดียวกันก็ได้',
  ].join('\n')
}

// บอกแต่เวลาให้โทรกลับ ไม่บอกวัน
const isCallback = (s, time) => time && /โทร\s*(?:กลับ|ใหม่|อีก|หา)|นัดโทร/.test(s) && !/พรุ่งนี้|มะรืน|สัปดาห์|เดือน|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์|\d\s*วัน|\d\s*\/\s*\d|วันที่/.test(s)

// (v1.0.2872) "วิภาจ่ายมัดจำแล้ว" / "วิภาขอลดอีก 5000" ไม่ตรงคำสั่งไหน = เล่าเรื่องลูกค้า → จดโน้ตที่แฟ้ม (เหมือน LINE) · ชื่อซ้ำหลายคน = ไม่เดา
function storyNote(s, hits) {
  const st = splitNameFirst(s, hits)
  if (!st || st.many || isAskingAbout(st.rest)) return [] // (v1.0.2894) คำถาม → ให้ตัวตอบ/AI ตอบ ไม่ใช่จด
  // (v1.0.2915) "มาลีเปลี่ยนเป็นตัวท็อป" → เปลี่ยนรุ่นย่อยที่สนใจ
  const vw = variantWord(st.rest), was = String(st.c.interestedModel || '').trim()
  if (was && /ท็อป|ทอป|เริ่มต้น|ล่าง|ถูกสุด|แพงสุด|max|plus|lite|pro|long|premium|ultra|standard/i.test(vw)) return [{ kind: 'model', customer: st.c, model: `${was} ${vw}`, label: `🚗 ${[st.c.firstName, st.c.lastName].filter(Boolean).join(' ')} สนใจ ${was} ${vw}`, desc: `เดิม ${carWanted(st.c)}` }]
  const slip = /(?:โอน|จ่าย|วาง|ชำระ)\S{0,12}แล้ว|(?:วาง|โอน|จ่าย)(?:เงิน)?(?:จอง|มัดจำ|ดาวน์)\s*[\d,]{3,}/.test(st.rest) && !/ไม่/.test(st.rest)
  const cpl = complaintFromStory(st.rest) // (v1.0.2874) เรื่องร้องเรียน → เปิดในหน้าเรื่องร้องเรียนด้วย
  return [{ kind: 'note', story: true, ...(cpl ? { complaint: cpl } : {}), customer: st.c, text: st.rest.slice(0, 300), type: 'internal', label: `📝 จดไว้ที่ ${[st.c.firstName, st.c.lastName].filter(Boolean).join(' ')}`, desc: st.rest.slice(0, 60) + (cpl ? ' · 📢 เปิดเรื่องร้องเรียนให้ด้วย' : slip ? ' · 📸 มีรูปสลิป โยนให้ AI ระบบใส่ในใบจองให้' : /ไม่(?:ค่อย)?พอใจ|ร้องเรียน|บ่น|โวย|โกรธ|ตำหนิ/.test(st.rest) ? ' · ⚠️ โทรดูแลลูกค้าภายในวันนี้' : '') }]
}

// q = ประโยคที่พิมพ์ · customers = ลูกค้าที่ผู้ใช้เห็น · คืนรายการคำสั่งที่ทำได้ (ว่าง = ไม่ใช่คำสั่ง ให้ AI ตอบตามปกติ)
const DEPT_TH = { finance: 'การเงิน', stock: 'สต็อก', admin: 'ธุรการ', prep: 'เตรียมส่งมอบ', registration: 'ทะเบียน' }
export function parseLamiCommand(q, customers = [], today) {
  // (v1.0.3201) "พี่ เบิกค่าน้ำมัน 500" / "น้องลามิ ขอลา…" / "…ค้าบ 🙏" — ตัดคำเรียก/คำลงท้ายก่อน (แบบเดียวกับ LINE)
  if (typeof q === 'string' && !/\n/.test(q.trim())) {
    const t2 = q.trim()
      .replace(/^(?:(?:พี่|แอดมิน|admin|บอท|bot)\s+|(?:น้อง\s*)?(?:ลามิ|lami)\s*[,:]?\s*|รบกวน(?:หน่อย)?\s*|ช่วย(?=นัด|ลา|ขอ|เบิก|บันทึก|จด|เลื่อน|ยกเลิก|ปิด|ลง)\s*)/i, '')
      .replace(/(?:\s*(?:ค้าบ|คับ|ครับผม|(?<![ก-๙])ค่า|(?<!ห)น้า|จ้า|จ้ะ|นะคะ|นะครับ)|\s*[🙏😊👍!~]+|\s*\.{2,})+\s*$/u, '').trim()
    if (t2 && t2 !== q.trim() && t2.length >= 3) return parseLamiCommand(t2, customers, today)
  }
  // (v1.0.3184) "มาลีถามว่าจองแล้ว…" / "ลูกค้าอยากรู้ว่า…" / "ตอบลูกค้าว่า…" / "ร่างข้อความ…" = อยากได้คำตอบ/ข้อความ ไม่ใช่สั่งบันทึก
  if (!/\n/.test(String(q || '').trim()) && /^(?:[ก-๙]{2,20}?(?:ถาม|อยากรู้|สงสัย)ว่า|ตอบลูกค้า|(?:ช่วย|ขอ)?(?:ร่าง|เขียน)(?:ข้อความ|ไลน์|แชท|คำตอบ)|(?:ฉัน|ผม|หนู)?(?:บอก|แจ้ง)(?!ผู้จัดการ|หัวหน้า|ทีม|ฝ่าย|ด่วน)[ก-๙]{2,20}?ว่า)/.test(String(q || '').replace(/\s+/g, ''))) return [] // (v1.0.3187) + "บอกมาลีว่ารถมาแล้ว" = ร่างข้อความส่งมาลี
  // (v1.0.3176) "มาลีโทรแล้วยัง" / "จองมาลีแล้วหรือยัง" = ถาม ไม่ใช่สั่งบันทึก (เดิมขึ้นการ์ดบันทึกการโทร/สร้างใบจอง)
  // (v1.0.3198) "มาลีเลือกสียัง" / "มาลีเทิร์นได้ยัง" = ถาม (เดิมขึ้นการ์ดบันทึกสี "ยัง" / รถเทิร์นชื่อ "ได้ยัง")
  if (!/\n/.test(String(q || '').trim()) && /(?:สี|เทิร์น|เทรด)\s*(?:(?:หรือ|แล้ว|ได้)?\s*ยัง|ไหม|มั้ย|หรือเปล่า|อะไร)\s*(?:ครับ|คะ|ค่ะ)?\s*[?？]?$/.test(String(q || '').trim())) return []
  if (/แล้ว\s*(?:หรือ|รึ)?\s*ยัง\s*(?:ครับ|คะ|ค่ะ|คับ|จ้ะ)?\s*[?？]?$|(?:เหรอ|หรอ|หรือ|หรือเปล่า|รึเปล่า|ใช่ไหม|ใช่มั้ย|เมื่อไหร่|เมื่อไร|ตอนไหน|กี่ครั้ง|กี่รอบ|กี่โมง)\s*(?:ครับ|คะ|ค่ะ|คับ|จ้ะ)?\s*[?？]?$/.test(String(q || '').trim()) && !/\n/.test(String(q || '').trim()) || /^(?!นัด|เลื่อน)\S.*วันไหน\s*(?:ครับ|คะ|ค่ะ)?$/.test(String(q || '').trim())) return [] // (v1.0.3177) + "มาลีจองแล้วเหรอ" / "…เมื่อไหร่"
  // (v1.0.2939) 📣 "แจ้งการเงิน มานะ โอนแล้ว" / "แจ้งผู้จัดการ …" — แบบเดียวกับ LINE
  { const h = parseNameHandoff(q) || [parseUrgentCommand(q), parsePlainHandoffCommand(q)].find(x => x?.on)
    if (h?.boss) return [{ kind: 'handoff', ...h, label: '🙋 แจ้งผู้จัดการ', desc: h.note }]
    if (h && (h.who || h.bookingNo)) return [{ kind: 'handoff', ...h, label: `${h.plain ? '📣 แจ้งฝ่าย' : '🔥 งานด่วน'}${h.dept ? DEPT_TH[h.dept] : ''} · ${h.who || h.bookingNo}`, desc: h.note || 'แจ้งฝ่ายที่งานค้างอยู่' }] }
  { const x = parseClaimRequest(q); if (x) return [{ kind: 'claimreq', ...x, date: today, label: `🧾 ขอเบิก ${CLAIM_LABEL[x.cat]} ฿${x.amount.toLocaleString('en-US')}`, desc: `${x.desc} · ส่งให้การเงิน/ผู้จัดการอนุมัติ` }] } // (v1.0.2932)
  const r = parseCustomerCommand(q, customers, today)
  if (r.length && !r[0].story) return r
  const w = today && parseSelfRemind(q, today) // (v1.0.2927) เตือนงานส่วนตัว
  return w ? [{ kind: 'remind', ...w, label: `⏰ เตือน: ${w.title}`, desc: `วันที่ ${remindWhen(w)}` }] : r
}

function parseCustomerCommand(q, customers = [], today) {
  // (v1.0.2013) "วิภาร้อน" / "สมชาย อุ่น" (ชื่อ + ร้อน/อุ่น ล้วนๆ) = ปรับความสนใจ — เดิมต้องพิมพ์ "เป็นร้อน"
  // (v1.0.2067) ตัวย่ออังกฤษ (fu/TD/NA/called) เหมือน LINE
  const s = thaiNumerals(englishShorthand(String(q || '').trim())).replace(/^((?:คุณ\s*)?[^\s\d]{2,20}?(?:\s+[^\s\d]{2,20})?)\s*(ร้อน|อุ่น)$/, (m, n, t) => /^(?:อากาศ|แอร์|วันนี้|ข้างนอก|ห้อง|น้ำ|กาแฟ|ชา|แดด|ลูกค้า|ใคร)/.test(n) ? m : `${n} เป็น${t}`)
    .replace(/^((?:คุณ\s*)?[^\s\d]{2,20}?)\s*ขอ(?:เวลา|กลับไป)?\s*(?:คิด|ตัดสินใจ|ปรึกษา)\S*?\s*(?:อีก|สัก|ก่อน)?\s*(\d+|หนึ่ง|สอง)\s*(วัน|อาทิตย์|สัปดาห์|เดือน)$/, 'นัดโทร$1อีก $2 $3').replace(/^(?!จด|โน้ต|บันทึก)[^]*(?:นัด|โทร|ตาม|เตือน|ทัก|เลื่อน)[^]*$/, x => spanToDays(x)) // (v1.0.2962) "มาลีขอเวลาคิด 1 อาทิตย์" = นัดโทรถามผล (เหมือน LINE)
  if (!s || s.length > 200 || /[?？]$|ไหม$|มั้ย$|(?:หรือ|รึ)ยัง$|หรือเปล่า$|ป่ะ$|อย่างไร|ยังไง|เท่าไร|กี่/.test(s)) return []
  // (v1.0.2929) เลื่อน/ยกเลิกนัดทดลองขับ-โชว์รูม · ไม่มาตามนัด
  { const ap = parseApptCmd(s, customers, today, timeIn); if (ap.length) return ap }
  // (v1.0.1038) เลื่อนนัด: "เลื่อนนัดสมชายไปศุกร์ 10 โมง" · ยกเลิกนัด: "ยกเลิกนัดสมชาย" / "สมชาย ไม่ต้องโทรแล้ว"
  const isMove = !/^(?:จด|โน้ต|note)\s/i.test(s) && !/ลองขับ|ส่งมอบ|รับรถ|ส่งรถ|จอง/.test(s) && /เลื่อน/.test(s) && WHEN.test(s.replace(/^[^]*?เลื่อน/, ''))
  const isUnfu = !isMove && !/ลองขับ|ส่งมอบ|รับรถ|ส่งรถ|จอง/.test(s) && /ยกเลิก(?:การ)?นัด|ลบนัด|ไม่ต้อง(?:นัด|โทร|ตาม)|ไม่นัดแล้ว/.test(s)
  // (v1.0.1040) นัดวันส่งมอบ: "นัดส่งมอบสมชาย ศุกร์นี้ 10 โมง" / "เลื่อนส่งมอบมานีไป 20/11" → ลงวัน/เวลาส่งมอบในใบจอง
  const delivRest = s.replace(/^[^]*?(?:ส่งมอบ|ส่งรถ|รับรถ)(?:รถ)?/, '')
  const isDeliv = /(?:นัด|เลื่อน|กำหนด|ลง)?\s*(?:วัน)?(?:ส่งมอบ|ส่งรถ|รับรถ)/.test(s) && !/แล้ว|ยกเลิก/.test(s) && (WHEN.test(delivRest) || /วันที่\s*\d{1,2}(?!\d)/.test(delivRest))
  // ยกเลิก/เลื่อน/ลบ แบบอื่น → ให้ AI ตอบ (กันสร้างนัดผิดจาก "ยกเลิก…")
  // (v1.0.2873) "วิภาขอเลื่อนรับรถ" (ยังไม่บอกวัน) = เล่าเรื่องลูกค้า → จดโน้ตด้านล่าง
  if (!/^จด\s/.test(s) && !isMove && !isUnfu && !isDeliv && !(nameFirstDeliveryStory(s) && !/ยกเลิก|ไม่ต้อง|ลบ/.test(s)) && !/ยกเลิกจอง|ยกเลิก\s*(?:สถานะ)?\s*เสียดีล/.test(s) && /ยกเลิก|เลื่อน|ไม่ต้อง|ไม่นัด|ลบ|cancel/i.test(s)) return []
  let hits = mentionedCustomers(s, customers, 3)
  // (v1.0.3199) "มาลีไม่ทดลองขับ" / "มาลียังไม่ได้ทดลองขับ" = สถานะ → จดโน้ต (เดิมขึ้นการ์ดนัดลองขับ ตรงข้ามกับที่พิมพ์)
  if (hits.length === 1 && /^\S.*?ไม่(?:ได้)?\s*(?:ทดลองขับ|ลองขับ|เทสไดรฟ์)\S{0,6}$/.test(String(s).trim()) && !/^(?:นัด|จอง|ลง)/.test(String(s).trim())) { const n = storyNote(s, hits); if (n.length) return n }
  // (v1.0.2929) "จด มาลี คนค้ำชื่อสมหมาย …" → คนที่จดให้ = ชื่อที่อยู่ติดคำว่าจด ไม่ใช่ทุกชื่อในข้อความ
  if (hits.length > 1) {
    const after = (s.match(/^(?:ช่วย\s*)?(?:จด(?:ไว้|โน้ต)?|โน้ต|note|บันทึก(?:ว่า|โน้ต)?)\s*(?:คุณ\s*)?([^]*)$/i) || [])[1]?.replace(/\s+/g, '')
    const lead = after ? hits.filter(c => c.firstName && after.startsWith(String(c.firstName).replace(/\s+/g, ''))) : []
    if (lead.length) hits = lead
  }
  // (v1.0.2934) ลงนัดเข้าศูนย์
  // (v1.0.2943) "มาลีขอเปลี่ยนสีเป็นดำ" / "เปลี่ยนรุ่นมาลีเป็น S05 max" → มีใบจองเปิดอยู่แก้ใบจอง · ยังไม่จองแก้สี/รุ่นที่สนใจ
  { const cc = parseCarChange(s)
    if (cc) { const who = mentionedCustomers(cc.q, customers, 3); if (who.length) return who.map(c => c.bookingId && c.stage !== 'delivered'
      ? { kind: 'bkcar', customer: c, set: cc, label: `🔁 แก้ใบจอง ${fullName(c)} เป็น${cc.color ? `สี${cc.color}` : ` ${cc.model}`}`, desc: 'แก้ในใบจองที่ยังไม่ส่งมอบ + เตือนเรื่องราคา/ไฟแนนซ์/เลขถังที่ต้องตามแก้' }
      : cc.color ? { kind: 'pref', customer: c, data: { interestedColor: cc.color }, label: `🎨 ${fullName(c)}: สีที่อยากได้ ${cc.color}`, desc: 'บันทึกในข้อมูลลูกค้า' }
        : { kind: 'model', customer: c, model: cc.model, label: `🚗 ${fullName(c)} สนใจ ${cc.model}`, desc: 'บันทึกรุ่นที่สนใจ' }) } }
  // (v1.0.2945) "แถมฟิล์มให้มาลี" → ลงในใบจอง · ยังไม่จอง = จดโน้ต (คำสั่งเดิมด้านล่าง)
  { const gc = parseGiftCmd(s), who = gc ? mentionedCustomers(gc.q, customers, 3).filter(c => c.bookingId && c.stage !== 'delivered') : []
    if (who.length) return who.map(c => ({ kind: 'bkgift', customer: c, set: gc, label: `🎁 ${gc.items[0].free ? 'ลงของแถม' : 'ลงของแต่งที่ลูกค้าซื้อ'} ${fullName(c)}`, desc: `${gc.items.map(i => `${i.name}${i.price ? ` ฿${i.price.toLocaleString('en-US')}` : ''}`).join(', ')} · บันทึกในใบจองที่ยังไม่ส่งมอบ` })) }
  { const sv = parseServiceSet(s, today)
    if (sv) { const who = mentionedCustomers(sv.q, customers, 3); if (who.length) return who.map(c => ({ kind: 'svcset', set: sv, customer: c, label: `🔧 นัดเข้าศูนย์ ${fullName(c)} ${dmy(sv.date)} ${sv.time || '09:00'} น.`, desc: `${sv.type}${sv.note ? ' · ' + sv.note : ''} · ขึ้นหน้านัดหมายศูนย์บริการให้เลย (มีนัดเดิม = เลื่อนนัดเดิม)` })) } }
  // (v1.0.1032) ลูกค้าใหม่: ขึ้นต้นด้วย ลีดใหม่/เพิ่มลูกค้า… หรือ เบอร์ใหม่+ชื่อที่ยังไม่มีในระบบ → เปิดฟอร์ม Lead ที่กรอกให้แล้ว
  const known = new Set(customers.map(c => String(c?.phone || '').replace(/\D/g, '')).filter(Boolean))
  const lead = detectLeadIntent(s, d => known.has(d))
  // (v1.0.2935) "ออกใบเสนอ สมปอง 0891112222 S07" คนใหม่ → เปิดใบเสนอที่กรอกชื่อ/เบอร์ให้เลย (เดิมเปิดฟอร์มลีด ต้องทำสองรอบ)
  if (!hits.length && lead && /^(?:ช่วย\s*)?(?:ออก|ทำ|สร้าง)\s?ใบ\s?เสนอ/.test(s)) {
    const nw = s.match(/(?:ให้|เสนอ(?:ราคา)?)\s*(?:กับ)?\s*(?:คุณ\s*)?([ก-๙]{2,30}(?:\s[ก-๙]{2,30})?)\s*(0\d[\d-]{7,10})/)
    if (nw) hits = [{ firstName: nw[1].trim(), phone: nw[2].replace(/\D/g, '') }]
  }
  if (lead && (NEW_LEAD.test(s) || !hits.length)) {
    return [{ kind: 'lead', text: lead.text, name: lead.name, label: `➕ เพิ่ม Lead ใหม่${lead.name ? ' ' + lead.name : ''}`, desc: lead.text.length > 60 ? lead.text.slice(0, 60) + '…' : lead.text }]
  }
  if (!hits.length) return []
  if (['last', 'notes', 'docs', 'old', 'quote', 'why', 'paytype', 'rival'].includes(custAsk(s)?.topic)) return [] // (v1.0.2873) "โน้ตวิภามีอะไรบ้าง" = ถาม ไม่ใช่สั่งจด
  // (v1.0.2912) "มานะสนใจ S05 สีขาว งบ 8 แสน โทรกลับพรุ่งนี้" → การ์ดเดียว กด ✅ ครั้งเดียวเก็บครบ (เหมือน LINE)
  { const cf = /ทดลองขับ|ลองขับ/.test(s) ? null : parseCustFacts(s), st = cf && splitNameFirst(s, hits)
    if (st && !st.many) {
      const tm = timeIn(s), sd = noBirth(s), due = cf.when && WHEN.test(sd) ? suggestNextDue(sd, today) : null
      const next = due && !due.skip ? { dueDate: due.dueDate, time: tm } : null
      return [{ kind: 'facts', customer: st.c, facts: cf.facts, text: st.rest.slice(0, 300), next, label: `🗂 ${fullName(st.c)}: ${factsLabel(cf.facts)}`, desc: [next && `📅 นัดโทร ${dmy(next.dueDate)}${tm ? ' ' + tm + ' น.' : ''}`, `จดโน้ต: ${st.rest.slice(0, 60)}`].filter(Boolean).join(' · ') }]
    } }
  const out = []
  const time = timeIn(s)
  // (v1.0.1032) จดโน้ต: ขึ้นต้นด้วย จด/โน้ต/บันทึกว่า → ลงไทม์ไลน์ลูกค้า (customer_notes) ไม่สร้างนัด
  const isNote = /^(?:ช่วย\s*)?(?:จด(?:ไว้|โน้ต)?|โน้ต|note|บันทึก(?:ว่า|โน้ต)?)(?=\s|[ก-๙])/i.test(s)
  // (v1.0.1032) ติดต่อแล้ว: "โทรหาสมชายแล้ว…" / "คุยกับมานีแล้ว…" / "ปิติ ไม่รับสาย" → บันทึกผล + ปิดนัดที่ถึงกำหนด
  const noAnswer = /ไม่รับสาย|ติดต่อไม่ได้|ปิดเครื่อง|โทร(?:หา\s*(?:คุณ\s*)?[^\s\d]{2,30}?\s*)?ไม่ติด|สายไม่ว่าง/.test(s)
  const isLog = !isNote && !/^รถ\s*(?:ของ)?\s*(?:คุณ\s*)?[ก-๙]{2,20}?\s*(?:มา|ถึง)/.test(s) && (/(?:โทร|คุย|ทัก|เจอ|ไปหา|เยี่ยม|ส่ง(?:ไลน์|ข้อมูล|ใบเสนอ|ราคา|โปร|รูป))[^\n]{0,40}?แล้ว(?!ก็|ค่อย)/.test(s) || noAnswer
    // (v1.0.2059) "ตามวิภาแล้ว" / "ปิดนัดวิภา" / "นัดวิภาเสร็จแล้ว" = ติดต่อแล้ว (เหมือน LINE)
    || /^(?:(?:ติดตาม|ตาม|เคลียร์)\s*(?:คุณ\s*)?[^\s\d]{2,30}?\s*แล้ว|ปิดนัด(?:ติดตาม)?\s*(?:คุณ\s*)?[^\s\d]{2,30}|นัด(?:ติดตาม)?\s*(?:คุณ\s*)?[^\s\d]{2,30}?\s*(?:เสร็จ|เรียบร้อย)(?:แล้ว)?|done\s+\S{2,20}|[^\s\d]{2,30}?\s*ตามแล้ว)(?:\s|$)/i.test(s)
    // (v1.0.2044) ลูกค้าติดต่อเข้ามา "วิภาโทรมาถามราคา S07" / "วิภาทักไลน์มา"
    || /^(?!นัด|เตือน|อย่าลืม)(?:คุณ\s*)?[^\s\d]{2,30}?\s*(?:โทร|ทัก(?:ไลน์)?|ไลน์|แชท)\s*(?:เข้า)?มา(?!\s*(?:หา|ดู|โชว์รูม|ร้าน))/.test(s)
    // (v1.0.1528) "สมชายมาโชว์รูมแล้ว" / "สมชายทดลองขับแล้ว" = บันทึกว่าเจอตัวแล้ว (ไม่ใช่นัดลองขับใหม่) · ถามว่า "…แล้วหรือยัง" ไม่นับ
    || (/(?:มา|เข้า|แวะ)\s*(?:ที่)?\s*(?:โชว์รูม|ร้าน|ดูรถ)[^\n]{0,20}?แล้ว(?!ก็|ค่อย)|มาถึง(?:แล้ว|โชว์รูม|ร้าน)|(?:ทดลอง|ลอง)\s*ขับ\s*(?:รถ)?\s*(?:ไป)?\s*แล้ว(?!ก็|ค่อย)/.test(s) && !/หรือยัง|รึยัง|ยัง\s*$|ไหม|มั้ย|\?/.test(s)))
  // (v1.0.1036) ขั้นของใบจอง: "สมชาย ตัดตัวเลขแล้ว" / "มานี ส่งมอบแล้ว" → เปิดใบจองแล้วเปลี่ยนสถานะให้ (ใช้ขั้นตอนเดียวกับหน้าใบจอง)
  const stage = !isNote ? bookingStageIn(s) : null
  // (v1.0.1034) จอง: เปิดฟอร์มสร้างใบจองของลูกค้าคนนั้น (ไม่บันทึกเงินเองอัตโนมัติ — ต้องกรอกเงินจองก่อน)
  const isBook = !isNote && !stage && /^(?:ช่วย\s*)?(?:จอง(?!ลองขับ)|ทำใบจอง|ออกใบจอง|เปิดใบจอง|สร้างใบจอง)|(?:ตกลง|ขอ)?จองแล้ว|ปิดการขาย(?:ได้)?แล้ว|ปิดดีล(?:ได้)?แล้ว|ตกลงจอง|จะจอง(?:วันนี้|เลย)/.test(s)
  // (v1.0.1529) "ทำใบเสนอราคาให้สมชาย" / "สมชายขอใบเสนอราคา S07" → เปิดฟอร์มใบเสนอราคาที่กรอกชื่อ/เบอร์/รุ่นให้ (ยังไม่บันทึกเอง)
  const isQuote = !isNote && !isLog && !isBook && !stage && (/ใบเสนอราคา|quotation/i.test(s) || /^(?:ช่วย\s*)?(?:ออก|ทำ|สร้าง|แก้)\s?ใบ\s?เสนอ/.test(s)) && !/หรือยัง|รึยัง|ไหม|มั้ย|กี่|บ้าง|ใคร|[?？]/.test(s) && !/^ใบ\s?เสนอ(?:ราคา)?\s+\S.*?\s(?:ตกลง|ยอมรับ|ไม่เอา|ไม่ตกลง|ปฏิเสธ|ส่งแล้ว|ต่ออายุ)(?:\s|$)/.test(s)
  // (v1.0.1530) "ส่งไลน์หาสมชาย" / "ทักไลน์มานี" → เปิดแชท LINE ของลูกค้า (ผูกแล้ว) หรือหน้าลูกค้าให้ส่ง QR ผูก LINE · ไม่ส่งข้อความเอง
  const isLineChat = !isNote && !isLog && !isBook && !isQuote && /^(?:ช่วย\s*)?(?:ส่ง\s*(?:ไลน์|line|ข้อความ|แชท|แชต)|ทัก\s*(?:ไลน์|line)?|แชท\s*(?:ไลน์|line)?|แชต)\s*(?:หา|ถึง|กับ|ให้)?/i.test(s) && !/หรือยัง|รึยัง|ไหม|มั้ย|กี่|บ้าง|ใคร|[?？]/.test(s)
  const isTd = !isNote && !isLog && !isBook && !isQuote && !isLineChat && /ลองขับ|ทดลองขับ|test\s*drive/i.test(s)
  const tempHit = TEMP.find(([re]) => re.test(s))
  const isTempOnly = !isNote && !isLog && !isBook && tempHit && (/^(?:ปรับ|ตั้ง|เปลี่ยน|ให้)|เป็น\s*(?:hot|warm|cold|ร้อน|อุ่น|เย็น)/i.test(s) || (!WHEN.test(s) && s.replace(/hot|warm|cold/i, '').trim().split(/\s+/).length <= 2))
  const hasWhen = WHEN.test(s)
  const askCall = !hasWhen && /ให้\s*โทร\s*(?:กลับ|หาใหม่|ใหม่)\s*$/.test(s) // (v1.0.2926) "มาลีให้โทรกลับ" ไม่บอกวัน = พรุ่งนี้ (เหมือน LINE)
  const isFu = !isTd && !isNote && !isLog && !isBook && (/^(?:ช่วย\s*)?(?:นัด|ตาม|ติดต่อ|follow)|นัด(?:ติดตาม|โทร|คุย)|ตามลูกค้า|เตือน(?:ให้)?(?:โทร|ตาม)/i.test(s) || (/^(?:ช่วย\s*)?(?:โทรหา|โทรกลับ|ทักไลน์|ทัก)|นัด|โทรหา|โทรกลับ|โทรใหม่|ให้โทร|^(?:คุณ\s*)?[^\s\d]{2,30}?\s*(?:จะ(?!จอง(?:วันนี้|เลย))|ขอเวลา|ขอคิด|รอ)|(?:จะ|ขอ)\s*(?:มา|เข้ามา|แวะ(?:มา)?)\s*(?:ที่)?\s*(?:โชว์รูม|ร้าน|ดูรถ|เซ็นสัญญา)/.test(s) && hasWhen) || askCall)
  // "สมชาย hot นัดพรุ่งนี้ 10 โมง" = นัด + ปรับความสนใจ ในคำสั่งเดียว
  const isTemp = !isFu && isTempOnly
  const isCall = !isFu && !isTd && !isNote && !isLog && !isBook && /^(?:โทร|call)\s*(?:หา)?/i.test(s)
  if (isDeliv) {
    const due = suggestNextDue(delivRest.replace(/^\s*ไป/, ''), today)
    if (!due?.dueDate || due.skip) return storyNote(s.replace(/^จด\s*/, ''), hits)
    for (const c of hits) {
      if (!c.bookingId) continue
      out.push({ kind: 'deliv', customer: c, dueDate: due.dueDate, time, label: `🚗 นัดส่งมอบ ${fullName(c)} ${dmy(due.dueDate)}${time ? ' ' + time + ' น.' : ''}`, desc: 'ลงวัน/เวลาส่งมอบในใบจอง (ขึ้นปฏิทินส่งมอบและงานวันนี้ให้เอง)' })
    }
    if (!out.length && hits.length === 1 && /^เลื่อน/.test(s)) return storyNote(`${hits[0].firstName}ขอเลื่อนวันรับรถเป็น ${delivRest.replace(/^[^]*?(?:ไป|เป็น)\s*/, '')}`, hits) // (v1.0.2973)
    return out.length ? out : storyNote(s.replace(/^จด\s*/, ''), hits) // (v1.0.2873) ยังไม่มีใบจอง → จดไว้ก่อน
  }
  if (isMove || isUnfu) {
    for (const c of hits) {
      const name = fullName(c)
      if (isUnfu) { out.push({ kind: 'unfu', customer: c, label: `🗑️ ยกเลิกนัดที่ค้างของ ${name}`, desc: 'นัดที่ยังไม่ได้ทำจะถูกปิดเป็น "ข้าม" (ไม่ลบประวัติ)' }); continue }
      const due = suggestNextDue(s.replace(/^[^]*?เลื่อน(?:นัด)?/, ''), today)
      if (!due?.dueDate) continue
      out.push({ kind: 'move', customer: c, dueDate: due.dueDate, time, label: `📅 เลื่อนนัด ${name} → ${dmy(due.dueDate)}${time ? ' ' + time + ' น.' : ''}`, desc: 'ย้ายนัดที่ใกล้ที่สุดที่ยังไม่ได้ทำ (ไม่มีนัดค้าง = สร้างนัดใหม่)' })
    }
    return out
  }
  // (v1.0.1094) คำสั่งแก้ข้อมูลลูกค้าในประโยคเดียว: เสียดีล · เบอร์ · รุ่นที่สนใจ · มอบให้เซลส์ดูแล
  const plain = !isNote && !isLog && !stage && !isBook && !isTd && !isFu
  const LOST = /เสียดีล|(?:ไป)?ซื้อ(?:ที่|กับ|ยี่ห้อ|เจ้า|ค่าย|ของ|รถ)?\s*(?:อื่น|คู่แข่ง)(?:ไป)?(?:แล้ว)?|(?:ไป)?ซื้อ\s*(?:รถ)?\s*(?:byd|mg|tesla|aion|neta|ora|toyota|honda|nissan|mazda|isuzu|ford|bmw|benz|volvo|zeekr|gac|changan|xpeng)(?:\s*\S+)?\s*(?:ไป)?แล้ว|ไม่ซื้อแล้ว|ไม่เอา(?:รถ)?แล้ว|ไม่สนใจแล้ว|ปิดไม่ได้แล้ว|ยกเลิกความสนใจ/i
  // (v1.0.1531) "สมชายกลับมาสนใจอีกครั้ง" / "ยกเลิกเสียดีลสมชาย" → ดึงลูกค้าเสียดีลกลับมาติดตาม (ปุ่มเดียวกับ ↩️ ในหน้าลูกค้า)
  if (plain && /กลับมา\s*(?:สนใจ|คุย|ติดต่อ|ทัก)|สนใจ\s*อีก\s*(?:ครั้ง|รอบ)|ยกเลิก\s*(?:สถานะ)?\s*เสียดีล|ไม่ได้\s*เสียดีล|ดึง\S{0,4}\s*กลับมา/.test(s) && !/หรือยัง|รึยัง|ไหม|มั้ย|ใคร|บ้าง|กี่|[?？]/.test(s)) {
    const lost = hits.filter(c => c.isLost)
    // ไม่มีใครเสียดีลอยู่: "ยกเลิกเสียดีล" → ไม่ทำอะไร (ห้ามตกไปเป็นคำสั่งมาร์คเสียดีล) · "กลับมาสนใจ S07" → ไปบันทึกรุ่นต่อ
    if (!lost.length && /เสียดีล/.test(s)) return []
    if (lost.length) return lost.map(c => ({ kind: 'revive', customer: c, label: `↩️ ดึง ${fullName(c)} กลับมาติดตาม`, desc: `ยกเลิกสถานะเสียดีล${c.lostReason ? ` (เดิม: ${String(c.lostReason).slice(0, 40)})` : ''} · ตั้งความสนใจ 🟡 Warm` }))
  }
  if (plain && LOST.test(s)) {
    let reason = s.replace(/^(?:ช่วย\s*)?(?:มาร์ค|ตั้ง|บันทึก)?\s*/, '')
    hits.flatMap(c => [[c.firstName, c.lastName].filter(Boolean).join(' '), c.firstName, c.nickname]).filter(n => n && n.length >= 2).sort((a, b) => b.length - a.length).forEach(n => { reason = reason.split(n).join(' ') })
    reason = reason.replace(/(?:ลูกค้า|คุณ)\s*(?=\s|$)/g, ' ').replace(/^\s*(?:เป็น)?\s*(?:เสียดีล)?\s*[-:,]?\s*/, '').replace(/\s+/g, ' ').trim() || 'เสียดีล'
    return hits.filter(c => !c.isLost).map(c => ({ kind: 'lost', customer: c, reason: reason.slice(0, 120), label: `⬛ มาร์คเสียดีล ${fullName(c)}`, desc: `เหตุผล: ${reason.slice(0, 60)} · ปิดนัดอัตโนมัติที่ค้างให้` }))
  }
  // (v1.0.2880) "แก้ชื่อวิภาเป็นวิภาวรรณ" / "นามสกุลวิภา ใจดี"
  { const rn = parseRenameCmd(s), k = x => String(x || '').replace(/\s+/g, '')
    if (rn) return customers.filter(c => c && !c.deleted && [c.firstName, c.nickname, fullName(c)].some(n => k(n) && k(n) === k(rn.q))).slice(0, 3)
      .map(c => ({ kind: 'rename', customer: c, name: { ...(rn.firstName ? { firstName: rn.firstName } : {}), ...(rn.lastName ? { lastName: rn.lastName } : {}) }, label: `✏️ แก้ชื่อ ${fullName(c)} → ${renamedOf(c, rn)}`, desc: 'นัด/ใบเสนอที่ยังค้างใช้ชื่อใหม่ด้วย' })) }
  // (v1.0.1547) "เปลี่ยนเบอร์สมชายเป็น 08… — ชื่ออยู่ระหว่างคำว่าเบอร์กับเบอร์ใหม่
  const phoneM = plain && (s.match(/เบอร์(?:ใหม่|โทร|มือถือ)?\s*(?:คือ|เป็น|=|:)?\s*((?:\+66|0)[\d\s-]{8,13})/) || s.match(/(?:เปลี่ยน|แก้|อัปเดต|อัพเดท)\s*เบอร์(?:โทร|มือถือ)?\s*\S.{0,40}?\s*(?:เป็น|=|:|→)\s*((?:\+66|0)[\d\s-]{8,13})/) || s.match(/^(?:เพิ่ม|ใส่|บันทึก|แก้|เปลี่ยน)\s*เบอร์(?:โทร|มือถือ)?(?:ของ|ให้)?\s*\S.{0,40}?\s+((?:\+66|0)[\d\s-]{8,13})$/))
  if (phoneM) {
    const ph = phoneM[1].replace(/[^\d+]/g, '').replace(/^\+66/, '0')
    if (/^0\d{8,9}$/.test(ph)) return hits.slice(0, 1).map(c => ({ kind: 'phone', customer: c, phone: ph, label: `📞 บันทึกเบอร์ ${fullName(c)} → ${ph}`, desc: c.phone ? `เดิม ${c.phone}` : 'ยังไม่มีเบอร์เดิม' }))
  }
  // (v1.0.2100) "ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด" → เปิดฟอร์มยื่นไฟแนนซ์ที่กรอกชื่อ/รุ่น/ราคา/ดาวน์/งวด/ธนาคารให้แล้ว
  { const fa = plain ? parseFinApplyCmd(s) : null
    if (fa && hits.length) return hits.slice(0, 1).map(c => ({ kind: 'finapply', customer: c, bank: fa.bank, downPct: fa.downPct, months: fa.months, ...(fa.model ? { model: fa.model } : {}),
      label: `🏦 ยื่นไฟแนนซ์ ${fullName(c)}`,
      desc: [(fa.model || carWanted(c)) && '🚗 ' + (fa.model || carWanted(c)), fa.bank, fa.downPct != null && `ดาวน์ ${fa.downPct}%`, fa.months && `${fa.months} งวด`].filter(Boolean).join(' · ') + (fa.model || c.interestedModel || fa.bank || fa.downPct != null || fa.months ? ' · ' : '') + 'เปิดฟอร์มที่กรอกให้แล้ว ตรวจแล้วกดส่ง' }))
  }
  // (v1.0.2085) "วิภาอยากได้สีขาว" / "วิภางบ 8 แสน" / "วิภาเป็นเจ้าของกิจการ" / "วิภาเงินเดือน 30000" → ข้อมูลลูกค้า (เดิม "สีขาว" กลายเป็นรุ่นที่สนใจ)
  { const pf = plain ? (parsePrefCmd(s) || parseOccupationCmd(s)) : null
    if (pf) {
      const parts = [pf.color && `สีที่อยากได้ ${pf.color}`, pf.budget && `งบ ${Number(pf.budget).toLocaleString('en-US')} บาท`, pf.occupation && `อาชีพ ${pf.occupation}`, pf.monthlyIncome && `รายได้ ${Number(pf.monthlyIncome).toLocaleString('en-US')} บาท/เดือน`].filter(Boolean)
      const data = Object.fromEntries(['color', 'budget', 'occupation', 'monthlyIncome'].filter(k => pf[k]).map(k => [k === 'color' ? 'interestedColor' : k, pf[k]]))
      return hits.slice(0, 1).map(c => ({ kind: 'pref', customer: c, data, label: `🎨 ${fullName(c)}: ${parts.join(' · ')}`, desc: 'บันทึกในข้อมูลลูกค้า' }))
    }
  }
  const modelM = plain && !WHEN.test(s) && !/0\d{8,9}(?!\d)/.test(s.replace(/[\s-]/g, '')) && (s.match(/.*(?:สนใจ|อยากได้|เล็ง|เปลี่ยนใจ(?:ไป|มา)?(?:เอา)?)\s*(?:รุ่น|รถ)?\s*([A-Za-z0-9ก-๙][A-Za-z0-9ก-๙ .\-]{1,24})$/) || s.match(/.*เปลี่ยน(?:รุ่น|รถ)?(?:เป็น|ไปเป็น|มาเป็น)\s*(?:รุ่น|รถ)?\s*([A-Za-z0-9][A-Za-z0-9ก-๙ .\-]{1,24})$/))
  // (v1.0.1531) "สนใจอีกครั้ง" / "สนใจมาก" ไม่ใช่ชื่อรุ่น
  // (v1.0.2879) "อยากได้ของแถม" / "อยากได้ส่วนต่าง 300000" ไม่ใช่รุ่น (เหมือน LINE)
  if (modelM && (/[A-Za-z]/.test(modelM[1]) || (/\d/.test(modelM[1]) && !/\d{4,}/.test(modelM[1]))) && !/ผ่อน|ดาวน์|ราคา|โปร|ไหน|อะไร|ใด|บ้าง|หรือ/.test(modelM[1]) && !/^(?:อีก|มาก|แล้ว|น้อย|เลย|ไม่|จริง|นะ|ค่ะ|ครับ|คะ|อยู่|เหมือนเดิม)/.test(modelM[1].trim())) {
    let model = modelM[1].trim().replace(/^เป็น\s*/, ''), color = ''
    { const cm = model.match(/\s*สี\s*([ก-๙A-Za-z]{2,15})\s*$/); if (cm && cm.index > 0) { color = cm[1]; model = model.slice(0, cm.index).trim() } }
    // (v1.0.2929) "S05 กับ S07" → รุ่นที่สนใจ = คันแรก · อีกคันจดไว้
    const two = model.match(/^(.*?[A-Za-z0-9])\s*(?:กับ|และ|หรือ|,|\/)\s*([A-Za-z].*)$/), also = two ? two[2].trim() : ''
    if (two) model = two[1].trim()
    return hits.slice(0, 1).map(c => ({ kind: 'model', customer: c, model, ...(also ? { also } : {}), ...(color ? { color } : {}), label: `🚗 ${fullName(c)} สนใจ ${model}${color ? ' สี' + color : ''}`, desc: (c.interestedModel ? `เดิม ${c.interestedModel}` : 'บันทึกรุ่นที่สนใจ') + (also ? ` · จดว่ากำลังเทียบกับ ${also}` : '') }))
  }
  if (plain && /^(?:ช่วย\s*)?(?:มอบ|ย้าย|โอน|ส่งต่อ|เปลี่ยน\s*(?:คน|เซลส์|ผู้)?\s*ดูแล)|ให้\s*.{2,30}?\s*(?:ดูแล|รับผิดชอบ)/.test(s)) {
    const sq = v => String(v || '').replace(/\s+/g, '').toLowerCase()
    const sellers = [...new Set(customers.map(c => String(c?.assignedTo || '').trim()).filter(Boolean))]
    const ss = sq(s)
    // (v1.0.2926) พิมพ์แค่ชื่อจริงหลัง "ให้" ก็พอ (ตรงคนเดียวเท่านั้น)
    const to = sq(s.match(/ให้\s*(?:เซลส์\s*)?(?:คุณ\s*)?([^\s\d]{2,30}?)\s*(?:ดูแล|รับผิดชอบ|$)/)?.[1]), first = to ? sellers.filter(n => sq(n.split(/\s+/)[0]) === to) : []
    const seller = sellers.filter(n => sq(n).length >= 2 && ss.includes(sq(n))).sort((a, b) => sq(b).length - sq(a).length)[0] || (first.length === 1 ? first[0] : undefined)
    if (seller) {
      const targets = hits.filter(c => !sq(seller).includes(sq(c.firstName)) && String(c.assignedTo || '').trim() !== seller)
      return targets.map(c => ({ kind: 'assign', customer: c, to: seller, label: `👤 ให้ ${seller} ดูแล ${fullName(c)}`, desc: c.assignedTo ? `เดิม ${c.assignedTo}` : 'ยังไม่มีผู้ดูแล' }))
    }
  }
  // (v1.0.2112) "รถเทิร์นวิภา 3 แสน" / "วิภาเทิร์นได้ 3 แสน ค้างไฟแนนซ์ 5 หมื่น" → บันทึกราคารับเทิร์น (ใบเสนอหักให้เอง)
  { const tp = plain && !isQuote ? parseTradeInPrice(s) : null
    if (tp && hits.length) return hits.slice(0, 1).map(c => ({ kind: 'tiprice', customer: c, offer: tp.offer, loan: tp.loan, label: `🔄 ราคารับเทิร์น ${fullName(c)}: ฿${tp.offer.toLocaleString('en-US')}${tp.loan ? ` − ค้าง ฿${tp.loan.toLocaleString('en-US')}` : ''}`, desc: 'บันทึกในหน้ารถเทิร์น · ใบเสนอราคาที่ออกต่อหักให้เอง' })) }
  // (v1.0.2115) "วิภาตกลงราคาเทิร์น" / "วิภาไม่เอาราคาเทิร์น" → สถานะรถเทิร์น
  { const tr = plain && !isQuote ? parseTradeInResult(s) : null
    if (tr && hits.length) return hits.slice(0, 1).map(c => ({ kind: 'tiresult', customer: c, result: tr.result, label: `🔄 ${fullName(c)} ${tr.result === 'accepted' ? '✅ ตกลง' : '❌ ไม่เอา'}ราคารับเทิร์น`, desc: 'อัปเดตสถานะในหน้ารถเทิร์น' })) }
  // (v1.0.1548) "สมชายมีรถเก่ามาเทิร์น" / "สมชายจะเทิร์นรถ" → เปิดฟอร์มประเมินรถเทิร์น (ใส่ชื่อ + รุ่นที่สนใจให้)
  if (plain && !isLineChat && !isQuote && /เทิร์น|trade\s*-?\s*in|รถเก่า\s*(?:มา)?\s*(?:แลก|ขาย)/i.test(s) && !/กี่|ใคร|บ้าง|ไหม|มั้ย|เท่าไหร่|ราคา/.test(s) && hits.length)
  {
    // (v1.0.2928) บอกรุ่นรถเก่ามาแล้ว → บันทึกเป็นรายการรอประเมินได้ในกดเดียว (เหมือน LINE) ไม่ต้องกรอกฟอร์มซ้ำ
    const ti = parseTradeInCmd(s), facts = ti?.car && { trade: { car: ti.car, year: ti.year, mileage: ti.mileage } }
    if (facts) return hits.slice(0, 1).map(c => ({ kind: 'facts', customer: c, facts, text: s.slice(0, 300), next: null, label: `🔄 ${fullName(c)}: ${factsLabel(facts)}`, desc: 'เปิดรายการรอประเมินในหน้ารถเทิร์น' }))
    return hits.slice(0, 1).map(c => ({ kind: 'tradein', customer: c, label: `🔄 ประเมินรถเทิร์น ${fullName(c)}`, desc: 'เปิดฟอร์มประเมินรถเทิร์น ใส่ชื่อลูกค้า' + (c.interestedModel ? ` + รถใหม่ ${c.interestedModel}` : '') + ' ให้แล้ว' }))
  }
  if (isLineChat) return hits.map(c => c.lineUserId
    ? { kind: 'linechat', customer: c, label: `💚 แชท LINE ${fullName(c)}`, desc: 'เปิดกล่องแชท LINE ของลูกค้าคนนี้ พิมพ์แล้วกดส่งเองในหน้านั้น' }
    : { kind: 'open', customer: c, label: `👤 ${fullName(c)} ยังไม่ผูก LINE`, desc: `เปิดหน้าลูกค้าเพื่อส่ง QR ผูก LINE${c.phone ? ' หรือโทร ' + c.phone : ''}` })
  if (isQuote) {
    const mm = s.replace(/line|hot|warm|cold/ig, ' ').match(/[A-Za-z]+(?:\s?[A-Za-z]*\d+[A-Za-z]?|\s[A-Za-z]{1,2}(?![A-Za-z]))|[A-Za-z]\d{1,3}/)
    // (v1.0.1908) "ลด 20000 / ลด 2หมื่น" → กรอกช่องส่วนลดให้ด้วย (ส่วนลดที่ผู้จัดการอนุมัติแล้ว ฟอร์มมีปุ่มใส่ให้เอง)
    const more = /ลด(?:เพิ่ม(?:อีก)?|อีก)\s*\d/.test(s) // (v1.0.2944) "ลดเพิ่ม 10000" = บวกจากส่วนลดใบเดิม
    const dm = s.match(/(?:ส่วนลด|ลด(?:เพิ่ม(?:อีก)?|อีก)?)\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(หมื่น|แสน|k|พัน)?/i)
    const discount = dm ? Math.round(Number(dm[1].replace(/,/g, '')) * ({ หมื่น: 1e4, แสน: 1e5, k: 1e3, K: 1e3, พัน: 1e3 }[dm[2]] || 1)) : 0
    // (v1.0.2896) รุ่นย่อย/ดาวน์/งวดที่พิมพ์มา → กรอกในฟอร์มให้ครบ (เดิมได้แค่ชื่อรุ่น)
    const full = mm ? s.slice(s.indexOf(mm[0])).replace(/\s*(?:ให้|ของ|ลด|ส่วนลด|ดาวน์|ผ่อน|เงินสด|ซื้อสด|จ่ายสด|แถม|สี|\d+\s*(?:งวด|เดือน)|0\d{8,9}).*$/, '').replace(new RegExp(`\\s*(?:${hits.map(c => String(c.firstName || '').replace(/[^\wก-๙]/g, '')).filter(Boolean).join('|') || '~'}).*$`), '').trim() : ''
    const pct = s.match(/ดาวน์\s*(\d{1,2}(?:\.\d+)?)\s*%/), amt = !pct && s.match(/ดาวน์\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(หมื่น|แสน|k|พัน)?/i), tm = s.match(/(\d{2,3})\s*(?:งวด|เดือน)/)
    const downAmt = amt ? Math.round(Number(amt[1].replace(/,/g, '')) * ({ หมื่น: 1e4, แสน: 1e5, k: 1e3, K: 1e3, พัน: 1e3 }[amt[2]] || 1)) : 0
    const fin = { ...(pct ? { downPct: Number(pct[1]) } : downAmt >= 1000 ? { downPayment: downAmt } : {}), ...(tm && +tm[1] >= 12 && +tm[1] <= 120 ? { term: +tm[1] } : {}) }
    const edit = /^(?:ช่วย\s*)?แก้\s?ใบ\s?เสนอ/.test(s) // (v1.0.2897) เปิดใบล่าสุดของลูกค้ามาแก้ ช่องที่ไม่ได้พิมพ์คงเดิม
    if (edit) return hits.slice(0, 4).map(c => ({ kind: 'quote', edit: true, customer: c, model: full, discount, ...(more && discount ? { discountMore: true } : {}), ...fin, label: `✏️ แก้ใบเสนอราคา ${fullName(c)}`, desc: `${[full && '🚗 ' + full, discount && (more ? 'ลดเพิ่มอีก ฿' : 'ส่วนลด ฿') + discount.toLocaleString('en-US'), fin.downPct != null && `ดาวน์ ${fin.downPct}%`, fin.downPayment && 'ดาวน์ ฿' + fin.downPayment.toLocaleString('en-US'), fin.term && `${fin.term} งวด`].filter(Boolean).join(' · ') || 'เปิดใบล่าสุดมาแก้'} · ช่องอื่นใช้ของใบเดิม` }))
    return hits.map(c => { const model = mm ? full || mm[0].trim() : (c.interestedModel || '')
      return { kind: 'quote', customer: c, model, discount, ...fin, ...(/เงินสด|(?:ซื้อ|จ่าย)\s*สด/.test(s) ? { cash: true } : {}), label: `📄 ทำใบเสนอราคา ${fullName(c)}`, desc: `${model ? '🚗 ' + model + ' · ' : ''}${discount ? 'ส่วนลด ฿' + discount.toLocaleString('en-US') + ' · ' : ''}${[/เงินสด|(?:ซื้อ|จ่าย)\s*สด/.test(s) && 'เงินสด', fin.downPct != null && `ดาวน์ ${fin.downPct}%`, fin.downPayment && 'ดาวน์ ฿' + fin.downPayment.toLocaleString('en-US'), fin.term && `${fin.term} งวด`].filter(Boolean).map(x => x + ' · ').join('')}เปิดฟอร์มที่กรอกให้แล้ว ตรวจแล้วกดบันทึก` } })
  }
  // (v1.0.2106) "วิภาไฟแนนซ์ผ่านแล้ว" / "วิภาไฟแนนซ์ไม่ผ่าน" / "วิภาส่งไฟแนนซ์แล้ว" → อัปเดตใบยื่นไฟแนนซ์ในแอป (+ การ์ดใบจองเดิมถ้ามี)
  const finRes = !isNote && !isQuote && !isBook && !isTd ? (finResultFromText(s) || (finSubmitFromText(s) ? 'submitted' : '')) : ''
  const twoBanks = !isNote && !isQuote && !isBook && !isTd ? bankResults(s) : [] // (v1.0.2947) ลงผลทีละธนาคาร
  for (const c of hits) {
    const name = fullName(c)
    if (twoBanks.length) { for (const r of twoBanks) out.push({ kind: 'finresult', customer: c, result: r.result, bank: r.bank, label: `🏦 ${name}: ${r.bank} → ${r.result === 'approved' ? '✅ อนุมัติ' : '⛔ ไม่ผ่าน'}`, desc: 'อัปเดตใบยื่นไฟแนนซ์ของธนาคารนี้' }); continue }
    if (finRes && !(stage && c.bookingId)) out.push({ kind: 'finresult', customer: c, result: finRes, ...(bankNamed(s) ? { bank: bankNamed(s) } : {}), ...(finRes === 'approved' && finAmountFromText(s) ? { said: s } : {}), label: `🏦 ${name}: ใบยื่นไฟแนนซ์ → ${({ approved: '✅ อนุมัติ', rejected: '⛔ ไม่ผ่าน', submitted: '📤 ส่งแล้ว รอผล' })[finRes]}`, desc: finRes === 'submitted' ? 'เปลี่ยนใบที่ยังเป็นร่างเป็นส่งแล้ว (วันที่ยื่น = วันนี้)' : 'อัปเดตสถานะในหน้ายื่นไฟแนนซ์ + คัดลอกข้อความแจ้งลูกค้าให้' })
    if (finRes && !(stage && c.bookingId)) { if (isLog) { /* โทรแล้ว + ผลไฟแนนซ์ = บันทึกการติดต่อด้วย */ } else continue }
    if (stage && c.bookingId) out.push({ kind: 'stage', customer: c, status: stage, label: `📝 ${name} → ${stage}`,
      desc: stage === 'ถอนจอง' ? 'เปิดใบจองแล้วถามเหตุผลการถอนจอง' : 'เปิดใบจองแล้วเปลี่ยนสถานะ ลงวันที่ อัปเดตสต็อก/ลูกค้าให้ครบ' })
    // "โทรหาสมชายแล้ว ไฟแนนซ์ผ่าน" = เปลี่ยนสถานะใบจอง + บันทึกการติดต่อ (2 การ์ด)
    if (stage && !isLog) continue
    if (isBook) {
      const bookCar = carSaid(s) // (v1.0.2898) รุ่นที่พิมพ์มา
      if (c.isLost) continue
      out.push(c.bookingId
        ? { kind: 'open', customer: c, label: `📝 ${name} มีใบจองแล้ว`, desc: 'เปิดหน้าลูกค้าเพื่อดูใบจองเดิม' }
        : { kind: 'book', customer: c, ...(bookCar ? { model: bookCar } : {}), ...(colorSaid(s) ? { color: colorSaid(s) } : {}), label: `📝 สร้างใบจอง ${name}`, desc: `${bookCar || c.interestedModel ? '🚗 ' + (bookCar || carWanted(c)) + ' · ' : ''}${colorSaid(s) ? '🎨 ' + colorSaid(s) + ' · ' : ''}เปิดฟอร์มที่กรอกชื่อ/รุ่นให้แล้ว กรอกเงินจองแล้วกดสร้าง` })
    } else if (isLog) {
      const type = /ไลน์|line|ทักมา|แชทมา|ส่งข้อความมา|อินบ็อกซ์มา/i.test(s) ? 'line' : /โทรมา/.test(s) ? 'call' : /เจอ|ไปหา|เยี่ยม|โชว์รูม|ร้าน|ดูรถ|ขับ|มาถึง/.test(s) ? 'visit' : 'call'
      const text = noteText(s.replace(/^(?:ช่วย\s*)?(?:บันทึก(?:ว่า)?\s*)?/, ''), c) || s
      // นัดครั้งถัดไปในประโยคเดียวกัน เช่น "…แล้ว นัดใหม่ศุกร์นี้ 10 โมง" (ไม่นับ "วันนี้" ที่หมายถึงตอนที่โทร)
      const wantsNext = /นัด|อีกที|อีกครั้ง|ใหม่|ตามต่อ|โทรกลับ/.test(s) && WHEN.test(s.replace(/วันนี้|เมื่อกี้|เมื่อเช้า/g, ''))
      // (v1.0.2877) "โทรกลับ 4 โมง" (บอกแต่เวลา) = วันนี้ ถ้ายังไม่เลยเวลา · เลยแล้ว = พรุ่งนี้ (เดิมกลายเป็นอีก 3 วัน)
      const callBack = isCallback(s, time)
      const due = callBack ? { dueDate: callbackDay(time, today) } : wantsNext ? suggestNextDue(s.replace(/วันนี้/g, ''), today) : null
      const next = due && !due.skip ? { dueDate: due.dueDate, time } : null
      const more = noAnswer ? {} : factsIn(text) // (v1.0.2912) รุ่น/สี/งบ/อาชีพ/รถเทิร์นที่เล่ามาพร้อมกัน → เก็บในการกดครั้งเดียว
      const im = !noAnswer && s.match(/(?:สนใจ|ถาม(?:ราคา|สเปค)?)\s*(?:รุ่น|รถ)?\s*([A-Za-z][A-Za-z0-9]*(?:\s?[A-Za-z]*\d+[A-Za-z]?|\s[A-Za-z]{1,3}(?![A-Za-z]))?)/)
      if (im && !more.model) more.model = im[1].trim()
      if (more.model && String(c.interestedModel || '').trim().toLowerCase() === more.model.toLowerCase()) delete more.model
      out.push({ kind: 'log', customer: c, type, text, contacted: !noAnswer, next, ...(Object.keys(more).length ? { facts: more } : {}), ...(tempHit ? { temp: tempHit[1] } : {}),
        label: `✅ ${noAnswer ? 'โทรไม่ติด' : 'ติดต่อแล้ว'} ${name}${next ? ` · นัดต่อ ${dmy(next.dueDate)}${time ? ' ' + time + ' น.' : ''}` : ''}${tempHit ? ' · ' + tempHit[2] : ''}`,
        desc: `${Object.keys(more).length ? '🗂 ' + factsLabel(more) + ' · ' : ''}${type === 'line' ? '💚 LINE' : type === 'visit' ? '🚶 เจอตัว' : '📞 โทร'} · ${text.length > 50 ? text.slice(0, 50) + '…' : text}` })
    } else if (isNote) {
      const text = noteText(s, c)
      if (!text) continue
      const type = /ไลน์|line|แชท/i.test(s) ? 'chat' : /เจอ|มาโชว์รูม|เข้าโชว์รูม|เข้าพบ|มาที่/.test(s) ? 'visit' : /โทร/.test(s) ? 'call' : 'internal'
      out.push({ kind: 'note', customer: c, text, type, label: `📝 จดไว้ที่ ${name}`, desc: text.length > 60 ? text.slice(0, 60) + '…' : text })
    } else if (isTd) out.push({ kind: 'td', customer: c, hint: s, label: `🚗 นัดลองขับ ${name}`, desc: 'เปิดฟอร์มที่กรอกชื่อ/รุ่น/วันเวลาให้แล้ว' })
    else if (isTemp && !isFu) out.push({ kind: 'temp', customer: c, temp: tempHit[1], label: `ปรับความสนใจ ${name} → ${tempHit[2]}`, desc: c.temperature ? `เดิม ${({ hot: '🔴 Hot', warm: '🟡 Warm', cold: '🔵 Cold' })[c.temperature] || c.temperature}` : '' })
    else if (isFu) {
      // (v1.0.2926) "ให้โทรกลับบ่าย 3" (บอกแต่เวลา) = วันนี้/พรุ่งนี้ ไม่ใช่อีก 3 วัน
      const cb = isCallback(s, time), due = cb ? { dueDate: /วันนี้|บ่ายนี้|เย็นนี้/.test(s) ? today : callbackDay(time, today) /* (v1.0.2953) พูดว่า "วันนี้" ชัดเจน = วันนี้ แม้เลยเวลา */, why: 'ลูกค้านัดเวลาให้โทร' } : suggestNextDue(askCall ? 'พรุ่งนี้' : s, today)
      if (due.skip) continue
      const type = /ไลน์|line/i.test(s) ? 'line' : /เข้าโชว์รูม|มาโชว์รูม|นัดพบ|เจอ|มาที่|ไปหา|เยี่ยม|มาดูรถ|มาร้าน|มาเซ็นสัญญา/.test(s) ? 'visit' : 'call'
      const note = s.slice(0, 120)
      // (v1.0.2913) นัดมาโชว์รูม/ดูรถ → ลงหน้านัดหมายโชว์รูมเหมือน LINE (เดิมเป็นแค่นัดโทร)
      const show = /โชว์รูม|ดูรถ|(?:มา|เข้า|ที่)ร้าน|เซ็นสัญญา/.test(s) && !/โทร|ทัก|ไลน์|line|ไปหา|ที่บ้าน/i.test(s) ? /เซ็นสัญญา/.test(s) ? 'ปิดดีล / เซ็นสัญญา' : 'ดูรถ / สอบถาม' : ''
      if (show) {
        out.push({ kind: 'fu', customer: c, dueDate: due.dueDate, time: time || '10:00', type: 'visit', note, show, ...(tempHit ? { temp: tempHit[1] } : {}),
          label: `🏬 นัดเข้าโชว์รูม ${name} · ${dmy(due.dueDate)} ${time || '10:00'} น.${tempHit ? ' · ' + tempHit[2] : ''}`, desc: `${show} · ${due.why}${time ? '' : ' · ยังไม่บอกเวลา ใส่ 10:00 ให้ก่อน'}` })
        continue
      }
      out.push({ kind: 'fu', customer: c, dueDate: due.dueDate, time, type, note, ...(tempHit ? { temp: tempHit[1] } : {}),
        label: `📅 นัดติดตาม ${name} · ${dmy(due.dueDate)}${time ? ' ' + time + ' น.' : ''}${tempHit ? ' · ' + tempHit[2] : ''}`,
        desc: `${type === 'line' ? '💚 LINE' : type === 'visit' ? '🏠 นัดพบ' : '📞 โทร'} · ${due.why}` })
    } else if (isCall && c.phone) out.push({ kind: 'tel', customer: c, phone: String(c.phone).replace(/[^\d+]/g, ''), label: `📞 โทร ${name}`, desc: c.phone })
  }
  if (!out.length) out.push(...storyNote(s, hits))
  return out
}

// (v1.0.1032) สั่งในหน้าลูกค้าคนเดียว ไม่ต้องพิมพ์ชื่อ: "พรุ่งนี้ 10 โมง hot" / "จด ชอบสีขาว" / "ลองขับ เสาร์บ่าย 2" / "warm"
// คำว่า "ขั้นของใบจอง" ในประโยค → ชื่อสถานะใน BOOKING_STATUSES (ต้องมีคำว่าแล้ว/ได้ เพื่อไม่ให้ "รอรถมา" กลายเป็นคำสั่ง)
const STAGE_WORDS = [
  [/ถอนจอง|ยกเลิกจอง|ขอถอน(?:จอง)?/, 'ถอนจอง'],
  [/ตัดตัวเลข(?:ได้)?(?:แล้ว)?|ตัดรถ(?:ได้)?แล้ว/, 'ตัดตัวเลขรอส่งมอบ'],
  [/(?:ส่งมอบ|ส่งรถ|รับรถ|ออกรถ)(?:ไป|ได้)?แล้ว/, 'ส่งมอบแล้ว'],
  [/(?:ไฟแนนซ์|แบงก์|ธนาคาร|ไฟแนนท์)\s*(?:ผ่าน|อนุมัติ)|ผ่านไฟแนนซ์|อนุมัติ(?:ไฟแนนซ์)?แล้ว/, 'ผ่านไฟแนนซ์รอเบิก'],
  [/(?:ส่ง|ยื่น)\s*(?:ไฟแนนซ์|เอกสารไฟแนนซ์|แบงก์)(?:ไป)?แล้ว/, 'รอผลไฟแนนซ์'],
  [/รถ(?:มา|เข้า|ถึง)(?:แล้ว|ถึงแล้ว)/, 'รอส่งมอบ'],
]
export function bookingStageIn(s) {
  const hit = STAGE_WORDS.find(([re]) => re.test(String(s || '')))
  return hit ? hit[1] : null
}

// ลิงก์ของคำสั่งที่ต้องเปิดหน้าอื่น (การ์ดคำสั่ง + Ctrl K ใช้ร่วมกัน) — ไม่ใช่คำสั่งแบบนี้คืน ''
export function commandHref(cmd) {
  const id = encodeURIComponent(cmd?.customer?.id || '')
  if (cmd?.kind === 'stage') return `/crm/bookings?id=${encodeURIComponent(cmd.customer.bookingId)}&status=${encodeURIComponent(cmd.status)}`
  if (cmd?.kind === 'book') return `/crm/customers?id=${id}&book=1${cmd.model ? '&car=' + encodeURIComponent(cmd.model) : ''}${cmd.color ? '&color=' + encodeURIComponent(cmd.color) : ''}`
  if (cmd?.kind === 'quote') return '/crm/quotation'
  if (cmd?.kind === 'finapply') return '/finance/application'
  if (cmd?.kind === 'tradein') return `/dms/tradein?new=1&name=${encodeURIComponent(fullName(cmd.customer))}${cmd.customer?.interestedModel ? '&car=' + encodeURIComponent(cmd.customer.interestedModel) : ''}`
  if (cmd?.kind === 'linechat') return `/marketing/channels?tab=inbox&open=${encodeURIComponent('line_' + String(cmd.customer?.lineUserId || '').replace(/[^A-Za-z0-9-]/g, ''))}`
  if (cmd?.kind === 'open') return `/crm/customers?id=${id}`
  if (cmd?.kind === 'bk') return `/crm/bookings?id=${encodeURIComponent(cmd.bookingId || '')}` // (v1.0.1046) เปิดใบจองนั้นเลย
  return ''
}

// (v1.0.1037) ปุ่มลัดใต้ช่อง 🪄 สั่งเร็วในหน้าลูกค้า — เลือกตามสถานะลูกค้า กดแล้วเห็นการ์ดก่อนทำ (ไม่ต้องพิมพ์)
export function quickChips(c) {
  if (!c || c.isLost) return []
  // ไม่ซ้ำกับปุ่มที่มีอยู่แล้วในหน้า (🔴 Hot/Warm/Cold, ✅ ติดต่อแล้ว)
  if (c.bookingId && c.stage !== 'delivered') return ['รถมาแล้ว', 'ตัดตัวเลขแล้ว', 'นัดส่งมอบ พรุ่งนี้ 10 โมง', 'ส่งมอบแล้ว', 'จด ']
  if (c.stage === 'delivered') return ['นัดอีก 7 วัน', 'จด ']
  return ['ไม่รับสาย', 'พรุ่งนี้ 10 โมง', 'ลองขับ เสาร์ 10 โมง', ...(c.temperature === 'hot' && !c.bookingId ? ['จองแล้ว'] : []), 'จด ']
}

export function scopedCommand(text, c, today) {
  const t = String(text || '').trim()
  const name = c?.firstName || c?.nickname || ''
  if (!t || !name) return []
  const one = [c]
  const m = t.match(/^(?:จด(?:ไว้|โน้ต)?|โน้ต|note|บันทึก(?:ว่า|โน้ต)?)\s*/i)
  if (m) return parseLamiCommand(`จด ${name} ${t.slice(m[0].length)}`, one, today)
  if (/ลองขับ|test\s*drive/i.test(t)) return parseLamiCommand(`นัดลองขับ ${name} ${t.replace(/^(?:นัด)?(?:ทดลอง|ลอง)ขับ\s*/, '')}`, one, today)
  const direct = parseLamiCommand(`${name} ${t}`, one, today)
  if (direct.length && !direct[0].story) return direct
  const appt = WHEN.test(t) ? parseLamiCommand(`นัด${name} ${t}`, one, today) : []
  return appt.filter(x => !x.story)
}

// ทำตามคำสั่ง (ปุ่ม ✅ ทำเลย) — คืนข้อความผลลัพธ์ · deps ส่งเข้ามาเพื่อทดสอบได้
// (v1.0.2753) เซลส์สั่งเรื่องที่ต้องให้ผู้จัดการบันทึก → ส่งคำขอแทนขึ้นว่าบันทึกไม่สำเร็จเฉยๆ · true = ส่งคำขอแล้ว
const ASKED = '⏳ ส่งให้ผู้จัดการยืนยันแล้ว — ยืนยันเมื่อไหร่จะแจ้งกลับ'
async function ask(db, col, id, data, label, before) {
  try { await db.updateDocData(col, id, data); return false } catch (e) {
    const { isDenied, kindOfCol } = await import('./docHandoff.js')
    if (!isDenied(e)) throw e
    await (await import('./askManager.js')).askManager({ kind: kindOfCol(col), id, data, before, label })
    return true
  }
}

// (v1.0.2912) ลงช่องข้อมูลลูกค้าจากประโยคเดียว + เปิดรายการรถเทิร์น (มีรายการรอประเมินอยู่แล้ว = เติมในรายการเดิม)
async function saveFacts(db, c, f, me, companyId) {
  const data = {}
  if (f.model) {
    const { getVehicles } = await import('../data/vehicleDatabase.js')
    const car = splitInterest(f.model, getVehicles()) || { model: f.model, variant: '' }
    data.interestedModel = car.model; data.interestedVariant = car.variant
  }
  if (f.color) data.interestedColor = f.color
  for (const k of ['budget', 'occupation', 'monthlyIncome', ...PROFILE]) if (f[k]) data[k] = f[k]
  if (Object.keys(data).length) { await db.updateDocData('customers', c.id, data); Object.assign(c, data) }
  if (!f.trade) return
  const oldCar = [f.trade.car, f.trade.year].filter(Boolean).join(' ')
  let filters = []
  try { filters = (await import('../core/companyScope.js')).companyScopeFilters() } catch { filters = [] }
  const rows = await db.listDocs('trade_ins', filters, 'date', 'desc', 500).then(r => r.filter(x => !x.deleted)).catch(() => [])
  const open = (rows || []).find(r => r && !r.deleted && r.status === 'appraisal' && r.customerId === c.id)
  const patch = { ...(oldCar ? { oldCar } : {}), ...(f.trade.mileage ? { mileage: f.trade.mileage } : {}) }
  if (open) { if (Object.keys(patch).length) await db.updateDocData('trade_ins', open.id, patch); return }
  await db.createDoc('trade_ins', { customer: fullName(c), customerId: c.id, plate: '—', mileage: 0, grade: '-', marketPrice: 0, offerPrice: 0, outstandingLoan: 0, accidentHistory: false, status: 'appraisal', newCar: c.interestedModel || '—', date: ymdBangkok(new Date()), createdBy: me, via: 'lami', companyId: c.companyId ?? companyId ?? null, ...patch, oldCar: oldCar || '—' })
}

export async function runLamiCommand(cmd, { me = '', db, companyId, followupFilters = [] } = {}) {
  const c = cmd.customer
  if (cmd.kind === 'handoff') return (await import('./handoffSend.js')).sendNameHandoff(cmd, { me, db })
  if (cmd.kind === 'appt') {
    let filters = []
    try { filters = (await import('../core/companyScope.js')).companyScopeFilters() } catch { filters = [] }
    return runApptCmd(cmd, { db, me, filters, today: cmd.today || ymdBangkok(new Date()), followup: async (r, cust) => {
      if (r._col === 'test_drives') return (await import('./testDriveFollowup.js')).scheduleTestDriveFollowup({ ...r, customerId: r.customerId || cust.id }, { status: 'no_show', result: null })
      return (await import('./showroomFollowup.js')).scheduleNoShowFollowup(r, cust.id)
    } })
  }
  if (cmd.kind === 'claimreq') {
    const rec = { staffName: me || '-', dept: 'other', cat: cmd.cat, desc: cmd.desc, amount: cmd.amount, date: cmd.date || ymdBangkok(new Date()), status: 'pending', approvedBy: null, paidDate: null, receipt: false, via: 'lami', companyId: companyId ?? null }
    await db.createDoc('expense_claims', rec)
    try { const { notifyTeam } = await import('./teamNotify.js'); notifyTeam({ ...requestNotice({ type: 'finance', roles: ['finance', 'hr', 'manager'], what: `เบิกค่าใช้จ่าย ฿${cmd.amount.toLocaleString('en-US')}`, staff: rec.staffName, link: '/hr/expense', detail: cmd.desc }) }) } catch { /* แจ้งไม่ได้ ใบเบิกยังอยู่ */ }
    return `🧾 ส่งเบิก ฿${cmd.amount.toLocaleString('en-US')} (${cmd.desc}) แล้ว รออนุมัติ · ดูได้ที่หน้าเบิกค่าใช้จ่าย`
  }
  if (cmd.kind === 'remind') {
    await db.createDoc('tasks', { ...remindTask(cmd, me), companyId: companyId ?? null })
    return `⏰ ตั้งเตือน "${cmd.title}" วันที่ ${remindWhen(cmd)} แล้ว · ดูได้ในหน้างานและปฏิทิน`
  }
  if (cmd.kind === 'fu' && cmd.show) {
    let f = []
    try { f = (await import('../core/companyScope.js')).companyScopeFilters() } catch { f = [] }
    const OUT = ['cancelled', 'no_show', 'noshow', 'arrived', 'done'], seller = String(c.assignedTo || '').trim() || me
    const rows = (await db.listDocs('appointments', f, 'date', 'desc', 500).catch(() => []) || []).filter(a => a && !a.deleted && a.date === cmd.dueDate && !OUT.includes(a.status))
    const same = rows.find(a => a.customerId === c.id)
    if (same) await db.updateDocData('appointments', same.id, { time: cmd.time, purpose: cmd.show })
    else await db.createDoc('appointments', { custName: fullName(c), phone: c.phone || '', date: cmd.dueDate, time: cmd.time, purpose: cmd.show, interestedIn: c.interestedModel || '', salesperson: seller, source: 'Sale Team', budget: 0, note: 'นัดผ่าน LAMI', status: 'scheduled', email: '', customerId: c.id, via: 'lami', companyId: c.companyId ?? companyId ?? null })
    if (cmd.temp && cmd.temp !== c.temperature) { await db.updateDocData('customers', c.id, { temperature: cmd.temp }); c.temperature = cmd.temp }
    const clash = rows.find(a => a.customerId !== c.id && a.time === cmd.time && String(a.salesperson || '').trim() === seller)
    return `🏬 ${same ? 'แก้เวลานัด' : 'นัดเข้าโชว์รูม'} ${fullName(c)} วันที่ ${dmy(cmd.dueDate)} เวลา ${cmd.time} น. แล้ว${clash ? ` · ⚠️ เวลานี้มีนัดกับ ${clash.custName || 'ลูกค้าอีกคน'} อยู่แล้ว` : ''}`
  }
  if (cmd.kind === 'fu') {
    const { buildManualFollowup } = await import('./customerFollowups.js')
    const f = buildManualFollowup(c, { dueDate: cmd.dueDate, type: cmd.type, note: cmd.note, me, purpose: c.stage === 'lead' || c.stage === 'pp' ? 'ติดตาม Lead ใหม่' : 'ทั่วไป' })
    await db.createDoc('followups', { ...f, ...(cmd.time ? { time: cmd.time } : {}), companyId: c.companyId ?? companyId ?? null })
    if (cmd.temp && cmd.temp !== c.temperature) { await db.updateDocData('customers', c.id, { temperature: cmd.temp }); c.temperature = cmd.temp }
    return `📅 นัดติดตาม ${fullName(c)} วันที่ ${dmy(cmd.dueDate)}${cmd.time ? ' เวลา ' + cmd.time + ' น.' : ''}${cmd.temp ? ' · ' + cmd.temp.toUpperCase() : ''} แล้ว`
  }
  if (cmd.kind === 'log') {
    // นัดที่ถึงกำหนดแล้ว (วันนี้/เลยกำหนด) → ปิดเป็น "ทำแล้ว" พร้อมผล · ไม่มีนัดค้าง → ลงไทม์ไลน์ (comm_logs)
    const today = cmd.today || new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    let rows = []
    try { rows = await db.listDocs('followups', followupFilters, 'dueDate', 'asc', 2000) } catch { rows = [] }
    const due = rows.filter(f => f && !f.deleted && f.customerId === c.id && f.status === 'pending' && String(f.dueDate || '').slice(0, 10) <= today)
    const result = `${cmd.contacted ? '' : '📵 '}${cmd.text}`
    for (const f of due) await db.updateDocData('followups', f.id, { status: 'done', result })
    if (!due.length) await db.createDoc('comm_logs', { customerId: c.id, type: cmd.type || 'call', note: result, createdBy: me, companyId: c.companyId ?? companyId ?? null })
    if (cmd.contacted) {
      const now = new Date().toISOString()
      await db.updateDocData('customers', c.id, { lastContactAt: now, ...(c.firstContactAt ? {} : { firstContactAt: now }) })
      c.lastContactAt = now
    }
    if (cmd.temp && cmd.temp !== c.temperature) { await db.updateDocData('customers', c.id, { temperature: cmd.temp }); c.temperature = cmd.temp }
    if (cmd.facts) await saveFacts(db, c, cmd.facts, me, companyId)
    if (cmd.next) {
      const { buildManualFollowup } = await import('./customerFollowups.js')
      const f = buildManualFollowup(c, { dueDate: cmd.next.dueDate, type: cmd.type === 'line' ? 'line' : 'call', note: cmd.text.slice(0, 120), me, purpose: c.stage === 'lead' || c.stage === 'pp' ? 'ติดตาม Lead ใหม่' : 'ทั่วไป' })
      await db.createDoc('followups', { ...f, ...(cmd.next.time ? { time: cmd.next.time } : {}), ...(due.find(x => x.sourceQuotationId) ? { sourceQuotationId: due.find(x => x.sourceQuotationId).sourceQuotationId } : {}), companyId: c.companyId ?? companyId ?? null })
    }
    // (v1.0.2929) มาโชว์รูมจริง + มีนัดโชว์รูมวันนี้ → ลงว่า "มาแล้ว" ในตารางนัดให้ด้วย (เหมือน LINE)
    let came = ''
    if (cmd.type === 'visit' && /(?:มา|เข้า|แวะ)\s*(?:ที่)?\s*(?:ถึง|โชว์รูม|ร้าน|ดูรถ)/.test(cmd.said || cmd.text)) {
      let filters = []
      try { filters = (await import('../core/companyScope.js')).companyScopeFilters() } catch { filters = [] }
      const a = openApptsOf(await db.listDocs('appointments', filters, 'date', 'desc', 500).catch(() => []) || [], c, today).find(r => String(r.date).slice(0, 10) === today)
      if (a) { await db.updateDocData('appointments', a.id, { status: 'arrived', arrivedAt: new Date().toISOString(), arrivedVia: 'lami' }); came = ' · 🏬 ลงว่ามาตามนัดแล้ว' }
    }
    return `✅ บันทึกแล้ว: ${fullName(c)}${came}${due.length ? ` · ปิดนัด ${due.length} รายการ` : ''}${cmd.next ? ` · นัดต่อ ${dmy(cmd.next.dueDate)}${cmd.next.time ? ' ' + cmd.next.time + ' น.' : ''}` : ''}`
  }
  if (cmd.kind === 'bkcar' || cmd.kind === 'bkgift') {
    let cf = []
    try { cf = (await import('../core/companyScope.js')).companyScopeFilters() } catch { cf = [] }
    const all = await db.listDocs('bookings', cf, 'bookingDate', 'desc', 5000)
    const own = openBookingsOf({ customerId: c.id, phone: c.phone }, all), linked = openBookingsOf({ customerId: c.id }, all.filter(b => b?.id === c.bookingId).map(b => ({ ...b, customerId: c.id })))
    const rows = own.length ? own : linked
    if (!rows.length) return `ℹ️ ${fullName(c)} ไม่มีใบจองที่ยังเปิดอยู่`
    if (rows.length > 1) return `ℹ️ ${fullName(c)} มีใบจองที่ยังเปิดอยู่ ${rows.length} ใบ (${rows.map(b => b.bookingNo || b.model).filter(Boolean).join(', ')}) — เปิดหน้าใบจองแล้วแก้ใบที่ต้องการ`
    const r = cmd.kind === 'bkgift' ? giftText(cmd.set, rows[0]) : carChangeText(cmd.set, rows[0], { catalog: (await import('../data/vehicleDatabase.js')).getVehicles() })
    if (Object.keys(r.patch).length) await db.updateDocData('bookings', rows[0].id, r.patch)
    return r.text
  }
  if (cmd.kind === 'svcset') {
    let cf = []
    try { cf = (await import('../core/companyScope.js')).companyScopeFilters() } catch { cf = [] }
    const [bookings, appts] = await Promise.all([db.listDocs('bookings', cf, 'bookingDate', 'desc', 5000).catch(() => []), db.listDocs('service_appointments', cf, 'date', 'desc', 1000)])
    const plan = serviceSetPlan(cmd.set, c, { bookings, appts, today: ymdBangkok(new Date()) })
    if (plan.id) await db.updateDocData('service_appointments', plan.id, plan.patch)
    else await db.createDoc('service_appointments', { ...plan.row, companyId: c.companyId ?? companyId ?? null })
    return serviceSetText(cmd.set, c, plan)
  }
  if (cmd.kind === 'deliv') {
    await db.updateDocData('bookings', c.bookingId, { deliveryDate: cmd.dueDate, ...(cmd.time ? { deliveryTime: cmd.time } : {}), updatedAt: new Date().toISOString() })
    return `🚗 นัดส่งมอบ ${fullName(c)} วันที่ ${dmy(cmd.dueDate)}${cmd.time ? ' เวลา ' + cmd.time + ' น.' : ''} แล้ว`
  }
  if (cmd.kind === 'move' || cmd.kind === 'unfu') {
    let rows = []
    try { rows = await db.listDocs('followups', followupFilters, 'dueDate', 'asc', 2000) } catch { rows = [] }
    const pending = rows.filter(f => f && !f.deleted && f.customerId === c.id && f.status === 'pending')
      .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')))
    if (cmd.kind === 'unfu') {
      for (const f of pending) await db.updateDocData('followups', f.id, { status: 'skipped', result: 'ยกเลิกนัด' + (me ? ` (${me})` : '') })
      return pending.length ? `🗑️ ยกเลิกนัดของ ${fullName(c)} แล้ว ${pending.length} รายการ` : `${fullName(c)} ไม่มีนัดค้างอยู่แล้ว`
    }
    const f = pending[0]
    if (f) {
      const from = String(f.dueDate || '').slice(0, 10)
      await db.updateDocData('followups', f.id, { dueDate: cmd.dueDate, ...(cmd.time ? { time: cmd.time } : {}), note: `${f.note ? f.note + ' · ' : ''}เลื่อนจาก ${dmy(from)}`.slice(0, 200) })
      return `📅 เลื่อนนัด ${fullName(c)} จาก ${dmy(from)} เป็น ${dmy(cmd.dueDate)}${cmd.time ? ' ' + cmd.time + ' น.' : ''} แล้ว`
    }
    const { buildManualFollowup } = await import('./customerFollowups.js')
    const nf = buildManualFollowup(c, { dueDate: cmd.dueDate, type: 'call', note: 'นัดใหม่ (ไม่มีนัดเดิมให้เลื่อน)', me, purpose: c.stage === 'lead' || c.stage === 'pp' ? 'ติดตาม Lead ใหม่' : 'ทั่วไป' })
    await db.createDoc('followups', { ...nf, ...(cmd.time ? { time: cmd.time } : {}), companyId: c.companyId ?? companyId ?? null })
    return `📅 ${fullName(c)} ไม่มีนัดเดิม — สร้างนัด ${dmy(cmd.dueDate)}${cmd.time ? ' ' + cmd.time + ' น.' : ''} ให้แล้ว`
  }
  if (cmd.kind === 'note') {
    await db.createDoc('customer_notes', { customerId: c.id, customer: fullName(c), type: cmd.type || 'internal', text: cmd.text, staff: me, time: new Date().toISOString(), pinned: false, companyId: c.companyId ?? companyId ?? null })
    if (cmd.complaint) {
      let filters = []
      try { filters = (await import('../core/companyScope.js')).companyScopeFilters() } catch { filters = [] }
      const rows = await db.listDocs('complaints', filters, 'createdAt', 'desc', 300).catch(() => [])
      const rec = complaintRecord(cmd.complaint, c, { today: ymdBangkok(new Date()), rows })
      if (rec && !rec.dup) { await db.createDoc('complaints', { ...rec, via: 'lami', companyId: c.companyId ?? companyId ?? null }); return `📝 จดไว้ที่ ${fullName(c)} และเปิดเรื่องร้องเรียน "${cmd.complaint.subject}" แล้ว · โทรดูแลลูกค้าวันนี้ด้วยครับ` }
    }
    const worry = cmd.story && /แบต|ชาร์จ|คอนโด|กิโล|กม|หอพัก|อพาร์|ไกล|ค่าไฟ|น้ำมัน/.test(cmd.text) ? (await import('./modelQuestions.js')).worryLines(cmd.text, c.interestedModel, (await import('../data/vehicleDatabase.js')).getVehicles()) : '' // (v1.0.2914)
    // (v1.0.2915) ลูกค้าต่อราคา → คิดส่วนลดที่ต้องขอให้
    if (cmd.story && /เหลือ|ต่อ|ขอ|ลด/.test(cmd.text)) {
      const wp = wantedPrice(c, (await import('../data/vehicleDatabase.js')).getVehicles()), off = (await import('./storyTips.js')).bargainOff(cmd.text, wp?.price)
      if (off) return `📝 จดไว้ที่ ${fullName(c)} แล้ว\n🧮 ราคาตั้ง ${wp.car} ฿${wp.price.toLocaleString('en-US')} → ต้องลด ฿${off.toLocaleString('en-US')}\n💰 ขออนุมัติ: ${String(c.firstName || '').trim().split(/\s+/)[0]}ขอส่วนลด ${off}`
    }
    const tip = worry || (cmd.story ? (await import('./storyTips.js')).storyTip(cmd.text, { first: String(c.firstName || '').trim().split(/\s+/)[0], model: c.interestedModel }) : '') // (v1.0.2913)
    return `📝 จดไว้ที่ ${fullName(c)} แล้ว${tip ? '\n' + tip : ''}`
  }
  if (cmd.kind === 'revive') {
    const now = new Date().toISOString()
    const patch = { isLost: false, lostReason: '', lostAt: null, stageChangedAt: now, prevLostReason: c.lostReason || '', revivedAt: now, temperature: 'warm' }
    await db.updateDocData('customers', c.id, patch)
    Object.assign(c, patch)
    return `↩️ ดึง ${fullName(c)} กลับมาติดตามแล้ว (🟡 Warm) · นัดโทรต่อได้เลย เช่น "นัด${c.firstName || ''} พรุ่งนี้ 10 โมง"`
  }
  if (cmd.kind === 'lost') {
    const patch = { isLost: true, lostReason: cmd.reason, lostAt: new Date().toISOString() }
    await db.updateDocData('customers', c.id, patch)
    Object.assign(c, patch)
    let nq = 0
    try { const { closeAutoLeadFollowups, closeQuotesForLostCustomer } = await import('./leadFollowups.js'); await closeAutoLeadFollowups(c.id, `ปิดอัตโนมัติ: เสียดีล (${cmd.reason})`); nq = await closeQuotesForLostCustomer(c, cmd.reason) } catch {}
    return `⬛ มาร์ค ${fullName(c)} เป็นเสียดีลแล้ว (${cmd.reason})${nq ? `\n📄 ปิดใบเสนอราคาที่ค้างให้ด้วย ${nq} ใบ` : ''}`
  }
  if (cmd.kind === 'rename') {
    const before = { ...c }
    await db.updateDocData('customers', c.id, cmd.name)
    Object.assign(c, cmd.name)
    let synced = 0
    try { synced = await (await import('./contactSyncDb.js')).syncCustomerContact(c.id, before, c) } catch { /* ชื่อลูกค้าบันทึกแล้ว */ }
    return `✏️ แก้ชื่อ ${fullName(before)} เป็น ${fullName(c)} แล้ว${contactNote(synced)}${c.bookingId ? '\n' + RENAME_SHEET_NOTE : ''}`
  }
  if (cmd.kind === 'phone') {
    const before = { ...c }
    await db.updateDocData('customers', c.id, { phone: cmd.phone })
    c.phone = cmd.phone
    let synced = 0
    try { synced = await (await import('./contactSyncDb.js')).syncCustomerContact(c.id, before, c) } catch { /* เบอร์ลูกค้าบันทึกแล้ว */ }
    return `📞 บันทึกเบอร์ ${fullName(c)} เป็น ${cmd.phone} แล้ว${contactNote(synced)}`
  }
  if (cmd.kind === 'tiresult') {
    let filters = []
    try { filters = (await import('../core/companyScope.js')).companyScopeFilters() } catch { filters = [] }
    const rows = await db.listDocs('trade_ins', filters, 'date', 'desc', 500).then(r => r.filter(x => !x.deleted)).catch(() => [])
    const nm = x => String(x || '').replace(/\s+/g, '')
    const open = (rows || []).filter(r => r && !r.deleted && ['appraisal', 'offered', 'accepted'].includes(r.status) && (r.customerId === c.id || (!r.customerId && nm(r.customer) === nm(fullName(c)))))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
    if (!open) return `ℹ️ ยังไม่มีรายการรถเทิร์นที่เปิดอยู่ของ ${fullName(c)} — บันทึกราคาก่อน: "รถเทิร์น${c.firstName || ''} 3 แสน"`
    if (await ask(db, 'trade_ins', open.id, { status: cmd.result }, `รถเทิร์นของ ${fullName(c)} → ${cmd.result === 'accepted' ? 'ลูกค้าตกลงราคา' : 'ลูกค้าไม่เอาราคา'}`, { status: open.status || '' })) return ASKED
    return cmd.result === 'accepted' ? `✅ ${fullName(c)} ตกลงราคารับเทิร์นแล้ว — ใบเสนอ/ใบจองหักให้เอง` : `❌ บันทึกว่า ${fullName(c)} ไม่เอาราคารับเทิร์นแล้ว`
  }
  if (cmd.kind === 'tiprice') {
    let filters = []
    try { filters = (await import('../core/companyScope.js')).companyScopeFilters() } catch { filters = [] }
    const rows = await db.listDocs('trade_ins', filters, 'date', 'desc', 500).then(r => r.filter(x => !x.deleted)).catch(() => [])
    const nm = x => String(x || '').replace(/\s+/g, '')
    const open = (rows || []).filter(r => r && !r.deleted && !['declined', 'sold', 'received'].includes(r.status) && (r.customerId === c.id || (!r.customerId && nm(r.customer) === nm(fullName(c)))))
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
    const day = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
    if (open) { if (await ask(db, 'trade_ins', open.id, { offerPrice: cmd.offer, status: open.status === 'accepted' ? 'accepted' : 'offered', ...(cmd.loan != null ? { outstandingLoan: cmd.loan } : {}), ...(open.customerId ? {} : { customerId: c.id }) }, `ราคารับเทิร์นของ ${fullName(c)} ฿${cmd.offer.toLocaleString('en-US')}`, { status: open.status || '', offerPrice: open.offerPrice || '' })) return ASKED }
    else await db.createDoc('trade_ins', { customer: fullName(c), customerId: c.id, oldCar: '—', plate: '—', mileage: 0, grade: '-', marketPrice: 0, offerPrice: cmd.offer, outstandingLoan: cmd.loan || 0, accidentHistory: false, status: 'offered', newCar: c.interestedModel || '—', date: day, createdBy: me || '', companyId: c.companyId ?? companyId ?? null })
    const loan = cmd.loan != null ? cmd.loan : Number(open?.outstandingLoan) || 0
    return `🔄 บันทึกราคารับเทิร์น ${fullName(c)} ฿${cmd.offer.toLocaleString('en-US')}${loan ? ` (สุทธิ ฿${Math.max(cmd.offer - loan, 0).toLocaleString('en-US')})` : ''} แล้ว — ออกใบเสนอราคาจะหักให้เอง`
  }
  if (cmd.kind === 'finresult') {
    const fd = await import('./finDocList.js')
    let filters = []
    try { filters = (await import('../core/companyScope.js')).companyScopeFilters() } catch { filters = [] }
    const apps = await db.listDocs('finance_applications', filters, 'submittedDate', 'desc', 300).catch(() => [])
    const pool = (apps || []).filter(a => a && (cmd.result === 'submitted' ? a.status === 'draft' : a.status !== 'approved'))
    const app = fd.pickFinApp(fd.appsOfBank(pool, cmd.bank), c)
    const other = !app && cmd.bank ? fd.pickFinApp(pool, c) : null
    if (other) return `ℹ️ ใบยื่นในแอปของ ${fullName(c)} เป็นของ ${other.bank} ไม่ใช่ ${cmd.bank} — ยังไม่ได้เปลี่ยนสถานะ`
    const first = String(c.firstName || c.nickname || '').trim()
    // (v1.0.2841) ไม่มีใบยื่นในแอป แต่มีใบจองเปิดอยู่ → ลงผลในใบจอง
    if (!app && cmd.result !== 'submitted' && db.updateDocData && !fd.pickFinApp(apps || [], c, { withRejected: true })) {
      const dr = await import('./docReader.js')
      const bp = dr.finPlanFromBooking({ result: cmd.result, loanAmount: finAmountFromText(cmd.said || '') }, c, await db.listDocs('bookings', filters, 'createdAt', 'desc', 3000).catch(() => []), { today: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10) })
      const fb = bp && await import('./finBookingSync.js').then(m => m.syncFinBooking({ ...bp.app, ...bp.data }, cmd.result, c)).catch(() => null)
      if (fb) {
        const d = dr.finResultDone(bp, c)
        let copied = false
        if (d.copy) try { await navigator.clipboard.writeText(d.copy); copied = true } catch { copied = false }
        return `${d.line}\n${fb.line}${copied ? '\n📋 คัดลอกข้อความแจ้งลูกค้าแล้ว วางใน LINE ลูกค้าได้เลย' : ''}`
      }
    }
    if (!app) return `ℹ️ ยังไม่มีใบยื่นไฟแนนซ์${cmd.result === 'submitted' ? 'ที่เป็นร่าง' : ''}ของ ${fullName(c)} ในแอป — พิมพ์ "ยื่นไฟแนนซ์ ${first}" เพื่อเปิดฟอร์ม`
    const day = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
    const data = cmd.result === 'approved' ? { status: 'approved', approvedDate: day, ...typedLoanPatch(cmd.said || '', app) } : cmd.result === 'rejected' ? { status: 'rejected', rejectedDate: day } : { status: 'submitted', submittedDate: day }
    if (await ask(db, 'finance_applications', app.id, data, `ผลไฟแนนซ์ ${fullName(c)}${app.bank ? ` (${app.bank})` : ''} → ${cmd.result === 'approved' ? 'อนุมัติ' : cmd.result === 'rejected' ? 'ไม่ผ่าน' : 'ส่งแล้ว'}`, { status: app.status || '' })) return ASKED
    const fb = db.updateDocData ? await import('./finBookingSync.js').then(m => m.syncFinBooking(app.id, data.status, c)).catch(() => null) : null
    const fbLine = `${data.askedLoan ? `\n${shortLoanLine({ ...app, ...data })}` : ''}${fb?.line ? `\n${fb.line}` : ''}`
    if (cmd.result === 'submitted') { const pg = fd.docsProgress(app.documents, app.occupation); return `📤 ใบยื่นไฟแนนซ์ ${fullName(c)}${app.bank ? ` (${app.bank})` : ''} → ส่งแล้ว รอผล${pg.missing.length ? `\n⚠️ เอกสารยังขาด ${pg.missing.join(', ')}` : ''}${fbLine}` }
    const msg = cmd.result === 'approved' ? fd.finApprovedText({ ...app, ...data }) : fd.finRejectedText({ ...app, ...data })
    let copied = false
    try { await navigator.clipboard.writeText(msg); copied = true } catch { copied = false }
    // (v1.0.2126) ไม่ผ่าน → ธนาคารอื่น + คำสั่งยื่นใหม่ (เหมือน LINE)
    let retry = ''
    if (cmd.result === 'rejected') { const banks = await db.listDocs('finance_banks', [], 'name', 'asc', 50).catch(() => []); retry = '\n' + fd.finRetryHint(first, app.bank || '', banks, apps).replace('💡 ยื่นใหม่พิมพ์:', '💡 ยื่นใหม่พิมพ์ใน LAMI:') }
    return `${cmd.result === 'approved' ? '✅' : '⛔'} ใบยื่นไฟแนนซ์ ${fullName(c)}${app.bank ? ` (${app.bank})` : ''} → ${cmd.result === 'approved' ? 'อนุมัติ' : 'ไม่ผ่าน'}${copied ? '\n📋 คัดลอกข้อความแจ้งลูกค้าแล้ว วางใน LINE ได้เลย' : ''}${retry}${fbLine || '\n📌 อย่าลืมแก้สถานะไฟแนนซ์ในใบจอง (Google Sheet)'}`
  }
  if (cmd.kind === 'facts') {
    await saveFacts(db, c, cmd.facts, me, companyId)
    await db.createDoc('customer_notes', { customerId: c.id, customer: fullName(c), type: 'internal', text: cmd.text, staff: me, time: new Date().toISOString(), pinned: false, companyId: c.companyId ?? companyId ?? null })
    if (cmd.next) {
      const { buildManualFollowup } = await import('./customerFollowups.js')
      const f = buildManualFollowup(c, { dueDate: cmd.next.dueDate, type: 'call', note: cmd.text.slice(0, 120), me, purpose: c.stage === 'lead' || c.stage === 'pp' ? 'ติดตาม Lead ใหม่' : 'ทั่วไป' })
      await db.createDoc('followups', { ...f, ...(cmd.next.time ? { time: cmd.next.time } : {}), companyId: c.companyId ?? companyId ?? null })
    }
    return `✅ บันทึก ${fullName(c)}: ${factsLabel(cmd.facts)}${cmd.next ? ` · นัด ${dmy(cmd.next.dueDate)}${cmd.next.time ? ' ' + cmd.next.time + ' น.' : ''}` : ''} แล้ว`
  }
  if (cmd.kind === 'pref') {
    await db.updateDocData('customers', c.id, cmd.data)
    Object.assign(c, cmd.data)
    return `${cmd.label.replace(/^🎨 /, '🎨 บันทึก ')} แล้ว`
  }
  if (cmd.kind === 'model') {
    const { getVehicles } = await import('../data/vehicleDatabase.js')
    const car = splitInterest(cmd.model, getVehicles()) || { model: cmd.model, variant: '' }
    await db.updateDocData('customers', c.id, { interestedModel: car.model, interestedVariant: car.variant, ...(cmd.color ? { interestedColor: cmd.color } : {}) })
    c.interestedModel = car.model; c.interestedVariant = car.variant
    if (cmd.color) c.interestedColor = cmd.color
    if (cmd.also) await db.createDoc('customer_notes', { customerId: c.id, customer: fullName(c), type: 'internal', text: `สนใจ ${car.variant || cmd.model} · กำลังเทียบกับ ${cmd.also}`, staff: me, time: new Date().toISOString(), pinned: false, companyId: c.companyId ?? companyId ?? null })
    return `🚗 บันทึกว่า ${fullName(c)} สนใจ ${car.variant || cmd.model}${cmd.color ? ' สี' + cmd.color : ''}${cmd.also ? ` · กำลังเทียบกับ ${cmd.also}` : ''} แล้ว`
  }
  if (cmd.kind === 'assign') {
    await db.updateDocData('customers', c.id, { assignedTo: cmd.to })
    const from = c.assignedTo || ''
    c.assignedTo = cmd.to
    // (v1.0.2795) นัดที่ค้างย้ายตามไปให้คนใหม่ (เหมือนย้ายในหน้าลูกค้า/LINE)
    let moved = 0
    if (db.listDocs) try {
      const { followupsToMove } = await import('./leadAssign.js')
      for (const f of followupsToMove(await db.listDocs('followups', followupFilters, 'dueDate', 'asc', 2000), c.id, from, cmd.to)) { await db.updateDocData('followups', f.id, { salesperson: cmd.to }); moved++ }
    } catch { /* ย้ายนัดไม่ได้ ยังแก้เองได้ในหน้า Follow-up */ }
    return `👤 ${fullName(c)} ให้ ${cmd.to} ดูแลแล้ว${moved ? ` · ย้ายนัดติดตาม ${moved} นัดไปด้วย` : ''}`
  }
  if (cmd.kind === 'temp') {
    await db.updateDocData('customers', c.id, { temperature: cmd.temp })
    c.temperature = cmd.temp
    return `✅ ${fullName(c)} เป็น ${cmd.temp.toUpperCase()} แล้ว`
  }
  return ''
}

// (v1.0.1529) ข้อมูลตั้งต้นของฟอร์มใบเสนอราคา (รูปแบบเดียวกับปุ่ม 📄 ในหน้าลูกค้า → sessionStorage 'lamom_quote_prefill')
export function quotePrefill(cmd) {
  const c = cmd?.customer || {}
  return { customerId: c.id || '', customerName: fullName(c), phone: c.phone || '', email: c.email || '', lineId: c.lineId || '', interestedModel: cmd?.model || carWanted(c), ...(cmd?.discount > 0 ? { discount: cmd.discount } : {}), ...(cmd?.cash ? { payType: 'cash' } : {}),
    ...(cmd?.edit ? { editLatest: true, editModel: cmd.model || '', ...(cmd.discountMore ? { discountMore: true } : {}) } : {}), ...(cmd?.downPct != null ? { downPct: cmd.downPct } : {}), ...(cmd?.downPayment > 0 ? { downPayment: cmd.downPayment } : {}), ...(cmd?.term ? { term: cmd.term } : {}) }
}

// (v1.0.2100) ข้อมูลตั้งต้นฟอร์มยื่นไฟแนนซ์ (sessionStorage 'lamom_finance_prefill' แบบเดียวกับปุ่มในใบจอง)
// ราคาจากแคตตาล็อกรุ่นที่ลูกค้าสนใจ ดาวน์ % → บาท (ไม่รู้ราคาก็ส่ง downPct ไป ฟอร์มคิดให้ตอนกรอกราคา)
export function finApplyPrefill(cmd, vehicles = []) {
  const c = cmd?.customer || {}
  const model = cmd?.model || carWanted(c)
  const spec = model ? parsePaySpec(`ผ่อน ${model} ดาวน์ ${cmd?.downPct ?? 25}% ${cmd?.months || 60} งวด`, vehicles) : null
  const price = spec?.price > 0 ? spec.price : 0
  const pct = cmd?.downPct
  return {
    customerId: c.id || '', custName: fullName(c), phone: c.phone || '', occupation: c.occupation || '',
    vehicle: spec?.car ? spec.car.replace(' (รุ่นเริ่มต้น)', '') : model,
    vehiclePrice: price || '', downPayment: price && pct != null ? Math.round(price * pct / 100) : '',
    ...(pct != null ? { downPct: pct } : {}), ...(cmd?.months ? { tenure: cmd.months } : {}), ...(cmd?.bank ? { bank: cmd.bank } : {}),
  }
}
