// (v1.0.3275) ค่าจดทะเบียนที่ใส่ในใบเสนอราคาให้เอง — ร้านตั้งที่ service_settings/quote { regFee }
// ยังไม่ได้ตั้ง = 2,900 ที่ระบบใช้มาตลอด (โดยประมาณ แก้ต่อใบได้) · ไฟล์นี้ตัวตอบ LINE ใช้ด้วย จึงห้าม import core/db.js
export const QUOTE_REG_FEE = 2900
/** ยอดที่ร้านตั้ง (0 = ไม่คิดก็ได้) หรือ null ถ้ายังไม่ได้ตั้ง */
export const shopRegFee = d => (d && d.regFee != null && d.regFee !== '' && Number(d.regFee) >= 0 ? Number(d.regFee) : null)
export const regFeeOf = d => shopRegFee(d) ?? QUOTE_REG_FEE
