// (v1.0.2997) รายชื่อฝ่ายที่ใช้ร่วมกัน — หน้าพนักงาน · ปฏิทินวันหยุด (เลือกฝ่ายที่หยุด) · วันลา
export const DEPARTMENTS = ['ฝ่ายขาย', 'ฝ่ายบริการ', 'ฝ่ายการเงิน', 'ฝ่าย HR', 'ฝ่าย IT', 'ผู้บริหาร', 'อื่นๆ']

// ฝ่ายมาตรฐาน + ฝ่ายที่มีอยู่จริงในรายชื่อพนักงาน (กันฝ่ายที่ตั้งเองหายจากตัวเลือก)
export function departmentOptions(staff = []) {
  const extra = (staff || []).map(s => String(s?.dept || '').trim()).filter(d => d && !DEPARTMENTS.includes(d))
  return [...DEPARTMENTS, ...[...new Set(extra)].sort((a, b) => a.localeCompare(b, 'th'))]
}
