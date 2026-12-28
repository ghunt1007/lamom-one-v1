/**
 * Customer Notes — สมุดบันทึกลูกค้า (Timeline)
 * Route: /crm/notes
 */
import { mineRows } from '../../utils/sellerView.js'
import { timeAgo } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'


const NOTE_TYPES = {
  call:    { label: 'โทรศัพท์', color: 'primary', icon: '📞' },
  visit:   { label: 'เข้าพบ', color: 'success', icon: '🤝' },
  chat:    { label: 'แชท/LINE', color: 'secondary', icon: '💬' },
  email:   { label: 'อีเมล', color: 'secondary', icon: '📧' },
  internal:{ label: 'บันทึกภายใน', color: 'warning', icon: '📌' },
}

function custName(c) { return `${c.firstName || ''} ${c.lastName || ''}`.trim() || '(ไม่มีชื่อ)' }

const NOTE_FORM = {
  icon: '📒', editText: 'แก้บันทึก', col: 'customer_notes', nameOf: r => String(r.text || '').slice(0, 40),
  fields: [
    { key: 'type', label: 'ช่องทาง', type: 'select', required: true, options: Object.fromEntries(Object.entries(NOTE_TYPES).map(([k, t]) => [k, t.label])) },
    { key: 'text', label: 'บันทึก', type: 'textarea', required: true },
  ],
}

export default async function CustomerNotesPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let notes = []
  // (v1.0.xxx) เดิมผูกกับ DEMO_CUSTOMERS (ชื่อปลอม 4 คน) ทั้งตัวกรองและฟอร์มบันทึกใหม่ — พนักงานไม่มีทาง
  // แนบบันทึกกับลูกค้าจริงได้เลยนอกจากชื่อบังเอิญตรงกัน เปลี่ยนให้โหลดลูกค้าจริงจาก collection customers
  // (เหมือนที่ Bookings.js ใช้) และกรอง !deleted ออกเพื่อไม่ให้ลูกค้าที่ลบไปแล้วโผล่ในตัวเลือก
  let customers = []
  let customerFilter = 'all'
  let typeFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { notes = await listLive('customer_notes', [], 'time', 'desc', 500) } catch (e) { notes = [] }
    try { customers = (await mineRows(listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 500), 'assignedTo')).filter(c => !c.deleted) } catch (e) { customers = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = notes
      .filter(n => (customerFilter === 'all' || n.customer === customerFilter) && (typeFilter === 'all' || n.type === typeFilter))
      .sort((a, b) => (b.pinned - a.pinned) || String(b.time || '').localeCompare(String(a.time || '')))
    const pinnedCount = notes.filter(n => n.pinned).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📒 บันทึกลูกค้า</div>
            <div class="page-subtitle">สมุดบันทึกลูกค้า — ทุกการติดต่อในที่เดียว</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-note-btn">+ บันทึกใหม่</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('📒 บันทึกทั้งหมด', notes.length, 'primary')}
          ${kpi('📌 ปักหมุด', pinnedCount, 'warning')}
          ${kpi('🕐 ล่าสุด', timeAgo(notes.reduce((a,n) => n.time > a ? n.time : a, '')), 'secondary')}
        </div>

        <!-- Filters -->
        <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center">
          <select class="input" id="cust-filter" style="width:180px;padding:6px 10px;font-size:16px">
            <option value="all">ลูกค้าทุกคน</option>
            ${customers.map(c => { const n = custName(c); return `<option value="${escHtml(n)}" ${customerFilter===n?'selected':''}>${escHtml(n)}</option>` }).join('')}
          </select>
          <div style="display:flex;gap:4px">
            <button class="btn btn-xs ${typeFilter==='all'?'btn-primary':'btn-secondary'} tf-btn" data-t="all">ทั้งหมด</button>
            ${Object.entries(NOTE_TYPES).map(([k,v]) => `<button class="btn btn-xs ${typeFilter===k?'btn-'+v.color:'btn-secondary'} tf-btn" data-t="${k}">${v.icon} ${v.label}</button>`).join('')}
          </div>
        </div>

        <!-- Timeline -->
        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(n => {
            const nt = NOTE_TYPES[n.type]
            return `<div class="card" style="padding:12px 14px;--tone:var(--${nt?.color ?? 'secondary'})${n.pinned?';background:var(--warning)08':''}">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:4px">
                <div style="display:flex;gap:8px;align-items:center">
                  <span style="font-size:1rem">${nt?.icon ?? ''}</span>
                  <div>
                    <span style="font-weight:700;font-size:0.83rem">${escHtml(n.customer)}</span>
                    ${n.pinned ? '<span style="font-size:0.7rem;margin-left:6px">📌</span>' : ''}
                  </div>
                </div>
                <span style="font-size:0.68rem;color:var(--text-muted)">${timeAgo(n.time)}</span>
              </div>
              <div style="font-size:0.8rem;margin-bottom:6px;line-height:1.5">${escHtml(n.text)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span style="font-size:0.67rem;color:var(--text-muted)">✍️ ${escHtml(n.staff)} · ${nt?.label ?? '-'}</span>
                <span style="display:flex;gap:6px"><button class="btn btn-xs btn-secondary pin-btn" data-id="${n.id}">${n.pinned?'📌 เลิกปัก':'📌 ปักหมุด'}</button>${editBtn(n.id)}</span>
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    document.getElementById('cust-filter')?.addEventListener('change', e => { customerFilter = e.target.value; renderPage() })
    container.querySelectorAll('.tf-btn').forEach(b => b.addEventListener('click', () => { typeFilter = b.dataset.t; renderPage() }))
    bindEdit(container, NOTE_FORM, notes, loadData)
    container.querySelectorAll('.pin-btn').forEach(b => b.addEventListener('click', async () => {
      const n = notes.find(x => x.id === b.dataset.id)
      if (!n) return
      try { await updateDocData('customer_notes', n.id, { pinned: !n.pinned }); await loadData() }
      catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('add-note-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ บันทึกการติดต่อ',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">ลูกค้า</label>
            <select class="input" id="nt-customer">${customers.length ? customers.map(c=>`<option value="${escHtml(c.id)}">${escHtml(custName(c))}</option>`).join('') : `<option value="">-- ไม่มีลูกค้าในระบบ --</option>`}</select>
          </div>
          <div class="input-group"><label class="input-label">ช่องทาง</label>
            <select class="input" id="nt-type">${Object.entries(NOTE_TYPES).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">บันทึก *</label><textarea class="input" id="nt-text" rows="3"></textarea></div>
        </div>`,
        async onConfirm() {
          const text = document.getElementById('nt-text')?.value?.trim()
          if (!text) { showToast('❗ กรุณากรอกบันทึก', 'error'); return false }
          const custId = document.getElementById('nt-customer')?.value || ''
          if (!custId) { showToast('❗ ไม่มีลูกค้าให้เลือก — กรุณาเพิ่มลูกค้าในหน้า Customers ก่อน', 'error'); return false }
          const c = customers.find(x => x.id === custId)
          try {
            await createDoc('customer_notes', { customerId: custId, customer: c ? custName(c) : '', type:document.getElementById('nt-type')?.value||'call', text, staff: myName(), time:new Date().toISOString(), pinned:false })
            showToast('✅ บันทึกแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    })
  }

  await loadData()
}

