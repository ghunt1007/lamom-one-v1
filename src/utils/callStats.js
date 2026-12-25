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
  return /โทร(ไป|ออก|แล้ว)?(กี่|ได้กี่|เท่าไ)/.test(s) || /ใครโทร(มาก|เยอะ|น้อย)/.test(s) || /(ผล|สรุป|ยอด)(การ)?โทร(วันนี้)?$/.test(s) || /^(วันนี้)?(ฉัน|ผม|หนู|เรา)?โทร(ไป)?(กี่|ได้กี่)/.test(s) || HUSTLE.test(s)
}
// (v1.0.3118) "ใครทำงานเยอะสุดสัปดาห์นี้" / "ใครขยันสุด" (เซลส์) = จำนวนโทรรายคน (งานขายที่บันทึกจริง)
const HUSTLE = /^(?:เซลส์)?ใคร(?:ขยัน|ทำงานเยอะ|ทำงานมาก|ทำงานหนัก|แอคทีฟ|active)(?:ที่)?สุด?(?:วันนี้|เมื่อวาน|สัปดาห์นี้|อาทิตย์นี้|เดือนนี้)?$/i

export function callStatsAnswer(s, label = 'วันนี้') {
  if (!s?.total) return label === 'วันนี้'
    ? '📞 วันนี้ยังไม่มีบันทึกผลโทรของคุณ\nเปิด "งานวันนี้" แล้วกด 📞 โทรไล่ทีละคน — โทร วางสาย เลือกผล แอปนับให้เอง'
    : `📞 ${label}ยังไม่มีบันทึกผลโทรของคุณ`
  const rate = Math.round(s.talked / s.total * 100)
  return [callStatsLine(s).replace('วันนี้', label), `ติดต่อได้ ${rate}%`, s.noAnswer && label === 'วันนี้' ? `📵 ไม่รับสาย ${s.noAnswer} คน — แอปตั้งนัดโทรใหม่ให้แล้ว (ถ้าเลือกไว้)` : ''].filter(Boolean).join('\n')
}

// (v1.0.2217) ช่วงเวลาที่ถาม: เมื่อวาน / สัปดาห์นี้ / 7 วัน / เดือนนี้ / (ไม่บอก = วันนี้) · วันที่ 'YYYY-MM-DD' เวลาไทย
export function callStatsPeriod(q, today) {
  const s = String(q || '').replace(/\s+/g, '')
  const d = (n) => { const t = new Date(today + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }
  if (/เมื่อวาน/.test(s)) return { from: d(-1), to: d(-1), label: 'เมื่อวาน' }
  if (/สัปดาห์นี้|อาทิตย์นี้|วีคนี้/.test(s)) { const wd = (new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7; return { from: d(-wd), to: today, label: 'สัปดาห์นี้' } }
  if (/7วัน|เจ็ดวัน/.test(s)) return { from: d(-6), to: today, label: '7 วันนี้' }
  if (/เดือนนี้/.test(s)) return { from: today.slice(0, 8) + '01', to: today, label: 'เดือนนี้' }
  return { from: today, to: today, label: 'วันนี้' }
}
export const isTeamCallQuestion = q => /ทีม|ทุกคน|แต่ละคน|รายคน|ใครโทร/.test(String(q || '')) || HUSTLE.test(String(q || '').replace(/\s+/g, ''))

// ทีม: logs → บรรทัดต่อคน เรียงโทรมากสุดก่อน
export function teamCallLines(logs) {
  const by = new Map()
  for (const l of logs || []) { if (!l || l.deleted || l.type !== 'call') continue; const k = String(l.createdBy || '').trim() || 'ไม่ระบุ'; if (!by.has(k)) by.set(k, []); by.get(k).push(l) }
  return [...by].map(([n, ls]) => ({ n, s: callStats(ls) })).sort((a, b) => b.s.total - a.s.total)
    .map(({ n, s }) => `• ${/@/.test(n) ? n.split('@')[0] : n}: ${s.total} สาย · คุยได้ ${s.talked}${s.interested ? ` · สนใจ ${s.interested}` : ''}`)
}

// (v1.0.2208) "วันนี้ต้องโทรใคร" / "โทรใครก่อนดี" / "เริ่มโทร" → งานวันนี้ + ปุ่มเริ่มคิวโทร
export function isCallWhoQuestion(q) {
  const s = String(q || '').replace(/\s+/g, '')
  return /ต้องโทร(หา)?ใคร|โทร(หา)?ใคร(ก่อน|บ้าง|ดี)|^เริ่มโทร|^คิวโทร|^โทรไล่/.test(s)
}

// (v1.0.2219) เป้าโทรต่อวันของฉัน (เก็บในเครื่องนี้) → แถบความคืบหน้าในงานวันนี้
const GOAL_KEY = 'lamom_call_goal'
export const CALL_GOAL_OPTIONS = [10, 15, 20, 30, 40, 50]
export function getCallGoal() { try { const n = +globalThis.localStorage?.getItem(GOAL_KEY); return CALL_GOAL_OPTIONS.includes(n) ? n : 0 } catch { return 0 } }
export function setCallGoal(n) { try { if (CALL_GOAL_OPTIONS.includes(+n)) globalThis.localStorage?.setItem(GOAL_KEY, String(+n)); else globalThis.localStorage?.removeItem(GOAL_KEY) } catch { /* ไม่ได้ก็แค่ไม่จำ */ } }
export function callGoalProgress(total, goal) {
  if (!goal) return null
  const pct = Math.min(100, Math.round((total || 0) / goal * 100))
  return { pct, done: (total || 0) >= goal, text: (total || 0) >= goal ? `🎉 ถึงเป้า ${goal} สายแล้ว` : `🎯 ${total || 0}/${goal} สาย · อีก ${goal - (total || 0)}` }
}
