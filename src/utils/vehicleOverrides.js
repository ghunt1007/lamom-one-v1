// (v1.0.3339) การแก้รุ่นรถ (vehicle_catalog_overrides) → { รหัสรุ่น: ค่าที่แก้ }
// เดิมรหัสเอกสารทับรหัสรุ่น แก้ราคาครั้งที่สองจึงไปผูกกับรหัสผิดและไม่มีผล — ตามรหัสที่ผูกผิดกลับมาหารุ่นจริง แก้ล่าสุดชนะ
const at = o => { const t = o.updatedAt || o.createdAt; return t?.toMillis ? t.toMillis() : t?.seconds ? t.seconds * 1000 : Date.parse(t) || 0 }
export function overrideMap(docs = []) {
  const live = docs.filter(o => o && !o.deleted && o.vehicleId), byDoc = new Map(live.map(o => [o.id, o]))
  const base = o => { const seen = new Set(); let v = o.vehicleId; while (byDoc.has(v) && !seen.has(v)) { seen.add(v); v = byDoc.get(v).vehicleId } return v }
  const out = {}
  for (const o of live.slice().sort((a, b) => at(a) - at(b))) { // o.id = เอกสารล่าสุดของรุ่นนั้น ใช้ตอนแก้ครั้งต่อไป
    const k = base(o)
    out[k] = { ...out[k], ...o, vehicleId: k, _docs: [...(out[k]?._docs || []), o.id] }
  }
  return out
}
/** รุ่นรถ + ค่าที่แก้ โดยรหัสรุ่นไม่เปลี่ยน */
export const withOverride = (v, o) => { if (!o) return v; const { _docs, ...rest } = o; return { ...v, ...rest, id: v.id, _aka: _docs } }
