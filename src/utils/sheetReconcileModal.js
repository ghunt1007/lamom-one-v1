// (v1.0.747) หน้าจอ "🔄 ซิงก์กับ Sheet" — เลือกไฟล์ DATA Booking ครั้งเดียว แล้วทำให้โปรแกรมตรงกับไฟล์ในคลิกเดียว
// (v1.0.748) รวมการนำเข้าใบจองใหม่/อัปเดตใบจองเดิม (planBookingImport) เข้ามาด้วย เจ้าของบอกว่าต้องกดหลายหน้าเกินไป
// ทุกอย่างติ๊กไว้ให้แล้ว ยกเว้น Lead ที่ยังไม่จอง กติกาการจับคู่อยู่ใน sheetReconcile.js
// - ก่อนแก้ ดาวน์โหลดไฟล์สำรองลูกค้า+ใบจองทั้งหมดให้อัตโนมัติ
// - "ลบ" = soft delete (deleted:true) ติดป้าย deletedBy:'sheet-sync' ไว้ กดกู้คืนจากหน้าจอนี้ได้ภายหลัง
// - (2026-11-02) ใบจองที่ทีมคีย์ในแอปแต่ยังไม่อยู่ใน Sheet ไม่ลบแล้ว (เจ้าของคีย์ Sheet คนเดียว ทีมใช้แอป) โชว์เป็น "รอลง Sheet"
//   พร้อมปุ่มดาวน์โหลดแถวไปวางต่อใน Sheet
// - ข้อมูลลูกค้าอ่านในเบราว์เซอร์ของคนที่ login อยู่เท่านั้น ไม่ส่งไปที่อื่น
import { listDocs, listAllDocs, createDoc, updateDocData, setDocData } from '../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../core/companyScope.js'
import { showToast, getState } from '../core/store.js'
import { openModal, confirmDialog } from './modal.js'
import { exportMultiSheet, exportToExcel } from './importExport.js'
import { todayBangkok } from './format.js'
import { readBookingSheet, planBookingImport, sheetImportWarnings, planDepositFix, newBookingDoc, newCustomerDoc, companyForBrand, brandCompanyMap } from './bookingImport.js'
import { syncStockForBookings, unlostPatch } from './bookingSync.js'
import { scheduleAfterSales } from './afterSales.js'
import { afterBookingDeleted, afterCustomerDeleted } from './afterDelete.js'
import { settleAfterBooking } from './leadFollowups.js'
import { afterSheetStatus, sheetStatusExtra, sheetStatusNote } from './sheetStatusSync.js'
import { isProgramOwner } from '../core/hierarchy.js'
import { fetchSheetFile } from './dailyReport.js'
import { planAppFills, appFillRows, appFillSummary, planSheetReconcile, splitUpdatesByRecency, sheetRowsForBookings, sheetRowsForUpdates, sheetDiffText, customerFullName, normPhone, normPersonName } from './sheetReconcile.js'
import { copyText } from './copyText.js'
import { SHEET_FILE_COLUMNS } from './sheetColumns.js'
import { escHtml as esc } from './escape.js'
import { dmy as fmtDMY, hm as fmtHM } from './format.js'

export const SYNC_TAG = 'sheet-sync'
const SHEET_FILE_ID = '194PmgsKGdGytByQBau8MUhDrFrM-LBl0'

function fmtWhen(v) {
  const d = v ? new Date(v) : null
  if (!d || isNaN(d)) return '-'
  return `${fmtDMY(d)} ${fmtHM(d)}`
}

const CHANGE_TH = { name: 'ชื่อ', phone: 'เบอร์โทร', stage: 'สถานะ → ส่งมอบแล้ว' }
const STAGE_TH = { lead: 'Lead', pp: 'Prospect', booking: 'จองแล้ว', delivered: 'ส่งมอบแล้ว' }

function backupRows(collection, docs) {
  return docs.map(d => ({
    collection, id: d.id,
    name: collection === 'customers' ? customerFullName(d) : (d.custName || ''),
    phone: d.phone || '', bookingNo: d.bookingNo || '', status: d.status || d.stage || '',
    deleted: d.deleted ? 'ใช่' : '',
    json: JSON.stringify(d),
  }))
}

function section(key, title, items, renderItem, { checked = true, hint = '' } = {}) {
  if (!items.length) return ''
  return `
    <details class="srm-sec" style="margin-top:10px;border:1px solid var(--border);border-radius:8px;padding:8px 10px">
      <summary style="cursor:pointer;font-weight:700">${title} <span style="color:var(--text-muted);font-weight:400">(${items.length})</span></summary>
      ${hint ? `<div style="font-size:0.75rem;color:var(--text-muted);margin:4px 0">${hint}</div>` : ''}
      <label style="display:flex;gap:6px;align-items:center;font-size:0.78rem;margin:6px 0"><input type="checkbox" data-all="${key}" ${checked ? 'checked' : ''}> เลือกทั้งหมด</label>
      <div style="max-height:220px;overflow:auto;display:flex;flex-direction:column;gap:4px">
        ${items.map((it, i) => `
          <label style="display:flex;gap:8px;align-items:flex-start;font-size:0.8rem;line-height:1.4;overflow-wrap:anywhere">
            <input type="checkbox" data-sec="${key}" data-i="${i}" ${checked ? 'checked' : ''} style="margin-top:3px;flex-shrink:0">
            <span>${renderItem(it)}</span>
          </label>`).join('')}
      </div>
    </details>`
}

// (2026-11-02) เจ้าของโปรแกรม: ดึงไฟล์ล่าสุดจาก Google Drive ให้เอง (ไม่ต้องดาวน์โหลดแล้วเลือกไฟล์)
// ดึงไม่ได้ → บอกวิธีแก้ (แชร์ไฟล์ให้ระบบ) หรือเลือกไฟล์เองเหมือนเดิม · คนอื่นเลือกไฟล์เองเหมือนเดิม
export async function openSheetReconcile({ onDone } = {}) {
  if (!isProgramOwner()) return pickSheetFile({ onDone })
  showToast('⏳ กำลังดึง Sheet ล่าสุดจาก Google Drive...', 'info', 8000)
  try {
    const f = await fetchSheetFile()
    return await reconcileFromBuffer(f.buffer, { name: `${f.name} · Google Drive แก้ล่าสุด ${fmtWhen(f.modifiedTime)}`, modifiedAt: f.modifiedTime || null, onDone })
  } catch (e) {
    if (e?.code === 'not_shared' || e?.code === 'drive_api_off') return openSheetSetupHelp(e, { onDone })
    showToast('ดึงจาก Drive ไม่ได้ (' + (e?.message || e) + ') — เลือกไฟล์เองแทน', 'warning', 6000)
    return pickSheetFile({ onDone })
  }
}

export function pickSheetFile({ onDone } = {}) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.xlsx'
  input.addEventListener('change', async () => {
    const file = input.files?.[0]
    if (!file) return
    await reconcileFromBuffer(await file.arrayBuffer(), { name: file.name, onDone })
  })
  input.click()
}

// ตั้งค่าครั้งเดียว: แชร์ไฟล์ Sheet ให้อีเมลของระบบ (ผู้มีสิทธิ์อ่าน) แล้วกดลองอีกครั้ง
function openSheetSetupHelp(err, { onDone } = {}) {
  const apiOff = err.code === 'drive_api_off'
  const fileUrl = `https://drive.google.com/file/d/${encodeURIComponent(err.fileId || SHEET_FILE_ID)}/view`
  const { el, close } = openModal({
    title: '🔗 ตั้งค่าครั้งเดียว: ให้แอปดึง Sheet เอง',
    body: apiOff ? `
      <div style="font-size:0.88rem;line-height:1.7">
        <div>ต้องเปิด <b>Google Drive API</b> ให้โปรเจกต์ Firebase ก่อน (ครั้งเดียว)</div>
        <ol style="margin:8px 0 0 18px;padding:0">
          <li>กดปุ่ม "เปิดหน้า Google Cloud" แล้วกด <b>Enable</b></li>
          <li>รอ 1–2 นาที แล้วกด "ลองอีกครั้ง"</li>
        </ol>
      </div>` : `
      <div style="font-size:0.88rem;line-height:1.7">
        <div>แชร์ไฟล์ <b>DATA Booking</b> ให้อีเมลนี้ เป็น <b>ผู้มีสิทธิ์อ่าน</b> (ครั้งเดียว)</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:8px 0">
          <code style="background:var(--surface-2);padding:6px 8px;border-radius:6px;overflow-wrap:anywhere;flex:1 1 220px;min-width:0">${esc(err.shareWith || '(ไม่พบอีเมลของระบบ)')}</code>
          <button class="btn btn-secondary btn-sm" id="ssh-copy">📋 คัดลอก</button>
        </div>
        <ol style="margin:0 0 0 18px;padding:0">
          <li>กด "เปิดไฟล์ใน Drive" → ปุ่ม <b>แชร์</b></li>
          <li>วางอีเมล เลือก <b>ผู้มีสิทธิ์อ่าน</b> เอาติ๊ก "แจ้งเตือน" ออก แล้วกดส่ง</li>
          <li>กลับมากด "ลองอีกครั้ง"</li>
        </ol>
        <div style="margin-top:8px;font-size:0.75rem;color:var(--text-muted)">อีเมลนี้เป็นของระบบ LAMOM One เอง อ่านได้อย่างเดียว แก้ไฟล์ไม่ได้</div>
      </div>`,
    footer: `<button class="btn btn-ghost" id="ssh-pick">📂 เลือกไฟล์เองแทน</button>
      <a class="btn btn-secondary" id="ssh-open" href="${apiOff && err.link ? esc(err.link) : fileUrl}" target="_blank" rel="noopener">${apiOff ? 'เปิดหน้า Google Cloud' : 'เปิดไฟล์ใน Drive'}</a>
      <button class="btn btn-primary" id="ssh-retry">🔄 ลองอีกครั้ง</button>`,
  })
  el.querySelector('#ssh-copy')?.addEventListener('click', async () => {
    await copyText(err.shareWith, '📋 คัดลอกอีเมลแล้ว', 'คัดลอกไม่ได้ กดค้างที่อีเมลเพื่อคัดลอกเอง')
  })
  el.querySelector('#ssh-pick').addEventListener('click', () => { close(); pickSheetFile({ onDone }) })
  el.querySelector('#ssh-retry').addEventListener('click', () => { close(); openSheetReconcile({ onDone }) })
}

export const SHEET_SYNCED_KEY = 'lamom_sheet_synced_mod'
function rememberSynced(modifiedAt) {
  if (!modifiedAt) return
  try { localStorage.setItem(SHEET_SYNCED_KEY, String(modifiedAt)) } catch {}
}

export async function reconcileFromBuffer(buffer, { name = '', modifiedAt = null, onDone } = {}) {
  {
    const file = { name }
    showToast('⏳ กำลังอ่านไฟล์และเทียบกับข้อมูลในโปรแกรม...', 'info')
    const role = getState('role') || getState('user')?.role || 'staff'
    const canNid = ['owner', 'admin', 'manager', 'sales', 'finance'].includes(role)
    let sheetModifiedAt = null
    let sheet, plan, imp, allBookings, allCustomers, companies = [], vehicles = [], nidMap = {}
    try {
      const mod = await import('exceljs')
      const ExcelJS = mod.default || mod
      const wb = new ExcelJS.Workbook()
      await wb.xlsx.load(buffer)
      sheet = readBookingSheet(wb)
      sheetModifiedAt = modifiedAt || wb.modified || null
      ;[allBookings, allCustomers, companies, vehicles, nidMap] = await Promise.all([
        listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500),
        listAllDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500),
        listDocs('org_companies', [], 'name', 'asc', 50).then(r => r.filter(c => !c.deleted)).catch(() => []),
        listAllDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500).then(r => r.filter(v => !v.deleted)).catch(() => []),
        canNid ? listAllDocs('booking_national_ids', companyScopeFilters(), 'updatedAt', 'desc', 500).then(r => Object.fromEntries(r.map(d => [d.id, d.nid]))).catch(() => ({})) : {},
      ])
      plan = planSheetReconcile(sheet.rows, allBookings, allCustomers)
      // นำเข้า/อัปเดตใบจอง: คิดจากสภาพหลังเปลี่ยนเลขใบจองชั่วคราวแล้ว และไม่นับใบที่จะลบ (กันสร้างซ้ำ/อัปเดตใบที่กำลังจะลบ)
      const renum = new Map(plan.renumberBookings.map(r => [r.booking.id, r.patch.bookingNo]))
      const dropIds = new Set(plan.extraBookings.map(x => x.booking.id))
      const learnedMap = brandCompanyMap(allBookings)
      imp = planBookingImport(sheet.rows, allBookings.filter(b => !dropIds.has(b.id)).map(b => renum.has(b.id) ? { ...b, bookingNo: renum.get(b.id) } : b),
        { companyFor: brand => companyForBrand(brand, companies, null, learnedMap) })
    } catch (e) {
      showToast('❌ ' + (e?.message || 'อ่านไฟล์ไม่สำเร็จ'), 'error', 6000)
      return
    }
    const restorable = [
      ...allBookings.filter(b => b.deleted && b.deletedBy === SYNC_TAG).map(d => ({ col: 'bookings', d })),
      ...allCustomers.filter(c => c.deleted && c.deletedBy === SYNC_TAG).map(d => ({ col: 'customers', d })),
    ]
    const { extraBookings, renumberBookings, extraCustomers, leads, customerFixes, missingCustomers, linkOnly, appOnlyBookings, appOnlyCustomers, stampBookings, stampCustomers, dateFixBookings = [], dateFixCustomers = [] } = plan
    const { creates, unchanged } = imp
    const depositFix = planDepositFix(allBookings)
    const warn = sheetImportWarnings(sheet, imp, SHEET_FILE_COLUMNS.map(c => c.h))
    const warnHtml = (warn.noNumber.length || warn.dupes.length || warn.missingHeaders.length || (warn.newHeaders || []).length) ? `
      <div style="margin-top:10px;padding:8px 10px;border:1px solid var(--warning);border-radius:8px;font-size:0.8rem;line-height:1.6">
        <b>⚠️ ข้อมูลใน Sheet ที่ยังเข้าโปรแกรมไม่ได้</b> — แก้ใน Sheet แล้วกดซิงก์อีกครั้ง
        ${warn.noNumber.length ? `<div>• ยังไม่มีเลขใบจอง ${warn.noNumber.length} แถว: ${warn.noNumber.slice(0, 20).map(x => `แถว ${x.row} ${esc(x.custName)}`).join(', ')}${warn.noNumber.length > 20 ? ' …' : ''}</div>` : ''}
        ${warn.dupes.length ? `<div>• เลขใบจองซ้ำกันใน Sheet (ใช้แถวแรก แถวต่อไปถูกข้าม): ${warn.dupes.slice(0, 20).map(esc).join(', ')}${warn.dupes.length > 20 ? ' …' : ''}</div>` : ''}
        ${warn.missingHeaders.length ? `<div>• ไม่เจอคอลัมน์ (ชื่อหัวตารางอาจถูกแก้): ${warn.missingHeaders.map(esc).join(', ')}</div>` : ''}
        ${(warn.newHeaders || []).length ? `<div>• 🆕 คอลัมน์ใหม่ใน Sheet ที่โปรแกรมยังไม่เก็บ: <b>${warn.newHeaders.map(esc).join(', ')}</b> — บอก Claude ให้เพิ่มช่องนี้ในโปรแกรมได้เลย</div>` : ''}
      </div>` : ''
    // ข้อมูลไม่ตรงกัน: ฝั่งที่แก้ล่าสุดชนะ (แก้ในแอปหลังจาก Sheet → ใช้ค่าในแอป ไม่ทับ)
    const { sheetWins: updates, appNewer } = splitUpdatesByRecency(imp.updates, sheetModifiedAt)
    const closedInApp = appNewer.filter(u => u.closedInApp)
    const appFills = planAppFills(sheet.rows, allBookings), nFill = appFills.reduce((n, f) => n + f.cells.length, 0)
    const nidTodo = canNid ? [...imp.updates, ...unchanged].filter(x => x.nid && nidMap[x.id] !== x.nid) : []
    const box = (n, label, color) => `<div style="background:var(--surface-2);border-radius:8px;padding:8px 10px;min-width:0"><div style="font-size:1.3rem;font-weight:800;color:${color}">${n}</div><div style="font-size:0.75rem">${label}</div></div>`
    const bkLine = x => `<b>${esc(x.booking.bookingNo || '(ไม่มีเลข)')}</b> · ${esc(x.booking.custName)} ${x.booking.phone ? '· ' + esc(x.booking.phone) : ''} · ${esc(x.booking.status || '')} <span style="color:var(--text-muted)">— ${esc(x.note)}</span>`
    const custLine = x => `<b>${esc(customerFullName(x.customer) || '(ไม่มีชื่อ)')}</b> ${x.customer.phone ? '· ' + esc(x.customer.phone) : ''} · ${esc(STAGE_TH[x.customer.stage] || x.customer.stage || '')} <span style="color:var(--text-muted)">— ${esc(x.note)}</span>`
    const fixLine = f => `<b>${esc(customerFullName(f.customer))}</b> → ${f.changes.map(c => c === 'name' ? `ชื่อ "${esc(f.sheet.custName)}"` : c === 'phone' ? `เบอร์ ${esc(f.sheet.phone)}` : CHANGE_TH[c]).join(', ')} <span style="color:var(--text-muted)">(ใบจอง ${esc(f.sheet.bookingNo || '-')})</span>`
    const missLine = m => `<b>${esc(m.sheet.custName)}</b> ${m.sheet.phone ? '· ' + esc(m.sheet.phone) : ''} · ใบจอง ${esc(m.booking.bookingNo)}`
    const renumLine = r => `${esc(r.booking.bookingNo)} → <b>${esc(r.patch.bookingNo)}</b> · ${esc(r.booking.custName)}`
    const newLine = m => `<b>${esc(m.bookingNo)}</b> · ${esc(m.custName)} ${m.phone ? '· ' + esc(m.phone) : ''} · ${esc(m.status)}`
    const updLine = u => `<b>${esc(u.bookingNo)}</b> · ${esc(u.existing.custName || u.patch.custName || '')} <span style="color:var(--text-muted)">— แก้ ${u.changes.length} ช่อง</span>`
    const leadLine = c => `<b>${esc(customerFullName(c) || '(ไม่มีชื่อ)')}</b> ${c.phone ? '· ' + esc(c.phone) : ''} · ${esc(STAGE_TH[c.stage] || c.stage || 'Lead')} ${c.source ? '· ' + esc(c.source) : ''}`

    const lists = {
      nb: creates, ub: updates, xb: extraBookings, rn: renumberBookings, xc: extraCustomers, fx: customerFixes, mc: missingCustomers,
      ld: leads.map(c => ({ customer: c })),
      ao: appOnlyBookings,
      an: appNewer,
      df: depositFix,
    }
    const delTotal = extraBookings.length + extraCustomers.length
    const fixTotal = updates.length + renumberBookings.length + customerFixes.length + depositFix.length
    const addTotal = creates.length + missingCustomers.length
    const totalTodo = delTotal + fixTotal + addTotal + linkOnly.length + nidTodo.length
    const { el, close } = openModal({
      title: '🔄 ซิงก์ข้อมูลกับ Sheet',
      size: 'lg',
      body: `
        <div style="font-size:0.85rem;line-height:1.6">
          <div>ไฟล์: <b>${esc(file.name)}</b> (${plan.sheetCount} รายการ) · ยึดไฟล์เป็นหลัก</div>
          ${warnHtml}
          ${totalTodo ? `
          <div style="margin-top:10px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
            ${box(addTotal, 'จะเพิ่ม', 'var(--success)')}
            ${box(fixTotal, 'จะแก้', 'var(--warning)')}
            ${box(delTotal, 'จะลบ', 'var(--danger)')}
          </div>
          <div style="margin-top:8px;font-size:0.78rem;color:var(--text-muted)">ติ๊กไว้ให้ครบแล้ว กดปุ่มด้านล่างได้เลย · อยากดูหรือเอาบางรายการออก กดเปิดหัวข้อด้านล่าง</div>` : `<div style="margin-top:12px;font-weight:700;color:var(--success)">✅ ข้อมูลในโปรแกรมตรงกับไฟล์แล้ว</div>`}
          ${closedInApp.length ? `<div style="margin-top:10px;padding:8px 10px;border:1px solid var(--warning);border-radius:8px;font-size:0.8rem;line-height:1.6;overflow-wrap:anywhere">⚠️ <b>ปิดในแอปแล้ว แต่ Sheet ยังไม่แก้ ${closedInApp.length} ใบ</b> (ไม่เปลี่ยนกลับให้)${closedInApp.slice(0, 10).map(u => `<div>• ${esc(u.bookingNo)} ${esc(u.existing.custName || '')} → แก้ใน Sheet เป็น <b>${esc(u.existing.status)}</b></div>`).join('')}${closedInApp.length > 10 ? '<div>…</div>' : ''}</div>` : ''}
          ${section('nb', '➕ ใบจองใหม่จากไฟล์', creates, newLine)}
          ${section('ub', '✏️ ใบจองที่ข้อมูลเปลี่ยนในไฟล์', updates, updLine)}
          ${section('df', '💵 เงินจองที่อยู่ในช่องดาวน์ → ย้ายไปช่องเงินจอง', depositFix, x => `<b>${esc(x.booking.bookingNo || '')}</b> · ${esc(x.booking.custName || '')} <span style="color:var(--text-muted)">— เงินจอง ${esc(Number(x.from).toLocaleString('en-US'))} บาท (ช่องดาวน์จะใช้ค่าจาก Sheet)</span>`, { hint: 'ใบจองเก่าเก็บเงินจองไว้ในช่องดาวน์ ซึ่งใน Sheet เป็นคนละช่องกัน' })}
          ${section('rn', '🔢 ใบจองเลขชั่วคราว → เลขจริงจากไฟล์', renumberBookings, renumLine)}
          ${section('xb', '🗑️ ใบจองที่ไม่มีในไฟล์ / ซ้ำ', extraBookings, bkLine)}
          ${section('xc', '🗑️ ลูกค้าที่ไม่มีในไฟล์ / ซ้ำ', extraCustomers, custLine, { hint: 'ลูกค้าซ้ำ: เก็บคนที่ผูกกับใบจองไว้ ลบคนที่ซ้ำ' })}
          ${section('fx', '✏️ ลูกค้าที่ชื่อ/เบอร์/สถานะไม่ตรงไฟล์', customerFixes, fixLine)}
          ${section('mc', '➕ สร้างลูกค้าให้ใบจองที่ยังไม่มีลูกค้า', missingCustomers, missLine)}
          ${appOnlyBookings.length ? `<div style="margin-top:10px;padding:8px 10px;border:1px solid var(--info, var(--border));border-radius:8px;font-size:0.8rem">📝 ทีมคีย์ใบจองในแอป ยังไม่อยู่ใน Sheet <b>${appOnlyBookings.length}</b> ใบ (เก็บไว้ ไม่ลบ) <button type="button" class="btn btn-ghost btn-sm" id="srm-ao-xlsx">📥 ดาวน์โหลดไปวางใน Sheet</button></div>` : ''}
          ${nFill ? `<details style="margin-top:10px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;font-size:0.8rem;line-height:1.6;overflow-wrap:anywhere"><summary style="cursor:pointer;font-weight:700">📤 แอปมีข้อมูลแล้ว แต่ Sheet ยังว่าง ${nFill} ช่อง <span style="color:var(--text-muted);font-weight:400">(${appFills.length} ใบ)</span></summary>
            <div style="color:var(--text-muted)">${esc(appFillSummary(appFills))}</div>
            <button type="button" class="btn btn-secondary btn-sm" id="srm-fill-xlsx" style="margin:6px 0">📥 ดาวน์โหลดรายการไว้ลง Sheet</button>
            <div style="max-height:240px;overflow:auto">${appFills.slice(0, 60).map(f => `<div>• แถว ${f.row} · <b>${esc(f.bookingNo)}</b> ${esc(f.custName || '')} — ${f.cells.map(c => `${esc(c.h)}: <b>${esc(c.v)}</b>`).join(' · ')}</div>`).join('')}${appFills.length > 60 ? `<div>…อีก ${appFills.length - 60} ใบ อยู่ในไฟล์ดาวน์โหลด</div>` : ''}</div></details>` : ''}
          ${section('an', '📱 แก้ในแอปล่าสุด (ใช้ค่าในแอป ไม่ทับ)', appNewer, u => updLine(u) + ` <span style="color:var(--text-muted)">· แอปแก้ ${esc(fmtWhen(u.existing.appEditedAt))}</span><div style="color:var(--text-muted);overflow-wrap:anywhere">${esc(sheetDiffText(u))}</div>`, { checked: false, hint: `ทีมแก้ใบจองเหล่านี้ในแอปหลังจาก Sheet${sheetModifiedAt ? ` (ไฟล์บันทึกล่าสุด ${esc(fmtWhen(sheetModifiedAt))})` : ''} จึงเก็บค่าในแอปไว้ · ติ๊กใบที่อยากใช้ค่าจาก Sheet แทน · <a href="#" id="srm-an-xlsx">📥 ดาวน์โหลดค่าล่าสุดไปแก้ใน Sheet</a>` })}
          ${section('ao', '📝 ใบจองที่คีย์ในแอป รอลง Sheet', appOnlyBookings, bkLine, { checked: false, hint: `เก็บไว้ทั้งหมด${appOnlyCustomers.length ? ` (ลูกค้าที่ผูกอยู่ ${appOnlyCustomers.length} คนก็เก็บไว้)` : ''} · ติ๊กเฉพาะใบที่อยากลบจริง` })}
          ${section('ld', '🧲 Lead ที่ยังไม่จอง (เก็บไว้ ไม่ลบ)', lists.ld, x => leadLine(x.customer), { checked: false, hint: 'ไฟล์ DATA Booking มีแต่ลูกค้าที่จองแล้ว Lead จึงไม่อยู่ในไฟล์เป็นปกติ จะลบก็ต่อเมื่อติ๊กเอง' })}
          <div style="margin-top:10px;font-size:0.75rem;color:var(--text-muted)">💾 ระบบดาวน์โหลดไฟล์สำรองให้ก่อนแก้ทุกครั้ง · ลบผิดกดกู้คืนได้จากหน้าจอนี้</div>
          ${restorable.length ? `<div style="margin-top:10px;padding:8px 10px;border:1px dashed var(--border);border-radius:8px;font-size:0.8rem">↩️ ลบไปจากการซิงก์ครั้งก่อน ${restorable.length} รายการ <button class="btn btn-ghost btn-sm" id="srm-restore">กู้คืนทั้งหมด</button></div>` : ''}
        </div>`,
      confirmText: totalTodo ? `✅ ซิงก์ให้ตรงกับ Sheet` : 'ปิด',
      onConfirm: async () => {
        // ประทับ "เคยอยู่ใน Sheet" ให้ใบจอง/ลูกค้าที่ตรงกับไฟล์ (ครั้งหน้าถ้าหายจากไฟล์ จะรู้ว่าลบตามไฟล์ได้)
        const stampAll = async () => {
          const at = new Date().toISOString()
          for (const b of stampBookings) await updateDocData('bookings', b.id, { sheetSeenAt: at, __fromSheet: true }).catch(() => {})
          for (const c of stampCustomers) await updateDocData('customers', c.id, { sheetSeenAt: at }).catch(() => {})
          // แปลงวันที่สร้างแบบข้อความ (นำเข้ารุ่นแรก) เป็นวันที่จริง ให้เรียงลำดับร่วมกับรายการในแอปได้ถูก
          for (const x of dateFixBookings) await updateDocData('bookings', x.id, { createdAt: x.createdAt, __fromSheet: true }).catch(() => {})
          for (const x of dateFixCustomers) await updateDocData('customers', x.id, { createdAt: x.createdAt }).catch(() => {})
        }
        if (!totalTodo) { stampAll(); rememberSynced(modifiedAt); return true }
        const pick = key => [...el.querySelectorAll(`input[data-sec="${key}"]:checked`)].map(i => lists[key][Number(i.dataset.i)])
        const sel = Object.fromEntries(Object.keys(lists).map(k => [k, pick(k)]))
        try {
          await exportMultiSheet([
            { name: 'customers', data: backupRows('customers', allCustomers) },
            { name: 'bookings', data: backupRows('bookings', allBookings) },
          ], `backup-before-sheet-sync-${todayBangkok()}.xlsx`)
        } catch {
          showToast('❌ สร้างไฟล์สำรองไม่สำเร็จ — ยังไม่ได้แก้อะไร', 'error', 6000)
          return false
        }
        showToast('⏳ กำลังซิงก์... อย่าปิดหน้านี้', 'info', 8000)
        const now = new Date().toISOString()
        const del = { deleted: true, deletedAt: now, deletedBy: SYNC_TAG }
        let done = 0, errors = 0
        const run = async fn => { try { await fn(); done++ } catch { errors++ } }
        const learned = brandCompanyMap(allBookings)
        const deletedCustIds = new Set([...sel.xc, ...sel.ld].map(x => x.customer.id))

        // เงินจองผิดช่องต้องย้ายก่อนอัปเดตจาก Sheet (ถ้า Sheet มีดาวน์จริง ขั้นอัปเดตด้านล่างจะเติมทับให้)
        for (const x of sel.df) await run(() => updateDocData('bookings', x.booking.id, { ...x.patch, __fromSheet: true }))
        for (const r of sel.rn) await run(() => updateDocData('bookings', r.booking.id, { ...r.patch, __fromSheet: true }))
        for (const x of [...sel.xb, ...sel.ao]) await run(() => updateDocData('bookings', x.booking.id, { ...del, __fromSheet: true }))
        for (const x of [...sel.xc, ...sel.ld]) await run(() => updateDocData('customers', x.customer.id, del))
        for (const f of sel.fx) await run(() => updateDocData('customers', f.customer.id, f.patch.stage ? { ...f.patch, stageChangedAt: now } : f.patch))
        for (const l of linkOnly) {
          await run(async () => {
            await updateDocData('bookings', l.booking.id, { customerId: l.customer.id, __fromSheet: true })
            if (!l.customer.bookingId) await updateDocData('customers', l.customer.id, { bookingId: l.booking.id })
          })
        }
        for (const m of sel.mc) {
          await run(async () => {
            const companyId = m.booking.companyId || companyForBrand(m.sheet.brand, companies, myEffectiveCompanyId(), learned)
            const id = await createDoc('customers', { ...newCustomerDoc(m.sheet, { companyId }), bookingId: m.booking.id })
            await updateDocData('bookings', m.booking.id, { customerId: id, __fromSheet: true })
          })
        }
        // ใบจองใหม่: ผูกกับลูกค้าที่มีอยู่แล้วถ้าเบอร์หรือชื่อตรง (ไม่สร้างลูกค้าซ้ำ) ไม่งั้นสร้างลูกค้าใหม่
        const liveCust = allCustomers.filter(c => !c.deleted && !deletedCustIds.has(c.id))
        const custByPhone = new Map(liveCust.filter(c => normPhone(c.phone)).map(c => [normPhone(c.phone), c]))
        const custByName = new Map(liveCust.filter(c => normPersonName(customerFullName(c))).map(c => [normPersonName(customerFullName(c)), c]))
        const after = { followups: 0, winBack: 0 } // นัดที่ระบบสร้างต่อให้จากสถานะใหม่
        for (const m of sel.nb) {
          await run(async () => {
            const companyId = companyForBrand(m.brand, companies, myEffectiveCompanyId(), learned)
            let cust = custByPhone.get(normPhone(m.phone)) || custByName.get(normPersonName(m.custName))
            let customerId = cust?.id || null
            if (!customerId && (m.phone || m.custName)) {
              customerId = await createDoc('customers', newCustomerDoc(m, { companyId }))
              cust = { id: customerId, phone: m.phone }
              if (normPhone(m.phone)) custByPhone.set(normPhone(m.phone), cust)
              custByName.set(normPersonName(m.custName), cust)
            }
            const id = await createDoc('bookings', { ...newBookingDoc(m, { companyId, customerId }), __fromSheet: true, sheetSyncedAt: now })
            if (customerId) {
              // ลูกค้าเดิมที่ยังเป็น Lead/Prospect → ขยับเป็นจองแล้ว/ส่งมอบแล้วตามไฟล์
              const want = m.status === 'ส่งมอบแล้ว' ? 'delivered' : m.status === 'ถอนจอง' ? null : 'booking'
              const stagePatch = want && cust?.stage !== want && cust?.stage !== 'delivered' ? { stage: want, stageChangedAt: now, ...unlostPatch(cust, now) } : {}
              const fill = cust && !normPhone(cust.phone) && normPhone(m.phone) ? { phone: m.phone } : {} // (v1.0.2845) จับคู่ด้วยชื่อ แฟ้มเดิมไม่มีเบอร์ → เติมเบอร์จาก Sheet
              if (fill.phone) cust.phone = m.phone
              await updateDocData('customers', customerId, { bookingId: id, ...stagePatch, ...fill }).catch(() => {})
            }
            await settleAfterBooking({ ...m, customerId, id })
            if (m.status === 'ส่งมอบแล้ว') after.followups += await scheduleAfterSales({ ...newBookingDoc(m, { companyId, customerId }), id })
            if (canNid && m.nid) await setDocData('booking_national_ids', id, { nid: m.nid, companyId }).catch(() => {})
          })
        }
        for (const u of [...sel.ub, ...sel.an]) {
          await run(async () => {
            await updateDocData('bookings', u.id, { ...u.patch, ...sheetStatusExtra(u.existing, u.patch), updatedAt: now, sheetSyncedAt: now, __fromSheet: true })
            const st = await afterSheetStatus(u.existing, u.patch)
            after.followups += st.followups; after.winBack += st.winBack
            if (u.patch.companyId && u.existing.customerId) {
              const cust = allCustomers.find(c => c.id === u.existing.customerId)
              if (cust?.importedFromExcel && cust.companyId !== u.patch.companyId) await updateDocData('customers', cust.id, { companyId: u.patch.companyId }).catch(() => {})
            }
          })
        }
        for (const x of nidTodo) {
          const b = allBookings.find(y => y.id === x.id)
          await setDocData('booking_national_ids', x.id, { nid: x.nid, companyId: b?.companyId || myEffectiveCompanyId() }).catch(() => { errors++ })
        }
        // สต็อกรถให้ตรงกับสถานะใบจอง (ส่งมอบแล้ว → ขายแล้ว ฯลฯ)
        const patched = new Map([...sel.ub, ...sel.an].map(u => [u.id, { ...u.existing, ...u.patch }]))
        const dropped = new Set([...sel.xb, ...sel.ao].map(x => x.booking.id))
        const finalBookings = [...sel.nb, ...allBookings.filter(b => !b.deleted && !dropped.has(b.id)).map(b => patched.get(b.id) || b)]
        const stock = await syncStockForBookings(finalBookings, vehicles).catch(() => 0)
        // (v1.0.2814) แถวที่ถูกลบจาก Sheet: คืนรถ · ลูกค้าไม่ค้าง "จองแล้ว" · ปิดนัดโทรของลูกค้าที่ลบ (ทำท้ายสุด หลังใบใหม่ที่มาแทนถูกสร้างแล้ว)
        for (const x of [...sel.xb, ...sel.ao]) await afterBookingDeleted(x.booking, finalBookings)
        for (const id of deletedCustIds) await afterCustomerDeleted({ id })
        await stampAll()
        rememberSynced(modifiedAt)
        showToast(`✅ ซิงก์กับ Sheet เสร็จ ${done} รายการ${stock ? ` · สต็อก ${stock} คัน` : ''}${sheetStatusNote(after)}${errors ? ` · พลาด ${errors}` : ''}`, errors ? 'warning' : 'success', 8000)
        onDone?.()
        return true
      },
    })
    el.querySelectorAll('input[data-all]').forEach(all => all.addEventListener('change', () => {
      el.querySelectorAll(`input[data-sec="${all.dataset.all}"]`).forEach(i => { i.checked = all.checked })
    }))
    el.querySelector('#srm-an-xlsx')?.addEventListener('click', async e => {
      e.preventDefault()
      try { await exportToExcel(sheetRowsForUpdates(appNewer), `แก้ใน-Sheet-${todayBangkok()}.xlsx`, 'Booking') }
      catch { showToast('❌ สร้างไฟล์ไม่สำเร็จ', 'error') }
    })
    el.querySelector('#srm-fill-xlsx')?.addEventListener('click', async () => {
      try { await exportToExcel(appFillRows(appFills), `ช่องที่ Sheet ยังว่าง-${todayBangkok()}.xlsx`, 'เติมใน Sheet') }
      catch { showToast('❌ สร้างไฟล์ไม่สำเร็จ', 'error') }
    })
    el.querySelector('#srm-ao-xlsx')?.addEventListener('click', async e => {
      e.preventDefault()
      try { await exportToExcel(sheetRowsForBookings(appOnlyBookings.map(x => x.booking)), `รอลง-Sheet-${todayBangkok()}.xlsx`, 'Booking') }
      catch { showToast('❌ สร้างไฟล์ไม่สำเร็จ', 'error') }
    })
    el.querySelector('#srm-restore')?.addEventListener('click', async () => {
      const ok = await confirmDialog({ title: 'กู้คืนรายการที่ลบ', message: `กู้คืน ${restorable.length} รายการที่ลบจากการซิงก์กับ Sheet ครั้งก่อน?`, confirmText: 'กู้คืน' })
      if (!ok) return
      let done = 0, errors = 0
      for (const { col, d } of restorable) {
        try { await updateDocData(col, d.id, { deleted: false, deletedAt: null, deletedBy: null }); done++ } catch { errors++ }
      }
      showToast(`↩️ กู้คืนแล้ว ${done} รายการ${errors ? ` · พลาด ${errors}` : ''}`, errors ? 'warning' : 'success')
      close()
      onDone?.()
    })
  }
}
