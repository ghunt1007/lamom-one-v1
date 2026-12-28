/**
 * Fleet Quote — ใบเสนอราคา Fleet
 * Route: /b2b/fleet-quote
 */
import { modelOptionsHtml, modelStartPrice } from '../../utils/modelOptions.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { copyText } from '../../utils/copyText.js'
import { corpQuoteText, printCorpQuote } from '../../utils/corpQuote.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { delBtn, bindDel } from '../../utils/recordForm.js'

// ป้องกัน XSS — หมายเหตุ (note) เป็นข้อความที่ผู้ใช้พิมพ์เอง ต้อง escape ก่อนแสดงผลเสมอ

const FLEET_STATUS = {
  draft:     { label: 'ร่าง', color: 'secondary', icon: '📝' },
  sent:      { label: 'ส่งแล้ว', color: 'primary', icon: '📤' },
  negotiate: { label: 'เจรจา', color: 'warning', icon: '🤝' },
  approved:  { label: 'อนุมัติ', color: 'success', icon: '✅' },
  rejected:  { label: 'ปฏิเสธ', color: 'danger', icon: '❌' },
}


function calcTotal(q) { return q.units * q.unitPrice * (1 - q.discount/100) }

export default async function FleetQuotePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let quotes = []
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { quotes = await listLive('fleet_quotes', [], 'created', 'desc', 500) } catch (e) { quotes = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = quotes.filter(q => statusFilter === 'all' || q.status === statusFilter)
    const totalValue = quotes.reduce((a, q) => a + calcTotal(q), 0)
    const approved = quotes.filter(q => q.status === 'approved')
    const approvedValue = approved.reduce((a, q) => a + calcTotal(q), 0)
    const totalUnits = quotes.reduce((a, q) => a + q.units, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚌 Fleet Quote</div>
            <div class="page-subtitle">ใบเสนอราคากลุ่มองค์กร / Fleet</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="create-quote-btn">+ สร้างใบเสนอราคา</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📄 Quotes ทั้งหมด', quotes.length, 'primary')}
          ${kpi('🚗 รถรวม', totalUnits + ' คัน', 'secondary')}
          ${kpi('💰 มูลค่ารวม', formatCurrency(totalValue), 'warning')}
          ${kpi('✅ อนุมัติแล้ว', formatCurrency(approvedValue), 'success')}
        </div>

        <!-- Status filter -->
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(FLEET_STATUS).map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <!-- Quote cards -->
        <div style="display:flex;flex-direction:column;gap:10px">
          ${list.map(q => {
            const fs = FLEET_STATUS[q.status]
            const total = calcTotal(q)
            const isExpiringSoon = q.expiry <= addDays(7)
            return `<div class="card" style="padding:14px;--tone:var(--${fs?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:8px">
                <div>
                  <div style="font-weight:700;font-size:0.92rem">${esc(q.company)}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">👤 ${esc(q.contact)} · 🚗 ${q.units} × ${esc(q.model)}</div>
                  <div style="font-size:0.72rem;color:var(--text-muted)">📅 สร้าง ${formatDate(q.created)} · หมดอายุ ${formatDate(q.expiry)}${isExpiringSoon?' ⚠️':''}</div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span class="badge badge-${fs?.color ?? 'secondary'}" style="font-size:0.63rem">${fs?.icon ?? ''} ${fs?.label ?? '-'}</span>
                  <div style="font-weight:700;font-size:0.92rem;color:var(--success)">${formatCurrency(total)}</div>
                  <div style="font-size:0.67rem;color:var(--text-muted)">ส่วนลด ${q.discount}%</div>
                </div>
              </div>
              ${q.note ? `<div style="font-size:0.73rem;color:var(--text-muted);font-style:italic;margin-bottom:8px">📌 ${esc(q.note)}</div>` : ''}
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${q.status === 'draft' ? `<button class="btn btn-xs btn-primary send-btn" data-id="${q.id}">✅ ส่งให้ลูกค้าแล้ว</button>` : ''}
                ${q.status === 'sent' ? `<button class="btn btn-xs btn-warning negotiate-btn" data-id="${q.id}">🤝 เจรจา</button>` : ''}
                ${q.status === 'negotiate' ? `<button class="btn btn-xs btn-success approve-btn" data-id="${q.id}">✅ อนุมัติ</button><button class="btn btn-xs btn-danger reject-btn" data-id="${q.id}">❌</button>` : ''}
                <button class="btn btn-xs btn-secondary print-btn" data-id="${q.id}">🖨 พิมพ์ / PDF</button>
                <button class="btn btn-xs btn-secondary copy-btn" data-id="${q.id}">📋 ข้อความ</button>
                <button class="btn btn-xs btn-secondary edit-btn" data-id="${q.id}">✏️ แก้ไข</button>
                ${q.status !== 'approved' ? delBtn(q.id) : ''}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    bindDel(container, { col: 'fleet_quotes', nameOf: r => r.company || r.quoteNo || 'ใบเสนอราคา' }, quotes, loadData)
    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    const setStatus = async (id, status, msg, type) => {
      try {
        await updateDocData('fleet_quotes', id, { status })
        if (msg) showToast(msg, type)
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }
    container.querySelectorAll('.send-btn').forEach(b => b.addEventListener('click', () => setStatus(b.dataset.id, 'sent', '✅ บันทึกว่าส่งแล้ว', 'primary')))
    container.querySelectorAll('.negotiate-btn').forEach(b => b.addEventListener('click', () => setStatus(b.dataset.id, 'negotiate', '🤝 เปลี่ยนสถานะเป็นเจรจา', 'warning')))
    container.querySelectorAll('.approve-btn').forEach(b => b.addEventListener('click', () => setStatus(b.dataset.id, 'approved', '✅ อนุมัติ Fleet Quote!', 'success')))
    container.querySelectorAll('.reject-btn').forEach(b => b.addEventListener('click', () => setStatus(b.dataset.id, 'rejected')))
    // (v1.0.2903) เดิมไม่มีตัวใบให้ส่งลูกค้า → พิมพ์ใบจริงแบบเดียวกับใบเสนอราคาองค์กร
    const paper = id => { const q = quotes.find(x => x.id === id); return q && { quoteNo: q.quoteNo || '', company: q.company, contact: q.contact, model: q.model, qty: q.units, unitPrice: q.unitPrice, discount: q.discount, createDate: q.created, validUntil: q.expiry, note: q.note } }
    container.querySelectorAll('.print-btn').forEach(b => b.addEventListener('click', () => { const q = paper(b.dataset.id); if (q) printCorpQuote(q) }))
    container.querySelectorAll('.copy-btn').forEach(b => b.addEventListener('click', () => { const q = paper(b.dataset.id); if (q) copyText(corpQuoteText(q)) }))
    container.querySelectorAll('.edit-btn').forEach(b => b.addEventListener('click', () => { const q = quotes.find(x=>x.id===b.dataset.id); if(q) openEditModal(q) }))
    document.getElementById('create-quote-btn')?.addEventListener('click', () => openEditModal())
  }

  function openEditModal(q = null) {
    openModal({
      title: q ? '✏️ แก้ไข Quote' : '+ สร้าง Fleet Quote',
      size: 'md',
      body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">บริษัท *</label><input class="input" id="fq-company" value="${esc(q?.company||'')}"></div>
        <div class="input-group"><label class="input-label">ผู้ติดต่อ</label><input class="input" id="fq-contact" value="${esc(q?.contact||'')}"></div>
        <div class="input-group"><label class="input-label">รุ่นรถ</label>
          <select class="input" id="fq-model">${modelOptionsHtml(q?.model || '')}</select>
        </div>
        <div class="input-group"><label class="input-label">จำนวน (คัน)</label><input class="input" type="number" id="fq-units" value="${__escA(q?.units||1)}"></div>
        <div class="input-group"><label class="input-label">ราคาต่อคัน</label><input class="input" type="number" id="fq-price" value="${__escA(q?.unitPrice||'')}" placeholder="ว่าง = ราคาเริ่มต้นของรุ่น"></div>
        <div class="input-group"><label class="input-label">ส่วนลด (%)</label><input class="input" type="number" id="fq-discount" min="0" max="30" value="${__escA(q?.discount||0)}"></div>
        <div class="input-group"><label class="input-label">วันหมดอายุ</label><input class="input" type="date" id="fq-expiry" value="${q?.expiry||addDays(30)}"></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">หมายเหตุ</label><input class="input" id="fq-note" value="${esc(q?.note||'')}"></div>
      </div>`,
      async onConfirm() {
        const company = document.getElementById('fq-company')?.value?.trim()
        if (!company) { showToast('❗ กรุณากรอกชื่อบริษัท','error'); return false }
        const data = {
          company, contact: document.getElementById('fq-contact')?.value||'',
          model: document.getElementById('fq-model')?.value||(q?.model||''),
          units: parseInt(document.getElementById('fq-units')?.value)||1,
          unitPrice: parseInt(document.getElementById('fq-price')?.value)||modelStartPrice(document.getElementById('fq-model')?.value||''),
          discount: parseInt(document.getElementById('fq-discount')?.value)||0,
          expiry: document.getElementById('fq-expiry')?.value||addDays(30),
          note: document.getElementById('fq-note')?.value||'',
        }
        try {
          if (q) await updateDocData('fleet_quotes', q.id, data)
          else await createDoc('fleet_quotes', { ...data, status:'draft', created: addDays(0) })
          showToast('✅ บันทึก Quote แล้ว','success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

