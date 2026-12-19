// (v1.0.2429) รถปีเก่าในสต็อก — ขึ้นปีใหม่แล้วรถพร้อมขายที่ "ปีรถ" น้อยกว่าปีปัจจุบันขายยากขึ้น (ลูกค้าต่อราคา/จดทะเบียนปีเก่า)
// ปีรถเก็บเป็น ค.ศ. (ค่าเริ่มต้นฟอร์ม) — ถ้าใส่ พ.ศ. มา (>2400) แปลงให้ · ไม่มีปีรถ = ไม่นับ
export function carYearCE(v) {
  const n = Number(v?.year)
  if (!Number.isFinite(n) || n < 1950) return null
  return n > 2400 ? n - 543 : n
}
export function isOldYearStock(v, today) {
  if (v?.status !== 'available') return false
  const y = carYearCE(v)
  return y != null && y < Number(String(today).slice(0, 4))
}
