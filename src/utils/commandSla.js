// (v1.0.1725) โหลด/บันทึกกำหนดเวลาแต่ละขั้น (settings/command_sla) ฝั่งแอป — ตรรกะอยู่ใน commandCenter.js / deliveryPrep.js
import { readDoc, setDocData } from '../core/db.js'
import { applyCommandSla } from './commandCenter.js'

let loaded = null
// เรียกครั้งเดียวหลังล็อกอิน (main.js) — โหลดไม่ได้ = ใช้ค่าเริ่มต้น
export function loadCommandSla(force = false) {
  if (!loaded || force) loaded = readDoc('settings', 'command_sla').then(d => { applyCommandSla(d || {}); return d || {} }).catch(() => ({}))
  return loaded
}
export async function saveCommandSla(cfg) {
  await setDocData('settings', 'command_sla', cfg)
  applyCommandSla(cfg)
  loaded = Promise.resolve(cfg)
}
