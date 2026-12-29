/**
 * สุขภาพแบตเตอรี่รถไฟฟ้า — /service/ev-battery
 * (v1.0.3319) เก็บทุกครั้งที่ตรวจ เห็นว่าเสื่อมลงเท่าไร (เดิมบันทึกทับผลเก่า และมีอีกหน้าที่เก็บแยกกัน)
 */
import { formatDate, todayBangkok, addDaysBangkok } from '../../utils/format.js'
import { listLive } from '../../core/db.js'
import { getState } from '../../core/store.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'
import { openRecord } from '../../utils/recordForm.js'
import { modelNames } from '../../utils/modelOptions.js'
import { BATTERY_STATUS, batteryCars, oldToCheck } from '../../utils/evBattery.js'

const FIELDS = [
  { key: 'plate', label: 'ทะเบียน' }, { key: 'vin', label: 'เลขตัวถัง' }, { key: 'model', label: 'รุ่นรถ', suggest: modelNames() }, { key: 'customer', label: 'เจ้าของรถ' }, { key: 'phone', label: 'เบอร์โทร', type: 'tel' },
  { key: 'health', label: 'สุขภาพแบตที่วัดได้ (%)', type: 'number', required: true }, { key: 'soc', label: 'ไฟในแบตตอนตรวจ (%)', type: 'number' }, { key: 'cycles', label: 'จำนวนรอบชาร์จ', type: 'number' },
  { key: 'capacityNew', label: 'ความจุตอนใหม่ (หน่วยไฟ)', type: 'number' }, { key: 'checkDate', label: 'วันที่ตรวจ', type: 'date', required: true }, { key: 'nextCheck', label: 'นัดตรวจครั้งหน้า', type: 'date' }, { key: 'note', label: 'หมายเหตุ', wide: true },
]

export default async function EVBatteryPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let rows = [], filter = 'all'

  const cfg = pre => ({
    icon: '🔋', addText: 'บันทึกผลตรวจแบต', editText: 'แก้ผลตรวจ', col: 'ev_battery_checks', fields: FIELDS, nameOf: r => `${r.plate || r.vin} ${formatDate(r.checkDate)}`,
    defaults: () => ({ checkDate: today, nextCheck: addDaysBangkok(90), ...pre }),
    check: r => !r.plate && !r.vin ? 'ใส่ทะเบียนหรือเลขตัวถัง' : r.health > 100 || r.soc > 100 ? 'เปอร์เซ็นต์ต้องไม่เกิน 100' : r.checkDate > today ? 'วันที่ตรวจต้องไม่เกินวันนี้' : '',
    toSave: (d, r) => r?._col === 'ev_battery_vehicles' ? { plate: d.plate, model: d.model, owner: d.customer, soh: d.health, soc: d.soc, cycles: d.cycles, originalCapacity: d.capacityNew, lastCheck: d.checkDate, nextCheck: d.nextCheck, note: d.note } : { ...d, ...(r ? {} : { by: getState('user')?.displayName || '' }) },
  })
  const add = c => openRecord(cfg(c ? { plate: c.plate, vin: c.vin, model: c.model, customer: c.customer, phone: c.phone, capacityNew: c.capacity } : {}), null, { rows, reload: load })

  async function load() {
    const [a, b] = await Promise.all([listLive('ev_battery_checks', [], 'checkDate', 'desc', 3000).catch(() => []), listLive('ev_battery_vehicles', [], 'plate', 'asc', 1000).catch(() => [])])
    rows = [...a, ...b.map(oldToCheck)]
    if (container.__routerGen === myGen) render()
  }

  function render() {
    const cars = batteryCars(rows, today), n = k => cars.filter(c => k === 'late' ? c.late : c.status === k).length
    const list = filter === 'all' ? cars : cars.filter(c => filter === 'late' ? c.late : c.status === filter)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🔋 สุขภาพแบตรถไฟฟ้า</div><div class="page-subtitle">ผลตรวจทุกครั้งของแต่ละคัน คันที่แบตต่ำสุดขึ้นก่อน</div></div>
          <div class="page-actions"><button class="btn btn-primary" id="eb-add">+ บันทึกผลตรวจ</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🚗 รถที่เคยตรวจ', cars.length + ' คัน', 'primary')}${kpi('🔋 เฉลี่ย', cars.length ? Math.round(cars.reduce((a, c) => a + c.health, 0) / cars.length) + '%' : '—', 'success')}
          ${kpi('⚠️ ต้องเฝ้าระวัง', n('poor') + ' คัน', n('poor') ? 'danger' : 'success')}${kpi('📅 เลยนัดตรวจ', n('late') + ' คัน', n('late') ? 'warning' : 'success')}
        </div>
        ${cars.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">${[['all', `ทั้งหมด ${cars.length}`], ...Object.entries(BATTERY_STATUS).map(([k, s]) => [k, `${s.label} ${n(k)}`]), ['late', `เลยนัดตรวจ ${n('late')}`]].map(([k, t]) => `<button class="btn btn-xs ${filter === k ? 'btn-primary' : 'btn-secondary'} eb-f" data-f="${k}" aria-pressed="${filter === k}">${t}</button>`).join('')}</div>` : ''}
        ${list.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:12px">${list.map(card).join('')}</div>` : `<div class="empty-state"><div class="empty-icon">🔋</div><div class="empty-title">${cars.length ? 'ไม่มีรถในกลุ่มนี้' : 'ยังไม่มีผลตรวจแบต'}</div>${cars.length ? '' : '<div class="empty-desc">ตรวจแล้วบันทึกไว้ ครั้งต่อไปจะเห็นว่าแบตเสื่อมลงเท่าไร</div>'}</div>`}
      </div>`
    container.querySelector('#eb-add').addEventListener('click', () => add())
    container.querySelectorAll('.eb-f').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; render() }))
    container.querySelectorAll('.eb-again').forEach(b => b.addEventListener('click', () => add(cars.find(c => c.id === b.dataset.id))))
    container.querySelectorAll('.eb-edit').forEach(b => b.addEventListener('click', () => openRecord(cfg(), rows.find(r => r.id === b.dataset.id), { rows, reload: load })))
  }

  function card(c) {
    const s = BATTERY_STATUS[c.status], tone = `var(--${s.color})`
    return `<div class="card" style="padding:15px 16px;display:flex;flex-direction:column;gap:9px;--tone:${tone}">
      <div style="display:flex;justify-content:space-between;gap:10px"><div style="min-width:0"><b style="overflow-wrap:anywhere">${escHtml(c.plate || c.vin)}</b><div style="font-size:0.8rem;color:var(--text-muted);overflow-wrap:anywhere">${[c.model, c.customer].filter(Boolean).map(escHtml).join(' · ')}</div></div>
        <div style="flex:none;text-align:right"><b style="font-size:1.25rem;color:${tone}">${c.health}%</b><div style="font-size:0.76rem;color:${tone}">${s.label}</div></div></div>
      <div style="height:8px;border-radius:4px;background:var(--surface-2);overflow:hidden"><div style="width:${Math.min(100, c.health)}%;height:100%;background:${tone}"></div></div>
      <div style="font-size:0.82rem">${c.drop == null ? `ตรวจครั้งแรก ${formatDate(c.date)}` : `${c.drop > 0 ? `ลดลง ${c.drop}%` : 'ไม่ลดลง'}${c.months ? ` ใน ${c.months} เดือน` : ''} · ตรวจล่าสุด ${formatDate(c.date)}`}</div>
      <div style="font-size:0.8rem;color:var(--text-muted)">${[c.capacity && `ใช้ได้ราว ${Math.round(c.capacity * c.health) / 100} จาก ${c.capacity} หน่วย`, c.cycles && `ชาร์จ ${c.cycles} รอบ`, c.next && `<span style="${c.late ? 'color:var(--danger)' : ''}">นัดตรวจ ${formatDate(c.next)}${c.late ? ' เลยแล้ว' : ''}</span>`].filter(Boolean).join(' · ')}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:auto"><button class="btn btn-sm btn-primary eb-again" data-id="${escHtml(c.id)}">+ ผลตรวจใหม่</button><button class="btn btn-sm btn-ghost eb-edit" data-id="${escHtml(c.id)}">✏️ แก้ผลล่าสุด</button>${c.phone ? callLink(c.phone, c.customer) : ''}</div>
      ${c.history.length > 1 ? `<details style="font-size:0.8rem"><summary style="cursor:pointer;color:var(--text-muted)">ประวัติ ${c.history.length} ครั้ง</summary>${[...c.history].reverse().map(h => `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border)"><span>${formatDate(h.checkDate)}</span><b>${Number(h.health)}%</b></div>`).join('')}</details>` : ''}
    </div>`
  }

  await load()
}
