/**
 * จอโชว์รูม — ป้ายหมุนบนทีวี
 * Route: /settings/digital-signage (เปิดบนทีวีให้เล่นเลย: ?play=1)
 * (v1.0.3286) เดิมบันทึก "Playlist ไปยังจอ" แต่ไม่มีอะไรเอาไปแสดง ตอนนี้เล่นเต็มจอได้จริง
 * แคมเปญที่ลูกค้าได้และยังไม่หมดเขตขึ้นจอเอง หมดเขตแล้วหายเอง
 */
import { deletedToast } from '../../utils/undoDelete.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listLive, watchDocs, createDoc, updateDocData, softDelete, readDoc, setDocData } from '../../core/db.js'
import { navigate } from '../../core/router.js'
import { escHtml as esc } from '../../utils/escape.js'
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { getOrgInfo } from '../../utils/print.js'
import { copyText } from '../../utils/copyText.js'
import { qrSvg } from '../../utils/qr.js'
import { leadFormUrl, withUtm } from '../../utils/publicLinks.js'
import { uploadFile, STORAGE_ENABLED } from '../../utils/storage.js'
import { screenSlides, slideSecs, SLIDE_BG } from '../../utils/signage.js'

const field = (label, input) => `<div class="input-group" style="margin:0"><label class="input-label">${label}</label>${input}</div>`
const RELOAD_MS = 5 * 60e3
const askUrl = model => withUtm(leadFormUrl({ model: model || '' }), { source: 'walk-in', medium: 'signage', campaign: String(model || '').trim() })

/** หน้าตาป้าย ใช้ตัวเดียวกันทั้งตัวอย่างและจอจริง (ขนาดยืดตามกรอบด้วย cqw) */
function slideHtml(s, shop, qr = true) {
  const photo = /^https:\/\//.test(s.image || '') ? s.image : ''
  return `<div class="sg-slide" style="--bg:${/^#[0-9a-f]{3,8}$/i.test(s.bg || '') ? s.bg : SLIDE_BG[0]}">
    ${photo ? `<img class="sg-img" src="${esc(photo)}" alt="">` : ''}
    <div class="sg-in">
      ${s.kicker ? `<div class="sg-k">${esc(s.kicker)}</div>` : ''}
      <div class="sg-t">${esc(s.title || '')}</div>
      ${s.lines.map(l => `<div class="sg-l">${esc(l)}</div>`).join('')}
      ${Number(s.price) > 0 ? `<div class="sg-p">${formatCurrency(s.price)}</div>` : ''}
    </div>
    <div class="sg-foot"><span>${esc([shop.name, shop.phone].filter(Boolean).join(' · '))}${s.foot ? `<br>${esc(s.foot)}` : ''}</span>${qr ? `<span class="sg-qr">${qrSvg(askUrl(s.model), { size: 200, border: 2 })}<i>สแกนสอบถาม</i></span>` : ''}</div>
  </div>`
}
const CSS = `<style>
.sg-box{container-type:inline-size;aspect-ratio:16/9;border-radius:var(--radius);overflow:hidden;position:relative}
.sg-play{container-type:size;position:fixed;inset:0;z-index:100000;background:#000;cursor:none}
.sg-play.show{cursor:default}
.sg-slide{--u:1cqw;position:absolute;inset:0;background:radial-gradient(120% 140% at 85% 0%,color-mix(in srgb,var(--bg) 70%,#fff) 0%,var(--bg) 45%,color-mix(in srgb,var(--bg) 55%,#000) 100%);color:#fff;display:flex;flex-direction:column;justify-content:space-between;padding:calc(4.5*var(--u)) calc(5*var(--u));animation:sg-in .7s ease}
.sg-play .sg-slide{--u:min(1cqw,1.7778cqh)}
@container (orientation:portrait){.sg-play .sg-slide{--u:1.6cqw}}
@keyframes sg-in{from{opacity:0;transform:scale(1.015)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.sg-slide{animation:none}}
.sg-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sg-img~.sg-in,.sg-img~.sg-foot{text-shadow:0 .2em .8em rgba(0,0,0,.75)}
.sg-img+.sg-in::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.6),rgba(0,0,0,.05) 70%);z-index:-1}
.sg-in{position:relative;z-index:1;flex:1;display:flex;flex-direction:column;justify-content:center;gap:calc(1.1*var(--u));min-height:0}
.sg-img+.sg-in{position:static;z-index:auto;isolation:auto}
.sg-img+.sg-in>*{position:relative;z-index:1}
.sg-img+.sg-in::before{z-index:0}
.sg-k{font-size:calc(2.1*var(--u));opacity:.85}
.sg-t{font-size:calc(6*var(--u));font-weight:800;line-height:1.15;overflow-wrap:anywhere}
.sg-l{font-size:calc(3.1*var(--u));line-height:1.35;overflow-wrap:anywhere}
.sg-p{font-size:calc(5*var(--u));font-weight:800}
.sg-foot{position:relative;z-index:1;display:flex;justify-content:space-between;align-items:flex-end;gap:calc(2*var(--u));font-size:calc(1.7*var(--u));line-height:1.5;opacity:.95}
.sg-qr{background:#fff;color:#111;border-radius:calc(1*var(--u));padding:calc(.7*var(--u));text-align:center;text-shadow:none;flex:none}
.sg-qr svg{display:block;width:calc(11*var(--u));height:calc(11*var(--u))}
.sg-qr i{font-style:normal;font-size:calc(1.3*var(--u));line-height:1.6}
.sg-ctl{position:absolute;top:16px;right:16px;z-index:5;display:flex;gap:8px;opacity:0;transition:opacity .3s}
.sg-play.show .sg-ctl,.sg-ctl:focus-within{opacity:1}
.sg-item{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--border)}
.sg-item:last-child{border:0}
.sg-th{width:120px;flex:none;border-radius:8px}
</style>`

export default async function DigitalSignagePage(container) {
  const myGen = container.__routerGen, shop = getOrgInfo()
  const raw = { programs: [], slides: [], hidden: [] }
  let at = 0, player = null

  const all = () => screenSlides(raw.programs, raw.slides, { today: todayBangkok(), hidden: raw.hidden })
  const live = () => all().filter(s => s.active)
  async function load() {
    const [programs, slides, cfg] = await Promise.all([listLive('sales_programs', [], 'dateFrom', 'desc', 1000).catch(() => null), listLive('signage_slides', [], 'title', 'asc', 200).catch(() => null), readDoc('service_settings', 'signage').catch(() => null)])
    // เน็ตหลุดระหว่างเล่น: ใช้ชุดเดิมต่อ ดีกว่าจอว่าง
    if (programs) raw.programs = programs
    if (slides) raw.slides = slides
    if (cfg) raw.hidden = cfg.hidden || []
  }
  const alive = () => container.__routerGen === myGen
  const refresh = async () => { await load(); if (alive()) render() }

  function render() {
    const rows = all(), on = rows.filter(s => s.active), cur = on[at % Math.max(on.length, 1)]
    container.innerHTML = `${CSS}
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact"><div class="page-header">
          <div><div class="page-title">📺 จอโชว์รูม</div><div class="page-subtitle">${on.length ? `กำลังใช้ ${on.length} ป้าย แคมเปญที่หมดเขตจะหายไปเอง` : 'ยังไม่มีป้ายที่ขึ้นจอได้'}</div></div>
          <div class="page-actions"><button class="btn btn-secondary" id="sg-link">🔗 ลิงก์สำหรับทีวี</button><button class="btn btn-secondary" id="sg-add">+ ทำป้าย</button><button class="btn btn-primary" id="sg-play" ${on.length ? '' : 'disabled'}>▶️ เล่นเต็มจอ</button></div>
        </div></section>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));gap:16px;align-items:start">
          <div><div class="sg-box">${cur ? slideHtml(cur, shop) : '<div style="position:absolute;inset:0;display:grid;place-items:center;background:var(--surface-2);color:var(--text-muted);padding:20px;text-align:center">ใส่แคมเปญที่ลูกค้าได้ หรือกด + ทำป้าย</div>'}</div>
            ${on.length > 1 ? `<div style="display:flex;gap:8px;align-items:center;margin-top:8px"><button class="btn btn-secondary btn-sm" id="sg-prev" aria-label="ป้ายก่อนหน้า">◀</button><span style="flex:1;text-align:center;font-size:0.82rem;color:var(--text-muted)">ป้ายที่ ${at % on.length + 1} จาก ${on.length}</span><button class="btn btn-secondary btn-sm" id="sg-next" aria-label="ป้ายถัดไป">▶</button></div>` : ''}
          </div>
          <div class="card" style="padding:4px 14px">
            ${rows.map(s => `<div class="sg-item">
              <div class="sg-box sg-th">${slideHtml(s, { name: '' }, false)}</div>
              <div style="flex:1 1 140px;min-width:0"><b style="overflow-wrap:anywhere">${esc(s.title || '')}</b>
                <div style="font-size:0.78rem;color:var(--text-muted);overflow-wrap:anywhere">${[s.auto ? `จากแคมเปญ ${s.kicker}` : 'ป้ายที่ทำเอง', s.ended ? 'หมดเขตแล้ว' : s.foot.split(' · ')[0], `${slideSecs(s)} วินาที`].filter(Boolean).map(esc).join(' · ')}</div></div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                ${s.ended ? '' : `<button class="btn btn-sm ${s.active ? 'btn-secondary' : 'btn-primary'}" data-on="${esc(s.id)}">${s.active ? 'ซ่อน' : 'ขึ้นจอ'}</button>`}
                ${s.auto ? `<button class="btn btn-sm btn-ghost" data-prog>ดูแคมเปญ</button>` : `<button class="btn btn-sm btn-ghost" data-edit="${esc(s.id)}">แก้ไข</button><button class="btn btn-sm btn-ghost" data-del="${esc(s.id)}" style="color:var(--danger)">ลบ</button>`}
              </div></div>`).join('') || '<div style="padding:24px 0;text-align:center;color:var(--text-muted)">แคมเปญของแบรนด์ โชว์รูม และไฟแนนซ์ที่ใช้อยู่จะขึ้นที่นี่เอง</div>'}
          </div>
        </div>
      </div>`
    const $ = x => container.querySelector(x), step = n => () => { at = (at + n + on.length) % on.length; render() }
    $('#sg-play').addEventListener('click', play); $('#sg-add').addEventListener('click', () => form())
    $('#sg-link').addEventListener('click', () => copyText(location.origin + '/settings/digital-signage?play=1', '🔗 คัดลอกแล้ว เปิดลิงก์นี้ในทีวีที่เข้าสู่ระบบไว้ จอจะเล่นเอง'))
    $('#sg-prev')?.addEventListener('click', step(-1)); $('#sg-next')?.addEventListener('click', step(1))
    container.querySelectorAll('[data-prog]').forEach(b => b.addEventListener('click', () => navigate('/crm/programs')))
    container.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => form(raw.slides.find(s => s.id === b.dataset.edit))))
    container.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'ลบป้าย', message: 'ลบป้ายนี้ออกจากจอ?', confirmText: 'ลบ', danger: true })) return
      try { await softDelete('signage_slides', b.dataset.del) } catch { return showToast('ลบไม่สำเร็จ', 'error') }
      deletedToast('signage_slides', b.dataset.del, refresh); refresh()
    }))
    container.querySelectorAll('[data-on]').forEach(b => b.addEventListener('click', async () => {
      const s = rows.find(x => x.id === b.dataset.on)
      try {
        if (s.auto) { const hidden = s.active ? [...raw.hidden, s.programId] : raw.hidden.filter(i => i !== s.programId); await setDocData('service_settings', 'signage', { hidden }); raw.hidden = hidden } else await updateDocData('signage_slides', s.id, { active: !s.active })
      } catch { return showToast('บันทึกไม่สำเร็จ', 'error') }
      refresh()
    }))
  }

  function form(s = null) {
    let bg = s?.bg || SLIDE_BG[0]
    openModal({
      title: s ? '✏️ แก้ไขป้าย' : '+ ทำป้าย', size: 'sm', confirmText: '💾 บันทึก',
      body: `<div style="display:grid;gap:12px">
        ${field('หัวข้อ *', `<input class="input" id="sl-title" value="${esc(s?.title || '')}">`)}
        ${field('ข้อความ', `<textarea class="input" id="sl-desc" rows="2">${esc(s?.desc || '')}</textarea>`)}
        ${field('ราคา (ถ้ามี)', `<input class="input" id="sl-price" type="number" inputmode="numeric" min="0" value="${s?.price || ''}">`)}
        ${field('แสดงถึงวันที่ (ว่าง = ไม่มีกำหนด)', `<input class="input" id="sl-until" type="date" value="${esc(s?.until || '')}">`)}
        ${field('รูปพื้นหลัง (ลิงก์ https)', `<input class="input" id="sl-img" type="url" value="${esc(s?.image || '')}" placeholder="https://">${STORAGE_ENABLED ? '<label class="btn btn-sm btn-secondary" style="margin-top:6px">📷 เลือกรูปจากเครื่อง<input type="file" accept="image/*" id="sl-file" hidden></label>' : ''}`)}
        <div><div class="input-label" style="margin-bottom:6px">สีพื้น (เมื่อไม่มีรูป)</div><div style="display:flex;gap:8px;flex-wrap:wrap" role="radiogroup" aria-label="สีพื้น">${SLIDE_BG.map(c => `<button type="button" role="radio" data-bg="${c}" aria-label="สี ${c}" aria-checked="${c === bg}" style="width:36px;height:36px;border-radius:50%;background:${c};border:3px solid ${c === bg ? 'var(--text)' : 'transparent'};cursor:pointer"></button>`).join('')}</div></div>
        ${field('แสดงนานกี่วินาที', `<input class="input" id="sl-dur" type="number" inputmode="numeric" min="3" max="120" value="${slideSecs(s)}">`)}</div>`,
      async onConfirm() {
        const v = id => document.getElementById(id)?.value.trim() || '', image = v('sl-img')
        const bad = !v('sl-title') ? 'ใส่หัวข้อ' : image && !/^https:\/\//.test(image) ? 'ลิงก์รูปต้องขึ้นต้นด้วย https://' : ''
        if (bad) { showToast('❗ ' + bad, 'error'); return false }
        const row = { title: v('sl-title'), desc: v('sl-desc'), price: Math.max(0, Number(v('sl-price')) || 0), until: v('sl-until'), image, bg, duration: slideSecs({ duration: v('sl-dur') }) }
        try { s ? await updateDocData('signage_slides', s.id, row) : await createDoc('signage_slides', { ...row, active: true }) } catch { showToast('บันทึกไม่สำเร็จ', 'error'); return false }
        showToast('✅ บันทึกป้ายแล้ว', 'success'); await refresh()
      },
    })
    document.querySelectorAll('[data-bg]').forEach(b => b.addEventListener('click', () => {
      bg = b.dataset.bg
      document.querySelectorAll('[data-bg]').forEach(x => { const on = x === b; x.style.borderColor = on ? 'var(--text)' : 'transparent'; x.setAttribute('aria-checked', on) })
    }))
    document.getElementById('sl-file')?.addEventListener('change', async e => {
      const f = e.target.files?.[0]; if (!f) return
      showToast('⏳ กำลังอัปโหลดรูป')
      try { const r = await uploadFile(f, 'signage'); if (r.demo) throw new Error('demo'); document.getElementById('sl-img').value = r.url; showToast('✅ ใส่รูปแล้ว กดบันทึก', 'success') } catch { showToast('อัปโหลดรูปไม่ได้ วางลิงก์รูปแทนได้', 'error') }
    })
  }

  // ── เล่นเต็มจอ ──
  function play() {
    if (player) return
    const el = document.createElement('div')
    el.className = 'sg-play'; el.dataset.kiosk = ''
    el.innerHTML = `${CSS}<div id="sg-stage"></div><div class="sg-ctl"><button class="btn btn-secondary" id="sg-full">⛶ เต็มจอ</button><button class="btn btn-secondary" id="sg-x">✕ ออก</button></div>`
    document.body.appendChild(el)
    let n = 0, t = 0, hide = 0, lock = null, shown = ''
    const next = () => {
      const on = live(), s = on[n % Math.max(on.length, 1)]
      const html = s ? slideHtml(s, shop) : `<div class="sg-slide" style="--bg:#212121"><div class="sg-in"><div class="sg-t">${esc(shop.name || '')}</div></div></div>`
      if (html !== shown) { el.querySelector('#sg-stage').innerHTML = html; shown = html }
      n++; clearTimeout(t); t = setTimeout(next, slideSecs(s) * 1000)
    }
    const poll = setInterval(load, RELOAD_MS)
    const stopWatch = watchDocs('signage_slides', [], 'title', 'asc', 200, rows => { raw.slides = rows.filter(s => !s.deleted) })
    const wake = () => { try { navigator.wakeLock?.request('screen').then(l => { lock = l }).catch(() => {}) } catch { /* จอดับตามเครื่องตั้งไว้ */ } }
    const seen = () => { if (document.visibilityState === 'visible') wake() }
    const full = () => el.requestFullscreen?.().catch?.(() => {})
    const show = () => { el.classList.add('show'); clearTimeout(hide); hide = setTimeout(() => el.classList.remove('show'), 4000) }
    const key = e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') next(); else show() }
    function close() {
      clearTimeout(t); clearTimeout(hide); clearInterval(poll); stopWatch?.(); lock?.release?.().catch?.(() => {})
      document.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', seen)
      if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {})
      el.remove(); player = null; if (alive()) render()
    }
    player = { close }
    document.addEventListener('keydown', key); document.addEventListener('visibilitychange', seen)
    ;['mousemove', 'touchstart'].forEach(ev => el.addEventListener(ev, show, { passive: true }))
    el.querySelector('#sg-x').addEventListener('click', close); el.querySelector('#sg-full').addEventListener('click', full)
    wake(); full(); show(); next()
  }
  await load()
  if (!alive()) return
  render()
  if (new URLSearchParams(location.search).get('play') === '1') play()
  return () => player?.close()
}
