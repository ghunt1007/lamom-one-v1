/**
 * Leasing Management — Operational Lease สัญญาเช่ารถระยะยาว
 * Route: /b2b/leasing
 */
import { addMonthsYmd } from '../../utils/nextService.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'

// เดิม status ในระบบเขียนแค่ 'active' เท่านั้นทุกที่ (สร้างใหม่/ต่อสัญญา) ไม่มีจุดไหนเขียน 'expired' เลย
// ทำให้แท็บกรอง "หมดสัญญา" ว่างเปล่าตลอดแม้สัญญาจะเลยวันสิ้นสุดมานานแล้ว แก้ให้คำนวณสถานะจริงจากวันสิ้นสุด
function deriveStatus(l) {
  return l.endDate && new Date(l.endDate) < new Date() ? 'expired' : (l.status || 'active')
}

// (v1.0.3280) เดือนที่เหลือนับจากวันสิ้นสุดจริง — เดิมใช้ช่อง paid ที่ไม่มีหน้าไหนอัปเดต แถบจึงค้างที่ 0 ตลอดและ "ใกล้หมดสัญญา" ไม่เคยขึ้น
export function leaseLeft(l, today) {
  const [y, m, d] = String(l.endDate || '').slice(0, 10).split('-').map(Number), [ty, tm, td] = today.split('-').map(Number), term = Number(l.term) || 0
  if (!y) return term
  return Math.min(term, Math.max(0, (y - ty) * 12 + (m - tm) + (d > td ? 1 : 0)))
}

export default async function LeasingManagementPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let leases = []
  let loading = true
  let filterStatus = 'all'

  async function loadData() {
    loading = true
    try { leases = await listDocs('leasing_contracts', [], 'startDate', 'desc', 100) } catch (e) { leases = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  function progress(paid, term) {
    const pct = term ? Math.round(paid/term*100) : 0
    const color = pct>=80?'var(--success)':pct>=50?'var(--primary)':'var(--warning)'
    return '<div style="height:6px;background:var(--surface-2);border-radius:3px;overflow:hidden;margin-top:4px">' +
      '<div style="height:100%;width:'+pct+'%;background:'+color+';border-radius:3px;transition:width .4s"></div>' +
    '</div>' +
    '<div style="font-size:0.6rem;color:var(--text-muted);margin-top:2px">'+paid+'/'+term+' เดือน ('+pct+'%)</div>'
  }

  function leaseCard(l) {
    const monthly = l.qty * l.monthlyRate
    const totalValue = monthly * l.term
    const remaining = leaseLeft(l, todayBangkok())
    const st = deriveStatus(l)
    const statusColor = st==='active'?'var(--success)':'var(--surface-2)'
    const statusLabel = st==='active'?'ดำเนินการ':'หมดสัญญา'
    return '<div class="card" style="padding:14px;margin-bottom:10px">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">' +
        '<div>' +
          '<div style="font-weight:700;font-size:0.84rem;margin-bottom:2px">'+escHtml(l.company)+'</div>' +
          '<div style="font-size:0.7rem;color:var(--text-muted)">'+escHtml(l.model)+' × '+l.qty+' คัน</div>' +
        '</div>' +
        '<span style="font-size:0.62rem;background:'+statusColor+';color:#fff;padding:2px 8px;border-radius:8px">'+statusLabel+'</span>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:8px;font-size:0.72rem">' +
        '<div><div style="color:var(--text-muted);font-size:0.62rem">ค่าเช่า/เดือน</div><div style="font-weight:700;color:var(--primary)">฿'+monthly.toLocaleString()+'</div></div>' +
        '<div><div style="color:var(--text-muted);font-size:0.62rem">มูลค่าสัญญา</div><div style="font-weight:700">฿'+Math.round(totalValue).toLocaleString()+'</div></div>' +
        '<div><div style="color:var(--text-muted);font-size:0.62rem">เหลือ</div><div style="font-weight:700;color:'+(remaining<=6?'var(--danger)':'var(--text-muted)')+'">'+remaining+' เดือน</div></div>' +
      '</div>' +
      progress(l.term - remaining, l.term) +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">' +
        '<div style="font-size:0.68rem;color:var(--text-muted)">'+escHtml(l.contact)+'</div>' +
        '<button class="btn btn-sm btn-secondary detail-btn" data-id="'+l.id+'">รายละเอียด</button>' +
      '</div>' +
    '</div>'
  }

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    let list = filterStatus==='all' ? leases : leases.filter(l=>deriveStatus(l)===filterStatus)
    const active = leases.filter(l=>deriveStatus(l)==='active')
    const totalMonthly = active.reduce((s,l)=>s+l.qty*l.monthlyRate,0)
    const totalVehicles = active.reduce((s,l)=>s+l.qty,0)
    const expiringSoon = active.filter(l=>leaseLeft(l, todayBangkok())<=6).length

    const filterBtns = ['all','active','expired'].map(s=>'<button class="btn btn-sm '+(filterStatus===s?'btn-primary':'btn-secondary')+' sf-btn" data-s="'+s+'">'+( s==='all'?'ทั้งหมด':s==='active'?'ดำเนินการ':'หมดสัญญา')+'</button>').join('')

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚙 สัญญาเช่ารถ</div>
            <div class="page-subtitle">เช่าใช้ระยะยาวสำหรับบริษัทและหน่วยงาน · ${leases.length} สัญญา</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="new-lease-btn">+ สัญญาใหม่</button>
          </div>
        </div>
        </section>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-bottom:14px">
          ${sc('📋 สัญญาดำเนินการ', active.length+' สัญญา', 'var(--primary)')}
          ${sc('🚗 รถที่ให้เช่าอยู่', totalVehicles+' คัน', 'var(--success)')}
          ${sc('💰 รายรับ/เดือน', '฿'+totalMonthly.toLocaleString(), 'var(--warning)')}
          ${sc('⚠️ ใกล้หมดสัญญา', expiringSoon+' สัญญา', 'var(--danger)')}
        </div>

        <div style="display:flex;gap:6px;margin-bottom:14px">${filterBtns}</div>
        <div>${list.map(l=>leaseCard(l)).join('') || `<div class="empty-state"><div class="empty-icon">🚙</div><div class="empty-title">${leases.length ? 'ไม่มีสัญญาในกลุ่มนี้' : 'ยังไม่มีสัญญาเช่า'}</div></div>`}</div>
      </div>`

    container.querySelectorAll('.sf-btn').forEach(b=>b.addEventListener('click',()=>{filterStatus=b.dataset.s;render()}))
    container.querySelectorAll('.detail-btn').forEach(b=>b.addEventListener('click',()=>{
      const l = leases.find(x=>x.id===b.dataset.id)
      if(!l) return
      openModal({ title:'🚙 '+escHtml(l.company), size:'sm',
        body:'<div style="font-size:0.84rem;line-height:2">' +
          '<div><b>รุ่น:</b> '+escHtml(l.model)+' × '+l.qty+' คัน</div>' +
          '<div><b>ค่าเช่า:</b> ฿'+(l.qty*l.monthlyRate).toLocaleString()+'/เดือน</div>' +
          '<div><b>ระยะสัญญา:</b> '+l.term+' เดือน</div>' +
          '<div><b>วันเริ่ม:</b> '+formatDate(l.startDate)+'</div>' +
          '<div><b>วันสิ้นสุด:</b> '+formatDate(l.endDate)+'</div>' +
          '<div><b>ผู้ติดต่อ:</b> '+escHtml(l.contact)+'</div>' +
        '</div>',
        confirmText:'ต่อสัญญา',
        async onConfirm() {
          const endDate = addMonthsYmd(l.endDate, Number(l.term) || 0)
          try {
            await updateDocData('leasing_contracts', l.id, { endDate, paid: 0, status: 'active' })
            showToast(`✅ ต่อสัญญา ${l.company} อีก ${l.term} เดือน — สิ้นสุด ${formatDate(endDate)}`, 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    }))
    document.getElementById('new-lease-btn')?.addEventListener('click', openNewLeaseModal)
  }

  function openNewLeaseModal() {
    // เดิม new Date().toISOString().slice(0,10) คืนวันที่ตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
    // เวลาไทยยังไม่ถึง 07:00 น. (เที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น.) — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok()
    const today = todayBangkok()
    openModal({
      title: '🚙 สัญญาเช่าใหม่',
      size: 'md',
      body: `
        <div style="display:flex;flex-direction:column;gap:12px;font-size:0.82rem">
          <div><label style="font-size:0.74rem;color:var(--text-muted)">บริษัท/องค์กร *</label>
            <input id="ls-co" class="input" placeholder="บริษัท... / โรงพยาบาล... / ราชการ..."></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">รุ่นรถ *</label>
              <input id="ls-model" class="input" placeholder="เช่น DEEPAL S07"></div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">จำนวนคัน</label>
              <input id="ls-qty" type="number" class="input" value="1" min="1"></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:0.74rem;color:var(--text-muted)">ค่าเช่า/คัน/เดือน (฿)</label>
              <input id="ls-rate" type="number" class="input" placeholder="0"></div>
            <div><label style="font-size:0.74rem;color:var(--text-muted)">ระยะสัญญา (เดือน)</label>
              <select id="ls-term" class="input">
                ${[12,24,36,48,60].map(t=>`<option value="${__escA(t)}">${t} เดือน</option>`).join('')}
              </select>
            </div>
          </div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">วันเริ่มสัญญา</label>
            <input id="ls-start" type="date" class="input" value="${__escA(today)}"></div>
          <div><label style="font-size:0.74rem;color:var(--text-muted)">ผู้ติดต่อ</label>
            <input id="ls-contact" class="input" placeholder="คุณ... 08x-xxx-xxxx"></div>
        </div>
      `,
      footer: `
        <span></span>
        <div style="display:flex;gap:8px">
          <button class="btn btn-secondary btn-sm" onclick="this.closest('.modal-overlay').remove()">ยกเลิก</button>
          <button class="btn btn-primary btn-sm" id="ls-save">💾 สร้างสัญญา</button>
        </div>
      `
    })
    document.getElementById('ls-save')?.addEventListener('click', async () => {
      const company = document.getElementById('ls-co')?.value.trim()
      const model   = document.getElementById('ls-model')?.value.trim()
      if (!(parseFloat(document.getElementById('ls-rate')?.value) > 0)) { showToast('⚠️ กรุณาใส่ค่าเช่าต่อคันต่อเดือน', 'warning'); return }
      if (!company || !model) { showToast('⚠️ กรุณากรอกบริษัทและรุ่นรถ', 'warning'); return }
      const term      = parseInt(document.getElementById('ls-term')?.value) || 36
      const startDate = document.getElementById('ls-start')?.value || today
      try {
        await createDoc('leasing_contracts', {
          company, model,
          qty: parseInt(document.getElementById('ls-qty')?.value) || 1,
          monthlyRate: parseFloat(document.getElementById('ls-rate')?.value) || 0,
          term, startDate,
          endDate: addMonthsYmd(startDate, term),
          paid: 0,
          status: 'active',
          contact: document.getElementById('ls-contact')?.value.trim() || '-',
        })
        document.querySelector('.modal-overlay')?.remove()
        showToast('✅ สร้างสัญญาเช่าให้ ' + company + ' แล้ว', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function sc(l,v,c){
    return `<div class="card" style="padding:14px 16px"><div style="font-size:0.72rem;color:var(--text-muted)">${l}</div><div style="font-size:1.1rem;font-weight:900;color:${c};margin-top:2px">${v}</div></div>`
  }

  await loadData()
}
