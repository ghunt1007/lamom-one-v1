// (v1.0.3270) CO₂ ที่ลดได้ต่อปีจากรถไฟฟ้า 100% ที่ขาย — ประมาณการจากสมมติฐานที่เห็นและแก้ได้บนหน้า
// ค่าไฟฟ้าในระบบ 0.4750 กก.CO₂e/หน่วย: อบก. ใช้ตั้งแต่ 1 ม.ค. 2026 · เบนซินเผาไหม้ราว 2.31 กก.CO₂/ลิตร
export const CARBON_BASE = { km: 15000, litre: 7, kwh: 15, grid: 0.475, petrol: 2.31 }
export function carbonPerCar(a = CARBON_BASE) {
  const n = k => Math.max(0, Number(a[k]) || 0)
  const ice = n('km') / 100 * n('litre') * n('petrol') / 1000, ev = n('km') / 100 * n('kwh') * n('grid') / 1000
  return { ice, ev, saved: ice - ev }
}
/** เลขใบรับรองรูปแบบนี้ระบบรุ่นก่อนสร้างให้เอง ไม่ใช่เลขจริง */
export const madeUpCert = c => /^(GS|VCS|TGO)-2026-\d{3}$/.test(String(c || ''))
