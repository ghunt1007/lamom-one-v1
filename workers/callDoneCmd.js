// (v1.0.2024) บันทึกผลโทรใน LINE ข้อความเดียว:
// "โทรแล้ว วิภา สนใจ S07 นัดพรุ่งนี้ บ่าย 2" / "โทรแล้ววิภา รอโบนัส" / "คุยกับวิภาแล้ว ยังไม่ตัดสินใจ"
// "วิภาโทรแล้ว ขอคิดก่อน" / "วิภาไม่ว่าง โทรใหม่พรุ่งนี้" / "วิภาให้โทรกลับเสาร์นี้ 10 โมง" / "โทรแล้ว 0812345678"
// คืน { q: ชื่อหรือเบอร์, note, model?, when?, via: 'call'|'line' } — ตรวจรุ่น/วันจริงตอนบันทึก
const NOT_NAME = /^(?:ลูกค้า|ใคร|คนไหน|ที่|ยัง|มี|เขา|เค้า|ผม|ฉัน|หนู|เรา|พี่|น้อง|ทุก|คน|ส่วนใหญ่|หลาย|ลีด|วันนี้|เมื่อ|เบอร์|แล้ว|ไม่)/
const NOTE_START = /^(?:สนใจ|นัด|โทร|ดาวน์|ผ่อน|รอ|ยัง|ขอ|จะ|ไม่|ชอบ|อยาก|ให้|คุย|บอก|ลูกค้า|พรุ่งนี้|มะรืน|วัน|สัปดาห์|อาทิตย์|ok|โอเค|ตกลง|คิด|เทียบ|ถาม|มา|ไป|ได้|เงิน|ราคา|ส่วนลด|โปร|แฟน|ภรรยา|สามี|ที่บ้าน|เดี๋ยว|เดือน|ปี|งบ|ติด|กำลัง|น่าจะ|-|,|:)/i
const GLUED = /^(.{2,20}?)(สนใจ|นัด|โทรใหม่|โทรกลับ|ไม่ว่าง|ยังไม่|ขอคิด|รอโบนัส|รอเงิน)(.*)$/

function splitNameNote(rest) {
  const r = String(rest || '').trim()
  const ph = r.match(/^(0\d[\d\s-]{7,11}\d)(?:\s+(.*))?$/)
  if (ph) return { q: ph[1].replace(/[\s-]/g, ''), note: (ph[2] || '').trim() }
  const tok = r.split(/\s+/)
  let first = tok.shift() || ''
  const g = first.match(GLUED)
  if (g) { first = g[1]; tok.unshift(g[2] + g[3]) }
  first = first.replace(/^คุณ/, '')
  if (first.length < 2) return null
  let q = first
  if (tok.length && !NOTE_START.test(tok[0]) && /^[ก-๙A-Za-z.]{2,25}$/.test(tok[0]) && !GLUED.test(tok[0])) q += ' ' + tok.shift()
  return { q, note: tok.join(' ').trim() }
}

export function parseCallDone(t = '') {
  const s = String(t).trim().replace(/\s*(?:ครับ|ค่ะ|คะ|จ้า|นะ)$/, '')
  if (!s || s.length > 200 || /ใคร|กี่คน|บ้าง|ไหม|มั้ย|[?？]/.test(s)) return null
  let via = 'call', base = null, lead = ''
  let m = s.match(/^(?:โทรแล้ว|ติดต่อแล้ว|ทักแล้ว|called)\s*(.+)$/i)
  if (m) { via = /^ทัก/.test(s) ? 'line' : 'call'; base = splitNameNote(m[1]) }
  if (!base && (m = s.match(/^(?:โทรหา|คุยกับ|ติดต่อ|ทัก(?:ไลน์|LINE)?(?:หา)?)\s*(?:คุณ\s*)?([^\s\d]{2,20}?|0\d{8,9})\s*แล้ว(?:\s+(.*))?$/i))) {
    via = /^ทัก/.test(s) ? 'line' : 'call'; base = { q: m[1], note: (m[2] || '').trim() }
  }
  if (!base && (m = s.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(โทรแล้ว|คุยแล้ว|ติดต่อแล้ว|ไม่ว่าง|(?:ขอ|บอก)?ให้โทร(?:กลับ|ใหม่)|ขอโทรกลับ)(?:\s+(.*)|(.*))?$/))) {
    const lead0 = /ไม่ว่าง|ให้โทร|ขอโทร/.test(m[2]) ? m[2] : ''
    base = { q: m[1], note: [lead0, (m[3] || m[4] || '').trim()].filter(Boolean).join(' ') }
    lead = lead0
  }
  if (!base || NOT_NAME.test(base.q) || /^(?:โทร|ติดต่อ|คุย|ทัก)/.test(base.q)) return null
  const note = base.note.slice(0, 200)
  const out = { q: base.q.slice(0, 40), note, via }
  const mm = note.match(/สนใจ\s*(?:รุ่น|รถ)?\s*(.+?)(?=\s+(?:นัด|โทร|ดาวน์|ผ่อน|รอ|ยัง|แต่|ขอ|จะ)|\s*[,،]|$)/)
  if (mm && /[A-Za-z0-9]/.test(mm[1]) && !/^(?:มาก|อยู่|ไม่)/.test(mm[1])) out.model = mm[1].trim()
  const w = note.match(/(?:นัด(?:โทร|คุย)?(?:ใหม่)?|โทร(?:ใหม่|กลับ|ตาม|อีกที)|ตามอีกที|ติดตาม)\s*(?:วัน)?\s*(พรุ่งนี้|มะรืน(?:นี้)?|(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์|อาทิตย์)(?:นี้|หน้า)?|สัปดาห์หน้า|อาทิตย์หน้า|สิ้นเดือน|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|อีก\s*\d+\s*วัน)/)
  if (w) out.when = w[1].replace(/^วัน/, '').replace(/\s+/g, '')
  else if (lead) out.when = 'พรุ่งนี้'
  return out
}
