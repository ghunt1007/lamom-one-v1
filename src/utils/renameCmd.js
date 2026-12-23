// (v1.0.2880) แก้ชื่อลูกค้าด้วยประโยค (LINE + LAMI): "แก้ชื่อวิภาเป็นวิภาวรรณ" / "เปลี่ยนชื่อ วิภา เป็น วิภาวรรณ ใจดี" / "นามสกุลวิภา ใจดี" / "วิภานามสกุลใจดี"
// คืน { q: ชื่อเดิม, firstName?, lastName? } · null = ไม่ใช่ · ฟังก์ชันล้วน
const W = '[^\\s\\d]{2,30}'
const BAD = /^(?:ลูกค้า|ใคร|รถ|รุ่น|ร้าน|บริษัท|ไฟล์|เมนู|ทีม|เซลส์|กลุ่ม|เพจ|ของ|ให้|ที่|เป็น|อะไร|ไหน|ใหม่|จริง|ฉัน|ผม|หนู|เรา|ผู้)/
const clean = x => String(x || '').replace(/^(?:คุณ|นางสาว|น\.ส\.|นาย|นาง)\s*(?=\S{2,})/, '').trim()
export function parseRenameCmd(t = '') {
  const s = String(t).trim().replace(/\s+/g, ' ').replace(/\s*(?:ครับ|ค่ะ|คะ|(?<!มา|ถา|[ชธฒต])นะ)$/, '')
  if (s.length > 80 || /[?？]|ไหม|มั้ย|อะไร|ใคร|ไหน|กี่|หรือ|ยังไง/.test(s)) return null
  let m = s.match(new RegExp(`^(?:แก้(?:ไข)?|เปลี่ยน)\\s*ชื่อ\\s*(?:ลูกค้า|ของ)?\\s*(?:คุณ\\s*)?(${W}?(?: ${W}?)?)\\s*(?:เป็น|→|->)\\s*(?:คุณ\\s*)?(${W}(?: ${W}){0,2})$`))
  if (m) {
    const n = clean(m[2]).split(' '), q = clean(m[1])
    return BAD.test(q) || BAD.test(n[0]) || q === n.join(' ') ? null : { q, firstName: n[0], ...(n.length > 1 ? { lastName: n.slice(1).join(' ') } : {}) }
  }
  m = s.match(new RegExp(`^(?:เพิ่ม|ใส่|แก้|เปลี่ยน)?\\s*นามสกุล\\s*(?:ของ)?\\s*(?:คุณ\\s*)?(${W}?)\\s*(?:เป็น|คือ| )\\s*(${W}(?: ${W})?)$`)) || s.match(new RegExp(`^(?:คุณ\\s*)?(${W}?)\\s*นามสกุล\\s*(?:คือ|เป็น)?\\s*(${W}(?: ${W})?)$`))
  return m && !BAD.test(m[1]) && !BAD.test(m[2]) ? { q: m[1], lastName: m[2] } : null
}
export const renamedOf = (c, r) => [r.firstName || c.firstName, r.lastName ?? c.lastName].filter(Boolean).join(' ')
export const RENAME_SHEET_NOTE = '📌 ลูกค้าที่จองแล้ว แก้ชื่อใน Google Sheet ให้ตรงกันด้วย'
