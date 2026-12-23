// (v1.0.2832) ช่องเลือก (dropdown) ในฟอร์มแก้ไข: ค่าเดิมไม่อยู่ในตัวเลือก หรือเดิมว่าง
// เบราว์เซอร์จะเลือกตัวแรกให้เอง → แก้ช่องอื่นแล้วกดบันทึก ค่าเดิมถูกเปลี่ยนเป็นตัวแรกโดยไม่มีใครรู้
// (เช่น ใบจองจาก Sheet ที่ยังไม่มีไฟแนนซ์ กลายเป็น "BAY") → เติมตัวเลือกที่เป็นค่าเดิมไว้ให้
import { escHtml } from './escape.js'

const attr = v => escHtml(String(v)).replace(/"/g, '&quot;')
/** cur = ค่าเดิม · keys = ตัวเลือกที่มี · rec = รายการที่กำลังแก้ (ส่งมา = ค่าว่างให้คงว่าง ไม่ส่ง = ฟอร์มใหม่ เลือกตัวแรกได้) */
export function keepOpt(cur, keys = [], rec = null) {
  const v = cur ?? ''
  if (String(v).trim() === '') return rec && !keys.some(k => String(k ?? '') === '') ? '<option value="" selected>— ไม่ระบุ —</option>' : ''
  return keys.some(k => String(k) === String(v)) ? '' : `<option value="${attr(v)}" selected>${escHtml(String(v))}</option>`
}
