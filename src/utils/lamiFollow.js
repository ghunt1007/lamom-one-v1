// (v1.0.3228) คำถามต่อเนื่องใน LAMI: "แล้วเดือนก่อนล่ะ" · "ดาวน์ 30% ล่ะ" · "แล้ว 72 งวด" → ต่อกับคำถามก่อนหน้า
// เดิมส่งให้ AI ซึ่งไม่มีตัวเลขของร้าน · ฟังก์ชันล้วน (ไม่แน่ใจ = '' ใช้คำถามเดิม)
const PERIOD = 'วันนี้|เมื่อวาน|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้|สัปดาห์หน้า|อาทิตย์หน้า|เดือนนี้|เดือนก่อน|เดือนที่แล้ว|เดือนหน้า|ปีนี้|ปีก่อน|ปีที่แล้ว'
const TAIL = '(?:ล่ะ|หละ|ละ|หล่ะ)?(?:ครับ|คะ|ค่ะ)?[?？]*'
const clean = t => String(t || '').replace(/\s+/g, ' ').trim()

export function followUpAsk(q, prev) {
  const s = clean(q), p = clean(prev)
  if (!s || !p || s.length > 30) return ''
  const lead = /^(?:แล้ว|ส่วน|งั้น)\s*/.test(s), tail = /(?:ล่ะ|หละ|หล่ะ)(?:ครับ|คะ|ค่ะ)?[?？]*$/.test(s)
  const body = s.replace(/^(?:แล้ว|ส่วน|งั้น)\s*/, '')

  // ดาวน์ / จำนวนงวด ต่อจากคำถามค่างวด
  if (/ค่างวด|ผ่อน|ดาวน์|งวด/.test(p)) {
    const m = body.match(new RegExp(`^(?:(?:ถ้า)?ดาวน์\\s*(\\d{1,2})\\s*(?:%|เปอร์เซ็น(?:ต์)?)?)?\\s*(?:(\\d{2})\\s*งวด)?\\s*${TAIL}$`))
    if (m && (m[1] || m[2]) && (lead || tail)) {
      let out = p
      if (m[1]) out = /ดาวน์\s*[\d,]+\s*%?/.test(out) ? out.replace(/ดาวน์\s*[\d,]+\s*%?/, `ดาวน์ ${m[1]}%`) : `${out} ดาวน์ ${m[1]}%`
      if (m[2]) out = /\d{2}\s*งวด/.test(out) ? out.replace(/\d{2}\s*งวด/, `${m[2]} งวด`) : `${out} ${m[2]} งวด`
      return out
    }
  }

  // ช่วงเวลา: "แล้วเดือนก่อนล่ะ"
  const m = body.match(new RegExp(`^(?:ของ)?(${PERIOD})\\s*${TAIL}$`))
  if (m && (lead || tail)) {
    const re = new RegExp(PERIOD)
    return re.test(p) ? p.replace(re, m[1]) : `${p}${m[1]}`
  }
  return ''
}
