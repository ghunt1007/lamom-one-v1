/**
 * Document Templates — แม่แบบเอกสาร
 * Route: /documents/templates
 */
import { formatDate, timeAgo } from '../../utils/format.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { printDocument } from '../../utils/print.js'
import { templateDocHtml } from '../../utils/templateDoc.js'

const TPL_CATS = {
  sales:    { label: 'งานขาย', color: 'success', icon: '💰' },
  service:  { label: 'งานบริการ', color: 'warning', icon: '🔧' },
  finance:  { label: 'การเงิน', color: 'primary', icon: '🏦' },
  hr:       { label: 'HR', color: 'secondary', icon: '👤' },
  legal:    { label: 'กฎหมาย', color: 'danger', icon: '⚖️' },
}

// (v1.0.3295) แก้ช่องในแม่แบบหรือลบได้
const FORM = {
  icon: '📑', col: 'document_templates', nameOf: t => t.name || 'แม่แบบ',
  fields: [{ key: 'name', label: 'ชื่อแม่แบบ', required: true, wide: true }, { key: 'cat', label: 'หมวด', type: 'select', options: Object.fromEntries(Object.entries(TPL_CATS).map(([k, v]) => [k, v.icon ? `${v.icon} ${v.label}` : v.label])), required: true }, { key: 'fields', label: 'ช่องที่ต้องกรอก (บรรทัดละช่อง)', type: 'textarea', list: '\n', required: true }],
}

export default async function DocumentTemplatesPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let templates = []
  let catFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { templates = await listLive('document_templates', [], 'name', 'asc', 500) } catch (e) { templates = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = templates.filter(t => catFilter === 'all' || t.cat === catFilter)
    const totalUsage = templates.reduce((a, t) => a + (Number(t.usage) || 0), 0)
    const activeCount = templates.filter(t => t.active).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📑 Document Templates</div>
            <div class="page-subtitle">แม่แบบเอกสาร — สร้างเอกสารได้ในคลิกเดียว</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-tpl-btn">+ เพิ่มแม่แบบ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('📑 แม่แบบ', templates.length + ' แบบ', 'primary')}
          ${kpi('✅ ใช้งานอยู่', activeCount, 'success')}
          ${kpi('📊 สร้างเอกสารแล้ว', totalUsage.toLocaleString() + ' ครั้ง', 'secondary')}
        </div>

        <!-- Category filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${catFilter==='all'?'btn-primary':'btn-secondary'} cf-btn" data-c="all">ทั้งหมด</button>
          ${Object.entries(TPL_CATS).map(([k,v]) => `<button class="btn btn-xs ${catFilter===k?'btn-'+v.color:'btn-secondary'} cf-btn" data-c="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <!-- Template cards -->
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px, 100%),1fr));gap:12px">
          ${list.map(t => {
            const tc = TPL_CATS[t.cat]
            return `<div class="card" style="padding:14px${t.active?'':';opacity:0.6'}">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
                <div style="font-weight:700;font-size:0.87rem">${esc(t.name)}</div>
                <span class="badge badge-${tc?.color ?? 'secondary'}" style="font-size:0.6rem">${tc?.icon ?? ''} ${tc?.label ?? '-'}</span>
              </div>
              <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:8px">
                📊 ใช้ ${Number(t.usage) || 0} ครั้ง${t.usage > 0 ? ` · ล่าสุด ${timeAgo(t.lastUsed)}` : ''}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px">
                ${(t.fields || []).map(f => `<span style="font-size:0.62rem;background:var(--surface-2);padding:2px 6px;border-radius:3px;color:var(--text-muted)">${esc(f)}</span>`).join('')}
              </div>
              <div style="display:flex;gap:6px">
                <button class="btn btn-xs btn-primary use-btn" data-id="${t.id}" style="flex:1" ${t.active?'':'disabled'}>📄 สร้างเอกสาร</button>
                <button class="btn btn-xs btn-secondary toggle-btn" data-id="${t.id}">${t.active?'⏸':'▶️'}</button>
                ${editBtn(t.id)}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.cf-btn').forEach(b => b.addEventListener('click', () => { catFilter = b.dataset.c; renderPage() }))
    container.querySelectorAll('.toggle-btn').forEach(b => b.addEventListener('click', async () => {
      const t = templates.find(x => x.id === b.dataset.id)
      if (!t) return
      try {
        await updateDocData('document_templates', t.id, { active: !t.active })
        showToast(!t.active ? '▶️ เปิดใช้แล้ว' : '⏸ พักใช้แล้ว', 'primary')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.use-btn').forEach(b => b.addEventListener('click', () => {
      const t = templates.find(x => x.id === b.dataset.id); if (t) openUseModal(t)
    }))
    bindEdit(container, FORM, templates, loadData)
    document.getElementById('add-tpl-btn')?.addEventListener('click', openAddForm)
  }

  // (v1.0.1318) กรอกช่องแล้วได้เอกสารจริง (หัวบริษัท + ข้อมูล + ช่องเซ็นชื่อ) → พิมพ์ หรือ "บันทึกเป็น PDF" ในหน้าต่างพิมพ์
  // เดิมกดแล้วได้แค่ +1 จำนวนครั้งที่ใช้ ไม่มีเอกสารออกมาเลย · ช่องที่เว้นว่างพิมพ์เป็นเส้นจุดให้เขียนเอง
  function openUseModal(t) {
    const fields = Array.isArray(t.fields) ? t.fields : []
    openModal({
      title: '📄 ' + esc(t.name),
      size: 'md',
      body: `
        <div style="font-size:0.74rem;color:var(--text-muted);margin-bottom:10px">กรอกเท่าที่มี ช่องที่เว้นว่างจะพิมพ์เป็นเส้นจุดให้เขียนด้วยมือ · ในหน้าต่างพิมพ์เลือก "บันทึกเป็น PDF" เพื่อเก็บเป็นไฟล์ได้</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
        ${fields.map((f, i) => `<div class="input-group"><label class="input-label">${esc(f)}</label><input class="input" id="doc-f-${i}"></div>`).join('')}
      </div>`,
      confirmText: '🖨 พิมพ์ / บันทึก PDF',
      async onConfirm() {
        const values = fields.map((_, i) => document.getElementById('doc-f-' + i)?.value || '')
        printDocument(templateDocHtml(t, values), { title: esc(t.name || 'เอกสาร') })
        try {
          await updateDocData('document_templates', t.id, { usage: (Number(t.usage) || 0) + 1, lastUsed: new Date().toISOString() })
          await loadData()
        } catch { /* นับจำนวนครั้งไม่สำเร็จไม่เป็นไร เอกสารพิมพ์ไปแล้ว */ }
      }
    })
  }

  function openAddForm() {
    openModal({
      title: '+ เพิ่มแม่แบบ',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">ชื่อแม่แบบ *</label><input class="input" id="tp-name"></div>
        <div class="input-group"><label class="input-label">หมวด</label>
          <select class="input" id="tp-cat">${Object.entries(TPL_CATS).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">ช่องที่ต้องกรอก (คั่นด้วยจุลภาค)</label><input class="input" id="tp-fields" placeholder="ชื่อลูกค้า, รุ่นรถ, ราคา"></div>
      </div>`,
      async onConfirm() {
        const name = document.getElementById('tp-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
        const fields = (document.getElementById('tp-fields')?.value || '').split(',').map(s => s.trim()).filter(Boolean)
        try {
          await createDoc('document_templates', { name, cat:document.getElementById('tp-cat')?.value||'sales', usage:0, lastUsed:new Date().toISOString(), fields: fields.length ? fields : ['ข้อมูล'], active:true })
          showToast('✅ เพิ่มแม่แบบแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

