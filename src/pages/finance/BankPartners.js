/**
 * ไฟแนนซ์ที่ร้านใช้ — ผลจริงว่าเจ้าไหนผ่านง่าย เร็ว และเงื่อนไขของแต่ละเจ้า
 * Route: /finance/bank-partners
 */
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { showToast, on } from '../../core/store.js'
import { listLive, listAllDocs } from '../../core/db.js'
import { getBanks } from '../../data/masterData.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { OCCUPATIONS } from '../../utils/financeMatch.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { openRecord } from '../../utils/recordForm.js'
import { bankFacts } from '../../utils/bankFacts.js'

const phoneIn = s => (String(s || '').match(/0\d[\d\s-]{7,12}/) || [''])[0].replace(/\D/g, '')

export default async function BankPartnersPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let info = [], bookings = [], apps = [], sort = 'rate', months = 12
  async function load() {
    const f = companyScopeFilters()
    try { [info, bookings, apps] = await Promise.all([listLive('bank_partner_info', [], 'bankName', 'asc', 300), listAllDocs('bookings', f, 'createdAt', 'desc'), listLive('finance_applications', f, 'submittedDate', 'desc', 3000).catch(() => [])]) } catch { showToast('โหลดข้อมูลไม่สำเร็จ', 'error') }
    if (container.__routerGen === myGen) render()
  }
  const NUM = (key, label) => ({ key, label, type: 'number' })
  const FORM = {
    icon: '🏦', addText: 'เงื่อนไขของไฟแนนซ์', editText: 'เงื่อนไขของไฟแนนซ์', col: 'bank_partner_info', nameOf: b => b.bankName,
    fields: [NUM('rate', 'ดอกเบี้ย (% ต่อปี)'), NUM('maxYr', 'ผ่อนนานสุด (ปี)'), NUM('minDown', 'ดาวน์ต่ำสุด (%)'), NUM('minIncome', 'รายได้ขั้นต่ำ (บาท/เดือน)'), { key: 'contact', label: 'ผู้ติดต่อและเบอร์', wide: true }, { key: 'tips', label: 'สิ่งที่ทีมควรรู้', type: 'textarea' }],
    formValue: b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v === 0 ? '' : v])),
    more: {
      html: r => `<div style="grid-column:1/-1;margin-top:12px"><div class="input-label">อาชีพที่เจ้านี้ชอบ (ไม่เลือก = ทุกอาชีพ)</div><div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:6px">${OCCUPATIONS.map(o => `<label style="display:flex;gap:6px;align-items:center;font-size:0.86rem"><input type="checkbox" class="bp-occ" value="${escHtml(o)}" ${(r?.preferredOccupations || []).includes(o) ? 'checked' : ''}> ${escHtml(o)}</label>`).join('')}</div><label style="display:flex;gap:6px;align-items:center;font-size:0.86rem;margin-top:12px"><input type="checkbox" id="bp-bl" ${r?.blacklistOk ? 'checked' : ''}> รับพิจารณาคนที่เคยค้างชำระ</label></div>`,
      read: el => ({ preferredOccupations: [...el.querySelectorAll('.bp-occ:checked')].map(x => x.value), blacklistOk: el.querySelector('#bp-bl').checked }),
    },
  }
  const edit = name => { const r = info.find(b => b.bankName === name); openRecord({ ...FORM, addText: `เงื่อนไขของ ${escHtml(name)}`, editText: `เงื่อนไขของ ${escHtml(name)}`, extra: { bankName: name } }, r || null, { rows: info, reload: load }) }

  function render() {
    const names = getBanks(), facts = bankFacts({ bookings, apps, names, today, months })
    const rows = [...new Set([...names, ...facts.map(f => f.name)])].map(name => ({ sent: 0, pass: 0, fail: 0, wait: 0, rate: null, days: null, ...facts.find(f => f.name === name), name, info: info.find(b => b.bankName === name) || {} }))
    const by = { rate: r => r.rate == null ? -1 : r.rate, days: r => r.days == null ? -1e6 : -r.days, sent: r => r.sent, loan: r => Number(r.info.rate) > 0 ? -r.info.rate : -1e6 }
    rows.sort((a, b) => by[sort](b) - by[sort](a) || b.sent - a.sent)
    const best = rows.filter(r => r.rate != null).sort((a, b) => b.rate - a.rate)[0], fast = rows.filter(r => r.days != null).sort((a, b) => a.days - b.days)[0], pass = rows.reduce((s, r) => s + r.pass, 0), fail = rows.reduce((s, r) => s + r.fail, 0)
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">🏦 ไฟแนนซ์ที่ร้านใช้</div><div class="page-subtitle">ผลจริงจากใบจองและใบยื่น ${months} เดือนล่าสุด</div></div><div class="page-actions"><a class="btn btn-primary" href="/finance/application">📤 ยื่นไฟแนนซ์</a></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:14px">${kpi('✅ ผ่านทั้งร้าน', pass + fail ? `${Math.round(pass / (pass + fail) * 100)}%` : '—', 'success')}${kpi('⏳ รอผล', rows.reduce((s, r) => s + r.wait, 0) + ' เคส', 'warning')}${kpi('🏆 ผ่านง่ายสุด', best ? `${best.name} ${best.rate}%` : '—', best ? 'primary' : 'text-muted')}${kpi('⚡ เร็วสุด', fast ? `${fast.name} ${fast.days ? fast.days + ' วัน' : 'วันเดียว'}` : '—', fast ? 'primary' : 'text-muted')}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${[['rate', 'ผ่านง่าย'], ['days', 'อนุมัติเร็ว'], ['sent', 'ใช้บ่อย'], ['loan', 'ดอกเบี้ยต่ำ']].map(([k, l]) => `<button class="btn btn-sm ${sort === k ? 'btn-primary' : 'btn-secondary'} bp-s" data-s="${k}">${l}</button>`).join('')}<select class="input" id="bp-m" aria-label="ช่วงเวลา" style="width:auto;margin-left:auto">${[3, 6, 12, 24].map(m => `<option value="${m}" ${m === months ? 'selected' : ''}>${m} เดือน</option>`).join('')}</select></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:12px">${rows.map(r => { const i = r.info, tel = phoneIn(i.contact), set = !!i.id
          const cond = [Number(i.rate) > 0 && `ดอกเบี้ย ${i.rate}%`, Number(i.minDown) > 0 && `ดาวน์ขั้นต่ำ ${i.minDown}%`, Number(i.maxYr) > 0 && `ผ่อนได้ ${i.maxYr} ปี`, Number(i.minIncome) > 0 && `รายได้ ${formatCurrency(i.minIncome)} ขึ้นไป`, (i.preferredOccupations || []).length && `ชอบ ${i.preferredOccupations.join(' ')}`, i.blacklistOk && 'รับพิจารณาคนเคยค้างชำระ'].filter(Boolean)
          return `<div class="card" style="padding:14px 16px;--tone:var(--${r.rate == null ? 'border' : r.rate >= 70 ? 'success' : r.rate >= 40 ? 'warning' : 'danger'})">
            <div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(r.name)}</b><span style="flex:none;font-weight:800;font-size:1.15rem;color:var(--${r.rate == null ? 'text-muted' : r.rate >= 70 ? 'success' : r.rate >= 40 ? 'warning' : 'danger'})">${r.rate == null ? '—' : `ผ่าน ${r.rate}%`}</span></div>
            <div style="font-size:0.82rem;color:var(--text-muted);margin-top:3px">${r.sent ? `ยื่น ${r.sent} · ผ่าน ${r.pass} · ไม่ผ่าน ${r.fail} · รอ ${r.wait}${r.days == null ? '' : ` · รู้ผลใน ${r.days || 1} วัน`}` : 'ยังไม่เคยยื่นในช่วงนี้'}</div>
            ${cond.length ? `<div style="font-size:0.85rem;margin-top:8px;overflow-wrap:anywhere">${cond.map(escHtml).join(' · ')}</div>` : ''}${i.tips ? `<div style="font-size:0.85rem;margin-top:6px;white-space:pre-line;overflow-wrap:anywhere">💡 ${escHtml(i.tips)}</div>` : ''}${i.contact ? `<div style="font-size:0.85rem;margin-top:6px;overflow-wrap:anywhere">👤 ${escHtml(i.contact)}</div>` : ''}
            <div style="display:flex;gap:7px;margin-top:11px">${tel ? `<a class="btn btn-sm btn-primary" href="tel:${tel}">📞 โทร</a>` : ''}<button class="btn btn-sm btn-secondary bp-e" data-n="${escHtml(r.name)}">${set ? '✏️ แก้ไข' : '+ ใส่เงื่อนไข'}</button></div></div>` }).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-title">ยังไม่มีรายชื่อไฟแนนซ์</div><a class="btn btn-primary" href="/settings/master-data">เพิ่มที่ข้อมูลหลัก</a></div>'}</div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:12px">อัตราผ่านและความเร็วขึ้นเมื่อรู้ผลแล้วอย่างน้อย 3 เคส ความเร็วนับจากวันที่ส่งเคสถึงวันที่ผ่านในใบจอง</div>
      </div>`
    container.querySelectorAll('.bp-s').forEach(b => b.addEventListener('click', () => { sort = b.dataset.s; render() }))
    container.querySelectorAll('.bp-e').forEach(b => b.addEventListener('click', () => edit(b.dataset.n)))
    container.querySelector('#bp-m').addEventListener('change', e => { months = +e.target.value; render() })
  }
  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  await load()
  const off = on('activeCompanyFilter', load)
  return () => off()
}
