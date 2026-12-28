/**
 * ช่วยเหลือฉุกเฉิน
 * Route: /service/roadside
 * (v1.0.3284) เลิกใช้เบอร์สายด่วนกับชื่อทีมกู้ภัยที่ระบบแต่งไว้ · ทีมพิมพ์เองจำให้ครั้งหน้า · ลากเข้าศูนย์แล้วเปิดใบงานซ่อมต่อได้จริง
 */
import { formatDateTime, timeAgo, isMonthBangkok } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { listLive, createDoc, updateDocData } from '../../core/db.js'
import { myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { callLink } from '../../utils/callLink.js'

const TYPES = {
  battery_dead: { label: 'แบต 12V หมด', icon: '🔋' }, out_of_charge: { label: 'ไฟหรือน้ำมันหมด', icon: '⚡' }, flat_tire: { label: 'ยางแบน/รั่ว', icon: '🛞' },
  accident: { label: 'อุบัติเหตุ', icon: '💥' }, breakdown: { label: 'รถเสีย ขับต่อไม่ได้', icon: '🔧' }, locked_out: { label: 'กุญแจ/ล็อกรถ', icon: '🔑' },
}
const STATUS = {
  new: { label: 'รอส่งทีม', color: 'danger', icon: '🆕' }, dispatched: { label: 'ทีมกำลังไป', color: 'warning', icon: '🚐' }, onsite: { label: 'ถึงที่เกิดเหตุ', color: 'primary', icon: '📍' },
  towing: { label: 'กำลังลากเข้าศูนย์', color: 'warning', icon: '🚛' }, resolved: { label: 'ปิดเรื่องแล้ว', color: 'success', icon: '✅' },
}
const real = v => v && v !== '—' && v !== '(ค้นจากทะเบียน)' ? v : ''
const field = (label, input, full) => `<div class="input-group" style="margin:0${full ? ';grid-column:1/-1' : ''}"><label class="input-label">${label}</label>${input}</div>`

export default async function RoadsideAssistPage(container) {
  const myGen = container.__routerGen
  let cases = [], showDone = false
  const now = () => new Date().toISOString()

  async function load() {
    try { cases = await listLive('roadside_cases', [], 'reported', 'desc', 1000) } catch { cases = [] }
    if (container.__routerGen === myGen) render()
  }
  async function save(c, patch, ok) {
    try { await updateDocData('roadside_cases', c.id, patch) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
    showToast(ok, 'success'); await load()
  }

  const ACTS = {
    team: c => askTeam(c),
    onsite: c => save(c, { status: 'onsite', onsiteAt: now(), eta: 0 }, '📍 ทีมถึงที่เกิดเหตุแล้ว'),
    done: c => save(c, { status: 'resolved', resolvedAt: now() }, '✅ ปิดเรื่องแล้ว'),
    tow: c => save(c, { status: 'towing', towedAt: now(), eta: 0 }, '🚛 กำลังลากเข้าศูนย์'),
    edit: c => askCase(c),
    job: async c => {
      if (await save(c, { status: 'resolved', resolvedAt: now(), towed: true }, '🏁 รถถึงศูนย์แล้ว เปิดใบงานซ่อมให้') === false) return
      sessionStorage.setItem('lamom_jobcard_prefill', JSON.stringify({ custName: real(c.customer), phone: real(c.phone), plate: real(c.plate), model: real(c.model), desc: `${TYPES[c.type]?.label || 'รถเสีย'} (แจ้งเหตุฉุกเฉิน ${formatDateTime(c.reported)})${c.note ? ' ' + c.note : ''}` }))
      navigate('/service/jobs')
    },
  }

  function render() {
    const open = cases.filter(c => c.status !== 'resolved'), wait = open.filter(c => c.status === 'new'), mins = cases.filter(c => c.dispatchedAt && c.reported && isMonthBangkok(c.reported)).map(c => (Date.parse(c.dispatchedAt) - Date.parse(c.reported)) / 6e4).filter(m => m >= 0)
    const done = cases.filter(c => c.status === 'resolved'), order = Object.keys(STATUS)
    const list = [...open].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || String(a.reported).localeCompare(String(b.reported))).concat(showDone ? done : [])
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🚨 ช่วยเหลือฉุกเฉิน</div>
            <div class="page-subtitle">${open.length ? `ยังไม่จบ ${open.length} เรื่อง${wait.length ? ` · รอส่งทีม ${wait.length} เรื่อง` : ''}` : 'ไม่มีเรื่องค้าง'}</div></div>
          <div class="page-actions"><button class="btn btn-danger" id="ra-add">🆘 รับแจ้งเหตุ</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr));margin-bottom:16px">
          ${kpi('ยังไม่จบ', open.length + ' เรื่อง', open.length ? 'danger' : 'success')}
          ${kpi('รอส่งทีม', wait.length + ' เรื่อง', wait.length ? 'danger' : 'success')}
          ${kpi('ส่งทีมเฉลี่ยเดือนนี้', mins.length ? Math.round(mins.reduce((a, m) => a + m, 0) / mins.length) + ' นาที' : '—', 'primary')}
          ${kpi('ปิดเรื่องเดือนนี้', done.filter(c => isMonthBangkok(c.resolvedAt || c.updatedAt || c.reported)).length + ' เรื่อง', 'success')}
        </div>
        ${done.length ? `<button class="btn btn-sm btn-secondary" id="ra-done" aria-pressed="${showDone}" style="margin-bottom:12px">${showDone ? 'ซ่อนเรื่องที่ปิดแล้ว' : `ดูเรื่องที่ปิดแล้ว ${done.length}`}</button>` : ''}
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(340px,100%),1fr));gap:10px">
          ${list.map(card).join('') || '<div class="empty-state" style="grid-column:1/-1;padding:32px"><div class="empty-icon">🚨</div><div class="empty-title">ไม่มีเรื่องฉุกเฉินค้างอยู่</div><div class="empty-desc">ลูกค้าโทรแจ้งเมื่อไหร่ กด "🆘 รับแจ้งเหตุ" ได้ทันที</div></div>'}
        </div>
      </div>`
    container.querySelector('#ra-add').addEventListener('click', () => askCase())
    container.querySelector('#ra-done')?.addEventListener('click', () => { showDone = !showDone; render() })
    container.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => ACTS[b.dataset.act](cases.find(x => x.id === b.dataset.id))))
  }

  function card(c) {
    const t = TYPES[c.type] || TYPES.breakdown, s = STATUS[c.status] || STATUS.new, loc = real(c.location)
    const btn = (act, label, cls = 'btn-primary') => `<button class="btn btn-sm ${cls}" data-act="${act}" data-id="${escHtml(c.id)}">${label}</button>`
    const line = x => `<div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px;overflow-wrap:anywhere">${x}</div>`
    const go = { new: btn('team', '🚐 ส่งทีม'), dispatched: btn('onsite', '📍 ถึงที่เกิดเหตุแล้ว'), onsite: btn('done', '✅ ช่วยแล้ว ขับต่อได้') + btn('tow', '🚛 ลากเข้าศูนย์', 'btn-secondary'), towing: btn('job', '🏁 ถึงศูนย์ เปิดใบงานซ่อม') }[c.status] || ''
    return `<div class="card" style="padding:14px;--tone:var(--${s.color})">
      <div style="display:flex;gap:10px;align-items:flex-start">
        <div style="flex:1;min-width:0"><div style="font-weight:700">${t.icon} ${t.label}</div>${line([real(c.customer), real(c.plate), real(c.model)].filter(Boolean).map(escHtml).join(' · '))}</div>
        <span class="badge badge-${s.color}" style="flex:none">${s.icon} ${s.label}</span>
      </div>
      ${loc ? `<div style="font-size:0.84rem;font-weight:600;margin-top:8px;overflow-wrap:anywhere">📍 <a href="${/^https:\/\//.test(loc) ? escHtml(loc) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(loc)}`}" target="_blank" rel="noopener">${escHtml(loc)}</a></div>` : ''}
      ${real(c.phone) ? `<div style="margin-top:6px">${callLink(c.phone, real(c.customer))}</div>` : ''}
      ${line(`แจ้งเมื่อ ${formatDateTime(c.reported)}${c.status === 'resolved' || Date.now() - Date.parse(c.reported) > 864e5 ? '' : ` (${timeAgo(c.reported)})`}`)}
      ${real(c.team) ? line(`🚐 ${escHtml(c.team)}${c.eta > 0 ? ` · คาดว่าถึงใน ${c.eta} นาทีหลังส่งทีม` : ''}`) : ''}
      ${c.note ? line(`📌 ${escHtml(c.note)}`) : ''}
      <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">${go}${btn('edit', '✏️ แก้ไข', 'btn-ghost')}</div>
    </div>`
  }

  function askTeam(c) {
    const teams = [...new Set(cases.map(x => real(x.team)).filter(Boolean))].slice(0, 12)
    openModal({
      title: '🚐 ส่งทีม', size: 'sm', confirmText: 'ส่งทีมแล้ว',
      body: `<div style="display:grid;gap:12px">${field('ใครไป *', `<input class="input" id="ra-team" list="ra-teams" placeholder="ชื่อช่าง หรือบริษัทรถลาก"><datalist id="ra-teams">${teams.map(t => `<option value="${escHtml(t)}">`).join('')}</datalist>`)}
        ${field('คาดว่าถึงในกี่นาที (ถ้ารู้)', '<input class="input" type="number" inputmode="numeric" min="0" id="ra-eta">')}</div>`,
      async onConfirm() {
        const team = document.getElementById('ra-team').value.trim(), eta = Math.max(0, Math.round(Number(document.getElementById('ra-eta').value) || 0))
        if (!team) { showToast('❗ ใส่ชื่อคนหรือทีมที่ไป', 'error'); return false }
        return save(c, { team, eta, status: 'dispatched', dispatchedAt: now() }, `🚐 ส่ง ${team} แล้ว`)
      },
    })
  }

  function askCase(c) {
    const inp = (id, v, attr = '') => `<input class="input" id="${id}" value="${escHtml(real(v))}" ${attr}>`
    openModal({
      title: c ? '✏️ แก้ไขเรื่องที่แจ้ง' : '🆘 รับแจ้งเหตุ', size: 'md', confirmText: c ? '💾 บันทึก' : '🆘 รับแจ้ง',
      body: `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px">
        ${field('เกิดอะไรขึ้น', `<select class="input" id="ra-type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}" ${k === (c?.type || 'breakdown') ? 'selected' : ''}>${v.icon} ${v.label}</option>`).join('')}</select>`)}
        ${field('จุดเกิดเหตุ *', inp('ra-loc', c?.location, 'placeholder="ถนน กม. จุดสังเกต หรือลิงก์แผนที่"'))}
        ${field('ลูกค้า', inp('ra-cust', c?.customer))}
        ${field('เบอร์โทร *', inp('ra-phone', c?.phone, 'type="tel"'))}
        ${field('ทะเบียน', inp('ra-plate', c?.plate))}
        ${field('รุ่นรถ', inp('ra-model', c?.model))}
        ${field('หมายเหตุ', inp('ra-note', c?.note), true)}
      </div>`,
      async onConfirm() {
        const v = id => document.getElementById(id).value.trim()
        const d = { type: v('ra-type'), location: v('ra-loc'), customer: v('ra-cust'), phone: v('ra-phone'), plate: v('ra-plate'), model: v('ra-model'), note: v('ra-note') }
        const miss = !d.location ? 'ใส่จุดเกิดเหตุ' : !d.phone ? 'ใส่เบอร์ที่ติดต่อกลับได้' : ''
        if (miss) { showToast('❗ ' + miss, 'error'); return false }
        if (c) return save(c, d, '✅ แก้ไขแล้ว')
        try { await createDoc('roadside_cases', { ...d, status: 'new', reported: now(), team: null, eta: 0, companyId: myEffectiveCompanyId() }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast('🆘 รับแจ้งแล้ว กด "ส่งทีม" ต่อได้เลย', 'warning'); await load()
      },
    })
  }

  await load()
}
