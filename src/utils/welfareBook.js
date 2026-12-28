// (v1.0.3311) สวัสดิการ: คิดทั้งปีจากรอบที่จ่ายจริง (เดิมรายเดือนก็นับแค่เดือนเดียว และจำนวนพนักงานเป็นเลขที่พิมพ์ไว้ในโปรแกรม) · ไฟล์ล้วน
export const PER_YEAR = { 'รายเดือน': 12, 'รายไตรมาส': 4, 'รายปี': 1, 'ครั้งเดียว': 0 }
export const peopleOf = w => Array.isArray(w?.members) ? w.members.length : Number(w?.enrolled) || 0
export const yearCost = w => w?.active === false ? 0 : (Number(w?.cost) || 0) * peopleOf(w) * (PER_YEAR[w?.period] ?? 1)
export function welfareTotals(items, staffCount) {
  const live = items.filter(w => w.active !== false), cost = live.reduce((s, w) => s + yearCost(w), 0)
  return { live: live.length, cost, perHead: staffCount ? Math.round(cost / staffCount) : null }
}
