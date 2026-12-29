import { listDocs, setDocData, seedDemoData, getCommissionData, getSalesData } from '../../core/db.js'
import { monShort } from '../../utils/monthShort.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { confirmDialog } from '../../utils/modal.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { myName } from '../../utils/myName.js'
import { payId, payState, carsOf } from '../../utils/commissionPay.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { printCommissionSlip } from '../../utils/payrollDocs.js'
import { calcCommission, loadOrSeedRules } from './CommissionRules.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'

export default async function CommissionPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let comms = []
  let monthFilter = 'all'
  let rules = []       // กติกาจริงจาก commission_rules (ตั้งค่าได้ที่หน้า Commission Rules)
  let paysKnown = false, paidDocs = [], records = []
  let salesRows = []    // ใบจองจริงทั้งหมด — ใช้หา premiumUnits/overFloor ต่อเซลส์+เดือน (กติกา bonus/percent-over-floor ต้องใช้ระดับรายคัน ไม่ใช่ยอดรวมเดือน)

  // เดิมหน้านี้จ่ายค่าคอมจริงด้วยอัตราคงที่ในไฟล์นี้เอง (0.5%/2%/5%/10%) แยกขาดจากกติกาที่ตั้งค่าได้จริงใน
  // CommissionRules.js โดยสิ้นเชิง — เจ้าของระบบยืนยันให้เปลี่ยนมาใช้กติกาจาก CommissionRules.js เป็นทางการ
  // (v1.0.358) เพราะแต่ละบริษัทมีสูตรจ่ายจริงต่างกัน (ค่ารายคัน/ขั้นบันได/โบนัส Premium/% กำไรส่วนเกิน floor/
  // %ไฟแนนซ์/%ประกัน/%อุปกรณ์) — ดูฟังก์ชัน calcCommission() ที่ CommissionRules.js สำหรับตรรกะเต็ม
  function nowComm(c) {
    const [name, month] = [c.salesName, c.month]
    let premiumUnits = 0, overFloor = 0
    salesRows.forEach(s => {
      if (s.salesName !== name || !s.delivered || !(s.soldDate || s.date || '').startsWith(month)) return
      const model = (s.model || '').toLowerCase()
      if (model.includes('seal') || model.includes('han') || model.includes('atto')) premiumUnits++
      overFloor += Math.max(0, (s.salePrice || 0) - (s.floor || s.cost || s.salePrice || 0))
    })
    const { total, breakdownRows } = calcCommission({
      units: c.carsSold || 0, premiumUnits, overFloor,
      saleTotal: c.salePriceTotal || 0, financeTotal: c.financeTotal || 0,
      insuranceTotal: c.insuranceTotal || 0, accessoryTotal: c.accessoryTotal || 0,
    }, rules)
    return { total, breakdown: breakdownRows }
  }
  // (v1.0.3347) จ่ายแล้ว = ใช้ยอด ณ วันที่จ่าย ไม่คิดใหม่ตามกติกาวันนี้
  const calcComm = c => payState(c, nowComm(c), { docs: paidDocs, records, sales: salesRows })

  async function loadData() {
    try {
      const [c, r, s] = await Promise.all([getCommissionData(), loadOrSeedRules(), getSalesData()])
      ;[paidDocs, records] = await Promise.all([listDocs('commissions', [], 'month', 'desc', 3000), listDocs('payroll_records', companyScopeFilters(), 'month', 'desc', 3000)])
      paysKnown = true
      comms = c; rules = r; salesRows = s
    } catch { showToast('โหลดค่าคอมไม่ครบ กดโหลดใหม่', 'error') }
    applyFilter()
  }

  function getFiltered() {
    return comms.filter(c => monthFilter === 'all' || c.month === monthFilter || (monthFilter.startsWith('y:') && String(c.month || '').startsWith(monthFilter.slice(2))))
  }

  function renderActiveRules() {
    const el = document.getElementById('comm-active-rules')
    if (!el) return
    const activeRules = rules.filter(r => r.active)
    el.innerHTML = activeRules.length ? activeRules.map(r => `
      <div style="font-size:0.8rem"><span style="color:var(--text-2)">${escHtml(r.name)}</span> <span style="font-weight:700;color:var(--accent)">${r.type === 'tiered' ? 'ขั้นบันได' : r.type === 'percent' ? (r.value || 0) + '%' : formatCurrency(r.value || 0)}</span></div>
    `).join('') : '<div style="font-size:0.8rem;color:var(--warning)">⚠️ ยังไม่มีกติกาที่เปิดใช้งาน — ค่าคอมจะเป็น 0 ทุกรายการ</div>'
  }

  function applyFilter() {
    renderActiveRules(); renderSummary(); renderTable(); renderMonthFilter()
  }

  function renderSummary() {
    const filtered = getFiltered()
    const total = filtered.reduce((s, c) => s + calcComm(c).total, 0)
    const paid = filtered.map(calcComm).filter(x => x.paid).reduce((s, x) => s + x.total, 0)
    const pending = total - paid

    const el = document.getElementById('comm-summary')
    if (!el) return

    // Group by sales
    const bySales = {}
    filtered.forEach(c => {
      if (!bySales[c.salesName]) bySales[c.salesName] = { name: c.salesName, total: 0, paid: 0, cars: 0 }
      const comm = calcComm(c)
      bySales[c.salesName].total += comm.total
      bySales[c.salesName].cars += c.carsSold || 0
      if (comm.paid) bySales[c.salesName].paid += comm.total
    })

    el.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr));gap:12px;margin-bottom:20px">
        ${summCard('💰','ค่าคอมทั้งหมด', formatCurrency(total), 'accent')}
        ${summCard('✅','จ่ายแล้ว', formatCurrency(paid), 'success')}
        ${summCard('⏳','ค้างจ่าย', formatCurrency(pending), 'warning')}
        ${summCard('👥','จำนวนเซลส์', Object.keys(bySales).length + ' คน', 'primary')}
      </div>
      <!-- By Sales -->
      <div style="font-weight:600;margin-bottom:10px">📊 สรุปรายเซลส์</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px;margin-bottom:20px">
        ${Object.values(bySales).sort((a,b) => b.total - a.total).map(s => `
          <div class="card" style="padding:14px 16px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
              <div style="font-weight:700">${escHtml(s.name)}</div>
              <span style="font-size:0.8rem;color:var(--text-muted)">${s.cars} คัน</span>
            </div>
            <div style="font-size:1.2rem;font-weight:800;color:var(--accent)">${formatCurrency(s.total)}</div>
            <div style="margin-top:8px;height:4px;background:var(--surface-2);border-radius:4px">
              <div style="height:4px;background:var(--success);border-radius:4px;width:${s.total ? Math.round((s.paid/s.total)*100) : 0}%"></div>
            </div>
            <div style="font-size:0.72rem;color:var(--text-muted);margin-top:4px">จ่ายแล้ว ${formatCurrency(s.paid)}</div>
          </div>
        `).join('')}
      </div>
    `
  }

  function renderTable() {
    const wrap = document.getElementById('comm-table')
    if (!wrap) return
    const filtered = getFiltered()

    if (!filtered.length) {
      wrap.innerHTML = !comms.length
        ? `<div class="empty-state" style="padding:48px"><div class="empty-icon">🏆</div><div class="empty-title">ยังไม่มีค่าคอมจริงในระบบ</div><div class="empty-desc">ค่าคอมคำนวณจากใบจองที่ปิดการขายแล้วอัตโนมัติ</div></div>`
        : `<div class="empty-state" style="padding:48px"><div class="empty-icon">🏆</div><div class="empty-title">ไม่มีข้อมูลค่าคอม</div></div>`
      return
    }

    // เดิมตารางนี้มี 4 คอลัมน์ค่าคอมตายตัว (รถ/Finance/ประกัน/อุปกรณ์) เพราะสูตรเดิมมีแค่ 4 หมวดคงที่ — ตอนนี้
    // กติกาจริงจาก CommissionRules.js ปรับได้ (เปิด/ปิด/เพิ่มกติกาเองได้) ทำให้จำนวนรายการต่อคนไม่คงที่แล้ว จึง
    // ย่อเหลือ "รวม" คอลัมน์เดียว ส่วนรายละเอียดเต็มดูได้จากปุ่ม "🖨 สลิป" (รองรับรายการไม่จำกัดจำนวนอยู่แล้ว)
    wrap.innerHTML = `
      <div style="font-weight:600;margin-bottom:10px">📋 รายละเอียดค่าคอม</div>
      <div class="table-wrap tbl-cards-wrap">
        <table class="tbl-cards">
          <thead><tr>
            <th>เดือน</th><th>เซลส์</th><th>รถที่ขาย</th><th>รวม</th><th>สถานะ</th><th></th>
          </tr></thead>
          <tbody>${filtered.map(c => {
            const comm = calcComm(c)
            const isPaid = comm.paid
            const notes = [isPaid && comm.by === 'payroll' && 'รวมอยู่ในเงินเดือนแล้ว', comm.diff && `คิดใหม่วันนี้ได้ ${formatCurrency(comm.total + comm.diff)}`, comm.gone.length && `จ่ายไปแล้วแต่ไม่อยู่ในยอด: ${comm.gone.map(x => x.name).join(', ')}`, comm.added.length && `เพิ่มหลังจ่าย: ${comm.added.map(x => x.name).join(', ')}`, !isPaid && comm.slip !== comm.total && `ในเงินเดือนคิด ${formatCurrency(comm.slip)} (ค่าคอมที่กรอกในใบจอง)`].filter(Boolean)
            return `
              <tr>
                <td style="font-weight:600;color:var(--primary);white-space:nowrap">${escHtml(monShort(c.month))}</td>
                <td style="font-weight:600">${escHtml(c.salesName)}</td>
                <td style="text-align:center" data-l="ขาย">${c.carsSold || 0} คัน</td>
                <td style="font-weight:700;font-size:1rem;color:var(--accent)" data-l="รวม">${formatCurrency(comm.total)}${notes.map(x => `<div style="font-size:0.72rem;font-weight:400;color:var(--warning);white-space:normal;overflow-wrap:anywhere">${escHtml(x)}</div>`).join('')}</td>
                <td>
                  <span class="badge badge-${isPaid ? 'success' : 'warning'}">${isPaid ? '✅ จ่ายแล้ว' : '⏳ รอจ่าย'}</span>
                  ${isPaid ? `<div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px">${formatDate(comm.paidAt)}</div>` : ''}
                </td>
                <td style="white-space:nowrap">
                  <button class="btn btn-secondary btn-sm slip-btn" data-id="${escHtml(c.id)}">🖨 สลิป</button>
                  ${!isPaid ? `<button class="btn btn-success btn-sm pay-btn" data-id="${escHtml(c.id)}">💳 จ่าย</button>` : ''}
                </td>
              </tr>`
          }).join('')}</tbody>
        </table>
      </div>
    `

    document.querySelectorAll('.pay-btn').forEach(btn => btn.addEventListener('click', async () => {
      const c = comms.find(x => x.id === btn.dataset.id)
      if (!c || !paysKnown) return
      const x = calcComm(c), name = c.salesName || 'ไม่ระบุเซลส์'
      if (!await confirmDialog({ title: `จ่ายค่าคอม ${escHtml(name)}`, message: `${escHtml(monShort(c.month))} · ${formatCurrency(x.total)}${x.slip ? `<br><br>หน้าเงินเดือนใส่ค่าคอม ${formatCurrency(x.slip)} ของเดือนนี้ให้อัตโนมัติ ถ้าจ่ายตรงนี้แล้ว อย่าจ่ายซ้ำในเงินเดือน` : ''}`, confirmText: 'บันทึกว่าจ่ายแล้ว' })) return
      btn.disabled = true; btn.textContent = 'กำลังบันทึก'
      const row = { id: payId(c), salesName: c.salesName || '', month: c.month, status: 'paid', paidAt: todayBangkok(), paidBy: myName() || '', paidTotal: x.total, lines: x.breakdown.map(b => ({ label: b.label || '', base: b.base ?? null, rate: b.rate ?? null, amount: Number(b.amount) || 0 })), cars: carsOf(c, salesRows) }
      try {
        await setDocData('commissions', row.id, row)
        paidDocs = [row, ...paidDocs.filter(d => d.id !== row.id)]
        showToast(`✅ บันทึกจ่ายค่าคอม ${name} แล้ว`, 'success'); applyFilter()
      } catch { btn.disabled = false; btn.textContent = '💳 จ่าย'; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.querySelectorAll('.slip-btn').forEach(btn => btn.addEventListener('click', () => {
      const c = comms.find(x => x.id === btn.dataset.id)
      if (!c) return
      const comm = calcComm(c)
      printCommissionSlip({
        salesName: c.salesName, month: c.month, carsSold: c.carsSold, status: comm.paid ? 'paid' : 'pending', paidAt: comm.paidAt,
        breakdown: comm.breakdown.length ? comm.breakdown : [{ label: 'ไม่มีกติกาคอมมิชชั่นที่ใช้งานอยู่ (ตั้งค่าได้ที่หน้า Commission Rules)', amount: 0 }],
        total: comm.total, cars: carsOf(c, salesRows).map(x => x.name),
      })
    }))
  }

  container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header">
        <div>
          <div class="page-title">🏆 ค่าคอมมิชชั่น</div>
          <div style="display:flex;gap:10px;align-items:center">
            <div class="page-subtitle">ค่าคอมเซลส์ทุกช่องทาง</div>
          </div>
        </div>
        <div class="page-actions">
          <button class="btn btn-secondary btn-sm" id="comm-export">📥 ส่งออก</button>
        </div>
      </div>
      </section>

      <!-- Commission Rate Info — ดึงจากกติกาจริงที่ตั้งค่าได้ที่หน้า Commission Rules (v1.0.358) -->
      <div class="card mb-4" style="padding:12px 16px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <div style="font-size:0.82rem;color:var(--text-muted)">กติกาคอมมิชชั่นที่ใช้งานอยู่</div>
          <button class="btn btn-ghost btn-xs" id="comm-goto-rules" style="font-size:0.72rem;color:var(--primary)">⚙️ ตั้งค่ากติกา →</button>
        </div>
        <div id="comm-active-rules" style="display:flex;gap:16px;flex-wrap:wrap">กำลังโหลด...</div>
      </div>

      <!-- Month filter -->
      <div class="card mb-4" style="padding:10px 16px">
        <div id="comm-monthfilter" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <span style="font-size:0.85rem;color:var(--text-muted)">เดือน:</span>
          <button class="btn btn-sm cf-btn btn-primary" data-mf="all">ทั้งหมด</button>
        </div>
      </div>

      <div id="comm-summary">
        ${[...Array(2)].map(() => `<div class="skeleton" style="height:80px;border-radius:var(--radius-lg);margin-bottom:12px"></div>`).join('')}
      </div>
      <div id="comm-table">
        ${[...Array(3)].map(() => `<div class="skeleton" style="height:44px;border-radius:6px;margin-bottom:8px"></div>`).join('')}
      </div>
    </div>
  `

  // เดิมปุ่มกรองเดือนสร้างจาก DEMO_COMMISSIONS.map(c=>c.month) ตายตัว (คำนวณก่อน loadData() รันเสร็จด้วยซ้ำ)
  // ทำให้ปุ่มเดือนไม่ตรงกับข้อมูลค่าคอมจริงที่โหลดมาเลย แก้ให้สร้างจากเดือนของ comms (ข้อมูลจริงที่โหลดแล้ว)
  // เรียกใหม่ทุกครั้งหลัง loadData() เผื่อเดือนที่มีข้อมูลเปลี่ยน
  function renderMonthFilter() {
    const wrap = document.getElementById('comm-monthfilter')
    if (!wrap) return
    // (v1.0.2453) ขึ้นปีใหม่: ปุ่ม "ทั้งปี 25xx" (รวมทั้งปี ใช้คิดภาษี/สรุปให้เซลส์) และปุ่มเดือนเฉพาะปีที่เลือก ไม่ยาวเป็นพรืด
    const months = [...new Set(comms.map(c => c.month))].filter(m => /^\d{4}-\d{2}$/.test(String(m || ''))).sort().reverse()
    const years = [...new Set(months.map(m => m.slice(0, 4)))]
    const selY = monthFilter.startsWith('y:') ? monthFilter.slice(2) : monthFilter !== 'all' ? monthFilter.slice(0, 4) : ''
    const shownMonths = selY ? months.filter(m => m.startsWith(selY)) : months.slice(0, 12)
    wrap.innerHTML = `
      <span style="font-size:0.85rem;color:var(--text-muted)">เดือน:</span>
      <button class="btn btn-sm cf-btn ${monthFilter==='all'?'btn-primary':'btn-secondary'}" data-mf="all">ทั้งหมด</button>
      ${years.length > 1 || selY ? years.map(y => `<button class="btn btn-sm cf-btn ${monthFilter==='y:'+y?'btn-primary':'btn-secondary'}" data-mf="y:${escHtml(y)}">ทั้งปี ${+y + 543}</button>`).join('') : ''}
      ${shownMonths.map(m => `<button class="btn btn-sm cf-btn ${monthFilter===m?'btn-primary':'btn-secondary'}" data-mf="${escHtml(m)}" title="${escHtml(m)}">${escHtml(monShort(m))}</button>`).join('')}
    `
    wrap.querySelectorAll('.cf-btn').forEach(btn => btn.addEventListener('click', () => {
      monthFilter = btn.dataset.mf
      renderMonthFilter()
      applyFilter()
    }))
  }

  document.getElementById('comm-export').addEventListener('click', () => {
    const filtered = getFiltered()
    // เดิม export คอลัมน์ค่าคอมแยก 4 หมวดคงที่ (รถ/Finance/ประกัน/อุปกรณ์) ตอนนี้กติกาจริงปรับได้ไม่จำกัด
    // จำนวนหมวดแล้ว จึง export ยอดรวมสุทธิ + ตัวเลขฐานคำนวณจริงแทน (ดูรายละเอียดต่อรายการได้จากใบสลิป)
    exportToExcel(filtered.map(c => {
      const comm = calcComm(c)
      return { เดือน:c.month, เซลส์:c.salesName, รถที่ขาย:c.carsSold, ยอดขายรถ:c.salePriceTotal, ยอดจัดไฟแนนซ์:c.financeTotal, ยอดขายประกัน:c.insuranceTotal, ยอดขายอุปกรณ์:c.accessoryTotal, ค่าคอมรวมสุทธิ:comm.total, สถานะ: !comm.paid ? 'รอจ่าย' : comm.by === 'payroll' ? 'จ่ายพร้อมเงินเดือน' : 'จ่ายแล้ว', วันที่จ่าย: formatDate(comm.paidAt) }
    }), `commission-${todayBangkok()}.xlsx`, 'Commission')
  })
  document.getElementById('comm-goto-rules')?.addEventListener('click', () => navigate('/finance/commission-rules'))

  if (container.__routerGen === myGen) await loadData()

  function getFiltered() {
    return comms.filter(c => monthFilter === 'all' || c.month === monthFilter || (monthFilter.startsWith('y:') && String(c.month || '').startsWith(monthFilter.slice(2))))
  }
}

function summCard(icon, label, value, color) {
  return `<div class="card" style="padding:14px 16px;--tone:var(--${color})">
    <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:4px">${icon} ${label}</div>
    <div style="font-size:1.1rem;font-weight:800;color:var(--${color})">${value}</div>
  </div>`
}
