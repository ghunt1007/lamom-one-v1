// (v1.0.2920) เทียบชื่อคน/บริษัทจากเอกสารกับในระบบ: คำนำหน้าไทย-อังกฤษ ยศ คำว่าบริษัท ไม่ทำให้หาไม่เจอ · ฟังก์ชันล้วน
const TITLE = /^(?:คุณ|นางสาว|นาย|นาง|น\.\s?ส\.|ด\.\s?[ชญ]\.|เด็กชาย|เด็กหญิง|ดร\.|นพ\.|พญ\.|ว่าที่\s?(?:ร้อยตรี|ร\.?\s?ต\.?)(?:หญิง)?|(?:พล|พัน|ร้อย|จ่า|สิบ)(?:เอก|โท|ตรี)|[พรจสด]\.\s?[ตอทส]\.?\s?(?:[อทต]\.)?(?=\s|[ก-๙]{3})|mrs?\.?(?=\s)|ms\.?(?=\s)|miss(?=\s)|dr\.?(?=\s))\s*/i
// สระ/วรรณยุกต์ขึ้นต้นคำไม่ได้ — เจอแปลว่าตัดผิด ("นายิกา" ไม่ใช่ "นาย"+"ิกา")
const MARK = /^[ะาำๅัิ-ฺ็-๎]/
const COMPANY = /^(?:บริษัท|บจก\.?|บมจ\.?|หจก\.?|ห้างหุ้นส่วนจำกัด|ห้างหุ้นส่วนสามัญ)\s*|\s*(?:จำกัด|\(มหาชน\)|\(ประเทศไทย\)|co\.?,?\s*ltd\.?|company limited)\s*/gi

/** ตัดคำนำหน้าออก เหลือชื่อ-นามสกุล */
export function bareName(x = '') {
  let s = String(x || '').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim()
  const c = s.replace(COMPANY, ' ').replace(/\s+/g, ' ').trim()
  if (c && c !== s) return c
  for (let i = 0; i < 2; i++) { const t = s.replace(TITLE, '').trim(); if (t.length < 2 || t === s || MARK.test(t)) break; s = t }
  return s
}
export const personKey = x => bareName(x).replace(/[\s.]+/g, '').toLowerCase()

/** ต่างกันไม่เกิน max ตัวอักษร (AI อ่านสระ/วรรณยุกต์เพี้ยน) */
export function nearName(a, b, max = 1) {
  a = personKey(a); b = personKey(b)
  if (!a || !b || Math.abs(a.length - b.length) > max) return false
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (Math.min(...row) > max) return false
    prev = row
  }
  return prev[b.length] <= max
}
