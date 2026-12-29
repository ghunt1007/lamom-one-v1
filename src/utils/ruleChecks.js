// (v1.0.3317) รายการตรวจตามกฎ: กดผลแล้วเลื่อนรอบถัดไปเอง · แบ่งกลุ่มตามสิ่งที่ต้องทำ
export const EVERY = { 1: 'ทุกเดือน', 3: 'ทุก 3 เดือน', 6: 'ทุก 6 เดือน', 12: 'ทุกปี' }
export function addMonths(ymd, n) {
  const [y, m, d] = String(ymd).split('-').map(Number), last = new Date(Date.UTC(y, m - 1 + n + 1, 0))
  return new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), Math.min(d, last.getUTCDate()))).toISOString().slice(0, 10)
}
/** ผ่าน → นัดรอบถัดไปตามรอบที่ตั้ง (ไม่ได้ตั้งรอบ = ไม่มีนัดถัดไป) · ไม่ผ่าน → ยังอยู่ในกลุ่มต้องแก้ */
export const checkPatch = (c, status, today) => ({ status, lastCheck: today, ...(status === 'pass' ? { nextCheck: Number(c.every) > 0 ? addMonths(today, Number(c.every)) : '' } : {}) })
export function checkGroups(items, today) {
  const fix = items.filter(c => ['fail', 'partial'].includes(c.status)), rest = items.filter(c => !fix.includes(c)), by = (a, b) => String(a.nextCheck || '9').localeCompare(String(b.nextCheck || '9'))
  const due = rest.filter(c => c.nextCheck ? c.nextCheck <= today : c.status !== 'pass')
  return { fix: fix.sort(by), due: due.sort(by), ok: rest.filter(c => !due.includes(c)).sort(by) }
}
