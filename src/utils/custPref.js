// (v1.0.2086) บรรทัดสิ่งที่ลูกค้าอยากได้ (สี/งบ/อาชีพ/รายได้) — ไฟล์ล้วน worker import ได้
export function custPrefLine(c = {}) {
  return [c.interestedColor && `🎨 สี${String(c.interestedColor).replace(/^สี/, '')}`, Number(c.budget) > 0 && `💰 งบ ${Number(c.budget).toLocaleString('en-US')}`, c.occupation && `💼 ${c.occupation}`, Number(c.monthlyIncome) > 0 && `รายได้ ${Number(c.monthlyIncome).toLocaleString('en-US')}/เดือน`].filter(Boolean).join(' · ')
}

// (v1.0.2092) รุ่นที่เข้างบลูกค้า (ราคาไม่เกินงบ ใกล้งบที่สุดก่อน · รุ่นเดียวกันเอาตัวที่แพงสุดที่ยังเข้างบ) → [{ label, price }]
export function modelsInBudget(catalog = [], budget = 0, max = 3) {
  const b = Number(budget) || 0
  if (b <= 0) return []
  const best = new Map()
  for (const v of catalog || []) {
    const price = Number(v && v.price) || 0
    if (!price || price > b) continue
    const key = `${v.brand || ''} ${v.model || ''}`.trim()
    if (!key) continue
    const cur = best.get(key)
    if (!cur || price > cur.price) best.set(key, { label: `${key}${v.variant ? ' ' + v.variant : ''}`, price })
  }
  return [...best.values()].sort((a, x) => x.price - a.price).slice(0, max)
}
