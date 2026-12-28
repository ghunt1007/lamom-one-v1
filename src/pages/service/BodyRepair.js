/**
 * งานตัวถังและสี — ประเมิน อนุมัติ ซ่อม ส่งมอบ
 * Route: /service/bp
 * (v1.0.3287) เดิมอนุมัติแล้วไม่มีปุ่มไปต่อ งานค้างที่ "อนุมัติแล้ว" ตลอด และค่าซ่อมไม่เข้ารายได้ศูนย์
 */
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData } from '../../core/db.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { formatCurrency, formatDate, todayBangkok, ymdBangkok } from '../../utils/format.js'
import { toMoney } from '../../utils/money.js'
import { kpi } from '../../utils/kpiCard.js'
import { closeSideJob } from '../../utils/sideJobs.js'

const ST = {
  estimate: { label: 'รอประเมิน', color: 'warning', next: 'approved', act: '✅ อนุมัติซ่อม' },
  approved: { label: 'อนุมัติแล้ว', color: 'primary', next: 'in_progress', act: '🔧 เริ่มซ่อม' },
  in_progress: { label: 'กำลังซ่อม', color: 'primary', next: 'ready', act: '✨ ซ่อมเสร็จ' },
  ready: { label: 'ซ่อมเสร็จ รอส่งมอบ', color: 'success', next: 'completed', act: '🚗 ส่งมอบ' },
  completed: { label: 'ส่งมอบแล้ว', color: 'secondary' },
  cancelled: { label: 'ยกเลิก', color: 'secondary' },
}
const OPEN = ['estimate', 'approved', 'in_progress', 'ready']
const known = v => (v && v !== '-' && v !== '—' ? v : '')
const field = (label, input) => `<div class="input-group" style="margin:0"><label class="input-label">${label}</label>${input}</div>`
const daysIn = j => { const d = ymdBangkok(j.createdAt); return d ? Math.max(0, Math.round((Date.parse(todayBangkok()) - Date.parse(d)) / 864e5)) : null }

export default async function BodyRepairPage(container) {
  const myGen = container.__routerGen
  let jobs = [], techs = [], filter = 'open', busy = false

  async function load() {
    const [j, staff] = await Promise.all([listLive('body_repair_jobs', [], 'createdAt', 'desc', 500).catch(() => []), listLive('staff', [], 'firstName', 'asc', 500).catch(() => [])])
    jobs = j
    techs = [...new Set([...staff.filter(s => /บริการ|ช่าง|service/i.test(`${s.dept || ''} ${s.position || ''}`) && s.status !== 'inactive').map(s => [s.firstName, s.lastName].filter(Boolean).join(' ')), ...j.map(x => known(x.tech))].filter(Boolean))]
    if (container.__routerGen === myGen) render()
  }

  function render() {
    const open = jobs.filter(j => OPEN.includes(j.status)), list = filter === 'open' ? open : jobs.filter(j => j.status === filter)
    const chips = [['open', `ค้างอยู่ ${open.length}`], ...Object.entries(ST).map(([k, v]) => [k, v.label])]
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🚗 งานตัวถังและสี</div><div class="page-subtitle">${open.length ? `ค้างอยู่ ${open.length} คัน` : 'ไม่มีงานค้าง'}</div></div>
          <div class="page-actions"><button class="btn btn-primary" id="new-bp-btn">+ รับงานใหม่</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:14px">
          ${kpi('รออนุมัติ', jobs.filter(j => j.status === 'estimate').length, 'warning')}
          ${kpi('กำลังซ่อม', jobs.filter(j => ['approved', 'in_progress'].includes(j.status)).length, 'primary')}
          ${kpi('รอส่งมอบ', jobs.filter(j => j.status === 'ready').length, 'success')}
          ${kpi('มูลค่างานค้าง', formatCurrency(open.reduce((a, j) => a + (Number(j.estimate) || 0), 0)), 'primary')}
        </div>
        <div class="chip-scroll" style="display:flex;gap:6px;margin-bottom:14px;overflow-x:auto">${chips.map(([k, l]) => `<button class="btn btn-sm ${filter === k ? 'btn-primary' : 'btn-secondary'} filter-btn" data-f="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:10px">
          ${list.map(j => {
            const st = ST[j.status] || { label: j.status || '-', color: 'secondary' }, d = daysIn(j)
            return `<div class="card" style="padding:14px">
              <div style="display:flex;gap:10px;align-items:flex-start"><div style="flex:1;min-width:0"><b style="overflow-wrap:anywhere">${escHtml([j.plate, known(j.model) === 'EV' ? '' : known(j.model)].filter(Boolean).join(' · '))}</b>
                <div style="font-size:0.8rem;color:var(--text-muted);overflow-wrap:anywhere">${escHtml([j.customer, known(j.insurer), known(j.claim)].filter(Boolean).join(' · '))}</div></div>
                <span class="badge badge-${st.color}" style="flex:none">${st.label}</span></div>
              <div style="font-size:0.85rem;margin:8px 0;overflow-wrap:anywhere">${escHtml(j.damage)}</div>
              <div style="font-size:0.8rem;color:var(--text-muted)">${[`<b style="color:var(--text)">${Number(j.finalAmount || j.estimate) > 0 ? formatCurrency(j.finalAmount || j.estimate) : 'ยังไม่ประเมินราคา'}</b>`, known(j.tech) && escHtml(j.tech), OPEN.includes(j.status) && d !== null && `อยู่ที่ร้าน ${d} วัน`, j.deliveredAt && `ส่งมอบ ${formatDate(j.deliveredAt)}`].filter(Boolean).join(' · ')}</div>
              ${OPEN.includes(j.status) ? `<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><button class="btn btn-sm btn-primary" data-next="${escHtml(j.id)}">${st.act}</button><button class="btn btn-sm btn-secondary" data-edit="${escHtml(j.id)}">แก้ไข</button><button class="btn btn-sm btn-ghost" data-cancel="${escHtml(j.id)}" style="color:var(--danger)">ยกเลิก</button></div>` : ''}
            </div>`
          }).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🚗</div><div class="empty-title">ไม่มีงานในกลุ่มนี้</div></div>'}
        </div>
      </div>`
    const find = id => jobs.find(j => j.id === id)
    container.querySelectorAll('.filter-btn').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; render() }))
    container.querySelector('#new-bp-btn').addEventListener('click', () => form())
    container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => form(find(b.dataset.edit))))
    container.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', () => next(find(b.dataset.next))))
    container.querySelectorAll('[data-cancel]').forEach(b => b.addEventListener('click', async () => {
      const j = find(b.dataset.cancel)
      if (await confirmDialog({ title: 'ยกเลิกงาน', message: `ยกเลิกงานของ ${escHtml(j.plate)}?`, confirmText: 'ยกเลิกงาน', cancelText: 'ไม่ยกเลิก', danger: true })) save(j, { status: 'cancelled' }, 'ยกเลิกงานแล้ว')
    }))
  }

  async function save(j, patch, msg) {
    if (busy) return
    busy = true
    try { await updateDocData('body_repair_jobs', j.id, patch); showToast(msg, 'success'); await load() } catch { showToast('บันทึกไม่สำเร็จ', 'error') } finally { busy = false }
  }
  function next(j) {
    const st = ST[j.status], now = new Date().toISOString()
    if (j.status === 'estimate' && !(Number(j.estimate) > 0)) { showToast('❗ ใส่ราคาประเมินก่อนอนุมัติ', 'error'); return form(j) }
    if (j.status !== 'ready') return save(j, { status: st.next, [st.next + 'At']: now }, `✅ ${j.plate} ${ST[st.next].label}`)
    openModal({
      title: '🚗 ส่งมอบรถ', size: 'sm', confirmText: '🚗 ส่งมอบ',
      body: `<div style="display:grid;gap:12px"><div><b>${escHtml(j.plate)}</b> ${escHtml(j.customer || '')}</div>${field('ค่าซ่อมจริง (บาท)', `<input class="input" id="bp-final" type="number" inputmode="decimal" min="0" value="${Number(j.estimate) || ''}">`)}<div style="font-size:0.82rem;color:var(--text-muted)">ยอดนี้จะขึ้นที่จุดรับเงินและรวมในรายได้ศูนย์บริการ ใส่ 0 ถ้าไม่เก็บเงิน</div></div>`,
      async onConfirm() {
        const amount = toMoney(document.getElementById('bp-final').value)
        try { await closeSideJob({ createDoc, updateDocData }, 'body', j, { status: 'completed', finalAmount: amount, deliveredAt: now }, { amount, desc: j.damage, companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast(`🚗 ส่งมอบ ${j.plate} แล้ว`, 'success'); await load()
      },
    })
  }

  function form(j = null) {
    const v = k => escHtml(known(j?.[k]) === 'EV' ? '' : known(j?.[k]))
    openModal({
      title: j ? '✏️ แก้ไขงาน' : '🚗 รับงานใหม่', size: 'md', confirmText: j ? '💾 บันทึก' : '✅ รับงาน',
      body: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr));gap:12px">
        ${field('ทะเบียนรถ *', `<input id="bp-plate" class="input" value="${v('plate')}">`)}
        ${field('ชื่อลูกค้า *', `<input id="bp-customer" class="input" value="${v('customer')}">`)}
        ${field('เบอร์โทร', `<input id="bp-phone" class="input" type="tel" value="${v('phone')}">`)}
        ${field('รุ่นรถ', `<input id="bp-model" class="input" value="${v('model')}">`)}
        <div style="grid-column:1/-1">${field('ความเสียหาย *', `<textarea id="bp-damage" class="input" rows="2">${v('damage')}</textarea>`)}</div>
        ${field('ราคาประเมิน (บาท)', `<input id="bp-estimate" type="number" inputmode="decimal" min="0" class="input" value="${Number(j?.estimate) || ''}">`)}
        ${field('ช่าง', `<input id="bp-tech" class="input" list="bp-techs" autocomplete="off" value="${v('tech')}"><datalist id="bp-techs">${techs.map(t => `<option value="${escHtml(t)}"></option>`).join('')}</datalist>`)}
        ${field('บริษัทประกัน', `<input id="bp-insurer" class="input" value="${v('insurer')}">`)}
        ${field('เลขที่เคลม', `<input id="bp-claim" class="input" value="${v('claim')}">`)}</div>`,
      async onConfirm() {
        const g = id => document.getElementById('bp-' + id)?.value.trim() || ''
        const row = { plate: g('plate'), customer: g('customer'), phone: g('phone'), model: g('model'), damage: g('damage'), estimate: toMoney(g('estimate')), tech: g('tech'), insurer: g('insurer'), claim: g('claim') }
        const bad = !row.plate ? 'ใส่ทะเบียนรถ' : !row.customer ? 'ใส่ชื่อลูกค้า' : !row.damage ? 'ใส่ความเสียหาย' : ''
        if (bad) { showToast('❗ ' + bad, 'error'); return false }
        try { j ? await updateDocData('body_repair_jobs', j.id, row) : await createDoc('body_repair_jobs', { ...row, status: 'estimate', companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast(j ? 'บันทึกแล้ว' : '✅ รับงานแล้ว', 'success'); await load()
      },
    })
  }

  await load()
}
