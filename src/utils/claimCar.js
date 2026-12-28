// (v1.0.3276) เปิดเคลม: พิมพ์ทะเบียนหรือเลขตัวถัง → หารถในรายการรับประกันของร้าน บอกว่ายังอยู่ในประกันไหม
import { plateKey } from './nextService.js'
import { dmy } from './format.js'

export const CLAIM_TYPES = ['ตัวรถ', 'แบตเตอรี่และระบบไฟฟ้า', 'อะไหล่ที่เปลี่ยนไปแล้ว', 'อื่นๆ']
const vinKey = v => String(v || '').replace(/\s/g, '').toUpperCase()

/** ทะเบียนตรงทั้งหมด หรือเลขตัวถังตรง (พิมพ์ท้าย 6 ตัวขึ้นไปก็ได้) · เจอหลายคันไม่เดา = null */
export function findClaimCar(rows = [], { plate = '', vin = '' } = {}) {
  const p = plateKey(plate), v = vinKey(vin), live = rows.filter(r => r && !r.deleted)
  const by = p.length >= 3 ? live.filter(r => plateKey(r.vehiclePlate) === p) : []
  const hit = by.length ? by : v.length >= 6 ? live.filter(r => vinKey(r.vin).endsWith(v)) : []
  if (!hit.length) return null
  // รถคันเดียวมีหลายประกันได้ (โรงงาน/ต่ออายุ) → ใช้ใบที่หมดช้าสุด · คนละคัน = ไม่เดา
  if (new Set(hit.map(r => vinKey(r.vin) || plateKey(r.vehiclePlate))).size > 1) return null
  return [...hit].sort((a, b) => String(b.endDate || '').localeCompare(String(a.endDate || '')))[0]
}

/** → { tone, text } */
export function coverText(w, today = '') {
  if (!w) return { tone: 'muted', text: 'ไม่พบรถคันนี้ในรายการรับประกัน ตรวจกับเล่มรับประกันก่อนส่งเคลม' }
  const who = [w.customerName, [w.brand, w.model].filter(Boolean).join(' ')].filter(Boolean).join(' · '), km = Number(w.km) > 0 ? ` หรือ ${Number(w.km).toLocaleString('en-US')} กม.` : ''
  if (!w.endDate) return { tone: 'warning', text: `${who} · ร้านยังไม่ได้ตั้งปีรับประกันของยี่ห้อนี้` }
  return w.endDate < today ? { tone: 'danger', text: `${who} · หมดประกันแล้วเมื่อ ${dmy(w.endDate)}` } : { tone: 'success', text: `${who} · อยู่ในประกันถึง ${dmy(w.endDate)}${km}` }
}
