import { watchDocs, createDoc, updateDocData, listDocs, seedDemoData } from '../../core/db.js'
import { showToast, getState } from '../../core/store.js'
import { formatDate, timeAgo, initials } from '../../utils/format.js'
import { openModal } from '../../utils/modal.js'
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
  { id: 'general', name: '# ทั่วไป', emoji: '💬', desc: 'ประกาศและสนทนาทั่วไป' },
  { id: 'sales', name: '# ทีมขาย', emoji: '🚗', desc: 'เฉพาะทีมขาย' },
  { id: 'service', name: '# ทีมบริการ', emoji: '🔧', desc: 'เฉพาะทีมบริการ' },
  { id: 'management', name: '# บริหาร', emoji: '🏆', desc: 'ผู้บริหารและผู้จัดการ' },
  { id: 'announcements', name: '📢 ประกาศ', emoji: '📢', desc: 'ประกาศสำคัญจากบริหาร' },
]

const AVATAR_COLORS = ['primary', 'accent', 'success', 'warning', 'danger']
function avatarColor(name) {
  let sum = 0; for (const c of String(name || '')) sum += c.charCodeAt(0)
  return AVATAR_COLORS[sum % AVATAR_COLORS.length]
}

export default async function CommHubPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let activeChannel = CHANNELS[0]
  const messages = {} // channel id -> real messages, populated as each channel is subscribed to
  const user = getState('user')
  const myName = user?.displayName || 'ผู้ใช้'
  const myUid = user?.uid || ''
  let staffList = []

  function getMessages(chId) {
    return messages[chId] || []
  }

  container.innerHTML = `<div class="page-content"><div class="empty-state"><div class="empty-icon">⏳</div><div class="empty-title">กำลังโหลด...</div></div></div>`

  try { staffList = (await listDocs('users', [], 'displayName', 'asc', 200)).filter(u => u.uid !== myUid && u.active !== false && u.role !== 'pending') } catch { staffList = [] }
  if (container.__routerGen !== myGen) return

  // Presence จริง — อัปเดต lastActive ของตัวเองทุก 60 วิที่เปิดหน้านี้ค้างอยู่ (เดิมใช้รายชื่อปลอม 3 คนคงที่)
  const heartbeat = () => { if (myUid) updateDocData('users', myUid, { lastActive: new Date().toISOString() }).catch(() => {}) }
  heartbeat()
  const heartbeatTimer = setInterval(heartbeat, 60000)

  // Real-time: สลับ channel ต้อง unsubscribe ตัวเก่าก่อนเสมอ ไม่งั้น listener จะค้างเพิ่มขึ้นทุกครั้งที่สลับ
  // แชทเป็น use-case ตัวอย่างของ real-time ที่สุด — ข้อความคนอื่นต้องขึ้นทันทีโดยไม่รีเฟรช
  let unsubChannel = null
  let firstSnapshotOfChannel = true
  function subscribeChannel(chId) {
    if (unsubChannel) unsubChannel()
    firstSnapshotOfChannel = true
    // (v1.0.1321) 300 ข้อความล่าสุด (เดิมเก่าสุดก่อน — ห้องที่คุยเกิน 300 ข้อความ ข้อความใหม่จะไม่ขึ้นเลย)
    unsubChannel = watchDocs('comm_messages', [['channel', '==', chId]], 'createdAt', 'desc', 300, rows => {
      if (container.__routerGen !== myGen) { unsubChannel(); return }
      messages[chId] = [...rows].reverse()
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

  function renderPage() {
    container.innerHTML = `
      <div class="split-pane" style="display:flex;height:calc(100vh - 56px - var(--bottom-nav-h, 0px));overflow:hidden">
        <!-- Channel list -->
        <div class="split-side" style="width:220px;flex-shrink:0;border-right:1px solid var(--border);display:flex;flex-direction:column;background:var(--surface-2)">
          <div class="dash-h" style="padding:14px 12px;font-weight:700;font-size:0.85rem;color:var(--text-muted);border-bottom:1px solid var(--border)"><span class="fx-chip fx-chip-sm">💬</span> Communication Hub</div>
          <div style="flex:1;overflow-y:auto;padding:8px 0">
            <div style="padding:6px 12px;font-size:0.7rem;color:var(--text-muted);font-weight:600">CHANNELS</div>
            ${CHANNELS.map(ch => `
              <div class="channel-item ${ch.id === activeChannel.id ? 'active' : ''}" data-ch="${ch.id}" style="
                padding:8px 14px;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:0.88rem;
                ${ch.id === activeChannel.id ? 'background:var(--primary-dim);color:var(--primary);font-weight:600' : ''}
                border-radius:0;
              ">
                <span>${ch.emoji}</span>
                <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(ch.name)}</span>
                ${getMessages(ch.id).length ? `<span style="font-size:0.7rem;color:var(--text-muted)">${getMessages(ch.id).length}</span>` : ''}
              </div>
            `).join('')}
          </div>

          <!-- Direct Messages — พนักงานจริงในระบบ พร้อมสถานะออนไลน์จริง (จาก lastActive) -->
          <div style="padding:12px;border-top:1px solid var(--border);max-height:220px;overflow-y:auto">
            <div style="font-size:0.7rem;color:var(--text-muted);font-weight:600;margin-bottom:8px">ข้อความส่วนตัว</div>
            ${!staffList.length ? `<div style="font-size:0.72rem;color:var(--text-muted)">ไม่มีพนักงานอื่นในระบบ</div>` : staffList.map(u => {
              const name = u.displayName || u.email
              const chId = dmChannelId(myUid, u.uid)
              return `
              <div class="dm-item" data-uid="${escHtml(u.uid)}" data-name="${escHtml(name)}" style="display:flex;align-items:center;gap:6px;margin-bottom:6px;cursor:pointer;padding:2px 4px;border-radius:6px;${activeChannel.id===chId?'background:var(--primary-dim)':''}">
                <div style="position:relative">
                  <div style="width:26px;height:26px;border-radius:50%;background:var(--${avatarColor(name)}-dim);display:flex;align-items:center;justify-content:center;font-size:0.65rem;font-weight:700;color:var(--${avatarColor(name)})">${initials(name)}</div>
                  ${isOnline(u) ? `<div style="position:absolute;bottom:0;right:0;width:8px;height:8px;border-radius:50%;background:var(--success);border:1px solid var(--surface-2)"></div>` : ''}
                </div>
                <span style="font-size:0.78rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escHtml(name.split(' ')[0])}</span>
              </div>`
            }).join('')}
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
                ? `<button class="btn btn-primary btn-sm" id="new-announce-btn">📢 ประกาศใหม่</button>`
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
              📢 Channel นี้สำหรับประกาศจากบริหารเท่านั้น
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
      const isMe = m.author === myName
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
              <span style="font-size:0.7rem;color:var(--text-muted)">• ${escHtml(m.role || '')}</span>
            </div>
            <div style="background:${isMe?'var(--primary)':'var(--surface-2)'};color:${isMe?'#fff':'var(--text)'};padding:10px 14px;border-radius:${isMe?'16px 16px 4px 16px':'16px 16px 16px 4px'};font-size:0.88rem;line-height:1.55;white-space:pre-wrap">
              ${escHtml(m.content)}
            </div>
            ${m.reactions?.length ? `<div style="margin-top:4px;display:flex;gap:3px;${isMe?'justify-content:flex-end':''}">
              ${[...new Set(m.reactions)].map(r => `<span style="background:var(--surface-3);border-radius:99px;padding:2px 7px;font-size:0.75rem;cursor:pointer" class="reaction-btn" data-mid="${m.id}" data-r="${r}">${r} ${m.reactions.filter(x=>x===r).length}</span>`).join('')}
            </div>` : ''}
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
        subscribeChannel(activeChannel.id)
        renderPage()
      })
    })

    document.querySelectorAll('.dm-item').forEach(item => {
      item.addEventListener('click', () => {
        const otherUid = item.dataset.uid
        const otherName = item.dataset.name
        activeChannel = { id: dmChannelId(myUid, otherUid), name: '💬 ' + otherName, emoji: '💬', desc: 'ข้อความส่วนตัว', isDm: true, otherUid }
        subscribeChannel(activeChannel.id)
        renderPage()
      })
    })

    const input = document.getElementById('msg-input')
    const sendBtn = document.getElementById('msg-send')
    sendBtn?.addEventListener('click', sendMsg)
    input?.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMsg() }
    })

    document.getElementById('new-announce-btn')?.addEventListener('click', () => {
      const { el, close } = openModal({
        title: '📢 ประกาศใหม่', size: 'md',
        body: `<div style="display:flex;flex-direction:column;gap:12px">
          <div class="input-group"><label class="input-label">ข้อความประกาศ</label><textarea class="input" id="ann-text" rows="5" placeholder="พิมพ์ข้อความประกาศ..."></textarea></div>
        </div>`,
        footer: `<button class="btn btn-secondary" id="anc">ยกเลิก</button><button class="btn btn-primary" id="ans">📢 ประกาศ</button>`
      })
      el.querySelector('#anc').addEventListener('click', close)
      el.querySelector('#ans').addEventListener('click', async () => {
        const txt = el.querySelector('#ann-text').value.trim()
        if (!txt) return
        try {
          await createDoc('comm_messages', { channel: 'announcements', author: myName || 'Owner', role: 'Owner', content: txt, reactions: [] })
          showToast('📢 ประกาศแล้ว', 'success'); close()
        } catch { showToast('ประกาศไม่สำเร็จ', 'error') }
      })
    })

    document.getElementById('pin-msg-btn')?.addEventListener('click', openPinPicker)
    bindUnpin()

    bindReactions()
  }

  function bindUnpin() {
    container.querySelectorAll('.unpin-btn').forEach(b => b.addEventListener('click', () => setPinned(b.dataset.mid, false)))
  }

  function bindReactions() {
    document.querySelectorAll('.reaction-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const msgId = btn.dataset.mid; const r = btn.dataset.r
        const m = getMessages(activeChannel.id).find(x => x.id === msgId)
        if (!m) return
        try { await updateDocData('comm_messages', msgId, { reactions: [...(m.reactions || []), r] }) } catch { /* เพิ่ม reaction พลาดได้ ไม่ใช่การกระทำสำคัญ */ }
      })
    })
  }

  function sendMsg() {
    const input = document.getElementById('msg-input')
    const text = input?.value.trim()
    if (!text) return
    if (input) input.value = ''
    const payload = { channel: activeChannel.id, author: myName, role: getState('user')?.role || 'Staff', content: text, reactions: [] }
    if (activeChannel.isDm) payload.participants = [myUid, activeChannel.otherUid].sort()
    createDoc('comm_messages', payload)
      .catch(() => showToast('ส่งข้อความไม่สำเร็จ', 'error'))
  }

  return function cleanupCommHub() { if (unsubChannel) unsubChannel(); clearInterval(heartbeatTimer) }
}
