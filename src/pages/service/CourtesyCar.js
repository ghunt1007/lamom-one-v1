/**
 * รับ-ส่งรถลูกค้า
 * Route: /service/pickup
 * (v1.0.3284) นัดวันเวลาได้จริง ขั้นตอนตามประเภทงาน และไม่ขึ้นกติกา "ฟรีในรัศมี 10 กม." ที่ร้านไม่ได้ตั้ง
 */
import { formatDateTime, ymdBangkok, todayBangkok, formatCurrency } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { PD_STATUS, PD_TYPE, nextStep, sortJobs } from '../../utils/pickupFlow.js'

const real = v => v && v !== '—' ? v : ''
const field = (label, input, full) => `<div class="input-group" style="margin:0${full ? ';grid-column:1/-1' : ''}"><label class="input-label">${label}</label>${input}</div>`
// ช่อง datetime-local เป็นเวลาไทยเสมอ
const toLocal = iso => iso ? new Date(Date.parse(iso) + 7 * 36e5).toISOString().slice(0, 16) : ''
const fromLocal = v => new Date(v + ':00+07:00').toISOString()

export default async function PickupPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let jobs = [], people = [], showDone = false

  async function load() {
    const f = companyScopeFilters()
    const [j, s] = await Promise.all([listLive('courtesy_car_jobs', f, 'scheduledAt', 'desc', 1000).catch(() => []), listLive('staff', f, 'createdAt', 'desc', 500).catch(() => [])])
    jobs = j; people = s.filter(x => x.status !== 'inactive' && x.status !== 'resigned').map(x => `${x.firstName || ''} ${x.lastName || ''}`.trim() || x.name).filter(Boolean)
    if (container.__routerGen === myGen) render()
  }
  async function save(j, patch, ok) {
    try { await updateDocData('courtesy_car_jobs', j.id, patch) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    showToast(ok, 'success'); await load()
  }

  function render() {
    const open = jobs.filter(j => j.status !== 'completed'), day = j => ymdBangkok(j.scheduledAt), late = open.filter(j => day(j) < today)
    const list = sortJobs(showDone ? jobs : open, today, ymdBangkok), done = jobs.length - open.length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🚐 รับ-ส่งรถลูกค้า</div>
            <div class="page-subtitle">${open.length ? `ยังไม่จบ ${open.length} งาน${late.length ? ` · เลยวันนัด ${late.length} งาน` : ''}` : 'ไม่มีงานค้าง'}</div></div>
          <div class="page-actions"><button class="btn btn-primary" id="pd-add">+ นัดรับ-ส่ง</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:16px">
          ${kpi('นัดวันนี้', open.filter(j => day(j) === today).length + ' งาน', 'primary')}
          ${kpi('เลยวันนัด', late.length + ' งาน', late.length ? 'danger' : 'success')}
          ${kpi('ยังไม่มีคนขับ', open.filter(j => !real(j.driver)).length + ' งาน', open.some(j => !real(j.driver)) ? 'warning' : 'success')}
          ${kpi('จบแล้ว', done + ' งาน', 'secondary')}
        </div>
        ${done ? `<button class="btn btn-sm btn-secondary" id="pd-done" aria-pressed="${showDone}" style="margin-bottom:12px">${showDone ? 'ซ่อนงานที่จบแล้ว' : `ดูงานที่จบแล้ว ${done}`}</button>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(340px,100%),1fr));gap:10px">
          ${list.map(card).join('') || '<div class="empty-state" style="grid-column:1/-1;padding:32px"><div class="empty-icon">🚐</div><div class="empty-title">ยังไม่มีงานรับ-ส่งรถ</div><div class="empty-desc">กด "+ นัดรับ-ส่ง" ใส่วันเวลากับคนขับได้ในครั้งเดียว</div></div>'}
        </div>
      </div>`
    container.querySelector('#pd-add').addEventListener('click', () => ask())
    container.querySelector('#pd-done')?.addEventListener('click', () => { showDone = !showDone; render() })
    container.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', () => {
      const j = jobs.find(x => x.id === b.dataset.next), n = nextStep(j)
      if (!real(j.driver)) return ask(j, 'เลือกคนขับก่อนเริ่มงาน')
      save(j, { status: n, [n + 'At']: new Date().toISOString() }, `${PD_STATUS[n].icon} ${PD_STATUS[n].label}`)
    }))
    container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => ask(jobs.find(x => x.id === b.dataset.edit))))
  }

  function card(j) {
    const st = PD_STATUS[j.status] || PD_STATUS.scheduled, ty = PD_TYPE[j.type] || PD_TYPE.both, n = nextStep(j), late = n && ymdBangkok(j.scheduledAt) < today
    const line = t => `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px;overflow-wrap:anywhere">${t}</div>`, addr = real(j.address)
    return `<div class="card" style="padding:14px;--tone:var(--${late ? 'danger' : st.color})">
      <div style="display:flex;gap:10px;align-items:flex-start">
        <div style="flex:1;min-width:0"><div style="font-weight:700;overflow-wrap:anywhere">${escHtml(j.customer || 'ไม่ระบุชื่อ')}${real(j.plate) ? ` · ${escHtml(j.plate)}` : ''}</div>
          ${line(`${ty.icon} ${ty.label}`)}</div>
        <span class="badge badge-${st.color}" style="flex:none">${st.icon} ${st.label}</span>
      </div>
      <div style="font-size:0.84rem;font-weight:600;margin-top:8px${late ? ';color:var(--danger)' : ''}">📅 ${formatDateTime(j.scheduledAt)}${late ? ' เลยวันนัด' : ''}</div>
      ${real(j.phone) ? `<div style="margin-top:6px">${callLink(j.phone, j.customer)}</div>` : ''}
      ${addr ? line(`📍 <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}" target="_blank" rel="noopener">${escHtml(addr)}</a>${Number(j.distance) ? ` · ${j.distance} กม.` : ''}`) : ''}
      ${real(j.service) ? line(`🔧 ${escHtml(j.service)}`) : ''}
      ${line(real(j.driver) ? `👷 ${escHtml(j.driver)}` : '👷 ยังไม่มีคนขับ')}
      ${Number(j.fee) ? line(`ค่าบริการ ${formatCurrency(j.fee)}`) : ''}
      <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
        ${n ? `<button class="btn btn-sm btn-primary" data-next="${escHtml(j.id)}">${PD_STATUS[n].icon} ${PD_STATUS[n].label}</button>` : ''}
        <button class="btn btn-sm btn-ghost" data-edit="${escHtml(j.id)}">✏️ แก้ไข</button>
      </div>
    </div>`
  }

  function ask(j, note = '') {
    const drivers = real(j?.driver) && !people.includes(j.driver) ? [j.driver, ...people] : people
    openModal({
      title: j ? '✏️ แก้ไขงานรับ-ส่ง' : '+ นัดรับ-ส่งรถ', size: 'md',
      body: `${note ? `<div style="color:var(--warning);font-size:0.84rem;margin-bottom:10px">❗ ${note}</div>` : ''}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px">
        ${field('ลูกค้า *', `<input class="input" id="pd-cust" value="${escHtml(j?.customer || '')}">`)}
        ${field('เบอร์โทร', `<input class="input" type="tel" id="pd-phone" value="${escHtml(real(j?.phone))}">`)}
        ${field('ทะเบียน', `<input class="input" id="pd-plate" value="${escHtml(real(j?.plate))}">`)}
        ${field('ประเภทงาน', `<select class="input" id="pd-type">${Object.entries(PD_TYPE).map(([k, v]) => `<option value="${k}" ${k === (j?.type || 'pickup') ? 'selected' : ''}>${v.icon} ${v.label}</option>`).join('')}</select>`)}
        ${field('นัดวันเวลา *', `<input class="input" type="datetime-local" id="pd-at" value="${toLocal(j?.scheduledAt)}">`)}
        ${field('คนขับ', `<select class="input" id="pd-driver"><option value="">ยังไม่กำหนด</option>${drivers.map(d => `<option ${d === j?.driver ? 'selected' : ''}>${escHtml(d)}</option>`).join('')}</select>`)}
        ${field('ที่อยู่รับ/ส่ง', `<input class="input" id="pd-address" value="${escHtml(real(j?.address))}">`, true)}
        ${field('ระยะทาง (กม.)', `<input class="input" type="number" min="0" step="any" inputmode="decimal" id="pd-km" value="${Number(j?.distance) || ''}">`)}
        ${field('ค่าบริการ (บาท ถ้ามี)', `<input class="input" type="number" min="0" step="any" inputmode="decimal" id="pd-fee" value="${Number(j?.fee) || ''}">`)}
        ${field('งานที่ทำ', `<input class="input" id="pd-service" value="${escHtml(real(j?.service))}" placeholder="เช่น เช็คระยะ">`, true)}
      </div>`,
      async onConfirm() {
        const v = id => document.getElementById(id).value.trim()
        const d = { customer: v('pd-cust'), phone: v('pd-phone'), plate: v('pd-plate'), type: v('pd-type'), driver: v('pd-driver') || null, address: v('pd-address'), distance: Math.max(0, Number(v('pd-km')) || 0), fee: Math.max(0, Number(v('pd-fee')) || 0), service: v('pd-service') }
        const miss = !d.customer ? 'ใส่ชื่อลูกค้า' : !v('pd-at') ? 'เลือกวันเวลานัด' : ''
        if (miss) { showToast('❗ ' + miss, 'error'); return false }
        d.scheduledAt = fromLocal(v('pd-at').slice(0, 16))
        if (j) return save(j, d, '✅ แก้ไขแล้ว')
        try { await createDoc('courtesy_car_jobs', { ...d, status: 'scheduled', companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast('✅ นัดรับ-ส่งแล้ว', 'success'); await load()
      },
    })
  }

  await load()
}
