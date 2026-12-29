import { okToDecide } from '../../utils/ownRequest.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { formatCurrency, formatDate, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listLive, listDocs, createDoc, updateDocData, seedDemoData, incrementField } from '../../core/db.js'
import { matchPart, receiveMoves, costJumps } from '../../utils/partsFlow.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml as esc } from '../../utils/escape.js'
import { nextDocNo } from '../../utils/nextDocNo.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { partsPlan } from '../../utils/partsPlan.js'
import { waitRows, waitText, toOrder } from '../../utils/partsWait.js'
import { normJobStatus } from '../../utils/jobStatus.js'
import { myName } from '../../utils/myName.js'
import { payables, paidText, hasBill, dueText, partsBill } from '../../utils/payables.js'
import { openBill, openPay, undoPay } from '../../utils/payForm.js'
import { openCredit } from '../../utils/creditForm.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { delBtn, bindDel } from '../../utils/recordForm.js'

// ป้องกัน XSS — หมายเหตุ (notes) เป็นข้อความที่ผู้ใช้พิมพ์เอง ต้อง escape ก่อนแสดงผลเสมอ

const poNo = o => o.poNo || 'PO-' + String(o.id || '').slice(0, 6).toUpperCase()

const PO_STATUS = {
  draft:     { label: 'ร่าง', color: 'secondary' },
  pending:   { label: 'รออนุมัติ', color: 'warning' },
  approved:  { label: 'อนุมัติแล้ว', color: 'primary' },
  ordered:   { label: 'สั่งซื้อแล้ว', color: 'primary' },
  partial:   { label: 'รับบางส่วน', color: 'warning' },
  received:  { label: 'รับครบแล้ว', color: 'success' },
  cancelled: { label: 'ยกเลิก', color: 'danger' },
}

const PARTS_CATEGORIES = { brake: 'เบรก', filter: 'กรอง', coolant: 'ระบายความร้อน', ev: 'EV System', tyre: 'ยาง', body: 'ตัวถัง', electric: 'ไฟฟ้า', consumable: 'สิ้นเปลือง' }

export default async function PartsOrderPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let statusFilter = new URLSearchParams(location.search).get('show') === 'due' ? 'due' : 'all'
  let orders = [], stock = [], jobs = []
  // (v1.0.3265) ชื่อตรงกับอะไหล่ในคลัง → ผูกไว้เลย ตอนรับของจะเพิ่มสต็อกตัวนั้น
  const linkPart = name => { const p = matchPart({ name }, stock); return p ? { partId: p.id, partNo: p.sku || '', unit: p.unit || 'ชิ้น' } : { unit: 'ชิ้น' } }
  let loading = true

  async function loadData() {
    loading = true
    try { [orders, stock, jobs] = await Promise.all([listLive('parts_orders', [], 'createdDate', 'desc', 500), listDocs('parts', companyScopeFilters(), 'name', 'asc', 1000).then(r => r.filter(p => !p.deleted)).catch(() => []), listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 1000).then(r => r.map(j => ({ ...j, status: normJobStatus(j.status) }))).catch(() => [])]) } catch (e) { orders = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function filtered() {
    if (statusFilter === 'due') { const p = payables(orders.map(partsBill), today), ids = [...p.rows.map(r => r.id), ...p.noBill.map(o => o.id)]; return ids.map(id => orders.find(o => o.id === id)) }
    return orders.filter(o => statusFilter === 'all' || o.status === statusFilter)
      .sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
  }

  const today = addDays(0)

  // (v1.0.3403) งานซ่อมที่รออะไหล่ ขึ้นก่อนเสมอ เพราะรถลูกค้าจอดรออยู่
  function waitHtml() {
    const rows = waitRows(jobs, stock, orders, today), need = toOrder(rows, stock)
    return !rows.length ? '' : `<div class="card" style="padding:14px 16px;margin-bottom:14px;--tone:var(--${rows.some(r => r.ready) ? 'success' : 'warning'})"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:4px"><b style="flex:1 1 180px">🔧 รถจอดรออะไหล่ ${rows.length} คัน</b>${need.length ? `<button class="btn btn-sm btn-primary" id="wait-order">สั่งชิ้นที่ขาด ${need.length} รายการ</button>` : ''}</div>
      ${rows.map(({ job: j, days, ready, items }) => `<div style="display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;padding:10px 0;border-top:1px solid var(--border);font-size:0.85rem"><div style="flex:1 1 200px;min-width:0;overflow-wrap:anywhere"><b>${esc(j.plate || j.jobNo || '')}</b> ${esc(j.custName || '')} <span style="color:var(--text-muted)">รอมา ${days ?? '-'} วัน</span>
        ${items.map(i => `<div style="font-size:0.8rem;color:var(--${{ here: 'success', coming: 'text-muted', late: 'danger', none: 'warning' }[i.st]})">${esc(i.name)}${i.qty > 1 ? ` ${i.qty} ชิ้น` : ''} ${waitText(i, formatDate)}</div>`).join('') || '<div style="font-size:0.8rem;color:var(--text-muted)">ยังไม่ได้จดว่ารอชิ้นไหน เปิดใบงานแล้วกด “แก้ชิ้นที่รอ”</div>'}</div>
        ${ready ? `<button class="btn btn-sm btn-success" data-go="${esc(j.id)}">ซ่อมต่อ</button>` : ''}</div>`).join('')}</div>`
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = filtered(), pay = payables(orders.map(partsBill), today), dueOf = new Map(pay.rows.map(r => [r.id, r])), boss = isManagerRole()
    const pending = orders.filter(o => o.status === 'pending').length
    const ordered = orders.filter(o => o.status === 'ordered' || o.status === 'partial').length
    const totalValue = orders.filter(o => o.status !== 'cancelled').reduce((a, o) => a + (Number(o.total) || 0), 0)
    const overdue = orders.filter(o => ['ordered','partial'].includes(o.status) && o.expectedDate < today).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🔩 สั่งอะไหล่</div>
            <div class="page-subtitle">สั่ง รับของ แล้วสต็อกเพิ่มให้เอง</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="export-btn">📥 ส่งออก</button>
            <button class="btn btn-primary" id="add-po-btn">+ สร้าง PO</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('⏳ รออนุมัติ', pending, 'warning')}
          ${kpi('🚚 รอรับสินค้า', ordered, 'primary')}
          ${kpi('❗ เกินกำหนด', overdue, overdue > 0 ? 'danger' : 'secondary')}
          ${kpi('💰 มูลค่ารวม', formatCurrency(totalValue), 'success')}
        </div>

        ${waitHtml()}
        <div style="display:flex;gap:4px;margin-bottom:12px;flex-wrap:wrap">
          <button class="btn btn-sm ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          <button class="btn btn-sm ${statusFilter==='due'?'btn-primary':'btn-secondary'} sf-btn" data-s="due">💸 ต้องจ่าย ${pay.rows.length + pay.noBill.length || ''}</button>
          ${Object.entries(PO_STATUS).map(([k,v]) => `<button class="btn btn-sm ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.label}</button>`).join('')}
        </div>

        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table">
            <thead><tr><th>PO</th><th>ซัพพลายเออร์</th><th>วันที่สร้าง</th><th>กำหนดรับ</th><th>รายการ</th><th>มูลค่า</th><th>สถานะ</th><th></th></tr></thead>
            <tbody>
              ${list.map(o => {
                const st = PO_STATUS[o.status]
                const isOverdue = ['ordered','partial'].includes(o.status) && o.expectedDate < today
                return `<tr>
                  <td style="font-family:monospace;font-weight:700;font-size:0.82rem">${esc(poNo(o))}</td>
                  <td style="font-size:0.85rem">${esc(o.supplier)}${hasBill(o) ? `<div style="font-size:0.75rem;color:var(--text-muted);overflow-wrap:anywhere">🧾 บิล ${esc(o.billNo)} ${formatCurrency(o.billAmount)}${o.paidCut || dueOf.get(o.id)?.cut ? ` หักใบลดหนี้ ${formatCurrency(o.paidCut || dueOf.get(o.id).cut)}` : ''} · ${o.paidDate ? `<span style="color:var(--success)">${esc(paidText(o, todayBangkok(), formatDate))}</span>` : dueOf.has(o.id) ? `<b style="color:var(--${dueOf.get(o.id).days < 0 ? 'danger' : 'warning'})">${dueText(dueOf.get(o.id).days)}</b>` : ''}</div>` : ''}</td>
                  <td style="font-size:0.82rem">${formatDate(o.createdDate)}</td>
                  <td>
                    <div style="font-size:0.82rem;color:${isOverdue?'var(--danger)':'inherit'}">${o.expectedDate ? formatDate(o.expectedDate) : '-'}</div>
                    ${isOverdue ? '<div style="font-size:0.7rem;color:var(--danger)">❗ เกินกำหนด</div>' : ''}
                  </td>
                  <td style="font-size:0.82rem">${o.items.length} รายการ</td>
                  <td class="text-right" style="font-size:0.83rem;font-weight:700">${formatCurrency(o.total)}</td>
                  <td><span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span></td>
                  <td>
                    <div style="display:flex;gap:4px;flex-wrap:wrap">
                      <button class="btn btn-xs btn-secondary open-po-btn" data-id="${o.id}">ดู</button>
                      ${['pending', 'approved'].includes(o.status) ? delBtn(o.id) : ''}
                      ${o.status === 'pending' ? `<button class="btn btn-xs btn-primary approve-po-btn" data-id="${o.id}">✓ อนุมัติ</button>` : ''}
                      ${o.status === 'approved' ? `<button class="btn btn-xs btn-primary order-po-btn" data-id="${o.id}">📋 สั่งซื้อ</button>` : ''}
                      ${['ordered','partial'].includes(o.status) ? `<button class="btn btn-xs btn-success receive-po-btn" data-id="${o.id}">📦 รับสินค้า</button>` : ''}
                      ${boss && ['ordered', 'partial', 'received'].includes(o.status) && !o.paidDate ? `<button class="btn btn-xs btn-secondary" data-bill="${o.id}">🧾 ${hasBill(o) ? 'แก้บิล' : 'ลงบิล'}</button>` : ''}
                      ${boss && hasBill(o) ? (o.paidDate ? `<button class="btn btn-xs btn-ghost" data-unpay="${o.id}">↩ ยกเลิกจ่าย</button>` : `<button class="btn btn-xs btn-success" data-pay="${o.id}">💸 จ่าย</button>`) + `<button class="btn btn-xs btn-secondary" data-credit="${o.id}">➖ ใบลดหนี้${o.credits?.length ? ` ${o.credits.length}` : ''}</button>` : ''}
                    </div>
                  </td>
                </tr>`
              }).join('')}
              ${!list.length ? `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--text-muted)">ไม่พบรายการ</td></tr>` : ''}
            </tbody>
          </table></div>
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('wait-order')?.addEventListener('click', () => openPOForm(toOrder(waitRows(jobs, stock, orders, today), stock)))
    container.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true
      try { await updateDocData('job_cards', b.dataset.go, { status: 'inprogress' }); showToast('🔧 กลับไปซ่อมต่อแล้ว อย่าลืมใส่อะไหล่ในใบงาน', 'success'); await loadData() } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-po-btn')?.addEventListener('click', () => openPOForm())
    document.getElementById('export-btn')?.addEventListener('click', () => {
      exportToExcel(orders.map(o => ({ PO: poNo(o), ซัพพลายเออร์: o.supplier, สถานะ: PO_STATUS[o.status]?.label, มูลค่า: o.total, วันที่: o.createdDate })), 'parts_orders')
    })
    const bills = orders.map(partsBill), at = (k, fn) => container.querySelectorAll(`[data-${k}]`).forEach(b => b.addEventListener('click', () => fn(bills.find(x => x.id === b.dataset[k]))))
    at('bill', o => openBill(o, { orders: bills, reload: loadData })); at('pay', o => openPay(o, { orders: bills, reload: loadData })); at('credit', o => openCredit(o, { orders: bills, reload: loadData })); at('unpay', o => undoPay(o, loadData))
    bindDel(container, { col: 'parts_orders', nameOf: r => `${r.poNo} ${r.supplier || ''}`.trim() }, orders, loadData)
    container.querySelectorAll('.open-po-btn').forEach(b => b.addEventListener('click', () => {
      const o = orders.find(x => x.id === b.dataset.id); if (o) openPODetail(o)
    }))
    container.querySelectorAll('.approve-po-btn').forEach(b => b.addEventListener('click', async () => {
      const o = orders.find(x => x.id === b.dataset.id)
      if (!o || !await okToDecide(o.createdBy)) return
      try {
        await updateDocData('parts_orders', o.id, { status: 'approved', approvedBy: myName() })
        showToast(`✅ อนุมัติ ${poNo(o)} แล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.order-po-btn').forEach(b => b.addEventListener('click', async () => {
      const o = orders.find(x => x.id === b.dataset.id)
      if (!o) return
      try {
        await updateDocData('parts_orders', o.id, { status: 'ordered', orderDate: today })
        showToast(`📋 ส่งคำสั่งซื้อ ${poNo(o)} แล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.receive-po-btn').forEach(b => b.addEventListener('click', () => {
      const o = orders.find(x => x.id === b.dataset.id); if (o) openReceiveModal(o)
    }))
  }

  function openPODetail(o) {
    const st = PO_STATUS[o.status]
    openModal({
      title: `🔩 ${esc(poNo(o))} — ${esc(o.supplier || '')}`,
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">
          <div>
            ${row('ซัพพลายเออร์', esc(o.supplier))}${row('สร้างโดย', o.createdBy)}${o.approvedBy ? row('อนุมัติโดย', esc(o.approvedBy)) : ''}${row('วันที่สร้าง', formatDate(o.createdDate))}
            ${row('วันที่สั่ง', o.orderDate ? formatDate(o.orderDate) : '-')}${row('กำหนดรับ', o.expectedDate ? formatDate(o.expectedDate) : '-')}
            ${row('สถานะ', `<span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>`)}
          </div>
          <div>
            ${row('มูลค่ารวม', `<strong style="color:var(--success)">${formatCurrency(o.total)}</strong>`)}
            ${o.notes ? `<div style="margin-top:8px;padding:8px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.8rem">📌 ${esc(o.notes)}</div>` : ''}
          </div>
        </div>
        <div style="font-size:0.78rem;font-weight:700;margin-bottom:8px">รายการอะไหล่</div>
        <div class="card" style="padding:0;overflow:hidden">
          <div class="table-wrap"><table class="table">
            <thead><tr><th>รหัสอะไหล่</th><th>รายการ</th><th>หมวด</th><th class="text-right">จำนวน</th><th class="text-right">ราคา/หน่วย</th><th class="text-right">รวม</th><th class="text-right">รับแล้ว</th></tr></thead>
            <tbody>
              ${o.items.map(i => `<tr>
                <td style="font-family:monospace;font-size:0.78rem">${esc(i.partNo)}</td>
                <td style="font-size:0.83rem">${esc(i.name)}</td>
                <td><span class="badge badge-secondary" style="font-size:0.65rem">${PARTS_CATEGORIES[i.cat]||i.cat}</span></td>
                <td class="text-right">${i.qty} ${i.unit}</td>
                <td class="text-right">${formatCurrency(i.unitCost)}</td>
                <td class="text-right" style="font-weight:700">${formatCurrency(i.qty * i.unitCost)}</td>
                <td class="text-right" style="color:${i.received>=i.qty?'var(--success)':i.received>0?'var(--warning)':'var(--text-muted)'}">${i.received}/${i.qty}</td>
              </tr>`).join('')}
            </tbody>
            <tfoot>
              <tr style="background:var(--surface-2)">
                <td colspan="5" style="font-weight:800;padding:8px 12px">รวมทั้งหมด</td>
                <td class="text-right" style="font-weight:800;color:var(--success)">${formatCurrency(o.total)}</td><td></td>
              </tr>
            </tfoot>
          </table></div>
        </div>
      `,
      footer: ['ordered','partial'].includes(o.status) ? `<button class="btn btn-success receive-modal-btn">📦 รับสินค้า</button>` : o.status === 'pending' ? `<button class="btn btn-primary approve-modal-btn">✓ อนุมัติ</button>` : ''
    })
    setTimeout(() => {
      document.querySelector('.modal .receive-modal-btn')?.addEventListener('click', () => {
        Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click()
        openReceiveModal(o)
      })
      document.querySelector('.modal .approve-modal-btn')?.addEventListener('click', async () => {
        Array.from(document.querySelectorAll('.modal-close-btn')).pop()?.click()
        if (!await okToDecide(o.createdBy)) return
        try {
          await updateDocData('parts_orders', o.id, { status: 'approved', approvedBy: myName() })
          showToast(`✅ อนุมัติ ${poNo(o)} แล้ว`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      })
    }, 50)
  }

  function openReceiveModal(o) {
    openModal({
      title: `📦 รับสินค้า — ${esc(poNo(o))}`,
      size: 'md',
      body: `
        <div style="margin-bottom:12px;font-size:0.83rem;color:var(--text-muted)">กรอกจำนวนที่รับจริงสำหรับแต่ละรายการ</div>
        ${o.items.map((i, idx) => `
          <div style="display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--border)">
            <div style="flex:1;font-size:0.83rem">${esc(i.name)}</div>
            <div style="font-size:0.78rem;color:var(--text-muted)">สั่ง ${i.qty} ${i.unit}</div>
            <input type="number" class="input recv-qty" data-idx="${idx}" value="${i.qty - i.received}" min="0" max="${i.qty - i.received}" style="width:80px;text-align:center">
          </div>
        `).join('')}
        <div class="input-group" style="margin-top:14px"><label class="input-label" for="recv-freight">ค่าส่งของรอบนี้ (บาท) ถ้ามี</label><input type="number" class="input" id="recv-freight" min="0" step="any" inputmode="decimal"><div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px">ระบบเฉลี่ยเข้าทุนอะไหล่ให้ ถ้าเบิกค่าส่งเป็นใบเบิกแยกแล้วไม่ต้องใส่ จะได้ไม่นับสองที่</div></div>
      `,
      confirmText: '✅ ยืนยันรับสินค้า',
      async onConfirm() {
        const items = o.items.map(i => ({ ...i })), got = items.map(() => 0), freight = Math.max(0, +document.getElementById('recv-freight')?.value || 0)
        document.querySelectorAll('.modal .recv-qty').forEach(inp => { if (items[+inp.dataset.idx]) got[+inp.dataset.idx] = +inp.value || 0 })
        const { adds, creates } = receiveMoves(items, got, stock, freight)
        if (!adds.length && !creates.length) { showToast('❗ กรอกจำนวนที่รับอย่างน้อย 1 รายการ', 'error'); return false }
        items.forEach((it, i) => { it.received = Math.min((+it.received || 0) + Math.max(0, got[i]), it.qty) })
        const allReceived = items.every(i => i.received >= i.qty)
        try {
          await updateDocData('parts_orders', o.id, { items, status: allReceived ? 'received' : 'partial', receivedDate: allReceived ? today : (o.receivedDate || null), ...(freight ? { freight: Math.round(((Number(o.freight) || 0) + freight) * 100) / 100 } : {}) })
          // (v1.0.3265) รับของแล้วสต็อกในคลังเพิ่มเอง — ไม่มีในคลังก็เปิดรายการใหม่ให้ (เดิมต้องไปแก้จำนวนเองอีกรอบ)
          const r = await Promise.allSettled([
            ...adds.map(async x => { await incrementField('parts', x.part.id, 'qty', x.qty); await updateDocData('parts', x.part.id, { lastReceivedAt: today, ...(!x.more && x.newCost > 0 && x.newCost !== x.was ? { unitCost: x.newCost } : {}) }) }),
            ...creates.map(async x => {
              const sku = x.item.partNo && !/^NEW-/i.test(x.item.partNo) ? x.item.partNo : ''
              const id = await createDoc('parts', { sku, name: x.item.name, category: 'อื่นๆ', brand: '', qty: x.qty, minQty: 0, unitCost: x.cost || 0, unitPrice: 0, unit: x.item.unit || 'ชิ้น', location: '', lastReceivedAt: today, companyId: myEffectiveCompanyId() })
              const it = items.find(i => i.name === x.item.name && !i.partId); if (id && it) it.partId = id
            }),
          ])
          if (creates.length) await updateDocData('parts_orders', o.id, { items }).catch(() => {})
          const bad = r.filter(x => x.status === 'rejected').length
          showToast(bad ? `รับของแล้ว แต่เพิ่มสต็อกไม่สำเร็จ ${bad} รายการ — เช็กที่หน้าคลังอะไหล่` : `✅ รับของ${allReceived ? 'ครบ' : 'บางส่วน'}แล้ว เพิ่มสต็อก ${adds.length + creates.length} รายการ${creates.length ? ` (เปิดรายการใหม่ ${creates.length} — อย่าลืมใส่ราคาขาย)` : ''}`, bad ? 'error' : 'success', bad ? 7000 : 5000)
          await loadData()
          const up = costJumps(adds)
          if (up.length && !document.documentElement.hasAttribute('data-no-cost')) setTimeout(() => openCostUp(up), 300)
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  // (v1.0.3390) ทุนขึ้นแล้วกำไรหด บอกตอนรับของเลย ปรับราคาขายได้ในที่เดียว
  function openCostUp(up) {
    const { el } = openModal({ title: '📈 ทุนอะไหล่ขึ้น ดูราคาขายหน่อย', size: 'sm', cancelText: 'ปิด',
      body: `<div style="display:grid;gap:10px">${up.map((x, i) => `<div style="padding:10px;border-radius:10px;background:var(--surface-2)"><b style="overflow-wrap:anywhere">${esc(x.name)}</b>
        <div style="font-size:0.82rem;margin:4px 0 8px">ทุน ${formatCurrency(x.was)} เป็น <b>${formatCurrency(x.now)}</b><br>ขาย ${formatCurrency(x.price)} กำไรเหลือ <b style="color:var(--${x.after < 10 ? 'danger' : 'warning'})">${x.after}%</b> จากเดิม ${x.before}%</div>
        <button class="btn btn-sm btn-primary" data-reprice="${i}">ขึ้นราคาเป็น ${formatCurrency(x.suggest)}</button></div>`).join('')}</div><div style="font-size:0.75rem;color:var(--text-muted);margin-top:10px">ราคาที่แนะนำทำให้กำไรเป็นเปอร์เซ็นต์เท่าเดิม อะไหล่ศูนย์ให้ยึดราคาของค่าย</div>` })
    el.querySelectorAll('[data-reprice]').forEach(b => b.addEventListener('click', async () => {
      const x = up[b.dataset.reprice]; b.disabled = true
      try { await updateDocData('parts', x.id, { unitPrice: x.suggest }); b.textContent = `✅ ขาย ${formatCurrency(x.suggest)} แล้ว`; const p = stock.find(s => s.id === x.id); if (p) p.unitPrice = x.suggest } catch { b.disabled = false; showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  // บรรทัดอะไหล่ในใบสั่งซื้อ · เลือกของในคลัง = เติมราคาทุนล่าสุดให้
  const poLine = (x = {}) => `<div class="po-line" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">
            <input class="input po-name" style="flex:2 1 220px;min-width:0" list="po-part-list" autocomplete="off" placeholder="ชื่ออะไหล่ *" value="${esc(x.name || '')}">
            <select class="input po-cat" aria-label="หมวด" style="flex:1 1 100px;min-width:0">${Object.entries(PARTS_CATEGORIES).map(([k,v]) => `<option value="${__escA(k)}">${v}</option>`).join('')}</select>
            <input type="number" class="input po-qty" style="flex:0 1 80px;min-width:0" placeholder="จำนวน" min="1" value="${x.order || 1}">
            <input type="number" class="input po-price" style="flex:1 1 100px;min-width:0" placeholder="ราคา/หน่วย" value="${Number(x.unitCost) || ''}">
          </div>`
  function openPOForm(lines = []) {
    openModal({
      title: '🛒 สั่งอะไหล่',
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px">
          <div class="input-group" style="grid-column:1/-1">
            <label class="input-label">ซัพพลายเออร์ *</label>
            <input class="input" id="pof-supplier" list="pof-sup-list" placeholder="ชื่อร้านหรือบริษัทที่สั่ง" autocomplete="off">
            <datalist id="pof-sup-list">${[...new Set(orders.map(o => o.supplier).filter(Boolean))].map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist>
            <datalist id="po-part-list">${stock.map(p => `<option value="${esc(p.name || '')}">${esc(p.sku || '')} · เหลือ ${Number(p.qty) || 0}</option>`).join('')}</datalist>
          </div>
          <div class="input-group"><label class="input-label">กำหนดรับสินค้า</label><input type="date" class="input" id="pof-expected" value="${addDays(7)}"></div>
          <div class="input-group"><label class="input-label">หมายเหตุ</label><input class="input" id="pof-notes" placeholder="บันทึกเพิ่มเติม..."></div>
        </div>
        <div style="font-size:0.8rem;font-weight:700;margin-bottom:8px">รายการอะไหล่</div>
        <div id="po-lines">
          ${(lines.length ? lines : [{}]).map(poLine).join('')}
        </div>
        <button class="btn btn-sm btn-secondary" id="add-line-btn" style="margin-top:6px">+ เพิ่มรายการ</button>
      `,
      async onConfirm() {
        const supplier = document.getElementById('pof-supplier')?.value?.trim()
        if (!supplier) { showToast('❗ กรอกชื่อซัพพลายเออร์ก่อน', 'error'); return false }
        const names = [...document.querySelectorAll('.modal .po-name')].map(i => i.value.trim())
        const cats = [...document.querySelectorAll('.modal .po-cat')].map(i => i.value)
        const qtys = [...document.querySelectorAll('.modal .po-qty')].map(i => +i.value || 1)
        const prices = [...document.querySelectorAll('.modal .po-price')].map(i => +i.value || 0)
        // (v1.0.924) แถวที่ไม่ได้กรอกชื่ออะไหล่ไม่นับ (เดิมกลายเป็น "อะไหล่ 1" ทำให้สร้าง PO เปล่าได้)
        const items = names.map((n, idx) => ({ partNo: `NEW-${idx+1}`, name: n, cat: cats[idx], qty: qtys[idx], ...linkPart(n), unitCost: prices[idx], received: 0 })).filter(i => i.name)
        if (!items.length) { showToast('❗ กรุณากรอกชื่ออะไหล่อย่างน้อย 1 รายการ', 'error'); return false }
        const total = items.reduce((a, i) => a + i.qty * i.unitCost, 0)
        try {
          await createDoc('parts_orders', {
            poNo: nextDocNo('PO', orders.map(x => x.poNo)),
            supplier,
            status: 'pending', createdDate: today, orderDate: null,
            expectedDate: document.getElementById('pof-expected')?.value || addDays(7),
            receivedDate: null, total, notes: document.getElementById('pof-notes')?.value || '',
            createdBy: myName() || 'พนักงาน', items
          })
          showToast('✅ สร้าง PO แล้ว!', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
    const box = document.getElementById('po-lines')
    document.getElementById('add-line-btn')?.addEventListener('click', () => box?.insertAdjacentHTML('beforeend', poLine()))
    box?.addEventListener('change', e => {
      if (!e.target.classList.contains('po-name')) return
      const part = matchPart({ name: e.target.value }, stock), price = e.target.closest('.po-line').querySelector('.po-price')
      if (part && !price.value && Number(part.unitCost) > 0) price.value = part.unitCost
    })
  }

  await loadData()
  // (v1.0.3336) มาจากนัดเข้าศูนย์: ?need=รหัส:จำนวน,...
  const ask = new URLSearchParams(location.search).get('need')
  if (ask && container.__routerGen === myGen) {
    window.history.replaceState(window.history.state, '', location.pathname)
    const lines = ask.split(',').map(x => x.split(':')).map(([id, n]) => ({ part: stock.find(p => p.id === id), n: Number(n) })).filter(x => x.part && x.n > 0).map(x => ({ ...x.part, order: x.n }))
    if (lines.length) openPOForm(lines)
  }
  // มาจากปุ่ม "เปิดใบสั่งซื้อ" ในคลังอะไหล่ = ใส่ของที่ควรสั่งไว้ให้ครบ
  if (new URLSearchParams(location.search).get('low') && container.__routerGen === myGen) {
    window.history.replaceState(window.history.state, '', location.pathname)
    const jobs = await listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 2000).catch(() => [])
    const need = partsPlan(stock, jobs, orders, todayBangkok()).filter(x => x.order > 0)
    if (container.__routerGen !== myGen) return
    need.length ? openPOForm(need) : showToast('ไม่มีอะไหล่ที่ต้องสั่งตอนนี้', 'info')
  }
}

function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
