/**
 * เปลี่ยนรุ่นปี — รุ่นไหนเปลี่ยนปีเมื่อไหร่ และรถปีเก่าที่ยังอยู่ในสต็อกจริง
 * Route: /dms/model-year
 */
import { formatDate, formatCurrency, todayBangkok } from '../../utils/format.js'
import { showToast, on } from '../../core/store.js'
import { listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { confirmDialog } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { modelNames } from '../../utils/modelOptions.js'
import { openRecord, editBtn, bindEdit } from '../../utils/recordForm.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { modelYearView, ce } from '../../utils/modelYear.js'

const be = y => ce(y) + 543

export default async function ModelYearChangeoverPage(container) {
  const myGen = container.__routerGen, today = todayBangkok(), nowBe = +today.slice(0, 4) + 543
  let changes = [], vehicles = []
  async function load() {
    try { [changes, vehicles] = await Promise.all([listLive('model_year_changeovers', [], 'effectiveDate', 'desc', 300), listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 5000)]) } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const FORM = {
    icon: '🔄', addText: 'เพิ่มรุ่นที่เปลี่ยนปี', editText: 'แก้ไข', col: 'model_year_changeovers', nameOf: c => c.model,
    fields: [{ key: 'model', label: 'รุ่นรถ', required: true, suggest: modelNames(), wide: true }, { key: 'oldYear', label: 'รุ่นปีเดิม (พ.ศ.)', type: 'number', required: true }, { key: 'newYear', label: 'รุ่นปีใหม่ (พ.ศ.)', type: 'number', required: true }, { key: 'oldPrice', label: 'ราคาเดิม (บาท)', type: 'number' }, { key: 'newPrice', label: 'ราคาใหม่ (บาท)', type: 'number' }, { key: 'effectiveDate', label: 'เริ่มขายรุ่นปีใหม่', type: 'date' }, { key: 'changes', label: 'มีอะไรเปลี่ยน (บรรทัดละข้อ)', type: 'textarea', list: '\n' }],
    defaults: () => ({ oldYear: today.slice(5) >= '10-01' ? nowBe : nowBe - 1, newYear: today.slice(5) >= '10-01' ? nowBe + 1 : nowBe }),
    formValue: c => ({ ...c, oldYear: be(c.oldYear), newYear: be(c.newYear) }),
    check: r => ce(r.newYear) <= ce(r.oldYear) ? 'รุ่นปีใหม่ต้องมากกว่ารุ่นปีเดิม' : '',
  }
  async function tell(rows) {
    const text = rows.map(c => `${c.model} รุ่นปี ${be(c.oldYear)} เหลือ ${c.free} คัน${c.effectiveDate ? ` ปีใหม่เริ่ม ${formatDate(c.effectiveDate)}` : ''}`).join(' · ')
    if (!await confirmDialog({ title: 'แจ้งทีมขาย', message: escHtml(text), confirmText: '📣 แจ้ง' })) return
    await notifyTeam({ title: '🔄 รถรุ่นปีเก่าที่ต้องเร่งขาย', body: text, link: '/dms/model-year', roles: ['sales', 'manager'] })
    showToast('📣 แจ้งทีมขายแล้ว', 'success')
  }
  function render() {
    const g = modelYearView({ changes, vehicles, today }), push = g.rows.filter(c => c.free), next = g.rows.filter(c => !c.live).length
    const car = v => `<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--border);font-size:0.84rem"><span style="min-width:0;overflow-wrap:anywhere">${escHtml([v.name, v.color].filter(Boolean).join(' '))} <span style="color:var(--text-muted)">รุ่นปี ${be(v.year)}${v.vin ? ` · …${escHtml(v.vin.slice(-6))}` : ''}</span></span><span style="flex:none;color:var(--${v.booked ? 'success' : v.days >= 60 ? 'danger' : 'text-muted'})">${v.booked ? 'จองแล้ว' : v.days == null ? '—' : `${v.days} วัน`}</span></div>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🔄 เปลี่ยนรุ่นปี</div><div class="page-subtitle">รถรุ่นปีเก่าที่ยังเหลือ นับจากสต็อกจริง</div></div><div class="page-actions">${push.length ? '<button class="btn btn-secondary" id="my-tell">📣 แจ้งทีมขาย</button>' : ''}<button class="btn btn-primary" id="my-add">+ เพิ่มรุ่น</button></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:14px">${kpi('📅 กำลังจะเปลี่ยน', next + ' รุ่น', next ? 'warning' : 'text-muted')}${kpi('📦 รถรุ่นปีเก่าเหลือ', g.oldCars + ' คัน', g.oldCars ? 'danger' : 'success')}${kpi('💰 ทุนที่จมอยู่', g.oldCars && g.noCost === g.oldCars ? '—' : formatCurrency(g.oldCost), 'primary')}</div>
        ${g.noCost && g.noCost < g.oldCars ? `<div style="font-size:0.8rem;color:var(--text-muted);margin:-6px 0 12px">ยังไม่รวม ${g.noCost} คันที่ไม่ได้ใส่ต้นทุน</div>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(340px,100%),1fr));gap:12px">${g.rows.map(c => `<div class="card" style="padding:14px 16px;--tone:var(--${c.free ? 'warning' : 'success'})">
          <div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(c.model)}</b><span style="flex:none;font-size:0.8rem;color:var(--${c.live ? 'success' : 'warning'})">${c.live ? '✅ เปลี่ยนแล้ว' : c.days == null ? 'ยังไม่ใส่วันเริ่ม' : `อีก ${c.days} วัน`}</span></div>
          <div style="font-size:0.82rem;color:var(--text-muted);margin-top:4px">รุ่นปี ${be(c.oldYear)} เป็น ${be(c.newYear)}${c.effectiveDate ? ` · เริ่ม ${formatDate(c.effectiveDate)}` : ''}</div>
          ${c.newPrice || c.oldPrice ? `<div style="font-size:0.86rem;margin-top:6px">${c.oldPrice ? `เดิม ${formatCurrency(c.oldPrice)}` : ''}${c.oldPrice && c.newPrice ? ' · ' : ''}${c.newPrice ? `ใหม่ <b>${formatCurrency(c.newPrice)}</b>` : ''}${c.gap ? ` <span style="color:var(--${c.gap > 0 ? 'danger' : 'success'})">(${c.gap > 0 ? 'แพงขึ้น' : 'ถูกลง'} ${formatCurrency(Math.abs(c.gap))})</span>` : ''}</div>` : ''}
          ${(c.changes || []).length ? `<ul style="margin:7px 0 0;padding-left:20px;font-size:0.84rem">${c.changes.map(x => `<li>${escHtml(x)}</li>`).join('')}</ul>` : ''}
          <div style="margin-top:9px;font-size:0.85rem;font-weight:700">${c.old.length ? `📦 รุ่นปีเก่าเหลือ ${c.old.length} คัน${c.old.length - c.free ? ` (จองแล้ว ${c.old.length - c.free})` : ''}` : '✅ ไม่มีรถรุ่นปีเก่าเหลือ'}</div>${c.old.slice(0, 8).map(car).join('')}
          <div style="display:flex;gap:7px;margin-top:10px">${c.free ? '<a class="btn btn-sm btn-primary" href="/dms/aging">🏷 จัดโปรระบาย</a>' : ''}${editBtn(c.id)}</div></div>`).join('')}</div>
        ${g.other.length ? `<div class="card" style="padding:14px 16px;margin-top:14px;--tone:var(--danger)"><b>รถรุ่นปีก่อนหน้านี้ที่ยังอยู่ในสต็อก ${g.other.length} คัน</b>${g.other.slice(0, 40).map(car).join('')}</div>` : ''}
        ${!g.rows.length && !g.other.length ? '<div class="empty-state"><div class="empty-icon">🔄</div><div class="empty-title">ไม่มีรถรุ่นปีเก่าค้างสต็อก</div><div class="empty-desc">พอค่ายประกาศรุ่นปีใหม่ เพิ่มไว้ที่นี่ ระบบจะนับรถที่ต้องเร่งขายให้</div></div>' : ''}
      </div>`
    container.querySelector('#my-add').addEventListener('click', () => openRecord(FORM, null, { rows: changes, reload: load }))
    container.querySelector('#my-tell')?.addEventListener('click', () => tell(push))
    bindEdit(container, FORM, changes, load)
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
  const off = on('activeCompanyFilter', load)
  return () => off()
}
