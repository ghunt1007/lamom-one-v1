/**
 * (v1.0.3261) มูลค่าลูกค้าตลอดอายุ จากข้อมูลจริงเท่านั้น: ค่ารถที่ซื้อ + งานศูนย์บริการ (ค่าแรง+อะไหล่) สูตรเดียวกับหน้าตัวชี้วัดการขาย
 * sold = getSoldData() · jobs = job_cards (null = อ่านไม่ได้) · refs = referrals (null = อ่านไม่ได้)
 */
const num = v => Number(v) || 0
const tel = p => { const t = String(p || '').replace(/\D/g, ''); return t.length >= 9 ? t.slice(-9) : '' }

export function buyerValues(sold = [], jobs = null, refs = null) {
  const by = new Map(), byId = new Map(), byTel = new Map()
  for (const s of sold) {
    const name = s.customerName || s.custName || ''
    if (!name) continue
    if (!by.has(name)) by.set(name, { name, cars: 0, carValue: 0, service: jobs ? 0 : null, jobs: jobs ? 0 : null, referrals: refs ? 0 : null, first: '', last: '', lastModel: '', customerId: '', phone: '', alias: new Set([name]) })
    const c = by.get(name), d = s.soldDate || s.date || ''
    c.cars++
    c.carValue += num(s.salePrice)
    if (s.custNameRaw) c.alias.add(s.custNameRaw)
    if (d && (!c.first || d < c.first)) c.first = d
    if (d >= c.last) { c.last = d; c.lastModel = s.model || c.lastModel }
    if (s.customerId) { byId.set(s.customerId, c); c.customerId = s.customerId }
    const t = tel(s.phone || s.custPhone)
    if (t && !c.phone) c.phone = s.phone || s.custPhone
    if (t && !byTel.has(t)) byTel.set(t, c)
  }
  for (const j of jobs || []) {
    if (!j || j.deleted) continue
    const c = byId.get(j.customerId) || byTel.get(tel(j.phone))
    if (!c) continue
    c.jobs++
    c.service += num(j.labor) + (Array.isArray(j.parts) ? j.parts.reduce((a, p) => a + num(p.price) * (num(p.qty) || 1), 0) : 0)
  }
  for (const r of refs || []) {
    if (!r || r.deleted) continue
    const c = byTel.get(tel(r.referrerPhone)) || [...by.values()].find(x => x.alias.has(r.referrer))
    if (c) c.referrals++
  }
  return [...by.values()].map(({ alias, ...c }) => ({ ...c, clv: c.carValue + num(c.service) }))
}
