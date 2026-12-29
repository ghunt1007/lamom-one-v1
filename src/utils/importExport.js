import { escHtml } from './escape.js'
import { dmy } from './format.js'
import { cellText } from './cellText.js'
import { decodeText } from './textDecode.js'
// Import/Export Engine — Excel (ExcelJS) / CSV
// ExcelJS loaded dynamically — ไม่เพิ่ม bundle หน้าแรก

async function getXlsx() {
  const mod = await import('exceljs')
  return mod.default || mod
}

// ป้องกัน CSV/Formula Injection (CWE-1236) แบบเดียวกับ escapeCSV() ด้านล่าง — เดิม exportToCSV() กันไว้แล้ว
// แต่ exportToExcel()/exportMultiSheet() ไม่เคยกันเลย ทั้งที่หน้าส่วนใหญ่ในแอป (เกือบทุกปุ่ม Export) เรียกใช้
// exportToExcel ไม่ใช่ CSV — ข้อมูลที่พิมพ์เข้าระบบเอง (เช่น ชื่อลูกค้า) ที่ขึ้นต้นด้วย =, +, -, @ อาจถูกโปรแกรม
// สเปรดชีตบางตัวตีความเป็นสูตรตอนเปิดไฟล์ที่ export ออกไปให้คนอื่น ไม่แตะค่าที่ไม่ใช่ string (ตัวเลข/วันที่/
// boolean) เพราะไม่มีความเสี่ยงและจะทำให้ format ตัวเลขเพี้ยน
function sanitizeCellValue(v) {
  if (typeof v !== 'string') return v
  // (v1.0.1029) วันที่ในไฟล์ Excel เป็น DD/MM/YYYY เหมือนบนจอ
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return dmy(v)
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v
}

function sanitizeRow(row) {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, sanitizeCellValue(v)]))
}

// ── EXPORT ──────────────────────────────────────────────────

// ทุกปุ่มส่งออกบอกผลจากที่นี่ที่เดียว: ไม่มีข้อมูล / ออกไฟล์แล้วกี่รายการ / ไม่สำเร็จ (เดิมไม่มีข้อมูลแล้วเงียบ หรือบอกว่าสำเร็จทั้งที่ไม่มีไฟล์)
async function say(msg, type) {
  try { (await import('../core/store.js')).showToast(msg, type) } catch { /* ไม่มีหน้าจอ */ }
}
async function saved(n, make) {
  if (!n) { say('ยังไม่มีข้อมูลให้ส่งออก', 'info'); return 0 }
  try { await make() } catch (e) { console.error('[export]', e); say('สร้างไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return 0 }
  say(`📥 ส่งออกแล้ว ${n.toLocaleString()} รายการ`, 'success')
  return n
}

export const exportToCSV = (data, filename) => saved(data?.length || 0, () => makeCSV(data, filename))
export const exportToExcel = (data, filename, sheetName) => saved(data?.length || 0, () => makeExcel(data, filename, sheetName))

function makeCSV(data, filename = 'export.csv') {
  const headers = Object.keys(data[0])
  const rows    = [headers, ...data.map(row => headers.map(h => escapeCSV(row[h])))]
  const csv     = rows.map(r => r.join(',')).join('\n')
  const bom     = '﻿'
  downloadBlob(new Blob([bom + csv], { type: 'text/csv;charset=utf-8' }), filename)
}

async function makeExcel(data, filename = 'export.xlsx', sheetName = 'Data') {
  const ExcelJS = await getXlsx()
  const wb = new ExcelJS.Workbook()
  wb.creator = 'LAMOM ONE'
  const ws = wb.addWorksheet(sheetName)

  const headers = Object.keys(data[0])
  ws.columns = headers.map(h => ({
    header: h, key: h,
    width: Math.min(40, Math.max(h.length + 2, ...data.slice(0, 50).map(r => String(r[h] ?? '').length)) + 2),
  }))
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } }
  data.forEach(row => ws.addRow(sanitizeRow(row)))

  const buf = await wb.xlsx.writeBuffer()
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename)
}

// ผู้เรียกบอกผลเอง และต้องโยน error ต่อ (หน้าซิงก์ Sheet ใช้เป็นไฟล์สำรอง สร้างไม่ได้ = ห้ามซิงก์)
export async function exportMultiSheet(sheets, filename = 'export.xlsx') {
  const ExcelJS = await getXlsx()
  const wb = new ExcelJS.Workbook()
  wb.creator = 'LAMOM ONE'

  for (const { name, data } of sheets) {
    const ws = wb.addWorksheet(name)
    if (!data?.length) continue
    const headers = Object.keys(data[0])
    ws.columns = headers.map(h => ({
      header: h, key: h,
      width: Math.min(40, Math.max(h.length + 2, ...data.slice(0, 50).map(r => String(r[h] ?? '').length)) + 2),
    }))
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } }
    data.forEach(row => ws.addRow(sanitizeRow(row)))
  }

  const buf = await wb.xlsx.writeBuffer()
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename)
}

// ── IMPORT ──────────────────────────────────────────────────

export function importFromCSV(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = e => {
      try {
        const text  = decodeText(e.target.result).replace(/\r\n?/g, '\n')
        const table = parseCSV(text)
        const out = tableToImport(table)
        if (!out.total) { reject(new Error('ไฟล์ว่างหรือไม่มีข้อมูล')); return }
        resolve(out)
      } catch (err) { reject(err) }
    }
    reader.onerror = () => reject(new Error('อ่านไฟล์ไม่ได้'))
    reader.readAsArrayBuffer(file) // (v1.0.2890) ดูรหัสภาษาไทยเอง
  })
}

// (v1.0.2891) ตาราง → { headers, rows } · ข้ามบรรทัดชื่อรายงาน/ว่างเหนือหัวคอลัมน์ · แต่ละแถวจำเลขแถวจริงในไฟล์ไว้ (__row)
export function tableToImport(table = [], sheetName) {
  const all = table.map(r => Array.from(r || [], v => cellText(v)))
  // ช่องที่ผสานกันให้ค่าซ้ำทุกช่อง จึงนับเฉพาะค่าที่ต่างกัน
  const width = all.slice(0, 15).map(r => new Set(r.filter(Boolean)).size)
  const most = Math.max(0, ...width)
  const hi = width.findIndex(n => n > 0 && n >= most * 0.6)
  if (hi < 0) return { headers: [], rows: [], total: 0, sheetName }
  const headers = all[hi]
  const rows = []
  all.forEach((r, i) => {
    if (i <= hi || !r.some(Boolean)) return
    const obj = {}
    headers.forEach((h, c) => { if (h && !obj[h]) obj[h] = r[c] ?? '' })
    if (Object.values(obj).some(Boolean)) rows.push(Object.defineProperty(obj, '__row', { value: i + 1 }))
  })
  return { headers: headers.filter(Boolean), rows, total: rows.length, sheetName }
}

export function xlsRowsToImport(sheet) {
  if (!sheet) throw new Error('ไม่พบ Sheet ในไฟล์')
  return tableToImport(sheet.rows, sheet.name)
}

// ทุกชีตเป็นตารางดิบ (ใช้กับไฟล์ที่มีหลายบรรทัดเหนือหัวคอลัมน์ เช่น รายการเดินบัญชี)
async function excelSheets(buf) {
  // (v1.0.2626) .xls แบบเก่า (Excel 97–2003) — exceljs อ่านไม่ได้ ใช้ตัวอ่านของเราเอง (ชีตแรก, แถวแรก = หัวคอลัมน์)
  const { isCfb, xlsSheets } = await import('./oldOffice.js')
  if (isCfb(buf)) return xlsSheets(buf)
  const ExcelJS = await getXlsx()
  const wb = new ExcelJS.Workbook()
  try { await wb.xlsx.load(buf) } catch { throw new Error('อ่านไฟล์ Excel ไม่ได้ กรุณาตรวจสอบรูปแบบ') }
  if (!wb.worksheets.length) throw new Error('ไม่พบ Sheet ในไฟล์')
  return wb.worksheets.map(ws => {
    const table = []
    ws.eachRow({ includeEmpty: false }, (row, n) => { table[n - 1] = row.values.slice(1) })
    return { name: ws.name, rows: Array.from(table) }
  })
}
export const excelTables = async buf => (await excelSheets(buf)).map(s => Array.from(s?.rows || [], r => Array.from(r || [], v => cellText(v))))

export async function importFromExcel(file) {
  return firstWithRows((await excelSheets(await file.arrayBuffer())).map(xlsRowsToImport))
}

// ชีตแรกที่มีข้อมูลจริง (บางไฟล์ชีตแรกเป็นหน้าปก)
const firstWithRows = list => list.find(x => x.total) || list[0]

export async function importFile(file) {
  const ext = file.name.split('.').pop().toLowerCase()
  if (ext === 'csv')              return importFromCSV(file)
  if (['xlsx', 'xls'].includes(ext)) return importFromExcel(file)
  throw new Error('รองรับเฉพาะ .csv, .xlsx, .xls')
}

// ── TEMPLATE DOWNLOAD ────────────────────────────────────────

export async function downloadTemplate(columns, filename = 'template.xlsx') {
  const ExcelJS = await getXlsx()
  const wb = new ExcelJS.Workbook()
  wb.creator = 'LAMOM ONE'
  const ws = wb.addWorksheet('Template')
  ws.columns = columns.map(c => ({ header: c, key: c, width: Math.max(c.length + 4, 14) }))
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } }
  const buf = await wb.xlsx.writeBuffer()
  downloadBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename)
}

// ── IMPORT MODAL UI ──────────────────────────────────────────

export function openImportModal({ title = 'นำเข้าข้อมูล', columns, onImport }) {
  const existing = document.getElementById('import-modal-overlay')
  if (existing) existing.remove()

  const overlay = document.createElement('div')
  overlay.id = 'import-modal-overlay'
  overlay.className = 'modal-overlay'
  overlay.innerHTML = `
    <div class="modal modal-lg" style="max-height:90vh;display:flex;flex-direction:column">
      <div class="modal-header">
        <span class="modal-title">📥 ${escHtml(title)}</span>
        <button class="modal-close" id="import-close">✕</button>
      </div>
      <div class="modal-body" style="flex:1;overflow-y:auto">
        <div id="drop-zone" style="border:2px dashed var(--border);border-radius:var(--radius-lg);padding:40px;text-align:center;cursor:pointer;transition:all 200ms;background:var(--surface-2);margin-bottom:20px">
          <div style="font-size:2.5rem;margin-bottom:8px">📂</div>
          <div style="font-weight:600;margin-bottom:4px">ลากไฟล์มาวางที่นี่</div>
          <div style="color:var(--text-muted);font-size:0.85rem">หรือคลิกเพื่อเลือกไฟล์ (.xlsx, .xls, .csv)</div>
          <input type="file" id="import-file-input" accept=".xlsx,.xls,.csv" style="display:none">
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
          <span style="font-size:0.85rem;color:var(--text-muted)">ยังไม่มีไฟล์? ดาวน์โหลด Template ก่อน</span>
          <button class="btn btn-ghost btn-sm" id="dl-template-btn">📄 ดาวน์โหลด Template</button>
        </div>
        <div id="import-errors" role="alert" style="font-size:0.85rem;color:var(--danger);margin-bottom:10px;overflow-wrap:anywhere"></div>
        <div id="import-preview" style="display:none">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
            <span id="preview-count" style="font-size:0.875rem;color:var(--success);font-weight:600"></span>
            <div style="display:flex;gap:8px">
              <button class="btn btn-ghost btn-sm" id="clear-import">✕ ล้าง</button>
            </div>
          </div>
          <div style="overflow-x:auto;max-height:280px;border-radius:var(--radius-md);border:1px solid var(--border)">
            <table class="table" id="preview-table">
              <thead id="preview-head"></thead>
              <tbody id="preview-body"></tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" id="import-cancel">ยกเลิก</button>
        <button class="btn btn-primary" id="import-confirm" disabled>✅ นำเข้าข้อมูล</button>
      </div>
    </div>`

  document.body.appendChild(overlay)
  let parsedData = null
  const close = () => overlay.remove()

  overlay.querySelector('#import-close').addEventListener('click', close)
  overlay.querySelector('#import-cancel').addEventListener('click', close)
  overlay.addEventListener('click', e => { if (e.target === overlay) close() })

  overlay.querySelector('#dl-template-btn').addEventListener('click', () => {
    if (columns) downloadTemplate(columns, title.replace(/\s/g, '-') + '-template.xlsx')
  })

  const fileInput = overlay.querySelector('#import-file-input')
  const dropZone  = overlay.querySelector('#drop-zone')

  dropZone.addEventListener('click', () => fileInput.click())
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.style.borderColor = 'var(--primary)'; dropZone.style.background = 'var(--primary-dim)' })
  dropZone.addEventListener('dragleave', () => { dropZone.style.borderColor = 'var(--border)'; dropZone.style.background = 'var(--surface-2)' })
  dropZone.addEventListener('drop', e => {
    e.preventDefault()
    dropZone.style.borderColor = 'var(--border)'
    dropZone.style.background  = 'var(--surface-2)'
    const file = e.dataTransfer.files[0]
    if (file) processFile(file)
  })
  fileInput.addEventListener('change', e => { if (e.target.files[0]) processFile(e.target.files[0]) })

  overlay.querySelector('#clear-import').addEventListener('click', () => {
    parsedData = null
    fileInput.value = ''
    overlay.querySelector('#import-preview').style.display = 'none'
    overlay.querySelector('#import-confirm').disabled = true
    dropZone.style.display = 'block'
  })

  overlay.querySelector('#import-confirm').addEventListener('click', async () => {
    if (!parsedData) return
    const btn = overlay.querySelector('#import-confirm')
    btn.disabled = true; btn.textContent = '⏳ กำลังนำเข้า...'
    try { await onImport(parsedData); close() }
    catch (err) {
      btn.disabled = false; btn.textContent = '✅ นำเข้าข้อมูล'
      overlay.querySelector('#import-errors').textContent = 'เกิดข้อผิดพลาด: ' + err.message
    }
  })

  async function processFile(file) {
    dropZone.style.display = 'none'
    overlay.querySelector('#import-errors').textContent = ''
    const preview = overlay.querySelector('#import-preview')
    preview.style.display = 'block'
    overlay.querySelector('#preview-count').textContent = '⏳ กำลังอ่านไฟล์...'
    try {
      const result = await importFile(file)
      if (!result.total) throw new Error('ไฟล์นี้ไม่มีแถวข้อมูล (ต้องมีหัวคอลัมน์และข้อมูลอย่างน้อย 1 แถว)')
      parsedData   = result.rows
      overlay.querySelector('#preview-count').textContent = `✅ พบ ${result.total} รายการ จากไฟล์ "${file.name}"`
      const ph = result.headers.slice(0, 8)
      overlay.querySelector('#preview-head').innerHTML = `<tr>${ph.map(h => `<th>${escHtml(h)}</th>`).join('')}${result.headers.length > 8 ? '<th>...</th>' : ''}</tr>`
      overlay.querySelector('#preview-body').innerHTML  = result.rows.slice(0, 10).map(row =>
        `<tr>${ph.map(h => `<td style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(String(row[h] ?? ''))}</td>`).join('')}${result.headers.length > 8 ? '<td>...</td>' : ''}</tr>`
      ).join('')
      overlay.querySelector('#import-confirm').disabled = false
    } catch (err) {
      overlay.querySelector('#preview-count').textContent = ''
      overlay.querySelector('#import-errors').textContent = '❌ ' + err.message
      fileInput.value = '' // เลือกไฟล์เดิมซ้ำได้หลังแก้
      dropZone.style.display  = 'block'
      preview.style.display   = 'none'
    }
  }
}

// ── HELPERS ──────────────────────────────────────────────────

function escapeCSV(val) {
  if (val == null) return ''
  let s = String(val)
  // ป้องกัน CSV/Formula Injection (CWE-1236) — ค่าที่ขึ้นต้นด้วย =, +, -, @ หรือ tab/CR
  // จะถูก Excel/Sheets ตีความเป็นสูตรทันทีที่เปิดไฟล์ (เช่น =HYPERLINK ขโมยข้อมูล)
  // เติม ' นำหน้าตามคำแนะนำ OWASP เพื่อบังคับให้อ่านเป็น text ธรรมดา
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s
}

// parseCSV — อ่านทั้งไฟล์เป็น state machine เดียว (ไม่ใช้ split('\n') ก่อน)
// เพื่อรองรับฟิลด์ที่มีขึ้นบรรทัดใหม่จริงอยู่ภายในเครื่องหมายคำพูด (มาตรฐาน CSV RFC 4180)
// เช่น ที่อยู่/หมายเหตุหลายบรรทัดที่ export มาจาก Excel — เดิม split บรรทัดก่อน parse
// ทำให้ฟิลด์แบบนี้ขาดกลางคันกลายเป็น 2 แถวที่ผิดทั้งคู่
export function parseCSV(text) {
  const rows = []
  let row = [], cur = '', inQuote = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      if (inQuote && text[i + 1] === '"') { cur += '"'; i++ }
      else inQuote = !inQuote
    } else if (ch === ',' && !inQuote) {
      row.push(cur); cur = ''
    } else if (ch === '\n' && !inQuote) {
      row.push(cur); cur = ''
      rows.push(row); row = []
    } else {
      cur += ch
    }
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row) }
  return rows.filter(r => r.some(v => v.trim()))
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a   = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
