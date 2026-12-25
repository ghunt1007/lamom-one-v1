/**
 * Stock Reservation Lock — ล็อคสต็อกรอโอน / ป้องกันซ้ำซ้อน
 * Route: /dms/reserve-lock
 */
import { formatDate, todayBangkok, daysFromToday } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { watchDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { myName } from '../../utils/myName.js'

const STATUS_CFG = {
  available: { label:'ว่าง',       bg:'var(--success)', icon:'✅' },
  reserved:  { label:'จองแล้ว',   bg:'var(--warning)', icon:'🔒' },
  locked:    { label:'ล็อคชั่วคราว',bg:'var(--danger)', icon:'🔐' },
  sold:      { label:'ขายแล้ว',   bg:'var(--text-muted)',icon:'🏁' },
}

function daysLeft(expiry) {
  if(!expiry) return null
  return daysFromToday(expiry)
}

export default async function ReserveLockPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let stock = []
  let loading = true

  // (v1.0.477) เปลี่ยนจาก listDocs (ดึงครั้งเดียว) เป็น watchDocs (real-time) — จุดประสงค์หน้านี้คือป้องกันการ
  // ล็อค/จองซ้ำซ้อน เดิมสองคนเปิดพร้อมกันจะไม่เห็นการล็อคของอีกฝ่ายจนกว่าจะออกแล้วกลับเข้าหน้าใหม่
  let unsubStock = () => {}
  function startWatch() {
    unsubStock()
    unsubStock = watchDocs('reservations', [], 'lockedAt', 'desc', 200, docs => {
      if (container.__routerGen !== myGen) { unsubStock(); return }
      stock = docs.filter(v => !v.deleted)
      loading = false
      render()
    })
  }
  async function loadData() {} // เหลือไว้เพราะโค้ดเดิมเรียกหลังบันทึกทุกจุด — listener ด้านบนอัปเดตให้อัตโนมัติแล้ว

  let filterStatus = 'all'
  let filterModel  = 'all'

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    let rows = stock
    if(filterStatus !== 'all') rows = rows.filter(v=>v.status===filterStatus)
    if(filterModel !== 'all')  rows = rows.filter(v=>v.model===filterModel)

    const models   = [...new Set(stock.map(v=>v.model))]
    const avail    = stock.filter(v=>v.status==='available').length
    const reserved = stock.filter(v=>v.status==='reserved').length
    const locked   = stock.filter(v=>v.status==='locked').length
    const expiringSoon = stock.filter(v=>v.expiry && daysLeft(v.expiry)<=3 && v.status!=='sold').length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔐 Stock Reservation Lock</div>
            <div class="page-subtitle">ล็อคสต็อกรอโอน · ป้องกันซ้ำซ้อน · ${stock.length} คัน</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="add-stock-btn">+ เพิ่มรถเข้าระบบ</button>
            <button class="btn btn-secondary" id="release-exp-btn">🔓 ปลดล็อคหมดอายุ</button>
            <button class="btn btn-primary" id="lock-btn">+ ล็อคสต็อก</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:14px">
          ${sc('✅ ว่าง', avail+' คัน', 'var(--success)')}
          ${sc('🔒 จองแล้ว', reserved+' คัน', 'var(--warning)')}
          ${sc('🔐 ล็อคชั่วคราว', locked+' คัน', 'var(--danger)')}
          ${sc('⚠️ ใกล้หมดอายุ', expiringSoon+' คัน', expiringSoon>0?'var(--danger)':'var(--text-muted)')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">
          ${['all','available','reserved','locked','sold'].map(s=>`
            <button class="btn btn-xs ${filterStatus===s?'btn-primary':'btn-secondary'} stat-btn" data-s="${s}">
              ${STATUS_CFG[s]?.icon||'🔍'} ${STATUS_CFG[s]?.label||'ทั้งหมด'}
            </button>`).join('')}
          <select class="input" id="model-filter" style="min-width:160px;margin-left:8px">
            <option value="all">ทุกรุ่น</option>
            ${models.map(m=>`<option value="${escHtml(m)}" ${filterModel===m?'selected':''}>${escHtml(m)}</option>`).join('')}
          </select>
        </div>

        <!-- Stock grid -->
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px, 100%),1fr));gap:12px">
          ${rows.map(v => stockCard(v)).join('')}
          ${rows.length===0?'<div style="text-align:center;padding:30px;color:var(--text-muted);grid-column:1/-1">ไม่พบรายการ</div>':''}
        </div>
      </div>`

    container.querySelectorAll('.stat-btn').forEach(b=>b.addEventListener('click',()=>{filterStatus=b.dataset.s;render()}))
    document.getElementById('model-filter')?.addEventListener('change',e=>{filterModel=e.target.value;render()})
    document.getElementById('release-exp-btn')?.addEventListener('click', async ()=>{
      const expired=stock.filter(v=>v.expiry&&daysLeft(v.expiry)<=0&&v.status!=='sold')
      try {
        await Promise.all(expired.map(v => updateDocData('reservations', v.id, { status:'available', customer:'', agent:'', lockedAt:'', expiry:'', deposit:0 })))
        showToast(`🔓 ปลดล็อค ${expired.length} คันที่หมดอายุแล้ว`,'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    document.getElementById('lock-btn')?.addEventListener('click',()=>openLockModal())
    document.getElementById('add-stock-btn')?.addEventListener('click',()=>openAddStockModal())
    container.querySelectorAll('.del-stock-btn').forEach(b=>b.addEventListener('click', async ()=>{
      const v=stock.find(x=>x.id===b.dataset.id)
      if(!v) return
      const activeWarn = (v.status==='reserved'||v.status==='locked') ? ' ⚠️ คันนี้กำลังถูกจอง/ล็อคอยู่' : ''
      const ok = await confirmDialog({ title:'ลบรถออกจากระบบ', message:`ยืนยันลบ "${escHtml(v.model)}" ออกจากระบบล็อคสต็อกหรือไม่?${activeWarn}`, confirmText:'ลบ', danger:true })
      if(!ok) return
      try {
        await softDelete('reservations', v.id)
        showToast('🗑 ลบออกจากระบบแล้ว','success')
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.lock-now-btn').forEach(b=>b.addEventListener('click',()=>{
      const v=stock.find(x=>x.id===b.dataset.id); if(v) openLockModal(v)
    }))
    container.querySelectorAll('.unlock-btn').forEach(b=>b.addEventListener('click',()=>{
      const v=stock.find(x=>x.id===b.dataset.id)
      if(v){
        openModal({title:'🔓 ปลดล็อค — ' + escHtml(v.model),size:'xs',
          body:`<div style="font-size:0.8rem">ปลดล็อค <b>${escHtml(v.model)}</b> คืนเป็นว่าง?${v.deposit?`<br>มัดจำ ฿${v.deposit.toLocaleString()} จะต้องคืน`:''}`,
          confirmText:'🔓 ปลดล็อค',
          async onConfirm(){
            try {
              await updateDocData('reservations', v.id, { status:'available', customer:'', agent:'', lockedAt:'', expiry:'', deposit:0 })
              showToast('🔓 ปลดล็อคแล้ว','success')
              await loadData()
            } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
          }
        })
      }
    }))
  }

  // เดิม 'reservations' อ่าน/แก้ไขได้เท่านั้น ไม่มีทางเพิ่มรถเข้าระบบนี้เลยจากในแอป (ต้องเข้า Firestore console
  // ตรงหรือรอ seed data เก่า) ทำให้หน้านี้ใช้งานจริงไม่ได้เลยถ้าไม่มีข้อมูลมาก่อน — เพิ่มฟอร์มให้กรอกรถเข้าระบบ
  // ล็อคสต็อกได้เอง (แยกจาก collection 'vehicles' จริงของ Stock.js — ระบบนี้มี 3 จุดล็อค/จองไม่ sync กันอยู่แล้ว
  // ดู comment ใน Stock.js — ฟอร์มนี้แค่แก้บั๊ก "สร้างไม่ได้เลย" ของหน้านี้เอง ไม่ได้แก้ปัญหา sync ข้ามระบบ)
  function openAddStockModal() {
    openModal({
      title:'➕ เพิ่มรถเข้าระบบล็อคสต็อก', size:'sm',
      body:`<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:8px">
        <div><label style="font-size:0.72rem;color:var(--text-muted)">รุ่นรถ *</label><input class="input" id="ns-model" style="width:100%;margin-top:3px" placeholder="เช่น DEEPAL S07"></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><label style="font-size:0.72rem;color:var(--text-muted)">สี</label><input class="input" id="ns-color" style="width:100%;margin-top:3px"></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ปี</label><input class="input" type="number" id="ns-year" value="${new Date().getFullYear()}" style="width:100%;margin-top:3px"></div>
        </div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">VIN</label><input class="input" id="ns-vin" style="width:100%;margin-top:3px" placeholder="เลขตัวถัง"></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ราคา (บาท)</label><input class="input" type="number" id="ns-price" placeholder="0" style="width:100%;margin-top:3px"></div>
      </div>`,
      confirmText:'➕ เพิ่ม',
      async onConfirm(){
        const model = document.getElementById('ns-model')?.value?.trim()
        if(!model){showToast('❗ กรุณากรอกรุ่นรถ','error');return false}
        try {
          await createDoc('reservations', {
            model,
            color: document.getElementById('ns-color')?.value?.trim() || '',
            year: parseInt(document.getElementById('ns-year')?.value) || new Date().getFullYear(),
            vin: document.getElementById('ns-vin')?.value?.trim() || '',
            price: parseInt(document.getElementById('ns-price')?.value) || 0,
            status: 'available', customer: '', agent: '', lockedAt: '', expiry: '', deposit: 0,
          })
          showToast(`✅ เพิ่ม ${model} เข้าระบบแล้ว`,'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function openLockModal(vehicle=null) {
    const avail = vehicle ? [vehicle] : stock.filter(v=>v.status==='available')
    // (v1.0.3144) ไม่มีรถว่าง เดิมเปิดหน้าต่างเลือกรถว่างๆ กดล็อคแล้วปิดไปเงียบๆ ไม่ได้บันทึกอะไร
    if (!avail.length) { showToast(stock.length ? 'ไม่มีรถว่างให้ล็อค (ทุกคันจอง/ล็อค/ขายแล้ว) ปลดล็อคคันที่หมดอายุก่อน หรือ + เพิ่มรถเข้าระบบ' : 'ยังไม่มีรถในระบบล็อคสต็อก กด + เพิ่มรถเข้าระบบก่อน', 'warning', 6000); return }
    openModal({
      title:'🔒 ล็อคสต็อก', size:'sm',
      body:`<div style="font-size:0.8rem;display:flex;flex-direction:column;gap:8px">
        <div><label style="font-size:0.72rem;color:var(--text-muted)">เลือกรถ</label>
          <select class="input" id="lock-vin" style="width:100%;margin-top:3px">
            ${avail.map(v=>`<option value="${escHtml(v.id)}">${escHtml(v.model)} ${escHtml(v.color)} (VIN:${escHtml((v.vin||'').slice(-6) || '-')})</option>`).join('')}
          </select></div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">ชื่อลูกค้า</label><input class="input" id="lock-cust" style="width:100%;margin-top:3px" placeholder="ชื่อลูกค้า..."></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><label style="font-size:0.72rem;color:var(--text-muted)">ประเภท</label>
            <select class="input" id="lock-type" style="width:100%;margin-top:3px"><option value="reserved">จอง</option><option value="locked">ล็อคชั่วคราว</option></select></div>
          <div><label style="font-size:0.72rem;color:var(--text-muted)">หมดอายุ</label><input class="input" id="lock-exp" type="date" value="${new Date(Date.now()+7*86400000).toISOString().slice(0,10)}" style="width:100%;margin-top:3px"></div>
        </div>
        <div><label style="font-size:0.72rem;color:var(--text-muted)">มัดจำ (บาท)</label><input class="input" id="lock-dep" type="number" placeholder="0" style="width:100%;margin-top:3px"></div>
      </div>`,
      confirmText:'🔒 ล็อคสต็อก',
      async onConfirm(){
        const vinId=document.getElementById('lock-vin')?.value
        const cust=document.getElementById('lock-cust')?.value?.trim()
        if(!cust){showToast('ใส่ชื่อลูกค้า','warning');return false}
        const v=stock.find(x=>x.id===vinId)
        if(!v){showToast('เลือกรถที่จะล็อคก่อน','warning');return false}
        try {
          await updateDocData('reservations', v.id, {
            status: document.getElementById('lock-type')?.value||'reserved',
            // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
            // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
            customer: cust, agent: myName(''), lockedAt: todayBangkok(),
            expiry: document.getElementById('lock-exp')?.value||'',
            deposit: parseInt(document.getElementById('lock-dep')?.value)||0,
          })
          showToast(`🔒 ล็อค ${v.model} ให้ ${cust} แล้ว`,'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function stockCard(v) {
    const cfg = STATUS_CFG[v.status] || STATUS_CFG.available
    const dl  = v.expiry ? daysLeft(v.expiry) : null
    let expiryStr = ''
    if (v.expiry) {
      const dColor = dl <= 3 ? 'var(--danger)' : dl <= 7 ? 'var(--warning)' : 'var(--success)'
      const dLabel = dl <= 0 ? 'หมดอายุ' : dl + ' วัน'
      expiryStr = '· หมด ' + formatDate(v.expiry) + ' <span style="color:' + dColor + '">(' + dLabel + ')</span>'
    }
    let lockLine = v.lockedAt ? '<div style="font-size:0.68rem;color:var(--text-muted)">ล็อค ' + formatDate(v.lockedAt) + ' ' + expiryStr + '</div>' : ''
    let depositLine = v.deposit ? '<div style="font-size:0.72rem;color:var(--primary);font-weight:700;margin-top:2px">มัดจำ ' + v.deposit.toLocaleString() + ' บ.</div>' : ''
    let custSection = v.customer ? '<div style="font-size:0.76rem;background:var(--surface-2);padding:8px;border-radius:6px;margin-bottom:8px"><div><b>' + escHtml(v.customer) + '</b> · ' + escHtml(v.agent) + '</div>' + lockLine + depositLine + '</div>' : ''
    const lockBtn    = v.status === 'available' ? '<button class="btn btn-xs btn-primary lock-now-btn" data-id="' + escHtml(v.id) + '" style="font-size:0.68rem">🔒 ล็อค</button>' : ''
    const unlockBtn  = (v.status === 'reserved' || v.status === 'locked') ? '<button class="btn btn-xs btn-secondary unlock-btn" data-id="' + escHtml(v.id) + '" style="font-size:0.68rem">🔓 ปลด</button>' : ''
    const delBtn     = '<button class="btn btn-xs btn-secondary del-stock-btn" data-id="' + escHtml(v.id) + '" title="ลบออกจากระบบ" style="font-size:0.68rem;color:var(--danger)">🗑</button>'
    // เดิม v.vin.slice(...) / v.price.toLocaleString() ไม่มี guard เลย — ถ้าเอกสารไหนไม่มี field vin/price
    // (undefined) จะ throw ทันทีตอน render แล้วพังทั้งหน้า (ไม่ใช่แค่การ์ดใบนั้นใบเดียว)
    const vinShort = (v.vin || '').slice(-8) || '-'
    const priceStr = (v.price || 0).toLocaleString()
    return `<div class="card" style="padding:14px;border-top:3px solid ${cfg.bg}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
        <div>
          <div style="font-weight:700;font-size:0.88rem">${escHtml(v.model)}</div>
          <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(v.color)} · ${v.year}</div>
        </div>
        <span style="font-size:0.62rem;background:${cfg.bg};color:#fff;padding:2px 8px;border-radius:10px">${cfg.icon} ${cfg.label}</span>
      </div>
      <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:8px">VIN: ${escHtml(vinShort)}</div>
      ${custSection}
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div style="font-size:0.9rem;font-weight:900;color:var(--primary)">฿${priceStr}</div>
        <div style="display:flex;gap:4px">${lockBtn}${unlockBtn}${delBtn}</div>
      </div>
    </div>`
  }

  function sc(l,v,c){
    return `<div class="card" style="padding:14px 16px">
      <div style="font-size:0.72rem;color:var(--text-muted)">${l}</div>
      <div style="font-size:1.2rem;font-weight:900;color:${c};margin-top:2px">${v}</div>
    </div>`
  }

  startWatch()
  return function cleanupReserveLock() { unsubStock() }
}
