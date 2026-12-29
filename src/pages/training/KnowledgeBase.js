/**
 * Knowledge Base — คลังความรู้ภายใน
 * Route: /training/knowledge
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { navigate } from '../../core/router.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { timeAgo } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, createDoc, setDocData, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { faqOpen, faqRow, FAQ_CAT } from '../../utils/shopFaq.js'
import { parseLineUnknown } from '../../utils/lineUnknown.js'


const KB_CATS = {
  // (v1.0.2916) คำถามที่ลูกค้าถามบ่อย + คำตอบของร้าน (LINE/LAMI ตอบตามนี้ทันที)
  [FAQ_CAT]: { label: 'คำตอบของร้าน', color: 'success', icon: '🧠' },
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
  let asked = [], faqAll = false // (v1.0.2916)
  const boss = isManagerRole()
  // (v1.0.3323) ยอดอ่านกับ 👍 เก็บแยกรายคน (บทความแก้ได้เฉพาะผู้จัดการ เดิมพนักงานกด 👍 แล้วบันทึกไม่สำเร็จ)
  const uid = getState('user')?.uid || '', reads = new Map()
  const readKey = (id, u) => id + '_' + u
  async function markRead(a, patch) {
    if (!uid) return
    const k = readKey(a.id, uid), old = reads.get(k) || { articleId: a.id, userId: uid, views: 0, helpful: false }
    const next = { ...old, ...patch(old) }
    await setDocData('kb_reads', k, next)
    a.views += (next.views || 0) - (old.views || 0); a.helpful += Number(!!next.helpful) - Number(!!old.helpful)
    reads.set(k, next)
  }

  async function loadData() {
    loading = true
    try { articles = (await listDocs('kb_articles', [], 'views', 'desc', 500)).filter(a => !a.deleted) } catch (e) { articles = [] }
    reads.clear()
    try { for (const r of await listDocs('kb_reads', [], 'articleId', 'asc', 5000)) reads.set(readKey(r.articleId, r.userId), r) } catch (e) {}
    for (const a of articles) {
      const mine = [...reads.values()].filter(r => r.articleId === a.id)
      a.views = (Number(a.views) || 0) + mine.reduce((s, r) => s + (Number(r.views) || 0), 0)
      a.helpful = (Number(a.helpful) || 0) + mine.filter(r => r.helpful).length
    }
    if (boss) try { asked = parseLineUnknown((await listDocs('system_integrations', [], 'name', 'asc', 200)).find(i => i.id === 'line_unknown_questions')) } catch (e) { asked = [] } // เห็นเฉพาะเจ้าของโปรแกรม
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  // (v1.0.2916) ❓ คำถามที่ลูกค้าถามบ่อยแต่ร้านยังไม่ได้ตอบ → พิมพ์คำตอบหลายข้อแล้วกดบันทึกครั้งเดียว
  let open = []
  const drafts = {} // พิมพ์ค้างไว้แล้วกดกรอง/ค้นหา ข้อความไม่หาย
  function faqBox() {
    if (!boss) return ''
    open = faqOpen(articles, asked)
    if (!open.length) return ''
    const show = faqAll ? open : open.slice(0, 5)
    return `<div class="card faq-box">
      <div class="faq-head"><b>❓ ลูกค้าถามบ่อย ร้านยังไม่มีคำตอบ ${open.length} ข้อ</b><small>ตอบครั้งเดียว ทีมถามใน LINE หรือ LAMI ได้คำตอบเดียวกันทันที · เว้นว่างข้อที่ยังไม่ตอบได้</small></div>
      ${show.map((o, i) => `<label class="faq-row"><span>${escHtml(o.q)}${o.asked ? ' <em>ทีมถามมา</em>' : ''}</span><textarea class="input faq-in" id="faq-in-${i}" data-q="${escHtml(o.q)}" rows="1" placeholder="คำตอบของร้าน">${escHtml(drafts[o.q] || '')}</textarea></label>`).join('')}
      <div class="faq-foot"><button class="btn btn-primary" id="faq-save">💾 บันทึกคำตอบ</button>${open.length > show.length ? `<button class="btn btn-secondary" id="faq-more">ดูครบ ${open.length} ข้อ</button>` : ''}
        <button class="btn btn-secondary" id="faq-form">📄 ดาวน์โหลดแบบฟอร์ม</button><button class="btn btn-secondary" id="faq-throw">📥 โยนไฟล์ที่ตอบแล้ว</button></div>
    </div>`
  }
  async function saveFaq(btn) {
    const rows = [...container.querySelectorAll('.faq-in')].map(x => ({ q: x.dataset.q, a: x.value.trim() })).filter(x => x.a)
    if (!rows.length) { showToast('❗ พิมพ์คำตอบอย่างน้อย 1 ข้อ', 'error'); return }
    btn.disabled = true
    let ok = 0
    for (const r of rows) { try { await createDoc('kb_articles', faqRow(r.q, r.a, myName(), new Date().toISOString())); ok++; delete drafts[r.q] } catch (e) {} }
    showToast(ok === rows.length ? `🧠 จำแล้ว ${ok} ข้อ` : `⚠️ บันทึกได้ ${ok} จาก ${rows.length} ข้อ ลองกดอีกครั้ง`, ok === rows.length ? 'success' : 'error')
    if (ok) await loadData(); else btn.disabled = false
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = articles
      .filter(a => (catFilter === 'all' || a.cat === catFilter) && (search === '' || String(a.title || '').toLowerCase().includes(search) || String(a.content || a.excerpt || '').toLowerCase().includes(search)))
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
            <button class="btn btn-primary mgr-only" id="add-kb-btn">+ เขียนบทความ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('📚 บทความ', articles.length, 'primary')}
          ${kpi('👁 อ่านรวม', totalViews.toLocaleString() + ' ครั้ง', 'success')}
          ${kpi('🔥 ยอดนิยม', list[0] ? escHtml((list[0].title || '').slice(0, 22)) + '…' : '—', 'secondary')}
        </div>

        ${faqBox()}

        <!-- Search + filter -->
        <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
          <input class="input" id="search-input" placeholder="🔍 ค้นหาความรู้..." value="${__escA(search)}" style="width:240px;padding:8px 12px;font-size:0.85rem">
          <div style="display:flex;gap:4px;flex-wrap:wrap">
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
              <div class="mgr-only" style="display:flex;gap:6px;margin-top:8px">
                <button class="btn btn-xs btn-secondary kb-edit-btn" data-id="${escHtml(a.id)}">✏️ แก้ไข</button>
                <button class="btn btn-xs btn-danger kb-del-btn" data-id="${escHtml(a.id)}">🗑 ลบ</button>
              </div>
            </div>`
          }).join('')}
          ${list.length === 0 ? '<div style="text-align:center;color:var(--text-muted);padding:30px;font-size:0.85rem">🔍 ไม่พบบทความ — ลองคำค้นอื่น</div>' : ''}
        </div>
      </div>
    `)

    container.querySelector('#faq-save')?.addEventListener('click', e => saveFaq(e.currentTarget))
    container.querySelectorAll('.faq-in').forEach(x => x.addEventListener('input', () => { drafts[x.dataset.q] = x.value; x.style.height = 'auto'; x.style.height = x.scrollHeight + 2 + 'px' }))
    // (v1.0.2956) เอาคำถามไปให้คนอื่นช่วยตอบใน Excel แล้วโยนกลับ (หรือพิมพ์/เขียนมือแล้วถ่ายรูป)
    container.querySelector('#faq-throw')?.addEventListener('click', () => navigate('/ai/doc-reader'))
    container.querySelector('#faq-form')?.addEventListener('click', async () => {
      try { await (await import('../../utils/importExport.js')).exportToExcel(open.map(o => ({ 'คำถามที่ลูกค้าถามบ่อย': o.q, 'คำตอบของร้าน (ข้อไหนยังไม่รู้ เว้นว่างได้)': drafts[o.q] || '' })), 'คำถามที่ลูกค้าถามบ่อย.xlsx', 'คำถาม-คำตอบ'); showToast('📄 ตอบในไฟล์ แล้วกด "โยนไฟล์ที่ตอบแล้ว" ได้เลย', 'success') } catch (e) { showToast('ดาวน์โหลดไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
    })
    container.querySelector('#faq-more')?.addEventListener('click', () => {
      faqAll = true; renderPage()
    })
    document.getElementById('search-input')?.addEventListener('input', e => { search = e.target.value.toLowerCase(); renderPage() })
    container.querySelectorAll('.cf-btn').forEach(b => b.addEventListener('click', () => { catFilter = b.dataset.c; renderPage() }))
    container.querySelectorAll('.kb-card').forEach(c => c.addEventListener('click', async () => {
      const a = articles.find(x => x.id === c.dataset.id)
      if (!a) return
      try { await markRead(a, r => ({ views: (r.views || 0) + 1 })) } catch (e) {}
      const liked = !!reads.get(readKey(a.id, uid))?.helpful
      openModal({
        title: escHtml(a.title),
        size: 'md',
        body: `<div style="font-size:0.85rem;line-height:1.7;white-space:pre-line">
          <p>${escHtml(a.content || a.excerpt)}</p>
          <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--border);font-size:0.72rem;color:var(--text-muted)">
            ✍️ ${escHtml(a.author)} · 👁 ${a.views} ครั้ง · 👍 ${a.helpful} คนบอกว่ามีประโยชน์
          </div>
        </div>`,
        confirmText: liked ? '👍 คุณกดไว้แล้ว' : '👍 มีประโยชน์',
        async onConfirm() {
          if (liked) return
          try {
            await markRead(a, () => ({ helpful: true }))
            showToast('👍 ขอบคุณที่บอก', 'success')
            renderPage()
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
        deletedToast('kb_articles', a.id, loadData, '🗑 ลบบทความแล้ว')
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

