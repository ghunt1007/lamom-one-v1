// (v1.0.3332) พนักงานลาออก: อะไรยังค้างอยู่กับคนนี้บ้าง ดึงจากข้อมูลจริงแทนการจำเอง · ฟังก์ชันล้วน
const n = v => Number(v) || 0
const norm = s => String(s || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase()

/** ชื่อเต็มตรง หรือชื่อเล่น/ชื่อหน้าตรง (ชื่อหน้าใช้เมื่อไม่มีพนักงานคนอื่นชื่อเดียวกัน) */
export function sameStaff(v, { name = '', nickname = '', others = [] } = {}) {
  const a = norm(v), full = norm(name), first = full.split(' ')[0], nick = norm(nickname)
  if (!a || !full) return false
  if (a === full) return true
  const taken = x => others.some(o => { const f = norm(o.name); return f !== full && (f === x || f.split(' ')[0] === x || norm(o.nickname) === x) })
  return (a === first || (!!nick && a === nick)) && !taken(a)
}

/** → [{ icon, text, path }] ว่าง = ไม่มีอะไรค้าง · customers = จำนวนลูกค้าในมือ (null = อ่านไม่ได้) */
export function exitClear(who, { keys = [], loans = [], claims = [], petty = [], assets = [], customers = null } = {}) {
  const is = v => sameStaff(v, who), live = l => (l || []).filter(r => r && !r.deleted), out = [], baht = v => Math.round(v).toLocaleString('en-US')
  if (customers > 0) out.push({ icon: '👥', text: `ลูกค้าในมือ ${customers} คน ยังไม่โอน`, path: '' })
  const k = live(keys).filter(r => ['checked_out', 'missing'].includes(r.status) && is(r.holder))
  if (k.length) out.push({ icon: '🔑', text: `กุญแจรถยังไม่คืน ${k.length} ดอก: ${k.slice(0, 4).map(r => r.vehicle || r.slot).join(', ')}`, path: '/dms/keys' })
  const as = live(assets).filter(r => !r.disposeDate && is(r.holder))
  if (as.length) out.push({ icon: '💻', text: `ทรัพย์สินร้านยังไม่คืน ${as.length} ชิ้น: ${as.slice(0, 4).map(r => r.name).join(', ')}`, path: '/finance/assets' })
  const owe = live(loans).filter(r => r.status === 'approved' && is(r.staff)).reduce((a, r) => { const t = Math.max(1, n(r.installments)); return a + n(r.amount) * Math.max(0, t - n(r.paidInstallments)) / t }, 0)
  if (owe >= 1) out.push({ icon: '💸', text: `เงินกู้พนักงานคงเหลือ ${baht(owe)} บาท`, path: '/hr/loans' })
  const c = live(claims).filter(r => ['pending', 'approved'].includes(r.status) && is(r.staffName))
  if (c.length) out.push({ icon: '🧾', text: `ใบเบิกที่ยังไม่จ่าย ${c.length} ใบ รวม ${baht(c.reduce((a, r) => a + n(r.amount), 0))} บาท`, path: '/hr/expense' })
  const p = live(petty).filter(r => r.type === 'out' && r.status === 'pending' && is(r.by))
  if (p.length) out.push({ icon: '🪙', text: `เงินสดย่อยรออนุมัติ ${p.length} รายการ`, path: '/finance/petty-cash' })
  return out
}
