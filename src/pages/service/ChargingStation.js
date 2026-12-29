/**
 * Charging Station — สถานีชาร์จ EV
 * Route: /service/charging
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { timeAgo, formatDate, todayBangkok, formatCurrency } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, listLive, createDoc, updateDocData, softDelete } from '../../core/db.js'
import { oldCharger } from '../../utils/evBattery.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { chargeRow, USE_TYPES, useLabel } from '../../utils/chargeFlow.js'
import { loadTariff, openChargeForm } from '../../utils/chargeForm.js'


const CHARGER_STATUS = {
  available: { label: 'ว่าง', color: 'success', icon: '🟢' },
  in_use:    { label: 'กำลังชาร์จ', color: 'warning', icon: '⚡' },
  reserved:  { label: 'จองแล้ว', color: 'primary', icon: '🔵' },
  offline:   { label: 'ออฟไลน์', color: 'danger', icon: '🔴' },
  maintenance: { label: 'ซ่อมบำรุง', color: 'secondary', icon: '🔧' },
}

const CHARGER_TYPES = {
  ac_7:   { label: 'AC 7 kW', color: 'secondary' },
  ac_22:  { label: 'AC 22 kW', color: 'primary' },
  dc_50:  { label: 'DC 50 kW', color: 'warning' },
  dc_150: { label: 'DC 150 kW', color: 'success' },
}

export default async function ChargingStationPage(container) {
  const myGen = container.__routerGen

  let chargers = []
  let sessions = [], oldOnes = []
  let loading = true, tariff = null

  async function loadData() {
    loading = true
    try {
      const [c, s, t] = await Promise.all([
        listDocs('charging_stations', [], 'name', 'asc', 200),
        listDocs('charging_sessions', companyScopeFilters(), 'date', 'desc', 100),
        loadTariff(),
      ])
      chargers = c.filter(x => !x.deleted); tariff = t; sessions = s.filter(x => !x.deleted).map(x => chargeRow(x, t))
    } catch (e) { chargers = []; sessions = [] }
    oldOnes = await listLive('ev_charging_stations', [], 'name', 'asc', 200).catch(() => []) // หัวชาร์จที่เพิ่มไว้ในหน้าเดิม
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const available = chargers.filter(c => c.status === 'available').length
    const inUse = chargers.filter(c => c.status === 'in_use').length
    const offline = chargers.filter(c => ['offline','maintenance'].includes(c.status)).length
    const today = todayBangkok()
    const totalEnergy = sessions.filter(s => s.date === today).reduce((a, s) => a + s.kwh, 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⚡ จุดชาร์จในศูนย์</div>
            <div class="page-subtitle">สถานะหัวชาร์จ และบันทึกไฟที่ใช้ทุกครั้ง</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-secondary" id="add-charger-btn">+ เพิ่มหัวชาร์จ</button>
            <button class="btn btn-primary" id="start-session-btn">⚡ เริ่มชาร์จ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🔌 ทั้งหมด', chargers.length + ' หัว', 'primary')}
          ${kpi('🟢 ว่าง', available + ' หัว', 'success')}
          ${kpi('⚡ กำลังชาร์จ', inUse + ' หัว', 'warning')}
          ${kpi('⚡ พลังงานวันนี้', totalEnergy.toFixed(1) + ' kWh', 'primary')}
        </div>

        ${oldOnes.length ? `<div class="card" style="padding:13px 15px;margin-bottom:14px;--tone:var(--warning);display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div style="flex:1;min-width:220px;font-size:0.85rem"><b>มีหัวชาร์จที่เพิ่มไว้ในหน้าสถานีชาร์จเดิม ${oldOnes.length} หัว</b><div style="color:var(--text-muted);margin-top:3px;overflow-wrap:anywhere">${oldOnes.slice(0, 5).map(s => escHtml(s.name || '')).join(', ')}</div></div><button class="btn btn-sm btn-primary" id="old-charger-btn">ย้ายมาที่นี่</button></div>` : ''}
        ${!chargers.length && !oldOnes.length ? '<div class="empty-state" style="padding:30px 20px"><div class="empty-icon">🔌</div><div class="empty-title">ยังไม่มีหัวชาร์จ</div><div class="empty-desc">กด "+ เพิ่มหัวชาร์จ" ใส่ชื่อกับกำลังไฟ แล้วเริ่มจดการชาร์จได้เลย</div></div>' : ''}
        <!-- Charger Grid -->
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;margin-bottom:16px">
          ${chargers.map(c => {
            const st = CHARGER_STATUS[c.status]
            const ct = CHARGER_TYPES[c.type]
            const isCharging = c.status === 'in_use'
            return `<div class="card" style="padding:14px;--tone:var(--${st?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:10px">
                <div>
                  <div style="font-size:1.4rem">${st?.icon ?? ''}</div>
                  <div style="font-weight:700;font-size:0.9rem">${escHtml(c.name)}</div>
                  <span class="badge badge-${ct?.color ?? 'secondary'}" style="font-size:0.6rem">${ct?.label ?? '-'}</span>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
                  <span class="badge badge-${st?.color ?? 'secondary'}" style="font-size:0.65rem">${st?.label ?? '-'}</span>
                  <button class="btn btn-xs btn-secondary edit-charger-btn" data-id="${c.id}" title="แก้ไขหัวชาร์จ" aria-label="แก้ไขหัวชาร์จ">✏️</button>
                  <button class="btn btn-xs btn-secondary del-charger-btn" data-id="${c.id}" title="ลบ" style="color:var(--danger)">🗑</button>
                </div>
              </div>

              ${isCharging ? `
                <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px">🚗 ${escHtml(c.vehicle)}${c.useType ? '<br>' + escHtml(useLabel(c.useType)) : ''}${c.startTime ? `<br>⏱ เริ่ม ${timeAgo(c.startTime)}` : ''}</div>
              ` : c.status === 'reserved' ? `
                <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:10px">🚗 ${escHtml(c.vehicle)}</div>
              ` : `<div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:10px">${c.power ? escHtml(c.power) + ' kW' : ''}${Number(c.rate) > 0 ? ` · คิดลูกค้า ${Number(c.rate)} บาท/หน่วย` : ' · ยังไม่ได้ตั้งราคาขาย'}</div>`}

              <div style="display:flex;gap:4px">
                ${c.status === 'available' ? `<button class="btn btn-xs btn-success start-btn" data-id="${c.id}" style="flex:1;justify-content:center;min-height:34px">⚡ เริ่มชาร์จ</button>` : ''}
                ${c.status === 'in_use' ? `<button class="btn btn-xs btn-danger stop-btn" data-id="${c.id}" style="flex:1;justify-content:center;min-height:34px">⏹ หยุด</button>` : ''}
                ${['offline', 'maintenance', 'reserved'].includes(c.status) ? `<button class="btn btn-xs btn-primary restart-btn" data-id="${c.id}" style="flex:1;justify-content:center;min-height:34px">🟢 กลับมาใช้ได้</button>` : ''}
              </div>
            </div>`
          }).join('')}
        </div>

        <div class="card" style="padding:14px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px"><b>📋 ชาร์จล่าสุด</b><a class="btn btn-sm btn-ghost" href="/finance/charging-revenue" data-link>ดูทั้งหมด ›</a></div>
          ${sessions.slice(0, 10).map(s => `<div class="est-row"><div style="flex:1;min-width:0"><div style="font-weight:600;overflow-wrap:anywhere">${escHtml(s.vehicle || '-')}</div>
            <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml([s.station, s.mins ? s.mins + ' นาที' : '', useLabel(s.useType), formatDate(s.date) + (s.time ? ' ' + s.time + ' น.' : '')].filter(Boolean).join(' · '))}</div></div>
            <div style="text-align:right"><b>${s.kwh} หน่วย</b>${s.revenue ? `<div style="font-size:0.75rem;color:var(--success)">เก็บ ${formatCurrency(s.revenue)}</div>` : ''}</div></div>`).join('') || '<div style="text-align:center;padding:20px;color:var(--text-muted)">ยังไม่มีประวัติการชาร์จ</div>'}
        </div>
      </div>
    `

    document.getElementById('start-session-btn')?.addEventListener('click', () => openStartSession())
    document.getElementById('add-charger-btn')?.addEventListener('click', () => openAddCharger())
    document.getElementById('old-charger-btn')?.addEventListener('click', async e => {
      e.currentTarget.disabled = true
      try { for (const s of oldOnes) { await createDoc('charging_stations', oldCharger(s)); await softDelete('ev_charging_stations', s.id) } showToast(`✅ ย้ายหัวชาร์จ ${oldOnes.length} หัวแล้ว`, 'success') } catch { showToast('ย้ายไม่ครบ ลองอีกครั้ง', 'error') }
      await loadData()
    })
    container.querySelectorAll('.del-charger-btn').forEach(b => b.addEventListener('click', async () => {
      const c = chargers.find(x => x.id === b.dataset.id)
      if (!c) return
      const ok = await confirmDialog({ title: 'ลบหัวชาร์จ', message: `ยืนยันลบหัวชาร์จ "${escHtml(c.name)}" หรือไม่?`, confirmText: 'ลบ', danger: true })
      if (!ok) return
      try {
        await softDelete('charging_stations', c.id)
        deletedToast('charging_stations', c.id, loadData, '🗑 ลบหัวชาร์จแล้ว')
        await loadData()
      } catch (e) { showToast('ลบไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.start-btn').forEach(b => b.addEventListener('click', () => {
      const c = chargers.find(x => x.id === b.dataset.id)
      if (c) openStartSessionFor(c)
    }))
    // (v1.0.3268) หยุดชาร์จ = กรอกไฟที่ใช้จริงจากหน้าจอหัวชาร์จ แล้วค่อยปล่อยหัว (เดิมบันทึก 0 หน่วยทุกครั้ง)
    container.querySelectorAll('.stop-btn').forEach(b => b.addEventListener('click', () => {
      const c = chargers.find(x => x.id === b.dataset.id)
      if (c) openChargeForm({ stations: chargers, tariff, charger: c, onSaved: async () => {
        try { await updateDocData('charging_stations', c.id, { status: 'available', vehicle: null, useType: null, soc: null, energy: null, startTime: null, estFinish: null }) } catch { showToast('ปล่อยหัวชาร์จไม่สำเร็จ', 'error') }
        await loadData()
      } })
    }))
    container.querySelectorAll('.edit-charger-btn').forEach(b => b.addEventListener('click', () => openAddCharger(chargers.find(x => x.id === b.dataset.id))))
    container.querySelectorAll('.restart-btn').forEach(b => b.addEventListener('click', async () => {
      const c = chargers.find(x => x.id === b.dataset.id)
      if (!c) return
      c.status = 'available'
      renderPage()
            try { await updateDocData('charging_stations', c.id, { status: 'available', vehicle: null }); showToast(`🟢 ${c.name} กลับมาใช้ได้แล้ว`, 'success') } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function openStartSessionFor(charger) {
    openStartSession(charger)
  }

  function openStartSession(charger = null) {
    const availableList = chargers.filter(c => c.status === 'available')
    if (!availableList.length) { showToast(chargers.length ? 'ไม่มีหัวชาร์จว่างตอนนี้' : 'เพิ่มหัวชาร์จก่อน', 'info'); if (!chargers.length) openAddCharger(); return }
    openModal({
      title: '⚡ เริ่มชาร์จ',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">หัวชาร์จ</label>
            <select class="input" id="cs-charger">${availableList.map(c => {
              const ct = CHARGER_TYPES[c.type]
              return `<option value="${__escA(c.id)}" ${charger?.id===c.id?'selected':''}>${escHtml(c.name)} — ${ct?.label ?? '-'}</option>`
            }).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">ทะเบียนรถ</label><input class="input" id="cs-plate" placeholder="1กข-1234"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label" for="cs-model">รุ่นรถ</label><input class="input" id="cs-model"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label" for="cs-use">ชาร์จให้ใคร</label><select class="input" id="cs-use">${Object.entries(USE_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        </div>
      `,
      async onConfirm() {
        const cid = document.getElementById('cs-charger')?.value
        const plate = document.getElementById('cs-plate')?.value?.trim()
        const model = document.getElementById('cs-model')?.value?.trim()
        if (!plate) { showToast('❗ กรุณากรอกทะเบียนรถ', 'error'); return false }
        const c = chargers.find(x => x.id === cid)
        if (!c) return
        const patch = { status: 'in_use', vehicle: [model, plate].filter(Boolean).join(' · '), useType: document.getElementById('cs-use')?.value || 'public', startTime: new Date().toISOString() }
        try {
          await updateDocData('charging_stations', c.id, patch)
          showToast(`⚡ เริ่มชาร์จ ${c.name} แล้ว!`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  function openAddCharger(c = null) {
    openModal({
      title: c ? '✏️ แก้ไขหัวชาร์จ' : '➕ เพิ่มหัวชาร์จ',
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label" for="nc-name">ชื่อหัวชาร์จ *</label><input class="input" id="nc-name" value="${escHtml(c?.name || '')}" placeholder="เช่น หัวหน้าโชว์รูม"></div>
        <div class="input-group"><label class="input-label" for="nc-type">ประเภท</label>
          <select class="input" id="nc-type">${Object.entries(CHARGER_TYPES).map(([k, v]) => `<option value="${__escA(k)}" ${c?.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
        </div>
        <div class="input-group"><label class="input-label" for="nc-power">กำลังไฟ (kW)</label><input class="input" type="number" min="0" step="any" inputmode="decimal" id="nc-power" value="${escHtml(c?.power || '')}" placeholder="ดูจากป้ายหัวชาร์จ"></div>
        <div class="input-group"><label class="input-label" for="nc-rate">คิดเงินลูกค้า (บาท/หน่วย)</label><input class="input" type="number" min="0" step="any" inputmode="decimal" id="nc-rate" value="${escHtml(c?.rate || '')}" placeholder="ไม่เก็บเงิน เว้นว่าง"></div>
        ${c && c.status !== 'in_use' ? `<div class="input-group"><label class="input-label" for="nc-status">สถานะ</label><select class="input" id="nc-status">${Object.entries(CHARGER_STATUS).filter(([k]) => k !== 'in_use').map(([k, v]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></div>` : ''}
      </div>`,
      async onConfirm() {
        const v = id => document.getElementById(id)?.value?.trim() || ''
        const name = v('nc-name')
        if (!name) { showToast('❗ กรุณากรอกชื่อหัวชาร์จ', 'error'); return false }
        const data = { name, type: v('nc-type') || 'ac_7', power: Number(v('nc-power')) || null, rate: Number(v('nc-rate')) || null, ...(v('nc-status') ? { status: v('nc-status') } : {}) }
        try {
          if (c) await updateDocData('charging_stations', c.id, data)
          else await createDoc('charging_stations', { ...data, status: 'available', vehicle: null, startTime: null })
          showToast(`✅ บันทึกหัวชาร์จ "${name}" แล้ว`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

