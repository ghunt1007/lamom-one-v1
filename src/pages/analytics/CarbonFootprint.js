/**
 * คาร์บอนฟุตพริ้นท์ — Route: /analytics/carbon
 * (v1.0.3270) เดิมนับรถทุกคันเป็นรถไฟฟ้า ใช้ตัวคูณที่ไม่มีที่มา และ "ซื้อเครดิต" ด้วยราคากับเลขใบรับรองที่ระบบแต่งเอง
 * ตอนนี้นับเฉพาะรถไฟฟ้า 100% ที่ขายจริง สมมติฐานเห็นและแก้ได้ และบันทึกเครดิตตามใบรับรองจริงเท่านั้น
 */
import { getSoldData, listDocs, createDoc } from '../../core/db.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { showToast } from '../../core/store.js'
import { openModal } from '../../utils/modal.js'
import { exportToExcel } from '../../utils/importExport.js'
import { formatCurrency, monthBangkok } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { fuelMix } from '../../utils/fuelMix.js'
import { CARBON_BASE, carbonPerCar, madeUpCert } from '../../utils/carbonMath.js'

const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const label = ym => `${TH[+ym.slice(5, 7) - 1]} ${String(+ym.slice(0, 4) + 543).slice(2)}`
const ton = n => `${n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ตัน`
const FIELDS = [['km', 'วิ่งต่อปี (กม.)'], ['litre', 'รถน้ำมันกิน (ลิตร/100 กม.)'], ['kwh', 'รถไฟฟ้ากิน (หน่วย/100 กม.)'], ['petrol', 'CO₂ ต่อน้ำมัน 1 ลิตร (กก.)'], ['grid', 'CO₂ ต่อไฟ 1 หน่วย (กก.)']]

export default async function CarbonFootprintPage(container) {
  const myGen = container.__routerGen
  container.innerHTML = '<div class="page-content"><div class="skeleton" style="height:120px;border-radius:12px"></div></div>'
  const months = Array.from({ length: 12 }, (_, i) => monthBangkok(i - 11))
  const loadCredits = () => listDocs('carbon_credits', [], 'cost', 'desc', 200).then(d => d.filter(c => !c.deleted)).catch(() => [])
  const [sold, first] = await Promise.all([getSoldData().catch(() => []), loadCredits()])
  if (container.__routerGen !== myGen) return
  let credits = first
  const base = { ...CARBON_BASE }, mix = fuelMix(sold, getVehicles(), months), bev = mix.total.BEV || 0, unknown = mix.total[''] || 0

  const result = () => {
    const c = carbonPerCar(base)
    return `<div class="kpi-grid" style="margin-bottom:14px">
      ${kpi('🔋 รถไฟฟ้า 100% ที่ขาย', `${bev} คัน`, 'primary')}${kpi('🌿 ลด CO₂ ได้ต่อปี', bev ? ton(c.saved * bev) : '-', c.saved >= 0 ? 'success' : 'danger')}
      ${kpi('🚗 ต่อคันต่อปี', ton(c.saved), 'success')}${kpi('📉 เทียบรถน้ำมัน', c.ice ? `${Math.round(c.saved / c.ice * 100)}%` : '-', 'success')}</div>`
  }
  function render() {
    const max = Math.max(1, ...mix.months.map(m => m.by.BEV || 0)), tons = credits.reduce((a, c) => a + (Number(c.tons) || 0), 0)
    container.innerHTML = `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header">
        <div><div class="page-title">🌿 คาร์บอนฟุตพริ้นท์</div><div class="page-subtitle">ประมาณการจากรถไฟฟ้าที่ขายจริงใน 12 เดือนล่าสุด</div></div>
        <div class="page-actions"><button class="btn btn-primary" id="cb-xls">📥 ส่งออก</button></div></div></section>
      <div id="cb-res">${result()}</div>
      ${unknown ? `<div class="card" style="padding:10px 14px;margin-bottom:14px;font-size:0.85rem">ℹ️ อีก ${unknown} คันรู้ชนิดพลังงานไม่ชัด จึงไม่นับรวม</div>` : ''}
      <div class="est-grid">
        <div class="card" style="padding:16px"><div style="font-weight:700;margin-bottom:12px">รถไฟฟ้า 100% ที่ขายรายเดือน</div>
          ${mix.months.map(m => `<div style="display:flex;align-items:center;gap:10px;margin-bottom:9px;font-size:0.82rem"><span style="width:52px;color:var(--text-muted)">${label(m.ym)}</span>
            <div style="flex:1;height:14px;background:var(--surface-2);border-radius:5px;overflow:hidden"><div style="height:100%;width:${(m.by.BEV || 0) / max * 100}%;background:var(--success)"></div></div><b style="width:48px;text-align:right">${m.by.BEV || 0} คัน</b></div>`).join('')}</div>
        <div>
          <div class="card" style="padding:16px;margin-bottom:14px"><div style="font-weight:700;margin-bottom:4px">สมมติฐาน (แก้ได้)</div>
            <div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:10px">ค่าไฟฟ้า ${CARBON_BASE.grid} มาจาก อบก. ปี 2569 ส่วนระยะวิ่งและอัตรากินเป็นค่ากลางไว้เริ่มคิด</div>
            ${FIELDS.map(([k, l]) => `<div class="est-row" style="flex-wrap:nowrap"><label for="cb-${k}" style="flex:1;font-size:0.82rem">${l}</label><input class="input" id="cb-${k}" data-k="${k}" type="number" min="0" step="any" inputmode="decimal" value="${base[k]}" style="width:104px;text-align:right"></div>`).join('')}</div>
          <div class="card" style="padding:16px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px"><b>คาร์บอนเครดิตที่ซื้อไว้</b><button class="btn btn-sm btn-secondary" id="cb-add">＋ บันทึก</button></div>
            ${credits.map(c => `<div class="est-row"><span style="flex:1;min-width:0;overflow-wrap:anywhere">${escHtml(c.project)}<small style="display:block;color:var(--text-muted)">${madeUpCert(c.cert) ? '⚠️ ยังไม่มีเลขใบรับรองจริง' : escHtml(c.cert || 'ไม่ระบุเลขใบรับรอง')}</small></span><span style="text-align:right">${ton(Number(c.tons) || 0)}<small style="display:block;color:var(--text-muted)">${formatCurrency(Number(c.cost) || 0)}</small></span></div>`).join('') || '<div style="font-size:0.82rem;color:var(--text-muted)">ยังไม่มีรายการ</div>'}
            ${credits.length ? `<div class="est-row"><b style="flex:1">รวม</b><b>${ton(tons)}</b></div>` : ''}</div>
        </div>
      </div></div>`
    container.querySelectorAll('[data-k]').forEach(i => i.addEventListener('input', () => { base[i.dataset.k] = Number(i.value) || 0; container.querySelector('#cb-res').innerHTML = result() }))
    container.querySelector('#cb-add').addEventListener('click', addCredit)
    container.querySelector('#cb-xls').addEventListener('click', () => {
      const c = carbonPerCar(base)
      exportToExcel(mix.months.map(m => ({ เดือน: label(m.ym), 'รถไฟฟ้า 100% (คัน)': m.by.BEV || 0, 'ลด CO₂ ต่อปี (ตัน ประมาณการ)': +((m.by.BEV || 0) * c.saved).toFixed(2) })), 'คาร์บอน.xlsx', 'คาร์บอน')
    })
  }
  function addCredit() {
    openModal({
      title: '🏅 บันทึกคาร์บอนเครดิตที่ซื้อแล้ว', size: 'sm', confirmText: '💾 บันทึก',
      body: `<div style="display:grid;gap:10px">${[['cc-p', 'โครงการหรือผู้ขาย *', 'text'], ['cc-t', 'จำนวน (ตัน CO₂) *', 'number'], ['cc-c', 'จ่ายจริง (บาท)', 'number'], ['cc-n', 'เลขใบรับรอง', 'text']].map(([id, l, t]) => `<div class="input-group"><label class="input-label" for="${id}">${l}</label><input class="input" id="${id}" type="${t}" ${t === 'number' ? 'min="0" inputmode="decimal"' : ''}></div>`).join('')}</div>`,
      async onConfirm() {
        const v = id => document.getElementById(id)?.value.trim() || '', tons = Number(v('cc-t'))
        if (!v('cc-p') || !(tons > 0)) { showToast('❗ ใส่โครงการและจำนวนตัน', 'error'); return false }
        try { await createDoc('carbon_credits', { project: v('cc-p'), tons, cost: Number(v('cc-c')) || 0, cert: v('cc-n') }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast('✅ บันทึกแล้ว', 'success'); credits = await loadCredits(); render()
      },
    })
  }
  render()
}
