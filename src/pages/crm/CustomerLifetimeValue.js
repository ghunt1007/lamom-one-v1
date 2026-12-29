/**
 * มูลค่าลูกค้าตลอดอายุ — /crm/clv
 * (v1.0.3319) ระดับลูกค้าใช้กติกาสมาชิกที่ร้านตั้งเอง (หน้าสมาชิก) เดิมหน้านี้มีเกณฑ์ Platinum/Gold/Silver ของตัวเอง ไม่ตรงกับหน้าสมาชิก
 */
import { formatCurrency, formatDate } from '../../utils/format.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { clubMembers } from '../../utils/club.js'
import { loadClub } from '../../utils/clubLoad.js'
import { callLink } from '../../utils/callLink.js'

export default async function CustomerLifetimeValuePage(container) {
  const myGen = container.__routerGen
  let rows = null, club = { tiers: [], ready: false }, sort = 'spend', tier = '', all = false
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  try { const d = await loadClub(); club = d.club; rows = clubMembers(d.values, d.ledger, d.care, club).filter(r => !r.manual) } catch { rows = null }
  if (container.__routerGen !== myGen) return

  function render() {
    const list = (rows || []).filter(r => !tier || r.tier?.name === tier).sort((a, b) => sort === 'spend' ? b.spend - a.spend : (b.last || '').localeCompare(a.last || '')), tiers = club.ready ? club.tiers : []
    const total = (rows || []).reduce((s, r) => s + r.spend, 0), big = [...(rows || [])].sort((a, b) => b.spend - a.spend), topN = Math.ceil(big.length / 5), topPct = total ? Math.round(big.slice(0, topN).reduce((s, r) => s + r.spend, 0) / total * 100) : 0
    const btn = (cls, k, on, t) => `<button class="btn btn-xs ${on ? 'btn-primary' : 'btn-secondary'} ${cls}" data-k="${escHtml(k)}">${escHtml(t)}</button>`
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div>
          <div class="page-title">💎 มูลค่าลูกค้าตลอดอายุ</div>
          <div class="page-subtitle">ค่ารถที่ซื้อบวกงานศูนย์ที่จ่ายจริง ใครคือลูกค้าที่ร้านควรดูแลที่สุด</div>
        </div></div></section>
        ${!rows ? '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">อ่านข้อมูลไม่ได้ ลองเปิดใหม่อีกครั้ง</div></div>' : !rows.length ? '<div class="empty-state"><div class="empty-icon">💎</div><div class="empty-title">ยังไม่มีลูกค้าที่รับรถแล้ว</div><div class="empty-desc">ส่งมอบคันแรกเมื่อไหร่ ลูกค้าจะขึ้นที่นี่เอง</div></div>' : `
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('💰 รวมทุกคน', formatCurrency(total), 'primary')}
          ${kpi('📊 เฉลี่ยต่อคน', formatCurrency(Math.round(total / rows.length)), 'primary')}
          ${kpi('🔁 ซื้อมากกว่า 1 คัน', rows.filter(r => r.cars > 1).length + ' คน', 'success')}
          ${kpi(`⭐ ${topN} คนแรกซื้อรวม`, topPct + '% ของยอด', 'warning')}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">
          ${btn('lv-sort', 'spend', sort === 'spend', 'มูลค่ามากสุด')}${btn('lv-sort', 'last', sort === 'last', 'ซื้อล่าสุด')}
          ${tiers.length ? '<span style="width:10px"></span>' + btn('lv-tier', '', !tier, 'ทุกระดับ') + tiers.map(t => btn('lv-tier', t.name, tier === t.name, `${t.icon} ${t.name} ${rows.filter(r => r.tier?.name === t.name).length}`)).join('') : '<a class="btn btn-xs btn-ghost" href="/crm/loyalty">ตั้งระดับสมาชิก เพื่อแบ่งกลุ่มลูกค้า</a>'}
        </div>
        <div class="card" style="padding:0;overflow-x:auto"><table class="tbl-cards" style="width:100%;border-collapse:collapse">
          <thead><tr style="font-size:0.78rem;color:var(--text-muted);text-align:left"><th style="padding:10px 14px">ลูกค้า</th><th style="padding:10px 14px">รถ</th><th style="padding:10px 14px">งานศูนย์</th><th style="padding:10px 14px">แนะนำเพื่อน</th><th style="padding:10px 14px">ซื้อล่าสุด</th><th style="padding:10px 14px;text-align:right">มูลค่ารวม</th></tr></thead>
          <tbody>${(all ? list : list.slice(0, 100)).map(r => `<tr style="border-top:1px solid var(--border);font-size:0.86rem">
            <td style="padding:10px 14px"><b>${r.customerId ? `<a href="/crm/customers?id=${encodeURIComponent(r.customerId)}">${escHtml(r.name)}</a>` : escHtml(r.name)}</b>${r.tier ? ` <span class="badge badge-secondary">${r.tier.icon} ${escHtml(r.tier.name)}</span>` : ''}${r.phone ? `<div style="font-size:0.78rem">${callLink(r.phone)}</div>` : ''}</td>
            <td data-l="รถ" style="padding:10px 14px">${r.cars} คัน <span style="color:var(--text-muted)">${formatCurrency(r.carValue)}</span></td>
            <td data-l="งานศูนย์" style="padding:10px 14px">${r.jobs == null ? '—' : r.jobs ? `${r.jobs} ครั้ง <span style="color:var(--text-muted)">${formatCurrency(r.service)}</span>` : 'ยังไม่เคย'}</td>
            <td data-l="แนะนำเพื่อน" style="padding:10px 14px">${r.referrals == null ? '—' : r.referrals ? r.referrals + ' คน' : '-'}</td>
            <td data-l="ซื้อล่าสุด" style="padding:10px 14px">${r.last ? formatDate(r.last) : '—'}${r.lastModel ? ` <span style="color:var(--text-muted)">${escHtml(r.lastModel)}</span>` : ''}</td>
            <td data-l="มูลค่ารวม" style="padding:10px 14px;text-align:right;font-weight:800">${formatCurrency(r.spend)}</td></tr>`).join('') || '<tr><td colspan="6" style="padding:20px;text-align:center;color:var(--text-muted)">ยังไม่มีลูกค้าในระดับนี้</td></tr>'}</tbody></table></div>
        ${!all && list.length > 100 ? `<button class="btn btn-secondary" id="lv-more" style="margin-top:12px">ดูอีก ${list.length - 100} คน</button>` : ''}
        ${rows.some(r => r.service == null) ? '<p style="font-size:0.78rem;color:var(--text-muted);margin-top:8px">บัญชีนี้ดูงานศูนย์ไม่ได้ มูลค่าจึงนับเฉพาะค่ารถ</p>' : ''}`}
      </div>`
    container.querySelectorAll('.lv-sort').forEach(b => b.addEventListener('click', () => { sort = b.dataset.k; render() }))
    container.querySelectorAll('.lv-tier').forEach(b => b.addEventListener('click', () => { tier = b.dataset.k; render() }))
    container.querySelector('#lv-more')?.addEventListener('click', () => { all = true; render() })
  }
  render()
}
