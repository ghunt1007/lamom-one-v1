/**
 * คู่มือการใช้งาน — ค้นว่าจะทำอะไร ได้ขั้นตอนพร้อมปุ่มเปิดหน้า · เห็นเฉพาะงานที่บัญชีนี้เปิดได้
 * Route: /help
 */
import { renderKeepFocus } from '../../utils/keepFocus.js'
import { escHtml as esc } from '../../utils/escape.js'
import { APP_HOWTO } from '../../utils/appHowto.js'
import { MANUAL_NOTES } from '../../data/manualNotes.js'
import { canOpen } from '../../components/layout/MobileMenu.js'
import { navigate } from '../../core/router.js'

const GROUPS = [['🌅 เริ่มใช้งาน', /^$/], ['☀️ งานประจำวัน', /^\/(?:tasks|calendar|comms$)/], ['👥 การขาย', /^\/crm/], ['🚗 รถและสต็อก', /^\/dms/], ['🔧 ศูนย์บริการ', /^\/(?:service|insurance)/], ['💰 การเงิน', /^\/finance/], ['📢 การตลาด', /^\/(?:marketing|comms\/broadcast)/], ['🏢 พนักงาน', /^\/hr/], ['🤖 ผู้ช่วย', /^\/ai/], ['⚙️ ตั้งค่า', /^\/settings/]]

/** รวมวิธีทำทีละงาน (จาก appHowto) กับเรื่องที่ต้องอธิบาย (manualNotes) → [{ group, q, steps|a, go }] */
export function manualItems() {
  const how = APP_HOWTO.map(([, , title, path, page, btn, more]) => ({
    group: GROUPS.find(([, re]) => re.test(path))?.[0] || GROUPS[0][0], q: title, go: path,
    steps: [...(path ? [btn ? `เปิดหน้า "${page}" แล้วกด ${btn}` : `เปิดหน้า "${page}"`] : []), ...more],
  }))
  return [...MANUAL_NOTES.map(([group, q, a, go]) => ({ group, q, a, go })), ...how]
}
export function manualSearch(items, text) {
  const words = String(text).toLowerCase().replace(/(?:ทำ)?(?:ยังไง|อย่างไร)/g, ' ').split(/\s+/).filter(Boolean)
  if (!words.length) return items
  const has = (s, w) => String(s).toLowerCase().includes(w)
  return items.map(i => ({ i, body: i.q + ' ' + (i.a || i.steps.join(' ')) })).filter(x => words.every(w => has(x.body, w)))
    .sort((a, b) => words.filter(w => has(b.i.q, w)).length - words.filter(w => has(a.i.q, w)).length).map(x => x.i)
}

export default async function UserManualPage(container) {
  const items = manualItems().filter(i => !i.go || canOpen(i.go))
  let search = '', group = ''
  const row = i => `<details class="card" style="padding:12px 15px"><summary style="cursor:pointer;font-weight:600;line-height:1.5">${esc(i.q)}</summary>
    <div style="margin-top:8px;line-height:1.75;font-size:0.92rem">${i.steps ? (i.steps.length > 1 ? `<ol style="margin:0;padding-left:20px">${i.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : esc(i.steps[0])) : esc(i.a)}</div>
    ${i.go ? `<button class="btn btn-secondary btn-sm um-go" data-go="${esc(i.go)}" style="margin-top:10px">เปิดหน้านี้ ›</button>` : ''}</details>`
  function render() {
    const found = manualSearch(items, search), groups = GROUPS.map(g => g[0]).filter(g => items.some(i => i.group === g))
    const secs = groups.filter(g => search || !group || g === group).map(g => [g, found.filter(i => i.group === g)]).filter(s => s[1].length)
    renderKeepFocus(container, `<div class="page-content animate-slide fx-page">
      <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">📖 คู่มือการใช้งาน</div><div class="page-subtitle">พิมพ์สิ่งที่อยากทำ ได้ขั้นตอนพร้อมปุ่มเปิดหน้า</div></div></div></section>
      <input class="input" id="manual-search" aria-label="ค้นหาวิธีทำ" placeholder="🔍 เช่น คืนเงิน, ขอลา, ใบกำกับ" value="${esc(search)}" style="width:100%;margin-bottom:12px">
      ${search ? '' : `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${['', ...groups].map(g => `<button class="btn btn-sm ${group === g ? 'btn-primary' : 'btn-secondary'} um-g" data-g="${g}">${g || 'ทั้งหมด'}</button>`).join('')}</div>`}
      ${secs.map(([g, l]) => `<div style="font-weight:700;margin:16px 0 8px">${g} <span style="font-weight:400;color:var(--text-muted)">${l.length}</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(380px,100%),1fr));gap:8px;align-items:start">${l.map(row).join('')}</div>`).join('')}
      ${search ? `<div class="card" style="padding:16px;margin-top:14px;display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap"><span>${secs.length ? 'ไม่ใช่เรื่องที่หา?' : 'ไม่มีเรื่องนี้ในคู่มือ'} ให้ LAMI ช่วยตอบได้</span><button class="btn btn-primary btn-sm" id="um-ask">🤖 ถาม LAMI</button></div>` : ''}
    </div>`)
    container.querySelector('#manual-search').addEventListener('input', e => { search = e.target.value; render() })
    container.querySelectorAll('.um-g').forEach(b => b.addEventListener('click', () => { group = b.dataset.g; render() }))
    container.querySelectorAll('.um-go').forEach(b => b.addEventListener('click', () => navigate(b.dataset.go)))
    container.querySelector('#um-ask')?.addEventListener('click', () => import('../../utils/lamiPanel.js').then(m => { m.closeLamiPanel(); m.openLamiPanel({ navigate })?.ask(/ยังไง|อย่างไร|\?/.test(search) ? search : search + ' ทำยังไง') }))
  }
  render()
}
