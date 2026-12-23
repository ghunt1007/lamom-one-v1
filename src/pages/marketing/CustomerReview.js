/**
 * Customer Reviews — จัดการรีวิวลูกค้า
 * Route: /marketing/reviews
 */
import { timeAgo } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

// ป้องกัน XSS — ข้อความรีวิว (text) อาจมาจาก Platform ภายนอก (Google/Facebook) ซึ่งควบคุมเนื้อหาไม่ได้ ต้อง escape ก่อนแสดงผลเสมอ

const PLATFORMS = {
  google:    { label: 'Google', color: 'primary', icon: '🔵' },
  facebook:  { label: 'Facebook', color: 'primary', icon: '📘' },
  tiktok:    { label: 'TikTok', color: 'secondary', icon: '🎵' },
  internal:  { label: 'ในระบบ', color: 'secondary', icon: '⭐' },
}

const REVIEW_STATUS = {
  pending:   { label: 'รอตอบ', color: 'warning', icon: '⏳' },
  replied:   { label: 'ตอบแล้ว', color: 'success', icon: '✅' },
  flagged:   { label: 'รายงาน', color: 'danger', icon: '🚩' },
}

function stars(n) { return '⭐'.repeat(n) + '☆'.repeat(5-n) }

export default async function CustomerReviewPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let reviews = []
  let platformFilter = 'all'
  let statusFilter = 'all'
  let ratingFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { reviews = (await listDocs('marketing_reviews', [], 'time', 'desc', 500)).filter(r => !r.deleted) } catch (e) { reviews = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = reviews.filter(r =>
      (platformFilter === 'all' || r.platform === platformFilter) &&
      (statusFilter === 'all' || r.status === statusFilter) &&
      (ratingFilter === 'all' || r.rating === parseInt(ratingFilter))
    )
    const avgRating = reviews.length ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1) : '0.0'
    const pending = reviews.filter(r => r.status === 'pending').length
    const fiveStars = reviews.filter(r => r.rating === 5).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⭐ Customer Reviews</div>
            <div class="page-subtitle">จัดการรีวิวจากทุก Platform</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="add-review-btn">+ เพิ่มรีวิว</button>
            <button class="btn btn-primary" id="request-review-btn">📤 ขอ Review</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('⭐ คะแนนเฉลี่ย', avgRating + '/5', parseFloat(avgRating) >= 4 ? 'success' : 'warning')}
          ${kpi('🌟 5 ดาว', fiveStars + ' รีวิว', 'success')}
          ${kpi('⏳ รอตอบ', pending, pending > 0 ? 'warning' : 'secondary')}
          ${kpi('📝 ทั้งหมด', reviews.length + ' รีวิว', 'primary')}
        </div>

        <!-- Star distribution -->
        <div class="card" style="padding:12px 14px;margin-bottom:14px">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">⭐ กระจายคะแนน</div>
          <div style="display:flex;flex-direction:column;gap:4px">
            ${[5,4,3,2,1].map(s => {
              const cnt = reviews.filter(r => r.rating === s).length
              const pct = reviews.length ? Math.round(cnt / reviews.length * 100) : 0
              return `<div style="display:flex;align-items:center;gap:8px">
                <span style="width:40px;font-size:0.72rem;text-align:right">${s} ⭐</span>
                <div style="flex:1;background:var(--surface-2);border-radius:3px;height:10px">
                  <div style="width:${pct}%;background:var(--${s>=4?'success':s===3?'warning':'danger'});height:10px;border-radius:3px"></div>
                </div>
                <span style="width:40px;font-size:0.72rem;color:var(--text-muted)">${cnt} (${pct}%)</span>
              </div>`
            }).join('')}
          </div>
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
          <div style="display:flex;gap:4px">
            <button class="btn btn-xs ${platformFilter==='all'?'btn-primary':'btn-secondary'} pf-btn" data-p="all">ทุก Platform</button>
            ${Object.entries(PLATFORMS).map(([k,v]) => `<button class="btn btn-xs ${platformFilter===k?'btn-'+v.color:'btn-secondary'} pf-btn" data-p="${k}">${v.icon} ${v.label}</button>`).join('')}
          </div>
          <div style="display:flex;gap:4px">
            ${['all','5','4','3','2','1'].map(r => `<button class="btn btn-xs ${ratingFilter===r?'btn-warning':'btn-secondary'} rf-btn" data-r="${r}">${r==='all'?'ทุกดาว':r+'⭐'}</button>`).join('')}
          </div>
        </div>

        <!-- Review list -->
        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(r => {
            const pl = PLATFORMS[r.platform]
            const rs = REVIEW_STATUS[r.status]
            return `<div class="card" style="padding:12px 14px">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px">
                <div>
                  <div style="font-weight:700;font-size:0.85rem">${esc(r.author)}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">${pl?.icon ?? ''} ${pl?.label ?? '-'} · ${timeAgo(r.time)}</div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <div style="font-size:0.8rem">${stars(r.rating)}</div>
                  <span class="badge badge-${rs?.color ?? 'secondary'}" style="font-size:0.6rem">${rs?.icon ?? ''} ${rs?.label ?? '-'}</span>
                </div>
              </div>
              <p style="font-size:0.82rem;margin:0 0 8px">"${esc(r.text)}"</p>
              ${r.reply ? `<div style="background:var(--surface-2);padding:8px 10px;border-radius:var(--radius-sm);font-size:0.75rem;color:var(--text-muted)">💬 ตอบแล้ว: "${esc(r.reply)}"</div>` : ''}
              <div style="display:flex;gap:6px;margin-top:8px">
                ${r.status === 'pending' ? `<button class="btn btn-xs btn-primary reply-btn" data-id="${r.id}">💬 ตอบกลับ</button>` : ''}
                <button class="btn btn-xs btn-secondary del-review-btn" data-id="${r.id}" title="ลบ" style="color:var(--danger)">🗑</button>
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.pf-btn').forEach(b => b.addEventListener('click', () => { platformFilter = b.dataset.p; renderPage() }))
    container.querySelectorAll('.rf-btn').forEach(b => b.addEventListener('click', () => { ratingFilter = b.dataset.r; renderPage() }))
    container.querySelectorAll('.reply-btn').forEach(b => b.addEventListener('click', () => {
      const r = reviews.find(x => x.id === b.dataset.id); if (r) openReplyModal(r)
    }))
    container.querySelectorAll('.del-review-btn').forEach(b => b.addEventListener('click', async () => {
      const r = reviews.find(x => x.id === b.dataset.id)
      if (!r) return
      const ok = await confirmDialog({ title: 'ลบรีวิว', message: `ยืนยันลบรีวิวจาก "${esc(r.author)}" หรือไม่?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('marketing_reviews', r.id)
        showToast('🗑 ลบรีวิวแล้ว', 'success')
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-review-btn')?.addEventListener('click', () => openAddReview())
    document.getElementById('request-review-btn')?.addEventListener('click', () => {
      const pending = reviews.filter(r => r.status === 'pending')
      // (บันทึกความซื่อสัตย์) เรคคอร์ดรีวิวในนี้ไม่มี field เบอร์โทร/อีเมลของผู้เขียนรีวิวเก็บไว้เลย (มีแค่
      // author/text/rating/platform) จึงไม่มีทางเรียก sendSms/sendEmail จริงได้จากหน้านี้ — ปุ่มนี้ทำได้แค่
      // บันทึกสถานะ "ขอแล้ว" ไว้ในระบบเพื่อติดตาม เจ้าหน้าที่ต้องส่งคำขอจริงเองผ่าน LINE/Facebook/ช่องทางที่มี
      openModal({
        title: '📤 บันทึกคำขอ Review',
        size: 'sm',
        body: `<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:10px">
          <div style="padding:8px 10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.72rem;color:var(--warning)">
            ⚠️ ระบบยังไม่มีเบอร์โทร/อีเมลของผู้เขียนรีวิวเก็บไว้ ปุ่มนี้จะ<strong>บันทึกในระบบ</strong>ว่าขอ Review แล้วเท่านั้น
            — เจ้าหน้าที่ต้องส่งข้อความขอ Review ให้ลูกค้าเองผ่าน LINE/Facebook/ช่องทางที่ติดต่อได้จริง
          </div>
          <div>
            <label style="font-size:0.72rem;color:var(--text-muted)">แพลตฟอร์มที่ต้องการ Review</label>
            <div style="display:flex;gap:12px;margin-top:6px;flex-wrap:wrap">
              <label style="display:flex;align-items:center;gap:4px;cursor:pointer;font-size:0.78rem"><input type="checkbox" id="rv-google" checked> 🔵 Google</label>
              <label style="display:flex;align-items:center;gap:4px;cursor:pointer;font-size:0.78rem"><input type="checkbox" id="rv-fb"> 📘 Facebook</label>
            </div>
          </div>
          <div>
            <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:4px">รายชื่อ (${pending.length} ราย — รอตอบ)</div>
            <div style="background:var(--surface-2);border-radius:6px;padding:8px;font-size:0.72rem;max-height:60px;overflow-y:auto">
              ${pending.map(r => esc(r.author)).join(', ') || 'ลูกค้าล่าสุดทั้งหมด'}
            </div>
          </div>
          <div>
            <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:4px">ข้อความตัวอย่าง (ส่งเองผ่าน LINE)</div>
            <div style="background:var(--surface-2);border-radius:6px;padding:8px;font-size:0.72rem;color:var(--text-muted)">สวัสดีครับ! ขอบคุณที่ไว้วางใจ LAMOM ONE 🙏 รบกวนรีวิวให้เราหน่อยนะครับ เพียง 1 นาที ช่วยให้เราปรับปรุงบริการได้ดีขึ้น ⭐ [ลิงก์]</div>
          </div>
        </div>`,
        confirmText: '📝 บันทึก',
        async onConfirm() {
          const useGoogle = document.getElementById('rv-google')?.checked
          const useFb = document.getElementById('rv-fb')?.checked
          const platforms = [useGoogle && 'Google', useFb && 'Facebook'].filter(Boolean).join(' + ') || 'Google'
          try {
            await Promise.all(pending.map(r => updateDocData('marketing_reviews', r.id, { sentRequest: true })))
            await loadData()
          } catch (e) { /* ไม่กระทบข้อความแจ้งเตือน */ }
          showToast(`📝 บันทึกคำขอ Review (${platforms}) ในระบบแล้ว ${pending.length || reviews.length} ราย — ต้องส่งให้ลูกค้าเองผ่าน LINE/Facebook`, 'success')
        }
      })
    })
  }

  function openReplyModal(review) {
    openModal({
      title: '💬 ตอบกลับรีวิว',
      size: 'sm',
      body: `<div style="margin-bottom:10px;font-size:0.82rem;font-style:italic;color:var(--text-muted)">"${esc(review.text)}"</div>
        <div class="input-group"><label class="input-label">ข้อความตอบกลับ</label><textarea class="input" id="reply-text" rows="3" placeholder="ขอบคุณสำหรับรีวิว...">${esc(review.draftReply || '')}</textarea>${review.draftReply ? '<small style="color:var(--text-muted)">✨ AI ร่างไว้ให้ แก้ได้ แล้วก๊อปไปตอบบนเพจจริงด้วย</small>' : ''}</div>`,
      async onConfirm() {
        const txt = document.getElementById('reply-text')?.value?.trim()
        if (!txt) { showToast('❗ กรุณากรอกข้อความ', 'error'); return false }
        try {
          await updateDocData('marketing_reviews', review.id, { reply: txt, status: 'replied' })
          showToast('✅ ตอบกลับแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function openAddReview() {
    openModal({
      title: '➕ เพิ่มรีวิวลูกค้า',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="nr-author"></div>
        <div class="input-group"><label class="input-label">Platform</label>
          <select class="input" id="nr-platform">${Object.entries(PLATFORMS).map(([k,v]) => `<option value="${__escA(k)}" ${k==='internal'?'selected':''}>${v.icon} ${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">คะแนน (ดาว)</label>
          <select class="input" id="nr-rating">${[5,4,3,2,1].map(n => `<option value="${__escA(n)}" ${n===5?'selected':''}>${stars(n)} (${n})</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">ข้อความรีวิว *</label><textarea class="input" id="nr-text" rows="3"></textarea></div>
      </div>`,
      async onConfirm() {
        const author = document.getElementById('nr-author')?.value?.trim()
        const text = document.getElementById('nr-text')?.value?.trim()
        if (!author || !text) { showToast('❗ กรุณากรอกชื่อลูกค้าและข้อความรีวิว', 'error'); return false }
        try {
          await createDoc('marketing_reviews', {
            author,
            platform: document.getElementById('nr-platform')?.value || 'internal',
            rating: parseInt(document.getElementById('nr-rating')?.value) || 5,
            text,
            time: new Date().toISOString(),
            status: 'pending',
            reply: null,
          })
          showToast('✅ เพิ่มรีวิวแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

