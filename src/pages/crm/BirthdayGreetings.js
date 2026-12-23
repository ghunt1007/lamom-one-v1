/**
 * Birthday & Anniversary — วันเกิดและวันครบรอบลูกค้า
 * Route: /crm/birthdays
 */
import { mineRows } from '../../utils/sellerView.js'
import { formatDate, todayBangkok } from '../../utils/format.js'
import { addDays } from '../../utils/aheadBrief.js'
import { nextAnniversary } from '../../utils/anniversary.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { loadContactPrefs, splitByConsent, phoneKey } from '../../utils/marketingOptOut.js'
import { sendToCustomer } from '../../utils/customerSend.js'
import { showToast } from '../../core/store.js'
import { getSalesData, listDocs, createDoc } from '../../core/db.js'
import { companyScopeFilters, myEffectiveCompanyId } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { callLink } from '../../utils/callLink.js'
import { kpi } from '../../utils/kpiCard.js'

// วันตามเวลาไทย (เดิมใช้ toISOString = เวลา UTC ทำให้ช่วง 00:00–07:00 ได้วันของเมื่อวาน)
function dayInMonth(offsetDays) {
  const iso = addDays(todayBangkok(), offsetDays)
  return { day: +iso.slice(8, 10), month: +iso.slice(5, 7), iso }
}

const EVENT_TYPES = {
  birthday:    { label: 'วันเกิด', color: 'warning', icon: '🎂' },
  anniversary: { label: 'ครบรอบซื้อรถ', color: 'primary', icon: '🚗' },
}

const t0 = dayInMonth(0), t1 = dayInMonth(1), t3 = dayInMonth(3), t7 = dayInMonth(7), t14 = dayInMonth(14)

const DEMO_EVENTS = [] // (2026-11-02) เอาข้อมูลสมมติออก — ไม่มีข้อมูลจริงให้โชว์ว่าง ไม่ใช่ตัวเลขปลอม

const GREETING_TEMPLATES = {
  // (v1.0.1275) เดิมสัญญาส่วนลด 10% / เช็คระยะฟรี ในข้อความที่ส่งจริงทุกคน ทั้งที่ร้านอาจไม่มีโปรนี้ — ข้อความกลางๆ
  // ถ้ามีโปรจริง เพิ่มเองได้ในหน้าต่างส่งรายคน
  birthday: 'สุขสันต์วันเกิดค่ะคุณ[ชื่อ] 🎂 ขอให้มีความสุขมากๆ สุขภาพแข็งแรง เดินทางปลอดภัยตลอดปี — จากทีมงานที่ดูแลรถของคุณ',
  anniversary: 'ครบรอบ [ปี] ปีกับ [รุ่นรถ] แล้วนะคะ 🚗 ขอบคุณที่ไว้วางใจให้เราดูแล มีอะไรให้ช่วยเรื่องรถ ทักมาได้ตลอดค่ะ',
}

export default async function BirthdayGreetingsPage(container) {
  const myGen = container.__routerGen
  let events = DEMO_EVENTS.map(e => ({ ...e }))
  let dataSource = 'demo'

  try {
    const sales = await mineRows(getSalesData().catch(() => []), 'salesName')
    if (container.__routerGen !== myGen) return
    const delivered = sales.filter(s => s.status === 'ส่งมอบแล้ว' || s.status === 'delivered')
    // แสดงเฉพาะวันครบรอบจากใบจองจริงเมื่อมีจริง — ห้ามเอา DEMO_EVENTS มาปนกับข้อมูลจริง
    // (ครบรอบซื้อรถจากวันที่ส่งมอบจริง · วันเกิดมาจาก customers.birthDate ด้านล่าง (v1.0.2640)
    // DEMO_EVENTS ใช้เป็นตัวอย่างก็ต่อเมื่อยังไม่มีใบจองที่ส่งมอบแล้วเลย)
    if (delivered.length) {
      // เช็คว่าครบรอบปีนี้ของลูกค้าคนนี้ ส่งไปแล้วจริงหรือยัง (greeting_sends) — เดิมเป็น sent:false
      // ในหน่วยความจำเฉยๆ รีเฟรชหน้าแล้วหายหมด ไม่รู้เลยว่าส่งไปแล้วหรือยัง
      const sentLog = await listDocs('greeting_sends', companyScopeFilters(), 'sentAt', 'desc', 1000).catch(() => [])
      const sentKey = (name, date) => `${name}|${date}`
      const sentSet = new Set(sentLog.map(l => sentKey(l.customer, l.eventDate)))
      events = delivered.map((s, i) => {
        const delivDate = s.deliveryDate || s.bookingDate || ''
        // ครบรอบ "รอบถัดไป" — เดิมใช้วันครบรอบของปีนี้เสมอ รอบที่ผ่านไปแล้วและรถที่เพิ่งส่งมอบ (ครบ 0 ปี)
        // จึงไปโผล่ในกลุ่ม "ภายใน 7 วัน" ชวนให้ส่งคำอวยพรผิดคน
        const next = nextAnniversary(delivDate, t0.iso)
        if (!next) return null
        const yearsAgo = next.years, annivDate = next.date
        const customer = s.customerName || s.custName || 'ลูกค้า'
        const already = sentLog.find(l => l.customer === customer && l.eventDate === annivDate)
        return {
          id: `LV${i+1}`, customer,
          phone: s.phone || '', type: 'anniversary', date: annivDate,
          model: s.model || '', sent: sentSet.has(sentKey(customer, annivDate)), channel: already?.channel || 'SMS',
          note: `ครบ ${yearsAgo} ปี`,
        }
      }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date))
      dataSource = 'live'
    }
    // (v1.0.2640) วันเกิดจริงจากแฟ้มลูกค้า (เก็บจากบัตรประชาชนที่โยนให้ AI อ่าน) — 60 วันข้างหน้า
    const custs = (await mineRows(listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 5000).catch(() => []), 'assignedTo')).filter(c => c && !c.deleted && /^\d{4}-\d{2}-\d{2}$/.test(String(c.birthDate || '')))
    if (container.__routerGen !== myGen) return
    if (custs.length) {
      const sentLog = await listDocs('greeting_sends', companyScopeFilters(), 'sentAt', 'desc', 1000).catch(() => [])
      const until = addDays(t0.iso, 60)
      const bdays = custs.map((c, i) => {
        const nb = nextAnniversary(c.birthDate, t0.iso)
        if (!nb || nb.date > until) return null
        const customer = [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.name || 'ลูกค้า'
        const done = sentLog.find(l => l.customer === customer && l.eventDate === nb.date)
        return { id: `BD${i + 1}`, customer, phone: c.phone || '', type: 'birthday', date: nb.date, model: c.interestedModel || '', sent: !!done, channel: done?.channel || 'SMS', note: '' }
      }).filter(Boolean)
      if (bdays.length) {
        events = (dataSource === 'live' ? events : []).concat(bdays).sort((a, b) => a.date.localeCompare(b.date))
        dataSource = 'live'
      }
    }
  } catch {}

  function groupOf(e) {
    if (e.date === t0.iso) return 'today'
    if (e.date <= t7.iso) return 'week'
    return 'later'
  }

  function renderPage() {
    const today = events.filter(e => groupOf(e) === 'today')
    const thisWeek = events.filter(e => groupOf(e) === 'week')
    const later = events.filter(e => groupOf(e) === 'later')
    const unsentToday = today.filter(e => !e.sent).length

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">🎂 วันเกิด & วันครบรอบลูกค้า</div>
            <div class="page-subtitle">ส่งคำอวยพร — รักษาความสัมพันธ์ลูกค้า${dataSource === 'live' ? ' <span style="color:var(--success);font-size:0.75rem">● ข้อมูลจริง: ครบรอบจากใบจอง + วันเกิดจากแฟ้มลูกค้า</span>' : ' <span style="color:var(--warning);font-size:0.75rem">● ยังไม่มีใบจองที่ส่งมอบแล้ว</span>'}</div>
          </div>
          <div class="page-actions">
            ${unsentToday > 0 ? `<button class="btn btn-primary" id="send-all-btn">📤 ส่งทั้งหมดวันนี้ (${unsentToday})</button>` : ''}
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
          ${kpi('🎉 วันนี้', today.length + ' ราย', today.length > 0 ? 'warning' : 'secondary')}
          ${kpi('📅 สัปดาห์นี้', thisWeek.length + ' ราย', 'primary')}
          ${kpi('📤 ยังไม่ได้ส่ง (วันนี้)', unsentToday, unsentToday > 0 ? 'danger' : 'success')}
        </div>

        ${section('🎉 วันนี้', today)}
        ${section('📅 ภายใน 7 วัน', thisWeek)}
        ${section('🗓 ถัดไป', later)}
      </div>
    `

    function section(title, list) {
      if (!list.length) return ''
      return `
        <div style="font-size:0.8rem;font-weight:700;color:var(--text-muted);margin:14px 0 8px">${title}</div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${list.map(e => {
            const et = EVENT_TYPES[e.type]
            return `<div class="card" style="padding:12px 14px;--tone:var(--${et?.color ?? 'secondary'});display:flex;justify-content:space-between;align-items:center">
              <div>
                <div style="font-weight:700;font-size:0.85rem">${et?.icon ?? ''} ${escHtml(e.customer)}</div>
                <div style="font-size:0.7rem;color:var(--text-muted)">
                  ${et?.label ?? '-'}${e.note ? ' (' + escHtml(e.note) + ')' : ''} · ${formatDate(e.date)}${e.model ? ' · 🚗 ' + escHtml(e.model) : ''}${e.phone ? ' · ' + callLink(e.phone, e.customer) : ''}
                </div>
              </div>
              <div style="display:flex;gap:6px;align-items:center">
                ${e.sent
                  ? `<span class="badge badge-success" style="font-size:0.62rem">✅ ส่งแล้ว (${e.channel})</span>`
                  : `<button class="btn btn-xs btn-primary send-btn" data-id="${e.id}">📤 ส่งคำอวยพร</button>`
                }
              </div>
            </div>`
          }).join('')}
        </div>
      `
    }

    container.querySelectorAll('.send-btn').forEach(b => b.addEventListener('click', () => {
      const e = events.find(x => x.id === b.dataset.id); if (e) openSendModal(e)
    }))
    document.getElementById('send-all-btn')?.addEventListener('click', async () => {
      const targets = events.filter(e => groupOf(e) === 'today' && !e.sent)
      if (dataSource !== 'live') {
        targets.forEach(e => { e.sent = true })
        showToast('📤 ส่งคำอวยพรทั้งหมดแล้ว! (ตัวอย่างข้อมูล)', 'success'); renderPage()
        return
      }
      // (v1.0.1281) ข้ามลูกค้าที่ไม่ยินยอมรับข่าวสาร (PDPA)
      const prefs = await loadContactPrefs()
      const { keep: withPhone, skipped } = splitByConsent(targets.filter(e => e.phone), prefs.optedOut)
      if (!withPhone.length) { showToast(skipped.length ? `❗ ลูกค้ากลุ่มนี้ ${skipped.length} ราย ไม่ยินยอมรับข่าวสาร — ไม่ส่ง` : '❗ ไม่มีเบอร์โทรลูกค้ากลุ่มนี้ในระบบ', 'warning'); return }
      const lineN = withPhone.filter(e => prefs.line.has(phoneKey(e.phone))).length
      const via = [lineN ? `LINE ${lineN} ราย` : '', withPhone.length - lineN ? `SMS ${withPhone.length - lineN} ราย` : ''].filter(Boolean).join(' · ')
      // (v1.0.1275) ถามก่อนส่งจริง พร้อมตัวอย่างข้อความ — ส่งแล้วเรียกคืนไม่ได้
      if (!await confirmDialog({ title: '📤 ส่งคำอวยพร', message: `ส่งจริงถึง ${withPhone.length} ราย (${via})${skipped.length ? ` ข้าม ${skipped.length} รายที่ไม่ยินยอมรับข่าวสาร` : ''} ตัวอย่าง: "${buildGreetingMsg(withPhone[0])}"`, confirmText: `ส่ง ${withPhone.length} ราย` })) return
      let ok = 0
      for (const e of withPhone) {
        try { await sendGreeting(e, buildGreetingMsg(e), prefs.line.get(phoneKey(e.phone))); ok++ }
        catch { /* ส่งไม่สำเร็จรายนี้ ข้ามไปรายต่อไป */ }
      }
      showToast(ok ? `📤 ส่งคำอวยพรสำเร็จ ${ok}/${withPhone.length} ราย` : '❗ ส่งไม่สำเร็จเลย — ตรวจสอบการตั้งค่า SMS / LINE OA', ok ? 'success' : 'error')
      renderPage()
    })
  }

  // (v1.0.1355) ลูกค้าที่ผูก LINE แล้ว ส่งทาง LINE รายคนได้ (ฟรี) — ไม่ได้ผูก/เลิกรับ LINE ใช้ SMS เหมือนเดิม
  async function sendGreeting(e, msg, lineUid) {
    const channel = await sendToCustomer(e.phone, msg, { line: new Map(lineUid ? [[phoneKey(e.phone), lineUid]] : []) })
    await createDoc('greeting_sends', { customer: e.customer, phone: e.phone, eventDate: e.date, type: e.type, channel, sentAt: new Date().toISOString(), companyId: myEffectiveCompanyId() })
    e.sent = true; e.channel = channel
    return channel
  }

  function buildGreetingMsg(e) {
    return GREETING_TEMPLATES[e.type].replace('[ชื่อ]', (e.customer || '').split(' ')[0] || 'คุณลูกค้า').replace('[รุ่นรถ]', e.model || '').replace('[ปี]', e.note?.match(/\d+/)?.[0] || '1')
  }

  async function openSendModal(e) {
    const tpl = buildGreetingMsg(e)
    const isLive = dataSource === 'live'
    const prefs = isLive ? await loadContactPrefs() : { optedOut: new Set(), line: new Map() }
    const lineUid = isLive && e.phone ? prefs.line.get(phoneKey(e.phone)) : null
    openModal({
      title: '📤 ส่งคำอวยพร: ' + escHtml(e.customer),
      size: 'sm',
      body: `<div style="display:grid;gap:10px">
        <div class="input-group"><label class="input-label">ช่องทาง</label>
          ${isLive
            ? `<input class="input" value="${lineUid ? 'LINE (ผูก LINE แล้ว)' : 'SMS'}" disabled><div style="font-size:0.68rem;color:var(--text-muted);margin-top:4px">${lineUid ? 'ลูกค้ารายนี้ผูก LINE กับร้านแล้ว ส่งถึงคนนี้คนเดียวทาง LINE (ไม่เสียค่า SMS)' : 'ลูกค้ารายนี้ยังไม่ได้ผูก LINE (หรือเลิกรับ LINE) จึงส่งทาง SMS — ผูก LINE ได้จากปุ่ม 🔗 ผูก LINE ในหน้าลูกค้า'}</div>`
            : `<select class="input" id="gr-channel"><option ${e.channel==='LINE'?'selected':''}>LINE</option><option ${e.channel==='SMS'?'selected':''}>SMS</option></select>`}
        </div>
        <div class="input-group"><label class="input-label">ข้อความ</label>
          <textarea class="input" id="gr-msg" rows="4">${escHtml(tpl)}</textarea>
        </div>
        ${isLive && !e.phone ? `<div style="font-size:0.7rem;color:var(--danger)">⚠️ ไม่มีเบอร์โทรลูกค้ารายนี้ในระบบ ส่งไม่ได้</div>` : ''}
      </div>`,
      confirmText: '📤 ส่ง',
      async onConfirm() {
        const msg = document.getElementById('gr-msg')?.value || tpl
        if (!isLive) {
          e.sent = true; e.channel = document.getElementById('gr-channel')?.value || e.channel
          showToast(`✅ ส่งคำอวยพรถึง ${e.customer} ทาง ${e.channel} แล้ว (ตัวอย่างข้อมูล)`, 'success'); renderPage()
          return
        }
        if (!e.phone) { showToast('❗ ไม่มีเบอร์โทรลูกค้ารายนี้', 'error'); return false }
        if (prefs.optedOut.has(phoneKey(e.phone))) { showToast(`🔕 ${e.customer} ไม่ยินยอมรับข่าวสาร (PDPA) — ไม่ส่ง`, 'warning'); return false }
        try {
          const ch = await sendGreeting(e, msg, lineUid)
          showToast(`✅ ส่งคำอวยพรถึง ${e.customer} ทาง ${ch} แล้ว`, 'success')
        } catch (err) { showToast('❗ ส่งไม่สำเร็จ — ' + (err.message || 'ตรวจสอบการตั้งค่า SMS / LINE OA'), 'error'); return false }
        renderPage()
      }
    })
  }

  renderPage()
}

