// (v1.0.1882) คำสั่งบันทึกผลทดลองขับ (ฟังก์ชันล้วน ใช้ทั้ง LINE worker และ LAMI)
// "ผลทดลองขับ <ลูกค้า> <สนใจมาก|อาจจะ|ไม่สนใจ|จองแล้ว|ไม่มา> [หมายเหตุ]" → { q, result, status, note }
const TD_RESULT_WORDS = [['ไม่สนใจ', 'notinterested'], ['สนใจมาก', 'interested'], ['สนใจ', 'interested'], ['อาจจะ', 'maybe'], ['ลังเล', 'maybe'], ['จองแล้ว', 'booked'], ['จอง', 'booked'], ['ไม่มา', 'no_show']]
export const TD_RESULT_LABEL = { interested: '🔥 สนใจมาก', maybe: '🤔 อาจจะ', notinterested: '😐 ไม่สนใจ', booked: '📝 จองแล้ว!', no_show: '👻 ไม่มา' }
export const TD_RESULT_HELP = '📝 บันทึกผลทดลองขับ พิมพ์ ชื่อ/เบอร์ลูกค้า + ผล (+ หมายเหตุ):\n• ผลทดลองขับ สมชาย สนใจมาก ชอบช่วงล่าง\n• ผลทดลองขับ 0812345678 อาจจะ รอคุยภรรยา\nผล: สนใจมาก · อาจจะ · ไม่สนใจ · จองแล้ว · ไม่มา\nพิมพ์แบบพูดก็ได้: สมชาย ทดลองขับแล้ว สนใจมาก'
export function parseTdResult(t = '') {
  // (v1.0.1967) แบบพูด ชื่อขึ้นก่อน: "วิภา ทดลองขับแล้ว สนใจมาก ชอบช่วงล่าง" / "วิภาขับแล้วสนใจ"
  const nf = String(t).trim().match(/^(?:คุณ\s*)?([^\s\d]{2,30}?|\d{9,10})\s*(?:ทดลองขับ|ลองขับ|ขับ)\s*(?:รถ)?\s*แล้ว\s*(\S.*)$/)
  if (nf && !/^(?:ลูกค้า|ใคร|รถ|รุ่น|ยัง|คน|ทุกคน|เขา|เค้า|ผม|ฉัน|หนู|อัตรา)/.test(nf[1]) && !/กี่|ไหน|อะไร|ใคร|เยอะ|บ้าง|อัตรา|เปอร์เซ็น|%|สุด|ไหม|มั้ย|\?/.test(String(t))) {
    const tail = nf[2].trim()
    const w = TD_RESULT_WORDS.find(([k]) => tail.startsWith(k))
    if (w) { const r = parseTdResult(`ผลทดลองขับ ${nf[1]} ${w[0]} ${tail.slice(w[0].length)}`.trim()); if (r && !r.bad) return r }
    // (v1.0.2054) คำพูดทั่วไป: "วิภาทดลองขับแล้ว ชอบมาก" / "วิภาขับแล้วไม่ชอบช่วงล่าง" / "…เฉยๆ" → ผลตามความหมาย เก็บประโยคเต็มเป็นหมายเหตุ
    // (v1.0.2959) ไม่ชอบแค่บางจุด (เบาะ สี เสียง ช่วงล่าง) = ยังขายต่อได้ ไม่ใช่ไม่สนใจ
    const part = /^(?:แต่)?(?:ไม่(?:ค่อย)?ชอบ|ไม่ถูกใจ|ติด(?:เรื่อง|ที่|ตรง))\s*(?:ตรง|เรื่อง)?\s*(?:เบาะ|สี|เสียง|ช่วงล่าง|พวงมาลัย|เบรก|ที่นั่ง|จอ|ภายใน|หลังคา|ดีไซน์|หน้าตา|ราคา|ขนาด|ล้อ|ท้าย|แอร์)/.test(tail)
    const syn = part ? 'maybe' : /^(?:ไม่ชอบ|ไม่ถูกใจ|ไม่โอเค|ไม่ค่อยชอบ|ไม่เอา)/.test(tail) ? 'notinterested'
      : /^(?:ชอบ|ถูกใจ|โอเค|ok|ประทับใจ|ปลื้ม|ติดใจ)/i.test(tail) ? 'interested'
      : /^(?:เฉยๆ|เฉย ๆ|ยังไม่แน่ใจ|ขอคิด|ลังเล|ยังลังเล|รอคุย|รอปรึกษา)/.test(tail) ? 'maybe' : ''
    const q = nf[1].replace(/^คุณ\s*/, '')
    if (syn && q.length >= 2) return { q: q.slice(0, 40), result: syn, status: 'done', note: tail.slice(0, 500) }
  }
  const m = String(t).trim().match(/^(?:บันทึก)?ผล(?:การ)?(?:ทดลองขับ|ลองขับ|เทสไดร(?:ฟ|ฟ์|ว์)|test\s?drive)(?:\s+(.*))?$/i)
  if (!m) return null
  const tok = String(m[1] || '').replace(/^คุณ\s*/, '').trim().split(/\s+/).filter(Boolean)
  for (let i = 1; i < tok.length; i++) {
    const w = TD_RESULT_WORDS.find(([k]) => tok[i] === k || (tok[i].startsWith(k) && k.length >= 4))
    if (!w) continue
    const q = tok.slice(0, i).join(' ')
    const rest = tok[i].slice(w[0].length)
    const note = [rest, ...tok.slice(i + 1)].filter(Boolean).join(' ').slice(0, 500)
    if (q.length < 2) break
    return w[1] === 'no_show' ? { q: q.slice(0, 40), result: null, status: 'no_show', note } : { q: q.slice(0, 40), result: w[1], status: 'done', note }
  }
  return { bad: true }
}
// ทดลองขับที่ยังไม่บันทึกผลของลูกค้าคนนั้น วันนี้ถึง 7 วันก่อน (ล่าสุดก่อน)
export function pickTdForResult(rows = [], q = '', today = '') {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const qd = String(q).replace(/\D/g, ''), qk = k(q)
  const from = new Date(Date.parse(today + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10)
  return rows.filter(r => r && !r.deleted && !r.result && ['scheduled', 'confirmed', 'in_progress'].includes(r.status || 'scheduled'))
    .filter(r => { const d = String(r.date || '').slice(0, 10); return d >= from && d <= today })
    .filter(r => (qd.length >= 9 && String(r.phone || '').replace(/\D/g, '').endsWith(qd.slice(-9))) || (qk.length >= 2 && k(r.customerName).includes(qk)))
    .sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`))
}
