/**
 * Price Negotiation Log — บันทึกประวัติการต่อราคา / อนุมัติส่วนลด
 * Route: /crm/price-negotiation
 */
import { okToDecide } from '../../utils/ownRequest.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { openModal } from '../../utils/modal.js'
import { navigate } from '../../core/router.js'
import { showToast, getState } from '../../core/store.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { mineRows } from '../../utils/sellerView.js'
import { createDoc, updateDocData, seedDemoData, listLive } from '../../core/db.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { myName } from '../../utils/myName.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { discountNotice } from '../../utils/discountApproval.js'
import { pickVehicle } from '../../utils/quoteCopy.js'
import { attachCustomerPicker } from '../../utils/customerPickUi.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'


const STATUS_CFG = {
  approved: { label:'อนุมัติแล้ว', bg:'var(--success)',    icon:'✅' },
  pending:  { label:'รออนุมัติ',   bg:'var(--warning)',    icon:'⏳' },
  rejected: { label:'ปฏิเสธ',     bg:'var(--danger)',     icon:'❌' },
  cancelled:{ label:'ยกเลิกแล้ว', bg:'var(--text-muted)', icon:'🚫' },
}

const APPROVER_ROLES = ['manager', 'owner', 'admin']

const NEG_FORM = {
  icon: '💬', editText: 'แก้คำขอส่วนลด', col: 'price_negotiations', nameOf: r => `คำขอของ ${r.customer}`,
  fields: [
    { key: 'customer', label: 'ลูกค้า', required: true },
    { key: 'model', label: 'รุ่นรถ', required: true },
    { key: 'listPrice', label: 'ราคาตั้ง (บาท)', type: 'number' },
    { key: 'discount', label: 'ส่วนลดที่ขอ (บาท)', type: 'number', required: true },
    { key: 'reason', label: 'เหตุผล', type: 'textarea' },
  ],
  check: row => row.listPrice && row.discount >= row.listPrice ? 'ส่วนลดมากกว่าราคารถ' : '',
  toSave: row => ({ ...row, listPrice: row.listPrice || 0, offerPrice: row.listPrice ? row.listPrice - row.discount : 0, discPct: row.listPrice ? +(row.discount / row.listPrice * 100).toFixed(1) : 0 }),
}

export default async function PriceNegotiationPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  const me = getState('user') || {}
  let openedFromLink = false
  // เดิมพนักงานคนไหนก็กด "อนุมัติ/ปฏิเสธ" ส่วนลดของตัวเองได้เลย (ไม่มีการเช็คสิทธิ์ในหน้าจอเลย ตกอยู่ใต้
  // Firestore Rules แบบเปิดกว้าง isStaff()) แก้ Rules ให้จำกัดจริงแล้ว (เฉพาะผู้จัดการขึ้นไป) ตรงนี้แค่ซ่อน
  // ปุ่มไม่ให้พนักงานทั่วไปเห็นเป็นชั้นป้องกันซ้อน (UX เท่านั้น การบังคับใช้จริงอยู่ที่ Rules)
  const canApprove = APPROVER_ROLES.includes(getState('role') || me.role || 'staff')

  let NEGOTIATIONS = []
  let filterStatus = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { NEGOTIATIONS = await listLive('price_negotiations', companyScopeFilters(), 'date', 'desc', 2000) } catch (e) { NEGOTIATIONS = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function negRow(n) {
    const cfg        = STATUS_CFG[n.status] || UNKNOWN_STATUS
    const approveBtn = n.status==='pending' && canApprove ? '<button class="btn btn-xs btn-primary appr-btn" data-id="' + escHtml(n.id) + '" style="font-size:0.68rem">✅ อนุมัติ</button>' : ''
    const rejectBtn  = n.status==='pending' && canApprove ? '<button class="btn btn-xs btn-secondary rej-btn" data-id="' + escHtml(n.id) + '" style="font-size:0.68rem">❌ ปฏิเสธ</button>' : ''
    // (v1.0.1907) อนุมัติแล้ว → ทำใบเสนอราคาต่อได้ทันที (ชื่อ/รุ่น/ส่วนลดกรอกให้)
    const quoteBtn = n.status==='approved' ? '<button class="btn btn-xs btn-primary qt-btn" data-id="' + escHtml(n.id) + '" style="font-size:0.68rem">📄 ทำใบเสนอราคา</button>' : ''
    const approverLine = n.approver ? ' · โดย ' + escHtml(n.approver) : ''
    return '<div class="card" style="padding:14px">' +
      '<div style="display:flex;align-items:flex-start;gap:12px">' +
        '<div style="font-size:1.6rem">💬</div>' +
        '<div style="flex:1;min-width:0">' +
          '<div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px 6px;margin-bottom:4px">' +
            '<span style="font-weight:700;font-size:0.88rem">' + escHtml(n.customer) + '</span>' +
            '<span style="font-size:0.66rem;background:var(--surface-2);padding:1px 7px;border-radius:8px">' + escHtml(n.model) + '</span>' +
            '<span style="font-size:0.62rem;background:' + cfg.bg + ';color:#fff;padding:1px 7px;border-radius:8px">' + cfg.icon + ' ' + cfg.label + '</span>' +
          '</div>' +
          '<div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:6px">เซลส์: ' + escHtml(n.sales) + (n.via === 'line' ? ' · <span style="color:#06c755;font-weight:600">📱LINE</span>' : '') + ' · ' + formatDate(n.date) + approverLine + '</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:4px 14px;font-size:0.74rem">' +
            // (v1.0.1973) คำขอจาก LINE/LAMI ที่ไม่รู้ราคา List → ไม่โชว์ "฿0" ให้งง แสดงแค่ยอดส่วนลด
            (Number(n.listPrice) > 0 ? '<span>💰 ราคาป้าย ฿' + Number(n.listPrice).toLocaleString('en-US') + '</span>' : '') +
            (Number(n.offerPrice) > 0 ? '<span style="color:var(--warning)">🤝 เสนอ ฿' + Number(n.offerPrice).toLocaleString('en-US') + '</span>' : '') +
            '<span style="color:var(--danger);font-weight:700">💸 ส่วนลด ฿' + (Number(n.discount) || 0).toLocaleString('en-US') + (Number(n.discPct) > 0 ? ' (' + n.discPct + '%)' : '') + '</span>' +
          '</div>' +
          (n.reason ? '<div style="font-size:0.72rem;color:var(--text-secondary);margin-top:5px;overflow-wrap:anywhere">📝 เหตุผล: ' + escHtml(n.reason) + '</div>' : '') +
          (quoteBtn ? '<div style="margin-top:8px">' + quoteBtn + '</div>' : '') +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0">' + approveBtn + rejectBtn + (n.status === 'pending' && canApprove ? editBtn(n.id) : '') + '</div>' +
      '</div>' +
    '</div>'
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    let rows = filterStatus==='all' ? NEGOTIATIONS : NEGOTIATIONS.filter(n=>n.status===filterStatus)

    const approved  = NEGOTIATIONS.filter(n=>n.status==='approved').length
    const pending   = NEGOTIATIONS.filter(n=>n.status==='pending').length
    const totalDisc = NEGOTIATIONS.filter(n=>n.status==='approved').reduce((s,n)=>s+(Number(n.discount)||0),0)
    const avgDisc   = NEGOTIATIONS.filter(n=>n.status==='approved').length
      ? (NEGOTIATIONS.filter(n=>n.status==='approved').reduce((s,n)=>s+(Number(n.discPct)||0),0)/approved).toFixed(1) : '0'

    const statusBtns = ['all','approved','pending','rejected'].map(s=>{
      const lbl = s==='all'?'ทั้งหมด':STATUS_CFG[s].icon+' '+STATUS_CFG[s].label
      return '<button class="btn btn-xs '+(filterStatus===s?'btn-primary':'btn-secondary')+' stat-btn" data-s="'+s+'">'+lbl+'</button>'
    }).join('')

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">💬 ขอส่วนลด / ต่อรองราคา</div>
            <div class="page-subtitle">บันทึกประวัติการต่อราคา · ${NEGOTIATIONS.length} รายการ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="new-neg-btn">+ ขอส่วนลด</button>
          </div>
        </div>
        </section>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:16px">
          ${sc('✅ อนุมัติ', approved+' รายการ', 'var(--success)')}
          ${sc('⏳ รออนุมัติ', pending+' รายการ', 'var(--warning)')}
          ${sc('💸 ส่วนลดรวม', '฿'+totalDisc.toLocaleString(), 'var(--danger)')}
          ${sc('📊 ส่วนลดเฉลี่ย', avgDisc+'%', 'var(--primary)')}
        </div>
        <div style="display:flex;gap:6px;margin-bottom:14px">${statusBtns}</div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${rows.map(n=>negRow(n)).join('')}
          ${rows.length===0?'<div style="text-align:center;padding:30px;color:var(--text-muted)">ไม่พบรายการ</div>':''}
        </div>
      </div>`

    bindEdit(container, NEG_FORM, NEGOTIATIONS, loadData)
    container.querySelectorAll('.stat-btn').forEach(b=>b.addEventListener('click',()=>{filterStatus=b.dataset.s;render()}))
    container.querySelectorAll('.appr-btn').forEach(b=>b.addEventListener('click', async ()=>{
      const n=NEGOTIATIONS.find(x=>x.id===b.dataset.id)
      if (!n || !await okToDecide(n.sales, n.byUid)) return
      try {
        await updateDocData('price_negotiations', n.id, { status:'approved', approver: myName() })
        notifyTeam(discountNotice({ ...n, status: 'approved', approver: myName() })).catch(() => {})
        showToast('✅ อนุมัติส่วนลด '+n.customer+' ฿'+(Number(n.discount) || 0).toLocaleString('en-US'),'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.rej-btn').forEach(b=>b.addEventListener('click', async ()=>{
      const n=NEGOTIATIONS.find(x=>x.id===b.dataset.id)
      if (!n) return
      try {
        await updateDocData('price_negotiations', n.id, { status:'rejected', approver: myName() })
        notifyTeam(discountNotice({ ...n, status: 'rejected', approver: myName() })).catch(() => {})
        showToast('❌ ปฏิเสธส่วนลด '+n.customer,'warning')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.qt-btn').forEach(b=>b.addEventListener('click', ()=>{
      const n=NEGOTIATIONS.find(x=>x.id===b.dataset.id)
      if (!n) return
      try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify({ customerId: n.customerId || '', phone: n.phone || '', customerName: n.customer || '', interestedModel: n.model || '', discount: Number(n.discount) || 0, salesperson: n.sales || '' })) } catch (e) { /* เปิดหน้าเปล่าแทน */ }
      navigate('/crm/quotation')
    }))
    document.getElementById('new-neg-btn')?.addEventListener('click',()=>openNewModal())
    // ?new=1&c=<ลูกค้า>&m=<รุ่น>&d=<ส่วนลด> (จาก LAMI) → เปิดฟอร์มขอส่วนลดที่กรอกไว้ให้ ครั้งเดียว
    { const sp = new URLSearchParams(location.search); if (sp.get('new') === '1' && !openedFromLink) { openedFromLink = true; openNewModal({ customer: sp.get('c') || '', modelText: sp.get('m') || '', amount: Number(sp.get('d')) || 0, reason: sp.get('w') || '' }) } }
  }

  function openNewModal(pre = null) {
    let picker = null
    openModal({
      title:'💬 ขอส่วนลดพิเศษ', size:'sm',
      body:`<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:8px">
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ลูกค้า *</label><input class="input" id="pn-cust" style="width:100%;margin-top:3px" placeholder="ชื่อลูกค้า..."></div>
        <div id="pn-cust-sug" class="cp-box"></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">รุ่นรถ</label>
          <select class="input" id="pn-model" style="width:100%;margin-top:3px">
            ${[...new Set(getVehicles().map(v => `${v.brand} ${v.model}${v.variant ? ' ' + v.variant : ''}`.trim()))].map(m => `<option>${escHtml(m)}</option>`).join('')}
          </select></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ราคาป้าย (บ.) *</label><input class="input" id="pn-list" type="number" style="width:100%;margin-top:3px" placeholder="0"></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ราคาที่เสนอ (บ.) *</label><input class="input" id="pn-offer" type="number" style="width:100%;margin-top:3px" placeholder="0"></div>
        </div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">เหตุผล (ผู้จัดการเห็นตอนอนุมัติ)</label><input class="input" id="pn-why" maxlength="200" style="width:100%;margin-top:3px" placeholder="เช่น ลูกค้าเทียบราคาอีกร้าน" value="${escHtml(pre?.reason || '')}"></div>
      </div>`,
      confirmText:'📤 ส่งขออนุมัติ',
      async onConfirm() {
        const cust=document.getElementById('pn-cust')?.value?.trim()
        const list=parseInt(document.getElementById('pn-list')?.value)||0
        const offer=parseInt(document.getElementById('pn-offer')?.value)||0
        if(!cust||!list||!offer){showToast('กรอกข้อมูลให้ครบ','warning');return false}
        const disc=list-offer
        const discPct=+(disc/list*100).toFixed(1)
        const model=document.getElementById('pn-model')?.value||''
        try {
          const pc = picker?.id ? (picker.list().find(c => c.id === picker.id) || null) : null
          const rec = {customer:cust,...(pc ? { customerId: pc.id, phone: pc.phone || '' } : {}),model,listPrice:list,offerPrice:offer,discount:disc,discPct,status:'pending',sales: myName(),salesUid: me.uid || '',date:todayBangkok(),approver:'',...(document.getElementById('pn-why')?.value?.trim() ? { reason: document.getElementById('pn-why').value.trim() } : {}),companyId: myEffectiveCompanyId()}
          const newId = await createDoc('price_negotiations', rec)
          // (v1.0.1783) ผู้จัดการ/เจ้าของได้แจ้งเตือนทันที (ในแอป + LINE ที่ลงทะเบียนไว้) — ไม่ต้องรอเปิดหน้านี้เอง
          notifyTeam({ ...discountNotice(rec), apprRef: newId ? 'price_negotiations/' + newId : '' }).catch(() => {})
          showToast('📤 ส่งขออนุมัติส่วนลด ฿'+disc.toLocaleString()+' แล้ว','success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
    // (v1.0.1991) พิมพ์ชื่อ → แนะนำลูกค้าเดิม กดเลือกแล้วผูกคำขอกับลูกค้า + เลือกรุ่นที่สนใจให้
    const pBox = document.getElementById('pn-cust-sug')
    if (pBox) picker = attachCustomerPicker({ nameEl: document.getElementById('pn-cust'), box: pBox,
      load: () => mineRows(listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000), 'assignedTo'),
      onPick: c => { const s2 = document.getElementById('pn-model'); const k = x => String(x || '').replace(/\s+/g, '').toLowerCase(); const o = c.interestedModel && s2 && [...s2.options].find(x => k(x.value).includes(k(c.interestedModel)) || k(c.interestedModel).includes(k(x.value))); if (o) { s2.value = o.value; s2.dispatchEvent(new Event('change')) } } })
    // (v1.0.1965) เลือกรุ่นแล้วเติมราคาป้าย ให้ · เปิดจาก LAMI "ขอส่วนลด <ชื่อ> <รุ่น> <ยอด>" เติมทุกช่องให้
    const sel = document.getElementById('pn-model'), list = document.getElementById('pn-list'), offer = document.getElementById('pn-offer')
    if (!sel || !list) return
    const lbl = v => `${v.brand} ${v.model}${v.variant ? ' ' + v.variant : ''}`.trim()
    const priceOf = m => Number((getVehicles().find(v => lbl(v) === m) || {}).price) || 0
    const fill = () => { const p = priceOf(sel.value); if (p) { list.value = p; if (pre?.amount && offer) offer.value = p - pre.amount } }
    sel.addEventListener('change', fill)
    if (pre) {
      const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
      const want = k(pre.modelText)
      // (v1.0.2900) "S05 max" → S05 BEV MAX (เดิมหาไม่เจอแล้วค้างที่รถคันแรกในรายการ ราคาผิดคัน)
      const car = pre.modelText ? pickVehicle(getVehicles().filter(v => Number(v.price) > 0), pre.modelText) : null
      const opt = want && ((car && [...sel.options].find(o => o.value === lbl(car))) || [...sel.options].find(o => k(o.value).includes(want)))
      if (opt) sel.value = opt.value
      const c = document.getElementById('pn-cust'); if (c && pre.customer) c.value = pre.customer
    }
    fill()
  }

  function sc(l,v,c){
    return `<div class="card" style="padding:14px 16px"><div style="font-size:0.72rem;color:var(--text-muted)">${l}</div><div style="font-size:1.1rem;font-weight:900;color:${c};margin-top:2px">${v}</div></div>`
  }

  await loadData()
}
