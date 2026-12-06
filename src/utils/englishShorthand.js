// (v1.0.2066) ตัวย่ออังกฤษที่เซลส์ชอบพิมพ์ → ประโยคไทยที่ระบบเข้าใจ (ใช้ทั้ง LINE worker และ LAMI)
// "fu วิภา พรุ่งนี้" → "นัด วิภา พรุ่งนี้" · "TD วิภา พรุ่งนี้ 10:00" · "QT วิภา S07" · "วิภา NA" · "called วิภา …"
export function englishShorthand(t = '') {
  const s = String(t).trim()
  let m
  if ((m = s.match(/^(?:f\/u|fu|follow(?:\s*-?\s*up)?)\s+(.+)$/i))) return `นัด ${m[1]}`
  if ((m = s.match(/^(?:td|test\s*-?\s*drive)\s+(.+)$/i))) return `นัดทดลองขับ ${m[1]}`
  if (/^(?:td|test\s*-?\s*drive)(?:\s*(?:today|วันนี้|พรุ่งนี้|tomorrow))?$/i.test(s)) return /พรุ่งนี้|tomorrow/i.test(s) ? 'ทดลองขับพรุ่งนี้' : 'ทดลองขับ'
  if ((m = s.match(/^(?:qt|quote|quotation)\s+(.+)$/i))) return `ออกใบเสนอ ${m[1]}`
  if ((m = s.match(/^call(?:ed)?\s+(.+?)\s*(?:แล้ว|done)?(?:\s+(.+))?$/i)) && /แล้ว|done|^called/i.test(s)) return `โทรแล้ว ${m[1]}${m[2] ? ' ' + m[2] : ''}`
  if ((m = s.match(/^(?:na|n\/a|no\s*answer)\s+(.+)$/i))) return `ไม่รับสาย ${m[1]}`
  if ((m = s.match(/^(.+?)\s+(?:na|n\/a|no\s*answer)$/i))) return `${m[1]}ไม่รับสาย`
  if ((m = s.match(/^(.+?)\s+(?:td|test\s*drive)\s*แล้ว\s*(.*)$/i))) return `${m[1]} ทดลองขับแล้ว ${m[2]}`.trim()
  return s
}
