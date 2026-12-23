// (v1.0.2938) "ผลไฟแนนซ์วันนี้" · "วันนี้ใครผ่านไฟแนนซ์บ้าง" → รายชื่อผลที่ออกวันนั้น + ขั้นต่อไป · ฟังก์ชันล้วน
export function finDayAsk(q = '') {
  const s = String(q).replace(/\s+/g, '')
  if (s.length > 45 || !/ไฟแนนซ์|แบงก์|สินเชื่อ/.test(s)) return null
  const day = /เมื่อวาน/.test(s) ? 1 : /วันนี้/.test(s) ? 0 : /สัปดาห์นี้|อาทิตย์นี้/.test(s) ? 7 : -1
  if (day < 0 || /ยื่น|รอผล|ต้อง|ใครรอ|ค้าง|โทร|ตาม/.test(s)) return null
  return /ผล|ผ่าน|อนุมัติ|ออก/.test(s) ? { back: day } : null
}
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
const dmy = d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}` : ''
const shift = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const tel = v => String(v || '').replace(/\D/g, '').slice(-9)
const PASS = ['ผ่าน', 'รอเซ็นสัญญา', 'รอเซ็นต์', 'รอโยกหัว']
/** bookings/apps กรองสิทธิ์มาแล้ว · ใบยื่น + ใบจองของคนเดียวกันนับครั้งเดียว */
export function finDayAnswer({ back = 0 } = {}, { bookings = [], apps = [], waits = [] } = {}, today = '') {
  const from = back === 7 ? shift(today, -6) : shift(today, -back), to = back === 7 ? today : from
  const hit = d => { const x = ymd(d); return x && x >= from && x <= to }, seen = new Set(), rows = []
  const add = (name, phone, bank, ok, more) => { const k = tel(phone) || String(name || '').trim(); if (!k || seen.has(k)) return; seen.add(k); rows.push({ name: String(name || 'ลูกค้า').trim(), bank, ok, more }) }
  for (const a of apps) if (a && !a.deleted && ['approved', 'rejected'].includes(a.status) && hit(a.status === 'approved' ? a.approvedDate || a.resultAt : a.resultAt || a.rejectedDate)) add(a.custName, a.phone, a.bank, a.status === 'approved', a.vehicle)
  for (const b of bookings) if (b && !b.deleted && hit(b.approveDate) && (PASS.includes(b.finStatus) || b.finStatus === 'ไม่ผ่าน')) add(b.custName, b.phone, b.financeCo, b.finStatus !== 'ไม่ผ่าน', b.model)
  for (const w of waits) if (w && hit(w.day)) add(w.custName, w.phone, w.bank, w.ok, [w.vehicle, 'ยังไม่มีใบยื่น/ใบจองในแอป'].filter(Boolean).join(' · ')) // (v1.0.2942) โยนผลมาก่อนมีใบยื่น
  const span = back === 7 ? `7 วันนี้ (${dmy(from)}–${dmy(to)})` : back ? `เมื่อวาน (${dmy(from)})` : `วันนี้ (${dmy(from)})`
  if (!rows.length) return { n: 0, text: `🏦 ${span} ยังไม่มีผลไฟแนนซ์ออก\n📎 ได้ผลมาแล้วโยนรูปให้ AI ลงให้ได้เลย · ดูที่ค้าง: ใครรอผลไฟแนนซ์` }
  const ok = rows.filter(r => r.ok), no = rows.filter(r => !r.ok), line = r => `• ${r.name}${r.bank ? ` · ${r.bank}` : ''}${r.more ? ` · ${r.more}` : ''}`
  return { n: rows.length, text: [`🏦 ผลไฟแนนซ์${span}: ✅ ผ่าน ${ok.length} · ❌ ไม่ผ่าน ${no.length}`, ...(ok.length ? ['', '✅ ผ่าน — โทรนัดเซ็น/นัดรับรถ', ...ok.slice(0, 10).map(line)] : []), ...(no.length ? ['', '❌ ไม่ผ่าน — ลองแบงก์อื่นหรือหาคนค้ำ', ...no.slice(0, 10).map(line)] : []), ...(rows.length > 20 ? ['…ดูทั้งหมดที่หน้าใบยื่นไฟแนนซ์'] : [])].join('\n') }
}
