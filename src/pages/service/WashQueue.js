/**
 * Wash & Detailing Queue — คิวล้างรถ/ดีเทลลิ่ง
 * Route: /service/wash
 */
import { formatCurrency, timeAgo, ymdBangkok, todayBangkok } from '../../utils/format.js'
import { closeSideJob } from '../../utils/sideJobs.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { openModal } from '../../utils/modal.js'
import { showToast, getState } from '../../core/store.js'
import { listLive, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { myName } from '../../utils/myName.js'
import { WASH_SERVICES, loadWashPrices, askWashPrices, washPrice } from '../../utils/washPrices.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'


const Q_STATUS = {
  waiting:  { label: 'รอคิว', color: 'secondary', icon: '⏳' },
  washing:  { label: 'กำลังทำ', color: 'warning', icon: '🧽' },
  done:     { label: 'เสร็จแล้ว', color: 'success', icon: '✅' },
  delivered:{ label: 'ส่งมอบแล้ว', color: 'secondary', icon: '🏁' },
}

const WASH_FORM = {
  icon: '🚿', editText: 'แก้คิว', col: 'wash_queue', nameOf: r => r.plate,
  fields: [
    { key: 'plate', label: 'ทะเบียน', required: true },
    { key: 'model', label: 'รุ่นรถ' },
    { key: 'customer', label: 'ชื่อลูกค้า' },
    { key: 'service', label: 'บริการ', type: 'select', required: true, options: Object.fromEntries(Object.entries(WASH_SERVICES).map(([k, s]) => [k, s.label])) },
    { key: 'price', label: 'ราคาคันนี้ (บาท)', type: 'number' },
    { key: 'isFree', label: 'คิดเงิน', type: 'select', required: true, options: { no: 'คิดเงิน', yes: 'ฟรี (ลูกค้าหลังบริการซ่อม)' } },
  ],
  formValue: r => ({ ...r, isFree: r.isFree ? 'yes' : 'no' }),
  toSave: row => ({ ...row, isFree: row.isFree === 'yes', price: row.isFree === 'yes' ? 0 : row.price }),
}

export default async function WashQueuePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let queue = [], prices = {}
  let loading = true

  async function loadData() {
    loading = true
    try { queue = await listLive('wash_queue', [], 'startTime', 'desc', 500) } catch (e) { queue = [] }
    prices = await loadWashPrices()
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const waiting = queue.filter(q => q.status === 'waiting')
    const washing = queue.filter(q => q.status === 'washing')
    const revenue = queue.filter(q => !q.isFree && ['done','delivered'].includes(q.status) && ymdBangkok(q.startTime || q.updatedAt || q.createdAt) === todayBangkok()).reduce((a, q) => a + (washPrice(q, prices) || 0), 0)
    const estWait = waiting.reduce((a, q) => a + (WASH_SERVICES[q.service]?.mins || 0), 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚿 คิวล้างรถและดีเทลลิ่ง</div>
            <div class="page-subtitle">คิวล้างรถ — ฟรีหลังบริการ / รับรายได้เสริม</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-queue-btn">+ เพิ่มคิว</button>
            <button class="btn btn-secondary" id="wash-cfg">⚙ ราคาบริการ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('⏳ รอคิว', waiting.length + ' คัน', waiting.length > 3 ? 'danger' : 'primary')}
          ${kpi('🧽 กำลังทำ', washing.length + ' คัน', 'warning')}
          ${kpi('⏱ รอประมาณ', Math.round(estWait/60*10)/10 + ' ชม.', estWait > 120 ? 'warning' : 'success')}
          ${kpi('💰 รายได้วันนี้', formatCurrency(revenue), 'success')}
        </div>

        <!-- Price board -->
        <div class="card" style="padding:12px 14px;margin-bottom:14px">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">💲 ราคาบริการ</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${Object.entries(WASH_SERVICES).map(([k, s]) => `
              <div style="background:var(--surface-2);padding:6px 10px;border-radius:var(--radius-sm);font-size:0.72rem">
                ${s.icon} ${s.label} — <strong>${prices[k] ? formatCurrency(prices[k]) : 'ยังไม่ได้ตั้งราคา'}</strong> <span style="color:var(--text-muted)">(~${s.mins} นาที)</span>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Queue board -->
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">
          ${['waiting','washing','done'].map(st => {
            const qs = Q_STATUS[st]
            const items = queue.filter(q => q.status === st)
            return `<div>
              <div style="font-size:0.78rem;font-weight:700;margin-bottom:8px;color:var(--${qs.color})">${qs.icon} ${qs.label} (${items.length})</div>
              <div style="display:flex;flex-direction:column;gap:8px">
                ${items.map(q => {
                  const sv = WASH_SERVICES[q.service]
                  return `<div class="card" style="padding:10px 12px;--tone:var(--${qs.color})">
                    <div style="font-weight:700;font-size:0.83rem">${escHtml(q.plate)}</div>
                    <div style="font-size:0.68rem;color:var(--text-muted)">${escHtml(q.model)} · ${escHtml(q.customer)}</div>
                    <div style="font-size:0.7rem;margin-top:3px">${sv?.icon ?? ''} ${sv?.label ?? '-'} ${q.isFree ? '<span class="badge badge-success" style="font-size:0.55rem">ฟรี</span>' : `<strong>${washPrice(q, prices) == null ? 'ยังไม่มีราคา' : formatCurrency(washPrice(q, prices))}</strong>`}</div>
                    ${q.staff ? `<div style="font-size:0.65rem;color:var(--text-muted)">👷 ${escHtml(q.staff)}${q.startTime ? ' · เริ่ม ' + timeAgo(q.startTime) : ''}</div>` : ''}
                    <div style="display:flex;gap:4px;margin-top:6px">
                      ${st === 'waiting' ? `<button class="btn btn-xs btn-warning start-btn" data-id="${q.id}" style="flex:1">🧽 เริ่ม</button>` : ''}
                      ${st === 'washing' ? `<button class="btn btn-xs btn-success finish-btn" data-id="${q.id}" style="flex:1">✅ เสร็จ</button>` : ''}
                      ${st === 'done' ? `<button class="btn btn-xs btn-secondary deliver-btn" data-id="${escHtml(q.id)}" style="flex:1">🏁 ส่งมอบรถแล้ว</button>` : editBtn(q.id)}
                    </div>
                  </div>`
                }).join('') || '<div style="font-size:0.72rem;color:var(--text-muted);padding:10px;text-align:center">— ว่าง —</div>'}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    bindEdit(container, WASH_FORM, queue, loadData)
    container.querySelectorAll('.start-btn').forEach(b => b.addEventListener('click', async () => {
      const q = queue.find(x => x.id === b.dataset.id)
      if (!q) return
      const staff = myName()
      try {
        await updateDocData('wash_queue', q.id, { status: 'washing', startTime: new Date().toISOString(), staff })
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.finish-btn').forEach(b => b.addEventListener('click', async () => {
      const q = queue.find(x => x.id === b.dataset.id)
      if (!q) return
      try {
        await closeSideJob({ createDoc, updateDocData }, 'wash', q, { status: 'done', doneAt: new Date().toISOString() }, { amount: q.isFree ? 0 : washPrice(q, prices), desc: WASH_SERVICES[q.service]?.label, companyId: myEffectiveCompanyId() })
        showToast('✅ ' + q.plate + ' เสร็จแล้ว', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.deliver-btn').forEach(b => b.addEventListener('click', async () => {
      const q = queue.find(x => x.id === b.dataset.id)
      if (!q) return
      try {
        await updateDocData('wash_queue', q.id, { status: 'delivered' })
        showToast('🏁 บันทึกส่งมอบรถ ' + q.plate + ' ให้ ' + q.customer + ' แล้ว', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
    document.getElementById('wash-cfg')?.addEventListener('click', () => askWashPrices(WASH_SERVICES, prices, p => { prices = p; renderPage() }))
    document.getElementById('add-queue-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ เพิ่มคิวล้างรถ',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">ทะเบียน *</label><input class="input" id="wq-plate" placeholder="1กข-1234"></div>
          <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="wq-model"></div>
          <div class="input-group"><label class="input-label">ชื่อลูกค้า</label><input class="input" id="wq-customer"></div>
          <div class="input-group"><label class="input-label">บริการ</label>
            <select class="input" id="wq-service">${Object.entries(WASH_SERVICES).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}${prices[k] ? ` — ${formatCurrency(prices[k])}` : ''}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">ราคาคันนี้ (บาท)</label><input class="input" id="wq-price" type="number" min="0" inputmode="decimal" value="${prices[Object.keys(WASH_SERVICES)[0]] || ''}"></div>
          <label style="display:flex;align-items:center;gap:6px;font-size:0.8rem;cursor:pointer">
            <input type="checkbox" id="wq-free" style="accent-color:var(--primary)"> ฟรี (ลูกค้าหลังบริการซ่อม)
          </label>
        </div>`,
        async onConfirm() {
          const plate = document.getElementById('wq-plate')?.value?.trim()
          if (!plate) { showToast('❗ กรุณากรอกทะเบียน', 'error'); return false }
          const isFree = document.getElementById('wq-free')?.checked || false
          const price = isFree ? 0 : Number(document.getElementById('wq-price')?.value) || null
          if (!isFree && !price) { showToast('❗ ใส่ราคา หรือติ๊กฟรี', 'error'); return false }
          try {
            await createDoc('wash_queue', { plate, model:document.getElementById('wq-model')?.value||'—', service:document.getElementById('wq-service')?.value||'basic', status:'waiting', startTime:null, customer:document.getElementById('wq-customer')?.value||'—', staff:null, isFree, price })
            showToast('✅ เพิ่มคิวแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
      document.getElementById('wq-service')?.addEventListener('change', e => { document.getElementById('wq-price').value = prices[e.target.value] || '' })
    })
  }

  await loadData()
}

