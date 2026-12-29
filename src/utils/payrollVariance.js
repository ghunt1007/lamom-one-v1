// (v1.0.3046) ตรวจก่อนจ่าย: ใครยอดสุทธิต่างจากเดือนก่อนมาก (เกิน pct และเกิน min บาท) พร้อมบอกว่าต่างเพราะอะไร
// rows = แถวเงินเดือนเดือนนี้ (ยังไม่จ่าย) · prev = payroll_records เดือนก่อน · netOf = สูตรเงินสุทธิของหน้าเงินเดือน
export const VAR_PARTS = [
  ['base', 'เงินเดือน', 1], ['ot', 'OT', 1], ['allowance', 'ค่าคอม/เบี้ยเลี้ยง/โบนัส', 1], ['reimburse', 'เบิกคืน', 1],
  ['deduction', 'ภาษี', -1], ['deductions', 'หักวันลา/อื่นๆ', -1], ['loan', 'หักเงินกู้', -1], ['ssf', 'ประกันสังคม', -1], ['ewf', 'กองทุนสงเคราะห์', -1],
]
const n = v => Number(v) || 0

export function payrollVariance(rows = [], prev = [], netOf, { pct = 0.2, min = 1000 } = {}) {
  const last = {}
  for (const r of prev || []) if (r && !r.deleted && r.staffId && r.status === 'paid') last[r.staffId] = r
  const out = []
  for (const s of rows || []) {
    if (!s || s.status === 'paid') continue
    const p = last[s.id]
    if (!p) continue
    const now = n(netOf(s)), before = n(netOf({ ...p, base: n(p.base), ot: n(p.ot), allowance: n(p.allowance), deduction: n(p.deduction), ssf: n(p.ssf) }))
    const diff = now - before
    if (Math.abs(diff) < min || (before > 0 && Math.abs(diff) / before < pct)) continue
    const why = VAR_PARTS.map(([k, label, sign]) => ({ label, d: (n(s[k]) - n(p[k])) * sign })).filter(x => Math.abs(x.d) >= 1)
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 3)
    out.push({ id: s.id, name: s.name, before, now, diff, pct: before > 0 ? diff / before : null, why })
  }
  return out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
}

export const varianceWhy = v => v.why.map(x => `${x.label} ${x.d > 0 ? '+' : '−'}${Math.abs(Math.round(x.d)).toLocaleString('en-US')}`).join(' · ') || 'ไม่มีรายการไหนเปลี่ยนชัด'

// (v1.0.3334) เลขบัญชีเปลี่ยนตั้งแต่จ่ายรอบก่อน หรือสองคนใช้บัญชีเดียวกัน = ต้องถามเจ้าตัวก่อนโอน (กลโกงเงินเดือนที่พบบ่อย)
// รอบที่จ่ายเก็บแค่ 4 ตัวท้ายไว้เทียบ ไม่เก็บเลขเต็มซ้ำอีกที่
const digits = v => String(v || '').replace(/\D/g, '')
export const bankTail = v => digits(v).slice(-4)
/** rows = แถวเดือนนี้ · prev = payroll_records เดือนก่อน · pii = { staffId: { bankAccount } } → [{ id, name, why }] */
export function bankFlags(rows = [], prev = [], pii = {}) {
  const last = {}, by = {}, out = []
  for (const r of prev || []) if (r && !r.deleted && r.status === 'paid' && r.bankTail) last[r.staffId] = r.bankTail
  for (const s of rows) { const k = digits(pii[s.id]?.bankAccount); if (k.length >= 8) (by[k] ||= []).push(s) }
  for (const s of rows) {
    if (s.status === 'paid') continue
    const full = digits(pii[s.id]?.bankAccount), now = full.slice(-4), twin = (by[full] || []).find(x => x.id !== s.id)
    if (twin) out.push({ id: s.id, name: s.name, why: `เลขบัญชีเดียวกับ ${twin.name}` })
    else if (now && last[s.id] && last[s.id] !== now) out.push({ id: s.id, name: s.name, why: `เลขบัญชีเปลี่ยนจากลงท้าย ${last[s.id]} เป็น ${now}` })
  }
  return out
}
