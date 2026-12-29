/** เปลี่ยนชื่อช่องตามที่จับคู่ไว้ · ช่องปลายทางที่มีค่าอยู่แล้วไม่ถูกทับ */
export function renameFields(rec = {}, pairs = []) {
  const out = { ...rec }
  for (const { v8Field: a, v1Field: b } of pairs || []) {
    if (!a || !b || a === b || !(a in rec)) continue
    if (rec[b] === undefined || rec[b] === null || rec[b] === '') out[b] = rec[a]
    if (!(pairs || []).some(p => p.v1Field === a && p.v8Field in rec)) delete out[a]
  }
  return out
}
