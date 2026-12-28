// (v1.0.3306) ตรวจนับรถจริงเทียบกับระบบ · ไฟล์ล้วน
import { carOf } from './carLabel.js'
import { vehicleArrived } from './stockAnalysis.js'
const AWAY = ['sold', 'ขายแล้ว', 'delivered', 'ส่งมอบแล้ว', 'transit', 'กำลังขนส่ง', 'ระหว่างขนส่ง']
export const LOST = 'ไม่พบ!'
/** รถที่ควรอยู่ที่ร้าน (ไม่รวมขายแล้วและที่ยังขนส่งมาไม่ถึง) */
export const countRows = (vehicles = []) => vehicles.filter(v => v && !v.deleted && !AWAY.includes(v.status) && (v.brand || v.model || v.vin)).map(v => {
  const loc = String(v.location || '').trim(), found = v.auditChecked ? v.auditFoundLoc || loc : ''
  return { id: v.id, vin: v.vin || '', model: [carOf(v), v.color].filter(Boolean).join(' '), systemLoc: loc === '-' ? '' : loc, checked: !!v.auditChecked, foundLoc: found, lost: found === LOST, place: !!found && found !== LOST && found !== loc, moved: !!found && found !== LOST && !!loc && loc !== '-' && found !== loc, arrived: vehicleArrived(v) }
}).sort((a, b) => a.checked - b.checked || a.systemLoc.localeCompare(b.systemLoc, 'th') || a.model.localeCompare(b.model, 'th') || a.vin.localeCompare(b.vin))
export const countSum = rows => ({ total: rows.length, checked: rows.filter(r => r.checked).length, moved: rows.filter(r => r.moved).length, lost: rows.filter(r => r.lost).length, left: rows.filter(r => !r.checked).length })
/** ผลที่เก็บเมื่อปิดรอบ · คันที่ยังไม่ได้นับแยกจากคันที่หาไม่เจอ */
export const countResult = (rows, { date, by = '' }) => { const s = countSum(rows); return { date, by, total: s.total, found: s.checked - s.lost, moved: s.moved, ...(s.left ? { partial: true, skipped: s.left } : {}), missing: rows.filter(r => r.lost).map(r => ({ vin: r.vin, model: r.model })), rows: rows.map(r => ({ vin: r.vin, model: r.model, systemLoc: r.systemLoc, foundLoc: r.checked ? r.foundLoc : '' })) } }
export const clearPatch = r => ({ auditChecked: false, auditFoundLoc: null, ...(r.place ? { location: r.foundLoc } : {}) })
