// (v1.0.3309) รูปรถจากสต็อกจริง (เดิมหน้ารูปรถว่างตลอด เพราะไม่มีที่เพิ่มรถ) · ไฟล์ล้วน
export const ANGLES = ['หน้าตรง', 'หน้าเฉียงซ้าย', 'หน้าเฉียงขวา', 'ข้างซ้าย', 'ข้างขวา', 'หลังตรง', 'ภายใน-คอนโซล', 'ภายใน-เบาะหน้า', 'ภายใน-เบาะหลัง', 'ห้องเก็บของ', 'ล้อ/แม็กซ์', 'จอ/ระบบ Infotainment']
export const CHANNELS = { fb: 'เฟซบุ๊ก', line: 'ไลน์', web: 'เว็บ' }
const vin = v => String(v || '').trim().toUpperCase()
export function photoRows(vehicles = [], docs = []) {
  const left = new Set(docs), take = v => { const d = docs.find(x => left.has(x) && (x.vehicleId ? x.vehicleId === v.id : vin(x.vin) && vin(x.vin) === vin(v.vin))); if (d) left.delete(d); return d }
  const row = (d, v) => { const urls = d?.photoUrls || {}, n = ANGLES.filter(a => urls[a]).length; return { id: d?.id || '', vehicleId: v?.id || d?.vehicleId || '', name: [[v?.brand, v?.model || d?.model].filter(Boolean).join(' '), v?.color].filter(Boolean).join(' · ') || 'ไม่ระบุรุ่น', vin: v?.vin || d?.vin || '', urls, keys: d?.photoKeys || {}, posted: d?.posted || {}, lastShoot: d?.lastShoot || '', n, next: ANGLES.find(a => !urls[a]) || '', cover: urls[ANGLES.find(a => urls[a])] || '', inStock: !!v, status: v?.status || '' } }
  const cars = vehicles.map(v => row(take(v), v))
  return [...cars.sort((a, b) => (a.n === 0 ? 1 : 0) - (b.n === 0 ? 1 : 0) || a.n - b.n || a.name.localeCompare(b.name, 'th')), ...[...left].map(d => row(d)).filter(r => r.n)]
}
