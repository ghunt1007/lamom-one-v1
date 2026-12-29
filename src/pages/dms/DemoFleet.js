/**
 * Demo Fleet — จัดการรถทดลองขับ
 * Route: /dms/demo-fleet
 */
import { formatDate, timeAgo, todayBangkok } from '../../utils/format.js'
import { editBtn, bindEdit } from '../../utils/recordForm.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { addDaysBangkok as addDays } from '../../utils/format.js'

const DEMO_STATUS = {
  available: { label: 'พร้อมใช้', color: 'success', icon: '✅' },
  in_use:    { label: 'กำลังทดลองขับ', color: 'warning', icon: '🚗' },
  charging:  { label: 'กำลังชาร์จ', color: 'primary', icon: '⚡' },
  maintenance:{ label: 'ซ่อมบำรุง', color: 'danger', icon: '🔧' },
}

// (v1.0.3295) แก้ทะเบียน ไมล์ วันประกันหมด หรือเอารถออกจากรายการได้
const FORM = {
  icon: '🚗', col: 'demo_fleet', nameOf: c => `${c.model || 'รถทดลองขับ'} ${c.plate || ''}`,
  fields: [
    { key: 'model', label: 'รุ่น', required: true }, { key: 'plate', label: 'ทะเบียน' }, { key: 'mileage', label: 'เลขไมล์ (กม.)', type: 'number' }, { key: 'soc', label: 'แบตเตอรี่ (%)', type: 'number' }, { key: 'insuranceExp', label: 'ประกันภัยหมด', type: 'date' }, { key: 'lastClean', label: 'ล้างล่าสุด', type: 'date' },
    { key: 'status', label: 'สถานะ', type: 'select', options: Object.fromEntries(Object.entries(DEMO_STATUS).map(([k, v]) => [k, v.label])), required: true }, { key: 'note', label: 'หมายเหตุ', wide: true },
  ],
  formValue: c => ({ ...c, lastClean: String(c.lastClean || '').slice(0, 10) }), check: row => row.soc > 100 ? 'แบตเตอรี่ 0-100' : '',
  toSave: row => ({ ...row, mileage: row.mileage ?? 0, soc: row.soc ?? 0 }),
  keep: c => c.status === 'in_use' ? 'รถกำลังออกทดลองขับ รับคืนก่อนจึงลบได้' : '',
}

export default async function DemoFleetPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let cars = []
  let staffNames = []
  let loading = true

  async function loadData() {
    loading = true
    try { cars = await listDocs('demo_fleet', [], 'model', 'asc', 100) } catch (e) { cars = [] }
    // (v1.0.537) เดิม dropdown "เซลส์ที่ไปด้วย" hardcode รายชื่อปลอม 3 คนเสมอ
    try { staffNames = (await listDocs('staff', companyScopeFilters(), 'createdAt', 'desc', 500)).filter(s => !s.deleted).map(s => ((s.firstName || '') + ' ' + (s.lastName || '')).trim() || s.name || 'พนักงาน') } catch { staffNames = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const available = cars.filter(c => c.status === 'available').length
    const lowBattery = cars.filter(c => c.soc < 30).length
    // (v1.0.3119) นับทดลองขับ 30 วันจริงจาก tdDates (เดิม tdCount30 บวกไปเรื่อยๆ ไม่เคยรีเซ็ต)
    const since = addDays(-29), td30 = c => (Array.isArray(c.tdDates) ? c.tdDates : []).filter(d => String(d) >= since).length
    const totalTd = cars.reduce((a, c) => a + td30(c), 0)
    const insExpiring = cars.filter(c => c.insuranceExp && c.insuranceExp <= addDays(30))

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🚗 รถทดลองขับและรถโชว์</div>
            <div class="page-subtitle">จัดการรถทดลองขับ — ${cars.length} คัน</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="add-car-btn">+ เพิ่มรถทดลองขับ</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('✅ พร้อมใช้', available + '/' + cars.length, available > 0 ? 'success' : 'danger')}
          ${kpi('🚗 Test Drive (30 วัน)', totalTd + ' ครั้ง', 'primary')}
          ${kpi('🔋 แบตต่ำ (<30%)', lowBattery, lowBattery > 0 ? 'warning' : 'success')}
          ${kpi('🛡 ประกันใกล้หมด', insExpiring.length, insExpiring.length > 0 ? 'danger' : 'secondary')}
        </div>

        ${insExpiring.length > 0 ? `
          <div style="padding:10px 14px;background:var(--danger)11;border:1px solid var(--danger)33;border-radius:var(--radius);margin-bottom:12px;font-size:0.78rem">
            🛡 <strong>ประกันใกล้หมด:</strong> ${insExpiring.map(c => `${escHtml(c.plate)} (${formatDate(c.insuranceExp)})`).join(' · ')}
          </div>
        ` : ''}

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px, 100%),1fr));gap:12px">
          ${cars.map(c => {
            const ds = DEMO_STATUS[c.status]
            const socColor = c.soc >= 60 ? 'success' : c.soc >= 30 ? 'warning' : 'danger'
            return `<div class="card" style="padding:14px;--tone:var(--${ds?.color ?? 'secondary'})">
              <div style="display:flex;justify-content:space-between;margin-bottom:8px">
                <div>
                  <div style="font-weight:700;font-size:0.88rem">${escHtml(c.model)}</div>
                  <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml(c.plate)} · ${(Number(c.mileage) || 0).toLocaleString()} km</div>
                </div>
                <span class="badge badge-${ds?.color ?? 'secondary'}" style="font-size:0.62rem">${ds?.icon ?? ''} ${ds?.label ?? '-'}</span>
              </div>

              <!-- SOC -->
              <div style="margin-bottom:8px">
                <div style="display:flex;justify-content:space-between;font-size:0.7rem;margin-bottom:3px">
                  <span style="color:var(--text-muted)">🔋 แบตเตอรี่</span>
                  <strong style="color:var(--${socColor})">${c.soc}%</strong>
                </div>
                <div style="background:var(--surface-2);border-radius:3px;height:8px">
                  <div style="width:${c.soc}%;background:var(--${socColor});height:8px;border-radius:3px"></div>
                </div>
              </div>

              <div style="font-size:0.7rem;color:var(--text-muted);margin-bottom:8px">
                🚗 ทดลองขับ 30 วัน: ${td30(c)} ครั้ง${Number(c.tdCount30) ? ` (สะสม ${Number(c.tdCount30)})` : ''} · 🧽 ล้างล่าสุด ${timeAgo(c.lastClean)}
              </div>
              ${c.note ? `<div style="font-size:0.7rem;color:var(--warning);font-style:italic;margin-bottom:8px">📌 ${escHtml(c.note)}</div>` : ''}

              <div style="display:flex;gap:5px;flex-wrap:wrap">
                ${c.status === 'available' ? `<button class="btn btn-xs btn-warning checkout-btn" data-id="${c.id}">🚗 ออกทดลองขับ</button>` : ''}
                ${c.status === 'in_use' ? `<button class="btn btn-xs btn-success return-btn" data-id="${c.id}">✅ รับคืน</button>` : ''}
                ${c.status === 'charging' ? `<button class="btn btn-xs btn-success ready-btn" data-id="${c.id}">✅ พร้อมใช้</button>` : ''}
                ${c.status === 'available' && c.soc < 60 ? `<button class="btn btn-xs btn-primary charge-btn" data-id="${c.id}">⚡ ชาร์จ</button>` : ''}
                ${c.status === 'maintenance' ? `<button class="btn btn-xs btn-success fixed-btn" data-id="${c.id}">🔧 ซ่อมเสร็จ</button>` : ''}
                ${editBtn(c.id)}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    bindEdit(container, FORM, cars, loadData)
    container.querySelectorAll('.checkout-btn').forEach(b => b.addEventListener('click', () => {
      const c = cars.find(x => x.id === b.dataset.id)
      if (c) openModal({
        title: '🚗 ออกทดลองขับ: ' + escHtml(c.model),
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">ชื่อลูกค้า *</label><input class="input" id="td-customer"></div>
          <div class="input-group"><label class="input-label">เซลส์ที่ไปด้วย</label>
            <select class="input" id="td-staff">${staffNames.length ? staffNames.map(n => `<option>${escHtml(n)}</option>`).join('') : '<option value="">ไม่มีข้อมูลพนักงาน</option>'}</select>
          </div>
          <div style="font-size:0.72rem;color:var(--text-muted)">📋 เช็คก่อนออก: ใบขับขี่ลูกค้า + ถ่ายรูปรอบคัน</div>
        </div>`,
        async onConfirm() {
          const name = document.getElementById('td-customer')?.value?.trim()
          if (!name) { showToast('❗ กรอกชื่อลูกค้า', 'error'); return false }
          const note = `ลูกค้า: ${name} · เซลส์: ${document.getElementById('td-staff')?.value} · ออก ${new Date().toTimeString().slice(0,5)}`
          try {
            await updateDocData('demo_fleet', c.id, { status: 'in_use', note })
            showToast('🚗 บันทึกออก Test Drive แล้ว', 'warning')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    }))
    // (v1.0.3119) รับรถคืน: กรอกเลขไมล์/แบตจริง (เดิมบวกไมล์ 15 กม. และลดแบต 8% เองทุกครั้ง = ตัวเลขปลอม)
    container.querySelectorAll('.return-btn').forEach(b => b.addEventListener('click', () => {
      const c = cars.find(x => x.id === b.dataset.id)
      if (!c) return
      openModal({
        title: '✅ รับรถคืน: ' + escHtml(c.model || ''),
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">เลขไมล์ตอนรับคืน (กม.)</label><input class="input" id="rt-mile" type="number" inputmode="numeric" min="0" value="${Number(c.mileage) || ''}"></div>
          <div class="input-group"><label class="input-label">แบตเหลือ (%)</label><input class="input" id="rt-soc" type="number" inputmode="numeric" min="0" max="100" value="${c.soc ?? ''}"></div>
          <div style="font-size:0.72rem;color:var(--text-muted)">ดูจากหน้าปัดรถ · แบตต่ำกว่า 30% ระบบตั้งเป็น "ชาร์จอยู่" ให้</div>
        </div>`,
        async onConfirm() {
          const mileRaw = document.getElementById('rt-mile')?.value, socRaw = document.getElementById('rt-soc')?.value
          const mileage = mileRaw === '' ? Number(c.mileage) || 0 : Math.max(0, Math.round(Number(mileRaw)))
          const soc = socRaw === '' ? c.soc : Math.min(100, Math.max(0, Math.round(Number(socRaw))))
          if (Number(c.mileage) > 0 && mileage < Number(c.mileage)) { showToast(`❗ เลขไมล์น้อยกว่าเดิม (${Number(c.mileage).toLocaleString('en-US')} กม.)`, 'error'); return false }
          const status = Number(soc) < 30 ? 'charging' : 'available'
          try {
            await updateDocData('demo_fleet', c.id, { tdCount30: (Number(c.tdCount30) || 0) + 1, tdDates: [...(Array.isArray(c.tdDates) ? c.tdDates : []), todayBangkok()].slice(-200), soc, mileage, note: '', status })
            showToast('✅ รับรถคืนแล้ว' + (status === 'charging' ? ' — แบตต่ำ ตั้งเป็นชาร์จอยู่' : ''), 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    }))
    container.querySelectorAll('.charge-btn').forEach(b => b.addEventListener('click', async () => {
      const c = cars.find(x => x.id === b.dataset.id)
      if (c) {
        try { await updateDocData('demo_fleet', c.id, { status: 'charging' }); await loadData() }
        catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    }))
    // (v1.0.3119) ชาร์จเสร็จ = กรอกแบตจริง (เดิมตั้ง 100% เอง) · ซ่อมเสร็จ = แบตเท่าเดิม
    const markReady = async (c, soc) => {
      try {
        await updateDocData('demo_fleet', c.id, { status: 'available', soc, note: '' })
        showToast('✅ ' + (c.plate || c.model || 'รถ') + ' พร้อมใช้', 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }
    container.querySelectorAll('.fixed-btn').forEach(b => b.addEventListener('click', () => { const c = cars.find(x => x.id === b.dataset.id); if (c) markReady(c, c.soc) }))
    container.querySelectorAll('.ready-btn').forEach(b => b.addEventListener('click', () => {
      const c = cars.find(x => x.id === b.dataset.id)
      if (!c) return
      openModal({
        title: '🔋 ชาร์จเสร็จ: ' + escHtml(c.model || ''),
        size: 'sm',
        body: `<div class="input-group"><label class="input-label">แบตตอนนี้ (%)</label><input class="input" id="rd-soc" type="number" inputmode="numeric" min="0" max="100" value="${Number(c.soc) >= 80 ? Number(c.soc) : 100}"></div>`,
        async onConfirm() {
          const v = document.getElementById('rd-soc')?.value
          await markReady(c, v === '' || !Number.isFinite(Number(v)) ? c.soc : Math.min(100, Math.max(0, Math.round(Number(v)))))
        }
      })
    }))
    document.getElementById('add-car-btn')?.addEventListener('click', () => {
      openModal({
        title: '+ เพิ่มรถทดลองขับ',
        size: 'sm',
        body: `<div style="display:grid;gap:10px">
          <div class="input-group"><label class="input-label">รุ่น *</label><input class="input" id="dm-model"></div>
          <div class="input-group"><label class="input-label">ทะเบียน</label><input class="input" id="dm-plate" placeholder="ทด-006"></div>
          <div class="input-group"><label class="input-label">เลขไมล์ตอนนี้ (กม.)</label><input class="input" id="dm-mile" type="number" inputmode="numeric" min="0"></div>
          <div class="input-group"><label class="input-label">ประกันภัยหมด (ถ้ารู้)</label><input class="input" id="dm-ins" type="date"></div>
        </div>`,
        async onConfirm() {
          const model = document.getElementById('dm-model')?.value?.trim()
          if (!model) { showToast('❗ กรอกรุ่น', 'error'); return false }
          try {
            await createDoc('demo_fleet', { model, plate: document.getElementById('dm-plate')?.value || 'ทด-ใหม่', soc: 100, mileage: Math.max(0, Math.round(Number(document.getElementById('dm-mile')?.value) || 0)), status: 'available', tdCount30: 0, lastClean: addDays(0), insuranceExp: document.getElementById('dm-ins')?.value || '', note: '' }) // (v1.0.3119) ประกัน: ไม่เดาวันหมดอีก
            showToast('✅ เพิ่มรถแล้ว', 'success')
            await loadData()
          } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
        }
      })
    })
  }

  await loadData()
}

