import { publicOrigin } from '../../utils/publicLinks.js'
// (v1.0.1128) แท็บ "🤖 ตอบอัตโนมัติ" ในหน้าเชื่อมช่องทาง — เปิด/ปิด AI ตอบลูกค้า + สร้างลีดเองจากแชต
// ค่าเก็บที่ system_integrations/inbox_auto (เจ้าของโปรแกรมแก้ได้คนเดียว) worker อ่านค่านี้ทุก 1 นาที (workers/inboxAuto.js)
import { readDoc, setDocData, listDocs } from '../../core/db.js'
import { showToast, getState } from '../../core/store.js'
import { escHtml as esc } from '../../utils/escape.js'
import { isProgramOwner } from '../../core/hierarchy.js'
import { aiReplyTest } from '../../utils/socialApi.js'
import { isManagerRole } from '../../utils/managerRole.js'

export const AUTO_DEFAULTS = { autoLead: false, autoAssign: false, onlineAssign: false, aiReply: false, aiMode: 'always', aiStart: '08:30', aiEnd: '18:00', aiChannels: 'all', aiName: 'น้องลามิ', aiInfo: '', publicForm: false, leadAlert: true, statusLine: false, apptLine: false, statusAsk: false, serviceDueLine: false, jobReadyLine: false, rateAskLine: false }

// (v1.0.1140) ลิงก์ฟอร์มรับลีดสาธารณะ — accountId = บัญชีโซเชียลที่บันทึกไว้ (ลีดจะติดที่มา/ผู้ดูแลของบัญชีนั้น)
export function leadFormLink(accountId = '', origin = publicOrigin()) {
  const a = String(accountId || '').replace(/[^A-Za-z0-9_-]/g, '')
  return `${origin}/lead.html${a ? '?a=' + a : ''}`
}

export function autoChannelList(status) {
  const extra = status?.line?.extra || []
  return [{ id: 'main', name: 'LINE OA หลัก' }, ...extra.map(c => ({ id: c.id, name: `LINE ${c.name}` })), { id: 'fb', name: 'Facebook Messenger' }, { id: 'ig', name: 'Instagram' }]
}
export function chosenChannels(v = 'all', list = []) {
  if (!v || v === 'all') return new Set(list.map(c => c.id))
  return new Set(String(v).split(',').map(x => x.trim().toLowerCase()).filter(Boolean))
}
export function channelsValue(ids = [], list = []) {
  const all = list.map(c => c.id)
  return all.length && all.every(id => ids.includes(id)) ? 'all' : ids.join(',')
}

export function createAutoTab({ getStatus, rerender }) {
  let cfg = null
  let loading = false
  let saving = false
  const owner = isProgramOwner()
  let testing = false
  let testOut = null // { q, text, handoff } | { q, error }

  async function load() {
    if (loading || cfg) return
    loading = true
    try { cfg = { ...AUTO_DEFAULTS, ...((await readDoc('system_integrations', 'inbox_auto')) || {}) } } catch { cfg = { ...AUTO_DEFAULTS, _noAccess: true } }
    loading = false
    rerender()
  }

  function sw(id, on, label, help) {
    return `<label class="ch-sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${owner ? '' : 'disabled'}><span class="ch-sw-ui" aria-hidden="true"></span><span><b>${label}</b><small>${help}</small></span></label>`
  }

  function html() {
    if (!cfg) { load(); return '<div class="ch-empty">⏳ กำลังโหลด…</div>' }
    const raw = getStatus()
    const st = raw || {}
    const list = autoChannelList(st)
    const chosen = chosenChannels(cfg.aiChannels, list)
    const aiKey = st.ai?.configured
    return `
      <div class="ch-grid2">
        <div class="ch-card">
          <div class="ch-card-h">🤖 AI ตอบลูกค้าอัตโนมัติ ${cfg.aiReply ? '<span class="ch-st on">เปิดอยู่</span>' : '<span class="ch-st">ปิดอยู่</span>'}</div>
          ${!owner ? '<div class="ch-note">เจ้าของโปรแกรมเป็นคนเปิด/ปิดได้ — หน้านี้แสดงสถานะให้ทีมดู</div>' : ''}
          ${raw && !aiKey ? '<div class="ch-note bad">⚠️ ยังไม่ได้ใส่กุญแจ AI ให้ตัวรับแชต — วางกุญแจ AI ที่แท็บ 🧭 วิธีเชื่อม → การ์ด 🔑 กุญแจเชื่อมต่อ (ครั้งเดียว)</div>' : ''}
          ${sw('au-ai', cfg.aiReply, 'ให้ AI ตอบแชตลูกค้า', 'ตอบคำถามเบื้องต้น โปร และขอชื่อ-เบอร์ให้เซลส์โทรกลับ · พนักงานตอบเองเมื่อไหร่ AI หยุด 30 นาที')}
          <div class="ch-auto-row">
            <label class="ch-radio"><input type="radio" name="au-mode" value="always" ${cfg.aiMode !== 'offhours' ? 'checked' : ''} ${owner ? '' : 'disabled'}> ตอบทุกเวลา</label>
            <label class="ch-radio"><input type="radio" name="au-mode" value="offhours" ${cfg.aiMode === 'offhours' ? 'checked' : ''} ${owner ? '' : 'disabled'}> ตอบเฉพาะนอกเวลาทำการ</label>
          </div>
          <div class="ch-auto-row">
            <label class="ch-tlabel">เวลาทำการ <input class="input ch-time" id="au-start" value="${esc(cfg.aiStart)}" inputmode="numeric" maxlength="5" ${owner ? '' : 'disabled'}></label>
            <label class="ch-tlabel">ถึง <input class="input ch-time" id="au-end" value="${esc(cfg.aiEnd)}" inputmode="numeric" maxlength="5" ${owner ? '' : 'disabled'}></label>
          </div>
          <div class="ch-muted">ช่องทางที่ให้ AI ตอบ</div>
          <div class="ch-auto-row">${list.map(c => `<label class="ch-radio"><input type="checkbox" data-au-ch="${esc(c.id)}" ${chosen.has(c.id) ? 'checked' : ''} ${owner ? '' : 'disabled'}> ${esc(c.name)}</label>`).join('')}</div>
          <label class="input-label" for="au-name">ชื่อผู้ช่วย</label>
          <input class="input" id="au-name" maxlength="40" value="${esc(cfg.aiName)}" ${owner ? '' : 'disabled'}>
          <label class="input-label" for="au-info">ข้อมูลโชว์รูมที่ให้ AI ใช้ตอบ</label>
          <div style="font-size:0.72rem;color:var(--text-muted);margin:-2px 0 4px">ชื่อ เบอร์ และที่อยู่จากหน้า ⚙️ ข้อมูลบริษัท ใส่ให้ AI อัตโนมัติแล้ว ช่องนี้ใส่เพิ่ม เช่น เวลาเปิด รุ่นที่ขาย</div>
          <textarea class="input" id="au-info" rows="6" maxlength="3000" placeholder="เช่น ที่อยู่โชว์รูม เวลาเปิด 08:30–18:00 ทุกวัน เบอร์ 0x-xxx-xxxx รุ่นที่ขาย จุดเด่น ทดลองขับได้ทุกวัน" ${owner ? '' : 'disabled'}>${esc(cfg.aiInfo)}</textarea>
          ${owner ? `<button type="button" class="btn btn-secondary btn-sm" id="au-fill" style="margin:6px 0">✨ เติมข้อมูลจากระบบให้</button>` : ''}
          <small class="ch-muted">AI ใช้โปรจากหน้า "แคมเปญ & ดอกเบี้ยเดือนนี้" ให้อัตโนมัติ (เฉพาะโปรที่ลูกค้าเห็นได้) และไม่เคยแต่งราคาเอง</small>
          ${canTest() ? `<div class="ch-aitest">
            <label class="input-label" for="au-q">🧪 ลองถาม AI ก่อนเปิดจริง (ไม่ส่งถึงลูกค้า)</label>
            <div class="ch-aitest-row"><input class="input" id="au-q" maxlength="500" placeholder="เช่น รุ่นนี้ผ่อนเดือนละเท่าไหร่ครับ" value="${esc(testOut?.q || '')}">
            <button type="button" class="btn btn-secondary" id="au-test" ${testing ? 'disabled' : ''}>${testing ? '⏳ กำลังถาม…' : '💬 ลองถาม'}</button></div>
            ${testOut ? (testOut.error ? `<div class="ch-note bad">${esc(testOut.error)}</div>` : `<div class="ch-aitest-out"><b>${esc(cfg.aiName)}:</b> ${esc(testOut.text)}${testOut.handoff ? '<div class="ch-muted">🙋 ข้อความนี้ AI จะส่งต่อให้พนักงานด้วย</div>' : ''}</div>`) : ''}
          </div>` : ''}
        </div>
        <div class="ch-card">
          <div class="ch-card-h">📥 รับลีดจากแชตอัตโนมัติ</div>
          ${sw('au-lead', cfg.autoLead, 'ลูกค้าใหม่ที่ทักมา → สร้างเป็นลูกค้าให้เลย', 'ใช้กับ LINE OA ทุกบัญชี (และ Facebook/IG เมื่อเชื่อมแล้ว) ไม่ต้องกด "เป็น Lead" เอง (ลูกค้าเดิมที่ผูก LINE แล้วไม่สร้างซ้ำ)')}
          ${sw('au-assign', cfg.autoAssign, 'แจกลีดใหม่ให้เซลส์แบบวนคิว', 'เซลส์ที่ลงทะเบียน LINE กับ OA หลักจะได้ลีดคนละราย พร้อมนัดติดตาม 3 ครั้ง และแจ้งเตือนทาง LINE')}
          ${sw('au-online', cfg.onlineAssign === true, 'แจกลีดออนไลน์ให้ทีมขายออนไลน์อัตโนมัติ', 'ลีดใหม่จากฟอร์ม เพจ IG TikTok LINE ที่ยังไม่มีเจ้าของ ส่งให้สมาชิกทีมออนไลน์คนถัดไปทันที (เลือกสมาชิกที่หน้า 💻 ทีมขายออนไลน์)')}
          ${sw('au-alert', cfg.leadAlert !== false, 'แจ้งเตือนทันทีเมื่อมีลีดใหม่ และเมื่อแชตรอตอบ', 'ลีดเข้าทางฟอร์ม TikTok อีเมล หรือ Facebook เมื่อไร ส่ง LINE หาเซลส์ที่ดูแลและเจ้าของ พร้อมแจ้งเตือนในแอป เพื่อโทรกลับได้ภายใน 5 นาที · ถ้าลูกค้าทักแชตแล้วไม่มีใครตอบเกิน 15 นาที (08:30–20:00) จะเตือนอีกครั้ง')}
          ${sw('au-status', cfg.statusLine === true, 'แจ้งสถานะรถให้ลูกค้าทาง LINE อัตโนมัติ', 'เมื่อสถานะใบจองเปลี่ยน (ไฟแนนซ์อนุมัติ รถถึง นัดส่งมอบ ส่งมอบแล้ว) ระบบส่งข้อความให้ลูกค้าเอง ภายใน 10 นาที · ส่งเฉพาะลูกค้าที่สแกน QR "🔗 ผูก LINE" แล้ว และไม่ได้พิมพ์ "เลิกรับ" · ไม่ส่งย้อนหลังสถานะเดิม')}
          ${sw('au-appt', cfg.apptLine === true, 'เตือนนัดพรุ่งนี้ให้ลูกค้าทาง LINE', 'ทุกวันราว 17:00 น. ระบบส่งข้อความเตือนลูกค้าที่มีนัดพรุ่งนี้ — นัดรับรถ (วันนัดส่งมอบในใบจอง) นัดทดลองขับ นัดเข้าโชว์รูม และนัดเข้าศูนย์บริการ · ส่งเฉพาะลูกค้าที่ผูก LINE แล้ว ไม่เลิกรับ · คนละ 1 ข้อความต่อวัน · ช่วยลดลูกค้าลืมนัด')}
          ${sw('au-svcdue', cfg.serviceDueLine === true, 'เตือนรถใกล้ถึงกำหนดเข้าศูนย์ทาง LINE', 'ทุกวันราว 10:00 น. ระบบส่งข้อความหาลูกค้าที่รถจะครบกำหนดเข้าศูนย์ภายใน 7 วัน (จากหน้า ศูนย์บริการ › แจ้งเตือนเช็คระยะ ที่ยังไม่จองคิว) ชวนตอบกลับเพื่อนัดวัน · จับคู่ลูกค้าด้วยเบอร์โทร ส่งเฉพาะคนที่ผูก LINE แล้ว ไม่เลิกรับ · รายการละ 1 ครั้ง')}
          ${sw('au-jobready', cfg.jobReadyLine === true, 'แจ้งลูกค้าทาง LINE เมื่อรถซ่อม/เช็กระยะเสร็จ', 'เมื่อใบงานในหน้า ศูนย์บริการ › ใบงาน (Job Card) เปลี่ยนเป็น "เสร็จแล้ว" ระบบส่งข้อความบอกลูกค้าว่ารถพร้อมรับ (ภายในราว 10 นาที ช่วง 08:00–19:59 น.) · จับคู่ลูกค้าด้วยแฟ้มลูกค้าหรือเบอร์โทร ส่งเฉพาะคนที่ผูก LINE แล้ว ไม่เลิกรับ · ใบงานละ 1 ครั้ง')}
          ${sw('au-rateask', cfg.rateAskLine === true, 'ขอคะแนนการบริการหลังรับรถทาง LINE', 'ทุกวันราว 11:00 น. ลูกค้าที่รับรถไปแล้ว 3–10 วันและยังไม่ได้ให้คะแนน จะได้ข้อความถามว่าใช้รถเป็นอย่างไร พร้อมลิงก์ให้กดดาว 1–5 · ผลเข้าหน้า CSAT และแจ้งเซลส์ทันที (≤2 ดาวแจ้งเจ้าของด้วย) · ส่งเฉพาะคนที่ผูก LINE แล้ว ไม่เลิกรับ · ใบจองละ 1 ครั้ง')}
          ${sw('au-ask', cfg.statusAsk === true, 'ลูกค้าถาม "รถมาเมื่อไหร่" ตอบให้เองทาง LINE', 'ลูกค้าที่ผูก LINE แล้วพิมพ์ถาม เช่น รถมาเมื่อไหร่ / สถานะรถ / ได้รถวันไหน ระบบตอบสถานะใบจองของลูกค้าคนนั้นทันที พร้อมวันที่คาดว่ารถถึง (ประมาณการ) · ถาม "รถซ่อมเสร็จยัง" ก็ตอบสถานะใบงานศูนย์บริการของลูกค้าเอง · ถาม "เช็คระยะครั้งหน้าเมื่อไหร่" ตอบวันครบกำหนดจากหน้าแจ้งเตือนเช็คระยะ · ถาม "นัดวันไหน" ตอบนัดทดลองขับ/โชว์รูม/ศูนย์ที่ยังไม่ถึง · ไม่บอกข้อมูลลูกค้าคนอื่นหรือข้อมูลภายใน · ข้อความขึ้นในกล่องแชตให้ทีมเห็น')}
          ${sw('au-form', cfg.publicForm, 'เปิดฟอร์มให้ลูกค้าฝากชื่อ-เบอร์เอง', 'ลิงก์หน้าเดียว ลูกค้ากรอกชื่อ เบอร์ รุ่นที่สนใจ แล้วเข้าเป็นลูกค้าในโปรแกรมทันที — ใช้กับช่องทางที่ดึงแชตไม่ได้ (TikTok, เพจ/LINE ส่วนตัว, ป้ายที่บูธ)')}
          <div class="ch-formlink"><code>${esc(leadFormLink())}</code><button type="button" class="btn btn-secondary btn-xs" data-copy-form="">📋 คัดลอกลิงก์</button><button type="button" class="btn btn-secondary btn-xs" data-qr-form="">🔳 QR</button><a class="btn btn-ghost btn-xs" href="${esc(leadFormLink())}" target="_blank" rel="noopener">ดูฟอร์ม ↗</a></div>
          <small class="ch-muted">อยากรู้ว่าลีดมาจากบัญชีไหน: แท็บ 👥 บัญชี → กด 🔗 ที่บัญชีนั้น จะได้ลิงก์เฉพาะ (บัญชีของเซลส์ ลีดจะเข้าชื่อเซลส์คนนั้นเลย) ไปวางในไบโอ</small>
          <div class="ch-note">📞 ลูกค้าพิมพ์เบอร์มือถือมาในแชต ระบบใส่เบอร์ให้ลูกค้าคนนั้นเอง (เฉพาะคนที่ยังไม่มีเบอร์ และจดโน้ตไว้ให้)</div>
          <div class="ch-note">💡 แชตที่ต้องการพนักงานจะขึ้นป้าย 🙋 ในแชตรวม · ในแต่ละแชตกด "⏸ หยุด AI" ได้ถ้าอยากคุยเอง</div>
          ${owner ? `<button type="button" class="btn btn-primary" id="au-save" ${saving ? 'disabled' : ''}>${saving ? '⏳ กำลังบันทึก…' : '💾 บันทึก'}</button>` : ''}
        </div>
      </div>`
  }

  function read(root) {
    const $ = s => root.querySelector(s)
    const list = autoChannelList(getStatus())
    const ids = [...root.querySelectorAll('[data-au-ch]')].filter(x => x.checked).map(x => x.dataset.auCh)
    const hm = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '').trim()) ? String(v).trim() : null)
    return {
      aiReply: !!$('#au-ai')?.checked, autoLead: !!$('#au-lead')?.checked, autoAssign: !!$('#au-assign')?.checked, onlineAssign: !!$('#au-online')?.checked, publicForm: !!$('#au-form')?.checked, leadAlert: $('#au-alert') ? !!$('#au-alert').checked : true, statusLine: !!$('#au-status')?.checked, apptLine: !!$('#au-appt')?.checked, serviceDueLine: !!$('#au-svcdue')?.checked, jobReadyLine: !!$('#au-jobready')?.checked, rateAskLine: !!$('#au-rateask')?.checked, statusAsk: !!$('#au-ask')?.checked,
      aiMode: root.querySelector('[name="au-mode"]:checked')?.value === 'offhours' ? 'offhours' : 'always',
      aiStart: hm($('#au-start')?.value), aiEnd: hm($('#au-end')?.value),
      aiChannels: channelsValue(ids, list),
      aiName: ($('#au-name')?.value || '').trim().slice(0, 40) || AUTO_DEFAULTS.aiName,
      aiInfo: ($('#au-info')?.value || '').slice(0, 3000),
    }
  }

  async function save(root) {
    const v = read(root)
    if (!v.aiStart || !v.aiEnd) { showToast('ใส่เวลาแบบ 24 ชั่วโมง เช่น 08:30 และ 18:00', 'error'); return }
    if (v.aiChannels === '') { showToast('เลือกอย่างน้อย 1 ช่องทางให้ AI ตอบ', 'error'); return }
    saving = true; rerender()
    try {
      await setDocData('system_integrations', 'inbox_auto', v)
      cfg = { ...cfg, ...v }
      showToast(v.aiReply ? '✅ บันทึกแล้ว — AI เริ่มตอบภายใน 1 นาที' : '✅ บันทึกแล้ว', 'success')
    } catch (e) { showToast(e.message || 'บันทึกไม่สำเร็จ', 'error') }
    saving = false; rerender()
  }

  function canTest() {
    return owner || isManagerRole() || (getState('role') || getState('user')?.role) === 'marketing'
  }

  async function test(root) {
    const q = (root.querySelector('#au-q')?.value || '').trim()
    if (!q) { showToast('พิมพ์คำถามที่อยากลองก่อน', 'error'); return }
    const draft = owner ? read(root) : undefined
    if (draft) { cfg = { ...cfg, ...Object.fromEntries(Object.entries(draft).filter(([, v]) => v != null)) } }
    testing = true; testOut = { q, text: '' }; rerender()
    try {
      const r = await aiReplyTest(q, draft)
      testOut = r.ok ? { q, text: r.text, handoff: r.handoff }
        : { q, error: r.reason === 'nokey' ? '⚠️ ยังไม่ได้ใส่กุญแจ AI — วางได้ที่แท็บ 🧭 วิธีเชื่อม → การ์ด 🔑 กุญแจเชื่อมต่อ' : 'AI ไม่ได้ตอบ ลองถามใหม่อีกครั้ง' }
    } catch (e) { testOut = { q, error: e.message || 'ถามไม่สำเร็จ' } }
    testing = false; rerender()
  }

  // (v1.0.1147) ร่างข้อมูลโชว์รูมจากข้อมูลบริษัท + รุ่นรถในระบบ ใส่ลงช่องให้ตรวจก่อน (ยังไม่บันทึกจนกว่าจะกด 💾)
  async function fill(root) {
    const box = root.querySelector('#au-info')
    const btn = root.querySelector('#au-fill')
    if (!box) return
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังรวบรวม…' }
    try {
      const [db, { buildShowroomInfo }] = await Promise.all([import('../../data/vehicleDatabase.js'), import('../../utils/showroomInfo.js')])
      const company = (await listDocs('company_profile', [], 'createdAt', 'asc', 1).catch(() => []))[0] || {}
      const draft = buildShowroomInfo({ company, vehicles: db.getVehicles(), dealerBrands: db.DEALER_BRANDS })
      const cur = box.value.trim()
      box.value = (cur ? cur + '\n\n' + draft : draft).slice(0, 3000)
      box.rows = 12
      box.focus()
      showToast('✨ ใส่ร่างให้แล้ว — ตรวจ ลบรุ่นที่ไม่ได้ขาย แก้ราคาและเวลาเปิดให้ตรง แล้วกด 💾 บันทึก (AI จะตอบลูกค้าตามนี้)', 'success', 9000)
    } catch (e) { showToast(e.message || 'รวบรวมข้อมูลไม่สำเร็จ', 'error') }
    if (btn) { btn.disabled = false; btn.textContent = '✨ เติมข้อมูลจากระบบให้' }
  }

  return { html, save, read, test, fill }
}
