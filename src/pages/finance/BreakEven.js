/**
 * จุดคุ้มทุน — Route: /finance/breakeven
 * (v1.0.3270) ตั้งต้นจากค่าใช้จ่าย กำไรต่อคัน และยอดขายจริงในระบบ แก้ลองได้ · เดิมเริ่มจากตัวเลขสมมติ
 */
import { formatCurrency, todayBangkok, formatDate } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { confirmDialog } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { breakEven, monthEndProfit } from '../../utils/breakEven.js'
import { loadDeliveryForecast } from '../../utils/deliveryForecastData.js'
import { loadBreakEvenFacts } from '../../utils/breakEvenLoad.js'

const KEY = 'lamom-breakeven-v2' // ชุดเดิม (lamom-breakeven) มีตัวเลขตัวอย่างปนอยู่ จึงไม่อ่านต่อ
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
const FIELDS = [['fixed', 'ค่าใช้จ่ายคงที่ต่อเดือน (บาท)'], ['gross', 'กำไรขั้นต้นต่อคัน (บาท)'], ['service', 'กำไรจากศูนย์บริการต่อเดือน (บาท)'], ['actual', 'ขายเดือนนี้ (คัน)']]

export default async function BreakEvenPage(container) {
  const myGen = container.__routerGen
  container.innerHTML = '<div class="page-content"><div class="skeleton" style="height:120px;border-radius:12px"></div></div>'
  const f = await loadBreakEvenFacts()
  if (container.__routerGen !== myGen) return
  const SRC = {
    fixed: f.fixed == null ? 'ยังไม่มีค่าใช้จ่ายในระบบ 3 เดือนล่าสุด ใส่เองได้' : `เฉลี่ยจาก ${f.fixedMonths} เดือนล่าสุดที่มีข้อมูล${f.noPayroll ? ' ยังไม่รวมเงินเดือน' : ''} ค่าเช่าหรือรายจ่ายที่ไม่ได้บันทึกให้บวกเพิ่มเอง`,
    gross: f.gross == null ? 'ยังไม่มีคันที่กรอกต้นทุน ใส่เองได้' : `เฉลี่ยจาก ${f.grossN} คันที่กรอกต้นทุนแล้ว`,
    service: f.service == null ? 'ยังไม่มีงานซ่อมที่ปิดใน 3 เดือนล่าสุด' : `ค่าแรง + กำไรอะไหล่ เฉลี่ย ${f.serviceMonths} เดือน`,
    actual: 'นับจากเดือนที่ตัดตัวเลข',
  }
  const saved = load(), mine = { ...(saved.mine || {}) } // mine = ค่าที่ผู้ใช้แก้เอง
  let scenarios = saved.scenarios || []
  let fc = null // คาดส่งมอบเดือนนี้ โหลดตามหลัง หน้าไม่ต้องรอ
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify({ mine, scenarios })) } catch { /* เก็บไม่ได้ก็ยังใช้หน้าได้ */ } }
  const cur = () => Object.fromEntries(FIELDS.map(([k]) => [k, mine[k] ?? f[k]]))
  const money = v => `<span style="color:var(--${v >= 0 ? 'success' : 'danger'})">${v > 0 ? '+' : ''}${formatCurrency(v)}</span>`

  function results() {
    const v = cur(), r = breakEven(v), n = Number(v.actual) || 0
    if (r.units == null) return `<div class="card empty-state" style="padding:32px"><div class="empty-icon">⚖️</div><div class="empty-title">ใส่${v.fixed == null ? 'ค่าใช้จ่ายคงที่' : ''}${v.fixed == null && !(v.gross > 0) ? 'และ' : ''}${!(v.gross > 0) ? 'กำไรต่อคัน' : ''}ก่อน</div><div class="empty-desc">แล้วระบบจะบอกว่าต้องขายกี่คันถึงคุ้มทุน</div></div>`
    const ok = n >= r.units, pct = r.units ? Math.min(100, Math.round(n / r.units * 100)) : 100
    return `<div class="card" style="padding:22px;text-align:center;--tone:var(--${ok ? 'success' : 'warning'})">
        <div style="font-size:0.85rem;color:var(--text-muted)">ต้องขายเดือนละ</div><div style="font-size:3rem;font-weight:900;color:var(--primary);line-height:1.1">${r.units}</div><div style="color:var(--text-muted)">คัน ถึงคุ้มทุน</div>
        <div style="height:12px;background:var(--surface-2);border-radius:6px;overflow:hidden;margin:16px 0 8px"><div style="height:100%;width:${pct}%;background:var(--${ok ? 'success' : 'warning'})"></div></div>
        <div style="font-weight:700">${ok ? `✅ ขายแล้ว ${n} คัน เกินมา ${n - r.units} คัน` : `ขายแล้ว ${n} คัน ขาดอีก ${r.units - n} คัน`}</div>
        <div style="margin-top:8px;font-size:0.9rem">กำไรเดือนนี้ตามค่าที่ใส่ <b>${money(r.profit)}</b></div></div>
      <div class="card" style="padding:14px"><div style="font-weight:700;margin-bottom:6px">ถ้าค่าใช้จ่ายเปลี่ยน</div>
        ${[-20, -10, 10, 20].map(p => { const fx = Math.round(v.fixed * (1 + p / 100)), x = breakEven({ ...v, fixed: fx }); return `<div class="est-row" style="flex-wrap:nowrap;font-size:0.88rem"><span style="flex:1">${p > 0 ? 'เพิ่ม' : 'ลด'} ${Math.abs(p)}% <small style="color:var(--text-muted)">${formatCurrency(fx)}</small></span><span>${x.units} คัน</span><span style="min-width:96px;text-align:right">${money(x.profit)}</span></div>` }).join('')}</div>`
  }
  function endHtml() {
    const e = monthEndProfit(cur(), fc)
    return e ? `<a class="card" data-link href="/analytics/delivery-forecast" style="display:block;padding:14px;color:inherit;text-decoration:none"><div style="font-weight:700">🔮 น่าจะจบเดือนนี้ที่ ${money(e.profit)}</div>
      <div style="font-size:0.84rem;color:var(--text-muted);margin-top:4px;line-height:1.6">คาดว่าส่งมอบได้ ${e.cars} คัน${e.low !== e.high ? ` (ระหว่าง ${e.low} ถึง ${e.high} คัน กำไร ${formatCurrency(e.min)} ถึง ${formatCurrency(e.max)})` : ''}${e.short ? ` ยังขาดอีก ${e.short} คันถึงจะคุ้มทุน` : ' พอคุ้มทุน'} ดูรายคันที่น่าจะส่งทัน ›</div></a>` : ''
  }
  function scenHtml() {
    return scenarios.length ? `<div class="card" style="padding:14px"><div style="display:flex;justify-content:space-between;align-items:center"><b>📌 ที่บันทึกไว้เทียบ</b><button class="btn btn-xs btn-ghost" id="be-clear">ล้าง</button></div>
      ${scenarios.map(s => `<div class="est-row" style="flex-wrap:nowrap;font-size:0.88rem"><span style="flex:1">${escHtml(s.name)}</span><span>คุ้มทุน ${s.units} คัน</span><span style="min-width:96px;text-align:right">${money(s.profit)}</span></div>`).join('')}</div>` : ''
  }
  function draw() { container.querySelector('#be-out').innerHTML = results() + endHtml() + scenHtml(); container.querySelector('#be-clear')?.addEventListener('click', async () => {
    if (!await confirmDialog({ title: 'ล้างรายการเทียบ', message: 'ลบที่บันทึกไว้ทั้งหมด?', confirmText: 'ล้าง', danger: true })) return
    scenarios = []; persist(); draw()
  }) }
  const srcText = k => mine[k] != null ? `แก้เอง${f[k] != null ? ` · ในระบบ ${k === 'actual' ? f[k] + ' คัน' : formatCurrency(f[k])}` : ''}` : SRC[k]

  container.innerHTML = `<div class="page-content animate-slide fx-page">
    <section class="fx-hero fx-compact"><div class="page-header">
      <div><div class="page-title">⚖️ จุดคุ้มทุน</div><div class="page-subtitle">ต้องขายกี่คันต่อเดือนถึงไม่ขาดทุน</div></div>
      <div class="page-actions"><button class="btn btn-primary" id="be-save">📌 บันทึกไว้เทียบ</button><button class="btn btn-secondary" id="be-reset">↩ ใช้ตัวเลขจากระบบ</button></div></div></section>
    <div class="est-grid">
      <div class="card" style="padding:16px;align-self:start;display:flex;flex-direction:column;gap:14px">
        ${FIELDS.map(([k, l]) => `<div class="input-group"><label class="input-label" for="be-${k}">${l}</label><input class="input" id="be-${k}" type="number" inputmode="numeric" value="${cur()[k] ?? ''}"><div id="be-${k}-s" style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;line-height:1.5"></div></div>`).join('')}
      </div>
      <div id="be-out" style="display:flex;flex-direction:column;gap:14px"></div>
    </div></div>`
  const hints = () => FIELDS.forEach(([k]) => { container.querySelector(`#be-${k}-s`).textContent = srcText(k) })
  FIELDS.forEach(([k]) => container.querySelector('#be-' + k).addEventListener('input', e => {
    if (e.target.value === '') delete mine[k]; else mine[k] = Number(e.target.value) || 0
    persist(); hints(); draw()
  }))
  container.querySelector('#be-reset').addEventListener('click', () => { FIELDS.forEach(([k]) => { delete mine[k]; container.querySelector('#be-' + k).value = f[k] ?? '' }); persist(); hints(); draw() })
  container.querySelector('#be-save').addEventListener('click', () => {
    const r = breakEven(cur())
    if (r.units == null) { showToast('❗ ใส่ค่าใช้จ่ายและกำไรต่อคันก่อน', 'error'); return }
    scenarios = [...scenarios, { name: `แบบที่ ${scenarios.length + 1} (${formatDate(todayBangkok())})`, units: r.units, profit: r.profit }].slice(-4)
    persist(); draw(); showToast('📌 บันทึกไว้เทียบแล้ว', 'success')
  })
  hints(); draw()
  loadDeliveryForecast().then(x => { fc = x.fc; if (container.__routerGen === myGen) draw() }).catch(() => {})
}
