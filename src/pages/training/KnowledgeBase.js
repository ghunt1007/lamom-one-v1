/**
 * Knowledge Base — คลังความรู้ภายใน
 * Route: /training/knowledge
 */
import { keepOpt } from '../../utils/keepOpt.js'
import { timeAgo } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'


const KB_CATS = {
  product: { label: 'ผลิตภัณฑ์/รถ', color: 'primary', icon: '🚗' },
  sales:   { label: 'งานขาย', color: 'success', icon: '💼' },
  service: { label: 'งานช่าง', color: 'warning', icon: '🔧' },
  system:  { label: 'ใช้งานระบบ', color: 'secondary', icon: '💻' },
  policy:  { label: 'นโยบาย/HR', color: 'danger', icon: '📜' },
  // (v1.0.2505) บทความที่หน้า 📥 โยนเอกสารให้ AI สร้างให้ (LAMI ใช้ตอบ)
  'ai-doc': { label: 'AI อ่านจากเอกสาร', color: 'primary', icon: '📥' },
}

export default async function KnowledgeBasePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let articles = []
  let catFilter = 'all'
  let search = ''
  let loading = true

  async function loadData() {
    loading = true
    try { articles = (await listDocs('kb_articles', [], 'views', 'desc', 500)).filter(a => !a.deleted) } catch (e) { articles = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = articles
      .filter(a => (catFilter === 'all' || a.cat === catFilter) && (search === '' || a.title.toLowerCase().includes(search) || a.excerpt.toLowerCase().includes(search)))
      .sort((a, b) => b.views - a.views)
    const totalViews = articles.reduce((a, x) => a + x.views, 0)

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📚 Knowledge Base</div>
            <div class="page-subtitle">คลังความรู้ภายใน — ค้นหาคำตอบได้เอง</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-kb-btn">+ เขียนบทความ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('📚 บทความ', articles.length, 'primary')}
          ${kpi('👁 อ่านรวม', totalViews.toLocaleString() + ' ครั้ง', 'success')}
          ${kpi('🔥 ยอดนิยม', list[0] ? escHtml((list[0].title || '').slice(0, 22)) + '…' : '—', 'secondary')}
        </div>

        <!-- Search + filter -->
        <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
          <input class="input" id="search-input" placeholder="🔍 ค้นหาความรู้..." value="${__escA(search)}" style="width:240px;padding:8px 12px;font-size:0.85rem">
          <div style="display:flex;gap:4px">
            <button class="btn btn-xs ${catFilter==='all'?'btn-primary':'btn-secondary'} cf-btn" data-c="all">ทั้งหมด</button>
            ${Object.entries(KB_CATS).map(([k,v]) => `<button class="btn btn-xs ${catFilter===k?'btn-'+v.color:'btn-secondary'} cf-btn" data-c="${k}">${v.icon} ${v.label}</button>`).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${list.map(a => {
            const kc = KB_CATS[a.cat]
            return `<div class="card kb-card" data-id="${a.id}" style="padding:14px;cursor:pointer;--tone:var(--${kc?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div style="font-weight:700;font-size:0.88rem">${escHtml(a.title)}</div>
                <span class="badge badge-${kc?.color ?? 'secondary'}" style="font-size:0.6rem;white-space:nowrap">${kc?.icon ?? ''} ${kc?.label ?? '-'}</span>
              </div>
              <div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:8px;line-height:1.5">${escHtml(a.excerpt)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.66rem;color:var(--text-muted)">
                <span>✍️ ${escHtml(a.author)} · อัปเดต ${timeAgo(a.updated)}</span>
                <span>👁 ${a.views} · 👍 ${a.helpful}</span>
              </div>
              <div style="display:flex;gap:6px;margin-top:8px">
                <button class="btn btn-xs btn-secondary kb-edit-btn" data-id="${escHtml(a.id)}">✏️ แก้ไข</button>
                <button class="btn btn-xs btn-danger kb-del-btn" data-id="${escHtml(a.id)}">🗑 ลบ</button>
              </div>
            </div>`
          }).join('')}
          ${list.length === 0 ? '<div style="text-align:center;color:var(--text-muted);padding:30px;font-size:0.85rem">🔍 ไม่พบบทความ — ลองคำค้นอื่น</div>' : ''}
        </div>
      </div>
    `)

    document.getElementById('search-input')?.addEventListener('input', e => { search = e.target.value.toLowerCase(); renderPage() })
    container.querySelectorAll('.cf-btn').forEach(b => b.addEventListener('click', () => { catFilter = b.dataset.c; renderPage() }))
    container.querySelectorAll('.kb-card').forEach(c => c.addEventListener('click', async () => {
      const a = articles.find(x => x.id === c.dataset.id)
      if (!a) return
      a.views++
      try { await updateDocData('kb_articles', a.id, { views: a.views }) } catch (e) {}
      openModal({
        title: escHtml(a.title),
        size: 'md',
        body: `<div style="font-size:0.85rem;line-height:1.7;white-space:pre-line">
          <p>${escHtml(a.content || a.excerpt)}</p>
          <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--border);font-size:0.72rem;color:var(--text-muted)">
            ✍️ ${escHtml(a.author)} · 👁 ${a.views} ครั้ง · 👍 ${a.helpful} คนบอกว่ามีประโยชน์
          </div>
        </div>`,
        confirmText: '👍 มีประโยชน์',
        async onConfirm() {
          try {
            await updateDocData('kb_articles', a.id, { helpful: a.helpful + 1 })
            showToast('👍 ขอบคุณสำหรับ feedback!', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
      renderPage()
    }))
    container.querySelectorAll('.kb-edit-btn').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation()
      const a = articles.find(x => x.id === b.dataset.id)
      if (a) openEditKb(a)
    }))
    container.querySelectorAll('.kb-del-btn').forEach(b => b.addEventListener('click', async e => {
      e.stopPropagation()
      const a = articles.find(x => x.id === b.dataset.id)
      if (!a) return
      const ok = await confirmDialog({ title: '🗑 ลบบทความ', message: `ต้องการลบบทความ "${a.title}" ใช่หรือไม่?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('kb_articles', a.id)
        showToast('🗑 ลบบทความแล้ว', 'success')
        await loadData()
      } catch (e2) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-kb-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ เขียนบทความใหม่',
        size: 'md',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">หัวข้อ *</label><input class="input" id="kb-title"></div>
          <div class="input-group"><label class="input-label">หมวด</label>
            <select class="input" id="kb-cat">${Object.entries(KB_CATS).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">เนื้อหา *</label><textarea class="input" id="kb-content" rows="5"></textarea></div>
        </div>`,
        async onConfirm() {
          const title = document.getElementById('kb-title')?.value?.trim()
          const content = document.getElementById('kb-content')?.value?.trim()
          if (!title || !content) { showToast('❗ กรอกหัวข้อและเนื้อหา', 'error'); return }
          try {
            await createDoc('kb_articles', { title, cat:document.getElementById('kb-cat')?.value||'system', author: myName(), views:0, helpful:0, updated:new Date().toISOString(), content, excerpt:content.slice(0,120)+(content.length>120?'…':'') })
            showToast('📚 เผยแพร่บทความแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    })
  }

  function openEditKb(a) {
    openModal({
      title: '✏️ แก้ไขบทความ',
      size: 'md',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">หัวข้อ *</label><input class="input" id="kb-e-title" value="${escHtml(a.title)}"></div>
        <div class="input-group"><label class="input-label">หมวด</label>
          <select class="input" id="kb-e-cat">${keepOpt(a.cat, Object.keys(KB_CATS))}${Object.entries(KB_CATS).map(([k,v])=>`<option value="${__escA(k)}" ${a.cat===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">เนื้อหา *</label><textarea class="input" id="kb-e-content" rows="5">${escHtml(a.content || a.excerpt)}</textarea></div>
      </div>`,
      async onConfirm() {
        const title = document.getElementById('kb-e-title')?.value?.trim()
        const content = document.getElementById('kb-e-content')?.value?.trim()
        if (!title || !content) { showToast('❗ กรอกหัวข้อและเนื้อหา', 'error'); return false }
        try {
          await updateDocData('kb_articles', a.id, { title, cat: document.getElementById('kb-e-cat')?.value || a.cat, content, excerpt: content.slice(0,120)+(content.length>120?'…':'') })
          showToast('✅ บันทึกการแก้ไขแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

