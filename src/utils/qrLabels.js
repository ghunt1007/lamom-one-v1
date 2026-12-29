// (v1.0.3311) ป้าย QR ติดรถ: ราคาบนป้ายต้องตรงกับราคาในสต็อก ราคาเปลี่ยนหลังพิมพ์ = ต้องพิมพ์ใหม่
const GONE = ['sold', 'ขายแล้ว', 'ส่งมอบแล้ว']
export const labelState = v => !v.printed ? 'new' : v.labelPrice == null ? 'done' : Number(v.labelPrice) !== Number(v.price || 0) ? 'changed' : 'done'
const RANK = { changed: 0, new: 1, done: 2 }
/** รถที่ยังขายได้เท่านั้น เรียงคันที่ต้องพิมพ์ก่อน */
export const labelRows = (vehicles = []) => vehicles.filter(v => !v.deleted && !GONE.includes(v.status)).map(v => ({ ...v, _st: labelState(v) })).sort((a, b) => RANK[a._st] - RANK[b._st])
