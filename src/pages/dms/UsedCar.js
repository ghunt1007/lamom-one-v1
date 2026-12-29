/**
 * Used Car Management — ซื้อ-ขายรถมือสอง ประเมิน ตั้งราคา
 * Route: /dms/used-car
 */
import { seesCost } from '../../utils/costView.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatDate, formatCurrency, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { usedProfit, usedDays, usedSummary, fixCost, askChange, priceAge, usedAges, prepState, prepTap, slowStep } from '../../utils/usedCost.js'
import { myName } from '../../utils/myName.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { tradeTodo, TRADE_STEPS } from '../../utils/tradeClear.js'
import { readDoc, createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { carOf } from '../../utils/carLabel.js'

const STATUS_CFG = {
  for_sale:   { label:'ขายอยู่',     bg:'var(--success)',     icon:'🏷️' },
  inspection: { label:'ประเมินอยู่', bg:'var(--warning)',     icon:'🔍' },
  reserved:   { label:'จองแล้ว',     bg:'var(--primary)',     icon:'🔒' },
  sold:       { label:'ขายแล้ว',     bg:'var(--text-muted)',  icon:'🏁' },
}

// (v1.0.3294) แก้ได้ทุกช่อง ลบรถที่รับเข้าผิดได้ (เดิมแก้ได้แค่ราคา)
const FORM = {
  icon: '🚗', col: 'used_cars', nameOf: c => `${carOf(c)} ${c.plate || ''}`,
  fields: [
    { key: 'plate', label: 'ทะเบียน', required: true }, { key: 'brand', label: 'ยี่ห้อ', required: true }, { key: 'model', label: 'รุ่น', required: true }, { key: 'year', label: 'ปี', type: 'number' }, { key: 'km', label: 'เลขไมล์ (กม.)', type: 'number' }, { key: 'date', label: 'วันที่รับเข้า', type: 'date' },
    { key: 'appraisal', cls: 'cost-only', label: 'ราคารับซื้อ (บาท)', type: 'number', required: true }, { key: 'asking', label: 'ราคาตั้งขาย (บาท)', type: 'number', required: true }, { key: 'note', label: 'หมายเหตุ', type: 'textarea' },
  ],
  toSave: (row, c) => ({ ...row, ...askChange(c, row.asking, todayBangkok()) }),
  keep: c => c.tradeInId ? 'รถคันนี้มาจากรายการเทิร์น ลบที่หน้ารถเทิร์นก่อน' : c.status === 'reserved' ? 'มีคนจองอยู่ ยกเลิกจองก่อนจึงลบได้' : '',
}

// (v1.0.3357) ค่าซ่อม ทำสี ยาง ล้าง เอกสาร ก่อนขาย นับเป็นทุนของคันนั้น
const FIX_FORM = {
  icon: '🔧', editText: 'ค่าปรับสภาพ', col: 'used_cars', step: true, nameOf: c => carOf(c),
  detail: c => `<div style="font-size:0.82rem;margin-bottom:12px"><b>${escHtml(carOf(c))}</b>${(c.fixes || []).map(x => `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--border)"><span>${escHtml(x.what)}${x.shop ? ` · ${escHtml(x.shop)}` : ''}<br><small style="color:var(--text-muted)">${formatDate(x.date)}${x.booked === 'yes' ? ' · ลงรายจ่ายแล้ว' : ''}</small></span><b>${formatCurrency(x.cost)}</b></div>`).join('') || '<div style="color:var(--text-muted)">ยังไม่มีรายการ</div>'}${c.fixes?.length ? `<div style="text-align:right;padding-top:6px"><b>รวม ${formatCurrency(fixCost(c))}</b></div>` : ''}</div>`,
  fields: [
    { key: 'what', label: 'ทำอะไร', required: true, suggest: ['ซ่อมเครื่องและช่วงล่าง', 'ทำสี', 'เปลี่ยนยาง', 'เปลี่ยนแบตเตอรี่', 'ขัดเคลือบและล้าง', 'ค่าโอนและเอกสาร'] }, { key: 'cost', label: 'ค่าใช้จ่าย (บาท)', type: 'number', required: true },
    { key: 'date', label: 'วันที่', type: 'date', required: true }, { key: 'shop', label: 'ร้านหรืออู่' },
    { key: 'booked', label: 'เงินก้อนนี้ลงเป็นรายจ่ายในระบบแล้วไหม', type: 'select', required: true, wide: true, options: { no: 'ยังไม่ได้ลง', yes: 'ลงแล้ว (ใบเบิก เงินสดย่อย หรือขออนุมัติจ่าย)' } },
  ],
  formValue: () => ({ date: todayBangkok(), booked: 'no' }),
  check: row => row.date > todayBangkok() ? 'วันที่ต้องไม่เกินวันนี้' : '',
  toSave: (row, c) => ({ fixes: [...(c.fixes || []), row] }),
  actions: (c, reload) => c.fixes?.length ? [setTo('used_cars', c, '↩️ เอารายการล่าสุดออก', { fixes: c.fixes.slice(0, -1) }, reload)] : [],
}

export default async function UsedCarPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let usedCars = []
  let loading = true

  async function loadData() {
    loading = true
    try { usedCars = await listLive('used_cars', [], 'date', 'desc', 2000) } catch (e) { usedCars = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  let filterStatus = 'all'

  function carRow(c) {
    const cfg        = STATUS_CFG[c.status] || UNKNOWN_STATUS
    const margin     = usedProfit(c), days = usedDays(c, todayBangkok()), fix = fixCost(c), price = priceAge(c, todayBangkok()), prep = prepState(c, todayBangkok())
    const marginCol  = margin == null ? 'var(--text-muted)' : margin >= 0 ? 'var(--success)' : 'var(--danger)'
    const marginStr  = margin == null ? (Number(c.appraisal) > 0 ? 'รอตั้งราคา' : 'รอใส่ราคารับซื้อ') : (margin >= 0 ? '+' : '') + margin.toLocaleString() + ' บ.'
    const fixBtn     = '<button class="btn btn-xs btn-secondary fix-btn cost-only" data-id="' + escHtml(c.id) + '" style="font-size:0.68rem">🔧 ค่าปรับสภาพ</button>'
    const buyerLine  = c.buyer ? ' · ผู้ซื้อ: ' + escHtml(c.buyer) : ''
    const sellBtn    = (c.status==='for_sale' || c.status==='reserved') ? '<button class="btn btn-xs btn-primary sell-btn" data-id="' + escHtml(c.id) + '" style="font-size:0.68rem">💵 บันทึกขาย</button>' : ''
    const approveBtn = c.status==='inspection' ? '<button class="btn btn-xs btn-primary approve-btn" data-id="' + escHtml(c.id) + '" style="font-size:0.68rem">✅ อนุมัติ</button>' : ''
    // เดิมไม่มีปุ่มไหนตั้งสถานะ 'reserved' เลยแม้แต่จุดเดียว ทำให้แท็บ "จองแล้ว" ว่างเปล่าตลอด (ไม่มีทางเข้าสู่
    // สถานะนี้ได้จริง) แก้ให้เพิ่มปุ่มจองรถ/ยกเลิกจองที่ตั้ง-ยกเลิกสถานะนี้ได้จริง
    const reserveBtn = c.status==='for_sale'  ? '<button class="btn btn-xs btn-secondary reserve-btn" data-id="' + escHtml(c.id) + '" style="font-size:0.68rem">🔒 จองรถ</button>' : ''
    const cancelResBtn = c.status==='reserved' ? '<button class="btn btn-xs btn-secondary cancel-res-btn" data-id="' + escHtml(c.id) + '" style="font-size:0.68rem">↺ ยกเลิกจอง</button>' : ''
    const editBtn    = c.status!=='sold'       ? '<button class="btn btn-xs btn-secondary edit-btn" data-id="' + escHtml(c.id) + '" style="font-size:0.68rem">✏️ แก้ไข</button>' : ''
    return `<div class="card" style="padding:14px">
      <div style="display:flex;align-items:flex-start;gap:12px">
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap">
            <span style="font-weight:700;font-size:0.9rem">${escHtml(carOf(c))}</span>
            <span style="font-size:0.66rem;background:var(--surface-2);padding:1px 7px;border-radius:8px">${c.year}</span>
            <span style="font-size:0.62rem;background:${cfg.bg};color:#fff;padding:1px 8px;border-radius:8px">${cfg.icon} ${cfg.label}</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px;line-height:1.6">
            ทะเบียน ${escHtml(c.plate)} · ${(Number(c.km) || 0).toLocaleString()} กม. · รับเข้า ${formatDate(c.date)}${buyerLine}
            ${days ? `<div style="color:var(--${days.late ? 'danger' : 'text-muted'})">⏱ ${days.text}</div>` : ''}
            ${price?.due || price?.was ? `<div style="color:var(--${price.due ? 'warning' : 'text-muted'})">🏷️ ตั้งราคานี้มา ${price.days} วัน${price.was ? ` เดิม ${formatCurrency(price.was)}` : ''}${price.due ? ' ลองเทียบราคาตลาดอีกครั้ง' : ''}</div>` : ''}
          </div>
          <div style="display:flex;gap:4px 16px;flex-wrap:wrap;font-size:0.8rem">
            <span class="cost-only">💰 รับซื้อ ฿${(Number(c.appraisal) || 0).toLocaleString()}</span>
            ${fix ? `<span class="cost-only">🔧 ปรับสภาพ ฿${fix.toLocaleString()}</span>` : ''}
            <span>${c.status === 'sold' ? '🏁 ขายได้' : '🏷️ ตั้งขาย'} ฿${(Number(c.status === 'sold' ? c.sold : c.asking) || 0).toLocaleString()}</span>
            <span class="cost-only" style="color:${marginCol};font-weight:700">กำไร ${marginStr}</span>
          </div>
        </div>
      </div>
      ${prep ? `<div style="margin-top:10px"><div style="font-size:0.76rem;color:var(--${prep.done ? 'success' : prep.stuck > 3 ? 'warning' : 'text-muted'});margin-bottom:6px">${prep.done ? '✅ เตรียมครบแล้ว ตั้งราคาแล้วกดอนุมัติได้เลย' : `ตอนนี้: ${prep.now.label}${prep.stuck ? ` ค้างมา ${prep.stuck} วัน` : ''}`}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${prep.steps.map(s => `<button class="btn btn-xs ${s.at ? 'btn-success' : 'btn-secondary'} prep-btn" data-id="${escHtml(c.id)}" data-k="${s.key}" aria-pressed="${!!s.at}" title="${s.at ? `เสร็จ ${formatDate(s.at)} ${escHtml(s.by)}` : 'กดเมื่อเสร็จ'}">${s.at ? '✓ ' : ''}${s.label}</button>`).join('')}</div></div>` : ''}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${sellBtn}${approveBtn}${reserveBtn}${cancelResBtn}${fixBtn}${editBtn}</div>
    </div>`
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    let rows = usedCars
    const stale = usedCars.filter(c => priceAge(c, todayBangkok())?.due), ages = usedAges(usedCars, todayBangkok())
    if (filterStatus === 'stale') rows = stale
    else if (filterStatus !== 'all') rows = rows.filter(c=>c.status===filterStatus)

    const forSale    = usedCars.filter(c=>c.status==='for_sale').length
    const inspection = usedCars.filter(c=>c.status==='inspection').length
    const soldCount  = usedCars.filter(c=>c.status==='sold').length
    const slow = slowStep(usedCars), sum = usedSummary(usedCars), totalMargin = sum.profit

    const statusBtns = ['all','for_sale','inspection','reserved','sold'].map(s=>{
      const label = s==='all' ? 'ทั้งหมด' : STATUS_CFG[s].icon + ' ' + STATUS_CFG[s].label
      return '<button class="btn btn-xs ' + (filterStatus===s?'btn-primary':'btn-secondary') + ' stat-btn" data-s="' + s + '">' + label + '</button>'
    }).join('') + (stale.length || filterStatus === 'stale' ? `<button class="btn btn-xs ${filterStatus === 'stale' ? 'btn-primary' : 'btn-secondary'} stat-btn" data-s="stale">🏷️ ควรทบทวนราคา ${stale.length}</button>` : '')

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚗 รถมือสอง</div>
            <div class="page-subtitle">ซื้อ-ขายรถมือสอง ประเมิน ตั้งราคา · ${usedCars.length} คัน</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-car-btn">+ รับรถมือสองเข้า</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${sc('🏷️ ขายอยู่', forSale+' คัน', 'var(--success)')}
          ${sc('🔍 ประเมินอยู่', inspection+' คัน', 'var(--warning)')}
          ${sc('🏁 ขายแล้ว', soldCount+' คัน', 'var(--text-muted)')}
          ${!seesCost() ? '' : sc('💰 กำไรรวม', '฿'+totalMargin.toLocaleString(), totalMargin>=0?'var(--success)':'var(--danger)')}
        </div>

        ${sum.prep != null || (sum.blind && seesCost()) ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:12px">${[sum.prep != null && `⏱ รับรถจนพร้อมขายเฉลี่ย ${sum.prep} วัน${slow ? ` ช้าสุดที่ขั้น${slow.label} ${slow.days} วัน` : ''}`, sum.blind && seesCost() && `⚠️ ขายแล้ว ${sum.blind} คันยังไม่ใส่ราคารับซื้อหรือราคาขาย จึงยังไม่นับในกำไร`].filter(Boolean).join('<br>')}</div>` : ''}

        ${ages.some(Boolean) ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:12px">รถที่ยังไม่ขาย: ไม่เกิน 30 วัน ${ages[0]} คัน, 31 ถึง 60 วัน ${ages[1]} คัน, <span style="${ages[2] ? 'color:var(--danger)' : ''}">เกิน 60 วัน ${ages[2]} คัน</span></div>` : ''}
        <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">${statusBtns}</div>

        <div style="display:flex;flex-direction:column;gap:8px">
          ${rows.map(c=>carRow(c)).join('')}
          ${rows.length===0?'<div style="text-align:center;padding:30px;color:var(--text-muted)">ไม่พบรายการ</div>':''}
        </div>
      </div>`

    container.querySelectorAll('.stat-btn').forEach(b=>b.addEventListener('click',()=>{filterStatus=b.dataset.s;render()}))
    container.querySelectorAll('.sell-btn').forEach(b=>b.addEventListener('click', ()=>{
      const c=usedCars.find(x=>x.id===b.dataset.id)
      if (c) openSellModal(c)
    }))
    container.querySelectorAll('.approve-btn').forEach(b=>b.addEventListener('click', async ()=>{
      const c=usedCars.find(x=>x.id===b.dataset.id)
      if (!c) return
      if (!(Number(c.asking) > 0)) { showToast('❗ ใส่ราคาตั้งขายก่อน', 'warning'); return openRecord(FORM, c, { reload: loadData }) }
      try {
        await updateDocData('used_cars', c.id, { status:'for_sale', readyDate: todayBangkok() })
        showToast('✅ อนุมัติ '+c.brand+' '+c.model+' ตั้งขายแล้ว','success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.reserve-btn').forEach(b=>b.addEventListener('click',()=>{
      const c=usedCars.find(x=>x.id===b.dataset.id)
      if (c) openReserveModal(c)
    }))
    container.querySelectorAll('.cancel-res-btn').forEach(b=>b.addEventListener('click', async ()=>{
      const c=usedCars.find(x=>x.id===b.dataset.id)
      if (!c) return
      try {
        await updateDocData('used_cars', c.id, { status:'for_sale', buyer:'' })
        showToast('↺ ยกเลิกการจอง '+c.brand+' '+c.model+' แล้ว','success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.prep-btn').forEach(b => b.addEventListener('click', async () => {
      const c = usedCars.find(x => x.id === b.dataset.id); if (!c) return
      b.disabled = true
      const patch = prepTap(c, b.dataset.k, todayBangkok(), myName())
      try { await updateDocData('used_cars', c.id, patch); Object.assign(c, patch); render() } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.fix-btn').forEach(b=>b.addEventListener('click',()=>{ const c=usedCars.find(x=>x.id===b.dataset.id); if (c) openRecord(FIX_FORM, c, { reload: loadData }) }))
    container.querySelectorAll('.edit-btn').forEach(b=>b.addEventListener('click',()=>{
      const c=usedCars.find(x=>x.id===b.dataset.id)
      if(c) openRecord(FORM, c, { reload: loadData })
    }))
    document.getElementById('add-car-btn')?.addEventListener('click',()=>openAddModal())
  }

  // (v1.0.3356) รถเทิร์นที่ยังไม่ปิดหนี้หรือยังไม่ได้เล่ม ขายได้แต่ต้องรู้ก่อน
  async function sellWarning(c) {
    if (!c.tradeInId) return ''
    const t = await readDoc('trade_ins', c.tradeInId).catch(() => null), todo = tradeTodo(t)
    return todo.length ? `<div style="font-size:0.8rem;color:var(--danger);line-height:1.6">⚠️ รถคันนี้ยังไม่ได้บันทึกว่า ${todo.map(k => TRADE_STEPS[k]).join(' · ')}${todo.includes('payoff') ? ` (หนี้ ${formatCurrency(t.outstandingLoan)})` : ''}<br>ถ้าทำแล้วไปบันทึกที่หน้ารถเทิร์น ปุ่มเคลียร์รถ</div>` : ''
  }

  function openSellModal(c) {
    // เดิมกดปุ่ม "บันทึกขาย" แล้ว hardcode ชื่อผู้ซื้อเป็น "ลูกค้าใหม่" เสมอ และราคาขายจริงเท่ากับราคาตั้งขาย
    // เป๊ะๆทุกครั้ง (ไม่มีช่องกรอกราคาต่อรองจริง) แก้ให้ถามชื่อผู้ซื้อ+ราคาขายจริงก่อนบันทึก
    openModal({
      title: '💵 บันทึกขาย — ' + escHtml(c.brand) + ' ' + escHtml(c.model),
      size: 'sm',
      body: `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:0.82rem">
          <div id="sl-warn"></div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ชื่อผู้ซื้อ *</label>
            <input id="sl-buyer" class="input" value="${escHtml(c.buyer||'')}" placeholder="ชื่อ-นามสกุล"></div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ราคาขายจริง (บาท) *</label>
            <input id="sl-price" type="number" class="input" value="${__escA(c.asking)}"></div>
        </div>
      `,
      confirmText: '🏁 บันทึกขาย',
      async onConfirm() {
        const buyer = document.getElementById('sl-buyer')?.value?.trim()
        const price = parseInt(document.getElementById('sl-price')?.value) || 0
        if (!buyer) { showToast('❗ กรอกชื่อผู้ซื้อ', 'error'); return false }
        if (!price) { showToast('❗ กรอกราคาขายจริง', 'error'); return false }
        try {
          await updateDocData('used_cars', c.id, { status:'sold', sold:price, buyer, soldDate: todayBangkok() })
          if (c.tradeInId) await updateDocData('trade_ins', c.tradeInId, { status:'sold' }).catch(() => {}) // (v1.0.2958) รถเทิร์นต้นทาง = ขายต่อแล้ว
          showToast('🏁 บันทึกขาย '+c.brand+' '+c.model+' แล้ว','success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
    sellWarning(c).then(h => { const w = document.getElementById('sl-warn'); if (w) w.innerHTML = h })
  }

  function openReserveModal(c) {
    openModal({
      title: '🔒 จองรถ — ' + escHtml(c.brand) + ' ' + escHtml(c.model),
      size: 'sm',
      body: `
        <div style="display:flex;flex-direction:column;gap:10px;font-size:0.82rem">
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ชื่อผู้จอง *</label>
            <input id="rv-buyer" class="input" placeholder="ชื่อ-นามสกุล"></div>
        </div>
      `,
      confirmText: '🔒 บันทึกการจอง',
      async onConfirm() {
        const buyer = document.getElementById('rv-buyer')?.value?.trim()
        if (!buyer) { showToast('❗ กรอกชื่อผู้จอง', 'error'); return false }
        try {
          await updateDocData('used_cars', c.id, { status: 'reserved', buyer })
          showToast(`🔒 จอง ${c.brand} ${c.model} ให้ ${buyer} แล้ว`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function openAddModal() {
    openModal({
      title:'🚗 รับรถมือสองเข้า', size:'sm',
      body:`<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:8px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ยี่ห้อ</label><input class="input" id="uc-brand" style="width:100%;margin-top:3px" placeholder="Toyota..."></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">รุ่น</label><input class="input" id="uc-model" style="width:100%;margin-top:3px" placeholder="Camry..."></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ปี</label><input class="input" id="uc-year" style="width:100%;margin-top:3px" placeholder="2023"></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">เลขไมล์</label><input class="input" id="uc-km" type="number" style="width:100%;margin-top:3px" placeholder="0"></div>
        </div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ทะเบียน</label><input class="input" id="uc-plate" style="width:100%;margin-top:3px" placeholder="กก-1234 กทม."></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ราคาประเมิน (บ.)</label><input class="input" id="uc-appr" type="number" style="width:100%;margin-top:3px" placeholder="0"></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ราคาตั้งขาย (บ.)</label><input class="input" id="uc-ask" type="number" style="width:100%;margin-top:3px" placeholder="0"></div>
        </div>
      </div>`,
      confirmText:'🚗 รับรถเข้า',
      async onConfirm() {
        const brand=document.getElementById('uc-brand')?.value?.trim()
        const model=document.getElementById('uc-model')?.value?.trim()
        if(!brand||!model){showToast('ใส่ยี่ห้อและรุ่น','warning');return false}
        const year=parseInt(document.getElementById('uc-year')?.value)||0
        if(!year){showToast('ใส่ปีรถ','warning');return false}
        const km=parseInt(document.getElementById('uc-km')?.value)||0
        const plate=document.getElementById('uc-plate')?.value?.trim()||'-'
        const appraisal=parseInt(document.getElementById('uc-appr')?.value)||0
        const asking=parseInt(document.getElementById('uc-ask')?.value)||0
        try {
          // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
          // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
          await createDoc('used_cars', { plate,brand,model,year,km,appraisal,asking,sold:0,status:'inspection',date:todayBangkok(),buyer:'' })
          showToast('🚗 รับ '+brand+' '+model+' เข้าสต็อก (รอประเมิน)','success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function sc(l,v,c) {
    return `<div class="card" style="padding:14px 16px">
      <div style="font-size:0.72rem;color:var(--text-muted)">${l}</div>
      <div style="font-size:1.1rem;font-weight:900;color:${c};margin-top:2px">${v}</div>
    </div>`
  }

  await loadData()
}
