/**
 * กันรถให้ลูกค้า — เลือกรถจริงในสต็อก กันไว้ให้ลูกค้าถึงวันที่ตกลง ทุกคนเห็นพร้อมกัน
 * Route: /dms/reserve-lock
 */
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { showToast, on, getState } from '../../core/store.js'
import { watchDocs, listLive, readDoc, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'
import { callLink } from '../../utils/callLink.js'
import { confirmDialog } from '../../utils/modal.js'
import { openRecord } from '../../utils/recordForm.js'
import { getSalesStaff } from '../../data/masterData.js'
import { HOLD, holdRows, holdPatch, releasePatch } from '../../utils/carHold.js'

export default async function ReserveLockPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let vehicles = null, bookings = [], old = [], state = 'all', model = 'all', off = () => {}
  const loadOld = () => listLive('reservations', [], 'lockedAt', 'desc', 500).then(r => { old = r }).catch(() => {})
  function watch() {
    off()
    off = watchDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 5000, r => { if (container.__routerGen !== myGen) return off(); vehicles = r; render() })
    Promise.all([listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 5000).then(r => { bookings = r }).catch(() => {}), loadOld()]).then(() => { if (vehicles && container.__routerGen === myGen) render() })
  }

  // เซลส์อีกคนอาจกันคันเดียวกันพอดี จึงอ่านคันนี้ใหม่ก่อนบันทึก
  const FORM = {
    icon: '🔐', editText: 'กันรถให้ลูกค้า', col: 'vehicles', step: true, nameOf: v => carOf(v),
    detail: v => `<div style="margin-bottom:12px;font-size:0.88rem"><b>${escHtml(carOf(v))}</b> ${escHtml([v.variant, v.color].filter(Boolean).join(' · '))}<div style="font-size:0.78rem;color:var(--text-muted)">${escHtml(v.vin || 'ยังไม่มีเลขตัวถัง')}</div></div>`,
    fields: [{ key: 'customer', label: 'กันให้ใคร', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'agent', label: 'เซลส์', suggest: getSalesStaff() }, { key: 'until', label: 'กันถึงวันที่', type: 'date', required: true }, { key: 'note', label: 'หมายเหตุ', wide: true }],
    formValue: v => v.hold || { agent: getState('user')?.displayName || '' }, check: r => r.until < today ? 'วันที่กันถึงผ่านไปแล้ว' : r.until > addDaysBangkok(60) ? 'กันนานเกิน 60 วัน ถ้าลูกค้าตกลงแล้วให้ทำใบจองแทน' : '',
    more: { html: () => '', read: async (el, v) => { const now = await readDoc('vehicles', v.id); if (!v.hold && (now?.hold?.customer || ['reserved', 'sold'].includes(now?.status))) { showToast('มีคนกันหรือขายคันนี้ไปก่อนแล้ว', 'error'); throw new Error('taken') } return {} } },
    toSave: (row, v) => holdPatch(v, { ...row, at: new Date().toISOString() }),
  }
  async function release(x) {
    if (!await confirmDialog({ title: 'ปล่อยรถ', message: `${escHtml(carOf(x.v))} ที่กันให้ ${escHtml(x.hold.customer)} จะกลับมาขายได้`, confirmText: 'ปล่อยรถ' })) return
    try { await updateDocData('vehicles', x.v.id, releasePatch(x.v, !!x.booking)); showToast('ปล่อยรถแล้ว', 'success') } catch { showToast('บันทึกไม่สำเร็จ', 'error') }
  }

  function render() {
    const { cars, old: legacy } = holdRows({ vehicles, bookings, old, today }), n = k => cars.filter(c => c.state === k).length
    const models = [...new Set(cars.map(c => carOf(c.v)))].sort(), list = cars.filter(c => (state === 'all' || c.state === state) && (model === 'all' || carOf(c.v) === model))
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🔐 กันรถให้ลูกค้า</div><div class="page-subtitle">เลือกรถในสต็อกแล้วกันถึงวันที่ตกลง หน้าสต็อกจะขึ้นว่าจองแล้วทันที</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="hd-stock">🚙 เปิดสต็อก</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('✅ ว่าง กันได้', n('free') + ' คัน', 'success')}${kpi('🔐 กันไว้', n('held') + ' คัน', 'warning')}
          ${kpi('⏰ หมดเวลากัน', n('expired') + ' คัน', n('expired') ? 'danger' : 'success')}${kpi('📝 จองแล้ว', n('booked') + ' คัน', 'primary')}
        </div>
        ${legacy.length ? `<div class="card" style="padding:13px 15px;margin-bottom:14px;--tone:var(--warning)"><b style="font-size:0.88rem">ล็อกที่พิมพ์ไว้ในหน้าเดิม ${legacy.length} คัน</b><div style="font-size:0.78rem;color:var(--text-muted);margin:3px 0 6px">ถ้ายังกันอยู่ ให้กันใหม่ที่รถในสต็อกด้านล่าง แล้วกดปิดรายการเดิม</div>${legacy.map(o => `<div style="display:flex;gap:10px;justify-content:space-between;align-items:center;padding:7px 0;border-top:1px solid var(--border);font-size:0.82rem"><span style="min-width:0;overflow-wrap:anywhere">${escHtml([o.model, o.color, o.vin && String(o.vin).slice(-8)].filter(Boolean).join(' · '))} ให้ <b>${escHtml(o.customer || '-')}</b>${o.expiry ? ` ถึง ${formatDate(o.expiry)}` : ''}${o.deposit > 0 ? ` · มัดจำ ฿${Number(o.deposit).toLocaleString('en-US')}` : ''}</span><button class="btn btn-xs btn-secondary hd-old" data-id="${escHtml(o.id)}">ปิดรายการ</button></div>`).join('')}</div>` : ''}
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;align-items:center"><div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto">${['all', ...Object.keys(HOLD)].map(k => `<button class="btn btn-sm ${state === k ? 'btn-primary' : 'btn-secondary'} hd-st" data-s="${k}" style="flex:none">${k === 'all' ? `ทั้งหมด ${cars.length}` : `${HOLD[k][0]} ${n(k)}`}</button>`).join('')}</div>
          ${models.length > 1 ? `<select class="input" id="hd-model" aria-label="รุ่นรถ" style="width:auto;max-width:100%"><option value="all">ทุกรุ่น</option>${models.map(m => `<option ${m === model ? 'selected' : ''}>${escHtml(m)}</option>`).join('')}</select>` : ''}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:11px">${list.slice(0, 200).map(x => { const { v, hold: h, booking: b } = x, [label, tone] = HOLD[x.state]; return `<div class="card" style="padding:13px 15px;display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(carOf(v))}</b><span class="badge badge-${tone}" style="flex:none">${label}</span></div>
          <div style="font-size:0.8rem;color:var(--text-muted);overflow-wrap:anywhere">${escHtml([v.variant, v.color, v.vin && `ตัวถัง ${String(v.vin).slice(-8)}`, v.status === 'transit' && 'กำลังขนส่ง'].filter(Boolean).join(' · '))}</div>
          ${b ? `<div style="font-size:0.84rem">📝 ${escHtml(b.custName || 'ลูกค้า')} · ${escHtml(b.status || '')}</div>` : h ? `<div style="font-size:0.84rem">🔐 <b>${escHtml(h.customer)}</b>${h.phone ? ` ${callLink(h.phone, h.customer, { icon: '' })}` : ''}<div style="font-size:0.78rem;color:var(--${x.state === 'expired' ? 'danger' : 'text-muted'})">ถึง ${formatDate(h.until)}${h.agent ? ` · ${escHtml(h.agent)}` : ''}${h.note ? ` · ${escHtml(h.note)}` : ''}</div></div>` : x.state === 'booked' ? '<div style="font-size:0.8rem;color:var(--text-muted)">หน้าสต็อกตั้งว่าจองแล้ว ยังไม่พบใบจองที่ใช้เลขตัวถังนี้</div>' : ''}
          <div style="display:flex;gap:7px;margin-top:auto;padding-top:4px">${x.state === 'free' ? `<button class="btn btn-sm btn-primary hd-on" data-id="${escHtml(v.id)}">🔐 กันคันนี้</button>` : ''}${h ? `${b ? '' : `<button class="btn btn-sm btn-secondary hd-on" data-id="${escHtml(v.id)}">📅 เลื่อน/แก้</button>`}<button class="btn btn-sm btn-secondary hd-off" data-id="${escHtml(v.id)}">${b ? 'ล้างที่กันไว้' : '🔓 ปล่อยรถ'}</button>` : ''}</div></div>` }).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🚙</div><div class="empty-title">ไม่มีรถในกลุ่มนี้</div></div>'}</div>
      </div>`
    const of = b => cars.find(c => c.v.id === b.dataset.id)
    container.querySelector('#hd-stock').addEventListener('click', () => navigate('/dms/stock'))
    container.querySelector('#hd-model')?.addEventListener('change', e => { model = e.target.value; render() })
    container.querySelectorAll('.hd-st').forEach(b => b.addEventListener('click', () => { state = b.dataset.s; render() }))
    container.querySelectorAll('.hd-on').forEach(b => b.addEventListener('click', () => openRecord(FORM, of(b).v)))
    container.querySelectorAll('.hd-off').forEach(b => b.addEventListener('click', () => release(of(b))))
    container.querySelectorAll('.hd-old').forEach(b => b.addEventListener('click', async () => { try { await updateDocData('reservations', b.dataset.id, { status: 'available', customer: '', expiry: '' }); await loadOld(); render() } catch { showToast('บันทึกไม่สำเร็จ', 'error') } }))
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  watch()
  const offFilter = on('activeCompanyFilter', watch)
  return function cleanupReserveLock() { off(); offFilter() }
}
