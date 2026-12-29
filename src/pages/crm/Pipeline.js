import { carWanted } from '../../utils/carWanted.js'
import { watchDocs, updateDocData, seedDemoData, listDocs, listLive } from '../../core/db.js'
import { showToast, on } from '../../core/store.js'
import { formatCurrency, initials, fullName, timeAgo, todayBangkok, formatDate } from '../../utils/format.js'
import { navigate } from '../../core/router.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { quietDays, QUIET_DAYS, followupWindowFilters } from '../../utils/customerFollowups.js'
import { heuristicScore as baseScore, sourceConversion } from '../../utils/leadScore.js'
import { dealValue } from '../../utils/salesAi.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { escHtml } from '../../utils/escape.js'
import { quotesByCustomer, quoteCardBadge, quoteStatusLine } from '../../utils/customerSalesLines.js'
import { finCardBadge, pickFinApp } from '../../utils/finDocList.js'
import { tradeInBadge } from '../../utils/tradeInQuote.js'
import { buildCallQueue, openCallQueue } from '../../utils/callQueue.js'

// Kanban over the unified `customers` collection (stage-based pipeline).
// Only lead ⇄ pp is a valid drag target here — booking/delivered require the real actions
// (create a booking / mark it delivered) that live in the Customer Workspace & Bookings page.
const STAGES = [
  { key: 'lead',      label: '🧲 Lead',       color: 'accent',  bg: 'var(--accent-dim)',  droppable: true },
  { key: 'pp',        label: '📇 Prospect',   color: 'primary', bg: 'var(--primary-dim)', droppable: true },
  { key: 'booking',   label: '📝 จองแล้ว',    color: 'warning', bg: 'var(--warning-dim)', droppable: false },
  { key: 'delivered', label: '✅ ส่งมอบแล้ว', color: 'success', bg: 'var(--success-dim)', droppable: false },
]

export default async function PipelinePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let customers = []
  let dragging = null
  // (v1.0.1944) ใบเสนอราคาล่าสุดของแต่ละคน → ป้ายบนการ์ด (ส่งแล้ว N วัน / หมดอายุ / ตกลงรอจอง)
  let quotesOf = () => []
  let rivalOf = () => null // (v1.0.2528) ลูกค้าที่เอาใบเสนอร้านอื่นมา (60 วัน) → ป้าย 🥊 บนการ์ด
  let quotesLoaded = false // (v1.0.2503) โหลดใบเสนอเสร็จแล้วเท่านั้นถึงขึ้นป้าย "ยังไม่มีใบเสนอ"
  let quoteRows = [] // (v1.0.2203) ใบเสนอทั้งหมด → คิวโทรรู้ว่าลูกค้าอยู่ขั้นไหน
  let finApps = [] // (v1.0.2116) ใบยื่นไฟแนนซ์ → ป้ายบนการ์ด
  let tradeIns = [] // (v1.0.2129) รถเทิร์น → ป้ายบนการ์ด
  let nextFu = new Map() // (v1.0.2011) customerId → นัดติดตามที่ใกล้สุด { dueDate, time }
  let vehicles = []
  try { vehicles = getVehicles() } catch {}
  const valCache = new Map() // ชื่อรุ่น → ราคา (ลูกค้าหลายคนสนใจรุ่นเดียวกัน)
  const val = c => dealValue(c, vehicles, valCache)

  // (v1.0.xxx) เดิมใช้ listDocs() ครั้งเดียวตอนโหลดหน้า — ถ้ามีคนอื่นแก้ stage ลูกค้าจากเครื่องอื่น (เช่น
  // หน้า Customers) บอร์ดนี้จะไม่ขยับตามจนกว่าจะรีเฟรชหน้าเอง ต่างจาก Customers.js/Bookings.js ที่ใช้
  // watchDocs() แบบสดอยู่แล้ว — เปลี่ยนมาใช้ watchDocs() เหมือนกัน แต่ห้าม re-render ทับระหว่างที่ผู้ใช้กำลัง
  // ลากการ์ดอยู่ (dragging ไม่ใช่ null) เพราะ HTML5 drag ผูกกับ DOM node เดิม ถ้า innerHTML ถูกแทนที่กลาง
  // ทางจะทำให้ drag หลุดกลางอากาศ
  function safeRenderBoard() {
    if (dragging) return
    renderBoard()
  }

  let leadConv = null
  // (v1.0.2392) คำนวณคะแนนครั้งเดียวต่อคนต่อรอบวาด — เดิมเรียกในตัวเรียงลำดับ (n log n ครั้ง) ลูกค้าเยอะแล้วหน่วง
  let scoreCache = new Map()
  const heuristicScore = c => { let v = scoreCache.get(c); if (!v) { v = baseScore(c, Date.now(), { conv: leadConv }); scoreCache.set(c, v) } return v }
  function renderBoard() {
    try { leadConv = sourceConversion(customers) } catch { leadConv = null }
    scoreCache = new Map()
    const board = document.getElementById('pipeline-board')
    if (!board) return

    const active = customers.filter(c => !c.isLost)
    // มูลค่าดีล = งบลูกค้า ถ้าไม่มีใช้ราคารุ่นที่สนใจจากฐานข้อมูลรถ · "คาดว่าปิดได้" = มูลค่า × โอกาสปิด (เฉพาะ Lead/Prospect)
    const open = active.filter(c => ['lead', 'pp'].includes(c.stage))
    const totalOpen = open.reduce((s, c) => s + val(c), 0)
    const expected = open.reduce((s, c) => s + val(c) * heuristicScore(c).score / 100, 0)
    const el = document.getElementById('pipeline-total')
    if (el) {
      el.innerHTML = `💰 ดีลที่กำลังคุย ${formatCurrency(totalOpen)} · <b style="color:var(--success)">🎯 คาดว่าปิดได้ ≈ ${formatCurrency(Math.round(expected / 1000) * 1000)}</b>`
      el.title = 'มูลค่าใช้งบที่ลูกค้าบอก ถ้าไม่มีใช้ราคาตั้งรุ่นที่สนใจ · คาดว่าปิดได้ = มูลค่า × โอกาสปิดการขายของแต่ละคน'
    }

    board.innerHTML = STAGES.map(stage => {
      // Hot ขึ้นก่อน (โอกาสปิดสูงสุด) ที่เหลือคงลำดับเดิม
      const cards = active.filter(c => c.stage === stage.key)
        // Lead/Prospect เรียงตามโอกาสปิดการขาย (utils/leadScore.js) — คนที่น่าปิดที่สุดอยู่บนสุด
        .sort((a, b) => (['lead', 'pp'].includes(stage.key) ? heuristicScore(b).score - heuristicScore(a).score : 0) || Number(b.temperature === 'hot') - Number(a.temperature === 'hot'))
      const stageValue = cards.reduce((s, c) => s + val(c), 0)
      return `
        <div class="pipeline-col" data-stage="${stage.key}" style="--sc:var(--${stage.color});
          min-width:220px; flex:1; max-width:260px;
          background:var(--surface-2); border-radius:var(--radius-lg);
          display:flex; flex-direction:column; max-height:calc(100vh - 240px);
        ">
          <!-- Column Header -->
          <div class="pl-col-h" style="padding:12px 14px;border-bottom:1px solid var(--border);flex-shrink:0">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
              <span style="font-weight:700;font-size:0.875rem;color:var(--${stage.color})">${stage.label}</span>
              <span class="badge badge-${stage.color}">${cards.length}</span>
            </div>
            <div style="font-size:0.72rem;color:var(--text-muted)"><span class="pl-col-val">${formatCurrency(stageValue)}</span>${!stage.droppable ? ' · อ่านอย่างเดียว' : ''}</div>
            ${(n => n >= 2 ? `<button type="button" class="btn btn-secondary btn-xs pl-callq" data-stage="${stage.key}" style="width:100%;margin-top:6px">📞 โทรไล่ทีละคน · ${n}</button>` : '')(['lead', 'pp'].includes(stage.key) ? buildCallQueue(cards.map(c => ({ cid: c.id })), cards).length : 0)}
          </div>
          <!-- Cards Drop Zone -->
          <div class="pipeline-drop" data-stage="${stage.key}" data-droppable="${stage.droppable}" style="
            flex:1; overflow-y:auto; padding:10px; display:flex; flex-direction:column; gap:8px;
            min-height:80px;
          ">
            ${cards.map(c => cardHTML(c, stage)).join('')}
            ${!cards.length ? `<div class="drop-placeholder" style="border:2px dashed var(--border);border-radius:var(--radius-md);padding:16px;text-align:center;color:var(--text-muted);font-size:0.78rem">${stage.droppable ? 'ลากลูกค้ามาวางที่นี่' : 'ไม่มีรายการ'}</div>` : ''}
          </div>
        </div>
      `
    }).join('')

    // มือถือ: แท็บสถานะ (จำนวนคน) แตะแล้วเลื่อนไปคอลัมน์นั้น — ไม่ต้องปัดหาเอง
    const tabs = document.getElementById('pl-tabs')
    if (tabs) {
      tabs.innerHTML = STAGES.map((st, i) => `<button class="btn btn-secondary btn-xs pl-tab" data-i="${i}" style="border-radius:999px;flex-shrink:0">${st.label} <b>${active.filter(c => c.stage === st.key).length}</b></button>`).join('')
      tabs.querySelectorAll('.pl-tab').forEach(b => b.addEventListener('click', () => {
        board.children[+b.dataset.i]?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })
      }))
      markTab()
    }

    bindDragDrop()
    bindCardEvents()
    // (v1.0.2203) 📞 โทรไล่ทีละคนในคอลัมน์ Lead/Prospect — ลำดับเดียวกับบนบอร์ด (โอกาสปิดสูงสุดก่อน)
    board.querySelectorAll('.pl-callq').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation()
      const ids = [...board.querySelectorAll(`.pipeline-drop[data-stage="${b.dataset.stage}"] .pipeline-card`)].map(el => ({ cid: el.dataset.id, why: b.closest('.pipeline-col')?.querySelector('span')?.textContent || '' }))
      openCallQueue(buildCallQueue(ids, customers), {
        onOpen: c => navigate('/crm/customers?id=' + encodeURIComponent(c.id)),
        onNext: c => navigate('/crm/customers?id=' + encodeURIComponent(c.id) + '&next=1'),
        ctx: { quotes: quoteRows, finApps, tradeIns },
      })
    }))
  }

  function markTab() {
    const board = document.getElementById('pipeline-board')
    const col = board?.children[0]
    if (!col) return
    const i = Math.round(board.scrollLeft / (col.offsetWidth + 12))
    document.querySelectorAll('#pl-tabs .pl-tab').forEach((b, j) => { b.classList.toggle('btn-primary', j === i); b.classList.toggle('btn-secondary', j !== i) })
  }

  function cardHTML(c, stage) {
    const quiet = ['lead', 'pp'].includes(c.stage) ? quietDays(c, todayBangkok()) : null
    return `
      <div class="pipeline-card" draggable="${stage.droppable}" data-id="${c.id}"${c.temperature && !c.isLost ? ` data-temp="${escHtml(c.temperature)}"` : ''}
        style="background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-md);
               padding:10px 12px;cursor:${stage.droppable ? 'grab' : 'pointer'};transition:border-color 150ms, box-shadow 150ms, transform 150ms">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
          <div class="avatar avatar-sm" style="background:var(--${stage.color}-dim);color:var(--${stage.color});font-size:0.75rem;flex-shrink:0">${escHtml(initials(c.firstName, c.lastName))}</div>
          <div style="flex:1;min-width:0">
            <div class="pl-name" style="font-weight:600;font-size:0.83rem;line-height:1.35">${c.temperature === 'hot' ? '🔴 ' : ''}${escHtml(fullName(c))}${c.vip ? ' ⭐' : ''}</div>
          </div>
        </div>
        ${['lead', 'pp'].includes(c.stage) && !c.isLost && rivalOf(c) ? `<div style="margin-bottom:4px"><span class="badge badge-danger" style="font-size:0.62rem" title="${escHtml(rivalOf(c))}">🥊 เทียบร้านอื่นอยู่</span></div>` : ''}
        ${['lead', 'pp'].includes(c.stage) ? (b => b ? `<div style="margin-bottom:4px"><span class="badge badge-${b.color}" style="font-size:0.62rem" title="${escHtml(b.title)}">${escHtml(b.text)}</span></div>` : quotesLoaded && c.temperature === 'hot' && !c.isLost && !quotesOf(c).length ? '<div style="margin-bottom:4px"><span class="badge badge-warning" style="font-size:0.62rem" title="ลูกค้า Hot แต่ยังไม่มีใบเสนอราคา — แตะการ์ดแล้วกด 📄 ทำใบเสนอ">🔥 ยังไม่มีใบเสนอ</span></div>' : '')(quoteCardBadge(quotesOf(c), todayBangkok())) : ''}
        ${((...bs) => { bs = bs.filter(Boolean); return bs.length ? `<div style="margin-bottom:4px;display:flex;flex-wrap:wrap;gap:4px">${bs.map(b => `<span class="badge badge-${b.color}" style="font-size:0.62rem" title="${escHtml(b.title)}">${escHtml(b.text)}</span>`).join('')}</div>` : '' })(quiet != null && quiet >= QUIET_DAYS ? { color: 'warning', title: 'ไม่มีการติดต่อ/อัปเดต', text: `💤 เงียบ ${quiet} วัน` } : null, finApps.length && c.stage !== 'delivered' ? finCardBadge(pickFinApp(finApps, c, { withRejected: true }), todayBangkok()) : null, tradeIns.length && c.stage !== 'delivered' ? tradeInBadge(tradeIns, c) : null)}
        <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:4px">${c.interestedModel ? `🚗 ${escHtml(c.interestedModel)}` : '<span style="color:var(--warning)">❔ ยังไม่รู้รุ่นที่สนใจ</span>'}</div>
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span style="font-size:0.78rem;font-weight:600;color:var(--accent)">${c.budget ? '฿' + Number(c.budget).toLocaleString() : val(c) ? `<span title="ราคาตั้งรุ่นที่สนใจ (ลูกค้ายังไม่บอกงบ)" style="color:var(--text-muted);font-weight:500">≈฿${val(c).toLocaleString()}</span>` : ''}${['lead', 'pp'].includes(c.stage) && !c.isLost ? (sc => `<span title="โอกาสปิดการขาย" style="margin-left:${c.budget || val(c) ? 6 : 0}px;font-size:0.68rem;color:${sc >= 80 ? 'var(--danger)' : sc >= 60 ? 'var(--warning)' : 'var(--text-muted)'}">🎯 ${sc}%</span>`)(heuristicScore(c).score) : ''}</span>
          <span style="font-size:0.7rem;color:var(--text-muted)">${timeAgo(c.createdAt)}</span>
        </div>
        ${['lead', 'pp'].includes(c.stage) ? (f => f ? `<div style="font-size:0.7rem;margin-top:4px;color:${f.dueDate < todayBangkok() ? 'var(--danger)' : f.dueDate === todayBangkok() ? 'var(--warning)' : 'var(--text-muted)'}">${f.dueDate < todayBangkok() ? '⚠️ เลยนัด' : '📅 นัด'} ${f.dueDate === todayBangkok() ? 'วันนี้' : formatDate(f.dueDate)}${/^\d{2}:\d{2}$/.test(f.time || '') ? ' ' + escHtml(f.time) : ''}</div>` : '')(nextFu.get(c.id)) : ''}
      </div>
    `
  }

  function bindDragDrop() {
    document.querySelectorAll('.pipeline-card[draggable="true"]').forEach(card => {
      card.addEventListener('dragstart', e => {
        dragging = card.dataset.id
        card.style.opacity = '0.4'
        e.dataTransfer.effectAllowed = 'move'
      })
      card.addEventListener('dragend', () => {
        card.style.opacity = '1'
        dragging = null
        document.querySelectorAll('.pipeline-drop').forEach(z => z.style.background = '')
      })
    })

    document.querySelectorAll('.pipeline-drop').forEach(zone => {
      zone.addEventListener('dragover', e => {
        if (zone.dataset.droppable !== 'true') return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        zone.style.background = 'var(--primary-dim)'
      })
      zone.addEventListener('dragleave', () => { zone.style.background = '' })
      zone.addEventListener('drop', async e => {
        e.preventDefault()
        zone.style.background = ''
        if (!dragging) return
        if (zone.dataset.droppable !== 'true') {
          showToast('📝 การเปลี่ยนเป็น "จองแล้ว/ส่งมอบแล้ว" ต้องทำผ่านหน้าลูกค้า (สร้างใบจอง) หรือหน้าจองรถ (ปรับสถานะส่งมอบ)', 'warning')
          return
        }
        const newStage = zone.dataset.stage
        const c = customers.find(x => x.id === dragging)
        if (!c || c.stage === newStage) return
        const oldStage = c.stage
        c.stage = newStage
        renderBoard()
        try {
          await updateDocData('customers', c.id, { stage: newStage, stageChangedAt: new Date().toISOString() })
          showToast(`✅ ย้าย ${fullName(c)} → ${STAGES.find(s => s.key === newStage)?.label}`, 'success')
        } catch {
          c.stage = oldStage
          renderBoard()
          showToast('บันทึกไม่สำเร็จ', 'error')
        }
      })
    })
  }

  function bindCardEvents() {
    document.querySelectorAll('.pipeline-card').forEach(card => {
      card.addEventListener('click', () => {
        const c = customers.find(x => x.id === card.dataset.id)
        if (c) showCustomerQuick(c)
      })
    })
  }

  function showCustomerQuick(c) {
    const stage = STAGES.find(s => s.key === c.stage)
    const nextStage = stage?.droppable ? STAGES[STAGES.findIndex(s => s.key === c.stage) + 1] : null
    // (v1.0.2799) เดิมกด "→ จองแล้ว" แล้วเปลี่ยนสถานะเฉยๆ ไม่มีใบจอง (ลากการ์ดห้ามอยู่แล้ว) → เปิดฟอร์มจองให้แทน
    const toBook = nextStage?.key === 'booking'

    // (v1.0.1945) ใบเสนอราคาล่าสุด + ปุ่มขั้นต่อไป: ตกลงแล้ว → จองเลย · มีใบที่ยังเปิด → เปิดใบ · ไม่มี/ไม่เอา → ทำใบใหม่
    const cq = quotesOf(c), lq = cq[0]
    const qline = quoteStatusLine(cq)
    const qAct = lq && !lq.bookingId && lq.status === 'accepted' ? { label: '📝 จองเลย', book: true, go: () => navigate('/crm/bookings?fromQuote=' + encodeURIComponent(lq.id)) }
      : lq && !lq.bookingId && ['draft', 'sent'].includes(lq.status) ? { label: '📄 เปิดใบเสนอ', go: () => navigate('/crm/quotation?open=' + encodeURIComponent(lq.id)) }
      : { label: '📄 ทำใบเสนอ', go: () => { try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: c.id, customerName: fullName(c), phone: c.phone || '', email: c.email || '', lineId: c.lineId || '', interestedModel: carWanted(c), salesperson: c.assignedTo || '' })) } catch { /* เปิดฟอร์มเปล่า */ } navigate('/crm/quotation') } }
    const existing = document.getElementById('lead-quick-popup')
    if (existing) existing.remove()

    const popup = document.createElement('div')
    popup.id = 'lead-quick-popup'
    popup.setAttribute('role', 'dialog')
    popup.setAttribute('aria-label', fullName(c))
    popup.style.cssText = `position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:400;
      background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-xl);
      padding:20px;width:min(300px,calc(100vw - 24px));box-sizing:border-box;box-shadow:0 12px 48px rgba(0,0,0,0.5);animation:slideDown 150ms ease`
    popup.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
        <div>
          <div style="font-weight:700;font-size:1rem">${escHtml(fullName(c))}</div>
          <span class="badge badge-${stage?.color || 'secondary'}" style="margin-top:4px">${stage?.label || escHtml(c.stage)}</span>
        </div>
        <button type="button" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:1.1rem" id="qp-close" aria-label="ปิด">✕</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;font-size:0.83rem;margin-bottom:14px">
        <div>🚗 ${escHtml(c.interestedModel || '-')}</div>
        <div>💰 ${c.budget ? '฿' + Number(c.budget).toLocaleString() : '-'}</div>
        <div>📱 ${escHtml(c.phone || '-')}</div>
        ${qline ? `<div>${escHtml(qline)}</div>` : ''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${c.phone ? `<a class="btn btn-secondary btn-sm" id="qp-tel" href="tel:${escHtml(String(c.phone).replace(/[^\d+]/g, ''))}" style="flex:1;justify-content:center">📞 โทร</a>` : ''}
        ${nextStage && !(toBook && qAct.book) ? `<button class="btn btn-primary btn-sm" id="qp-next" style="flex:1;justify-content:center">${toBook ? '📝 สร้างใบจอง' : `→ ${nextStage.label}`}</button>` : ''}
        ${['lead', 'pp'].includes(c.stage) ? `<button class="btn btn-secondary btn-sm" id="qp-quote" style="flex:1;justify-content:center">${qAct.label}</button>` : ''}
        <button class="btn btn-secondary btn-sm" id="qp-detail" style="flex:1;justify-content:center">ดูรายละเอียด</button>
      </div>
    `
    document.body.appendChild(popup)
    // เดิมปุ่มปิด/ดูรายละเอียด/เลื่อนสถานะ popup.remove() ตรงๆ ไม่เคย removeEventListener('click', h) เลย
    // ทำให้ listener บน document ค้างอยู่จนกว่าจะมีคนคลิกที่อื่นอีกครั้ง แก้ให้มีจุดปิดเดียวที่เคลียร์ทั้งคู่เสมอ
    function closePopup() { popup.remove(); document.removeEventListener('click', onDocClick) }
    function onDocClick(e) { if (!popup.contains(e.target)) closePopup() }
    popup.querySelector('#qp-close').addEventListener('click', () => closePopup())
    popup.querySelector('#qp-tel')?.addEventListener('click', () => import('../../utils/callLogger.js').then(m => m.armCallLog(c)).catch(() => {}))
    popup.querySelector('#qp-quote')?.addEventListener('click', () => { closePopup(); qAct.go() })
    popup.querySelector('#qp-detail').addEventListener('click', () => { closePopup(); navigate('/crm/customers?id=' + encodeURIComponent(c.id)) })
    popup.querySelector('#qp-next')?.addEventListener('click', async () => {
      if (!nextStage) return
      if (toBook) { closePopup(); navigate('/crm/customers?id=' + encodeURIComponent(c.id) + '&book=1'); return }
      const was = c.stage
      try {
        c.stage = nextStage.key
        await updateDocData('customers', c.id, { stage: nextStage.key, stageChangedAt: new Date().toISOString() })
        showToast(`✅ เลื่อนเป็น ${nextStage.label}`, 'success')
        closePopup(); renderBoard()
      } catch { c.stage = was; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    setTimeout(() => document.addEventListener('click', onDocClick), 100)
  }

  container.innerHTML = `
    <div class="page-content animate-slide pl-page fx-page" style="display:flex;flex-direction:column;height:calc(100vh - 56px - var(--bottom-nav-h, 0px));overflow:hidden">
      <section class="fx-hero fx-compact">
      <div class="page-header" style="flex-shrink:0">
        <div>
          <div class="page-title">📋 ดีลที่กำลังขาย</div>
          <div class="page-subtitle" id="pipeline-total">กำลังโหลด...</div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" id="pl-ask-lami" title="ให้ LAMI เลือกดีลที่ควรปิดก่อน">🤖 ดีลไหนควรปิดก่อน</button>
          <button class="btn btn-ghost btn-sm" id="pl-list-btn">📋 แบบรายการ</button>
          <button class="btn btn-primary" id="pl-add-btn">+ เพิ่มลูกค้า</button>
        </div>
      </div>
      </section>

      <div id="pl-tabs" class="pl-tabs"></div>
      <!-- Board -->
      <div id="pipeline-board" style="display:flex;gap:12px;overflow-x:auto;flex:1;padding-bottom:16px;align-items:flex-start">
        ${STAGES.map(() => `<div class="skeleton" style="min-width:220px;height:300px;border-radius:var(--radius-lg)"></div>`).join('')}
      </div>
    </div>
  `

  if (!document.getElementById('pipeline-style')) {
    const s = document.createElement('style')
    s.id = 'pipeline-style'
    s.textContent = `
      .pipeline-card:hover { transform:translateY(-2px); box-shadow:0 4px 16px rgba(0,0,0,0.3); }
      .pipeline-card:active { cursor:grabbing; }
      .pipeline-board-wrap::-webkit-scrollbar { height:6px; }
      .pl-tabs { display:none; }
      /* แท็บเล็ต: 4 คอลัมน์ไม่พอจอ → จัด 2×2 เห็นครบทุกสถานะ ไม่ต้องปัดข้าง */
      @media (min-width: 641px) and (max-width: 1100px) and (min-height: 501px), (min-width: 641px) and (max-width: 1100px) and (pointer: fine) {
        #pipeline-board { flex-wrap:wrap; overflow-y:auto; align-content:flex-start; }
        .pipeline-col { min-width:calc(50% - 6px) !important; max-width:none !important; max-height:none !important; }
      }
      @media (max-width: 640px), (max-height: 500px) and (pointer: coarse) {
        .pl-tabs { display:flex; gap:6px; overflow-x:auto; flex-shrink:0; margin-bottom:10px; padding-bottom:2px; }
        #pipeline-board { scroll-snap-type:x mandatory; }
        .pipeline-col { min-width:calc(100vw - 56px) !important; max-width:none !important; scroll-snap-align:start; }
      }
    `
    document.head.appendChild(s)
  }

  document.getElementById('pipeline-board')?.addEventListener('scroll', markTab, { passive: true })
  document.getElementById('pl-list-btn').addEventListener('click', () => navigate('/crm/customers'))
  document.getElementById('pl-ask-lami')?.addEventListener('click', () => navigate('/ai/ask?q=' + encodeURIComponent('จากดีลที่กำลังคุยทั้งหมด ดีลไหนควรเร่งปิดภายในสัปดาห์นี้ 3 อันดับแรก เพราะอะไร และควรทำอะไรต่อ?')))
  document.getElementById('pl-add-btn').addEventListener('click', () => import('../../utils/quickLead.js').then(m => m.openQuickLead()))

  // เซลส์เห็นเฉพาะลูกค้าของตัวเอง/ลูกทีม (นโยบายเดียวกับหน้าลูกค้า) — ผู้บริหาร/เจ้าของเห็นทั้งหมด
  const visScope = await getVisibilityScope()
  if (container.__routerGen !== myGen) return

  let firstSnapshot = true
  let unsubCustomers = () => {}
  function startWatchCustomers() {
    unsubCustomers()
    unsubCustomers = watchDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500, rows => {
      if (container.__routerGen !== myGen) { unsubCustomers(); return }
      customers = rows.filter(c => !c.deleted && scopeIncludesRecord(visScope, c.assignedTo, c))
      if (firstSnapshot) { firstSnapshot = false; renderBoard() }
      else safeRenderBoard()
    })
  }
  startWatchCustomers()
  // รูปแบบ query เดียวกับหน้า งานวันนี้ (บริษัท + ช่วงวันที่) — ผ่านกฎสิทธิ์ตามบริษัท และไม่ต้องสร้าง index ใหม่
  listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(todayBangkok())], 'dueDate', 'asc', 3000).then(rows => {
    if (container.__routerGen !== myGen) return
    const m = new Map()
    ;(rows || []).filter(f => f && !f.deleted && f.status === 'pending' && f.customerId && f.dueDate).forEach(f => {
      const o = m.get(f.customerId), k = x => `${x.dueDate} ${x.time || '99'}`
      if (!o || k(f) < k(o)) m.set(f.customerId, f)
    })
    nextFu = m; safeRenderBoard()
  }).catch(() => {})
  listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 1000).then(rows => { // (v1.0.2011) เดิมไม่กรองบริษัท → เซลส์ (ไม่ใช่ทั้งกลุ่ม) ถูกกฎสิทธิ์ปฏิเสธ ป้ายใบเสนอไม่ขึ้น
    if (container.__routerGen !== myGen) return
    quoteRows = (rows || []).filter(q => q && !q.deleted); quotesOf = quotesByCustomer(rows || []); quotesLoaded = true; safeRenderBoard()
  }).catch(() => {})
  listDocs('ai_documents', [...companyScopeFilters(), ['category', '==', 'rival_quote']], 'createdAt', 'desc', 300).then(async rows => {
    if (container.__routerGen !== myGen) return
    const live = (rows || []).filter(d => d && !d.deleted)
    if (!live.length) return
    const { rivalForCustomer, rivalLine } = await import('../../utils/docReader.js')
    const t = todayBangkok(), memo = new Map()
    rivalOf = c => { if (!memo.has(c.id)) { const d = rivalForCustomer(live, { customerId: c.id, name: fullName(c), today: t }); memo.set(c.id, d ? rivalLine(d.rival) : '') } return memo.get(c.id) }
    safeRenderBoard()
  }).catch(() => {})
  listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 500).then(rows => {
    if (container.__routerGen !== myGen) return
    finApps = (rows || []).filter(a => a && !a.deleted); if (finApps.length) safeRenderBoard()
  }).catch(() => {})
  listLive('trade_ins', companyScopeFilters(), 'date', 'desc', 500).then(rows => {
    if (container.__routerGen !== myGen) return
    tradeIns = (rows || []).filter(t => t && !t.deleted); if (tradeIns.length) safeRenderBoard()
  }).catch(() => {})
  const offCompanyFilter = on('activeCompanyFilter', startWatchCustomers)

  return function cleanupPipeline() { unsubCustomers(); offCompanyFilter() }
}
