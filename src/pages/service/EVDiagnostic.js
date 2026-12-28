/**
 * EV Diagnostic — วินิจฉัยระบบ EV
 * Route: /service/ev-diagnostic
 */
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, listLive, createDoc, seedDemoData } from '../../core/db.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'
import { needNum } from '../../utils/numInput.js'

const DIAG_STATUS = {
  normal:   { label: 'ปกติ', color: 'success', icon: '✅' },
  warning:  { label: 'ต้องดูแล', color: 'warning', icon: '⚠️' },
  critical: { label: 'วิกฤต', color: 'danger', icon: '❗' },
  unknown:  { label: 'ไม่ทราบ', color: 'secondary', icon: '❓' },
}

const FAULT_CODES = {
  'P0A80': { desc: 'Battery Pack Degradation', severity: 'warning' },
  'P0AFA': { desc: 'Battery System Voltage Low', severity: 'critical' },
  'P1A0D': { desc: 'OBC (On-Board Charger) Fault', severity: 'warning' },
  'P1C00': { desc: 'Motor Controller Fault', severity: 'critical' },
  'P0562': { desc: '12V System Voltage Low', severity: 'warning' },
  'C1A00': { desc: 'BMS Communication Error', severity: 'warning' },
}

function addMins(n) { const d = new Date(); d.setMinutes(d.getMinutes() - n); return d.toISOString() }

const SCAN_FORM = {
  col: 'ev_diagnostic_scans', nameOf: s => `${s.vehiclePlate} ${s.vehicleModel}`,
  formValue: s => ({ ...s, soc: s.data?.battSOC, soh: s.data?.battSOH, range: s.data?.range }),
  fields: [{ key: 'vehiclePlate', label: 'ทะเบียน', required: true }, { key: 'vehicleModel', label: 'รุ่นรถ' }, { key: 'customerName', label: 'ลูกค้า' }, { key: 'technicianName', label: 'ช่าง' }, { key: 'mileage', label: 'เลขไมล์', type: 'number' },
    { key: 'soc', label: 'แบตคงเหลือ (%)', type: 'number', required: true }, { key: 'soh', label: 'สุขภาพแบต (%)', type: 'number', required: true }, { key: 'range', label: 'วิ่งได้อีก (กม.)', type: 'number' }, { key: 'notes', label: 'หมายเหตุ', type: 'textarea' }],
  check: r => r.soc > 100 || r.soh > 100 ? 'เปอร์เซ็นต์แบตเกิน 100' : '',
  toSave: ({ soc, soh, range, ...r }, old) => ({ ...r, mileage: r.mileage || 0, data: { ...(old?.data || {}), battSOC: soc, battSOH: soh, range, odometer: r.mileage || 0 } }),
}

export default async function EVDiagnosticPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let scans = []
  let statusFilter = 'all'
  let loading = true

  async function loadData() {
    loading = true
    try { scans = await listLive('ev_diagnostic_scans', [], 'scanDate', 'desc', 500) } catch (e) { scans = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const list = scans.filter(s => statusFilter === 'all' || s.status === statusFilter)
    const critical = scans.filter(s => s.status === 'critical').length
    const warnings = scans.filter(s => s.status === 'warning').length
    const normals = scans.filter(s => s.status === 'normal').length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">⚡ EV Diagnostic</div>
            <div class="page-subtitle">วินิจฉัยและตรวจสอบระบบ EV — Battery / Motor / Charging</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="new-scan-btn">+ สแกนรถใหม่</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📊 สแกนทั้งหมด', scans.length, 'primary')}
          ${kpi('✅ ปกติ', normals, 'success')}
          ${kpi('⚠️ ต้องดูแล', warnings, warnings > 0 ? 'warning' : 'secondary')}
          ${kpi('❗ วิกฤต', critical, critical > 0 ? 'danger' : 'secondary')}
        </div>

        <div style="display:flex;gap:4px;margin-bottom:12px">
          <button class="btn btn-xs ${statusFilter==='all'?'btn-primary':'btn-secondary'} sf-btn" data-s="all">ทั้งหมด</button>
          ${Object.entries(DIAG_STATUS).filter(([k]) => k !== 'unknown').map(([k,v]) => `<button class="btn btn-xs ${statusFilter===k?'btn-'+v.color:'btn-secondary'} sf-btn" data-s="${k}">${v.icon} ${v.label}</button>`).join('')}
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(340px, 100%),1fr));gap:14px">
          ${list.map(s => {
            const st = DIAG_STATUS[s.status]
            return `<div class="card" style="padding:14px;--tone:var(--${st?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;margin-bottom:8px">
                <div>
                  <div style="font-weight:700;font-size:0.88rem">${escHtml(s.vehicleModel)}</div>
                  <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml(s.vehiclePlate)} · ${escHtml(s.customerName)}</div>
                </div>
                <div style="text-align:right">
                  <span class="badge badge-${st?.color ?? 'secondary'}">${st?.icon ?? ''} ${st?.label ?? '-'}</span>
                  <div style="font-size:0.7rem;color:var(--text-muted);margin-top:2px">${timeAgo(s.scanDate)}</div>
                </div>
              </div>

              <!-- Key EV metrics -->
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px">
                ${evMetric('🔋 SOC', s.data.battSOC + '%', s.data.battSOC >= 50 ? 'success' : 'warning')}
                ${evMetric('❤️ SOH', s.data.battSOH + '%', s.data.battSOH >= 90 ? 'success' : s.data.battSOH >= 80 ? 'warning' : 'danger')}
                ${evMetric('🛣 พิสัย', s.data.range ? s.data.range + ' กม.' : '-', 'primary')}
              </div>

              <!-- SOH bar -->
              <div style="margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;font-size:0.7rem;margin-bottom:2px">
                  <span style="color:var(--text-muted)">Battery Health</span>
                  <span style="font-weight:700;color:${s.data.battSOH>=90?'var(--success)':s.data.battSOH>=80?'var(--warning)':'var(--danger)'}">${s.data.battSOH}%</span>
                </div>
                <div style="background:var(--surface-2);border-radius:3px;height:6px">
                  <div style="width:${s.data.battSOH}%;background:${s.data.battSOH>=90?'var(--success)':s.data.battSOH>=80?'var(--warning)':'var(--danger)'};height:6px;border-radius:3px"></div>
                </div>
              </div>

              ${s.faultCodes.length ? `<div style="margin-bottom:8px">
                ${s.faultCodes.map(fc => {
                  const f = FAULT_CODES[fc]
                  return `<div style="padding:4px 8px;background:rgba(239,68,68,.1);border-radius:var(--radius-sm);font-size:0.75rem;color:var(--danger);margin-bottom:3px">${fc}: ${f?.desc||'Unknown fault'}</div>`
                }).join('')}
              </div>` : ''}

              <button class="btn btn-xs btn-secondary view-scan-btn" data-id="${s.id}">ดูรายละเอียด</button> ${editBtn(s.id)}
            </div>`
          }).join('')}
        </div>
      </div>
    `

    container.querySelectorAll('.sf-btn').forEach(b => b.addEventListener('click', () => { statusFilter = b.dataset.s; renderPage() }))
    document.getElementById('new-scan-btn')?.addEventListener('click', openNewScan)
    bindEdit(container, SCAN_FORM, scans, loadData)
    container.querySelectorAll('.view-scan-btn').forEach(b => b.addEventListener('click', () => {
      const s = scans.find(x => x.id === b.dataset.id); if (s) openScanDetail(s)
    }))
  }

  function openScanDetail(s) {
    const st = DIAG_STATUS[s.status]
    const d = s.data
    openModal({
      title: '⚡ ' + escHtml(s.vehicleModel) + ' ' + escHtml(s.vehiclePlate),
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px">
          ${kpi('🔋 แบตคงเหลือ (SOC)', d.battSOC + '%', d.battSOC >= 50 ? 'success' : 'warning')}
          ${kpi('❤️ สุขภาพแบต (SOH)', d.battSOH + '%', d.battSOH >= 90 ? 'success' : d.battSOH >= 80 ? 'warning' : 'danger')}
          ${kpi('🌡 แบตอุณหภูมิ', d.battTemp != null ? d.battTemp + '°C' : 'ยังไม่วัด', d.battTemp == null ? 'secondary' : d.battTemp <= 35 ? 'success' : 'warning')}
          ${kpi('🛣 พิสัย', d.range ? d.range + ' กม.' : 'ยังไม่วัด', d.range ? 'primary' : 'secondary')}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:12px">
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">แบตเตอรี่</div>
            ${row('Cell Vmin', d.cellMinV != null ? d.cellMinV + ' V' : 'ยังไม่วัด')}${row('Cell Vmax', d.cellMaxV != null ? d.cellMaxV + ' V' : 'ยังไม่วัด')}${row('จำนวนชาร์จ', d.chargeCount != null ? d.chargeCount + ' ครั้ง' : 'ไม่ทราบ')}${row('DC Fast Charge', d.dcFastCount != null ? d.dcFastCount + ' ครั้ง' : 'ไม่ทราบ')}
          </div>
          <div>
            <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">มอเตอร์</div>
            ${row('อุณหภูมิมอเตอร์', d.motorTemp != null ? d.motorTemp + '°C' : 'ยังไม่วัด')}${row('ประสิทธิภาพ', d.motorEfficiency != null ? d.motorEfficiency + '%' : 'ยังไม่วัด')}${row('ระยะทาง', d.odometer.toLocaleString() + ' กม.')}
          </div>
        </div>
        ${s.faultCodes.length ? `
          <div style="font-size:0.78rem;font-weight:700;margin-bottom:6px;color:var(--danger)">❗ รหัสความผิดปกติ</div>
          ${s.faultCodes.map(fc => {
            const f = FAULT_CODES[fc]
            return `<div style="padding:8px 10px;background:rgba(239,68,68,.1);border-radius:var(--radius-sm);margin-bottom:6px">
              <div style="font-family:monospace;font-weight:700;color:var(--danger)">${fc}</div>
              <div style="font-size:0.8rem">${f?.desc||'Unknown fault'}</div>
              <div style="font-size:0.72rem;color:var(--text-muted)">ความรุนแรง: ${f?.severity}</div>
            </div>`
          }).join('')}
        ` : `<div style="padding:10px;background:rgba(34,197,94,.1);border-radius:var(--radius-sm);font-size:0.83rem;color:var(--success)">✅ ไม่พบ Fault Codes</div>`}
        ${s.notes ? `<div style="margin-top:10px;padding:10px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.82rem">📌 ${escHtml(s.notes)}</div>` : ''}
      `
    })
  }

  function openNewScan() {
    openModal({
      title: '+ สแกน EV ใหม่',
      size: 'md',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">ทะเบียน *</label><input class="input" id="ef-plate" placeholder="กก 1234"></div>
          <div class="input-group"><label class="input-label">รุ่นรถ</label><input class="input" id="ef-model" placeholder="เช่น DEEPAL S07"></div>
          <div class="input-group"><label class="input-label">ชื่อลูกค้า</label><input class="input" id="ef-customer" placeholder="ชื่อลูกค้า"></div>
          <div class="input-group"><label class="input-label">ช่างผู้สแกน</label><input class="input" id="ef-tech" placeholder="ชื่อช่าง"></div>
          <div class="input-group"><label class="input-label">SOC (%)</label><input type="number" class="input" id="ef-soc" min="0" max="100"></div>
          <div class="input-group"><label class="input-label">SOH (%)</label><input type="number" class="input" id="ef-soh" min="0" max="100"></div>
          <div class="input-group"><label class="input-label">ระยะทาง (กม.)</label><input type="number" class="input" id="ef-odo" placeholder="12500"></div>
          <div class="input-group"><label class="input-label">พิสัยที่เหลือ (กม.)</label><input type="number" class="input" id="ef-range" placeholder="420"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">Fault Codes (คั่นด้วยเครื่องหมายจุลภาค)</label><input class="input" id="ef-faults" placeholder="P0A80, P0562 (ถ้าไม่มีให้เว้นว่าง)"></div>
        </div>
        <div style="font-size:0.78rem;font-weight:700;margin:14px 0 8px;color:var(--text-muted)">🔬 ผลตรวจจากเครื่องมือวัด (กรอกตามที่วัดได้จริง — เว้นว่างได้ถ้ายังไม่ได้วัด)</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div class="input-group"><label class="input-label">Cell Vmin (V)</label><input type="number" step="0.01" class="input" id="ef-cellmin" placeholder="ยังไม่ได้วัด"></div>
          <div class="input-group"><label class="input-label">Cell Vmax (V)</label><input type="number" step="0.01" class="input" id="ef-cellmax" placeholder="ยังไม่ได้วัด"></div>
          <div class="input-group"><label class="input-label">อุณหภูมิแบตเตอรี่ (°C)</label><input type="number" class="input" id="ef-batttemp" placeholder="ยังไม่ได้วัด"></div>
          <div class="input-group"><label class="input-label">จำนวนครั้งชาร์จสะสม</label><input type="number" class="input" id="ef-chargecount" placeholder="ไม่ทราบ"></div>
          <div class="input-group"><label class="input-label">จำนวนครั้ง DC Fast Charge</label><input type="number" class="input" id="ef-dcfastcount" placeholder="ไม่ทราบ"></div>
          <div class="input-group"><label class="input-label">อุณหภูมิมอเตอร์ (°C)</label><input type="number" class="input" id="ef-motortemp" placeholder="ยังไม่ได้วัด"></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">ประสิทธิภาพมอเตอร์ (%)</label><input type="number" class="input" id="ef-motoreff" placeholder="ยังไม่ได้วัด"></div>
        </div>
      `,
      async onConfirm() {
        const plate = document.getElementById('ef-plate')?.value?.trim()
        if (!plate) { showToast('❗ กรุณากรอกทะเบียน', 'error'); return false }
        const soc = needNum('#ef-soc', 'แบตคงเหลือ', { max: 100 }); if (soc === null) return false
        const soh = needNum('#ef-soh', 'สุขภาพแบต', { max: 100 }); if (soh === null) return false
        const faults = (document.getElementById('ef-faults')?.value || '').split(',').map(f => f.trim()).filter(f => f && FAULT_CODES[f])
        const status = faults.some(f => FAULT_CODES[f]?.severity === 'critical') ? 'critical' : faults.length > 0 ? 'warning' : 'normal'
        // ค่าจากเครื่องมือวัดจริง — ไม่มีค่า default ปลอมแล้ว ถ้าช่างไม่ได้กรอก ให้เก็บเป็น null (แสดง "ยังไม่วัด" ตอน render) แทนการยัดเลขคงที่ซ้ำทุกครั้ง
        const numOrNull = id => { const v = document.getElementById(id)?.value; return v === '' || v == null ? null : +v }
        try {
          await createDoc('ev_diagnostic_scans', {
            vehiclePlate: plate, vehicleModel: document.getElementById('ef-model')?.value||'',
            vin: '', mileage: +document.getElementById('ef-odo')?.value||0,
            customerId: '', customerName: document.getElementById('ef-customer')?.value||'',
            technicianName: document.getElementById('ef-tech')?.value||'',
            scanDate: new Date().toISOString(), status, faultCodes: faults,
            data: {
              battSOC: soc, battSOH: soh,
              cellMinV: numOrNull('ef-cellmin'), cellMaxV: numOrNull('ef-cellmax'), battTemp: numOrNull('ef-batttemp'),
              range: numOrNull('ef-range'), odometer: +document.getElementById('ef-odo')?.value||0,
              chargeCount: numOrNull('ef-chargecount'), dcFastCount: numOrNull('ef-dcfastcount'),
              motorTemp: numOrNull('ef-motortemp'), motorEfficiency: numOrNull('ef-motoreff'),
            },
            notes: ''
          })
          showToast('✅ สแกน EV เรียบร้อย!', status === 'critical' ? 'error' : status === 'warning' ? 'warning' : 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}

function evMetric(l, v, c) { return `<div style="text-align:center;padding:8px;background:var(--surface-2);border-radius:var(--radius-sm)"><div style="font-size:0.68rem;color:var(--text-muted)">${l}</div><div style="font-size:0.9rem;font-weight:800;color:var(--${c})">${v}</div></div>` }
function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--border);font-size:0.82rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
