// (v1.0.2925) โปร/เรท/ราคาใหม่จากเอกสาร → คิวโทรลูกค้าที่ควรบอก (คนเดียวหลายเรื่อง = แถวเดียว รวมเหตุผล) · ฟังก์ชันล้วน
const dg = v => String(v || '').replace(/\D/g, '').slice(-9)
const b = v => Math.abs(Math.round(Number(v) || 0)).toLocaleString('en-US')

/** promo = ผล promoLeadsForDoc · rate = quotesHitByRate · price = quotesHitByPrice → [{ c, why }] ค่างวด/ราคาลดขึ้นก่อน */
export function docCallList(customers = [], { promo = [], rate = [], price = [] } = {}) {
  const live = (customers || []).filter(c => c && !c.deleted)
  const byId = new Map(live.map(c => [c.id, c])), rows = new Map()
  const find = h => byId.get(h.customerId) || (dg(h.phone).length === 9 ? live.find(c => dg(c.phone) === dg(h.phone)) : null)
  const add = (c, why) => { if (!c || dg(c.phone).length < 9) return; const r = rows.get(c.id); if (!r) rows.set(c.id, { c, why: [why] }); else if (!r.why.includes(why)) r.why.push(why) }
  for (const h of rate) add(find(h), `ดอกเบี้ยใหม่ ${h.newRate}% ค่างวดถูกลง ~${b(h.save)}/เดือน`)
  for (const h of price.filter(x => x.diff < 0)) add(find(h), `${h.name} ราคาลด ${b(h.diff)} บาท`)
  for (const h of price.filter(x => x.diff > 0)) add(find(h), `ใบเสนอราคาเก่าถูกกว่า ${b(h.diff)} บาท รีบปิดก่อนหมดอายุ`)
  for (const r of promo) add(byId.get(r.c?.id), r.reason === 'lost' ? `โปรใหม่ ${r.model} · เคยติด${r.lostWhy || 'ราคา'}` : `โปรใหม่ ${r.model}`)
  return [...rows.values()].map(r => ({ c: r.c, why: r.why.slice(0, 2).join(' · ') }))
}
