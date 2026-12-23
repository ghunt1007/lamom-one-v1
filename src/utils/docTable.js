// (v1.0.2865) 📊 ตารางในรูป/PDF/Word → ไฟล์ Excel (กดปุ่มเดียวบนการ์ดเอกสาร) · ฟังก์ชันล้วน
// อ่านเฉพาะตอนกด ไฟล์ที่ได้ลงเครื่องผู้ใช้อย่างเดียว ไม่บันทึกไว้ในระบบ
import { looseText } from './looseRead.js'
import { repairJson } from './docReader.js'

export const TABLE_MAX_ROWS = 400
export const tablePrompt = (part = '') => `ดึง "ทุกตาราง" ในเอกสารที่แนบมาให้ครบทุกแถวทุกคอลัมน์ ตามที่เขียนจริง ห้ามเดา ห้ามสรุป ห้ามข้ามแถว${part ? `\n${part}` : ''}
ถ้าไม่มีตารางแต่มีรายการ (ชื่อ-ค่า, รายชื่อ, รายการสินค้า/ราคา, ช่องในแบบฟอร์ม) ให้จัดเป็นตารางให้
ตอบเป็น JSON object เดียว: {"tables":[{"name":"ชื่อตารางสั้นๆ","columns":["หัวคอลัมน์"],"rows":[["ค่า","ค่า"]]}]}
กฎ: จำนวนช่องในแต่ละแถวเท่ากับ columns · ช่องว่าง = "" · ช่องที่ผสาน (merge) ให้ใส่ค่าซ้ำทุกแถวที่ครอบ · หัวตาราง 2 ชั้นรวมเป็นชื่อเดียว เช่น "ดาวน์ 25% / 48 งวด" · ตัวเลขเขียนตามเอกสาร · ลายมืออ่านไม่ออกใส่ "?"`

// ตัวเลขจริง → number (รวมใน Excel ได้) · เบอร์โทร/เลขที่ขึ้นต้น 0/เลขยาวเกิน 12 หลัก/เปอร์เซ็นต์ → ข้อความเดิม
export function tableCell(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : ''
  const s = looseText(v) || (v == null || typeof v === 'object' ? '' : String(v).trim())
  const n = s.replace(/^฿\s*/, '').replace(/(?:\.-|\s*บาท)$/, '')
  if (/^-?(?:\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.\d+)?$/.test(n) && !/^-?0\d/.test(n)) return Number(n.replace(/,/g, ''))
  return s
}

/** คำตอบ AI → { sheets: [{ name, data: [{หัว: ค่า}] }], rows, partial } สำหรับ exportMultiSheet */
export function parseTables(raw = '') {
  let j = null, partial = false
  try { j = JSON.parse(String(raw).match(/[{[][\s\S]*[}\]]/)?.[0] || '') } catch { j = repairJson(raw); partial = !!j }
  const list = Array.isArray(j) ? j : Array.isArray(j?.tables) ? j.tables : j?.rows ? [j] : []
  const names = new Set(), sheets = []
  let rows = 0
  for (const t of list) {
    if (!t || typeof t !== 'object' || !Array.isArray(t.rows)) continue
    const body = t.rows.slice(0, TABLE_MAX_ROWS).map(r => Array.isArray(r) ? r : r && typeof r === 'object' ? r : [r])
    if (t.rows.length > TABLE_MAX_ROWS) partial = true
    let cols = (Array.isArray(t.columns) ? t.columns : []).map(c => looseText(c))
    if (!cols.length && body[0] && !Array.isArray(body[0])) cols = Object.keys(body[0])
    const wide = Math.max(cols.length, ...body.map(r => Array.isArray(r) ? r.length : 0))
    const heads = [], used = new Set() // หัวเลขล้วน (48, 60) เติมช่องว่างท้าย — ไม่งั้น JS สลับมาไว้คอลัมน์แรก
    for (let i = 0; i < wide; i++) { const base = /^\d+$/.test(cols[i] || '') ? `${cols[i]} ` : cols[i] || `คอลัมน์ ${i + 1}`; let h = base, k = 2; while (used.has(h)) h = `${base} (${k++})`; used.add(h); heads.push(h) }
    const data = body.map(r => Object.fromEntries(heads.map((h, i) => [h, tableCell(Array.isArray(r) ? r[i] : r[cols[i]])]))).filter(o => Object.values(o).some(v => v !== ''))
    if (!data.length) continue
    const base = (looseText(t.name) || `ตาราง ${sheets.length + 1}`).replace(/[\\/:*?[\]]/g, ' ').replace(/^'+|'+$/g, '').replace(/\s+/g, ' ').trim().slice(0, 26) || `ตาราง ${sheets.length + 1}`
    let name = base, k = 2; while (names.has(name.toLowerCase())) name = `${base} ${k++}`
    names.add(name.toLowerCase()); sheets.push({ name, data }); rows += data.length
  }
  return { sheets, rows, partial }
}

export const tableFileName = (title = '', file = '') => `${String(title || file || 'ตารางจากเอกสาร').replace(/[\\/:*?"<>|\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, '') || 'ตารางจากเอกสาร'}.xlsx`
/** ไฟล์ที่เป็นตารางอยู่แล้ว/เสียง/วิดีโอ → ไม่ต้องมีปุ่ม */
export const canTable = (it = {}) => !!it.input && !['excel', 'xls', 'csv', 'audio', 'video'].includes(it.kind)
