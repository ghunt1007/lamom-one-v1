// (v1.0.3289) ส่วนลดตามพฤติกรรมการขับขี่ของรถส่วนบุคคล เกณฑ์ คปภ. ที่ใช้กับรถไฟฟ้าก่อน และรถน้ำมันทุกคันตั้งแต่ 1 ม.ค. 2569
// เริ่มระดับ 1 ไม่มีส่วนลด · ครบ 12 เดือนไม่มีเคลมฝ่ายผิด ขึ้นทีละระดับ สูงสุด 40% · เคลมที่ผู้ขับประมาท กลับไประดับ 1
// (ตารางเดิม 20/30/40/50% ใช้กับกรมธรรม์ก่อนเกณฑ์นี้) ตรวจแหล่งข้อมูล 29/12/2569: คปภ. Chubb MSIG Sanook
export const LEVELS = [1, 2, 3, 4, 5].map(level => ({ level, pct: (level - 1) * 10 }))
export const pctOf = level => LEVELS.find(l => l.level === Number(level))?.pct ?? null
export const nextLevel = p => p.atFault ? 1 : Math.min(5, Number(p.driveLevel) + 1)
/** เบี้ยปีหน้าโดยประมาณ จากเบี้ยที่จ่ายปีนี้และระดับตอนนี้ (ยังไม่รวมการปรับเบี้ยตามอายุรถและทุน) · ไม่รู้ระดับ = null */
export function nextPremium(p) {
  const now = pctOf(p.driveLevel), prem = Number(p.premium) || 0
  if (now == null || !prem) return null
  return Math.round(prem / (1 - now / 100) * (1 - pctOf(nextLevel(p)) / 100))
}
/** รายการจากหน้าเดิม (ncb_policies): เก็บเป็นจำนวนปีที่ไม่เคลมและเบี้ยก่อนลด */
export const fromOld = p => {
  const level = p.driveLevel || Math.min(5, (Number(p.ncbYears) || 0) + 1)
  return { ...p, _col: 'ncb_policies', customerName: p.customer || '', plate: p.plate || '', vehicleModel: p.model === 'ไม่ระบุ' ? '' : p.model || '', expiryDate: p.renewDate || '', driveLevel: level, atFault: p.atFault ?? !!p.claimed, premium: Math.round((Number(p.basePremium) || 0) * (1 - pctOf(level) / 100)) }
}
