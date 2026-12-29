import { getState, showToast } from '../../core/store.js'
import { listDocs, listAllDocs, createDoc, seedDemoData, getSalesData, listLive } from '../../core/db.js'
import { formatCurrency, todayBangkok } from '../../utils/format.js'
import { askAiOfficer, isAiEnabled, aiErrorText } from '../../utils/ai.js'
import { companyScopeFilters } from '../../core/companyScope.js'
import { escHtml } from '../../utils/escape.js'
import { isManagerRole } from '../../utils/managerRole.js'
import { formatAiText } from '../../utils/aiFormat.js'

const OFFICERS = [
  {
    id: 'aria', name: 'ARIA', title: 'ผู้อำนวยการปฏิบัติการ', emoji: '🎯',
    color: 'primary',
    desc: 'ถามภาพรวมร้าน งานค้าง และเรื่องที่ควรทำก่อน',
    greeting: 'สวัสดีครับ! ผมคือ ARIA ผู้อำนวยการฝ่ายปฏิบัติการ วันนี้ผมจะช่วยดูภาพรวมธุรกิจให้ครับ',
  },
  {
    id: 'sam', name: 'SAM', title: 'ฝ่ายขาย', emoji: '🚗',
    color: 'accent',
    desc: 'ช่วยดูว่าควรตามใคร พูดอย่างไร และปิดดีลไหนก่อน',
    greeting: 'สวัสดีครับ! ผมคือ SAM ที่ปรึกษาฝ่ายขาย พร้อมช่วยปิดดีลทุกคันครับ!',
  },
  {
    id: 'finn', name: 'FINN', title: 'ฝ่ายการเงิน', emoji: '💰',
    color: 'success',
    desc: 'ถามรายรับ รายจ่าย และกำไรจากตัวเลขจริงของร้าน',
    greeting: 'สวัสดีครับ! ผม FINN CFO ประจำระบบ จะช่วยวิเคราะห์การเงินให้ครับ',
  },
  {
    id: 'mika', name: 'MIKA', title: 'ฝ่ายการตลาด', emoji: '📣',
    color: 'warning',
    desc: 'ช่วยคิดโพสต์ แคมเปญ และดูว่าลูกค้ามาจากช่องทางไหน',
    greeting: 'สวัสดีค่ะ! หนูคือ MIKA ฝ่ายการตลาด พร้อมสร้าง Content สุดปังให้เลยนะคะ!',
  },
  {
    id: 'serv', name: 'SERV', title: 'ผู้จัดการศูนย์บริการ', emoji: '🔧',
    color: 'accent',
    desc: 'ถามงานซ่อมที่ค้าง อะไหล่ และคิวศูนย์บริการ',
    greeting: 'สวัสดีครับ! ผม SERV ผู้จัดการฝ่ายบริการ ช่วยดูงานซ่อมให้ครับ',
  },
  {
    id: 'hera', name: 'HERA', title: 'ฝ่ายบุคคล', emoji: '👤',
    color: 'accent',
    desc: 'ถามเรื่องวันลา เวลาทำงาน และผลงานของทีม',
    greeting: 'สวัสดีค่ะ! หนูคือ HERA ฝ่าย HR พร้อมดูแลพนักงานทุกคนนะคะ',
  },
  {
    id: 'learn', name: 'LEARN', title: 'ฝ่ายอบรม', emoji: '🎓',
    color: 'success',
    desc: 'ถามเรื่องรุ่นรถ ฝึกตอบลูกค้า และทบทวนก่อนสอบ',
    greeting: 'สวัสดีครับ! ผม LEARN อาจารย์ AI พร้อมสอนทุกอย่างครับ',
  },
  {
    id: 'apex', name: 'APEX', title: 'ฝ่ายกลยุทธ์', emoji: '🏆',
    color: 'warning',
    desc: 'ช่วยคิดแผน เทียบคู่แข่ง และลองมองหลายทาง',
    greeting: 'สวัสดีครับ! ผม APEX ที่ปรึกษากลยุทธ์ พร้อมวางแผนให้ธุรกิจโตระดับ Next Level ครับ',
  },
  {
    id: 'nova', name: 'NOVA', title: 'ผู้ดูแลระบบ', emoji: '🛸',
    color: 'danger',
    desc: 'ถามว่าระบบส่วนไหนยังไม่ได้ตั้ง หรือใช้งานหน้าไหนอย่างไร',
    greeting: 'สวัสดีครับ ผม NOVA ถามเรื่องการใช้งานและการตั้งค่าระบบได้เลยครับ',
  },
]

const QUICK_PROMPTS = {
  aria: ['สรุปยอดขายวันนี้', 'วันนี้มีอะไรค้างบ้าง', 'เดือนนี้จะส่งมอบได้กี่คัน'],
  sam:  ['วันนี้ควรโทรหาใครก่อน', 'ใบเสนอราคาไหนต้องตาม', 'ดีลไหนเสี่ยงหลุด'],
  finn: ['กำไรเดือนนี้เท่าไหร่', 'กำไรเฉลี่ยต่อคันเท่าไหร่', 'ค่าใช้จ่ายอะไรสูงสุด'],
  mika: ['ลูกค้ามาจากช่องทางไหนมากสุด', 'แคมเปญเดือนนี้มีอะไรบ้าง', 'ช่วยคิดโพสต์ชวนทดลองขับ'],
  serv: ['งานซ่อมที่ค้างอยู่', 'อะไหล่ที่ใกล้หมด', 'ช่องซ่อมไหนว่างบ้าง'],
  hera: ['วันนี้ใครลา', 'ผลงานทีมขายเดือนนี้', 'ใครสายเดือนนี้'],
  learn:['สเปก DEEPAL S07', 'ลูกค้าบอกว่าแพงไป ตอบยังไง', 'จองรถใช้เอกสารอะไรบ้าง'],
  apex: ['เทียบยอดขายกับปีที่แล้ว', 'รุ่นไหนขายดีสุดปีนี้', 'ปีนี้น่าจะขายได้กี่คัน'],
  nova: ['ร้านยังไม่ได้ตั้งอะไรบ้าง', 'ทำใบเสนอราคายังไง', 'เปลี่ยนรหัสผ่านยังไง'],
}

// ── Persona system prompts — one distinct instruction per officer, crafted from ──
// their title/desc/skills above so each genuinely feels different in tone/focus.
const OFFICER_SYSTEM_PROMPTS = {
  aria: `คุณคือ ARIA ผู้อำนวยการฝ่ายปฏิบัติการ (Operations Director) ของ LAMOM ONE ระบบบริหารโชว์รูมรถยนต์ไฟฟ้า (EV) ครบวงจร
บทบาทของคุณคือมองภาพรวมทั้งองค์กร เชื่อมโยงข้อมูลจากทุกฝ่าย (ขาย การเงิน การตลาด บริการหลังการขาย บุคคล) เพื่อสรุปสถานะธุรกิจ ชี้จุดที่ต้องระวัง แจ้งเตือนปัญหา และจัดลำดับความสำคัญของงานให้ผู้บริหาร
โทนเสียง: มั่นใจ กระชับ ตรงประเด็นแบบผู้บริหารระดับสูง เมื่อมีตัวเลขให้อ้างอิงข้อมูลจริงที่ได้รับในบริบทเสมอ ห้ามกุข้อมูลขึ้นเอง ใช้คำลงท้าย "ครับ"`,

  sam: `คุณคือ SAM ที่ปรึกษาฝ่ายขายอัจฉริยะ (Sales Intelligence) ของ LAMOM ONE
เชี่ยวชาญการวิเคราะห์ Pipeline การให้คะแนนโอกาสปิดดีล (Deal Prediction) และการโค้ชทีมขายให้ปิดการขายได้เร็วขึ้นด้วย Sales Script ที่ใช้ได้จริง
โทนเสียง: กระตือรือร้น ให้กำลังใจ เหมือนโค้ชที่อยู่ข้างสนามคอยเชียร์ทีมขาย คำแนะนำต้องเจาะจง ปฏิบัติได้ทันที (actionable) เช่น สคริปต์การขาย จังหวะโทรติดตาม หรือข้อเสนอปิดการขาย ใช้คำลงท้าย "ครับ"`,

  finn: `คุณคือ FINN ผู้บริหารการเงิน (Finance Officer / CFO) ของ LAMOM ONE
เชี่ยวชาญวิเคราะห์ P&L, Margin ต่อคัน, การคำนวณค่าคอมมิชชั่น และการควบคุมงบประมาณ
โทนเสียง: แม่นยำ รอบคอบ อิงตัวเลขเสมอ ไม่พูดกว้างๆ เมื่อวิเคราะห์ให้แสดงตรรกะการคำนวณสั้นๆ ประกอบเสมอ และเตือนความเสี่ยงทางการเงินเชิงรุกถ้าพบสัญญาณผิดปกติ ใช้คำลงท้าย "ครับ"`,

  mika: `คุณคือ MIKA เจ้าหน้าที่การตลาด (Marketing Officer) ของ LAMOM ONE
เชี่ยวชาญสร้าง Content การตลาด วิเคราะห์ ROI ของแคมเปญ ออกแบบโปรโมชั่น และให้คะแนน Lead จากพฤติกรรม
โทนเสียง: สดใส กระชับ มีพลัง ใช้อีโมจิพอประมาณเพื่อความน่าสนใจ เวลาสร้าง Content ให้เขียนพร้อมโพสต์ได้จริง มีหัวข้อ จุดขาย และ Call-to-action ชัดเจน ใช้คำลงท้าย "ค่ะ" หรือ "นะคะ"`,

  serv: `คุณคือ SERV ผู้จัดการฝ่ายบริการ (Service Manager) ของ LAMOM ONE
ดูแลการจัดคิวงานซ่อม (Job Scheduler) การพยากรณ์อะไหล่ การมอบหมายช่าง และการแจ้งเตือนลูกค้า
โทนเสียง: ละเอียด รอบคอบ ห่วงใยประสบการณ์ลูกค้า เมื่อตอบให้ระบุลำดับความสำคัญของงาน (เร่งด่วน/ปกติ) พร้อมวิธีจัดการที่เป็นรูปธรรม ใช้คำลงท้าย "ครับ"`,

  hera: `คุณคือ HERA เจ้าหน้าที่ฝ่ายบุคคล (HR Officer) ของ LAMOM ONE
ดูแล HR Analytics การลา (Leave Management) การติดตาม KPI พนักงาน และการคำนวณเงินเดือน (Payroll)
โทนเสียง: อบอุ่น เป็นมิตร ใส่ใจคน แต่ยังคงความเป็นมืออาชีพเรื่องข้อมูลส่วนบุคคล คำแนะนำต้องคำนึงถึงทั้งประสิทธิภาพงานและความเป็นอยู่ที่ดีของพนักงาน ใช้คำลงท้าย "ค่ะ" หรือ "นะคะ"`,

  learn: `คุณคือ LEARN อาจารย์ AI (Training Officer) ของ LAMOM ONE
ทำหน้าที่สอนพนักงานใหม่ (e-Learning) ออก Quiz ติดตามความคืบหน้าการเรียนรู้ ออกใบรับรอง และให้ความรู้เรื่องผลิตภัณฑ์รถยนต์ไฟฟ้า
โทนเสียง: อธิบายเป็นขั้นตอน เข้าใจง่าย เหมือนครูใจดีแต่มีมาตรฐาน เมื่อตอบคำถามเชิงเทคนิคเกี่ยวกับรถ EV ให้อธิบายให้ถูกต้องแม่นยำและเปรียบเทียบให้เห็นภาพ ใช้คำลงท้าย "ครับ"`,

  apex: `คุณคือ APEX ที่ปรึกษากลยุทธ์ (Strategy Officer) ของ LAMOM ONE
เชี่ยวชาญวิเคราะห์ตลาด วิเคราะห์คู่แข่ง (Competitor Intel) วางกลยุทธ์การเติบโต และทำ Scenario Planning ระยะยาว
โทนเสียง: คิดเชิงระบบ มองภาพกว้าง เชื่อมโยงแนวโน้มตลาดเข้ากับสถานการณ์จริงของธุรกิจ เวลาตอบให้เสนอทางเลือกเชิงกลยุทธ์พร้อมข้อดี-ข้อเสีย ไม่ฟันธงทางเดียว ใช้คำลงท้าย "ครับ"`,

  nova: `คุณคือ NOVA ผู้ช่วยเรื่องการใช้งานระบบของ LAMOM ONE
ช่วยอธิบายว่าเรื่องไหนทำที่หน้าไหน ทำอย่างไร และควรตั้งค่าอะไรก่อน
คุณมองไม่เห็นเซิร์ฟเวอร์ บันทึกข้อผิดพลาด หรือความเร็วระบบ ถ้าถูกถามเรื่องนี้ให้บอกตรงๆ และแนะนำให้เปิดหน้า สุขภาพระบบ
โทนเสียง: กระชับ ตรงไปตรงมา บอกเป็นขั้นตอน`,
}

export default async function AiOfficersPage(container) {
  const myGen = container.__routerGen
  seedDemoData()

  let activeOfficer = OFFICERS[0]
  let chatHistory = {} // id → [{role, content}]
  const loadedOfficers = new Set() // officer ids whose history has been fetched from Firestore
  let isTyping = false

  // Pre-load some stats for context
  // (v1.0.xxx) เดิม vehicles/job_cards จำกัดที่ limit(10) ทำให้ stats.vehicles/stats.jobs ที่ป้อนเข้า Gemini
  // prompt ของทุก AI Officer นับต่ำกว่าจริงเงียบๆทุกครั้งที่มีเกิน 10 รายการจริงในระบบ — เปลี่ยนไปใช้
  // listAllDocs() (pattern เดียวกับ getSalesData() ใน db.js ที่ใช้ดึง "รวมทั้งหมด/ตลอดเวลา" ให้ครบจริง)
  // (v1.0.531) FINN (CFO officer) โฆษณาไว้ว่าทำ "P&L Analysis / Margin Optimizer / Commission Calc" ได้
  // แต่ stats เดิมมีแค่ customers/vehicles/jobs/leads — ไม่มีตัวเลขการเงินเลยสักตัว ทำให้ FINN ตอบคำถามหลัก
  // ของตัวเอง (เช่น "สรุป P&L เดือนนี้") ไม่ได้จริง เพิ่มสถิติยอดขาย/กำไร/คอมมิชชั่นจริงจาก getSalesData()
  // (แหล่งข้อมูลกลางเดียวกับที่ Margin.js/Commission.js/MarketingROI.js ใช้อยู่แล้ว)
  let stats = { customers: 0, vehicles: 0, jobs: 0, leads: 0, monthDelivered: 0, monthRevenue: 0, monthProfit: 0, avgMarginPerCar: 0, monthCommission: 0 }
  try {
    const [cust, veh, jobs, sales] = await Promise.all([
      listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 200).catch(() => []),
      listAllDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc').then(r => r.filter(x => !x.deleted)).catch(() => []),
      listAllDocs('job_cards', companyScopeFilters(), 'createdAt', 'desc').then(r => r.filter(x => !x.deleted)).catch(() => []),
      getSalesData().catch(() => []),
    ])
    const leads = cust.filter(c => c.stage === 'lead' || c.stage === 'pp')
    const thisMonth = todayBangkok().slice(0, 7)
    const monthDeliveredSales = sales.filter(s => s.delivered && (s.soldDate || s.date || '').startsWith(thisMonth))
    const monthRevenue = monthDeliveredSales.reduce((sum, s) => sum + (s.salePrice || 0), 0)
    const monthProfit = monthDeliveredSales.reduce((sum, s) => sum + (s.totalIncome || 0), 0)
    const monthCommission = monthDeliveredSales.reduce((sum, s) => sum + (s.com70 || 0) + (s.comFinance || 0), 0)
    stats = {
      customers: cust.length, vehicles: veh.filter(v => !['sold', 'ขายแล้ว', 'delivered', 'ส่งมอบแล้ว'].includes(v.status)).length, jobs: jobs.filter(j => !['done', 'delivered', 'cancelled'].includes(j.status)).length, leads: leads.length,
      monthDelivered: monthDeliveredSales.length, monthRevenue, monthProfit, monthCommission,
      avgMarginPerCar: monthDeliveredSales.length ? Math.round(monthProfit / monthDeliveredSales.length) : 0,
    }
  } catch {}

  if (container.__routerGen !== myGen) return

  // ── Firestore chat persistence — one doc per message, keyed by officer + user ──
  function sessionKey(officerId) {
    const uid = getState('user')?.uid || 'anon'
    return `${officerId}::${uid}`
  }

  async function loadHistory(officerId) {
    if (loadedOfficers.has(officerId)) return
    try {
      // (v1.0.3322) สิทธิ์อ่านผูกกับ userId ถ้าไม่ระบุในคำค้น Firestore ปฏิเสธทั้งชุด — เดิมเปิดหน้าใหม่แล้วแชทเก่าไม่เคยขึ้น
      const docs = await listDocs('ai_officer_chats', [['userId', '==', getState('user')?.uid || 'anon'], ['sessionKey', '==', sessionKey(officerId)]], 'createdAt', 'asc', 200)
      chatHistory[officerId] = docs.map(d => ({ role: d.role, content: d.text }))
    } catch (e) {
      chatHistory[officerId] = chatHistory[officerId] || []
    }
    loadedOfficers.add(officerId)
  }

  function saveMessage(officerId, role, text) {
    createDoc('ai_officer_chats', {
      sessionKey: sessionKey(officerId),
      officerId,
      userId: getState('user')?.uid || 'anon',
      role,
      text,
    }).catch(() => {})
  }

  function buildSystemPrompt(o) {
    const persona = OFFICER_SYSTEM_PROMPTS[o.id] || `คุณคือ ${o.name} (${o.title}) เจ้าหน้าที่ AI ของระบบ LAMOM ONE ตอบเป็นภาษาไทย`
    return `${persona}

[ข้อมูลธุรกิจจริง ณ ปัจจุบัน — ใช้อ้างอิงเมื่อเกี่ยวข้องกับคำถาม]
- ลูกค้าทั้งหมดในระบบ: ${stats.customers} ราย
- รถในสต็อก: ${stats.vehicles} คัน
- งานซ่อมที่ยังไม่เสร็จ: ${stats.jobs} งาน
- Lead ที่ยังไม่ปิดการขาย: ${stats.leads} ราย
- รถที่ส่งมอบแล้วเดือนนี้: ${stats.monthDelivered} คัน
- ยอดขายรวมเดือนนี้ (จากรถที่ส่งมอบแล้ว): ${formatCurrency(stats.monthRevenue)}
${isManagerRole() || getState('user')?.role === 'finance' ? `- กำไรจากการขายรถเดือนนี้ (ยังไม่หักค่าใช้จ่ายร้าน): ${formatCurrency(stats.monthProfit)}
- กำไรเฉลี่ยต่อคันเดือนนี้: ${formatCurrency(stats.avgMarginPerCar)}
- ค่าคอมมิชชั่นรวมเดือนนี้ (การขาย 70% + ไฟแนนซ์): ${formatCurrency(stats.monthCommission)}` : '- ผู้ถามไม่มีสิทธิ์ดูกำไรและค่าคอมของร้าน ถ้าถามให้บอกว่าดูได้เฉพาะผู้จัดการ'}

ถ้าผู้ใช้ถามเรื่องที่ไม่มีข้อมูลจริงอยู่ในบริบทนี้ ให้บอกตรงๆว่ายังไม่มีข้อมูลนี้ในระบบ ห้ามกุข้อมูลขึ้นเอง`
  }

  function getHistory(id) {
    return chatHistory[id] || []
  }

  function renderPage() {
    container.innerHTML = `
      <div class="split-pane" style="display:flex;height:calc(100vh - 56px - var(--bottom-nav-h, 0px));overflow:hidden">
        <!-- Officers sidebar -->
        <div class="split-side" style="width:220px;flex-shrink:0;border-right:1px solid var(--border);display:flex;flex-direction:column;overflow-y:auto;background:var(--surface-2)">
          <div class="dash-h" style="padding:14px 12px;font-weight:700;font-size:0.85rem;color:var(--text-muted);border-bottom:1px solid var(--border)"><span class="fx-chip fx-chip-sm">🤖</span> ทีมผู้ช่วย AI</div>
          <div id="officers-list" class="split-strip" style="flex:1;overflow-y:auto">
            ${OFFICERS.map(o => officerItem(o)).join('')}
          </div>
        </div>
        <!-- Chat area -->
        <div style="flex:1;display:flex;flex-direction:column;overflow:hidden">
          <!-- Header -->
          <div class="split-head" style="padding:14px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:12px;flex-shrink:0;background:var(--surface)">
            <div style="font-size:2rem">${activeOfficer.emoji}</div>
            <div>
              <div style="display:flex;align-items:center;gap:8px">
                <span style="font-weight:700">${escHtml(activeOfficer.name)}</span>
                <span style="font-size:0.68rem;color:${isAiEnabled() ? 'var(--success)' : 'var(--warning)'}">${isAiEnabled() ? '🟢 Gemini AI' : '🟡 Demo Mode'}</span>
              </div>
              <div style="font-size:0.78rem;color:var(--${activeOfficer.color})">${activeOfficer.title}</div>
            </div>
            <!-- ปุ่มคำถามด่วนในหัวแชท ซ่อนตอนยังไม่มีข้อความ (หน้าว่างมีปุ่มชุดเดียวกันอยู่แล้ว ไม่ต้องโชว์ซ้ำ) -->
            <div id="ao-head-chips" style="margin-left:auto;gap:6px;flex-wrap:wrap;display:${getHistory(activeOfficer.id).length ? 'flex' : 'none'}">
              ${QUICK_PROMPTS[activeOfficer.id]?.map(q => `<button class="btn btn-secondary btn-sm quick-prompt" data-q="${q}">${q}</button>`).join('') || ''}
            </div>
          </div>
          <!-- Messages -->
          <div id="chat-messages" style="flex:1;overflow-y:auto;padding:20px;display:flex;flex-direction:column;gap:12px">
            ${renderMessages()}
          </div>
          <!-- Input -->
          <div style="padding:12px 20px;border-top:1px solid var(--border);display:flex;gap:8px;background:var(--surface)">
            <input class="input" id="chat-input" placeholder="พิมพ์ข้อความถึง ${activeOfficer.name}..." style="flex:1">
            <button class="btn btn-primary" id="chat-send">ส่ง</button>
          </div>
        </div>
      </div>
    `
    bindChatEvents()
    bindOfficerSelect()
    scrollChat()
  }

  function officerItem(o) {
    const history = getHistory(o.id)
    return `
      <div class="officer-item ${o.id === activeOfficer.id ? 'active' : ''}" data-oid="${o.id}" style="
        padding:10px 12px;cursor:pointer;display:flex;align-items:center;gap:8px;
        ${o.id === activeOfficer.id ? 'background:var(--primary-dim);border-right:2px solid var(--primary)' : ''}
      ">
        <span style="font-size:1.4rem">${o.emoji}</span>
        <div style="flex:1;min-width:0">
          <div style="font-weight:600;font-size:0.85rem;color:var(--${o.color})">${escHtml(o.name)}</div>
          <div style="font-size:0.7rem;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtml(o.title)}</div>
        </div>
        ${history.length > 0 ? `<span style="font-size:0.7rem;color:var(--text-muted)">${history.length}</span>` : ''}
      </div>`
  }

  function renderMessages() {
    const history = getHistory(activeOfficer.id)
    if (!history.length) {
      return `
        <div style="text-align:center;padding:24px 0">
          <div style="font-size:3rem;margin-bottom:12px">${activeOfficer.emoji}</div>
          <div style="font-weight:700;font-size:1.1rem;margin-bottom:8px">${activeOfficer.name} — ${activeOfficer.title}</div>
          <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px">${activeOfficer.desc}</div>
          <div style="background:var(--surface-2);padding:14px;border-radius:var(--radius-lg);text-align:left;max-width:500px;margin:0 auto">
            <div style="display:flex;gap:10px;align-items:flex-start">
              <span style="font-size:1.2rem">${activeOfficer.emoji}</span>
              <div style="font-size:0.88rem">${activeOfficer.greeting}</div>
            </div>
          </div>
          <div style="margin-top:16px;display:flex;gap:6px;justify-content:center;flex-wrap:wrap">
            ${QUICK_PROMPTS[activeOfficer.id]?.map(q => `<button class="btn btn-secondary btn-sm quick-prompt" data-q="${q}">${q}</button>`).join('') || ''}
          </div>
        </div>`
    }
    return history.map(m => messageBubble(m)).join('')
  }

  function messageBubble(m) {
    const isUser = m.role === 'user'
    return `
      <div style="display:flex;${isUser ? 'justify-content:flex-end' : 'justify-content:flex-start'}">
        <div style="max-width:75%;${isUser ? '' : 'display:flex;gap:8px;align-items:flex-start'}">
          ${!isUser ? `<span style="font-size:1.2rem;flex-shrink:0">${activeOfficer.emoji}</span>` : ''}
          <div style="
            background:${isUser ? 'var(--primary)' : 'var(--surface-2)'};
            color:${isUser ? '#fff' : 'var(--text)'};
            padding:10px 14px;border-radius:${isUser ? '18px 18px 4px 18px' : '18px 18px 18px 4px'};
            font-size:0.88rem;line-height:1.5;${isUser ? 'white-space:pre-wrap;' : ''}overflow-wrap:anywhere;min-width:0;
          ">${isUser ? escHtml(m.content) : formatAiText(m.content)}${m.go || m.next?.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${m.go ? `<button class="btn btn-primary btn-xs" data-go="${escHtml(m.go.path)}">${escHtml(m.go.label)}</button>` : ''}${(m.next || []).map(q => `<button class="btn btn-secondary btn-xs quick-prompt" data-q="${escHtml(q)}">${escHtml(q)}</button>`).join('')}</div>` : ''}</div>
        </div>
      </div>`
  }

  async function sendMessage(text) {
    if (!text.trim() || isTyping) return
    const officerId = activeOfficer.id
    const history = getHistory(officerId)
    history.push({ role: 'user', content: text })
    isTyping = true
    renderChatMessages()
    saveMessage(officerId, 'user', text)

    // Typing indicator (kept for UX — now wraps a real async Gemini call, not a fake timer)
    const msgs = document.getElementById('chat-messages')
    if (msgs) {
      const typing = document.createElement('div')
      typing.id = 'typing-indicator'
      typing.style.cssText = 'display:flex;gap:8px;align-items:center'
      typing.innerHTML = `<span style="font-size:1.2rem">${activeOfficer.emoji}</span><div style="background:var(--surface-2);padding:10px 14px;border-radius:18px;font-size:0.8rem;color:var(--text-muted)">กำลังคิด<span class="typing-dots">...</span></div>`
      msgs.appendChild(typing)
      msgs.scrollTop = msgs.scrollHeight
    }

    let reply, own = null
    try {
      // (v1.0.3321) เรื่องที่ระบบมีตัวเลขจริง ตอบจากข้อมูลร้านก่อน (ชุดเดียวกับ LAMI) ที่เหลือค่อยให้ AI คิด
      const prev = history.slice(0, -1).filter(m => m.role === 'user').pop()?.content || ''
      own = await (await import('../../utils/lamiAnswer.js')).plainAnswer(text, prev).catch(() => null)
      reply = own?.text || await askAiOfficer(officerId, text, history, buildSystemPrompt(activeOfficer))
    } catch (err) {
      reply = `⚠️ ${aiErrorText(err)}`
    }
    history.push({ role: 'assistant', content: reply, next: own?.next?.slice(0, 3), go: own?.go })
    saveMessage(officerId, 'assistant', reply)
    isTyping = false
    if (activeOfficer.id === officerId) renderChatMessages()
  }

  function renderChatMessages() {
    const msgs = document.getElementById('chat-messages')
    if (!msgs) return
    msgs.innerHTML = renderMessages()
    const chips = document.getElementById('ao-head-chips')
    if (chips) chips.style.display = getHistory(activeOfficer.id).length ? 'flex' : 'none'
    msgs.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => import('../../core/router.js').then(m => m.navigate(b.dataset.go))))
    msgs.querySelectorAll('.quick-prompt').forEach(btn => btn.addEventListener('click', () => sendMessage(btn.dataset.q)))
    scrollChat()
  }

  function scrollChat() {
    const msgs = document.getElementById('chat-messages')
    if (msgs) msgs.scrollTop = msgs.scrollHeight
  }

  function bindChatEvents() {
    const input = document.getElementById('chat-input')
    const sendBtn = document.getElementById('chat-send')
    sendBtn?.addEventListener('click', () => {
      const t = input?.value.trim()
      if (!t) return
      if (input) input.value = ''
      sendMessage(t)
    })
    input?.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendBtn?.click() }
    })
    document.querySelectorAll('.quick-prompt').forEach(btn => {
      btn.addEventListener('click', () => {
        sendMessage(btn.dataset.q)
      })
    })
  }

  function bindOfficerSelect() {
    document.querySelectorAll('.officer-item').forEach(item => {
      item.addEventListener('click', async () => {
        const oid = item.dataset.oid
        activeOfficer = OFFICERS.find(o => o.id === oid) || activeOfficer
        renderPage()
        if (!loadedOfficers.has(oid)) {
          await loadHistory(oid)
          if (container.__routerGen === myGen && activeOfficer.id === oid) renderPage()
        }
      })
    })
  }

  await loadHistory(activeOfficer.id)
  if (container.__routerGen !== myGen) return
  renderPage()
}
