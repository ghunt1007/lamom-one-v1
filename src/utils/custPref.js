// (v1.0.2086) บรรทัดสิ่งที่ลูกค้าอยากได้ (สี/งบ/อาชีพ/รายได้) — ไฟล์ล้วน worker import ได้
export function custPrefLine(c = {}) {
  return [c.interestedColor && `🎨 สี${String(c.interestedColor).replace(/^สี/, '')}`, Number(c.budget) > 0 && `💰 งบ ${Number(c.budget).toLocaleString('en-US')}`, c.occupation && `💼 ${c.occupation}`, Number(c.monthlyIncome) > 0 && `รายได้ ${Number(c.monthlyIncome).toLocaleString('en-US')}/เดือน`].filter(Boolean).join(' · ')
}
