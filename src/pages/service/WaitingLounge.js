/**
 * ห้องรับรองลูกค้า — ใครนั่งรออยู่ รถถึงขั้นไหนแล้ว (ตามใบสั่งซ่อม) และจอทีวีให้ลูกค้าดู
 * Route: /service/lounge (เปิดบนทีวีให้ขึ้นจอเลย: ?tv=1)
 */
import { openModal } from '../../utils/modal.js'
import { showToast, on } from '../../core/store.js'
import { watchDocs, updateDocData } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { carOf } from '../../utils/carLabel.js'
import { callLink } from '../../utils/callLink.js'
import { loungeBoard, LOUNGE_STAGE, minsText, bkkTime } from '../../utils/loungeBoard.js'

const CSS = `<style>
.lgtv{position:fixed;inset:0;z-index:100000;background:radial-gradient(120% 140% at 85% 0%,#15324a 0%,#0a1220 55%,#060a12 100%);color:#fff;padding:3.2vmin 4vmin;display:flex;flex-direction:column;gap:2.4vmin;overflow:hidden}
.lgtv-h{display:flex;justify-content:space-between;align-items:baseline;gap:3vmin}.lgtv-h b{font-size:4.4vmin}.lgtv-h span{font-size:4.4vmin;font-variant-numeric:tabular-nums;opacity:.85}
.lgtv-g{flex:1;min-height:0;display:grid;gap:1.8vmin;grid-template-columns:repeat(auto-fit,minmax(min(62vmin,100%),1fr));align-content:start}
.lgtv-c{border-radius:2vmin;padding:2.4vmin 3vmin;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12)}
.lgtv-c.ok{background:linear-gradient(120deg,#0c7a55,#0f5f6b);border-color:#3ce0a4}
.lgtv-p{font-size:5.4vmin;font-weight:800;line-height:1.25;overflow-wrap:anywhere}.lgtv-s{font-size:3vmin;line-height:1.5;opacity:.92}
.lgtv-b{display:flex;gap:.8vmin;margin-top:1.4vmin}.lgtv-b i{flex:1;height:1vmin;border-radius:1vmin;background:rgba(255,255,255,.16)}.lgtv-b i.on{background:#3ce0a4}
.lgtv-x{position:absolute;right:16px;bottom:16px;display:flex;gap:8px;opacity:.25}.lgtv-x:hover,.lgtv-x:focus-within{opacity:1}
</style>`

export default async function WaitingLoungePage(container) {
  const myGen = container.__routerGen
  let jobs = null, off = () => {}, tv = null
  const watch = () => { off(); off = watchDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc', 1000, rows => { if (container.__routerGen !== myGen) return off(); jobs = rows; draw() }) }
  const draw = () => { if (container.__routerGen !== myGen || !jobs) return; tv ? tv.draw() : render() }
  const tick = setInterval(draw, 60000)
  const save = async (j, patch, msg) => { try { await updateDocData('job_cards', j.id, { lounge: { ...(j.lounge || {}), ...patch } }); showToast(msg, 'success') } catch { showToast('บันทึกไม่สำเร็จ', 'error') } }
  const nameOf = j => [j.plate, carOf(j)].filter(v => v && v !== '-').join(' · ') || j.jobNo || 'ไม่ระบุรถ'

  function sit(j, pick) {
    openModal({
      title: j ? '🕘 แก้เวลาที่บอกลูกค้า' : '🛋 ลูกค้านั่งรอ', size: 'sm', confirmText: 'บันทึก',
      body: `<div style="display:grid;gap:12px">${j ? `<b style="font-size:0.9rem">${escHtml(nameOf(j))}</b>` : `<div class="input-group" style="margin:0"><label class="input-label" for="lg-job">ใบสั่งซ่อมของลูกค้า *</label><select class="input" id="lg-job">${pick.slice(0, 200).map(x => `<option value="${escHtml(x.id)}">${escHtml([nameOf(x), x.custName, x.jobNo].filter(Boolean).join(' · '))}</option>`).join('')}</select></div>`}
        <div class="input-group" style="margin:0"><label class="input-label" for="lg-eta">บอกลูกค้าว่าเสร็จกี่โมง</label><input class="input" id="lg-eta" type="time" value="${escHtml(j?.lounge?.eta || '')}"><small style="color:var(--text-muted)">ไม่ใส่ก็ได้ ถ้าใส่ จอจะขึ้นเวลาและเตือนเมื่อเลย</small></div></div>`,
      onConfirm() {
        const x = j || jobs.find(v => v.id === document.getElementById('lg-job')?.value), eta = document.getElementById('lg-eta')?.value || ''
        if (!x) return false
        save(x, j ? { eta } : { at: new Date().toISOString(), eta, called: '', left: '' }, j ? 'แก้เวลาแล้ว' : 'ขึ้นจอแล้ว')
      },
    })
  }

  function render() {
    const b = loungeBoard(jobs), n = LOUNGE_STAGE.length
    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">🛋 ห้องรับรองลูกค้า</div><div class="page-subtitle">ใครนั่งรออยู่ รถถึงขั้นไหน สถานะเปลี่ยนตามใบสั่งซ่อมเอง</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="lg-tv">📺 ขึ้นจอทีวี</button><button class="btn btn-primary" id="lg-add">+ ลูกค้านั่งรอ</button></div>
        </div></section>
        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('🛋 นั่งรออยู่', b.waiting + ' คน', 'primary')}${kpi('🎉 รถเสร็จ รอเรียก', b.call + ' คน', b.call ? 'danger' : 'success')}
          ${kpi('⏰ เลยเวลาที่บอก', b.late + ' คน', b.late ? 'danger' : 'success')}${kpi('⏱ รอเฉลี่ย', b.avg == null ? '—' : minsText(b.avg), 'secondary')}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:12px">${b.list.map(x => { const { j } = x, l = j.lounge; return `<div class="card" style="padding:14px 16px;--tone:var(--${x.ready ? 'success' : x.late ? 'danger' : 'primary'})">
          <div style="display:flex;justify-content:space-between;gap:10px"><b style="min-width:0;overflow-wrap:anywhere">${escHtml(nameOf(j))}</b><span class="badge badge-${x.ready ? 'success' : 'primary'}" style="flex:none">${x.icon} ${x.label}</span></div>
          <div style="font-size:0.8rem;color:var(--text-muted);margin-top:3px;overflow-wrap:anywhere">${escHtml([j.custName, j.desc].filter(Boolean).join(' · '))}</div>
          <div style="font-size:0.8rem;margin-top:3px">รอมา ${minsText(x.mins)}${l.eta ? ` · บอกไว้ ${escHtml(l.eta)} น.` : ''}${x.late ? ' <b style="color:var(--danger)">เลยเวลาแล้ว</b>' : ''}${l.called ? ` · <span style="color:var(--success)">เรียกแล้ว ${bkkTime(new Date(l.called))} น.</span>` : ''}</div>
          <div style="display:flex;gap:4px;margin:10px 0" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<span style="flex:1;height:6px;border-radius:3px;background:${i <= x.stage ? 'var(--success)' : 'var(--surface-2)'}"></span>`).join('')}</div>
          <div style="display:flex;flex-wrap:wrap;gap:7px">${x.ready ? `${l.called ? '' : `<button class="btn btn-sm btn-primary lg-do" data-id="${escHtml(j.id)}" data-do="call">📣 เรียกลูกค้าแล้ว</button>`}` : `<button class="btn btn-sm btn-secondary lg-do" data-id="${escHtml(j.id)}" data-do="eta">🕘 เวลาเสร็จ</button>`}
            <button class="btn btn-sm btn-secondary lg-do" data-id="${escHtml(j.id)}" data-do="left">ไม่รอแล้ว</button>${j.phone ? callLink(j.phone, j.custName, { icon: '📞 ' }) : ''}</div></div>` }).join('') || '<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🛋</div><div class="empty-title">ตอนนี้ไม่มีลูกค้านั่งรอ</div></div>'}</div>
        ${b.list.length ? '<div style="text-align:center;margin-top:14px"><button class="btn btn-sm btn-ghost" id="lg-jobs">อัปเดตขั้นตอนซ่อมที่ใบสั่งซ่อม →</button></div>' : ''}
      </div>`
    const $ = id => container.querySelector('#' + id)
    $('lg-tv').addEventListener('click', play); $('lg-jobs')?.addEventListener('click', () => navigate('/service/jobs'))
    $('lg-add').addEventListener('click', () => { if (b.pick.length) return sit(null, b.pick); showToast('ยังไม่มีใบสั่งซ่อมที่เปิดอยู่ เปิดใบงานก่อน', 'warning'); navigate('/service/jobs') })
    container.querySelectorAll('.lg-do').forEach(el => el.addEventListener('click', () => {
      const j = jobs.find(x => x.id === el.dataset.id), k = el.dataset.do
      if (k === 'eta') sit(j)
      else if (k === 'call') save(j, { called: new Date().toISOString() }, 'บันทึกว่าเรียกลูกค้าแล้ว')
      else save(j, { left: new Date().toISOString() }, 'เอาออกจากจอแล้ว')
    }))
  }

  // จอลูกค้า: ทะเบียนกับขั้นตอนเท่านั้น ไม่ขึ้นชื่อลูกค้า
  function play() {
    if (tv) return
    const el = document.createElement('div'); let lock = null
    el.className = 'lgtv'; el.dataset.kiosk = ''
    el.innerHTML = `${CSS}<div class="lgtv-h"><b>สถานะรถของท่าน</b><span id="lgtv-t"></span></div><div class="lgtv-g" id="lgtv-g"></div><div class="lgtv-x"><button class="btn btn-secondary" id="lgtv-f">⛶ เต็มจอ</button><button class="btn btn-secondary" id="lgtv-x">✕ ออก</button></div>`
    document.body.appendChild(el)
    const wake = () => { try { navigator.wakeLock?.request('screen').then(l => { lock = l }).catch(() => {}) } catch { /* จอดับตามเครื่องตั้งไว้ */ } }
    const seen = () => { if (document.visibilityState === 'visible') wake() }, full = () => el.requestFullscreen?.().catch?.(() => {}), key = e => { if (e.key === 'Escape') tv?.close() }
    tv = {
      draw() {
        el.querySelector('#lgtv-t').textContent = bkkTime(new Date()) + ' น.'
        el.querySelector('#lgtv-g').innerHTML = loungeBoard(jobs || []).list.slice(0, 12).map(x => `<div class="lgtv-c ${x.ready ? 'ok' : ''}"><div class="lgtv-p">${escHtml(x.j.plate || carOf(x.j))}</div><div class="lgtv-s">${x.icon} ${x.ready ? 'รถพร้อมแล้ว เชิญที่เคาน์เตอร์' : x.label + (x.j.lounge.eta && !x.late ? ` · คาดว่าเสร็จ ${escHtml(x.j.lounge.eta)} น.` : '')}</div><div class="lgtv-b">${LOUNGE_STAGE.map((_, i) => `<i class="${i <= x.stage ? 'on' : ''}"></i>`).join('')}</div></div>`).join('') || '<div class="lgtv-s">ยินดีต้อนรับสู่ศูนย์บริการ</div>'
      },
      close() { document.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', seen); lock?.release?.().catch?.(() => {}); if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {}); el.remove(); tv = null; draw() },
    }
    document.addEventListener('keydown', key); document.addEventListener('visibilitychange', seen)
    el.querySelector('#lgtv-x').addEventListener('click', () => tv?.close()); el.querySelector('#lgtv-f').addEventListener('click', full)
    wake(); full(); tv.draw()
  }

  container.innerHTML = '<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>'
  watch()
  const offFilter = on('activeCompanyFilter', watch)
  if (new URLSearchParams(location.search).get('tv') === '1') play()
  return function cleanupWaitingLounge() { off(); offFilter(); clearInterval(tick); tv?.close() }
}
