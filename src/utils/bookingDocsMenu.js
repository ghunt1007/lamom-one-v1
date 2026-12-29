// (2026-11-02) ปุ่มเดียว "📄 เอกสาร" ในใบจอง — พิมพ์เอกสารทุกแบบจากข้อมูลใบจอง + แนบไฟล์เอกสารจริง (สแกน/รูป/PDF)
import { ymdBangkok } from './format.js'
import { openModal, confirmDialog } from './modal.js'
import { showToast, getState } from '../core/store.js'
import { updateDocData, readDoc } from '../core/db.js'
import { readFresh } from './freshEdit.js'
import { uploadFile } from './storage.js'
import { printBooking } from './bookingDocs.js'
import { openSaleEditor } from './saleEditor.js'
import {
  printJobOrder, printContract, printContractAttachment, printExpenseNotice, printDeliveryNote,
  printRegistrationIntent, printCommissionSheet, printWithdrawRequest, withdrawMissing,
} from './dealerForms.js'
import { escHtml as esc } from './escape.js'

// (2026-11-02) แบบฟอร์มตามตัวอย่างจริงของโชว์รูม เรียงตามขั้นตอนการขาย — print(b, company)
export const BOOKING_PRINTS = [
  { key: 'booking', icon: '📝', label: 'ใบจอง', print: b => printBooking(b) },
  { key: 'joborder', icon: '🎨', label: 'ใบสั่งแต่ง (Job Order)', print: printJobOrder },
  { key: 'contract', icon: '📜', label: 'สัญญาซื้อขาย', print: printContract },
  { key: 'attachment', icon: '📎', label: 'แนบท้ายสัญญา', print: printContractAttachment },
  { key: 'expense', icon: '💵', label: 'แจ้งค่าใช้จ่าย', print: printExpenseNotice },
  { key: 'registration', icon: '🪪', label: 'แจ้งจดทะเบียน', print: printRegistrationIntent },
  { key: 'delivery', icon: '🚗', label: 'ใบส่งมอบรถ', print: printDeliveryNote },
  { key: 'commission', icon: '💰', label: 'ใบค่าคอม', print: printCommissionSheet },
  { key: 'withdraw', icon: '❌', label: 'ใบขอยกเลิกจอง', print: null }, // ถามเหตุผลก่อน
]

// ข้อมูลบริษัทของใบจอง (หัวกระดาษ/บัญชี/ผู้ลงนาม) — ไม่มีก็พิมพ์ได้ เว้นช่องไว้
async function companyFor(b) {
  if (!b?.companyId) return {}
  try { return (await readDoc('org_companies', b.companyId)) || {} } catch { return {} }
}

export const MAX_FILE_MB = 15

// รายการไฟล์ที่จะเก็บในใบจอง (ไม่เก็บตัวไฟล์ใน Firestore เก็บแค่ลิงก์)
export function fileEntry(file, res, by, at = new Date().toISOString()) {
  return { name: String(file?.name || 'ไฟล์').slice(0, 120), url: res.url, key: res.key, type: file?.type || '', size: file?.size || 0, at, by: by || '' }
}

function askWithdraw(b, co, onChange) {
  const { el, close } = openModal({
    title: '❌ ใบขอยกเลิกจอง ' + esc(b.bookingNo || ''), size: 'sm',
    body: `<div class="input-group"><label class="input-label">เหตุผลที่ขอยกเลิก</label>
      <textarea class="input" id="wd-reason" rows="3" placeholder="เช่น ไฟแนนซ์ไม่อนุมัติ">${esc(b.cancelReason || '')}</textarea></div>`,
    footer: `<button class="btn btn-secondary" id="wd-c">ยกเลิก</button><button class="btn btn-primary" id="wd-p">🖨️ พิมพ์</button>`,
  })
  el.querySelector('#wd-c').addEventListener('click', close)
  el.querySelector('#wd-p').addEventListener('click', async () => {
    const reason = el.querySelector('#wd-reason').value.trim()
    if (reason && reason !== b.cancelReason) {
      try { await updateDocData('bookings', b.id, { cancelReason: reason }); b.cancelReason = reason; onChange?.(b) } catch {}
    }
    close()
    printWithdrawForm(b, { reason })
  })
}

// (v1.0.2075) พิมพ์ "ใบคำขอยกเลิกการสั่งจองรถยนต์" แบบฟอร์มจริงของโชว์รูมทันที (ปุ่มในใบจองที่ถอนแล้ว / ตอนกดยืนยันถอนจอง)
// ข้อมูลไม่ครบ → แจ้งรายการที่ขาดก่อน เลือกพิมพ์ต่อ (เว้นช่องไว้เขียนมือ) หรือกลับไปกรอกก่อน
export async function printWithdrawForm(b, info = {}) {
  if (!b) return false
  const miss = withdrawMissing(b, info)
  if (miss.length) {
    const go = await confirmDialog({
      title: '⚠️ ข้อมูลในใบถอนจองยังไม่ครบ',
      message: `ช่องที่ยังว่าง ${miss.length} รายการ:<br><b>${miss.map(esc).join('<br>')}</b><br><br>พิมพ์ต่อได้ ช่องที่ว่างจะเว้นไว้ให้เขียนด้วยมือ หรือกลับไปกรอกในใบจองก่อน (✏️ แก้ไข)`,
      confirmText: '🖨️ พิมพ์ต่อเลย', cancelText: 'กลับไปกรอกก่อน',
    })
    if (!go) { showToast('ยังไม่ได้พิมพ์ — กรอกข้อมูลในใบจองแล้วกดพิมพ์อีกครั้ง', 'info'); return false }
  }
  printWithdrawRequest(b, await companyFor(b), info)
  return true
}

// พิมพ์ฟอร์มเดียวตรงๆ (ใช้กับปุ่ม "ขั้นต่อไป")
export async function printBookingForm(b, key) {
  const p = BOOKING_PRINTS.find(x => x.key === key)
  if (!p?.print) return openBookingDocs(b)
  p.print(b, await companyFor(b))
}

export function openBookingDocs(b, { onChange } = {}) {
  if (!b) return
  const me = getState('user') || {}
  const { el } = openModal({
    title: `📄 เอกสาร · ${esc(b.bookingNo || b.custName || '')}`,
    size: 'md',
    body: `<div id="bd-body"></div>`,
    footer: `<button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">ปิด</button>`,
  })
  const body = el.querySelector('#bd-body')

  function render(busy = '') {
    const files = b.files || []
    body.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px">
        <div style="font-weight:700;flex:1 1 160px">🖨️ พิมพ์ (ดึงข้อมูลจากใบจองให้เอง)</div>
        <button class="btn btn-primary btn-sm" id="bd-edit">✏️ ข้อมูลเอกสารขาย${b.sale ? ' ✓' : ''}</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-bottom:16px">
        ${BOOKING_PRINTS.map(p => `<button class="btn btn-secondary" data-print="${p.key}" style="justify-content:flex-start;white-space:normal;text-align:left">${p.icon} ${p.label}</button>`).join('')}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px">
        <div style="font-weight:700;flex:1 1 160px">📎 เอกสารที่แนบ (${files.length})</div>
        <label class="btn btn-primary btn-sm" style="cursor:pointer">${busy || '➕ แนบไฟล์ / ถ่ายรูป'}
          <input type="file" id="bd-file" accept="image/*,application/pdf" multiple hidden ${busy ? 'disabled' : ''}>
        </label>
      </div>
      <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:8px">เช่น สัญญาที่เซ็นแล้ว สำเนาบัตร ใบเสร็จ เล่มทะเบียน · รูปหรือ PDF ไม่เกิน ${MAX_FILE_MB} MB ต่อไฟล์</div>
      ${files.length ? files.map((f, i) => `
        <div style="display:flex;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--border)">
          <span>${/pdf/.test(f.type) ? '📄' : '🖼️'}</span>
          <a href="${esc(f.url)}" target="_blank" rel="noopener" style="flex:1;min-width:0;overflow-wrap:anywhere">${esc(f.name)}</a>
          <span style="font-size:0.72rem;color:var(--text-muted);white-space:nowrap">${esc(ymdBangkok(f.at))}</span>
          <button class="btn btn-ghost btn-sm" data-del="${i}" title="เอาออก">✕</button>
        </div>`).join('') : '<div style="font-size:0.8rem;color:var(--text-muted);padding:8px 0">ยังไม่มีไฟล์แนบ</div>'}`

    body.querySelector('#bd-edit')?.addEventListener('click', () => openSaleEditor(b, { onSaved: x => { onChange?.(x); render() } }))
    body.querySelectorAll('[data-print]').forEach(btn => btn.addEventListener('click', async () => {
      const p = BOOKING_PRINTS.find(x => x.key === btn.dataset.print)
      const co = await companyFor(b)
      if (p.key === 'withdraw') return askWithdraw(b, co, onChange)
      p.print(b, co)
    }))
    body.querySelector('#bd-file')?.addEventListener('change', e => upload([...e.target.files]))
    body.querySelectorAll('[data-del]').forEach(btn => btn.addEventListener('click', async () => {
      const f = files[Number(btn.dataset.del)]
      if (!await confirmDialog({ title: 'เอาไฟล์ออก', message: `เอา "${f.name}" ออกจากใบจองนี้?`, confirmText: 'เอาออก', danger: true })) return
      await save(list => list.filter(x => (x.key || x.url) !== (f.key || f.url)))
    }))
  }

  // (v1.0.2767) เพิ่ม/ลบบนรายการล่าสุด — สองคนแนบพร้อมกัน ไฟล์ไม่หาย
  async function save(change) {
    let ok = false
    try {
      const live = await readFresh(() => readDoc('bookings', b.id))
      const next = change((live ? live.files : b.files) || [])
      await updateDocData('bookings', b.id, { files: next })
      b.files = next; ok = true
      onChange?.(b)
    } catch (e) { showToast('บันทึกไม่สำเร็จ: ' + (e.message || e), 'error') }
    render()
    return ok
  }

  async function upload(list) {
    const ok = list.filter(f => f.size <= MAX_FILE_MB * 1024 * 1024)
    if (ok.length < list.length) showToast(`ข้าม ${list.length - ok.length} ไฟล์ที่ใหญ่เกิน ${MAX_FILE_MB} MB`, 'warning')
    if (!ok.length) return
    const added = []
    for (let i = 0; i < ok.length; i++) {
      render(`⏳ กำลังอัปโหลด ${i + 1}/${ok.length}...`)
      try { added.push(fileEntry(ok[i], await uploadFile(ok[i], 'bookings'), me.displayName || me.email)) }
      catch (e) { showToast(`อัปโหลด ${ok[i].name} ไม่สำเร็จ: ${e.message || e}`, 'error') }
    }
    if (added.length) { if (await save(list => [...list, ...added])) showToast(`📎 แนบแล้ว ${added.length} ไฟล์`, 'success') }
    else render()
  }

  render()
}
