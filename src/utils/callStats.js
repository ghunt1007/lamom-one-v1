// (v1.0.2199) ผลการโทรของฉันวันนี้ — นับจากบันทึกโทรจริง (comm_logs type call ที่ callLogger บันทึก)
// ข้อความบันทึก = callLogText().log: "คุยแล้ว สนใจ", "ขอคิดดูก่อน", "ไม่รับสาย", "ไม่สนใจ" (+ " — หมายเหตุ")
const sq = v => String(v || '').toLowerCase().replace(/\s+/g, '')

export function isMyLog(l, me = {}) {
  const by = sq(l?.createdBy)
  if (!by) return false
  return [me.displayName, me.email, me.uid].some(x => sq(x) && sq(x) === by)
}

// logs = comm_logs ของวันนี้ (กรองวันมาแล้ว) → { total, talked, interested, noAnswer }
export function callStats(logs) {
  const out = { total: 0, talked: 0, interested: 0, noAnswer: 0 }
  for (const l of logs || []) {
    if (!l || l.deleted || l.type !== 'call') continue
    out.total++
    const n = String(l.note || '')
    if (/^ไม่รับสาย/.test(n)) out.noAnswer++
    else out.talked++
    if (/^คุยแล้ว สนใจ/.test(n)) out.interested++
  }
  return out
}

export function callStatsLine(s) {
  if (!s?.total) return ''
  return `📊 วันนี้โทรแล้ว ${s.total} สาย · คุยได้ ${s.talked}${s.interested ? ` · สนใจ ${s.interested}` : ''}${s.noAnswer ? ` · ไม่รับ ${s.noAnswer}` : ''}`
}

// (v1.0.2200) LAMI: "วันนี้โทรไปกี่สาย" / "โทรกี่สายแล้ว" / "ผลโทรวันนี้"
export function isCallStatsQuestion(q) {
  const s = String(q || '').replace(/\s+/g, '')
  return /โทร(ไป|ออก|แล้ว)?(กี่|ได้กี่|เท่าไ)/.test(s) || /(ผล|สรุป|ยอด)(การ)?โทร(วันนี้)?$/.test(s) || /^(วันนี้)?(ฉัน|ผม|หนู|เรา)?โทร(ไป)?(กี่|ได้กี่)/.test(s)
}

export function callStatsAnswer(s) {
  if (!s?.total) return '📞 วันนี้ยังไม่มีบันทึกผลโทรของคุณ\nเปิด "งานวันนี้" แล้วกด 📞 โทรไล่ทีละคน — โทร วางสาย เลือกผล แอปนับให้เอง'
  const rate = Math.round(s.talked / s.total * 100)
  return [callStatsLine(s), `ติดต่อได้ ${rate}%`, s.noAnswer ? `📵 ไม่รับสาย ${s.noAnswer} คน — แอปตั้งนัดโทรใหม่ให้แล้ว (ถ้าเลือกไว้)` : ''].filter(Boolean).join('\n')
}

// (v1.0.2208) "วันนี้ต้องโทรใคร" / "โทรใครก่อนดี" / "เริ่มโทร" → งานวันนี้ + ปุ่มเริ่มคิวโทร
export function isCallWhoQuestion(q) {
  const s = String(q || '').replace(/\s+/g, '')
  return /ต้องโทร(หา)?ใคร|โทร(หา)?ใคร(ก่อน|บ้าง|ดี)|^เริ่มโทร|^คิวโทร|^โทรไล่/.test(s)
}
