/**
 * Customer Satisfaction — ความพึงพอใจลูกค้า
 * Route: /quality/satisfaction
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { formatDate } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { lineMulticast } from '../../utils/socialApi.js'
import { listVoices, saveVoiceReply, addReview, REVIEW_PLATFORMS } from '../../utils/voiceLoad.js'
import { voiceStats, needsReply } from '../../utils/voiceRows.js'
import { pickReviewTargets, reviewMessage, isHttpsLink } from '../../utils/reviewRequest.js'

const REVIEW_LINK_KEY = 'lamom_review_link'

const MONTHS_SHORT = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']

function stars(score) {
  return Array.from({length:5}, (_,i) => `<span style="color:${i<score?'#f59e0b':'#334155'};font-size:1.1rem">★</span>`).join('')
}

// เดิม MONTHLY_SCORES เป็น array ตัวเลขคงที่ 6 เดือน (ม.ค.-มิ.ย.) ตายตัว ไม่เคยคำนวณจาก customer_reviews จริง
// ที่หน้านี้โหลดมาอยู่แล้วเลย — แก้ให้คำนวณคะแนนเฉลี่ยของ 6 เดือนล่าสุดจริง (นับถอยจากเดือนปัจจุบัน) จากรีวิวจริง
function computeMonthlyTrend(rvws) {
  const now = new Date()
  const months = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MONTHS_SHORT[d.getMonth()] })
  }
  return months.map(m => {
    const inMonth = rvws.filter(r => (r.date || '').slice(0, 7) === m.key)
    const avg = inMonth.length ? +(inMonth.reduce((a, r) => a + r.score, 0) / inMonth.length).toFixed(1) : 0
    return { label: m.label, avg, count: inMonth.length }
  })
}

export default async function CustomerSatisfactionPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let reviews = []
  let scoreFilter = 'all'
  // เปิดจากเมนูรีวิว (/marketing/reviews) = เริ่มที่รีวิว · หน้าเดียวกัน ตัวเลขเดียวกัน
  let srcFilter = location.pathname === '/marketing/reviews' ? 'review' : 'all'
  const inSrc = r => srcFilter === 'all' || (srcFilter === 'staff' ? !['csat', 'review'].includes(r.type) : r.type === srcFilter)
  let loading = true

  async function loadData() {
    loading = true
    // (v1.0.3265) รวมแบบสำรวจ CSAT + รีวิว + ที่พนักงานบันทึก เป็นชุดเดียวกับหน้าความเห็นลูกค้า
    try { reviews = (await listVoices()).filter(r => r.score != null).map(r => ({ ...r, customer: r.customerName, replied: r.responded })) } catch { reviews = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const pool = reviews.filter(inSrc)
    const list = pool.filter(r => scoreFilter === 'all' || +scoreFilter === r.score)
    const st = voiceStats(pool), avgScore = st.avg == null ? '—' : st.avg.toFixed(1), excellent = st.good, poor = st.bad, unreplied = st.toReply

    const scoreDist = [5,4,3,2,1].map(s => ({
      s, count: pool.filter(r => r.score === s).length,
      pct: pool.length ? Math.round(pool.filter(r => r.score === s).length / pool.length * 100) : 0
    }))

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⭐ ความพึงพอใจลูกค้า</div>
            <div class="page-subtitle">${st.split ? escHtml(st.split) : 'รวมแบบสำรวจ รีวิว และที่พนักงานบันทึก'}</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="add-review-btn">+ บันทึกรีวิว</button>
            <button class="btn btn-primary" id="request-review-btn">📩 ขอรีวิว</button>
          </div>
        </div>
        </section>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${[['all', 'ทุกช่องทาง'], ['csat', '📋 แบบสำรวจ'], ['review', '🌟 รีวิว'], ['staff', '✍️ พนักงานบันทึก']].map(([k, l]) => `<button class="btn btn-sm ${srcFilter === k ? 'btn-primary' : 'btn-secondary'} src-btn" data-k="${k}">${l}</button>`).join('')}</div>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('⭐ คะแนนเฉลี่ย', avgScore + ' / 5', 'warning')}
          ${kpi('😊 พอใจมาก (4-5)', excellent, 'success')}
          ${kpi('😞 ไม่พอใจ (1-2)', poor, poor > 0 ? 'danger' : 'secondary')}
          ${kpi('📬 รอตอบ', unreplied, unreplied > 0 ? 'warning' : 'secondary')}
        </div>

        <div style="display:grid;grid-template-columns:1fr 280px;gap:14px;margin-bottom:14px">
          <!-- Score distribution -->
          <div class="card" style="padding:14px">
            <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:12px">📊 การกระจายคะแนน</div>
            ${scoreDist.map(d => `
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
                <div style="width:28px;flex-shrink:0;white-space:nowrap;font-size:0.8rem;text-align:right;color:color-mix(in srgb, #f59e0b 62%, var(--text))">★${d.s}</div>
                <div style="flex:1;background:var(--surface-2);border-radius:3px;height:10px">
                  <div style="width:${d.pct}%;background:#f59e0b;height:10px;border-radius:3px"></div>
                </div>
                <div style="min-width:58px;flex-shrink:0;white-space:nowrap;font-size:0.75rem;text-align:right">${d.count} (${d.pct}%)</div>
              </div>
            `).join('')}
          </div>

          <!-- Monthly trend -->
          <div class="card" style="padding:14px">
            <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin-bottom:12px">📈 คะแนนรายเดือน</div>
            ${computeMonthlyTrend(pool).map(m => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border)">
                <span style="font-size:0.78rem">${m.label}</span>
                <div style="display:flex;align-items:center;gap:6px">
                  <div style="background:var(--surface-2);border-radius:3px;height:6px;width:80px">
                    <div style="width:${(m.avg/5*100).toFixed(0)}%;background:#f59e0b;height:6px;border-radius:3px"></div>
                  </div>
                  <span style="font-size:0.78rem;font-weight:700;color:color-mix(in srgb, #f59e0b 62%, var(--text))">${m.count ? m.avg : '—'}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Filter & Reviews -->
        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-xs ${scoreFilter==='all'?'btn-primary':'btn-secondary'} score-btn" data-s="all">ทั้งหมด</button>
          ${[5,4,3,2,1].map(s => `<button class="btn btn-xs ${scoreFilter==s?'btn-warning':'btn-secondary'} score-btn" data-s="${s}">${s}★</button>`).join('')}
        </div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(r => `
            <div class="card" style="padding:14px;--tone:${r.score>=4?'var(--success)':r.score<=2?'var(--danger)':'var(--warning)'}">
              <div style="display:flex;justify-content:space-between;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.87rem">${escHtml(r.customer)}</div>
                  <div style="font-size:0.7rem;color:var(--text-muted)">${r.model ? `🚗 ${escHtml(r.model)} · ` : ''}${escHtml(r.channel)} · ${formatDate(r.date)}</div>
                </div>
                <div style="text-align:right">
                  <div>${stars(r.score)}</div>
                  ${r.replied ? '<span style="font-size:0.62rem;color:var(--success)">✓ ตอบแล้ว</span>' : !needsReply(r) ? '' : '<span style="font-size:0.62rem;color:var(--warning)">⏳ รอตอบ</span>'}
                </div>
              </div>
              ${r.comment ? `<div style="font-size:0.83rem;font-style:italic;color:var(--text-muted);margin-bottom:10px">"${escHtml(r.comment)}"</div>` : ''}
              <div style="display:flex;gap:4px;margin-bottom:8px;flex-wrap:wrap">
                ${(r.tags||[]).map(t => `<span class="badge badge-secondary" style="font-size:0.62rem">${t}</span>`).join('')}
              </div>
              ${r.response ? `<div style="background:var(--surface-2);padding:8px 10px;border-radius:var(--radius-sm);font-size:0.78rem;margin-bottom:8px">💬 ${escHtml(r.response)}</div>` : ''}
              <div style="display:flex;gap:6px">${needsReply(r) ? `<button class="btn btn-xs btn-primary reply-btn" data-id="${r.id}">💬 ตอบรีวิว</button>` : ''}${r.type === 'review' ? `<button class="btn btn-xs btn-ghost del-rv-btn" data-id="${escHtml(r.id)}">🗑 ลบ</button>` : ''}</div>
            </div>
          `).join('')}
          ${!list.length ? `<div class="empty-state"><div class="empty-icon">⭐</div><div class="empty-title">ไม่มีรีวิว</div>${!reviews.length ? '<div class="empty-desc">กดปุ่ม "➕ บันทึกรีวิว" ด้านบนเพื่อลงรีวิวที่ลูกค้าให้ทางโทรศัพท์/โซเชียล</div>' : ''}</div>` : ''}
        </div>
      </div>
    `

    container.querySelectorAll('.src-btn').forEach(b => b.addEventListener('click', () => { srcFilter = b.dataset.k; renderPage() }))
    container.querySelectorAll('.del-rv-btn').forEach(b => b.addEventListener('click', async () => {
      const r = reviews.find(x => x.id === b.dataset.id)
      if (!r || !await confirmDialog({ title: 'ลบรีวิว', message: `ลบรีวิวของ "${escHtml(r.customer)}" ออกจากแอป? (รีวิวจริงบน Google/Facebook ไม่ถูกลบ)`, confirmText: 'ลบ', danger: true })) return
      try { await softDelete(r.src, r.id); deletedToast(r.src, r.id, loadData, '🗑 ลบแล้ว'); await loadData() } catch { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.score-btn').forEach(b => b.addEventListener('click', () => { scoreFilter = b.dataset.s; renderPage() }))
    document.getElementById('request-review-btn')?.addEventListener('click', openReviewRequest)
    container.querySelectorAll('.reply-btn').forEach(b => b.addEventListener('click', () => {
      const r = reviews.find(x => x.id === b.dataset.id); if (r) openReplyForm(r)
    }))
    document.getElementById('add-review-btn')?.addEventListener('click', openAddReviewForm)
  }

  // (v1.0.1148) ขอรีวิวทาง LINE จริง — ส่งถึงลูกค้าที่รับรถแล้วและเคยทัก LINE OA (ผู้จัดการ/การตลาด/เจ้าของเท่านั้น ตัวรับตรวจสิทธิ์อีกชั้น)
  async function openReviewRequest() {
    let customers = []
    try { customers = await listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 3000) } catch { customers = [] }
    let link = ''
    try { link = localStorage.getItem(REVIEW_LINK_KEY) || '' } catch { link = '' }
    // (v1.0.2590) ยังไม่เคยใส่ในเครื่องนี้ → ใช้ลิงก์รีวิวจากหน้าข้อมูลบริษัท
    if (!link) { try { link = String((await listDocs('company_profile', [], 'createdAt', 'asc', 10)).find(d => !d.deleted && /^https:\/\/\S+$/.test(String(d.reviewUrl || '')))?.reviewUrl || '') } catch { link = '' } }
    const count = days => pickReviewTargets(customers, reviews, { days }).length
    const { el, close } = openModal({
      title: '📩 ขอรีวิวจากลูกค้าทาง LINE',
      size: 'md',
      body: `
        <div class="input-group"><label class="input-label" for="rq-days">ลูกค้าที่รับรถภายใน</label>
          <select class="input" id="rq-days"><option value="30">30 วันล่าสุด</option><option value="60" selected>60 วันล่าสุด</option><option value="90">90 วันล่าสุด</option><option value="0">ทั้งหมด</option></select></div>
        <div id="rq-count" style="font-size:0.85rem;font-weight:700;margin:8px 0"></div>
        <div class="input-group"><label class="input-label" for="rq-link">ลิงก์หน้ารีวิว (เช่น ลิงก์รีวิว Google ของโชว์รูม)</label>
          <input class="input" id="rq-link" inputmode="url" placeholder="https://g.page/r/…/review" value="${escHtml(link)}"></div>
        <div class="input-group"><label class="input-label" for="rq-msg">ข้อความ</label>
          <textarea class="input" id="rq-msg" rows="6" maxlength="900"></textarea></div>
        <div style="font-size:0.72rem;color:var(--text-muted);margin-top:6px">ส่งเฉพาะลูกค้าที่รับรถแล้ว เคยทัก LINE OA ยังไม่มีรีวิว และยังไม่เคยถูกขอ · แต่ละคนถูกขอครั้งเดียว · นับเป็นโควตาข้อความของ LINE OA</div>`,
      footer: '<button class="btn btn-secondary" id="rq-cancel">ยกเลิก</button><button class="btn btn-primary" id="rq-send">📤 ส่ง LINE ขอรีวิว</button>',
    })
    const $ = q => el.querySelector(q)
    const days = () => Number($('#rq-days').value) || 0
    const paint = () => {
      const n = count(days())
      $('#rq-count').textContent = n ? `จะส่งถึง ${n.toLocaleString()} ราย` : 'ยังไม่มีลูกค้าที่เข้าเกณฑ์ในช่วงนี้'
      $('#rq-send').disabled = !n
    }
    const fillMsg = () => { $('#rq-msg').value = reviewMessage(isHttpsLink($('#rq-link').value) ? $('#rq-link').value : '') }
    fillMsg(); paint()
    $('#rq-days').addEventListener('change', paint)
    $('#rq-link').addEventListener('change', fillMsg)
    $('#rq-cancel').addEventListener('click', close)
    $('#rq-send').addEventListener('click', async e => {
      const btn = e.currentTarget
      const url = $('#rq-link').value.trim()
      if (url && !isHttpsLink(url)) { showToast('❗ ลิงก์ต้องขึ้นต้นด้วย https://', 'error'); return }
      const text = $('#rq-msg').value.trim()
      if (!text) { showToast('❗ พิมพ์ข้อความก่อนส่ง', 'error'); return }
      const targets = pickReviewTargets(customers, reviews, { days: days() })
      if (!targets.length) return
      btn.disabled = true; btn.textContent = '⏳ กำลังส่ง…'
      try {
        const r = await lineMulticast(targets.map(t => t.lineUserId), text)
        if (r.configured === false) { showToast('❗ ' + r.error, 'error'); btn.disabled = false; btn.textContent = '📤 ส่ง LINE ขอรีวิว'; return }
        try { if (url) localStorage.setItem(REVIEW_LINK_KEY, url) } catch { /* ข้าม */ }
        // ประทับว่าขอแล้ว (กันขอซ้ำ) — ถ้า LINE ล้มเหลวทั้งหมด ไม่ประทับ จะได้ลองใหม่ได้
        if ((r.sent ?? 0) > 0) {
          const at = new Date().toISOString()
          await Promise.all(targets.map(t => updateDocData('customers', t.id, { reviewAskedAt: at }).catch(() => null)))
          customers = customers.map(c => (targets.some(t => t.id === c.id) ? { ...c, reviewAskedAt: at } : c))
        }
        showToast(`📤 ส่งขอรีวิวแล้ว — สำเร็จ ${r.sent ?? 0} / ล้มเหลว ${r.failed ?? 0}${r.errors?.length ? ' (' + r.errors[0] + ')' : ''}`, (r.sent ?? 0) > 0 ? 'success' : 'error', 7000)
        close()
      } catch (err) { showToast('ส่งไม่สำเร็จ: ' + (err.message || ''), 'error', 6000); btn.disabled = false; btn.textContent = '📤 ส่ง LINE ขอรีวิว' }
    })
  }

  function openAddReviewForm() {
    const { el, close } = openModal({
      title: '➕ บันทึกรีวิวลูกค้า', size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:10px">
        <div class="input-group"><label class="input-label">ลูกค้า *</label><input class="input" id="rv-customer"><span class="input-error" id="rv-customer-e"></span></div>
        <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="rv-model"></div>
        <div class="input-group"><label class="input-label">ช่องทาง</label>
          <select class="input" id="rv-channel">${Object.entries(REVIEW_PLATFORMS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">คะแนน</label>
          <select class="input" id="rv-score"><option value="">— เลือกดาว —</option>${[5,4,3,2,1].map(s => `<option value="${s}">${s} ดาว</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">ความคิดเห็น</label><textarea class="input" id="rv-comment" rows="3"></textarea></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="rvc">ยกเลิก</button><button class="btn btn-primary" id="rvs">💾 บันทึก</button>`
    })
    el.querySelector('#rvc').addEventListener('click', close)
    el.querySelector('#rvs').addEventListener('click', async () => {
      const customer = el.querySelector('#rv-customer').value.trim()
      if (!customer) { el.querySelector('#rv-customer-e').textContent = 'กรุณาระบุ'; return }
      if (!el.querySelector('#rv-score').value) { showToast('❗ เลือกจำนวนดาวก่อนบันทึก', 'error'); return }
      const btn = el.querySelector('#rvs'); btn.disabled = true; btn.innerHTML = '<span class="spinner spinner-sm"></span>'
      try {
        await addReview({ author: customer, platform: el.querySelector('#rv-channel').value, rating: Number(el.querySelector('#rv-score').value), text: el.querySelector('#rv-comment').value.trim(), model: el.querySelector('#rv-model').value.trim() })
        showToast('✅ บันทึกรีวิวแล้ว', 'success')
        close(); await loadData()
      } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openReplyForm(r) {
    openModal({
      title: `💬 ตอบรีวิว — ${escHtml(r.customer)}`,
      size: 'sm',
      body: `
        <div style="padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);margin-bottom:12px;font-size:0.82rem;font-style:italic">"${escHtml(r.comment)}"</div>
        <div class="input-group"><label class="input-label">ข้อความตอบกลับ *</label>
          <textarea class="input" id="reply-text" rows="4" placeholder="ขอบคุณที่ใช้บริการ...">${escHtml(r.draft || '')}</textarea>
          ${r.draft ? '<div style="font-size:0.74rem;color:var(--text-muted);margin-top:4px">✨ AI ร่างไว้ให้ แก้ได้ก่อนบันทึก</div>' : ''}
        </div>
        <div style="font-size:0.76rem;color:var(--text-muted)">บันทึกในแอปแล้วคัดลอกข้อความให้ ไปวางตอบบน Google/Facebook ได้เลย</div>
      `,
      async onConfirm() {
        const text = document.getElementById('reply-text')?.value?.trim()
        if (!text) { showToast('❗ กรุณากรอกข้อความ', 'error'); return false }
        try { await saveVoiceReply(r, text) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        await navigator.clipboard?.writeText(text).catch(() => {})
        showToast(`✅ ตอบรีวิว ${r.customer} แล้ว!`, 'success'); await loadData()
      }
    })
  }

  await loadData()
}

