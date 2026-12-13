// (v1.0.1657) 🏁 ส่งมอบรายเซลส์ — เซลส์แต่ละคนส่งมอบปีไหน เดือนไหน กี่คัน · Route: /analytics/seller-deliveries
// ตัวเลขจาก utils/sellerDeliveries.js (ฟังก์ชันล้วน มีเทส) · แตะเดือน = ดูรายชื่อรถที่ส่งมอบ
import { listDocs } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { escHtml as esc } from '../../utils/escape.js'
import { dmy } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { sellerDeliveries, deliveredRows, TH_MONTHS, beYear } from '../../utils/sellerDeliveries.js'

const CSS = `
  .sdv-bar { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px; }
  .sdv-bar select { flex:1 1 160px; min-width:0; max-width:320px; }
  .sdv-sum { font-size:0.8rem; color:var(--text-2); margin-bottom:12px; line-height:1.6; }
  .sdv-card { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); padding:14px; margin-bottom:12px; min-width:0; }
  .sdv-h { display:flex; justify-content:space-between; align-items:baseline; gap:8px; flex-wrap:wrap; margin-bottom:10px; }
  .sdv-h b { font-size:0.95rem; overflow-wrap:anywhere; }
  .sdv-h span { font-size:0.8rem; color:var(--text-muted); white-space:nowrap; }
  .sdv-h span strong { color:var(--primary); font-size:1.05rem; font-variant-numeric:tabular-nums; }
  .sdv-y { font-size:0.76rem; font-weight:700; color:var(--text-2); margin:8px 0 6px; display:flex; justify-content:space-between; gap:8px; }
  .sdv-m { display:grid; grid-template-columns:repeat(12,minmax(0,1fr)); gap:5px; }
  .sdv-m button { border:1px solid var(--border-subtle); background:var(--surface-2); border-radius:var(--radius-md); padding:6px 2px; min-width:0; cursor:pointer; color:var(--text); font:inherit; }
  .sdv-m button[disabled] { cursor:default; opacity:.45; }
  .sdv-m button.on { border-color:color-mix(in srgb, var(--primary) 55%, transparent); background:color-mix(in srgb, var(--primary) calc(8% + var(--w) * 30%), var(--surface)); }
  .sdv-m small { display:block; font-size:0.62rem; color:var(--text-muted); white-space:nowrap; }
  .sdv-m em { display:block; font-style:normal; font-weight:800; font-size:0.86rem; font-variant-numeric:tabular-nums; }
  .sdv-team { border-color:color-mix(in srgb, var(--primary) 40%, var(--border)); }
  .sdv-nd { font-size:0.72rem; color:var(--warning); margin-top:6px; }
  .sdv-row { padding:8px 0; border-bottom:1px solid var(--border-subtle); font-size:0.82rem; overflow-wrap:anywhere; }
  .sdv-row:last-child { border-bottom:0; }
  .sdv-row small { color:var(--text-muted); }
  @media (max-width: 900px) { .sdv-m { grid-template-columns:repeat(6,minmax(0,1fr)); } }
  @media (max-width: 400px) { .sdv-m { grid-template-columns:repeat(4,minmax(0,1fr)); } .sdv-card { padding:11px; } }
`
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const lsSet = (k, v) => { try { localStorage.setItem(k, v) } catch {} }

export default async function SellerDeliveriesPage(container) {
  const myGen = container.__routerGen
  container.innerHTML = `<div class="page-content animate-slide fx-page"><style>${CSS}</style>
    <section class="fx-hero fx-compact">
    <div class="page-header"><div><div class="page-title">🏁 ส่งมอบรายเซลส์</div>
      <div class="page-subtitle">เซลส์แต่ละคนส่งมอบปีไหน เดือนไหน กี่คัน · แตะเดือนเพื่อดูรายชื่อรถ</div></div></div>
    </section>
    <div class="sdv-bar"><select class="input" id="sdv-who" aria-label="เซลส์"></select><select class="input" id="sdv-year" aria-label="ปี"></select></div>
    <div id="sdv-body"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังนับยอดส่งมอบ...</div></div></div></div>`
  const $ = s => container.querySelector(s)
  const alive = () => container.__routerGen === myGen && container.isConnected
  const [scope, all] = await Promise.all([
    getVisibilityScope().catch(() => null),
    listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 5000).catch(() => null),
  ])
  if (!alive()) return
  if (!all) { $('#sdv-body').innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">อ่านใบจองไม่ได้ ลองรีเฟรชอีกครั้ง</div></div>'; return }
  const bookings = all.filter(b => scopeIncludesRecord(scope, b.salesName, b))
  const data = sellerDeliveries(bookings)
  let who = lsGet('sdv-who', ''), year = lsGet('sdv-year', '')
  if (who && !data.sellers.some(s => s.key === who)) who = ''
  if (year && !data.years.includes(+year)) year = ''
  if (data.sellers.length === 1) who = data.sellers[0].key
  $('#sdv-who').innerHTML = (data.sellers.length > 1 ? `<option value="">👥 ทุกคน (${data.sellers.length} คน)</option>` : '') +
    data.sellers.map(s => `<option value="${esc(s.key)}">${esc(s.name)} · ${s.total} คัน</option>`).join('')
  $('#sdv-year').innerHTML = `<option value="">📅 ทุกปี</option>` + data.years.map(y => `<option value="${y}">ปี ${beYear(y)}</option>`).join('')
  $('#sdv-who').value = who; $('#sdv-year').value = year

  const yearBlock = (s, y) => {
    const yr = s.years[y]
    const max = Math.max(1, ...yr.months)
    return `<div class="sdv-y"><span>ปี ${beYear(y)}</span><span>${yr.total} คัน</span></div><div class="sdv-m">${yr.months.map((n, i) =>
      `<button type="button" class="${n ? 'on' : ''}" style="--w:${(n / max).toFixed(2)}" ${n ? '' : 'disabled'} data-k="${esc(s.key)}" data-y="${y}" data-m="${i}" aria-label="${TH_MONTHS[i]} ${beYear(y)} ${n} คัน"><small>${TH_MONTHS[i]}</small><em>${n || '–'}</em></button>`).join('')}</div>`
  }
  const render = () => {
    if (!data.total) { $('#sdv-body').innerHTML = '<div class="empty-state"><div class="empty-icon">🚗</div><div class="empty-title">ยังไม่มีใบจองที่สถานะส่งมอบแล้ว</div></div>'; return }
    const list = who ? data.sellers.filter(s => s.key === who) : data.sellers
    const yNum = year ? +year : null
    const cnt = s => (yNum ? s.years[yNum]?.total || 0 : s.total)
    const shown = list.filter(s => cnt(s) > 0)
    const sum = shown.reduce((n, s) => n + cnt(s), 0)
    let html = `<div class="sdv-sum">${who ? esc(list[0]?.name || '') : `ทุกคน ${shown.length} คน`} ส่งมอบ${yNum ? `ปี ${beYear(yNum)}` : 'ทั้งหมด'} <b>${sum}</b> คัน${!yNum && data.noDate && !who ? ` · ไม่มีวันที่ส่งมอบ ${data.noDate} คัน (ไม่นับเข้าเดือนไหน)` : ''}</div>`
    if (!shown.length) html += `<div class="empty-state"><div class="empty-icon">🚗</div><div class="empty-title">ไม่มีการส่งมอบ${yNum ? `ในปี ${beYear(yNum)}` : ''}</div></div>`
    // (v1.0.1676) รวมทั้งทีม — ทุกคนรวมกันรายเดือน (แตะเดือน = รถทุกคันของเดือนนั้น)
    if (!who && shown.length > 1) {
      const team = { key: '__all', name: 'รวมทุกคน', years: {} }
      for (const x of shown) for (const [y, yr] of Object.entries(x.years)) {
        const t = team.years[y] || (team.years[y] = { months: Array(12).fill(0), total: 0 })
        yr.months.forEach((n, i) => { t.months[i] += n }); t.total += yr.total
      }
      const ys = (yNum ? [yNum] : Object.keys(team.years).map(Number).sort((a, b) => b - a)).filter(y => team.years[y])
      html += `<div class="sdv-card sdv-team"><div class="sdv-h"><b>👥 รวมทุกคน</b><span><strong>${sum}</strong> คัน</span></div>${ys.map(y => yearBlock(team, y)).join('')}</div>`
    }
    html += shown.map(s => {
      const ys = (yNum ? [yNum] : Object.keys(s.years).map(Number).sort((a, b) => b - a)).filter(y => s.years[y])
      return `<div class="sdv-card"><div class="sdv-h"><b>👤 ${esc(s.name)}</b><span><strong>${cnt(s)}</strong> คัน</span></div>
        ${ys.map(y => yearBlock(s, y)).join('')}
        ${!yNum && s.noDate ? `<div class="sdv-nd">⚠️ ไม่มีวันที่ส่งมอบ ${s.noDate} คัน</div>` : ''}</div>`
    }).join('')
    $('#sdv-body').innerHTML = html
  }
  render()
  $('#sdv-who').addEventListener('change', e => { who = e.target.value; lsSet('sdv-who', who); render() })
  $('#sdv-year').addEventListener('change', e => { year = e.target.value; lsSet('sdv-year', year); render() })
  $('#sdv-body').addEventListener('click', e => {
    const btn = e.target.closest('.sdv-m button[data-m]')
    if (!btn || btn.disabled) return
    const teamAll = btn.dataset.k === '__all'
    const s = teamAll ? { key: '__all', name: 'รวมทุกคน' } : data.sellers.find(x => x.key === btn.dataset.k)
    const y = +btn.dataset.y, m = +btn.dataset.m
    const rows = deliveredRows(bookings, { seller: teamAll || s?.key === '—' ? '' : s?.name, year: y, month: m }).filter(r => (s?.key === '—' ? !String(r.b.salesName || '').trim() : true))
    openModal({
      title: `🚗 ${esc(s?.name || '')} · ${TH_MONTHS[m]} ${beYear(y)} · ${rows.length} คัน`,
      body: rows.map(({ b, day }) => {
        const car = [b.brand, b.model].filter(Boolean).join(' ').trim() || String(b.carModel || '').trim()
        return `<div class="sdv-row"><b>${esc(String(b.custName || b.customerName || 'ลูกค้า').trim())}</b>${car ? ` · ${esc(car)}` : ''}<br><small>ส่งมอบ ${dmy(day)}${b.bookingNo ? ` · ${esc(b.bookingNo)}` : ''}${teamAll && b.salesName ? ` · 👤 ${esc(String(b.salesName).trim())}` : ''}</small></div>`
      }).join('') || '<div class="sdv-row">ไม่มีรายการ</div>',
    })
  })
}
