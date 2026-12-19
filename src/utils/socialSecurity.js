// (v1.0.2447) เงินสมทบประกันสังคมฝั่งลูกจ้าง (ม.33) 5% ของค่าจ้าง — คิดบนค่าจ้างขั้นต่ำ 1,650 ถึงเพดานตามปี
// เพดานค่าจ้างใหม่ (กฎกระทรวง ประกาศ ธ.ค. 2568): ปี 2569–2571 = 17,500 (สูงสุด 875/เดือน) · 2572–2574 = 20,000 (1,000) · 2575+ = 23,000 (1,150)
// ก่อนปี 2569 = 15,000 (750) · ถ้ากฎหมายเปลี่ยนอีก แก้ตาราง SSO_CEILINGS ที่เดียว
export const SSO_RATE = 0.05
export const SSO_FLOOR = 1650
export const SSO_CEILINGS = [[2032, 23000], [2029, 20000], [2026, 17500], [0, 15000]] // [ปี ค.ศ. ที่เริ่มใช้, เพดาน]
export function ssoCeiling(year) {
  const y = Number(year) > 2400 ? Number(year) - 543 : Number(year) || new Date().getFullYear()
  return SSO_CEILINGS.find(([from]) => y >= from)[1]
}
export function ssoEmployee(base, year) {
  const b = Number(base) || 0
  if (b <= 0) return 0
  return Math.round(Math.min(Math.max(b, SSO_FLOOR), ssoCeiling(year)) * SSO_RATE)
}
export const ssoMax = year => Math.round(ssoCeiling(year) * SSO_RATE)
