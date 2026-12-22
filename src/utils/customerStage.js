// (v1.0.2834) หน้า Lifecycle รุ่นก่อน (ถึง v1.0.2832) เขียนขั้นของตัวเองทับ stage การขาย
// ลูกค้าพวกนี้หายจาก Pipeline งานวันนี้ และรายงาน LINE → ตอนอ่านแปลงกลับเป็นขั้นขายจริงให้
const LIFECYCLE = ['prospect', 'first_buyer', 'repeat', 'champion', 'at_risk', 'churned']
export function healStage(c) {
  if (!c || !LIFECYCLE.includes(c.stage)) return c
  return { ...c, lifecycleStage: c.lifecycleStage || c.stage, stage: c.bookingId ? 'booking' : 'pp' }
}
