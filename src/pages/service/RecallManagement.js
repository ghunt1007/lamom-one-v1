/**
 * เรียกคืนรถ (Recall) — ประกาศ รถที่เข้าข่าย แจ้งเจ้าของ นัด และบันทึกผล ในหน้าเดียว
 * Route: /service/recall
 */
import { formatDate, todayBangkok } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'
import { callLink } from '../../utils/callLink.js'
import { openRecord, setTo } from '../../utils/recordForm.js'
import { exportToExcel } from '../../utils/importExport.js'
import { sendToCustomer, lineUidFor } from '../../utils/customerSend.js'
import { loadContactPrefs } from '../../utils/marketingOptOut.js'
import { stripTitle } from '../../../workers/greetName.js'
import { RECALL_CAR, RECALL_SEV, recallView, carStatus, carFromBooking, missedVisit } from '../../utils/recallBook.js'

const CARS = 'recall_campaign_vehicles'

export default async function RecallPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let camps = [], cars = [], bookings = [], view = [], openId = null, failed = false

  async function load() {
    const f = companyScopeFilters()
    try {
      [camps, cars, bookings] = await Promise.all([listLive('recall_campaigns', f, 'issueDate', 'desc', 200), listLive(CARS, f, 'plate', 'asc', 2000), listLive('bookings', f, 'createdAt', 'desc', 5000).catch(() => [])])
      failed = false
    } catch { failed = true }
    if (container.__routerGen !== myGen) return
    view = recallView(camps, cars, bookings, today)
    if (openId === null) openId = view.find(x => x.open)?.r.id || ''
    render()
  }

  const CAMP = {
    icon: '🔔', addText: 'เพิ่มประกาศเรียกคืน', editText: 'แก้ประกาศ', col: 'recall_campaigns', scoped: true, nameOf: r => r.title,
    fields: [{ key: 'title', label: 'เรื่องที่ต้องแก้', required: true, wide: true }, { key: 'recallNo', label: 'เลขที่ประกาศ' }, { key: 'brand', label: 'ยี่ห้อ', required: true }, { key: 'model', label: 'รุ่น', required: true },
      { key: 'severity', label: 'ความเร่งด่วน', type: 'select', required: true, options: Object.fromEntries(Object.entries(RECALL_SEV).map(([k, v]) => [k, v[0]])) }, { key: 'issueDate', label: 'วันที่ประกาศ', type: 'date', required: true }, { key: 'deadline', label: 'ต้องเสร็จภายใน', type: 'date' },
      { key: 'fixDescription', label: 'สิ่งที่ต้องทำให้ลูกค้า', type: 'textarea' }],
    defaults: () => ({ severity: 'high', issueDate: today }), check: r => r.deadline && r.deadline < r.issueDate ? 'วันที่ต้องเสร็จอยู่ก่อนวันประกาศ' : '',
    toSave: (row, r) => ({ ...row, ...(r ? {} : { status: 'open' }) }),
    actions: (r, reload) => [['closed', 'completed'].includes(r.status) ? setTo('recall_campaigns', r, '↩️ เปิดใหม่', { status: 'open' }, reload) : setTo('recall_campaigns', r, '🔒 ปิดประกาศนี้', { status: 'closed' }, reload)],
    afterDelete: r => Promise.all(cars.filter(v => v.recallId === r.id).map(v => softDelete(CARS, v.id))),
  }
  const carForm = r => ({
    icon: '🚗', addText: 'เพิ่มรถเข้าประกาศ', editText: 'รถในประกาศ', col: CARS, scoped: true, extra: { recallId: r.id, vStatus: 'pending_contact' }, nameOf: v => v.owner || v.plate,
    fields: [{ key: 'owner', label: 'เจ้าของรถ', required: true }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' }, { key: 'plate', label: 'ทะเบียน' }, { key: 'vin', label: 'เลขตัวถัง' }],
    check: v => v.plate || v.vin ? '' : 'ใส่ทะเบียนหรือเลขตัวถังอย่างใดอย่างหนึ่ง',
    actions: (v, reload) => [...(carStatus(v) === 'pending_contact' ? [setTo(CARS, v, '📞 โทรแจ้งแล้ว', { vStatus: 'contacted' }, reload)] : []),
      { label: v.appointDate ? '📅 เลื่อนนัด' : '📅 นัดเข้าศูนย์', run: () => openRecord(visitForm(r), v, { reload }) }, { label: '✅ แก้ไขเสร็จ', run: () => openRecord(FIXED, v, { reload }) },
      ...(!['fixed', 'declined'].includes(carStatus(v)) ? [setTo(CARS, v, '🚫 ลูกค้าไม่เข้า', { vStatus: 'declined' }, reload)] : [setTo(CARS, v, '↩️ กลับเป็นยังไม่แจ้ง', { vStatus: 'pending_contact' }, reload)])],
  })
  // นัดแล้วลงตารางนัดเข้าศูนย์ให้ด้วย ช่างจึงเห็นในหน้าเดียวกับงานอื่น
  const visitForm = r => ({
    icon: '📅', editText: 'นัดเข้าศูนย์', col: CARS, step: true, nameOf: v => v.owner,
    fields: [{ key: 'appointDate', label: 'วันที่นัด', type: 'date', required: true }, { key: 'appointTime', label: 'เวลา', type: 'time', required: true }],
    check: row => row.appointDate < today ? 'วันที่นัดผ่านไปแล้ว' : '', toSave: row => ({ ...row, vStatus: 'scheduled' }),
    after: async (v, row) => {
      const appt = { date: row.appointDate, time: row.appointTime }
      if (v.apptId) return updateDocData('service_appointments', v.apptId, { ...appt, status: 'scheduled' })
      const apptId = await createDoc('service_appointments', { custName: v.owner || '', phone: v.phone || '', model: carOf(r), plate: v.plate || '', type: `เรียกคืน: ${r.title}`, ...appt, km: 0, note: r.recallNo ? `ประกาศ ${r.recallNo}` : '', tech: '', status: 'scheduled', companyId: myEffectiveCompanyId() })
      await updateDocData(CARS, v.id, { apptId })
    },
  })
  const FIXED = {
    icon: '✅', editText: 'บันทึกผลการแก้ไข', col: CARS, step: true, nameOf: v => v.owner,
    fields: [{ key: 'completedDate', label: 'วันที่แก้ไข', type: 'date', required: true }, { key: 'completedTech', label: 'ช่าง' }, { key: 'completedNote', label: 'หมายเหตุ', type: 'textarea' }],
    formValue: v => ({ completedDate: v.completedDate || today, completedTech: v.completedTech, completedNote: v.completedNote }), check: row => row.completedDate > today ? 'วันที่แก้ไขยังไม่ถึง' : '', toSave: row => ({ ...row, vStatus: 'fixed' }),
  }

  function carHtml(v) {
    const st = carStatus(v), [label, tone] = RECALL_CAR[st], miss = missedVisit(v, today)
    const next = { pending_contact: ['tell', '📢 แจ้งเจ้าของ'], contacted: ['visit', '📅 นัด'], scheduled: ['fixed', '✅ แก้ไขเสร็จ'] }[st]
    return `<div style="display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:space-between;padding:11px 0;border-bottom:1px solid var(--border)">
      <div style="min-width:0;flex:1 1 200px;font-size:0.86rem"><b>${escHtml(v.owner || 'ไม่ระบุชื่อ')}</b> <span class="badge badge-${tone}">${label}</span>
        <div style="font-size:0.78rem;color:var(--text-muted);overflow-wrap:anywhere">${[v.plate && v.plate !== '-' && escHtml(v.plate), v.vin && `ตัวถัง ${escHtml(String(v.vin).slice(-8))}`, v.phone && callLink(v.phone, v.owner, { icon: '' })].filter(Boolean).join(' · ')}</div>
        ${st === 'scheduled' ? `<div style="font-size:0.78rem;color:var(--${miss ? 'danger' : 'text-muted'})">📅 นัด ${formatDate(v.appointDate)} ${escHtml(v.appointTime || '')}${miss ? ' เลยวันนัดแล้ว ยังไม่บันทึกผล' : ''}</div>` : st === 'fixed' && v.completedDate ? `<div style="font-size:0.78rem;color:var(--text-muted)">แก้ไข ${formatDate(v.completedDate)}${v.completedTech ? ` โดย ${escHtml(v.completedTech)}` : ''}</div>` : ''}</div>
      <div style="display:flex;gap:6px">${next ? `<button class="btn btn-sm btn-primary" data-do="${next[0]}" data-id="${escHtml(v.id)}">${next[1]}</button>` : ''}<button class="btn btn-sm btn-secondary" data-do="edit" data-id="${escHtml(v.id)}" aria-label="แก้ไข">✏️</button></div></div>`
  }

  function campHtml(x) {
    const { r, n } = x, sev = RECALL_SEV[r.severity] || RECALL_SEV.medium, on = openId === r.id, pct = x.cars.length ? Math.round(n.fixed / x.cars.length * 100) : 0
    return `<div class="card" style="padding:16px 18px;--tone:var(--${x.open ? sev[1] : 'secondary'})">
      <button class="rc-head" data-id="${escHtml(r.id)}" aria-expanded="${on}" style="display:block;width:100%;text-align:left;background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer">
        <span style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start"><b style="font-size:0.98rem;min-width:0">${escHtml(r.title || r.recallNo || 'ประกาศเรียกคืน')}</b><span style="white-space:nowrap;font-size:0.78rem">${x.open ? sev[0] : '🔒 ปิดแล้ว'} ${on ? '▴' : '▾'}</span></span>
        <span style="display:block;font-size:0.8rem;color:var(--text-muted);margin-top:3px">${[escHtml(carOf(r)), r.recallNo && escHtml(r.recallNo), r.deadline && `ภายใน ${formatDate(r.deadline)}`].filter(Boolean).join(' · ')}${x.late ? ' <span style="color:var(--danger)">เลยกำหนด</span>' : ''}</span>
        <span style="display:block;height:7px;border-radius:99px;background:var(--surface-2);overflow:hidden;margin:11px 0 6px"><span style="display:block;height:100%;width:${pct}%;background:var(--success)"></span></span>
        <span style="display:block;font-size:0.8rem">${x.cars.length ? `แก้ไขแล้ว <b>${n.fixed}/${x.cars.length}</b> คัน${[n.pending_contact && ` · ยังไม่แจ้ง ${n.pending_contact}`, n.contacted && ` · รอนัด ${n.contacted}`, n.scheduled && ` · นัดแล้ว ${n.scheduled}`, n.declined && ` · ไม่เข้า ${n.declined}`].filter(Boolean).join('')}` : 'ยังไม่มีรถในรายชื่อ'}</span>
      </button>
      ${on ? `<div style="margin-top:12px;border-top:1px solid var(--border);padding-top:12px">
        ${r.fixDescription ? `<div style="font-size:0.84rem;margin-bottom:12px;white-space:pre-line">${escHtml(r.fixDescription)}</div>` : ''}
        ${x.matches.length ? `<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;background:var(--surface-2);border-radius:var(--radius-sm);padding:10px 12px;margin-bottom:10px;font-size:0.83rem"><span>🔎 ร้านขาย ${escHtml(carOf(r))} ไป ${x.matches.length} คันที่ยังไม่อยู่ในรายชื่อ</span><button class="btn btn-sm btn-primary" data-camp="match" data-id="${escHtml(r.id)}">ดูและเลือกรถ</button></div>` : ''}
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:4px">${n.pending_contact ? `<button class="btn btn-sm btn-primary" data-camp="tellall" data-id="${escHtml(r.id)}">📢 แจ้งที่ยังไม่แจ้ง ${n.pending_contact} คัน</button>` : ''}<button class="btn btn-sm btn-secondary" data-camp="add" data-id="${escHtml(r.id)}">+ เพิ่มรถเอง</button><button class="btn btn-sm btn-secondary" data-camp="edit" data-id="${escHtml(r.id)}">✏️ แก้ประกาศ</button></div>
        ${x.cars.map(carHtml).join('')}</div>` : ''}
    </div>`
  }

  function render() {
    const open = view.filter(x => x.open), sum = k => open.reduce((a, x) => a + x.n[k], 0), missed = cars.filter(v => missedVisit(v, today)).length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🔔 เรียกคืนรถ</div><div class="page-subtitle">หารถที่ร้านขายไป แจ้งเจ้าของ นัดเข้าศูนย์ และบันทึกผลได้ในหน้านี้</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="rc-export">📥 ส่งออก</button><button class="btn btn-primary" id="rc-new">+ เพิ่มประกาศ</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🔔 ประกาศที่เปิดอยู่', open.length, open.length ? 'warning' : 'success')}
          ${kpi('📢 ยังไม่ได้แจ้ง', sum('pending_contact') + ' คัน', sum('pending_contact') ? 'danger' : 'success')}
          ${kpi(missed ? '📅 เลยวันนัด' : '📅 นัดแล้ว', (missed || sum('scheduled')) + ' คัน', missed ? 'danger' : 'primary')}
          ${kpi('✅ แก้ไขแล้ว', sum('fixed') + ' คัน', 'success')}
        </div>
        ${failed ? '<div class="card" style="padding:14px;--tone:var(--danger)">⚠️ โหลดข้อมูลไม่สำเร็จ ลองเปิดหน้านี้ใหม่</div>' : view.length ? `<div style="display:grid;gap:12px">${view.map(campHtml).join('')}</div>` : '<div class="empty-state"><div class="empty-icon">🔔</div><div class="empty-title">ยังไม่มีประกาศเรียกคืน</div><div class="empty-desc">ได้ประกาศจากผู้ผลิตแล้วกด + เพิ่มประกาศ หรือโยนไฟล์ให้ AI อ่าน ระบบจะหารถที่ร้านขายไปให้</div></div>'}
      </div>`
    const campOf = id => view.find(x => x.r.id === id), $ = s => container.querySelector(s)
    $('#rc-new').addEventListener('click', () => openRecord(CAMP, null, { reload: async () => { openId = null; await load() } }))
    $('#rc-export').addEventListener('click', exportAll)
    container.querySelectorAll('.rc-head').forEach(b => b.addEventListener('click', () => { openId = openId === b.dataset.id ? '' : b.dataset.id; render() }))
    container.querySelectorAll('[data-camp]').forEach(b => b.addEventListener('click', () => {
      const x = campOf(b.dataset.id)
      ;({ match: () => pickMatches(x), tellall: () => tell(x, x.cars.filter(v => carStatus(v) === 'pending_contact')), add: () => openRecord(carForm(x.r), null, { reload: load }), edit: () => openRecord(CAMP, x.r, { reload: load }) })[b.dataset.camp]()
    }))
    container.querySelectorAll('[data-do]').forEach(b => b.addEventListener('click', () => {
      const v = cars.find(c => c.id === b.dataset.id), x = campOf(v.recallId)
      ;({ tell: () => tell(x, [v]), visit: () => openRecord(visitForm(x.r), v, { reload: load }), fixed: () => openRecord(FIXED, v, { reload: load }), edit: () => openRecord(carForm(x.r), v, { reload: load }) })[b.dataset.do]()
    }))
  }

  function pickMatches(x) {
    openModal({
      title: `🔎 ${escHtml(carOf(x.r))} ที่ร้านขายไป`, size: 'md', confirmText: '✅ เพิ่มเข้ารายชื่อ',
      body: `<div style="font-size:0.82rem;color:var(--warning);margin-bottom:10px">รุ่นตรงกันไม่ได้แปลว่าเข้าข่ายทุกคัน เทียบเลขตัวถังกับประกาศก่อนติ๊ก</div>
        <button class="btn btn-sm btn-secondary" id="rm-all" type="button" style="margin-bottom:6px">เลือกทั้งหมด</button>
        ${x.matches.map((b, i) => `<label style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--border);cursor:pointer;font-size:0.84rem"><input type="checkbox" class="rm-pick" data-i="${i}" style="margin-top:3px;width:18px;height:18px;flex:none"><span style="min-width:0;overflow-wrap:anywhere"><b>${escHtml(b.custName || 'ไม่ระบุชื่อ')}</b> ${escHtml(b.whitePlate || b.redPlate || '')}<br><span style="font-size:0.78rem;color:var(--text-muted)">${b.vin ? `ตัวถัง ${escHtml(b.vin)}` : 'ยังไม่มีเลขตัวถัง'}${b.actualDeliveryDate ? ` · รับรถ ${formatDate(b.actualDeliveryDate)}` : ''}</span></span></label>`).join('')}`,
      onConfirm: async () => {
        const list = [...document.querySelectorAll('.rm-pick:checked')].map(c => x.matches[+c.dataset.i])
        if (!list.length) { showToast('ยังไม่ได้เลือกรถ', 'warning'); return false }
        const res = await Promise.allSettled(list.map(b => createDoc(CARS, { ...carFromBooking(x.r, b), companyId: myEffectiveCompanyId() }))), ok = res.filter(p => p.status === 'fulfilled').length
        showToast(ok === list.length ? `เพิ่มรถ ${ok} คันแล้ว` : `เพิ่มได้ ${ok} จาก ${list.length} คัน ลองเพิ่มคันที่เหลืออีกครั้ง`, ok === list.length ? 'success' : 'warning')
        await load()
      },
    })
    document.getElementById('rm-all')?.addEventListener('click', () => document.querySelectorAll('.rm-pick').forEach(c => { c.checked = true }))
  }

  const message = (r, v) => `เรียนคุณ${stripTitle(v.owner)} รถ ${carOf(r)}${v.plate && v.plate !== '-' ? ` ทะเบียน ${v.plate}` : ''} มีประกาศจากผู้ผลิตให้เข้าศูนย์เพื่อแก้ไข${r.title ? `เรื่อง ${r.title}` : ''} กรุณาติดต่อกลับเพื่อนัดวันที่สะดวก`
  async function tell(x, list) {
    const send = list.filter(v => v.phone), no = list.length - send.length
    if (!send.length) return showToast('ไม่มีเบอร์โทรเจ้าของรถ กด ✏️ เติมเบอร์ก่อน', 'error')
    const prefs = await loadContactPrefs(), line = send.filter(v => lineUidFor(v.phone, prefs)).length
    if (!await confirmDialog({ title: `📢 แจ้งเจ้าของรถ ${send.length} คน`, message: `ส่งทาง LINE ${line} คน · SMS ${send.length - line} คน (มีค่าส่ง)${no ? ` · ไม่มีเบอร์ ${no} คน` : ''}<br><br>${escHtml(message(x.r, send[0]))}`, confirmText: 'ส่งเลย' })) return
    let done = 0
    for (const v of send) try { await sendToCustomer(v.phone, message(x.r, v), prefs); done++; await updateDocData(CARS, v.id, { vStatus: 'contacted' }) } catch { /* ส่งไม่ถึง ยังค้างเป็นยังไม่แจ้ง */ }
    showToast(done === send.length ? `ส่งถึงเจ้าของรถแล้ว ${done} คน` : `ส่งได้ ${done} จาก ${send.length} คน ที่เหลือยังค้างเป็นยังไม่แจ้ง`, done === send.length ? 'success' : 'warning')
    await load()
  }

  function exportAll() {
    const rows = view.flatMap(x => x.cars.map(v => ({ ประกาศ: x.r.title || '', เลขที่ประกาศ: x.r.recallNo || '', รุ่น: carOf(x.r), เจ้าของ: v.owner || '', เบอร์โทร: v.phone || '', ทะเบียน: v.plate || '', เลขตัวถัง: v.vin || '', สถานะ: RECALL_CAR[carStatus(v)][0], วันนัด: v.appointDate || '', วันที่แก้ไข: v.completedDate || '', ช่าง: v.completedTech || '' })))
    if (!rows.length) return showToast('ยังไม่มีรถในรายชื่อ', 'warning')
    exportToExcel(rows, 'เรียกคืนรถ.xlsx', 'Recall')
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
}
