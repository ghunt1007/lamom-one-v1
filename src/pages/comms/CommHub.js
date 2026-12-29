import { watchDocs, createDoc, updateDocData, listDocs, softDelete } from '../../core/db.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { navigate } from '../../core/router.js'
import { chatPeople, unreadOf, toggleLike, shouldPing, roleTh } from '../../utils/teamChat.js'
import { showToast, getState } from '../../core/store.js'
import { formatDate, timeAgo, initials } from '../../utils/format.js'
import { openModal, confirmDialog } from '../../utils/modal.js'
import { escHtml } from '../../utils/escape.js'

const ONLINE_WINDOW_MS = 5 * 60 * 1000 // ถือว่า "ออนไลน์" ถ้า lastActive ภายใน 5 นาทีที่แล้ว
function isOnline(u) {
  if (!u?.lastActive) return false
  return Date.now() - new Date(u.lastActive).getTime() < ONLINE_WINDOW_MS
}
function dmChannelId(uidA, uidB) {
  return 'dm_' + [uidA, uidB].sort().join('_')
}

const CHANNELS = [
  { id: 'general', name: '# ทั่วไป', emoji: '💬', desc: 'คุยเรื่องทั่วไป ทุกคนอ่านได้' },
  { id: 'sales', name: '# ทีมขาย', emoji: '🚗', desc: 'เรื่องงานขาย ทุกคนอ่านได้' },
  { id: 'service', name: '# ทีมบริการ', emoji: '🔧', desc: 'เรื่องงานบริการ ทุกคนอ่านได้' },
  { id: 'management', name: '# งานบริหาร', emoji: '🏆', desc: 'เรื่องงานบริหาร ทุกคนอ่านได้' },
  { id: 'announcements', name: 'ประกาศ', emoji: '📢', desc: 'ประกาศเก่าที่เคยเขียนไว้ในห้องนี้' },
]

const AVATAR_COLORS = ['primary', 'accent', 'success', 'warning', 'danger']
function avatarColor(name) {
  let sum = 0; for (const c of String(name || '')) sum += c.charCodeAt(0)
  return AVATAR_COLORS[sum % AVATAR_COLORS.length]
}

export default async function CommHubPage(container) {
  const myGen = container.__routerGen
  let activeChannel = CHANNELS[0]
  const messages = {} // channel id -> real messages, populated as each channel is subscribed to
  const user = getState('user')
  const myName = user?.displayName || 'ผู้ใช้'
  const myUid = user?.uid || ''
  let staffList = []
  let dmRows = [] // ข้อความส่วนตัวทั้งหมดของฉัน ใช้บอกว่าใครทักมาและยังไม่ได้อ่าน
  // เวลาที่เปิดอ่านแต่ละห้องล่าสุด จำไว้ในเครื่องนี้
  const SEEN = 'lamom_chat_seen_' + myUid
  let seen = {}
  try { seen = JSON.parse(localStorage.getItem(SEEN) || '{}') || {} } catch { seen = {} }
  const markSeen = id => { seen[id] = new Date().toISOString(); try { localStorage.setItem(SEEN, JSON.stringify(seen)) } catch { /* เต็มก็ไม่เป็นไร */ } }

  function getMessages(chId) {
    return messages[chId] || []
  }

  container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`

  // รายชื่อจากทะเบียนพนักงาน (ทุกคนอ่านได้) · รายชื่อผู้ใช้อ่านได้เฉพาะผู้จัดการ เดิมใช้อันนั้นอันเดียว พนักงานทั่วไปจึงไม่เห็นใครเลย
  const [stf, usr] = await Promise.all([
    listDocs('staff', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []),
    listDocs('users', [], 'displayName', 'asc', 200).catch(() => []),
  ])
  staffList = chatPeople(stf, usr, myUid)
  if (container.__routerGen !== myGen) return

  // Presence จริง — อัปเดต lastActive ของตัวเองทุก 60 วิที่เปิดหน้านี้ค้างอยู่ (เดิมใช้รายชื่อปลอม 3 คนคงที่)
  const heartbeat = () => { if (myUid) updateDocData('users', myUid, { lastActive: new Date().toISOString() }).catch(() => {}) }
  heartbeat()
  const heartbeatTimer = setInterval(heartbeat, 60000)

  // Real-time: สลับ channel ต้อง unsubscribe ตัวเก่าก่อนเสมอ ไม่งั้น listener จะค้างเพิ่มขึ้นทุกครั้งที่สลับ
  // แชทเป็น use-case ตัวอย่างของ real-time ที่สุด — ข้อความคนอื่นต้องขึ้นทันทีโดยไม่รีเฟรช
  let unsubChannel = null
  let firstSnapshotOfChannel = true
  // ข้อความส่วนตัวอ่านได้เฉพาะคู่สนทนา คำค้นจึงต้องระบุชื่อเราด้วย ไม่งั้นฐานข้อมูลปฏิเสธทั้งก้อน (เดิมแชตส่วนตัวจึงว่างเสมอ)
  const mineOnly = ['participants', 'array-contains', myUid]
  const unsubDm = myUid ? watchDocs('comm_messages', [mineOnly], 'createdAt', 'desc', 300, rows => {
    if (container.__routerGen !== myGen) return
    dmRows = rows.filter(m => !m.deleted)
    drawPeople()
  }) : null
  function subscribeChannel(chId) {
    if (unsubChannel) unsubChannel()
    firstSnapshotOfChannel = true
    // (v1.0.1321) 300 ข้อความล่าสุด (เดิมเก่าสุดก่อน — ห้องที่คุยเกิน 300 ข้อความ ข้อความใหม่จะไม่ขึ้นเลย)
    unsubChannel = watchDocs('comm_messages', [['channel', '==', chId], ...(chId.startsWith('dm_') ? [mineOnly] : [])], 'createdAt', 'desc', 300, rows => {
      if (container.__routerGen !== myGen) { unsubChannel(); return }
      messages[chId] = rows.filter(m => !m.deleted).reverse()
      if (chId === activeChannel.id) { markSeen(chId); drawPeople() }
      if (firstSnapshotOfChannel) { firstSnapshotOfChannel = false; renderPage() }
      // กันเคสหายาก: unsubscribe เดิมไปแล้วแต่ snapshot ค้างท่อมาทีหลัง — chId จะไม่ตรง activeChannel แล้ว ข้ามการ render ทิ้ง
      else if (chId === activeChannel.id) { refreshMessages() }
    })
  }
  subscribeChannel(activeChannel.id)

  // อัปเดตแค่กล่องข้อความ (ไม่ full re-render หน้า) กันไม่ให้ตัดข้อความที่กำลังพิมพ์อยู่ในกล่องคุยขาดหาย
  function refreshMessages() {
    const msgsEl = document.getElementById('chat-messages')
    if (!msgsEl) return
    msgsEl.innerHTML = renderMessages()
    const bar = document.getElementById('pin-bar')
    if (bar) { bar.outerHTML = renderPinned(); bindUnpin() }
    bindReactions()
    scrollToBottom()
  }

  function peopleHtml() {
    if (!staffList.length) return '<div style="font-size:0.78rem;color:var(--text-muted)">ยังไม่มีเพื่อนร่วมงานที่ผูกบัญชีเข้าระบบ</div>'
    const at = u => dmRows.find(m => m.channel === dmChannelId(myUid, u.uid))?.createdAt || ''
    const t = v => { const d = v?.toDate ? v.toDate() : v ? new Date(v) : null; return d && !isNaN(d) ? d.getTime() : 0 }
    return [...staffList].sort((a, b) => t(at(b)) - t(at(a))).map(u => {
      const chId = dmChannelId(myUid, u.uid), n = unreadOf(dmRows, chId, seen[chId], myUid)
      return `<div class="dm-item" data-uid="${escHtml(u.uid)}" data-name="${escHtml(u.name)}" style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:6px 4px;border-radius:6px;${activeChannel.id === chId ? 'background:var(--primary-dim)' : ''}">
        <div style="position:relative;flex-shrink:0">
          <div style="width:28px;height:28px;border-radius:50%;background:var(--${avatarColor(u.name)}-dim);display:flex;align-items:center;justify-content:center;font-size:0.68rem;font-weight:700;color:var(--${avatarColor(u.name)})">${escHtml(initials(u.name))}</div>
          ${isOnline(u) ? '<div style="position:absolute;bottom:0;right:0;width:8px;height:8px;border-radius:50%;background:var(--success);border:1px solid var(--surface-2)"></div>' : ''}
        </div>
        <span style="flex:1;min-width:0;font-size:0.82rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;${n ? 'font-weight:700' : ''}">${escHtml(u.name)}</span>
        ${n ? `<span class="badge badge-danger" style="font-size:.68rem">${n}</span>` : ''}
      </div>` }).join('')
  }
  function drawPeople() {
    const el = container.querySelector('#dm-list')
    if (!el) return
    const html = peopleHtml()
    if (drawPeople.last === html && el.childElementCount) return
    drawPeople.last = html; el.innerHTML = html; bindPeople()
  }

  function renderPage() {
    container.innerHTML = `
      <div class="split-pane" style="display:flex;height:calc(100vh - 56px - var(--bottom-nav-h, 0px));overflow:hidden">
        <!-- Channel list -->
        <style>
          @media (max-width: 768px) {
            .chat-side { max-height: none !important; overflow: visible !important }
            .chat-rooms, .chat-dms #dm-list { display: flex; gap: 6px; overflow-x: auto; padding: 8px 10px !important }
            .chat-dms { padding: 0 !important; border-top: 0 !important; max-height: none !important; overflow: visible !important }
            .chat-dms #dm-list { padding-top: 0 !important }
            .chat-cap { display: none }
            .chat-rooms .channel-item, .chat-dms .dm-item { flex: 0 0 auto; border: 1px solid var(--border); border-radius: 99px !important; padding: 6px 12px !important; min-height: 38px }
            .chat-rooms { flex: 0 0 auto !important; overflow-y: hidden !important }
          }
        </style>
        <div class="split-side chat-side" style="width:220px;flex-shrink:0;border-right:1px solid var(--border);display:flex;flex-direction:column;background:var(--surface-2)">
          <div class="dash-h" style="padding:14px 12px;font-weight:700;font-size:0.85rem;color:var(--text-muted);border-bottom:1px solid var(--border)"><span class="fx-chip fx-chip-sm">💬</span> แชตในทีม</div>
          <div class="chat-rooms" style="flex:1;overflow-y:auto;padding:8px 0">
            <div class="chat-cap" style="padding:6px 12px;font-size:0.7rem;color:var(--text-muted);font-weight:600">ห้องรวม</div>
            ${CHANNELS.map(ch => `
              <div class="channel-item ${ch.id === activeChannel.id ? 'active' : ''}" data-ch="${ch.id}" style="
                padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:0.88rem;
                ${ch.id === activeChannel.id ? 'background:var(--primary-dim);color:var(--primary);font-weight:600' : ''}
                border-radius:0;
              ">
                <span>${ch.emoji}</span>
                <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(ch.name)}</span>
              </div>
            `).join('')}
          </div>

          <!-- Direct Messages — พนักงานจริงในระบบ พร้อมสถานะออนไลน์จริง (จาก lastActive) -->
          <div class="chat-dms" style="padding:12px;border-top:1px solid var(--border);max-height:45%;overflow-y:auto">
            <div class="chat-cap" style="font-size:0.7rem;color:var(--text-muted);font-weight:600;margin-bottom:8px">ข้อความส่วนตัว</div>
            <div id="dm-list">${peopleHtml()}</div>
          </div>
        </div>

        <!-- Chat -->
        <div style="flex:1;display:flex;flex-direction:column;overflow:hidden">
          <!-- Channel header -->
          <div style="padding:12px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px;flex-shrink:0">
            <span style="font-size:1.3rem">${activeChannel.emoji}</span>
            <div>
              <div style="font-weight:700">${escHtml(activeChannel.name)}</div>
              <div style="font-size:0.75rem;color:var(--text-muted)">${escHtml(activeChannel.desc)}</div>
            </div>
            <div style="margin-left:auto">
              ${activeChannel.id === 'announcements'
                ? `<button class="btn btn-primary btn-sm" id="new-announce-btn">เปิดหน้าประกาศ</button>`
                : `<button class="btn btn-secondary btn-sm" id="pin-msg-btn">📌 ปักหมุด</button>`
              }
            </div>
          </div>

          ${renderPinned()}
          <!-- Messages -->
          <div id="chat-messages" style="flex:1;overflow-y:auto;padding:16px 20px;display:flex;flex-direction:column;gap:2px">
            ${renderMessages()}
          </div>

          <!-- Input area -->
          ${activeChannel.id !== 'announcements' ? `
            <div style="padding:12px 20px;border-top:1px solid var(--border);background:var(--surface)">
              <div style="display:flex;gap:8px;align-items:flex-end">
                <textarea class="input" id="msg-input" rows="2" placeholder="ส่งข้อความไปที่ ${escHtml(activeChannel.name)}..." style="flex:1;resize:none;line-height:1.4"></textarea>
                <button class="btn btn-primary" id="msg-send" style="flex-shrink:0">ส่ง</button>
              </div>
              <div class="kb-hint" style="font-size:0.7rem;color:var(--text-muted);margin-top:4px">Enter ส่ง • Shift+Enter ขึ้นบรรทัดใหม่</div>
            </div>
          ` : `
            <div style="padding:12px 20px;border-top:1px solid var(--border);font-size:0.8rem;color:var(--text-muted);text-align:center">
              ประกาศใหม่เขียนที่หน้าประกาศ ทุกคนได้รับแจ้งเตือน และดูได้ว่าใครอ่านแล้ว
            </div>
          `}
        </div>
      </div>
    `

    bindEvents()
    scrollToBottom()
  }

  function renderMessages() {
    const msgs = getMessages(activeChannel.id)
    if (!msgs.length) {
      return `<div style="text-align:center;padding:48px;color:var(--text-muted)">
        <div style="font-size:2.5rem;margin-bottom:8px">${activeChannel.emoji}</div>
        <div>ยังไม่มีข้อความใน ${escHtml(activeChannel.name)}</div>
        <div style="font-size:0.78rem;margin-top:4px">เริ่มสนทนาแรกได้เลย!</div>
      </div>`
    }

    let lastDate = ''
    return msgs.map(m => {
      const msgDate = m.createdAt ? formatDate(m.createdAt) : ''
      let divider = ''
      if (msgDate !== lastDate) {
        lastDate = msgDate
        divider = `<div style="text-align:center;margin:12px 0;font-size:0.72rem;color:var(--text-muted);display:flex;align-items:center;gap:8px">
          <div style="flex:1;height:1px;background:var(--border)"></div>
          <span>${msgDate}</span>
          <div style="flex:1;height:1px;background:var(--border)"></div>
        </div>`
      }
      const isMe = m.authorUid ? m.authorUid === myUid : m.author === myName
      const ac = avatarColor(m.author)
      return divider + `
        <div style="display:flex;gap:10px;align-items:flex-start;padding:4px 0;${isMe?'flex-direction:row-reverse':''}" class="msg-row" data-mid="${escHtml(m.id)}">
          <div style="width:32px;height:32px;border-radius:50%;background:var(--${ac}-dim);display:flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:700;color:var(--${ac});flex-shrink:0">
            ${initials(m.author)}
          </div>
          <div style="max-width:70%;${isMe?'align-items:flex-end':''}">
            <div style="display:flex;gap:8px;align-items:baseline;margin-bottom:3px;${isMe?'flex-direction:row-reverse':''}">
              <span style="font-weight:600;font-size:0.83rem;color:var(--${ac})">${escHtml(m.author)}</span>
              <span style="font-size:0.7rem;color:var(--text-muted)">${timeAgo(m.createdAt)}</span>
              <span style="font-size:0.7rem;color:var(--text-muted)">${m.role ? '• ' + escHtml(roleTh(m.role)) : ''}</span>
            </div>
            <div style="background:${isMe?'var(--primary)':'var(--surface-2)'};color:${isMe?'#fff':'var(--text)'};padding:10px 14px;border-radius:${isMe?'16px 16px 4px 16px':'16px 16px 16px 4px'};font-size:0.88rem;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere">${escHtml(m.content)}</div>
            <div style="margin-top:4px;display:flex;gap:4px;align-items:center;${isMe ? 'justify-content:flex-end' : ''}">
              ${[...new Set(m.reactions || [])].map(x => `<span style="background:var(--surface-3);border-radius:99px;padding:2px 7px;font-size:0.75rem">${escHtml(x)} ${m.reactions.filter(y => y === x).length}</span>`).join('')}
              <button type="button" class="like-btn" data-mid="${escHtml(m.id)}" aria-label="ถูกใจ" title="${escHtml((m.likes || []).map(u => u === myUid ? 'คุณ' : staffList.find(x => x.uid === u)?.name || 'เพื่อนร่วมงาน').join(', ') || 'ถูกใจ')}" style="border:0;cursor:pointer;color:inherit;font:inherit;background:${(m.likes || []).includes(myUid) ? 'var(--primary-dim)' : 'transparent'};border-radius:99px;padding:4px 9px;font-size:0.76rem;${m.likes?.length ? '' : 'opacity:.55'}">👍${m.likes?.length ? ' ' + m.likes.length : ''}</button>
              ${isMe && m.authorUid ? `<button type="button" class="del-msg" data-mid="${escHtml(m.id)}" aria-label="ลบข้อความ" title="ลบข้อความ" style="border:0;cursor:pointer;color:var(--text-muted);background:transparent;padding:4px 8px;font-size:0.76rem;opacity:.6">🗑</button>` : ''}
            </div>
          </div>
        </div>`
    }).join('')
  }

  // (v1.0.1328) ปุ่ม 📌 ปักหมุด เดิมกดแล้วไม่มีอะไรเกิดขึ้น — ตอนนี้เลือกข้อความมาปักไว้บนสุดของห้องได้จริง (pinned:true)
  function pinnedOf(chId) {
    return getMessages(chId).filter(m => m.pinned).slice(-3).reverse()
  }
  function renderPinned() {
    const pins = pinnedOf(activeChannel.id)
    if (!pins.length) return '<div id="pin-bar"></div>'
    return `<div id="pin-bar" style="padding:8px 20px;border-bottom:1px solid var(--border);background:var(--warning-dim, var(--surface-2));display:flex;flex-direction:column;gap:4px;flex-shrink:0">
      ${pins.map(m => `<div style="display:flex;gap:8px;align-items:flex-start;font-size:0.8rem;min-width:0">
        <span>📌</span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${escHtml(m.author)}:</b> ${escHtml(m.content)}</span>
        <button class="btn btn-ghost btn-xs unpin-btn" data-mid="${escHtml(m.id)}" title="เลิกปักหมุด" style="padding:0 6px">✕</button>
      </div>`).join('')}
    </div>`
  }
  async function setPinned(msgId, pinned) {
    try {
      await updateDocData('comm_messages', msgId, { pinned })
      showToast(pinned ? '📌 ปักหมุดแล้ว' : 'เลิกปักหมุดแล้ว', 'success')
    } catch { showToast('ปักหมุดไม่สำเร็จ', 'error') }
  }
  function openPinPicker() {
    const recent = getMessages(activeChannel.id).slice(-30).reverse()
    if (!recent.length) { showToast('ยังไม่มีข้อความให้ปักหมุด', 'info'); return }
    const { el, close } = openModal({
      title: '📌 เลือกข้อความที่จะปักหมุด', size: 'md',
      body: `<div style="display:flex;flex-direction:column;gap:6px;max-height:60vh;overflow-y:auto">
        ${recent.map(m => `<button type="button" class="btn btn-secondary pin-pick" data-mid="${escHtml(m.id)}" style="text-align:left;justify-content:flex-start;white-space:normal;height:auto;padding:8px 10px;display:block">
          ${m.pinned ? '📌 ' : ''}<b>${escHtml(m.author)}</b> <span style="font-size:0.7rem;color:var(--text-muted)">${timeAgo(m.createdAt)}</span><br>
          <span style="font-size:0.82rem;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(m.content)}</span>
        </button>`).join('')}
      </div>`,
      footer: `<button class="btn btn-secondary" id="pin-cancel">ปิด</button>`
    })
    el.querySelector('#pin-cancel')?.addEventListener('click', close)
    el.querySelectorAll('.pin-pick').forEach(b => b.addEventListener('click', async () => {
      const m = recent.find(x => x.id === b.dataset.mid)
      if (!m) return
      close()
      await setPinned(m.id, !m.pinned)
    }))
  }

  function scrollToBottom() {
    const msgs = document.getElementById('chat-messages')
    if (msgs) msgs.scrollTop = msgs.scrollHeight
  }

  function bindEvents() {
    document.querySelectorAll('.channel-item').forEach(item => {
      item.addEventListener('click', () => {
        activeChannel = CHANNELS.find(c => c.id === item.dataset.ch) || activeChannel
        markSeen(activeChannel.id)
        subscribeChannel(activeChannel.id)
        renderPage()
      })
    })

    bindPeople()

    const input = document.getElementById('msg-input')
    const sendBtn = document.getElementById('msg-send')
    sendBtn?.addEventListener('click', sendMsg)
    input?.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg() }
    })

    document.getElementById('new-announce-btn')?.addEventListener('click', () => navigate('/hr/announcements'))
    document.getElementById('pin-msg-btn')?.addEventListener('click', openPinPicker)
    bindUnpin()

    bindReactions()
  }

  function bindPeople() {
    container.querySelectorAll('.dm-item').forEach(item => item.addEventListener('click', () => {
      const otherUid = item.dataset.uid
      activeChannel = { id: dmChannelId(myUid, otherUid), name: item.dataset.name, emoji: '💬', desc: 'ข้อความส่วนตัว อ่านได้แค่สองคน', isDm: true, otherUid }
      markSeen(activeChannel.id)
      subscribeChannel(activeChannel.id)
      renderPage()
    }))
  }

  function bindUnpin() {
    container.querySelectorAll('.unpin-btn').forEach(b => b.addEventListener('click', () => setPinned(b.dataset.mid, false)))
  }

  function bindReactions() {
    container.querySelectorAll('.like-btn').forEach(btn => btn.addEventListener('click', async () => {
      const m = getMessages(activeChannel.id).find(x => x.id === btn.dataset.mid)
      if (!m || !myUid) return
      try { await updateDocData('comm_messages', m.id, { likes: toggleLike(m.likes, myUid) }) } catch { showToast('กดถูกใจไม่สำเร็จ', 'error') }
    }))
    container.querySelectorAll('.del-msg').forEach(btn => btn.addEventListener('click', async () => {
      if (!await confirmDialog({ title: 'ลบข้อความนี้', message: 'ทุกคนในห้องจะไม่เห็นข้อความนี้อีก', confirmText: 'ลบ', danger: true })) return
      try { await softDelete('comm_messages', btn.dataset.mid) } catch { showToast('ลบไม่สำเร็จ', 'error') }
    }))
  }

  function sendMsg() {
    const input = document.getElementById('msg-input')
    const text = input?.value.trim()
    if (!text) return
    if (input) input.value = ''
    const ch = activeChannel, before = getMessages(ch.id)
    const payload = { channel: activeChannel.id, author: myName, authorUid: myUid, role: getState('user')?.role || 'Staff', content: text, reactions: [] }
    if (activeChannel.isDm) payload.participants = [myUid, activeChannel.otherUid].sort()
    createDoc('comm_messages', payload).then(() => {
      // แจ้งเตือนผู้รับ ไม่ใส่เนื้อความ (ผู้ดูแลเห็นรายการแจ้งเตือนได้) · คุยต่อเนื่องไม่เตือนซ้ำ
      if (ch.isDm && shouldPing(before, myUid)) createDoc('notifications', { type: 'system', title: `💬 ${myName} ส่งข้อความส่วนตัวถึงคุณ`, body: 'เปิดแชตในทีมเพื่ออ่าน', link: '/comms', read: false, userId: ch.otherUid, createdAt: new Date().toISOString() }).catch(() => {})
    }).catch(() => {
      showToast('ส่งข้อความไม่สำเร็จ ข้อความยังอยู่ในช่องพิมพ์', 'error')
      const box = document.getElementById('msg-input')
      if (box && !box.value && activeChannel.id === ch.id) box.value = text
    })
  }

  return function cleanupCommHub() { if (unsubChannel) unsubChannel(); unsubDm?.(); clearInterval(heartbeatTimer) }
}
