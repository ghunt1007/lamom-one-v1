import { keepOpt } from '../../utils/keepOpt.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData, getSalesData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { avgIncomePerCar, campaignRoiPct } from '../../utils/campaignRoi.js'

const CAMPAIGN_TYPES = {
  social:   { label: 'Social Media', icon: '📱', color: 'primary' },
  line:     { label: 'LINE Broadcast', icon: '💚', color: 'success' },
  email:    { label: 'Email', icon: '📧', color: 'accent' },
  sms:      { label: 'SMS', icon: '💬', color: 'warning' },
  event:    { label: 'Event / ออกบูธ', icon: '🎪', color: 'accent' },
  google:   { label: 'Google Ads', icon: '🔍', color: 'danger' },
}

const CAMPAIGN_STATUS = {
  draft:    { label: 'ฉบับร่าง', color: 'primary' },
  planned:  { label: 'วางแผนแล้ว', color: 'primary' },
  active:   { label: 'กำลังดำเนิน', color: 'success' },
  paused:   { label: 'หยุดชั่วคราว', color: 'warning' },
  ended:    { label: 'สิ้นสุดแล้ว', color: 'danger' },
}

export default async function CampaignBuilderPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let campaigns = []
  let perCar = null
  let statusFilter = 'all'
  let typeFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { campaigns = (await listDocs('marketing_campaigns', [], 'startDate', 'desc', 500)).filter(c => !c.deleted) } catch (e) { campaigns = [] }
    if (perCar == null) { try { perCar = avgIncomePerCar(await getSalesData()) } catch (e) { perCar = null } }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function getFiltered() {
    let list = campaigns
    if (statusFilter !== 'all') list = list.filter(c => c.status === statusFilter)
    if (typeFilter !== 'all') list = list.filter(c => c.type === typeFilter)
    return list
  }

  function getOverall() {
    const active = campaigns.filter(c => c.status === 'active')
    return {
      totalBudget: active.reduce((a, c) => a + c.budget, 0),
      totalSpent: active.reduce((a, c) => a + c.spent, 0),
      totalLeads: campaigns.reduce((a, c) => a + c.leads, 0),
      totalSales: campaigns.reduce((a, c) => a + c.sales, 0),
    }
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const s = getOverall()
    const filtered = getFiltered()

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📣 Campaign Builder</div>
            <div class="page-subtitle">จัดการแคมเปญการตลาด</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="camp-export">📥 ส่งออก</button>
            <button class="btn btn-primary" id="new-camp-btn">+ แคมเปญใหม่</button>
          </div>
        </div>
        </section>

        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('💰 งบกำลังใช้', formatCurrency(s.totalBudget), 'primary')}
          ${kpi('💸 ใช้ไปแล้ว', formatCurrency(s.totalSpent), 'warning')}
          ${kpi('🧲 Leads รวม', s.totalLeads, 'success')}
          ${kpi('🏆 ยอดขายจาก Campaign', s.totalSales, 'success')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">
          <div style="display:flex;gap:4px">
            <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
            ${Object.entries(CAMPAIGN_STATUS).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-primary':'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
          </div>
          <div style="display:flex;gap:4px;margin-left:auto">
            <button class="btn btn-sm ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทุกประเภท</button>
            ${Object.entries(CAMPAIGN_TYPES).map(([k,v]) => `<button class="btn btn-sm ${typeFilter===k?'btn-primary':'btn-secondary'} tf-btn" data-t="${k}" title="${v.label || k}">${v.icon}</button>`).join('')}
          </div>
        </div>

        <!-- Campaign cards -->
        <div style="display:flex;flex-direction:column;gap:12px">
          ${filtered.map(c => renderCampaignCard(c)).join('')}
          ${!filtered.length ? `<div class="empty-state"><div class="empty-icon">📣</div><div class="empty-title">ไม่มีแคมเปญ</div></div>` : ''}
        </div>
      </div>
    `

    document.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    document.getElementById('new-camp-btn')?.addEventListener('click', () => openCampForm())
    document.getElementById('camp-export')?.addEventListener('click', () => exportToExcel(filtered.map(c => ({ ชื่อ:c.name, ประเภท:c.type, สถานะ:c.status, งบ:c.budget, ใช้ไป:c.spent, Leads:c.leads, Sales:c.sales })), 'Campaigns'))
    document.querySelectorAll('.camp-card').forEach(card => {
      card.addEventListener('click', () => { const c = campaigns.find(x => x.id === card.dataset.id); if (c) openCampDetail(c) })
    })
  }

  function renderCampaignCard(c) {
    const ct = CAMPAIGN_TYPES[c.type] || UNKNOWN_STATUS
    const st = CAMPAIGN_STATUS[c.status] || UNKNOWN_STATUS
    const spentPct = c.budget > 0 ? Math.min(100, Math.round(c.spent / c.budget * 100)) : 0
    const cpl = c.leads > 0 ? (c.spent / c.leads).toFixed(0) : '-' // cost per lead
    return `
      <div class="camp-card" data-id="${c.id}" style="
        padding:16px;background:var(--surface);border:1px solid var(--border);
        border-radius:var(--radius-md);cursor:pointer;
      ">
        <div style="display:flex;align-items:flex-start;gap:12px">
          <div style="width:40px;height:40px;border-radius:var(--radius-sm);background:var(--${ct.color}-dim);display:flex;align-items:center;justify-content:center;font-size:1.3rem;flex-shrink:0">${ct.icon}</div>
          <div style="flex:1;min-width:0">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
              <span style="font-weight:700;font-size:0.9rem">${escHtml(c.name)}</span>
              <span class="badge badge-${st.color}" style="font-size:0.65rem">${st.label}</span>
              <span class="badge badge-${ct.color}" style="font-size:0.65rem">${ct.label}</span>
            </div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:10px">${formatDate(c.startDate)} → ${formatDate(c.endDate)} · 🎯 ${escHtml(c.target)}</div>
            <!-- Metrics -->
            <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:10px">
              ${metric('งบ', formatCurrency(c.budget))}
              ${metric('ใช้แล้ว', formatCurrency(c.spent))}
              ${metric('Reach', (Number(c.reach) || 0).toLocaleString())}
              ${metric('Leads', c.leads)}
              ${metric('CPL', c.leads > 0 ? '฿'+Number(cpl).toLocaleString() : '-')}
            </div>
            <!-- Budget bar -->
            <div style="display:flex;justify-content:space-between;font-size:0.72rem;color:var(--text-muted);margin-bottom:3px">
              <span>งบที่ใช้ไป</span><span>${spentPct}%</span>
            </div>
            <div style="height:4px;background:var(--surface-3);border-radius:99px"><div style="height:100%;width:${spentPct}%;background:${spentPct>90?'var(--danger)':spentPct>70?'var(--warning)':'var(--primary)'};border-radius:99px"></div></div>
          </div>
        </div>
      </div>
    `
  }

  function metric(label, value) {
    return `<div style="text-align:center"><div style="font-weight:700;font-size:0.85rem">${value}</div><div style="font-size:0.67rem;color:var(--text-muted)">${label}</div></div>`
  }

  function openCampForm(camp = null) {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()
    const { el, close } = openModal({
      title: camp ? '✏️ แก้ไขแคมเปญ' : '📣 แคมเปญใหม่', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="input-group"><label class="input-label">ชื่อแคมเปญ *</label><input class="input" id="cn-name" value="${__escA(camp?.name||'')}" placeholder="ชื่อแคมเปญ"></div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ประเภท</label>
            <select class="input" id="cn-type">
              ${keepOpt(camp?.type, Object.keys(CAMPAIGN_TYPES))}${Object.entries(CAMPAIGN_TYPES).map(([k,v]) => `<option value="${__escA(k)}" ${camp?.type===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">สถานะ</label>
            <select class="input" id="cn-status">
              ${keepOpt(camp?.status, Object.keys(CAMPAIGN_STATUS))}${Object.entries(CAMPAIGN_STATUS).map(([k,v]) => `<option value="${__escA(k)}" ${(camp?.status||'draft')===k?'selected':''}>${v.label}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">วันเริ่ม</label><input class="input" type="date" id="cn-start" value="${__escA(camp?.startDate||today)}"></div>
          <div class="input-group"><label class="input-label">วันสิ้นสุด</label><input class="input" type="date" id="cn-end" value="${__escA(camp?.endDate||today)}"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">งบประมาณ (฿)</label><input class="input" type="number" id="cn-budget" value="${__escA(camp?.budget||0)}"></div>
          <div class="input-group"><label class="input-label">กลุ่มเป้าหมาย</label><input class="input" id="cn-target" value="${__escA(camp?.target||'')}" placeholder="เช่น EV ใน กทม."></div>
        </div>
        <div class="input-group"><label class="input-label">หมายเหตุ</label><textarea class="input" id="cn-note" rows="2">${escHtml(camp?.note||'')}</textarea></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="cn-c">ยกเลิก</button><button class="btn btn-primary" id="cn-s">💾 บันทึก</button>`
    })
    el.querySelector('#cn-c').addEventListener('click', close)
    el.querySelector('#cn-s').addEventListener('click', async () => {
      const name = el.querySelector('#cn-name').value.trim()
      if (!name) return showToast('❗ กรุณาใส่ชื่อแคมเปญ', 'warning')
      const data = { name, type: el.querySelector('#cn-type').value, status: el.querySelector('#cn-status').value, budget: +el.querySelector('#cn-budget').value, startDate: el.querySelector('#cn-start').value, endDate: el.querySelector('#cn-end').value, target: el.querySelector('#cn-target').value, note: el.querySelector('#cn-note').value }
      try {
        if (camp) await updateDocData('marketing_campaigns', camp.id, data)
        else await createDoc('marketing_campaigns', { spent:0, reach:0, clicks:0, leads:0, sales:0, channels:[], ...data })
        showToast('💾 บันทึกแคมเปญแล้ว', 'success'); close(); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openCampDetail(c) {
    const ct = CAMPAIGN_TYPES[c.type] || UNKNOWN_STATUS
    const st = CAMPAIGN_STATUS[c.status] || UNKNOWN_STATUS
    const roi = campaignRoiPct(c, perCar)
    openModal({
      title: `${ct.icon} ${escHtml(c.name)}`, size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <span class="badge badge-${st.color}">${st.label}</span>
          <span class="badge badge-${ct.color}">${ct.label}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
          ${bigMetric('💰 งบ', formatCurrency(c.budget))}
          ${bigMetric('💸 ใช้แล้ว', formatCurrency(c.spent))}
          ${bigMetric('📊 ROI', roi == null ? '-' : roi + '%', roi == null ? 'secondary' : roi > 0 ? 'success' : 'danger')}
          ${bigMetric('👁 Reach', (Number(c.reach) || 0).toLocaleString())}
          ${bigMetric('🖱 Clicks', (Number(c.clicks) || 0).toLocaleString())}
          ${bigMetric('🧲 Leads', c.leads)}
          ${bigMetric('🏆 Sales', c.sales)}
          ${bigMetric('💵 CPL', c.leads>0?formatCurrency(c.spent/c.leads):'-')}
          ${bigMetric('📅 ระยะเวลา', c.startDate + ' → ' + c.endDate)}
        </div>
        ${c.note ? `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-sm);font-size:0.83rem">📝 ${escHtml(c.note)}</div>` : ''}
        <div style="display:flex;gap:6px;padding-top:8px;border-top:1px solid var(--border)">
          <button class="btn btn-sm btn-primary" id="edit-camp-btn">✏️ แก้ไข</button>
          <button class="btn btn-sm btn-danger" id="del-camp-btn">🗑 ลบ</button>
        </div>
      </div>`,
      footer: ''
    })
    document.getElementById('edit-camp-btn')?.addEventListener('click', () => { document.querySelector('.modal-overlay')?.remove(); openCampForm(c) })
    document.getElementById('del-camp-btn')?.addEventListener('click', async () => {
      const ok = await confirmDialog({ title:'🗑 ลบแคมเปญ', message:`ลบ "${c.name}" ออกจากระบบ?`, confirmText:'ลบ', danger:true })
      if (!ok) return
      try { await softDelete('marketing_campaigns', c.id) } catch (e) { showToast('ลบไม่สำเร็จ', 'error'); return }
      document.querySelector('.modal-overlay')?.remove()
      showToast('🗑 ลบแล้ว', 'success')
      if (container.__routerGen !== myGen) return
      await loadData()
    })
  }

  function bigMetric(label, value, color = '') {
    return `<div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-sm);text-align:center">
      <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:4px">${label}</div>
      <div style="font-weight:700;font-size:0.9rem;${color?'color:var(--'+color+')':''}">${value}</div>
    </div>`
  }

  await loadData()
}

