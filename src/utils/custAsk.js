// (v1.0.2867) ถามเจาะเรื่องเดียวของลูกค้าคนหนึ่ง: "วิภาจองสีอะไร" · "วิภารับรถวันไหน" · "ป้ายวิภามายัง" · "ใครเป็นเซลส์ของวิภา"
// → { who, topic } แล้วตอบบรรทัดแรกตรงคำถาม (custAskLine) ก่อนการ์ดลูกค้า · ฟังก์ชันล้วน ใช้ทั้ง LAMI และ LINE
import { isCashBooking } from './finance.js'
import { payAskName } from './payAsk.js'
import { dmy } from './format.js'
import { carOf } from './carLabel.js'
import { bookingColor, bookingDiscount } from './bookingFields.js'
import { quoteStatusLine, negLine } from './customerSalesLines.js'
import { bookingNextStep } from './bookingNext.js'
import { careDueItems } from './careDue.js'
import { bookingFinanceLine } from './financeQueue.js'

const WHO = '(?:คุณ|ลูกค้า)?\\s*([ก-๙][ก-๙.]{1,24}(?: [ก-๙.]{2,24})?)'
const LAZY = '(?:คุณ|ลูกค้า)?\\s*([ก-๙][ก-๙.]{1,24}?(?: [ก-๙.]{2,24}?)?)'
const MUCH = '(?:เท่าไหร่|เท่าไร|เท่าไหร|กี่บาท|กี่เปอร์เซ็นต์|กี่%)'
const WHEN = '(?:วันไหน|เมื่อไหร่|เมื่อไร|วันที่เท่าไหร่|กี่โมง)'
const YET = '(?:แล้ว)?\\s*(?:หรือ|รึ)?\\s*(?:ยัง|ไหม|มั้ย)'
const R = (s, topic) => [new RegExp(`^${s}$`), topic]
const RULES = [
  // (v1.0.2967) ทำไมยังไม่จอง / ติดอะไรอยู่ / โอกาสปิด / คุ้มไหมที่จะตาม / ควรเสนออะไร → สรุปจากข้อมูลที่มี + สิ่งที่ควรทำก่อน
  R(`(?:ทำไม|เพราะอะไร)\\s*${LAZY}\\s*(?:ถึง)?\\s*(?:ยัง)?\\s*ไม่\\s*(?:จอง|ซื้อ|ตัดสินใจ|ปิด|เอา)(?:ซักที|สักที|รถ|อีก)*`, 'why'),
  R(`${LAZY}\\s*(?:ทำไม|เพราะอะไร)\\s*(?:ถึง)?\\s*(?:ยัง)?\\s*ไม่\\s*(?:จอง|ซื้อ|ตัดสินใจ|ปิด|เอา)(?:ซักที|สักที|รถ|อีก)*`, 'why'),
  R(`${LAZY}\\s*(?:ยัง)?\\s*(?:ติด|ลังเล|กังวล|ห่วง)\\s*(?:เรื่อง|ที่|ตรง)?\\s*(?:อะไร|ไหน|ตรงไหน)(?:อยู่|บ้าง)*`, 'why'),
  R(`(?:โอกาส|เปอร์เซ็นต์)\\s*(?:ปิด|ซื้อ|จอง|ปิดการขาย)(?:ได้)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:มี)?\\s*(?:กี่\\s*(?:%|เปอร์เซ็นต์|เปอร์เซนต์)|แค่ไหน|เท่าไหร่|เท่าไร|มากไหม|เยอะไหม)`, 'why'),
  R(`${LAZY}\\s*(?:มี)?\\s*(?:โอกาส|แนวโน้ม)\\s*(?:จะ)?\\s*(?:ปิด|ซื้อ|จอง|ปิดการขาย)?(?:ได้)?\\s*(?:ไหม|มั้ย|แค่ไหน|กี่\\s*(?:%|เปอร์เซ็นต์|เปอร์เซนต์)|เท่าไหร่)`, 'why'),
  R(`${LAZY}\\s*(?:จะ|น่า)\\s*(?:ซื้อ|จอง|ปิด)\\s*(?:จริง|ได้)?\\s*(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า)`, 'why'),
  R(`${LAZY}\\s*(?:คุ้ม|น่า|ควร)\\s*(?:ค่า)?\\s*(?:ไหม|มั้ย)?\\s*(?:ที่)?\\s*(?:จะ)?\\s*ตาม\\s*(?:ต่อ)?\\s*(?:ไหม|มั้ย|หรือเปล่า)?`, 'why'),
  R(`(?:ควร|ต้อง|จะ)?\\s*(?:เสนอ|ปิดการขาย|ปิด)\\s*(?:อะไร|ยังไง|อย่างไร|ไง)\\s*(?:ดี)?\\s*(?:ให้|กับ)?\\s*${LAZY}\\s*(?:ดี)?`, 'why'),
  R(`${LAZY}\\s*(?:ควร|จะ|ต้อง)\\s*(?:ปิดการขาย|ปิด|เสนอ)\\s*(?:อะไร|ยังไง|อย่างไร|ไง)\\s*(?:ดี|ต่อ)*`, 'why'),
  // (v1.0.2987) เคยมาโชว์รูมไหม มากี่ครั้ง
  R(`${LAZY}\\s*(?:โทร|ทัก|ไลน์)มา\\s*(?:ครั้ง)?\\s*(?:ล่าสุด|สุดท้าย)?\\s*${WHEN}`, 'last'), // (v1.0.3133) ลูกค้าโทรมาล่าสุด
  R(`^ผล\\s*(?:การ)?\\s*(?:ทดลอง|ลอง)\\s*ขับ\\s*(?:ของ)?\\s*${LAZY}$`, 'td'), // (v1.0.3138) "ผลทดลองขับมาลี"
  R(`${LAZY}\\s*(?:เคย)?\\s*(?:มา|เข้ามา|เข้า)\\s*(?:ที่|ดูรถที่)?\\s*(?:โชว์รูม|ร้าน)\\s*(?:แล้ว|มา)?\\s*(?:${WHEN}|กี่(?:ครั้ง|รอบ)(?:แล้ว)?|${YET})`, 'visits'),
  R(`${LAZY}\\s*(?:เคย)?\\s*มา\\s*(?:แล้ว)?\\s*กี่(?:ครั้ง|รอบ)\\s*(?:แล้ว)?`, 'visits'),
  R(`${LAZY}\\s*(?:เข้า)?มา(?:โชว์รูม|ร้าน|หาเรา)?\\s*(?:ครั้ง)?(?:ล่าสุด|สุดท้าย)\\s*(?:${WHEN})?`, 'visits'),
  // (v1.0.2986)
  R(`(?:วิธี|แผน)\\s*(?:ปิด(?:การขาย|ดีล)?|คุย)\\s*(?:ของ|กับ)?\\s*${LAZY}`, 'why'),
  R(`${LAZY}\\s*ปิด\\s*(?:ยังไง|อย่างไร|ไง)\\s*ดี`, 'why'),
  R(`(?:ทะเบียน|เลขทะเบียน)(?!บ้าน|สมรส|การค้า|พาณิชย์)\\s*(?:รถ)?\\s*(?:ของ)?\\s*${LAZY}(?:\\s*(?:คือ)?\\s*(?:อะไร|เลขอะไร))?`, 'plate'),
  R(`${LAZY}\\s*(?:ใช้|ได้)?\\s*(?:เลข)?ทะเบียน\\s*(?:อะไร|เลขอะไร)`, 'plate'),
  // ซื้อสดหรือผ่อน · มากับใคร/สะดวกกี่โมง/ตัดสินใจเมื่อไหร่ (อยู่ในโน้ต) · เทียบรุ่นไหน · มีรถกี่คัน
  R(`${LAZY}\\s*(?:จะ)?\\s*(?:ซื้อ|เอา|ออก)?\\s*(?:เงิน)?สด\\s*(?:หรือ|รึ)\\s*(?:จะ)?\\s*(?:ผ่อน|จัด|ไฟแนนซ์|เปล่า)`, 'paytype'),
  R(`${LAZY}\\s*(?:จะ)?\\s*(?:ผ่อน|จัดไฟแนนซ์)\\s*(?:หรือ|รึ)\\s*(?:จะ)?\\s*(?:ซื้อ)?(?:เงิน)?สด`, 'paytype'),
  R(`${LAZY}\\s*(?:จะ)?\\s*ซื้อ(?:เงิน)?สด\\s*(?:ไหม|มั้ย|ใช่ไหม)`, 'paytype'),
  R(`${LAZY}\\s*(?:มากับใคร|มากี่คน|(?:สะดวก|ว่าง|รับสาย)\\s*(?:คุย|โทร|รับสาย|ให้โทร)?\\s*(?:กี่โมง|ตอนไหน|ช่วงไหน|เวลาไหน|เมื่อไหร่|วันไหน)|(?:จะ)?\\s*ตัดสินใจ\\s*(?:ได้)?\\s*(?:เมื่อไหร่|วันไหน|ตอนไหน)|ขออะไรเพิ่ม(?:บ้าง)?)`, 'notes'),
  R(`${LAZY}\\s*(?:กำลัง)?\\s*(?:เทียบ|เปรียบเทียบ)\\s*(?:อยู่)?\\s*(?:กับ)?\\s*(?:รถ)?\\s*(?:รุ่น|ยี่ห้อ|คัน|ตัว)\\s*(?:ไหน|อะไร)(?:อยู่|บ้าง)*`, 'rival'),
  R(`${LAZY}\\s*(?:ตอนนี้)?\\s*มีรถ\\s*(?:อยู่|แล้ว|เก่า|เดิม)*\\s*(?:กี่คัน|หรือยัง|ไหม)`, 'old'),
  // (v1.0.2954) งวดแรก/เลขสัญญา (จากสัญญาเช่าซื้อที่โยนให้อ่าน)
  R(`(?:ค่างวด|ผ่อน)?\\s*งวดแรก\\s*(?:ของ)?\\s*${LAZY}\\s*(?:จ่าย|ครบกำหนด|เริ่ม)?\\s*${WHEN}`, 'firstdue'),
  R(`${LAZY}\\s*(?:จ่าย|ผ่อน|เริ่ม)*\\s*(?:ค่า)?งวดแรก\\s*${WHEN}`, 'firstdue'),
  R(`${LAZY}\\s*(?:ต้อง)?\\s*เริ่ม(?:ผ่อน|จ่าย(?:ค่างวด)?)\\s*${WHEN}`, 'firstdue'),
  R(`(?:เลข(?:ที่)?|หมายเลข)\\s*สัญญา\\s*(?:ของ)?\\s*${LAZY}\\s*(?:คือ)?\\s*(?:อะไร|เลขอะไร)?`, 'contract'),
  R(`${LAZY}\\s*(?:เลข(?:ที่)?|หมายเลข)\\s*สัญญา\\s*(?:คือ)?\\s*(?:อะไร|เลขอะไร|ที่เท่าไหร่)`, 'contract'),
  // (v1.0.2942) เทียบกับร้านไหน / ร้านอื่นเสนอเท่าไหร่
  R(`${LAZY}\\s*(?:กำลัง)?\\s*(?:เอา|เทียบ|เปรียบเทียบ|ดู|ไปดู|ได้)\\s*(?:ราคา|ใบเสนอ(?:ราคา)?)?\\s*(?:กับ|ของ|จาก|อยู่)*\\s*(?:ร้าน|ยี่ห้อ|เจ้า|ที่|ศูนย์|โชว์รูม|คู่แข่ง)\\s*(?:ไหน|อะไร|อื่น(?:มา)?\\s*${MUCH})(?:มา|อยู่|บ้าง)*`, 'rival'),
  R(`ใบ\\s*เสนอ(?:ราคา)?\\s*(?:จาก|ของ)?\\s*(?:ร้านอื่น|คู่แข่ง|ที่อื่น)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:ราคา)?\\s*(?:${MUCH}|ว่ายังไง|ว่าไง|ได้เท่าไหร่)?`, 'rival'), // (v1.0.3123)
  R(`(?:ร้านอื่น|คู่แข่ง)\\s*(?:เสนอ|ให้|ลด(?:ให้)?)\\s*(?:ราคา)?\\s*${LAZY}\\s*(?:มา)?\\s*${MUCH}`, 'rival'),
  // (v1.0.2935)
  R(`${LAZY}\\s*(?:จะ)?\\s*(?<!อยาก)ได้\\s*(?:รถ)?\\s*(?:สี|คัน|รุ่น)\\s*(?:อะไร|ไหน)`, 'car'),
  R(`${LAZY}\\s*(?:ได้|ใช้|เข้า)\\s*(?:โปร(?:โมชั่น)?|แคมเปญ)\\s*(?:อะไร|ไหน|ตัวไหน)(?:ไป|ไว้|บ้าง)*`, 'gift'),
  // (v1.0.2927) สีรถของลูกค้า · คุยกับใคร/ใครดูแล · เงียบไปกี่วัน
  R(`รถ\\s*(?:ของ)\\s*${LAZY}\\s*(?:รุ่น|สี)\\s*(?:อะไร|ไหน)`, 'car'),
  R(`${LAZY}\\s*(?:คุย|ติดต่อ|ดูแล)\\s*(?:อยู่)?\\s*(?:กับ|โดย)\\s*(?:เซลส์\\s*)?(?:ใคร|คนไหน)\\s*(?:อยู่)?`, 'seller'),
  R(`${LAZY}\\s*(?:เงียบ|หาย|ไม่ได้คุย|ไม่ได้ติดต่อ)\\s*(?:ไป|มา)*\\s*(?:กี่วัน|นานแค่ไหน|นานเท่าไหร่|นานยัง)\\s*(?:แล้ว)?`, 'last'),
  // (v1.0.2926) คำขอส่วนลดของลูกค้าคนนี้ · เคยเสนอราคาเท่าไหร่
  R(`${LAZY}\\s*(?:ขอ)?\\s*ส่วนลด\\s*(?:ที่ขอ|ไป)?\\s*(?:อนุมัติ|ผ่าน|ได้)\\s*${YET}`, 'discreq'),
  R(`${LAZY}\\s*(?:เคย)?\\s*(?:ได้|ออก|ทำ|เสนอ)\\s*(?:ใบเสนอ(?:ราคา)?|ราคา)\\s*(?:ไป|ไว้)?\\s*(?:แล้ว)?\\s*${MUCH}`, 'quote'),
  // (v1.0.2923) ไฟแนนซ์โอนค่ารถหรือยัง · ของแต่งที่สั่งไว้ · ยื่นกี่ที่
  R(`(?:ไฟแนนซ์|ธนาคาร|แบงก์)\\s*โอน(?:เงิน)?\\s*(?:ค่ารถ)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:มา|เข้า)?\\s*${YET}`, 'finpaid'),
  R(`(?:เงิน)?ค่ารถ\\s*(?:ของ)?\\s*${LAZY}\\s*(?:ไฟแนนซ์)?\\s*(?:โอน|เข้า)(?:มา|เข้า)?\\s*${YET}`, 'finpaid'),
  R(`(?:รถ)?${LAZY}\\s*(?:สั่ง|ซื้อ|ได้|เอา|ติด|แต่ง|มี)\\s*(?:ของแต่ง|ชุดแต่ง|อุปกรณ์(?:เสริม|ตกแต่ง)?)\\s*(?:อะไร)?\\s*(?:ไป|ไว้|บ้าง|${YET})*`, 'gift'),
  R(`(?:รถ)?${LAZY}\\s*(?:เข้า)?\\s*(?:เช็ค|เช็ก|ตรวจ)?\\s*(?:ระยะ|ศูนย์|เซอร์วิส|ซ่อม)\\s*(?:ครั้ง)?\\s*(?:ล่าสุด|ครั้งที่แล้ว|ครั้งก่อน|รอบที่แล้ว)\\s*(?:เมื่อไหร่|เมื่อไร|วันไหน|วันที่เท่าไหร่|ตอนไหน|กี่โล|ทำอะไร)?`, 'svclast'), // (v1.0.3126)
  R(`(?:รถ)?${LAZY}\\s*(?:ต้อง|ถึง|ครบ|ถึงรอบ|จะ|นัด)*\\s*(?:เข้า)?\\s*(?:เช็ค|เช็ก|ตรวจ)?\\s*(?:ระยะ|ศูนย์|เซอร์วิส)\\s*(?:ครั้งหน้า|ครั้งต่อไป|รอบหน้า|อีกที)?\\s*${WHEN}`, 'service'), // (v1.0.2925)
  R(`รถ(?:ของ)?\\s*${LAZY}\\s*(?:ได้)?\\s*(?:ติด|เคลือบ|ลง)\\s*(?:ฟิล์ม|แก้ว|เซรามิก|ของแต่ง|กล้อง)\\s*${YET}`, 'gift'),
  R(`${LAZY}\\s*(?:ยื่น|ส่ง)\\s*(?:ไฟแนนซ์|เคส)?\\s*(?:ไป)?\\s*(?:กี่|ที่|ธนาคาร|แบงก์)\\s*(?:ที่|ไหน|ธนาคาร|แบงก์|ราย)?(?:บ้าง|แล้ว)*`, 'fin'),
  R(`${LAZY}\\s*(?:จอง|เอา|ซื้อ|สั่ง)\\s*(?:รถ)?\\s*(?:รุ่น|สี)\\s*(?:อะไร|ไหน)?\\s*(?:กับ|และ)?\\s*(?:รุ่น|สี)\\s*(?:อะไร|ไหน)(?:ไป|ไว้)?`, 'car'), // (v1.0.2944)
  R(`(?:เลข(?:ที่)?|หมายเลข)\\s*(?:ใบจอง|จอง)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:คือ)?\\s*(?:อะไร|เลขอะไร)?`, 'booked'),
  R(`${LAZY}\\s*(?:เลข(?:ที่)?|หมายเลข)\\s*(?:ใบจอง|จอง)\\s*(?:คือ)?\\s*(?:อะไร|เลขอะไร|ที่เท่าไหร่)`, 'booked'),
  R(`${LAZY}\\s*(?:จอง|เอา|ซื้อ|สั่ง)\\s*(?:รถ)?\\s*(?:รุ่น|สี|คัน|ตัว)\\s*(?:อะไร|ไหน)(?:ไป|ไว้|บ้าง)?`, 'car'),
  R(`${LAZY}\\s*(?:จะ|นัด|ได้)*\\s*(?:รับรถ|ออกรถ|ส่งมอบ|รับมอบ)\\s*(?:รถ)?\\s*${WHEN}`, 'delivery'),
  R(`(?:นัด)?(?:ส่งมอบ|รับรถ)\\s*${LAZY}\\s*${WHEN}`, 'delivery'),
  R(`${LAZY}\\s*(?:จะ)?\\s*(?:เอา|รับ|ได้|ออก)รถ\\s*(?:ก่อน|ภายใน|ทัน)?\\s*(?:ปีใหม่|สิ้นปี|สิ้นเดือน|เดือนนี้|สงกรานต์|ปีนี้)\\s*(?:ทัน|ได้)?\\s*(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า)`, 'delivery'),
  R(`รถ(?:ของ)?\\s*${LAZY}\\s*(?:จะ)?\\s*(?:มา|ถึง|เข้า)(?:ถึง)?\\s*${WHEN}`, 'delivery'),
  // (v1.0.2880) ทดลองขับเมื่อไหร่ / ขับหรือยัง / ขับแล้วว่าไง
  R(`${LAZY}\\s*(?:เคย|มา|ได้|นัด)*\\s*(?:ทดลองขับ|ลองขับ|ลองรถ)(?:รถ)?\\s*(?:${WHEN}|${YET}|(?:รุ่น|คัน)\\s*(?:อะไร|ไหน)|(?:แล้ว)?\\s*(?:เป็นไง|ว่าไง|เป็นยังไง|ผลเป็นไง))(?:บ้าง)?`, 'td'),
  R(`(?:งาน|ใบจอง|เคส|เรื่อง)(?:ของ)?\\s*${LAZY}\\s*(?:ถึงไหน|ไปถึงไหน|อยู่ขั้นไหน|เป็นไง|เป็นยังไง)(?:แล้ว|บ้าง)?`, 'next'),
  R(`${LAZY}\\s*(?:ต้อง)?\\s*(?:ค้าง|ขาด|ทำ|เหลือ)\\s*(?:อะไร|ไร)\\s*(?:ต่อ|อีก|บ้าง|อยู่)*`, 'next'),
  R(`(?:ที่อยู่)\\s*(?:ของ)?\\s*${LAZY}`, 'address'),
  R(`${LAZY}\\s*อยู่\\s*(?:จังหวัด|ที่|บ้าน|แถว)?\\s*(?:ไหน|อะไร)`, 'address'),
  R(`${LAZY}\\s*(?:ไลน์|LINE|line)\\s*(?:อะไร|ไอดีอะไร)`, 'line'),
  R(`(?:ขอ)?\\s*(?:ไลน์|LINE|line)\\s*(?:ไอดี|id)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:อะไร)?`, 'line'),
  R(`${LAZY}\\s*(?:มาจาก|รู้จักเรา(?:จาก)?|เข้ามา(?:ทาง|จาก))\\s*(?:ช่องทาง)?\\s*(?:ไหน|ไหนมา|อะไร)`, 'source'),
  // (v1.0.2932) เซ็นสัญญาเมื่อไหร่/หรือยัง
  R(`${LAZY}\\s*เซ็น(?:ต์)?\\s*(?:สัญญา)?\\s*(?:ไฟแนนซ์)?\\s*(?:แล้ว)?\\s*(?:${YET}|${WHEN})`, 'sign'),
  R(`(?:วัน|นัด)?เซ็น(?:ต์)?\\s*สัญญา\\s*(?:ของ)?\\s*${LAZY}\\s*(?:แล้ว)?\\s*(?:${YET}|${WHEN})`, 'sign'),
  R(`${LAZY}\\s*จอง\\s*(?:รถ|ไว้|ไป)?\\s*(?:ตั้งแต่)?\\s*${WHEN}`, 'booked'),
  R(`${LAZY}\\s*(?:ต้อง)?\\s*(?:วาง|จ่าย)?\\s*(?:เงิน)?ดาวน์\\s*(?:ไว้|ไป)?\\s*${MUCH}`, 'loan'),
  R(`${LAZY}\\s*(?:จัด(?:ไฟแนนซ์)?|ยอดจัด|กู้)\\s*(?:ไว้|ไป)?\\s*${MUCH}`, 'loan'),
  R(`${LAZY}\\s*เลือก\\s*สี\\s*(?:อะไร|ไหน)`, 'car'),
  R(`${LAZY}\\s*(?:ได้|มี)?\\s*(?:ของแถม|แถม)\\s*(?:มี)?\\s*(?:อะไร|ไร)?\\s*(?:ไป)?(?:บ้าง)?`, 'gift'),
  R(`(?:ของแถม)(?:ของ)?\\s*${LAZY}\\s*(?:มี|ได้)?\\s*(?:อะไร|ไร)\\s*(?:บ้าง)?`, 'gift'),
  R(`(?:คำขอ)?\\s*ส่วนลด(?:ของ)?\\s*${LAZY}\\s*(?:อนุมัติ|ผ่าน)\\s*${YET}`, 'discreq'), // (v1.0.2943)
  R(`${LAZY}\\s*(?:ได้|ให้)?\\s*(?:ส่วนลด|ลด)\\s*(?:ไป)?\\s*${MUCH}`, 'discount'),
  R(`ส่วนลด(?:ของ)?\\s*${LAZY}\\s*${MUCH}`, 'discount'),
  R(`ใคร\\s*(?:เป็น)?\\s*(?:เซลส์|เซลล์|เซล|คนขาย|ดูแล|ผู้ดูแล)\\s*(?:ของ|ให้)?\\s*${WHO}`, 'seller'),
  R(`(?:เซลส์|เซลล์|เซล|ผู้ดูแล)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:คือ)?\\s*ใคร`, 'seller'),
  R(`(?:ทะเบียน|ป้าย(?:ขาว|ทะเบียน|แดง)?)\\s*(?:ของ|รถ)?\\s*${LAZY}\\s*(?:มา|ได้|ออก|เสร็จ)?\\s*(?:${YET}|อะไร|เลขอะไร|${WHEN})`, 'plate'),
  R(`${LAZY}\\s*(?:ได้|รับ)\\s*เล่ม(?:ทะเบียน|รถ)?\\s*${YET}`, 'plate'),
  R(`เล่ม(?:ทะเบียน|รถ)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:มา|ได้|เสร็จ)\\s*${YET}`, 'plate'),
  R(`${LAZY}\\s*(?:ได้|รับ)\\s*ป้าย(?:ขาว|ทะเบียน)?\\s*${YET}`, 'plate'),
  R(`ประกัน\\s*(?:รถ)?(?:ของ)?\\s*${LAZY}\\s*(?:หมด|ขาด|ครบ)(?:อายุ)?\\s*${WHEN}`, 'insurance'),
  R(`${LAZY}\\s*ประกัน\\s*(?:หมด|ขาด|ครบ)(?:อายุ)?\\s*${WHEN}`, 'insurance'),
  // (v1.0.2948) รถว่างที่ตรงกับลูกค้า
  R(`(?:หา|จัด|เช็ค|เช็ก|ดู)\\s*รถ\\s*(?:ว่าง|พร้อมส่ง)?\\s*(?:ให้|ของ)\\s*(?!ลูกค้า|หน่อย|ด้วย|ที่|เรา)${LAZY}`, 'match'),
  R(`${LAZY}\\s*มีรถ\\s*(?:ว่าง|พร้อมส่ง|ให้เลย|ตรง(?:รุ่น|สี|ใจ)?)\\s*(?:ไหม|มั้ย|หรือยัง|หรือเปล่า)`, 'match'),
  R(`(?:มี)?รถ(?:ที่)?\\s*(?:ตรง(?:กับ)?|เหมาะกับ|สำหรับ)\\s*(?!ลูกค้า|ครอบครัว|คน)${LAZY}\\s*(?:ต้องการ|อยากได้)?\\s*(?:ไหม|มั้ย|มีไหม|มีมั้ย|มีกี่คัน|บ้าง)`, 'match'),
  R(`รถ(?:ของ)?\\s*${LAZY}\\s*(?:พร้อมส่ง|มีของ|มีในสต็อก|มีสต็อก)\\s*(?:ไหม|มั้ย|หรือยัง|หรือเปล่า)`, 'match'),
  // (v1.0.2948) บัตรประชาชนหมดอายุ · ราคาที่จอง
  R(`(?:บัตร(?:ประชาชน)?)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:หมด(?:อายุ)?)\\s*(?:${WHEN}|${YET})`, 'idexp'),
  R(`${LAZY}\\s*(?:บัตร(?:ประชาชน)?)\\s*(?:หมด(?:อายุ)?)\\s*(?:${WHEN}|${YET})`, 'idexp'),
  R(`${LAZY}\\s*(?:จอง|ซื้อ|เอา)\\s*(?:รถ)?\\s*(?:ไป|ไว้)?\\s*(?:ที่)?\\s*(?:ราคา)?\\s*${MUCH}`, 'price'),
  R(`ราคา(?:รถ|ที่จอง|จอง)?\\s*(?:ของ|ในใบจอง)\\s*${LAZY}\\s*${MUCH}`, 'price'),
  R(`(?:ชื่อเล่น)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:คือ|ชื่อ)?\\s*(?:อะไร|ไร)?`, 'nick'),
  R(`${LAZY}\\s*(?:มี)?ชื่อเล่น\\s*(?:ว่า|คือ|ชื่อ)?\\s*(?:อะไร|ไร|ไหม|มั้ย)`, 'nick'),
  R(`(?:วันเกิด)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:${WHEN})?`, 'birthday'),
  R(`${LAZY}\\s*(?:เกิด|วันเกิด)\\s*${WHEN}`, 'birthday'),
  R(`ใบเสนอ(?:ราคา)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:อยู่ไหน|ถึงไหนแล้ว|เป็นไง(?:บ้าง)?|ส่ง${YET})`, 'quote'),
  R(`${LAZY}\\s*(?:เปิด|ดู|อ่าน|ตอบ|เห็น)\\s*ใบเสนอ(?:ราคา)?\\s*${YET}`, 'quote'),
  R(`ใบเสนอ(?:ราคา)?\\s*(?:ใบ)?ล่าสุด\\s*(?:ของ)?\\s*${LAZY}`, 'quote'),
  // (v1.0.2917)
  R(`ใบเสนอ(?:ราคา)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:ใบ)?ล่าสุด`, 'quote'),
  R(`(?:ส่ง|ออก|ทำ)\\s*ใบเสนอ(?:ราคา)?\\s*(?:ให้|ของ)\\s*${LAZY}\\s*${YET}`, 'quote'),
  R(`(?:รถ(?:ของ)?)?\\s*${LAZY}\\s*(?:ได้|มี)?\\s*(?:เลข(?:ตัว)?ถัง|vin|VIN)\\s*(?:รถ)?\\s*(?:อะไร|เลขอะไร|${YET})?`, 'vin'),
  R(`(?:ขอ|ดู)?\\s*(?:เลข(?:ตัว)?ถัง|vin|VIN)\\s*(?:รถ)?\\s*(?:ของ|คุณ)+\\s*${LAZY}`, 'vin'),
  R(`(?:สลิป)(?:โอน(?:เงิน)?)?\\s*(?:ของ)?\\s*${LAZY}\\s*(?:อยู่(?:ที่)?ไหน|ส่ง(?:มา)?\\s*${WHEN}|มา\\s*${WHEN}|มี(?:ไหม|มั้ย|กี่ใบ))`, 'docs'),
  R(`${LAZY}\\s*(?:ส่ง|โอน)\\s*(?:สลิป|เอกสาร|บัตรประชาชน|บัตร)\\s*(?:มา)?\\s*${WHEN}`, 'docs'),
  R(`${LAZY}\\s*(?:เหลือ|ยังเหลือ|ผ่อน(?:ไป|มา)?|ผ่อนเหลือ|ต้องผ่อน)\\s*(?:ค่างวด|ผ่อน|งวด)?\\s*(?:อีก|แล้ว|ไว้|ทั้งหมด)?\\s*(?:กี่|เท่าไหร่)\\s*งวด(?:แล้ว)?`, 'left'), // (v1.0.2918)
  // (v1.0.2873) คุยล่าสุดเมื่อไหร่ / คุยเรื่องอะไรไว้ / ส่งเอกสารอะไรมาแล้ว / รถเก่าตีได้เท่าไหร่
  R(`${LAZY}\\s*(?:ได้)?\\s*(?:คุย|ติดต่อ|โทรหา|โทรคุย|ทัก)\\s*(?:กัน|ไป)?\\s*(?:ครั้ง)?\\s*(?:ล่าสุด|สุดท้าย)?\\s*${WHEN}`, 'last'),
  R(`(?:คุยกับ|ติดต่อ|โทรหา|ทัก)\\s*${LAZY}\\s*(?:ครั้ง)?\\s*(?:ล่าสุด|สุดท้าย)\\s*(?:${WHEN})?`, 'last'),
  R(`${LAZY}\\s*(?:เคย|ฝาก)?\\s*(?:คุย|ถาม|บอก|พูด|เล่า|ขอ|ฝาก)\\s*(?:เรื่อง)?\\s*อะไร\\s*(?:ไว้|ค้าง|บ้าง|ล่าสุด|มา|ไป|อยู่)*`, 'notes'),
  R(`(?:คุย|ตกลง)(?:กับ)\\s*${LAZY}\\s*(?:เรื่อง|ว่า)?\\s*(?:อะไร|ยังไง)\\s*(?:ไว้|บ้าง|ล่าสุด|ไป)*`, 'notes'),
  R(`(?:ขอ|ดู)?\\s*(?:โน้ต|โน๊ต|บันทึก)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:มี|เขียน|ว่า|จด)*\\s*(?:อะไร|ไร|ยังไง)\\s*(?:ไว้|บ้าง)*`, 'notes'),
  // (v1.0.2888) จองมากี่วันแล้ว / รอรถนานเท่าไหร่ → นัดรับรถ + อายุใบจอง
  R(`${LAZY}\\s*(?:จอง|รอรถ|รอ)(?:รถ)?\\s*(?:มา)?\\s*(?:แล้ว)?\\s*(?:กี่วัน|นานเท่าไ(?:ห)?ร่?|นานแค่ไหน|นานหรือยัง|กี่เดือน)\\s*(?:แล้ว)?`, 'delivery'),
  R(`${LAZY}\\s*(?:ส่ง|ให้|มี)\\s*(?:สำเนา)?(?:บัตรประชาชน|ทะเบียนบ้าน|สลิปเงินเดือน|ใบขับขี่|สเตทเม้?นท์)\\s*(?:มา|ใน(?:ระบบ|แฟ้ม))?\\s*${YET}`, 'docs'),
  R(`${LAZY}\\s*(?:ส่ง|ให้|มี)\\s*เอกสาร\\s*(?:อะไร|ไร)\\s*(?:มา|แล้ว|บ้าง|ไป|ให้)*`, 'docs'),
  R(`(?:ขอ|ดู|หา|เปิด)*\\s*(?:เอกสาร|บัตรประชาชน|ทะเบียนบ้าน|สลิปเงินเดือน|ใบขับขี่)\\s*(?:ของ|ลูกค้า)+\\s*${LAZY}`, 'docs'),
  R(`(?:ขอ|ดู|หา|เปิด)+\\s*(?:เอกสาร|บัตรประชาชน|ทะเบียนบ้าน|สลิปเงินเดือน|ใบขับขี่)\\s*${LAZY}`, 'docs'),
  R(`(?:ขอ|ดู|หา|เปิด)+\\s*(?:รูป|ไฟล์|สำเนา|สลิป(?:โอน(?:เงิน)?)?)\\s*(?:บัตรประชาชน|บัตร|ทะเบียนบ้าน|สลิป|เอกสาร|ใบขับขี่)?\\s*(?:ของ)?\\s*(?:ลูกค้า)?\\s*${LAZY}`, 'docs'), // (v1.0.2913)
  R(`${LAZY}\\s*(?:ส่ง|โอน)\\s*(?:สลิป|เงิน|มัดจำ|เงินจอง)\\s*(?:มา|แล้ว)*\\s*${YET}`, 'pay'),
  R(`(?:ใบ|ผล)?\\s*อนุมัติ\\s*(?:ของ)?\\s*${LAZY}\\s*(?:มา|ออก)?\\s*${YET}`, 'fin'),
  // (v1.0.2911) ไฟแนนซ์วิภาถึงไหนแล้ว / วิภาผ่านไฟแนนซ์ไหน / ยอดจัดวิภาเท่าไหร่ / วิภาได้รถวันไหน / รถวิภามาหรือยัง
  R(`(?:เคส)?(?:ไฟแนนซ์|สินเชื่อ)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:ถึงไหน|ไปถึงไหน|เป็นไง|เป็นยังไง|ว่าไง|(?:อนุมัติ|ผ่าน|ออก)\\s*${YET})(?:แล้ว|บ้าง)?`, 'fin'),
  R(`(?:ยอดจัด|เงินดาวน์)\\s*(?:ของ)?\\s*${LAZY}\\s*${MUCH}`, 'loan'),
  R(`${LAZY}\\s*(?:จะ)?\\s*ได้รถ\\s*${WHEN}`, 'delivery'),
  R(`รถ(?:ของ)?\\s*${LAZY}\\s*(?:มา|เข้า|ถึง)(?:ถึง)?(?:แล้ว)?\\s*(?:หรือ|รึ)?ยัง`, 'delivery'),
  // (v1.0.3119) "มาลี รถมาถึงยัง" · "มาลีเป็นลูกค้าของใคร" · "มาลีเคยได้ใบเสนอราคาไหม"
  R(`${LAZY}\\s*(?:รถ)\\s*(?:มา|เข้า|ถึง)(?:ถึง)?(?:แล้ว)?\\s*(?:หรือ|รึ)?ยัง`, 'delivery'),
  R(`${LAZY}\\s*(?:เป็น)?\\s*ลูกค้า\\s*(?:ของ)?\\s*(?:ใคร|เซลส์คนไหน|คนไหน)`, 'seller'),
  R(`${LAZY}\\s*(?:เคย)?\\s*(?:ได้|มี|ออก|ทำ)\\s*ใบเสนอ(?:ราคา)?\\s*(?:ไป|ไว้)?\\s*${YET}`, 'quote'),
  R(`${LAZY}\\s*(?:ได้)?\\s*(?:อนุมัติ|ยอดอนุมัติ)\\s*(?:มา|ไป)?\\s*${MUCH}`, 'fin'),
  R(`(?:ใบ|ผล|ยอด)\\s*อนุมัติ\\s*(?:ของ)?\\s*${LAZY}\\s*(?:ได้|ผ่าน)?\\s*(?:ยอด|วงเงิน)?\\s*(?:มา)?\\s*${MUCH}`, 'fin'), // (v1.0.2913)
  R(`${LAZY}\\s*(?:ไฟแนนซ์|เคส)\\s*(?:ติด|ค้าง|ไป)?\\s*(?:อะไร|ถึงไหน|เป็นไง|ยังไง|ว่าไง|เรื่องอะไร)(?:แล้ว|อยู่|บ้าง)*`, 'fin'),
  R(`${LAZY}\\s*(?:ทำ|ต่อ|ใช้)?\\s*ประกัน\\s*(?:รถ)?\\s*(?:ที่|กับ|ของ|บริษัท)?\\s*(?:ไหน|อะไร|เจ้าไหน|ชั้นอะไร|ชั้นไหน)`, 'insurance'),
  R(`${LAZY}\\s*(?:ได้)?\\s*(?:ดอกเบี้ย|ดอก|เรท)\\s*${MUCH}`, 'loan'),
  R(`(?:รถเก่า|รถเทิร์น)\\s*(?:ของ)?\\s*${LAZY}\\s*(?:ตี|ประเมิน|เทิร์น|ให้|ได้|ราคา)*\\s*(?:ได้|ที่)?\\s*${MUCH}`, 'old'),
  R(`${LAZY}\\s*(?:รถเก่า|รถเทิร์น|เทิร์น(?:รถ)?)\\s*(?:ตี|ประเมิน|ให้|ได้|ราคา)*\\s*(?:ได้|ที่)?\\s*${MUCH}`, 'old'),
  // (v1.0.2913) เรื่องของตัวลูกค้า: งบ / สีที่อยากได้ / อาชีพ รายได้ / อายุ / อีเมล / รถที่ใช้อยู่
  R(`${LAZY}\\s*(?:มี|ตั้ง)?\\s*งบ(?:ประมาณ)?\\s*(?:ไว้|มี|อยู่)*\\s*(?:ที่)?\\s*${MUCH}`, 'budget'),
  R(`งบ(?:ประมาณ)?\\s*(?:ของ)?\\s*${LAZY}\\s*${MUCH}`, 'budget'),
  R(`${LAZY}\\s*(?:สนใจ|อยากได้|ชอบ|เล็ง|ดู|จะเอา)\\s*(?:รถ)?\\s*(?:รุ่น|สี|คัน|ตัว)\\s*(?:อะไร|ไหน)(?:อยู่|ไว้|บ้าง)*`, 'want'),
  R(`${LAZY}\\s*(?:ต้อง|จำเป็นต้อง)\\s*(?:ใช้|มี|หา)?\\s*(?:คน|ผู้)(?:ค้ำ(?:ประกัน)?|กู้ร่วม)\\s*(?:ด้วย)?\\s*(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า)`, 'guar'), // (v1.0.2961)
  R(`${LAZY}\\s*(?:ทำงาน|ทำอาชีพ|อาชีพ|ประกอบอาชีพ)\\s*(?:อะไร|ที่ไหน)(?:อยู่)?`, 'job'),
  R(`(?:อาชีพ|รายได้)\\s*(?:ของ)?\\s*(?:ลูกค้า)?\\s*${LAZY}\\s*(?:คือ)?\\s*(?:อะไร|${MUCH})`, 'job'),
  R(`${LAZY}\\s*(?:ได้|มี)?\\s*เงินเดือน\\s*${MUCH}`, 'job'),
  R(`${LAZY}\\s*(?:มี)?\\s*(?:ภาระ(?:หนี้|ผ่อน)?|หนี้(?:สิน)?|ผ่อนอื่น)\\s*(?:อยู่|เดือนละ|ต่อเดือน)?\\s*(?:${MUCH}|อะไร(?:อยู่)?|ไหม|มั้ย)`, 'job'), // (v1.0.2960)
  R(`${LAZY}\\s*(?:มี)?\\s*รายได้\\s*(?:ต่อเดือน|เดือนละ)?\\s*${MUCH}`, 'job'),
  R(`${LAZY}\\s*อายุ\\s*(?:${MUCH}|กี่ปี)(?:แล้ว)?`, 'birthday'),
  R(`(?:ขอ)?\\s*(?:อีเมล|อีเมล์|เมล|email|e-mail)\\s*(?:ของ)?\\s*(?:ลูกค้า)?\\s*${LAZY}`, 'email'),
  R(`${LAZY}\\s*(?:อีเมล|อีเมล์|เมล|email|e-mail)\\s*(?:อะไร|คืออะไร)`, 'email'),
  R(`${LAZY}\\s*(?:มี|ใช้|ขับ|เอา|จะ)*\\s*(?:รถเก่า|รถเทิร์น|เทิร์น(?:รถ)?|ใช้รถ|ขับรถ)\\s*(?:รุ่น|ยี่ห้อ|คัน)?\\s*(?:อะไร|ไหน|เป็นอะไร)(?:อยู่|มา)*`, 'old'),
  R(`${LAZY}\\s*(?:เคย)?\\s*(?:เสนอ|ออกใบเสนอ|ทำใบเสนอ)(?:ราคา)?\\s*(?:ไป|ไว้)?\\s*(?:ที่)?\\s*(?:${MUCH}|รุ่นไหน|อะไร)(?:ไป|บ้าง)*`, 'quote'),
  R(`(?:เคย)?เสนอ(?:ราคา)?(?:ให้)?\\s*${LAZY}\\s*(?:ไป|ไว้)?\\s*(?:ที่)?\\s*${MUCH}`, 'quote'),
  R(`${LAZY}\\s*(?:จะ|เสี่ยง|มีโอกาส)+\\s*หลุด\\s*(?:ไหม|มั้ย|หรือเปล่า)`, 'last'),
  R(`${LAZY}\\s*(?:เหลือ|ค้าง|ควร|ต้อง)\\s*(?:ทำ)?\\s*อะไร\\s*(?:ต้องทำ|ต่อ|อีก|บ้าง|ดี)+`, 'next'),
]
// ไม่ใช่ชื่อลูกค้า (ถามภาพรวม / ถามตัวเอง / ชื่อรุ่นรถภาษาไทย / คำของคำสั่งอื่น)
const OTHER = /มีงาน$|^ซ่อม|^ร้องเรียน|^(?:ออก|มา|ได้|เสร็จ)$|ใคร|คนไหน|ทุกคน|กี่คน|^เรา|^ฉัน|^ผม|^หนู|^พี่|ร้าน|บริษัท|วันนี้|พรุ่งนี้|เดือน|ปีนี้|สัปดาห์|อาทิตย์|ค่า|คอม|ผ่อน|งวด|ประกัน|ภาษี|ไฟแนนซ์|เซลส์|เซลล์|ดาวน์|จอง|ดอกเบี้ย|ราคา|รถ|รุ่น|^สี(?:ขาว|ดำ|เทา|แดง)|คัน|ต้อง|จ่าย|โอน|โปร|แคมเปญ|ลูกค้า|ส่วน|เฉลี่ย|ตอนนี้|ปกติ|ถ้า|ขับ|ใบ|ป้าย|ทะเบียน|แดง|ขาว|หมด|ยัง|ดีพอล|ไอออน|เจคู|บีวาย|ฮอนด้า|โตโยต้า|เปอร์|เฉพาะ|มัดจำ|เงิน|นัด|ควร|ทำไม|ส่งมอบ|เบอร์|เอกสาร|สต็อก|อุปกรณ์|^(?:เช็ค|เช็ก|ตรวจ)|(?:ได้|รับ|มี|ไม่)$|^(?:ต่อ|ไม่|เปิด|ดู|อ่าน|ส่ง|ลิงก์|ลิงค์|ตี|ประเมิน|ให้|มี|ขอ|หา)|อัตรา|พิเศษ|กสิกร|กรุง|ไทยพาณิชย์|ทิสโก้|ธนชาต|เกียรตินาคิน|ลีสซิ่ง|แบงก์|แบงค์|ธนาคาร|ออมสิน|ทีทีบี|อนุมัติ/

/** "วิภาจองสีอะไร" → { who:'วิภา', topic:'car' } · ไม่ใช่คำถามแบบนี้ = null */
export function custAsk(q) {
  const raw = String(q || '').replace(/\s+/g, ' ').trim()
  const pay = payAskName(raw)
  if (pay) return { who: pay, topic: 'pay' }
  const s = raw.replace(/[?？!]+$/, '').replace(/(?:\s|(?<!มา|ถา|[ชธฒต])นะ|ครับ|ค่ะ|คะ|เนี่ย|อ่ะ|อะ(?!ไร))+$/, '').trim()
  if (s.length < 7 || s.length > 80) return null
  for (const [rx, topic] of RULES) {
    const who = s.match(rx)?.[1]?.replace(/\s*(?:จะ|นัด|ได้|ติด|ควร|ต้อง)$/, '').trim()
    if (topic === 'guar' && /^(?:ค้าขาย|ฟรีแลนซ์|พนักงาน|ข้าราชการ|เจ้าของ|อาชีพ|อาชีพอิสระ|ออกรถ|ซื้อรถ|ผ่อน|ถ้า|กู้|ยื่น)/.test(who || '')) continue
    if (who && who.length >= 2 && !/^(?:ทด(?:ลอง)?$|ที่|วันนี้|เมื่อวาน|ล่าสุด|เมื่อกี้)/.test(who) && !OTHER.test(who)) return { who, topic }
  }
  return null
}

const n = v => Number(String(v ?? '').replace(/,/g, '')) || 0
const baht = v => '฿' + Math.round(n(v)).toLocaleString('en-US')
const day = v => { const d = v?.toDate ? new Date(v.toDate().getTime() + 7 * 36e5).toISOString() : String(v || ''); return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : '' }
const ageOf = (d, today) => { if (!today) return ''; const a = Number(today.slice(0, 4)) - Number(d.slice(0, 4)) - (today.slice(5, 10) < d.slice(5) ? 1 : 0); return a > 0 && a < 120 ? ` (อายุ ${a} ปี)` : '' }
const GONE = ['ถอนจอง', 'ยกเลิก']
const filled = v => { const s = String(v ?? '').trim(); return !!s && !/^(?:n|no|false|-|0|ไม่|ยัง)$/i.test(s) }

/** (v1.0.2873) ถามส่วนลด/ของแถม/ดาวน์ แต่ยังไม่จอง → ตอบจากใบเสนอราคาใบล่าสุดที่ลูกค้ายังไม่ปฏิเสธ */
function fromQuote(topic, quotes) {
  const q = (quotes || []).filter(x => x && !x.deleted && x.status !== 'rejected').sort((x, y) => day(y.createdDate).localeCompare(day(x.createdDate)))[0]
  if (!q) return ''
  const ref = ` (ใบเสนอราคา${q.vehicleLabel ? ' ' + q.vehicleLabel : ''}${day(q.createdDate) ? ' ' + dmy(day(q.createdDate)) : ''} · ยังไม่จอง)`
  if (topic === 'discount') return (n(q.discount) ? `💰 ส่วนลด ${baht(q.discount)}` : '💰 ใบเสนอไม่ได้ใส่ส่วนลด') + ref
  if (topic === 'gift') { const g = (q.accessories || []).filter(a => a && a.free && String(a.name || '').trim()).map(a => String(a.name).trim()); return (g.length ? `🎁 ของแถม: ${g.join(' · ')}` : '🎁 ใบเสนอยังไม่ได้ใส่ของแถม') + ref }
  if (topic === 'price' && n(q.finalPrice || q.basePrice)) return `🏷️ ราคา ${baht(q.finalPrice || q.basePrice)}` + ref
  if (topic === 'loan' && (n(q.downPayment) || n(q.monthlyPayment))) return `💵 ${[n(q.downPayment) && `ดาวน์ ${baht(q.downPayment)}`, n(q.monthlyPayment) && `ผ่อน ${baht(q.monthlyPayment)}/เดือน`, n(q.term) && `${n(q.term)} งวด`].filter(Boolean).join(' · ')}${ref}`
  return ''
}

/** (v1.0.2967) ลูกค้าคนนี้ติดอะไรอยู่ → สรุปจากข้อมูลจริงในระบบ (ไม่เดาเปอร์เซ็นต์) + สิ่งที่ควรทำก่อน 1 อย่าง */
function whyLine({ c, bk, quotes, drives, notes, neg, rivalText, today }) {
  const who = String(c.firstName || 'ชื่อ').trim()
  if (bk) { const nx = bookingNextStep(bk, today); return `📝 จองแล้ว ${carOf(bk) || ''}${bk.status ? ` · ${bk.status}` : ''}${nx?.text ? `\n👉 ขั้นต่อไป: ${nx.text}` : ''}`.replace(/ {2,}/g, ' ') }
  const car = String(c.interestedModel || '').match(/[SLE]\d{2}/i)?.[0]?.toUpperCase() || ''
  const q = (quotes || []).filter(x => x && !x.deleted).sort((x, y) => day(y.createdDate).localeCompare(day(x.createdDate)))[0]
  const drove = (drives || []).filter(x => ['done', 'completed'].includes(x.status)), soon = (drives || []).find(x => ['scheduled', 'confirmed'].includes(x.status) && day(x.date) >= today)
  const d = day(c.lastContactAt), ago = d && today ? Math.round((Date.parse(today) - Date.parse(d)) / 864e5) : null
  const note = (notes || []).filter(x => x && !x.deleted && String(x.text || '').trim()).sort((x, y) => String(y.time || '').localeCompare(String(x.time || '')))[0]
  const cut = t => { const x = String(t).replace(/\s+/g, ' ').trim(); return x.length > 90 ? x.slice(0, 90) + '…' : x }
  const facts = [
    q ? quoteStatusLine(quotes) : '🧾 ยังไม่เคยได้ใบเสนอราคา',
    drove.length ? '🚗 ลองขับแล้ว' : soon ? `🚗 นัดลองขับ ${dmy(day(soon.date))}` : '🚗 ยังไม่เคยลองขับ',
    negLine(neg), rivalText && `🥊 ${String(rivalText).replace(/^🥊\s*/, '')}`,
    note ? `📝 จดล่าสุด: ${cut(note.text)}` : '',
    ago == null ? '📞 ยังไม่เคยบันทึกการคุย' : ago > 0 ? `📞 คุยล่าสุด ${ago} วันก่อน` : '📞 คุยล่าสุดวันนี้',
  ].filter(Boolean)
  const act = !q || q.status === 'rejected' ? `ทำใบเสนอให้เห็นตัวเลขจริง พิมพ์: ทำใบเสนอให้ ${who}${car ? ` ${car}` : ''}`
    : q.status === 'draft' ? `ใบเสนอยังไม่ได้ส่งให้ลูกค้า พิมพ์: ลิงก์ใบเสนอ ${who}`
      : ago == null || ago >= 3 ? `โทรถามเรื่องใบเสนอที่ส่งไป แล้วจดผล พิมพ์: จด ${who} ตามด้วยสิ่งที่ลูกค้าบอก`
        : !drove.length && !soon ? `ชวนมาลองขับ พิมพ์: นัดลองขับ ${who} พรุ่งนี้ 10:00`
          : rivalText ? 'เทียบใบเสนอร้านอื่นให้ลูกค้าดูทีละข้อ' : `ถามตรงๆ ว่ายังติดเรื่องอะไร แล้วจดไว้ พิมพ์: จด ${who} ตามด้วยสิ่งที่ลูกค้าบอก`
  return ['🧭 ยังไม่จอง เท่าที่มีในระบบ', ...facts.map(f => `• ${f}`), `👉 ทำก่อน: ${act}`].join('\n')
}
/** บรรทัดคำตอบตรงคำถาม · c = ลูกค้า · b = ใบจองล่าสุด · quotes = ใบเสนอราคาของลูกค้า · policies = ประกันของลูกค้า ('' = ไม่มีอะไรจะตอบเพิ่ม) */
// (v1.0.2944) ยังไม่มีของแถมในใบ → ชี้ไปดูว่าโปรของรุ่นนั้นให้อะไรได้
const giftTip = (c, bk) => { const m = String(bk?.model || c?.interestedModel || '').match(/[SLE]\d{2}/i)?.[0]; return m ? `\n🎯 ดูว่าให้อะไรได้: โปร ${m.toUpperCase()}` : '' }
export function custAskLine(topic, { visits = null, c = {}, b = null, quotes = null, policies = null, notes = null, docs = null, drives = null, tradeLine = '', reminders = null, appts = null, rivalText = '', neg = null, matchText = '', today = '' } = {}) {
  const none = 'ℹ️ ยังไม่มีใบจอง'
  const bk = b && !b.deleted ? b : null
  const gone = bk && GONE.includes(bk.status) ? ` (ใบนี้${bk.status}แล้ว)` : ''
  if (topic === 'seller') return `👤 ผู้ดูแล: ${String(c.assignedTo || '').trim() || 'ยังไม่มี'}${bk?.salesName && String(bk.salesName).trim() !== String(c.assignedTo || '').trim() ? ` · เซลส์ในใบจอง: ${bk.salesName}` : ''}`
  if (topic === 'match') return matchText
  if (topic === 'why') return whyLine({ c, bk: gone ? null : bk, quotes, drives, notes, neg, rivalText, today })
  if (topic === 'paytype') { // (v1.0.2967)
    if (bk && !gone) return isCashBooking(bk) ? '💵 ซื้อสด (ตามใบจอง)' : `🏦 ผ่อน${bk.financeCo ? ` · ${bk.financeCo}` : ''} (ตามใบจอง)`
    const q = (quotes || []).filter(x => x && !x.deleted && x.status !== 'rejected').sort((x, y) => day(y.createdDate).localeCompare(day(x.createdDate)))[0]
    if (!q) return '💵 ยังไม่รู้ว่าซื้อสดหรือผ่อน — ลูกค้าบอกแล้วจดได้ พิมพ์: จด ชื่อ ซื้อสด'
    return `${/cash|สด/i.test(String(q.payType || '')) ? '💵 ขอราคาแบบซื้อสด' : `🏦 ขอราคาแบบผ่อน${n(q.monthlyPayment) ? ` ${baht(q.monthlyPayment)}/เดือน` : ''}`} (ตามใบเสนอล่าสุด · ยังไม่จอง)`
  }
  if (topic === 'budget') return n(c.budget) ? `💵 งบ ${baht(c.budget)}` : '💵 ยังไม่มีงบในระบบ — พิมพ์บอกได้ เช่น "วิภางบ 8 แสน"'
  if (topic === 'want') { const w = [c.interestedVariant || c.interestedModel, c.interestedColor && `สี${String(c.interestedColor).replace(/^สี/, '')}`].filter(Boolean).join(' · '); return w ? `🚗 สนใจ ${w}${bk && !gone && carOf(bk) ? ` · จองแล้ว ${carOf(bk)}` : ''}` : bk && !gone && carOf(bk) ? `🚗 จอง ${carOf(bk)}` : '🚗 ยังไม่ระบุรุ่นที่สนใจ' }
  if (topic === 'job') { const w = [String(c.occupation || '').trim(), n(c.monthlyIncome) ? `รายได้ ${baht(c.monthlyIncome)}/เดือน` : '', n(c.monthlyDebt) ? `ผ่อนอย่างอื่นอยู่ ${baht(c.monthlyDebt)}/เดือน` : ''].filter(Boolean).join(' · '); return w ? `💼 ${w}` : '💼 ยังไม่มีอาชีพ/รายได้ในระบบ — โยนรูปสลิปเงินเดือนให้ AI ระบบเติมให้เอง' }
  if (topic === 'guar') {
    const w = custAskLine('job', { c })
    const why = [!n(c.monthlyIncome) && 'ยังไม่รู้รายได้', /อิสระ|ฟรีแลนซ์|รับจ้าง|ค้าขาย/.test(String(c.occupation || '')) && 'รายได้ไม่ประจำ', n(c.monthlyIncome) && n(c.monthlyDebt) > n(c.monthlyIncome) * 0.4 && 'ผ่อนอย่างอื่นเกิน 40% ของรายได้แล้ว'].filter(Boolean)
    return `🤝 เรื่องคนค้ำ ธนาคารเป็นคนตัดสินครับ${why.length ? `\n⚠️ เตรียมคนค้ำเผื่อไว้: ${why.join(' · ')}` : '\n👉 ยื่นไปก่อนได้ ถ้าธนาคารขอค่อยเพิ่ม'}\n${w}`
  }
  if (topic === 'email') return String(c.email || '').trim() ? `✉️ ${c.email}` : '✉️ ยังไม่มีอีเมลในระบบ'
  if (topic === 'nick') return c.nickname ? `🙂 ชื่อเล่น ${c.nickname}` : `🙂 ยังไม่มีชื่อเล่น — บอกได้เลย: "${String(c.firstName || '').trim()}ชื่อเล่น…"`
  if (topic === 'birthday') return day(c.birthDate) ? `🎂 วันเกิด ${dmy(day(c.birthDate))}${ageOf(day(c.birthDate), today)}` : '🎂 ยังไม่มีวันเกิดในระบบ — โยนรูปบัตรประชาชนให้ AI ระบบเติมให้เอง'
  if (topic === 'idexp') { const e = day(c.idExpiry); return !e ? '🪪 ยังไม่มีวันหมดอายุบัตรในระบบ — โยนรูปบัตรประชาชนให้ AI ระบบเติมให้เอง' : today && e < today ? `⚠️ บัตรประชาชนหมดอายุแล้ว ตั้งแต่ ${dmy(e)} — ขอบัตรใหม่ก่อนยื่นไฟแนนซ์` : `🪪 บัตรประชาชนใช้ได้ถึง ${dmy(e)}` }
  if (topic === 'address') { const a = String(c.address || bk?.address || '').trim(); return a ? `🏠 ที่อยู่: ${a}` : '🏠 ยังไม่มีที่อยู่ในระบบ — โยนรูปบัตรประชาชนให้ AI ระบบเติมให้เอง' }
  if (topic === 'line') return String(c.lineId || '').trim() ? `💬 LINE ID: ${c.lineId}` : '💬 ยังไม่มี LINE ID ในระบบ'
  if (topic === 'source') {
    // (v1.0.2991) ใบแนะนำเพื่อนที่โยนให้ AI จดไว้ในหมายเหตุของลีดว่า "แนะนำโดย …"
    const by = [c.notes, c.note, ...(notes || []).map(n => n?.text)].map(x => String(x || '').match(/แนะนำโดย\s*([^·\n]{2,60})/)?.[1]?.trim()).find(Boolean)
    return `🧭 มาจาก: ${String(c.source || bk?.source || '').trim().replace(/^referral$/, 'เพื่อนแนะนำ') || 'ยังไม่ระบุช่องทาง'}${by ? ` · 🤝 แนะนำโดย ${by}` : ''}`
  }
  if (topic === 'next') { const nx = bk && !gone ? bookingNextStep(bk, today) : null; return nx?.text ? `👉 ขั้นต่อไป: ${nx.text}${bk.status ? ` (ตอนนี้ ${bk.status})` : ''}` : '' }
  if (topic === 'last') {
    const d = day(c.lastContactAt), ago = d && today ? Math.round((Date.parse(today) - Date.parse(d)) / 864e5) : null
    return d ? `📞 ติดต่อล่าสุด ${dmy(d)}${ago > 0 ? ` (${ago} วันก่อน)` : ago === 0 ? ' (วันนี้)' : ''}` : '📞 ยังไม่เคยบันทึกการติดต่อ'
  }
  if (topic === 'notes') {
    const rows = (notes || []).filter(x => x && !x.deleted && String(x.text || '').trim()).sort((x, y) => String(y.time || '').localeCompare(String(x.time || ''))).slice(0, 5)
    const cut = t => { const x = String(t).replace(/\s+/g, ' ').trim(); return x.length > 120 ? x.slice(0, 120) + '…' : x }
    if (rows.length) return ['📝 ที่จดไว้ล่าสุด', ...rows.map(x => `• ${day(x.time) ? dmy(day(x.time)) + ' ' : ''}${cut(x.text)}${x.staff ? ` (${x.staff})` : ''}`)].join('\n')
    return String(c.notes || '').trim() ? `📝 ${cut(c.notes)}` : '📝 ยังไม่มีโน้ตของลูกค้าคนนี้ — จดได้ด้วย "จด ชื่อ ข้อความ" หรือโยนรูปแชทให้ AI'
  }
  if (topic === 'docs') return (docs || []).length ? `📂 ส่งเอกสารมาแล้ว: ${docs.map(x => `${x.icon} ${x.what}${x.date ? ` (${x.date})` : ''}`).join(' · ')}` : '📂 ยังไม่มีเอกสารในแฟ้ม — โยนรูปเอกสารให้ AI ระบบเก็บเข้าแฟ้มลูกค้าให้เอง'
  if (topic === 'td') {
    const T = { scheduled: 'นัดไว้', confirmed: 'ลูกค้ายืนยันแล้ว', in_progress: 'กำลังขับ', done: 'ขับแล้ว', completed: 'ขับแล้ว', no_show: 'ไม่มา', noshow: 'ไม่มา', cancelled: 'ยกเลิก' }
    const RS = { hot: 'สนใจมาก', warm: 'สนใจ', cold: 'ยังไม่สนใจ' }
    const rows = (drives || []).filter(x => x && !x.deleted && day(x.date)).sort((x, y) => (day(y.date) + (y.time || '')).localeCompare(day(x.date) + (x.time || ''))).slice(0, 3)
    return rows.length ? rows.map(x => `🚗 ${['scheduled', 'confirmed'].includes(x.status) && today && day(x.date) < today ? 'นัดไว้ (เลยวันแล้ว ยังไม่ได้บันทึกว่ามาไหม)' : T[x.status] || 'ทดลองขับ'} ${x.model || ''} ${dmy(day(x.date))}${x.time ? ` ${x.time} น.` : ''}${x.result ? ` · ผล: ${RS[x.result] || x.result}` : ''}`.replace(/ {2,}/g, ' ')).join('\n') : `🚗 ยังไม่เคยทดลองขับ — นัดได้เลย พิมพ์: นัดทดลองขับ ${c.firstName || ''} พรุ่งนี้ 10:00`
  }
  if (topic === 'visits') {
    if (!visits) return ''
    const came = visits.filter(v => v.came), next = visits.filter(v => !v.came && v.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0]
    const tail = next ? `\n📅 นัดไว้ ${dmy(next.date)}${next.time ? ` ${next.time} น.` : ''} · ${next.what}` : ''
    const open = visits.find(v => !v.came && v.date < today), ask = open ? `\n❓ นัด ${dmy(open.date)} (${open.what}) ยังไม่ได้บันทึกว่ามาหรือไม่มา` : ''
    return came.length ? `🏬 มาโชว์รูมแล้ว ${came.length} ครั้ง ล่าสุด ${dmy(came[0].date)}\n${came.slice(0, 3).map(v => `• ${dmy(v.date)} ${v.what}`).join('\n')}${ask}${tail}` : `🏬 ยังไม่มีบันทึกว่าเคยมาโชว์รูม${ask + tail || ` — นัดได้เลย พิมพ์: นัด ${c.firstName || ''} มาโชว์รูม พรุ่งนี้ 10:00`}`
  }
  if (topic === 'old') return tradeLine || '🔄 ยังไม่มีรถเก่าของลูกค้าคนนี้ในระบบ — โยนรูปเล่มทะเบียนหรือรูปรถให้ AI ได้เลย'
  if (topic === 'quote') return quotes == null ? '' : quoteStatusLine(quotes) || '🧾 ยังไม่เคยทำใบเสนอราคา'
  if (topic === 'discreq') return negLine(neg) || `💰 ยังไม่มีคำขอส่วนลดของลูกค้าคนนี้ — ขอได้ พิมพ์ "ขอส่วนลด ${String(c.firstName || 'ชื่อ').trim()} 10000"`
  if (topic === 'rival') return rivalText ? `🥊 ${rivalText.replace(/^🥊\s*/, '')}` : '🥊 ยังไม่มีใบเสนอร้านอื่นของลูกค้าคนนี้ — ถ่ายรูปใบเสนอที่ลูกค้าได้มา โยนให้ AI อ่าน ระบบเทียบราคาให้'
  if (topic === 'svclast') { // (v1.0.3126) เข้าศูนย์ครั้งล่าสุด = นัดที่ผ่านมาแล้ว (ไม่นับยกเลิก/ไม่มา) ของลูกค้าคนนี้
    const tel = v => String(v || '').replace(/\D/g, '').slice(-9), nm = [c.firstName, c.lastName].filter(Boolean).join(' ').trim(), me = tel(c.phone || bk?.phone)
    const a = (appts || []).filter(x => x && !x.deleted && !['cancelled', 'noshow', 'no_show'].includes(x.status) && day(x.date) && day(x.date) <= today && (x.customerId ? x.customerId === c.id : (me.length === 9 && tel(x.phone) === me) || (!tel(x.phone) && nm && String(x.custName || '').trim() === nm))).sort((x, y) => day(y.date).localeCompare(day(x.date)))[0]
    const nx = careDueItems({ reminders: reminders || [] }, c.phone || bk?.phone, today, dmy)[0]?.text
    return [a ? `🛠 เข้าศูนย์ล่าสุด ${dmy(day(a.date))}${a.type ? ` · ${a.type}` : ''}${a.plate ? ` · ${a.plate}` : ''}` : '🛠 ยังไม่มีประวัติเข้าศูนย์ของลูกค้าคนนี้ในระบบ', nx || ''].filter(Boolean).join('\n')
  }
  if (topic === 'service') { // (v1.0.2942) นัดศูนย์ที่จะถึง (จากใบนัดที่โยนให้ AI หรือจองในแอป) มาก่อนรอบเช็คระยะ
    const tel = v => String(v || '').replace(/\D/g, '').slice(-9), nm = [c.firstName, c.lastName].filter(Boolean).join(' ').trim(), me = tel(c.phone || bk?.phone)
    const a = (appts || []).filter(x => x && !x.deleted && !['cancelled', 'noshow', 'no_show', 'done'].includes(x.status) && day(x.date) >= today && (x.customerId ? x.customerId === c.id : (me.length === 9 && tel(x.phone) === me) || (!tel(x.phone) && nm && String(x.custName || '').trim() === nm))).sort((x, y) => day(x.date).localeCompare(day(y.date)))[0]
    if (a) return `📅 นัดเข้าศูนย์ ${dmy(day(a.date))}${a.time ? ` ${String(a.time).slice(0, 5)} น.` : ''}${a.type ? ` · ${a.type}` : ''}${a.plate ? ` · ${a.plate}` : ''}`
  }
  if (topic === 'service') return careDueItems({ reminders: reminders || [] }, c.phone || bk?.phone, today, dmy)[0]?.text || '🔧 ยังไม่มีกำหนดเช็คระยะในระบบ — ตั้งได้ที่หน้าเตือนเข้าศูนย์'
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
  if (!bk || gone) { const f = fromQuote(topic === 'left' ? 'loan' : topic, quotes); if (f) return f }
  if (!bk) return topic === 'gift' ? none + giftTip(c) : none
  if (topic === 'vin') return filled(bk.vin) ? `🔢 เลขตัวถัง ${bk.vin}${carOf(bk) ? ` · ${carOf(bk)}` : ''}${filled(bk.engineNo) ? `\n⚙️ เลขเครื่อง ${bk.engineNo}` : ''}${gone}` : `🔢 ยังไม่ได้เลขตัวถัง${bk.status ? ` (ตอนนี้ ${bk.status})` : ''}`
  if (topic === 'firstdue' || topic === 'contract') { // (v1.0.2954)
    if (isCashBooking(bk)) return '💵 ซื้อสด ไม่มีค่างวด/สัญญาไฟแนนซ์'
    const d = day(bk.firstDueDate), no = String(bk.contractNo || '').trim()
    const all = [d && `📅 งวดแรก ${dmy(d)}${n(bk.monthly) ? ` · งวดละ ${baht(bk.monthly)}` : ''}`, no && `🧾 เลขที่สัญญา ${no}${bk.financeCo ? ` (${bk.financeCo})` : ''}`].filter(Boolean)
    if (topic === 'contract') all.reverse()
    return (topic === 'firstdue' ? d : no) ? all.join('\n') : `${all.length ? all.join('\n') + '\n' : ''}ℹ️ ยังไม่มี${topic === 'firstdue' ? 'วันครบกำหนดงวดแรก' : 'เลขที่สัญญา'}ในระบบ — โยนรูปสัญญาเช่าซื้อหรือตารางผ่อนให้ AI อ่าน แล้วระบบเก็บให้`
  }
  if (topic === 'sign') {
    if (gone) return `ℹ️ ใบจอง${bk.status}แล้ว`
    if (isCashBooking(bk)) return '💵 ซื้อสด ไม่ต้องเซ็นสัญญาไฟแนนซ์'
    const d = day(bk.signDate)
    return d ? (today && d > today ? `✍️ นัดเซ็นสัญญา ${dmy(d)}` : `✍️ เซ็นสัญญาแล้ว ${dmy(d)}`) : `✍️ ยังไม่มีวันเซ็นสัญญาในใบจอง${bk.financeCo ? ` (${bk.financeCo})` : ''}`
  }
  if (topic === 'booked') return `📝 จอง ${day(bk.bookingDate) ? dmy(day(bk.bookingDate)) : 'ยังไม่ระบุวัน'}${bk.bookingNo ? ` · ใบจอง ${bk.bookingNo}` : ''}${gone}`
  if (topic === 'delivery') {
    if (gone) return `ℹ️ ใบจอง${bk.status}แล้ว`
    const done = bk.status === 'ส่งมอบแล้ว', d = done ? day(bk.actualDeliveryDate) || day(bk.deliveryDate) : day(bk.deliveryDate)
    if (done) return `✅ รับรถแล้ว${d ? ' ' + dmy(d) : ''}`
    if (d) return `📅 นัดรับรถ ${dmy(d)}${bk.deliveryTime ? ` เวลา ${bk.deliveryTime} น.` : ''}${today && d < today ? ' ⚠️ เลยวันนัดแล้ว ยังไม่ปิดส่งมอบ' : ''}`
    const w = day(bk.deliveryWish?.date)
    const bd = day(bk.bookingDate), age = bd && today ? Math.round((Date.parse(today) - Date.parse(bd)) / 864e5) : 0
    return `📅 ยังไม่ได้นัดวันรับรถ · ${age > 0 ? `จองมา ${age} วัน · ` : ''}${filled(bk.vin) || ['ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'].includes(bk.status) ? 'มีรถแล้ว' : 'ยังไม่ได้รถ'}${bk.status ? ` (${bk.status})` : ''}${w ? ` · ลูกค้าอยากรับ ${dmy(w)}` : ''}`
  }
  if (topic === 'finpaid') {
    if (gone) return `ℹ️ ใบจอง${bk.status}แล้ว`
    if (/สด|cash/i.test(`${bk.payType || ''} ${bk.finStatus || ''}`)) return '💵 ซื้อสด ไม่มียอดโอนจากไฟแนนซ์'
    if (day(bk.finPaidDate)) return `💰 ไฟแนนซ์โอนค่ารถแล้ว ${dmy(day(bk.finPaidDate))}${n(bk.finPaidAmount) ? ` · ${baht(bk.finPaidAmount)}` : ''}`
    return bk.status === 'ส่งมอบแล้ว' ? '⏳ ส่งมอบแล้ว แต่ยังไม่มีบันทึกว่าไฟแนนซ์โอนค่ารถ — โยนใบแจ้งโอนให้ AI ระบบจับคู่ให้เอง' : `ℹ️ ยังไม่ส่งมอบ (ตอนนี้ ${bk.status || 'ไม่ระบุสถานะ'}) ปกติไฟแนนซ์โอนค่ารถหลังส่งมอบ`
  }
  if (topic === 'fin') {
    const l = bookingFinanceLine(bk), ap = n(bk.approvedLoan) || n(bk.financeAmount)
    return `${l || `🏦 ไฟแนนซ์: ${String(bk.finStatus || '').trim() || 'ยังไม่มีผล'}${bk.financeCo ? ` (${bk.financeCo})` : ''}`}${/ผ่าน|อนุมัติ/.test(String(bk.finStatus || '')) && !/ไม่/.test(String(bk.finStatus)) ? (ap ? ` · ยอดจัด ${baht(ap)}` : ' · ยังไม่ได้ใส่ยอดจัด') : ''}`
  }
  if (topic === 'price') { const p = n(bk.price), d = bookingDiscount(bk); return p ? `🏷️ ราคารถในใบจอง ${baht(p)}${d ? ` · ส่วนลด ${baht(d)}` : ''}${gone}` : '🏷️ ใบจองยังไม่ได้ใส่ราคารถ' }
  if (topic === 'loan') {
    const price = n(bk.price), down = n(bk.down)
    if (!down && !n(bk.financeAmount)) return '💵 ใบจองยังไม่ได้ใส่เงินดาวน์/ยอดจัด'
    return `💵 ${[down && `ดาวน์ ${baht(down)}${price > 0 ? ` (${Math.round(down / price * 100)}%)` : ''}`, n(bk.financeAmount) && `ยอดจัด ${baht(bk.financeAmount)}`, n(bk.monthly) && `ผ่อน ${baht(bk.monthly)}/เดือน`, n(bk.installments) && `${n(bk.installments)} งวด`, n(bk.interestRate) && `ดอกเบี้ย ${n(bk.interestRate)}%`].filter(Boolean).join(' · ')}${gone}`
  }
  if (topic === 'left') {
    const t = n(bk.installments), l = custAskLine('loan', { c, b })
    if (!t) return l
    const d = bk.status === 'ส่งมอบแล้ว' && (day(bk.actualDeliveryDate) || day(bk.deliveryDate))
    if (!d || !today) return `${l}\nℹ️ ยังไม่รับรถ จึงยังเหลือครบ ${t} งวด`
    const [y, m, x] = d.split('-').map(Number), [Y, M, X] = today.split('-').map(Number)
    const paid = Math.min(t, Math.max(0, (Y - y) * 12 + M - m - (X < x ? 1 : 0)))
    return `📅 ผ่อนมาราว ${paid} งวด เหลือราว ${t - paid} จาก ${t} งวด (นับจากวันรับรถ ${dmy(d)} เริ่มเดือนถัดไป)\nℹ️ ยอดจริงดูที่ไฟแนนซ์${bk.financeCo ? ' ' + bk.financeCo : ''}`
  }
  if (topic === 'gift') {
    const it = (bk.sale?.items || []).filter(i => i && String(i.name || '').trim())
    const g = it.filter(i => !(n(i.salePrice) > 0)).map(i => String(i.name).trim()), sold = it.filter(i => n(i.salePrice) > 0).map(i => String(i.name).trim())
    return g.length ? `🎁 ของแถม: ${g.join(' · ')}${sold.length ? `\n🛠 ของแต่งที่ซื้อเพิ่ม: ${sold.join(' · ')}` : ''}` : '🎁 ใบจองยังไม่ได้ใส่ของแถม/ของแต่ง — เพิ่มที่ใบจอง แท็บข้อมูลการขาย' + giftTip(c, bk)
  }
  if (topic === 'discount') { const d = bookingDiscount(bk); return d ? `💰 ส่วนลด ${baht(d)}${gone}` : '💰 ใบจองไม่ได้ใส่ส่วนลด' }
  if (topic === 'plate') {
    if (filled(bk.whitePlate)) return `🪪 ป้ายขาว ${bk.whitePlate}${filled(bk.whitePlateReceived) ? ' · ลูกค้ารับป้ายแล้ว' : ' · ลูกค้ายังไม่มารับป้าย'}${filled(bk.redPlate) && !filled(bk.whitePlateReceived) ? ` · ใช้ป้ายแดง ${bk.redPlate}` : ''}`
    return `🪪 ยังไม่ได้ป้ายขาว${filled(bk.registration) ? ' (จดทะเบียนแล้ว รอป้าย)' : ''}${filled(bk.redPlate) ? ` · ใช้ป้ายแดง ${bk.redPlate}` : ''}`
  }
  return ''
}
/** (v1.0.2880) ถามค่างวดของลูกค้าที่จองแล้ว → ตัวเลขจริงในใบจอง ('' = ไม่มี ให้คำนวณจากรุ่นที่สนใจ) */
export const actualPayLine = b => b && !b.deleted && !GONE.includes(b.status) && n(b.monthly) > 0 ? custAskLine('loan', { b }) + ' (ตามใบจอง)' : ''
/** ลูกค้าคนนี้ในรายการทดลองขับ: รหัส → เบอร์ → ชื่อเต็ม */
export const drivesOf = (rows, c) => { const p = v => String(v || '').replace(/\D/g, '').slice(-9), k = v => String(v || '').replace(/\s+/g, ''), nm = k([c?.firstName, c?.lastName].filter(Boolean).join('')); return (rows || []).filter(x => x && !x.deleted && (x.customerId ? x.customerId === c?.id : (p(x.phone).length === 9 && p(x.phone) === p(c?.phone)) || (nm && c?.lastName && k(x.customerName) === nm))) }
/** ช่องใบจองที่คำตอบใช้ (LINE ดึงเฉพาะช่องที่ขอ) */
export const CUST_ASK_FIELDS = ['contractNo', 'firstDueDate', 'colorOut', 'color', 'colorIn', 'variant', 'deliveryTime', 'deliveryWish', 'monthly', 'installments', 'interestRate', 'discount', 'whitePlate', 'redPlate', 'whitePlateReceived', 'registration', 'phone', 'address', 'source', 'signDate', 'finRecheck', 'payType', 'finPaidDate', 'finPaidAmount']

/** (v1.0.2987) วันที่ลูกค้ามาโชว์รูม = นัดที่มาจริง + สมุดผู้มาเยือน + ทดลองขับแล้ว (วันเดียวกันนับครั้งเดียว) ใหม่สุดก่อน */
export function visitsOf({ appts = [], walkins = [], drives = [] } = {}, c) {
  const th = v => { const d = new Date(v); return Number.isNaN(+d) ? '' : new Date(+d + 7 * 36e5).toISOString().slice(0, 10) }, d10 = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
  const own = (rows, name) => drivesOf((rows || []).map(x => ({ ...x, customerName: x[name] })), c)
  const all = [
    ...own(appts, 'custName').filter(a => !['cancelled', 'noshow', 'no_show'].includes(a.status)).map(a => ({ date: d10(a.date), time: a.time || '', came: ['arrived', 'done', 'completed'].includes(a.status), what: a.purpose || 'นัดเข้าโชว์รูม' })),
    ...own(walkins, 'name').map(w => ({ date: th(w.visitTime), came: true, what: ['เข้ามาดูรถ', w.interestedIn !== 'ยังไม่แน่ใจ' && w.interestedIn].filter(Boolean).join(' ') })),
    ...own(drives, 'customerName').filter(t => !['cancelled', 'noshow', 'no_show'].includes(t.status)).map(t => ({ date: d10(t.date), time: t.time || '', came: ['done', 'completed'].includes(t.status), what: `ทดลองขับ ${t.model || ''}`.trim() })),
  ].filter(v => v.date).sort((a, b) => b.date.localeCompare(a.date))
  const out = []
  for (const v of all) { const o = out.find(x => x.date === v.date && x.came === v.came); if (o) { if (!o.what.includes(v.what)) o.what += ` · ${v.what}` } else out.push({ ...v }) }
  return out
}
