/**
 * AI Lead Scoring — จัดอันดับ Lead อัตโนมัติ
 * Route: /ai/lead-scoring
 */
import { sellerView } from '../../utils/sellerView.js'
import { callLink } from '../../utils/callLink.js'
import { formatCurrency, timeAgo } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, on } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { watchDocs, listLive } from '../../core/db.js'
import { analyzeCustomer, isAiEnabled } from '../../utils/ai.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { heuristicScore, sourceConversion } from '../../utils/leadScore.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'

// คะแนนเบื้องต้นจากข้อมูลจริงที่มี (ไม่เรียก AI อัตโนมัติทุก Lead เพราะจะแพง/ช้าเกินไปตอนโหลดหน้า)
// ต้องกด "🤖 วิเคราะห์เจาะลึก" ต่อ Lead ที่สนใจจริงๆถึงจะเรียก Gemini ผ่าน analyzeCustomer() — สูตรอยู่ใน utils/leadScore.js
export { heuristicScore }

function tier(score) {
  if (score >= 80) return { label: 'Hot 🔥', color: 'danger', action: 'โทรปิดดีลวันนี้!' }
  if (score >= 60) return { label: 'Warm ☀️', color: 'warning', action: 'นัด Test Drive / ส่งข้อเสนอ' }
  if (score >= 40) return { label: 'Cool 🌤', color: 'primary', action: 'ส่งข้อมูล + ติดตามสัปดาห์นี้' }
  return { label: 'Cold ❄️', color: 'secondary', action: 'ใส่ Nurture campaign' }
}

export default async function LeadScoringPage(container) {
  const myGen = container.__routerGen
  let leads = []
  const aiResults = {} // customerId -> { score, reason, nextAction } จาก analyzeCustomer() แบบ on-demand

  container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`

  const see = await sellerView()
  if (container.__routerGen !== myGen) return

  // Real-time: ลูกค้าที่ยังเป็น lead/pp — ไม่มีช่องค้นหาในหน้านี้จึงไม่ต้องกันโฟกัส
  let unsubLeads = () => {}
  let leadConv = null
  // (v1.0.2119) งานขายจริง (ไฟแนนซ์/ใบเสนอ/ทดลองขับ/รถเทิร์น) ปรับคะแนน — โหลดครั้งเดียว ไม่ได้ = คะแนนแบบเดิม
  let sales = null
  Promise.all([['finance_applications', 'submittedDate'], ['quotations', 'createdDate'], ['test_drives', 'date'], ['trade_ins', 'date']].map(([col, o]) => listLive(col, companyScopeFilters(), o, 'desc', 1500).catch(() => null)))
    .then(([finApps, quotes, testDrives, tradeIns]) => {
      if (container.__routerGen !== myGen) return
      sales = { finApps: finApps || undefined, quotes: quotes || undefined, testDrives: testDrives || undefined, tradeIns: tradeIns || undefined }
      if (leads.length) renderPage()
    })
  function startWatchLeads() {
    unsubLeads()
    unsubLeads = watchDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500, rows => {
      if (container.__routerGen !== myGen) { unsubLeads(); return }
      try { leadConv = sourceConversion(rows.filter(c => !c.deleted)) } catch { leadConv = null }
      leads = rows.filter(c => !c.deleted && see(c.assignedTo, c) && (c.stage === 'lead' || c.stage === 'pp') && c.status !== 'lost' && !c.isLost)
      renderPage()
    })
  }
  startWatchLeads()
  const offCompanyFilter = on('activeCompanyFilter', startWatchLeads)

  function renderPage() {
    const scored = leads.map(l => ({ ...l, ...heuristicScore(l, Date.now(), { conv: leadConv, sales }) }))
    const sorted = [...scored].sort((a, b) => b.score - a.score)
    const hot = scored.filter(l => l.score >= 80).length
    const pipeline = scored.filter(l => l.score >= 60).reduce((a, l) => a + (l.budget || 0), 0)
    const avgScore = scored.length ? Math.round(scored.reduce((a, l) => a + l.score, 0) / scored.length) : 0

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🤖 AI Lead Scoring</div>
            <div class="page-subtitle">จัดอันดับ Lead จากข้อมูลจริง — โฟกัสที่คนพร้อมซื้อ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="factors-btn">⚙️ เกณฑ์คะแนน</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🔥 ลีดร้อน', hot, hot > 0 ? 'danger' : 'secondary')}
          ${kpi('💰 มูลค่าลีดอุ่นขึ้นไป', formatCurrency(pipeline), 'success')}
          ${kpi('📊 คะแนนเฉลี่ย', avgScore, avgScore >= 60 ? 'success' : 'warning')}
          ${kpi('🧲 Leads ทั้งหมด', leads.length, 'primary')}
        </div>

        ${leadConv ? `<div class="card" id="ls-conv" style="padding:12px 14px;margin-bottom:14px">
          <div class="dash-h" style="font-weight:800;margin-bottom:6px"><span class="fx-chip fx-chip-sm">📈</span> ช่องทางไหนปิดได้จริง <small style="font-weight:500;color:var(--text-muted)">ลูกค้าที่เข้ามา 1–12 เดือนก่อน · ร้านเฉลี่ย ${Math.round(leadConv.overall * 100)}% · ใช้ปรับคะแนนให้แล้ว</small></div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px">${[...leadConv.bySource.values()].sort((a, b) => b.rate - a.rate).slice(0, 12).map(r => `<div style="padding:6px 10px;border-radius:10px;background:var(--surface-2);min-width:0"><div style="font-size:0.72rem;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${escHtml(r.label)}">${escHtml(r.label)}</div><div style="font-weight:800;color:var(--${r.rate >= leadConv.overall ? 'success' : 'warning'})">${Math.round(r.rate * 100)}% <small style="font-weight:500;color:var(--text-muted)">${r.won}/${r.n} ราย</small></div></div>`).join('')}</div>
        </div>` : ''}
        ${!sorted.length ? `<div class="empty-state" style="padding:48px"><div class="empty-icon">🧲</div><div class="empty-title">ยังไม่มี Lead ในระบบ</div><div class="empty-desc">Lead ใหม่จากหน้าลูกค้าจะขึ้นที่นี่อัตโนมัติ</div></div>` : ''}

        <div style="display:flex;flex-direction:column;gap:10px">
          ${sorted.map((l, i) => {
            const t = tier(l.score)
            const ai = aiResults[l.id]
            const name = `${l.firstName || ''} ${l.lastName || ''}`.trim() || l.name || 'ไม่ระบุชื่อ'
            return `<div class="card" style="padding:13px 14px;--tone:var(--${t.color})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
                <div style="display:flex;gap:10px;align-items:center">
                  <div style="width:46px;height:46px;border-radius:50%;background:var(--${t.color})22;border:2px solid var(--${t.color});display:flex;align-items:center;justify-content:center;font-weight:900;font-size:0.95rem;color:var(--${t.color === 'secondary' ? 'text-2' : t.color})">${ai?.score ?? l.score}</div>
                  <div>
                    <div style="font-weight:700;font-size:0.88rem">${i===0?'👑 ':''}${escHtml(name)} <span style="font-size:0.74rem;color:var(--text-muted)">${l.phone ? callLink(l.phone, name) : '📞 -'}</span></div>
                    <div style="font-size:0.72rem;color:var(--text-muted)">🚗 ${escHtml(l.interestedModel || 'ยังไม่ระบุรุ่น')} · เพิ่มเมื่อ ${timeAgo(l.createdAt)}</div>
                  </div>
                </div>
                <span class="badge badge-${t.color}" style="font-size:0.65rem">${t.label}</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px">
                ${l.signals.map(s => `<span style="font-size:0.62rem;background:var(--surface-2);padding:2px 7px;border-radius:10px;color:var(--text-muted)">✓ ${escHtml(s)}</span>`).join('')}
              </div>
              ${ai ? `<div style="font-size:0.74rem;color:var(--text-2);background:var(--primary-dim);padding:8px 10px;border-radius:8px;margin-bottom:8px">🤖 ${escHtml(ai.reason || '')}${ai.nextAction ? ' — ' + escHtml(ai.nextAction) : ''}</div>` : ''}
              <div style="display:flex;justify-content:space-between;align-items:center">
                <div style="font-size:0.73rem;color:var(--${t.color === 'secondary' ? 'text-2' : t.color})">แนะนำ: <strong>${escHtml(ai?.nextAction || t.action)}</strong></div>
                <div style="display:flex;gap:6px">
                  <button class="btn btn-xs btn-secondary ai-analyze-btn" data-id="${l.id}">🤖 วิเคราะห์เจาะลึก</button>
                  <button class="btn btn-xs btn-primary action-btn" data-id="${l.id}">📞 ดำเนินการ</button>
                </div>
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    document.getElementById('factors-btn')?.addEventListener('click', () => {
      openModal({
        title: '⚙️ เกณฑ์การให้คะแนนเบื้องต้น',
        size: 'sm',
        body: `<div style="display:flex;flex-direction:column;gap:6px;font-size:0.82rem">
          <p>คะแนนพื้นฐานมาจากสถานะลูกค้า (VIP/Hot/Warm/Cold) บวกคะแนนเสริมถ้าระบุรถที่สนใจและงบประมาณไว้แล้ว</p>
          <p style="color:var(--text-muted)">กด "🤖 วิเคราะห์เจาะลึก" ต่อรายเพื่อให้ AI วิเคราะห์โอกาสปิดดีลจากข้อมูลจริงแบบละเอียดขึ้น</p>
        </div>`,
        onConfirm() {}
      })
    })
    container.querySelectorAll('.action-btn').forEach(b => b.addEventListener('click', () => {
      navigate('/crm/customers')
    }))
    container.querySelectorAll('.ai-analyze-btn').forEach(b => b.addEventListener('click', async () => {
      if (!isAiEnabled()) { showToast('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้ AI วิเคราะห์', 'warning'); return }
      const l = leads.find(x => x.id === b.dataset.id)
      if (!l) return
      b.disabled = true; b.innerHTML = '<span class="spinner spinner-sm"></span>'
      try {
        const result = await analyzeCustomer({
          name: `${l.firstName || ''} ${l.lastName || ''}`.trim() || 'ลูกค้า',
          interestedIn: l.interestedModel, source: l.source, budget: l.budget,
        })
        if (container.__routerGen !== myGen) return
        if (result) { aiResults[l.id] = result; renderPage() }
        else { showToast('AI วิเคราะห์ไม่สำเร็จ', 'error'); b.disabled = false; b.innerHTML = '🤖 วิเคราะห์เจาะลึก' }
      } catch {
        // เดิม catch แค่ toast อย่างเดียว ไม่รีเซ็ตปุ่ม/spinner กลับ ทำให้ปุ่มค้าง disabled+spinner ตลอดไปถ้า
        // analyzeCustomer() throw (เช่น proxy error/network) — ต้องรีเซ็ตกลับให้กดใหม่ได้เหมือนกรณี AI วิเคราะห์ไม่สำเร็จ
        showToast('AI วิเคราะห์ไม่สำเร็จ', 'error')
        b.disabled = false; b.innerHTML = '🤖 วิเคราะห์เจาะลึก'
      }
    }))
  }

  return function cleanupLeadScoring() { unsubLeads(); offCompanyFilter() }
}

