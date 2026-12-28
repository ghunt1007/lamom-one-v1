// (v1.0.3269) สมาชิกลูกค้า — กติกาเดียวที่ร้านตั้งเอง ใช้ทุกหน้า · ฟังก์ชันล้วน
// เดิมมี 3 หน้าคนละเกณฑ์ (1 แต้มต่อ 1,000 / 100 บาท / ดูยอดซื้อ) ลูกค้าคนเดียวกันได้คนละระดับ และโชว์ส่วนลดที่ร้านไม่เคยตั้ง
const num = v => Number(v) || 0
export const TIER_ICONS = ['🥉', '🥈', '🥇', '💎', '👑']

/** service_settings/club → { bahtPer, tiers เรียงจากต่ำไปสูง, rewards, ready } */
export function normClub(d) {
  const tiers = (d?.tiers || []).filter(t => String(t?.name || '').trim() && num(t.min) >= 0 && t.min !== '' && t.min != null)
    .map(t => ({ name: String(t.name).trim(), min: num(t.min), benefit: String(t.benefit || '').trim() })).sort((a, b) => a.min - b.min)
    .map((t, i, l) => ({ ...t, icon: TIER_ICONS[Math.max(0, i + Math.min(0, 4 - l.length) + (l.length < 4 ? 1 : 0))] || '👑' }))
  const rewards = (d?.rewards || []).filter(r => String(r?.name || '').trim() && num(r.points) > 0).map(r => ({ name: String(r.name).trim(), points: num(r.points) })).sort((a, b) => a.points - b.points)
  const bahtPer = num(d?.bahtPer) > 0 ? num(d.bahtPer) : null
  return { bahtPer, tiers, rewards, ready: !!bahtPer }
}

/** ระดับดูจากแต้มที่เคยได้ทั้งหมด (แลกของแล้วระดับไม่ตก) */
export function tierOf(earned, tiers = []) {
  let i = -1
  tiers.forEach((t, k) => { if (earned >= t.min) i = k })
  return { tier: tiers[i] || null, next: tiers[i + 1] || null }
}

/**
 * values = buyerValues(...) · ledger = loyalty_ledger (points) + loyalty_tier_ledger (pts) · care = vip_care_log
 * → [{ ...ลูกค้า, spend, earned, balance, tier, next, history, lastContact, manual }]
 */
export function clubMembers(values = [], ledger = [], care = [], club = normClub(null)) {
  const by = new Map(values.map(v => [v.name, { ...v, spend: num(v.clv), history: [], lastContact: '', manual: false }]))
  for (const e of care) {
    if (e?.type === 'manual_add' && e.custName && !by.has(e.custName)) by.set(e.custName, { name: e.custName, cars: 0, carValue: 0, service: null, spend: num(e.totalSpend), first: '', last: '', phone: '', customerId: '', history: [], lastContact: '', manual: true })
  }
  for (const e of care) {
    const m = by.get(e?.custName)
    if (!m || !['contact', 'perk'].includes(e.type)) continue
    if (String(e.date || '') > m.lastContact) m.lastContact = String(e.date || '').slice(0, 10)
    if (e.type === 'perk') m.history.push({ date: String(e.date || ''), points: 0, desc: '🎁 ' + (e.desc || 'มอบสิทธิพิเศษ') })
  }
  const adj = new Map()
  for (const e of ledger) {
    const m = by.get(e?.custName), p = num(e?.points ?? e?.pts)
    if (!m || !p) continue
    const a = adj.get(m.name) || { up: 0, down: 0 }
    if (p > 0) a.up += p; else a.down += p
    adj.set(m.name, a)
    m.history.push({ date: String(e.date || ''), points: p, desc: e.desc || '' })
  }
  return [...by.values()].map(m => {
    const a = adj.get(m.name) || { up: 0, down: 0 }
    const earned = (club.bahtPer ? Math.floor(m.spend / club.bahtPer) : 0) + a.up
    return { ...m, earned, balance: earned + a.down, ...tierOf(earned, club.ready ? club.tiers : []), history: m.history.sort((x, y) => y.date.localeCompare(x.date)) }
  }).sort((x, y) => y.spend - x.spend || y.earned - x.earned || x.name.localeCompare(y.name, 'th'))
}
