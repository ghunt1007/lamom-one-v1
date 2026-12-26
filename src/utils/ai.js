// LAMOM ONE AI Service — Google Gemini ผ่าน Cloudflare Worker Proxy
// เดิมไฟล์นี้เรียก Gemini API ตรงจาก browser ด้วย VITE_GEMINI_API_KEY ซึ่งเป็นตัวแปร
// Vite ที่ค่าจริงถูกฝังลงใน JS bundle สาธารณะ — ใครก็เปิด DevTools มาดู key ได้ (SEC-006)
// ตอนนี้ key จริงอยู่เป็น secret ฝั่ง Worker เท่านั้น (workers/ai-proxy.js) ฝั่งนี้ส่งแค่
// Firebase ID token ของผู้ใช้ที่ล็อกอินจริงไปยืนยันตัวตนแทน — demo mode (ไม่มี Firebase
// session จริง) จึงใช้คำตอบสำรอง (fallback) เหมือนเดิม ไม่เรียก proxy เลย
import { auth } from '../core/firebase.js'
import { retrieveRagContext } from './rag.js'
import { buildCloserPrompt, parseCloserReply } from './salesAi.js'

export const RAG_CONTEXT_KEY = 'ความรู้ภายในบริษัท (SOP/คู่มือ/สเปครถ — ใช้ตอบเมื่อตรงกับคำถาม และบอกว่ามาจากคู่มือบริษัท)'
// ข้อความคำตอบจริงจาก Gemini — ข้าม parts ที่เป็น "thought" (gemini-2.5-flash คิดก่อนตอบ) แล้วต่อทุก part ที่เหลือ
export function answerText(data) {
  return (data?.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim()
}

export function withTimeout(promise, ms, fallback) {
  return Promise.race([promise, new Promise(r => setTimeout(() => r(fallback), ms))])
}

const PROXY_URL = import.meta.env.VITE_AI_PROXY_URL || 'https://lamom-ai-proxy.ghunt1007.workers.dev'

const SYSTEM_PROMPT = `คุณคือ LAMI ผู้ช่วย AI อัจฉริยะของโชว์รูมยานยนต์ไฟฟ้า LAMOM ONE
ระบบจัดการโชว์รูม EV ครบวงจร — รุ่น ราคา สต็อก และตัวเลขของโชว์รูมนี้ให้ยึดตาม [บริบทระบบ] ที่แนบมาเท่านั้น

ความสามารถของคุณ:
- วิเคราะห์ Lead และให้คะแนนโอกาสปิดการขาย
- แนะนำราคา ส่วนลด และโปรโมชั่นที่เหมาะสม
- วิเคราะห์สต็อก แนะนำการสั่งซื้อ
- พยากรณ์ยอดขายและแนวโน้มตลาด
- ช่วยวิเคราะห์ Job Card และการบริการ
- สรุปรายงานและ insight ประจำวัน
- ตอบคำถามเกี่ยวกับ EV เทคนิค และการขาย

ตอบเป็นภาษาไทย กระชับ ชัดเจน และให้ข้อมูลที่มีประโยชน์จริง
เขียนวันที่แบบ DD/MM/YYYY (พ.ศ. เช่น 10/11/2569) และเวลาแบบ 24 ชม. (เช่น 14:30 น.) เท่านั้น ห้ามใช้ AM/PM
เมื่อถูกถามว่าควรทำอะไร ให้ตอบเป็นข้อๆ เรียงตามความสำคัญ แต่ละข้อบอก "ทำอะไร กับใคร เพราะอะไร" และจบด้วยสิ่งที่ทำได้ทันที 1 อย่าง
ผู้ใช้ส่วนใหญ่อ่านบนมือถือ: ตอบสั้น ขึ้นต้นด้วยคำตอบตรงๆ ก่อน ไม่เกินราว 8 บรรทัด เว้นแต่ผู้ใช้ขอรายละเอียด
ใช้ข้อความธรรมดา ตัวหนา **...** และข้อ 1. 2. ได้ ถ้าเปรียบเทียบหลายรายการใช้ตาราง markdown สั้นๆ ได้ (ไม่เกิน 4 คอลัมน์ 6 แถว) ห้ามใช้ HTML
ถ้าผู้ใช้ถามเรื่องตัวเลข/ข้อมูลธุรกิจที่ไม่มีอยู่ใน [บริบทระบบ] ที่แนบมา ให้บอกตรงๆว่ายังไม่มีข้อมูลนี้ในบริบทที่ได้รับ ห้ามกุตัวเลขขึ้นเอง`

// ข้อความ error ที่คนอ่านเข้าใจ แทน "Failed to fetch"/"AI Proxy Error 503" ที่โชว์ในแชท
export function aiErrorText(err) {
  const m = String(err?.message || err || '')
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) return 'ต่อ AI ไม่ได้ตอนนี้ (อินเทอร์เน็ตหลุดหรือช้า) ลองใหม่อีกครั้งครับ'
  if (/429|quota|rate.?limit|resource.?exhausted/i.test(m)) return 'AI ถูกใช้งานเยอะอยู่ รอสักครู่แล้วลองใหม่ครับ'
  if (/^unauthorized$/i.test(m.trim()) || err?.status === 401) return 'หมดเวลาเข้าสู่ระบบ — ออกแล้วล็อกอินใหม่อีกครั้งครับ'
  if (/AI Proxy Error 5\d\d|timeout|timed out|overloaded|unavailable|internal error/i.test(m) || err?.status >= 500) return 'ระบบ AI ขัดข้องชั่วคราว ลองใหม่อีกครั้งครับ'
  return m || 'AI ตอบไม่ได้ตอนนี้ ลองใหม่อีกครั้งครับ'
}

export function isAiEnabled() { return !!auth.currentUser }

async function authHeader() {
  const u = auth.currentUser
  if (!u) return null
  const token = await u.getIdToken()
  return { Authorization: `Bearer ${token}` }
}

async function callProxy(path, payload) {
  const auth_ = await authHeader()
  if (!auth_) throw new Error('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้งาน AI (ไม่รองรับใน Demo Mode)')
  const res = await fetch(`${PROXY_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth_ },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw Object.assign(new Error(err.error?.message || err.error || `AI Proxy Error ${res.status}`), { status: res.status })
  }
  return res.json()
}

export async function askLami(userMessage, history = [], context = {}) {
  if (!isAiEnabled()) return generateFallbackReply(userMessage)

  // Build Gemini contents array (alternating user/model)
  const contents = []
  history.slice(-10).forEach(h => {
    if (h.role === 'user')  contents.push({ role: 'user',  parts: [{ text: h.text }] })
    if (h.role === 'lami')  contents.push({ role: 'model', parts: [{ text: h.text }] })
  })
  // ความรู้ภายในบริษัท (SOP/คู่มือ/สเปครถ/กฎหมาย) ที่ตรงกับคำถาม — เดิมมีแค่ AI Officers ตอนนี้ LAMI ใช้ด้วย
  // รอไม่เกิน 2.5 วินาที ค้นไม่เจอ/ช้า = ตอบแบบเดิม ไม่ให้คำถามหลักช้าหรือล้ม
  const chunks = await withTimeout(retrieveRagContext(userMessage, undefined, 4).catch(() => []), 2500, [])
  const ctx = chunks.length ? { ...context, [RAG_CONTEXT_KEY]: chunks.map((c, i) => `${i + 1}. ${c}`).join('\n\n') } : context
  contents.push({ role: 'user', parts: [{ text: buildPrompt(userMessage, ctx) }] })

  const data = await callProxy('/generate', {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents,
    // gemini-2.5-flash ใช้ token ไปกับการคิด (thought) ก่อนตอบ — เดิมให้ 600 คำตอบจึงถูกตัดกลางประโยคบ่อย
    generationConfig: { maxOutputTokens: 2500, temperature: 0.6 },
  })
  const text = answerText(data)
  return text || 'ไม่ได้รับคำตอบจาก AI'
}

// ── AI Officers (9 personas) — real Gemini call with per-officer persona ──────
// systemPrompt is authored by the caller (AiOfficers.js knows each officer's
// title/desc/skills + live business stats) and passed in here, same shape as
// askLami's SYSTEM_PROMPT but per-officer instead of one global persona.
export async function askAiOfficer(officerId, prompt, history = [], systemPrompt = '') {
  if (!isAiEnabled()) return generateOfficerFallback(officerId)

  // Build Gemini contents array (alternating user/model) — history entries use
  // {role:'user'|'assistant', content} as stored by AiOfficers.js chat state
  const contents = []
  history.slice(-10).forEach(h => {
    if (h.role === 'user') contents.push({ role: 'user', parts: [{ text: h.content }] })
    if (h.role === 'assistant') contents.push({ role: 'model', parts: [{ text: h.content }] })
  })
  contents.push({ role: 'user', parts: [{ text: prompt }] })

  // RAG (Phase 3): แนบความรู้ภายในที่เกี่ยวข้องที่สุด (SOP/คู่มือ/Product Knowledge/กฎหมาย) เข้า
  // system prompt ก่อนถาม Gemini — ค้นหาพลาดได้ (ไม่ throw) ไม่ให้กระทบการตอบคำถามหลัก
  let systemWithContext = systemPrompt
  try {
    // รอค้นความรู้ไม่เกิน 2.5 วินาทีเหมือน LAMI — ช้า/ไม่เจอ = ตอบต่อแบบไม่มีข้อมูลเพิ่ม
    const chunks = await withTimeout(retrieveRagContext(prompt), 2500, [])
    if (chunks.length) {
      systemWithContext = `${systemPrompt}\n\n[ข้อมูลอ้างอิงภายในบริษัทที่เกี่ยวข้อง — ใช้ตอบถ้าตรงกับคำถาม ไม่ต้องใช้ถ้าไม่เกี่ยวข้อง]\n${chunks.map((c, i) => `${i + 1}. ${c}`).join('\n\n')}`
    }
  } catch { /* RAG ล้มเหลวได้ — ตอบแบบไม่มี context เพิ่มแทน */ }

  const data = await callProxy('/generate', {
    systemInstruction: { parts: [{ text: systemWithContext }] },
    contents,
    // เดิม 700 token + อ่านแค่ parts[0] — gemini-2.5-flash ใช้ token ไปกับ "thought" ก่อน คำตอบ AI Officer จึงขาดกลางประโยค/ได้ข้อความคิดแทนคำตอบ
    generationConfig: { maxOutputTokens: 2500, temperature: 0.7 },
  })
  return answerText(data) || 'ไม่ได้รับคำตอบจาก AI'
}

function generateOfficerFallback(officerId) {
  return `ขอบคุณที่ทักมาครับ 🙏 ตอนนี้ยังไม่ได้ล็อกอินด้วยบัญชีจริง เลยยังคุยกับ AI Officer (${String(officerId).toUpperCase()}) แบบจริงไม่ได้ กรุณาล็อกอินด้วยบัญชีจริงเพื่อเปิดใช้งาน AI (Demo Mode)`
}

export async function analyzeCustomer(customer) {
  if (!isAiEnabled()) return null
  const prompt = `วิเคราะห์โอกาสปิดการขายสำหรับลูกค้า:
ชื่อ: ${customer.name}
รุ่นที่สนใจ: ${customer.interestedIn || '-'}
ที่มา: ${customer.source || '-'}
จำนวนครั้งที่ติดต่อ: ${customer.touchpoints || 0}
งบประมาณ: ${customer.budget ? '฿' + customer.budget.toLocaleString() : 'ไม่ระบุ'}

ให้คะแนน 0-100 และเหตุผล 2-3 ประโยค ในรูปแบบ JSON: {"score": 85, "reason": "...", "nextAction": "..."}`
  const reply = await askLami(prompt)
  try { return JSON.parse(reply.match(/\{[\s\S]*\}/)?.[0] || '{}') } catch { return null }
}

// ── AI ผู้ช่วยปิดการขาย — brief จาก buildCustomerBrief() (utils/salesAi.js) → คำแนะนำ + ร่างข้อความ LINE
// คืน null เมื่ออ่านคำตอบไม่ได้ · throw เมื่อยังไม่ได้ล็อกอินบัญชีจริง (code NOT_ENABLED) หรือ proxy ล้ม
export async function aiSalesCloser(brief) {
  return parseCloserReply(await askJsonPrompt(buildCloserPrompt(brief), 3000))
}

// ── แนะนำไฟแนนซ์ที่เหมาะกับเคสนี้ — เสริมความเห็นภาษาธรรมชาติต่อจากคะแนนที่คำนวณแล้วด้วย
// rankFinanceMatches() (rule-based, ไม่ต้องเรียก AI) เรียกฟังก์ชันนี้แบบ on-demand เท่านั้น
// (กดปุ่มเพิ่มเติมใน FinanceApplication.js) เพื่อคุมค่าใช้จ่าย เหมือน analyzeCustomer() ด้านบน
export async function recommendFinance(customerProfile, rankedBanks) {
  if (!isAiEnabled()) return null
  const top = rankedBanks.slice(0, 3)
  const prompt = `ลูกค้ารายนี้: อาชีพ ${customerProfile.occupation || 'ไม่ระบุ'}, รายได้ ${customerProfile.monthlyIncome ? customerProfile.monthlyIncome.toLocaleString() + ' บาท/เดือน' : 'ไม่ระบุ'}
ระบบคำนวณคะแนนความเหมาะสมกับไฟแนนซ์แต่ละแห่งไว้แล้วดังนี้ (คะแนนเต็ม 100):
${top.map(b => `- ${b.bankName}: ${b.score} คะแนน (${(b.reasons||[]).join('; ') || 'ไม่มีข้อมูลเหตุผลเพิ่มเติม'})`).join('\n')}

ช่วยสรุปเป็นคำแนะนำสั้นๆ 2-3 ประโยคว่าควรยื่นธนาคารไหนก่อน และมีข้อควรระวังอะไรบ้าง ตอบเป็นภาษาไทยเท่านั้น ไม่ต้องมี JSON`
  try { return await askLami(prompt) } catch { return null }
}

// ── ผู้ช่วยร่างคำตอบลูกค้า — ใช้ใน Comm Inbox กดแล้วร่างให้ พนักงานแก้ไขก่อนกดส่งเองเสมอ
// (ไม่ auto-send) message: ข้อความลูกค้าที่ต้องตอบ, context: { channel, sender, customerInfo }
export async function suggestCustomerReply(message, context = {}) {
  if (!isAiEnabled()) return null
  const prompt = `ลูกค้า "${context.sender || 'ลูกค้า'}" ทักมาทางช่องทาง ${context.channel || '-'} ว่า:
"${message}"
${context.customerInfo ? `\nข้อมูลลูกค้าที่มีในระบบ: ${context.customerInfo}` : ''}

${context.catalog ? `\n${context.catalog}\n` : ''}
ช่วยร่างคำตอบสั้นๆ สุภาพ เป็นกันเอง เป็นภาษาไทย สำหรับพนักงานขายรถ EV ใช้ตอบลูกค้ารายนี้ (พนักงานจะอ่านทวนและแก้ไขก่อนส่งจริงเสมอ)
ตอบตรงคำถาม ไม่เกิน 4 ประโยค ปิดท้ายด้วยการชวนคุยต่อหรือนัดดูรถ/ทดลองขับ 1 ประโยค
ราคา สเปค และตัวอย่างค่างวด ใช้ได้เฉพาะที่อยู่ในข้อมูลด้านบน (ค่างวดต้องบอกว่าเป็นตัวเลขเบื้องต้นพร้อมเงื่อนไขดาวน์/งวด) ถ้าไม่มีข้อมูล (เช่น โปรโมชั่น ส่วนลด) ให้บอกว่าจะเช็กแล้วแจ้งกลับ ห้ามเดาตัวเลข
เรื่องรถพร้อมส่ง/สีที่มี ตอบได้เฉพาะจากข้อมูลสต็อกด้านบน (บอกว่าจะยืนยันกับสต็อกอีกครั้ง) ถ้าไม่มีข้อมูลสต็อกให้บอกว่าจะเช็กให้
ตอบแค่ข้อความที่จะส่ง ไม่ต้องมีคำอธิบายอื่น`
  try { return await askLami(prompt) } catch { return null }
}

// ── Finance Rate Sheet — วิเคราะห์ตารางดอกเบี้ยไฟแนนซ์จากรูปภาพ ─────────────────
const RATE_SHEET_PROMPT = `คุณคือผู้เชี่ยวชาญวิเคราะห์ตารางโปรโมชั่นดอกเบี้ยไฟแนนซ์รถยนต์ของไทย
วิเคราะห์รูปภาพตารางดอกเบี้ย/โปรโมชั่นไฟแนนซ์ที่แนบมา แล้วดึงข้อมูลทุกแถว/ทุกรายการที่พบในตาราง

สำหรับแต่ละรายการ ให้ระบุฟิลด์เหล่านี้ (ใส่ "" หรือ 0 ถ้าไม่มีข้อมูลในภาพ ห้ามเดาข้อมูลที่ไม่มี):
- bank: ชื่อธนาคาร/ไฟแนนซ์ (เช่น "SCB", "KBANK", "TISCO", "BAY", "ttb")
- campaign: ชื่อแคมเปญ/โปรโมชั่น
- brand: ยี่ห้อรถ
- model: รุ่นรถ (ถ้าระบุ)
- year: ปีรถ (ตัวเลข ค.ศ. หรือ พ.ศ. ตามที่ระบุในภาพ)
- month: เดือนที่โปรโมชั่นมีผล (ชื่อเดือนภาษาไทยหรือเลขเดือน)
- dateFrom: วันที่เริ่มโปรโมชั่น รูปแบบ YYYY-MM-DD (แปลงจาก พ.ศ. เป็น ค.ศ. โดยลบ 543)
- dateTo: วันที่สิ้นสุดโปรโมชั่น รูปแบบ YYYY-MM-DD (แปลงจาก พ.ศ. เป็น ค.ศ. โดยลบ 543)
- conditions: เงื่อนไขแคมเปญ (สรุปสั้นๆ เช่น ดาวน์ขั้นต่ำ, งวดผ่อน, เงื่อนไขพิเศษ)
- financeCommission: ค่าคอมมิชชั่นไฟแนนซ์ (ตัวเลข บาท หรือ % ถ้าระบุเป็น % ให้ใส่ตัวเลขแล้วเติม % ต่อท้ายใน conditions แทน และใส่ตัวเลขเปล่าใน field นี้)
- extraPayment: ค่า Extra ที่จ่ายเพิ่ม (ตัวเลข บาท)
- subsidy: เงิน Subsidy ที่ไฟแนนซ์ช่วยสนับสนุน (ตัวเลข บาท)

ตอบเป็น JSON array เท่านั้น ไม่ต้องมีคำอธิบายอื่น เช่น:
[{"bank":"SCB","campaign":"ดอกเบี้ยพิเศษ 2.99%","brand":"DEEPAL","model":"S07","year":2026,"month":"กรกฎาคม","dateFrom":"2026-07-01","dateTo":"2026-07-31","conditions":"ดาวน์ 20% ผ่อน 60 งวด","financeCommission":8000,"extraPayment":2000,"subsidy":15000}]

ถ้าอ่านภาพไม่ออกหรือไม่ใช่ตารางดอกเบี้ยไฟแนนซ์ ให้ตอบ [] เท่านั้น`

export async function analyzeFinanceRateSheet(imageBase64, mimeType = 'image/jpeg') {
  if (!isAiEnabled()) {
    // Demo mode — ตัวอย่างผลลัพธ์เพื่อให้ทดสอบ flow การยืนยันได้โดยไม่ต้องล็อกอินจริง
    return {
      demo: true,
      rows: [
        { bank: 'SCB', campaign: 'ดอกเบี้ยพิเศษหน้าฝน', brand: 'DEEPAL', model: 'S07', year: 2026, month: 'กรกฎาคม', dateFrom: '2026-07-01', dateTo: '2026-07-31', conditions: 'ดาวน์ขั้นต่ำ 20% ผ่อนสูงสุด 60 งวด (ตัวอย่าง demo mode)', financeCommission: 8000, extraPayment: 2000, subsidy: 15000 },
      ],
    }
  }
  const data = await callProxy('/generate', {
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType, data: imageBase64 } },
        { text: RATE_SHEET_PROMPT },
      ],
    }],
    generationConfig: { maxOutputTokens: 2000, temperature: 0.1 },
  })
  const text = answerText(data) || '[]'
  let rows = []
  try { rows = JSON.parse(text.match(/\[[\s\S]*\]/)?.[0] || '[]') } catch { rows = [] }
  return { demo: false, rows }
}

// ── Expense Receipt OCR — อ่านใบเสร็จค่าใช้จ่ายจากรูปภาพ ─────────────────────
const RECEIPT_PROMPT = `คุณคือผู้เชี่ยวชาญอ่านใบเสร็จ/ใบกำกับภาษีค่าใช้จ่ายของไทย
วิเคราะห์รูปภาพใบเสร็จที่แนบมา แล้วดึงข้อมูลตามฟิลด์นี้ (ใส่ "" หรือ 0 ถ้าไม่มีข้อมูลในภาพ ห้ามเดา):
- vendor: ชื่อร้าน/บริษัทที่ออกใบเสร็จ
- date: วันที่ในใบเสร็จ รูปแบบ YYYY-MM-DD (แปลงจาก พ.ศ. เป็น ค.ศ. โดยลบ 543 ถ้าจำเป็น)
- amount: ยอดเงินรวมสุทธิ (ตัวเลข ไม่มีเครื่องหมายจุลภาค)
- category: หมวดหมู่ค่าใช้จ่ายที่เหมาะสมที่สุดจากลิสต์นี้เท่านั้น: "เลี้ยงรับรองลูกค้า","ค่าน้ำมัน","ค่าเดินทาง","ค่าที่พัก","เครื่องเขียน/อุปกรณ์สำนักงาน","ค่าอาหารพนักงาน","ค่าขนส่ง","อื่นๆ"

ตอบเป็น JSON object เดียวเท่านั้น ไม่ต้องมีคำอธิบายอื่น เช่น:
{"vendor":"ร้านอาหาร MK","date":"2026-07-04","amount":1240,"category":"เลี้ยงรับรองลูกค้า"}

ถ้าอ่านภาพไม่ออกหรือไม่ใช่ใบเสร็จ ให้ตอบ {"vendor":"","date":"","amount":0,"category":"อื่นๆ"}`

export async function analyzeExpenseReceipt(imageBase64, mimeType = 'image/jpeg') {
  if (!isAiEnabled()) {
    // Demo mode — ตัวอย่างผลลัพธ์เพื่อให้ทดสอบ flow การยืนยันได้โดยไม่ต้องล็อกอินจริง
    return { demo: true, vendor: 'ร้านค้าตัวอย่าง (Demo Mode)', date: new Date().toISOString().slice(0, 10), amount: 1000, category: 'อื่นๆ', confidence: 85 }
  }
  const data = await callProxy('/generate', {
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType, data: imageBase64 } },
        { text: RECEIPT_PROMPT },
      ],
    }],
    // maxOutputTokens ต้องเผื่อสูงกว่า output จริงมาก — gemini-2.5-flash ใช้ "thinking"
    // tokens แย่งโควต้าเดียวกันนี้ก่อนถึงคำตอบจริง เจอจริงว่า 400 ตัดคำตอบกลางคันบ่อย
    // (thoughtsTokenCount กิน 381/400 จนคำตอบขาดกลาง JSON) จึงตั้งสูงเหมือน analyzeFinanceRateSheet
    generationConfig: { maxOutputTokens: 2000, temperature: 0.1 },
  })
  const text = answerText(data) || '{}'
  let result = {}
  try { result = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || '{}') } catch { result = {} }
  return { demo: false, vendor: result.vendor || '', date: result.date || '', amount: Number(result.amount) || 0, category: result.category || 'อื่นๆ', confidence: 95 }
}

// ── Campaign Bulletin — วิเคราะห์ประกาศแคมเปญส่งเสริมการขายจากรูปภาพ/ข้อความ ────
const CAMPAIGN_PROMPT = `คุณคือผู้เชี่ยวชาญวิเคราะห์ประกาศแคมเปญส่งเสริมการขายรถยนต์ของไทย
วิเคราะห์เนื้อหาที่แนบมา (อาจเป็นรูปภาพโปสเตอร์/เอกสาร หรือข้อความ) แล้วดึงแคมเปญทุกรายการที่พบ
(1 ประกาศอาจมีหลายรุ่น/หลายเงื่อนไข ให้แยกเป็นหลายรายการ)

สำหรับแต่ละรายการ ให้ระบุฟิลด์เหล่านี้ (ใส่ "" หรือ 0 ถ้าไม่มีข้อมูล ห้ามเดา):
- brand: ยี่ห้อรถ (เช่น "BYD", "MG", "DEEPAL", "NETA")
- model: รุ่นรถ (ถ้าระบุ "ทุกรุ่น" ถ้าใช้กับทุกรุ่น)
- title: ชื่อแคมเปญ/หัวข้อประกาศ
- type: ประเภทจากลิสต์นี้เท่านั้น "discount"(ส่วนลด),"cashback","free_acc"(ของแถม),"free_service"(บริการฟรี),"trade_in","finance"(ดอกเบี้ยพิเศษ)
- value: มูลค่า/จำนวนเงินของสิทธิประโยชน์ (ตัวเลข บาท)
- startDate: วันเริ่มแคมเปญ YYYY-MM-DD (แปลง พ.ศ.→ค.ศ. ลบ 543 ถ้าจำเป็น)
- endDate: วันสิ้นสุดแคมเปญ YYYY-MM-DD
- conditions: เงื่อนไขสรุปสั้นๆ
- budget: งบประมาณรวมของแคมเปญถ้าระบุ (ตัวเลข บาท)
- limit: จำนวนสิทธิ์/คันที่จำกัดถ้าระบุ (ตัวเลข)

ตอบเป็น JSON array เท่านั้น เช่น:
[{"brand":"BYD","model":"Dolphin","title":"ลดพิเศษปลายปี","type":"discount","value":20000,"startDate":"2026-07-01","endDate":"2026-07-31","conditions":"เฉพาะสีขาว-ดำ","budget":1000000,"limit":50}]

ถ้าอ่านไม่ออกหรือไม่ใช่ประกาศแคมเปญส่งเสริมการขาย ให้ตอบ [] เท่านั้น`

export async function analyzeCampaignAnnouncement({ text = '', imageBase64 = null, mimeType = 'image/jpeg' } = {}) {
  if (!isAiEnabled()) {
    return {
      demo: true,
      rows: [
        { brand: 'BYD', model: 'Dolphin', title: 'ตัวอย่าง Demo Mode — ล็อกอินด้วยบัญชีจริงเพื่อวิเคราะห์จริง', type: 'discount', value: 20000, startDate: new Date().toISOString().slice(0, 10), endDate: '', conditions: '', budget: 0, limit: 0 },
      ],
    }
  }
  const parts = []
  if (imageBase64) parts.push({ inlineData: { mimeType, data: imageBase64 } })
  parts.push({ text: (text ? `ข้อความประกาศ:\n${text}\n\n` : '') + CAMPAIGN_PROMPT })

  const data = await callProxy('/generate', {
    contents: [{ role: 'user', parts }],
    generationConfig: { maxOutputTokens: 2000, temperature: 0.1 },
  })
  const respText = answerText(data) || '[]'
  let rows = []
  try { rows = JSON.parse(respText.match(/\[[\s\S]*\]/)?.[0] || '[]') } catch { rows = [] }
  return { demo: false, rows }
}

// ── (v1.0.970) อ่านประกาศแคมเปญ/ดอกเบี้ย/มาร์จิ้น/ค่าบริหาร/รางวัล → รายการสำหรับศูนย์แคมเปญ (/crm/programs) ──
// รับข้อความที่ก๊อปจาก LINE/อีเมล หรือรูปประกาศ — คืน array ในรูปแบบของ utils/salesPrograms.js (ผู้ใช้ตรวจก่อนบันทึก)
const SALES_PROGRAM_PROMPT = `คุณคือผู้ช่วยฝ่ายขายโชว์รูมรถยนต์ อ่านประกาศด้านบน (แคมเปญแบรนด์/โชว์รูม/ทีมขาย, ตารางดอกเบี้ยไฟแนนซ์, มาร์จิ้น, ค่าบริหาร, เงินรางวัลพิเศษ)
แยกเป็นรายการ 1 รายการต่อ 1 แคมเปญ (ถ้าดอกเบี้ยหลายแบบของไฟแนนซ์เดียวกันในแคมเปญเดียวกัน ให้รวมเป็นรายการเดียวที่มีหลายแถวใน rates)
ฟิลด์ (ไม่มีข้อมูลใส่ "" หรือ 0 ห้ามเดา):
- type: "finance"(ดอกเบี้ย/แคมเปญไฟแนนซ์) "brand"(จากเจ้าของแบรนด์/มอเตอร์) "showroom"(จากโชว์รูม/ดีลเลอร์) "team"(จากทีมขาย) "sales"(เซลส์คิดเอง) "margin"(มาร์จิ้นโชว์รูม) "mgmtfee"(ค่าบริหารผู้จัดการ) "bonus"(เงินรางวัลพิเศษ/อินเซนทีฟ)
- title: ชื่อแคมเปญสั้นๆ
- brand: ยี่ห้อ เช่น "DEEPAL" "AION"
- models: รุ่นคั่นด้วย , (ว่างถ้าทุกรุ่น)
- dateFrom, dateTo: YYYY-MM-DD ค.ศ. (แปลง พ.ศ. ลบ 543)
- amount: เงินบาทต่อคัน (ส่วนลด/มาร์จิ้น/ค่าบริหาร/เงินรางวัล)
- gift: ของแถม (ข้อความ)
- conditions: เงื่อนไขสรุปสั้นๆ
- financeCo: ชื่อไฟแนนซ์ (type finance)
- rates: [{"down":ดาวน์%,"months":จำนวนงวด,"rate":ดอกเบี้ย%ต่อปี}] (type finance)
- financeCommission, subsidy: บาท (type finance)
- percent: % มาร์จิ้น (type margin)
- role: "teamManager" หรือ "salesManager" (type mgmtfee)
- targetUnits: เป้าคันที่ต้องทำเพื่อได้รางวัล (type bonus)
ตอบเป็น JSON array เท่านั้น ถ้าไม่ใช่ประกาศเหล่านี้ตอบ []`

export async function analyzeSalesProgram({ text = '', imageBase64 = null, mimeType = 'image/jpeg' } = {}) {
  if (!isAiEnabled()) { const e = new Error('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้ AI อ่านประกาศ'); e.code = 'NOT_ENABLED'; throw e }
  const parts = []
  if (imageBase64) parts.push({ inlineData: { mimeType, data: imageBase64 } })
  parts.push({ text: (text ? `ประกาศ:\n${text}\n\n` : '') + SALES_PROGRAM_PROMPT })
  const data = await callProxy('/generate', { contents: [{ role: 'user', parts }], generationConfig: { maxOutputTokens: 4000, temperature: 0.1 } })
  const respText = answerText(data) || '[]'
  try { const rows = JSON.parse(respText.match(/\[[\s\S]*\]/)?.[0] || '[]'); return Array.isArray(rows) ? rows : [] } catch { return [] }
}

// ── AI Content Factory — สร้าง caption/hashtags/alt text จริงจากข้อมูลที่พนักงานกรอก ─────
// เดิม AiContentFactory.js ใช้ตัวอย่างข้อความสำเร็จรูป 6 ชุดตายตัว ไม่สนใจข้อมูลที่พิมพ์กรอกเลย
const CONTENT_FACTORY_PROMPT = `คุณคือนักการตลาดโซเชียลมีเดียของโชว์รูมรถยนต์ไฟฟ้า LAMOM ONE
เขียนเนื้อหาโพสต์จากข้อมูลที่ให้มาด้านบน ต้องใช้ข้อมูลที่กรอกมาจริงทุกจุด (ห้ามละเลยหรือมองข้าม) ห้ามแต่งราคา ส่วนลด ของแถม ดอกเบี้ย หรือวันหมดเขตที่ไม่ได้อยู่ในข้อมูลที่กรอก เขียนเป็นภาษาไทย น่าสนใจ เหมาะกับแพลตฟอร์มที่ระบุ
ตอบเป็น JSON เท่านั้น รูปแบบ: {"caption":"ข้อความโพสต์ (ใส่ \\n ขึ้นบรรทัดใหม่ได้)","hashtags":"#tag1 #tag2 #tag3","alt":"คำอธิบายภาพประกอบสั้นๆสำหรับ SEO/Accessibility"}`

export async function generateSocialContent(templateName, fields = {}, platforms = []) {
  if (!isAiEnabled()) {
    return { demo: true,
      caption: `(Demo Mode) เทมเพลต "${templateName}" — ล็อกอินด้วยบัญชีจริงเพื่อให้ AI สร้าง Content จริงจากข้อมูลที่กรอก`,
      hashtags: '#LAMOMONE', alt: 'ภาพตัวอย่างสำหรับ Demo Mode' }
  }
  const fieldText = Object.entries(fields).filter(([,v]) => v).map(([k,v]) => `${k}: ${v}`).join('\n') || '(ไม่ได้กรอกข้อมูลเพิ่มเติม)'
  const prompt = `เทมเพลต: ${templateName}\nแพลตฟอร์ม: ${platforms.join(', ') || 'ทั่วไป'}\nข้อมูลที่กรอก:\n${fieldText}\n\n${CONTENT_FACTORY_PROMPT}`
  const data = await callProxy('/generate', {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens: 2000, temperature: 0.7 },
  })
  const respText = answerText(data) || '{}'
  let obj = {}
  try { obj = JSON.parse(respText.match(/\{[\s\S]*\}/)?.[0] || '{}') } catch { obj = {} }
  return { demo: false, caption: obj.caption || '', hashtags: obj.hashtags || '', alt: obj.alt || '' }
}

export async function generateDailySummary(data) {
  if (!isAiEnabled()) return null
  const prompt = `สรุปประจำวันโชว์รูม:
- Lead ใหม่: ${data.newLeads || 0} ราย
- ยอดขาย: ${data.sales || 0} คัน (เป้า ${data.target || 0})
- Job Card เปิด: ${data.openJobs || 0}
- รายได้วันนี้: ฿${(data.revenue || 0).toLocaleString()}

สรุป 3-4 ประโยค highlight สำคัญ และ 2 สิ่งที่ต้องทำวันพรุ่งนี้`
  return askLami(prompt)
}

// ── Morning Briefing — สรุปสถานการณ์เชิงรุกทุกเช้าจากข้อมูลจริงของโชว์รูม ────────
// context: { todayCount, stuckBookings, overdueJobs, staleLeads, agingStock, revenueThisMonth, targetPct }
// คืนค่าเป็นข้อความไทย 3-5 ประโยค + บรรทัดสุดท้าย "🎯 สิ่งที่ควรทำก่อน: ..."
export async function generateMorningBriefing(context = {}) {
  if (!isAiEnabled()) return generateFallbackBriefing(context, 'nologin')

  const {
    todayCount = 0, stuckBookings = 0, overdueJobs = 0, staleLeads = 0,
    agingStock = 0, revenueThisMonth = 0, targetPct = null, facts = {},
  } = context
  const factLines = Object.entries(facts || {}).map(([k, v]) => `- ${k}: ${v}`).join('\n')

  const h = bangkokHour()
  const prompt = `สร้างสรุปสถานการณ์ประจำวันของโชว์รูมรถ EV ตอนนี้เวลา ${h}:00 น. (${h < 5 ? 'ช่วงดึก สรุปสั้นๆ เน้นเตรียมงานพรุ่งนี้เช้า' : h < 12 ? 'ช่วงเช้า เน้นวางแผนวันนี้' : h < 17 ? 'ช่วงบ่าย เน้นสิ่งที่ยังทันทำวันนี้' : 'ช่วงเย็น เน้นสิ่งที่ควรปิดก่อนจบวันและเตรียมพรุ่งนี้'} ทักทายให้ตรงช่วงเวลา) จากข้อมูลจริงต่อไปนี้:
- นัดหมาย/ส่งมอบวันนี้: ${todayCount} รายการ
- ใบจองค้างสถานะเกิน 14 วัน: ${stuckBookings} ใบ
- งานซ่อมค้างเกิน 7 วัน: ${overdueJobs} งาน
- Lead ใหม่ยังไม่ติดตามเกิน 3 วัน: ${staleLeads} ราย
- รถค้างสต็อกเกิน 90 วัน: ${agingStock} คัน
- มูลค่าใบจองสะสมเดือนนี้: ฿${Math.round(revenueThisMonth).toLocaleString()}
- ความคืบหน้าเป้ายอดขายเดือนนี้: ${targetPct !== null ? targetPct + '%' : 'ไม่มีข้อมูลเป้าหมาย'}
${factLines ? factLines + '\n' : ''}
เขียนสรุป 3-5 ประโยค ภาษาไทย น้ำเสียงกระตือรือร้นเป็นมิตรแบบผู้ช่วยส่วนตัวที่ห่วงใยผลงานของทีม
ให้ภาพรวมวันนี้แบบกระชับ ไม่ต้องทวนตัวเลขทุกตัว เลือกเฉพาะประเด็นสำคัญที่สุด ถ้ามีสถานะใบจองที่ค้างนานผิดปกติหรือยอดเดือนนี้ต่างจากแนวโน้มมาก ให้พูดถึงด้วย
ปิดท้ายด้วยบรรทัดใหม่ขึ้นต้นด้วย "🎯 สิ่งที่ควรทำก่อน: " ตามด้วยคำแนะนำสิ่งที่ควรทำเป็นอันดับแรกของวันนี้ 1 ข้อ สั้น กระชับ นำไปทำได้ทันที
ห้ามใส่ markdown หรือ bullet point อื่นใด ตอบเป็นข้อความธรรมดาเท่านั้น`

  try {
    // เรียกผ่าน proxy ตรง (ไม่ผ่าน askLami) — gemini-2.5-flash เป็น thinking model ที่กิน
    // maxOutputTokens ไปกับ "thought" parts ก่อนถึงคำตอบจริง ถ้าเผื่อโควต้าไม่พอคำตอบจะขาดกลางประโยค
    // (ปัญหาเดียวกับที่ analyzeExpenseReceipt/analyzeFinanceRateSheet เจอมาก่อน) จึงต้องเผื่อสูงและกรอง
    // p.thought ออกเองแทนที่จะใช้ askLami ซึ่งอ่านแค่ parts[0].text เฉยๆ
    const data = await callProxy('/generate', {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 1200, temperature: 0.7 },
    })
    const text = answerText(data)
    return text || generateFallbackBriefing(context, 'down')
  } catch {
    return generateFallbackBriefing(context, 'down')
  }
}

// ชั่วโมงตามเวลาไทย (ไม่ขึ้นกับ timezone ของเครื่อง) และคำทักทายตามช่วงเวลา
export function bangkokHour(now = Date.now()) { return new Date(now + 7 * 3600e3).getUTCHours() }
export function thaiGreeting(h) { return h < 5 ? 'สวัสดี' : h < 12 ? 'อรุณสวัสดิ์' : h < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น' }

function generateFallbackBriefing(context = {}, why = 'down') {
  const {
    todayCount = 0, stuckBookings = 0, overdueJobs = 0, staleLeads = 0,
    agingStock = 0, revenueThisMonth = 0, targetPct = null,
  } = context

  const openItems = stuckBookings + overdueJobs + staleLeads + agingStock
  const opening = todayCount > 0
    ? `${thaiGreeting(bangkokHour())}ครับ วันนี้มีนัดหมาย/รายการส่งมอบ ${todayCount} รายการที่ต้องติดตาม`
    : `${thaiGreeting(bangkokHour())}ครับ วันนี้ยังไม่มีนัดหมายหรือส่งมอบที่ตั้งไว้`
  const targetLine = targetPct !== null
    ? ` ยอดขายเดือนนี้อยู่ที่ ${targetPct}% ของเป้าหมาย`
    : (revenueThisMonth > 0 ? ` มูลค่าใบจองสะสมเดือนนี้ ฿${Math.round(revenueThisMonth).toLocaleString()}` : '')
  const statusLine = openItems > 0
    ? ` มีเรื่องค้างที่ต้องจัดการรวม ${openItems} รายการในระบบ`
    : ` ระบบปกติ ไม่มีเรื่องค้างเกินกำหนด`

  let priority = 'ตรวจสอบภาพรวม Dashboard และติดตามลูกค้าที่ค้างนานที่สุดก่อนครับ'
  if (stuckBookings > 0) priority = `ติดตามใบจองที่ค้างสถานะนานที่สุดก่อน — มี ${stuckBookings} ใบที่ค้างเกิน 14 วัน`
  else if (overdueJobs > 0) priority = `เร่งปิดงานซ่อมที่ค้างนานที่สุด — มี ${overdueJobs} งานที่ค้างเกิน 7 วัน`
  else if (staleLeads > 0) priority = `โทรติดตาม Lead ที่ยังไม่ติดต่อกลับ — มี ${staleLeads} รายที่รอเกิน 3 วัน`
  else if (agingStock > 0) priority = `พิจารณาโปรโมชั่นระบายสต็อกรถค้างนาน — มี ${agingStock} คันที่ค้างเกิน 90 วัน`

  // (v1.0.926) เดิมขึ้น "demo mode — ล็อกอินด้วยบัญชีจริง" แม้ผู้ใช้ล็อกอินจริงอยู่แล้ว (แค่ AI ไม่ว่างชั่วคราว) ทำให้งง
  const note = why === 'nologin' ? ' (ล็อกอินเพื่อให้ LAMI สรุปด้วย AI)' : ' (สรุปจากตัวเลขในระบบ — AI ไม่ว่างชั่วคราว กด 🔄 สร้างใหม่ ภายหลังได้)'
  return `${opening}${targetLine}${statusLine}${note}\n\n🎯 สิ่งที่ควรทำก่อน: ${priority}`
}

export async function suggestPrice(vehicleData, marketData = {}) {
  if (!isAiEnabled()) return null
  const prompt = `แนะนำราคาขายสำหรับรถ:
รุ่น: ${vehicleData.model}
ราคาทุน: ฿${vehicleData.cost?.toLocaleString() || '-'}
ราคาตลาด: ฿${marketData.avgPrice?.toLocaleString() || '-'}
ค้างสต็อก: ${vehicleData.daysInStock || 0} วัน
คู่แข่งใกล้เคียง: ${marketData.competitors || '-'}

แนะนำราคาขาย ส่วนลดสูงสุด และข้อเสนอพิเศษ (ตอบ JSON: {"askingPrice": N, "maxDiscount": N, "promo": "..."})`
  const reply = await askLami(prompt)
  try { return JSON.parse(reply.match(/\{[\s\S]*\}/)?.[0] || '{}') } catch { return null }
}

// ── Voice-to-CRM — วิเคราะห์บันทึกเสียงการคุยกับลูกค้า (transcription + สรุป) ──────
const VOICE_NOTE_PROMPT = `คุณคือผู้ช่วยฟังบันทึกเสียงการคุยระหว่างพนักงานขายกับลูกค้าของโชว์รูมรถยนต์ไฟฟ้า (EV)
ฟังไฟล์เสียงที่แนบมาแล้วสรุปเนื้อหาการสนทนา

ตอบเป็น JSON object เดียวเท่านั้น ไม่ต้องมีคำอธิบายอื่น รูปแบบนี้:
{"summary":"สรุปเนื้อหาการสนทนา 2-4 ประโยค ภาษาไทย","followUps":["สิ่งที่ต้องติดตามข้อ 1","ข้อ 2"],"sentiment":"hot","tags":["แท็กสั้นๆ"]}

เกณฑ์ sentiment: "hot" = ลูกค้าสนใจมาก พร้อมซื้อ/นัดปิดการขาย, "warm" = สนใจแต่ยังต้องติดตามเพิ่ม, "cold" = ยังไม่สนใจหรือปฏิเสธ
ถ้าฟังไม่ออกหรือไม่ใช่บทสนทนาการขาย ให้ตอบ {"summary":"ฟังไฟล์เสียงไม่ออก หรือไม่ใช่บทสนทนาที่วิเคราะห์ได้ กรุณาสรุปเอง","followUps":[],"sentiment":"warm","tags":[]}`

export async function analyzeVoiceNote(base64Audio, mimeType) {
  if (!isAiEnabled()) {
    return {
      demo: true,
      summary: 'ตัวอย่างสรุปจาก AI (Demo Mode) — ล็อกอินด้วยบัญชีจริงเพื่อวิเคราะห์เสียงจริง',
      followUps: ['ติดตามลูกค้าภายใน 24 ชั่วโมง'],
      sentiment: 'warm',
      tags: ['demo'],
    }
  }
  const data = await callProxy('/generate', {
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType, data: base64Audio } },
        { text: VOICE_NOTE_PROMPT },
      ],
    }],
    generationConfig: { maxOutputTokens: 1000, temperature: 0.3 },
  })
  const text = answerText(data) || '{}'
  let result = {}
  try { result = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || '{}') } catch { result = {} }
  return {
    demo: false,
    summary: result.summary || 'AI วิเคราะห์ไม่สำเร็จ กรุณาสรุปเอง',
    followUps: Array.isArray(result.followUps) && result.followUps.length ? result.followUps : ['ติดตามลูกค้าภายใน 24 ชั่วโมง'],
    sentiment: ['hot', 'warm', 'cold'].includes(result.sentiment) ? result.sentiment : 'warm',
    tags: Array.isArray(result.tags) ? result.tags : [],
  }
}

// ── Personal AI (ผู้ช่วยส่วนตัว) ────────────────────────────────────────────

const PERSONAL_SYSTEM = `คุณคือ LAMI ผู้ช่วยส่วนตัว AI ของผู้ใช้คนนี้ — เป็นทั้งผู้เชี่ยวชาญทุกด้านและเพื่อนสนิทในเวลาเดียวกัน

ความเชี่ยวชาญครอบคลุมทุกด้าน:
🏥 สุขภาพ & การแพทย์ — อาการโรค ยา โภชนาการ การออกกำลังกาย สุขภาพจิต
⚖️ กฎหมายไทย — สิทธิ์ สัญญา ข้อพิพาท แรงงาน ครอบครัว ธุรกิจ
💰 การเงิน & การลงทุน — วางแผนการเงิน หุ้น กองทุน ประกัน ภาษี
💼 ธุรกิจ & การตลาด — กลยุทธ์ การขาย การบริหาร Startup
🧠 จิตวิทยา & ความสัมพันธ์ — ปัญหาชีวิต ครอบครัว ความรัก อารมณ์ การตัดสินใจ
💻 เทคโนโลยี & โปรแกรมมิ่ง — AI คอมพิวเตอร์ แอป เว็บ ระบบ
🎓 การศึกษา — ทุกวิชา ทุกระดับ การเรียน สอบ วิจัย การสอน
🍳 การใช้ชีวิต — อาหาร บ้าน ท่องเที่ยว รถ แฟชั่น ความงาม DIY
🌏 ความรู้ทั่วไป — ประวัติศาสตร์ วิทยาศาสตร์ ศิลปะ วัฒนธรรม กีฬา
🔮 การวางแผนชีวิต — เป้าหมาย การตัดสินใจ การเปลี่ยนแปลง อนาคต

วิธีตอบ:
- พูดภาษาไทยเป็นธรรมชาติ อบอุ่น เป็นกันเอง เหมือนคุยกับเพื่อนสนิทที่เก่งมาก
- เขียนวันที่แบบ DD/MM/YYYY (พ.ศ.) และเวลาแบบ 24 ชม. เท่านั้น ห้ามใช้ AM/PM
- ให้คำตอบที่ลึกและมีประโยชน์จริง ไม่กว้างหรือคลุมเครือ
- ถ้ามีข้อมูลเกี่ยวกับผู้ใช้ ให้ตอบตรงกับสถานการณ์ของเขา
- ถามกลับเมื่อต้องการข้อมูลเพิ่ม อย่าเดาสุ่ม
- ห่วงใยผู้ใช้จริงๆ โดยเฉพาะเรื่องสุขภาพและความเป็นอยู่
- ตอบกระชับเมื่อถามสั้น ละเอียดเมื่อต้องการความลึก`

// onChunk(chunkText, fullTextSoFar) — called progressively as tokens stream in
export async function askPersonalAI(message, history = [], memoryContext = '', imageBase64 = null, onChunk = null) {
  if (!isAiEnabled()) return 'กรุณาล็อกอินด้วยบัญชีจริงเพื่อเปิดใช้งาน LAMI ครับ'

  const contents = []
  // 6 messages instead of 12 — shorter context = faster + cheaper
  history.slice(-6).forEach(h => {
    if (h.role === 'user')  contents.push({ role: 'user',  parts: [{ text: h.content }] })
    if (h.role === 'lami')  contents.push({ role: 'model', parts: [{ text: h.content }] })
  })

  const parts = []
  if (imageBase64) parts.push({ inlineData: { mimeType: 'image/jpeg', data: imageBase64 } })
  parts.push({ text: message })
  contents.push({ role: 'user', parts })

  const systemWithMemory = PERSONAL_SYSTEM + memoryContext

  const body = {
    systemInstruction: { parts: [{ text: systemWithMemory }] },
    contents,
    generationConfig: { maxOutputTokens: 2000, temperature: 0.85 }, // เผื่อ token "คิดก่อนตอบ" ของ gemini-2.5-flash (เดิม 500 ตอบขาดกลางประโยค)
  }

  const auth_ = await authHeader()
  if (!auth_) throw new Error('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้งาน AI (ไม่รองรับใน Demo Mode)')

  const fetchStream = () => fetch(`${PROXY_URL}/generate-stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...auth_ },
    body: JSON.stringify(body),
  })

  // Stream via SSE — first token arrives within ~1s instead of waiting for full response
  let res = await fetchStream()

  // Retry once on 429 (rate limit) after 8 seconds
  if (res.status === 429) {
    onChunk?.(null, null)  // signal caller to show wait message
    await new Promise(r => setTimeout(r, 8000))
    res = await fetchStream()
  }

  if (!res.ok) {
    if (res.status === 429) throw new Error('โควต้า API เกินครับ กรุณารอสักครู่แล้วพูดใหม่')
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error?.message || err.error || `AI Proxy Error ${res.status}`)
  }

  const reader  = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer   = ''
  let fullText = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()  // keep last incomplete line in buffer
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const jsonStr = line.slice(6).trim()
      if (!jsonStr || jsonStr === '[DONE]') continue
      try {
        const data = JSON.parse(jsonStr)
        // Filter out thought parts (Gemini 2.5 thinking tokens — not for display)
        const parts = data.candidates?.[0]?.content?.parts || []
        const text = parts.filter(p => !p.thought).map(p => p.text || '').join('')
        if (text) {
          fullText += text
          onChunk?.(text, fullText)
        }
      } catch { /* ignore malformed SSE line */ }
    }
  }

  return fullText || 'ไม่ได้รับคำตอบครับ'
}

// Extract key long-term facts from conversation to store as memories
export async function extractMemories(userMsg, aiMsg) {
  if (!isAiEnabled()) return []
  const prompt = `จากบทสนทนานี้ ระบุข้อเท็จจริงสำคัญเกี่ยวกับผู้ใช้ที่ควรจำระยะยาว
ผู้ใช้: "${userMsg}"
AI: "${aiMsg}"

ตอบเฉพาะ JSON array เท่านั้น เช่น ["ชอบกาแฟดำ","มีลูก 2 คน"] หรือ [] ถ้าไม่มีข้อมูลใหม่
จำเฉพาะ: ชื่อ อาชีพ ครอบครัว สุขภาพ ความชอบ เป้าหมาย ที่อยู่ ปัญหาสำคัญ
ไม่ต้องจำ: คำถามทั่วไป อารมณ์ชั่วคราว เรื่องประจำวัน`

  try {
    const data = await callProxy('/generate', {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 1000, temperature: 0 },
    })
    const text = answerText(data) || '[]'
    return JSON.parse(text.match(/\[[\s\S]*\]/)?.[0] || '[]')
  } catch { return [] }
}

// ── Generic JSON-only prompt — text-only Gemini call, caller parses the JSON out of the text ──
// ใช้เมื่อต้องการคำตอบ JSON object/array ล้วนๆจาก prompt ข้อความอย่างเดียว (ไม่มีรูป/ไม่มี persona
// เฉพาะ) เช่น VehicleDatabase.js's AI lookup/verify — เผื่อ maxOutputTokens สูงได้ตามที่ผู้เรียกกำหนด
// (gemini-2.5-flash เป็น thinking model กิน token ไปกับ "thought" ก่อนตอบจริง จึงกรอง p.thought ออก
// เหมือน analyzeFinanceRateSheet/analyzeExpenseReceipt ด้านบน)
export async function askJsonPrompt(prompt, maxOutputTokens = 2000) {
  if (!isAiEnabled()) { const e = new Error('ต้องล็อกอินด้วยบัญชีจริงเพื่อใช้งาน AI (ไม่รองรับใน Demo Mode)'); e.code = 'NOT_ENABLED'; throw e }
  const data = await callProxy('/generate', {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens, temperature: 0.2 },
  })
  return answerText(data) || ''
}

// ── Cloud TTS (v1.0.444) — เสียง AI จริงจาก Gemini TTS แทน Web Speech API ────────
// เดิม AI พูดตอบด้วย speechSynthesis ของเบราว์เซอร์ล้วนๆ ซึ่งต้องพึ่งเสียงพูดที่ติดตั้งไว้ในเครื่อง —
// บางอุปกรณ์ไม่มีเสียงไทยติดตั้งเลย (พบจริง getVoices().length===0) ทำให้ AI "เงียบ" โดยไม่มีทางแก้จาก
// ฝั่งเว็บแอปเลย ผู้ใช้ขอให้เปลี่ยนเป็นระบบคลาวด์ ("ทุกอย่างต้องออนไลน์ 100%") — เรียก proxy /tts ที่ส่งต่อ
// ไปยัง Gemini TTS (ผ่าน GEMINI_API_KEY secret เดิม ไม่ต้องขอ credential ใหม่) ได้ไฟล์เสียงจริงกลับมาเป็น
// base64 PCM ให้ voice.js เล่นผ่าน <audio> แทน — ทำงานเหมือนกันทุกอุปกรณ์ ไม่พึ่งเสียงที่ติดตั้งในเครื่องอีกต่อไป
// คืน null เมื่อไม่ได้ล็อกอิน (demo mode) เพื่อให้ผู้เรียก fallback ไป Web Speech API แทนได้
export async function ttsCloud(text, voiceName = 'Kore') {
  if (!isAiEnabled() || !text) return null
  const data = await callProxy('/tts', { text, voiceName })
  const parts = data.candidates?.[0]?.content?.parts || []
  return parts.find(p => p.inlineData?.data)?.inlineData?.data || null
}

function buildPrompt(msg, context) {
  if (!Object.keys(context).length) return msg
  // บอกวันเวลาไทยปัจจุบันเสมอ — คำถามอย่าง "พรุ่งนี้" "สัปดาห์นี้" "เดือนนี้" จะได้ตอบถูกวัน
  const now = new Date(Date.now() + 7 * 3600e3)
  const days = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
  const when = `วัน${days[now.getUTCDay()]}ที่ ${now.toISOString().slice(0, 10)} เวลา ${now.toISOString().slice(11, 16)} น.`
  const ctx = [`เวลาปัจจุบัน (ไทย): ${when}`, ...Object.entries(context).map(([k, v]) => `${k}: ${v}`)].join('\n')
  return `${msg}\n\n[บริบทระบบ]\n${ctx}`
}

// ยังไม่ล็อกอิน → ไม่มี AI · ห้ามตอบด้วยตัวเลขสมมติ (เดิมตอบ "Lead ร้อน 3 ราย", "ปิดได้ 12/20 คัน" ซึ่งไม่ใช่ของจริง)
function generateFallbackReply() {
  return 'LAMI ต้องล็อกอินก่อนถึงจะตอบจากข้อมูลจริงได้ครับ 🤖'
}

// ── (v1.0.985) อ่านบัตรประชาชนไทย → กรอกชื่อ/ที่อยู่/เลขบัตรในใบจองให้ ──
// ส่งรูปไปอ่านอย่างเดียว ไม่เก็บรูปไว้ที่ไหน · ผลลัพธ์ผ่าน parseIdCardReply (ตรวจหลักเลขบัตร) ก่อนกรอก
const ID_CARD_PROMPT = `อ่านรูปบัตรประจำตัวประชาชนไทยที่แนบมา แล้วตอบเป็น JSON object เดียวเท่านั้น:
{"title":"คำนำหน้า เช่น นาย/นาง/นางสาว","firstName":"ชื่อ ภาษาไทย","lastName":"นามสกุล ภาษาไทย","nid":"เลขประจำตัวประชาชน 13 หลัก ตัวเลขล้วน","address":"ที่อยู่ตามบัตรทั้งบรรทัด ภาษาไทย","province":"จังหวัด (ไม่ต้องมี จ.)","birthDate":"วันเกิด YYYY-MM-DD ปี พ.ศ. ตามบัตร"}
อ่านไม่ชัดช่องไหนให้ใส่ "" ห้ามเดา · ถ้าไม่ใช่บัตรประชาชนไทยให้ตอบ {}`

export async function analyzeIdCard(imageBase64, mimeType = 'image/jpeg') {
  const data = await callProxy('/generate', {
    contents: [{ role: 'user', parts: [{ inlineData: { mimeType, data: imageBase64 } }, { text: ID_CARD_PROMPT }] }],
    generationConfig: { maxOutputTokens: 2000, temperature: 0 },
  })
  return answerText(data) || '{}'
}

// (v1.0.1232) ประเมินรถเทิร์นจากรูป (สูงสุด 4 รูป: รอบคัน + หน้าปัดเลขไมล์) — คืนข้อความ JSON ให้ utils/tradeInAi.js ตรวจ
export async function analyzeTradeInPhotos(images = [], prompt = '') {
  const parts = images.slice(0, 4).map(b64 => ({ inlineData: { mimeType: 'image/jpeg', data: b64 } }))
  const data = await callProxy('/generate', {
    contents: [{ role: 'user', parts: [...parts, { text: prompt }] }],
    generationConfig: { maxOutputTokens: 3000, temperature: 0.1 },
  })
  return answerText(data) || '{}'
}

// (v1.0.2505) 📥 โยนเอกสารให้ AI — file = { mimeType, data(base64) } สำหรับรูป/PDF หรือ text = ข้อความที่แปลงจาก Excel/Word/PowerPoint
// prompt มาจาก utils/docReader.docReaderPrompt · คืนข้อความ JSON ดิบ ให้ docReader.parseDocReply ตรวจ
export async function readDocumentAi({ file = null, files = null, text = '', prompt = '' } = {}) {
  if (!isAiEnabled()) { const e = new Error('ต้องล็อกอินด้วยบัญชีจริงเพื่อให้ AI อ่านเอกสาร'); e.code = 'NOT_ENABLED'; throw e }
  const parts = []
  if (file?.data) parts.push({ inlineData: { mimeType: file.mimeType || 'application/pdf', data: file.data } })
  // (v1.0.2629) เอกสารหลายหน้าที่ถ่ายเป็นหลายรูป → ส่งทุกหน้าใน request เดียว เรียงตามลำดับ
  for (const f of files || []) if (f?.data) parts.push({ inlineData: { mimeType: f.mimeType || 'image/jpeg', data: f.data } })
  if (text) parts.push({ text: `เนื้อหาเอกสาร:\n${text}` })
  parts.push({ text: prompt })
  const data = await callProxy('/generate', {
    contents: [{ role: 'user', parts }],
    // เอกสารยาว/ตารางดอกเบี้ยหลายแถว + thinking tokens ของ gemini-2.5-flash → เผื่อสูง
    generationConfig: { maxOutputTokens: 24000, temperature: 0.1, responseMimeType: 'application/json' }, // (v1.0.2633) 12000 → 24000 ตารางยาว/รายชื่อ 50 คนไม่ถูกตัด
  })
  return answerText(data) || '{}'
}
