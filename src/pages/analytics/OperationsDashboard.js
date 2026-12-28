/**
 * การดำเนินงาน — สต็อก ศูนย์บริการ ของที่สั่ง และคน อยู่หน้าเดียว แตะแต่ละเรื่องเพื่อไปทำต่อ
 * Route: /analytics/operations
 */
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { on } from '../../core/store.js'
import { listLive } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { opsFacts } from '../../utils/opsFacts.js'

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const SHOW = 8

export default async function OperationsDashboardPage(container) {
  const myGen = container.__routerGen, today = todayBangkok()
  let f = null, failed = false, all = false, kind = ''

  async function load() {
    const s = companyScopeFilters(), soft = p => p.catch(() => [])
    try {
      const [vehicles, jobs, bookings, pos, partPos, parts, staff, attendance, leaves] = await Promise.all([
        listLive('vehicles', s, 'arrivedAt', 'desc', 5000), listLive('job_cards', s, 'createdAt', 'desc', 3000), listLive('bookings', s, 'createdAt', 'desc', 5000),
        soft(listLive('purchase_orders', s, 'requestDate', 'desc', 1000)), soft(listLive('parts_orders', s, 'createdDate', 'desc', 1000)), soft(listLive('parts', s, 'name', 'asc', 3000)),
        soft(listLive('staff', s, 'firstName', 'asc', 1000)), soft(listLive('attendance', [['date', '==', today]], 'date', 'desc', 1000)), soft(listLive('leave_requests', s, 'createdAt', 'desc', 500))])
      f = opsFacts({ vehicles, jobs, bookings, pos, partPos, parts, staff, attendance, leaves, today }); failed = false
    } catch { failed = true }
    if (container.__routerGen === myGen) render()
  }

  const row = (label, value, tone = '') => `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.84rem"><span style="color:var(--text-muted)">${label}</span><b${tone ? ` style="color:var(--${tone})"` : ''}>${value}</b></div>`
  const box = (title, path, link, rows) => `<div class="card" style="padding:14px 16px;display:flex;flex-direction:column"><div class="dash-h" style="font-weight:700;font-size:0.9rem;margin-bottom:6px">${title}</div>${rows}<a href="${path}" style="margin-top:auto;padding-top:10px;font-size:0.82rem;color:var(--primary);text-decoration:none">${link} →</a></div>`
  const bar = (...parts) => { const sum = parts.reduce((a, [n]) => a + n, 0); return sum ? `<div style="display:flex;height:8px;border-radius:4px;overflow:hidden;gap:2px;margin:2px 0 8px" aria-hidden="true">${parts.filter(([n]) => n).map(([n, c]) => `<span style="flex:${n};background:var(--${c})"></span>`).join('')}</div>` : '' }

  function render() {
    if (failed) { container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">โหลดข้อมูลไม่สำเร็จ ลองเปิดหน้านี้ใหม่</div></div></div>'; return }
    const { stock: k, service: v, supply: p, team: t } = f, max = Math.max(1, ...f.months.map(m => m.n)), kinds = [...new Set(f.stuck.map(x => x.kind))], picked = f.stuck.filter(x => !kind || x.kind === kind), list = all ? picked : picked.slice(0, SHOW)
    const top = [['🚗 รถขายได้', `${k.free} คัน`, `ในสต็อกทั้งหมด ${k.total}`, 'success', '/dms/stock'], ['🔧 งานซ่อมค้าง', `${v.open} งาน`, `รออะไหล่ ${v.parts} · รอลูกค้ารับ ${v.pickup}`, v.open ? 'warning' : 'success', '/service/jobs'],
      ['🔑 รอส่งมอบ', `${f.waitHand} คัน`, 'ตัดตัวเลขแล้ว ลูกค้ายังไม่รับรถ', f.waitHand ? 'warning' : 'success', '/crm/bookings'], ['👥 เข้างานวันนี้', `${t.present}/${t.total}`, t.leave ? `ลา ${t.leave} คน` : 'ไม่มีคนลา', 'primary', '/hr/attendance']]
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">⚙️ การดำเนินงาน</div><div class="page-subtitle">สต็อก ศูนย์บริการ ของที่สั่ง และคน ตอนนี้ติดตรงไหน แตะเพื่อไปทำต่อ</div></div></div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">${top.map(([a, b, c, tone, path]) => `<a class="kpi-card" href="${path}" style="text-decoration:none;color:inherit"><div class="kpi-title">${a}</div><div class="kpi-value" style="color:var(--${tone})">${b}</div><div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">${c}</div></a>`).join('')}</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));gap:14px;margin-bottom:14px;align-items:start">
          <div class="card" style="padding:14px 16px"><div class="dash-h" style="font-weight:700;font-size:0.9rem;margin-bottom:6px">⚠️ ติดขัดอยู่ ${f.stuck.length} เรื่อง</div>
            ${kinds.length > 1 ? `<div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto;margin-bottom:4px">${['', ...kinds].map(x => `<button class="btn btn-xs ${x === kind ? 'btn-primary' : 'btn-secondary'} op-k" data-k="${x}" style="flex:none">${x ? `${x} ${f.stuck.filter(y => y.kind === x).length}` : 'ทั้งหมด'}</button>`).join('')}</div>` : ''}
            ${list.map(x => `<a href="${x.path}" style="display:flex;justify-content:space-between;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid var(--border);text-decoration:none;color:inherit"><span style="min-width:0;overflow-wrap:anywhere;font-size:0.84rem"><span style="font-size:0.74rem;color:var(--text-muted)">${x.kind}</span><br>${escHtml(x.text)}</span><b style="flex:none;font-size:0.84rem;color:var(--${x.bad ? 'danger' : 'warning'})">${x.days} วัน</b></a>`).join('') || '<div style="font-size:0.86rem;color:var(--success);padding:8px 0">✅ ไม่มีเรื่องค้าง</div>'}
            ${picked.length > SHOW ? `<button class="btn btn-sm btn-ghost" id="op-all" style="margin-top:8px">${all ? 'ย่อ' : `ดูทั้งหมด ${picked.length} เรื่อง`}</button>` : ''}
            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:8px">รถเกิน 60 วัน · ใบจองตั้งแต่ 14 วัน · งานซ่อมตั้งแต่ 7 วัน · ของเลยกำหนดรับ</div></div>
          <div class="card" style="padding:14px 16px"><div class="dash-h" style="font-weight:700;font-size:0.9rem;margin-bottom:12px">📈 รถที่ขายได้ 6 เดือน</div>
            <div style="display:flex;gap:8px;align-items:flex-end;height:150px">${f.months.map(m => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%"><b style="font-size:0.82rem">${m.n}</b><div style="width:100%;max-width:46px;height:${Math.round(m.n / max * 100)}px;min-height:3px;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,var(--primary),color-mix(in srgb,var(--primary) 45%,transparent))"></div><span style="font-size:0.74rem;color:var(--text-muted)">${MONTHS[+m.k.slice(5) - 1]}</span></div>`).join('')}</div>
            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:8px">นับตามเดือนตัดตัวเลข</div></div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:14px">
          ${box('🚗 สต็อกรถ', '/dms/aging', 'รถค้างสต็อก', bar([k.free, 'success'], [k.reserved, 'warning'], [k.transit, 'primary']) + row('ขายได้', k.free, 'success') + row('จองแล้ว', k.reserved, 'warning') + row('กำลังขนส่ง', k.transit, 'primary') + row('อยู่มาเฉลี่ย', k.avgDays == null ? '—' : k.avgDays + ' วัน') + row('เกิน 60 วัน', k.over60, k.over60 ? 'danger' : 'success') + (k.noDate ? row('ยังไม่ใส่วันรับเข้า', k.noDate, 'warning') : ''))}
          ${box('🔧 ศูนย์บริการ', '/service/technicians', 'ตารางงานช่าง', row('กำลังทำ', v.open) + row('ยังไม่มีช่างรับ', v.noTech, v.noTech ? 'danger' : 'success') + row('รออะไหล่', v.parts, v.parts ? 'warning' : '') + row('ปิดงานเดือนนี้', v.closed, 'success') + row('รายได้เดือนนี้', formatCurrency(v.revenue)))}
          ${box('📦 ของที่สั่ง', '/service/parts-order', 'สั่งอะไหล่', row('รอรับของ', p.open) + row('เลยกำหนดรับ', p.late, p.late ? 'danger' : 'success') + row('อะไหล่ถึงจุดสั่งซื้อ', p.low, p.low ? 'warning' : 'success') + row('มูลค่าอะไหล่ในคลัง', formatCurrency(p.value)))}
          ${box('👥 คน', '/hr/attendance', 'ลงเวลา', row('พนักงาน', t.total) + row('ลงเวลาวันนี้', t.present, 'success') + row('ลาวันนี้', t.leave, t.leave ? 'warning' : '') + row('ยังไม่ลงเวลา', Math.max(0, t.total - t.present - t.leave)))}
        </div>
      </div>`
    container.querySelectorAll('.op-k').forEach(b => b.addEventListener('click', () => { kind = b.dataset.k; all = false; render() }))
    container.querySelector('#op-all')?.addEventListener('click', () => { all = !all; render() })
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  load()
  const off = on('activeCompanyFilter', load)
  return () => off()
}
