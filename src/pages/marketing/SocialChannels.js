/**
 * ช่องทางโซเชียล — /marketing/channels (v1.0.974)
 * แชตรวม (LINE OA + Messenger + IG) · โพสต์ลงเพจ/IG · โฆษณา Meta · บัญชีของทีม/โชว์รูม/เซลส์ · วิธีเชื่อม
 * token ทุกตัวอยู่ฝั่งเซิร์ฟเวอร์ (workers/social.js) — หน้านี้ไม่เห็นและไม่เก็บ token เลย
 */
import { unfilled } from '../../utils/smsText.js'
import { keepOpt } from '../../utils/keepOpt.js'
import { publicOrigin } from '../../utils/publicLinks.js'
import './channels.css'
import { takeDraft } from '../../utils/postPlan.js'
import { watchDocs, createDoc, updateDocData, softDelete, listDocs } from '../../core/db.js'
import { showToast, friendlyError } from '../../core/store.js'
import { escHtml as esc } from '../../utils/escape.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { timeAgo, formatCurrency, todayBangkok, ymdBangkok } from '../../utils/format.js'
import { copyText } from '../../utils/copyText.js'
import { myName } from '../../utils/myName.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { myEffectiveCompanyId, companyScopeFilters } from '../../core/companyScope.js'
import { campaignResults, accountResults, accountSpend, withSpend, spendSummary } from '../../utils/socialAccounts.js'
import { navigate } from '../../core/router.js'
import { getSalesStaff } from '../../data/masterData.js'
import { getVehicles } from '../../data/vehicleDatabase.js'
import { suggestCustomerReply, generateSocialContent, aiErrorText } from '../../utils/ai.js'
import { catalogContext } from '../../utils/salesAi.js'
import { openQuickLead } from '../../utils/quickLead.js'
import { socialStatus, metaInbox, metaReply, metaPost, metaAds, metaAdsUpdate, lineReply, shareLinks, googlePlaces } from '../../utils/socialApi.js'
import { PLATFORM_GUIDE, SECRET_STEPS, LEVELS, ACCOUNT_PLATFORMS } from '../../utils/socialGuide.js'
import { createAutoTab, leadFormLink } from './channelsAuto.js'
import { goLiveHtml } from './channelsGoLive.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { createKeysCard } from './channelsKeys.js'
import { createPostSched, postWarnings } from './channelsPostSched.js'
const LEVEL_ORDER_UI = { team: 0, showroom: 1, sales: 2 }

const TABS = { inbox: '💬 แชตรวม', auto: '🤖 ตอบอัตโนมัติ', post: '📝 โพสต์', ads: '📣 โฆษณา', maps: '📍 Google Maps', accounts: '👥 บัญชี', guide: '🧭 วิธีเชื่อม' }
const KIND = { line: { icon: '💚', label: 'LINE' }, messenger: { icon: '📘', label: 'Messenger' }, instagram: { icon: '📸', label: 'IG' } }
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const lsSet = (k, v) => { try { localStorage.setItem(k, v) } catch {} }
const ms = v => { if (!v) return 0; const d = v?.toDate ? v.toDate() : new Date(v); return isNaN(d) ? 0 : d.getTime() }
const iso = v => { const t = ms(v); return t ? new Date(t).toISOString() : '' }

export default async function SocialChannelsPage(container) {
  const myGen = container.__routerGen
  const alive = () => container.__routerGen === myGen && container.isConnected
  const manager = isManagerRole()

  const urlTab = new URLSearchParams(location.search || '').get('tab')
  let tab = TABS[urlTab] ? urlTab : TABS[lsGet('ch-tab', '')] ? lsGet('ch-tab', 'inbox') : 'inbox'
  let status = null, statusErr = '', statusLoading = true
  let metaStored = []
  // (v1.0.1128) แท็บ 🤖 ตอบอัตโนมัติ — วาดใหม่เฉพาะตอนอยู่แท็บนี้
  const keysCard = createKeysCard({ rerender: () => { if (alive() && tab === 'guide') render() }, onChanged: () => { loadStatus() } })
  const postSched = createPostSched({ onSaved: at => markPlan({ status: 'scheduled', publishDate: ymdBangkok(at), autoAt: at }), getDraft: () => { readPost(); return { pageIds: [...postDraft.pages], message: postDraft.message, imageUrl: postDraft.imageUrl, link: postDraft.link, toInstagram: postDraft.toIg } }, getPages: () => status?.meta?.pages || [], rerender: () => { if (alive() && tab === 'post') render() } })
  const autoTab = createAutoTab({ getStatus: () => status, rerender: () => { if (alive() && tab === 'auto') render() } })
  let lineThreads = [], metaConvs = [], metaLoaded = false, metaLoading = false, metaErr = ''
  // (v1.0.1132) ?f=reply เปิดมาที่แชตรอตอบเลย (ลิงก์จากทีม AI)
  let filter = new URLSearchParams(location.search || '').get('f') === 'reply' ? 'reply' : 'all', q = ''
  if (filter === 'reply') tab = 'inbox'
  let openKey = '', lineMsgs = [], stopMsgs = null, replyDraft = ''
  // (v1.0.1024) ห้องแชต LINE ↔ ลูกค้าในระบบ (จับจาก lineUserId) — มีแล้วขึ้น "ดูลูกค้า" แทน "เป็น Lead" กันลูกค้าซ้ำ
  const briefs = new Map() // threadId → สรุปลูกค้า (v1.0.3336)
  const linked = new Map() // threadId → customer | null
  // ?open=<threadId> (จากหน้าลูกค้า) → เปิดห้องแชตนั้นเลยเมื่อโหลดรายการเสร็จ
  let pendingOpen = new URLSearchParams(location.search || '').get('open') || ''
  let accounts = []
  // (v1.0.988) ผล Lead/จอง ต่อบัญชี (ลูกค้าที่เพิ่มแบบเลือก "จากบัญชีไหน")
  let accRes = null, campRes = null
  const thisMonth = todayBangkok().slice(0, 7)
  function loadAccRes() {
    if (accRes) return
    accRes = {}
    listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 3000).then(r => { accRes = accountResults(r, thisMonth); campRes = campaignResults(r, thisMonth); if (alive() && (tab === 'accounts' || tab === 'ads')) render() }).catch(() => {})
  }
  let ads = null, adsErr = '', adsLoading = false
  const postDraft = { message: '', imageUrl: '', link: '', pages: new Set(), toIg: false, from: '' }
  // (v1.0.3316) ข้อความที่ส่งมาจากปฏิทินโพสต์ / AI เขียนโพสต์ / อ่านเอกสาร → เปิดแท็บโพสต์พร้อมข้อความ
  const sent = takeDraft()
  if (sent) { tab = 'post'; Object.assign(postDraft, { message: sent.text, imageUrl: sent.imageUrl, from: sent.from }) }
  const markPlan = data => { const id = postDraft.from; if (id) { postDraft.from = ''; updateDocData('content_calendar', id, data).catch(() => {}) } }

  container.innerHTML = `
    <div class="page-content ch-page fx-page">
      <section class="fx-hero fx-compact">
      <div class="page-header ch-head">
        <div><h1 class="page-title">🔗 ช่องทางโซเชียล</h1>
          <p class="page-subtitle">แชตลูกค้าจากทุกช่องทางในที่เดียว · โพสต์ลงเพจ · ดูและคุมงบโฆษณา · บัญชีของทีม โชว์รูม และเซลส์</p></div>
        <button class="btn btn-secondary btn-sm" id="ch-refresh">🔄 ตรวจสถานะ</button>
      </div>
      <div class="ch-status" id="ch-status"></div>
      <div class="ch-tabs" role="group">${Object.entries(TABS).map(([k, v]) => `<button type="button" data-tab="${k}">${v}</button>`).join('')}</div>
      </section>
      <div id="ch-body"></div>
    </div>`
  const $ = s => container.querySelector(s)
  const body = () => $('#ch-body')

  // ── ข้อมูล ──
  async function loadStatus() {
    statusLoading = true; statusErr = ''; renderStatus()
    try { status = await socialStatus() } catch (e) { statusErr = e.message; status = null }
    statusLoading = false
    if (!alive()) return
    renderStatus()
    if (tab === 'inbox' && status?.meta?.pages?.length && !metaLoaded) loadMeta()
    else render()
  }
  async function loadMeta() {
    const pages = status?.meta?.pages || []
    if (!pages.length || metaLoading) return
    metaLoading = true; metaErr = ''; render()
    const out = [], errs = []
    await Promise.all(pages.flatMap(p => ['messenger', ...(p.ig ? ['instagram'] : [])].map(async plat => {
      try {
        const r = await metaInbox(p.id, plat)
        ;(r.conversations || []).forEach(c => out.push({ ...c, kind: plat, pageId: p.id, pageName: plat === 'instagram' ? `@${p.ig.username || p.name}` : p.name }))
      } catch (e) { errs.push(`${p.name}: ${e.message}`) }
    })))
    metaConvs = out; metaErr = errs.join(' · '); metaLoaded = true; metaLoading = false
    if (alive()) render()
  }
  watchDocs('social_threads', [], 'lastAt', 'desc', 300, rows => {
    if (!alive()) return
    // (v1.0.1129) แชต Facebook/IG ที่ webhook เก็บไว้ (ให้ AI มีประวัติ) แสดงผ่านรายการสดจาก Meta อยู่แล้ว — ไม่โชว์ซ้ำเป็น LINE
    lineThreads = rows.filter(r => !r.deleted && (!r.platform || r.platform === 'line'))
    metaStored = rows.filter(r => !r.deleted && (r.platform === 'messenger' || r.platform === 'instagram'))
    if (pendingOpen && lineThreads.some(r => r.id === pendingOpen)) { const k = `line:${pendingOpen}`; pendingOpen = ''; tab = 'inbox'; openThread(k); return }
    if (tab === 'inbox') render()
  })
  watchDocs('social_channels', [], 'createdAt', 'desc', 500, rows => {
    if (!alive()) return
    accounts = rows.filter(r => !r.deleted)
    if (tab === 'accounts') render()
  })

  // ── สถานะเชื่อมต่อ ──
  function renderStatus() {
    const el = $('#ch-status'); if (!el) return
    if (statusLoading && !status) { el.innerHTML = '<span class="ch-pill">⏳ กำลังตรวจการเชื่อมต่อ…</span>'; return }
    if (statusErr) { el.innerHTML = `<span class="ch-pill bad">⚠️ ตรวจสถานะไม่ได้: ${esc(/failed to fetch|network|load failed/i.test(statusErr) ? 'ต่อเซิร์ฟเวอร์ไม่ได้ (เน็ตหลุดหรือช้า) กด 🔄 ตรวจสถานะ อีกครั้ง' : friendlyError(statusErr))}</span>`; return }
    const s = status || {}
    const pages = s.meta?.pages || []
    const pill = (ok, label, extra = '') => `<span class="ch-pill ${ok ? 'ok' : ''}">${ok ? '✅' : '⚪'} ${label}${extra}</span>`
    el.innerHTML = [
      pill(s.line?.configured, '💚 LINE OA', s.line?.extra?.length ? ` + อีก ${s.line.extra.length} บัญชี` : ''),
      pill(s.meta?.configured && pages.length, '📘 Facebook', pages.length ? ` · ${pages.length} เพจ` : ''),
      pill(pages.some(p => p.ig), '📸 Instagram', pages.filter(p => p.ig).length ? ` · ${pages.filter(p => p.ig).length} บัญชี` : ''),
      pill(s.metaAds?.configured, '📣 โฆษณา Meta'),
      pill(false, '🎵 TikTok'),
      pill(s.google?.configured, '📍 Google Maps'),
      s.meta?.error ? `<span class="ch-pill bad">⚠️ ${esc(s.meta.error)}</span>` : '',
    ].join('')
  }

  // ── แท็บ ──
  function render() {
    if (!alive()) return
    // เก็บข้อความที่กำลังพิมพ์ + ตำแหน่งเคอร์เซอร์ไว้ (ข้อมูลใหม่เข้ามาระหว่างพิมพ์จะไม่ทำให้ข้อความหาย)
    const act = document.activeElement
    const focusId = act && container.contains(act) ? act.id : ''
    const caret = focusId ? act.selectionStart : null
    if ($('#ch-text')) replyDraft = $('#ch-text').value
    if ($('#ps-msg')) readPost()
    container.querySelectorAll('.ch-tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab))
    const el = body()
    if (tab === 'inbox') el.innerHTML = inboxHtml()
    else if (tab === 'post') el.innerHTML = postHtml()
    else if (tab === 'ads') el.innerHTML = adsHtml()
    else if (tab === 'accounts') { loadAccRes(); el.innerHTML = accountsHtml() }
    else if (tab === 'maps') el.innerHTML = mapsHtml()
    else if (tab === 'auto') el.innerHTML = autoTab.html()
    else el.innerHTML = guideHtml()
    if (tab === 'inbox') { const t = el.querySelector('.ch-msgs'); if (t) t.scrollTop = t.scrollHeight }
    if (focusId) { const f = container.querySelector('#' + focusId); if (f) { f.focus(); try { if (caret != null) f.setSelectionRange(caret, caret) } catch {} } }
  }
  const notConnected = (what, k = 'facebook') => `<div class="ch-note">⚪ ยังไม่ได้เชื่อม ${what} — <button type="button" class="ch-linkbtn" data-goto-guide="${k}">ดูวิธีเชื่อม (ทำครั้งเดียว)</button></div>`

  // ── แชตรวม ──
  function items() {
    const line = lineThreads.map(t => ({ key: `line:${t.id}`, kind: 'line', id: t.id, name: t.name || 'ลูกค้า LINE', snippet: t.lastText || '', at: ms(t.lastAt), unread: !!t.unread, needsReply: t.lastDirection === 'in' || !!t.needsHuman, human: !!t.needsHuman, owner: t.owner || '', ai: !!t.lastByAi, sub: t.channelName || 'LINE OA', chan: t.channel || 'main' }))
    const meta = metaConvs.map(c => {
      const last = c.messages[c.messages.length - 1]
      return { key: `${c.kind}:${c.id}`, kind: c.kind, id: c.id, name: c.withName, snippet: last?.text || '', at: ms(c.at), unread: c.unread > 0, needsReply: last ? !last.mine : false, sub: c.pageName, conv: c }
    })
    let all = [...line, ...meta].sort((a, b) => b.at - a.at)
    if (filter === 'reply') all = all.filter(i => i.needsReply).sort((a, b) => a.at - b.at) // รอนานสุดขึ้นก่อน
    else if (filter === 'mine') all = all.filter(i => i.owner && i.owner === myName())
    else if (filter.startsWith('oa:')) all = all.filter(i => i.kind === 'line' && i.chan === filter.slice(3))
    else if (filter !== 'all') all = all.filter(i => i.kind === filter)
    const qq = q.trim().toLowerCase()
    if (qq) all = all.filter(i => `${i.name} ${i.snippet} ${i.sub}`.toLowerCase().includes(qq))
    return all
  }
  // (v1.0.3332) บอกว่ารอมานานเท่าไหร่ เกิน 15 นาทีเหลือง เกิน 1 ชม.แดง
  const waitTag = at => { const m = Math.max(0, Math.floor((Date.now() - at) / 6e4)); return at ? `<span class="badge badge-${m >= 60 ? 'danger' : m >= 15 ? 'warning' : 'secondary'}" style="flex:none;font-size:0.68rem;white-space:nowrap" title="ลูกค้ารอคำตอบ">รอ ${m < 60 ? `${m} นาที` : m < 1440 ? `${Math.floor(m / 60)} ชม.` : `${Math.floor(m / 1440)} วัน`}</span>` : '<span class="ch-dot" title="รอตอบ"></span>' }
  function inboxHtml() {
    const list = items()
    const cur = list.find(i => i.key === openKey) || (openKey ? findItem(openKey) : null)
    const counts = { all: lineThreads.length + metaConvs.length, reply: [...lineThreads.filter(t => t.lastDirection === 'in'), ...metaConvs.filter(c => { const l = c.messages[c.messages.length - 1]; return l && !l.mine })].length }
    const extraOA = status?.line?.extra || []
    const chips = [['all', `ทั้งหมด ${counts.all}`], ['reply', `🔴 รอตอบ ${counts.reply}`], ...(lineThreads.some(t => t.owner && t.owner === myName()) ? [['mine', '👤 ของฉัน']] : []), ['line', '💚 LINE'],
      ...(extraOA.length ? [['oa:main', '💚 OA หลัก'], ...extraOA.map(c => ['oa:' + c.id, '💚 ' + c.name])] : []),
      ['messenger', '📘 Messenger'], ['instagram', '📸 IG']]
    const metaOk = status?.meta?.pages?.length
    return `
      <div class="ch-inbox ${cur ? 'has-open' : ''}">
        <div class="ch-list">
          <div class="ch-filters">${chips.map(([k, l]) => `<button type="button" class="ch-chip ${filter === k ? 'on' : ''}" data-filter="${k}">${l}</button>`).join('')}</div>
          <input class="input ch-search" id="ch-q" placeholder="🔎 ค้นหาชื่อหรือข้อความ" value="${esc(q)}">
          ${status && !metaOk && !statusLoading ? notConnected('Facebook/IG') : ''}
          ${metaLoading ? '<div class="ch-note">⏳ กำลังโหลดแชต Facebook/IG…</div>' : ''}
          ${metaErr ? `<div class="ch-note bad">⚠️ ${esc(metaErr)}</div>` : ''}
          ${metaOk && metaLoaded ? '<button type="button" class="ch-linkbtn" id="ch-reload-meta">🔄 โหลดแชต Facebook/IG ใหม่</button>' : ''}
          ${list.length ? list.map(i => `
            <button type="button" class="ch-item ${i.key === openKey ? 'on' : ''}" data-open="${esc(i.key)}">
              <span class="ch-av">${KIND[i.kind].icon}</span>
              <span class="ch-item-main"><b>${i.human ? '🙋 ' : ''}${esc(i.name)}${i.ai && !i.human ? ' <span class="ch-ai-tag">🤖</span>' : ''}</b><small>${esc(i.snippet.slice(0, 70)) || '—'}</small><em>${esc(i.sub)}${i.owner ? ` · 👤 ${esc(i.owner)}` : ''} · ${i.at ? esc(timeAgo(new Date(i.at).toISOString())) : ''}</em></span>
              ${i.needsReply ? waitTag(i.at) : ''}
            </button>`).join('') : `<div class="ch-empty">${counts.all ? 'ไม่พบแชตที่ตรงกับตัวกรอง' : 'ยังไม่มีแชตเข้ามา<br><small>ข้อความลูกค้าที่ทัก LINE OA จะเข้ามาที่นี่อัตโนมัติ</small>'}</div>`}
        </div>
        <div class="ch-thread">${cur ? threadHtml(cur) : '<div class="ch-empty">เลือกแชตทางซ้ายเพื่ออ่านและตอบ</div>'}</div>
      </div>`
  }
  function findItem(key) {
    const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)]
    if (kind === 'line') { const t = lineThreads.find(x => x.id === id); return t ? { key, kind, id, name: t.name || 'ลูกค้า LINE', sub: t.channelName || 'LINE OA', owner: t.owner || '' } : null }
    const c = metaConvs.find(x => x.id === id && x.kind === kind)
    return c ? { key, kind, id, name: c.withName, sub: c.pageName, conv: c } : null
  }
  function threadHtml(i) {
    const msgs = i.kind === 'line'
      ? lineMsgs.map(m => ({ text: m.text, mine: m.direction === 'out', at: iso(m.at), by: m.by }))
      : (i.conv?.messages || []).map(m => ({ text: m.text, mine: m.mine, at: m.at, by: m.mine ? '' : '' }))
    const hint = i.kind === 'line' ? 'ตอบจากแอปนับโควตา LINE OA' : 'ตอบได้ภายใน 24 ชม. หลังลูกค้าทักล่าสุด'
    return `
      <div class="ch-th-head">
        <button type="button" class="btn btn-ghost btn-sm ch-back" id="ch-back">‹ กลับ</button>
        <div class="ch-th-name"><b>${KIND[i.kind].icon} ${esc(i.name)}</b><small>${esc(i.sub)}${i.owner ? ` · ${esc(i.owner)} ดูแล` : ''}</small></div>
        ${i.kind === 'line' ? ownerBtn(i.id) + aiPauseBtn(i.id) : ''}
        ${i.kind === 'line' && linked.get(i.id) ? `<button type="button" class="btn btn-secondary btn-sm" id="ch-cust">👤 ดูลูกค้า</button>` : `<button type="button" class="btn btn-secondary btn-sm" id="ch-lead">+ เป็น Lead</button>`}
      </div>
      <div id="ch-brief">${i.kind === 'line' ? briefHtml(i.id) : ''}</div>
      <div class="ch-msgs">${msgs.length ? msgs.map(m => `<div class="ch-msg ${m.mine ? 'mine' : ''}"><div>${esc(m.text)}</div><small>${m.at ? esc(timeAgo(m.at)) : ''}${m.by && m.mine ? ` · ${esc(m.by)}` : ''}</small></div>`).join('') : '<div class="ch-empty">ยังไม่มีข้อความ</div>'}</div>
      <div class="ch-reply">
        <textarea class="input" id="ch-text" rows="2" placeholder="พิมพ์ตอบลูกค้า…">${esc(replyDraft)}</textarea>
        <div class="ch-reply-bar">
          <small>${hint}</small>
          <span><button type="button" class="btn btn-secondary btn-sm" id="ch-tpl">📋 ข้อความสำเร็จรูป</button>
          <button type="button" class="btn btn-secondary btn-sm" id="ch-ai">✨ AI ร่างคำตอบ</button>
          <button type="button" class="btn btn-primary btn-sm" id="ch-send">📤 ส่ง</button></span>
        </div>
      </div>`
  }
  function aiPauseBtn(id) {
    const t = lineThreads.find(x => x.id === id)
    if (!t) return ''
    const human = t.needsHuman ? '<span class="ch-human" title="ลูกค้าต้องการคุยกับพนักงาน">🙋 รอพนักงาน</span>' : ''
    return `${human}<button type="button" class="btn btn-ghost btn-sm" id="ch-aipause" data-id="${esc(id)}" title="หยุด/ให้ AI ตอบแชตนี้">${t.aiPaused ? '▶️ ให้ AI ตอบ' : '⏸ หยุด AI'}</button>`
  }
  async function toggleAiPause(id) {
    const t = lineThreads.find(x => x.id === id); if (!t) return
    try {
      await updateDocData('social_threads', id, { aiPaused: !t.aiPaused, ...(t.aiPaused ? {} : { needsHuman: false }) })
      t.aiPaused = !t.aiPaused
      showToast(t.aiPaused ? '⏸ AI จะไม่ตอบแชตนี้แล้ว' : '▶️ AI ตอบแชตนี้ได้แล้ว', 'success')
      render()
    } catch (e) { showToast(e.message, 'error') }
  }
  function openThread(key) {
    openKey = key; replyDraft = ''
    stopMsgs?.(); stopMsgs = null; lineMsgs = []
    const i = findItem(key)
    if (i?.kind === 'line') {
      stopMsgs = watchDocs('social_messages', [['threadId', '==', i.id]], 'at', 'asc', 300, rows => {
        if (!alive() || openKey !== key) return
        lineMsgs = rows
        renderThreadOnly()
      })
      const t = lineThreads.find(x => x.id === i.id)
      if (t?.unread) updateDocData('social_threads', i.id, { unread: false }).catch(() => {})
      if (t?.userId && !linked.has(i.id)) {
        listDocs('customers', [...companyScopeFilters(), ['lineUserId', '==', t.userId]], 'createdAt', 'desc', 5)
          .then(r => { linked.set(i.id, r.find(c => !c.deleted) || null); if (alive() && openKey === key && linked.get(i.id)) { render(); loadBrief(i.id) } })
          .catch(() => {})
      }
    }
    render()
  }
  // วาดเฉพาะส่วนข้อความ (ไม่ล้างช่องที่กำลังพิมพ์)
  function renderThreadOnly() {
    const i = findItem(openKey); const box = container.querySelector('.ch-msgs')
    if (!i || !box) return render()
    const tmp = document.createElement('div'); tmp.innerHTML = threadHtml(i)
    box.innerHTML = tmp.querySelector('.ch-msgs').innerHTML
    box.scrollTop = box.scrollHeight
  }
  async function sendReply() {
    const i = findItem(openKey); const ta = $('#ch-text'); const btn = $('#ch-send')
    const text = ta?.value.trim()
    if (!i || !text) { ta?.focus(); return }
    const blank = unfilled(text)
    if (blank.length) { showToast(`❗ เติม ${blank.join(' ')} ก่อนส่ง`, 'error'); ta.focus(); return }
    btn.disabled = true; btn.textContent = '⏳ กำลังส่ง…'
    try {
      if (i.kind === 'line') {
        const t = lineThreads.find(x => x.id === i.id), me = myName()
        await lineReply(i.id, text)
        if (t && !t.owner && me) claim(i.id, me).catch(() => {})
      }
      else {
        await metaReply(i.conv.pageId, i.conv.withId, text)
        i.conv.messages.push({ text, mine: true, at: new Date().toISOString() })
        // พนักงานตอบเอง → AI หยุดตอบแชตนี้ 30 นาที
        const sid = `${i.kind === 'instagram' ? 'ig' : 'fb'}_${String(i.conv.pageId).replace(/\D/g, '')}__${String(i.conv.withId).replace(/\D/g, '')}`
        if (metaStored.some(r => r.id === sid)) updateDocData('social_threads', sid, { lastHumanAt: new Date(), lastByAi: false, needsHuman: false, lastDirection: 'out' }).catch(() => {})
      }
      ta.value = ''; replyDraft = ''
      showToast('📤 ส่งแล้ว', 'success')
      if (i.kind !== 'line') render()
    } catch (e) { showToast(e.message, 'error') }
    finally { const b = $('#ch-send'); if (b) { b.disabled = false; b.textContent = '📤 ส่ง' } }
  }
  async function aiDraft() {
    const i = findItem(openKey); const btn = $('#ch-ai'); if (!i) return
    const msgs = i.kind === 'line' ? lineMsgs.filter(m => m.direction !== 'out').map(m => m.text) : (i.conv?.messages || []).filter(m => !m.mine).map(m => m.text)
    const last = msgs.slice(-3).join('\n')
    if (!last) { showToast('ยังไม่มีข้อความลูกค้าให้ AI ตอบ', 'info'); return }
    btn.disabled = true; btn.textContent = '⏳ กำลังคิด…'
    try {
      const draft = await suggestCustomerReply(last, { channel: KIND[i.kind].label, sender: i.name, catalog: catalogContext(last, getVehicles()) })
      if (draft && $('#ch-text')) { $('#ch-text').value = String(draft).trim(); $('#ch-text').focus() }
      else showToast('AI ยังตอบไม่ได้ตอนนี้', 'error')
    } catch (e) { showToast(aiErrorText(e), 'error') }
    finally { const b = $('#ch-ai'); if (b) { b.disabled = false; b.textContent = '✨ AI ร่างคำตอบ' } }
  }
  // (v1.0.3336) รู้จักลูกค้าก่อนตอบ: ใบจอง ใบเสนอราคา นัด อยู่ในแชตเลย ไม่ต้องเปิดอีกหน้า
  async function loadBrief(id) {
    const c = linked.get(id); if (!c || briefs.has(id)) return
    const m = await import('../../utils/lamiCommandCard.js')
    const b = await m.loadCustomerBrief(c).catch(() => null)
    if (!b?.text) return
    briefs.set(id, b.text)
    const box = container.querySelector('#ch-brief'); if (alive() && box && findItem(openKey)?.id === id) box.innerHTML = briefHtml(id)
  }
  const briefHtml = id => briefs.has(id) ? `<details class="ch-brief" ${innerWidth > 900 ? 'open' : ''}><summary>👤 ข้อมูลลูกค้าคนนี้</summary><div>${esc(briefs.get(id).split('\n').slice(1).join('\n'))}</div></details>` : ''
  // (v1.0.3336) ใครดูแลแชตนี้ กันตอบซ้อนหรือไม่มีใครตอบ ตอบคนแรก = เป็นคนดูแลเอง
  async function claim(id, name) {
    const t = lineThreads.find(x => x.id === id); if (!t) return
    await updateDocData('social_threads', id, { owner: name }); t.owner = name
    if (alive()) render()
  }
  const ownerBtn = id => { const t = lineThreads.find(x => x.id === id), me = myName(); return !t || !me ? '' : t.owner === me ? '<button type="button" class="btn btn-ghost btn-sm" id="ch-own" data-n="" title="แตะเพื่อปล่อยแชตนี้">✓ ฉันดูแล</button>' : `<button type="button" class="btn btn-ghost btn-sm" id="ch-own" data-n="${esc(me)}" title="รับแชตนี้มาดูแล">🙋 ${t.owner ? 'รับต่อ' : 'ฉันดูแล'}</button>` }
  function toLead() {
    const i = findItem(openKey); if (!i) return
    const msgs = i.kind === 'line' ? lineMsgs.filter(m => m.direction !== 'out').map(m => m.text) : (i.conv?.messages || []).filter(m => !m.mine).map(m => m.text)
    const source = i.kind === 'line' ? 'line' : i.kind === 'instagram' ? 'other' : 'facebook'
    const userId = i.kind === 'line' ? lineThreads.find(x => x.id === i.id)?.userId : ''
    openQuickLead({ name: i.name, pasteText: `${i.name}\n${msgs.slice(-5).join('\n')}`.slice(0, 1500), source, extra: userId ? { lineUserId: userId } : null })
    if (userId) linked.delete(i.id)
  }

  // ── โพสต์ ──
  function postHtml() {
    const pages = status?.meta?.pages || []
    const igOk = pages.some(p => p.ig && postDraft.pages.has(p.id))
    return `
      <div class="ch-grid2">
        <div class="ch-card">
          <div class="ch-card-h">📝 เขียนโพสต์</div>
          <textarea class="input" id="ps-msg" rows="7" placeholder="เช่น 🔥 DEEPAL S07 ดอกเบี้ย 0% ผ่อนเริ่ม 9,9xx บาท นัดทดลองขับได้ทุกวัน">${esc(postDraft.message)}</textarea>
          <div class="ch-row">
            <button type="button" class="btn btn-secondary btn-sm" id="ps-ai">✨ ให้ AI ช่วยเขียน/ขัดเกลา</button>
            <small id="ps-count">${postDraft.message.length} ตัวอักษร</small>
          </div>
          <label class="input-label">ลิงก์รูป (https) — ใส่ถ้าต้องการโพสต์รูป / ลง IG</label>
          <button type="button" class="btn btn-secondary btn-sm" id="ps-pick" style="margin-bottom:6px">🖼 เลือกจากรูปรถในสต็อก</button>
          <input class="input" id="ps-img" placeholder="https://…jpg" value="${esc(postDraft.imageUrl)}">
          <label class="input-label">ลิงก์แนบ (ไม่บังคับ)</label>
          <input class="input" id="ps-link" placeholder="https://lamom-one.pages.dev/…" value="${esc(postDraft.link)}">
        </div>
        <div class="ch-card">
          <div class="ch-card-h">📘 โพสต์ลงเพจ (อัตโนมัติ)</div>
          ${pages.length ? `
            <div class="ch-pages">${pages.map(p => `<label class="ch-pagepick"><input type="checkbox" data-page="${esc(p.id)}" ${postDraft.pages.has(p.id) ? 'checked' : ''}><span><b>${esc(p.name)}</b><small>${p.fans != null ? `${Number(p.fans).toLocaleString()} ถูกใจ` : ''}${p.ig ? ` · 📸 @${esc(p.ig.username || '')}` : ''}</small></span></label>`).join('')}</div>
            <label class="ch-check"><input type="checkbox" id="ps-ig" ${postDraft.toIg ? 'checked' : ''} ${igOk ? '' : 'disabled'}> ลง Instagram ด้วย ${igOk ? '(ต้องมีลิงก์รูป)' : '(เลือกเพจที่ผูก IG ก่อน)'}</label>
            <div class="ch-row"><button type="button" class="btn btn-primary" id="ps-go">🚀 โพสต์เลย</button>${postSched.buttonHtml()}</div>
            <div id="ps-result"></div>`
          : (statusLoading ? '<div class="ch-note">⏳ กำลังตรวจ…</div>' : notConnected('Facebook เพจ'))}
          <div class="ch-card-h" style="margin-top:14px">📤 แชร์ด้วยบัญชีส่วนตัว (เซลส์ทุกคนทำได้)</div>
          <div class="ch-share">
            <button type="button" class="btn btn-secondary btn-sm" data-share="line">💚 แชร์ทาง LINE</button>
            <button type="button" class="btn btn-secondary btn-sm" data-share="facebook">📘 แชร์ Facebook ส่วนตัว</button>
            <button type="button" class="btn btn-secondary btn-sm" data-share="copy">📋 คัดลอกไปโพสต์ TikTok/IG</button>
          </div>
          <small class="ch-muted">Facebook/LINE ส่วนตัวไม่มี API ให้โพสต์อัตโนมัติ — ปุ่มนี้เปิดหน้าแชร์ให้กดยืนยันเอง</small>
        </div>
      </div>
      ${pages.length ? postSched.html() : ''}`
  }
  function readPost() {
    postDraft.message = $('#ps-msg')?.value || ''
    postDraft.imageUrl = ($('#ps-img')?.value || '').trim()
    postDraft.link = ($('#ps-link')?.value || '').trim()
    postDraft.toIg = !!$('#ps-ig')?.checked
  }
  async function doPost() {
    readPost()
    const pageIds = [...postDraft.pages]
    if (!pageIds.length) { showToast('เลือกเพจก่อน', 'error'); return }
    if (!postDraft.message.trim() && !postDraft.imageUrl) { showToast('พิมพ์ข้อความก่อน', 'error'); return }
    if (postDraft.toIg && !postDraft.imageUrl) { showToast('Instagram ต้องมีลิงก์รูป', 'error'); return }
    const names = (status?.meta?.pages || []).filter(p => postDraft.pages.has(p.id)).map(p => p.name).join(', ')
    const warns = (await postWarnings(postDraft.message, todayBangkok())) || ['ตรวจราคา/โปรอัตโนมัติไม่ได้ อ่านเทียบแคมเปญเองก่อน'] // (v1.0.3230) เตือนราคา/โปรที่ไม่ตรง
    if (!(await confirmDialog({ title: 'โพสต์จริงเลยไหม?', message: `${warns.length ? '⚠️ ตรวจก่อน: ' + warns.map(esc).join(' · ') + ' — ' : ''}จะโพสต์ลง: ${names}${postDraft.toIg ? ' + Instagram' : ''} — ลูกค้าเห็นทันที`, confirmText: warns.length ? '🚀 ยังจะโพสต์' : '🚀 โพสต์' }))) return
    const btn = $('#ps-go'); btn.disabled = true; btn.textContent = '⏳ กำลังโพสต์…'
    try {
      const r = await metaPost({ pageIds, message: postDraft.message, imageUrl: postDraft.imageUrl || undefined, link: postDraft.link || undefined, toInstagram: postDraft.toIg })
      const rows = r.results || []
      $('#ps-result').innerHTML = rows.map(x => `<div class="ch-res">${x.facebook?.ok ? '✅' : '❌'} ${esc(x.name || x.pageId)} ${x.facebook?.ok ? '' : `— ${esc(x.facebook?.error || '')}`}${x.instagram ? ` · IG ${x.instagram.ok ? '✅' : `❌ ${esc(x.instagram.error || '')}`}` : ''}</div>`).join('')
      const okN = rows.filter(x => x.facebook?.ok).length
      if (okN) {
        showToast(`โพสต์สำเร็จ ${okN} เพจ`, 'success')
        // บันทึกลงประวัติโพสต์ (หน้าโซเชียล & คอนเทนต์ใช้ข้อมูลชุดเดียวกัน)
        createDoc('social_posts', { platform: 'facebook', platforms: ['facebook', ...(postDraft.toIg ? ['instagram'] : [])], content: postDraft.message, status: 'published', publishedAt: new Date().toISOString(), pageIds, imageUrl: postDraft.imageUrl || '', toInstagram: postDraft.toIg, postedBy: myName(), companyId: myEffectiveCompanyId() }).then(id => markPlan({ status: 'published', publishDate: todayBangkok(), postId: id })).catch(() => {})
      }
    } catch (e) { showToast(e.message, 'error') }
    finally { const b = $('#ps-go'); if (b) { b.disabled = false; b.textContent = '🚀 โพสต์เลย' } }
  }
  // (v1.0.3316) เลือกรูปที่ถ่ายไว้ในหน้ารูปรถ ไม่ต้องหาลิงก์เอง
  async function pickPhoto() {
    readPost()
    const docs = await listDocs('car_photos', companyScopeFilters(), 'createdAt', 'desc', 300).catch(() => null)
    if (!docs) return showToast('โหลดรูปไม่ได้ ลองใหม่อีกครั้ง', 'error')
    const cars = docs.filter(d => !d.deleted).map(d => ({ name: [d.brand, d.model, d.color].filter(Boolean).join(' ') || d.vin || 'รถ', urls: Object.entries(d.photoUrls || {}).filter(([, u]) => /^https:/.test(u)) })).filter(d => d.urls.length)
    const { el, close } = openModal({ title: '🖼 เลือกรูปรถ', size: 'md', footer: '', body: cars.length ? cars.map(c => `<div style="font-weight:700;margin:10px 0 6px">${esc(c.name)}</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px">${c.urls.map(([a, u]) => `<button type="button" class="ps-ph" data-u="${esc(u)}" aria-label="${esc(a)}" style="padding:0;border:1px solid var(--border);border-radius:10px;overflow:hidden;aspect-ratio:4/3;cursor:pointer;background:var(--surface-2)"><img src="${esc(u)}" alt="${esc(a)}" loading="lazy" style="width:100%;height:100%;object-fit:cover"></button>`).join('')}</div>`).join('') : '<div class="empty-state" style="padding:24px"><div class="empty-title">ยังไม่มีรูปรถ</div><div class="empty-desc">ถ่ายเก็บไว้ได้ที่หน้ารูปรถ</div></div>' })
    el.querySelectorAll('.ps-ph').forEach(b => b.addEventListener('click', () => { postDraft.imageUrl = b.dataset.u; if ($('#ps-img')) $('#ps-img').value = b.dataset.u; close(); showToast('🖼 ใส่รูปแล้ว', 'success') }))
  }
  async function aiPost() {
    readPost()
    const btn = $('#ps-ai'); btn.disabled = true; btn.textContent = '⏳ AI กำลังเขียน…'
    try {
      const r = await generateSocialContent('โพสต์ขายรถของโชว์รูม', { 'สิ่งที่อยากสื่อ': postDraft.message || 'ชวนลูกค้าเข้าโชว์รูมและทดลองขับ' }, ['Facebook', 'Instagram'])
      if (r.demo) { showToast('ต้องล็อกอินด้วยบัญชีจริงก่อน', 'error'); return }
      postDraft.message = [r.caption, r.hashtags].filter(Boolean).join('\n\n')
      if ($('#ps-msg')) { $('#ps-msg').value = postDraft.message; $('#ps-count').textContent = `${postDraft.message.length} ตัวอักษร` }
    } catch (e) { showToast(aiErrorText(e), 'error') }
    finally { const b = $('#ps-ai'); if (b) { b.disabled = false; b.textContent = '✨ ให้ AI ช่วยเขียน/ขัดเกลา' } }
  }
  async function share(kind) {
    readPost()
    const text = postDraft.message.trim()
    if (!text) { showToast('พิมพ์ข้อความก่อน', 'error'); return }
    const links = shareLinks(text, postDraft.link)
    if (kind === 'copy') { await copyText(text, '📋 คัดลอกแล้ว ไปวางในแอป TikTok/IG ได้เลย'); return }
    if (kind === 'facebook') await copyText(text, '📋 คัดลอกข้อความแล้ว — วางในช่องโพสต์ของ Facebook')
    window.open(links[kind], '_blank', 'noopener')
  }

  // ── โฆษณา ──
  function adsHtml() {
    if (!status && statusLoading) return '<div class="ch-note">⏳ กำลังตรวจ…</div>'
    if (!status?.metaAds?.configured) return notConnected('โฆษณา Facebook/IG', 'metaAds')
    if (adsLoading) return '<div class="ch-note">⏳ กำลังดึงข้อมูลโฆษณา…</div>'
    if (adsErr) return `<div class="ch-note bad">⚠️ ${esc(adsErr)}</div><button class="btn btn-secondary btn-sm" id="ads-reload">🔄 ลองใหม่</button>`
    if (!ads) return '<button class="btn btn-primary" id="ads-reload">📣 ดึงข้อมูลโฆษณา</button>'
    const accs = ads.accounts || []
    loadAccRes()
    const crm = id => campRes?.[id] || { leads: 0, booked: 0 }
    const crmLeads = Object.values(campRes || {}).reduce((x, r) => x + r.leads, 0), crmBooked = Object.values(campRes || {}).reduce((x, r) => x + r.booked, 0)
    if (!accs.length) return '<div class="ch-note">token นี้ยังไม่เห็นบัญชีโฆษณา — กำหนดบัญชีโฆษณาให้ System User ก่อน</div>'
    const total = accs.reduce((s, a) => s + (a.spend || 0), 0)
    const leads = accs.reduce((s, a) => s + (a.campaigns || []).reduce((x, c) => x + c.leads, 0), 0)
    return `
      <div class="ch-tiles">
        <div class="ch-tile"><small>ใช้ไปเดือนนี้</small><b>${formatCurrency(total)}</b></div>
        <div class="ch-tile"><small>Lead จากโฆษณา</small><b>${leads.toLocaleString()}</b></div>
        <div class="ch-tile"><small>ต้นทุนต่อ Lead</small><b>${leads ? formatCurrency(Math.round(total / leads)) : '—'}</b></div>
        <div class="ch-tile"><small>เข้า CRM / จองแล้ว</small><b>${crmLeads.toLocaleString()} / ${crmBooked.toLocaleString()}</b></div>
        <div class="ch-tile"><small>ต้นทุนต่อการจอง</small><b>${crmBooked ? formatCurrency(Math.round(total / crmBooked)) : '—'}</b></div>
        <div class="ch-tile"><small>แคมเปญที่เปิดอยู่</small><b>${accs.reduce((s, a) => s + (a.campaigns || []).filter(c => c.effective === 'ACTIVE').length, 0)}</b></div>
      </div>
      ${accs.map(a => `
        <div class="ch-card">
          <div class="ch-card-h">${esc(a.name || a.id)} <small class="ch-muted">${esc(a.id)} · ใช้ไป ${formatCurrency(a.spend || 0)}</small></div>
          ${a.error ? `<div class="ch-note bad">⚠️ ${esc(a.error)}</div>` : ''}
          <div class="ch-camps">${(a.campaigns || []).slice().sort((x, y) => (y.effective === 'ACTIVE') - (x.effective === 'ACTIVE') || y.spend - x.spend).map(c => `
            <div class="ch-camp">
              <div class="ch-camp-n"><b>${esc(c.name)}</b><span class="ch-st ${c.effective === 'ACTIVE' ? 'on' : ''}">${c.effective === 'ACTIVE' ? '● กำลังวิ่ง' : c.status === 'PAUSED' ? '⏸ หยุดอยู่' : esc(c.effective || c.status)}</span></div>
              <div class="ch-camp-k">
                <span><small>งบ/วัน</small><b>${c.dailyBudget != null ? formatCurrency(c.dailyBudget) : c.lifetimeBudget != null ? `รวม ${formatCurrency(c.lifetimeBudget)}` : 'ตั้งที่ชุดโฆษณา'}</b></span>
                <span><small>ใช้ไป</small><b>${formatCurrency(c.spend)}</b></span>
                <span><small>Lead</small><b>${c.leads}</b></span>
                <span><small>ต่อ Lead</small><b>${c.costPerLead != null ? formatCurrency(c.costPerLead) : '—'}</b></span>
                <span><small>เข้า CRM</small><b>${crm(c.id).leads}</b></span>
                <span><small>จองแล้ว</small><b>${crm(c.id).booked}${crm(c.id).booked && c.spend ? ` <small class="ch-muted">(${formatCurrency(Math.round(c.spend / crm(c.id).booked))}/คัน)</small>` : ''}</b></span>
              </div>
              ${manager ? `<div class="ch-camp-a">
                ${c.status === 'ACTIVE' ? `<button class="btn btn-secondary btn-sm" data-ad-status="PAUSED" data-camp="${esc(c.id)}">⏸ หยุด</button>` : `<button class="btn btn-secondary btn-sm" data-ad-status="ACTIVE" data-camp="${esc(c.id)}">▶️ เปิด</button>`}
                ${c.dailyBudget != null ? `<button class="btn btn-secondary btn-sm" data-ad-budget="${esc(c.id)}" data-cur="${c.dailyBudget}">💰 ปรับงบ</button>` : ''}
              </div>` : ''}
            </div>`).join('') || '<div class="ch-muted">ไม่มีแคมเปญ</div>'}</div>
        </div>`).join('')}
      ${manager ? '' : '<small class="ch-muted">เฉพาะผู้จัดการ/เจ้าของที่หยุด เปิด หรือปรับงบได้</small>'}
      <small class="ch-muted">"เข้า CRM / จองแล้ว" นับลีดจากฟอร์มโฆษณาที่ระบบรับเข้ามาเองในเดือนนี้ แยกตามแคมเปญ (เริ่มนับตั้งแต่ v1.0.1151)</small>
      <button class="btn btn-ghost btn-sm" id="ads-reload">🔄 ดึงใหม่</button>`
  }
  async function loadAds() {
    adsLoading = true; adsErr = ''; render()
    try { ads = await metaAds() } catch (e) { adsErr = e.message }
    adsLoading = false
    if (alive() && tab === 'ads') render()
  }
  async function adUpdate(payload, label) {
    if (!(await confirmDialog({ title: 'ยืนยันเปลี่ยนโฆษณา', message: `${label} — มีผลกับโฆษณาจริงทันที`, confirmText: 'ยืนยัน' }))) return
    try { await metaAdsUpdate(payload); showToast('✅ เปลี่ยนแล้ว', 'success'); loadAds() } catch (e) { showToast(e.message, 'error') }
  }

  // ── บัญชีของทีม/โชว์รูม/เซลส์ ──
  function connectedPage(a) {
    const pages = status?.meta?.pages || []
    if (a.platform === 'facebook') return pages.find(p => (a.pageId && p.id === String(a.pageId)) || (a.name && p.name === a.name))
    if (a.platform === 'instagram') return pages.find(p => p.ig && (a.handle || a.name || '').replace('@', '').toLowerCase() === (p.ig.username || '').toLowerCase())
    if (a.platform === 'line') return a.level !== 'sales' && status?.line?.configured ? { id: 'line' } : null
    return null
  }
  function accountsHtml() {
    const pages = status?.meta?.pages || []
    const missing = pages.filter(p => !accounts.some(a => a.platform === 'facebook' && String(a.pageId) === p.id))
    return `
      <div class="ch-row" style="margin-bottom:10px">
        <button class="btn btn-primary btn-sm" id="acc-add">+ เพิ่มบัญชี</button>
        ${accounts.length ? '<button class="btn btn-secondary btn-sm" id="acc-spend">💸 ใส่ค่าโฆษณาเดือนนี้</button>' : ''}
        ${missing.length ? `<button class="btn btn-secondary btn-sm" id="acc-import">⬇️ เพิ่มเพจที่เชื่อมแล้ว ${missing.length} เพจ</button>` : ''}
      </div>
      <small class="ch-muted" style="display:block;margin-bottom:4px">🧲 = Lead ที่เข้ามาเดือนนี้ · 📝 = ในนั้นจองแล้ว — นับจากลูกค้าที่กด “➕ Lead” แล้วเลือก “จากบัญชีไหน”</small>
      ${(() => { const t = spendSummary(accounts, accRes, thisMonth); return t.spend ? `<div class="ch-spend-sum">💸 ค่าโฆษณาเดือนนี้ <b>${formatCurrency(t.spend)}</b> (${t.paid} บัญชี) · 🧲 ${t.leads} Lead${t.cpl != null ? ` · <b>${formatCurrency(t.cpl)}</b>/Lead` : ''}${t.cpb != null ? ` · <b>${formatCurrency(t.cpb)}</b>/จอง` : ''}</div>` : '' })()}
      <small class="ch-muted">รวมบัญชีโซเชียลของทีม โชว์รูม และเซลส์แต่ละคนไว้ที่เดียว (ไม่เก็บรหัสผ่าน/โทเค็น) — ✅ = เชื่อมกับแอปแล้ว แชต/โพสต์จากแอปได้</small>
      ${Object.entries(LEVELS).map(([lv, label]) => {
        const rows = accounts.filter(a => (a.level || 'team') === lv)
        return `<div class="ch-sec"><div class="ch-card-h">${label} <small class="ch-muted">${rows.length} บัญชี</small></div>
          ${rows.length ? `<div class="ch-accs">${rows.map(a => { const c = connectedPage(a); return `
            <div class="ch-acc">
              <div class="ch-acc-main"><b>${esc(ACCOUNT_PLATFORMS[a.platform] || a.platform)} · ${esc(a.name || '')}</b>
                <small>${[a.owner ? `ผู้ดูแล ${esc(a.owner)}` : '', a.handle ? esc(a.handle) : ''].filter(Boolean).join(' · ')}</small></div>
              ${(() => { const r = accRes?.[a.id]; return r ? (r.allLeads ? `<button type="button" class="ch-acc-res" data-acc-cust="${esc(a.id)}" data-acc-name="${esc(a.name || '')}" title="Lead ที่เข้ามาเดือนนี้ · ในนั้นจองแล้ว (รวมทั้งหมด ${r.allLeads} Lead / จอง ${r.allBooked}) — แตะเพื่อดูรายชื่อลูกค้า">🧲 ${r.leads} · 📝 ${r.booked} ›</button>` : `<span class="ch-acc-res" title="ยังไม่มี Lead จากบัญชีนี้">🧲 0 · 📝 0</span>`) : '' })()}
              ${(() => { const sp = accountSpend(a, thisMonth); if (!sp) return ''; const l = accRes?.[a.id]?.leads || 0; return `<span class="ch-acc-spend" title="ค่าโฆษณาที่ใส่ไว้เดือนนี้ · ต้นทุนต่อ Lead">💸 ${formatCurrency(sp)}${l ? ` · ${formatCurrency(Math.round(sp / l))}/Lead` : ''}</span>` })()}
              <span class="ch-st ${c ? 'on' : ''}">${c ? '✅ เชื่อมแล้ว' : '⚪ บันทึกไว้'}</span>
              <span class="ch-acc-a">${a.url ? `<a class="btn btn-ghost btn-sm" href="${esc(a.url)}" target="_blank" rel="noopener">เปิด ↗</a>` : ''}<button class="btn btn-ghost btn-sm" data-copy-form="${esc(a.id)}" title="คัดลอกลิงก์ฟอร์มรับลีดของบัญชีนี้ ไปวางในไบโอ/โพสต์">🔗 ลิงก์รับลีด</button><button type="button" class="btn btn-ghost btn-sm" data-qr-form="${esc(a.id)}" title="QR ของลิงก์รับลีดบัญชีนี้">🔳</button><button class="btn btn-ghost btn-sm" data-acc-edit="${esc(a.id)}">แก้ไข</button></span>
            </div>` }).join('')}</div>` : '<div class="ch-muted">— ยังไม่มี —</div>'}</div>`
      }).join('')}`
  }
  function accountForm(a = {}) {
    const sales = getSalesStaff()
    const { el, close } = openModal({
      title: a.id ? 'แก้ไขบัญชี' : '➕ เพิ่มบัญชีโซเชียล', size: 'sm',
      body: `<div class="ch-form">
        <label class="input-label">ช่องทาง</label><select class="input" id="af-pf">${keepOpt(a.platform, Object.keys(ACCOUNT_PLATFORMS))}${Object.entries(ACCOUNT_PLATFORMS).map(([k, v]) => `<option value="${k}" ${a.platform === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <label class="input-label">ของใคร</label><select class="input" id="af-lv">${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}" ${(a.level || 'team') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <label class="input-label">ชื่อบัญชี/เพจ <span class="required">*</span></label><input class="input" id="af-name" value="${esc(a.name || '')}" placeholder="เช่น DEEPAL บางบัวทอง">
        <label class="input-label">ผู้ดูแล</label><input class="input" id="af-owner" list="af-sales" value="${esc(a.owner || '')}" placeholder="ชื่อเซลส์/แอดมิน"><datalist id="af-sales">${sales.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
        <label class="input-label">@ชื่อผู้ใช้ / LINE ID</label><input class="input" id="af-handle" value="${esc(a.handle || '')}" placeholder="@lamom">
        <label class="input-label">ลิงก์</label><input class="input" id="af-url" value="${esc(a.url || '')}" placeholder="https://…">
        <label class="input-label">หมายเหตุ</label><input class="input" id="af-note" value="${esc(a.note || '')}">
        <label class="input-label">💸 ค่าโฆษณา/บูสต์โพสต์เดือนนี้ (บาท)</label><input class="input" id="af-spend" type="number" min="0" step="100" inputmode="numeric" value="${accountSpend(a, thisMonth) || ''}" placeholder="0 = ไม่ได้ยิงแอด">
        <small class="ch-muted">ใส่ยอดที่จ่ายจริง แอปจะคิดต้นทุนต่อ Lead / ต่อการจองให้เอง</small>
        <small class="ch-muted">ห้ามใส่รหัสผ่านหรือโทเค็นที่นี่</small>
      </div>`,
      footer: `${a.id ? '<button class="btn btn-ghost" id="af-del" style="color:var(--danger)">ลบ</button>' : ''}<button class="btn btn-secondary" id="af-cancel">ยกเลิก</button><button class="btn btn-primary" id="af-save">💾 บันทึก</button>`,
    })
    const v = id => el.querySelector('#' + id).value.trim()
    el.querySelector('#af-cancel').addEventListener('click', close)
    el.querySelector('#af-del')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'ลบบัญชีนี้?', message: a.name || '', danger: true, confirmText: 'ลบ' }))) return
      await softDelete('social_channels', a.id).catch(e => showToast(e.message, 'error')); close()
    })
    el.querySelector('#af-save').addEventListener('click', async () => {
      const url = v('af-url')
      if (!v('af-name')) { showToast('ใส่ชื่อบัญชีก่อน', 'error'); return }
      if (url && !/^https?:\/\//.test(url)) { showToast('ลิงก์ต้องขึ้นต้นด้วย https://', 'error'); return }
      const doc = { platform: v('af-pf'), level: v('af-lv'), name: v('af-name'), owner: v('af-owner'), handle: v('af-handle'), url, note: v('af-note'), spend: withSpend(a, thisMonth, v('af-spend')) }
      try {
        if (a.id) await updateDocData('social_channels', a.id, doc)
        else await createDoc('social_channels', { ...doc, companyId: myEffectiveCompanyId(), createdBy: myName() })
        showToast('💾 บันทึกแล้ว', 'success'); close()
      } catch (e) { showToast(e.message, 'error') }
    })
  }
  // (v1.0.1001) ใส่ค่าโฆษณาเดือนนี้ของทุกบัญชีในหน้าเดียว (เดิมต้องกดแก้ไขทีละบัญชี)
  function spendForm() {
    const rows = [...accounts].sort((a, b) => (LEVEL_ORDER_UI[a.level] ?? 3) - (LEVEL_ORDER_UI[b.level] ?? 3) || String(a.name).localeCompare(String(b.name), 'th'))
    const { el, close } = openModal({
      title: `💸 ค่าโฆษณา/บูสต์โพสต์ ${new Date(thisMonth + '-01T00:00:00').toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })}`, size: 'sm',
      body: `<div class="ch-spend-form">${rows.map(a => `<label class="ch-spend-row"><span><b>${esc(ACCOUNT_PLATFORMS[a.platform] || a.platform)}</b> ${esc(a.name || '')}${a.owner ? `<small> · ${esc(a.owner)}</small>` : ''}</span>
        <input class="input" type="number" min="0" step="100" inputmode="numeric" data-sp="${esc(a.id)}" value="${accountSpend(a, thisMonth) || ''}" placeholder="0"></label>`).join('')}</div>
        <small class="ch-muted">ใส่ยอดที่จ่ายจริงเดือนนี้ (บาท) เว้นว่าง = ไม่ได้ยิงแอด — แอปคิดต้นทุนต่อ Lead/ต่อจอง และ CAC ให้เอง</small>`,
      footer: '<button class="btn btn-secondary" id="sp-cancel">ยกเลิก</button><button class="btn btn-primary" id="sp-save">💾 บันทึก</button>',
    })
    el.querySelector('#sp-cancel').addEventListener('click', close)
    el.querySelector('#sp-save').addEventListener('click', async () => {
      const btn = el.querySelector('#sp-save'); btn.disabled = true
      try {
        const jobs = [...el.querySelectorAll('[data-sp]')].map(i => {
          const a = accounts.find(x => x.id === i.dataset.sp)
          if (!a || (Math.round(Number(i.value) || 0)) === accountSpend(a, thisMonth)) return null
          return updateDocData('social_channels', a.id, { spend: withSpend(a, thisMonth, i.value) })
        }).filter(Boolean)
        await Promise.all(jobs)
        showToast(jobs.length ? `💾 บันทึกค่าโฆษณา ${jobs.length} บัญชีแล้ว` : 'ไม่มีอะไรเปลี่ยน', 'success'); close()
      } catch (e) { btn.disabled = false; showToast(e.message, 'error') }
    })
  }
  async function importPages() {
    const pages = (status?.meta?.pages || []).filter(p => !accounts.some(a => a.platform === 'facebook' && String(a.pageId) === p.id))
    for (const p of pages) {
      await createDoc('social_channels', { platform: 'facebook', level: 'team', name: p.name, pageId: p.id, url: p.link || '', owner: '', handle: '', note: '', companyId: myEffectiveCompanyId(), createdBy: myName() }).catch(() => {})
      if (p.ig && !accounts.some(a => a.platform === 'instagram' && (a.handle || '').replace('@', '') === p.ig.username)) {
        await createDoc('social_channels', { platform: 'instagram', level: 'team', name: p.ig.username || p.name, handle: p.ig.username ? `@${p.ig.username}` : '', url: p.ig.username ? `https://instagram.com/${p.ig.username}` : '', owner: '', note: '', companyId: myEffectiveCompanyId(), createdBy: myName() }).catch(() => {})
      }
    }
    showToast(`เพิ่ม ${pages.length} เพจแล้ว — แก้ "ของใคร" ให้เพจของเซลส์ได้`, 'success')
  }

  // ── วิธีเชื่อม ──
  // ── Google Maps: คะแนน/รีวิวของเราและคู่แข่ง ──
  let mapsQ = lsGet('ch-maps-q', ''), maps = null, mapsLoading = false, mapsErr = ''
  const stars = r => r == null ? '—' : '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r))
  function mapsHtml() {
    if (status && !status.google?.configured) return `<div class="ch-card">${notConnected('Google Maps', 'google')}<small class="ch-muted">ใส่คีย์ครั้งเดียว แล้วค้นหาโชว์รูมเรา/คู่แข่งได้ทันที เห็นดาว จำนวนรีวิว และรีวิวล่าสุด</small></div>`
    return `<div class="ch-maps">
      <div class="ch-card ch-maps-bar"><input class="input" id="mp-q" placeholder="ชื่อโชว์รูม เช่น DEEPAL บางบัวทอง" value="${esc(mapsQ)}"><button type="button" class="btn btn-primary" id="mp-go">🔎 ค้นหา</button></div>
      <div class="ch-maps-chips">${['โชว์รูมรถ บางบัวทอง', 'DEEPAL นนทบุรี', 'BYD บางบัวทอง'].map(x => `<button type="button" class="ch-chip" data-mpq="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      ${mapsLoading ? '<div class="ch-note">⏳ กำลังค้นหา…</div>' : ''}
      ${mapsErr ? `<div class="ch-note bad">⚠️ ${esc(mapsErr)}</div>` : ''}
      ${maps ? (maps.length ? maps.map((p, i) => `<div class="ch-card ch-place">
        <div class="ch-place-h"><div><b>${esc(p.name)}</b><small>${esc(p.address)}</small></div>
          <div class="ch-place-r"><b>${p.rating ?? '—'}</b><span class="ch-stars">${stars(p.rating)}</span><small>${p.reviews.toLocaleString('en-US')} รีวิว</small></div></div>
        ${p.latest.length ? `<div class="ch-revs">${p.latest.map((r, j) => `<div class="ch-rev ${r.rating <= 3 ? 'low' : ''}"><div class="ch-rev-h"><span class="ch-stars">${stars(r.rating)}</span><small>${esc(r.author)} · ${esc(r.when)}</small></div><div>${esc(r.text) || '<span class="ch-muted">(ไม่มีข้อความ)</span>'}</div>
          ${r.text ? `<button type="button" class="ch-linkbtn" data-rev="${i}:${j}">✨ AI ร่างคำตอบ</button>` : ''}</div>`).join('')}</div>` : '<small class="ch-muted">ยังไม่มีรีวิวที่ Google ส่งมาให้</small>'}
        ${p.url ? `<a class="btn btn-secondary btn-sm" href="${esc(p.url)}" target="_blank" rel="noopener">🗺 เปิดใน Google Maps / ตอบรีวิว</a>` : ''}
      </div>`).join('') : '<div class="ch-empty">ไม่พบสถานที่ ลองพิมพ์ชื่อให้ละเอียดขึ้น</div>') : '<div class="ch-empty">พิมพ์ชื่อโชว์รูมเราหรือคู่แข่ง แล้วกดค้นหา</div>'}
    </div>`
  }
  async function searchMaps(qv) {
    mapsQ = String(qv || '').trim(); lsSet('ch-maps-q', mapsQ)
    if (mapsQ.length < 2) { showToast('พิมพ์ชื่อสถานที่ก่อน', 'info'); return }
    mapsLoading = true; mapsErr = ''; render()
    try { maps = (await googlePlaces(mapsQ)).places || [] } catch (e) { mapsErr = e.message; maps = null }
    mapsLoading = false; if (alive() && tab === 'maps') render()
  }
  async function draftReview(ref, btn) {
    const [i, j] = ref.split(':').map(Number)
    const p = maps?.[i], r = p?.latest?.[j]; if (!r) return
    btn.disabled = true; btn.textContent = '⏳ กำลังคิด…'
    try {
      const draft = await suggestCustomerReply(`รีวิว ${r.rating} ดาวบน Google Maps: ${r.text}`, { channel: 'ตอบรีวิว Google Maps ในนามโชว์รูม (สุภาพ ขอบคุณ ถ้ารีวิวไม่ดีให้ขอโทษและชวนติดต่อกลับ ไม่ต้องขายของ)', sender: r.author })
      if (!draft) { showToast('AI ยังตอบไม่ได้ตอนนี้', 'error'); return }
      const { el, close } = openModal({ title: '✨ ร่างคำตอบรีวิว', size: 'md', body: `<textarea class="input" id="rv-t" rows="6">${esc(String(draft).trim())}</textarea><small class="ch-muted">กดคัดลอก แล้วเปิด Google Maps ไปวางตอบรีวิวนี้</small>`, footer: `<button class="btn btn-secondary" id="rv-c">ปิด</button>${p.url ? `<a class="btn btn-secondary" href="${esc(p.url)}" target="_blank" rel="noopener">🗺 เปิด Google Maps</a>` : ''}<button class="btn btn-primary" id="rv-cp">📋 คัดลอก</button>` })
      el.querySelector('#rv-c').addEventListener('click', close)
      el.querySelector('#rv-cp').addEventListener('click', () => copyText(el.querySelector('#rv-t').value).then(() => showToast('📋 คัดลอกแล้ว', 'success')))
    } catch (e) { showToast(aiErrorText(e), 'error') }
    finally { btn.disabled = false; btn.textContent = '✨ AI ร่างคำตอบ' }
  }

  function guideHtml() {
    const s = status || {}
    const ok = { line: s.line?.configured, meta: s.meta?.configured && (s.meta.pages || []).length, metaAds: s.metaAds?.configured, tiktok: false, google: s.google?.configured, ai: s.ai?.configured, leadHook: s.leadHook?.configured }
    return `
      <div class="ch-guide">
        ${keysCard.html()}
        ${ok.meta && isProgramOwner() ? goLiveHtml(esc, publicOrigin()) : ''}
        ${PLATFORM_GUIDE.map(g => `
          <details class="ch-card ch-g" id="g-${g.key}" ${!ok[g.statusKey] ? '' : ''}>
            <summary><span>${g.icon} <b>${esc(g.name)}</b></span><span class="ch-st ${ok[g.statusKey] ? 'on' : ''}">${ok[g.statusKey] ? '✅ ใช้ได้แล้ว' : '⚪ ยังไม่เชื่อม'}</span></summary>
            <div class="ch-g-b">
              <div class="ch-g-h">✅ ทำอะไรได้ในแอป</div><ul>${g.can.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
              <div class="ch-g-h">🛠 ต้องตั้งค่า (ทำครั้งเดียว)</div><ol>${g.setup.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
              <div class="ch-g-h">⛔ แพลตฟอร์มไม่อนุญาต</div><ul class="no">${g.cannot.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
            </div>
          </details>`).join('')}
        <div class="ch-card"><div class="ch-card-h">🔐 อีกทางหนึ่ง: ใส่กุญแจที่ Cloudflare (ไม่จำเป็นถ้าใส่ในการ์ด 🔑 ด้านบนแล้ว)</div><ol>${SECRET_STEPS.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
          <small class="ch-muted">กุญแจไม่อยู่ในโค้ด และหน้าเว็บมองไม่เห็น — ถ้าใส่จากในแอป ระบบเข้ารหัสก่อนเก็บ</small></div>
      </div>`
  }

  // ── events (delegated) ──
  container.addEventListener('click', e => {
    const t = e.target
    const tabBtn = t.closest('.ch-tabs [data-tab]')
    if (tabBtn) {
      tab = tabBtn.dataset.tab; lsSet('ch-tab', tab); render()
      if (tab === 'ads' && status?.metaAds?.configured && !ads && !adsLoading) loadAds()
      if (tab === 'inbox' && status?.meta?.pages?.length && !metaLoaded) loadMeta()
      if (tab === 'maps' && status?.google?.configured && !maps && !mapsLoading && mapsQ) searchMaps(mapsQ)
      return
    }
    const ac = t.closest('[data-acc-cust]')
    if (ac) { navigate(`/crm/customers?acc=${encodeURIComponent(ac.dataset.accCust)}&accName=${encodeURIComponent(ac.dataset.accName || '')}`); return }
    if (t.closest('#ch-refresh')) { metaLoaded = false; loadStatus(); return }
    const g = t.closest('[data-goto-guide]')
    if (g) { tab = 'guide'; lsSet('ch-tab', tab); render(); const d = container.querySelector(`#g-${g.dataset.gotoGuide}`); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }) } return }
    const f = t.closest('[data-filter]'); if (f) { filter = f.dataset.filter; render(); return }
    const o = t.closest('[data-open]'); if (o) { openThread(o.dataset.open); return }
    if (t.closest('#ch-back')) { openKey = ''; stopMsgs?.(); stopMsgs = null; render(); return }
    if (t.closest('#ch-send')) { sendReply(); return }
    const ap = t.closest('#ch-aipause'); if (ap) { toggleAiPause(ap.dataset.id); return }
    if (tab === 'guide' && keysCard.handleClick(t, container)) return
    const cf = t.closest('[data-copy-form]'); if (cf) { copyText(leadFormLink(cf.dataset.copyForm)); return }
    const qf = t.closest('[data-qr-form]'); if (qf) {
      const acc = qf.dataset.qrForm ? accounts.find(a => a.id === qf.dataset.qrForm) : null
      import('../../utils/qrModal.js').then(m => m.openQrModal({ title: 'QR ฟอร์มฝากชื่อ' + (acc?.name ? ' — ' + acc.name : ''), url: leadFormLink(qf.dataset.qrForm), filename: 'QR-ฟอร์ม' + (acc?.name ? '-' + acc.name : ''), note: 'ลูกค้าสแกนแล้วฝากชื่อ-เบอร์ได้เลย ลีดเข้าโปรแกรมและแจ้งเซลส์ทันที (ฟอร์มต้องเปิดรับอยู่)', poster: { heading: 'สแกนฝากชื่อ-เบอร์', lines: ['รับข้อมูลรถและข้อเสนอจากเจ้าหน้าที่'] } }))
      return
    }
    if (t.closest('#au-save')) { autoTab.save(container); return }
    if (t.closest('#au-test')) { autoTab.test(container); return }
    if (t.closest('#au-fill')) { autoTab.fill(container); return }
    if (t.closest('#ch-ai')) { aiDraft(); return }
    if (t.closest('#ch-tpl')) {
      const i = findItem(openKey)
      import('../../utils/quickReply.js').then(m => m.openQuickReply({ name: linked.get(i?.id)?.firstName || i?.name, onPick: text => { const ta = $('#ch-text'); if (ta) { ta.value = [ta.value.trim(), text].filter(Boolean).join('\n'); replyDraft = ta.value; ta.focus() } } }))
      return
    }
    if (t.closest('#ch-lead')) { toLead(); return }
    { const o = t.closest('#ch-own'); if (o) { claim(findItem(openKey)?.id, o.dataset.n).catch(e => showToast(e.message, 'error')); return } }
    if (t.closest('#ch-cust')) { const c = linked.get(findItem(openKey)?.id); if (c) navigate(`/crm/customers?id=${encodeURIComponent(c.id)}`); return }
    if (t.closest('#ch-reload-meta')) { metaLoaded = false; loadMeta(); return }
    if (t.closest('#ps-pick')) { pickPhoto(); return }
    if (tab === 'post' && postSched.handleClick(t)) return
    if (t.closest('#ps-go')) { doPost(); return }
    if (t.closest('#ps-ai')) { aiPost(); return }
    const sh = t.closest('[data-share]'); if (sh) { share(sh.dataset.share); return }
    if (t.closest('#ads-reload')) { loadAds(); return }
    const st = t.closest('[data-ad-status]')
    if (st) { adUpdate({ campaignId: st.dataset.camp, status: st.dataset.adStatus }, st.dataset.adStatus === 'PAUSED' ? 'หยุดแคมเปญนี้' : 'เปิดแคมเปญนี้'); return }
    const bd = t.closest('[data-ad-budget]')
    if (bd) {
      const { el, close } = openModal({ title: '💰 ปรับงบรายวัน', size: 'sm', body: `<label class="input-label">งบต่อวัน (บาท)</label><input class="input" id="bd-v" type="number" inputmode="numeric" min="50" value="${esc(bd.dataset.cur)}">`, footer: '<button class="btn btn-secondary" id="bd-c">ยกเลิก</button><button class="btn btn-primary" id="bd-s">บันทึก</button>' })
      el.querySelector('#bd-c').addEventListener('click', close)
      el.querySelector('#bd-s').addEventListener('click', () => { const n = Number(el.querySelector('#bd-v').value); close(); adUpdate({ campaignId: bd.dataset.adBudget, dailyBudget: n }, `ตั้งงบรายวันเป็น ${formatCurrency(n)}`) })
      return
    }
    if (t.closest('#mp-go')) { searchMaps($('#mp-q')?.value); return }
    const mq = t.closest('[data-mpq]'); if (mq) { searchMaps(mq.dataset.mpq); return }
    const rv = t.closest('[data-rev]'); if (rv) { draftReview(rv.dataset.rev, rv); return }
    if (t.closest('#acc-add')) { accountForm(); return }
    if (t.closest('#acc-import')) { importPages(); return }
    if (t.closest('#acc-spend')) { spendForm(); return }
    const ae = t.closest('[data-acc-edit]'); if (ae) { accountForm(accounts.find(a => a.id === ae.dataset.accEdit)); return }
  })
  container.addEventListener('change', e => {
    const p = e.target.closest('[data-page]')
    if (p) { readPost(); p.checked ? postDraft.pages.add(p.dataset.page) : postDraft.pages.delete(p.dataset.page); if (!postDraft.pages.size) postDraft.toIg = false; render() }
  })
  container.addEventListener('input', e => {
    if (e.target.id === 'ch-q') {
      q = e.target.value
      render()
    }
    if (e.target.id === 'ps-msg') { const c = $('#ps-count'); if (c) c.textContent = `${e.target.value.length} ตัวอักษร` }
  })
  container.addEventListener('keydown', e => {
    if (e.target.id === 'ch-text' && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendReply() }
    if (e.target.id === 'au-q' && e.key === 'Enter') { e.preventDefault(); autoTab.test(container) }
    if (e.target.id === 'mp-q' && e.key === 'Enter') { e.preventDefault(); searchMaps(e.target.value) }
  })

  render()
  loadStatus()
}
