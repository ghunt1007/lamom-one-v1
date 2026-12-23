// (v1.0.2805) อ่านยอดเงินจากช่องกรอก: เก็บสตางค์ไว้ 2 ตำแหน่ง รับ "1,234.50" ได้ · อ่านไม่ออก = 0
// เดิมหลายหน้าใช้ parseInt ทำให้ 1,234.50 กลายเป็น 1,234 (หรือเหลือ 1 ถ้ามีลูกน้ำ)
export function toMoney(value) {
  const n = parseFloat(String(value ?? '').replace(/[,\s฿]/g, ''))
  return Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : 0
}
