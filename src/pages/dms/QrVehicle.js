import { carOf, colorLabel } from '../../utils/carLabel.js'
/**
 * QR Code per Vehicle — สแกน QR ดูประวัติ สเปค ราคา ต่อคัน
 * Route: /dms/qr-vehicle
 */
import { formatCurrency, formatDate } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, updateDocData, seedDemoData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { qrSvg } from '../../utils/qr.js'
import { leadFormUrl } from '../../utils/publicLinks.js'
import { getOrgInfo } from '../../utils/print.js'

const ST = { available: { label: 'มีสต็อก', color: 'var(--success)' }, reserved: { label: 'จองแล้ว', color: 'var(--primary)' }, sold: { label: 'ขายแล้ว', color: 'var(--text-muted)' } }

// (v1.0.1325) พิมพ์ป้าย QR ติดรถจริง — เดิมปุ่ม 🖨 แค่บันทึกว่า "พิมพ์แล้ว" ไม่มีอะไรพิมพ์ออกมา
// QR พาลูกค้าไปฟอร์มฝากชื่อ-เบอร์ของรุ่นนั้น (ลีดเข้าระบบติดชื่อรุ่น) · ป้ายละคัน: รุ่น สี ราคา VIN 8 ตัวท้าย
function printQrLabels(list) {
  const w = window.open('', '_blank', 'width=800,height=900')
  if (!w) { showToast('เบราว์เซอร์บล็อกหน้าต่างพิมพ์ — อนุญาต pop-up แล้วลองใหม่', 'warning'); return false }
  const org = getOrgInfo()
  const label = v => `<div class="lb"><div class="qr">${qrSvg(leadFormUrl({ model: v.model }), { size: 170 })}</div>
    <div class="m">${escHtml(v.model)}</div>
    <div class="s">${escHtml([v.color && 'สี' + v.color, v.price ? formatCurrency(v.price) : ''].filter(Boolean).join(' · '))}</div>
    <div class="t">สแกนฝากชื่อ-เบอร์ รับข้อเสนอ/นัดทดลองขับ</div>
    <div class="v">${escHtml(String(v.vin || '').slice(-8))} · ${escHtml(org.name || '')}</div></div>`
  w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>QR ติดรถ ${list.length} คัน</title><style>
    body{font-family:sans-serif;margin:16px}.g{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
    .lb{border:1px dashed #999;border-radius:10px;padding:12px;text-align:center;break-inside:avoid}
    .qr{line-height:0;margin-bottom:6px}.m{font-size:18px;font-weight:700}.s{font-size:13px;color:#333;margin-top:2px}
    .t{font-size:12px;color:#555;margin-top:6px}.v{font-size:10px;color:#888;margin-top:4px}
  </style></head><body><div class="g">${list.map(label).join('')}</div><script>window.print()<\/script></body></html>`)
  w.document.close()
  return true
}

export default async function QrVehiclePage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let vehicles = []
  let loading = true

  async function loadData() {
    loading = true
    try {
      // เดิม query collection 'stock' ซึ่งไม่มีอยู่จริงในระบบ — สต็อกจริงอยู่ใน 'vehicles' (เขียนโดย
      // Stock.js) ทำให้หน้านี้หาไม่พบรถจริงเลย แก้ให้อ่านจาก 'vehicles' เหมือนหน้าอื่นๆ ที่แสดงสต็อกจริง
      const docs = await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 100)
      vehicles = docs.filter(d => !d.deleted).map((d, i) => ({
        id: d.id,
        vin: d.vin || '', // (v1.0.1325) ไม่มี VIN = ว่าง (เดิมใส่ VIN-1, VIN-2 ปลอม)
        model: carOf(d),
        color: d.color || '',
        year: d.year || new Date().getFullYear(),
        plate: d.plate || '',
        price: d.price || 0,
        status: d.status || 'available',
        spec: d.spec ? { ...d.spec } : { battery: '', range: '', power: '', charge: '', seats: 5, warranty: '' },
        service: Array.isArray(d.service) ? d.service.map(s => ({ ...s })) : [],
        promo: d.promo || '',
        printed: d.printed || false,
      }))
    } catch (e) { vehicles = [] }
    loading = false
    if (container.__routerGen === myGen) render()
  }

  let scanInput = ''

  function render() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📱 QR Code per Vehicle</div>
            <div class="page-subtitle">สแกน QR → ดูสเปค ประวัติ โปรโมชั่น ต่อคัน · พิมพ์ติด Windshield</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="print-all-btn">🖨 พิมพ์ QR ทุกคัน</button>
          </div>
        </div>
        </section>

        <!-- Simulate scan -->
        <div class="card" style="padding:14px;margin-bottom:14px;border:2px dashed var(--border)">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">🔍 ทดสอบสแกน QR (ใส่ VIN)</div>
          <div style="display:flex;gap:8px">
            <input class="input" id="scan-input" placeholder="ใส่ VIN จำลองสแกน" value="${escHtml(scanInput)}" style="flex:1">
            <button class="btn btn-primary" id="scan-btn">📷 สแกน</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px, 100%),1fr));gap:14px">
          ${vehicles.map(v => vehicleCard(v)).join('')}
        </div>
      </div>
    `

    document.getElementById('scan-btn')?.addEventListener('click', () => {
      const vin = document.getElementById('scan-input').value.trim()
      const v = vehicles.find(x => x.vin && x.vin.toLowerCase().includes(vin.toLowerCase()))
      if (!vin) { showToast('ใส่ VIN ก่อนสแกน', 'warning'); return }
      if (v) openVehicleDetail(v)
      else showToast('❌ ไม่พบ VIN นี้ในระบบ', 'error')
    })
    document.getElementById('print-all-btn')?.addEventListener('click', async () => {
      const targets = vehicles.filter(v => v.status !== 'sold')
      if (!targets.length) { showToast('ไม่มีรถในสต็อกให้พิมพ์', 'warning'); return }
      if (!printQrLabels(targets)) return
      try {
        await Promise.all(targets.map(v => updateDocData('vehicles', v.id, { printed: true })))
        showToast(`🖨 เปิดหน้าพิมพ์ป้าย QR ${targets.length} คันแล้ว`, 'success')
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    })
    container.querySelectorAll('.view-qr-btn').forEach(b => b.addEventListener('click', () => {
      const v = vehicles.find(x => x.id === b.dataset.id)
      if (v) openVehicleDetail(v)
    }))
    container.querySelectorAll('.print-qr-btn').forEach(b => b.addEventListener('click', async () => {
      const v = vehicles.find(x => x.id === b.dataset.id)
      if (!v) return
      if (!printQrLabels([v])) return
      try {
        await updateDocData('vehicles', v.id, { printed: true })
        await loadData()
      } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
    }))
  }

  function vehicleCard(v) {
    const s = ST[v.status] || ST.available
    return `
      <div class="card" style="padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
          <div>
            <div style="font-weight:700;font-size:0.88rem">${escHtml(v.model)}</div>
            <div style="font-size:0.7rem;color:var(--text-muted)">${escHtml([colorLabel(v.color), v.year ? 'MY' + v.year : ''].filter(Boolean).join(' · '))}${v.plate ? ' · '+escHtml(v.plate) : ''}</div>
          </div>
          <span style="font-size:0.66rem;background:${s.color};color:#fff;padding:2px 8px;border-radius:10px">${s.label}</span>
        </div>

        <!-- (v1.0.1325) QR จริง → ฟอร์มฝากชื่อ-เบอร์ของรุ่นนี้ -->
        <div style="width:120px;max-width:100%;margin:0 auto 12px;background:#fff;border-radius:var(--radius-sm);line-height:0;padding:4px">${qrSvg(leadFormUrl({ model: v.model }), { size: '100%' })}</div>

        <div style="font-size:0.72rem;color:var(--text-muted);text-align:center;margin-bottom:10px">VIN: <code style="font-size:0.7rem">${escHtml(v.vin || '-')}</code></div>
        <div style="font-size:0.78rem;text-align:center;font-weight:700;color:var(--primary);margin-bottom:10px">${formatCurrency(v.price)}</div>

        <div style="display:flex;gap:6px">
          <button class="btn btn-secondary view-qr-btn" data-id="${escHtml(v.id)}" style="flex:1;font-size:0.74rem">👁 ดูรายละเอียด</button>
          ${v.printed ? `<span style="font-size:0.66rem;color:var(--success);text-align:center;flex:1;align-self:center">✅ พิมพ์แล้ว</span>` : `<button class="btn btn-secondary print-qr-btn" data-id="${escHtml(v.id)}" data-model="${escHtml(v.model)}" style="flex:1;font-size:0.74rem">🖨 พิมพ์ QR</button>`}
        </div>
      </div>`
  }

  function openVehicleDetail(v) {
    const s = ST[v.status] || ST.available
    openModal({
      title: '📱 ' + escHtml(v.model) + ' · ' + escHtml(v.vin ? v.vin.slice(-8) : '-'),
      size: 'sm',
      body: `
        <div style="display:flex;gap:6px;margin-bottom:10px">
          <span style="font-size:0.66rem;background:${s.color};color:#fff;padding:2px 8px;border-radius:10px">${s.label}</span>
          <span style="font-size:0.66rem;color:var(--text-muted)">${escHtml([colorLabel(v.color), v.year ? 'MY' + v.year : ''].filter(Boolean).join(' · '))}</span>
        </div>
        <div style="font-size:1.1rem;font-weight:900;color:var(--primary);margin-bottom:10px">${formatCurrency(v.price)}</div>

        <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:6px">🔧 สเปค</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;font-size:0.74rem;margin-bottom:10px">
          ${Object.entries(v.spec).map(([k,val]) => `
            <div style="background:var(--surface-2);padding:4px 8px;border-radius:var(--radius-sm)">
              <div style="color:var(--text-muted);font-size:0.64rem">${escHtml(k)}</div>
              <div style="font-weight:600">${escHtml(String(val))}</div>
            </div>`).join('')}
        </div>

        ${v.service.length ? `
          <div style="font-size:0.75rem;font-weight:700;color:var(--text-muted);margin-bottom:4px">📖 ประวัติ</div>
          ${v.service.map(s => `<div style="font-size:0.72rem;padding:4px 0;border-bottom:1px solid var(--border)">${formatDate(s.date)} · ${escHtml(s.type)} · ${escHtml(s.by)} — ${escHtml(s.note)}</div>`).join('')}
        ` : ''}

        ${v.promo ? `<div style="background:var(--success)22;padding:8px 10px;border-radius:var(--radius-sm);font-size:0.76rem;margin-top:10px">${escHtml(v.promo)}</div>` : ''}
        <div style="font-size:0.62rem;color:var(--text-muted);margin-top:8px">VIN: ${escHtml(v.vin)}</div>`,
      confirmText: '✅ บันทึกว่าให้ลูกค้าดูแล้ว',
      async onConfirm() {
        // เดิมอ้างว่าส่งข้อมูลรถให้ลูกค้าทาง LINE แต่ไม่มีการส่งจริง และฟีเจอร์นี้ออกแบบมาให้ลูกค้าสแกน QR
        // ที่ติดรถเองอยู่แล้ว (ไม่ใช่ push แจ้งไปหาลูกค้า) แก้ข้อความให้ตรงกับสิ่งที่ระบบทำจริง
        try {
          await updateDocData('vehicles', v.id, { sentToCustomer: true, sentAt: new Date().toISOString() })
          showToast(`✅ บันทึกว่าแสดงข้อมูล ${v.model} · VIN ${v.vin.slice(-6)} ให้ลูกค้าดูแล้ว`, 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })
  }

  await loadData()
}
