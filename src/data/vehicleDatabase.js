// ข้อมูลรถพื้นฐานอยู่ที่ vehicleList.js (ไฟล์ข้อมูลล้วน worker ใช้ได้) — ไฟล์นี้เพิ่มชั้นปรับแต่งจาก Firestore
import { VEHICLES, DEALER_BRANDS } from './vehicleList.js'
export { VEHICLES, BRANDS, FUEL_TYPES, BODY_TYPES } from './vehicleList.js'
// ═══════════════════════════════════════════════════════════════════════════
// แหล่งข้อมูลกลาง (Single Source of Truth) — ทุกโมดูลเรียกใช้ผ่าน getVehicles()
// ผูกกับ Firestore จริง (collections: vehicle_catalog_overrides / _additions / _deletions)
// → ข้อมูลที่เพิ่ม/แก้/ลบ sync ข้ามอุปกรณ์/พนักงานทุกคน สะท้อนทุกที่ในระบบ
// (Stock, ใบเสนอราคา, จองรถ, Test Drive ฯลฯ) — VEHICLES ด้านบนคือ catalog อ้างอิงพื้นฐาน
// ของตลาดไทย (แก้ไม่บ่อย จึงยังเป็น static reference) ส่วนการปรับแต่งของแต่ละดีลเลอร์
// (เพิ่มรุ่นเอง/แก้สเปค/ซ่อนรุ่น) เก็บเป็น layer แยกใน Firestore
//
// getVehicles()/getBrands()/getVehicleById()/searchVehicles() ยังคง "synchronous"
// เหมือนเดิมเพื่อไม่กระทบหน้าที่เรียกใช้อยู่แล้ว (QuotationBuilder, TestDrive,
// VehicleComparison, FinanceRateSheets, vehiclePicker.js) — อ่านจาก cache ในหน่วยความจำ
// ที่โหลดครั้งเดียวตอนแอปเริ่มทำงาน (ดู loadVehicleOverrides() เรียกจาก main.js)
// ═══════════════════════════════════════════════════════════════════════════
import { listDocs, createDoc, updateDocData, softDelete } from '../core/db.js'
import { todayBangkok } from '../utils/format.js'
import { overrideMap, withOverride } from '../utils/vehicleOverrides.js'
import { priceToday, clearDue } from '../utils/priceNext.js'

let _overridesCache = {}
let _additionsCache = []
let _deletionsCache = []
let _loaded = false

export function loadOverrides() { return _overridesCache }
export function loadAdditions() { return _additionsCache }
export function loadDeletions() { return _deletionsCache }

// เรียกครั้งเดียวตอน bootstrap (main.js) ก่อนหน้าไหนอ่านข้อมูลรถ — ต้อง await ให้เสร็จก่อน
export async function loadVehicleOverrides() {
  try {
    const [overrides, additions, deletions] = await Promise.all([
      listDocs('vehicle_catalog_overrides', [], 'createdAt', 'desc', 1000).catch(() => []),
      listDocs('vehicle_catalog_additions', [], 'createdAt', 'desc', 1000).catch(() => []),
      listDocs('vehicle_catalog_deletions', [], 'createdAt', 'desc', 1000).catch(() => []),
    ])
    _overridesCache = overrideMap(overrides)
    _additionsCache = additions
    _deletionsCache = deletions.map(d => d.vehicleId)
    _loaded = true
  } catch (e) { _loaded = true }
}
export function isVehicleDataLoaded() { return _loaded }

export async function saveOverride(id, fields, by) {
  const payload = Object.assign({}, clearDue(_overridesCache[id], fields, todayBangkok()), { vehicleId: id, _verifiedBy: by, _verifiedAt: todayBangkok() })
  const existing = _overridesCache[id]
  if (existing) await updateDocData('vehicle_catalog_overrides', existing.id, payload)
  else await createDoc('vehicle_catalog_overrides', payload)
  await loadVehicleOverrides()
}
export async function clearOverride(id) {
  const existing = _overridesCache[id]
  if (existing) for (const d of existing._docs || [existing.id]) await softDelete('vehicle_catalog_overrides', d)
  await loadVehicleOverrides()
}
export async function saveAddition(v) {
  await createDoc('vehicle_catalog_additions', v)
  await loadVehicleOverrides()
}
export async function deleteVehicle(id) {
  const addedDoc = _additionsCache.find(v => v.id === id)
  if (addedDoc) {
    await softDelete('vehicle_catalog_additions', addedDoc.id)
  } else if (!_deletionsCache.includes(id)) {
    await createDoc('vehicle_catalog_deletions', { vehicleId: id })
  }
  await clearOverride(id)
  await loadVehicleOverrides()
}
export async function restoreDeleted() {
  const existing = await listDocs('vehicle_catalog_deletions', [], 'createdAt', 'desc', 1000).catch(() => [])
  await Promise.all(existing.map(d => softDelete('vehicle_catalog_deletions', d.id)))
  await loadVehicleOverrides()
}
export async function resetUserData() {
  const [overrides, additions, deletions] = await Promise.all([
    listDocs('vehicle_catalog_overrides', [], 'createdAt', 'desc', 1000).catch(() => []),
    listDocs('vehicle_catalog_additions', [], 'createdAt', 'desc', 1000).catch(() => []),
    listDocs('vehicle_catalog_deletions', [], 'createdAt', 'desc', 1000).catch(() => []),
  ])
  await Promise.all([
    ...overrides.map(o => softDelete('vehicle_catalog_overrides', o.id)),
    ...additions.map(a => softDelete('vehicle_catalog_additions', a.id)),
    ...deletions.map(d => softDelete('vehicle_catalog_deletions', d.id)),
  ])
  await loadVehicleOverrides()
}
export function exportUserData() { return { additions: _additionsCache, deletions: _deletionsCache, overrides: _overridesCache, _exportedAt: new Date().toISOString() } }
export async function importUserData(d) {
  if (Array.isArray(d.additions)) for (const a of d.additions) await createDoc('vehicle_catalog_additions', a)
  if (Array.isArray(d.deletions)) for (const id of d.deletions) if (!_deletionsCache.includes(id)) await createDoc('vehicle_catalog_deletions', { vehicleId: id })
  if (d.overrides && typeof d.overrides === 'object') for (const [id, fields] of Object.entries(d.overrides)) await saveOverride(id, (({ _docs, id: _id, ...f }) => f)(fields), fields._verifiedBy || 'import')
  await loadVehicleOverrides()
}
function applyOverridesTo(list) { const t = todayBangkok(); return list.map(v => _overridesCache[v.id] ? priceToday(withOverride(v, _overridesCache[v.id]), t) : v) }

// รายการรถใช้งานจริง = (ฐาน + ที่เพิ่ม) − ที่ลบ + merge override
// (v1.0.918) ยี่ห้อที่โชว์รูมขายจริงขึ้นก่อนทุกรายการเลือกรถ (ใบจอง ลองขับ ใบเสนอราคา ต่อรองราคา ฯลฯ)
// เดิมเรียงตามฐานข้อมูล ตัวเลือกแรกเป็น Toyota ต้องเลื่อนหา DEEPAL ทุกครั้ง · ยี่ห้ออื่นยังอยู่ครบ เรียงตามเดิม
export { DEALER_BRANDS } from './vehicleList.js' // (v1.0.3218) ย้ายไป vehicleList.js ให้ worker ใช้ได้
export function dealerRank(brand) {
  const b = String(brand || '').toLowerCase()
  const i = DEALER_BRANDS.findIndex(d => b.includes(d))
  return i < 0 ? DEALER_BRANDS.length : i
}
export function getVehicles() {
  const list = applyOverridesTo(VEHICLES.concat(_additionsCache).filter(v => !_deletionsCache.includes(v.id)))
  return list.map((v, i) => ({ v, i, r: dealerRank(v.brand) })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.v)
}
export function getBrands() { return [...new Set(getVehicles().map(v => v.brand))].sort((a, b) => dealerRank(a) - dealerRank(b) || a.localeCompare(b)) }
export function getVehicleById(id) { return getVehicles().find(v => v.id === id || v._aka?.includes(id)) || null }

export function searchVehicles({ brand = '', fuelType = '', bodyType = '', query = '', maxPrice = 0, minPrice = 0 } = {}) {
  return getVehicles().filter(v => {
    if (brand && v.brand !== brand) return false
    if (fuelType && v.fuel !== fuelType) return false
    if (bodyType && v.bodyType !== bodyType) return false
    if (maxPrice > 0 && v.price > maxPrice) return false
    if (minPrice > 0 && v.price < minPrice) return false
    if (query) {
      const q = query.toLowerCase()
      return (v.brand + ' ' + v.model + ' ' + v.variant).toLowerCase().includes(q)
    }
    return true
  })
}
