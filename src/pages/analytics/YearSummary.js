// (v1.0.2428) 🎆 สรุปทั้งปี — ส่งมอบ/จอง/ถอน ทั้งปี เทียบปีก่อน · เดือนที่ขายดีสุด · อันดับเซลส์ รุ่น สี
// Route: /analytics/year-summary (?y=YYYY) · ตัวเลขจาก utils/yearSummary.js (สูตรเดียวกับหน้าภาพรวม) · ปุ่มคัดลอกส่งกลุ่มทีม
import { listDocs, readDoc, listLive } from '../../core/db.js'
import { targetFor, SALES_TARGETS_COLLECTION } from '../../utils/salesTargets.js'
import { navigate } from '../../core/router.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { escHtml as esc } from '../../utils/escape.js'
import { todayBangkok } from '../../utils/format.js'
import { copyText } from '../../utils/copyText.js'
import { hrYearSummary } from '../../utils/hrYear.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { SHOWROOM_DEFAULT } from '../../utils/showroomDefault.js'
import { yearSummary, yearSummaryText, yearSummaryDefault, yearTargetProgress, TH_M } from '../../utils/yearSummary.js'

const CSS = `
  .ys-chips { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:14px; }
  .ys-hero { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; margin-bottom:14px; }
  .ys-k { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); padding:14px; min-width:0; }
  .ys-k small { display:block; font-size:0.74rem; color:var(--text-muted); }
  .ys-k b { display:block; font-size:1.6rem; font-weight:800; font-variant-numeric:tabular-nums; line-height:1.2; margin:4px 0 2px; overflow-wrap:anywhere; }
  .ys-k span { font-size:0.72rem; color:var(--text-2); }
  .ys-up { color:var(--success) !important; font-weight:700; } .ys-dn { color:var(--danger) !important; font-weight:700; }
  .ys-card { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); padding:14px; margin-bottom:12px; min-width:0; }
  .ys-card h3 { font-size:0.9rem; margin:0 0 10px; }
  .ys-bars { display:grid; grid-template-columns:repeat(12,minmax(0,1fr)); gap:6px; align-items:end; height:150px; }
  .ys-bar { display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%; min-width:0; }
  .ys-bar i { display:block; width:100%; max-width:34px; border-radius:6px 6px 2px 2px; background:linear-gradient(180deg, var(--primary), color-mix(in srgb, var(--primary) 55%, transparent)); min-height:3px; }
  .ys-bar.best i { background:linear-gradient(180deg, var(--success), color-mix(in srgb, var(--success) 55%, transparent)); }
  .ys-bar.fut i { background:var(--border); }
  .ys-bar em { font-style:normal; font-size:0.72rem; font-weight:700; font-variant-numeric:tabular-nums; margin-bottom:2px; }
  .ys-bar small { font-size:0.62rem; color:var(--text-muted); margin-top:4px; white-space:nowrap; }
  .ys-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
  .ys-row { display:flex; justify-content:space-between; gap:8px; padding:7px 0; border-bottom:1px solid var(--border-subtle); font-size:0.84rem; }
  .ys-row:last-child { border-bottom:0; }
  .ys-row b { overflow-wrap:anywhere; min-width:0; }
  .ys-row span { color:var(--text-2); white-space:nowrap; font-variant-numeric:tabular-nums; }
  .ys-row > span:only-child { white-space:normal; }
  .ys-gh { display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:0.86rem; margin-bottom:8px; }
  .ys-gh > span { color:var(--text-2); font-size:0.8rem; }
  .ys-track { position:relative; height:12px; border-radius:99px; background:var(--surface-2); border:1px solid var(--border-subtle); }
  .ys-track i { position:absolute; inset:0 auto 0 0; border-radius:99px; background:linear-gradient(90deg, var(--primary), var(--success)); }
  .ys-track u { position:absolute; top:-4px; bottom:-4px; width:2px; background:var(--warning); text-decoration:none; }
  .ys-acts { display:flex; gap:8px; flex-wrap:wrap; margin:4px 0 14px; }
  @media (max-width: 900px) { .ys-hero { grid-template-columns:repeat(2,minmax(0,1fr)); } .ys-grid { grid-template-columns:1fr; } }
  @media (max-width: 520px) { .ys-bars { grid-template-columns:repeat(6,minmax(0,1fr)); height:auto; row-gap:12px; } .ys-bar { height:90px; } .ys-k b { font-size:1.35rem; } }
`
const baht = n => n >= 1e6 ? `฿${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} ล้าน` : '฿' + Math.round(n).toLocaleString('en-US')

export default async function YearSummaryPage(container) {
  const myGen = container.__routerGen
  const today = todayBangkok()
  const nowY = Number(today.slice(0, 4))
  const qy = Number(new URLSearchParams(location.search).get('y'))
  let year = qy >= 2000 && qy <= nowY ? qy : yearSummaryDefault(today)
  container.innerHTML = `<div class="page-content animate-slide fx-page"><style>${CSS}</style>
    <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🎆 สรุปทั้งปี</div>
      <div class="page-subtitle">ส่งมอบ จอง ถอน ทั้งปีจากใบจองจริง · เทียบปีก่อน · ใครขายดี รุ่นไหนขายดี</div></div></div></section>
    <div id="ys-body"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังรวมยอดทั้งปี...</div></div></div></div>`
  const $ = s => container.querySelector(s)
  const alive = () => container.__routerGen === myGen && container.isConnected
  const [scope, all] = await Promise.all([
    getVisibilityScope().catch(() => null),
    listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 5000).catch(() => null),
  ])
  if (!alive()) return
  if (!all) { $('#ys-body').innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">อ่านใบจองไม่ได้ ลองรีเฟรชอีกครั้ง</div></div>'; return }
  const bookings = all.filter(b => scopeIncludesRecord(scope, b.salesName, b))
  const years = [...new Set(bookings.map(b => Number(String(b.bookingDate || '').slice(0, 4))).filter(y => y >= 2000 && y <= nowY))]
  if (!years.includes(nowY)) years.push(nowY)
  if (!years.includes(year)) years.push(year)
  years.sort((a, b) => b - a)
  const shop = [SHOWROOM_DEFAULT.brand, SHOWROOM_DEFAULT.slogan].filter(Boolean).join(' ')

  const budgets = {}
  const loadBudget = async y => {
    if (!(y in budgets)) budgets[y] = (await listDocs('sales_budgets', [['year', '==', y], ...companyScopeFilters()], 'createdAt', 'asc', 5).catch(() => [])).find(d => Number(d.year) === y) || null
    return budgets[y]
  }
  // (v1.0.2440) เป้ารายเซลส์ทั้งปี = ผลรวมเป้ารายเดือน (sales_targets/{YYYY-MM}) ของเดือนที่ผ่านมา/ทั้งปี
  const sellerGoals = {}
  const loadSellerGoals = async (y, span) => {
    const key = `${y}:${span}`
    if (!(key in sellerGoals)) {
      const docs = await Promise.all(Array.from({ length: span }, (_, i) => readDoc(SALES_TARGETS_COLLECTION, `${y}-${String(i + 1).padStart(2, '0')}`).catch(() => null)))
      sellerGoals[key] = docs.filter(d => d?.targets && Object.keys(d.targets).length)
    }
    return sellerGoals[key]
  }
  const render = async () => {
    const budget = await loadBudget(year)
    if (!alive()) return
    const s = yearSummary(bookings, year, today)
    const tp = yearTargetProgress(budget, s)
    const goalDocs = s.span ? await loadSellerGoals(year, s.span) : []
    if (!alive()) return
    const goalOf = name => goalDocs.reduce((t, d) => t + targetFor(d.targets, name), 0)
    const be = year + 543
    const chips = `<div class="ys-chips">${years.slice(0, 6).map(y => `<button class="btn btn-xs ${y === year ? 'btn-primary' : 'btn-secondary'} ys-y" data-y="${y}">ปี ${y + 543}${y === nowY ? ' (ปีนี้)' : ''}</button>`).join('')}</div>`
    if (!s.booked && !s.delivered) {
      $('#ys-body').innerHTML = chips + `<div class="empty-state"><div class="empty-icon">📭</div><div class="empty-title">ปี ${be} ยังไม่มีใบจองหรือการส่งมอบ</div>${year === nowY && years.includes(nowY - 1) ? `<button class="btn btn-primary ys-y" data-y="${nowY - 1}" style="margin-top:10px">ดูปี ${be - 1}</button>` : ''}</div>`
      bind(s); return
    }
    const cmpTxt = (a, b) => !s.hasPrev ? `<span>${s.partial ? 'ช่วงเดียวกัน' : ''}ปี ${be - 1} ยังไม่มีข้อมูล</span>` : b ? `<span class="${a >= b ? 'ys-up' : 'ys-dn'}">${a >= b ? '▲' : '▼'} ${Math.abs(Math.round((a - b) / b * 100))}%</span> <span>จาก ${b}${s.partial ? ' ช่วงเดียวกัน' : ''}</span>` : `<span>ปี ${be - 1}: 0</span>`
    const max = Math.max(1, ...s.perMonth.map(r => r.delivered))
    const list = (rows, f, empty) => rows.length ? rows.map(f).join('') : `<div class="ys-row"><span>${empty}</span></div>`
    $('#ys-body').innerHTML = chips + `
      <div class="ys-hero">
        <div class="ys-k"><small>🚗 ส่งมอบ${s.partial ? ' (ถึงวันนี้)' : 'ทั้งปี'}</small><b>${s.delivered} คัน</b>${cmpTxt(s.delivered, s.prev.delivered)}</div>
        <div class="ys-k"><small>📝 จองใหม่</small><b>${s.booked} ใบ</b>${cmpTxt(s.booked, s.prev.booked)}</div>
        <div class="ys-k"><small>💵 มูลค่ารถที่ส่งมอบ</small><b>${baht(s.deliveredValue)}</b><span>ราคารถตามใบจอง</span></div>
        <div class="ys-k"><small>🏅 เดือนที่ขายดีสุด</small><b>${s.best ? TH_M[s.best.i] : '—'}</b><span>${s.best ? `ส่งมอบ ${s.best.delivered} · จอง ${s.best.booked}` : 'ยังไม่มียอด'}${s.withdrawn ? ` · ทั้งปีถอน ${s.withdrawn}` : ''}</span></div>
      </div>
      ${tp ? `<div class="ys-card ys-goal"><div class="ys-gh"><b>🎯 เป้าปี ${be}: ส่งมอบ ${tp.done} / ${tp.total} คัน (${tp.pct}%)</b><span>${s.partial ? (tp.ahead >= 0 ? `<span class="ys-up">นำแผน ${tp.ahead} คัน</span>` : `<span class="ys-dn">ตามหลังแผน ${-tp.ahead} คัน</span>`) + ` · แผนถึงวันนี้ ${tp.toDate} คัน` : tp.done >= tp.total ? '<span class="ys-up">ถึงเป้าแล้ว 🎉</span>' : `ขาด ${tp.left} คัน`}</span></div><div class="ys-track"><i style="width:${Math.min(100, tp.pct)}%"></i>${s.partial && tp.total ? `<u style="left:${Math.min(100, Math.round(tp.toDate / tp.total * 100))}%" title="แผนถึงวันนี้"></u>` : ''}</div></div>` : ''}
      <div class="ys-acts">
        <button class="btn btn-primary" id="ys-copy">📋 คัดลอกสรุปส่งกลุ่มทีม</button>
        ${(() => { const ty = s.partial && Number(today.slice(5, 7)) < 10 ? year : year + 1; return `<button class="btn btn-secondary" data-nav="/finance/sales-budget?y=${ty}">🎯 ${ty === year && tp ? 'ดู/แก้' : 'ตั้ง'}เป้าปี ${ty + 543}</button>` })()}
        <button class="btn btn-secondary" data-nav="/analytics/seller-deliveries">🏁 ส่งมอบรายเซลส์</button>
      </div>
      ${s.carry.n ? `<div class="ys-card ys-carry"><div class="ys-gh"><b>📦 จองปี ${be} ยังรอส่งมอบ ${s.carry.n} คัน${s.partial ? '' : ` — ยกไปปี ${be + 1}`}</b><button class="btn btn-xs btn-secondary" data-nav="/crm/bookings">ดูใบจอง</button></div><div style="font-size:0.8rem;color:var(--text-muted);margin-top:4px">${s.carry.models.slice(0, 4).map(m => `${esc(m.name)} ${m.n}`).join(' · ')}${s.carry.value ? ` · มูลค่า ${baht(s.carry.value)}` : ''}</div></div>` : ''}
      <div class="ys-card"><h3>📅 ส่งมอบรายเดือน ปี ${be}</h3><div class="ys-bars">${s.perMonth.map(r => `<div class="ys-bar${r.future ? ' fut' : ''}${s.best && r.i === s.best.i ? ' best' : ''}" title="${TH_M[r.i]}: ส่งมอบ ${r.delivered} · จอง ${r.booked}"><em>${r.future || !r.delivered ? '' : r.delivered}</em><i style="height:${r.future ? 3 : Math.max(3, Math.round(r.delivered / max * 100))}%"></i><small>${TH_M[r.i]}</small></div>`).join('')}</div></div>
      <div class="ys-grid">
        <div class="ys-card"><h3>🏆 เซลส์</h3>${list(s.board.slice(0, 10), (r, i) => { const g = goalOf(r.name); return `<div class="ys-row"><b>${i + 1}. ${esc(r.name)}</b><span>ส่งมอบ ${r.delivered}${g ? `<span class="${r.delivered >= g ? 'ys-up' : ''}">/${g}</span>` : ''} · จอง ${r.booked}</span></div>` }, 'ยังไม่มี')}${goalDocs.length ? `<div style="font-size:0.7rem;color:var(--text-muted);margin-top:6px">/เป้า = รวมเป้ารายเดือน ${goalDocs.length} เดือนที่ตั้งไว้${s.partial ? ' (ถึงเดือนนี้)' : ''}</div>` : ''}</div>
        <div class="ys-card"><h3>🚘 รุ่นขายดี</h3>${list(s.models, (r, i) => `<div class="ys-row"><b>${i + 1}. ${esc(r.name)}</b><span>จอง ${r.booked} · ส่ง ${r.delivered}</span></div>`, 'ยังไม่มี')}</div>
        <div class="ys-card"><h3>🎨 สีขายดี</h3>${s.colors.every(r => r.name === 'ไม่ระบุสี') ? '<div class="ys-row"><span>ใบจองยังไม่ได้ใส่สีรถ — ใส่สีในใบจองแล้วจะจัดอันดับให้</span></div>' : list(s.colors.filter(r => r.name !== 'ไม่ระบุสี'), (r, i) => `<div class="ys-row"><b>${i + 1}. ${esc(r.name)}</b><span>จอง ${r.booked} · ส่ง ${r.delivered}</span></div>`, 'ยังไม่มี')}</div>
      </div>
      <div id="ys-hr"></div>`
    bind(s, tp)
    loadHr(year)
  }
  // (v1.0.3052) 👥 คนและค่าจ้างทั้งปี — เฉพาะผู้บริหาร/ผู้จัดการ (อ่านเงินเดือนไม่ได้ = ไม่แสดง)
  const hrCache = {}
  async function loadHr(y) {
    if (!isManagerRole()) return
    try {
      if (!(y in hrCache)) {
        const [staff, off, pay, ot, lv] = await Promise.all([
          listDocs('staff', companyScopeFilters(), 'startDate', 'asc', 1000),
          listLive('offboarding_staff', companyScopeFilters(), 'lastDay', 'desc', 500).catch(() => []),
          listDocs('payroll_records', [['month', '>=', `${y}-01`], ['month', '<=', `${y}-12`]], 'month', 'asc', 3000),
          listLive('overtime_records', companyScopeFilters(), 'date', 'desc', 3000).catch(() => []),
          listLive('leave_requests', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => []),
        ])
        hrCache[y] = hrYearSummary({ staff, offboarding: off, payroll: pay, overtime: ot, leaves: lv, year: y })
      }
      const h = hrCache[y], el = container.querySelector('#ys-hr')
      if (!el || y !== year || (!h.months && !h.headcount)) return
      const baht = v => '฿' + Math.round(v).toLocaleString('en-US')
      const lvTxt = [['sick', 'ป่วย'], ['personal', 'กิจ'], ['annual', 'พักร้อน']].filter(([k]) => h.leave[k]).map(([k, t]) => `${t} ${h.leave[k]}`).join(' · ')
      el.innerHTML = `<div class="ys-card"><h3>👥 คนและค่าจ้าง ปี ${y + 543}</h3>
        <div class="ys-row"><b>พนักงานสิ้นปี</b><span>${h.headcount} คน · เข้าใหม่ ${h.joined} · ลาออก ${h.left}</span></div>
        ${h.months ? `<div class="ys-row"><b>ค่าจ้างที่จ่าย (${h.months} เดือน)</b><span>${baht(h.wages)}</span></div>
        <div class="ys-row"><b>ประกันสังคมส่วนบริษัท</b><span>${baht(h.ssoEmployer)}</span></div>
        ${h.ewfEmployer ? `<div class="ys-row"><b>กองทุนสงเคราะห์ส่วนบริษัท</b><span>${baht(h.ewfEmployer)}</span></div>` : ''}
        <div class="ys-row"><b>รวมต้นทุนค่าจ้าง</b><span><b>${baht(h.cost)}</b></span></div>` : '<div class="ys-row"><span>ยังไม่มีเงินเดือนที่กดจ่ายในปีนี้</span></div>'}
        ${h.otHours ? `<div class="ys-row"><b>OT</b><span>${h.otHours.toLocaleString('en-US')} ชม.</span></div>` : ''}
        ${lvTxt ? `<div class="ys-row"><b>วันลา (อนุมัติแล้ว)</b><span>${lvTxt} วัน</span></div>` : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn btn-xs btn-secondary" data-nav2="/finance/payroll">💰 เงินเดือน</button><button class="btn btn-xs btn-secondary" data-nav2="/hr">👥 HR</button></div></div>`
      el.querySelectorAll('[data-nav2]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.nav2)))
    } catch {}
  }
  function bind(s, tp) {
    container.querySelectorAll('.ys-y').forEach(b => b.addEventListener('click', () => {
      year = Number(b.dataset.y)
      try { history.replaceState(history.state, '', `/analytics/year-summary?y=${year}`) } catch {}
      render()
    }))
    container.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.nav)))
    $('#ys-copy')?.addEventListener('click', () => copyText(yearSummaryText(s, { shop, tp })))
  }
  render()
}
