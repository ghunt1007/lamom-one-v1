// (v1.0.2997) ฟอร์มเพิ่ม/แก้วันหยุด ใช้ร่วมกัน: หน้าปฏิทินวันหยุด (/settings/holidays) และปุ่ม ＋ ในปฏิทินงาน (/calendar)
// เลือกได้ว่าฝ่ายไหนหยุด (ไม่เลือก = ทุกฝ่ายหยุด) — วันลาของพนักงานไม่นับวันที่ฝ่ายตัวเองหยุดอยู่แล้ว
import { openModal, confirmDialog } from './modal.js'
import { showToast } from '../core/store.js'
import { createDoc, updateDocData, softDelete } from '../core/db.js'
import { escHtml } from './escape.js'
import { todayBangkok } from './format.js'
import { departmentOptions } from '../data/departments.js'
import { holidayDepts } from './leavePolicy.js'
import { invalidateHolidays } from './holidayCache.js'

export const HOLIDAY_TYPES = {
  national: { label: 'วันหยุดนักขัตฤกษ์', color: 'danger', icon: '🇹🇭' },
  company:  { label: 'วันหยุดบริษัท', color: 'primary', icon: '🏢' },
  special:  { label: 'กิจกรรมพิเศษ', color: 'warning', icon: '🎉' },
}

export function deptCheckboxes(selected = [], staff = [], idp = 'hdp') {
  const opts = departmentOptions(staff)
  const sel = new Set(selected)
  return `<div class="input-group"><label class="input-label">ฝ่ายที่หยุด</label>
    <label style="display:flex;align-items:center;gap:6px;font-size:0.85rem;cursor:pointer;margin-bottom:4px"><input type="checkbox" id="${idp}-all" ${sel.size ? '' : 'checked'} style="accent-color:var(--primary)"> <b>ทุกฝ่ายหยุด</b></label>
    <div id="${idp}-list" style="display:flex;flex-wrap:wrap;gap:6px 12px">
      ${opts.map(d => `<label style="display:flex;align-items:center;gap:4px;font-size:0.82rem;cursor:pointer"><input type="checkbox" class="${idp}-d" value="${escHtml(d)}" ${sel.has(d) ? 'checked' : ''} style="accent-color:var(--primary)"> ${escHtml(d)}</label>`).join('')}
    </div>
    <div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">เช่น ฝ่ายบริการหยุด แต่ฝ่ายขายเปิดโชว์รูม — ติ๊กเฉพาะฝ่ายที่หยุด</div>
  </div>`
}
export function bindDeptCheckboxes(el, idp = 'hdp') {
  const all = el.querySelector(`#${idp}-all`)
  const boxes = () => [...el.querySelectorAll(`.${idp}-d`)]
  all?.addEventListener('change', () => { if (all.checked) boxes().forEach(b => { b.checked = false }) })
  boxes().forEach(b => b.addEventListener('change', () => { if (all) all.checked = !boxes().some(x => x.checked) }))
  return () => (all?.checked ? [] : boxes().filter(b => b.checked).map(b => b.value))
}

export function openHolidayForm({ existing = null, defaultDate = '', staff = [], onSaved } = {}) {
  const today = todayBangkok()
  const isEdit = !!existing
  const h = existing || {}
  const { el, close } = openModal({
    title: isEdit ? '✏️ แก้ไขวันหยุด' : '🎌 เพิ่มวันหยุด', size: 'sm',
    body: `<div style="display:grid;gap:10px">
      <div class="input-group"><label class="input-label">ชื่อวันหยุด *</label><input class="input" id="hd-name" value="${escHtml(h.name || '')}" placeholder="เช่น วันขึ้นปีใหม่, หยุดสัมมนาประจำปี"><span class="input-error" id="hd-name-e"></span></div>
      <div class="grid-2">
        <div class="input-group"><label class="input-label">วันที่</label><input class="input" type="date" id="hd-date" value="${escHtml(h.date || defaultDate || today)}"></div>
        <div class="input-group"><label class="input-label">ถึงวันที่ (ถ้าหยุดหลายวัน)</label><input class="input" type="date" id="hd-to" value="" ${isEdit ? 'disabled' : ''}></div>
      </div>
      <div class="input-group"><label class="input-label">ประเภท</label>
        <select class="input" id="hd-type">${Object.entries(HOLIDAY_TYPES).map(([k, v]) => `<option value="${k}" ${(h.type || 'national') === k ? 'selected' : ''}>${v.icon} ${v.label}</option>`).join('')}</select>
      </div>
      ${deptCheckboxes(holidayDepts(h), staff)}
      <label style="display:flex;align-items:center;gap:6px;font-size:0.82rem;cursor:pointer">
        <input type="checkbox" id="hd-open" ${h.showroomOpen === false ? '' : 'checked'} style="accent-color:var(--primary)"> โชว์รูมยังเปิดรับลูกค้า
      </label>
    </div>`,
    footer: `${isEdit ? '<button class="btn btn-ghost" id="hd-del" style="color:var(--danger);margin-right:auto">🗑 ลบ</button>' : ''}<button class="btn btn-secondary" id="hd-cancel">ยกเลิก</button><button class="btn btn-primary" id="hd-save">💾 บันทึก</button>`,
  })
  const getDepts = bindDeptCheckboxes(el)
  el.querySelector('#hd-cancel').addEventListener('click', close)
  el.querySelector('#hd-del')?.addEventListener('click', async () => {
    if (!await confirmDialog({ title: 'ลบวันหยุด', message: `ลบ "${h.name || ''}"?`, confirmText: 'ลบ', danger: true })) return
    try { await softDelete('holidays', h.id); invalidateHolidays(); showToast('🗑 ลบวันหยุดแล้ว', 'secondary'); close(); onSaved?.() }
    catch { showToast('ลบไม่สำเร็จ', 'error') }
  })
  el.querySelector('#hd-save').addEventListener('click', async () => {
    const name = el.querySelector('#hd-name').value.trim()
    if (!name) { el.querySelector('#hd-name-e').textContent = 'กรุณากรอกชื่อ'; return }
    const from = el.querySelector('#hd-date').value || today
    const toRaw = el.querySelector('#hd-to').value
    const rec = { name, type: el.querySelector('#hd-type').value || 'company', departments: getDepts(), showroomOpen: el.querySelector('#hd-open').checked }
    const btn = el.querySelector('#hd-save'); btn.disabled = true
    try {
      if (isEdit) await updateDocData('holidays', h.id, { ...rec, date: from })
      else {
        const dates = [from]
        if (toRaw && toRaw > from) {
          for (let d = from, i = 0; d < toRaw && i < 31; i++) {
            const [y, m, dd] = d.split('-').map(Number)
            d = new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10)
            dates.push(d)
          }
        }
        for (const date of dates) await createDoc('holidays', { ...rec, date })
      }
      invalidateHolidays()
      showToast(isEdit ? '✅ แก้ไขวันหยุดแล้ว' : '✅ เพิ่มวันหยุดแล้ว', 'success')
      close(); onSaved?.({ ...rec, date: from })
    } catch { showToast('บันทึกไม่สำเร็จ', 'error'); btn.disabled = false }
  })
  setTimeout(() => el.querySelector('#hd-name')?.focus(), 50)
  return { el, close }
}
