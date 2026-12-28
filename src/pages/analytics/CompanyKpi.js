/**
 * Company KPI — ตัวชี้วัดทั้งร้านในหน้าเดียว
 * Route: /analytics/kpi
 *
 * (v1.0.3283) ผลจริงครบทุกหมวด (เดิมมีของจริง 2 จาก 6 หมวด ที่เหลือเป็น "เป้าอ้างอิง" ที่ระบบคิดให้เอง เช่น กำไร 15% ลูกค้าใหม่ 500 ราย)
 * เป้าร้านตั้งเอง และยอดสะสมเทียบกับที่ควรได้ถึงวันนี้ ต้นเดือนจะได้ไม่ขึ้นแดงทั้งหน้า
 */
import { todayBangkok } from '../../utils/format.js'
import { showToast } from '../../core/store.js'
import { exportToExcel } from '../../utils/importExport.js'
import { getSalesData, listLive, readDoc, setDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { loadSalesBudget } from '../../utils/salesBudget.js'
import { listVoices } from '../../utils/voiceLoad.js'
import { loadDebts } from '../../utils/debtLoad.js'
import { openModal } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'
import { KPI_GROUPS, ALL_KPIS, kpiPeriods, kpiActuals, kpiTarget, kpiScore, avgOf, kpiText, elapsed } from '../../utils/companyKpi.js'

const tone = s => s == null ? 'text-muted' : s >= 90 ? 'success' : s >= 70 ? 'warning' : 'danger'
const word = s => s == null ? '' : s >= 110 ? 'เกินเป้า' : s >= 90 ? 'ตามเป้า' : s >= 70 ? 'ใกล้เป้า' : 'ต่ำกว่าเป้า'

export default async function CompanyKpiPage(container) {
  const myGen = container.__routerGen
  const today = todayBangkok(), periods = kpiPeriods(today)
  let period = periods[0]
  const cs = companyScopeFilters(), safe = p => p.catch(() => [])
  const [sales, bookings, customers, jobs, voices, attendance, debts, own, b0, b1] = await Promise.all([
    safe(getSalesData()), safe(listLive('bookings', cs, 'createdAt', 'desc', 5000)), safe(listLive('customers', cs, 'createdAt', 'desc', 5000)),
    safe(listLive('job_cards', cs, 'createdAt', 'desc', 5000)), safe(listVoices()), safe(listLive('attendance', [], 'date', 'desc', 5000)),
    safe(loadDebts()), readDoc('service_settings', 'kpi').catch(() => null), loadSalesBudget(+today.slice(0, 4)), loadSalesBudget(+today.slice(0, 4) - 1),
  ])
  if (container.__routerGen !== myGen) return
  const data = { sales, bookings, customers, jobs, voices, attendance, debts }
  let targets = own || {}

  function build() {
    const act = kpiActuals(data, period, today), budget = period.year === +today.slice(0, 4) ? b0 : b1
    return KPI_GROUPS.map(g => {
      const rows = g.kpis.map(k => { const t = kpiTarget(k, period, { budget, own: targets }, today); return { k, actual: act[k.key], t, score: kpiScore(k, act[k.key], t) } })
      return { ...g, rows, score: avgOf(rows.map(r => r.score)) }
    })
  }

  function render() {
    const groups = build(), scores = groups.flatMap(g => g.rows.map(r => r.score)), all = avgOf(scores)
    const set = scores.filter(s => s != null).length, part = elapsed(period, today)
    const behind = groups.flatMap(g => g.rows.filter(r => r.score != null && r.score < 90).map(r => ({ ...r, g }))).sort((a, b) => a.score - b.score)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
          <div class="page-header">
            <div>
              <div class="page-title">🎯 ตัวชี้วัดของร้าน</div>
              <div class="page-subtitle">ผลจริงทุกแผนก เทียบกับเป้าที่ร้านตั้งเอง</div>
            </div>
            <div class="page-actions">
              <button class="btn btn-primary" id="kpi-set">⚙ ตั้งเป้า</button>
              <button class="btn btn-secondary" id="kpi-export">📥 ส่งออก</button>
            </div>
          </div>
        </section>
        <div class="kpi-chips" role="group" aria-label="เลือกช่วงเวลา" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">
          ${periods.map(p => `<button class="btn btn-sm ${p.id === period.id ? 'btn-primary' : 'btn-secondary'}" data-p="${p.id}" aria-pressed="${p.id === period.id}">${p.label}</button>`).join('')}
        </div>
        <div class="card" style="padding:16px;margin-bottom:14px;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
          <div style="font-size:2.4rem;font-weight:900;line-height:1;color:var(--${tone(all)})">${all == null ? '—' : all + '%'}</div>
          <div style="flex:1;min-width:min(220px,100%)">
            <div style="font-weight:700">${all == null ? 'ยังไม่ได้ตั้งเป้า จึงยังไม่มีคะแนน' : `คะแนนรวมจาก ${set} ข้อที่ตั้งเป้าแล้ว`}</div>
            <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px">${all == null ? 'กด ⚙ ตั้งเป้า ใส่เฉพาะข้อที่อยากตาม ส่วนเป้ายอดขายดึงจากหน้าเป้ายอดขาย' : part < 1 ? `ผ่านไปแล้ว ${Math.round(part * 100)}% ของช่วงนี้ ยอดสะสมจึงเทียบกับที่ควรได้ถึงวันนี้` : 'จบช่วงแล้ว เทียบกับเป้าเต็ม'}</div>
            ${behind.length ? `<div style="font-size:0.82rem;margin-top:8px">ควรดูก่อน: ${behind.slice(0, 3).map(r => `<a href="${r.g.path}" style="color:var(--${tone(r.score)});font-weight:700">${r.k.name} ${r.score}%</a>`).join(' · ')}</div>` : ''}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:12px">
          ${groups.map(g => `<section class="card" style="padding:14px 16px;--tone:var(--${g.color})">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
              <a href="${g.path}" style="font-weight:800;color:inherit;text-decoration:none">${g.icon} ${g.label}</a>
              ${g.score == null ? '' : `<span class="badge badge-${tone(g.score)}">${g.score}%</span>`}
            </div>
            ${g.rows.map(row).join('')}
          </section>`).join('')}
        </div>
      </div>`
    container.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { period = periods.find(p => p.id === b.dataset.p); render() }))
    container.querySelector('#kpi-set').addEventListener('click', askTargets)
    container.querySelector('#kpi-export').addEventListener('click', () => {
      exportToExcel(groups.flatMap(g => g.rows.map(r => ({ แผนก: g.label, ตัวชี้วัด: r.k.name, หน่วย: r.k.unit, ผลจริง: r.actual ?? '', เป้าเต็มช่วง: r.t?.full ?? '', ควรได้ถึงวันนี้: r.t ? Math.round(r.t.now * 10) / 10 : '', 'ทำได้ %': r.score ?? '' }))), `ตัวชี้วัด_${period.label.replace(/[ /]+/g, '_')}`)
      showToast('📥 ส่งออกแล้ว', 'success')
    })
  }

  function row({ k, actual, t, score }) {
    const now = t && k.sum && Math.round(t.now) !== Math.round(t.full)
    return `<div style="padding:9px 0;border-top:1px solid var(--border)">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:baseline">
        <span style="font-size:0.83rem">${k.name}${k.hint ? `<span style="display:block;font-size:0.7rem;color:var(--text-muted)">${k.hint}</span>` : ''}</span>
        <b style="font-size:0.95rem;white-space:nowrap">${kpiText(k, actual)}</b>
      </div>
      ${t ? `<div style="height:5px;background:var(--surface-2);border-radius:3px;overflow:hidden;margin:6px 0 4px"><div style="height:100%;width:${Math.min(100, score || 0)}%;background:var(--${tone(score)})"></div></div>
        <div style="display:flex;justify-content:space-between;gap:8px;font-size:0.72rem;color:var(--text-muted)"><span>${k.low ? 'ไม่เกิน' : 'เป้า'} ${escHtml(kpiText(k, k.sum ? Math.round(t.full) : t.full))}${now ? ` · ถึงวันนี้ควรได้ ${escHtml(kpiText(k, Math.round(t.now)))}` : ''}</span><b style="color:var(--${tone(score)});white-space:nowrap">${score == null ? '' : `${word(score)} ${score}%`}</b></div>` : ''}
    </div>`
  }

  function askTargets() {
    const list = KPI_GROUPS.map(g => ({ g, ks: g.kpis.filter(k => !k.budget) })).filter(x => x.ks.length)
    const { el, close } = openModal({
      title: '⚙ ตั้งเป้าของร้าน', size: 'md',
      body: `<div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px">ใส่เฉพาะข้อที่อยากตาม เว้นว่างได้ · ข้อที่เป็นยอดสะสมให้ใส่เป้าต่อเดือน ระบบคูณตามช่วงให้ · เป้ารถและยอดขายตั้งที่ <a href="/finance/sales-budget">หน้าเป้ายอดขาย</a></div>
        ${list.map(({ g, ks }) => `<div style="font-weight:700;margin:12px 0 6px">${g.icon} ${g.label}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(210px,100%),1fr));gap:10px">
          ${ks.map(k => `<label class="input-group" style="margin:0"><span class="input-label">${k.name} (${k.unit}${k.sum ? 'ต่อเดือน' : k.low ? ' ไม่เกิน' : ''})</span><input type="number" min="0" step="any" class="input" data-k="${k.key}" value="${Number(targets[k.key]) > 0 ? Number(targets[k.key]) : ''}" placeholder="ยังไม่ตั้ง"></label>`).join('')}</div>`).join('')}`,
      footer: '<button class="btn btn-secondary" id="kt-c">ยกเลิก</button><button class="btn btn-primary" id="kt-s">💾 บันทึก</button>',
    })
    el.querySelector('#kt-c').addEventListener('click', close)
    el.querySelector('#kt-s').addEventListener('click', async () => {
      const out = {}
      for (const i of el.querySelectorAll('[data-k]')) {
        const k = ALL_KPIS.find(x => x.key === i.dataset.k), v = i.value.trim() === '' ? null : Number(i.value)
        const max = k.max || (k.unit === '%' ? 100 : Infinity)
        if (v != null && !(v > 0 && v <= max)) { i.focus(); return showToast(`❗ ${k.name}: ใส่ตัวเลขมากกว่า 0${max < Infinity ? ` และไม่เกิน ${max}` : ''}`, 'error') }
        out[k.key] = v
      }
      try { await setDocData('service_settings', 'kpi', out) } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
      targets = { ...targets, ...out }; close(); showToast('✅ ตั้งเป้าแล้ว', 'success'); render()
    })
  }

  render()
}
