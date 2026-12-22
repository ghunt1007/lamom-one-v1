import { keepOpt } from '../../utils/keepOpt.js'
import { UNKNOWN_STATUS } from '../../utils/unknownStatus.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'

const SUPPLIER_STATUS = {
  active:   { label: 'ใช้งาน', color: 'success' },
  inactive: { label: 'หยุดใช้', color: 'secondary' },
  blacklist:{ label: 'Blacklist', color: 'danger' },
}

const SUPPLIER_CATS = {
  parts:     { label: 'อะไหล่รถ', icon: '🔩' },
  tires:     { label: 'ยางรถยนต์', icon: '🛞' },
  lubricant: { label: 'น้ำมันหล่อลื่น', icon: '🛢' },
  battery:   { label: 'แบตเตอรี่', icon: '🔋' },
  body:      { label: 'อุปกรณ์ตัวถัง', icon: '🔧' },
  electrical:{ label: 'อิเล็กทรอนิกส์', icon: '⚡' },
  consumable:{ label: 'วัสดุสิ้นเปลือง', icon: '📦' },
  other:     { label: 'อื่นๆ', icon: '📎' },
}

const PO_STATUS = {
  draft:     { label: 'ร่าง', color: 'secondary' },
  pending:   { label: 'รอยืนยัน', color: 'warning' },
  confirmed: { label: 'ยืนยันแล้ว', color: 'primary' },
  received:  { label: 'รับของแล้ว', color: 'success' },
  cancelled: { label: 'ยกเลิก', color: 'danger' },
}

export default async function SupplierManagementPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let tab = 'suppliers'
  let catFilter = 'all'
  let statusFilter = 'all'
  let searchQ = ''
  let suppliers = []
  let pos = []
  let loading = true

  async function loadData() {
    loading = true
    try {
      const [s, p] = await Promise.all([
        listDocs('suppliers', [], 'name', 'asc', 200),
        listDocs('supplier_pos', [], 'date', 'desc', 200),
      ])
      suppliers = s
      pos = p
    } catch (e) { suppliers = []; pos = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function filtered() {
    return suppliers.filter(s => {
      if (catFilter !== 'all' && s.category !== catFilter) return false
      if (statusFilter !== 'all' && s.status !== statusFilter) return false
      if (searchQ && !s.name.toLowerCase().includes(searchQ.toLowerCase()) && !s.contact.includes(searchQ)) return false
      return true
    })
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = filtered()
    const totalSuppliers = suppliers.filter(s => s.status === 'active').length
    const totalSpend = suppliers.reduce((a, s) => a + s.totalAmount, 0)
    const pendingPO = pos.filter(p => p.status === 'pending').length
    const blacklisted = suppliers.filter(s => s.status === 'blacklist').length

    renderKeepFocus(container, `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🤝 Supplier Management</div>
            <div class="page-subtitle">จัดการซัพพลายเออร์และใบสั่งซื้อ</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-supplier-btn">+ เพิ่มซัพพลายเออร์</button>
          </div>
        </div>
        </section>

        <!-- KPIs -->
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:20px">
          ${kpi('🤝 ซัพพลายเออร์ Active', totalSuppliers, 'success')}
          ${kpi('💰 ยอดซื้อรวม', formatCurrency(totalSpend), 'primary')}
          ${kpi('📋 PO รอยืนยัน', pendingPO, 'warning')}
          ${kpi('🚫 บัญชีดำ', blacklisted, 'danger')}
        </div>

        <!-- Tabs -->
        <div style="display:flex;gap:4px;margin-bottom:16px">
          ${[['suppliers','🤝 ซัพพลายเออร์'],['po','📋 Purchase Orders'],['performance','📊 Performance']].map(([t,l]) => `<button class="btn btn-sm ${tab===t?'btn-primary':'btn-secondary'} tab-btn" data-t="${t}">${l}</button>`).join('')}
        </div>

        ${tab === 'suppliers' ? renderSuppliers(list) : tab === 'po' ? renderPOs() : renderPerformance()}
      </div>
    `)

    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => { tab = b.dataset.t; renderPage() }))
    document.getElementById('add-supplier-btn')?.addEventListener('click', () => openSupplierForm(null))
    document.getElementById('add-po-btn')?.addEventListener('click', () => openPOForm(null))
    document.getElementById('export-btn')?.addEventListener('click', () => { exportToExcel(list.map(s => ({ ID: s.id, ชื่อ: s.name, หมวด: SUPPLIER_CATS[s.category]?.label, ติดต่อ: s.contact, โทร: s.phone, วงเครดิต: s.creditLimit, ยอดซื้อ: s.totalAmount, สถานะ: SUPPLIER_STATUS[s.status]?.label })), 'suppliers'); showToast('📥 Export แล้ว!', 'success') })
    document.getElementById('search-s')?.addEventListener('input', e => { searchQ = e.target.value; renderPage() })
    document.getElementById('cat-filter')?.addEventListener('change', e => { catFilter = e.target.value; renderPage() })
    document.getElementById('status-filter')?.addEventListener('change', e => { statusFilter = e.target.value; renderPage() })
    document.querySelectorAll('.open-s-btn').forEach(b => b.addEventListener('click', () => { const s = suppliers.find(x => x.id === b.dataset.id); if (s) openSupplierDetail(s) }))
    document.querySelectorAll('.edit-s-btn').forEach(b => b.addEventListener('click', () => { const s = suppliers.find(x => x.id === b.dataset.id); if (s) openSupplierForm(s) }))
    document.querySelectorAll('.open-po-btn').forEach(b => b.addEventListener('click', () => { const p = pos.find(x => x.id === b.dataset.id); if (p) openPODetail(p) }))
    document.querySelectorAll('.po-status-btn').forEach(b => b.addEventListener('click', async () => {
      const p = pos.find(x => x.id === b.dataset.id)
      if (!p) return
      try {
        await updateDocData('supplier_pos', p.id, { status: b.dataset.status })
        showToast(`✅ อัปเดต PO ${p.id} แล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function renderSuppliers(list) {
    return `
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
        <input class="input" id="search-s" placeholder="🔍 ชื่อ/ผู้ติดต่อ..." value="${escHtml(searchQ)}" style="width:200px">
        <select class="input" id="cat-filter" style="width:160px">
          <option value="all">หมวดหมู่ทั้งหมด</option>
          ${Object.entries(SUPPLIER_CATS).map(([k,v]) => `<option value="${__escA(k)}" ${catFilter===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}
        </select>
        <select class="input" id="status-filter" style="width:130px">
          <option value="all">สถานะทั้งหมด</option>
          ${Object.entries(SUPPLIER_STATUS).map(([k,v]) => `<option value="${__escA(k)}" ${statusFilter===k?'selected':''}>${v.label}</option>`).join('')}
        </select>
      </div>

      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table">
          <thead><tr><th>ซัพพลายเออร์</th><th>หมวด</th><th>ผู้ติดต่อ</th><th>เทอม</th><th>วงเครดิต</th><th>ยอดรวม</th><th>คะแนน</th><th>สถานะ</th><th></th></tr></thead>
          <tbody>
            ${list.map(s => {
              const cat = SUPPLIER_CATS[s.category]
              const st = SUPPLIER_STATUS[s.status] || SUPPLIER_STATUS.active
              const stars = '⭐'.repeat(Math.round(s.rating))
              return `<tr>
                <td>
                  <div style="font-weight:700;font-size:0.88rem">${escHtml(s.name)}</div>
                  <div style="font-size:0.73rem;color:var(--text-muted)">${escHtml(s.taxId)}</div>
                </td>
                <td><span style="font-size:0.82rem">${cat?.icon ?? ''} ${cat?.label ?? '-'}</span></td>
                <td>
                  <div style="font-size:0.82rem">${escHtml(s.contact)}</div>
                  <div style="font-size:0.73rem;color:var(--text-muted)">${callLink(s.phone, '', { icon: '' })}</div>
                </td>
                <td style="font-size:0.83rem">${escHtml(s.paymentTerms)} วัน</td>
                <td class="text-right" style="font-size:0.83rem">${formatCurrency(s.creditLimit)}</td>
                <td class="text-right" style="font-size:0.83rem;font-weight:600;color:var(--success)">${formatCurrency(s.totalAmount)}</td>
                <td style="font-size:0.82rem">${stars} ${s.rating}</td>
                <td><span class="badge badge-${st.color}">${st.label}</span></td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button class="btn btn-xs btn-secondary open-s-btn" data-id="${s.id}">ดู</button>
                    <button class="btn btn-xs btn-secondary edit-s-btn" data-id="${s.id}">✏️</button>
                  </div>
                </td>
              </tr>`
            }).join('')}
            ${!list.length ? `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบข้อมูล</td></tr>` : ''}
          </tbody>
        </table></div>
      </div>
    `
  }

  function renderPOs() {
    return `
      <div style="display:flex;justify-content:flex-end;margin-bottom:12px">
        <button class="btn btn-primary" id="add-po-btn">+ สร้าง PO ใหม่</button>
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table class="table">
          <thead><tr><th>PO#</th><th>ซัพพลายเออร์</th><th>วันที่</th><th>กำหนดรับ</th><th>จำนวนรายการ</th><th>มูลค่ารวม</th><th>สถานะ</th><th></th></tr></thead>
          <tbody>
            ${pos.map(p => {
              const st = PO_STATUS[p.status] || UNKNOWN_STATUS
              return `<tr>
                <td><span style="font-family:monospace;font-weight:700">${escHtml(p.id)}</span></td>
                <td style="font-size:0.85rem">${escHtml(p.supplierName)}</td>
                <td style="font-size:0.82rem">${formatDate(p.date)}</td>
                <td style="font-size:0.82rem">${formatDate(p.expectedDate)}</td>
                <td style="text-align:center">${p.items.length} รายการ</td>
                <td class="text-right" style="font-weight:700;color:var(--success)">${formatCurrency(p.total)}</td>
                <td><span class="badge badge-${st.color}">${st.label}</span></td>
                <td>
                  <div style="display:flex;gap:4px">
                    <button class="btn btn-xs btn-secondary open-po-btn" data-id="${p.id}">ดู</button>
                    ${p.status === 'pending' ? `<button class="btn btn-xs btn-success po-status-btn" data-id="${p.id}" data-status="confirmed">✓ ยืนยัน</button>` : ''}
                    ${p.status === 'confirmed' ? `<button class="btn btn-xs btn-primary po-status-btn" data-id="${p.id}" data-status="received">รับของ</button>` : ''}
                  </div>
                </td>
              </tr>`
            }).join('')}
          </tbody>
        </table></div>
      </div>
    `
  }

  function renderPerformance() {
    const activeSups = suppliers.filter(s => s.status === 'active').sort((a, b) => b.totalAmount - a.totalAmount)
    const maxAmount = Math.max(...activeSups.map(s => s.totalAmount))
    return `
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="dash-h" style="font-weight:700;font-size:0.88rem;margin-bottom:4px"><span class="fx-chip fx-chip-sm">📊</span> ผู้ขายที่ใช้จ่ายสูงสุด</div>
        ${activeSups.map(s => {
          const pct = Math.round(s.totalAmount / maxAmount * 100)
          const cat = SUPPLIER_CATS[s.category]
          return `<div class="card" style="padding:14px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
              <div>
                <span style="font-weight:700;font-size:0.88rem">${escHtml(s.shortName)}</span>
                <span style="font-size:0.78rem;color:var(--text-muted);margin-left:8px">${cat?.icon ?? ''} ${cat?.label ?? '-'}</span>
              </div>
              <div style="display:flex;gap:16px;font-size:0.82rem">
                <span style="color:var(--text-muted)">${s.totalPO} PO</span>
                <span style="font-weight:700;color:var(--success)">${formatCurrency(s.totalAmount)}</span>
                <span>⭐ ${s.rating}</span>
              </div>
            </div>
            <div style="height:6px;background:var(--surface-2);border-radius:3px;overflow:hidden">
              <div style="height:100%;width:${pct}%;background:var(--primary);border-radius:3px"></div>
            </div>
          </div>`
        }).join('')}
      </div>
    `
  }

  function openSupplierDetail(s) {
    const cat = SUPPLIER_CATS[s.category]
    const st = SUPPLIER_STATUS[s.status] || SUPPLIER_STATUS.active
    const sPOs = pos.filter(p => p.supplierId === s.id)
    openModal({
      title: '🤝 ' + escHtml(s.shortName) + ' — ' + escHtml(s.name),
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">ข้อมูลบริษัท</div>
            ${row2('หมวดหมู่', `${cat?.icon ?? ''} ${cat?.label ?? '-'}`)}
            ${row2('ผู้ติดต่อ', escHtml(s.contact))}
            ${row2('โทร', callLink(s.phone, '', { icon: '' }))}
            ${row2('อีเมล', escHtml(s.email || '-'))}
            ${row2('ที่อยู่', escHtml(s.address))}
            ${row2('เลขภาษี', escHtml(s.taxId))}
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">เงื่อนไขการซื้อ</div>
            ${row2('เทอมชำระ', `${s.paymentTerms} วัน`)}
            ${row2('วงเครดิต', formatCurrency(s.creditLimit))}
            ${row2('PO ทั้งหมด', s.totalPO + ' รายการ')}
            ${row2('ยอดซื้อรวม', `<strong style="color:var(--success)">${formatCurrency(s.totalAmount)}</strong>`)}
            ${row2('Rating', `⭐ ${s.rating}`)}
            ${row2('สถานะ', `<span class="badge badge-${st.color}">${st.label}</span>`)}
          </div>
        </div>
        ${s.notes ? `<div style="margin-top:10px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem;color:var(--text-muted)">${escHtml(s.notes)}</div>` : ''}
        ${sPOs.length ? `<div style="margin-top:14px"><div style="font-size:0.78rem;font-weight:700;margin-bottom:8px">PO ล่าสุด</div><table class="table" style="font-size:0.8rem"><thead><tr><th>PO#</th><th>วันที่</th><th>มูลค่า</th><th>สถานะ</th></tr></thead><tbody>${sPOs.map(p => `<tr><td>${escHtml(p.id)}</td><td>${formatDate(p.date)}</td><td class="text-right">${formatCurrency(p.total)}</td><td><span class="badge badge-${(PO_STATUS[p.status] || UNKNOWN_STATUS).color}">${(PO_STATUS[p.status] || UNKNOWN_STATUS).label}</span></td></tr>`).join('')}</tbody></table></div>` : ''}
      `,
      footer: `<button class="btn btn-secondary edit-detail-btn">✏️ แก้ไข</button>`
    })
    setTimeout(() => { document.querySelector('.modal .edit-detail-btn')?.addEventListener('click', () => { Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click(); openSupplierForm(s) }) }, 50)
  }

  function openSupplierForm(s) {
    openModal({
      title: s ? '✏️ แก้ไข ' + escHtml(s.name) : '+ เพิ่มซัพพลายเออร์',
      size: 'lg',
      body: `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">ชื่อบริษัท *</label><input class="input" id="sf-name" value="${escHtml(s?.name||'')}"></div>
        <div class="input-group"><label class="input-label">ชื่อย่อ</label><input class="input" id="sf-short" value="${escHtml(s?.shortName||'')}"></div>
        <div class="input-group"><label class="input-label">หมวดหมู่</label><select class="input" id="sf-cat">${keepOpt(s?.category, Object.keys(SUPPLIER_CATS))}${Object.entries(SUPPLIER_CATS).map(([k,v]) => `<option value="${__escA(k)}" ${s?.category===k?'selected':''}>${v.icon} ${v.label}</option>`).join('')}</select></div>
        <div class="input-group"><label class="input-label">ผู้ติดต่อ</label><input class="input" id="sf-contact" value="${escHtml(s?.contact||'')}"></div>
        <div class="input-group"><label class="input-label">โทรศัพท์</label><input class="input" id="sf-phone" value="${escHtml(s?.phone||'')}"></div>
        <div class="input-group"><label class="input-label">อีเมล</label><input class="input" id="sf-email" value="${escHtml(s?.email||'')}"></div>
        <div class="input-group"><label class="input-label">เลขภาษี</label><input class="input" id="sf-tax" value="${escHtml(s?.taxId||'')}"></div>
        <div class="input-group"><label class="input-label">เทอมชำระ (วัน)</label><input type="number" class="input" id="sf-terms" value="${__escA(s?.paymentTerms||30)}"></div>
        <div class="input-group"><label class="input-label">วงเครดิต (บาท)</label><input type="number" class="input" id="sf-credit" value="${__escA(s?.creditLimit||100000)}"></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">ที่อยู่</label><input class="input" id="sf-addr" value="${escHtml(s?.address||'')}"></div>
        <div class="input-group" style="grid-column:1/-1"><label class="input-label">หมายเหตุ</label><input class="input" id="sf-notes" value="${escHtml(s?.notes||'')}"></div>
      </div>`,
      async onConfirm() {
        const name = document.getElementById('sf-name')?.value?.trim()
        if (!name) { showToast('❗ กรุณากรอกชื่อบริษัท', 'error'); return false }
        const fields = { name, shortName: document.getElementById('sf-short').value, category: document.getElementById('sf-cat').value, contact: document.getElementById('sf-contact').value, phone: document.getElementById('sf-phone').value, email: document.getElementById('sf-email').value, taxId: document.getElementById('sf-tax').value, paymentTerms: +document.getElementById('sf-terms').value, creditLimit: +document.getElementById('sf-credit').value, address: document.getElementById('sf-addr').value, notes: document.getElementById('sf-notes').value }
        try {
          if (s) {
            await updateDocData('suppliers', s.id, fields)
            showToast('✅ แก้ไขซัพพลายเออร์แล้ว', 'success')
          } else {
            await createDoc('suppliers', { ...fields, status: 'active', rating: 5.0, totalPO: 0, totalAmount: 0 })
            showToast('✅ เพิ่มซัพพลายเออร์แล้ว', 'success')
          }
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function openPODetail(p) {
    const st = PO_STATUS[p.status] || UNKNOWN_STATUS
    openModal({
      title: '📋 ' + escHtml(p.id) + ' — Purchase Order',
      size: 'lg',
      body: `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px">
          <div>
            <div style="font-weight:700">${escHtml(p.supplierName)}</div>
            <div style="font-size:0.8rem;color:var(--text-muted)">วันที่สั่ง: ${formatDate(p.date)} · กำหนดรับ: ${formatDate(p.expectedDate)}</div>
          </div>
          <span class="badge badge-${st.color} badge-lg">${st.label}</span>
        </div>
        <table class="table" style="font-size:0.83rem">
          <thead><tr><th>รายการ</th><th>จำนวน</th><th>หน่วย</th><th class="text-right">ราคา/หน่วย</th><th class="text-right">รวม</th></tr></thead>
          <tbody>
            ${p.items.map(item => `<tr><td>${escHtml(item.name)}</td><td style="text-align:center">${item.qty}</td><td>${escHtml(item.unit)}</td><td class="text-right">${formatCurrency(item.price)}</td><td class="text-right"><strong>${formatCurrency(item.qty * item.price)}</strong></td></tr>`).join('')}
          </tbody>
          <tfoot>
            <tr><td colspan="3"></td><td style="text-align:right;font-weight:700;padding:8px">รวมทั้งสิ้น</td><td class="text-right" style="font-weight:800;color:var(--success);font-size:1rem">${formatCurrency(p.total)}</td></tr>
          </tfoot>
        </table>
        ${p.notes ? `<div style="margin-top:10px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem">📌 ${escHtml(p.notes)}</div>` : ''}
      `,
      footer: ''
    })
  }

  function openPOForm(existing) {
    const s = suppliers.filter(x => x.status === 'active')
    openModal({
      title: '+ สร้าง Purchase Order',
      size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:12px">
        <div class="input-group"><label class="input-label">ซัพพลายเออร์ *</label>
          <select class="input" id="po-supplier">${s.map(x => `<option value="${escHtml(x.id)}">${escHtml(x.name)}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label">กำหนดรับ</label><input type="date" class="input" id="po-exp" value="${addDays(todayDate(), 7).toISOString().slice(0,10)}"></div>
        <div class="input-group"><label class="input-label">รายการสั่งซื้อ (1 รายการ)</label>
          <input class="input" id="po-item-name" placeholder="ชื่อสินค้า">
          <div style="display:flex;gap:8px;margin-top:6px">
            <input type="number" class="input" id="po-qty" placeholder="จำนวน" style="width:80px">
            <input class="input" id="po-unit" placeholder="หน่วย" style="width:80px" value="ชิ้น">
            <input type="number" class="input" id="po-price" placeholder="ราคา">
          </div>
        </div>
        <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="po-notes" placeholder="หมายเหตุ..."></div>
      </div>`,
      async onConfirm() {
        const supId = document.getElementById('po-supplier')?.value
        const sup = suppliers.find(x => x.id === supId)
        const itemName = document.getElementById('po-item-name')?.value?.trim()
        const qty = +document.getElementById('po-qty')?.value || 1
        const price = +document.getElementById('po-price')?.value || 0
        if (!itemName) { showToast('❗ กรุณากรอกรายการสินค้า', 'error'); return false }
        try {
          await createDoc('supplier_pos', { supplierId: supId, supplierName: sup?.name || '', date: todayBangkok(), expectedDate: document.getElementById('po-exp')?.value, status: 'pending', items: [{ name: itemName, qty, unit: document.getElementById('po-unit')?.value||'ชิ้น', price }], total: qty * price, notes: document.getElementById('po-notes')?.value||'' })
          showToast('📋 สร้าง PO แล้ว!', 'success')
          tab = 'po'
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  // เดิมเรียก addDays(new Date(), 7) ซึ่ง new Date() คืนเวลาตาม UTC เสมอ ทำให้ "วันนี้" ผิดไป 1 วันทุกครั้งที่
  // เวลาไทยยังไม่ถึง 07:00 น. — แก้ให้ยึดวันที่ไทยจริงจาก todayBangkok() เป็นจุดตั้งต้นเสมอ แล้วบวกวันด้วย UTC methods
  function todayDate() { const [y, m, d] = todayBangkok().split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }
  function addDays(d, n) { const dt = new Date(d); dt.setUTCDate(dt.getUTCDate()+n); return dt }

  await loadData()
}

function row2(label, value) {
  return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${label}</span><span>${value}</span></div>`
}
