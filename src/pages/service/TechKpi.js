/**
 * ผลงานช่างรายคน — /service/tech-kpi
 * (v1.0.3299) เขียนใหม่ให้ดูจากใบงานจริงล้วน ๆ (utils/techFacts.js) ไม่มีเกรดที่คิดจากจำนวนงานอย่างเดียว
 */
import { formatCurrency, formatDate, monthBangkok } from '../../utils/format.js'
import { listAllDocs, listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { exportToExcel } from '../../utils/importExport.js'
import { kpi } from '../../utils/kpiCard.js'
import { openModal } from '../../utils/modal.js'
import { BACK_DAYS, NO_TECH, spanText, techFacts, techTrend } from '../../utils/techFacts.js'

const MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const carText = j => [j.plate, j.model].filter(Boolean).map(escHtml).join(' · ') || 'ไม่ระบุรถ'
const starText = n => n == null ? '—' : `${n.toFixed(1)}/5`

export default async function TechKpiPage(container) {
  const myGen = container.__routerGen
  let month = monthBangkok(), jobs = null, csat = []

  function detail(t) {
    const trend = techTrend(jobs, t.name, month), top = Math.max(1, ...trend.map(x => x.n))
    const list = (title, rows) => rows.length ? `<div style="font-weight:700;font-size:0.85rem;margin:16px 0 6px">${title}</div>${rows.slice(0, 30).join('')}${rows.length > 30 ? `<div style="font-size:0.75rem;color:var(--text-muted);padding-top:6px">และอีก ${rows.length - 30} งาน</div>` : ''}` : ''
    const line = (a, b) => `<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--border);font-size:0.8rem"><span style="min-width:0">${a}</span><span style="color:var(--text-muted);text-align:right;flex-shrink:0">${b}</span></div>`
    openModal({
      title: `🔧 ${escHtml(t.name)}`, size: 'md', footer: '',
      body: `<div style="display:flex;align-items:flex-end;gap:8px;height:96px" role="img" aria-label="งานที่ปิดย้อนหลัง 6 เดือน">${trend.map(x => `<div style="flex:1;text-align:center"><div style="font-size:0.72rem;font-weight:700">${x.n || ''}</div><div style="height:${Math.round(x.n / top * 52) + 3}px;border-radius:6px 6px 0 0;background:var(--primary);opacity:${x.month === month ? 1 : 0.4}"></div><div style="font-size:0.68rem;color:var(--text-muted);margin-top:4px">${MON[+x.month.slice(5) - 1]}</div></div>`).join('')}</div>
        ${list(`⚠️ รถกลับมาภายใน ${BACK_DAYS} วัน (${t.back.length})`, t.back.map(({ job, again }) => line(`${carText(job)}<br><span style="color:var(--text-muted)">${escHtml(again.desc || again.symptom || 'ไม่ได้ระบุอาการ')}</span>`, `กลับมา ${formatDate(again.createdAt)}`)))}
        ${list(`✅ งานที่ปิดเดือนนี้ (${t.closed.length})`, t.closed.map(j => line(`${escHtml(j.jobNo || '')} ${carText(j)}`, formatCurrency(Number(j.labor) || 0))))}
        ${list(`🛠 งานที่ยังทำอยู่ (${t.open.length})`, t.open.map(j => line(`${escHtml(j.jobNo || '')} ${carText(j)}`, `เปิด ${formatDate(j.createdAt)}`)))}`,
    })
  }

  function render() {
    const rows = jobs ? techFacts(jobs, csat, month) : [], techs = rows.filter(r => r.name !== NO_TECH), none = rows.find(r => r.name === NO_TECH)
    const sum = f => rows.reduce((a, r) => a + f(r), 0), top = Math.max(1, ...techs.map(t => t.closed.length))
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🔧 ผลงานช่าง</div><div class="page-subtitle">นับจากใบงานที่ปิดแล้วในเดือนที่เลือก</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="tk-export">📥 ส่งออก</button></div>
        </div></section>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px"><label for="tk-month" style="font-size:0.85rem;color:var(--text-muted)">เดือน</label><input type="month" class="input" id="tk-month" value="${month}" style="width:170px"></div>
        ${!jobs ? '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">อ่านใบงานไม่ได้ ลองรีเฟรชอีกครั้ง</div></div>' : `
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('✅ งานที่ปิด', sum(r => r.closed.length) + ' งาน', 'success')}
          ${kpi('💰 ค่าแรงรวม', formatCurrency(sum(r => r.labor)), 'primary')}
          ${kpi('🛠 กำลังทำอยู่', sum(r => r.open.length) + ' งาน', 'warning')}
          ${kpi(`🔁 กลับมาใน ${BACK_DAYS} วัน`, sum(r => r.back.length) + ' คัน', sum(r => r.back.length) ? 'danger' : 'success')}
        </div>
        ${none ? `<div class="card" style="padding:12px 16px;margin-bottom:12px;font-size:0.82rem;--tone:var(--warning)">👷 มี ${none.closed.length + none.open.length} งานที่ยังไม่ได้ใส่ชื่อช่าง จึงไม่ขึ้นเป็นผลงานของใคร — ใส่ได้ที่<a href="/service/jobs" data-link style="color:var(--primary);font-weight:600"> ใบงาน</a></div>` : ''}
        ${techs.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:12px">${techs.map((t, i) => `
          <button type="button" class="card tk-card" data-i="${i}" style="padding:16px;text-align:left;cursor:pointer;font:inherit;color:inherit;width:100%">
            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><span style="font-weight:700;font-size:0.95rem;min-width:0;overflow:hidden;text-overflow:ellipsis">${escHtml(t.name)}</span><span style="font-size:1.25rem;font-weight:800;color:var(--primary);white-space:nowrap">${t.closed.length} <small style="font-size:0.72rem;font-weight:600;color:var(--text-muted)">งานที่ปิด</small></span></div>
            <div style="height:5px;border-radius:99px;background:var(--surface-3);margin:10px 0 12px;overflow:hidden"><div style="height:100%;width:${Math.round(t.closed.length / top * 100)}%;background:var(--primary);border-radius:99px"></div></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 14px;font-size:0.78rem">${[['ค่าแรง', formatCurrency(t.labor)], ['เวลาเฉลี่ย', spanText(t.avgDays)], ['ลูกค้าให้คะแนน', t.score == null ? '—' : `${starText(t.score)} (${t.scores.length})`], ['กำลังทำ', t.open.length + ' งาน']].map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:6px"><span style="color:var(--text-muted)">${k}</span><b>${v}</b></div>`).join('')}</div>
            ${t.back.length ? `<div style="margin-top:10px;font-size:0.76rem;color:var(--danger)">🔁 รถกลับมาภายใน ${BACK_DAYS} วัน ${t.back.length} คัน — แตะดูว่าคันไหน</div>` : ''}
          </button>`).join('')}</div>
          <p style="font-size:0.74rem;color:var(--text-muted);margin-top:12px">เวลาเฉลี่ยนับจากวันเปิดงานถึงวันปิดงาน · คะแนนมาจากแบบประเมินงานบริการที่เบอร์โทรตรงกับใบงาน · รถที่กลับมาอาจเป็นคนละอาการ ดูรายละเอียดก่อนสรุป</p>`
        : `<div class="empty-state" style="padding:40px 20px"><div class="empty-icon">🔧</div><div class="empty-title">เดือนนี้ยังไม่มีงานที่ใส่ชื่อช่าง</div><a class="btn btn-primary" href="/service/jobs" data-link style="margin-top:12px">เปิดใบงาน</a></div>`}`}
      </div>`
    container.querySelector('#tk-month')?.addEventListener('change', e => { if (e.target.value) { month = e.target.value; render() } })
    container.querySelectorAll('.tk-card').forEach(b => b.addEventListener('click', () => detail(techs[b.dataset.i])))
    container.querySelector('#tk-export')?.addEventListener('click', () => exportToExcel(rows.map(t => ({ ช่าง: t.name, งานที่ปิด: t.closed.length, ค่าแรง: t.labor, เวลาเฉลี่ยวัน: t.avgDays == null ? '' : Math.round(t.avgDays * 10) / 10, คะแนนลูกค้า: t.score == null ? '' : Math.round(t.score * 10) / 10, กลับมาซ้ำ: t.back.length, กำลังทำ: t.open.length })), `ผลงานช่าง-${month}`))
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  ;[jobs, csat] = await Promise.all([listAllDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc').catch(() => null), listLive('csat', [], 'date', 'desc', 2000).catch(() => [])])
  if (container.__routerGen === myGen) render()
}
