/**
 * Checklist Engine — ตรวจทีละข้อ เก็บประวัติว่าใครตรวจอะไร ขาดข้อไหน
 * Route: /documents/checklist
 */
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { myName } from '../../utils/myName.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { escHtml as esc } from '../../utils/escape.js'

const CAT_COLORS = { DMS:'var(--primary)', บริการ:'var(--warning)', คุณภาพ:'var(--success)', HR:'var(--danger)' }

function catBadge(cat) {
  const c = CAT_COLORS[cat] || 'var(--primary)'
  return '<span style="font-size:0.62rem;padding:2px 8px;border-radius:6px;background:' + c + '22;color:' + c + ';font-weight:700">' + cat + '</span>'
}

// (v1.0.3295) แก้รายการตรวจหรือลบชุดได้ และเก็บผลทุกครั้งว่าใครตรวจ ตรวจอะไร ข้อไหนไม่ผ่าน (เดิมเก็บแค่ครั้งล่าสุดทับของเก่า)
const CATS = ['DMS', 'บริการ', 'คุณภาพ', 'HR']
const FORM = {
  icon: '✅', col: 'checklists', nameOf: c => c.name || 'ชุดตรวจ',
  fields: [{ key: 'name', label: 'ชื่อชุดตรวจ', required: true, wide: true }, { key: 'category', label: 'หมวดหมู่', type: 'select', options: Object.fromEntries(CATS.map(c => [c, c])), required: true }, { key: 'items', label: 'รายการตรวจ (บรรทัดละข้อ)', type: 'textarea', list: '\n', required: true }],
}

export default async function ChecklistEnginePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let checklists = []
  let activeId = null
  let loading = true
  let runs = []

  async function loadData() {
    loading = true
    try {
      const [docs, past] = await Promise.all([listLive('checklists', [], 'name', 'asc', 500), listLive('checklist_runs', [], 'createdAt', 'desc', 500).catch(() => [])])
      runs = past
      checklists = docs.map(cl => ({ ...cl, items: cl.items || [], usedCount: Number(cl.usedCount) || 0, progress: new Array((cl.items || []).length).fill(false) }))
    } catch (e) { checklists = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function checklistCard(cl) {
    const done = cl.progress.filter(Boolean).length
    return '<div class="card" style="padding:14px;margin-bottom:8px">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px">' +
        '<div>' +
          '<div style="font-weight:700;font-size:0.82rem">' + esc(cl.name) + '</div>' +
          '<div style="font-size:0.72rem;color:var(--text-muted)">' + (cl.usedCount ? 'ใช้แล้ว ' + cl.usedCount + ' ครั้ง · ล่าสุด ' + formatDate(cl.lastUsed) : 'ยังไม่เคยใช้') + '</div>' +
          runs.filter(r => r.checklistId === cl.id).slice(0, 3).map(r => '<div style="font-size:0.74rem;margin-top:4px">' + formatDate(r.date) + (r.subject ? ' · ' + esc(r.subject) : '') + ' · ' + esc(r.by || '') + ' · ' + (r.missing?.length ? '<span style="color:var(--warning)">ขาด ' + r.missing.map(esc).join(', ') + '</span>' : '<span style="color:var(--success)">ครบ</span>') + '</div>').join('') +
        '</div>' +
        catBadge(cl.category) +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center">' +
        '<div style="font-size:0.7rem;color:var(--text-muted)">' + cl.items.length + ' รายการ' + (done > 0 ? ' · ✅ ' + done + '/' + cl.items.length : '') + '</div>' +
        '<button class="btn btn-sm btn-primary use-btn" data-id="' + cl.id + '">▶ เริ่มตรวจ</button>' + editBtn(cl.id) +
      '</div>' +
    '</div>'
  }

  function renderActive(cl) {
    const done = cl.progress.filter(Boolean).length
    const pct = cl.items.length ? Math.round(done / cl.items.length * 100) : 0

    const itemsHtml = cl.items.map((item, i) =>
      '<label style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid var(--border-subtle);cursor:pointer;background:' + (cl.progress[i] ? 'var(--success)11' : 'transparent') + '">' +
        '<input type="checkbox" class="check-box" data-i="' + i + '" ' + (cl.progress[i] ? 'checked' : '') + ' style="width:18px;height:18px;cursor:pointer">' +
        '<span style="font-size:0.8rem;' + (cl.progress[i] ? 'text-decoration:line-through;color:var(--text-muted)' : '') + '">' + esc(item) + '</span>' +
      '</label>'
    ).join('')

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">✅ ${esc(cl.name)}</div>
            <div class="page-subtitle">${cl.category} · ${done}/${cl.items.length} รายการเสร็จแล้ว</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="back-btn">← กลับ</button>
            <button class="btn btn-primary" id="save-cl-btn">💾 บันทึกผล</button>
          </div>
        </div>
        </section>

        <div class="input-group" style="margin-bottom:12px"><label class="input-label" for="cl-subject">ตรวจอะไร (ทะเบียนรถ ชื่อลูกค้า หรือสถานที่)</label><input class="input" id="cl-subject" value="${esc(cl.subject || '')}"></div>
        <div class="card" style="padding:14px;margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px">
            <span style="font-size:0.78rem;font-weight:700">ความคืบหน้า</span>
            <span style="font-size:0.78rem;color:var(--success);font-weight:700">${pct}%</span>
          </div>
          <div style="height:10px;background:var(--surface-2);border-radius:5px;overflow:hidden">
            <div style="height:100%;width:${pct}%;background:var(--success);border-radius:5px;transition:width .4s"></div>
          </div>
        </div>

        <div class="card" style="padding:0;overflow:hidden">
          ${itemsHtml}
        </div>
      </div>`

    container.querySelector('#cl-subject').addEventListener('input', e => { cl.subject = e.target.value })
    container.querySelectorAll('.check-box').forEach(cb => cb.addEventListener('change', e => {
      cl.progress[parseInt(e.target.dataset.i)] = e.target.checked
      renderActive(cl)
    }))
    document.getElementById('back-btn')?.addEventListener('click', () => { activeId = null; render() })
    document.getElementById('save-cl-btn')?.addEventListener('click', async () => {
      const doneCount = cl.progress.filter(Boolean).length
      try {
        // เดิมบันทึกแค่ตัวนับ (usedCount/lastUsed) ไม่เคยเก็บว่า "ข้อไหนถูกติ๊กบ้าง" เลย ทั้งที่ toast แจ้งผลว่า
        // ทำได้กี่ข้อจากกี่ข้อ — ทำให้ย้อนดูภายหลังไม่ได้เลยว่ารายการไหนขาดไปตอนใช้ครั้งล่าสุด
        // (ยังคงรีเซ็ตกลับเป็นว่างตอนเปิดใช้ครั้งใหม่ตามปกติ เพราะเป็น checklist แม่แบบใช้ซ้ำได้หลายครั้ง)
        // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
        // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
        await createDoc('checklist_runs', { checklistId: cl.id, name: cl.name, subject: (cl.subject || '').trim(), date: todayBangkok(), by: myName(), done: cl.items.filter((_, i) => cl.progress[i]), missing: cl.items.filter((_, i) => !cl.progress[i]) })
        await updateDocData('checklists', cl.id, { usedCount: cl.usedCount + 1, lastUsed: todayBangkok(), lastCompletedItems: [...cl.progress] })
        showToast('✅ บันทึก ' + cl.name + ' (' + doneCount + '/' + cl.items.length + ' รายการ)', 'success')
        activeId = null
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    if (activeId) {
      const cl = checklists.find(c => c.id === activeId)
      if (cl) { renderActive(cl); return }
    }

    const totalUsed = checklists.reduce((s, c) => s + c.usedCount, 0)
    const totalItems = checklists.reduce((s, c) => s + c.items.length, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">✅ Checklist Engine</div>
            <div class="page-subtitle">ตรวจทีละข้อ เก็บประวัติว่าใครตรวจอะไร ขาดข้อไหน</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="new-cl-btn">+ เพิ่มชุดตรวจ</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px">
          ${sc('📋 ชุดตรวจ', checklists.length + ' ชุด', 'var(--primary)')}
          ${sc('🔢 รายการรวม', totalItems + ' รายการ', 'var(--warning)')}
          ${sc('📊 ใช้งานรวม', totalUsed + ' ครั้ง', 'var(--success)')}
          ${sc('📂 หมวดหมู่', new Set(checklists.map(c => c.category).filter(Boolean)).size + ' หมวด', 'var(--primary)')}
        </div>

        ${checklists.map(cl => checklistCard(cl)).join('')}
      </div>`

    bindEdit(container, FORM, checklists, loadData)
    container.querySelectorAll('.use-btn').forEach(b => b.addEventListener('click', () => { activeId = b.dataset.id; render() }))
    document.getElementById('new-cl-btn')?.addEventListener('click', openNewChecklistModal)
  }

  function openNewChecklistModal() {
    openModal({
      title: '📋 เพิ่มชุดตรวจ',
      size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px;font-size:0.82rem">
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ชื่อชุดตรวจ *</label>
            <input id="cl-name" class="input" placeholder="PDI Checklist / Delivery Checklist..."></div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">หมวดหมู่</label>
            <select id="cl-cat" class="input">
              ${CATS.map(c=>`<option>${c}</option>`).join('')}
            </select>
          </div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">รายการตรวจ (แยกบรรทัด) *</label>
            <textarea id="cl-items" class="input" rows="5" placeholder="ตรวจสอบรอยขีดข่วนภายนอก&#10;ตรวจระบบไฟทั้งหมด&#10;ทดสอบ AC&#10;..."></textarea>
          </div>
        </div>
      `,
      footer: `
        <span></span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" onclick="this.closest('.modal-overlay').remove()">ยกเลิก</button>
          <button class="btn btn-primary btn-sm" id="cl-save">💾 บันทึก</button>
        </div>
      `
    })
    document.getElementById('cl-save')?.addEventListener('click', async () => {
      const name = document.getElementById('cl-name')?.value.trim()
      const itemsRaw = document.getElementById('cl-items')?.value.trim()
      if (!name || !itemsRaw) { showToast('⚠️ กรุณากรอกชื่อและรายการ', 'warning'); return }
      const items = itemsRaw.split('\n').map(s=>s.trim()).filter(Boolean)
      try {
        await createDoc('checklists', {
          name,
          category: document.getElementById('cl-cat')?.value || 'DMS',
          usedCount: 0,
          // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
          // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
          lastUsed: todayBangkok(),
          items,
        })
        document.querySelector('.modal-overlay')?.remove()
        showToast('✅ เพิ่มชุดตรวจ: ' + name + ' (' + items.length + ' รายการ)', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function sc(l, v, c) {
    return `<div class="card" style="padding:14px 16px"><div style="font-size:0.72rem;color:var(--text-muted)">${l}</div><div style="font-size:1.1rem;font-weight:900;color:${c};margin-top:2px">${v}</div></div>`
  }

  await loadData()
}
