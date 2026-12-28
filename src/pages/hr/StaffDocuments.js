/**
 * Staff Documents — เอกสารพนักงาน
 * Route: /hr/documents
 */
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState, setState } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { uploadFile, deleteFile } from '../../utils/storage.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { notifyTeam } from '../../utils/teamNotify.js'

// เดิมใช้ new Date().toISOString().slice(0,10) เป็นฐาน "วันนี้" ซึ่งคืนวันที่ตาม UTC เสมอ — ผิดไป 1 วันทุก
// ครั้งที่ตรวจสอบก่อน 07:00 น. เวลาไทย ทำให้เอกสารที่หมดอายุไปแล้วจริงยังโชว์ "ใกล้หมดอายุ" อยู่ช่วงสั้นๆ
// แก้ให้ยึดวันที่ตามเวลาไทยจริงเป็นฐานเสมอ

const DOC_TYPES = {
  resume:    { label: 'เรซูเม่/ประวัติย่อ', color: 'accent', icon: '📋' },
  contract:  { label: 'สัญญาจ้าง', color: 'primary', icon: '📜' },
  idcard:    { label: 'บัตรประชาชน', color: 'secondary', icon: '🪪' },
  license:   { label: 'ใบขับขี่', color: 'warning', icon: '🚗' },
  cert:      { label: 'ใบรับรอง/วุฒิ', color: 'success', icon: '🎓' },
  medical:   { label: 'ใบรับรองแพทย์', color: 'danger', icon: '🏥' },
  other:     { label: 'อื่นๆ', color: 'secondary', icon: '📄' },
}

export default async function StaffDocumentsPage(container) {
  const myGen = container.__routerGen
  let docs = []
  let staffNames = []
  let typeFilter = 'all'
  let search = ''

  try { docs = (await listDocs('staff_documents', companyScopeFilters(), 'uploaded', 'desc', 200)).filter(d => !d.deleted) } catch { docs = [] }
  // (v1.0.537) เดิม dropdown "พนักงาน" ตอนอัปโหลดเอกสาร hardcode รายชื่อปลอม 5 คนเสมอ — เอกสารพนักงานจริง
  // (สัญญาจ้าง/บัตรประชาชน/ใบขับขี่ ฯลฯ) ที่เคยอัปโหลดผ่านฟอร์มนี้จะถูกผูกกับชื่อปลอมเสมอ ไม่ตรงกับใครจริง
  try { staffNames = (await listDocs('staff', companyScopeFilters(), 'createdAt', 'desc', 500)).filter(s => !s.deleted).map(s => ((s.firstName || '') + ' ' + (s.lastName || '')).trim() || s.name || 'พนักงาน') } catch { staffNames = [] }
  if (container.__routerGen !== myGen) return

  function expiryState(d) {
    if (!d.expiry) return 'none'
    if (d.expiry < addDays(0)) return 'expired'
    if (d.expiry <= addDays(30)) return 'expiring'
    return 'ok'
  }

  function renderPage() {
    const list = docs.filter(d =>
      (typeFilter === 'all' || d.type === typeFilter) &&
      (search === '' || d.staff.toLowerCase().includes(search) || d.name.toLowerCase().includes(search))
    )
    const expired = docs.filter(d => expiryState(d) === 'expired').length
    const expiring = docs.filter(d => expiryState(d) === 'expiring').length
    const unverified = docs.filter(d => !d.verified).length

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📁 Staff Documents</div>
            <div class="page-subtitle">เอกสารพนักงาน — สัญญา ใบรับรอง วันหมดอายุ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="upload-btn">+ อัปโหลดเอกสาร</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📁 เอกสารทั้งหมด', docs.length, 'primary')}
          ${kpi('❗ หมดอายุแล้ว', expired, expired > 0 ? 'danger' : 'success')}
          ${kpi('⏰ ใกล้หมดอายุ (30 วัน)', expiring, expiring > 0 ? 'warning' : 'secondary')}
          ${kpi('🔍 รอตรวจสอบ', unverified, unverified > 0 ? 'warning' : 'success')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
          <input class="input" id="search-input" placeholder="ค้นหาพนักงาน/เอกสาร" value="${escHtml(search)}" style="width:200px;padding:6px 10px;font-size:16px">
          <div class="chip-scroll" style="display:flex;gap:4px;flex-wrap:wrap;overflow-x:auto">
            <button class="btn btn-xs ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
            ${Object.entries(DOC_TYPES).map(([k,v]) => `<button class="btn btn-xs ${typeFilter===k?'btn-'+v.color:'btn-secondary'} tf-btn" data-t="${k}">${v.icon} ${v.label}</button>`).join('')}
          </div>
        </div>

        <!-- Docs table -->
        <div class="card tbl-cards-wrap" style="overflow-x:auto">
          <table class="tbl-cards" style="width:100%;border-collapse:collapse">
            <thead>
              <tr style="border-bottom:1px solid var(--border);font-size:0.73rem;color:var(--text-muted)">
                <th style="padding:8px 14px;text-align:left">พนักงาน</th>
                <th style="padding:8px 10px;text-align:left">เอกสาร</th>
                <th style="padding:8px 10px">ประเภท</th>
                <th style="padding:8px 10px">หมดอายุ</th>
                <th style="padding:8px 10px">สถานะ</th>
                <th style="padding:8px 14px"></th>
              </tr>
            </thead>
            <tbody>
              ${list.map(d => {
                const dt = DOC_TYPES[d.type]
                const es = expiryState(d)
                return `<tr style="border-bottom:1px solid var(--border);font-size:0.8rem${es==='expired'?';background:var(--danger)08':''}">
                  <td style="padding:8px 14px;font-weight:600">${escHtml(d.staff)}</td>
                  <td style="padding:8px 10px">
                    <div>${escHtml(d.name)}</div>
                    <div style="font-size:0.65rem;color:var(--text-muted)">อัปโหลด ${formatDate(d.uploaded)}</div>
                  </td>
                  <td style="padding:8px 10px;text-align:center"><span class="badge badge-${dt?.color ?? 'secondary'}" style="font-size:0.6rem">${dt?.icon ?? ''} ${dt?.label ?? '-'}</span></td>
                  <td style="padding:8px 10px;text-align:center;font-size:0.73rem;color:var(--${es==='expired'?'danger':es==='expiring'?'warning':'text-muted'})" data-l="หมดอายุ">
                    ${d.expiry ? formatDate(d.expiry) + (es==='expired'?' ❗':es==='expiring'?' ⏰':'') : '—'}
                  </td>
                  <td style="padding:8px 10px;text-align:center">
                    ${d.verified ? '<span class="badge badge-success" style="font-size:0.6rem">✅ ตรวจแล้ว</span>' : `<button class="btn btn-xs btn-warning verify-btn" data-id="${d.id}">🔍 ตรวจสอบ</button>`}
                  </td>
                  <td style="padding:8px 14px;text-align:right;white-space:nowrap">
                    ${d.fileUrl ? `<button class="btn btn-xs btn-secondary view-btn" data-id="${d.id}" title="เปิดไฟล์">⬇️</button>` : `<button class="btn btn-xs btn-secondary" disabled title="ยังไม่มีไฟล์แนบ" style="opacity:.4">⬇️</button>`}
                    ${es === 'expired' || es === 'expiring' ? `<button class="btn btn-xs btn-primary renew-btn" data-id="${d.id}">🔄 ต่ออายุ</button>` : ''}
                    <button class="btn btn-xs btn-secondary del-btn" data-id="${d.id}" title="ลบ" style="color:var(--danger)">🗑</button>
                  </td>
                </tr>`
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `)

    document.getElementById('search-input')?.addEventListener('input', e => { search = e.target.value.toLowerCase(); renderPage() })
    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    container.querySelectorAll('.view-btn').forEach(b => b.addEventListener('click', () => {
      const d = docs.find(x => x.id === b.dataset.id)
      if (d?.fileUrl) window.open(d.fileUrl, '_blank', 'noopener,noreferrer')
    }))
    container.querySelectorAll('.verify-btn').forEach(b => b.addEventListener('click', async () => {
      const d = docs.find(x => x.id === b.dataset.id)
      if (!d) return
      try {
        await updateDocData('staff_documents', d.id, { verified: true })
        d.verified = true
        showToast('✅ ตรวจสอบเอกสารแล้ว', 'success'); renderPage()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    // (v1.0.3310) ต่ออายุต้องใส่วันหมดอายุจริงบนเอกสารใบใหม่ (เดิมบวกให้ 1 ปีเอง)
    container.querySelectorAll('.renew-btn').forEach(b => b.addEventListener('click', () => {
      const d = docs.find(x => x.id === b.dataset.id)
      if (!d) return
      const { el, close } = openModal({
        title: '🔄 ต่ออายุเอกสาร', size: 'sm',
        body: `<b style="overflow-wrap:anywhere">${escHtml(d.name)}</b><div style="font-size:0.84rem;color:var(--text-muted)">${escHtml(d.staff)} · ใบเดิมหมดอายุ ${formatDate(d.expiry)}</div><div class="input-group" style="margin-top:12px"><label class="input-label" for="rn-d">วันหมดอายุใบใหม่ *</label><input class="input" type="date" id="rn-d" min="${addDays(1)}"></div><div class="input-group"><label class="input-label" for="rn-f">รูปหรือไฟล์ใบใหม่</label><input class="input" type="file" id="rn-f" accept="image/*,.pdf"></div>`,
        footer: '<button class="btn btn-secondary" id="rn-x">ยกเลิก</button><button class="btn btn-primary" id="rn-ok">💾 บันทึก</button>',
      })
      el.querySelector('#rn-x').addEventListener('click', close)
      el.querySelector('#rn-ok').addEventListener('click', async e => {
        const expiry = el.querySelector('#rn-d').value, file = el.querySelector('#rn-f').files?.[0], btn = e.currentTarget
        if (!expiry || expiry <= addDays(0)) return showToast('❗ ใส่วันหมดอายุใบใหม่', 'error')
        btn.disabled = true
        try {
          const up = file ? await uploadFile(file, 'staff/' + d.staff.replace(/\W+/g, '')) : null
          const patch = { expiry, uploaded: addDays(0), verified: false, ...(up ? { fileUrl: up.url, fileKey: up.key } : {}) }
          await updateDocData('staff_documents', d.id, patch)
          Object.assign(d, patch); close(); showToast('✅ ต่ออายุแล้ว', 'success'); renderPage()
        } catch (err) { btn.disabled = false; showToast('บันทึกไม่สำเร็จ ' + (err?.message || ''), 'error') }
      })
    }))
    container.querySelectorAll('.del-btn').forEach(b => b.addEventListener('click', async () => {
      const d = docs.find(x => x.id === b.dataset.id)
      if (!d) return
      const ok = await confirmDialog({ title: 'ลบเอกสาร', message: `ลบ "${d.name}" ของ ${d.staff}?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('staff_documents', d.id)
        if (d.fileKey) await deleteFile(d.fileKey).catch(() => {})
        docs = docs.filter(x => x.id !== d.id)
        showToast('🗑 ลบเอกสารแล้ว', 'success'); renderPage()
      } catch { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    document.getElementById('upload-btn')?.addEventListener('click', openUploadForm)
  }

  function openUploadForm() {
    if (!staffNames.length) { showToast('❗ ยังไม่มีข้อมูลพนักงานในระบบ', 'error'); return }
    const { el, close } = openModal({
      title: '+ อัปโหลดเอกสาร',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">พนักงาน *</label>
          <select class="input" id="doc-staff">
            ${staffNames.map(n => `<option>${escHtml(n)}</option>`).join('')}
          </select>
        </div>
        <div class="input-group"><label class="input-label">ชื่อเอกสาร *</label><input class="input" id="doc-name"></div>
        <div class="input-group"><label class="input-label">ประเภท</label>
          <select class="input" id="doc-type">${Object.entries(DOC_TYPES).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">วันหมดอายุ (ถ้ามี)</label><input class="input" type="date" id="doc-expiry"></div>
        <div class="input-group"><label class="input-label">ไฟล์เอกสาร</label>
          <input class="input" type="file" id="doc-file" accept="image/*,.pdf">
        </div>
        <span class="input-error" id="doc-err"></span>
      </div>`,
      footer: '<button class="btn btn-secondary" id="doc-c">ยกเลิก</button><button class="btn btn-primary" id="doc-s">✅ อัปโหลด</button>',
    })
    el.querySelector('#doc-c').addEventListener('click', close)
    el.querySelector('#doc-s').addEventListener('click', async () => {
      const name = el.querySelector('#doc-name')?.value?.trim()
      if (!name) { el.querySelector('#doc-err').textContent = '❗ กรุณากรอกชื่อเอกสาร'; return }
      const staff = el.querySelector('#doc-staff')?.value || '—'
      const type = el.querySelector('#doc-type')?.value || 'other'
      const expiry = el.querySelector('#doc-expiry')?.value || null
      const file = el.querySelector('#doc-file')?.files?.[0]

      const btn = el.querySelector('#doc-s'); btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span> กำลังอัปโหลด...'
      let fileUrl = '', fileKey = ''
      if (file) {
        try { const up = await uploadFile(file, 'staff/' + staff.replace(/\W+/g, '')); fileUrl = up.url; fileKey = up.key }
        catch (e) { showToast(`⚠️ อัปโหลดไฟล์ไม่สำเร็จ (${e.message || 'ไม่ทราบสาเหตุ'}) — บันทึกข้อมูลไว้ก่อนได้`, 'warning') }
      }
      const data = { staff, type, name, uploaded: addDays(0), expiry, verified: false, fileUrl, fileKey, companyId: myEffectiveCompanyId() }
      try {
        const id = await createDoc('staff_documents', data)
        docs.unshift({ id, ...data })
        try {
          await notifyTeam({ type: 'hr', title: 'มีเอกสารพนักงานรอตรวจสอบ', body: `${staff} อัปโหลด "${name}" (${DOC_TYPES[type]?.label || type}) — กรุณาตรวจสอบ`, link: '/hr/documents', roles: ['hr'] })
        } catch { /* แจ้งเตือนพลาดได้ ไม่กระทบเอกสารที่บันทึกไปแล้ว */ }
        showToast('✅ อัปโหลดเอกสารแล้ว — รอตรวจสอบ', 'success'); close(); renderPage()
      } catch {
        btn.disabled = false; btn.textContent = '✅ อัปโหลด'
        showToast('บันทึกไม่สำเร็จ', 'error')
      }
    })
  }

  renderPage()
}

