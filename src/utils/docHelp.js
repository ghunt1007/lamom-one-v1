// (v1.0.2946) "อ่านเอกสารอะไรได้บ้าง" / "โยนใบจองได้ไหม" → บอกว่า AI อ่านอะไรได้ แล้วข้อมูลไปลงที่ไหน (LINE + LAMI)
import { DOC_CATEGORIES, catFromWords } from './docReader.js'

export const DOC_GROUPS = [
  ['🧲 ลูกค้าและการขาย', ['chat_capture', 'lead_list', 'visit_log', 'referral_form', 'customer_doc', 'pdpa_form', 'own_quote', 'rival_quote', 'rival_promo', 'testdrive_form', 'trade_in', 'discount_form', 'fleet_request']],
  ['📝 จองถึงส่งมอบ', ['booking_form', 'booking_change', 'gift_form', 'booking_list', 'withdraw_form', 'payment_slip', 'shop_receipt', 'delivery_plan', 'delivery_form', 'plate_list', 'red_plate', 'csat_form', 'gear_doc']],
  ['🏦 ไฟแนนซ์และประกัน', ['loan_form', 'finance_result', 'finance_list', 'finance_payout', 'finance_rate', 'insurance_policy', 'ins_offer', 'accident_claim']],
  ['🎁 โปรและราคา', ['campaign', 'price_list', 'accessory_list', 'knowledge', 'shop_faq', 'sales_target', 'commission_list', 'commission_rule']],
  ['🚗 รถและศูนย์บริการ', ['used_buy', 'stock_list', 'car_order', 'car_invoice', 'stock_count', 'pdi_form', 'service_doc', 'recall_notice']],
  ['📣 การตลาด', ['event_plan', 'content_plan', 'ad_result', 'review_capture', 'complaint_letter']],
  ['🗂 งานร้าน', ['meeting_notes', 'vendor_bill', 'receipt', 'bank_statement', 'contract_doc', 'license_doc', 'leave_form', 'shift_schedule', 'holiday_notice', 'resume']],
]
const short = k => DOC_CATEGORIES[k].label.split(' (')[0].replace(/ \/ /g, '/')

export function docHelpText(words = '') {
  if (words === '*keep') return '🔒 ระบบไม่เก็บรูปหรือไฟล์ต้นฉบับครับ เก็บเฉพาะข้อมูลที่อ่านได้และกดบันทึกแล้ว\n• ข้อมูลไปอยู่ที่แฟ้มลูกค้า/ใบจอง/หน้างานที่เกี่ยวข้อง\n• อ่านแล้วไม่กดบันทึก ระบบล้างให้เองใน 3 วัน\n📌 ใบจริงที่ต้องใช้ยื่นธนาคารหรือเก็บเป็นหลักฐาน ให้เก็บไว้เองด้วย'
  if (words === '*many') return '📚 โยนพร้อมกันได้หลายไฟล์ครับ ระบบอ่านทีละไฟล์และแยกประเภทให้เอง\n• รูปแต่ละใบไม่เกิน 7 MB (ในแอปย่อรูปให้เอง)\n• PDF ใหญ่ ในแอปแบ่งอ่านเป็นช่วงให้\n• เอกสารชุดเดียวกันหลายหน้า ถ่ายครบแล้วส่งติดกันได้เลย'
  if (words === '*who') return ['🔁 เอกสารเข้าผิดคน แก้ได้ครับ', 'ใน LINE: พิมพ์ "เอกสารล่าสุด" ดูรหัส 5 ตัว แล้วพิมพ์ "บันทึกเอกสาร รหัส ของ ชื่อลูกค้า"', 'ในแอป: หน้า "โยนเอกสารให้ AI" แตะเอกสารในประวัติ แล้วเลือกลูกค้าที่ถูก', 'ถ้าไม่ต้องใช้แล้ว พิมพ์ "ลบเอกสารล่าสุด"'].join('\n')
  if (words === '*link') return '🔗 ยังอ่านจากลิงก์ไม่ได้ครับ ให้ดาวน์โหลดเป็นไฟล์ Excel หรือ PDF แล้วโยนไฟล์นั้นมา\n💡 หรือคัดลอกข้อความ/แคปหน้าจอส่งมาก็อ่านได้'
  if (words === '*bad') return ['🔁 AI อ่านผิดประเภท แก้ได้ครับ', '1. พิมพ์ "เอกสารล่าสุด" ดูรหัส 5 ตัวของเอกสาร', '2. พิมพ์ "อ่านใหม่ รหัส เป็น ใบจอง" (เปลี่ยนเป็นชื่อเอกสารที่ถูก)', 'ในแอป: เลือกประเภทที่ถูกบนการ์ดเอกสารนั้นได้เลย', 'รูปเบลอหรือมืด: ถ่ายใหม่ให้เห็นครบทั้งแผ่นแล้วส่งมาอีกครั้ง'].join('\n')
  const n = Object.keys(DOC_CATEGORIES).length - 1
  if (words) {
    const k = catFromWords(words)
    if (k && k !== 'other') return `${DOC_CATEGORIES[k].icon} ได้ครับ "${DOC_CATEGORIES[k].label}"\nอ่านแล้วเก็บไว้ที่: ${DOC_CATEGORIES[k].to}\n📸 ส่งรูปหรือไฟล์มาได้เลย (รูป PDF Excel Word)`
    return `📥 ลองส่งมาได้เลยครับ AI แยกประเภทให้เอง ถ้าไม่ตรงประเภทไหน จะสรุปและเก็บไว้ในประวัติเอกสาร\n💡 ดูทั้งหมด พิมพ์: อ่านเอกสารอะไรได้บ้าง`
  }
  return [`📥 AI อ่านเอกสารได้ ${n} แบบ ส่งรูปหรือไฟล์มาได้เลย ไม่ต้องเลือกประเภท`, ...DOC_GROUPS.map(([h, ks]) => `\n${h}\n${ks.map(short).join(' · ')}`), '\n📎 รับรูป PDF Excel Word อีเมล และไฟล์เสียง\n💡 ถามทีละแบบได้ เช่น "โยนใบจองได้ไหม"'].join('\n')
}
