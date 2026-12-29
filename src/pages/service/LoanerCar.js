import { deletedToast } from '../../utils/undoDelete.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, softDelete, seedDemoData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { needNum } from '../../utils/numInput.js'
import { callLink } from '../../utils/callLink.js'
import { printLoanerAgreement } from '../../utils/loanerDoc.js'
import { openRecord, editBtn, bindEdit } from '../../utils/recordForm.js'
import { openLoanOf, openLoanOfJob, jobsInShop, loanError, returnError, returnNotes, samePlate } from '../../utils/loanerFlow.js'

const CAR_STATUS = {
  available: { label: 'พร้อมให้ยืม', color: 'success' },
  loaned:    { label: 'ปล่อยยืม', color: 'warning' },
  service:   { label: 'เข้าซ่อม', color: 'danger' },
  cleaning:  { label: 'ทำความสะอาด', color: 'primary' },
}

const CAR_FORM = cars => ({
  icon: '🚙', editText: 'แก้ข้อมูลรถสำรอง', col: 'loaner_cars', step: true, nameOf: r => r.model,
  fields: [{ key: 'model', label: 'รุ่นรถ', required: true }, { key: 'plate', label: 'ทะเบียน', required: true }, { key: 'color', label: 'สี' }, { key: 'fuel', label: 'เชื้อเพลิง' }, { key: 'km', label: 'เลขไมล์ (กม.)', type: 'number' }, { key: 'fuelLevel', label: 'แบตหรือเชื้อเพลิง (%)', type: 'number' }, { key: 'insuranceExp', label: 'ประกันหมดวันที่', type: 'date' }, { key: 'taxExp', label: 'ภาษีรถหมดวันที่', type: 'date' }],
  check: (row, r) => row.fuelLevel > 100 ? 'แบตหรือเชื้อเพลิงไม่เกิน 100' : cars.some(c => c.id !== r.id && samePlate(c.plate, row.plate)) ? 'มีรถทะเบียนนี้อยู่แล้ว' : '',
  toSave: (row, r) => ({ ...row, km: row.km ?? r.km ?? 0, fuelLevel: row.fuelLevel ?? r.fuelLevel ?? 0 }),
})
// เลยวันแล้วไม่ควรให้ลูกค้าเอาไปขับ
export const carPapers = (c, today) => [['insuranceExp', 'ประกัน'], ['taxExp', 'ภาษีรถ']].filter(([k]) => c[k] && c[k] < today).map(([, l]) => `${l}หมดแล้ว`)
const EXTEND = {
  icon: '📅', editText: 'เลื่อนวันคืนรถ', col: 'loaner_loans', step: true, nameOf: r => r.custName,
  fields: [{ key: 'returnDate', label: 'กำหนดคืนใหม่', type: 'date', required: true }], check: (row, r) => row.returnDate < r.loanDate ? 'วันคืนต้องไม่ก่อนวันยืม' : '',
}

export default async function LoanerCarPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let cars = []
  let loans = []
  let jobs = []
  // (v1.0.3276) มาจากใบงานซ่อม (?job=เลขใบงาน) → เปิดฟอร์มยืมพร้อมข้อมูลลูกค้า
  let wantJob = new URLSearchParams(location.search).get('job') || ''
  let tab = 'fleet' // fleet | loans
  let loading = true

  async function loadData() {
    loading = true
    try {
      const [c, l, j] = await Promise.all([
        listDocs('loaner_cars', [], 'plate', 'asc', 200),
        listDocs('loaner_loans', [], 'loanDate', 'desc', 500),
        listDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
      ])
      cars = c.filter(x => !x.deleted); loans = l.filter(x => !x.deleted); jobs = jobsInShop(j)
    } catch (e) { cars = []; loans = [] }
    loading = false
    if (container.__routerGen !== myGen) return
    renderPage()
    if (wantJob) {
      const no = wantJob, had = openLoanOfJob(loans, no); wantJob = ''
      history.replaceState(history.state, '', location.pathname) // รีเฟรชแล้วไม่เปิดฟอร์มซ้ำ
      tab = 'loans'; renderPage()
      if (had) showToast(`ใบงาน ${no} ยืมรถ ${had.carPlate || ''} อยู่แล้ว`, 'info')
      else openLoanForm(no)
    }
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const avail = cars.filter(c => c.status === 'available').length
    const loaned = cars.filter(c => c.status === 'loaned').length
    const activeLoans = loans.filter(l => l.status === 'active')
    const overdue = activeLoans.filter(l => l.returnDate < todayBangkok()).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚙 รถสำรองให้ลูกค้ายืม</div>
            <div class="page-subtitle">ให้ยืมระหว่างรถเข้าศูนย์ และตามคืนให้ครบ</div>
          </div>
          <div class="page-actions">
            ${tab === 'fleet' ? `<button class="btn btn-primary" id="add-car-btn">+ เพิ่มรถสำรอง</button>` : ''}
            <button class="btn ${tab === 'loans' ? 'btn-primary' : 'btn-secondary'}" id="new-loan-btn">+ บันทึกยืมรถ</button>
          </div>
        </div>
        </section>

        <!-- KPI -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('🚙 รถทั้งหมด', cars.length, 'primary')}
          ${kpi('✅ พร้อมให้ยืม', avail, 'success')}
          ${kpi('📤 ปล่อยยืมอยู่', loaned, 'warning')}
          ${overdue > 0 ? kpi('⚠️ เกินกำหนด', overdue, 'danger') : kpi('📋 การยืมทั้งหมด', activeLoans.length, 'primary')}
        </div>

        <!-- Tabs -->
        <div style="display:flex;gap:4px;margin-bottom:16px">
          <button class="btn btn-sm ${tab==='fleet'?'btn-primary':'btn-secondary'} tab-btn" data-t="fleet">🚙 รถสำรองทั้งหมด</button>
          <button class="btn btn-sm ${tab==='loans'?'btn-primary':'btn-secondary'} tab-btn" data-t="loans">📋 ประวัติยืมรถ</button>
        </div>

        <!-- Content -->
        ${tab === 'fleet' ? renderFleet() : renderLoans()}
      </div>
    `

    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderPage() }))
    document.getElementById('new-loan-btn')?.addEventListener('click', () => openLoanForm())
    document.getElementById('add-car-btn')?.addEventListener('click', () => openAddCarForm())
    document.querySelectorAll('.del-car-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation()
        const car = cars.find(c => c.id === btn.dataset.id)
        if (!car) return
        if (openLoanOf(loans, car.id)) return showToast('❗ รถคันนี้ลูกค้ายืมอยู่ รับคืนก่อนแล้วค่อยลบ', 'error')
        const ok = await confirmDialog({ title: 'ลบรถสำรอง', message: `ยืนยันลบรถสำรอง "${escHtml(car.model)} (${escHtml(car.plate)})" หรือไม่?`, confirmText: 'ลบ', danger: true })
        if (!ok) return
        try {
          await softDelete('loaner_cars', car.id)
          deletedToast('loaner_cars', car.id, loadData, '🗑 ลบรถสำรองแล้ว')
          await loadData()
        } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
      })
    })
    document.querySelectorAll('.car-status-btn').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation()
        const car = cars.find(c => c.id === btn.dataset.id)
        if (!car) return
        // (v1.0.3276) คืนรถจากการ์ดรถ = ปิดรายการยืมด้วย (เดิมรถว่างแล้วแต่รายการยืมค้างจนขึ้นเกินกำหนด)
        const loan = car.status === 'loaned' ? openLoanOf(loans, car.id) : null
        if (loan) return openReturnForm(loan)
        btn.disabled = true
        try { await updateDocData('loaner_cars', car.id, { status: btn.dataset.s, loanedTo: null }) } catch (e) { btn.disabled = false; return showToast('บันทึกไม่สำเร็จ', 'error') }
        car.status = btn.dataset.s; car.loanedTo = null
        renderPage()
        showToast('✅ อัปเดตแล้ว', 'success')
      })
    })
    bindEdit(container, CAR_FORM(cars), cars, loadData)
    document.querySelectorAll('.extend-btn').forEach(b => b.addEventListener('click', () => { const l = loans.find(x => x.id === b.dataset.id); if (l) openRecord(EXTEND, l, { reload: loadData }) }))
    document.querySelectorAll('.loan-print-btn').forEach(btn => btn.addEventListener('click', () => {
      const l = loans.find(x => x.id === btn.dataset.id)
      if (l) printLoanerAgreement(l)
    }))
    document.querySelectorAll('.return-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const loan = loans.find(l => l.id === btn.dataset.id)
        if (loan) openReturnForm(loan)
      })
    })
  }

  function renderFleet() {
    if (!cars.length) return '<div class="empty-state"><div class="empty-icon">🚙</div><div class="empty-title">ยังไม่มีรถสำรอง</div><div class="empty-desc">เพิ่มรถที่ให้ลูกค้ายืมระหว่างซ่อม แล้วผูกกับใบงานได้</div></div>'
    return `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px, 100%),1fr));gap:12px">
      ${cars.map(c => {
        const st = CAR_STATUS[c.status] || UNKNOWN_STATUS
        return `<div class="card" style="padding:16px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
            <div>
              <div style="font-weight:700;font-size:0.9rem">${escHtml(c.model)}</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">${escHtml(c.plate)} · ${escHtml(c.color)}</div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
              <span class="badge badge-${st.color}">${st.label}</span>
              <button class="btn btn-xs btn-secondary del-car-btn" data-id="${c.id}" title="ลบ" style="color:var(--danger)">🗑</button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:0.78rem;margin-bottom:10px">
            <div>⛽ ${c.fuel}</div>
            <div>📏 ${(Number(c.km) || 0).toLocaleString()} km</div>
            <div style="grid-column:1/-1">
              <div style="display:flex;justify-content:space-between;margin-bottom:2px"><span>เชื้อเพลิง</span><span>${c.fuelLevel}%</span></div>
              <div style="height:5px;background:var(--surface-3);border-radius:99px"><div style="height:100%;width:${c.fuelLevel}%;background:${c.fuelLevel>50?'var(--success)':c.fuelLevel>20?'var(--warning)':'var(--danger)'};border-radius:99px"></div></div>
            </div>
          </div>
          ${c.loanedTo ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:8px">👤 ยืมโดย: ${escHtml(c.loanedTo)}</div>` : ''}
          ${carPapers(c, todayBangkok()).map(t => `<div style="font-size:0.78rem;color:var(--danger);margin-bottom:6px">⚠️ ${t}</div>`).join('')}
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            ${editBtn(c.id)}
            ${c.status === 'loaned' ? `<button class="btn btn-xs btn-success car-status-btn" data-id="${c.id}" data-s="available">คืนรถ</button>` : ''}
            ${c.status === 'available' ? `<button class="btn btn-xs btn-warning car-status-btn" data-id="${c.id}" data-s="service">ส่งซ่อม</button>` : ''}
            ${c.status === 'service' ? `<button class="btn btn-xs btn-success car-status-btn" data-id="${c.id}" data-s="available">ซ่อมเสร็จ</button>` : ''}
            ${c.status === 'cleaning' ? `<button class="btn btn-xs btn-success car-status-btn" data-id="${c.id}" data-s="available">สะอาดแล้ว</button>` : ''}
          </div>
        </div>`
      }).join('')}
    </div>`
  }

  function renderLoans() {
    if (!loans.length) return '<div class="empty-state"><div class="empty-icon">📋</div><div class="empty-title">ยังไม่มีใครยืมรถสำรอง</div><div class="empty-desc"></div></div>'
    const act = l => l.status === 'active' ? 0 : 1
    const sorted = [...loans].sort((a, b) => act(a) - act(b) || (act(a) ? 0 : String(a.returnDate || '').localeCompare(String(b.returnDate || ''))) || String(b.loanDate || '').localeCompare(String(a.loanDate || '')))
    return `<div class="card" style="padding:0;overflow:hidden">
      <div class="table-wrap"><table class="table">
        <thead><tr><th>ลูกค้า</th><th>รถสำรอง</th><th>ใบงาน</th><th>วันยืม</th><th>กำหนดคืน</th><th>สถานะ</th><th></th></tr></thead>
        <tbody>
          ${sorted.map(l => {
            const isOverdue = l.status === 'active' && l.returnDate < todayBangkok()
            return `<tr>
              <td>
                <div style="font-weight:600;font-size:0.85rem">${escHtml(l.custName)}</div>
                <div style="font-size:0.75rem;color:var(--text-muted)">${callLink(l.phone, l.custName, { icon: '' })}</div>
              </td>
              <td style="font-size:0.83rem">${escHtml(l.carModel)}<br><span style="font-size:0.73rem;color:var(--text-muted)">${escHtml(l.carPlate)}</span></td>
              <td style="font-size:0.8rem">${escHtml(l.jobCard)}</td>
              <td style="font-size:0.8rem">${escHtml(formatDate(l.loanDate))}</td>
              <td style="font-size:0.8rem;color:${isOverdue?'var(--danger)':'inherit'}">${escHtml(formatDate(l.returnDate))} ${isOverdue?'⚠️':''}</td>
              <td><span class="badge badge-${l.status==='returned'?'success':'warning'}">${l.status==='returned'?'คืนแล้ว':'กำลังยืม'}</span></td>
              <td style="white-space:nowrap"><button class="btn btn-xs btn-secondary loan-print-btn" data-id="${l.id}" title="พิมพ์ใบยืมรถ">🖨</button> ${l.status === 'active' ? `<button class="btn btn-xs btn-secondary extend-btn" data-id="${l.id}">📅 เลื่อนคืน</button> <button class="btn btn-xs btn-success return-btn" data-id="${l.id}">รับคืน</button>` : ''}</td>
            </tr>`
          }).join('')}
        </tbody>
      </table></div>
    </div>`
  }

  function openLoanForm(jobNo = '') {
    const job0 = jobs.find(j => j.jobNo === jobNo)
    const availCars = cars.filter(c => c.status === 'available')
    const today = todayBangkok()
    if (!availCars.length) return showToast('❗ ตอนนี้ไม่มีรถสำรองว่าง', 'error')
    const { el, close } = openModal({
      title: '🚙 บันทึกการยืมรถ', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="input-group"><label class="input-label" for="ll-job">ใบงานซ่อม</label>
          <select class="input" id="ll-job"><option value="">ไม่ผูกใบงาน</option>${jobs.map(j => `<option value="${__escA(j.jobNo)}" ${j.jobNo === jobNo ? 'selected' : ''}>${escHtml([j.jobNo, j.custName, j.plate].filter(Boolean).join(' · '))}</option>`).join('')}</select></div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">ลูกค้า *</label><input class="input" id="ll-cust" placeholder="ชื่อ-นามสกุล" value="${__escA(job0?.custName || '')}"></div>
          <div class="input-group"><label class="input-label">เบอร์โทร</label><input class="input" id="ll-phone" type="tel" placeholder="08x-xxx-xxxx" value="${__escA(job0?.phone || '')}"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">รถสำรอง *</label>
            <select class="input" id="ll-car">
              <option value="">-- เลือกรถ --</option>
              ${availCars.map(c => `<option value="${__escA(c.id)}">${escHtml(c.model)} (${escHtml(c.plate)})</option>`).join('')}
            </select>
          </div>
          <div class="input-group"><label class="input-label">เลขไมล์ตอนออก *</label><input class="input" type="number" id="ll-km" min="0"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">วันที่ยืม *</label><input class="input" type="date" id="ll-loan" value="${__escA(today)}"></div>
          <div class="input-group"><label class="input-label">กำหนดคืน *</label><input class="input" type="date" id="ll-ret" min="${__escA(today)}"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">แบต/เชื้อเพลิงตอนออก (%) *</label><input class="input" type="number" id="ll-fuel" min="0" max="100"></div>
          <div class="input-group"><label class="input-label">มัดจำ (฿)</label><input class="input" type="number" id="ll-dep" placeholder="0"></div>
        </div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="ll-c">ยกเลิก</button><button class="btn btn-primary" id="ll-s">💾 บันทึก</button>`
    })
    el.querySelector('#ll-c').addEventListener('click', close)
    el.querySelector('#ll-job').addEventListener('change', e => {
      const j = jobs.find(x => x.jobNo === e.target.value); if (!j) return
      el.querySelector('#ll-cust').value = j.custName || ''; el.querySelector('#ll-phone').value = j.phone || ''
    })
    // เลขไมล์/เชื้อเพลิงล่าสุดที่จดไว้ของคันนั้น (ตอนรับคืนครั้งก่อน) แก้ได้
    el.querySelector('#ll-car').addEventListener('change', e => {
      const c = cars.find(x => x.id === e.target.value)
      el.querySelector('#ll-km').value = c?.km ?? ''; el.querySelector('#ll-fuel').value = c?.fuelLevel ?? ''
    })
    el.querySelector('#ll-s').addEventListener('click', async () => {
      const custName = el.querySelector('#ll-cust').value.trim()
      const carId = el.querySelector('#ll-car').value
      const loanDate = el.querySelector('#ll-loan').value
      const returnDate = el.querySelector('#ll-ret').value
      const bad = loanError({ custName, carId, loanDate, returnDate }); if (bad) return showToast('❗ ' + bad, 'error')
      const car = cars.find(c => c.id === carId)
      if (!car) return
      const old = carPapers(car, returnDate)
      if (old.length && !await confirmDialog({ title: '⚠️ เอกสารรถไม่ครบช่วงที่ยืม', message: `${old.map(t => t.replace('หมดแล้ว', 'หมดก่อนวันคืน')).join(' และ')} ถ้าเกิดอุบัติเหตุอาจไม่คุ้มครอง ให้ยืมต่อไหม`, confirmText: 'ให้ยืม' })) return
      const fuelOut = needNum('#ll-fuel', 'แบต/เชื้อเพลิงตอนออก', { max: 100, root: el }); if (fuelOut === null) return
      const kmOut = needNum('#ll-km', 'เลขไมล์ตอนออก', { root: el }); if (kmOut === null) return
      const save = el.querySelector('#ll-s'); save.disabled = true
      try {
        await createDoc('loaner_loans', {
          carId, carPlate: car.plate, carModel: car.model,
          custName, phone: el.querySelector('#ll-phone').value,
          jobCard: el.querySelector('#ll-job').value,
          loanDate, returnDate, actualReturn: null,
          fuelOut, fuelIn: null,
          kmOut, kmIn: null, status: 'active',
          deposit: +el.querySelector('#ll-dep').value
        })
        await updateDocData('loaner_cars', car.id, { status: 'loaned', loanedTo: custName, km: kmOut, fuelLevel: fuelOut })
        showToast('🚙 บันทึกการยืมแล้ว', 'success'); close(); tab = 'loans'; await loadData()
      } catch (e) { save.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openReturnForm(loan) {
    const car = cars.find(c => c.id === loan.carId)
    const today = todayBangkok()
    const { el, close } = openModal({
      title: '🔄 รับรถคืน', size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="input-group"><label class="input-label">วันที่คืนจริง</label><input class="input" type="date" id="ret-date" value="${__escA(today)}"></div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">แบต/เชื้อเพลิงตอนคืน (%) *</label><input class="input" type="number" id="ret-fuel" min="0" max="100" placeholder="ตอนออก ${__escA(loan.fuelOut ?? '-')}"></div>
          <div class="input-group"><label class="input-label">เลขไมล์ตอนคืน *</label><input class="input" type="number" id="ret-km" min="0" placeholder="ตอนออก ${__escA(loan.kmOut ?? '-')}"></div>
        </div>
        <div id="ret-note" style="font-size:0.8rem;color:var(--text-muted);display:flex;flex-direction:column;gap:3px"></div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="ret-c">ยกเลิก</button><button class="btn btn-success" id="ret-s">✅ รับคืน</button>`
    })
    el.querySelector('#ret-c').addEventListener('click', close)
    const note = () => { el.querySelector('#ret-note').innerHTML = returnNotes(loan, { kmIn: el.querySelector('#ret-km').value, fuelIn: el.querySelector('#ret-fuel').value }).map(t => `<div>${escHtml(t)}</div>`).join('') }
    ;['#ret-km', '#ret-fuel'].forEach(i => el.querySelector(i).addEventListener('input', note)); note()
    el.querySelector('#ret-s').addEventListener('click', async () => {
      const actualReturn = el.querySelector('#ret-date').value
      const fuelIn = needNum('#ret-fuel', 'แบต/เชื้อเพลิงตอนคืน', { max: 100, root: el }); if (fuelIn === null) return
      const kmIn = needNum('#ret-km', 'เลขไมล์ตอนคืน', { root: el }); if (kmIn === null) return
      const bad = returnError(loan, { actualReturn, kmIn }); if (bad) return showToast('❗ ' + bad, 'error')
      try {
        await updateDocData('loaner_loans', loan.id, { actualReturn, fuelIn, kmIn, status: 'returned' })
        if (car) await updateDocData('loaner_cars', car.id, { status: 'cleaning', km: kmIn, fuelLevel: fuelIn, loanedTo: null })
        showToast('✅ รับรถคืนแล้ว', 'success'); close(); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  function openAddCarForm() {
    const { el, close } = openModal({
      title: '➕ เพิ่มรถสำรอง', size: 'sm',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="grid-2">
          <div class="input-group"><label class="input-label">รุ่นรถ *</label><input class="input" id="nc-model" placeholder="เช่น Toyota Yaris"></div>
          <div class="input-group"><label class="input-label">ทะเบียน *</label><input class="input" id="nc-plate" placeholder="1กข-1234"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">สี</label><input class="input" id="nc-color" placeholder="ขาว"></div>
          <div class="input-group"><label class="input-label">เชื้อเพลิง</label><input class="input" id="nc-fuel" placeholder="เช่น ไฟฟ้า หรือ เบนซิน"></div>
        </div>
        <div class="grid-2">
          <div class="input-group"><label class="input-label">เลขไมล์ (km) *</label><input class="input" type="number" id="nc-km" min="0"></div>
          <div class="input-group"><label class="input-label">แบต/เชื้อเพลิง (%) *</label><input class="input" type="number" id="nc-fuellvl" min="0" max="100"></div>
        </div>
      </div>`,
      footer: `<button class="btn btn-secondary" id="nc-c">ยกเลิก</button><button class="btn btn-primary" id="nc-s">💾 บันทึก</button>`
    })
    el.querySelector('#nc-c').addEventListener('click', close)
    el.querySelector('#nc-s').addEventListener('click', async () => {
      const model = el.querySelector('#nc-model').value.trim()
      const plate = el.querySelector('#nc-plate').value.trim()
      if (!model || !plate) return showToast('❗ กรุณากรอกรุ่นรถและทะเบียน', 'warning')
      if (cars.some(c => samePlate(c.plate, plate))) return showToast('❗ มีรถทะเบียนนี้อยู่แล้ว', 'error')
      const km = needNum('#nc-km', 'เลขไมล์', { root: el }); if (km === null) return
      const fuelLevel = needNum('#nc-fuellvl', 'ระดับแบต/เชื้อเพลิง', { max: 100, root: el }); if (fuelLevel === null) return
      try {
        await createDoc('loaner_cars', {
          model, plate,
          color: el.querySelector('#nc-color').value.trim() || '-',
          fuel: el.querySelector('#nc-fuel').value.trim() || '-',
          km,
          fuelLevel,
          status: 'available', loanedTo: null
        })
        showToast('🚙 เพิ่มรถสำรองแล้ว', 'success'); close(); await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
  }

  await loadData()
}

