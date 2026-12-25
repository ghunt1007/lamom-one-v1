// (v1.0.3090) หนังสือเตือนมีผลไม่เกิน 1 ปีนับแต่วันที่ทำผิด (พ.ร.บ.คุ้มครองแรงงาน ม.119(4)) — เลยแล้วใช้เลิกจ้างโดยไม่จ่ายค่าชดเชยไม่ได้
const WRITTEN = new Set(['written', 'written2', 'final'])
export function warningUntil(r) {
  const d = String(r?.date || '').slice(0, 10)
  if (!WRITTEN.has(r?.level) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return ''
  const x = new Date(d + 'T00:00:00Z'); x.setUTCFullYear(x.getUTCFullYear() + 1); x.setUTCDate(x.getUTCDate() - 1)
  return x.toISOString().slice(0, 10)
}
