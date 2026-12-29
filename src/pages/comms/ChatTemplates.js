/**
 * Chat Templates — ข้อความตอบกลับสำเร็จรูป
 * Route: /comms/templates
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { copyText } from '../../utils/copyText.js'
import { listLive, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

const TPL_CATS = {
  greeting: { label: 'ทักทาย', color: 'primary', icon: '👋' },
  product:  { label: 'ข้อมูลสินค้า', color: 'success', icon: '🚗' },
  price:    { label: 'ราคา/โปร', color: 'warning', icon: '💰' },
  booking:  { label: 'นัดหมาย', color: 'secondary', icon: '📅' },
  after:    { label: 'หลังการขาย', color: 'danger', icon: '🔧' },
}

export default async function ChatTemplatesPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let templates = []
  let loading = true
  let catFilter = 'all'
  let search = ''

  async function loadData() {
    loading = true
    try { templates = await listLive('chat_templates', [], 'usage', 'desc', 200) } catch (e) { templates = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = templates.filter(t =>
      (catFilter === 'all' || t.cat === catFilter) &&
      (search === '' || t.title.toLowerCase().includes(search) || t.text.toLowerCase().includes(search))
    )
    const totalUsage = templates.reduce((a, t) => a + (Number(t.usage) || 0), 0)

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📋 ข้อความสำเร็จรูป</div>
            <div class="page-subtitle">กดใช้ได้จากหน้าแชต · พิมพ์ [ชื่อ] ตรงที่อยากให้ใส่ชื่อลูกค้า</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-tpl-btn">+ เพิ่มข้อความ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('💬 ข้อความ', templates.length, 'primary')}
          ${kpi('📊 ใช้งานรวม', totalUsage.toLocaleString() + ' ครั้ง', 'success')}
          ${kpi('🏆 ยอดนิยม', escHtml([...templates].sort((a,b)=>b.usage-a.usage)[0]?.title || '—'), 'secondary')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
          <input class="input" id="search-input" placeholder="ค้นหา..." value="${__escA(search)}" style="width:180px;padding:6px 10px;font-size:16px">
          <div style="display:flex;gap:4px">
            <button class="btn btn-xs ${catFilter==='all'?'btn-primary':'btn-secondary'} cf-btn" data-c="all">ทั้งหมด</button>
            ${Object.entries(TPL_CATS).map(([k,v]) => `<button class="btn btn-xs ${catFilter===k?'btn-'+v.color:'btn-secondary'} cf-btn" data-c="${k}">${v.icon} ${v.label}</button>`).join('')}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px, 100%),1fr));gap:12px">
          ${list.map(t => {
            const tc = TPL_CATS[t.cat]
            return `<div class="card" style="padding:14px;display:flex;flex-direction:column">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
                <div style="font-weight:700;font-size:0.85rem">${escHtml(t.title)}</div>
                <span class="badge badge-${tc?.color ?? 'secondary'}" style="font-size:0.6rem;white-space:nowrap">${tc?.icon ?? ''} ${tc?.label ?? '-'}</span>
              </div>
              <div style="font-size:0.76rem;color:var(--text-muted);line-height:1.5;flex:1;margin-bottom:10px">${escHtml(t.text)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span style="font-size:0.65rem;color:var(--text-muted)">📊 ใช้ ${t.usage} ครั้ง</span>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-xs btn-ghost del-btn" data-id="${t.id}" aria-label="ลบ" style="color:var(--danger)">🗑</button>
                  <button class="btn btn-xs btn-secondary edit-btn" data-id="${t.id}" aria-label="แก้ไข">✏️</button>
                  <button class="btn btn-xs btn-primary copy-btn" data-id="${t.id}">📋 คัดลอก</button>
                </div>
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `)

    document.getElementById('search-input')?.addEventListener('input', e => { search = e.target.value.toLowerCase(); renderPage() })
    container.querySelectorAll('.cf-btn').forEach(b => b.addEventListener('click', () => { catFilter = b.dataset.c; renderPage() }))
    container.querySelectorAll('.copy-btn').forEach(b => b.addEventListener('click', async () => {
      const t = templates.find(x => x.id === b.dataset.id)
      if (!t) return
      copyText(t.text, '📋 คัดลอกแล้ว วางในแชตได้เลย')
      try {
        await updateDocData('chat_templates', t.id, { usage: (Number(t.usage) || 0) + 1 })
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.edit-btn').forEach(b => b.addEventListener('click', () => {
      const t = templates.find(x => x.id === b.dataset.id); if (t) openEditForm(t)
    }))
    container.querySelectorAll('.del-btn').forEach(b => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'ลบข้อความ', message: 'ลบข้อความสำเร็จรูปนี้?', confirmText: 'ลบ', danger: true })) return
      try { await softDelete('chat_templates', b.dataset.id) } catch { return showToast('ลบไม่สำเร็จ', 'error') }
      deletedToast('chat_templates', b.dataset.id, loadData)
      await loadData()
    }))
    document.getElementById('add-tpl-btn')?.addEventListener('click', () => openEditForm())
  }

  function openEditForm(t = null) {
    openModal({
      title: t ? '✏️ แก้ไขข้อความ' : '+ เพิ่มข้อความ',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">ชื่อ *</label><input class="input" id="ct-title" value="${escHtml(t?.title||'')}"></div>
        <div class="input-group"><label class="input-label">หมวด</label>
          <select class="input" id="ct-cat">${keepOpt(t?.cat, Object.keys(TPL_CATS))}${Object.entries(TPL_CATS).map(([k,v])=>`<option value="${__escA(k)}" ${t?.cat===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">ข้อความ</label><textarea class="input" id="ct-text" rows="4">${escHtml(t?.text||'')}</textarea></div>
      </div>`,
      async onConfirm() {
        const title = document.getElementById('ct-title')?.value?.trim()
        if (!title) { showToast('❗ กรุณากรอกชื่อ', 'error'); return false }
        const text = document.getElementById('ct-text')?.value?.trim() || ''
        if (!text) { showToast('❗ ใส่ข้อความ', 'error'); return false }
        const cat = document.getElementById('ct-cat')?.value || 'greeting'
        try {
          if (t) await updateDocData('chat_templates', t.id, { title, text, cat })
          else await createDoc('chat_templates', { cat, title, text, usage: 0 })
          showToast('✅ บันทึกข้อความแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

