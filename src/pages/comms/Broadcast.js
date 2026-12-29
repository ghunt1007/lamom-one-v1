/**
 * Broadcast — ส่งข้อความหาลูกค้าจำนวนมาก
 * Route: /comms/broadcast
 */
import { formatDate, formatDateTime, timeAgo } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { showToast } from '../../core/store.js'
import { listDocs, createDoc, updateDocData, seedDemoData } from '../../core/db.js'
import { TARGET_SEGMENTS, getSegmentMembers, getSegmentCount, reachableMembers, lineReachable } from '../../core/segments.js'
import { sendSms, sendEmail, sendPush } from '../../utils/comms.js'
import { lineMulticast, lineBroadcastAll, lineSchedule, lineUnschedule } from '../../utils/socialApi.js'
import { escHtml as __escA } from '../../utils/escape.js'
import { escHtml } from '../../utils/escape.js'
import { kpi } from '../../utils/kpiCard.js'
import { festivalTemplates } from '../../utils/festivalTemplates.js'
import { SHOWROOM_DEFAULT } from '../../utils/showroomDefault.js'
import { todayBangkok } from '../../utils/format.js'
import { unfilledMsg } from '../../utils/smsText.js'

const BCAST_STATUS = {
  draft:     { label: 'ร่าง', color: 'secondary' },
  scheduled: { label: 'กำหนดเวลา', color: 'warning' },
  sending:   { label: 'กำลังส่ง', color: 'primary' },
  sent:      { label: 'ส่งแล้ว', color: 'success' },
  failed:    { label: 'ล้มเหลว', color: 'danger' },
}

const CHANNELS = {
  line:     { label: 'LINE', icon: '💬', color: 'success' },
  sms:      { label: 'SMS', icon: '📱', color: 'warning' },
  email:    { label: 'Email', icon: '📧', color: 'primary' },
  push:     { label: 'Push Notification', icon: '🔔', color: 'secondary' },
}

const TARGET_SEGS = TARGET_SEGMENTS

export default async function BroadcastPage(container) {
  const myGen = container.__routerGen
  seedDemoData()
  let broadcasts = []
  let loading = true

  async function loadData() {
    loading = true
    try { broadcasts = await listDocs('broadcasts', [], 'sentAt', 'desc', 200) } catch (e) { broadcasts = [] }
    loading = false
    if (container.__routerGen === myGen) renderPage()
  }

  function renderPage() {
    if (loading) {
      container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`
      return
    }
    const sent = broadcasts.filter(b => b.status === 'sent').length
    const totalSuccess = broadcasts.filter(b => b.status === 'sent' && b.sent != null).reduce((a, b) => a + b.sent, 0)
    const totalFailed = broadcasts.filter(b => b.status === 'sent' && b.failed != null).reduce((a, b) => a + (b.failed || 0), 0)

    container.innerHTML = `
      <div class="page-content animate-slide fx-page">
        <section class="fx-hero fx-compact">
        <div class="page-header">
          <div>
            <div class="page-title">📢 ส่งข้อความหาลูกค้า</div>
            <div class="page-subtitle">ส่งข้อความหาลูกค้าจำนวนมาก — LINE, SMS, Email, Push</div>
          </div>
          <div class="page-actions">
            <button class="btn btn-primary" id="create-bc-btn">+ สร้าง Broadcast</button>
          </div>
        </div>
        </section>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:16px">
          ${kpi('📨 ทั้งหมด', broadcasts.length, 'primary')}
          ${kpi('✅ ส่งแล้ว', sent, 'success')}
          ${kpi('👥 ถึงผู้รับ', totalSuccess.toLocaleString(), 'primary')}
          ${kpi('❌ ล้มเหลว', totalFailed.toLocaleString(), totalFailed > 0 ? 'danger' : 'secondary')}
        </div>

        <div style="display:flex;flex-direction:column;gap:12px">
          ${broadcasts.length ? '' : '<div class="empty-state"><div class="empty-icon">📢</div><div class="empty-title">ยังไม่เคยส่งข้อความหากลุ่มลูกค้า</div><div class="empty-desc">กดปุ่มสร้างด้านบน เลือกกลุ่ม แล้วส่งหรือตั้งเวลาได้เลย</div></div>'}
          ${broadcasts.map(b => {
            const ch = CHANNELS[b.channel]
            const st = BCAST_STATUS[b.status]
            return `<div class="card" style="padding:14px">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
                <div style="display:flex;gap:10px;align-items:flex-start">
                  <div style="font-size:1.5rem">${ch?.icon ?? ''}</div>
                  <div>
                    <div style="font-weight:700;font-size:0.88rem">${escHtml(b.title)}</div>
                    <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">
                      ${ch?.label ?? '-'} · ${TARGET_SEGS[b.target] || escHtml(b.target)}
                      ${b.sentAt ? ' · ส่งเมื่อ ' + timeAgo(b.sentAt) : ''}
                      ${b.scheduledAt && b.status === 'scheduled' ? ' · กำหนดส่ง ' + formatDateTime(b.scheduledAt) + (b.autoSend ? ' (ระบบส่งเอง)' : ' (ต้องกดส่งเอง)') : ''}
                      ${b.sentBy === 'auto' ? ' · ระบบส่งให้ตามเวลา' : ''}
                    </div>
                    ${b.scheduleNote ? `<div style="font-size:0.72rem;color:var(--warning);margin-top:2px;overflow-wrap:anywhere">⚠️ ${escHtml(b.scheduleNote)}</div>` : ''}
                  </div>
                </div>
                <div style="display:flex;gap:6px;align-items:center">
                  <span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>
                </div>
              </div>

              ${b.status === 'sent' ? (b.sent == null ? `
                <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:10px">📊 ยังไม่รองรับการติดตามผลส่งจริง (ไม่ได้เชื่อมต่อผู้ให้บริการ)</div>
              ` : `
                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:6px">
                  ${miniStat('🎯 เป้าหมาย', b.recipients != null ? b.recipients.toLocaleString() : '—')}
                  ${miniStat('✅ สำเร็จ', b.sent.toLocaleString())}
                  ${miniStat('❌ ล้มเหลว', (b.failed || 0).toLocaleString())}
                </div>
                <div style="font-size:0.68rem;color:var(--text-muted);margin-bottom:10px">👁 เปิดอ่าน/🖱 คลิก — ยังไม่รองรับ (ต้องต่อ Webhook ติดตามผลเพิ่มเติม)</div>
              `) : `<div style="padding:8px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.8rem;color:var(--text-muted);margin-bottom:10px">${escHtml(b.message)}</div>`}

              <div style="display:flex;gap:6px">
                <button class="btn btn-xs btn-secondary view-bc-btn" data-id="${b.id}">ดูรายละเอียด</button>
                ${b.status === 'draft' ? `<button class="btn btn-xs btn-primary send-bc-btn" data-id="${b.id}">📤 ส่งทันที</button>` : ''}
                ${b.status === 'draft' ? `<button class="btn btn-xs btn-secondary sched-bc-btn" data-id="${b.id}">⏰ กำหนดเวลา</button>` : ''}
                ${b.status === 'scheduled' ? `<button class="btn btn-xs btn-secondary unsched-bc-btn" data-id="${b.id}">✖ ยกเลิกกำหนดเวลา</button>` : ''}
              </div>
            </div>`
          }).join('')}
        </div>
      </div>
    `

    document.getElementById('create-bc-btn')?.addEventListener('click', openCreateForm)
    container.querySelectorAll('.view-bc-btn').forEach(b => b.addEventListener('click', () => {
      const bc = broadcasts.find(x => x.id === b.dataset.id); if (bc) openDetail(bc)
    }))
    container.querySelectorAll('.send-bc-btn').forEach(b => b.addEventListener('click', async () => {
      const bc = broadcasts.find(x => x.id === b.dataset.id)
      if (!bc) return
      const left = unfilledMsg(bc.message)
      if (left) { showToast('❗ ' + left, 'error'); return }
      let reachable = null
      let confirmMsg
      if (bc.channel === 'line') {
        if (bc.target !== 'all') {
          // (v1.0.1023) ส่งเฉพาะกลุ่ม = ลูกค้าในกลุ่มที่เคยทัก LINE OA (มี lineUserId) ผ่าน multicast
          reachable = lineReachable(await getSegmentMembers(bc.target))
          if (!reachable.length) {
            showToast('❗ ยังไม่มีลูกค้าในกลุ่มนี้ที่เคยทัก LINE OA (ส่ง LINE เฉพาะกลุ่มได้เฉพาะคนที่ทักมาแล้ว) — เลือก "ลูกค้าทั้งหมด" เพื่อส่งถึงเพื่อน OA ทุกคน', 'error')
            return
          }
          confirmMsg = `จะส่ง LINE จริงทันทีถึง <strong>${reachable.length.toLocaleString()} ราย</strong> ในกลุ่ม "${TARGET_SEGS[bc.target] || bc.target}" (เฉพาะคนที่เคยทัก LINE OA) การส่งนี้ไม่สามารถยกเลิกได้ ยืนยันส่งหรือไม่?`
        } else confirmMsg = `จะส่ง LINE Broadcast ข้อความนี้ถึง "เพื่อน OA ทั้งหมด" จริงทันที (ระบบไม่ทราบจำนวนผู้รับที่แน่นอนล่วงหน้า) ยืนยันส่งหรือไม่?`
      } else {
        const members = await getSegmentMembers(bc.target)
        reachable = reachableMembers(members, bc.channel)
        if (!reachable.length) {
          showToast(bc.channel === 'push'
            ? '❗ ยังไม่มีลูกค้าลงทะเบียนรับ Push Notification ในระบบ (ต้องสร้างระบบเก็บ Push token ก่อน)'
            : '❗ ไม่มีผู้รับที่ส่งได้จริงในกลุ่มนี้สำหรับช่องทางนี้ (ไม่มีข้อมูลติดต่อ)', 'error')
          return
        }
        confirmMsg = `จะส่ง${CHANNELS[bc.channel]?.label || bc.channel}จริงทันทีถึง <strong>${reachable.length.toLocaleString()} ราย</strong> ในกลุ่ม "${TARGET_SEGS[bc.target] || bc.target}" การส่งนี้ไม่สามารถยกเลิกได้ ยืนยันส่งหรือไม่?`
      }
      const ok = await confirmDialog({ title: '📤 ยืนยันส่ง Broadcast', message: confirmMsg, confirmText: '📤 ส่งจริง', danger: true })
      if (!ok) return

      b.disabled = true
      try {
        let result, recipients

        if (bc.channel === 'line' && reachable) {
          result = await lineMulticast(reachable.map(m => m.lineUserId), bc.message)
          recipients = reachable.length
        } else if (bc.channel === 'line') {
          result = await lineBroadcastAll(bc.message)
          recipients = null // Broadcast API ของ LINE ส่งถึงเพื่อน OA ทั้งหมด ฝั่งเราไม่ทราบจำนวนผู้รับจริง
        } else {
          if (bc.channel === 'sms') result = await sendSms(reachable.map(m => m.phone), bc.message)
          else if (bc.channel === 'email') result = await sendEmail(reachable.map(m => m.email), bc.subject || bc.title, bc.message)
          else if (bc.channel === 'push') result = await sendPush(reachable.map(m => m.fcmToken), bc.title || bc.title, bc.message)
          recipients = reachable.length
        }

        if (result.configured === false) {
          showToast('❗ ' + result.error, 'error')
          return
        }

        await updateDocData('broadcasts', bc.id, {
          status: 'sent', sentAt: new Date().toISOString(),
          recipients, sent: result.sent ?? null, failed: result.failed ?? null,
          delivered: null, opened: null, clicked: null,
        })
        showToast(`📤 ส่งจริงแล้ว — สำเร็จ ${result.sent ?? '-'} / ล้มเหลว ${result.failed ?? 0}`, 'success')
        await loadData()
      } catch (e) { showToast('ส่งไม่สำเร็จ: ' + e.message, 'error') }
      finally { b.disabled = false }
    }))
    container.querySelectorAll('.unsched-bc-btn').forEach(b => b.addEventListener('click', () => {
      const bc = broadcasts.find(x => x.id === b.dataset.id); if (bc) cancelSchedule(bc)
    }))
    container.querySelectorAll('.sched-bc-btn').forEach(b => b.addEventListener('click', () => {
      const bc = broadcasts.find(x => x.id === b.dataset.id); if (bc) openScheduleModal(bc)
    }))
  }

  // (v1.0.1143) LINE: ระบบส่งเองตามเวลา (ตัวรับตรวจทุก 10 นาที) · ช่องทางอื่นยังต้องกลับมากดส่งเอง
  function openScheduleModal(bc) {
    const auto = bc.channel === 'line'
    openModal({
      title: '⏰ กำหนดเวลาส่ง — ' + escHtml(bc.title),
      size: 'sm',
      body: `<div class="input-group"><label class="input-label">วันและเวลาที่ต้องการส่ง *</label><input class="input" type="datetime-local" id="sched-at"></div>
        <div style="font-size:0.72rem;color:var(--text-muted);margin-top:6px">${auto
          ? '✅ ถึงเวลาแล้วระบบจะส่ง LINE ให้เอง ไม่ต้องกลับมากด (ส่งภายใน 10 นาทีหลังเวลาที่ตั้ง) · รายชื่อผู้รับคือคนในกลุ่ม ณ ตอนนี้ · ยกเลิกได้ก่อนถึงเวลา'
          : '⚠️ ช่องทางนี้ระบบยังไม่ส่งเองตามเวลา — ทีมงานต้องกลับมากด "ส่งทันที" เองเมื่อถึงเวลา (ส่งเองอัตโนมัติได้เฉพาะ LINE)'}</div>`,
      confirmText: '💾 บันทึกกำหนดการ',
      async onConfirm() {
        const val = document.getElementById('sched-at')?.value
        if (!val) { showToast('❗ กรุณาเลือกวันและเวลา', 'error'); return false }
        const at = new Date(val)
        if (!(at.getTime() > Date.now())) { showToast('❗ เวลาที่เลือกผ่านไปแล้ว — เลือกเวลาในอนาคต', 'error'); return false }
        try {
          if (unfilledMsg(bc.message)) { showToast('❗ ' + unfilledMsg(bc.message), 'error'); return false }
          let recipients = null
          if (auto) {
            let ids = null
            if (bc.target !== 'all') {
              ids = lineReachable(await getSegmentMembers(bc.target)).map(m => m.lineUserId)
              if (!ids.length) { showToast('❗ ยังไม่มีลูกค้าในกลุ่มนี้ที่เคยทัก LINE OA — เลือกกลุ่ม "ทั้งหมด" หรือกลุ่มอื่น', 'error', 7000); return false }
              recipients = ids.length
            }
            const r = await lineSchedule(bc.id, at.toISOString(), bc.message, ids)
            if (r.configured === false) { showToast('❗ ' + r.error, 'error'); return false }
          }
          await updateDocData('broadcasts', bc.id, { status: 'scheduled', scheduledAt: at.toISOString(), autoSend: auto, recipients, scheduleNote: '' })
          showToast(auto ? '⏰ ตั้งเวลาแล้ว — ถึงเวลาระบบจะส่ง LINE ให้เอง' : '⏰ กำหนดเวลาส่งแล้ว', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ' + (e?.message ? ': ' + e.message : ''), 'error', 6000); return false }
      }
    })
  }

  async function cancelSchedule(bc) {
    const ok = await confirmDialog({ title: 'ยกเลิกกำหนดเวลา?', message: `"${escHtml(bc.title)}" จะกลับเป็นร่าง และระบบจะไม่ส่งให้`, confirmText: 'ยกเลิกกำหนดเวลา' })
    if (!ok) return
    try {
      if (bc.autoSend) await lineUnschedule(bc.id)
      await updateDocData('broadcasts', bc.id, { status: 'draft', scheduledAt: null, autoSend: false })
      showToast('ยกเลิกกำหนดเวลาแล้ว', 'success')
      await loadData()
    } catch (e) { showToast('ยกเลิกไม่สำเร็จ' + (e?.message ? ': ' + e.message : ''), 'error') }
  }

  function openDetail(bc) {
    const ch = CHANNELS[bc.channel]
    const st = BCAST_STATUS[bc.status]
    openModal({
      title: '📢 ' + escHtml(bc.id) + ' — ' + escHtml(bc.title),
      size: 'md',
      body: `
        <div style="display:flex;gap:8px;margin-bottom:12px">
          <span class="badge badge-${ch?.color ?? 'secondary'}">${ch?.icon ?? ''} ${ch?.label ?? '-'}</span>
          <span class="badge badge-${st?.color ?? 'secondary'}">${st?.label ?? '-'}</span>
        </div>
        ${row('กลุ่มเป้าหมาย', TARGET_SEGS[bc.target] || escHtml(bc.target))}
        ${bc.sentAt ? row('วันที่ส่ง', timeAgo(bc.sentAt)) : ''}
        ${bc.scheduledAt ? row('กำหนดส่ง', formatDate(bc.scheduledAt)) : ''}
        ${bc.recipients > 0 ? row('จำนวนเป้าหมาย', bc.recipients.toLocaleString() + ' คน') : ''}
        ${bc.sent != null ? row('ส่งสำเร็จ', bc.sent.toLocaleString() + ' คน') : ''}
        ${bc.failed != null ? row('ล้มเหลว', bc.failed.toLocaleString() + ' คน') : ''}
        ${bc.status === 'sent' && bc.sent == null ? row('การติดตามผล', 'ยังไม่เชื่อมต่อผู้ให้บริการส่งข้อความจริง') : ''}
        <div style="margin-top:12px;padding:12px;background:var(--surface-2);border-radius:var(--radius-sm);font-size:0.85rem">${escHtml(bc.message)}</div>
      `
    })
  }

  function openCreateForm() {
    const shop = [SHOWROOM_DEFAULT.brand, SHOWROOM_DEFAULT.slogan].filter(Boolean).join(' ') || 'โชว์รูมของเรา'
    const FEST = festivalTemplates(todayBangkok(), shop)
    openModal({
      title: '+ สร้าง Broadcast ใหม่',
      size: 'lg',
      body: `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div style="grid-column:1/-1"><div class="input-label" style="margin-bottom:6px">✨ ข้อความสำเร็จรูป (กดแล้วแก้ต่อได้)</div>
            <div class="chip-scroll" style="display:flex;gap:6px;overflow-x:auto">${FEST.map(t => `<button type="button" class="btn btn-secondary btn-sm bc-tpl" data-k="${__escA(t.key)}">${escHtml(t.label)}</button>`).join('')}</div></div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">ชื่อแคมเปญ *</label><input class="input" id="bc-title" placeholder="ชื่อ Broadcast..."></div>
          <div class="input-group"><label class="input-label">ช่องทาง</label>
            <select class="input" id="bc-channel">${Object.entries(CHANNELS).map(([k,v])=>`<option value="${__escA(k)}">${v.icon} ${v.label}</option>`).join('')}</select>
          </div>
          <div class="input-group"><label class="input-label">กลุ่มเป้าหมาย</label>
            <select class="input" id="bc-target">${Object.entries(TARGET_SEGS).map(([k,v])=>`<option value="${__escA(k)}">${v}</option>`).join('')}</select>
          </div>
          <div class="input-group" id="bc-subject-group" style="grid-column:1/-1;display:none"><label class="input-label">หัวข้อ Email *</label><input class="input" id="bc-subject" placeholder="หัวข้ออีเมล..."></div>
          <div style="grid-column:1/-1;font-size:0.75rem;color:var(--text-muted)" id="bc-reach-hint">กำลังคำนวณจำนวนผู้รับจริง...</div>
          <div class="input-group" style="grid-column:1/-1"><label class="input-label">ข้อความ *</label>
            <textarea class="input" id="bc-msg" rows="5" placeholder="พิมพ์ข้อความ (LINE: 500 ตัวอักษร, SMS: 160 ตัวอักษร)"></textarea>
          </div>
        </div>
      `,
      async onConfirm() {
        const title = document.getElementById('bc-title')?.value?.trim()
        const msg = document.getElementById('bc-msg')?.value?.trim()
        const channel = document.getElementById('bc-channel')?.value || 'line'
        const subject = document.getElementById('bc-subject')?.value?.trim() || ''
        if (!title || !msg) { showToast('❗ กรุณากรอกชื่อและข้อความ', 'error'); return false }
        if (unfilledMsg(msg)) { showToast('❗ ' + unfilledMsg(msg), 'error'); return false }
        if (channel === 'email' && !subject) { showToast('❗ กรุณากรอกหัวข้อ Email', 'error'); return false }
        try {
          await createDoc('broadcasts', {
            title, channel, status: 'draft',
            target: document.getElementById('bc-target')?.value || 'all',
            subject,
            recipients: null, sent: null, failed: null, delivered: null, opened: null, clicked: null,
            sentAt: null, scheduledAt: null, message: msg
          })
          showToast('✅ สร้าง Broadcast แล้ว!', 'success')
          await loadData()
        } catch (e) { showToast('บันทึกไม่สำเร็จ', 'error') }
      }
    })

    document.querySelectorAll('.bc-tpl').forEach(b => b.addEventListener('click', () => {
      const t = FEST.find(x => x.key === b.dataset.k)
      if (!t) return
      const ti = document.getElementById('bc-title'), mi = document.getElementById('bc-msg')
      if (ti) ti.value = t.title
      if (mi) { mi.value = t.message; mi.focus() }
    }))
    const channelEl = document.getElementById('bc-channel')
    const targetEl = document.getElementById('bc-target')
    const subjectGroup = document.getElementById('bc-subject-group')
    const hintEl = document.getElementById('bc-reach-hint')

    async function updateHint() {
      const channel = channelEl?.value || 'line'
      const target = targetEl?.value || 'all'
      subjectGroup.style.display = channel === 'email' ? '' : 'none'
      if (channel === 'line') {
        if (target === 'all') { hintEl.textContent = '💬 LINE Broadcast ส่งถึงเพื่อน OA ทั้งหมด'; return }
        hintEl.textContent = 'กำลังคำนวณจำนวนผู้รับจริง...'
        const n = lineReachable(await getSegmentMembers(target)).length
        hintEl.textContent = `💬 LINE เฉพาะกลุ่ม: ส่งได้จริง ${n.toLocaleString()} ราย (ลูกค้าในกลุ่มที่เคยทัก LINE OA)`
        return
      }
      hintEl.textContent = 'กำลังคำนวณจำนวนผู้รับจริง...'
      const count = await getSegmentCount(target, channel)
      hintEl.textContent = `📊 ส่งได้จริง ${count.toLocaleString()} ราย (มีข้อมูลติดต่อช่องทางนี้)`
    }
    channelEl?.addEventListener('change', updateHint)
    targetEl?.addEventListener('change', updateHint)
    updateHint()
  }

  await loadData()
}

function miniStat(l, v) { return `<div style="text-align:center;padding:8px;background:var(--surface-2);border-radius:var(--radius-sm)"><div style="font-size:0.68rem;color:var(--text-muted)">${l}</div><div style="font-size:0.9rem;font-weight:700">${v}</div></div>` }
function row(l, v) { return `<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.83rem"><span style="color:var(--text-muted)">${l}</span><span>${v}</span></div>` }
