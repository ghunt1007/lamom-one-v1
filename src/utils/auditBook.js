// (v1.0.3307) การตรวจภายใน: ตรวจทีละข้อ → คะแนนและข้อที่ต้องแก้ · ไฟล์ล้วน
export const AUDIT_TYPES = { internal: '🏢 ตรวจภายใน', external: '🔍 คนนอกมาตรวจ', safety: '🦺 ความปลอดภัย', pdpa: '🔐 ข้อมูลส่วนบุคคล', iso: '📐 มาตรฐาน' }
export const LEVELS = { major: ['🔴 ร้ายแรง', 'danger'], minor: ['🟡 เล็กน้อย', 'warning'], observation: ['🔵 ข้อสังเกต', 'primary'] }
export const TEMPLATES = {
  pdpa: ['ข้อมูลส่วนบุคคล', 'pdpa', ['นโยบายความเป็นส่วนตัวเป็นฉบับล่าสุด', 'พนักงานทุกคนอบรมเรื่องข้อมูลส่วนบุคคลแล้ว', 'เก็บความยินยอมของลูกค้าก่อนส่งข่าวสาร', 'มีบันทึกว่าใครเปิดดูข้อมูลลูกค้า', 'กำหนดแล้วว่าเก็บข้อมูลแต่ละอย่างนานเท่าไหร่', 'มีคนรับเรื่องเมื่อลูกค้าขอดูหรือขอลบข้อมูล']],
  service: ['งานบริการ', 'internal', ['เครื่องมือวัดสอบเทียบแล้วและยังไม่หมดอายุ', 'ช่างที่ทำรถไฟฟ้ามีใบรับรอง', 'อุปกรณ์กันไฟแรงสูงพร้อมใช้', 'พื้นที่ซ่อมสะอาดและปลอดภัย', 'โทรถามลูกค้าหลังรับรถทุกคัน']],
  safety: ['ความปลอดภัย', 'safety', ['ถังดับเพลิงครบและยังไม่หมดอายุ', 'ป้ายทางออกฉุกเฉินติดครบ', 'กล่องปฐมพยาบาลพร้อมใช้', 'ป้ายเตือนไฟแรงสูงติดครบ', 'พนักงานรู้จุดรวมพล']],
}
/** คะแนน = ผ่าน / (ผ่าน + ไม่ผ่าน) · ข้อที่ไม่เกี่ยวไม่นับ · ยังไม่ตรวจ = null */
export const auditScore = (items = []) => { const ok = items.filter(i => i.r === 'ok').length, no = items.filter(i => i.r === 'no').length; return ok + no ? Math.round(ok / (ok + no) * 100) : null }
export function auditRows(docs = [], today = '') {
  const rows = docs.filter(a => a && !a.deleted).map(a => {
    const items = a.items || [], findings = a.findings || [], done = a.status === 'completed', end = a.endDate || a.startDate || ''
    const state = done ? 'done' : end && end < today ? 'late' : items.some(i => i.r) || a.status === 'ongoing' ? 'doing' : 'plan'
    return { ...a, items, findings, state, open: findings.filter(f => f.status !== 'closed').length, answered: items.filter(i => i.r).length }
  })
  const ORDER = { late: 0, doing: 1, plan: 2, done: 3 }
  rows.sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === 'done' ? String(b.endDate || '').localeCompare(String(a.endDate || '')) : String(a.endDate || '').localeCompare(String(b.endDate || ''))))
  const L = { major: 0, minor: 1, observation: 2 }, findings = rows.flatMap(a => a.findings.map(f => ({ ...f, auditId: a.id, auditTitle: a.title, dept: a.dept }))).sort((a, b) => (L[a.level] ?? 3) - (L[b.level] ?? 3))
  const scored = rows.filter(a => a.state === 'done' && a.score != null)
  return { rows, open: findings.filter(f => f.status !== 'closed'), closed: findings.filter(f => f.status === 'closed'), late: rows.filter(a => a.state === 'late').length, avg: scored.length ? Math.round(scored.reduce((s, a) => s + Number(a.score), 0) / scored.length) : null }
}
/** ปิดการตรวจ: ข้อที่ไม่ผ่านกลายเป็นข้อที่ต้องแก้ (ไม่ซ้ำกับที่มีอยู่) */
export function finishAudit(a, items, { today, by = '', id = i => `f${Date.now()}${i}` }) {
  const have = new Set((a.findings || []).map(f => f.item).filter(Boolean))
  const add = items.map((it, i) => ({ it, i })).filter(({ it }) => it.r === 'no' && !have.has(it.t)).map(({ it, i }) => ({ id: id(i), item: it.t, level: it.level || 'minor', desc: it.note ? `${it.t} · ${it.note}` : it.t, status: 'open', date: today }))
  return { items, findings: [...(a.findings || []), ...add], score: auditScore(items), status: 'completed', finishedAt: today, ...(by && !a.auditor ? { auditor: by } : {}) }
}
