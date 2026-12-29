// การ์ด "🪄 สั่งงาน" ใต้คำสั่งที่พิมพ์ให้ LAMI — กด ✅ ทำเลย ครั้งเดียวจบ (ใช้ทั้งหน้าแชท LAMI และแผง 🤖)
import { visibleTradeIns } from './tradeInOwner.js'
import { runLamiCommand, commandHref } from './lamiCommands.js'
import { escHtml as esc } from './escape.js'

const OPEN_ONLY = new Set(['tel', 'open', 'quote', 'linechat', 'tradein', 'book', 'bk', 'stage', 'td', 'lead'])
export function commandIntro(cmds) {
  // (v1.0.1534) การ์ดที่แค่เปิดหน้า/ฟอร์ม (ไม่ได้บันทึกอะไร) ไม่ต้องบอกให้กด ✅ ทำเลย
  if (cmds.length === 1 && OPEN_ONLY.has(cmds[0]?.kind)) return '🪄 เข้าใจว่าจะทำแบบนี้ครับ — กดปุ่มด้านล่างเพื่อเปิด'
  return cmds.length === 1 ? '🪄 เข้าใจว่าให้ทำแบบนี้ครับ — กด ✅ ทำเลย เพื่อยืนยัน' : cmds.every(c => c.customer?.id && c.customer.id === cmds[0].customer?.id) ? '🪄 มีหลายรายการของลูกค้าคนนี้ — กด ✅ ทำเลย ทีละรายการ' : '🪄 เจอลูกค้าชื่อคล้ายกันหลายคน — เลือกคนที่ใช่ แล้วกด ✅ ทำเลย'
}

// ทำคำสั่งจริง (ใช้ร่วมกัน: การ์ด ✅ ทำเลย และ Enter ใน Ctrl K) — คืนข้อความผลลัพธ์
export async function executeCommand(cmd) {
  const [db, { myEffectiveCompanyId, companyScopeFilters }, { getState }, { followupWindowFilters }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('../core/store.js'), import('./customerFollowups.js'), import('./format.js')])
  const me = getState('user')?.displayName || ''
  const today = todayBangkok()
  const msg = await runLamiCommand({ ...cmd, today }, { me, db, companyId: myEffectiveCompanyId(), followupFilters: [...companyScopeFilters(), ...followupWindowFilters(today)] })
  // ติดต่อแล้วแต่ยังไม่ได้บอกนัดถัดไป → เปิดฟอร์มนัดต่อที่เดาวันให้แล้ว (ลูกค้า Lead/Prospect เท่านั้น)
  if (cmd.kind === 'log' && !cmd.next) import('./addFollowupModal.js').then(m => m.offerNextFollowup(cmd.customer, cmd.contacted ? cmd.text : cmd.text + ' โทรใหม่พรุ่งนี้', { me })).catch(() => {})
  return msg
}

// multi = คำสั่งกลุ่ม (หลายคน): มีปุ่ม "✅ ทำทั้งหมด" · ทำทีละใบได้โดยไม่ปิดใบอื่น · onDone เรียกครั้งเดียวตอนครบทุกใบ
export function mountCommandCard(slot, cmds, { onDone, multi = false } = {}) {
  if (!slot || !cmds?.length) return
  // ปุ่มทำทั้งหมดอยู่ท้ายรายการ (แผง/แชทเลื่อนลงล่างสุดเอง จึงเห็นทันที)
  slot.innerHTML = `<div class="lami-cmds">${cmds.map((c, i) => `
    <div class="lami-cmd" data-i="${i}">
      <div class="lami-cmd-t"><b>${esc(c.label)}</b>${c.desc ? `<small>${esc(c.desc)}</small>` : ''}</div>
      <button type="button" class="btn btn-primary btn-sm lami-cmd-go" data-i="${i}">${c.kind === 'tel' ? '📞 โทรเลย' : c.kind === 'td' ? '🚗 เปิดฟอร์ม' : c.kind === 'lead' ? '➕ เปิดฟอร์ม' : c.kind === 'book' ? '📝 เปิดฟอร์มจอง' : c.kind === 'quote' ? '📄 เปิดฟอร์ม' : c.kind === 'linechat' ? '💚 เปิดแชท' : c.kind === 'tradein' ? '🔄 เปิดฟอร์ม' : c.kind === 'open' ? '👤 เปิด' : c.kind === 'bk' ? '📝 เปิดใบจอง' : c.kind === 'stage' ? '📝 อัปเดตใบจอง' : '✅ ทำเลย'}</button>
    </div>`).join('')}</div>${multi && cmds.length > 1 ? `<div class="lami-cmds-all"><button type="button" class="btn btn-primary lami-cmd-all">✅ ทำทั้งหมด ${cmds.length} คน</button></div>` : ''}`
  const done = new Set()
  // บันทึกใบที่ i (คำสั่งที่บันทึกได้ทันที) — คืน true ถ้าสำเร็จ
  async function save(i, { quiet = false } = {}) {
    const btn = slot.querySelector(`.lami-cmd-go[data-i="${i}"]`), cmd = cmds[i]
    if (!btn || !cmd || done.has(i)) return false
    btn.disabled = true; btn.textContent = '⏳ กำลังบันทึก…'
    try {
      const msg = await executeCommand(cmd)
      done.add(i)
      btn.closest('.lami-cmd').classList.add('done')
      btn.outerHTML = '<span class="lami-cmd-ok">✓ เรียบร้อย</span>'
      if (!multi) {
        slot.querySelectorAll('.lami-cmd-go').forEach(b => { b.disabled = true })
        const { showToast } = await import('../core/store.js'); showToast(msg, 'success')
        onDone?.(msg, cmd)
      } else if (!quiet) {
        const { showToast } = await import('../core/store.js'); showToast(msg, 'success')
      }
      if (multi && done.size === cmds.length) { slot.querySelector('.lami-cmds-all')?.remove(); onDone?.(`✅ ทำครบ ${cmds.length} รายการแล้ว`, cmd) }
      return true
    } catch (e) {
      btn.disabled = false; btn.textContent = '✅ ทำเลย'
      if (e?.say) { // (v1.0.2939) เหตุผลที่ทำไม่ได้ (เช่น มีหลายใบจอง) → บอกในการ์ดเลย
        const box = btn.closest('.lami-cmd'); let w = box.querySelector('.lami-cmd-say')
        if (!w) { w = document.createElement('div'); w.className = 'lami-cmd-say'; w.style.cssText = 'flex:1 1 100%;white-space:pre-line;font-size:0.78rem;color:var(--warning);margin-top:6px;overflow-wrap:anywhere'; box.style.flexWrap = 'wrap'; box.appendChild(w) }
        w.textContent = e.message; return false
      }
      if (!quiet) import('../core/store.js').then(m => m.showToast('บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'))
      return false
    }
  }
  slot.querySelector('.lami-cmd-all')?.addEventListener('click', async e => {
    const all = e.currentTarget
    all.disabled = true; all.textContent = '⏳ กำลังบันทึก…'
    let ok = 0, fail = 0
    for (let i = 0; i < cmds.length; i++) { if (done.has(i)) continue; (await save(i, { quiet: true })) ? ok++ : fail++ }
    const { showToast } = await import('../core/store.js')
    showToast(`✅ บันทึกแล้ว ${ok} รายการ${fail ? ` · ไม่สำเร็จ ${fail} (กดทำเลยทีละใบได้)` : ''}`, fail ? 'warning' : 'success')
    if (fail && all.isConnected) { all.disabled = false; all.textContent = `✅ ทำที่เหลือ ${cmds.length - done.size} คน` }
  })
  slot.querySelectorAll('.lami-cmd-go').forEach(btn => btn.addEventListener('click', async () => {
    const cmd = cmds[+btn.dataset.i]
    if (!cmd) return
    if (cmd.kind === 'tel') {
      import('./callLogger.js').then(m => m.armCallLog?.(cmd.customer)).catch(() => {})
      location.href = 'tel:' + cmd.phone; return
    }
    const href = commandHref(cmd)
    if (cmd.kind === 'finapply') { try { const [{ finApplyPrefill }, { getVehicles }] = await Promise.all([import('./lamiCommands.js'), import('../data/vehicleDatabase.js')]); sessionStorage.setItem('lamom_finance_prefill', JSON.stringify(finApplyPrefill(cmd, getVehicles()))) } catch { /* เปิดฟอร์มเปล่า */ } }
    if (cmd.kind === 'quote') { try { const { quotePrefill } = await import('./lamiCommands.js'); sessionStorage.setItem('lamom_quote_prefill', JSON.stringify(quotePrefill(cmd))) } catch { /* เปิดฟอร์มเปล่า */ } }
    if (href) {
      const [{ navigate }, panel] = await Promise.all([import('../core/router.js'), import('./lamiPanel.js')])
      panel.closeLamiPanel?.()
      navigate(href); return
    }
    if (cmd.kind === 'lead') {
      const { openQuickLead } = await import('./quickLead.js')
      openQuickLead({ pasteText: cmd.text, name: cmd.name }); return
    }
    if (cmd.kind === 'td') {
      const { openTestDriveForm } = await import('./testDriveForm.js')
      openTestDriveForm(cmd.customer, { hint: cmd.hint || '' }); return
    }
    await save(+btn.dataset.i)
  }))
}

// (v1.0.1039) คำสั่งกลุ่ม "นัดลูกค้า hot ทุกคนพรุ่งนี้ 10 โมง" → null ถ้าไม่ใช่ · คืน { cmds, intro }
export async function loadBulkCommands(q, customersPromise) {
  const bulk = await import('./bulkCommands.js')
  const { todayBangkok } = await import('./format.js')
  const today = todayBangkok()
  const spec = bulk.parseBulkSpec(q, today)
  if (!spec) return null
  const [{ listDocs }, { companyScopeFilters }, { followupWindowFilters }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./customerFollowups.js')])
  const [customers, followups] = await Promise.all([
    customersPromise || visibleCustomersForCommands(),
    listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []),
  ])
  const res = bulk.bulkTargets({ customers, followups, today, spec })
  return { cmds: bulk.bulkCommands(res.list, spec), intro: bulk.bulkIntro(spec, res) }
}

// (v1.0.1045) ถามหารายชื่อ "ลูกค้า hot มีใครบ้าง" → null ถ้าไม่ใช่ · คืน { cmds, intro, next }
export async function loadListCommands(q, customersPromise) {
  const lq = await import('./listQuestions.js')
  const spec = /(?<!\d)0\d{1,2}[- ]?\d{3}[- ]?\d{3,4}(?!\d)/.test(q) ? null : lq.parseListSpec(q) // มีเบอร์ = ลีดใหม่คนนั้น ไม่ใช่ถามรายชื่อ (v1.0.2872)
  if (!spec) return null
  const [{ listDocs }, { companyScopeFilters }, { followupWindowFilters }, { todayBangkok }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./customerFollowups.js'), import('./format.js')])
  const today = todayBangkok()
  const [customers, followups] = await Promise.all([
    customersPromise || visibleCustomersForCommands(),
    listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []),
  ])
  if (spec.seller) {
    const { findSeller } = await import('./monthBrief.js')
    spec.sellerName = findSeller(q, (customers || []).map(c => c && c.assignedTo))
    if (!spec.sellerName) return null
  }
  const catalog = spec.fuel ? await import('../data/vehicleDatabase.js').then(m => m.getVehicles().map(v => ({ model: v.model, fuel: v.fuel }))).catch(() => []) : []
  const res = lq.listTargets({ customers, followups, today, spec, catalog })
  return { cmds: lq.listCommands(res.list), intro: lq.listIntro(spec, res), next: lq.listFollowUp(spec, res) }
}

// (v1.0.1046) ถามหาใบจอง "ใครรอไฟแนนซ์ / ใครยังไม่นัดส่งมอบ / ใบจองไหนค้างนานสุด" → null ถ้าไม่ใช่ · คืน { cmds, intro }
// เห็นเฉพาะใบจองของลูกค้าที่ผู้ใช้มองเห็น (สิทธิ์เดียวกับรายชื่อลูกค้า)
export async function loadBookingListCommands(q, customersPromise) {
  const bq = await import('./bookingQuestions.js')
  const spec = bq.parseBookingListSpec(q)
  if (!spec) return null
  const [{ listAllDocs }, { companyScopeFilters }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./format.js')])
  const [customers, bookings] = await Promise.all([
    customersPromise || visibleCustomersForCommands(),
    listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc').catch(() => []),
  ])
  if (spec.seller) {
    const { findSeller } = await import('./monthBrief.js')
    spec.sellerName = findSeller(q, (bookings || []).map(b => b && b.salesName))
    if (!spec.sellerName) return null
  }
  const { getVisibilityScope, scopeIncludesRecord } = await import('../core/hierarchy.js')
  const vis = await getVisibilityScope().catch(() => null)
  const res = bq.bookingTargets({ customers, bookings, today: todayBangkok(), spec, canSee: b => !!vis && scopeIncludesRecord(vis, b.salesName, b) })
  let intro = bq.bookingListIntro(spec, res)
  // (v1.0.2122) "ใครไฟแนนซ์ผ่านแล้ว" — + ใบยื่นไฟแนนซ์ในแอปที่ผ่านแล้วแต่ยังไม่มีใบจอง
  if ((spec.statuses || []).some(x => /ผ่านไฟแนนซ์/.test(x))) {
    try {
      const [fd, { listDocs }] = await Promise.all([import('./finDocList.js'), import('../core/db.js')])
      const apps = (await listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 1000).catch(() => [])).filter(a => (customers || []).some(c => fd.pickFinApp([a], c, { withRejected: true })))
      const ok = fd.finApprovedNoBookingLines(fd.finApprovedNoBooking(apps, { bookings, customers, today: todayBangkok() }), 10)
      if (ok.length) intro = `${intro}\n\n${ok.join('\n')}`
    } catch {}
  }
  if (spec.finFail) { // (v1.0.2982) + ใบยื่นที่ไม่ผ่านแต่ยังไม่มีใบจอง
    try {
      const [fq, fd, { listDocs }] = await Promise.all([import('./financeQueue.js'), import('./finDocList.js'), import('../core/db.js')])
      const apps = await listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 1000).catch(() => [])
      const no = fq.failedAppsLines(apps, bookings, { today: todayBangkok(), mine: a => (customers || []).some(c => fd.pickFinApp([a], c, { withRejected: true })) })
      if (no.length) intro = `${intro}\n\n${no.join('\n')}`
    } catch {}
  }
  return { cmds: bq.bookingListCommands(res.list), intro }
}

// (v1.0.1597) ใบจองล่าสุด 500 ใบ (ใช้ดูว่าร้านใช้ช่องไหนใน Sheet) — แคช 5 นาที ไม่ให้ถามลูกค้าทีละคนแล้วอ่าน 500 ใบทุกครั้ง
let __bk500 = null
async function recentBookings500(listDocs, companyScopeFilters) {
  if (__bk500 && Date.now() - __bk500.at < 300000) return __bk500.rows
  const rows = await listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 500)
  __bk500 = { at: Date.now(), rows }
  return rows
}

// (v1.0.1048) ถามถึงลูกค้าคนเดียว "สมชายถึงไหนแล้ว / สรุปมานี" → null ถ้าไม่ใช่ · คืน { text, cmds, customer, chips }
export async function loadCustomerBrief(q, customersPromise) {
  const cb = await import('./customerBrief.js')
  // (v1.0.3336) ส่งลูกค้ามาทั้งคนได้ (หน้าแชต) ไม่ต้องหาจากชื่อ
  const given = q?.id ? q : null, customers = given ? [given] : await (customersPromise || visibleCustomersForCommands())
  let c = given || cb.briefTarget(q, customers)
  // (v1.0.1616) ถามด้วยเลขใบจอง "BK-1028 ถึงไหนแล้ว" → หาใบจองจากเลข แล้วสรุปลูกค้าเจ้าของใบ (เฉพาะลูกค้าที่ผู้ถามมองเห็น)
  if (!c && String(q || '').length <= 50) {
    const no = cb.bookingNoIn(q)
    if (no) {
      const [{ listDocs: ld }, { companyScopeFilters: csf }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js')])
      const b = (await recentBookings500(ld, csf).catch(() => [])).find(x => x && !x.deleted && cb.squashNo(x.bookingNo) === no)
      if (b) c = customers.find(x => x && (x.bookingId === b.id || (b.customerId && x.id === b.customerId))) || null
    }
  }
  if (!c) {
    // (v1.0.2925) พิมพ์เบอร์ / "หาลูกค้า 082…" / "เบอร์ลงท้าย 0005"
    const pa = await import('./phoneAsk.js'), ask = pa.phoneAsk(q)
    if (!ask) return null
    const hits = pa.customersByPhone(customers, ask), text = pa.phoneAskText(hits, ask)
    if (text) return { text, cmds: [], chips: [], customer: null }
    c = hits[0]
  }
  const [{ listDocs, listLive, readDoc }, { companyScopeFilters }, { followupWindowFilters }, { todayBangkok }, { quickChips }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./customerFollowups.js'), import('./format.js'), import('./lamiCommands.js')])
  const today = todayBangkok()
  const [followups, booking, drives, logs, { customerCallHint }, quotesById, recentQuotes, { quotesByCustomer }] = await Promise.all([
    listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []),
    c.bookingId ? readDoc('bookings', c.bookingId).catch(() => null)
      : listDocs('bookings', [...companyScopeFilters(), ['customerId', '==', c.id]], 'createdAt', 'desc', 3).then(r => r.find(b => !b.deleted) || null).catch(() => null), // (v1.0.1101) ใบจองที่ผูกด้วย customerId
    listDocs('test_drives', companyScopeFilters(), 'date', 'desc', 1000).catch(() => null),
    listDocs('comm_logs', [['customerId', '==', c.id], ...companyScopeFilters()], 'createdAt', 'desc', 50).catch(() => []),
    import('./callTimes.js'),
    // (v1.0.1586) ใบเสนอราคาของลูกค้าคนนี้
    listDocs('quotations', [['customerId', '==', c.id], ...companyScopeFilters()], 'createdAt', 'desc', 20).catch(() => null),
    // (v1.0.1956) + ใบที่ไม่ได้ผูกรหัสลูกค้า (ออกจาก LINE/Walk-in) จับด้วยเบอร์
    c.phone ? listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 300).catch(() => []) : [],
    import('./customerSalesLines.js'),
  ])
  // (v1.0.2101) ใบยื่นไฟแนนซ์ล่าสุดของลูกค้าคนนี้ (สถานะ + เอกสารที่ยังขาด)
  let finApp = null
  let tradeInRows = null // (v1.0.2113) รถเทิร์นของลูกค้า
  try { tradeInRows = await listLive('trade_ins', companyScopeFilters(), 'date', 'desc', 500) } catch { tradeInRows = null }
  try { const fd = await import('./finDocList.js'); finApp = fd.pickFinApp(await listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 300), c, { withRejected: true }) } catch { finApp = null }
  const quotes = quotesById == null && !recentQuotes.length ? null : quotesByCustomer([...(quotesById || []), ...recentQuotes])(c)
  // (v1.0.1928) คำขอส่วนลดของลูกค้าคนนี้ (เฉพาะลีด/Prospect)
  const negs = !c.isLost && ['lead', 'pp'].includes(c.stage) ? await listDocs('price_negotiations', companyScopeFilters(), 'date', 'desc', 300).catch(() => null) : null
  const callHint = logs.length ? customerCallHint(logs) : ''
  const bk = booking && !booking.deleted ? booking : null
  let riskAge = null // (v1.0.1460) ใบจองค้างนาน → เทียบกับประวัติถอนของร้าน (โหลดเฉพาะตอนใบค้าง ≥ 30 วัน)
  const bkAge = bk && /^\d{4}-\d{2}-\d{2}/.test(String(bk.bookingDate || '')) ? (Date.parse(today) - Date.parse(String(bk.bookingDate).slice(0, 10))) / 86400000 : 0
  if (bkAge >= 30 && !['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก'].includes(bk.status)) {
    try {
      const [{ listAllDocs }, { cancelRisk }] = await Promise.all([import('../core/db.js'), import('./cancelRisk.js')])
      riskAge = cancelRisk(await listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc'), today)?.threshold?.age || null
    } catch { riskAge = null }
  }
  // (v1.0.1560) ใบจองที่กำลังเตรียม/เพิ่งส่งมอบ → บอกขั้นเตรียมส่งมอบ (ต้องรู้ว่าร้านใช้ช่องไหนใน Sheet จึงโหลดใบจองล่าสุดมาเทียบ)
  let prepLine = '', journeyLine = ''
  if (bk) {
    try {
      const [{ prepBriefLine }, { bookingJourneyLine }, all] = await Promise.all([import('./deliveryPrep.js'), import('./bookingJourney.js'), recentBookings500(listDocs, companyScopeFilters)])
      if (bk.status === 'ส่งมอบแล้ว' || /^\d{4}-\d{2}-\d{2}/.test(String(bk.deliveryDate || '')) || ['ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'].includes(bk.status)) prepLine = prepBriefLine(bk, all, today)
      // (v1.0.1582) ใบจองถึงขั้นไหนแล้ว (จอง → ไฟแนนซ์ → เซ็นสัญญา → ตัดตัวเลข → ส่งมอบ) — ใบที่ยังไม่ส่งมอบ
      if (bk.status !== 'ส่งมอบแล้ว') journeyLine = bookingJourneyLine(bk, all)
    } catch { prepLine = ''; journeyLine = '' }
  }
  // (v1.0.2235) ลูกค้าที่รับรถแล้ว → เช็คระยะครั้งถัดไป + ประกันหมดเมื่อไหร่ (จับคู่เบอร์)
  let careText = ''
  if (c.phone && (c.stage === 'delivered' || bk?.status === 'ส่งมอบแล้ว')) {
    try {
      const [{ careDueItems }, { formatDate }, reminders, policies] = await Promise.all([import('./careDue.js'), import('./format.js'),
        listDocs('service_reminders', [], 'dueDate', 'asc', 1000).catch(() => []), import('./insuranceLoad.js').then(m => m.listInsurance()).catch(() => [])])
      careText = careDueItems({ reminders, policies }, c.phone, today, formatDate).map(x => x.text).join('\n')
    } catch { careText = '' }
  }
  // (v1.0.2543) 📂 เอกสารที่ลูกค้าคนนี้ส่งมาแล้ว (AI อ่านเก็บในแฟ้ม) + 🥊 ใบเสนอร้านอื่น + 💸 เงินจอง
  let docText = '', payTop = '' // (v1.0.2862) ถามเรื่องเงิน → เงินขึ้นบรรทัดแรก
  try {
    const dr = await import('./docReader.js')
    const aiDocs = await listDocs('ai_documents', [...companyScopeFilters(), ['savedTo.customerId', '==', c.id]], 'createdAt', 'desc', 50).catch(() => [])
    const had = dr.customerDocsHad(aiDocs, c.id, 5)
    const rv = dr.rivalForCustomer(aiDocs, { customerId: c.id, name: [c.firstName, c.lastName].filter(Boolean).join(' '), today })
    const payLine = dr.depositLine(bk, { hint: 'โยนรูปสลิปให้ AI (📎) แล้วกดบันทึก ระบบแจ้งการเงินให้' })
    const ca = await import('./custAsk.js'), ask = ca.custAsk(q)?.topic
    const payAns = ask === 'pay' ? dr.depositLine(bk, { asked: true, hint: 'โยนรูปสลิปให้ AI (📎) แล้วกดบันทึก ระบบแจ้งการเงินให้' }) : ''
    const waitSlip = ask === 'pay' ? (await import('./docWait.js')).waitSlipLine(aiDocs, c) : ''
    if (ask === 'pay') payTop = [waitSlip, payAns].filter(Boolean).join('\n') || 'ℹ️ ยังไม่มีใบจองที่เปิดอยู่ หรือใบจองยังไม่มีราคารถ จึงบอกยอดที่ต้องเก็บไม่ได้'
    else if (ask) { // (v1.0.2867) ถามเจาะเรื่องเดียว → คำตอบขึ้นบรรทัดแรก
      const tel = v => String(v || '').replace(/\D/g, '').slice(-9)
      const policies = ask === 'insurance' ? (await import('./insuranceLoad.js').then(m => m.listInsurance()).catch(() => [])).filter(p => p && ((p.customerId && p.customerId === c.id) || (tel(p.phone).length === 9 && tel(p.phone) === tel(c.phone)))) : null
      const notes = ['notes', 'why', 'source'].includes(ask) ? await listDocs('customer_notes', [['customerId', '==', c.id]], 'time', 'desc', 30).catch(() => []) : null
      const drives = ask === 'td' || ask === 'why' ? ca.drivesOf(await listDocs('test_drives', companyScopeFilters(), 'date', 'desc', 1500).catch(() => []), c) : null
      const visits = ask === 'visits' ? ca.visitsOf(Object.fromEntries(await Promise.all([['appts', 'appointments', 'date'], ['walkins', 'walk_ins', 'visitTime'], ['drives', 'test_drives', 'date']].map(async ([k, col, by]) => [k, await listDocs(col, companyScopeFilters(), by, 'desc', 1500).catch(() => [])]))), c) : null // (v1.0.2987)
      const appts = ask === 'service' || ask === 'svclast' ? await listDocs('service_appointments', companyScopeFilters(), 'date', 'desc', 1000).catch(() => []) : null
      let matchText = ''
      if (ask === 'match') {
        const [{ carMatchLine }, bookings, vehicles, orders] = await Promise.all([import('./carMatch.js'), listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 5000), listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 3000), listDocs('vehicle_orders', companyScopeFilters(), 'createdAt', 'desc', 1000).catch(() => [])])
        matchText = carMatchLine({ c, b: bk, data: { bookings, vehicles, orders } })
      }
      payTop = ca.custAskLine(ask, { matchText, visits, drives, appts, rivalText: rv ? dr.rivalLine(rv.rival) : '', neg: ask === 'discreq' || ask === 'why' ? (await import('./customerSalesLines.js')).latestNegFor(negs || await listDocs('price_negotiations', companyScopeFilters(), 'date', 'desc', 300).catch(() => []), c, today) : null, reminders: ask === 'service' || ask === 'svclast' ? await listDocs('service_reminders', [], 'dueDate', 'asc', 2000).catch(() => []) : null, c, b: bk, quotes, policies, notes, docs: ask === 'docs' ? dr.customerDocsHad(aiDocs, c.id, 10) : null, tradeLine: ask === 'old' && tradeInRows ? (await import('./tradeInQuote.js')).tradeInLine(tradeInRows, c) : '', today })
    }
    docText = [rv && dr.rivalLine(rv.rival), ask !== 'pay' && payLine, had.length && `📂 เอกสารที่ได้แล้ว: ${had.map(x => `${x.icon} ${x.what}`).join(' · ')}`].filter(Boolean).join('\n')
  } catch { docText = '' }
  // (v1.0.2874) 🚨 เรื่องร้องเรียนที่ยังไม่ปิด
  try {
    const { openComplaintLine } = await import('./docComplaint.js')
    const line = openComplaintLine(await listDocs('complaints', companyScopeFilters(), 'createdAt', 'desc', 300).catch(() => []), c)
    if (line) docText = [line, docText].filter(Boolean).join('\n')
  } catch { /* อ่านไม่ได้ = ไม่แสดง */ }
  // (v1.0.2746) ⭐ ความพึงพอใจล่าสุด (คะแนนต่ำ = ดูแลเป็นพิเศษ)
  try {
    const [cs, { formatDate }] = await Promise.all([import('./csatStats.js'), import('./format.js')])
    const line = cs.csatCustomerLine(cs.csatOfCustomer(await listDocs('csat', [], 'date', 'desc', 500).catch(() => []), c), formatDate)
    if (line) docText = [docText, line].filter(Boolean).join('\n')
  } catch { /* ไม่มีผลประเมิน */ }
  return { text: [payTop, cb.customerBrief({ customer: c, followups, booking: bk, today, drives, callHint, riskAge, prepLine, journeyLine, quotes, negs, finApp, tradeInRows }), docText, careText].filter(Boolean).join('\n'), cmds: cb.briefCommands(c), customer: c, chips: quickChips(c).filter(x => !/\s$/.test(x)) }
}

// (v1.0.2872) "เปิดใบจองวิภา" / "วิภาขอคืนเงินจอง" → ปุ่มไปใบจองที่เปิดอยู่ (คืนเงิน = ฟอร์มถอนจอง) · ไม่มีใบจอง = null (ไปทางสร้างใบจองเดิม)
export async function loadBookingOpen(q, customersPromise) {
  const sp = await import('./salesPhrase.js')
  const back = sp.withdrawAsk(q), who = back || sp.bookingOpenAsk(q)
  if (!who) return null
  const [{ matchCustomers }, { listDocs }, { companyScopeFilters }] = await Promise.all([import('./customerPick.js'), import('../core/db.js'), import('../core/companyScope.js')])
  const all = await Promise.resolve(customersPromise || visibleCustomersForCommands()).catch(() => []) || []
  const hits = matchCustomers(all, who, 8), one = hits.filter(c => String(c.firstName || '').trim() === who), pick = one.length === 1 ? one : hits
  if (pick.length !== 1) return pick.length ? { text: `🔍 "${who}" ตรงกับ ${pick.length} คน: ${pick.slice(0, 5).map(c => [c.firstName, c.lastName].filter(Boolean).join(' ')).join(', ')} — พิมพ์ชื่อเต็มหรือเบอร์`, next: [] } : null
  const c = pick[0], name = [c.firstName, c.lastName].filter(Boolean).join(' '), tel = v => String(v || '').replace(/\D/g, '').slice(-9)
  const rows = (await listDocs('bookings', companyScopeFilters(), 'bookingDate', 'desc', 3000).catch(() => [])).filter(b => b && !b.deleted && !b.rightsOnly && (b.customerId ? b.customerId === c.id : (tel(b.phone).length === 9 && tel(b.phone) === tel(c.phone)) || b.id === c.bookingId))
  const open = rows.find(b => !['ถอนจอง', 'ยกเลิก', 'ส่งมอบแล้ว'].includes(b.status)), car = b => [b.brand, b.model].filter(Boolean).join(' ')
  if (open) return { text: `📝 ใบจองของ ${name}\n🚗 ${car(open) || '-'} · ${open.status || '-'}${open.bookingNo ? ` · ${open.bookingNo}` : ''}`, next: [], go: { path: `/crm/bookings?id=${encodeURIComponent(open.id)}${back ? `&status=${encodeURIComponent('ถอนจอง')}` : ''}`, label: back ? '❌ เปิดฟอร์มถอนจอง / คืนเงิน' : '📝 เปิดใบจอง' } }
  const gone = back && rows.find(b => ['ถอนจอง', 'ยกเลิก'].includes(b.status))
  if (gone) return { text: `ℹ️ ใบจองของ ${name} ${gone.status}ไปแล้ว · ${gone.refundStatus ? `คืนเงิน: ${gone.refundStatus}` : gone.depositRefunded ? 'คืนเงินแล้ว' : 'ยังไม่มีสถานะคืนเงิน'}`, next: [], go: { path: `/crm/bookings?id=${encodeURIComponent(gone.id)}`, label: '📝 เปิดใบจอง' } }
  return back ? { text: `🔍 ${name} ไม่มีใบจองที่เปิดอยู่`, next: [] } : null
}

// (v1.0.1049) "วันนี้มีอะไรบ้าง / สรุปวันนี้" → null ถ้าไม่ใช่ · คืน { text, next: [ประโยคถามต่อ] }
export async function loadTodayBrief(q, customersPromise) {
  const md = await loadMyDayDone(q, customersPromise)
  if (md) return md
  const tb = await import('./todayBrief.js')
  if (!tb.isTodayQuestion(q)) return null
  const [{ listDocs, listAllDocs }, { companyScopeFilters }, { followupWindowFilters }, { todayBangkok, addDaysBangkok, dmy }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./customerFollowups.js'), import('./format.js')])
  const today = todayBangkok()
  const [customers, followups, bookings] = await Promise.all([
    customersPromise || visibleCustomersForCommands(),
    listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []),
    listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc').catch(() => []),
  ])
  const st = tb.todayStats({ customers, followups, bookings, today, tomorrow: addDaysBangkok(1) })
  return { text: tb.todayBriefText(st, dmy(today)), next: tb.todayFollowUps(st) }
}

// (v1.0.2070) "สรุปวันนี้ของฉัน" / "วันนี้ฉันทำอะไรไปบ้าง" / "ผลงานสัปดาห์นี้ของฉัน" → ผลงานจริงของผู้ใช้ (สูตรเดียวกับ LINE)
export async function loadMyDayDone(q, customersPromise) {
  const mdd = await import('./myDayDone.js')
  const kind = mdd.isMyDayDoneQuestion(q)
  if (!kind) return null
  const [{ listDocs }, { companyScopeFilters }, { getState }, { todayBangkok, ymdBangkok, dmy }, { followupWindowFilters }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('../core/store.js'), import('./format.js'), import('./customerFollowups.js')])
  const u = getState('user') || {}
  const name = u.displayName || u.email || ''
  if (!name) return { text: 'ยังไม่รู้ชื่อผู้ใช้ — เข้าสู่ระบบใหม่อีกครั้งครับ', next: [] }
  const today = todayBangkok()
  const sc = companyScopeFilters()
  const [logs, quotes, drives, notes, customers, followups] = await Promise.all([
    listDocs('comm_logs', sc, 'createdAt', 'desc', 1500).catch(() => []),
    listDocs('quotations', sc, 'createdDate', 'desc', 2000).catch(() => []),
    listDocs('test_drives', sc, 'date', 'desc', 500).catch(() => []),
    listDocs('customer_notes', sc, 'time', 'desc', 500).catch(() => []),
    customersPromise || visibleCustomersForCommands(),
    listDocs('followups', [...sc, ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []),
  ])
  const from = kind === 'week' ? (() => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10) })() : ''
  const norm = x => String(x || '').toLowerCase().replace(/\s+/g, '')
  const toDate = v => { try { return ymdBangkok(v) || '' } catch { return '' } }
  const text = mdd.myDayDoneText({ logs, quotes, drives, notes, customers, followups }, { name, today, toDate, norm, fmtDate: dmy, from })
    .replace(/ \(พิมพ์ "งาน"\)/, '')
  return { text, next: kind === 'week' ? ['สรุปวันนี้ของฉัน'] : ['พรุ่งนี้มีอะไรบ้าง', 'ผลงานสัปดาห์นี้ของฉัน'] }
}

// (v1.0.1059) "พรุ่งนี้มีอะไรบ้าง / สัปดาห์นี้มีอะไรบ้าง" → null ถ้าไม่ใช่ · คืน { text, next, go }
export async function loadAheadBrief(q, customersPromise) {
  const ab = await import('./aheadBrief.js')
  const spec = ab.parseAheadSpec(q)
  if (!spec) return null
  const [{ listDocs, listAllDocs }, { companyScopeFilters }, { followupWindowFilters }, { todayBangkok }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./customerFollowups.js'), import('./format.js')])
  const today = todayBangkok()
  const { getVisibilityScope, scopeIncludesRecord } = await import('../core/hierarchy.js')
  const [customers, followups, bookings, appts, drives, vis] = await Promise.all([
    customersPromise || visibleCustomersForCommands(),
    listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []),
    listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc').catch(() => []),
    listDocs('appointments', companyScopeFilters(), 'date', 'desc', 300).catch(() => []),
    listDocs('test_drives', companyScopeFilters(), 'date', 'desc', 300).catch(() => []),
    getVisibilityScope().catch(() => null),
  ])
  // (v1.0.3217) นัดเข้าร้าน/ทดลองขับ ตามสิทธิ์ที่เห็น (แบบเดียวกับ "นัดวันนี้มีใคร")
  const mine = (n, r) => !!vis && scopeIncludesRecord(vis, n, r)
  const st = ab.aheadStats({ customers, followups, bookings, appts: appts.filter(a => mine(a.salesperson, a)), drives: drives.filter(t => mine(t.staff, t)), today, mode: spec.mode, spec })
  return { text: ab.aheadBriefText(st), next: ab.aheadFollowUps(st), go: { path: '/calendar', label: '🗓️ เปิดปฏิทินงาน' } }
}

// (v1.0.1051) "ยอดเดือนนี้เป็นไง / ถึงเป้าหรือยัง / ใครขายดีสุด" → null ถ้าไม่ใช่ · คืน { text, next }
// นับเฉพาะใบจองของเซลส์ที่ผู้ใช้มองเห็น (ตัวเอง + ลูกทีม · แอดมิน/เจ้าของ = ทั้งโชว์รูม)
export async function loadMonthBrief(q) {
  const mb = await import('./monthBrief.js')
  if (/สี/.test(q) && !/เดือน|ปี|สัปดาห์|วันนี้|เมื่อวาน/.test(q) && (await import('./opsQuestions.js')).isTopColorQuestion(q)) return null // (v1.0.2894) อันดับสี 90 วัน
  if (/วัน\s*(?:ไหน|อะไร)|ช่วง\s*(?:ไหน|เวลา)|กี่โมง/.test(q) && (await import('./opsQuestions.js')).parseOpsSpec(q)?.kind === 'peak') return null
  if (/ถอน|ยกเลิก/.test(q) && /รุ่น/.test(q) && (await import('./opsQuestions.js')).parseOpsSpec(q)?.byModel) return null // (v1.0.3222) "รุ่นไหนถอนจองเยอะสุด" // (v1.0.3219) "วันไหนขายดีสุดในสัปดาห์"
  if (/สัปดาห์นี้|อาทิตย์นี้|7\s*วัน/.test(q) && (await import('./opsQuestions.js')).isTopModelQuestion(q)) return null // (v1.0.3217) "รุ่นไหนจองเยอะสุดสัปดาห์นี้" = อันดับรุ่น 7 วัน (เดิมได้สรุปทั้งเดือน)
  if (/เป้า/.test(q) && (await import('./dutyAsk.js')).dutyAsk(q)?.m === 'target') return null // (v1.0.3115) เป้าเดือนข้างหน้า/เป้าของฉัน = dutyAsk
  q = mb.currentMonthAsk(q, new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)) || q // (v1.0.1674) "ยอดพฤศจิกายน" = ยอดเดือนนี้
  // (v1.0.1670) ระบุชื่อเดือน "ยอดจองตุลาคม" / "ยอด ก.ย. 2568" → สรุปทั้งเดือนนั้น (แบบเดียวกับเดือนก่อน)
  const named = !mb.isPrevMonthQuestion(q) ? mb.namedMonthEnd(q, new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)) : null
  const past = !!named || mb.isPrevMonthQuestion(q)
  const per = !past ? mb.periodSpec(q) : null
  const yoy = !past && mb.isYoyMonthQuestion(q) // (v1.0.1675) เดือนนี้เทียบเดือนเดียวกันปีที่แล้ว
  const sellerAsk = !past && !per && !yoy && !mb.isMonthQuestion(q) && mb.isSellerSummaryAsk(q)
  if (!past && !per && !yoy && !sellerAsk && !mb.isMonthQuestion(q)) return null
  const [{ listAllDocs, readDoc }, { companyScopeFilters }, { getVisibilityScope, scopeIncludesRecord, normName }, { todayBangkok }, { SALES_TARGETS_COLLECTION }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('../core/hierarchy.js'), import('./format.js'), import('./salesTargets.js')])
  const today = named || (past ? mb.prevMonthEnd(todayBangkok()) : todayBangkok())
  const [all, vis, tdoc] = await Promise.all([
    listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc').catch(() => []),
    getVisibilityScope().catch(() => null),
    readDoc(SALES_TARGETS_COLLECTION, today.slice(0, 7)).catch(() => null),
  ])
  if (!vis) return null
  const whole = !!(vis.unrestricted || vis.companyOnly)
  let bookings = all.filter(b => !b.deleted && scopeIncludesRecord(vis, b.salesName, b))
  // (v1.0.1088) ถามยอดของเซลส์รายคน (เฉพาะคนที่ผู้ถามมองเห็นอยู่แล้ว)
  const seller = mb.findSeller(q, bookings.map(b => b.salesName))
  // (v1.0.1109) ถามยอดของเซลส์ที่อยู่นอกทีม → บอกตรงๆ แทนการตอบยอดของทีมตัวเอง (ซึ่งดูเหมือนเป็นยอดของคนนั้น)
  const outside = !seller && !whole && mb.findSeller(q, all.map(b => b.salesName))
  if (sellerAsk && !seller && !outside) return null
  if (outside) return { text: `🔒 ดูยอดของ ${outside} ไม่ได้ — คุณดูได้เฉพาะยอดของตัวเอง${vis.hasSubordinates ? 'และลูกทีม' : ''}`, next: ['ยอดเดือนนี้เป็นไง', 'ทีมวันนี้เป็นไง'] }
  if (seller) bookings = bookings.filter(b => normName(b.salesName) === normName(seller))
  const model = mb.findModel(q, bookings) // (v1.0.1479) ถามเจาะรุ่น → นับเฉพาะรุ่นนั้น (ไม่มีเป้ารายรุ่น)
  if (model) bookings = bookings.filter(b => mb.sameModel(b, model))
  let target = model ? 0 : Object.entries(tdoc?.targets || {}).reduce((s, [n, v]) => s + ((seller ? normName(n) === normName(seller) : whole || vis.names?.has(normName(n))) ? Number(v) || 0 : 0), 0)
  // (v1.0.3145) ทั้งโชว์รูม → เป้าเดียวกับคาดการณ์ส่งมอบ (Sales Budget → เป้าทีม → รวมเป้ารายเซลส์) เดิมสองคำตอบบอกเป้าคนละตัว
  if (whole && !seller && !model) {
    const ym = today.slice(0, 7)
    const [{ loadSalesBudget }, { pickDeliveryTarget }, { listDocs }] = await Promise.all([import('./salesBudget.js'), import('./deliveryForecast.js'), import('../core/db.js')])
    const [budget, teamTargets] = await Promise.all([loadSalesBudget(Number(ym.slice(0, 4))).catch(() => null), listDocs('team_targets', companyScopeFilters(), 'period', 'desc', 200).catch(() => [])])
    const pk = pickDeliveryTarget({ budgetUnits: budget?.units, teamTargets, sellerTargets: tdoc?.targets, ym })
    if (pk.target) target = pk.target
  }
  const scopeLabel = (seller ? `👤 ${seller}` : whole ? 'ทั้งโชว์รูม' : vis.hasSubordinates ? 'คุณและทีม' : 'ของคุณ') + (model ? ` · 🚗 ${model}` : '')
  if (yoy) return { text: mb.yoyMonthText(bookings, today, { scope: scopeLabel }), next: ['ยอดเดือนนี้เป็นไง', 'ปีนี้เทียบปีที่แล้ว', 'เดือนไหนขายดีที่สุด'] }
  if (per) {
    const ps = mb.periodStats({ bookings, today, period: per.period, prev: per.prev })
    // (v1.0.2432) ยอดทั้งปีของทั้งโชว์รูม → บอกเทียบเป้าทั้งปีด้วย (ถ้าตั้งไว้ในหน้าเป้าทั้งปี)
    let goal = ''
    if (per.period === 'year' && whole && !seller && !model) {
      const y = Number(today.slice(0, 4)) - (per.prev ? 1 : 0)
      const [{ listDocs }, ys] = await Promise.all([import('../core/db.js'), import('./yearSummary.js')])
      const docs = await listDocs('sales_budgets', [['year', '==', y], ...companyScopeFilters()], 'createdAt', 'asc', 5).catch(() => [])
      const tp = ys.yearTargetProgress(docs.find(d => Number(d.year) === y), { span: ps.perMonth.length, delivered: ps.delivered, today: per.prev ? '' : today })
      if (!tp && /เป้า/.test(q)) goal = `\n🎯 ยังไม่ได้ตั้งเป้าปี ${y + 543} ตั้งได้ที่หน้าเป้าทั้งปี`
      if (tp) goal = `\n🎯 เป้าปี ${y + 543}: ส่งมอบ ${tp.done}/${tp.total} คัน (${tp.pct}%)${tp.done >= tp.total ? ' — ถึงเป้าแล้ว 🎉' : per.prev ? ` — ขาด ${tp.left} คัน` : tp.ahead >= 0 ? ` — นำแผน ${tp.ahead} คัน` : ` — ตามหลังแผน ${-tp.ahead} คัน (แผนถึงวันนี้ ${tp.toDate})`}`
    }
    // ถามเรื่องไหน ตอบเรื่องนั้นก่อน แล้วค่อยรายละเอียด
    const lead = goal && /เป้า/.test(q) ? goal.trim() + '\n\n' : ''
    return { text: lead + mb.periodBriefText(ps, { scope: scopeLabel, colors: mb.isColorRankQuestion(q), best: !!per.best, who: !seller && mb.isWhoTop(q) }) + (lead.includes('🎯') ? '' : goal), next: ['ยอดเดือนนี้เป็นไง', per.period === 'year' ? 'ยอดไตรมาสนี้' : 'ปีนี้ขายได้กี่คัน', 'รถรุ่นไหนขายดีสุดเดือนนี้'], ...(per.period === 'year' ? { go: { path: `/analytics/year-summary?y=${Number(today.slice(0, 4)) - (per.prev ? 1 : 0)}`, label: '🎆 เปิดหน้าสรุปทั้งปี' } } : {}) }
  }
  const st = mb.monthStats({ bookings, today, target })
  if (past) return { text: mb.monthBriefText(st, { scope: scopeLabel, past: true, named: !!named, models: mb.isModelRankQuestion(q), colors: mb.isColorRankQuestion(q), value: mb.isValueQuestion(q) }), next: ['ยอดเดือนนี้เป็นไง', 'ค่าคอมเดือนก่อนเท่าไหร่', 'ลูกค้าเสียดีลเดือนก่อนมีใครบ้าง'] }
  return { text: mb.monthBriefText(st, { scope: scopeLabel, models: !model && mb.isModelRankQuestion(q), colors: mb.isColorRankQuestion(q), value: mb.isValueQuestion(q), noTarget: !!model, sellers: !seller && mb.isSellerRankQuestion(q), targets: !seller && !model && mb.isSellerTargetAsk(q) ? Object.fromEntries(Object.entries(tdoc?.targets || {}).filter(([n]) => whole || vis.names?.has(normName(n)))) : null }), next: mb.monthFollowUps(st) }
}

// (v1.0.1058) "ค่าคอมเดือนนี้เท่าไหร่ / รายได้เดือนก่อน" → null ถ้าไม่ใช่ · คืน { text, next, go } · ขอบเขตเดียวกับหน้ารายได้รายเซลส์
export async function loadIncomeBrief(q) {
  const ib = await import('./incomeBrief.js')
  const mm0 = !ib.wantsPrevMonth(q) ? (await import('./sellerDeliveries.js')).monthMention(q) : null
  const yr = ib.yearIncomeAsk(q) // (v1.0.3149) รายได้ทั้งปี
  const nextQ = ib.nextIncomeAsk(q)
  if (!nextQ && !yr && !ib.isIncomeQuestion(q) && !(mm0 && ib.isIncomeQuestion(mm0.rest))) return null
  const [{ listAllDocs }, { companyScopeFilters }, { getVisibilityScope, scopeIncludesRecord }, { todayBangkok }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('../core/hierarchy.js'), import('./format.js')])
  const [all, vis] = await Promise.all([
    listAllDocs('bookings', companyScopeFilters(), 'createdAt', 'desc').catch(() => []),
    getVisibilityScope().catch(() => null),
  ])
  if (!vis) return null
  const whole = !!(vis.unrestricted || vis.companyOnly)
  let rows = all.filter(b => !b.deleted && scopeIncludesRecord(vis, b.salesName, b))
  // (v1.0.1091) "ค่าคอมของสมชายเดือนนี้" → เฉพาะเซลส์คนนั้น (ต้องอยู่ในขอบเขตที่มองเห็น)
  const { findSeller } = await import('./monthBrief.js')
  const seller = findSeller(q, rows.map(b => b.salesName))
  const outside = !seller && !whole && findSeller(q, all.map(b => b.salesName))
  if (outside) return { text: `🔒 ดูรายได้ของ ${outside} ไม่ได้ — คุณดูได้เฉพาะของตัวเอง${vis.hasSubordinates ? 'และลูกทีม' : ''}`, next: ['ค่าคอมเดือนนี้เท่าไหร่', 'ยอดเดือนนี้เป็นไง'] }
  if (seller) rows = rows.filter(b => String(b.salesName || '').trim() === seller)
  if (yr) return { seller, text: ib.yearIncomeText(rows, todayBangkok(), { prev: yr.prev, scope: seller ? '👤 ' + seller : whole ? 'ทั้งโชว์รูม' : vis.hasSubordinates ? 'คุณและทีม' : 'ของคุณ' }), next: ['รายได้เดือนนี้', 'ปีนี้ขายได้กี่คัน'], go: { path: '/crm/sales-income', label: '💰 เปิดหน้ารายได้รายเซลส์' } }
  if (nextQ) return { seller, text: ib.nextIncomeText(rows, todayBangkok(), { scope: seller ? '👤 ' + seller : whole ? 'ทั้งโชว์รูม' : vis.hasSubordinates ? 'คุณและทีม' : 'ของคุณ' }), next: ['ค่าคอมเดือนนี้เท่าไหร่', 'คาดการณ์ยอดเดือนหน้า'], go: { path: '/analytics/delivery-forecast', label: '🔮 เปิดหน้าคาดการณ์ส่งมอบ' } }
  const prevQ = ib.wantsPrevMonth(q)
  const mm = mm0
  const mym = mm ? `${mm.year}-${String(mm.month + 1).padStart(2, '0')}` : ''
  const st = ib.incomeStats({ bookings: rows, today: todayBangkok(), prev: prevQ, month: mym && mym < todayBangkok().slice(0, 7) ? mym : '' })
  return { seller, text: ib.incomeBriefText(st, { scope: seller ? '👤 ' + seller : whole ? 'ทั้งโชว์รูม' : vis.hasSubordinates ? 'คุณและทีม' : 'ของคุณ' }), next: ib.incomeFollowUps(st), go: { path: '/crm/sales-income', label: '💰 เปิดหน้ารายได้รายเซลส์' } }
}

// (v1.0.1053) "S07 สีขาวมีไหม / มีรถอะไรพร้อมขาย / รถค้างสต็อกนานมีคันไหน" → null ถ้าไม่ใช่ · คืน { text, next, go }
export async function loadStockAnswer(q) {
  const sq = await import('./stockQuestions.js')
  if (!sq.maybeStockQuestion(q)) return null
  const [{ listDocs }, { companyScopeFilters }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./format.js')])
  const vehicles = await listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 3000).catch(() => [])
  const cat = await import('../data/vehicleDatabase.js').then(m => m.getVehicles()).catch(() => [])
  const catalog = cat.map(v => v.model)
  const spec = sq.parseStockSpec(q, vehicles, catalog)
  if (!spec) return null
  // (v1.0.3158) "ATTO 3 สีอะไรมีบ้าง" แต่ไม่มีในสต็อก → บอกสีที่มีขายด้วย (แบบเดียวกับ LINE)
  if (spec.missing && spec.askColor) { const v = cat.find(x => String(x.model || '').trim() === spec.missing); if (v?.colors?.length) spec.catColors = v.colors }
  const res = sq.stockAnswer({ vehicles, spec, today: todayBangkok() })
  return { text: res.text, next: res.next, copy: res.copy, go: { path: '/dms/stock' + (res.query ? '?q=' + encodeURIComponent(res.query) : res.filter ? '?f=' + res.filter : ''), label: '🚙 เปิดหน้าสต็อก' } }
}

// (v1.0.2940) แหล่งดอกเบี้ย: เรทที่ตั้งเอง + แคมเปญไฟแนนซ์ (รวมที่โยนเอกสารให้ AI อ่าน)
async function rateSources() {
  const [{ listLive }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('./format.js')])
  const [banks, programs] = await Promise.all([listLive('finance_banks', [], 'name', 'asc', 50).catch(() => []), listLive('sales_programs', [], 'dateFrom', 'desc', 1000).catch(() => [])])
  return { banks, programs, today: todayBangkok() }
}
// (v1.0.2969) "ถ้ามาลีดาวน์เพิ่มอีกแสน งวดเหลือเท่าไหร่" → คิดต่อจากใบจอง/ใบเสนอล่าสุดของลูกค้าคนนั้น
async function loadPayChange(q, custPromise) {
  const pc = await import('./payChange.js'), ch = custPromise ? pc.parsePayChange(q) : null
  if (!ch) return null
  const { matchCustomers } = await import('./customerPick.js')
  let hits = matchCustomers(await Promise.resolve(custPromise).catch(() => []) || [], ch.q, 20)
  const same = hits.filter(c => String(c.firstName || '').trim() === ch.q)
  if (same.length) hits = same
  if (!hits.length) return null
  if (hits.length > 1) return { text: `🔍 ชื่อ "${ch.q}" มี ${hits.length} คน — พิมพ์ชื่อพร้อมนามสกุลครับ` }
  const c = hits[0], [{ listDocs, readDoc }, { companyScopeFilters }, { quotesByCustomer }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./customerSalesLines.js')])
  const [b, quotes] = await Promise.all([c.bookingId ? readDoc('bookings', c.bookingId).catch(() => null) : null, listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 1000).catch(() => [])])
  const r = pc.payChangeAnswer(ch, { name: [c.firstName, c.lastName].filter(Boolean).join(' '), b, quotes: quotesByCustomer(quotes)(c) })
  return { ...r, next: r.next || [] }
}
// (v1.0.1054) "S07 ดาวน์ 20% ผ่อน 60 งวดเท่าไหร่ / ผ่อน AION V เดือนละเท่าไหร่" → null ถ้าไม่ใช่ · คืน { text, next, go }
export async function loadPayAnswer(q, custPromise) {
  { const x = await loadPayChange(q, custPromise).catch(() => null); if (x) return x } // (v1.0.2969)
  const pq = await import('./payQuestions.js')
  if (pq.isRateQuestion(q)) {
    const { banks, programs, today } = await rateSources()
    return { text: pq.ratesAnswer(banks, programs, { q, today }), next: ['ผ่อน DEEPAL S07 ดาวน์ 20% 60 งวด เดือนละเท่าไหร่', 'ไฟแนนซ์ไหนอนุมัติเยอะสุด'], go: { path: '/finance/loan-calc', label: '🧮 เปิดหน้าคำนวณค่างวด' } }
  }
  if (pq.isGenericPayAsk(q)) { // (v1.0.3218) ไม่บอกรุ่น → ค่างวดทุกรุ่น
    const { banks, programs, today } = await rateSources()
    const vdb = await import('../data/vehicleDatabase.js')
    return { text: pq.payOverview(vdb.getVehicles(), sp => pq.withRealRates(sp, banks, programs, today), { brands: vdb.DEALER_BRANDS }), next: ['ไฟแนนซ์ไหนดอกเบี้ยถูกสุด', 'โปรเดือนนี้มีอะไรบ้าง'], go: { path: '/finance/loan-calc', label: '🧮 เปิดหน้าคำนวณค่างวด' } }
  }
  // (v1.0.2022) "วิภาผ่อนเท่าไหร่" / "ค่างวดวิภา ดาวน์ 30%" → รุ่นที่ลูกค้าสนใจ
  let who = null, qq = q, real = ''
  if (!pq.maybePayQuestion(q) || !pq.parsePaySpec(q, (await import('../data/vehicleDatabase.js')).getVehicles())) {
    const pc = custPromise ? pq.parsePayCustomer(q) : null
    if (!pc) return null
    const { matchCustomers } = await import('./customerPick.js')
    let hits = matchCustomers(await Promise.resolve(custPromise).catch(() => []) || [], pc.q, 20)
    const same = hits.filter(c => String(c.firstName || '').trim() === pc.q) // (v1.0.2872) ชื่อต้นตรงเป๊ะก่อน (วิภา ไม่ปน วิภาดา)
    if (same.length) hits = same
    const { carWanted } = await import('./carWanted.js')
    const models = [...new Set(hits.map(c => carWanted(c)).filter(Boolean))]
    if (!hits.length) return null
    if (models.length !== 1) return { text: models.length ? `🔍 ชื่อ "${pc.q}" มีหลายคน (สนใจ ${models.join(', ')}) — ถามแบบใส่รุ่น เช่น "ผ่อน ${models[0]} ดาวน์ 20%"` : `🔍 ยังไม่รู้ว่า ${pc.q} สนใจรุ่นไหน — บอก LAMI ก่อน เช่น "${pc.q}สนใจ S07" แล้วถามใหม่`, next: [`ผ่อน S07 ${pc.rest || 'ดาวน์ 20%'}`] }
    who = { c: hits.length === 1 ? hits[0] : null, model: models[0], name: pc.q }
    qq = `ผ่อน ${models[0]} ${pc.rest}`.trim()
    if (who.c?.bookingId && !String(pc.rest || '').trim()) try { const b = await (await import('../core/db.js')).readDoc('bookings', who.c.bookingId); real = (await import('./custAsk.js')).actualPayLine(b) } catch { real = '' } // (v1.0.2880) ค่างวดจริงในใบจอง
  }
  const { getVehicles } = await import('../data/vehicleDatabase.js')
  const parsed = pq.parsePaySpec(qq, getVehicles())
  if (!parsed) return who ? { text: `🤔 ไม่พบราคารุ่น "${who.model}" ในแคตตาล็อก — ลองถาม "ผ่อน <รุ่น> ดาวน์ 20%"` } : null
  // (v1.0.1284) ใช้เรทไฟแนนซ์จริงที่ตั้งไว้ (ถ้ามี) แทนค่าเริ่มต้น
  const { banks, programs, today } = await rateSources()
  const spec = pq.withRealRates(parsed, banks, programs, today)
  const aff = who?.c ? pq.affordLine(spec, who.c.monthlyIncome, who.c.monthlyDebt) : '' // (v1.0.2087) ผ่อนไหวไหมเทียบรายได้
  // (v1.0.2942) แคมเปญที่ใช้ได้วันนี้ของรุ่นนี้ + ปุ่มคิดค่างวดหลังหักส่วนลด
  const pm = spec.car ? (await import('./promoQuestions.js')).carPromo(programs, { car: spec.car, price: spec.discount ? 0 : spec.price, today }) : { text: '', cash: 0 }
  const cut = pm.cash >= 500 && !spec.discount && !spec.downs && !spec.wantMonthly ? `ผ่อน ${spec.car.replace(/ \((?:\d{4}|รุ่นเริ่มต้น)\)/g, '')} ลด ${pm.cash} ดาวน์ ${Math.round(spec.downPct ?? 25)}% ${spec.months ?? 72} งวด` : ''
  const { modelShowCard } = await import('./showCustomer.js')
  const show = modelShowCard({ ...pq.payShowArgs(spec), customerName: who?.c ? [who.c.firstName, who.c.lastName].filter(Boolean).join(' ') : '' }) // (v1.0.2157) 📺
  return { text: (real ? real + '\n\n' : '') + (who ? `👤 ${who.c ? [who.c.firstName, who.c.lastName].filter(Boolean).join(' ') : who.name} (สนใจ ${who.model})\n` : '') + pq.payAnswer(spec) + (pm.text ? '\n' + pm.text : '') + (aff ? '\n' + aff : ''), copy: pq.payCustomerText(spec), show, next: [...(cut ? [cut] : []), ...pq.payFollowUps(spec)], go: { path: '/finance/loan-calc?' + pq.loanCalcQuery(spec), label: '🧮 เทียบไฟแนนซ์ด้วยเงื่อนไขนี้' } }
}

// (v1.0.1073) "ใบเสนอราคาค้างอยู่กี่ใบ / ใบไหนใกล้หมดอายุ" → null ถ้าไม่ใช่ · คืน { text, next, go } · ขอบเขตเดียวกับหน้าใบเสนอราคา
export async function loadQuoteAnswer(q) {
  const qq = await import('./quoteQuestions.js')
  const spec = qq.parseQuoteSpec(q)
  if (!spec) return null
  // (v1.0.2926) "ใบเสนอมาลี" = ของลูกค้าคนนี้ ไม่ใช่ใบค้างทั้งหมด
  const one = String(q).trim().match(/^(?:ขอ|ดู|เปิด)?\s*ใบ\s*เสนอ(?:ราคา)?\s*(?:ของ)?\s*(?:คุณ)?\s*([ก-๙]{2,20})$/)?.[1]
  if (one && (await visibleCustomersForCommands().catch(() => []) || []).some(c => c && !c.deleted && [c.firstName, c.nickname].includes(one))) {
    const br = await loadCustomerBrief(`${one}เคยได้ใบเสนอเท่าไหร่`)
    if (br?.customer) return { text: br.text, next: [], go: { path: `/crm/customers?id=${encodeURIComponent(br.customer.id)}`, label: '👤 เปิดหน้าลูกค้า' } }
  }
  const [{ listDocs }, { companyScopeFilters }, { getVisibilityScope, scopeIncludesRecord }, { todayBangkok }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('../core/hierarchy.js'), import('./format.js')])
  const [all, vis, bookings] = await Promise.all([
    listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 500).catch(() => []),
    getVisibilityScope().catch(() => null),
    listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 2000).catch(() => []),
  ])
  if (!vis) return null
  // (v1.0.1911) ลูกค้าที่จองแล้ว (ใบจองจาก Sheet) ไม่นับเป็นใบค้าง
  const st = qq.quoteStats({ quotes: qq.markBooked(all.filter(r => !r.deleted && scopeIncludesRecord(vis, r.salesperson, r)), { bookings }), today: todayBangkok() })
  if (spec.focus === 'oldprice') { const { loadVehicleOverrides, getVehicles } = await import('../data/vehicleDatabase.js'); await loadVehicleOverrides().catch(() => {}); return { text: qq.oldPriceText(st, getVehicles()), next: qq.quoteFollowUps(st, spec), go: { path: '/crm/quotation', label: '📄 เปิดหน้าใบเสนอราคา' } } }
  const status = qq.quotePageQuery(st, spec)
  return { text: qq.quoteBriefText(st, spec), next: qq.quoteFollowUps(st, spec), go: { path: '/crm/quotation' + (status ? '?status=' + status : ''), label: '📄 เปิดหน้าใบเสนอราคา' } }
}

// (v1.0.1079) "นัดทดลองขับวันนี้มีใครบ้าง / LINE รอตอบไหม / ร้องเรียนค้างไหม / ลูกค้าใหม่เดือนนี้กี่คน / ครบรอบซื้อรถ" → null ถ้าไม่ใช่
// ขอบเขต: เซลส์เห็นของตัวเอง/ลูกทีม (ตามผู้ดูแล) · หัวหน้า/เจ้าของเห็นทั้งโชว์รูม
const SELLER_FILTER_KINDS = new Set(['withdrawn', 'delivered', 'newcust', 'stale', 'lost', 'topscore', 'mycust', 'nophone', 'noquote', 'notd', 'custgroup', 'tdnobook', 'testdrive', 'showroom', 'noshow', 'walkin',
  'back', 'qrleads', 'adleads', 'cancelrisk', 'dealrisk', 'finbank', 'bookday', 'delivery', 'income', 'anniv', 'repeat', 'upgrade', 'referask', 'vip', 'dup', 'nomodel', 'closerate', 'deposits', 'bookmodel', 'campaignbest', 'aftersales', 'owed', 'refund', 'wdcomp', 'downavg', 'tdmodel', 'noservice', 'tdpending', 'tdnoquote', 'discapproved', 'wake', 'nofu', 'addonsales'])
// (v1.0.1940) topmodel = ยอดทั้งร้าน (ไม่กรองตามเซลส์)
export async function loadOpsAnswer(q, customersPromise) {
  if (!(await import('./saleHowto.js')).howtoAsk(q) && (await import('./custFacts.js')).parseCustFacts(q)) return null // (v1.0.2912) "วิภามีรถเทิร์น ซิตี้ 2018 สนใจ S05" = สั่งบันทึก ไม่ใช่ถามรายการรถเทิร์น
  const oq = await import('./opsQuestions.js')
  const spec = oq.parseOpsSpec(q)
  if (!spec) return null
  // (v1.0.2925) "มานะเช็คระยะเมื่อไหร่" = ถามรายคน ไม่ใช่คิวศูนย์ทั้งร้าน
  const svc = (await import('./custAsk.js')).custAsk(q)
  if (['service', 'svclast', 'pay', 'quote', 'discreq'].includes(svc?.topic) && (await customersPromise || []).some(c => c && !c.deleted && [c.firstName, c.nickname].includes(svc.who))) return null
  // (v1.0.2913) "มานะเงินเดือนเท่าไหร่" — ชื่อลูกค้า ไม่ใช่ชื่อพนักงาน → การ์ดลูกค้า
  if (spec.kind === 'payroll') {
    const who = q.match(/^(?:คุณ\s*)?([ก-๙]{2,20}?)\s*(?:ได้|มี)?\s*เงินเดือน\s*(?:เท่าไหร่|เท่าไร|กี่บาท)/)?.[1]
    if (who && (await customersPromise || []).some(c => c && !c.deleted && [c.firstName, c.nickname].includes(who)) && !(await import('./monthBrief.js')).findSeller(who, (await import('../data/masterData.js')).getSalesStaff() || [])) return null
  }
  const [{ listDocs, listLive, listAllDocs, readDoc }, { companyScopeFilters }, { getVisibilityScope, scopeIncludesRecord }, { todayBangkok }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('../core/hierarchy.js'), import('./format.js')])
  const today = spec.asOf || todayBangkok() // (v1.0.1672) asOf = สิ้นเดือนที่ถามย้อนหลัง
  const f = companyScopeFilters()
  const vis = await getVisibilityScope().catch(() => null)
  if (!vis) return null
  let mine = (name, rec) => scopeIncludesRecord(vis, name, rec)
  // (v1.0.1678) ถามเจาะชื่อเซลส์ "ลูกค้า hot ของวิภา" / "วิภามีใครถอนจอง" → เฉพาะของคนนั้น (ภายในสิทธิ์ที่เห็น) · เดิมได้ของทุกคน
  let sellerHead = ''
  if (SELLER_FILTER_KINDS.has(spec.kind)) {
    try {
      const [{ getSalesStaff }, { findSeller }, { normName }] = await Promise.all([import('../data/masterData.js'), import('./monthBrief.js'), import('../core/hierarchy.js')])
      const seller = findSeller(q, getSalesStaff() || [])
      if (seller) {
        const k = normName(seller), w = normName(seller.split(/\s+/)[0]), base = mine
        const same = n => { const x = normName(n); return !!x && (x === k || x === w || (x.length >= 2 && k.startsWith(x))) }
        mine = (name, rec) => base(name, rec) && same(name)
        sellerHead = `👤 ${seller}\n`
      }
    } catch { /* ไม่มีรายชื่อเซลส์ → ตอบแบบเดิม */ }
  }
  let res
  if (spec.kind === 'aiteam') {
    const [{ loadAgentBoard }, { agentsSummary }] = await Promise.all([import('./aiAgentsLoad.js'), import('./aiAgents.js')])
    const board = await loadAgentBoard(customersPromise)
    res = { n: board.reduce((s, a) => s + a.open, 0), text: agentsSummary(board) }
  } else if (spec.kind === 'tdnobook') {
    const [drives, bks] = await Promise.all([listDocs('test_drives', f, 'date', 'desc', 500).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])])
    res = oq.tdNoBookAnswer(drives.filter(t => mine(t.staff, t)), bks, { today, range: spec.range, customers: ((await (customersPromise || visibleCustomersForCommands())) || []) })
  } else if (spec.kind === 'deposits') {
    res = oq.depositsAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, month: spec.month || '' })
  } else if (spec.kind === 'addonsales') {
    res = oq.addonSalesAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, period: spec.period, focus: spec.focus, missing: !!spec.missing })
  } else if (spec.kind === 'tdresultcmd') {
    const tr = await import('./tdResultCmd.js')
    const hits = tr.pickTdForResult((await listDocs('test_drives', f, 'date', 'desc', 500).catch(() => [])).filter(t => mine(t.staff, t)), spec.q, today)
    const lbl = t => `${t.customerName || 'ลูกค้า'}${t.model ? ` (${t.model})` : ''} · ${String(t.date || '').slice(0, 10).split('-').reverse().map((x, i) => i === 2 ? String(+x + 543) : x).join('/')}${t.time ? ' ' + t.time : ''}`
    // (v1.0.2055) ไม่ได้นัดไว้ (walk-in ขับเลย) แต่เป็นลูกค้าคนเดียวในระบบ → เปิดฟอร์มลงทดลองขับวันนี้ (กรอกให้แล้ว) แล้วต่อด้วยฟอร์มผล
    let walk = null
    if (!hits.length && spec.status === 'done') {
      const { matchCustomers } = await import('./customerPick.js')
      const cs = matchCustomers(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)), spec.q)
      if (cs.length === 1) walk = cs[0]
    }
    if (walk) {
      const nm = [walk.firstName, walk.lastName].filter(Boolean).join(' ')
      try { sessionStorage.setItem('lamom_td_prefill', JSON.stringify({ name: nm, phone: walk.phone || '', model: walk.interestedModel || '', staff: walk.assignedTo || '', customerId: walk.id, now: true, result: spec.result || '', note: spec.note || '' })) } catch { /* เปิดฟอร์มเปล่า */ }
      res = { n: 1, text: `🚙 ${nm} ยังไม่มีนัดทดลองขับ — กดปุ่มด้านล่าง ระบบกรอกชื่อ/รุ่น/เวลาตอนนี้ให้ กดลงทดลองขับแล้วผล ${tr.TD_RESULT_LABEL[spec.result || 'interested']} ถูกเลือกไว้ให้ต่อทันที`, go: { path: '/crm/testdrive?new=1', label: '🚙 ลงทดลองขับ + บันทึกผล' } }
    } else if (!hits.length) res = { n: 0, text: `🔍 ไม่พบทดลองขับที่ยังไม่บันทึกผลของ "${spec.q}" (7 วันล่าสุด)` }
    else if (hits.length > 1 && new Set(hits.map(t => String(t.customerName || '').trim())).size > 1) res = { n: hits.length, text: [`พบ ${hits.length} คัน — พิมพ์ชื่อให้เจาะจงขึ้น (หรือใส่เบอร์)`, ...hits.slice(0, 5).map(t => '• ' + lbl(t))].join('\n') }
    else {
      const t = hits[0]
      const qs = new URLSearchParams({ result: t.id, r: spec.result || '', s: spec.status || 'done', ...(spec.note ? { n: spec.note } : {}) })
      res = { n: 1, text: `📝 ${lbl(t)}\nผล: ${tr.TD_RESULT_LABEL[spec.result || spec.status]}${spec.note ? `\nหมายเหตุ: ${spec.note}` : ''}\nกด "✅ เปิดฟอร์มบันทึกผล" แล้วกดบันทึก — ระบบนัดโทรตามให้`, go: { path: '/crm/testdrive?' + qs.toString(), label: '✅ เปิดฟอร์มบันทึกผล' } }
    }
  } else if (spec.kind === 'discreqcmd') {
    const qs = new URLSearchParams({ new: '1', c: spec.customer, m: spec.modelText, d: String(spec.amount), ...(spec.reason ? { w: spec.reason } : {}) })
    res = { n: 1, text: `💰 ขอส่วนลด ฿${Number(spec.amount).toLocaleString('en-US')} · ${spec.customer} · ${spec.modelText}${spec.reason ? `\n📝 ${spec.reason}` : ''}\nกดปุ่มด้านล่าง — ระบบเปิดฟอร์มที่กรอกชื่อ/รุ่น/ราคาไว้ให้ ตรวจแล้วกด "ส่งขออนุมัติ"`, go: { path: '/crm/price-negotiation?' + qs.toString(), label: '💬 เปิดฟอร์มขอส่วนลด' } }
  } else if (spec.kind === 'quoteresultcmd') {
    const qr = await import('./quoteResultCmd.js')
    const hits = qr.pickQuoteForResult((await listDocs('quotations', f, 'createdDate', 'desc', 500).catch(() => [])).filter(q => mine(q.salesperson, q)), spec.q)
    const lbl = q => `${q.customerName || 'ลูกค้า'}${q.vehicleLabel ? ` · ${String(q.vehicleLabel).trim()}` : ''}`
    const ACT = { accept: '✓ ลูกค้ายอมรับ', reject: '✗ ลูกค้าไม่เอา', extend: '⏳ ต่ออายุ 30 วัน', sent: '📄 เปิดใบ', show: '📄 เปิดใบ', think: '🤔 ยังคิดอยู่ (เลื่อนนัด 3 วัน)' }
    if (!hits.length && (['think', 'reject'].includes(spec.act) || spec.booked)) return null // (v1.0.2881) ยังไม่มีใบเสนอ → การ์ดบันทึกผลคุยแทน
    if (!hits.length) res = { n: 0, text: `🔍 ไม่พบใบเสนอราคาที่ยังเปิดอยู่ของ "${spec.q}"` }
    else if (new Set(hits.map(q => String(q.customerName || '').trim())).size > 1) res = { n: hits.length, text: ['พบหลายราย — พิมพ์ชื่อให้เจาะจงขึ้น (หรือใส่เบอร์)', ...hits.slice(0, 5).map(q => '• ' + lbl(q))].join('\n') }
    else {
      const q = hits[0]
      if (spec.act === 'show') {
        const { quoteText } = await import('./quoteText.js')
        res = { n: 1, text: `💬 ข้อความใบเสนอราคา ${lbl(q)} (คัดลอกส่งลูกค้าได้)\n\n${quoteText(q, (Array.isArray(q.accessories) ? q.accessories : []).filter(a => a && typeof a === 'object'))}`, go: { path: '/crm/quotation?open=' + encodeURIComponent(q.id), label: ACT.show } }
      } else if (spec.act === 'think') {
        res = { n: 1, text: `🤔 ${lbl(q)}\nลูกค้ายังคิดอยู่ — กดปุ่มด้านล่าง ระบบเลื่อนนัดโทรถามผลไปอีก 3 วันให้`, go: { path: '/crm/quotation?' + new URLSearchParams({ open: q.id, act: 'think' }).toString(), label: ACT.think } }
      } else {
      const qs = new URLSearchParams({ open: q.id, ...(spec.act !== 'sent' ? { act: spec.act } : {}), ...(spec.reason ? { r: spec.reason } : {}), ...(spec.note ? { n: spec.note } : {}) })
      res = { n: 1, text: `📄 ${lbl(q)}\n${ACT[spec.act]}${spec.reason ? ` · เหตุผล: ${spec.reason}` : ''}\nกดปุ่มด้านล่าง — ระบบเปิดใบนั้นและเลือกให้แล้ว${spec.act === 'reject' ? ' (กดยืนยันอีกครั้ง)' : ''}`, go: { path: '/crm/quotation?' + qs.toString(), label: ACT[spec.act] } }
      }
    }
  } else if (spec.kind === 'tdnoquote') {
    const [drives, quotes, bks, customers] = await Promise.all([listDocs('test_drives', f, 'date', 'desc', 500).catch(() => []), listDocs('quotations', f, 'createdDate', 'desc', 1500).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), customersPromise || visibleCustomersForCommands()])
    res = oq.tdNoQuoteAnswer(drives.filter(t => mine(t.staff, t)), quotes, bks, { today, customers: customers || [] })
  } else if (spec.kind === 'staffbday') {
    // (v1.0.3114) วันเกิดพนักงานอยู่ใน staff_pii — อ่านได้เฉพาะ HR/การเงิน/ผู้จัดการ (rules)
    const { getState } = await import('../core/store.js')
    const role = getState('role') || getState('user')?.role || ''
    if (!['hr', 'finance', 'accounting', 'manager', 'owner', 'admin'].includes(role)) res = { n: 0, locked: true, text: '🔒 วันเกิดพนักงานดูได้เฉพาะ HR และผู้จัดการ' }
    else {
      const da = await import('./dutyAsk.js')
      const [staff, pii] = await Promise.all([listDocs('staff', [], 'firstName', 'asc', 500).catch(() => []), listDocs('staff_pii', f, 'updatedAt', 'desc', 500).catch(() => null)])
      res = pii === null ? { n: 0, locked: true, text: '🔒 อ่านวันเกิดพนักงานไม่ได้ (สิทธิ์ไม่พอ)' } : da.dutyAnswer({ m: 'bday', next: !!spec.next }, { staff: da.withPii(staff, pii) }, today)
      if (res) res.go = { path: '/hr/staff', label: '👥 เปิดหน้าพนักงาน' }
    }
  } else if (spec.kind === 'duty' || spec.kind === 'bankin') { // (v1.0.2941)
    const need = { shift: ['shift_schedules', 'staff', 'leave_requests'], post: ['content_calendar'], target: ['sales_budgets', 'sales_targets'], ytarget: ['sales_budgets'], bday: ['staff'], tenure: ['staff'], myoff: ['staff', 'leave_requests'], meet: ['tasks'], bankin: ['bank_transactions'] }[spec.m]
    const scoped = ['leave_requests', 'sales_budgets', 'tasks', 'bank_transactions'], lists = await Promise.all(need.map(c => listDocs(c, scoped.includes(c) ? f : [], c === 'content_calendar' ? 'publishDate' : c === 'sales_targets' ? 'month' : c === 'shift_schedules' || c === 'bank_transactions' ? 'date' : 'createdAt', 'desc', 2000).catch(() => null)))
    if (lists[0] === null) return { text: '🔒 ข้อมูลส่วนนี้เปิดดูได้เฉพาะผู้จัดการหรือการเงิน', next: [] }
    const dd = Object.fromEntries(need.map((c, i) => [c, lists[i] || []]))
    if (spec.m === 'target' && spec.me) { // (v1.0.3115) เป้าของตัวเอง: ชื่อในโปรไฟล์ + ชื่อเต็ม/ชื่อเล่นในหน้าพนักงาน
      const { getState } = await import('../core/store.js'); const u = getState('user') || {}
      const st = u.uid ? (await listDocs('staff', f, 'firstName', 'asc', 1000).catch(() => [])).find(x => x.uid === u.uid && !x.deleted) : null
      dd.myNames = [u.displayName, st && [st.firstName, st.lastName].filter(Boolean).join(' '), st?.nickname, st?.firstName].filter(Boolean)
    }
    if ((spec.m === 'tenure' && spec.me) || spec.m === 'myoff') { const { getState } = await import('../core/store.js'); const uid = getState('user')?.uid || ''; dd.staff = uid ? dd.staff.filter(x => x.uid === uid) : [] } // (v1.0.3110) ของตัวเองเท่านั้น
    res = (await import('./dutyAsk.js')).dutyAnswer(spec, dd, today)
    const go = { shift: ['/hr/shift', '🕘 เปิดตารางกะ'], post: ['/marketing/content', '🗓️ เปิดปฏิทินคอนเทนต์'], target: ['/finance/sales-budget', '🎯 เปิดเป้าทั้งปี'], ytarget: ['/finance/sales-budget', '🎯 เปิดเป้าทั้งปี'], bday: ['/hr/staff', '👥 เปิดหน้าพนักงาน'], tenure: ['/hr/staff', '👥 เปิดหน้าพนักงาน'], meet: ['/comms/meetings', '🗒️ เปิดบันทึกประชุม'] }[spec.m]
    if (res && go) res.go = { path: go[0], label: go[1] }
  } else if (spec.kind === 'greeting') {
    res = (await import('./festivalTemplates.js')).festivalAnswer(spec, await listDocs('company_profile', [], 'createdAt', 'asc', 10).catch(() => []), today)
  } else if (spec.kind === 'signday') { // (v1.0.2942)
    res = (await import('./signDay.js')).signDayAnswer(spec, (await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), today)
  } else if (spec.kind === 'finday') {
    const [{ finDayAnswer }, bks, apps] = await Promise.all([import('./finDay.js'), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('finance_applications', f, 'createdAt', 'desc', 1500).catch(() => [])])
    const [cs, docs] = await Promise.all([customersPromise || visibleCustomersForCommands(), listDocs('ai_documents', f, 'createdAt', 'desc', 300).catch(() => [])])
    const waits = (await import('./docWait.js')).waitFins(docs, (cs || []).filter(c => mine(c.assignedTo, c)))
    res = finDayAnswer(spec, { bookings: bks.filter(b => mine(b.salesName, b)), apps: apps.filter(a => mine(a.salesperson, a)), waits }, today)
  } else if (['licexp', 'insured', 'redplates', 'nocost'].includes(spec.kind)) { // (v1.0.2972)
    const m = await import('./shopLook.js')
    if (spec.kind === 'licexp') res = m.licExpAnswer((await (customersPromise || visibleCustomersForCommands()) || []).filter(c => mine(c.assignedTo, c)), { today })
    else if (spec.kind === 'insured') res = m.insuredAnswer(await import('./insuranceLoad.js').then(m => m.listInsurance()).catch(() => []), [], { today })
    else if (spec.kind === 'nocost' && !(await import('./managerRole.js')).isManagerRole()) res = { n: 0, text: '🔒 เรื่องต้นทุนรถดูได้เฉพาะเจ้าของหรือผู้จัดการครับ' }
    else res = m[spec.kind === 'nocost' ? 'noCostAnswer' : 'redPlatesAnswer'](await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), { today })
  } else if (['cardamage', 'monthvs', 'depsum', 'cartax'].includes(spec.kind)) { // (v1.0.2984)
    if (spec.kind === 'cartax') { const { carTaxAnswer } = await import('./monthVs.js'); res = carTaxAnswer((await listAllDocs('followups', f, 'dueDate', 'desc').catch(() => [])).filter(x => mine(x.salesperson, x)), { today }) }
    else { const [m, bks] = await Promise.all([import('./monthVs.js'), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])]), own = bks.filter(b => mine(b.salesName, b))
    if (spec.kind === 'cardamage') res = m.carDamageAnswer(await listDocs('pdi', f, 'startDate', 'desc', 300).catch(() => []), own)
    else if (spec.kind === 'monthvs') res = m.monthVsAnswer(own, ((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)), { today })
    else res = m.depSumAnswer(own, { ...spec, today }) }
  } else if (spec.kind === 'condfin') { // (v1.0.2983)
    const [m, apps, docs, notes, cs] = await Promise.all([import('./finCond.js'), listDocs('finance_applications', f, 'createdAt', 'desc', 1500).catch(() => []), listDocs('ai_documents', f, 'createdAt', 'desc', 500).catch(() => []), ['who', 'has'].includes(spec.m) ? listDocs('customer_notes', f, 'time', 'desc', 1500).catch(() => []) : [], customersPromise || visibleCustomersForCommands()])
    res = m.condFinAnswer(spec, { apps: apps.filter(a => mine(a.salesperson, a)), docs, notes, customers: (cs || []).filter(c => mine(c.assignedTo, c)) })
  } else if (spec.kind === 'shortloan') { // (v1.0.2981)
    const [m, apps, bks] = await Promise.all([import('./bossAsk.js'), listDocs('finance_applications', f, 'createdAt', 'desc', 1500).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])])
    res = m.shortLoanAnswer(apps.filter(a => mine(a.salesperson, a)), bks, { today })
  } else if (['discsum', 'collectsum', 'modelsales', 'sellervs'].includes(spec.kind)) { // (v1.0.2974)
    const m = await import('./bossAsk.js'), bks = await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), own = bks.filter(b => mine(b.salesName, b))
    if (spec.kind === 'sellervs') res = (await import('./managerRole.js')).isManagerRole() ? m.sellerVsAnswer(bks, (await (customersPromise || visibleCustomersForCommands())) || [], { ...spec, today }) : { n: 0, text: '🔒 เทียบเซลส์ดูได้เฉพาะเจ้าของหรือผู้จัดการครับ' }
    else res = m[{ discsum: 'discSumAnswer', collectsum: 'collectSumAnswer', modelsales: 'modelSalesAnswer' }[spec.kind]](own, { ...spec, today })
  } else if (spec.kind === 'visitnobook') { // (v1.0.2973)
    const [w, a, t, bks, cs] = await Promise.all([listLive('walk_ins', [], 'visitTime', 'desc', 500).catch(() => []), listDocs('appointments', f, 'date', 'desc', 500).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 500).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), customersPromise || visibleCustomersForCommands()])
    res = (await import('./shopLook.js')).visitNoBookAnswer({ walkIns: w.filter(x => mine(x.staff, x)), appointments: a.filter(x => mine(x.salesperson, x)), drives: t.filter(x => mine(x.staff, x)), bookings: bks, customers: cs || [] }, { today })
  } else if (spec.kind === 'giftprep') {
    res = (await import('./giftPrep.js')).giftPrepAnswer(spec, (await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), today)
  } else if (spec.kind === 'insoffer') {
    res = (await import('./insOffer.js')).insOfferAnswer(spec, await listDocs('insurance_proposals', [], 'createdAt', 'desc', 1000).catch(() => []), today)
  } else if (spec.kind === 'carqueue') {
    const [{ carQueueAnswer }, cs, vehicles, bookings, orders] = await Promise.all([import('./carQueue.js'), customersPromise || visibleCustomersForCommands(), listDocs('vehicles', f, 'arrivedAt', 'desc', 3000).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('vehicle_orders', f, 'createdAt', 'desc', 500).catch(() => [])])
    res = carQueueAnswer(spec, { customers: (cs || []).filter(c => c && mine(c.assignedTo, c)), bookings, vehicles, orders }, { today, mine: b => mine(b.salesName, b) })
  } else if (spec.kind === 'reviewask') {
    const [{ reviewAskAnswer }, cs, bks, complaints, company_profile] = await Promise.all([import('./reviewAsk.js'), customersPromise || visibleCustomersForCommands(), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('complaints', f, 'createdAt', 'desc', 500).catch(() => []), listDocs('company_profile', [], 'createdAt', 'asc', 10).catch(() => [])])
    res = reviewAskAnswer(spec, { customers: (cs || []).filter(c => c && mine(c.assignedTo, c)), bookings: bks.filter(b => mine(b.salesName, b)), complaints, company_profile })
  } else if (spec.kind === 'custwork') {
    const get = (col, by) => listDocs(col, f, by, 'desc', 1000).catch(() => [])
    const [{ custWorkAnswer }, cs, bks, insurance_claims, complaints, service_appointments, job_cards, pdi, vehicle_warranties, service_rights] = await Promise.all([import('./custWork.js'), customersPromise || visibleCustomersForCommands(), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []),
      listDocs('insurance_claims', [], 'reported', 'desc', 1000).catch(() => []), get('complaints', 'createdAt'), get('service_appointments', 'date'), get('job_cards', 'createdAt'), get('pdi', 'createdAt'), get('vehicle_warranties', 'endDate'), listDocs('service_rights', [], 'createdAt', 'desc', 2000).catch(() => [])])
    res = custWorkAnswer(spec, { customers: (cs || []).filter(c => c && mine(c.assignedTo, c)), bookings: bks.filter(b => mine(b.salesName, b)), insurance_claims, complaints, service_appointments, job_cards, pdi, vehicle_warranties, service_rights }, today)
  } else if (spec.kind === 'demofleet') { // (v1.0.3117)
    res = (await import('./stockCountAsk.js')).demoFleetAnswer(await listDocs('demo_fleet', [], 'model', 'asc', 100).catch(() => []), { today })
  } else if (spec.kind === 'democar') {
    res = (await import('./stockCountAsk.js')).demoCarAnswer(await listAllDocs('vehicles', f, 'createdAt', 'desc').catch(() => []))
  } else if (spec.kind === 'stockcount') {
    res = (await import('./stockCountAsk.js')).stockCountAnswer(await listDocs('stock_audits', f, 'createdAt', 'desc', 24).catch(() => []), today)
  } else if (spec.kind === 'topcolor') {
    res = oq.topColorAnswer(await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), { today, period: spec.period })
  } else if (spec.kind === 'topmodel') {
    res = oq.topModelAnswer(await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), { today, period: spec.period })
  } else if (spec.kind === 'wake') {
    res = oq.wakeAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)), { today })
  } else if (spec.kind === 'nofu') {
    const [customers, fus] = await Promise.all([customersPromise || visibleCustomersForCommands(), listDocs('followups', f, 'dueDate', 'desc', 5000).catch(() => [])])
    res = oq.noFollowupAnswer((customers || []).filter(c => mine(c.assignedTo, c)), fus, { today, hot: !!spec.hot })
  } else if (spec.kind === 'discapproved') {
    const [negs, quotes] = await Promise.all([listDocs('price_negotiations', f, 'date', 'desc', 2000).catch(() => []), listDocs('quotations', f, 'createdDate', 'desc', 1500).catch(() => [])])
    res = oq.discApprovedAnswer(negs.filter(n => mine(n.sales, n)), quotes, { today })
  } else if (spec.kind === 'tdpending') {
    res = oq.tdPendingAnswer((await listDocs('test_drives', f, 'date', 'desc', 500).catch(() => [])).filter(t => mine(t.staff, t)), { today })
  } else if (spec.kind === 'tdmodel') {
    res = oq.tdModelAnswer((await listDocs('test_drives', f, 'date', 'desc', 1000).catch(() => [])).filter(t => mine(t.staff, t)), { today })
  } else if (spec.kind === 'tdconv') {
    const [drives, bks, customers] = await Promise.all([listDocs('test_drives', f, 'date', 'desc', 1000).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), customersPromise || visibleCustomersForCommands()])
    res = oq.tdConvAnswer(drives.filter(t => mine(t.staff, t)), bks, customers || [], { today })
  } else if (spec.kind === 'testdrive') res = oq.testDriveAnswer((await listDocs('test_drives', f, 'date', 'desc', 2000).catch(() => [])).filter(t => mine(t.staff, t)), { today, day: spec.day, wd: spec.wd, next: spec.next, model: spec.model, dom: spec.dom, mon: spec.mon })
  else if (spec.kind === 'showroom') res = oq.showroomAnswer((await listDocs('appointments', f, 'date', 'desc', 300).catch(() => [])).filter(a => mine(a.salesperson, a)), { today, day: spec.day, wd: spec.wd, next: spec.next, dom: spec.dom, mon: spec.mon })
  else if (spec.kind === 'complaint') res = oq.complaintAnswer(await listDocs('complaints', f, 'createdAt', 'desc', 2000).catch(() => []), { today })
  else if (spec.kind === 'metachat') res = oq.metaChatAnswer()
  else if (spec.kind === 'noservice') {
    const [bks, jobs] = await Promise.all([listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('job_cards', f, 'createdAt', 'desc', 3000).catch(() => [])])
    res = oq.noServiceAnswer(bks.filter(b => mine(b.salesName, b)), jobs, { today })
  }
  else if (spec.kind === 'line') {
    const [threads, customers] = await Promise.all([listDocs('social_threads', [], 'lastAt', 'desc', 300).catch(() => []), customersPromise || visibleCustomersForCommands()])
    const mineIds = new Set((customers || []).filter(c => mine(c.assignedTo, c)).map(c => c.lineUserId).filter(Boolean))
    const whole = !!(vis.unrestricted || vis.companyOnly)
    res = oq.lineWaitingAnswer(threads.filter(t => whole || mineIds.has(t.userId)), customers || [])
  } else if (spec.kind === 'back') {
    const customers = await (customersPromise || visibleCustomersForCommands())
    res = oq.backAnswer((customers || []).filter(c => mine(c.assignedTo, c)), { today, days: spec.days })
  } else if (spec.kind === 'handover') {
    res = oq.handoverAnswer(await (customersPromise || visibleCustomersForCommands()), { from: spec.from, to: spec.to })
  } else if (spec.kind === 'apptunconf') { // (v1.0.3134)
    const [appts, drives] = await Promise.all([listDocs('appointments', f, 'date', 'desc', 500).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 500).catch(() => [])])
    res = oq.apptUnconfAnswer(appts.filter(a => mine(a.salesperson, a)), drives.filter(t => mine(t.staff, t)), { today, top: !!spec.top })
  } else if (spec.kind === 'adleads') {
    const customers = await (customersPromise || visibleCustomersForCommands())
    res = oq.adLeadsAnswer((customers || []).filter(c => mine(c.assignedTo, c)), { today, period: spec.period })
  } else if (spec.kind === 'qrleads') {
    const customers = await (customersPromise || visibleCustomersForCommands())
    res = oq.qrLeadsAnswer((customers || []).filter(c => mine(c.assignedTo, c)), { today, period: spec.period })
  } else if (spec.kind === 'newcust') {
    const [{ QUICK_SOURCES }, customers] = await Promise.all([import('./quickLead.js'), customersPromise || visibleCustomersForCommands()])
    res = oq.newCustomerAnswer((customers || []).filter(c => mine(c.assignedTo, c)), { today, period: spec.period, source: spec.source, nofollow: !!spec.nofollow, compare: !!spec.compare, sourceLabel: { event: '🎪 ออกบูธ/อีเวนต์', ...Object.fromEntries(QUICK_SOURCES) } })
  } else if (spec.kind === 'lost') {
    const customers = await (customersPromise || visibleCustomersForCommands())
    res = oq.lostAnswer((customers || []).filter(c => mine(c.assignedTo, c)), { today, prev: spec.prev, comp: spec.comp })
  } else if (spec.kind === 'claim') {
    res = oq.claimAnswer(await listDocs('insurance_claims', [], 'reported', 'desc', 2000).catch(() => []), { today })
  } else if (spec.kind === 'parts') {
    res = oq.partsLowAnswer(await listDocs('parts', f, 'name', 'asc', 1000).catch(() => []))
  } else if (spec.kind === 'svcfc') {
    const [{ serviceForecastAnswer }, rems, jobs] = await Promise.all([import('./serviceForecast.js'), listDocs('service_reminders', [], 'dueDate', 'desc', 3000).catch(() => []), listDocs('job_cards', f, 'createdAt', 'desc', 1000).catch(() => [])])
    res = serviceForecastAnswer(rems, jobs, { today })
  } else if (spec.kind === 'servicerev') {
    res = oq.serviceRevAnswer(await listDocs('job_cards', f, 'createdAt', 'desc', 1000).catch(() => []), { today, prev: spec.prev })
  } else if (spec.kind === 'yesterday') {
    const [customers, bks, walkins, drives] = await Promise.all([customersPromise || visibleCustomersForCommands(), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listLive('walk_ins', [], 'visitTime', 'desc', 2000).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 2000).catch(() => [])])
    res = oq.yesterdayAnswer({ customers: (customers || []).filter(c => mine(c.assignedTo, c)), bookings: bks.filter(b => mine(b.salesName, b)), walkins: walkins.filter(w => mine(w.staff, w)), drives: drives.filter(t => mine(t.staff, t)) }, { today })
  } else if (spec.kind === 'daysum') {
    const [customers, bks, walkins, drives] = await Promise.all([customersPromise || visibleCustomersForCommands(), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listLive('walk_ins', [], 'visitTime', 'desc', 2000).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 2000).catch(() => [])])
    res = oq.daySummaryAnswer({ customers: (customers || []).filter(c => mine(c.assignedTo, c)), bookings: bks.filter(b => mine(b.salesName, b)), walkins: walkins.filter(w => mine(w.staff, w)), drives: drives.filter(t => mine(t.staff, t)) }, { today, day: spec.day })
  } else if (spec.kind === 'weeksum') {
    const [customers, bks, walkins, drives] = await Promise.all([customersPromise || visibleCustomersForCommands(), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listLive('walk_ins', [], 'visitTime', 'desc', 1000).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 1000).catch(() => [])])
    res = oq.weekSummaryAnswer({ customers: (customers || []).filter(c => mine(c.assignedTo, c)), bookings: bks.filter(b => mine(b.salesName, b)), walkins: walkins.filter(w => mine(w.staff, w)), drives: drives.filter(t => mine(t.staff, t)) }, { today, prev: spec.prev })
  } else if (spec.kind === 'upgrade') {
    res = oq.upgradeAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today })
  } else if (spec.kind === 'referask') {
    const [bks, comps] = await Promise.all([listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('complaints', f, 'createdAt', 'desc', 2000).catch(() => [])])
    const complainedNames = new Set(comps.map(c => String(c.customerName || c.customer || c.name || '').replace(/\s+/g, '')).filter(Boolean))
    res = oq.referAskAnswer(bks.filter(b => mine(b.salesName, b)), { today, complainedNames })
  } else if (spec.kind === 'ccspeed' || spec.kind === 'ccdur' || spec.kind === 'ccdept' || spec.kind === 'ccrisk' || spec.kind === 'cchuddle' || spec.kind === 'ccday' || spec.kind === 'ccurgent' || spec.kind === 'ccmine') {
    // (v1.0.1732) ศูนย์บัญชาการ: เวลารับเรื่อง/ระยะเวลาแต่ละช่วง คิดจากทั้งร้าน · งานค้างรายฝ่ายแสดงเฉพาะใบที่คนถามดูแล
    const cc = await import('./commandCenter.js')
    const bks = await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])
    if (spec.kind === 'ccspeed') res = { text: cc.ackSpeedText(bks) || '✋ 30 วันล่าสุดยังไม่มีการแจ้งฝ่ายจากศูนย์บัญชาการ — กด 📣 แจ้งฝ่าย ที่ใบจอง แล้วให้ฝ่ายกด ✋ รับเรื่อง ระบบจะจับเวลาให้เอง' }
    else if (spec.kind === 'ccurgent') res = { text: cc.ccUrgentText(cc.commandRows(bks, { today, isMine: b => mine(b.salesName, b) })) || '✅ ตอนนี้ไม่มีงานด่วนค้าง — ตั้งด่วนได้ที่ปุ่ม 🔥 ในใบจอง' }
    else if (spec.kind === 'ccmine') {
      const { getState } = await import('../core/store.js')
      const u = getState('user') || {}
      res = { text: cc.mySentText(bks, { uid: u.uid || u.id || '', names: [u.displayName, String(u.displayName || '').split(/\s+/)[0]] }) || '📣 7 วันนี้คุณยังไม่ได้แจ้งฝ่ายเรื่องไหน — กด 📣 แจ้งฝ่าย ที่ใบจองเพื่อส่งงานต่อ' }
    }
    else if (spec.kind === 'ccday') res = { text: cc.ccDayText(bks, today) || '🛰️ วันนี้ยังไม่มีการแจ้งฝ่าย/รับเรื่องเลย — กด 📣 แจ้งฝ่าย ที่ใบจองเพื่อเริ่ม' }
    else if (spec.kind === 'cchuddle') { const t = cc.morningHuddleText(bks.filter(b => mine(b.salesName, b)), today); res = { text: t, copy: t } }
    else if (spec.kind === 'ccrisk') res = { text: cc.deliveryRiskText(cc.deliveryRisks(cc.commandRows(bks, { today, isMine: b => mine(b.salesName, b) }), today)) || '✅ รถที่นัดส่งมอบใน 3 วันนี้ ขั้นก่อนส่งมอบครบทุกคัน (หรือยังไม่มีนัด)' }
    else if (spec.kind === 'ccdur') res = { text: cc.stageDurationText(bks, today) || '⏱️ ยังไม่มีรถที่ส่งมอบใน 90 วันล่าสุดที่มีวันที่ครบพอจะคำนวณ' }
    else {
      // (v1.0.1749) "งานฝ่ายฉัน" — ฝ่ายตามตำแหน่ง/ชื่อผู้รับผิดชอบ (คิวฝ่ายดูทั้งร้าน) · ไม่ได้ดูแลฝ่ายไหน = งานขายของตัวเอง
      if (spec.mine) {
        const { getState } = await import('../core/store.js')
        const u = getState('user') || {}
        const depts = cc.deptsFor(getState('role') || u.role, [u.displayName, String(u.displayName || '').split(/\s+/)[0]])
        if (depts.length) {
          const all = cc.commandRows(bks, { today })
          res = { text: depts.map(d => { const p = all.filter(r => r.dept === d); return p.length ? cc.deptBriefText(p, d, { today, max: 15 }) : `✅ ฝ่าย${cc.DEPTS[d].label}ไม่มีงานค้าง` }).join('\n\n') }
        }
      }
      const rows = cc.commandRows(bks, { today, isMine: b => mine(b.salesName, b) })
      const pick = spec.mine ? rows.filter(r => r.dept === 'sales') : spec.dept ? rows.filter(r => r.dept === spec.dept) : rows
      if (res) { /* คิวฝ่ายที่ดูแล ตอบไปแล้ว */ } else if (spec.mine) res = { text: pick.length ? cc.deptBriefText(pick, 'sales', { today, max: 15 }) : '✅ ไม่มีงานค้างที่ฝ่ายขายของคุณ (ถ้าดูแลฝ่ายอื่น ให้เจ้าของใส่ชื่อคุณที่ ⚙️ ตั้งค่าฝ่าย ในศูนย์บัญชาการ)' }
      else if (!spec.dept && rows.length) {
        const c = cc.deptCounts(rows)
        const sum = Object.entries(c).filter(([, v]) => v.n).map(([k, v]) => `${cc.DEPTS[k].icon} ${cc.DEPTS[k].label} ${v.n}${v.late ? ` (⚠️${v.late})` : ''}`).join(' · ')
        res = { text: `🛰️ งานค้างรายฝ่าย ${rows.length} ใบ: ${sum}\n\n` + cc.deptBriefText(pick, '', { today, max: 10 }).split('\n').slice(1).join('\n') }
      } else res = { text: pick.length ? cc.deptBriefText(pick, spec.dept, { today, max: 15 }) : `✅ ไม่มีงานค้างที่ฝ่าย${cc.DEPTS[spec.dept]?.label || ''}` }
    }
  } else if (spec.kind === 'journeyslow') {
    // (v1.0.1584) ค่าปกติคิดจากใบจองทั้งร้าน แต่แสดงเฉพาะใบที่คนถามดูแล
    const { journeyStuckText } = await import('./bookingJourney.js')
    res = journeyStuckText(await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), today, { keep: b => mine(b.salesName, b) })
  } else if (spec.kind === 'allocage') {
    const { allocatedAgingText } = await import('./deliveryPrep.js')
    res = allocatedAgingText((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today })
  } else if (spec.kind === 'prep') {
    const { deliveryPrepText, prepForQuestion } = await import('./deliveryPrep.js')
    const bks = (await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b))
    res = spec.after ? (spec.focus && prepForQuestion(bks, q, { today, customers: ((await (customersPromise || visibleCustomersForCommands())) || []), focus: spec.focus })) || (await import('./deliveryPrep.js')).afterDeliveryText(bks, { today, focus: spec.focus || '' }) : spec.bySeller ? (await import('./deliveryPrep.js')).deliveryPrepBySellerText(bks, { today }) : (await (async () => { const { prepNoBookingText } = await import('./deliveryPrep.js'); const all = ((await (customersPromise || visibleCustomersForCommands())) || []); return !spec.done && prepForQuestion(bks, q, { today, customers: all, focus: spec.focus || '' }) || prepNoBookingText(all.filter(c => c && !c.bookingId && !['booked', 'delivered'].includes(c.stage)), q, { sellers: bks.map(b => b.salesName) }) || (await import('./deliveryPrep.js')).prepNamedMiss(q) })()) || deliveryPrepText(bks, { today, focus: spec.focus || '', done: !!spec.done, day: spec.day || '' })
  } else if (spec.kind === 'owed') {
    const fus = await listDocs('followups', [...f, ['purpose', '==', 'ส่งของค้าง']], 'dueDate', 'asc', 500).catch(() => [])
    res = oq.owedAnswer(fus.filter(x => mine(x.salesperson, x)), { today })
  } else if (spec.kind === 'aftersales') {
    const { followupWindowFilters } = await import('./customerFollowups.js')
    const fus = await listDocs('followups', [...f, ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => [])
    res = oq.afterSalesAnswer(fus.filter(x => mine(x.salesperson, x)), { today })
  } else if (spec.kind === 'payroll') {
    const { getState } = await import('../core/store.js')
    const role = getState('role') || getState('user')?.role || 'staff'
    if (!['owner', 'admin', 'manager', 'finance'].includes(role)) res = { n: 0, locked: true, text: '🔒 สรุปเงินเดือนดูได้เฉพาะเจ้าของ/ผู้จัดการ/การเงิน' }
    else {
      const [y, m] = today.slice(0, 7).split('-').map(Number)
      const month = spec.prev ? `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}` : today.slice(0, 7)
      res = oq.payrollAnswer(await listDocs('payroll_records', [['month', '==', month]], 'createdAt', 'asc', 500).catch(() => []), { month, label: spec.prev ? 'เดือนก่อน' : 'เดือนนี้', focus: spec.focus || '' })
    }
  } else if (spec.kind === 'datacheck') {
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🔒 การตรวจข้อมูลใบจองทั้งร้านดูได้เฉพาะเจ้าของ/ผู้จัดการ' }
    else {
      const [bks, staffRows, userRows, { knownPeopleNames }] = await Promise.all([listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []),
        listDocs('staff', f, 'firstName', 'asc', 1000).catch(() => []), listDocs('users', [], 'createdAt', 'desc', 1000).catch(() => []), import('./bookingDataCheck.js')])
      res = oq.dataCheckAnswer(bks, { today, knownNames: staffRows.length || userRows.length ? knownPeopleNames(staffRows, userRows) : null })
    }
  } else if (spec.kind === 'mylink') {
    const [{ getState }, { sellerCardUrl }] = await Promise.all([import('../core/store.js'), import('./publicLinks.js')])
    const u = getState('user') || {}
    res = oq.myLinkAnswer({ uid: u.uid, name: u.displayName, url: u.uid ? sellerCardUrl(u.uid, u.displayName) : '' })
  } else if (spec.kind === 'schedposts') {
    const [broadcasts, posts] = await Promise.all([listDocs('broadcasts', [], 'sentAt', 'desc', 200).catch(() => []),
      import('./socialApi.js').then(m => m.metaPostScheduled()).then(d => d?.pending || []).catch(() => null)])
    res = oq.schedPostsAnswer({ posts, broadcasts })
  } else if (spec.kind === 'notesearch') {
    const customers = ((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c))
    const [notes, logs, followups] = await Promise.all([listDocs('customer_notes', [], 'time', 'desc', 3000).catch(() => []), listDocs('comm_logs', f, 'createdAt', 'desc', 2000).catch(() => []), listDocs('followups', f, 'dueDate', 'desc', 2000).catch(() => [])])
    res = oq.noteSearchAnswer({ customers, notes, logs, followups, term: spec.term })
  } else if (spec.kind === 'boothshift') {
    res = oq.boothShiftAnswer(await listDocs('marketing_events', [], 'startDate', 'desc', 300).catch(() => []), { today, day: spec.day, wd: spec.wd, next: spec.next })
  } else if (spec.kind === 'eventbest') {
    const [{ eventMetrics }, events, customers, bks, drives] = await Promise.all([import('./marketingEvents.js'), listDocs('marketing_events', [], 'startDate', 'desc', 300).catch(() => []), listDocs('customers', f, 'createdAt', 'desc', 3000).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('test_drives', f, 'date', 'desc', 1000).catch(() => [])])
    res = oq.eventBestAnswer(events, e => eventMetrics(e, { customers, bookings: bks, testDrives: drives }), { today })
  } else if (spec.kind === 'campaignbest') {
    res = oq.campaignBestAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today })
  } else if (spec.kind === 'csat') {
    res = oq.csatAnswer(await listDocs('csat', [], 'createdAt', 'desc', 500).catch(() => []), { today, prev: spec.prev, low: spec.low })
  } else if (spec.kind === 'giftspend') { // (v1.0.3275)
    res = (await import('./giftSpend.js')).giftSpendAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, prev: spec.prev, by: spec.by })
  } else if (spec.kind === 'downavg') {
    res = oq.downAvgAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, rank: spec.rank })
  } else if (spec.kind === 'vat') {
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🔒 ตัวเลขภาษีของโชว์รูมดูได้เฉพาะผู้จัดการและเจ้าของ' }
    else {
      const { getSalesData } = await import('../core/db.js')
      const [sales, pos] = await Promise.all([getSalesData().catch(() => []), import('./billLoad.js').then(m => m.loadPurchases()).catch(() => [])])
      const more = await import('./vatLoad.js').then(m => m.loadVatMore(sales)).catch(() => null)
      res = oq.vatAnswer({ sales, pos, today, prev: spec.prev, more: more?.rows })
    }
  } else if (spec.kind === 'expense' || spec.kind === 'profit') {
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🔒 ตัวเลขกำไร/ค่าใช้จ่ายของโชว์รูมดูได้เฉพาะผู้จัดการและเจ้าของ — ถามค่าคอมของตัวเองได้ เช่น "ค่าคอมเดือนนี้เท่าไหร่"' }
    else {
      const withPay = spec.kind === 'profit' || (!spec.cat && !spec.byWho) // (v1.0.3060) รวมเงินเดือนที่กดจ่ายแล้ว (ไม่มีสิทธิ์อ่าน = ข้าม)
      const [{ opexEntries, payrollOpexEntries, otherIncome }, { saleCost }, { getSalesData }, claims, petty, pay, partners, bills, approvals, manual, consign, used, policies, { commIncome }] = await Promise.all([import('./opex.js'), import('./saleCost.js'), import('../core/db.js'),
        listDocs('expense_claims', f, 'date', 'desc', 2000).catch(() => []), listDocs('petty_cash', f, 'time', 'desc', 2000).catch(() => []),
        withPay ? listDocs('payroll_records', [['month', '>=', (([y, m]) => m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`)(String(today).slice(0, 7).split('-').map(Number))]], 'month', 'desc', 1000).catch(() => []) : [], import('./partnerPays.js').then(m => m.loadPartnerPays(f)).catch(() => []), listLive('energy_readings', f, 'createdAt', 'desc', 500).catch(() => []), listLive('expense_approvals', f, 'submitDate', 'desc', 1000).catch(() => []), listLive('cash_flow', f, 'date', 'desc', 1000).catch(() => []), listLive('consignments', f, 'start', 'desc', 500).catch(() => []), listLive('used_cars', [], 'date', 'desc', 2000).catch(() => []), spec.kind === 'profit' ? import('./insuranceLoad.js').then(m => m.listInsurance({ withOld: true })).catch(() => []) : [], import('./partnerIncome.js')])
      const sales = spec.kind === 'profit' ? await getSalesData().catch(() => []) : []
      const extraJobs = spec.kind === 'profit' ? await Promise.all(['job_cards', 'accessory_sales', 'refund_requests'].map(c => listLive(c, f, c === 'refund_requests' ? 'date' : 'createdAt', 'desc', 3000).catch(() => []))) : [] // (v1.0.3377) งานซ่อมและของแต่งเข้ากำไรด้วย
      const [ab, assets] = await Promise.all([import('./bookValue.js'), withPay ? listLive('assets', f, 'purchaseDate', 'desc', 1000).catch(() => []) : []]) // (v1.0.3396) ค่าเสื่อม
      res = oq.moneyMonthAnswer({ sales, other: [...otherIncome(manual, consign, used, commIncome(sales, policies), ...extraJobs), ...ab.assetGains(assets)], opex: [...ab.assetCosts(assets), ...opexEntries(claims, petty, partners, bills, approvals, manual), ...payrollOpexEntries(pay)], today, prev: spec.prev, kind: spec.kind, saleCost, perUnit: !!spec.perUnit, low: !!spec.low, byModel: !!spec.byModel, cat: spec.cat || '', byWho: !!spec.byWho })
    }
  } else if (spec.kind === 'calls') {
    const whole = !!(vis.unrestricted || vis.companyOnly)
    const { getState } = await import('../core/store.js')
    const u = getState('user') || {}
    const ids = new Set([u.displayName, u.email, u.uid].filter(Boolean).map(x => String(x).trim()))
    const logs = await listDocs('comm_logs', f, 'createdAt', 'desc', 2000).catch(() => [])
    const team = spec.team && (whole || vis.hasSubordinates)
    let staff = []; if (team) { try { const { getSalesStaff } = await import('../data/masterData.js'); staff = (getSalesStaff() || []).filter(n => whole || mine(n)) } catch { staff = [] } }
    res = oq.callsAnswer(logs.filter(l => team ? (whole || ids.has(String(l.createdBy || '').trim()) || mine(l.createdBy, l)) : ids.has(String(l.createdBy || '').trim())), { today, day: spec.day, team, staff })
  } else if (spec.kind === 'mktspend') {
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🔒 ค่าการตลาดของโชว์รูมดูได้เฉพาะผู้จัดการและเจ้าของ' }
    else {
      const [sa, accounts, events, customers] = await Promise.all([import('./socialAccounts.js'), listDocs('social_channels', [], 'createdAt', 'desc', 500).catch(() => []),
        listDocs('marketing_events', [], 'startDate', 'desc', 300).catch(() => []), listDocs('customers', f, 'createdAt', 'desc', 3000).catch(() => [])])
      res = oq.mktSpendAnswer({ accounts, events, customers, today, prev: spec.prev, spendSummary: sa.spendSummary, accountResults: sa.accountResults })
    }
  } else if (spec.kind === 'dup') {
    res = oq.dupAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)))
  } else if (spec.kind === 'debt') {
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🔒 ข้อมูลลูกหนี้ดูได้เฉพาะผู้บริหาร/บัญชี' }
    else {
      const [debts, invoices, runs, bills, plans, leases, rents, sales] = await Promise.all([import('./debtLoad.js').then(m => m.loadDebts()).catch(() => []), listDocs('invoices', f, 'date', 'desc', 1000).catch(() => []), listLive('billing_runs', f, 'createdAt', 'desc', 500).catch(() => []), listDocs('cashier_pending_bills', f, 'createdAt', 'desc', 500).catch(() => []), listLive('installment_plans', f, 'nextDate', 'asc', 500).catch(() => []), listLive('leasing_contracts', [], 'startDate', 'desc', 2000).catch(() => []), listLive('lease_rents', [], 'month', 'desc', 3000).catch(() => []), listLive('accessory_sales', f, 'createdAt', 'desc', 500).catch(() => [])])
      res = oq.debtAnswer(debts, today, { invoices, runs, bills, plans, leases, rents, sales, inv: spec.inv })
    }
  } else if (spec.kind === 'cashday') {
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🔒 ยอดรับเงินดูได้เฉพาะผู้บริหาร/บัญชี' }
    else {
      const [payments, txns, deposits] = await Promise.all([listDocs('cashier_payments', f, 'time', 'desc', 1000).catch(() => []), listDocs('payment_transactions', f, 'date', 'desc', 500).catch(() => []), listDocs('deposits', f, 'date', 'desc', 500).catch(() => [])])
      res = oq.cashDayAnswer({ payments, txns, deposits }, { day: spec.prev ? oq.addDaysIso(today, -1) : today, label: spec.prev ? 'เมื่อวาน' : 'วันนี้' })
      // (v1.0.3320) สลิปที่โยนให้ AI อ่านวันนั้น บอกแยกไว้ ไม่บวกรวม (อาจเป็นก้อนเดียวกัน)
      const { ymdBangkok } = await import('./format.js'), slips = (await listDocs('ai_documents', [...f, ['category', '==', 'payment_slip']], 'createdAt', 'desc', 200).catch(() => [])).filter(d => !d.deleted && ymdBangkok(d.createdAt) === (spec.prev ? oq.addDaysIso(today, -1) : today)).length
      if (slips) res.text += `\n🧾 มีสลิปที่ให้ AI อ่านไว้ ${slips} ใบ ถ้ายังไม่ได้ลงจุดรับเงิน ยอดนี้ยังไม่รวม`
    }
  } else if (spec.kind === 'chattopics') {
    const { chatTopicsAnswer } = await import('./chatTopics.js'), { ymdBangkok } = await import('./format.js')
    res = chatTopicsAnswer(await listDocs('social_messages', [], 'at', 'desc', 3000).catch(() => []), { today, dayOf: ymdBangkok })
  } else if (spec.kind === 'customopen') {
    res = oq.customOpenAnswer(await listDocs('custom_orders', [], 'createdAt', 'desc', 500).catch(() => []), today)
  } else if (spec.kind === 'nomodel') {
    res = oq.noModelAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)))
  } else if (spec.kind === 'custappt') {
    const [appts, drives, fus, customers] = await Promise.all([listDocs('appointments', f, 'date', 'desc', 300).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 2000).catch(() => []),
      listDocs('followups', [...f, ['status', '==', 'pending']], 'dueDate', 'asc', 3000).catch(() => []), customersPromise || visibleCustomersForCommands()])
    res = oq.custApptAnswer(spec.who, { customers: (customers || []).filter(c => c && mine(c.assignedTo, c)), followups: fus, appointments: appts, test_drives: drives }, today)
    if (!res) return null
  } else if (spec.kind === 'apptday') {
    const { followupWindowFilters } = await import('./customerFollowups.js')
    const [appts, drives, fus, customers] = await Promise.all([listDocs('appointments', f, 'date', 'desc', 300).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 2000).catch(() => []),
      listDocs('followups', [...f, ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []), customersPromise || visibleCustomersForCommands()])
    const ids = new Set((customers || []).filter(c => c && !c.deleted && mine(c.assignedTo, c)).map(c => c.id))
    const date = oq.apptDate(today, spec)
    const fuDue = fus.filter(x => x && !x.deleted && x.status === 'pending' && ids.has(x.customerId) && String(x.dueDate || '').slice(0, 10) === date).length
    let ap = appts.filter(a => mine(a.salesperson, a)), dr = drives.filter(t => mine(t.staff, t)), seller = ''
    // (v1.0.1630) "วิภามีนัดอะไรพรุ่งนี้" → เฉพาะของคนนั้น (ภายในสิทธิ์ที่เห็น)
    if (spec.who) {
      const { findSeller } = await import('./monthBrief.js')
      seller = findSeller(q, [...ap.map(a => a.salesperson), ...dr.map(t => t.staff), ...(customers || []).filter(c => c && mine(c.assignedTo, c)).map(c => c.assignedTo)])
      if (!seller) res = oq.custApptAnswer(spec.who, { customers: (customers || []).filter(c => c && mine(c.assignedTo, c)), followups: fus, appointments: appts, test_drives: drives }, today) || { n: 0, text: `👤 ไม่พบเซลส์ชื่อ "${spec.who}" ในนัดหรือลูกค้าที่คุณดูได้ — ลองพิมพ์ชื่อให้ตรงกับในระบบ` }
      else { const eq = n => String(n || '').trim() === seller; ap = ap.filter(a => eq(a.salesperson)); dr = dr.filter(t => eq(t.staff)) }
    }
    if (!res) {
      const fuMine = seller ? fus.filter(x => x && !x.deleted && x.status === 'pending' && String(x.dueDate || '').slice(0, 10) === date && (customers || []).some(c => c && c.id === x.customerId && String(c.assignedTo || '').trim() === seller)).length : fuDue
      res = oq.apptDayAnswer(ap, dr, { today, day: spec.day, wd: spec.wd, next: spec.next, dom: spec.dom, mon: spec.mon, fuDue: fuMine, seller })
    }
  } else if (spec.kind === 'petty') {
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🔒 ยอดเงินสดย่อยดูได้เฉพาะผู้บริหาร/บัญชี' }
    else {
      const { readDoc } = await import('../core/db.js')
      const [petty, cfg] = await Promise.all([listDocs('petty_cash', f, 'time', 'desc', 2000).catch(() => []), readDoc('finance_settings', 'petty_cash').catch(() => null)])
      res = oq.pettyAnswer(petty, { today, float: cfg?.float })
    }
  } else if (spec.kind === 'refund') {
    res = oq.refundAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { docs: !!spec.docs })
  } else if (spec.kind === 'wdcomp') {
    res = oq.wdCompAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today })
  } else if (spec.kind === 'floorplan') {
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🏦 ข้อมูล floor plan ดูได้เฉพาะผู้บริหาร/บัญชี' }
    else res = oq.floorPlanAnswer(await listDocs('floor_plan', f, 'drawDate', 'desc', 2000).catch(() => []), { today, bookings: await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []) })
  } else if (spec.kind === 'latemonth') {
    const whole = !!(vis.unrestricted || vis.companyOnly)
    if (!whole && !vis.hasSubordinates) res = { n: 0, locked: true, text: '🕘 ข้อมูลลงเวลาของพนักงานดูได้เฉพาะหัวหน้าทีมและผู้จัดการ — ดูของตัวเองได้ที่หน้า "ลงเวลา"' }
    else {
      const ym = spec.prev ? (() => { const [y, m] = today.slice(0, 7).split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` })() : today.slice(0, 7)
      const [rows, staff] = await Promise.all([listDocs('attendance', [['date', '>=', ym + '-01'], ['date', '<=', ym + '-31']], 'date', 'desc', 3000).catch(() => []), whole ? Promise.resolve([]) : listDocs('staff', f, 'firstName', 'asc', 500).catch(() => [])])
      let mineRows = rows
      if (!whole) { const { scopeIncludesStaff } = await import('../core/hierarchy.js'); const ids = new Set(staff.filter(x => scopeIncludesStaff(vis, x)).map(x => x.id)); mineRows = rows.filter(r => ids.has(r.staffId)) }
      res = oq.lateMonthAnswer(mineRows, { today, prev: spec.prev })
    }
  } else if (spec.kind === 'late') {
    const whole = !!(vis.unrestricted || vis.companyOnly)
    if (!whole && !vis.hasSubordinates) res = { n: 0, locked: true, text: '🕘 ข้อมูลลงเวลาของพนักงานดูได้เฉพาะหัวหน้าทีมและผู้จัดการ — ดูของตัวเองได้ที่หน้า "ลงเวลา"' }
    else {
      const [rows, staff, leaves] = await Promise.all([listDocs('attendance', [['date', '==', today]], 'date', 'desc', 500).catch(() => []), listDocs('staff', f, 'firstName', 'asc', 500).catch(() => []), listDocs('leave_requests', f, 'from', 'desc', 300).catch(() => [])])
      const { scopeIncludesStaff } = await import('../core/hierarchy.js')
      const team = whole ? staff : staff.filter(x => scopeIncludesStaff(vis, x))
      const ids = new Set(team.map(x => x.id))
      res = oq.lateAnswer(whole ? rows : rows.filter(r => ids.has(r.staffId)), team, leaves, { today, out: !!spec.out })
    }
  } else if (spec.kind === 'leave') {
    const whole = !!(vis.unrestricted || vis.companyOnly)
    if (!whole && !vis.hasSubordinates) res = { n: 0, locked: true, text: '👥 ข้อมูลการลาของพนักงานดูได้เฉพาะหัวหน้าทีมและผู้จัดการ — เปิดหน้าการลาเพื่อดูของตัวเอง' }
    else { const rows = await listDocs('leave_requests', f, 'from', 'desc', 500).catch(() => []); res = oq.leaveAnswer(whole ? rows : rows.filter(r => mine(r.staff, r)), { today, day: spec.day, wd: spec.wd, next: spec.next, dom: spec.dom, mon: spec.mon, rank: !!spec.rank, prev: !!spec.prev }) }
  } else if (spec.kind === 'arrived') {
    res = oq.arrivedAnswer(await listDocs('vehicles', f, 'arrivedAt', 'desc', 3000).catch(() => []), { today, days: spec.days })
  } else if (spec.kind === 'incoming') {
    const [vs, ords] = await Promise.all([listDocs('vehicles', f, 'arrivedAt', 'desc', 3000).catch(() => []), listDocs('vehicle_orders', f, 'createdAt', 'desc', 500).catch(() => [])])
    res = oq.incomingAnswer(vs, ords, { today, model: spec.model, color: spec.color })
  } else if (spec.kind === 'lowstock') {
    const [vs, bks, ords] = await Promise.all([listDocs('vehicles', f, 'arrivedAt', 'desc', 3000).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('vehicle_orders', f, 'createdAt', 'desc', 500).catch(() => [])])
    res = oq.lowStockAnswer(vs, bks, ords)
  } else if (spec.kind === 'waiteta') {
    const [vs, bks, ords] = await Promise.all([listDocs('vehicles', f, 'arrivedAt', 'desc', 3000).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('vehicle_orders', f, 'createdAt', 'desc', 500).catch(() => [])])
    res = oq.waitEtaAnswer(vs, bks, ords, { today, mine: b => mine(b.salesName, b) })
  } else if (spec.kind === 'sboard') {
    // (v1.0.1395) สถานะใบจอง — กระดานเดียวกับหน้าภาพรวม (เซลส์เห็นเฉพาะของตัวเองตามสิทธิ์ mine)
    res = oq.sboardAnswer(await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), { today, status: spec.status || '', group: spec.group || '', mine: b => mine(b.salesName, b) })
  } else if (spec.kind === 'discount') {
    // (v1.0.1443) ส่วนลดเพิ่มเติม — เงินของร้าน เฉพาะผู้จัดการ/เจ้าของ
    if (!(vis.unrestricted || vis.companyOnly)) res = { n: 0, locked: true, text: '🔒 ส่วนลดของโชว์รูมดูได้เฉพาะผู้จัดการและเจ้าของ' }
    else {
      const { discountAnswer } = await import('./discountWatch.js')
      res = discountAnswer(await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), { today })
    }
  } else if (spec.kind === 'cancelrisk') {
    // (v1.0.1453) สถิติทั้งร้าน · รายชื่อเฉพาะใบจองที่ผู้ถามมีสิทธิ์เห็น
    const { cancelRisk, cancelRiskText } = await import('./cancelRisk.js')
    const r = cancelRisk(await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), today)
    res = { n: r?.risky?.filter(x => mine(x.b.salesName, x.b)).length || 0, text: cancelRiskText(r, { mine }) }
  } else if (spec.kind === 'dealrisk') {
    const [bks, cs] = await Promise.all([listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), customersPromise || visibleCustomersForCommands()])
    res = (await import('./dealRisk.js')).dealRiskAnswer({ bookings: bks, customers: cs || [], today, mineB: b => mine(b.salesName, b), mineC: c => mine(c.assignedTo, c) })
  } else if (spec.kind === 'modelfunnel') {
    // (v1.0.1447) ทั้งร้าน — รุ่นที่สนใจ vs ปิดได้จริง (ไม่มีชื่อลูกค้า)
    const { modelFunnel, modelFunnelText, modelInterestText } = await import('./modelFunnel.js')
    if (spec.period) {
      const from = spec.period === 'today' ? today : spec.period === 'week' ? oq.addDaysIso(today, -6) : spec.period === 'prevmonth' ? oq.addDaysIso(today.slice(0, 7) + '-01', -1).slice(0, 7) + '-01' : today.slice(0, 7) + '-01'
      const to = spec.period === 'prevmonth' ? oq.addDaysIso(today.slice(0, 7) + '-01', -1) : today
      res = modelInterestText((await listDocs('customers', f, 'createdAt', 'desc', 5000).catch(() => [])).filter(c => mine(c.assignedTo, c)), { fromYmd: from, toYmd: to, label: { today: 'วันนี้', week: 'ใน 7 วัน', prevmonth: 'เดือนก่อน', month: 'เดือนนี้' }[spec.period] })
    } else {
    const r = modelFunnel(await listDocs('customers', f, 'createdAt', 'desc', 5000).catch(() => []))
    res = { n: r ? r.n : 0, text: modelFunnelText(r) }
    }
  } else if (spec.kind === 'leadspeed') {
    // (v1.0.3146) ความเร็วติดต่อลีดใหม่รายเซลส์ เดือนนี้ (ไม่มีข้อมูลเดือนนี้ → เดือนก่อน) · เห็นเฉพาะเซลส์ที่ผู้ถามดูได้
    const { speedToLead } = await import('./speedToLead.js')
    const { leadSpeedText } = await import('./leadSpeedText.js')
    const cs = (await listDocs('customers', f, 'createdAt', 'desc', 5000).catch(() => [])).filter(c => mine(c.assignedTo, c))
    const prevYm = oq.addDaysIso(today.slice(0, 7) + '-01', -1).slice(0, 7)
    let ym = spec.prev ? prevYm : today.slice(0, 7), rows = speedToLead(cs, ym)
    if (!rows.length && !spec.prev) { rows = speedToLead(cs, prevYm); if (rows.length) ym = prevYm }
    res = { n: rows.length, text: leadSpeedText(rows, ym) }
  } else if (spec.kind === 'speedimpact') {
    // (v1.0.1446) ทั้งร้าน — % ปิดการขายตามความเร็วโทรครั้งแรก (ไม่มีชื่อลูกค้า)
    const { speedImpact, speedImpactText } = await import('./speedImpact.js')
    const r = speedImpact(await listDocs('customers', f, 'createdAt', 'desc', 5000).catch(() => []))
    res = { n: r ? r.n : 0, text: speedImpactText(r) }
  } else if (spec.kind === 'calltime') {
    // (v1.0.1437) ทั้งร้าน (ช่วงเวลาที่ลูกค้ารับสาย ไม่มีชื่อลูกค้า)
    const { callTimeAnswer } = await import('./callTimes.js')
    res = callTimeAnswer(await listDocs('comm_logs', f, 'createdAt', 'desc', 3000).catch(() => []))
  } else if (spec.kind === 'fcall') {
    // (v1.0.1434) รวมทุกการคาดการณ์ — ตัวเลขทั้งร้าน (เหมือนหน้าภาพรวม)
    const [{ loadDeliveryForecast }, { forecastOverview }] = await Promise.all([import('./deliveryForecastData.js'), import('./forecastOverview.js')])
    const [{ fc, next, bookings }, customers, reminders, jobs] = await Promise.all([loadDeliveryForecast({ today }), listDocs('customers', f, 'createdAt', 'desc', 5000).catch(() => []), listDocs('service_reminders', f, 'dueDate', 'desc', 3000).catch(() => []), listDocs('job_cards', f, 'createdAt', 'desc', 3000).catch(() => [])])
    res = forecastOverview({ fc, next, bookings, customers, reminders, jobs, today, money: !!(vis.unrestricted || vis.companyOnly) })
  } else if (spec.kind === 'dlvmonth') {
    // (v1.0.1669) รถที่ส่งมอบในเดือนที่ระบุ — ของเซลส์ที่ระบุชื่อ / ของฉัน / ทุกคนที่มีสิทธิ์เห็น
    const [{ dlvMonthText }, { findSeller }, { getState }] = await Promise.all([import('./sellerDeliveries.js'), import('./monthBrief.js'), import('../core/store.js')])
    const bks = (await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b))
    const own = /ของ\s*(?:ฉัน|ผม|หนู|เรา|ตัวเอง|ดิฉัน)|^(?:ฉัน|ผม|หนู|ดิฉัน)\s*ส่ง/.test(q)
    const seller = own ? (getState('user')?.displayName || '') : (findSeller(q, bks.map(b => b && b.salesName)) || '')
    const text = dlvMonthText(bks, { year: spec.year, month: spec.month, seller })
    res = { n: /ยังไม่มี/.test(text) ? 0 : 1, text }
  } else if (spec.kind === 'sellerdlv') {
    // (v1.0.1657) ส่งมอบรายเซลส์ แยกปี/เดือน — ชื่อเซลส์ในคำถาม / "ของฉัน" = ตัวเอง / ไม่มีชื่อ = ทุกคนที่มีสิทธิ์เห็น
    const [{ sellerDeliveriesText }, { findSeller }, { getState }] = await Promise.all([import('./sellerDeliveries.js'), import('./monthBrief.js'), import('../core/store.js')])
    const bks = (await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b))
    const own = /ของ\s*(?:ฉัน|ผม|หนู|เรา|ตัวเอง|ดิฉัน)|^(?:ฉัน|ผม|หนู|ดิฉัน)\s*ส่ง/.test(q) && !/ทุกคน|แต่ละคน|ราย\s*(?:เซลส์|คน)/.test(q)
    const seller = own ? (getState('user')?.displayName || '') : (findSeller(q, bks.map(b => b && b.salesName)) || '')
    const text = sellerDeliveriesText(bks, { seller, year: spec.year })
    res = { n: /ยังไม่มี|ไม่พบ/.test(text) ? 0 : 1, text }
  } else if (spec.kind === 'dlvfc') {
    // (v1.0.1381) คาดการณ์ส่งมอบเดือนนี้ — ตัวเลขเดียวกับหน้า /analytics/delivery-forecast
    const [{ loadDeliveryForecast }, { deliveryForecastText }, { ymThai }] = await Promise.all([import('./deliveryForecastData.js'), import('./deliveryForecast.js'), import('./deliveryForecastView.js')])
    const { fc, next } = await loadDeliveryForecast({ today })
    if (spec.next) { // (v1.0.3209) คาดการณ์เดือนหน้า
      const { nextMonthOutlookText } = await import('./deliveryForecast.js')
      res = { n: Math.max(1, next?.expected || 0), text: nextMonthOutlookText(next, { keep: i => mine(i.sales, { salesName: i.sales }) }) }
    } else {
    // (v1.0.1408) + ใบที่ "ลุ้น" (โอกาส 15–74%) ที่เร่งแล้วเปลี่ยนยอดเดือนนี้ได้ — เฉพาะใบที่ผู้ถามมีสิทธิ์เห็น ชื่อต้นลูกค้าเท่านั้น
    const swing = (fc.items || []).filter(i => i.p >= 0.15 && i.p < 0.75 && mine(i.sales, { salesName: i.sales })).slice(0, 5)
    const swingTxt = swing.length ? ['', '🟡 ใบที่ลุ้นได้ — เร่งแล้วเพิ่มยอดเดือนนี้:', ...swing.map(i => `• ${String(i.name).split(/\s+/)[0]} · ${i.car} · ${Math.round(i.p * 100)}%${i.sales && i.sales !== 'ไม่ระบุ' ? ` · ${i.sales}` : ''}`)].join('\n') : ''
    res = { n: Math.max(1, fc.expected), text: deliveryForecastText(fc, ymThai(fc.ym)) + swingTxt }
    }
  } else if (spec.kind === 'forecast') {
    const [vs, bks, ords, customers] = await Promise.all([listDocs('vehicles', f, 'arrivedAt', 'desc', 3000).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('vehicle_orders', f, 'createdAt', 'desc', 500).catch(() => []), customersPromise || visibleCustomersForCommands()])
    let leadDays = 45
    try { leadDays = Number(localStorage.getItem('cm_lead_days')) || 45 } catch { /* ค่าเริ่มต้น */ }
    res = oq.forecastAnswer(vs, bks, ords, customers || [], { today, leadDays })
  } else if (spec.kind === 'noanswer') {
    const [customers, logs, fus] = await Promise.all([customersPromise || visibleCustomersForCommands(), listDocs('comm_logs', f, 'createdAt', 'desc', 1000).catch(() => []), listDocs('followups', f, 'dueDate', 'desc', 2000).catch(() => [])])
    res = oq.noAnswerAnswer((customers || []).filter(c => mine(c.assignedTo, c)), logs, fus, { today })
  } else if (spec.kind === 'hotbyseller') {
    res = oq.hotBySellerAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)))
  } else if (spec.kind === 'finpay') { // (v1.0.2909)
    res = (await import('./finPayDoc.js')).finPayAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), today)
  } else if (['findraft', 'finsent'].includes(spec.kind)) { // (v1.0.2960)
    const m = await import('./moreAsk.js'), apps = (await listDocs('finance_applications', f, 'submittedDate', 'desc', 1500).catch(() => [])).filter(a => !a.salesperson || mine(a.salesperson, a))
    res = spec.kind === 'findraft' ? m.finDraftAnswer(apps, today) : m.finSentAnswer(apps, { day: spec.day, today })
  } else if (spec.kind === 'canafford') {
    const [m, { pickVehicle }, { carWanted }, { getVehicles }, { AFFORD_PCT }, sr, srl] = await Promise.all([import('./moreAsk.js'), import('./quoteCopy.js'), import('./carWanted.js'), import('../data/vehicleDatabase.js'), import('./payQuestions.js'), import('./shopRate.js'), import('./shopRateLoad.js')]), cat = getVehicles()
    res = m.canAffordAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)), { no: spec.no, priceOf: c => pickVehicle(cat, carWanted(c))?.price, pct: AFFORD_PCT, rate: sr.pickShopRate({ ...(await srl.loadShopRates()), programs: [] }, { months: 84 })?.rate ?? null })
  } else if (['usedcars', 'commrule', 'referpay', 'referrank'].includes(spec.kind)) { // (v1.0.2959)
    const m = await import('./moreAsk.js'), [col, by] = { usedcars: ['used_cars', 'date'], commrule: ['commission_rules', 'name'] }[spec.kind] || ['referrals', 'submitDate'], rows = await listDocs(col, f, by, 'desc', 1000).catch(() => [])
    res = spec.kind === 'usedcars' ? m.usedCarsAnswer(rows, { today, month: !!spec.month }) : spec.kind === 'commrule' ? m.commRuleAnswer(rows, { units: spec.units || 0, more: !!spec.more, sold: spec.more ? m.soldThisMonth((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), today) : null })
      : spec.kind === 'referrank' ? m.referRankAnswer(rows) : m.referPayAnswer(rows, await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []))
  } else if (spec.kind === 'pdi') {
    res = oq.pdiAnswer(await listDocs('pdi', f, 'startDate', 'desc', 300).catch(() => []), { today })
  } else if (spec.kind === 'stale') {
    res = oq.staleProspectAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)), { today, ...(spec.min ? { min: spec.min } : {}), silent: !!spec.silent })
  } else if (spec.kind === 'tradein') {
    const [tiRows, tiCusts] = await Promise.all([listLive('trade_ins', f, 'date', 'desc', 2000).catch(() => []), listDocs('customers', f, 'createdAt', 'desc', 5000).catch(() => [])])
    res = oq.tradeInAnswer(visibleTradeIns(tiRows, tiCusts, c => !c.assignedTo || mine(c.assignedTo, c)), { today, month: !!spec.month })
  } else if (spec.kind === 'closerate') {
    const [customers, bks] = await Promise.all([customersPromise || visibleCustomersForCommands(), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])])
    res = oq.closeRateAnswer((customers || []).filter(c => mine(c.assignedTo, c)), bks.filter(b => mine(b.salesName, b)), { today, prev: spec.prev, bySeller: spec.bySeller, fast: spec.fast, bySource: spec.bySource, sourceLabel: spec.bySource ? { event: '🎪 ออกบูธ/อีเวนต์', ...Object.fromEntries((await import('./quickLead.js')).QUICK_SOURCES) } : {} })
  } else if (spec.kind === 'noquote') {
    const [customers, quotes] = await Promise.all([customersPromise || visibleCustomersForCommands(), listDocs('quotations', f, 'createdDate', 'desc', 3000).catch(() => [])])
    res = oq.noQuoteAnswer((customers || []).filter(c => mine(c.assignedTo, c)), quotes, { hot: !!spec.hot })
  } else if (spec.kind === 'bookmodel') {
    res = oq.bookingsByModelAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, model: spec.model, period: spec.period, color: spec.color })
  } else if (spec.kind === 'custgroup') { // (v1.0.2925)
    const [customers, programs, { custGroupAnswer }] = await Promise.all([customersPromise || visibleCustomersForCommands(), spec.by === 'promo' ? listDocs('sales_programs', f, 'dateFrom', 'desc', 1000).catch(() => []) : [], import('./custGroupAsk.js')])
    res = custGroupAnswer((customers || []).filter(c => mine(c.assignedTo, c)), spec, { programs, today })
  } else if (spec.kind === 'notd') {
    const [customers, drives] = await Promise.all([customersPromise || visibleCustomersForCommands(), listDocs('test_drives', f, 'date', 'desc', 2000).catch(() => [])])
    res = oq.noTestDriveAnswer((customers || []).filter(c => mine(c.assignedTo, c)), drives, { model: spec.model, temp: spec.temp })
  } else if (spec.kind === 'vip') {
    res = oq.vipAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)))
  } else if (spec.kind === 'custbyseller') {
    res = oq.custBySellerAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)))
  } else if (spec.kind === 'closedday') { // (v1.0.2998)
    const [m, holidays, bks, drives, appts] = await Promise.all([import('./closedDay.js'), listDocs('holidays', [], 'date', 'desc', 500).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('test_drives', f, 'date', 'desc', 1000).catch(() => []), listDocs('appointments', f, 'date', 'desc', 1000).catch(() => [])])
    res = m.closedDayAnswer({ holidays, bookings: bks.filter(b => mine(b.salesName, b)), drives: drives.filter(t => mine(t.staff, t)), appts: appts.filter(a => mine(a.salesperson, a)), m: spec.m }, today)
  } else if (spec.kind === 'docwork') { // (v1.0.2988)
    const [m, { PERSON_CATEGORIES }, { getState }, cs, docs, bks, apps, quotes] = await Promise.all([import('./docWork.js'), import('./docReader.js'), import('../core/store.js'), customersPromise || visibleCustomersForCommands(), listDocs('ai_documents', f, 'createdAt', 'desc', 500).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('finance_applications', f, 'createdAt', 'desc', 1500).catch(() => []), listDocs('quotations', f, 'createdDate', 'desc', 1500).catch(() => [])])
    const u = getState('user') || {}, boss = vis.unrestricted || vis.companyOnly
    res = m.docWorkAnswer({ docs, customers: (cs || []).filter(c => mine(c.assignedTo, c)), bookings: bks, apps, quotations: quotes }, { ...spec, today, mine: d => boss || !d.byName || [u.displayName, u.email].includes(d.byName), person: k => PERSON_CATEGORIES.includes(k) })
  } else if (spec.kind === 'custincome') { // (v1.0.2986)
    res = (await import('./custIncome.js')).custIncomeAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)), spec)
  } else if (spec.kind === 'custbudget') { // (v1.0.2873)
    res = oq.custBudgetAnswer(((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c)), { min: spec.min, max: spec.max })
  } else if (spec.kind === 'oldcar') { // (v1.0.2918)
    res = (await import('./oldCarAsk.js')).oldCarAnswer(await listLive('trade_ins', f, 'date', 'desc', 2000).catch(() => []), spec)
  } else if (spec.kind === 'calledwho') {
    const [logs, cs] = await Promise.all([listDocs('comm_logs', f, 'createdAt', 'desc', 1500).catch(() => []), customersPromise || visibleCustomersForCommands()])
    res = (await import('./calledWho.js')).calledWhoAnswer(logs.filter(l => mine(l.createdBy, l)), (cs || []).filter(c => mine(c.assignedTo, c)), { today, day: spec.day, calls: spec.calls })
  } else if (spec.kind === 'idexp') { // (v1.0.2917)
    const [cs, bks] = await Promise.all([customersPromise || visibleCustomersForCommands(), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])])
    const gone = new Set(bks.filter(b => b && !b.deleted && b.status === 'ส่งมอบแล้ว' && b.customerId).map(b => b.customerId))
    res = (await import('./docAsk.js')).idExpAnswer((cs || []).filter(c => mine(c.assignedTo, c)), { today, done: c => gone.has(c.id) })
  } else if (spec.kind === 'rivalbrands') { // (v1.0.3116)
    const [cs, docs, bks] = await Promise.all([customersPromise || visibleCustomersForCommands(), listDocs('ai_documents', [...f, ['category', '==', 'rival_quote']], 'createdAt', 'desc', 500).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])])
    res = (await import('./rivalBrands.js')).rivalBrandsAnswer({ docs, bookings: bks, customers: (cs || []).filter(c => mine(c.assignedTo, c)) }, { today })
  } else if (spec.kind === 'slipwait') { // (v1.0.2874)
    const [cs, docs] = await Promise.all([customersPromise || visibleCustomersForCommands(), listDocs('ai_documents', f, 'createdAt', 'desc', 300).catch(() => [])])
    res = oq.slipWaitAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today })
    const w = (await import('./docWait.js')).waitSlipList(docs, (cs || []).filter(c => mine(c.assignedTo, c)))
    if (w) res = { n: res.n + 1, text: `${res.text}\n\n${w}` }
  } else if (spec.kind === 'leadtime') {
    const [{ leadTimeText }, bks, stock] = await Promise.all([import('./salesPhrase.js'), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listDocs('vehicles', f, 'createdAt', 'desc', 2000).catch(() => [])])
    res = { n: 1, text: leadTimeText(bks, { model: spec.model, today, stock }) }
  } else if (spec.kind === 'bankacct') { // (v1.0.2875)
    const { bankAccountText } = await import('./salesPhrase.js')
    res = { n: 1, text: bankAccountText(await listDocs('org_companies', [], 'createdAt', 'asc', 50).catch(() => [])).replace('ในแชตนี้', 'ให้ AI ที่หน้า "โยนเอกสารให้ AI"') }
  } else if (spec.kind === 'howto') {
    res = { n: 1, text: spec.what.startsWith('doc:') ? (await import('./docHelp.js')).docHelpText(spec.what.slice(4)) : (await import('./saleHowto.js')).howtoText(spec.what) }
    if (spec.what.startsWith('app:')) res.go = (await import('./appHowto.js')).appHowto(spec.what)?.go || undefined
  } else if (spec.kind === 'shoploc') {
    const [{ shopLocationText }, rows] = await Promise.all([import('./salesPhrase.js'), listDocs('company_profile', [], 'createdAt', 'asc', 10).catch(() => [])])
    const p = rows.find(x => x && !x.deleted && String(x.address || '').trim()) || {}, name = String(p.nameTh || p.name || '').trim(), address = String(p.address || '').replace(/\s+/g, ' ').trim()
    res = { n: 1, text: shopLocationText({ name, address, phone: String(p.phone || '').trim(), map: address.length >= 8 ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${name} ${address}`.trim().slice(0, 250)) : '' }) }
  } else if (spec.kind === 'findocswho') {
    const [{ finDocsWhoAnswer }, apps] = await Promise.all([import('./docAsk.js'), listDocs('finance_applications', f, 'createdAt', 'desc', 500).catch(() => [])])
    res = finDocsWhoAnswer(apps.filter(a => mine(a.salesperson, a)), { ready: !!spec.ready, today, doc: spec.doc || '' })
  } else if (spec.kind === 'docask') {
    const [{ docAskAnswer }, { DOC_CATEGORIES }, { getState }] = await Promise.all([import('./docAsk.js'), import('./docReader.js'), import('../core/store.js')])
    const u = getState('user') || {}, boss = vis.unrestricted || vis.companyOnly
    const [docs, tasks] = await Promise.all([spec.mode === 'dates' ? [] : listDocs('ai_documents', f, 'createdAt', 'desc', 200).catch(() => []), spec.mode === 'dates' ? listDocs('tasks', f, 'createdAt', 'desc', 1000).catch(() => []) : []])
    res = docAskAnswer({ docs, tasks, cats: DOC_CATEGORIES }, spec, { today, mine: d => boss || !d.byName || [u.displayName, u.email].includes(d.byName) })
  } else if (spec.kind === 'collect') {
    res = oq.collectAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, day: spec.day })
    // (v1.0.3301) "วันนี้ต้องเก็บเงินใคร" ไม่ได้มีแค่ค่ารถ — ใบแจ้งหนี้ ลูกหนี้ ค่างวด ที่ถึงกำหนดก็ต้องเก็บ
    if (spec.day === 'today' && (vis.unrestricted || vis.companyOnly)) {
      const d = await loadOpsAnswer('ลูกหนี้ค้างชำระ', customersPromise).catch(() => null)
      if (d?.text) res = { ...res, n: res.n + 1, text: `${res.n ? res.text : '🚗 วันนี้ไม่มีค่ารถที่ต้องเก็บเพิ่ม'}\n\n${d.text}` }
    }
  } else if (spec.kind === 'leadmodel') {
    const customers = ((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c))
    let bodyOf = null
    if (oq.bodyWord(spec.model)) { // (v1.0.3148) SUV/เก๋ง/กระบะ → ประเภทตัวถังจากฐานข้อมูลรุ่นรถ
      const { VEHICLES } = await import('../data/vehicleList.js')
      bodyOf = oq.bodyOfModelFn(VEHICLES)
    }
    res = oq.leadModelAnswer(customers, { model: spec.model, color: spec.color, optout: spec.optout, bodyOf })
  } else if (spec.kind === 'mycust' || spec.kind === 'nophone' || spec.kind === 'topscore') {
    const customers = ((await (customersPromise || visibleCustomersForCommands())) || []).filter(c => mine(c.assignedTo, c))
    if (spec.kind === 'topscore') {
      const [{ heuristicScore }, { listDocs }] = await Promise.all([import('./leadScore.js'), import('../core/db.js')])
      const [finApps, quotes, testDrives, tradeIns] = await Promise.all([['finance_applications', 'submittedDate'], ['quotations', 'createdDate'], ['test_drives', 'date'], ['trade_ins', 'date']].map(([col, o]) => listDocs(col, f, o, 'desc', 1500).catch(() => [])))
      res = oq.topScoreAnswer(customers, { scoreOf: c => heuristicScore(c, Date.now(), { sales: { finApps, quotes, testDrives, tradeIns } }) })
    }
    else res = spec.kind === 'mycust' ? oq.myCustomersAnswer(customers, { today }) : oq.noPhoneAnswer(customers)
  } else if (spec.kind === 'acc') {
    const { getAccessories } = await import('../data/masterData.js')
    res = oq.accAnswer(getAccessories(), spec)
  } else if (spec.kind === 'plate') {
    const bks = (await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b))
    res = spec.notify ? oq.plateNotifyAnswer(bks, { today }) : oq.plateAnswer(bks, { today, no: spec.no, vin: spec.vin })
  } else if (spec.kind === 'repeat') {
    res = oq.repeatAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)))
  } else if (spec.kind === 'delivered') {
    res = oq.deliveredAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, period: spec.period })
  } else if (spec.kind === 'withdrawn' || spec.kind === 'finbank') {
    const bks = (await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b))
    res = spec.kind === 'withdrawn' ? (spec.bySeller ? oq.withdrawnBySellerAnswer(bks, { today }) : spec.byModel ? oq.withdrawnByModelAnswer(bks, { today }) : oq.withdrawnAnswer(bks, { today, prev: spec.prev, reasons: !!spec.reasons })) : oq.finBankAnswer(bks, { today, speed: !!spec.speed })
    if (spec.kind === 'finbank') {
      // (v1.0.2131) + อัตราผ่านจากใบยื่นไฟแนนซ์ในแอป
      try { const fd = await import('./finDocList.js'); const x = fd.finBankRateLines(await listDocs('finance_applications', f, 'submittedDate', 'desc', 1500).catch(() => []), today); if (x.length) res = { ...res, n: (res.n || 0) + 1, text: (res.n ? res.text + '\n\n' : '') + x.join('\n') } } catch {}
    }
  } else if (spec.kind === 'noshow') {
    const [appts, drives] = await Promise.all([listDocs('appointments', f, 'date', 'desc', 500).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 500).catch(() => [])])
    res = oq.noShowAnswer(appts.filter(a => mine(a.salesperson, a)), drives.filter(t => mine(t.staff, t)), { today, range: spec.range, cancelled: spec.cancelled })
  } else if (spec.kind === 'nobookseller') {
    const [{ getSalesStaff }, customers, bks] = await Promise.all([import('../data/masterData.js'), customersPromise || visibleCustomersForCommands(), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])])
    const whole = !!(vis.unrestricted || vis.companyOnly)
    // (v1.0.1111) หัวหน้าทีม: ใช้รายชื่อเซลส์ที่อยู่ในทีมตัวเอง (เดิมว่างเลย ถ้าทีมยังไม่มีลูกค้า/ใบจอง จะตอบว่า "ไม่มีเซลส์")
    let staff = []; try { staff = (getSalesStaff() || []).filter(n => whole || mine(n)) } catch {}
    if (!whole && vis?.staffIds?.size) {
      const [{ scopeIncludesStaff }, { fullName }, { getState }] = await Promise.all([import('../core/hierarchy.js'), import('./format.js'), import('../core/store.js')])
      const me = getState('user') || {}
      const team = (await listDocs('staff', f, 'firstName', 'asc', 500).catch(() => []))
        .filter(x => x && !x.deleted && x.active !== false && !/ลาออก|resign/i.test(x.status || '') && x.uid !== me.uid && x.email !== me.email && scopeIncludesStaff(vis, x))
      staff = [...new Set([...staff, ...team.map(x => fullName(x)).filter(Boolean)])]
    }
    res = oq.noBookSellerAnswer({ sellers: staff, customers: (customers || []).filter(c => mine(c.assignedTo, c)), bookings: bks.filter(b => mine(b.salesName, b)), today , dlv: !!spec.dlv })
  } else if (spec.kind === 'bookday') {
    res = oq.bookDayAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, day: spec.day, wd: spec.wd })
  } else if (spec.kind === 'apptidle') { // (v1.0.3221)
    const [appts, drives, customers] = await Promise.all([listDocs('appointments', f, 'date', 'desc', 500).catch(() => []), listDocs('test_drives', f, 'date', 'desc', 500).catch(() => []), customersPromise || visibleCustomersForCommands()])
    const { getSalesStaff } = await import('../data/masterData.js')
    const visible = (customers || []).filter(c => c && !c.deleted && mine(c.assignedTo, c)).map(c => c.assignedTo)
    const listed = (getSalesStaff() || []).map(x => typeof x === 'string' ? x : x?.name).filter(n => n && mine(n, { salesperson: n }))
    const staff = listed.length ? listed : visible
    res = oq.apptIdleAnswer(appts.filter(a => mine(a.salesperson, a)), drives.filter(t => mine(t.staff, t)), { today, day: spec.day, staff })
  } else if (spec.kind === 'peak') { // (v1.0.3219)
    const [bks, wks] = await Promise.all([listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), listLive('walk_ins', [], 'visitTime', 'desc', 1000).catch(() => [])])
    res = oq.peakAnswer({ bookings: bks.filter(b => mine(b.salesName, b)), walkins: wks.filter(w => mine(w.staff, w)), today })
  } else if (spec.kind === 'delivery' || spec.kind === 'income') {
    const bks = (await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b))
    res = spec.kind === 'delivery' ? oq.deliveryAnswer(bks, { today, day: spec.day, wd: spec.wd, next: spec.next, dom: spec.dom, mon: spec.mon }) : oq.incomeMissingAnswer(bks, { today })
  } else if (spec.kind === 'calevents') {
    const [evs, hols] = await Promise.all([listDocs('calendar_events', [], 'date', 'desc', 1000).catch(() => []), listDocs('holidays', [], 'date', 'asc', 500).catch(() => [])])
    res = oq.calEventsAnswer(evs, hols, { today, period: spec.period, only: spec.only })
  } else if (spec.kind === 'meetings') {
    const [evs, team, mins] = await Promise.all([listDocs('calendar_events', [], 'date', 'desc', 500).catch(() => []), listDocs('team_meetings', f, 'date', 'desc', 200).catch(() => []), listDocs('meeting_minutes', [], 'date', 'desc', 200).catch(() => [])])
    res = oq.meetingsAnswer(oq.allMeetings(evs, team, mins), { today, day: spec.day })
  } else if (spec.kind === 'workdays') {
    res = oq.workdaysAnswer(await listDocs('holidays', [], 'date', 'asc', 500).catch(() => []), { today })
  } else if (spec.kind === 'walkin') {
    res = oq.walkinAnswer((await listLive('walk_ins', [], 'visitTime', 'desc', 500).catch(() => [])).filter(w => mine(w.staff, w)), { today, day: spec.day })
  } else if (spec.kind === 'insurance') {
    const ins = await import('./insuranceLoad.js').then(m => m.listInsurance()).catch(() => [])
    res = oq.insuranceAnswer(ins, { today, range: spec.range })
    // (v1.0.2233) มีคนต้องโทรตามต่อประกัน → ปุ่มเปิดหน้าต่อประกัน + คิวโทร
    try { const { insCallQueue } = await import('./insuranceRenewal.js'); if (insCallQueue(ins, today).length >= 2) res.go = { path: '/insurance/renewal?callq=1', label: '📞 โทรตามต่อประกันทีละคน' } } catch { /* ไม่มีปุ่มก็ได้ */ }
  } else if (spec.kind === 'warranty') {
    const { loadWarranties } = await import('../pages/service/WarrantyManagement.js')
    res = oq.warrantyAnswer(await loadWarranties().catch(() => []), { today, range: spec.range })
  } else if (spec.kind === 'reminder') {
    res = oq.reminderAnswer(await listDocs('service_reminders', [], 'dueDate', 'asc', 500).catch(() => []), { today, range: spec.range })
    // (v1.0.2231) มีรถต้องเตือน → ปุ่มเปิดคิวโทรนัดเช็คระยะทีละคน
    if (res?.n >= 2) res.go = { path: '/service/reminders?callq=1', label: '📞 โทรนัดทีละคน' }
  } else if (spec.kind === 'overdue') {
    const [{ buildWorkItems, KINDS }, { followupWindowFilters }] = await Promise.all([import('./workCalendar.js'), import('./customerFollowups.js')]), office = await import('./officeDates.js').then(m => m.loadOffice()).catch(() => ({}))
    const g = (col, filters, sort) => listDocs(col, filters, sort, 'desc', 1000).catch(() => [])
    const [bookings, appointments, testDrives, followups, serviceAppts, tasks] = await Promise.all([
      listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), g('appointments', f, 'date'), g('test_drives', f, 'date'),
      listDocs('followups', [...f, ...followupWindowFilters(today)], 'dueDate', 'asc', 3000).catch(() => []), g('service_appointments', f, 'date'), g('tasks', f, 'dueDate')])
    const items = buildWorkItems({ bookings, appointments, testDrives, followups, serviceAppts, tasks, office }, today).filter(it => it.shared || mine(it.owner, it.rec))
    res = oq.overdueAnswer(items, { today, labels: KINDS })
  } else if (spec.kind === 'myreq' || spec.kind === 'myleave') {
    // (v1.0.1854) คำขอของตัวเอง (ลา/เบิก/ส่วนลด — คอลเลกชันที่พนักงานอ่านได้) · ชื่อเต็ม + ชื่อแรก
    const { getState } = await import('../core/store.js')
    const ap = await import('./approvals.js'), ln = await import('./leaveNotice.js')
    const u = getState('user') || {}
    const names = [u.displayName, String(u.displayName || '').split(/\s+/)[0]].filter(Boolean)
    if (spec.kind === 'myleave') {
      const rows = await listDocs('leave_requests', f, 'from', 'desc', 1000).catch(() => [])
      // (v1.0.3001) สิทธิ์จริง: กฎหมาย/บริษัท + ลาพักร้อนตามอายุงานของคนนี้
      const [lp, lf, staff] = await Promise.all([import('./leavePolicy.js'), import('./leaveForm.js'), listDocs('staff', f, 'firstName', 'asc', 500).catch(() => [])])
      const me = lf.findMe(staff.filter(x => !x.deleted))
      if (me) names.push(lp.staffName(me))
      const totals = lp.leaveTotals(await lf.loadLeavePolicy(), me?.startDate || '', +today.slice(0, 4), { leaves: rows, names })
      res = { text: ln.myLeaveText(rows, names, today, { totals }) || '🏖 ปีนี้คุณยังไม่มีใบลา — ยื่นได้ที่หน้า การลา หรือพิมพ์ใน LINE "ขอลาป่วย วันนี้"' }
    } else {
      const [leave, expense, discount] = await Promise.all([listDocs('leave_requests', f, 'createdAt', 'desc', 300).catch(() => []), listDocs('expense_claims', f, 'date', 'desc', 300).catch(() => []), listDocs('price_negotiations', f, 'date', 'desc', 2000).catch(() => [])])
      res = { text: ap.myRequestsText({ leave, expense, discount }, names, today) || '📨 30 วันนี้คุณยังไม่มีคำขอ (ลา/เบิก/ส่วนลด)' }
    }
  } else if (spec.kind === 'taxdue' || spec.kind === 'annualleft') {
    // (v1.0.3007) กำหนดยื่นภาษี (เจ้าของ/การเงิน/ผู้จัดการ) · ใครยังเหลือพักร้อน (HR/ผู้จัดการ)
    const { getState } = await import('../core/store.js')
    const role = getState('role') || getState('user')?.role || ''
    const ok = spec.kind === 'taxdue' ? ['finance', 'manager', 'owner', 'admin'].includes(role) : ['hr', 'manager', 'owner', 'admin'].includes(role)
    if (!ok) res = { n: 0, locked: true, text: spec.kind === 'taxdue' ? '🧾 กำหนดยื่นภาษีดูได้เฉพาะการเงินและผู้จัดการ' : '🏖 วันพักร้อนของทุกคนดูได้เฉพาะ HR และผู้จัดการ — ดูของคุณเอง ถาม "เหลือวันลากี่วัน"' }
    else {
      const ha = await import('./hrAsk.js')
      if (spec.kind === 'taxdue') {
        const ev = await listDocs('compliance_events', f, 'dueDate', 'asc', 500).catch(() => [])
        res = { text: ha.taxDueText(today, ev.filter(e => e.key && !e.deleted && e.status === 'done').map(e => e.key)), go: '/finance/compliance-calendar' }
      } else {
        const [staff, leaves, lf] = await Promise.all([listDocs('staff', f, 'firstName', 'asc', 500).catch(() => []), listDocs('leave_requests', f, 'from', 'desc', 2000).catch(() => []), import('./leaveForm.js')])
        res = { text: ha.annualLeftText({ staff, leaves, policy: await lf.loadLeavePolicy(), today }), go: '/hr/leave' }
      }
    }
  } else if (spec.kind === 'payday') {
    const cfg = await readDoc('settings', 'payroll').catch(() => null)
    res = (await import('./payDue.js')).paydayAnswer(cfg?.payDay || 'last', today)
  } else if (spec.kind === 'hrdue') {
    // (v1.0.3017) แจ้งประกันสังคม + ทดลองงานใกล้ 120 วัน (HR/ผู้จัดการ — ทะเบียนคนออกอ่านได้เฉพาะ HR/ผู้จัดการ)
    const { getState } = await import('../core/store.js')
    const role = getState('role') || getState('user')?.role || ''
    if (!['hr', 'manager', 'owner', 'admin'].includes(role)) res = { n: 0, locked: true, text: '👥 งาน HR ดูได้เฉพาะ HR และผู้จัดการ' }
    else {
      const ha = await import('./hrAsk.js')
      const pd = await import('./payDue.js')
      const ym = today.slice(0, 7), [yy, mm] = ym.split('-').map(Number)
      const pm = mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, '0')}`
      const [staff, offboard, recs, cfg] = await Promise.all([listDocs('staff', f, 'firstName', 'asc', 500).catch(() => []), listDocs('offboarding_staff', f, 'lastDay', 'desc', 2000).catch(() => []),
        listDocs('payroll_records', [['month', 'in', [pm, ym]]], 'createdAt', 'asc', 1000).catch(() => null), readDoc('settings', 'payroll').catch(() => null)])
      const payDue = recs && pd.payrollDue({ staff, records: recs, today, payDay: cfg?.payDay || 'last' })
      res = { text: ha.hrDueText({ staff, offboard, today, payDue, payKnown: !!recs }), go: '/hr' }
    }
  } else if (spec.kind === 'resigned' || spec.kind === 'loans') {
    // (v1.0.3096) คนพ้นสภาพ / เงินกู้พนักงาน — offboarding_staff, staff_loans อ่านได้เฉพาะ HR/ผู้จัดการ (rules)
    const { getState } = await import('../core/store.js')
    const role = getState('role') || getState('user')?.role || ''
    if (!['hr', 'manager', 'owner', 'admin'].includes(role)) res = { n: 0, locked: true, text: '🔒 ข้อมูลนี้ดูได้เฉพาะ HR และผู้จัดการ' }
    else {
      const ha = await import('./hrAsk.js')
      if (spec.kind === 'resigned') res = { text: ha.resignedText(await listDocs('offboarding_staff', f, 'lastDay', 'desc', 2000).catch(() => []), today, spec.period), go: '/hr/offboarding' }
      else res = { text: ha.loansText(await listDocs('staff_loans', f, 'date', 'desc', 2000).catch(() => [])), go: '/hr/loans' }
    }
  } else if (spec.kind === 'warnings') {
    // (v1.0.3092) ใบเตือนที่ยังมีผล — disciplinary_records อ่านได้เฉพาะ HR/ผู้จัดการ (rules)
    const { getState } = await import('../core/store.js')
    const role = getState('role') || getState('user')?.role || ''
    if (!['hr', 'manager', 'owner', 'admin'].includes(role)) res = { n: 0, locked: true, text: '⚠️ ใบเตือนพนักงานดูได้เฉพาะ HR และผู้จัดการ' }
    else {
      const ha = await import('./hrAsk.js')
      const recs = await listDocs('disciplinary_records', f, 'date', 'desc', 300).catch(() => [])
      res = { text: ha.warningsText(recs, today), go: '/hr/disciplinary' }
    }
  } else if (spec.kind === 'otsum') {
    // (v1.0.1856) OT รายเดือน — อ่าน overtime_records ได้เฉพาะ HR/ผู้จัดการขึ้นไป (กฎฐานข้อมูล)
    const { getState } = await import('../core/store.js')
    const role = getState('role') || getState('user')?.role || ''
    if (!['hr', 'manager', 'owner', 'admin'].includes(role)) res = { n: 0, locked: true, text: '⏱ สรุป OT ดูได้เฉพาะ HR และผู้จัดการ — ดู OT ของตัวเองถาม "คำขอของฉัน"' }
    else {
      const ap = await import('./approvals.js')
      const month = spec.prev ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7) : today.slice(0, 7)
      const rows = await listDocs('overtime_records', f, 'date', 'desc', 2000).catch(() => [])
      res = { text: ap.otSummaryText(rows, month, { label: spec.prev ? 'เดือนที่แล้ว' : 'เดือนนี้' }), go: '/hr/overtime' }
    }
  } else if (spec.kind === 'approvals' || spec.kind === 'staffcount') {
    const whole = !!(vis.unrestricted || vis.companyOnly)
    if (spec.only === 'discount') res = oq.approvalsAnswer({ only: 'discount', discounts: (await listDocs('price_negotiations', f, 'date', 'desc', 2000).catch(() => [])).filter(n => whole || mine(n.sales, n)) }) // (v1.0.2926) เซลส์เห็นคำขอของตัวเอง
    else if (!whole && !vis.hasSubordinates) res = { n: 0, locked: true, text: spec.kind === 'approvals' ? '📥 คิวอนุมัติดูได้เฉพาะหัวหน้าทีมและผู้จัดการ — ดูใบลา/ใบเบิกของตัวเองได้ที่หน้าการลาและหน้าเบิกค่าใช้จ่าย' : '👥 ข้อมูลพนักงานดูได้เฉพาะหัวหน้าทีมและผู้จัดการ' }
    else if (spec.kind === 'staffcount') res = oq.staffCountAnswer((await listDocs('staff', f, 'startDate', 'asc', 500).catch(() => [])).filter(x => whole || mine([x.firstName, x.lastName].filter(Boolean).join(' '), x)), { today })
    else {
      const [leaves, claims, expenses, petty, discounts, ot, loans, refunds] = await Promise.all([listDocs('leave_requests', f, 'from', 'desc', 300).catch(() => []), listDocs('expense_claims', f, 'date', 'desc', 300).catch(() => []),
        whole ? listDocs('expense_approvals', f, 'submitDate', 'desc', 200).catch(() => []) : [], whole ? listDocs('petty_cash', f, 'time', 'desc', 300).catch(() => []) : [],
        // (v1.0.1797) ส่วนลด/OT/เบิกเงินล่วงหน้า/คืนเงินจอง — เฉพาะคนที่เห็นทั้งร้าน (ผู้จัดการขึ้นไป)
        whole ? listDocs('price_negotiations', f, 'date', 'desc', 2000).catch(() => []) : [], whole ? listDocs('overtime_records', f, 'date', 'desc', 2000).catch(() => []) : [],
        whole ? listDocs('staff_loans', f, 'date', 'desc', 2000).catch(() => []) : [], whole ? listDocs('refund_requests', f, 'date', 'desc', 2000).catch(() => []) : []])
      res = oq.approvalsAnswer({ leaves: leaves.filter(l => whole || mine(l.staff, l)), claims: claims.filter(c => whole || mine(c.staffName, c)), expenses, petty, discounts, ot, loans, refunds, only: spec.only })
    }
  } else if (spec.kind === 'recall') {
    const [camps, vs] = await Promise.all([listDocs('recall_campaigns', f, 'issueDate', 'desc', 200).catch(() => []), listDocs('recall_campaign_vehicles', f, 'plate', 'asc', 500).catch(() => [])])
    res = oq.recallAnswer(camps, vs)
  } else if (spec.kind === 'servicetop') {
    const jobs = await listDocs('job_cards', f, 'createdAt', 'desc', 2000).catch(() => [])
    res = oq.serviceTopAnswer(spec.by === 'tech' && !spec.free ? jobs.filter(j => mine(j.techName, j)) : jobs, { today, by: spec.by, free: !!spec.free })
  } else if (spec.kind === 'jobready') {
    res = oq.jobReadyAnswer(await listDocs('job_cards', f, 'createdAt', 'desc', 2000).catch(() => []), { today })
  } else if (spec.kind === 'service') {
    const [ap, jobs] = await Promise.all([listDocs('service_appointments', f, 'date', 'desc', 300).catch(() => []), listDocs('job_cards', f, 'createdAt', 'desc', 500).catch(() => [])])
    res = oq.serviceAnswer(ap.filter(a => mine(a.tech, a)), jobs.filter(j => mine(j.techName, j)), { today, day: spec.day, parts: !!spec.parts, slow: !!spec.slow, dom: spec.dom, mon: spec.mon })
  } else if (spec.kind === 'unassigned') {
    // ลูกค้าในขอบเขตที่มองเห็นอยู่แล้ว (ไม่กรองตามผู้ดูแล เพราะคำถามคือคนที่ยังไม่มีผู้ดูแล)
    res = oq.unassignedAnswer(await (customersPromise || visibleCustomersForCommands()) || [])
  } else if (spec.kind === 'anniv') res = oq.annivAnswer((await listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => [])).filter(b => mine(b.salesName, b)), { today, plus: spec.plus || 0, range: spec.range, asked: q, nextMonth: !!spec.nextMonth, customers: (await listAllDocs('customers', f, 'createdAt', 'desc').catch(() => [])).filter(c => mine(c.assignedTo, c)) })
  if (!res) return null
  if (spec.asOf) res = { ...res, text: oq.asOfText(res.text, spec) }
  if (sellerHead && !res.locked) res = { ...res, text: sellerHead + res.text }
  // (v1.0.1102) ถามเรื่องที่ไม่มีสิทธิ์ดู → ไม่ต้องมีปุ่มเปิดหน้านั้น/ถามต่อเรื่องเดียวกัน
  if (res.locked) return { text: res.text, next: ['ค่าคอมเดือนนี้เท่าไหร่', 'วันนี้มีอะไรบ้าง'] }
  // (v1.0.1103) ไม่เสนอปุ่มถามซ้ำคำถามเดิม
  const same = x => String(x).replace(/\s+/g, '').toLowerCase() === String(q || '').replace(/[?？\s]+/g, '').toLowerCase()
  return { text: res.text, next: oq.opsFollowUps(spec).filter(x => !same(x)), copy: res.copy || undefined, go: res.go && typeof res.go === 'object' ? res.go : oq.OPS_LINKS[spec.kind] }
}

// (v1.0.1070) "รถไฟฟ้าไม่เกิน 1 ล้าน / SUV 7 ที่นั่ง งบ 1.2 ล้าน" → null ถ้าไม่ใช่ · คืน { text, next, go, copy }
export async function loadCarPick(q) {
  const cp = await import('./carPick.js')
  q = cp.custWant(q)
  // (v1.0.2869) บอกค่างวด/เงินดาวน์/เงินเดือน → รุ่นที่ซื้อไหว
  const bp = await import('./budgetPick.js'), ask = bp.parseBudgetAsk(q)
  if (ask && (ask.needFor || ask.monthly || ask.down || ask.income || (ask.price && !(cp.maybeCarPick(q) && cp.parseCarPick(q))))) {
    const { getVehicles, DEALER_BRANDS } = await import('../data/vehicleDatabase.js')
    const text = bp.budgetText(ask, getVehicles(), { ...(await rateSources()), brands: DEALER_BRANDS })
    return { text, next: ['โปรเดือนนี้มีอะไรบ้าง', 'รถพร้อมส่งมีอะไรบ้าง'], copy: text, go: { path: '/finance/loan-calc', label: '🧮 คำนวณค่างวดละเอียด' } }
  }
  const rk = cp.parseRankPick(q)
  if (rk) {
    const { getVehicles, dealerRank, DEALER_BRANDS } = await import('../data/vehicleDatabase.js')
    const res = cp.rankPick(rk, getVehicles(), { dealerRank, dealerCount: DEALER_BRANDS.length })
    const ids = res.top.slice(0, 3).map(g => g.vs[0].id).filter(Boolean)
    return { text: res.text, next: res.next, go: ids.length >= 2 ? { path: '/dms/compare?ids=' + encodeURIComponent(ids.join(',')), label: '⚖️ เทียบรุ่นที่ติดอันดับ' } : { path: '/dms/vehicle-db', label: '🚗 เปิดฐานข้อมูลรถ' } }
  }
  if (!cp.maybeCarPick(q)) return null
  const spec = cp.parseCarPick(q)
  if (!spec) return null
  const { getVehicles, dealerRank, DEALER_BRANDS } = await import('../data/vehicleDatabase.js')
  const res = cp.carPick(spec, getVehicles(), { dealerRank, dealerCount: DEALER_BRANDS.length })
  const ids = res.top.slice(0, 3).map(g => g.vs[0].id).filter(Boolean)
  return { text: res.text, next: res.next, copy: res.copy || undefined, go: ids.length >= 2 ? { path: '/dms/compare?ids=' + encodeURIComponent(ids.join(',')), label: '⚖️ เทียบรุ่นที่แนะนำ' } : { path: '/dms/vehicle-db', label: '🚗 เปิดฐานข้อมูลรถ' } }
}

// (v1.0.2200) "วันนี้โทรไปกี่สาย" → ผลโทรของฉันวันนี้ จากบันทึกโทรจริง (comm_logs)
export async function loadCallStatsAnswer(q, customersPromise) {
  const cs = await import('./callStats.js')
  // (v1.0.2208) "วันนี้ต้องโทรใคร" → สรุปงานวันนี้ + ปุ่มเริ่มคิวโทร (เปิดงานวันนี้แล้วเปิดคิวให้เลย)
  if (cs.isCallWhoQuestion(q) && !(await import('./calledWho.js')).calledWhoAsk(q)) {
    const tb = await loadTodayBrief('วันนี้มีงานอะไร', customersPromise).catch(() => null)
    return { ...(tb || { text: '📞 เปิดงานวันนี้ แล้วโทรไล่ทีละคนตามลำดับที่ระบบเรียงให้' }), go: { path: '/crm/my-day?callq=1', label: '📞 เริ่มโทรไล่ทีละคน' } }
  }
  if (!cs.isCallStatsQuestion(q)) return null
  const [{ listDocs }, { companyScopeFilters }, { getState }, { todayBangkok }, { bangkokDate }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('../core/store.js'), import('./format.js'), import('./myDay.js')])
  const me = getState('user') || {}
  const per = cs.callStatsPeriod(q, todayBangkok())
  const team = cs.isTeamCallQuestion(q)
  let logs = []
  try { logs = (await listDocs('comm_logs', companyScopeFilters(), 'createdAt', 'desc', per.from === per.to ? 800 : 3000)).filter(l => { if (!l || l.deleted || l.type !== 'call') return false; const d = bangkokDate(l.createdAt); return d >= per.from && d <= per.to && (team || cs.isMyLog(l, me)) }) } catch { return { text: '📞 ดูบันทึกโทรไม่ได้ตอนนี้ ลองใหม่อีกครั้ง' } }
  // (v1.0.2217) ทีม/ทุกคน → รายคน (เห็นเท่าที่สิทธิ์อ่านได้)
  if (team) {
    const lines = cs.teamCallLines(logs)
    return { text: lines.length ? [`📞 ผลโทรของทีม${per.label} (${logs.length} สาย)`, ...lines].join('\n') : `📞 ${per.label}ยังไม่มีบันทึกผลโทรในทีม`, go: { path: '/crm/my-day', label: '📞 เปิดงานวันนี้' } }
  }
  return { text: cs.callStatsAnswer(cs.callStats(logs), per.label), go: { path: '/crm/my-day', label: '📞 เปิดงานวันนี้' } }
}

// (v1.0.1069) "โปรเดือนนี้มีอะไรบ้าง / S07 มีโปรอะไร / โปรไหนใกล้หมด" → null ถ้าไม่ใช่ · คืน { text, next, go, copy }
export async function loadPromoAnswer(q) {
  const pq = await import('./promoQuestions.js')
  // (v1.0.2091) "ส่งโปรให้วิภา" → โปรรุ่นที่ลูกค้าสนใจ + ข้อความทักลูกค้า (เหมือน LINE)
  { const { parsePromoForCust } = await import('./namePhrase.js'); const pc = parsePromoForCust(q)
    if (pc) {
      const [{ matchCustomers, customerFullName }, { listDocs }, { normalizeProgram }, { todayBangkok }] = await Promise.all([import('./customerPick.js'), import('../core/db.js'), import('./salesPrograms.js'), import('./format.js')])
      const c = matchCustomers(await visibleCustomersForCommands().catch(() => []), pc.q, 1)[0]
      if (c) {
        const name = customerFullName(c), first = String(c.firstName || name).replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(/\s+/)[0]
        const model = String(c.interestedModel || '').trim()
        if (!model) return { text: `🤔 ยังไม่รู้ว่า ${name} สนใจรุ่นไหน — พิมพ์ "${first}สนใจ S07" ก่อน แล้วถามใหม่` }
        const programs = (await listDocs('sales_programs', [], 'dateFrom', 'desc', 1000).catch(() => [])).filter(r => !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id }))
        const res = pq.promoAnswer({ programs, spec: pq.promoLineSpec(model), today: todayBangkok() })
        return { text: `👤 ${name} · สนใจ ${model}\n` + res.text, copy: res.copy ? `สวัสดีครับคุณ${first} 😊 ${res.copy}` : undefined, go: { path: '/crm/programs', label: '🎁 เปิดหน้าแคมเปญ & อัตรา' } }
      }
    }
  }
  if (!pq.maybePromoQuestion(q)) return null
  const [{ listDocs }, { getVehicles }, { normalizeProgram }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('../data/vehicleDatabase.js'), import('./salesPrograms.js'), import('./format.js')])
  const spec = pq.parsePromoSpec(q, getVehicles())
  if (!spec) return null
  const programs = (await listDocs('sales_programs', [], 'dateFrom', 'desc', 1000).catch(() => [])).filter(r => !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id }))
  const res = pq.promoAnswer({ programs, spec, today: todayBangkok() })
  // (v1.0.2479) "โปรใกล้หมด" → ใบเสนอที่แคมเปญจะหมดใน 7 วัน (เฉพาะที่ผู้ถามเห็น) = ลูกค้าที่ต้องรีบปิด
  let extra = ''
  if (spec.ending) {
    try {
      const [{ companyScopeFilters }, { getVisibilityScope, scopeIncludesRecord }, { quotePromoLeft }] = await Promise.all([import('../core/companyScope.js'), import('../core/hierarchy.js'), import('./quoteQuestions.js')])
      const vis = await getVisibilityScope().catch(() => null)
      const today = todayBangkok()
      const rows = (await listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500).catch(() => []))
        .filter(x => x && !x.deleted && !x.bookingId && ['draft', 'sent'].includes(x.status) && (!vis || scopeIncludesRecord(vis, x.salesperson, x)) && String(x.validUntil || '9999').slice(0, 10) >= today)
        .map(x => ({ x, pl: quotePromoLeft(x, today) })).filter(r => r.pl != null && r.pl >= 0 && r.pl <= 7).sort((a, b) => a.pl - b.pl)
      if (rows.length) extra = `\n\n👥 ใบเสนอที่แคมเปญจะหมดใน 7 วัน — ${rows.length} ราย (โทรชวนจองก่อน)\n` + rows.slice(0, 8).map(({ x, pl }) => `• ${x.customerName || 'ลูกค้า'}${x.vehicleLabel ? ` (${String(x.vehicleLabel).trim()})` : ''} · ${pl === 0 ? 'หมดวันนี้' : `อีก ${pl} วัน`}`).join('\n') + (rows.length > 8 ? `\n…และอีก ${rows.length - 8} ราย` : '')
    } catch { /* ข้อมูลเสริม */ }
  }
  return { text: res.text + extra, next: res.next, copy: res.copy || undefined, go: extra ? { path: '/crm/quotation?status=chase', label: '📄 เปิดใบเสนอที่ต้องตาม' } : { path: '/crm/programs', label: '🎁 เปิดหน้าแคมเปญ & อัตรา' } }
}

// (v1.0.2076) "เอกสารไฟแนนซ์ เจ้าของกิจการ" / "ยื่นไฟแนนซ์ต้องใช้อะไรบ้าง" → รายการเอกสาร + ปุ่มคัดลอกส่งลูกค้า
export async function loadFinDocsAnswer(q, customersPromise) {
  const fd = await import('./finDocList.js')
  // (v1.0.2122) "ใครไฟแนนซ์ผ่านแล้วบ้าง" → ผ่านแล้วยังไม่ทำใบจอง (เฉพาะลูกค้าที่ผู้ถามเห็น)
  if (fd.isFinOkQuestion(q)) {
    const [{ listDocs, listAllDocs }, { companyScopeFilters }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./format.js')])
    const f = companyScopeFilters()
    const [apps, bookings, customers] = await Promise.all([listDocs('finance_applications', f, 'submittedDate', 'desc', 1000).catch(() => []), listAllDocs('bookings', f, 'createdAt', 'desc').catch(() => []), (customersPromise || visibleCustomersForCommands()).catch(() => [])])
    const mineApps = (apps || []).filter(a => (customers || []).some(c => fd.pickFinApp([a], c, { withRejected: true })))
    const ok = fd.finApprovedNoBookingLines(fd.finApprovedNoBooking(mineApps, { bookings, customers, today: todayBangkok() }), 10)
    return { text: ok.length ? ok.join('\n') : '✅ ตอนนี้ไม่มีลูกค้าที่ไฟแนนซ์ผ่านแล้วแต่ยังไม่ทำใบจองครับ', go: { path: '/crm/my-day', label: '📋 เปิดงานของฉันวันนี้' } }
  }
  // (v1.0.2081) "วิภาได้บัตรประชาชนแล้ว" / "เอกสารวิภาครบแล้ว" / "วิภาขาดเอกสารอะไร" → ใบยื่นไฟแนนซ์ของลูกค้าคนนั้น (เหมือน LINE)
  const got = fd.parseFinDocsGot(q)
  if (got) {
    const { matchCustomers, customerFullName } = await import('./customerPick.js')
    const customers = await (customersPromise || visibleCustomersForCommands()).catch(() => [])
    const hits = matchCustomers(customers, got.q, 5)
    if (!hits.length) return null
    if (hits.length > 1 && customerFullName(hits[0]).split(/\s+/)[0] === customerFullName(hits[1]).split(/\s+/)[0]) {
      return { text: `👥 มีลูกค้าชื่อ "${got.q}" หลายคน: ${hits.map(customerFullName).join(' · ')}\nพิมพ์ชื่อเต็มอีกครั้ง เช่น "${customerFullName(hits[0])} ขาดเอกสารอะไร"` }
    }
    const c = hits[0]
    const [{ listDocs, updateDocData }, { companyScopeFilters }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js')])
    const apps = await listDocs('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 300).catch(() => [])
    // (v1.0.2704) ยังไม่มีใบยื่น → บอกจากเอกสารที่ส่งให้ AI อ่านเข้าแฟ้มแล้ว
    if (got.ask && !fd.pickFinApp(apps, c)) {
      const docs = await listDocs('ai_documents', [...companyScopeFilters(), ['savedTo.customerId', '==', c.id]], 'createdAt', 'desc', 50).catch(() => [])
      const al = fd.aiDocsHaveLines(c, docs)
      if (al.length) return { text: [`📄 ยังไม่มีใบยื่นไฟแนนซ์ของ ${customerFullName(c)}`, ...al].join('\n'), go: { path: '/finance/application', label: '🏦 เปิดหน้ายื่นไฟแนนซ์' } }
    }
    const res = await fd.finDocsGotApply({ got, c, apps, save: (id, data) => updateDocData('finance_applications', id, data) })
    return { text: res.text, copy: res.copy || undefined, go: { path: '/finance/application', label: '🏦 เปิดหน้ายื่นไฟแนนซ์' } }
  }
  const spec = fd.parseFinDocsQuestion(q)
  if (!spec) return null
  const next = spec.occupation ? [] : ['เอกสารไฟแนนซ์ พนักงานบริษัท', 'เอกสารไฟแนนซ์ เจ้าของกิจการ', 'เอกสารไฟแนนซ์ ฟรีแลนซ์']
  return { text: fd.finDocsStaffText(spec.occupation), next, copy: fd.finDocsCustomerText(spec.occupation), go: { path: '/finance/application', label: '🏦 เปิดหน้ายื่นไฟแนนซ์' } }
}

// (v1.0.2169) อัตรา 72 งวดที่ถูกสุดจากเรทไฟแนนซ์จริง (หน้าคำนวณค่างวด) — ไม่มีใช้ค่าตั้งต้น
async function showRate72(fallback, car) {
  try {
    const [{ realRates }, { withProgramBanks }, src] = await Promise.all([import('./payQuestions.js'), import('./liveRates.js'), rateSources()])
    return realRates(withProgramBanks(src.banks, src.programs, { car, today: src.today }))?.[72]?.rate ?? fallback
  } catch { return fallback }
}

// (v1.0.1068) "ราคา AION V เท่าไหร่ / S07 วิ่งได้กี่กิโล / เทียบ AION V กับ S07" → null ถ้าไม่ใช่ · คืน { text, next, go, copy }
export async function loadModelAnswer(q) {
  const mq = await import('./modelQuestions.js')
  if (!mq.maybeModelQuestion(q)) return null
  const { getVehicles } = await import('../data/vehicleDatabase.js')
  const vehicles = getVehicles()
  const spec = mq.parseModelSpec(q, vehicles)
  if (!spec) return null
  const res = mq.modelAnswer(spec, vehicles)
  if (!res) return null
  const go = spec.mode === 'compare'
    ? { path: '/dms/compare?ids=' + encodeURIComponent(res.ids.join(',')), label: '⚖️ เปิดหน้าเปรียบเทียบเต็ม' }
    : { path: '/dms/vehicle-db?q=' + encodeURIComponent(res.query), label: '🚗 เปิดข้อมูลรุ่นนี้' }
  // (v1.0.1071) ถามราคารุ่นเดียว → ทำใบเสนอราคารุ่นนี้ได้ในแตะเดียว
  const go2 = spec.mode === 'info' && res.vehicleId ? { path: '/crm/quotation?vehicle=' + encodeURIComponent(res.vehicleId), label: '📄 ทำใบเสนอราคารุ่นนี้' } : undefined
  // (v1.0.2168) เทียบรุ่น → 📺 โชว์ลูกค้า ราคา + ค่างวดทุกรุ่นในจอเดียว
  let show
  if (spec.mode === 'compare' && res.ids?.length >= 2) {
    const cars = res.ids.map(id => vehicles.find(v => v.id === id)).filter(v => v && Number(v.price) > 0)
    if (cars.length >= 2) {
      const [{ compareShowCard }, { carLabel }] = await Promise.all([import('./showCustomer.js'), import('./carLabel.js')])
      show = compareShowCard(cars.map(v => ({ title: carLabel(v.brand, v.model, v.variant), price: v.price })), { downPct: 20, term: 72, rate: await showRate72(null, '-') })
    }
  }
  if (!show && spec.mode === 'info' && res.vehicleId) {
    const v = vehicles.find(x => x.id === res.vehicleId)
    if (v && Number(v.price) > 0) {
      const [{ modelShowCard }, { carLabel }] = await Promise.all([import('./showCustomer.js'), import('./carLabel.js')])
      show = modelShowCard({ title: carLabel(v.brand, v.model, v.variant), price: v.price, downPct: 20, term: 72, rate: await showRate72(null, carLabel(v.brand, v.model, v.variant)) })
    }
  }
  // (v1.0.2942) ถามราคา → เห็นแคมเปญที่ใช้ได้วันนี้ด้วย
  let promo = ''
  if (spec.mode === 'info' && res.vehicleId) {
    try {
      const [{ carPromo }, { carLabel }, { programs, today }] = await Promise.all([import('./promoQuestions.js'), import('./carLabel.js'), rateSources()]), v = vehicles.find(x => x.id === res.vehicleId)
      promo = carPromo(programs, { car: carLabel(v.brand, v.model), today }).text
    } catch { promo = '' }
  }
  return { text: res.text + (promo ? '\n' + promo : ''), next: res.next, copy: res.copy || undefined, go, go2, show }
}

// (v1.0.1056) "ทีมวันนี้เป็นไง / ใครมีนัดค้างเยอะสุด" → null ถ้าไม่ใช่ · คืน { text, next, go }
export async function loadTeamBrief(q, customersPromise) {
  const tm = await import('./teamBrief.js')
  if (!tm.isTeamQuestion(q)) return null
  const [{ listDocs }, { companyScopeFilters }, { followupWindowFilters }, { todayBangkok, dmy }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./customerFollowups.js'), import('./format.js')])
  const today = todayBangkok()
  const [customers, followups] = await Promise.all([
    customersPromise || visibleCustomersForCommands(),
    listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []),
  ])
  const st = tm.teamStats({ customers, followups, today })
  return { text: tm.teamBriefText(st, dmy(today)), next: tm.teamFollowUps(st), go: { path: '/crm/followup', label: '📞 เปิดหน้าติดตามลูกค้า' } }
}

// (v1.0.1513) คำสั่งที่เอ่ยชื่อลูกค้าชัดเจน ("มานะไม่สนใจแล้ว" / "มานะเป็น hot" / "ย้ายมานะให้วิภา") ต้องได้ปุ่ม ✅ ทำเลย
// ก่อนคำตอบสรุป (เดิมไปตอบรายการเสียดีล / รายชื่อ hot ทั้งร้าน) · คืน [] ถ้าไม่ใช่
// (v1.0.1528) + log: "มานะมาโชว์รูมแล้ว" / "มานะทดลองขับแล้ว" / "โทรหามานะแล้ว" (เดิมไปตอบรายการนัดโชว์รูม/ลองขับวันนี้)
const PRIORITY_CMDS = new Set(['claimreq', 'handoff', 'svcset', 'bkcar', 'bkgift', 'remind', 'appt', 'td', 'facts', 'lost', 'temp', 'assign', 'log', 'quote', 'linechat', 'tradein', 'open', 'revive', 'deliv'])
// (v1.0.2942) ถามเรื่องเดียวของลูกค้าที่มีจริง ("มาลีรายได้เท่าไหร่" / "ประกันมาลีหมดเมื่อไหร่") → ตอบเรื่องลูกค้าก่อนคำตอบภาพรวมร้าน
const CUST_FIRST = new Set(['job', 'nick', 'guar', 'insurance', 'td', 'visits', 'service', 'budget', 'address', 'email', 'birthday', 'line', 'source', 'rival', 'discreq', 'match', 'idexp', 'price', 'plate', 'seller', 'quote', 'delivery', 'svclast', 'booked', 'next', 'fin', 'vin', 'pay', 'appt'])
export async function askedOfCustomer(q, customersPromise) {
  const ask = (await import('./custAsk.js')).custAsk(q)
  if (!ask || !CUST_FIRST.has(ask.topic)) return false
  const { matchCustomers } = await import('./customerPick.js')
  return matchCustomers((await Promise.resolve(customersPromise).catch(() => [])) || [], ask.who, 1).length > 0
}

/** (v1.0.2957) "มาลีถามว่ามีสีขาวไหม" / "แนะนำรถให้มาลี" → { q: คำถามที่เติมรุ่น/งบของลูกค้าแล้ว } หรือ { tb: คำตอบ } · null = ไม่ใช่ */
export async function askedThrough(raw, customersPromise) {
  const ab = await import('./askedBy.js'), a = ab.askedBy(raw)
  if (!a) return null
  const { matchCustomers } = await import('./customerPick.js')
  const hits = matchCustomers((await Promise.resolve(customersPromise).catch(() => [])) || [], a.name, 8), same = hits.filter(c => [c.firstName, c.nickname].some(n => String(n || '').trim() === a.name))
  const c = hits.length === 1 ? hits[0] : same.length === 1 ? same[0] : null
  if (a.offer) {
    if (!c) return null
    const q = ab.offerQuestion(c)
    return q ? { q } : { tb: { text: ab.offerMissing(a.name), next: [] } }
  }
  if (await loadShopFaq(a.q).catch(() => null)) return { q: a.q }
  const q = ab.askedQuestion(a.q, { model: c?.interestedModel, name: a.name, booked: !!c?.bookingId && c.stage !== 'delivered' })
  return c || q !== a.q || /[A-Za-z]/.test(q) ? { q } : null
}

export async function priorityCommands(q, customersPromise) {
  if (/ไหม|มั้ย|มั๊ย|หรือเปล่า|หรือยัง|รึยัง|ใคร|บ้าง|กี่|[?？]/.test(String(q || ''))) return []
  if (await askedOfCustomer(q, customersPromise)) return [] // (v1.0.2942) "นิดทดลองขับเมื่อไหร่" = ถาม ไม่ใช่สั่งนัด
  const [{ parseLamiCommand }, { todayBangkok }] = await Promise.all([import('./lamiCommands.js'), import('./format.js')])
  const cmds = parseLamiCommand(q, (await customersPromise) || [], todayBangkok())
  // (v1.0.2872) "วิภาไม่พอใจ" / "วิภายังไม่ตัดสินใจ" = เล่าเรื่องลูกค้าคนนี้ → จดโน้ต ก่อนตอบภาพรวมทั้งร้าน
  if (cmds.length === 1 && cmds[0].story && ((await import('./salesPhrase.js')).isUnhappyStory(q) || /ตัดสินใจ/.test(q))) return cmds
  // (v1.0.2929) "ลีดใหม่ ปลา สนใจ S05" (ยังไม่มีเบอร์) = เพิ่มลูกค้า ไม่ใช่ถามรายชื่อ
  if (cmds.length === 1 && cmds[0].kind === 'lead' && cmds[0].name && /^ลีดใหม่\s+[ก-๙]{2,}/.test(q) && !/วันนี้|เมื่อวาน|เดือน|สัปดาห์|อาทิตย์|ปีนี้|ทั้งหมด|ที่/.test(q)) return cmds
  return cmds.length && cmds.every(c => PRIORITY_CMDS.has(c.kind)) ? cmds : []
}

// (v1.0.1035) "วันนี้ควรโทรหาใคร" → รายชื่อพร้อมปุ่มโทร (ลูกค้าที่ผู้ใช้เห็นเท่านั้น)
export async function loadCallListCommands(customersPromise) {
  const [{ listDocs }, { companyScopeFilters }, { followupWindowFilters }, { todayBangkok }, { callList, callListCommands }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./customerFollowups.js'), import('./format.js'), import('./callList.js')])
  const today = todayBangkok()
  const [customers, followups, vehicles, { modelKey }] = await Promise.all([
    customersPromise || visibleCustomersForCommands(),
    listDocs('followups', [...companyScopeFilters(), ...followupWindowFilters(today)], 'dueDate', 'asc', 2000).catch(() => []),
    listDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 1000).catch(() => []),
    import('./orderNeeds.js'),
  ])
  // (v1.0.1426) รถพร้อมขายแยกรุ่น → ลีดที่รุ่นมีรถพร้อมขายขึ้นก่อน + บอกในเหตุผล
  const readyByModel = new Map()
  vehicles.filter(v => v && !v.deleted && ['available', 'pdi'].includes(v.status)).forEach(v => { const k = modelKey(v); if (k) readyByModel.set(k, (readyByModel.get(k) || 0) + 1) })
  const cmds = callListCommands(callList({ customers, followups, today, readyByModel }))
  // (v1.0.1450) ต่อท้ายช่วงเวลาที่ลูกค้าคนนั้นเคยรับสาย (รับ ≥ 2 ครั้งช่วงเดียวกัน)
  try {
    const [logs, { customerBestBlock }] = await Promise.all([recentCallLogs(), import('./callTimes.js')])
    const byCust = new Map()
    for (const l of logs) if (l && l.customerId) (byCust.get(l.customerId) || byCust.set(l.customerId, []).get(l.customerId)).push(l)
    for (const c of cmds) { const b = c.customer?.id && byCust.has(c.customer.id) ? customerBestBlock(byCust.get(c.customer.id)) : ''; if (b) c.desc += ` · ⏰ มักรับสาย ${b}` }
  } catch { /* ไม่มีข้อมูลการโทร = ไม่ต่อท้าย */ }
  return cmds
}
// ผลการโทรล่าสุดทั้งร้าน — ใช้ทั้งรายชื่อที่ควรโทรและบรรทัดช่วงเวลา (ดึงครั้งเดียวต่อ 60 วิ)
let _callLogs = null
function recentCallLogs() {
  if (!_callLogs || Date.now() - _callLogs.t > 60000) {
    const p = Promise.all([import('../core/db.js'), import('../core/companyScope.js')]).then(([{ listDocs }, { companyScopeFilters }]) => listDocs('comm_logs', companyScopeFilters(), 'createdAt', 'desc', 3000))
    _callLogs = { t: Date.now(), p: p.catch(() => { _callLogs = null; return [] }) }
  }
  return _callLogs.p
}
// (v1.0.1437) บรรทัด "⏰ ช่วงที่ลูกค้ารับสายมากสุด" ต่อท้ายรายชื่อที่ควรโทร (ข้อมูลไม่พอ = '')
export async function loadCallTimeHint() {
  try {
    const [logs, { bestCallTimes, callTimeLine }] = await Promise.all([recentCallLogs(), import('./callTimes.js')])
    return callTimeLine(bestCallTimes(logs))
  } catch { return '' }
}
export function callListIntro(cmds) {
  return cmds.length ? `📞 วันนี้ควรโทร ${cmds.length} คนนี้ก่อน (เรียงจากเร่งด่วนที่สุด) — กดโทรได้เลย วางสายแล้วระบบถามผลให้บันทึก` : '🎉 วันนี้ไม่มีนัดค้างหรือลูกค้า Hot/Warm ที่เงียบนาน — ลองดูลูกค้าใหม่ในหน้า Lead'
}

// ลูกค้าที่ผู้ใช้คนนี้มองเห็น (ตามสิทธิ์เดียวกับหน้าแชท) — ใช้จับชื่อในคำสั่ง
export async function visibleCustomersForCommands() {
  const [{ listDocs }, { companyScopeFilters }, { getVisibilityScope, scopeIncludesRecord }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('../core/hierarchy.js')])
  const [rows, vis] = await Promise.all([
    listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => []),
    getVisibilityScope().catch(() => null),
  ])
  return rows.filter(c => !c.deleted && !!vis && (vis.unrestricted || vis.companyOnly || scopeIncludesRecord(vis, c.assignedTo, c)))
}

// (v1.0.2424) "วันหยุด" / "พรุ่งนี้ธนาคารหยุดไหม" → รายการวันหยุด 60 วัน (สูตรเดียวกับ LINE)
export async function loadHolidayAnswer(q) {
  const h = await import('../../workers/holidayHeadsUp.js')
  const [{ listDocs }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('./format.js')])
  const on = h.holidayDateAsk(q, todayBangkok()) // (v1.0.3320) "1/1 ร้านหยุดไหม" เหมือนในไลน์
  if (!on && !h.isHolidayQuestion(q)) return null
  const rows = await listDocs('holidays', [], 'date', 'asc', 500).catch(() => [])
  const yr = h.holidayYearOf(q, todayBangkok()) // (v1.0.3082) ถามเป็นปี → ทั้งปี + นับครบ 13 วัน
  return { text: on ? h.holidayDateText(rows, on) : yr ? h.holidayYearText(rows, yr) : h.holidayListText(rows, todayBangkok()), go: { path: '/settings/holidays', label: '📅 เปิดปฏิทินวันหยุด' } }
}

// (v1.0.2904) 🗂 บิลรอจ่าย / สัญญาใกล้หมด / ดีลองค์กร / รีวิวรอตอบ / ประชุมล่าสุด / Recall / ผลโฆษณา / ผู้สมัครงาน
export async function loadOfficeAnswer(q) {
  const o = await import('./officeAsk.js'), topic = o.officeAsk(q)
  if (!topic) return null
  const [{ listLive }, { companyScopeFilters }, { getState }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('../core/store.js'), import('./format.js')])
  const u = getState('user') || {}, T = o.OFFICE_TOPICS[topic]
  if (!o.officeAllowed(topic, getState('role') || u.role || '', u.extraGrants)) return { text: o.officeDeny(topic) }
  const SCOPED = ['customers', 'referrers', 'cashier_payments', 'purchase_orders', 'recall_campaigns', 'recall_campaign_vehicles', 'recruitment_applicants']
  const rows = await Promise.all(T.cols.map(c => listLive(c, SCOPED.includes(c) ? companyScopeFilters() : [], 'createdAt', 'desc', 1000).catch(() => null)))
  if (rows.every(r => r === null)) return { text: '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
  return { text: o.officeAnswer(topic, Object.fromEntries(T.cols.map((c, i) => [c, rows[i] || []])), { today: todayBangkok(), q }), go: { path: T.page, label: T.label } }
}

// (v1.0.2524) "ใครเอาใบเสนอร้านอื่นมาบ้าง" / "ใบเสนอคู่แข่ง" → ลูกค้าที่กำลังเทียบราคา (30 วัน) ยังไม่มีใบเสนอของเรา (สูตรเดียวกับ LINE)
// เซลส์: เฉพาะลูกค้าที่ตัวเองเห็น หรือเอกสารที่ตัวเองส่ง · ผู้จัดการ/เจ้าของ: ทั้งหมด + ชื่อเซลส์
export async function loadRivalAnswer(q, custPromise) {
  const qq = await import('./quoteQuestions.js')
  if (!qq.isRivalListQuestion(q)) return null
  const [{ listDocs }, { companyScopeFilters }, { todayBangkok }, { isManagerRole }, { myName }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./format.js'), import('./managerRole.js'), import('./myName.js')])
  const [docs, quotes, custs] = await Promise.all([
    listDocs('ai_documents', [...companyScopeFilters(), ['category', '==', 'rival_quote']], 'createdAt', 'desc', 300).catch(() => []),
    listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500).catch(() => []),
    Promise.resolve(custPromise).then(r => r || []).catch(() => []),
  ])
  const today = todayBangkok(), boss = isManagerRole(), me = String(myName('')).replace(/\s+/g, '')
  const keep = x => boss || x.c || (me && String(x.by || '').replace(/\s+/g, '') === me)
  const live = (docs || []).filter(d => d && !d.deleted && d.category === 'rival_quote')
  const all = qq.rivalNeedQuote(live, [], custs, today, { days: 30, limit: 500 }).filter(keep)
  const need = qq.rivalNeedQuote(live, (quotes || []).filter(x => x && !x.deleted), custs, today, { days: 30, limit: 500 }).filter(keep)
  return { text: qq.rivalListText(all, need, { isOwner: boss }), go: { path: '/crm/my-day', label: '📋 เปิดงานวันนี้' } }
}

// (v1.0.2689) "โปรคู่แข่ง" / "คู่แข่งมีโปรอะไร" → โปรยี่ห้ออื่นที่ยังไม่หมด (จากโปสเตอร์ที่โยนให้ AI อ่าน)
export async function loadRivalPromoAnswer(q) {
  const dr = await import('./docReader.js')
  if (!dr.isRivalPromoQuestion(q)) return null
  const [{ listDocs }, { companyScopeFilters }, { todayBangkok }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./format.js')])
  const docs = await listDocs('ai_documents', [...companyScopeFilters(), ['category', '==', 'rival_promo']], 'createdAt', 'desc', 100).catch(() => [])
  return { text: dr.rivalPromoText(dr.rivalPromoList(docs, todayBangkok(), { max: 60 }), dr.rivalPromoBrand(q)), go: { path: '/ai/doc-reader', label: '📥 โยนโปสเตอร์คู่แข่งเพิ่ม' } }
}

// (v1.0.2546) "ใครเปิดใบเสนอบ้าง" → ลูกค้าที่เปิดลิงก์ใบเสนอ (3 วัน) / กดปุ่มตอบ (7 วัน) ยังไม่จอง (สูตรเดียวกับ LINE)
export async function loadQuoteViewsAnswer(q) {
  const qs = await import('./quoteShare.js')
  const unseen = qs.isQuoteUnseenQuestion(q)
  if (!unseen && !qs.isQuoteViewsQuestion(q)) return null
  const [{ listDocs }, { companyScopeFilters }, { isManagerRole }, { myName }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./managerRole.js'), import('./myName.js')])
  const rows = await listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500).catch(() => [])
  const boss = isManagerRole(), me = String(myName('')).replace(/\s+/g, '')
  const mine = (rows || []).filter(r => r && !r.deleted && (boss || (me && String(r.salesperson || '').replace(/\s+/g, '') === me)))
  if (unseen) return { text: qs.unseenQuotesText(mine, Date.now(), { who: boss }), go: { path: '/crm/quotation', label: '📄 เปิดใบเสนอราคา' } }
  const list = qs.viewedQuotesToChase(mine, Date.now(), { hours: 72, replyDays: 7 })
  const text = list.length
    ? [`👀 ลูกค้าเปิดใบเสนอ/กดปุ่มตอบ ยังไม่จอง ${list.length} ราย — โทรตอนนี้ กำลังสนใจ`, ...list.slice(0, 12).map((x, i) => `${i + 1}. ${qs.viewedQuoteLine(x)}${boss && x.q.salesperson ? ` · 👤 ${x.q.salesperson}` : ''}`)].join('\n')
    : '👀 3 วันนี้ยังไม่มีลูกค้าเปิดลิงก์ใบเสนอ\n💡 เปิดใบเสนอราคา กด 🔗 ลิงก์ให้ลูกค้า — ลูกค้าเปิดเมื่อไหร่ LINE แจ้งทันที'
  return { text, go: { path: list.length ? '/crm/my-day' : '/crm/quotation', label: list.length ? '📋 เปิดงานวันนี้' : '📄 เปิดใบเสนอราคา' } }
}

// (v1.0.2565) LAMI/ค้นหา: "ลิงก์ใบเสนอ วิภา" / "ลิงก์ติดตามรถ 0812345678" → ลิงก์ให้ลูกค้า (ยังไม่มีรหัส = สร้างให้) + ปุ่มคัดลอกข้อความ
// เซลส์: ของตัวเอง · ผู้จัดการ: ทุกใบ — เหมือนคำสั่งใน LINE
// (v1.0.2916) 🧠 คำตอบของร้าน: "สอน: คำถาม = คำตอบ" · คำถามที่ร้านตอบไว้แล้ว → ตอบตามนั้นก่อนเรื่องอื่น
// (v1.0.3272) ค่าที่ร้านตั้งเอง · ราคาล้างรถ · จุดคุ้มทุน · สัดส่วนรถไฟฟ้า · สมาชิกและแต้ม
export async function loadShopAsk(q, raw = q) {
  const ra = await import('./reportAsk.js'), rep = ra.reportAsk(raw) || ra.reportAsk(q) // ตัวแปลงคำถามย่อ "แยกตามรุ่น" เป็นคำถามอื่น จึงดูคำเดิมก่อน
  if (rep) return (await import('./reportLoad.js')).reportAnswer(rep) // (v1.0.3320) "ยอดขายแยกตามรุ่นปีนี้"
  const sa = await import('./shopAsk.js')
  const a = sa.shopAsk(q)
  const go = (path, label) => ({ path, label })
  if (!a) {
    const ma = await import('./moneyAsk.js'), m = ma.moneyAsk(q)
    if (!m) { const h = (await import('./houseAsk.js')).houseAsk(q); return h ? (await import('./houseLoad.js')).houseAnswer(h) : null }
    const [{ listLive, listDocs, readDoc }, { companyScopeFilters }, { getVisibilityScope }, { todayBangkok, monthBangkok }] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('../core/hierarchy.js'), import('./format.js')])
    const f = companyScopeFilters(), v = await getVisibilityScope().catch(() => null), ym = monthBangkok(m.prev ? -1 : 0)
    if (m.kind === 'consign') return { text: ma.consignText(await listLive('consignments', f, 'start', 'desc', 500), todayBangkok(), { money: !!(v?.unrestricted || v?.companyOnly) }), next: [], go: go('/dms/consignment', '🤝 เปิดรถฝากขาย') }
    if (m.kind === 'rewards') return { text: ma.rewardText(await listLive('reward_redemptions', [], 'createdAt', 'desc', 500)), next: [], go: go('/gamification/rewards', '🎁 เปิดร้านแลกของรางวัล') }
    if (m.kind === 'province') {
      const pb = await import('./provinceBook.js'), rows = await listLive('bookings', f, 'createdAt', 'desc', 5000)
      return { text: ma.provinceText(pb.provinceRows(rows), pb.buyerCount(rows)), next: ['ลูกค้ามาจากช่องทางไหนเยอะสุด'], go: go('/crm/map', '🗺 เปิดแผนที่ลูกค้า') }
    }
    if (!v || !(v.unrestricted || v.companyOnly)) return { text: '🔒 ตัวเลขเงินของร้านดูได้เฉพาะผู้จัดการและเจ้าของ', next: [] }
    if (m.kind === 'washq') return { text: ma.washText(await listLive('wash_queue', [], 'startTime', 'desc', 500), (await import('./washPrices.js')).WASH_SERVICES, todayBangkok()), next: [], go: go('/service/wash', '🚿 เปิดคิวล้างรถ') }
    if (m.kind === 'paytype') return { text: ma.payTypeText(await listLive('bookings', f, 'createdAt', 'desc', 5000), todayBangkok().slice(0, 4)), next: ['ไฟแนนซ์เจ้าไหนอนุมัติเยอะสุด'], go: go('/crm/bookings', '📝 เปิดใบจอง') }
    if (m.kind === 'partner') return { text: ma.partnerText(await listLive('partner_commissions', f, 'date', 'desc', 1000)), next: [], go: go('/b2b/partner-commission', '🤝 เปิดค่าแนะนำพาร์ทเนอร์') }
    if (m.kind === 'position') return { text: (await import('./shopPosition.js')).positionText(await (await import('./positionLoad.js')).loadPosition()), next: ['ใครค้างเงินร้านบ้าง', 'เงินที่ต้องจ่ายข้างหน้า'], go: go('/finance/pl?view=position', '🏦 เปิดฐานะร้านวันนี้') }
    if (m.kind === 'owed') {
      const [o, dl, { debtSummary }] = await Promise.all([import('./owedLoad.js').then(x => x.loadOwed()), import('./debtLoad.js').then(x => x.loadDebts()), import('./debtRows.js')]), s = debtSummary(dl, todayBangkok())
      return { text: ma.owedText(o, { n: s.n, sum: s.total }), next: ['เงินที่ต้องจ่ายข้างหน้า'], go: go('/finance/debt', '💳 เปิดหน้าลูกหนี้') }
    }
    if (m.kind === 'dup') return { text: ma.dupText(await (await import('./moneyLoad.js')).loadMoney(['claims', 'petty', 'approvals', 'manual']), ym), next: ['เงินที่ต้องจ่ายข้างหน้า'], go: go('/finance/monthly-close', '📅 เปิดหน้าปิดงบ') }
    if (m.kind === 'vatcheck') {
      const [{ getSalesData }, { vatChecks }] = await Promise.all([import('../core/db.js'), import('./taxFigures.js')])
      const [sales, pos, used] = await Promise.all([getSalesData(), import('./billLoad.js').then(m => m.loadPurchases()), listLive('used_cars', [], 'date', 'desc', 2000).catch(() => [])])
      return { text: ma.vatCheckText(vatChecks({ sales: sales.filter(x => x.delivered), pos, all: sales, used }, ym), ym), next: ['ภาษีขายเดือนก่อน'], go: go('/finance/vat', '🧾 เปิดหน้าภาษีมูลค่าเพิ่ม') }
    }
    const [{ loadMoney }, mb] = await Promise.all([import('./moneyLoad.js'), import('./moneyBook.js')]), d = await loadMoney()
    if (m.kind === 'ahead') {
      const [tr, { payoffBills }, { payables }, po, { cashAhead }, { isOpenInvoice, invoiceLeft }, set, pr, inv] = await Promise.all([listLive('trade_ins', f, 'date', 'desc', 2000).catch(() => []), import('./tradeClear.js'), import('./payables.js'), import('./billLoad.js').then(m => m.loadPurchases()).catch(() => []), import('./cashAhead.js'), import('./cashierFlow.js'), readDoc('finance_settings', 'cash_flow').catch(() => null), readDoc('settings', 'payroll').catch(() => null), listLive('invoices', f, 'date', 'desc', 1000).catch(() => [])])
      const today = todayBangkok(), days = +(/(60|90)\s*วัน/.exec(q)?.[1] || (/เดือนหน้า/.test(q) ? 60 : 30))
      const a = cashAhead(d, { today, days, payDay: pr?.payDay || 'last', balance: mb.balanceAt(mb.moneyRows(d), set, today), invoices: inv.filter(isOpenInvoice).map(i => ({ due: i.dueDate || '', left: invoiceLeft(i) })), bills: [...payables(po, today).rows, ...payoffBills(tr, today)] })
      return { text: ma.aheadText(a, days, d.missing), next: ['มีจ่ายซ้ำไหม', 'เงินเข้าเงินออกเดือนนี้เท่าไหร่'], go: go('/finance/cashflow', '💸 เปิดกระแสเงินสด') }
    }
    if (m.kind === 'cash') {
      const [{ CASH_LABEL }, set] = await Promise.all([import('./cashForm.js'), readDoc('finance_settings', 'cash_flow').catch(() => null)]), rows = mb.moneyRows(d)
      return { text: ma.cashText({ rows, ym, balance: mb.balanceAt(rows, set, todayBangkok()), startDate: set?.startDate, missing: d.missing, label: CASH_LABEL }), next: ['กำไรเดือนนี้เท่าไหร่', 'วันนี้รับเงินเท่าไหร่'], go: go('/finance/cashflow', '💸 เปิดกระแสเงินสด') }
    }
    const [{ monthCloseChecks }, closings, ev] = await Promise.all([import('./monthCloseChecks.js'), listLive('financial_closings', f, 'period', 'desc', 100).catch(() => []), listDocs('compliance_events', f, 'dueDate', 'asc', 500).catch(() => [])])
    const left = monthCloseChecks({ month: ym, payroll: d.payroll, claims: d.claims, done: ev.filter(e => !e.deleted && e.status === 'done' && e.key).map(e => e.key) }).items.filter(c => !c.ok)
    return { text: ma.closeText({ ym, p: mb.profitOf(d, ym), closed: closings.find(c => c.period === ym), left }), next: ['เงินเข้าเงินออกเดือนนี้เท่าไหร่'], go: go('/finance/monthly-close', '📅 เปิดหน้าปิดงบ') }
  }
  if (a.kind === 'setting') return { text: sa.settingText(a.hit), next: [], go: go(a.hit.path, `เปิดหน้า${a.hit.label}`) }
  if (a.kind === 'setup') {
    const { loadShopSetup } = await import('./shopSetupLoad.js')
    const rows = sa.shopSetup(await loadShopSetup()), first = rows.find(r => r.state === 'todo')
    return { text: sa.setupText(rows), next: [], ...(first ? { go: go(first.path, `เปิดหน้า${first.label}`) } : {}) }
  }
  if (a.kind === 'wash') {
    const w = await import('./washPrices.js')
    return { text: sa.washText(w.WASH_SERVICES, await w.loadWashPrices()), next: [], go: go('/service/wash', '🚿 เปิดคิวล้างรถ') }
  }
  if (a.kind === 'referral') return { text: sa.referralText(await (await import('./referralTiers.js')).loadRefTiers()), next: ['ใครแนะนำลูกค้าเยอะสุด'], go: go('/crm/referral', '🤝 เปิดหน้าแนะนำเพื่อน') }
  if (a.kind === 'pace') {
    const [{ listDocs }, { companyScopeFilters }, { todayBangkok }, ps] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./format.js'), import('./priceSignals.js')])
    const f = companyScopeFilters(), [cars, books] = await Promise.all([listDocs('vehicles', f, 'arrivedAt', 'desc', 1000), listDocs('bookings', f, 'createdAt', 'desc', 2000)])
    return { text: ps.paceText(ps.paceRows(cars, books, todayBangkok()), a), next: ['รุ่นไหนค้างสต็อกนานสุด'], go: go('/dms/pricelist', '💰 ตารางราคารถ') }
  }
  if (a.kind === 'care') {
    const [{ loadCare }, { careText }] = await Promise.all([import('./careLoad.js'), import('./careSignals.js')]), c = await loadCare()
    return { text: careText(c.rows, { only: a.only, noJobs: c.noJobs }), next: a.only ? ['ลูกค้าเก่าคนไหนควรดูแล'] : ['ลูกค้าเก่าคนไหนไม่ได้เข้าศูนย์นาน'], go: go('/crm/churn', '🤝 เปิดลูกค้าเก่าที่ควรดูแล') }
  }
  if (a.kind === 'tech') {
    const [{ listLive }, { companyScopeFilters }, { monthBangkok }, tf] = await Promise.all([import('../core/db.js'), import('../core/companyScope.js'), import('./format.js'), import('./techFacts.js')])
    const [jobs, csat] = await Promise.all([listLive('job_cards', companyScopeFilters(), 'createdAt', 'desc', 3000), listLive('csat', [], 'date', 'desc', 2000).catch(() => [])])
    return { text: tf.techText(tf.techFacts(jobs, csat, monthBangkok(a.prev ? -1 : 0)), a.prev ? 'เดือนก่อน' : 'เดือนนี้', { back: a.back }), next: a.back ? ['ผลงานช่างเดือนนี้'] : ['รถกลับมาซ่อมซ้ำมีกี่คัน'], go: go('/service/tech-kpi', '🔧 เปิดผลงานช่าง') }
  }
  const vis = await (await import('../core/hierarchy.js')).getVisibilityScope().catch(() => null)
  if (!vis) return null
  if (a.kind === 'breakeven') {
    if (!(vis.unrestricted || vis.companyOnly)) return { text: '🔒 จุดคุ้มทุนของโชว์รูมดูได้เฉพาะผู้จัดการและเจ้าของ', next: [] }
    return { text: sa.breakEvenText(await (await import('./breakEvenLoad.js')).loadBreakEvenFacts()), next: ['กำไรเดือนนี้เท่าไหร่'], go: go('/finance/breakeven', '⚖️ เปิดหน้าจุดคุ้มทุน') }
  }
  if (a.kind === 'evmix') {
    const [{ getSoldData }, vd, { fuelMix }, { monthBangkok }, { scopeIncludesRecord }] = await Promise.all([import('../core/db.js'), import('../data/vehicleDatabase.js'), import('./fuelMix.js'), import('./format.js'), import('../core/hierarchy.js')])
    await vd.loadVehicleOverrides().catch(() => {})
    const sold = (await getSoldData()).filter(s => scopeIncludesRecord(vis, s.salesName, s))
    return { text: sa.evMixText(fuelMix(sold, vd.getVehicles(), Array.from({ length: 6 }, (_, i) => monthBangkok(i - 5)))), next: ['รุ่นไหนขายดีสุด'], go: go('/analytics/ev-adoption', '🔋 เปิดหน้าสัดส่วนรถไฟฟ้า') }
  }
  const [{ loadClub }, { clubMembers }] = await Promise.all([import('./clubLoad.js'), import('./club.js')])
  const d = await loadClub(), members = clubMembers(d.values, d.ledger, d.care, d.club)
  return { text: a.kind === 'points' ? sa.pointsText(a.who, members, d.club) : sa.clubText(members, d.club), next: [], go: go('/crm/loyalty', '👥 เปิดหน้าสมาชิกลูกค้า') }
}

export async function loadShopFaq(q) {
  const f = await import('./shopFaq.js')
  const teach = f.parseTeach(q), list = !teach && f.isFaqListAsk(q)
  if (!teach && !list && !f.isShopQuestion(q)) return null
  const db = await import('../core/db.js')
  const got = await db.listDocs('kb_articles', [], 'views', 'desc', 1000).catch(() => null), rows = (got || []).filter(a => a && !a.deleted)
  if (list) return { text: f.faqOpenText(f.faqOpen(rows)), next: [], go: { label: '📚 ใส่คำตอบทีเดียวหลายข้อ', path: '/training/knowledge' } }
  if (!teach) {
    const hit = f.faqMatch(rows, q, { today: (await import('./format.js')).todayBangkok() })
    if (hit) return { text: f.faqReply(hit), next: [], copy: String(hit.content || hit.excerpt || '').trim() }
    const miss = got && f.faqUnanswered(q) // (v1.0.2935) ยังไม่มีคำตอบของร้าน = บอกตรงๆ ไม่ให้ AI เดา
    return miss ? { text: f.faqUnansweredText(miss, (await import('./managerRole.js')).isManagerRole()), next: [], go: { label: '📚 คำตอบของร้าน', path: '/training/knowledge' } } : null
  }
  const [{ isManagerRole }, { myName }] = await Promise.all([import('./managerRole.js'), import('./myName.js')])
  if (!isManagerRole()) return { text: 'ℹ️ คำตอบของร้านให้เจ้าของหรือผู้จัดการเป็นคนใส่ครับ', next: [] }
  const old = f.faqMatch(rows, teach.q, { min: 0.9 }), row = f.faqRow(teach.q, teach.a, myName(), new Date().toISOString())
  try {
    if (old) await db.updateDocData('kb_articles', old.id, { content: row.content, excerpt: row.excerpt, updated: row.updated })
    else await db.createDoc('kb_articles', row)
  } catch { return { text: '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ', next: [] } }
  return { text: `🧠 ${old ? 'แก้คำตอบแล้ว' : 'จำแล้ว'}: ${old ? old.title : row.title}\n➡️ ${row.content}${old ? `\n(เดิม: ${String(old.content || old.excerpt || '').slice(0, 200)})` : ''}\n\nทีมถามใน LINE หรือ LAMI จะได้คำตอบนี้ทันที`, next: [], go: { label: '📚 คำถามที่ยังไม่มีคำตอบ', path: '/training/knowledge' } }
}

export async function loadShareLinkAnswer(q, { create = true } = {}) {
  const [qs, bs] = await Promise.all([import('./quoteShare.js'), import('./bookingShare.js')])
  // (v1.0.2877) "ข้อความนัดรับรถ วิภา" / "รถวิภามาถึงแล้ว" → ข้อความพร้อมส่งลูกค้า (เหมือนใน LINE)
  const qc = qs.parseQuoteLinkCmd(q), here = qc ? null : bs.parseCarHereCmd(q), dm = qc || here ? null : bs.parseDeliveryMsgCmd(q)
  const tc = qc ? null : here || dm || bs.parseTrackLinkCmd(q)
  if (!qc && !tc) return null
  const [{ listDocs, updateDocData }, { companyScopeFilters }, { isManagerRole }, { myName }] = await Promise.all([
    import('../core/db.js'), import('../core/companyScope.js'), import('./managerRole.js'), import('./myName.js')])
  const boss = isManagerRole(), me = String(myName('')).replace(/\s+/g, '')
  const isMine = n => boss || (me && String(n || '').replace(/\s+/g, '') === me)
  if (qc) {
    const { pickQuoteForResult } = await import('./quoteResultCmd.js')
    const rows = (await listDocs('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500).catch(() => [])).filter(r => r && isMine(r.salesperson))
    const hits = pickQuoteForResult(rows, qc.q)
    if (!hits.length) return { text: `🔍 ไม่พบใบเสนอราคาที่ยังเปิดอยู่ของ "${qc.q}"${boss ? '' : ' (เฉพาะของคุณ)'} — ลองพิมพ์ชื่อเต็มหรือเบอร์`, go: { path: '/crm/quotation', label: '📄 เปิดใบเสนอราคา' } }
    const names = [...new Set(hits.map(r => String(r.customerName || '').trim()))]
    if (names.length > 1) return { text: `🔍 "${qc.q}" ตรงกับลูกค้า ${names.length} คน: ${names.slice(0, 5).join(', ')} — พิมพ์ชื่อเต็มหรือเบอร์` }
    const x = hits[0]
    let tok = x.shareToken
    if (!qs.validShareToken(tok)) {
      if (!create) return { text: `🔗 ลิงก์ใบเสนอราคา ${String(x.customerName || '').trim()}\nกด Enter ให้ LAMI สร้างลิงก์ส่งลูกค้า` }
      tok = qs.newShareToken()
      try { await updateDocData('quotations', x.id, { shareToken: tok, shareAt: new Date().toISOString() }) } catch { return { text: '⚠️ สร้างลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง' } }
    }
    const url = qs.quoteShareUrl(tok)
    return { text: `🔗 ลิงก์ใบเสนอราคา ${String(x.customerName || '').trim()}${x.vehicleLabel ? ' · ' + String(x.vehicleLabel).trim() : ''}\n${qs.quoteViewBadge(x) || 'ลูกค้ายังไม่เคยเปิดลิงก์'}\n${url}\n💡 กด 📋 คัดลอกส่งลูกค้า แล้ววางใน LINE — ลูกค้าเปิดเมื่อไหร่แจ้งเตือนทันที`, copy: qs.quoteShareMessage(x, url), go: { path: '/crm/quotation?open=' + encodeURIComponent(x.id), label: '📄 เปิดใบเสนอ' } }
  }
  const rows = (await listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 5000).catch(() => [])).filter(r => r && isMine(r.salesName))
  let found = bs.pickBookingsForTrack(rows, tc.q)
  if (!found.length) found = bs.bookingsViaCustomer(rows, await visibleCustomersForCommands().catch(() => []), tc.q)
  const hits = found.filter(b => !(here || dm) || b.status !== 'ส่งมอบแล้ว')
  if (!hits.length) return { text: `🔍 ไม่พบใบจองของ "${tc.q}"${boss ? '' : ' (เฉพาะของคุณ)'} — ลองพิมพ์เลขใบจองหรือเบอร์`, go: { path: '/crm/bookings', label: '📝 เปิดใบจอง' } }
  const names = [...new Set(hits.map(r => String(r.custName || '').trim()))]
  if (names.length > 1) return { text: `🔍 "${tc.q}" ตรงกับ ${names.length} คน: ${names.slice(0, 5).join(', ')} — พิมพ์ชื่อเต็ม เบอร์ หรือเลขใบจอง` }
  const b = hits[0]
  let tok = b.shareToken
  if (!qs.validShareToken(tok)) {
    if (!create && !here && !dm) return { text: `📦 ลิงก์ติดตามรถ ${String(b.custName || '').trim()}\nกด Enter ให้ LAMI สร้างลิงก์ส่งลูกค้า` }
    tok = create ? qs.newShareToken() : ''
    if (create) try { await updateDocData('bookings', b.id, { shareToken: tok, shareAt: new Date().toISOString() }) } catch { if (!here && !dm) return { text: '⚠️ สร้างลิงก์ไม่สำเร็จ ลองใหม่อีกครั้ง' }; tok = '' }
  }
  if (here || dm) {
    const who = `${String(b.custName || '').trim()}${b.bookingNo ? ' · ' + b.bookingNo : ''}`, open = '/crm/bookings?id=' + encodeURIComponent(b.id)
    if (dm && !/^\d{4}-\d{2}-\d{2}/.test(String(b.deliveryDate || ''))) return { text: `📅 ใบจอง ${who} ยังไม่มีวันนัดส่งมอบ — ลงวันก่อน แล้วพิมพ์คำสั่งนี้อีกครั้ง`, go: { path: open, label: '📝 เปิดใบจอง' } }
    const msg = here ? bs.carHereText({ ...b, shareToken: tok }) : bs.deliveryConfirmText({ ...b, shareToken: tok })
    return { text: `${here ? '🚗 ข้อความแจ้งว่ารถถึงแล้ว' : '🚗 ข้อความยืนยันนัดรับรถ'} ${who}\nกด 📋 คัดลอก แล้ววางส่งลูกค้า\n\n${msg}`, copy: msg,
      go: here && b.status !== 'รอส่งมอบ' && b.status !== 'ตัดตัวเลขรอส่งมอบ' ? { path: open + '&status=' + encodeURIComponent('รอส่งมอบ'), label: '🚗 เปลี่ยนใบจองเป็น "รอส่งมอบ"' } : { path: open, label: '📝 เปิดใบจอง' } }
  }
  const url = bs.bookingTrackUrl(tok)
  return { text: `📦 ลิงก์ติดตามรถ ${String(b.custName || '').trim()}${b.bookingNo ? ' · ' + b.bookingNo : ''} · ${String(b.status || '').trim()}\n${Number(b.shareViews) > 0 ? `👀 ลูกค้าเปิดดูแล้ว ${Number(b.shareViews)} ครั้ง` : 'ลูกค้ายังไม่เคยเปิดลิงก์'}\n${url}`, copy: bs.bookingShareMessage(b, url), go: { path: '/crm/bookings?id=' + encodeURIComponent(b.id), label: '📝 เปิดใบจอง' } }
}
