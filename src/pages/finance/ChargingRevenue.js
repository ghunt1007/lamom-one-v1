/**
 * ค่าชาร์จรถในศูนย์ — รายได้ ค่าไฟ และการใช้งาน
 * Route: /finance/charging-revenue และ /finance/charging-cost (v1.0.3268 รวมเป็นหน้าเดียว)
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { formatCurrency, formatDate, monthBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { listDocs, softDelete } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { confirmDialog } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { chargeRow, chargeSum, chargeByUse, inMonth, useLabel } from '../../utils/chargeFlow.js'
import { loadTariff, askTariff, openChargeForm } from '../../utils/chargeForm.js'

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const mLabel = ym => MONTHS[+ym.slice(5, 7) - 1]
const kw = v => v.toLocaleString('th-TH', { maximumFractionDigits: 1 })

export default async function ChargingRevenuePage(container) {
  const myGen = container.__routerGen
  const months = [-5, -4, -3, -2, -1, 0].map(i => monthBangkok(i))
  let docs = [], stations = [], tariff = null, sel = months[5]
  container.innerHTML = '<div class="page-content"><div class="skeleton" style="height:120px;border-radius:12px"></div></div>'

  async function load() {
    const [d, s, t] = await Promise.all([
      listDocs('charging_sessions', companyScopeFilters(), 'date', 'desc', 1000).catch(() => []),
      listDocs('charging_stations', [], 'name', 'asc', 200).catch(() => []), loadTariff(),
    ])
    docs = d.filter(x => !x.deleted); stations = s.filter(x => !x.deleted); tariff = t
    if (container.__routerGen === myGen) render()
  }
  const setTariff = () => askTariff(tariff, t => { tariff = t; if (container.__routerGen === myGen) render() })

  function render() {
    const rows = docs.map(d => chargeRow(d, tariff)), cur = inMonth(rows, sel).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)), m = chargeSum(cur)
    const all = months.map(ym => ({ ym, ...chargeSum(inMonth(rows, ym)) })), max = Math.max(1, ...all.map(x => Math.max(x.revenue, x.cost))), uses = chargeByUse(cur)
    const costTxt = v => m.unknown && !m.cost ? '-' : formatCurrency(v)
    const tou = m.peak + m.offpeak
    container.innerHTML = `
    <div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header">
        <div><div class="page-title">⚡ ค่าชาร์จรถ</div>
          <div class="page-subtitle">${tariff ? `ค่าไฟร้าน On-Peak ${tariff.peak} · Off-Peak ${tariff.offpeak} บาท/หน่วย` : 'ยังไม่ได้ตั้งค่าไฟของร้าน จึงยังไม่คิดต้นทุน'}</div></div>
        <div class="page-actions">
          <button class="btn btn-primary" id="ch-add">+ บันทึกการชาร์จ</button>
          <button class="btn btn-secondary" id="ch-tariff">⚙ ตั้งค่าไฟ</button>
          <button class="btn btn-secondary" id="ch-xls">📥 ส่งออก</button>
        </div></div></section>
      <div class="chip-scroll" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${months.map(ym => `<button class="btn btn-sm ${ym === sel ? 'btn-primary' : 'btn-secondary'}" data-ym="${ym}">${mLabel(ym)}</button>`).join('')}</div>
      <div class="kpi-grid" style="margin-bottom:14px">
        ${kpi('⚡ ใช้ไฟ', `${kw(m.kwh)} หน่วย`, 'primary')}
        ${kpi('💰 เก็บจากลูกค้า', formatCurrency(m.revenue), 'success')}
        ${kpi('💸 ค่าไฟที่จ่าย', costTxt(m.cost), 'warning')}
        ${kpi(m.net < 0 ? 'ร้านออกเอง' : 'เหลือ', costTxt(Math.abs(m.net)), m.net < 0 ? 'danger' : 'success')}
      </div>
      ${m.unknown ? `<div class="card" style="padding:10px 14px;margin-bottom:14px;font-size:0.85rem">ℹ️ มี ${m.unknown} ครั้งที่ยังคิดค่าไฟไม่ได้ ${tariff ? 'เพราะไม่รู้เวลาที่ชาร์จ' : '<button class="btn btn-xs btn-primary" id="ch-tariff2">ตั้งค่าไฟ</button>'}</div>` : ''}
      <div class="est-grid">
        <div class="card" style="padding:14px"><div style="font-weight:700;margin-bottom:10px">รายการเดือน ${mLabel(sel)} (${m.n} ครั้ง)</div>
          ${cur.slice(0, 100).map(r => `<div class="est-row"><div style="flex:1;min-width:0"><div style="font-weight:600;overflow-wrap:anywhere">${escHtml(r.vehicle || '-')}</div>
            <div style="font-size:0.75rem;color:var(--text-muted)">${formatDate(r.date)}${r.time ? ` ${escHtml(r.time)} น.` : ''} · ${escHtml(useLabel(r.useType))}${r.station ? ' · ' + escHtml(r.station) : ''}</div></div>
            <div style="text-align:right"><div style="font-weight:700">${kw(r.kwh)} หน่วย</div><div style="font-size:0.75rem;color:var(--text-muted)">${r.useType === 'public' ? 'เก็บ ' + formatCurrency(r.revenue) : r.cost == null ? '-' : 'ค่าไฟ ' + formatCurrency(r.cost)}</div></div>
            <button class="btn btn-ghost btn-sm" data-del="${escHtml(r.id)}" aria-label="ลบรายการ">🗑</button></div>`).join('') || '<div style="text-align:center;padding:24px;color:var(--text-muted)">ยังไม่มีการชาร์จเดือนนี้</div>'}
          ${cur.length > 100 ? `<div style="padding-top:8px;font-size:0.8rem;color:var(--text-muted)">แสดง 100 จาก ${cur.length} รายการ ที่เหลือดูในไฟล์ส่งออก</div>` : ''}</div>
        <div style="display:flex;flex-direction:column;gap:14px;align-self:start">
          <div class="card" style="padding:14px"><div style="font-weight:700;margin-bottom:10px">6 เดือนล่าสุด</div>
            ${all.map(x => `<div style="margin-bottom:9px"><div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:3px"><span>${mLabel(x.ym)}</span><span style="color:var(--text-muted)">${kw(x.kwh)} หน่วย · เก็บ ${formatCurrency(x.revenue)} · ค่าไฟ ${x.unknown && !x.cost ? '-' : formatCurrency(x.cost)}</span></div>
              ${[['success', x.revenue], ['warning', x.cost]].map(([c, v]) => `<div style="height:6px;background:var(--surface-2);border-radius:3px;margin-bottom:2px"><div style="height:6px;width:${Math.round(v / max * 100)}%;background:var(--${c});border-radius:3px"></div></div>`).join('')}</div>`).join('')}
            <div style="font-size:0.72rem;color:var(--text-muted)"><span style="color:var(--success)">■</span> เก็บจากลูกค้า <span style="color:var(--warning);margin-left:8px">■</span> ค่าไฟ</div></div>
          ${uses.length ? `<div class="card" style="padding:14px"><div style="font-weight:700;margin-bottom:10px">ชาร์จให้ใครบ้าง</div>
            ${uses.map(u => `<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;font-size:0.8rem;margin-bottom:3px"><span>${u.label}</span><span style="color:var(--text-muted)">${kw(u.kwh)} หน่วย (${u.pct}%)</span></div><div style="height:7px;background:var(--surface-2);border-radius:4px"><div style="height:7px;width:${u.pct}%;background:var(--primary);border-radius:4px"></div></div></div>`).join('')}
            ${m.own ? `<div style="font-size:0.78rem;color:var(--text-muted)">ค่าไฟที่ไม่ได้เก็บเงิน ${formatCurrency(m.own)}</div>` : ''}
            ${tou && tariff && tariff.peak > tariff.offpeak && m.peak ? `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">💡 ชาร์จช่วง On-Peak ${Math.round(m.peak / tou * 100)}% ถ้าย้ายไป Off-Peak ทั้งหมดจะลดค่าไฟได้ถึง ${formatCurrency(m.peak * (tariff.peak - tariff.offpeak))}</div>` : ''}</div>` : ''}
        </div>
      </div>
    </div>`
    const $ = i => container.querySelector('#' + i)
    $('ch-add').addEventListener('click', () => openChargeForm({ stations, tariff, onSaved: load }))
    $('ch-tariff').addEventListener('click', setTariff)
    $('ch-tariff2')?.addEventListener('click', setTariff)
    $('ch-xls').addEventListener('click', () => {
      if (!cur.length) { showToast('เดือนนี้ยังไม่มีรายการ', 'info'); return }
      exportToExcel(cur.map(r => ({ วันที่: formatDate(r.date), เวลา: r.time, รถ: r.vehicle, หัวชาร์จ: r.station, การใช้งาน: useLabel(r.useType), kWh: r.kwh, นาที: r.mins, 'เก็บเงิน (บาท)': r.revenue, 'ค่าไฟ (บาท)': r.cost ?? '' })), `ค่าชาร์จรถ_${sel}.xlsx`, 'ค่าชาร์จรถ')
    })
    container.querySelectorAll('[data-ym]').forEach(b => b.addEventListener('click', () => { sel = b.dataset.ym; render() }))
    container.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'ลบรายการชาร์จ', message: 'ยืนยันลบรายการนี้?', confirmText: 'ลบ', danger: true })) return
      try { await softDelete('charging_sessions', b.dataset.del); docs = docs.filter(d => d.id !== b.dataset.del); deletedToast('charging_sessions', b.dataset.del, load); render() } catch { showToast('ลบไม่สำเร็จ', 'error') }
    }))
  }
  await load()
}
