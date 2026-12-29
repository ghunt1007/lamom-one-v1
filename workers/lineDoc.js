// (v1.0.2507) 📥 ส่งรูป/ไฟล์ให้บอท LINE อ่าน — ทีมขาย (เจ้าของ/เซลส์ที่ลงทะเบียน) ส่งรูปบูโรติน ตารางดอกเบี้ย
// เอกสารลูกค้า PDF Excel Word เข้าแชต OA → AI อ่าน สรุปตอบในแชต → แตะ "✅ บันทึก" ครั้งเดียว = เก็บแบบเดียวกับหน้า
// 📥 โยนเอกสารให้ AI ในแอป (src/pages/ai/DocReader.js): แคมเปญ → ศูนย์แคมเปญ · ความรู้ → LAMI จำ · เอกสารลูกค้า → แฟ้มลูกค้า
// ลูกค้าที่ส่งรูปมา (ไม่ใช่ทีม) ทำงานแบบเดิม (เก็บเข้ากล่องแชตในแอป) — ไฟล์นี้ไม่ยุ่ง
// ไม่เก็บไฟล์ต้นฉบับ · เลขบัตรประชาชน/เลขบัญชีถูกปิดก่อนเก็บ (maskSensitive)
import { guarSavedLine } from '../src/utils/finCond.js'
import { docNextAsk } from '../src/utils/docNextAsk.js'
import { renewalCopy } from '../src/utils/insuranceRenewal.js'
import { offersFromInsurance, offerDoc, sameOffer } from '../src/utils/insOffer.js'
import { docQuoteNext, QUOTE_NEXT_CATS } from '../src/utils/docQuoteNext.js'
import { openBookingsOf } from '../src/utils/bookingMatch.js'
import { FIN_PAY_FIELDS, finPayPlan, finPayLines, finPayPatch } from '../src/utils/finPayDoc.js'
import { finListPlan, finListLines, finListBySeller, finListNotes } from '../src/utils/finListDoc.js'
import { unlostPatch, REVIVED_LINE } from '../src/utils/reviveCustomer.js'
import { finBookingPlan, finBookingLine, FIN_BOOKING_FIELDS } from '../src/utils/finBooking.js'
import { withdrawFormCheck, withdrawCheckLines } from '../src/utils/withdrawDoc.js'
import { partHint, partLabel, pagesHint, othersLine } from '../src/utils/multiDoc.js'
import { apprCode } from '../src/utils/approvals.js'
import { chatWorryLines } from '../src/utils/chatWorry.js'
import { DOC_LINKS, SECRET_LINKS, LEAVE_LABEL, linkCols, linkNeeds, linkPlan, linkLines, linkDoneLines, linkMore, linkNotices, linkCopy, linkNext, linkPage, linkSellerNotices, unknownStaff } from '../src/utils/docLinks.js'
import { slipPayeeWarn } from '../src/utils/paySlips.js'
import { isBookingSheetText, BOOKING_SHEET_LINE } from '../src/utils/bookingSheetFile.js'
import { commissionCheck, commissionLines, historySafe } from '../src/utils/commissionDoc.js'
import { bookingListCheck, bookingListLines } from '../src/utils/bookingListDoc.js'
import { plateListCheck, plateListLines, plateSellerNotice, ownCarPlateRows } from '../src/utils/plateDoc.js'
import {
  audioDirectMime, licensePlan, licenseLine,
  fileKind, unsupportedReason, KIND_LABEL, MAX_INLINE_BYTES, MAX_TEXT_CHARS, DOC_CATEGORIES, docReaderPrompt, parseDocReply, UNREAD_TEXT,
  docxText, pptxText, officeImages, officeTextThin, xlsxText, legacyOfficeText, docHash, MERGE_MAX_IMAGES, defaultSavePlan, knowledgeContent, customerNoteText, pickCustomerForDoc, finDocSaid,
  programsToClose, damageLines, docNewCustomer, tdFormDrive, planVinFills, askSuggest, hintFromName, hintFromText, chatTail, catHintText, catFromWords, maskSensitive, announceNote, promoLeadsForDoc, promoLeadsLine, rivalLine, rivalCompare, tradeInPlan, tradeInCarText, payoffText, PERSON_CATEGORIES, canLinkDoc, isLooseDoc, namedByPhone, recentDocCustomers, stalePatch, linkNoteText, targetLines, ownQuoteRecord, ownQuoteLine, affordForDoc, customerPromoText, leadLineCommand, priceListDiff, quotesHitByPrice, quotesHitLine, quotesHitByRate, quotesHitRateLine, finResultPlan, finPlanFromBooking, slipRefundPlan, slipRefundLine, finResultDone, finPlanFromCustomer, finResultLine, finResultFollowup, slipLine, slipBookingPlan, slipDoneLine, receiptLine, stockCarText, docOwnerNotice, chatFollowup, insuranceLine, insurancePlan, customerDocsHad, chatLines, chatCustomerPatch, HEAT, ourBrandsFrom, rivalPromoFix, rivalPromoList, rivalPromoText, bookingFormCheck, bookingCheckLines, deliveryFormCheck, deliveryCheckLines, owedFollowup, surveyLine, csatRecord, csatFollowup, deliveryPlanCheck, deliveryPlanLines, deliveryPlanNotice, tdFormMatch, docAskContext, docAskPrompt, parseAskReply, otherPersonDoc, otherPersonLine, lastNameFill, slipKey, slipDupOf, slipDupLine, ownSoldCar, ownSoldCarLines, plateReadyMsg, carPhotoLines, idExpiryLine, accListDiff, accMasterNext,
} from '../src/utils/docReader.js'
import { realKind } from '../src/utils/fileSniff.js'
import { isEncryptedPdf } from '../src/utils/pdfEncrypted.js'
import { rivalNeedQuote, isRivalListQuestion, rivalListText } from '../src/utils/quoteQuestions.js'
export { isRivalListQuestion }
import { normalizeProgram, validateProgram, rangeLabel } from '../src/utils/salesPrograms.js'
import { occupationFromText, finRetryHint, finNextBanks, aiDocsHaveLines } from '../src/utils/finDocList.js'
// แยกเป็นกล่องข้อความใหม่ใน LINE (ค่าเดียวกับ MSG_SPLIT ใน daily-report.js) — เช่น ข้อความให้กดค้างคัดลอกส่งลูกค้า
const SPLIT = '\n\u2063\n'
import { dmy } from '../src/utils/format.js'
import { matchCustomers } from '../src/utils/customerPick.js'
import { parseEml } from '../src/utils/emlReader.js'
import { odfText, iworkPreview, vcfText } from '../src/utils/otherFiles.js'
import { decodeText } from '../src/utils/textDecode.js'
import { toFsValue } from './handoffAck.js'
import { leadTableFromText } from '../src/utils/leadTable.js'
import { carTableFromText } from '../src/utils/carTable.js'
import { accTableFromText, commTableFromText } from '../src/utils/priceTable.js'
import { followLogPlan, followLogNote, followLogTask } from '../src/utils/docFollowLog.js'
import { complaintRecord, complaintFollowup, complaintLine } from '../src/utils/docComplaint.js'
import { datesTasks, datesText } from '../src/utils/docDates.js'
import { eventsForLeadTag, onBoothToday } from '../src/utils/marketingEvents.js'
import { overrideMap } from '../src/utils/vehicleOverrides.js'

export const DOC_MODEL = 'gemini-2.5-flash'
export const DOC_FALLBACK_MODEL = 'gemini-flash-latest'
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'

// ข้อความ LINE ที่เป็นรูป/ไฟล์/เสียง → { kind, name, mime, size } · อย่างอื่น (สติกเกอร์ วิดีโอ) = null
export function lineDocInfo(message = {}) {
  // (v1.0.2669) 🎙 ข้อความเสียงจากเซลส์ (อัดคุยกับลูกค้า/สรุปหลังโทร) → AI ฟังแล้วสรุปเข้าแฟ้ม
  if (message?.type === 'audio') {
    if (message.contentProvider?.type && message.contentProvider.type !== 'line') return null
    return { kind: 'audio', name: 'เสียงจาก LINE.m4a', mime: 'audio/mp4', size: 0, sec: Math.round((Number(message.duration) || 0) / 1000) }
  }
  // (v1.0.2740) 🎬 วิดีโอ → บอกให้โยนในแอป (แอปดึงภาพนิ่งจากวิดีโอให้ AI ดู)
  if (message?.type === 'video') return { kind: 'video', name: 'วิดีโอจาก LINE.mp4', mime: 'video/mp4', size: 0 }
  if (message?.type === 'image') {
    if (message.contentProvider?.type && message.contentProvider.type !== 'line') return null
    return { kind: 'image', name: 'รูปจาก LINE.jpg', mime: 'image/jpeg', size: 0 }
  }
  if (message?.type === 'file') {
    const name = String(message.fileName || 'ไฟล์')
    const kind = fileKind({ name })
    const mime = kind === 'pdf' ? 'application/pdf' : kind === 'image' ? (/\.png$/i.test(name) ? 'image/png' : /\.webp$/i.test(name) ? 'image/webp' : 'image/jpeg') : kind === 'audio' ? (audioDirectMime({ name }) || 'audio/mp4') : ''
    return { kind, name, mime, size: Number(message.fileSize) || 0 }
  }
  return null
}

// "บันทึกเอกสาร ab3cd" · "บันทึกเอกสาร ab3cd 2" (เลือกลูกค้าคนที่ 2) · "ปิดโปรเดิม ab3cd"
export function parseDocCmd(text) {
  const t = String(text || '').trim().replace(/^[✅🔁]\s*/u, '')
  let m = t.match(/^(?:บันทึก|เก็บ)\s*เอกสาร\s*([a-z2-9]{5})(?:\s+(\d{1,2}))?(?:\s+(?:ให้|ผู้ดูแล)\s*(\S.{0,30}))?$/i)
  if (m) return { act: 'save', code: m[1].toLowerCase(), pick: m[2] ? Number(m[2]) : 0, ...(m[3] ? { to: m[3].trim() } : {}) }
  m = t.match(/^(?:บันทึก|เก็บ)\s*เอกสาร\s*([a-z2-9]{5}(?:\s+[a-z2-9]{5}){1,5})$/i) // (v1.0.2863) บันทึกหลายฉบับจากไฟล์เดียว
  if (m) return { act: 'save', codes: [...new Set(m[1].toLowerCase().split(/\s+/))] }
  // (v1.0.2700) AI อ่านชื่อผิด → "บันทึกเอกสาร CODE ของ <ชื่อ/ชื่อเล่น/เบอร์>" เลือกลูกค้าเอง
  m = t.match(/^(?:บันทึก|เก็บ)\s*เอกสาร\s*([a-z2-9]{5})\s+(?:ของ|ลูกค้า)\s*(?:คุณ\s*)?(\S.{0,40})$/i)
  if (m) return { act: 'save', code: m[1].toLowerCase(), pick: 0, custQ: m[2].trim() }
  m = t.match(/^(?:🗑\s*)?ลบ\s*เอกสาร\s*([a-z2-9]{5})$/iu) // (v1.0.2703)
  if (m) return { act: 'del', code: m[1].toLowerCase() }
  m = t.match(/^ปิด\s*(?:โปร|แคมเปญ)\s*เดิม\s*([a-z2-9]{5})$/i)
  if (m) return { act: 'close', code: m[1].toLowerCase() }
  m = t.match(/^(?:💰\s*)?อัป?เดต\s*ราคา(?:รถ)?\s*([a-z2-9]{5})$/iu)
  if (m) return { act: 'price', code: m[1].toLowerCase() }
  m = t.match(/^(?:🧩\s*)?อัป?เดต\s*ของแต่ง\s*([a-z2-9]{5})$/iu) // (v1.0.2729)
  if (m) return { act: 'acc', code: m[1].toLowerCase() }
  m = t.match(/^(?:🏷\s*)?อ่านใหม่\s*([a-z2-9]{5})\s*(?:เป็น|=|คือ)\s*(\S.{0,30})$/iu) // (v1.0.2749) AI จัดหมวดผิด
  if (m) return { act: 'recat', code: m[1].toLowerCase(), cat: catFromWords(m[2]), said: m[2].trim() }
  m = t.match(/^(?:🔔\s*)?แจ้งเซลส์\s*(?:นัด)?ส่งมอบ\s*([a-z2-9]{5})$/iu) // (v1.0.2738)
  if (m) return { act: 'dplan', code: m[1].toLowerCase() }
  m = t.match(/^(?:🪪\s*)?ใส่\s*ป้าย(?:ขาว|ทะเบียน)?\s*([a-z2-9]{5})$/iu) // (v1.0.2779)
  if (m) return { act: 'plates', code: m[1].toLowerCase() }
  return null
}

export function newDocCode(rand = Math.random) {
  let s = ''
  for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]
  return s
}

// ไฟล์ที่บอทอ่านไม่ได้ → ข้อความบอกวิธี ('' = อ่านได้)
export function lineDocProblem(info) {
  if (!info) return ''
  if (info.kind === 'tiff') return '📄 ไฟล์สแกน .tiff เปิดในแชตนี้ไม่ได้ — โยนในแอป เมนู "📥 โยนเอกสารให้ AI" หรือสแกนเป็น PDF แล้วส่งใหม่' // (v1.0.2889)
  const why = unsupportedReason(info.kind, info.name)
  if (why) return `📄 ${why}`
  if (info.kind === 'video') return '🎬 วิดีโอส่งในแชตนี้ยังอ่านไม่ได้ — เปิดแอป LAMOM One เมนู 📥 โยนเอกสารให้ AI แล้วโยนวิดีโอเข้าไป แอปจะดึงภาพจากวิดีโอให้ AI ดู (เช่น วิดีโอรถเทิร์นรอบคัน) หรือส่งเป็นรูปถ่ายมาในแชตนี้แทนได้เลยครับ'
  if (info.kind === 'audio' && (info.size > MAX_INLINE_BYTES || info.sec > 20 * 60)) return '🎙 เสียงยาวเกินไป (เกิน ~20 นาที / 7MB) — ตัดเฉพาะช่วงที่คุยกับลูกค้า หรือโยนในแอปหน้า 📥 โยนเอกสารให้ AI (ย่อเสียงให้เอง) ครับ'
  if ((info.kind === 'pdf' || info.kind === 'image') && info.size > MAX_INLINE_BYTES) return `📄 ไฟล์ใหญ่เกิน ${Math.round(MAX_INLINE_BYTES / 1048576)}MB — ${info.kind === 'pdf' ? 'โยนไฟล์นี้ในแอปหน้า 📥 โยนเอกสารให้ AI (ระบบแบ่งหน้าอ่านให้เอง) หรือ' : ''}ส่งเฉพาะหน้าที่สำคัญ / ถ่ายรูปหน้านั้นส่งมาแทนครับ`
  if (info.size > 20 * 1048576) return '📄 ไฟล์ใหญ่เกิน 20MB — ส่งเฉพาะส่วนที่สำคัญมาแทนครับ'
  return ''
}

const bytesToBase64 = u8 => {
  let s = ''
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000))
  return btoa(s)
}

// bytes ของไฟล์ → ส่วนที่ส่งให้ AI ({ inline } หรือ { text })
// (v1.0.2764) สเตทเมนต์/กรมธรรม์ล็อกรหัส — ไม่ให้พิมพ์รหัสในแชต ให้เปิดในแอป
const LOCKED_TEXT = '🔒 PDF นี้ล็อกรหัส — โยนไฟล์ในแอปหน้า 📥 โยนเอกสารให้ AI แล้วใส่รหัส ระบบเปิดอ่านให้เลย (อย่าส่งรหัสในแชต)'
export async function docInput(info, bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  if (info.kind === 'image' || info.kind === 'pdf' || info.kind === 'audio') return { inline: { mimeType: info.mime || 'image/jpeg', data: bytesToBase64(u8) }, ...(info.kind === 'pdf' && isEncryptedPdf(u8) ? { locked: true } : {}) }
  // (v1.0.2765) Excel/Word ล็อกรหัส หรือไฟล์ว่าง → บอกเหตุผลตรงๆ
  if (['excel', 'word', 'pptx'].includes(info.kind)) { const { problem } = realKind(info.kind, u8); if (problem) throw new Error(problem) }
  let text = ''
  if (info.kind === 'xls' || info.kind === 'doc') text = await legacyOfficeText(info.kind, u8) // (v1.0.2626)
  else if (info.kind === 'excel') text = await xlsxText(u8)
  else if (info.kind === 'word') text = await docxText(u8)
  else if (info.kind === 'odf') text = await odfText(u8) // (v1.0.2788)
  else if (info.kind === 'iwork') { const p = await iworkPreview(u8); return { inline: { mimeType: p.type, data: bytesToBase64(p.bytes) } } }
  else if (info.kind === 'pptx') text = await pptxText(u8)
  else if (info.kind === 'eml') {
    // (v1.0.2702) อีเมล → เนื้อความ + รูป/PDF ที่แนบ (รวมไม่เกิน 6MB, สูงสุด 6 ไฟล์)
    const m = parseEml(u8)
    let left = 6 * 1048576
    const att = m.files.filter(f => /^image\/|pdf/i.test(f.type) || /\.(jpe?g|png|webp|pdf)$/i.test(f.name)).filter(f => (left -= f.bytes.length) >= 0).slice(0, 6)
    const other = m.files.length - att.length
    const t = String(m.text || '').slice(0, MAX_TEXT_CHARS) + (other > 0 ? `\n(ไฟล์แนบอื่นอีก ${other} ไฟล์ ไม่ได้อ่าน — ส่งแยกมาได้)` : '')
    return att.length ? { text: t, inlines: att.map(f => ({ mimeType: /pdf/i.test(f.type) || /\.pdf$/i.test(f.name) ? 'application/pdf' : (f.type || 'image/jpeg'), data: bytesToBase64(f.bytes) })) } : { text: t }
  }
  else if (/^\uFEFF?\s*BEGIN:VCARD/i.test(new TextDecoder().decode(u8.subarray(0, 40)))) text = vcfText(decodeText(u8))
  else text = chatTail(decodeText(u8)) // (v1.0.2742) แชต LINE ยาว → ช่วงล่าสุด
  text = String(text || '').slice(0, MAX_TEXT_CHARS)
  if (isBookingSheetText(text)) throw new Error(BOOKING_SHEET_LINE) // (v1.0.2784/2793) ทุกชนิดไฟล์ รวม .csv/.xls
  // (v1.0.2653) Word/PowerPoint ที่เนื้อหาเป็นรูป → ส่งรูปที่ฝังไว้ (ไม่ย่อ — รวมไม่เกิน 6MB)
  if (['word', 'pptx', 'excel'].includes(info.kind) && officeTextThin(text)) {
    const imgs = await officeImages(u8, info.kind).catch(() => [])
    if (imgs.length) return { text: text.trim() ? text : `(ไฟล์ที่เนื้อหาเป็นรูป ${imgs.length} รูป)`, inlines: imgs.map(g => ({ mimeType: g.mimeType, data: bytesToBase64(g.bytes) })) }
  }
  if (!text.trim()) throw new Error('ไฟล์นี้ไม่มีข้อความให้อ่าน (อาจเป็นไฟล์ว่าง หรือเป็นรูปที่ฝังในไฟล์) — ถ่ายรูปส่งมาแทนได้ครับ')
  return { text }
}

export function geminiDocBody(prompt, input) {
  const parts = []
  if (input.inline) parts.push({ inlineData: input.inline })
  for (const x of input.inlines || []) parts.push({ inlineData: x }) // (v1.0.2634) หลายหน้า (รูปชุดเดียวกันจาก LINE)
  if (input.text) parts.push({ text: `เนื้อหาเอกสาร:\n${input.text}` })
  parts.push({ text: prompt })
  return { contents: [{ role: 'user', parts }], generationConfig: { maxOutputTokens: 24000, temperature: 0.1, responseMimeType: 'application/json' } }
}

export async function askGeminiDoc(env, body, fetchImpl = fetch) {
  if (!env.GEMINI_API_KEY) throw new Error('ยังไม่ได้ตั้งกุญแจ AI (GEMINI_API_KEY) ของระบบ LINE')
  for (const model of [DOC_MODEL, DOC_FALLBACK_MODEL]) {
    let res = null
    try {
      res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, body: JSON.stringify(body),
        ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(50000) } : {}),
      })
    } catch { throw new Error('AI อ่านนานเกินไป — ลองส่งเฉพาะหน้าที่สำคัญ หรือถ่ายรูปส่งมาแทนครับ') }
    if (res.status === 404) continue
    // (v1.0.2756) AI คนใช้เยอะ/ล่มชั่วคราว → ลองอีกโมเดลก่อนบอกว่าไม่สำเร็จ
    if ((res.status === 429 || res.status >= 500) && model !== DOC_FALLBACK_MODEL) continue
    // (v1.0.2669) ไฟล์เสียงที่ AI ไม่รับ → ให้โยนในแอป (แปลงเป็น WAV ในเครื่องให้)
    if (!res.ok && res.status === 400 && (body?.contents?.[0]?.parts || []).some(p => String(p.inlineData?.mimeType || '').startsWith('audio/'))) throw new Error('AI ฟังไฟล์เสียงชนิดนี้ไม่ได้ — โยนไฟล์เสียงในแอปหน้า 📥 โยนเอกสารให้ AI (แปลงไฟล์ให้เอง) ครับ')
    if (!res.ok) throw new Error(`AI อ่านไม่สำเร็จ (${res.status}) — ลองส่งใหม่อีกครั้งครับ`)
    const d = await res.json().catch(() => ({}))
    return (d.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('')
  }
  throw new Error('AI อ่านไม่สำเร็จ — ลองส่งใหม่อีกครั้งครับ')
}

// ลูกค้าที่ควรเทียบกับเอกสาร: เซลส์ = ลูกค้าของตัวเองก่อน · ไม่เจอที่มั่นใจ → ทั้งร้านแต่รับเฉพาะที่มั่นใจ
const normSeller = s => String(s || '').replace(/\s+/g, '').toLowerCase()
export function matchDocCustomer(customers = [], c = null, seller = '') {
  if (!c) return { best: null, candidates: [], sure: false }
  if (!seller) return pickCustomerForDoc(customers, c)
  const mine = (customers || []).filter(x => x && normSeller(x.assignedTo) && normSeller(x.assignedTo) === normSeller(seller))
  const own = pickCustomerForDoc(mine, c)
  if (own.sure) return own
  const all = pickCustomerForDoc(customers, c)
  if (all.sure) return all
  return own.candidates.length ? own : { best: null, candidates: [], sure: false }
}

// (v1.0.2700) ค้นลูกค้าจากคำที่พิมพ์ (ชื่อ ชื่อเล่น เบอร์) — เซลส์: ลูกค้าตัวเองก่อน ไม่เจอค่อยทั้งร้าน
// one = มั่นใจคนเดียว (เบอร์ตรง 9 หลัก หรือเจอคนเดียว) · list = ตัวเลือกให้แตะ (≤4)
export function pickByQuery(customers = [], q = '', seller = '') {
  const own = seller ? (customers || []).filter(x => x && normSeller(x.assignedTo) === normSeller(seller)) : customers
  let list = matchCustomers(own, q, 5)
  if (!list.length && seller) list = matchCustomers(customers, q, 5)
  const d = String(q || '').replace(/\D/g, '')
  const exact = d.length >= 9 ? list.filter(x => String(x.phone || '').replace(/\D/g, '').slice(-9) === d.slice(-9)) : []
  const one = exact.length === 1 ? exact[0] : list.length === 1 ? list[0] : null
  return { one, list: one ? [one] : list.slice(0, 4) }
}

// หมวดใบเสร็จ → คำนำหน้าที่ "ขอเบิก" เดิมแยกหมวดได้ถูก (CLAIM_WORDS ใน leaveNotice.js)
const CLAIM_HINT = { fuel: 'ค่าน้ำมัน', meals: 'ค่าอาหาร', transport: 'ค่าเดินทาง', phone: 'ค่าโทรศัพท์', accom: 'ค่าที่พัก', marketing: 'ค่าการตลาด', office: 'ค่าเครื่องเขียน' }
const custName = c => [c?.firstName, c?.lastName].filter(Boolean).join(' ').trim() || c?.nickname || c?.name || 'ลูกค้า'

// ข้อความตอบในแชตหลัง AI อ่าน + ปุ่ม
export function docReadReply(res, { code, match = null, fileName = '', cmp = null, prices = null, isOwner = false, today = '', bk = null, dplan = null, plates = null, flist = null, fpay = null, blist = null, comm = null, openUrl = '', catalog = [] } = {}) {
  const cat = DOC_CATEGORIES[res.category] || DOC_CATEGORIES.other
  const lines = [`📥 อ่านแล้ว: ${cat.icon} ${cat.label}${fileName && !/^รูปจาก LINE/.test(fileName) ? ` (${fileName})` : /^รูปจาก LINE (\d+) หน้า/.test(fileName) ? ` (รวม ${fileName.match(/(\d+) หน้า/)[1]} หน้า)` : ''}`, `📌 ${res.title}`]
  const meta = [res.brand || res.models ? `🚗 ${[res.brand, res.models].filter(Boolean).join(' ')}` : '', res.validFrom || res.validTo ? `📅 ${dmy(res.validFrom) || '-'} – ${dmy(res.validTo) || '-'}` : ''].filter(Boolean).join(' · ')
  if (meta) lines.push(meta)
  if (res.cut) lines.push('✂️ ไฟล์ยาวมาก AI อ่านแค่ส่วนแรก — ข้อมูลท้ายไฟล์แยกไฟล์แล้วส่งใหม่')
  if (res.partial) lines.push('⚠️ เอกสารยาวมาก AI อ่านไม่จบ — ข้อมูลอาจไม่ครบ ตรวจก่อนบันทึก หรือส่งทีละหน้า')
  if (res.retake) lines.push(`📷 ${res.retake} — ถ่ายใหม่ให้เต็มกรอบ ไม่เอียง ไม่มีแสงสะท้อน แล้วส่งมาอีกครั้งจะแม่นกว่า`) // (v1.0.2698)
  if (res.car?.own) lines.push(...ownSoldCarLines(res.car.own), ...(res.car.own.whiteMissing ? [`💬 ข้อความแจ้งลูกค้า: ${plateReadyMsg(res.car.own)}`] : [])) // (v1.0.2711)
  if (bk) lines.push(...(res.category === 'delivery_form' ? deliveryCheckLines : res.category === 'withdraw_form' ? withdrawCheckLines : bookingCheckLines)(bk, res.booking || {}), ...(bk.told ? ['🔔 แจ้งเจ้าของให้อัปเดตใน Google Sheet แล้ว'] : [])) // (v1.0.2691/2731)
  // (v1.0.2774) ใบจองกระดาษที่ยังไม่มีในแอป → ลิงก์เปิดเอกสารนี้ในแอป กดปุ่มเดียวได้ใบจองที่เติมครบ
  if (res.category === 'booking_form' && bk && !bk.booking && openUrl && (res.booking?.model || res.booking?.price > 0)) lines.push(`📝 สร้างใบจองจากกระดาษใบนี้ (AI เติมให้ครบ ตรวจแล้วกดบันทึก):\n${openUrl}`)
  if (res.category === 'delivery_form' && bk?.booking && !bk.delivered && openUrl) lines.push(`📦 กดปิดส่งมอบในแอป (เติมวันรับรถ/เลขตัวถังให้):\n${openUrl}`)
  if (res.category === 'withdraw_form' && bk?.booking && !bk.withdrawn && openUrl) lines.push(`📤 กดถอนจองในแอป (เติมเหตุผล/ยอดคืนให้):\n${openUrl}`)
  if (res.survey) lines.push(surveyLine(res.survey)) // (v1.0.2736)
  if (flist) lines.push(...finListLines(flist)) // (v1.0.2906)
  if (dplan) lines.push(...deliveryPlanLines(dplan)) // (v1.0.2737)
  if (fpay) { lines.push(...finPayLines(fpay)); if (fpay.ok.length && !isOwner) lines.push('🔒 ลงยอดเงินเข้าได้เฉพาะเจ้าของ/ผู้จัดการ หรือให้การเงินเปิดเอกสารนี้ในแอป') } // (v1.0.2908)
  if (plates) lines.push(...plateListLines(plates)) // (v1.0.2779)
  if (comm) lines.push(...commissionLines(comm), '🔒 ไม่เก็บตัวเลขไว้ในประวัติ') // (v1.0.2786)
  if (blist) lines.push(...bookingListLines(blist), ...(blist.fills.length ? ['➕ เปิดในแอปแล้วกดบันทึก ระบบเติมเลขถัง/วันส่งมอบที่ว่างให้'] : [])) // (v1.0.2785)
  if (res.rivalAuto) lines.push(`📢 ยี่ห้อ ${res.brand || '-'} ไม่ใช่ยี่ห้อที่ร้านเรามีแคมเปญ → เก็บเป็นโปรของคู่แข่ง (LAMI จำไว้เทียบ ไม่เข้าศูนย์แคมเปญ) · ถ้าเป็นโปรของเรา โยนในแอปแล้วกด 🎁 เป็นโปรของเรา`)
  if (res.summary) lines.push('', res.summary)
  if (res.keyPoints?.length) lines.push('', ...res.keyPoints.slice(0, 8).map(k => `• ${k}`))
  const plan = defaultSavePlan(res)
  const quick = []
  const where = []
  if (plan.programs) {
    lines.push('', `🎁 พบแคมเปญ ${res.programs.length} รายการ:`, ...res.programs.slice(0, 6).map(p => `- ${p.title || res.title}${p.financeCo ? ` (${p.financeCo})` : ''} · ${rangeLabel({ dateFrom: p.dateFrom || res.validFrom, dateTo: p.dateTo || res.validTo })}`))
    where.push('ศูนย์แคมเปญ')
  }
  if (plan.knowledge) where.push('LAMI จำไว้ตอบคำถาม')
  if (flist?.ok) where.push(`ใบยื่น/ใบจอง ${flist.ok} ราย + นัดโทร + แจ้งเซลส์`)
  if (flist?.noapp) where.push(`แฟ้มลูกค้า ${flist.noapp} ราย`)
  // (v1.0.2518) ตารางราคา → เทียบราคารถในแอป
  if (prices) {
    const b = n => Number(n || 0).toLocaleString('en-US')
    if (prices.changes.length) {
      lines.push('', `💰 ราคาในแอปไม่ตรงกับเอกสาร ${prices.changes.length} รุ่น:`, ...prices.changes.slice(0, 10).map(c => `- ${c.name}: ${b(c.oldPrice)} → ${b(c.newPrice)} (${c.diff > 0 ? '+' : ''}${b(c.diff)})`), ...(prices.changes.length > 10 ? [`… อีก ${prices.changes.length - 10} รุ่น`] : []))
      if (isOwner && code) quick.push({ label: '💰 อัปเดตราคาในแอป', text: `อัปเดตราคา ${code}` })
      else lines.push('ให้เจ้าของ/ผู้จัดการกดอัปเดตราคา (ในแอป หน้า 📥 โยนเอกสารให้ AI หรือ ฐานข้อมูลรถ)')
    } else if (prices.same) lines.push('', `💰 ราคาในแอปตรงกับเอกสารแล้ว (${prices.same} รุ่น)`)
    if (prices.unknown.length) lines.push(`ℹ️ ไม่พบในแอป/ไม่แน่ใจรุ่นย่อย ${prices.unknown.length} แถว`)
  }
  if (res.rival) {
    lines.push('', rivalLine(res.rival), ...(cmp?.lines || []))
  }
  if (plan.leads) { lines.push('', `👥 รายชื่อ ${res.leads.length} คน:`, ...res.leads.slice(0, 10).map(x => `- ${x.name}${x.phone || x.lineId ? ` · ${x.phone || x.lineId}` : ''}${x.model ? ` · ${x.model}` : ''}${x.next ? ` · 📅 ${dmy(x.next)}` : ''}`), ...(res.leads.length > 10 ? [`… อีก ${res.leads.length - 10} คน`] : []), ...(isOwner && code ? [`👤 มอบให้เซลส์พร้อมนัดติดตาม: พิมพ์ "บันทึกเอกสาร ${code} ให้ <ชื่อเซลส์>"`] : [])); where.push('ลีดใหม่ (ไม่ซ้ำ)') }
  if (res.quote) lines.push('', ownQuoteLine(res.quote))
  if (res.finance) lines.push('', finResultLine(res.finance))
  if (res.slip) lines.push('', slipLine(res.slip), ...[slipPayeeWarn(res.slip, res.customer?.name)].filter(Boolean), ...(res.slipDup ? [slipDupLine(res.slipDup)] : []))
  // (v1.0.2637) ใบแจ้งรถเข้า — LINE โชว์รายการ · เทียบลูกค้าที่จองรอ/รับเข้ารายการรถเข้า ทำในแอป
  if (res.category === 'stock_list' && res.cars?.length) lines.push('', `🚚 รถ ${res.cars.length} คัน:`, ...res.cars.slice(0, 10).map(c => `- ${stockCarText(c)}${c.arrived ? ' · ถึงแล้ว' : c.eta ? ` · ถึง ${dmy(c.eta)}` : ''}`), ...(res.cars.length > 10 ? [`… อีก ${res.cars.length - 10} คัน`] : []), ...damageLines(res.cars), '💡 เทียบกับลูกค้าที่จองรอรถ + เพิ่มในรายการรถเข้า: โยนไฟล์นี้ในแอปหน้า 📥 โยนเอกสารให้ AI')
  // (v1.0.2643) เป้าขาย — LINE โชว์ตัวเลข · ใส่ในหน้าเป้าทั้งปีทำในแอป (ผู้จัดการ)
  if (res.category === 'sales_target' && res.target) lines.push('', ...targetLines(res.target), '💡 ผู้จัดการใส่เป้านี้ในแอปได้แตะเดียว: เมนู AI & งาน → 📥 โยนเอกสารให้ AI → โยนไฟล์เดิม (ถ้าขึ้นว่าเคยอ่านแล้ว กด 🔄 อ่านใหม่อีกครั้ง)')
  // (v1.0.2631) ใบเสร็จที่จ่ายเอง → ปุ่มเดียวส่งเบิก (ใช้คำสั่ง "ขอเบิก" เดิม — แจ้งการเงิน/ผู้จัดการให้)
  if (res.receipt) {
    lines.push('', receiptLine(res.receipt))
    const rc = res.receipt
    if (rc.amount > 0 && rc.amount <= 20000) {
      const what = [rc.what, rc.vendor ? `(${rc.vendor})` : ''].filter(Boolean).join(' ').slice(0, 120)
      lines.push('👉 จ่ายเองแล้วจะเบิก แตะ "🧾 ขอเบิก"')
      quick.push({ label: '🧾 ขอเบิก', text: `ขอเบิก${CLAIM_HINT[rc.cat] || 'ค่าใช้จ่าย'} ${rc.amount} บาท${what ? ` ${what}` : ''}` })
    }
  }
  if (res.insurance) lines.push('', insuranceLine(res.insurance, today))
  // (v1.0.2902) 🔗 เอกสารงานอื่นๆ → เก็บเข้าหน้านั้นได้เลย · เรื่องส่วนตัวพนักงาน/การเงินร้าน ทำในแอปเท่านั้น
  if (res.links) {
    const d = DOC_LINKS[res.category], secret = SECRET_LINKS.includes(res.category), boss = d.role === 'manager' && !isOwner // (v1.0.2956)
    lines.push('', ...(res.links.length ? linkLines(res, 10) : ['⚠️ AI อ่านรายละเอียดไม่ครบพอจะเก็บเข้าหน้านั้น — ถ่ายให้ชัดขึ้นแล้วส่งใหม่']))
    if (boss) lines.push('', '🔒 เงื่อนไขของร้าน ให้เจ้าของหรือผู้จัดการเป็นคนส่งเอกสารนี้ครับ')
    else if (secret) {
      lines.push('', `🔒 เรื่องส่วนตัว/การเงินร้าน ไม่เก็บใน LINE — โยนไฟล์นี้ในแอป หน้า 📥 โยนเอกสารให้ AI จะเข้า${d.to}`)
      const lv = res.category === 'leave_form' ? res.links[0] : null
      if (lv?.from && lv.from >= today && ['sick', 'personal', 'annual', 'unpaid'].includes(lv.type)) quick.push({ label: '🏖️ ใบลาของฉันเอง', text: `ขอ${LEAVE_LABEL[lv.type]} ${dm(lv.from)}${lv.to !== lv.from ? `-${dm(lv.to)}` : ''}` })
    } else if (res.links.length) where.push(d.to)
  }
  if (datesText(res, today)) { lines.push('', datesText(res, today)); where.push('ปฏิทินงาน') } // (v1.0.2871)
  // (v1.0.2667) ใบขับขี่ → วันหมดอายุ (ก่อนพาลูกค้าทดลองขับ)
  if (idExpiryLine(res.customer, today)) lines.push('', idExpiryLine(res.customer, today)) // (v1.0.2715)
  if (res.customer?.licenseExpiry) lines.push('', today && res.customer.licenseExpiry < today ? `⚠️ ใบขับขี่หมดอายุแล้ว (${dmy(res.customer.licenseExpiry)}) — ให้คนที่มีใบขับขี่ขับแทน` : `🪪 ใบขับขี่ใช้ได้ถึง ${dmy(res.customer.licenseExpiry)}`)
  if (res.chat) {
    lines.push('', ...chatLines(res.chat))
    const wl = chatWorryLines(res.chat, { name: match?.best ? custName(match.best) : '', model: match?.best?.interestedModel, vehicles: catalog }) // (v1.0.2971)
    if (wl.length) lines.push('', '🧭 ตอบข้อกังวลได้เลย', ...wl)
  }
  if (res.accs?.length) lines.push('', `🧩 ของแต่ง ${res.accs.length} รายการ: ${res.accs.slice(0, 6).map(x => `${x.name} ${Number(x.price).toLocaleString('en-US')}`).join(' · ')}${res.accs.length > 6 ? ' …' : ''}`, isOwner && code ? `👉 อัปเดตรายการของแต่งในแอป: พิมพ์ "อัปเดตของแต่ง ${code}" (หรือแตะปุ่มด้านล่าง)` : '👉 ให้เจ้าของ/ผู้จัดการอัปเดตรายการของแต่งในแอป') // (v1.0.2718/2729)
  if (code && (plates?.fill?.length || res.car?.own?.whiteMissing)) quick.push({ label: '🪪 ใส่ป้ายขาว', text: `ใส่ป้ายขาว ${code}` })
  if (dplan && Object.keys(dplan.bySeller || {}).length && code) quick.push({ label: '🔔 แจ้งเซลส์', text: `แจ้งเซลส์ส่งมอบ ${code}` }) // (v1.0.2738)
  if (res.accs?.length && isOwner && code) quick.push({ label: '🧩 อัปเดตของแต่ง', text: `อัปเดตของแต่ง ${code}` }) // (v1.0.2729)
  if (res.car?.photo) lines.push('', ...carPhotoLines(res.car), ...(res.customer ? [] : ['👉 จะเก็บเป็นรถเทิร์นของใคร พิมพ์ "บันทึกเอกสาร ' + (code || '') + ' ของ <ชื่อ/เบอร์ลูกค้า>"'])) // (v1.0.2713)
  else if (res.car && !res.car.own) lines.push('', `🔄 รถเทิร์น: ${tradeInCarText(res.car)}${res.car.plate ? ` · ทะเบียน ${[res.car.plate, res.car.province].filter(Boolean).join(' ')}` : ''}${res.car.loan ? ` · ยังติดไฟแนนซ์${res.car.financeCo ? ` (${res.car.financeCo})` : ''}` : ''}${payoffText(res.car)}`)
  if (plan.customer) {
    const c = res.customer
    lines.push('', res.category === 'rival_quote' ? `🪪 ลูกค้าที่ได้ใบนี้: ${c.name || 'ลูกค้า'}` : `🪪 เอกสารของ ${c.name || 'ลูกค้า'}${c.docTypes?.length ? `: ${c.docTypes.join(', ')}` : ''}`)
    if (match?.sure && match.best) {
      lines.push(`✅ ตรงกับลูกค้าในระบบ: ${custName(match.best)}`); where.push(`แฟ้ม ${custName(match.best)}`)
      if (res.car && !res.car.own) where.push('รายการรถเทิร์น (รอประเมิน)')
      if (res.finance && res.finance.result !== 'pending') where.push('อัปเดตใบยื่นไฟแนนซ์')
      if (res.slip) where.push('แจ้งการเงินตรวจยอดในใบจอง')
      if (res.insurance?.expiryDate) where.push('รายการต่อประกัน')
      if (res.quote?.price > 0) where.push('รายการใบเสนอราคา (เตือนตามต่อ)')
      const first = String(custName(match.best)).split(/\s+/)[0]
      if (cmp?.gap > 0 && res.rival?.discount > 0) quick.push({ label: '🙏 ขอส่วนลดเพิ่ม', text: `ขอส่วนลด ${first} ${Math.round(cmp.gap)}` })
      // (v1.0.2517) รุ่นที่เราขายด้วย → ออกใบเสนอราคาสู้ (ใบเสนอใช้แคมเปญเราให้เอง)
      if (cmp?.ourModel && res.rival?.model) quick.push({ label: '📄 ออกใบเสนอสู้', text: `ออกใบเสนอ ${first} ${res.rival.model}` })
      // (v1.0.2661) แชต/เสียงคุยที่ลูกค้าสนใจรุ่นชัด → ออกใบเสนอราคาเลย
      if (res.chat?.model && res.chat.interest !== 'cold') quick.push({ label: '📄 ออกใบเสนอ', text: `ออกใบเสนอ ${first} ${res.chat.model}`.slice(0, 300) })
      // (v1.0.2680) ลูกค้าบอกวันจะมาทดลองขับ → ลงนัดแตะเดียว
      if (res.chat?.tdDate && (!today || res.chat.tdDate >= today)) quick.push({ label: '🚗 นัดทดลองขับ', text: `นัดทดลองขับ ${first} ${res.chat.tdDate.slice(8, 10)}/${res.chat.tdDate.slice(5, 7)}${res.chat.tdTime ? ` ${res.chat.tdTime}` : ''}` })
    }
    else if (match?.candidates?.length) {
      lines.push('🤔 ไม่แน่ใจว่าเป็นลูกค้าคนไหน — แตะเลือก:', ...match.candidates.slice(0, 4).map((x, i) => `${i + 1}. ${custName(x)}${x.phone ? ` · ${String(x.phone).replace(/\D/g, '').slice(-4).padStart(10, 'x')}` : ''}`))
      match.candidates.slice(0, 4).forEach((x, i) => quick.push({ label: `✅ ${i + 1}. ${custName(x)}`.slice(0, 20), text: `บันทึกเอกสาร ${code} ${i + 1}` }))
      if (code) lines.push(`ไม่มีในนี้? พิมพ์ "บันทึกเอกสาร ${code} ของ <ชื่อเล่น/เบอร์>"`)
    } else {
      if (docNewCustomer(res, match)) lines.push(`➕ ยังไม่มี ${c.name} ในระบบ — แตะ ✅ บันทึก แล้วเพิ่มเป็นลูกค้าใหม่ + เก็บเอกสารให้ในครั้งเดียว`)
      else lines.push(`❓ ยังไม่พบลูกค้าชื่อนี้ในระบบ — ${c.name && c.phone ? 'แตะ ➕ เพิ่มเป็นลีดใหม่' : `เพิ่มก่อนได้: "ลีดใหม่ ${c.name || 'ชื่อ'}${c.phone ? ' ' + c.phone : ' เบอร์'}"`} แล้วแตะ ✅ บันทึก อีกครั้ง`)
      if (c.name && c.phone && !docNewCustomer(res, match)) quick.push({ label: '➕ เพิ่มเป็นลีดใหม่', text: `ลีดใหม่ ${c.name} ${c.phone}` })
      if (code) lines.push(`ชื่ออ่านผิด/เป็นลูกค้าเดิม? พิมพ์ "บันทึกเอกสาร ${code} ของ <ชื่อเล่น/เบอร์>"`)
    }
  }
  const needPick = plan.customer && !(match?.sure && match.best) && match?.candidates?.length
  if (where.length && !needPick) {
    lines.push('', `👉 แตะ "✅ บันทึก" เพื่อเก็บเข้า: ${where.join(' · ')}`)
    quick.unshift({ label: '✅ บันทึก', text: `บันทึกเอกสาร ${code}` })
  } else if (plan.customer && !needPick && !match?.best) {
    quick.unshift({ label: docNewCustomer(res, match) ? '✅ บันทึก' : '✅ บันทึก (ลองใหม่)', text: `บันทึกเอกสาร ${code}` })
  } else if (!where.length && !needPick && !SECRET_LINKS.includes(res.category)) lines.push('', '📚 เก็บสรุปไว้ในประวัติเอกสาร (หน้า 📥 โยนเอกสารให้ AI) แล้วครับ')
  // (v1.0.2751) คำถามที่ถามบ่อยของประเภทนี้ → ปุ่มแตะถามได้เลย (2 ข้อแรก)
  if (code) {
    const sug = askSuggest(res.category)
    lines.push('', `💬 ถามเพิ่มได้ เช่น "ถามเอกสาร ${sug[0]}"`)
    quick.push(...askQuick(res.category, code).slice(0, 2))
  }
  // (v1.0.2541) แคปแชต → ร่างข้อความตอบเป็นกล่องแยก กดค้างคัดลอกไปตอบลูกค้าได้เลย
  const lc = linkCopy(res, { today })
  if (lc) return { text: `${lines.join('\n').trim()}${SPLIT}💬 ${lc.label.replace('📋 คัดลอก', 'ร่าง')} (กดค้างที่กล่องถัดไป → คัดลอก)${SPLIT}${lc.text}`, quick }
  return { text: lines.join('\n').trim() + (res.chat?.reply ? `${SPLIT}💬 ร่างข้อความตอบลูกค้า (กดค้างที่กล่องถัดไป → คัดลอก)${SPLIT}${res.chat.reply}` : ''), quick }
}

// ── Firestore REST ──
const fsBase = env => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
const fsFields = (data, now) => ({ ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, toFsValue(v)])), createdAt: { timestampValue: now }, updatedAt: { timestampValue: now } })
export async function fsCreate(env, token, col, data, now) {
  const res = await fetch(`${fsBase(env)}/${col}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: fsFields(data, now) }) }).catch(() => null)
  if (!res?.ok) return ''
  const d = await res.json().catch(() => ({}))
  return String(d.name || '').split('/').pop() || 'ok'
}
// สร้างเอกสารด้วย id ที่กำหนด — มีอยู่แล้ว (409) = false (ใช้เป็นล็อกกันทำซ้ำ)
async function fsCreateOnce(env, token, col, id, data, now) {
  const res = await fetch(`${fsBase(env)}/${col}?documentId=${encodeURIComponent(id)}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: fsFields(data, now) }) }).catch(() => null)
  return !!res?.ok
}
export async function fsPatch(env, token, col, id, data, now) {
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFsValue(v)]))
  if (now) fields.updatedAt = { timestampValue: now }
  const mask = Object.keys(fields).map(f => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join('&')
  const res = await fetch(`${fsBase(env)}/${col}/${encodeURIComponent(id)}?${mask}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) }).catch(() => null)
  return !!res?.ok
}
// (v1.0.2801) จำว่าเขียนอะไรไม่สำเร็จบ้าง → บอกคนส่งตรงๆ (เดิมบรรทัดนั้นหายไปเฉยๆ แล้วขึ้น "บันทึกแล้ว")
const COL_LABEL = { customers: 'ข้อมูลในแฟ้มลูกค้า', customer_notes: 'สรุปในแฟ้มลูกค้า', followups: 'นัดติดตาม', quotations: 'ใบเสนอราคา', insurance_renewals: 'รายการต่อประกัน', bookings: 'ใบจอง', trade_ins: 'รถเทิร์น', finance_applications: 'ใบยื่นไฟแนนซ์', test_drives: 'นัดทดลองขับ', csat: 'ผลความพึงพอใจ', sales_programs: 'แคมเปญ', kb_articles: 'ให้ LAMI จำ' }
function trackWrites(failed) {
  const seen = (col, ok) => { if (!ok && COL_LABEL[col]) failed.add(COL_LABEL[col]); return ok }
  return {
    wCreate: async (env, token, col, ...a) => seen(col, await fsCreate(env, token, col, ...a).catch(() => '')),
    wPatch: async (env, token, col, ...a) => seen(col, await fsPatch(env, token, col, ...a).catch(() => false)),
  }
}
const dm = s => `${s.slice(8, 10)}/${s.slice(5, 7)}`
// (v1.0.2902) 🔗 เอกสารงานอื่นๆ → หน้าที่ใช้จริง (docLinks.js) + งานในปฏิทิน + แจ้งฝ่ายที่เกี่ยว
async function lineSaveLinks(env, token, res, { deps, d, wCreate, savedTo, lines, failed }) {
  const { runQuery, today, now, who } = deps, need = linkNeeds(res), existing = {}
  await Promise.all(linkCols(res).map(async col => { existing[col] = await runQuery(env, token, col, null, null, 3000) }))
  const ctx = { today, now, by: who.name || '', existing,
    staff: need.staff ? await runQuery(env, token, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'name', 'dept', 'deleted']).catch(() => []) : [],
    bookings: need.bookings ? await runQuery(env, token, 'bookings', null, null, 5000, ['vin', 'custName', 'customerName', 'phone', 'whitePlate', 'redPlate', 'deleted', 'status', 'brand', 'model', 'variant', 'car', 'color', 'colorOut', 'salesName', 'bookingDate', 'createdAt', 'deliveryDate', 'cost', 'price', 'customerId', 'bookingNo', 'colorIn', 'down', 'financeAmount', 'installments', 'interestRate', 'monthly', 'sale', 'finStatus', 'approveDate', 'financeCo', 'finRecheck', 'paymentVerifyStatus', 'paymentVerifyRequestedAt', 'paymentVerifiedAt', 'paymentSlip', 'slipsWait', 'paidSlips', 'payReject', 'bookingDeposit']).catch(() => []) : [],
    customers: need.customers ? await runQuery(env, token, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'bookingId', 'marketingConsent', 'marketingConsentAt', 'marketingConsentBy', 'occupation', 'monthlyIncome', 'monthlyDebt', 'assignedTo', 'interestedModel', 'deleted']).catch(() => []) : [],
    catalog: need.catalog && deps.catalog ? await deps.catalog(env, token).catch(() => []) : [],
    vehicles: need.vehicles ? await runQuery(env, token, 'vehicles', null, null, 3000, ['vin', 'brand', 'model', 'variant', 'color', 'status', 'location', 'deleted']).catch(() => []) : [] }
  const plan = linkPlan(res, ctx), companyId = d.companyId || null
  let bad = 0
  savedTo.links = []
  for (const x of plan.items) {
    const id = await wCreate(env, token, x.col, { ...x.data, companyId, aiDocId: d.id, createdByName: who.name || '' }, now)
    if (!id) { bad++; failed.add(DOC_LINKS[res.category].label); continue }
    savedTo.links.push({ col: x.col, id }); x.id = id
    for (const k of x.kids) { const kid = await wCreate(env, token, k.col, { ...k.data, [k.fk]: id, companyId }, now); if (kid) savedTo.links.push({ col: k.col, id: kid }) }
  }
  for (const u of plan.updates) { if (await fsPatch(env, token, u.col, u.id, u.patch, now)) savedTo.links.push({ col: u.col, id: u.id, before: u.before }); else failed.add(DOC_LINKS[res.category].label) }
  lines.push(...linkDoneLines(res, plan, { failed: bad }), ...linkMore(res, ctx))
  { const no = unknownStaff(res, ctx.staff); if (no.length && ctx.staff.length) lines.push(`👤 ยังไม่รู้ว่า ${no.slice(0, 5).map(n => `"${n}"`).join(', ')} คือใครในทีม — โยนเอกสารนี้ในแอปแล้วแตะเลือกคนได้เลย (ใส่เป็นชื่อเล่นที่หน้าพนักงาน ครั้งหน้าจับคู่ให้เอง)`) } // (v1.0.2937)
  if (!savedTo.links.length) return
  const ids = []
  for (const t of plan.tasks) { const id = await wCreate(env, token, 'tasks', { ...t, department: '', originDept: '', createdAt: now, companyId }, now); if (id) ids.push(id) }
  if (ids.length) { savedTo.taskIds = [...(savedTo.taskIds || []), ...ids]; lines.push(`📌 ลงปฏิทินงานให้แล้ว ${ids.length} งาน`, ...plan.tasks.slice(0, 6).map(t => `• ${dmy(t.dueDate)} ${t.title.replace('📌 ', '')}${t.assignedTo ? ` (${t.assignedTo})` : ''}`)) }
  const told = []
  if (deps.tellSeller) for (const n of linkSellerNotices(res, plan, ctx)) if (n.names[0] !== who.name && await deps.tellSeller(n.names[0], `${n.title}\n${n.body}`).catch(() => false)) told.push(n.names[0])
  if (told.length) lines.push(`🔔 บอกเซลส์แล้ว: ${[...new Set(told)].join(', ')}`)
  const nx = linkNext(res)
  if (nx) lines.push(`${nx.label}: ${env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev'}${nx.corp ? linkPage(res) : `/ai/doc-reader?open=${encodeURIComponent(d.id)}`}`)
  // (v1.0.2943) คำขอที่ต้องอนุมัติ: เจ้าของตอบใน LINE ได้เลย
  const reply = n => n.apprRef ? (c => `\n↳ ตอบ: อนุมัติ ${c} / ไม่อนุมัติ ${c}`)(apprCode(n.apprRef.split('/')[1])) : '', notes = linkNotices(res, plan, ctx)
  if (who.isOwner) lines.push(...notes.filter(n => n.apprRef).map(n => `${n.title}${reply(n)}`))
  else if (deps.tellOwner) for (const n of notes) await deps.tellOwner(`${n.title}\n${n.body}${reply(n)}`).catch(() => false)
}
// (v1.0.2781) ผลไฟแนนซ์ → ช่องไฟแนนซ์ในใบจองของลูกค้าคนนั้น (LINE) · ไม่ throw
export async function lineFinBooking(env, token, status, app, { c = {}, apps = [], runQuery, today, now }) {
  try {
    const plan = finBookingPlan(status, app, { c, apps, today, now, bookings: await runQuery(env, token, 'bookings', null, null, 5000, FIN_BOOKING_FIELDS) })
    if (!plan || !await fsPatch(env, token, 'bookings', plan.booking.id, plan.patch, now)) return null
    return { line: finBookingLine(plan), undo: { id: plan.booking.id, patch: plan.patch, before: plan.before } }
  } catch { return null }
}
// (v1.0.2906) 🏦 ผลไฟแนนซ์หลายราย → จับคู่กับลูกค้า/ใบยื่น/ใบจอง
async function loadFinList(env, token, rows, { runQuery, today }) {
  const [customers, apps, bookings] = await Promise.all([
    runQuery(env, token, 'customers', null, null, 5000, CUST_FIELDS),
    runQuery(env, token, 'finance_applications', null, null, 1500, ['custName', 'phone', 'customerId', 'bank', 'status', 'submittedDate', 'note', 'loanAmount', 'monthlyPayment', 'tenure', 'rate', 'downPayment', 'bookingId', 'vehicle', 'salesperson', 'deleted']),
    runQuery(env, token, 'bookings', null, null, 5000, [...new Set([...FIN_BOOKING_FIELDS, 'down', 'installments', 'interestRate', 'monthly', 'salesName', 'finStatus'])]),
  ])
  return { fl: finListPlan(rows, { customers, apps, bookings, today }), apps }
}
async function fsGet(env, token, col, id, decode) {
  const res = await fetch(`${fsBase(env)}/${col}/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
  if (!res?.ok) return null
  const d = await res.json().catch(() => null)
  if (!d?.fields) return null
  return { id, ...Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, decode(v)])) }
}

// ความรู้ใหม่ → ให้ LAMI ค้นเจอ (rag_chunks แบบเดียวกับ src/utils/rag.js — แอปทำเองตอนสร้างในแอป แต่จาก LINE ต้องทำที่นี่)
export async function indexKb(env, token, id, title, content, now, validTo = '') {
  const text = [title, content].filter(Boolean).join('\n')
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ content: { parts: [{ text: text.slice(0, 8000) }] }, taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: 768 }),
    })
    if (!res.ok) return false
    const values = (await res.json()).embedding?.values
    if (!Array.isArray(values) || !values.length) return false
    const fields = { sourceCollection: { stringValue: 'kb_articles' }, sourceId: { stringValue: id }, text: { stringValue: text.slice(0, 2000) }, embedding: { arrayValue: { values: values.map(v => ({ doubleValue: Number(v) })) } }, updatedAt: { timestampValue: now }, ...(validTo ? { validTo: { stringValue: validTo } } : {}) }
    const r2 = await fetch(`${fsBase(env)}/rag_chunks/kb_articles_${encodeURIComponent(id)}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
    return r2.ok
  } catch { return false }
}

const PROG_FIELDS = ['type', 'title', 'brand', 'models', 'financeCo', 'rates', 'amount', 'gift', 'dateFrom', 'dateTo', 'status', 'deleted', 'role', 'legacy', 'subsidy', 'financeCommission']
const PROMO_CUST_FIELDS = ['firstName', 'lastName', 'nickname', 'interestedModel', 'stage', 'isLost', 'lostReason', 'lostAt', 'lastContactAt', 'bookingId', 'assignedTo', 'deleted']
const CUST_FIELDS = ['firstName', 'lastName', 'nickname', 'phone', 'assignedTo', 'occupation', 'monthlyIncome', 'monthlyDebt', 'birthDate', 'idExpiry', 'companyId', 'isLost', 'lostReason', 'deleted']
const DOC_RESULT = d => ({ ...(d.pending?.byPhone ? { byPhone: d.pending.byPhone } : {}), category: d.category || 'other', title: d.title || '', summary: d.summary || '', keyPoints: d.keyPoints || [], brand: d.brand || '', models: d.models || '', validFrom: d.validFrom || '', validTo: d.validTo || '', programs: d.pending?.programs || [], customer: d.pending?.customer || null, leads: d.pending?.leads || [], rival: d.pending?.rival || null, quote: d.pending?.quote || null, car: d.pending?.car || null, prices: d.pending?.prices || [], ...(d.pending?.accs?.length ? { accs: d.pending.accs } : {}), finance: d.pending?.finance || null, slip: d.pending?.slip || null, insurance: d.pending?.insurance || null, chat: d.pending?.chat || null, receipt: d.pending?.receipt || null, booking: d.pending?.booking || null, td: d.pending?.td || null, ...(['finance_list', 'finance_payout'].includes(d.category) ? { cars: d.pending?.cars || [] } : {}), ...(d.pending?.survey ? { survey: d.pending.survey } : {}), ...(d.pending?.dates?.length ? { dates: d.pending.dates } : {}), ...(DOC_LINKS[d.category] ? { links: d.pending?.links || [] } : {}), memory: d.memory || d.pending?.memory || '' })

// ── รูป/ไฟล์เข้ามา ── คืน { text, quick } (null = ไม่ใช่งานนี้)
// deps: { runQuery, decode, today, now, who: { userId, name, isOwner } }
// (v1.0.2634) ส่งรูปหลายรูปพร้อมกันใน LINE (เลือกหลายรูปทีเดียว) → LINE ติด imageSet { id, index, total }
// = เอกสารหลายหน้าฉบับเดียว → รอให้ครบชุดแล้ว AI อ่านรวมครั้งเดียว ตอบครั้งเดียว
export function imageSetOf(message) {
  const s = message?.type === 'image' ? message.imageSet : null
  const total = Number(s?.total) || 0, index = Number(s?.index) || 0
  return s?.id && total >= 2 && total <= MERGE_MAX_IMAGES && index >= 1 && index <= total ? { id: String(s.id), index, total } : null
}
export function imageSetIds(doc, total) {
  const ids = []
  for (let i = 1; i <= total; i++) if (doc?.[`m${i}`]) ids.push(String(doc[`m${i}`]))
  return ids
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function lineDocSet(env, token, ev, set, deps) {
  const { who, now, decode } = deps
  const key = `${who.userId}_${set.id}`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 200)
  await fsPatch(env, token, 'line_doc_sets', key, { [`m${set.index}`]: String(ev.message.id), total: set.total, userId: who.userId }, now)
  let ids = imageSetIds(await fsGet(env, token, 'line_doc_sets', key, decode).catch(() => null), set.total)
  if (ids.length < set.total) {
    if (set.index !== set.total) return { text: '', quick: [] } // ยังไม่ครบชุด — รูปสุดท้ายเป็นคนอ่าน
    await sleep(2500)
    ids = imageSetIds(await fsGet(env, token, 'line_doc_sets', key, decode).catch(() => null), set.total)
    if (!ids.length) ids = [String(ev.message.id)]
  }
  // กันอ่านซ้ำ: คนแรกที่สร้างล็อกได้เท่านั้นที่อ่าน
  if (!await fsCreateOnce(env, token, 'line_doc_sets', `${key}_go`, { userId: who.userId }, now)) return { text: '', quick: [] }
  loadingDots(env, who.userId)
  const pages = [], hashes = []
  let size = 0
  for (const id of ids) {
    const dl = await fetch(`https://api-data.line.me/v2/bot/message/${encodeURIComponent(id)}/content`, { headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}` } }).catch(() => null)
    if (!dl?.ok) continue
    const bytes = new Uint8Array(await dl.arrayBuffer())
    size += bytes.length
    hashes.push(await docHash(bytes))
    pages.push({ mimeType: dl.headers?.get?.('content-type') || 'image/jpeg', data: bytesToBase64(bytes) })
  }
  if (!pages.length) return { text: '⚠️ ดาวน์โหลดรูปจาก LINE ไม่สำเร็จ (รูปอาจหมดอายุ) — ส่งใหม่อีกครั้งครับ', quick: [] }
  if (size > MAX_INLINE_BYTES) return { text: `📄 ${pages.length} รูปรวมกันใหญ่เกิน ${Math.round(MAX_INLINE_BYTES / 1048576)}MB — ส่งทีละ 2–3 รูป หรือโยนในแอปหน้า 📥 โยนเอกสารให้ AI (ย่อรูปให้เอง) ครับ`, quick: [] }
  const name = pages.length > 1 ? `รูปจาก LINE ${pages.length} หน้า` : 'รูปจาก LINE.jpg'
  return processDoc(env, token, { info: { kind: 'image', name, mime: 'image/jpeg', size }, hash: pages.length > 1 ? await docHash(hashes.join('|')) : hashes[0], input: async () => (pages.length > 1 ? { inlines: pages } : { inline: pages[0] }), pages: pages.length, msgIds: ids.map(String) }, deps)
}

export async function lineDocIncoming(env, token, ev, deps) {
  const info = lineDocInfo(ev.message)
  if (!info) return null
  const problem = lineDocProblem(info)
  if (problem) return { text: problem, quick: [] }
  const { who } = deps
  const set = imageSetOf(ev.message)
  if (set) return lineDocSet(env, token, ev, set, deps)
  loadingDots(env, who.userId)
  const dl = await fetch(`https://api-data.line.me/v2/bot/message/${encodeURIComponent(ev.message.id)}/content`, { headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}` } }).catch(() => null)
  if (!dl?.ok) return { text: '⚠️ ดาวน์โหลดไฟล์จาก LINE ไม่สำเร็จ (ไฟล์อาจหมดอายุ) — ส่งใหม่อีกครั้งครับ', quick: [] }
  const bytes = new Uint8Array(await dl.arrayBuffer())
  if ((info.kind === 'pdf' || info.kind === 'image' || info.kind === 'audio') && bytes.length > MAX_INLINE_BYTES) return { text: lineDocProblem({ ...info, size: bytes.length }), quick: [] }
  return processDoc(env, token, { info, hash: await docHash(bytes), input: () => docInput(info, bytes), msgIds: [String(ev.message.id)] }, deps)
}

// (v1.0.2508) "อ่าน <ข้อความยาว>" — ประกาศแคมเปญ/เรทที่ส่งกันเป็นข้อความ LINE → อ่านแบบเดียวกับไฟล์
export function parsePasteDoc(text) {
  const m = String(text || '').match(/^(?:อ่าน|จำ)\s*(?:เอกสาร|ข้อความ|ประกาศ|โปร|แคมเปญ|เรท)?\s*(?:นี้|นี่|ให้หน่อย|ให้ที|ให้)?\s*[:：]?\s*\n?([\s\S]{60,})$/)
  return m && m[1].trim().length >= 60 ? m[1].trim().slice(0, MAX_TEXT_CHARS) : ''
}
export async function lineDocPaste(env, token, text, deps) {
  loadingDots(env, deps.who.userId)
  const info = { kind: 'paste', name: 'ข้อความจาก LINE', mime: '', size: text.length }
  return processDoc(env, token, { info, hash: await docHash(text), input: async () => ({ text }) }, deps)
}

function loadingDots(env, userId) {
  // จุด "กำลังพิมพ์..." ระหว่าง AI อ่าน (สูงสุด 60 วินาที) — ไม่รอ ล้มเหลวไม่เป็นไร
  if (env.LINE_CHANNEL_ACCESS_TOKEN && userId) fetch('https://api.line.me/v2/bot/chat/loading/start', { method: 'POST', headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId: userId, loadingSeconds: 60 }) }).catch(() => null)
}

// (v1.0.2508) ผูกเอกสารกับลูกค้า: "ส่งเอกสาร วิภา" แล้วส่งรูปบัตร/สลิปตามมาภายใน 15 นาที → เข้าแฟ้มวิภาเลย ไม่ต้องเลือก
export const BIND_MINUTES = 15
export function parseBindCmd(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim()
  if (t.length > 60 || /แล้ว|ไฟแนนซ์|แบงก์|ธนาคาร|สินเชื่อ|อะไร|ไหน|เมื่อไ|กี่|ไหม|มั้ย|ยัง|ครบ|\?/.test(t)) return null
  const m = t.match(/^(?:📎\s*)?(?:ส่ง|จะส่ง)\s*เอกสาร\s*(?:ของ|ให้)?\s*(?:ลูกค้า\s*)?(?:คุณ\s*)?(\S.{1,40})$/) || t.match(/^(?:📎\s*)?เอกสารของ\s*(?:ลูกค้า\s*)?(?:คุณ\s*)?(\S.{1,40})$/)
  if (m) return { q: m[1].trim() }
  if (/^(?:เลิก|ยกเลิก)\s*(?:ผูก|ส่ง)\s*เอกสาร$/.test(t)) return { off: true }
  return null
}
export function bindActive(b, nowIso) {
  return !!(b && b.customerId && b.until && String(b.until) > String(nowIso))
}
export async function lineDocBind(env, token, cmd, deps) {
  const { runQuery, now, who } = deps
  if (cmd.off) { await fsPatch(env, token, 'line_doc_binds', who.userId, { customerId: '', name: '', until: '' }, now); return { text: '✅ เลิกผูกแล้ว — รูป/ไฟล์ที่ส่งต่อจากนี้ AI จะหาลูกค้าจากเอกสารเอง', quick: [] } }
  const custs = (await runQuery(env, token, 'customers', null, null, 5000, CUST_FIELDS).catch(() => [])).filter(c => c && !c.deleted)
  const scope = who.isOwner ? custs : custs.filter(c => normSeller(c.assignedTo) === normSeller(who.name))
  let hits = matchCustomers(scope, cmd.q, 5)
  if (!hits.length && !who.isOwner) hits = matchCustomers(custs, cmd.q, 5).filter(c => String(c.phone || '').replace(/\D/g, '').slice(-9) === String(cmd.q).replace(/\D/g, '').slice(-9) && String(cmd.q).replace(/\D/g, '').length >= 9)
  const exact = hits.filter(c => custName(c).replace(/\s+/g, '') === cmd.q.replace(/^คุณ\s*/, '').replace(/\s+/g, ''))
  if (exact.length === 1) hits = exact
  if (!hits.length) return { text: `❓ ไม่พบลูกค้า "${cmd.q}"${who.isOwner ? '' : 'ในรายชื่อที่คุณดูแล'}\n💡 เพิ่มก่อน: "ลีดใหม่ ${cmd.q} เบอร์" แล้วพิมพ์ "ส่งเอกสาร ${cmd.q}" อีกครั้ง`, quick: [] }
  if (hits.length > 1) return { text: `🤔 เจอ ${hits.length} คน — แตะเลือกคนที่จะส่งเอกสาร:\n${hits.map((c, i) => `${i + 1}. ${custName(c)}${c.phone ? ` · ${String(c.phone).replace(/\D/g, '')}` : ''}`).join('\n')}`, quick: hits.slice(0, 5).map(c => ({ label: `📎 ${custName(c)}`.slice(0, 20), text: `ส่งเอกสาร ${String(c.phone || '').replace(/\D/g, '') || custName(c)}` })) }
  const c = hits[0]
  const until = new Date(Date.parse(now) + BIND_MINUTES * 60000).toISOString()
  const ok = await fsPatch(env, token, 'line_doc_binds', who.userId, { customerId: c.id, name: custName(c), until }, now)
  if (!ok) return { text: '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ', quick: [] }
  // (v1.0.2539) เอกสารที่ลูกค้าคนนี้เคยส่งแล้ว — ไม่ต้องขอซ้ำ
  const had = customerDocsHad(await runQuery(env, token, 'ai_documents', 'createdAt', 'DESCENDING', 400, ['category', 'title', 'status', 'savedTo', 'createdAt', 'deleted']).catch(() => []), c.id, 6)
  return { text: `📎 พร้อมรับเอกสารของ ${custName(c)}\nส่งรูปบัตร ทะเบียนบ้าน สลิป Statement (รูป/PDF) มาได้เลย ภายใน ${BIND_MINUTES} นาที — AI อ่านแล้วเข้าแฟ้มคนนี้ + ติ๊กเอกสารไฟแนนซ์ให้${had.length ? `\n📂 เคยได้แล้ว: ${had.map(x => `${x.icon} ${x.what} (${x.date})`).join(' · ')}` : ''}\n(เลิกผูก: พิมพ์ "เลิกผูกเอกสาร")`, quick: [{ label: '❌ เลิกผูกเอกสาร', text: 'เลิกผูกเอกสาร' }] }
}

// (v1.0.2508) "เอกสารล่าสุด" — 8 ไฟล์ล่าสุดที่ AI อ่าน (เซลส์ = ของตัวเอง) + ที่ยังไม่บันทึกแตะบันทึกได้
// (v1.0.2522) "ใครเอาใบเสนอร้านอื่นมาบ้าง" / "ใบเสนอคู่แข่ง" → ลูกค้าที่กำลังเทียบราคา (30 วัน) ยังไม่มีใบเสนอของเรา
export async function lineRivalList(env, token, deps) {
  const { runQuery, today, who } = deps
  const [docs, quotes, custs] = await Promise.all([
    runQuery(env, token, 'ai_documents', 'createdAt', 'DESCENDING', 300, ['category', 'rival', 'status', 'savedTo', 'customerName', 'byName', 'createdAt', 'deleted']).catch(() => []),
    runQuery(env, token, 'quotations', 'createdDate', 'DESCENDING', 1500, ['customerId', 'customerName', 'phone', 'createdDate', 'status', 'deleted']).catch(() => []),
    runQuery(env, token, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'status', 'isLost', 'bookingDate', 'deliveryDate', 'deleted']).catch(() => []),
  ])
  const alive = r => (r || []).filter(x => x && !x.deleted)
  const nm = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const mine = x => who.isOwner || nm(x.c?.assignedTo || x.by) === nm(who.name)
  const all = rivalNeedQuote(alive(docs), [], alive(custs), today, { days: 30, limit: 500 }).filter(mine)
  const need = rivalNeedQuote(alive(docs), alive(quotes), alive(custs), today, { days: 30, limit: 500 }).filter(mine)
  return { text: rivalListText(all, need, { isOwner: who.isOwner }), quick: [] }
}

// (v1.0.2688) "โปรคู่แข่ง" / "คู่แข่งมีโปรอะไร" → โปรยี่ห้ออื่นที่ยังไม่หมด (จากโปสเตอร์ที่ส่งให้ AI อ่าน)
export async function lineRivalPromos(env, token, deps, brand = '') {
  const docs = await deps.runQuery(env, token, 'ai_documents', 'createdAt', 'DESCENDING', 300, ['category', 'title', 'brand', 'models', 'validTo', 'summary', 'status', 'createdAt', 'deleted']).catch(() => [])
  return { text: rivalPromoText(rivalPromoList(docs, deps.today, { max: 60 }), brand), quick: [] }
}

// (v1.0.2913) พูดถึงเอกสารที่เพิ่งส่งโดยไม่ต้องรู้รหัส: "เอกสารเมื่อกี้เป็นของมานะ" · "ใส่ให้มานะ" · "ผิดคน" · "เอกสารเมื่อกี้ของใคร" · "สรุปเอกสารเมื่อกี้"
const LAST_DOC = '(?:เอกสาร|ไฟล์|รูป|ภาพ|สลิป|บัตร|ใบ)(?:ที่(?:เพิ่ง)?ส่ง(?:ไป|มา)?|ใบ|อัน)?(?:เมื่อกี้(?:นี้)?|เมื่อกี๊|ล่าสุด|เมื่อสักครู่|ตะกี้|นี้|นั้น)'
const LAST_Q = /ใคร|อะไร|ไหน|ไหม|มั้ย|เท่าไ|กี่|ยังไง|หรือยัง|\?/
export function parseLastDocCmd(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim().replace(/\s*(?:ครับ|ค่ะ|คะ|จ้า|หน่อย| นะ| ด้วย)+$/g, '').replace(/^(?:ช่วย|ขอ(?!ง))\s*/, '')
  if (t.length < 3 || t.length > 70) return null
  const z = t.replace(/\s+/g, '')
  if (new RegExp(`^${LAST_DOC}(?:เป็น|คือ|นี่)?ของ(?:ลูกค้า)?(?:ใคร|คนไหน)$`).test(z)) return { act: 'who' }
  if (new RegExp(`^(?:สรุป|อ่าน|ดู)${LAST_DOC}(?:ให้)?$|^${LAST_DOC}(?:ว่ายังไง|ว่าไง|มีอะไร(?:บ้าง)?|เขียนว่าอะไร|คืออะไร|เรื่องอะไร|บันทึก(?:แล้ว)?(?:หรือ)?(?:ยัง|ไหม))$`).test(z)) return { act: 'who' }
  if (new RegExp(`^(?:${LAST_DOC})?(?:ใส่|เข้าแฟ้ม|ลง|เก็บ)?ผิด(?:คน|แฟ้ม|ลูกค้า)(?:แล้ว)?$`).test(z)) return { act: 'wrong', sure: /เอกสาร|ไฟล์|รูป|ภาพ|สลิป|บัตร|แฟ้ม/.test(z) }
  if (LAST_Q.test(t)) return null
  // (v1.0.2950) "บันทึกเอกสารเมื่อกี้เลย" · "ใบเมื่อกี้คือใบจอง" / "อ่านใหม่เป็นใบจอง" — ไม่ต้องรู้รหัส
  if (new RegExp(`^(?:บันทึก|เก็บ)${LAST_DOC}(?:ได้)?(?:เลย|ให้)?$|^${LAST_DOC}(?:บันทึก|เก็บ)(?:ได้)?เลย$`).test(z)) return { act: 'save', sure: true }
  {
    const r = z.match(new RegExp(`^(?:${LAST_DOC})?อ่านใหม่(?:เป็น|คือ)([^\\d]{2,30})$`)) || z.match(new RegExp(`^${LAST_DOC}(?:เป็น|คือ|นี่คือ)([^\\d]{2,30})$`))
    if (r && !/ของ/.test(r[1]) && catFromWords(r[1])) return { act: 'recat', cat: catFromWords(r[1]), said: r[1], sure: true }
  }
  if (/^(?:เอกสาร|ไฟล์)(?:ที่ส่งมา)?ล่าสุดของ/.test(z)) return null // (v1.0.2967) "เอกสารล่าสุดของมาลี" = ถามดู ไม่ใช่สั่งย้าย
  const sp = LAST_DOC.replace(/\)\(/g, ')\\s*(')
  const N = '(?:ลูกค้า\\s*)?(?:คุณ\\s*)?(\\S.{1,34})$'
  let m = t.match(new RegExp(`^${sp}\\s*(?:เป็น|คือ|นี่|ให้)?\\s*(?:ใส่(?:แฟ้ม|ให้)?|เก็บ(?:เข้า|ใน|ให้)?|ลง|เข้า|เปลี่ยนเป็น|ย้าย(?:ไป|ให้)?)?\\s*(?:แฟ้ม)?\\s*ของ\\s*${N}`))
    || t.match(new RegExp(`^${sp}\\s*(?:ใส่|เก็บ|ลง|ย้าย|เข้า)\\s*(?:เข้า|ใน|ไป)?\\s*(?:แฟ้ม|ให้)\\s*(?:ของ)?\\s*${N}`))
    || t.match(new RegExp(`^(?:ใส่|เก็บ|ย้าย|เปลี่ยน|บันทึก)\\s*${sp}\\s*(?:(?:เข้า|ใน|ไป|ลง|เป็น)?\\s*(?:แฟ้ม|ให้|ของ)|ไป)\\s*(?:ของ)?\\s*${N}`))
  if (m) return { act: 'to', q: m[1].trim(), sure: true }
  m = t.match(new RegExp(`^(?:ไม่ใช่\\s*)?(?:ใส่|เก็บ|เปลี่ยน|ย้าย)?\\s*(?:เข้า|เป็น|ไป|ลง)?\\s*(?:แฟ้ม|ของ|(?<=(?:ใส่|เก็บ|ย้าย)\\s*(?:ไป)?\\s*)ให้|(?<=เปลี่ยน\\s*เป็น))\\s*(?:ของ)?\\s*${N}`)) // ไม่ได้พูดคำว่าเอกสาร = ใช้เฉพาะเพิ่งส่งไฟล์มา
  if (m) return { act: 'to', q: m[1].trim(), sure: false }
  return null
}
const LAST_FIELDS = ['title', 'fileName', 'summary', 'keyPoints', 'category', 'status', 'savedTo', 'code', 'pending', 'lineUserId', 'customerName', 'byName', 'createdAt', 'deleted']
/** null = ไม่เกี่ยวกับเอกสาร ให้คำสั่งอื่นทำต่อ */
export async function lineLastDoc(env, token, cmd, deps) {
  const { runQuery, now, who, decode } = deps
  const d = (await runQuery(env, token, 'ai_documents', 'createdAt', 'DESCENDING', 60, LAST_FIELDS).catch(() => []))
    .filter(x => x && !x.deleted && x.lineUserId === who.userId && x.code).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0]
  const fresh = d && Date.parse(now) - Date.parse(d.createdAt) < 30 * 60000
  if (!cmd.sure && cmd.act !== 'who' && !fresh) return null
  if (!d) return { text: '📥 ยังไม่มีเอกสารที่คุณส่งให้ AI อ่าน — ส่งรูปหรือไฟล์มาในแชตนี้ได้เลย', quick: [] }
  const cat = DOC_CATEGORIES[d.category] || DOC_CATEGORIES.other, to = d.savedTo || {}, saved = d.status === 'saved'
  const head = `${cat.icon} ${d.title || d.fileName || cat.label}${d.createdAt ? ` (${dmy(d.createdAt)})` : ''}`
  const custsOf = () => runQuery(env, token, 'customers', null, null, 5000, CUST_FIELDS).catch(() => [])
  if (cmd.act === 'who') {
    const whose = to.customerName ? `📂 อยู่ในแฟ้ม ${to.customerName}` : d.pending?.boundId ? `👤 เตรียมเข้าแฟ้ม ${d.customerName || "ลูกค้าที่เลือกไว้"}` : d.customerName ? `👤 ชื่อในเอกสาร: ${d.customerName}` : PERSON_CATEGORIES.includes(d.category) ? '👤 ในเอกสารไม่มีชื่อลูกค้า' : ''
    return { text: [head, d.summary || '', whose, saved ? '✅ บันทึกแล้ว' : d.pending ? '⏳ ยังไม่บันทึก' : '', !saved && d.pending && PERSON_CATEGORIES.includes(d.category) ? '💡 ถ้าเป็นของคนอื่น พิมพ์ "ของ <ชื่อลูกค้า>"' : ''].filter(Boolean).join('\n'), quick: !saved && d.pending ? [{ label: '✅ บันทึก', text: `บันทึกเอกสาร ${d.code}` }] : [] }
  }
  if (cmd.act === 'save') {
    if (saved) return { text: `✅ ${head}\nบันทึกไปแล้วครับ${to.customerName ? ` · 📂 แฟ้ม ${to.customerName}` : ''}`, quick: [] }
    return d.pending ? lineDocCommand(env, token, { act: 'save', code: d.code, pick: 0 }, deps) : { text: `⌛ ${head} หมดอายุแล้ว ส่งรูป/ไฟล์ใหม่อีกครั้งครับ`, quick: [] }
  }
  if (cmd.act === 'recat') return lineDocCommand(env, token, { act: 'recat', code: d.code, cat: cmd.cat, said: cmd.said }, deps)
  if (cmd.act === 'wrong') return { text: `${head}${to.customerName ? `\n📂 ตอนนี้อยู่ในแฟ้ม ${to.customerName}` : ''}\n✍️ เป็นของใครครับ พิมพ์ "เอกสารเมื่อกี้เป็นของ <ชื่อหรือเบอร์>" ${saved ? 'ระบบจะย้ายให้' : 'ระบบจะเก็บเข้าแฟ้มให้เลย'}`, quick: [] }
  if (!saved) {
    if (!d.pending) return cmd.sure ? { text: `⌛ ${head} หมดอายุแล้ว ส่งรูป/ไฟล์ใหม่อีกครั้งครับ`, quick: [] } : null
    if (!PERSON_CATEGORIES.includes(d.category)) return cmd.sure ? { text: `${head}\nℹ️ เป็นเอกสารของร้าน ไม่ใช่ของลูกค้ารายคน ถ้า AI จัดประเภทผิด พิมพ์ "อ่านใหม่ ${d.code} เป็น <ประเภท>"`, quick: [{ label: '✅ บันทึก', text: `บันทึกเอกสาร ${d.code}` }] } : null
    if (!cmd.sure && !pickByQuery(await custsOf(), cmd.q, who.isOwner ? '' : who.name).list.length) return null
    return lineDocCommand(env, token, { act: 'save', code: d.code, pick: 0, custQ: cmd.q }, deps)
  }
  // บันทึกไปแล้ว → ย้ายได้เฉพาะเอกสารที่ลงแค่บันทึกในแฟ้ม (ไม่มีเงิน/ใบจอง/ไฟแนนซ์ตามไปด้วย)
  if (canLinkDoc(d) && (cmd.sure || pickByQuery(await custsOf(), cmd.q, who.isOwner ? '' : who.name).list.length)) return d.pending ? lineDocCommand(env, token, { act: 'save', code: d.code, pick: 0, custQ: cmd.q }, deps) : lineLinkDoc(env, token, d, cmd.q, deps) // (v1.0.2917)
  if (!to.customerId) return { text: `${head}\nℹ️ บันทึกไปแล้ว และไม่ได้อยู่ในแฟ้มลูกค้าคนไหน`, quick: [] }
  const r = pickByQuery(await custsOf(), cmd.q, who.isOwner ? '' : who.name)
  if (!cmd.sure && !r.list.length) return null
  if (!r.one) return { text: r.list.length ? `🤔 "${cmd.q}" ตรงหลายคน พิมพ์เป็นเบอร์โทรแทนชื่อได้ครับ เช่น "เอกสารเมื่อกี้เป็นของ 08x-xxx-xxxx"\n${r.list.map((x, i) => `${i + 1}. ${custName(x)}${x.phone ? ` · ${String(x.phone).replace(/\D/g, '').slice(-4).padStart(10, 'x')}` : ''}`).join('\n')}` : `❓ ไม่พบลูกค้า "${cmd.q}"${who.isOwner ? '' : ' ในรายชื่อที่คุณดูแล'}`, quick: [] }
  if (r.one.id === to.customerId) return { text: `✅ ${head}\n📂 อยู่ในแฟ้ม ${custName(r.one)} แล้วครับ`, quick: [] }
  const extra = Object.entries(to).filter(([k, v]) => !['customerId', 'customerName', 'noteId', 'filled', 'finTick', 'other'].includes(k) && v && (typeof v !== 'object' || Object.keys(v).length)).length
  if (extra || !to.noteId) return { text: `${head}\n⚠️ เอกสารนี้ลงข้อมูลของ ${to.customerName || 'ลูกค้าเดิม'} ไปหลายที่แล้ว (เช่น ใบจองหรือไฟแนนซ์) ต้องยกเลิกก่อนย้าย\n👉 ในแอป: โยนเอกสารให้ AI → ประวัติ → ↩️ ยกเลิก แล้วส่งไฟล์มาใหม่ พร้อมพิมพ์ "ส่งเอกสาร ${custName(r.one)}" ก่อน`, quick: [] }
  const ok = await fsPatch(env, token, 'customer_notes', to.noteId, { customerId: r.one.id, customer: custName(r.one) }, now)
  if (!ok) return { text: '⚠️ ย้ายไม่สำเร็จ ลองใหม่อีกครั้งครับ', quick: [] }
  // ช่องที่เอกสารใบนี้เติมให้คนเดิม (วันเกิด อาชีพ รายได้) → เอาออกจากคนผิด แล้วเติมให้คนที่ถูกเฉพาะช่องว่าง
  const lines = []
  if (to.filled?.length) {
    const from = await fsGet(env, token, 'customers', to.customerId, decode).catch(() => null), dest = await fsGet(env, token, 'customers', r.one.id, decode).catch(() => null)
    const out = {}, put = {}
    for (const k of to.filled) if (from?.[k]) { out[k] = typeof from[k] === 'number' ? 0 : ''; if (dest && !dest[k]) put[k] = from[k] }
    if (Object.keys(out).length && await fsPatch(env, token, 'customers', to.customerId, out, now)) lines.push(`↩️ เอาข้อมูลที่เติมจากเอกสารนี้ออกจาก ${to.customerName || 'คนเดิม'} แล้ว`)
    if (Object.keys(put).length) await fsPatch(env, token, 'customers', r.one.id, put, now)
  }
  if (to.finTick) {
    const got = deps.finDocsGot ? await deps.finDocsGot(env, token, r.one, { said: to.finTick }).catch(() => '') : ''
    if (/^✅/.test(got)) lines.push(`🏦 ติ๊กเอกสารไฟแนนซ์ให้ ${custName(r.one)} แล้ว`)
    lines.push(`⚠️ รายการเอกสารไฟแนนซ์ของ ${to.customerName || 'คนเดิม'} ถูกติ๊กไว้แล้ว เปิดดูและเอาออกถ้าไม่ใช่`)
  }
  await fsPatch(env, token, 'ai_documents', d.id, { savedTo: { ...to, customerId: r.one.id, customerName: custName(r.one) }, customerName: custName(r.one) }, now)
  return { text: `✅ ย้าย ${head}\n📂 จากแฟ้ม ${to.customerName || '-'} ไปแฟ้ม ${custName(r.one)} แล้ว${lines.length ? `\n${lines.join('\n')}` : ''}`, quick: [] }
}

// (v1.0.2917) เอกสารบันทึกไปแล้วแต่ยังไม่มีเจ้าของ → ใส่แฟ้มลูกค้าทีหลัง
async function lineLinkDoc(env, token, d, q, deps) {
  const { runQuery, now, who } = deps
  const r = pickByQuery(await runQuery(env, token, 'customers', null, null, 5000, CUST_FIELDS).catch(() => []), q, who.isOwner ? '' : who.name)
  if (!r.one) return { text: r.list.length ? `🤔 "${q}" ตรงหลายคน พิมพ์เบอร์โทรแทนชื่อ: บันทึกเอกสาร ${d.code} ของ 0812345678` : `🔍 ไม่พบลูกค้า "${q}"`, quick: [] }
  const name = custName(r.one)
  const noteId = await fsCreate(env, token, 'customer_notes', { customerId: r.one.id, customer: name, type: 'internal', text: linkNoteText(d), staff: who.name || '', time: now, pinned: false, via: 'line-doc', companyId: r.one.companyId || d.companyId || null }, now)
  if (!noteId || !(await fsPatch(env, token, 'ai_documents', d.id, { savedTo: { ...(d.savedTo || {}), customerId: r.one.id, customerName: name, noteId }, customerName: name }, now))) return { text: '⚠️ ผูกไม่สำเร็จ ลองใหม่อีกครั้งครับ', quick: [] }
  return { text: `🔗 ใส่ "${d.title || 'เอกสาร'}" ในแฟ้ม ${name} แล้ว`, quick: [`หา ${String(r.one.firstName || name).split(/\s+/)[0]}`] }
}

export function isRecentDocsQuestion(text) {
  if (/^(?:วันนี้)?(?:มี)?(?:เอกสาร|ไฟล์)(?:อะไร)?(?:เข้ามา|ส่งมา|เข้า)(?:วันนี้)?(?:บ้าง|อะไรบ้าง)?$|^(?:เอกสาร|ไฟล์)(?:ที่)?(?:ยัง)?(?:ไม่รู้|ไม่ทราบ)(?:ว่า)?(?:เป็น)?ของใคร$|^(?:เอกสาร|ไฟล์)(?:ที่)?รอตรวจ$/.test(String(text || '').replace(/\s+/g, ''))) return true
  return /^(?:📥\s*)?(?:เอกสาร|ไฟล์)(?:ที่\s*AI\s*อ่าน)?\s*(?:ล่าสุด|ที่ส่งมา|ที่อ่านแล้ว|ที่อ่าน)(?:ของฉัน)?(?:\s*(?:มีอะไรบ้าง|บ้าง))?$/i.test(String(text || '').trim())
}
export function recentDocsText(docs = [], { isOwner = false, userId = '', name = '' } = {}) {
  const mine = (docs || []).filter(d => d && !d.deleted && (isOwner || d.lineUserId === userId || (name && d.byName === name)))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))).slice(0, 8)
  if (!mine.length) return { text: '📥 ยังไม่มีเอกสารที่ AI อ่าน — ส่งรูป/ไฟล์ (บูโรติน ตารางดอกเบี้ย เอกสารลูกค้า) มาในแชตนี้ได้เลย', quick: [] }
  const quick = []
  const lines = [`📥 เอกสารที่ AI อ่านล่าสุด ${mine.length} รายการ`]
  for (const d of mine) {
    const cat = DOC_CATEGORIES[d.category] || DOC_CATEGORIES.other
    const to = d.savedTo || {}
    const st = d.status === 'saved' ? `✅ ${[to.programIds?.length ? `แคมเปญ ${to.programIds.length}` : '', to.kbId ? 'LAMI จำ' : '', to.customerName ? `แฟ้ม ${to.customerName}` : ''].filter(Boolean).join(' · ') || 'บันทึกแล้ว'}` : d.code && d.pending ? '⏳ ยังไม่บันทึก' : '📄 อ่านแล้ว'
    lines.push(`${cat.icon} ${dmy(d.createdAt) || ''} ${d.title || d.fileName || '-'}${isOwner && d.byName ? ` (${d.byName})` : ''}\n   ${st}`)
    if (d.status !== 'saved' && d.code && d.pending) quick.push({ label: `✅ ${d.title || d.code}`.slice(0, 20), text: `บันทึกเอกสาร ${d.code}` })
  }
  return { text: lines.join('\n'), quick: quick.slice(0, 6) }
}
export async function lineRecentDocs(env, token, deps) {
  const docs = await deps.runQuery(env, token, 'ai_documents', 'createdAt', 'DESCENDING', 60, ['title', 'fileName', 'category', 'status', 'savedTo', 'code', 'pending', 'lineUserId', 'byName', 'createdAt', 'deleted']).catch(() => [])
  return recentDocsText(docs, deps.who)
}

// อ่าน + เก็บผล + ตอบ (ใช้ร่วมกันทั้งไฟล์และข้อความที่วาง)
// (v1.0.2863) 📚 ไฟล์เดียวมีหลายเอกสาร → อ่านไฟล์เดิมต่อทีละฉบับ (พร้อมกันสูงสุด 3) ตอบทุกฉบับในครั้งเดียว + ปุ่มบันทึกทั้งหมด
const LINE_PARTS = 3
async function processDoc(env, token, a, deps) {
  let memo = null
  const input = () => (memo ||= Promise.resolve().then(a.input))
  const first = await processOne(env, token, { ...a, input }, deps)
  const list = first.others || []
  if (!list.length || a.part) return { text: first.text, quick: first.quick }
  const subs = await Promise.all(list.slice(0, LINE_PARTS).map((o, i) => processOne(env, token, { ...a, input, hash: `${a.hash}#${i + 2}-${o.category}`, part: o, catHint: '' }, deps).catch(() => ({ text: `⚠️ ${partLabel(o, DOC_CATEGORIES)}: อ่านไม่สำเร็จ — ถ่ายแยกใบนี้ส่งมาอีกครั้งครับ`, quick: [] }))))
  return joinParts(first, subs, list)
}
export function joinParts(first, subs, list) {
  const all = [first, ...subs], isSave = q => /^บันทึกเอกสาร [a-z2-9]{5}$/.test(q.text)
  const codes = all.flatMap(r => (r.quick || []).filter(isSave).map(q => q.text.split(' ')[1]))
  const quick = all.flatMap((r, i) => (r.quick || []).filter(q => (i === 0 || !/^ถามเอกสาร/.test(q.text))).map(q => (/^บันทึกเอกสาร /.test(q.text) ? { ...q, label: `${i + 1}) ${q.label}`.slice(0, 20) } : q)))
  const more = list.length - subs.length
  const head = othersLine(list, DOC_CATEGORIES, 'อ่านแยกให้ทีละฉบับแล้ว') + (more > 0 ? `\n⚠️ อีก ${more} ฉบับยังไม่ได้อ่าน — ส่งแยกมา หรือโยนไฟล์นี้ในแอปหน้า 📥 โยนเอกสารให้ AI` : '') + (codes.length > 1 ? `\n👉 แตะ "✅ บันทึกทั้งหมด" ครั้งเดียวได้เลย` : '')
  return { text: [`${head}\n\n1) ${first.text}`, ...subs.map((r, i) => `${i + 2}) ${r.text}`)].join(SPLIT), quick: [...(codes.length > 1 ? [{ label: '✅ บันทึกทั้งหมด', text: `บันทึกเอกสาร ${codes.join(' ')}` }] : []), ...quick] }
}
async function processOne(env, token, { info, hash, input, pages = 0, msgIds = [], catHint = '', part = null }, deps) {
  const { runQuery, decode, today, now, who } = deps
  await clearStalePending(env, token, deps).catch(() => 0)
  const bindDoc = await fsGet(env, token, 'line_doc_binds', who.userId, decode).catch(() => null)
  const bound = bindActive(bindDoc, now) ? { id: bindDoc.customerId, name: bindDoc.name } : null
  // ไฟล์เดิมซ้ำ: เคยบันทึกแล้ว → บอก · เคยอ่านทาง LINE แต่ยังไม่บันทึก → ใช้ผลเดิม ไม่เสียค่า AI ซ้ำ
  const prev = (await runQuery(env, token, 'ai_documents', null, null, 5, null, ['hash', hash]).catch(() => [])).filter(d => !d.deleted)
  const saved = prev.find(d => d.status === 'saved')
  if (saved) {
    const to = saved.savedTo || {}
    const where = [to.programIds?.length ? `🎁 แคมเปญ ${to.programIds.length} รายการ` : '', to.kbId ? '🧠 LAMI จำแล้ว' : '', to.customerName ? `🪪 แฟ้ม ${to.customerName}` : ''].filter(Boolean).join(' · ')
    return { text: `♻️ ${info.kind === 'paste' ? 'ข้อความนี้' : 'ไฟล์นี้'}เคยบันทึกแล้ว${saved.createdAt ? ` เมื่อ ${dmy(saved.createdAt)}` : ''}${saved.byName ? ` โดย ${saved.byName}` : ''} — ไม่บันทึกซ้ำ\n📌 ${saved.title || ''}${saved.summary ? `\n${saved.summary}` : ''}${where ? `\nเก็บไว้ที่: ${where}` : ''}`, quick: [], others: saved.others || [] }
  }
  const again = prev.find(d => d.code && d.pending)
  let res, code, docRef = ''
  if (again) {
    res = { ...DOC_RESULT(again), ...(again.others?.length ? { others: again.others } : {}) }; code = again.code; docRef = again.id
    if (bound && (again.pending?.boundId || '') !== bound.id) { res = bindResult(res, bound); await fsPatch(env, token, 'ai_documents', again.id, { category: res.category, customerName: bound.name, pending: { programs: res.programs, customer: res.customer, rival: res.rival || null, quote: res.quote || null, car: res.car || null, finance: res.finance || null, slip: res.slip || null, insurance: res.insurance || null, chat: res.chat || null, booking: res.booking || null, td: res.td || null, ...(res.survey ? { survey: res.survey } : {}), memory: '', boundId: bound.id } }, now) }
  } else {
    let inp
    try { inp = await input() } catch (e) { return { text: `📄 ${e.message || 'อ่านไฟล์ไม่ได้'}`, quick: [] } }
    let raw
    const hint = [catHint ? catHintText(catHint) : '', part ? partHint(part, DOC_CATEGORIES) : '', bound ? `เป็นเอกสารของลูกค้าชื่อ ${bound.name}` : '', pages > 1 ? pagesHint(pages) : part ? '' : hintFromName(info.name), inp?.text ? hintFromText(inp.text) : ""].filter(Boolean).join(' · ')
    // (v1.0.2645) ชื่อโชว์รูมเรา → แยกใบเสนอของเราเอง (ทำนอกแอป) ออกจากใบเสนอร้านอื่น
    const shop = deps.shopName ? await deps.shopName(env, token).catch(() => '') : ''
    // (v1.0.2687) ยี่ห้อที่เรามีแคมเปญ → โปสเตอร์ยี่ห้ออื่น = โปรของคู่แข่ง (ไม่เข้าศูนย์แคมเปญ)
    const brands = ourBrandsFrom(await runQuery(env, token, 'sales_programs', null, null, 500, ['brand', 'deleted']).catch(() => []))
    // (v1.0.2876) รายชื่อยาวเกิน 50 คน → แอปอ่านจากตารางครบทุกแถว (LINE เพิ่มได้ครั้งละ 50)
    const tb = inp?.text && !inp.inlines ? leadTableFromText(inp.text, { min: 51 }) : null
    const ct = !tb && inp?.text && !inp.inlines ? carTableFromText(inp.text, { min: 51 }) : null // (v1.0.2878) ตารางรถ/ใบจองยาว
    const at = !tb && !ct && inp?.text && !inp.inlines ? accTableFromText(inp.text, { fileName: info.name, min: 61 }) : null // (v1.0.2882) ใบราคาของแต่งยาว
    if (at) return { text: `🧩 ${at.title}\nไฟล์นี้ยาวเกิน 60 รายการ — เปิดในแอป หน้า 📥 โยนเอกสารให้ AI แล้วโยนไฟล์เดียวกัน ระบบอ่านครบทุกแถวและเทียบราคาให้\n${env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev'}/ai/doc-reader`, quick: [] }
    const cm = !tb && !ct && inp?.text && !inp.inlines ? commTableFromText(inp.text, { fileName: info.name }) : null // ใบค่าคอมเป็นตาราง → ตัวเลขตรงทุกแถว
    if (ct) return { text: `📋 ${ct.title}\nไฟล์นี้ยาวเกิน 50 แถว — เปิดในแอป หน้า 📥 โยนเอกสารให้ AI แล้วโยนไฟล์เดียวกัน ระบบอ่านครบทุกแถวในครั้งเดียว\n${(env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev')}/ai/doc-reader`, quick: [] }
    if (tb) return { text: `👥 ไฟล์นี้มีรายชื่อ ${tb.leads.length} คน — LINE เพิ่มได้ครั้งละไม่เกิน 50 คน\nเปิดในแอป หน้า 📥 โยนเอกสารให้ AI แล้วโยนไฟล์เดียวกัน ระบบอ่านครบทุกแถวในครั้งเดียว\n${(env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev')}/ai/doc-reader`, quick: [] }
    try { raw = cm ? JSON.stringify(cm) : await askGeminiDoc(env, geminiDocBody(docReaderPrompt({ today, fileName: info.name, hint, shop, brands }), inp)) } catch (e) { return { text: inp?.locked ? LOCKED_TEXT : `⚠️ ${e.message}`, quick: [] } }
    const parsed = parseDocReply(raw, { shop })
    if (parsed.unread) return { text: inp?.locked ? LOCKED_TEXT : `⚠️ ${UNREAD_TEXT}`, quick: [] }
    if (part) { delete parsed.others; if (PERSON_CATEGORIES.includes(parsed.category) && !parsed.customer && part.who) parsed.customer = { name: part.who, phone: '', docTypes: [DOC_CATEGORIES[parsed.category].label] } }
    res = rivalPromoFix(parsed, brands)
    if (inp?.text && (inp.text.length >= MAX_TEXT_CHARS - 200 || inp.text.includes('ตัดส่วนที่เหลือ'))) res.cut = true // (v1.0.2655)
    if (bound) res = bindResult(res, bound)
    else if (!res.customer && res.byPhone) res = namedByPhone(res, await runQuery(env, token, 'customers', null, null, 5000, CUST_FIELDS).catch(() => [])) // (v1.0.2977)
    code = newDocCode()
    // (v1.0.2711) 🪪 เล่มทะเบียนรถที่เราขายเอง → ไม่ใช่รถเทิร์น
    if (res.category === 'trade_in' && res.car && (res.car.vin || res.car.plate)) {
      const o = ownSoldCar(res.car, await runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'model', 'vin', 'redPlate', 'whitePlate', 'rightsOnly', 'deleted']).catch(() => []))
      if (o) res.car = { ...res.car, own: o }
      if (o?.whiteMissing && !who.isOwner && deps.tellOwner) await deps.tellOwner(`🪪 ได้ทะเบียนรถแล้ว ${o.plate} · ใบจอง ${o.bookingNo || '-'} ${o.custName || ''} (ส่งโดย ${who.name}) — ใส่ช่อง "ป้ายขาว" ใน Google Sheet แล้วซิงก์ครับ`).catch(() => false)
    }
    // (v1.0.2708) 💸 สลิปเดิมส่งซ้ำ
    if (slipKey(res.slip)) res.slipDup = slipDupOf(slipKey(res.slip), await runQuery(env, token, 'ai_documents', null, null, 5, ['slipKey', 'customerName', 'byName', 'createdAt', 'deleted'], ['slipKey', slipKey(res.slip)]).catch(() => []))
    const hr = historySafe(res) // (v1.0.2786) ใบค่าคอม → ไม่เก็บตัวเลขในประวัติ
    const docId = await fsCreate(env, token, 'ai_documents', {
      fileName: info.name, kind: info.kind, hash, ...(msgIds.length && hr === res ? { lineMsgIds: msgIds.slice(0, 6) } : {}), category: hr.category, title: hr.title, summary: hr.summary, keyPoints: hr.keyPoints, ...(res.others?.length ? { others: res.others } : {}), ...(part ? { part } : {}),
      brand: hr.brand, models: hr.models, validFrom: hr.validFrom, validTo: hr.validTo, memory: PERSON_CATEGORIES.includes(hr.category) ? '' : hr.memory,
      customerName: hr.customer?.name || '', ...(hr.rival ? { rival: hr.rival } : {}), status: 'read', savedTo: {}, ...(slipKey(hr.slip) ? { slipKey: slipKey(hr.slip) } : {}), byName: who.name, companyId: deps.companyOf ? await deps.companyOf(who.name).catch(() => null) : null, via: 'line', code, lineUserId: who.userId,
      pending: hr !== res ? null : { programs: hr.programs, customer: hr.customer, ...(hr.byPhone && !hr.customer ? { byPhone: hr.byPhone } : {}), rival: hr.rival || null, quote: hr.quote || null, car: hr.car || null, leads: hr.leads || [], cars: hr.cars || [], target: hr.target || null, prices: hr.prices || [], ...(hr.accs?.length ? { accs: hr.accs } : {}), finance: hr.finance || null, slip: hr.slip || null, insurance: hr.insurance || null, chat: hr.chat || null, receipt: hr.receipt || null, booking: hr.booking || null, td: hr.td || null, ...(hr.survey ? { survey: hr.survey } : {}), ...(hr.dates?.length ? { dates: hr.dates } : {}), ...(hr.links ? { links: hr.links } : {}), memory: PERSON_CATEGORIES.includes(hr.category) ? '' : hr.memory, boundId: bound?.id || '' },
    }, now)
    if (!docId) return { text: `${docReadReply(res, { code: '' }).text}\n\n⚠️ เก็บผลการอ่านไม่สำเร็จ — ส่งใหม่อีกครั้งเพื่อบันทึกครับ`, quick: [] }
    docRef = docId
  }
  let match = null, cmp = null, prices = null
  if (res.category === 'price_list' && res.prices?.length && deps.catalog) {
    prices = priceListDiff(res.prices, await deps.catalog(env, token).catch(() => []))
    if (prices.changes.length && docRef) await fsPatch(env, token, 'ai_documents', docRef, { priceChanges: prices.changes }, now).catch(() => {})
  }
  if (res.category === 'rival_quote' && res.rival) {
    const progs = await runQuery(env, token, 'sales_programs', null, null, 2000, PROG_FIELDS).catch(() => [])
    // (v1.0.2723) ของแถมร้านอื่น → มูลค่าจากราคาของแต่งเรา (Master Data)
    const accs = res.rival?.gifts?.length ? ((await runQuery(env, token, 'master_data', null, null, 5, ['accessories']).catch(() => [])) || []).find(x => Array.isArray(x?.accessories) && x.accessories.length)?.accessories || [] : []
    cmp = rivalCompare(res.rival, progs.filter(p => !p.deleted).map(p => ({ ...normalizeProgram(p), id: p.id })), { today, name: res.customer?.name || '', accs })
  }
  if (PERSON_CATEGORIES.includes(res.category) && res.customer) {
    if (bound) match = { best: { id: bound.id, firstName: bound.name }, candidates: [], sure: true }
    else {
      const custs = await runQuery(env, token, 'customers', null, null, 5000, CUST_FIELDS).catch(() => [])
      match = matchDocCustomer(custs, res.customer, who.isOwner ? '' : who.name)
    }
  }
  let bk = null
  if (res.category === 'booking_form' && res.booking) {
    const bks = await runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'phone', 'custPhone', 'customerId', 'model', 'variant', 'colorOut', 'color', 'price', 'discount', 'sale.discount', 'bookingDeposit', 'down', 'status', 'bookingDate', 'rightsOnly', 'deleted']).catch(() => [])
    bk = bookingFormCheck(res.booking, match?.sure ? match.best : null, bks)
    // (v1.0.2692) ไม่ตรง → บอกเจ้าของ (คนคีย์ Sheet) ให้แก้
    if (bk?.booking && bk.diffs.length && !who.isOwner && deps.tellOwner) {
      const ok = await deps.tellOwner(`📝 ใบจองกระดาษไม่ตรงกับในแอป ${bk.booking.bookingNo || ''} ${res.customer?.name || bk.booking.custName || ''} (ส่งโดย ${who.name})\n${bk.diffs.map(d => `• ${d.label}: กระดาษ ${d.paper} / ในแอป ${d.app}`).join('\n')}\nแก้ใน Google Sheet แล้วซิงก์ครับ`).catch(() => false)
      if (ok) bk = { ...bk, told: true }
    }
  }
  // (v1.0.2777) 📤 ใบขอถอนจอง → ในแอปถอนแล้วหรือยัง (ยัง → บอกเจ้าของ)
  if (res.category === 'withdraw_form' && res.booking) {
    const bks = await runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'phone', 'custPhone', 'customerId', 'status', 'bookingDate', 'cancelDate', 'refundStatus', 'refundAmount', 'deleted']).catch(() => [])
    bk = withdrawFormCheck(res.booking, match?.sure ? match.best : null, bks)
    if (bk?.booking && !bk.withdrawn && !who.isOwner && deps.tellOwner) {
      const ok = await deps.tellOwner(`📤 ลูกค้าขอถอนจอง ${bk.booking.bookingNo || ''} ${res.customer?.name || bk.booking.custName || ''} (ส่งโดย ${who.name})\n${withdrawCheckLines(bk, res.booking).join('\n')}`).catch(() => false)
      if (ok) bk = { ...bk, told: true }
    }
  }
  // (v1.0.2731) 📦 ใบส่งมอบรถ → ปิดส่งมอบในแอปหรือยัง (ยังไม่ปิด/ไม่ตรง → บอกเจ้าของ)
  if (res.category === 'delivery_form' && res.booking) {
    const bks = await runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'phone', 'custPhone', 'customerId', 'model', 'variant', 'colorOut', 'color', 'vin', 'status', 'bookingDate', 'rightsOnly', 'deleted']).catch(() => [])
    bk = deliveryFormCheck(res.booking, match?.sure ? match.best : null, bks)
    if (bk?.booking && (!bk.delivered || bk.diffs.length || bk.vinMissing) && !who.isOwner && deps.tellOwner) {
      const ok = await deps.tellOwner(`📦 ใบส่งมอบรถ ${bk.booking.bookingNo || ''} ${res.customer?.name || bk.booking.custName || ''} (ส่งโดย ${who.name})\n${deliveryCheckLines(bk, res.booking).join('\n')}`).catch(() => false)
      if (ok) bk = { ...bk, told: true }
    }
  }
  // (v1.0.2737) 🗓️ ตารางนัดส่งมอบ → เทียบวันนัดในใบจอง
  let dplan = null
  if (res.category === 'delivery_plan' && res.cars?.length) dplan = deliveryPlanCheck(res.cars, await runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'vin', 'model', 'status', 'deliveryDate', 'bookingDate', 'salesName', 'rightsOnly', 'deleted']).catch(() => []))
  // (v1.0.2793) อ่านใบจองไม่ได้ชั่วคราว ≠ ไม่มีใบจอง → ข้ามการเทียบ ไม่บอกว่า "ไม่มีในแอป"
  const cmpWith = (load, fn) => load.then(fn, () => null)
  let plates = null
  if (res.category === 'plate_list' && res.cars?.length) plates = await cmpWith(runQuery(env, token, 'bookings', null, null, 5000, PLATE_DOC_FIELDS), l => plateListCheck(res.cars, l))
  const flist = res.category === 'finance_list' && res.cars?.length ? (await loadFinList(env, token, res.cars, { runQuery, today }).catch(() => null))?.fl || null : null // (v1.0.2906)
  const fpay = res.category === 'finance_payout' && res.cars?.length ? await cmpWith(runQuery(env, token, 'bookings', null, null, 5000, FIN_PAY_FIELDS), l => finPayPlan(res.cars, l)) : null // (v1.0.2908)
  let blist = null
  if (res.category === 'booking_list' && res.cars?.length) blist = await cmpWith(runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'dealerPortalNo', 'custName', 'customerName', 'phone', 'vin', 'model', 'status', 'price', 'deliveryDate', 'bookingDate', 'rightsOnly', 'deleted']), l => bookingListCheck(res.cars, l))
  const comm = res.category === 'commission_list' && res.cars?.length ? await cmpWith(runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'dealerPortalNo', 'custName', 'customerName', 'phone', 'vin', 'model', 'status', 'totalIncome', 'comPaid', 'cutDate', 'actualDeliveryDate', 'bookingDate', 'salesName', 'rightsOnly', 'deleted']), l => commissionCheck(res.cars, who.isOwner ? l : l.filter(b => String(b.salesName || '').trim() === String(who.name || '').trim()), { whole: !res.cut && !res.partial })) : null
  const out = docReadReply(res, { plates, flist, fpay, blist, comm, code, match, catalog: res.chat && deps.catalog ? await deps.catalog(env, token).catch(() => []) : [], fileName: info.name, cmp, prices, isOwner: who.isOwner, today, bk, openUrl: docRef ? `${env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev'}/ai/doc-reader?open=${docRef}` : '', dplan })
  return { ...out, others: res.others || [] }
}

// ผูกลูกค้าไว้แล้ว: เอกสารบุคคล (AI อาจจัดสลิป/Statement เป็นใบเสร็จหรืออื่นๆ) → ถือเป็นเอกสารของลูกค้าคนนั้น
export function bindResult(res, bound) {
  if (bound && res.category === 'trade_in') return { ...res, customer: { ...(res.customer || { phone: '', docTypes: ['เล่มทะเบียนรถ'] }), name: bound.name } }
  if (bound && res.category === 'chat_capture') return { ...res, customer: { ...(res.customer || { phone: '', docTypes: ['แคปแชต'] }), name: bound.name } }
  if (bound && res.category === 'insurance_policy') return { ...res, customer: { ...(res.customer || { phone: '', docTypes: ['กรมธรรม์ประกันรถ'] }), name: bound.name } }
  if (bound && res.category === 'payment_slip') return { ...res, customer: { ...(res.customer || { phone: '', docTypes: ['สลิปโอนเงิน'] }), name: bound.name } }
  if (bound && res.category === 'finance_result') return { ...res, customer: { ...(res.customer || { phone: '', docTypes: ['ผลพิจารณาไฟแนนซ์'] }), name: bound.name } }
  if (bound && res.category === 'rival_quote') return { ...res, customer: { ...(res.customer || { phone: '', docTypes: ['ใบเสนอราคาร้านอื่น'] }), name: bound.name } }
  // (v1.0.2732) ใบจอง/ใบขอทดลองขับ/ใบส่งมอบ/ใบเสนอของเรา ที่ส่งตอนผูกลูกค้าไว้ → ของลูกค้าคนนั้น (AI อ่านชื่อไม่ออกก็ยังเข้าแฟ้มถูกคน)
  const BIND_DOC = { booking_form: 'ใบจอง', withdraw_form: 'ใบถอนจอง', testdrive_form: 'ใบขอทดลองขับ', delivery_form: 'ใบส่งมอบรถ', own_quote: 'ใบเสนอราคาของเรา' }
  if (bound && BIND_DOC[res.category]) return { ...res, customer: { ...(res.customer || { phone: '', docTypes: [BIND_DOC[res.category]] }), name: bound.name } }
  if (!bound || !['customer_doc', 'receipt', 'other'].includes(res.category)) return res
  const c = res.customer || { name: '', phone: '', docTypes: [], occupation: '', income: 0, employer: '', province: '' }
  return { ...res, category: 'customer_doc', programs: [], memory: '', summary: maskSensitive(res.summary), keyPoints: (res.keyPoints || []).map(maskSensitive), customer: { ...c, name: bound.name } }
}

// ── ผลอ่านที่ยังไม่บันทึกเกิน N วัน → ลบข้อมูลรอบันทึก (เบอร์/รายได้ลูกค้า) ทิ้ง ──
export const PENDING_DAYS = 3
export function stalePendingIds(docs, nowIso, days = PENDING_DAYS) {
  const cut = new Date(new Date(nowIso).getTime() - days * 86400000).toISOString()
  return (docs || []).filter(d => d && d.id && d.pending && d.createdAt && String(d.createdAt) < cut).map(d => d.id)
}
export async function clearStalePending(env, token, deps) {
  const { runQuery, now, who } = deps
  const mine = await runQuery(env, token, 'ai_documents', null, null, 40, ['pending', 'status', 'createdAt'], ['lineUserId', who.userId]).catch(() => [])
  const ids = stalePendingIds(mine, now).slice(0, 10)
  for (const id of ids) await fsPatch(env, token, 'ai_documents', id, stalePatch(mine.find(d => d.id === id)), now).catch(() => {})
  return ids.length
}

// ── "บันทึกเอกสาร CODE [เลข]" / "ปิดโปรเดิม CODE" ──
// (v1.0.2682) 💬 "ถามเอกสาร <คำถาม>" / "ถามเอกสาร CODE <คำถาม>" — ถามต่อจากเอกสารล่าสุดที่ตัวเองส่ง
// LINE ไม่เก็บไฟล์ต้นฉบับ → ตอบจากสรุป + ข้อมูลที่ AI แยกไว้ (โปร ดอกเบี้ย ราคา ใบเสนอ)
export function parseDocAsk(text) {
  const m = String(text || '').trim().match(/^(?:💬\s*)?ถาม\s*(?:เอกสาร|ไฟล์)(?:\s*ล่าสุด)?\s*(?:([a-z2-9]{5})\s+)?(\S[\s\S]{1,300})$/iu)
  if (!m) return null
  return { code: m[1] ? m[1].toLowerCase() : '', q: m[2].trim() }
}
export function lineDocAskContext(d = {}) {
  const r = DOC_RESULT(d)
  const extra = []
  const pick = (k, v) => { if (v && (!Array.isArray(v) || v.length)) extra.push(`${k}: ${JSON.stringify(v).slice(0, 3000)}`) }
  pick('ไฟแนนซ์', r.finance); pick('ราคา', r.prices); pick('ใบเสนอ', r.quote); pick('ร้านอื่น', r.rival); pick('รถเทิร์น', r.car); pick('ประกัน', r.insurance); pick('ใบเสร็จ', r.receipt); pick('แชต', r.chat); pick('ความรู้', r.memory)
  return maskSensitive([docAskContext(r), ...extra].join('\n')).slice(0, 16000)
}
export async function lineDocAsk(env, token, cmd, deps) {
  const { runQuery, today, who } = deps
  const docs = (await runQuery(env, token, 'ai_documents', 'createdAt', 'DESCENDING', 40, null).catch(() => [])).filter(d => d && !d.deleted && d.status !== 'expired')
  const mine = d => who.isOwner || d.lineUserId === who.userId || (who.name && d.byName === who.name)
  const d = cmd.code ? docs.find(x => x.code === cmd.code) : docs.find(mine)
  if (!d) return { text: cmd.code ? `❓ ไม่พบเอกสารรหัส ${cmd.code}` : '📥 ยังไม่มีเอกสารที่ AI อ่าน — ส่งรูป/ไฟล์มาก่อน แล้วค่อยพิมพ์ "ถามเอกสาร ..." ครับ', quick: [] }
  if (!mine(d)) return { text: '🔒 เอกสารนี้คนอื่นส่งมา — ถามได้เฉพาะคนที่ส่ง หรือเจ้าของครับ', quick: [] }
  // (v1.0.2697) ไฟล์ที่ส่งทาง LINE ยังดาวน์โหลดได้ (LINE เก็บไว้ช่วงหนึ่ง) → ถามจากไฟล์จริง · ไม่ได้ = ถามจากสรุป
  const input = await lineDocRefetch(env, d).catch(() => null)
  let raw
  try { raw = await (deps.askAi || askGeminiDoc)(env, geminiDocBody(docAskPrompt({ question: cmd.q, today, fromSummary: !input }), input || { text: lineDocAskContext(d) })) } catch (e) { return { text: `⚠️ ${e.message}`, quick: [] } }
  return { text: `💬 ${d.title || d.fileName || 'เอกสาร'}${d.createdAt ? ` (${dmy(d.createdAt)})` : ''}${input ? '' : ' · ตอบจากสรุป'}\n🙋 ${cmd.q}\n\n${parseAskReply(raw)}`, quick: askQuick(d.category, d.code, cmd.q) }
}
// (v1.0.2751) ปุ่มคำถามที่ถามบ่อย (ไม่ซ้ำข้อที่เพิ่งถาม)
export function askQuick(category, code, asked = '') {
  if (!code) return []
  return askSuggest(category).filter(q => q !== asked).slice(0, 3).map(q => ({ label: `💬 ${q}`.length > 20 ? `${`💬 ${q}`.slice(0, 19)}…` : `💬 ${q}`, text: `ถามเอกสาร ${code} ${q}` }))
}
export async function lineDocRefetch(env, d) {
  const ids = Array.isArray(d?.lineMsgIds) ? d.lineMsgIds.slice(0, 6) : []
  if (!ids.length || !env.LINE_CHANNEL_ACCESS_TOKEN) return null
  const got = []
  for (const id of ids) {
    const dl = await fetch(`https://api-data.line.me/v2/bot/message/${encodeURIComponent(id)}/content`, { headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}` } }).catch(() => null)
    if (!dl?.ok) return null
    got.push({ bytes: new Uint8Array(await dl.arrayBuffer()), mime: dl.headers?.get?.('content-type') || '' })
  }
  if (got.reduce((a, g) => a + g.bytes.length, 0) > MAX_INLINE_BYTES * 1.5) return null
  if (got.length > 1) return { inlines: got.map(g => ({ mimeType: g.mime || 'image/jpeg', data: bytesToBase64(g.bytes) })) }
  const kind = d.kind || fileKind({ name: d.fileName || '' }) || 'image'
  const mime = kind === 'pdf' ? 'application/pdf' : kind === 'audio' ? (audioDirectMime({ name: d.fileName || '' }) || got[0].mime || 'audio/mp4') : (got[0].mime || 'image/jpeg')
  return docInput({ kind, name: d.fileName || '', mime }, got[0].bytes)
}

const PLATE_DOC_FIELDS = ['bookingNo', 'custName', 'customerName', 'vin', 'model', 'phone', 'status', 'whitePlate', 'salesName', 'rightsOnly', 'deleted']
export async function lineDocCommand(env, token, cmd, deps) {
  const { runQuery, decode, today, now, who, finDocsGot } = deps
  if (cmd.codes) { // (v1.0.2863) บันทึกทุกฉบับจากไฟล์เดียว ทีละฉบับ (แฟ้มเดียวกันไม่ชนกัน)
    const got = []
    for (const code of cmd.codes) got.push(await lineDocCommand(env, token, { act: 'save', code }, deps).catch(() => ({ text: `⚠️ เอกสาร ${code} บันทึกไม่สำเร็จ — พิมพ์ "บันทึกเอกสาร ${code}" อีกครั้ง`, quick: [] })))
    return { text: got.map((r, i) => `${i + 1}) ${r.text}`).join(SPLIT), quick: got.flatMap(r => r.quick || []) }
  }
  let tdQuick = null, finQuick = null // (v1.0.2696, 2710)
  const d = (await runQuery(env, token, 'ai_documents', null, null, 3, null, ['code', cmd.code]).catch(() => [])).find(x => !x.deleted)
  if (!d) return { text: `❓ ไม่พบเอกสารรหัส ${cmd.code} — ส่งรูป/ไฟล์ใหม่อีกครั้งได้เลยครับ`, quick: [] }
  if (!who.isOwner && d.lineUserId !== who.userId) return { text: '🔒 เอกสารนี้คนอื่นส่งมา — ให้คนที่ส่ง หรือเจ้าของ เป็นคนบันทึกครับ', quick: [] }
  // (v1.0.2703) 🗑 ลบออกจากประวัติ — ล้างสรุป/ผลอ่านที่รอบันทึก/รหัสไฟล์ LINE (ที่บันทึกเข้าแฟ้มไปแล้วยังอยู่ ยกเลิกในแอป)
  if (cmd.act === 'del') {
    const ok = await fsPatch(env, token, 'ai_documents', d.id, { deleted: true, deletedBy: who.name || '', deletedAt: now, summary: '', keyPoints: [], memory: '', pending: null, lineMsgIds: null, customerName: '' }, now)
    return { text: ok ? `🗑 ลบเอกสาร "${d.title || cmd.code}" ออกจากประวัติแล้ว${d.status === 'saved' ? '\nℹ️ ที่บันทึกเข้าแฟ้ม/แคมเปญ/LAMI ไปแล้วยังอยู่ — เอาออกได้ในแอป หน้า 📥 โยนเอกสารให้ AI → ประวัติ → ↩️ ยกเลิกการบันทึก (ทำก่อนลบ)' : ''}` : '⚠️ ลบไม่สำเร็จ ลองใหม่อีกครั้งครับ', quick: [] }
  }
  if (cmd.act === 'close') {
    const list = Array.isArray(d.closeList) ? d.closeList : []
    if (!who.isOwner) return { text: '🔒 ปิดแคมเปญเดิมได้เฉพาะเจ้าของ/ผู้จัดการ — ทำในแอปได้ที่ ศูนย์แคมเปญ', quick: [] }
    if (!list.length) return { text: 'ℹ️ ไม่มีแคมเปญเดิมที่ต้องปิดแล้วครับ', quick: [] }
    let n = 0
    for (const x of list) if (await fsPatch(env, token, 'sales_programs', x.id, { dateTo: x.end }, now)) n++
    await fsPatch(env, token, 'ai_documents', d.id, { closeList: [], closed: list.map(x => ({ id: x.id, oldTo: x.oldTo || '' })) }, now)
    return { text: n ? `✅ ปิดแคมเปญเดิม ${n} รายการ (สิ้นสุดวันก่อนรอบใหม่เริ่ม) — เซลส์จะเห็นเฉพาะรอบใหม่\n${list.map(x => `- ${x.title || ''} → ${dmy(x.end)}`).join('\n')}` : '⚠️ ปิดไม่สำเร็จ ลองใหม่อีกครั้งครับ', quick: [] }
  }
  // (v1.0.2729) 🧩 เจ้าของ/ผู้จัดการอัปเดตรายการของแต่งจาก LINE: รายการที่ใบเสนอราคาใช้ (Master Data) + ร้านของแต่ง
  // (v1.0.2749) 🏷 AI จัดหมวดผิด → ดึงไฟล์เดิมจาก LINE แล้วอ่านใหม่ตามหมวดที่บอก (ได้รหัสใหม่ · ตัวเก่าลบจากประวัติ)
  if (cmd.act === 'recat') {
    if (!cmd.cat) return { text: `❓ ไม่รู้จักประเภท "${cmd.said}" — ลองพิมพ์ เช่น อ่านใหม่ ${cmd.code} เป็น ใบส่งมอบ / ใบจอง / สลิป / ผลไฟแนนซ์ / ใบเสนอร้านอื่น / เล่มทะเบียน / แบบประเมิน`, quick: [] }
    if (d.status === 'saved') return { text: `ℹ️ เอกสาร ${cmd.code} บันทึกไปแล้ว — ถ้าจะให้อ่านใหม่ ส่งไฟล์มาอีกครั้งพร้อมพิมพ์ "อ่านใหม่ <รหัสใหม่> เป็น ${cmd.said}"`, quick: [] }
    const inp = await lineDocRefetch(env, d).catch(() => null)
    if (!inp) return { text: `📄 ดึงไฟล์เดิมจาก LINE ไม่ได้แล้ว (เกิน 3 วัน หรือไฟล์ใหญ่) — ส่งรูป/ไฟล์ใหม่อีกครั้งครับ`, quick: [] }
    await fsPatch(env, token, 'ai_documents', d.id, { deleted: true, deletedBy: who.name || '', deletedAt: now, pending: null, lineMsgIds: null, summary: '', keyPoints: [] }, now).catch(() => false)
    const ids = Array.isArray(d.lineMsgIds) ? d.lineMsgIds : []
    return processDoc(env, token, { info: { kind: d.kind || 'image', name: d.fileName || 'ไฟล์จาก LINE', mime: '', size: 0 }, hash: `${d.hash || d.id}|${cmd.cat}`, input: async () => inp, pages: ids.length, msgIds: ids, catHint: cmd.cat, ...(d.part ? { part: { ...d.part, category: cmd.cat } } : {}) }, deps)
  }
  // (v1.0.2738) 🗓️ ตารางนัดส่งมอบ → push บอกเซลส์แต่ละคน (ครั้งเดียวต่อเอกสาร)
  if (cmd.act === 'dplan') {
    if (d.dplanToldAt) return { text: 'ℹ️ แจ้งเซลส์จากตารางนี้ไปแล้วครับ', quick: [] }
    const rows = d.category === 'delivery_plan' && Array.isArray(d.pending?.cars) ? d.pending.cars : []
    if (!rows.length) return { text: `ℹ️ เอกสาร ${cmd.code} ไม่ใช่ตารางนัดส่งมอบ (หรือหมดอายุแล้ว)`, quick: [] }
    const dp = deliveryPlanCheck(rows, await runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'vin', 'model', 'status', 'deliveryDate', 'bookingDate', 'salesName', 'rightsOnly', 'deleted']).catch(() => []))
    const told = [], miss = []
    // (v1.0.2905) วันนัด/เลขตัวถังในตาราง → เติมใบจองที่ยังว่าง (เหมือนหน้าเว็บ)
    let filled = 0
    { const all = dp.rows.map(x => x.b).filter(Boolean), byId = {}
      for (const x of dp.rows) if (x.state === 'nodate' && x.b?.id && x.row.date) byId[x.b.id] = { deliveryDate: x.row.date }
      for (const f of planVinFills(dp, await runQuery(env, token, 'bookings', null, null, 5000, ['vin', 'status', 'deleted']).catch(() => all))) byId[f.b.id] = { ...byId[f.b.id], ...f.fill }
      for (const [id, patch] of Object.entries(byId)) if (await fsPatch(env, token, 'bookings', id, patch, now).catch(() => false)) filled++ }
    for (const [seller, list] of Object.entries(dp.bySeller)) {
      const n = deliveryPlanNotice(seller, list)
      const ok = deps.tellSeller ? await deps.tellSeller(seller, `${n.title}\n${list.map(x => `• ${x.row.custName || x.b?.custName || '-'} ${dmy(x.row.date)}${x.row.time ? ' ' + x.row.time : ''}${x.state === 'diff' ? ` (เดิมในแอป ${dmy(x.app)})` : ''}`).join('\n')}\n(ส่งโดย ${who.name})`).catch(() => false) : false
      ;(ok ? told : miss).push(seller)
    }
    if (told.length) await fsPatch(env, token, 'ai_documents', d.id, { dplanToldAt: now }, now)
    return { text: [filled ? `🗓️ ใส่วันนัด/เลขตัวถังในใบจองที่ยังว่าง ${filled} ใบ` : '', told.length ? `🔔 แจ้งเซลส์แล้ว ${told.length} คน: ${told.join(', ')}` : '', miss.length ? `⚠️ ส่งไม่ถึง (ยังไม่ผูก LINE หรือเป็นตัวคุณเอง): ${miss.join(', ')} — บอกเองนะครับ` : '', !told.length && !miss.length ? 'ℹ️ ไม่มีเซลส์ที่ต้องแจ้ง (ไม่พบใบจองที่มีชื่อเซลส์)' : ''].filter(Boolean).join('\n'), quick: [] }
  }
  // (v1.0.2779) 🪪 ป้ายทะเบียนมาแล้ว → เติมช่องป้ายขาวที่ยังว่างในใบจอง + บอกเซลส์
  if (cmd.act === 'plates') {
    if (d.savedTo?.plates?.length) return { text: 'ℹ️ ใส่ป้ายขาวจากเอกสารนี้ไปแล้วครับ', quick: [] }
    const rows = d.category === 'plate_list' && Array.isArray(d.pending?.cars) ? d.pending.cars : ownCarPlateRows(d.pending?.car?.own)
    if (!rows.length) return { text: `ℹ️ เอกสาร ${cmd.code} ไม่มีเลขทะเบียนที่ต้องใส่ (หรือหมดอายุแล้ว)`, quick: [] }
    const pc = plateListCheck(rows, await runQuery(env, token, 'bookings', null, null, 5000, PLATE_DOC_FIELDS).catch(() => []))
    if (!pc.fill.length) return { text: plateListLines(pc).join('\n') + '\nℹ️ ไม่มีใบจองที่ต้องเติมป้ายขาว', quick: [] }
    const done = []
    for (const x of pc.fill) if (await fsPatch(env, token, 'bookings', x.b.id, { whitePlate: x.row.plate }, now)) done.push(x)
    if (done.length) await fsPatch(env, token, 'ai_documents', d.id, { savedTo: { ...(d.savedTo || {}), plates: done.map(x => ({ id: x.b.id, plate: x.row.plate })) }, ...(d.category === 'plate_list' ? { status: 'saved', pending: null } : {}) }, now)
    const told = [], miss = []
    for (const [seller, list] of Object.entries(pc.bySeller)) {
      const mine = list.filter(x => done.includes(x))
      if (!mine.length) continue
      const ok = deps.tellSeller ? await deps.tellSeller(seller, `${plateSellerNotice(mine).title}\n${mine.map(x => `• ${x.b.custName || '-'} · ${x.row.plate}${x.b.phone ? ` · โทร ${x.b.phone}` : ''}`).join('\n')}\n(ส่งโดย ${who.name})`).catch(() => false) : false
      ;(ok ? told : miss).push(seller)
    }
    return { text: [done.length ? `✅ ใส่ป้ายขาวในใบจองแล้ว ${done.length} ใบ\n${done.map(x => `• ${x.b.custName || x.b.bookingNo} · ${x.row.plate}`).join('\n')}` : '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ', done.length < pc.fill.length && done.length ? `⚠️ บันทึกไม่ได้ ${pc.fill.length - done.length} ใบ` : '', told.length ? `🔔 แจ้งเซลส์แล้ว: ${told.join(', ')}` : '', miss.length && done.length ? `👤 บอก ${miss.join(', ')} เองนะครับ (ยังไม่ผูก LINE หรือเป็นตัวคุณเอง)` : ''].filter(Boolean).join('\n'), quick: [] }
  }
  if (cmd.act === 'acc') {
    if (!who.isOwner) return { text: '🔒 อัปเดตรายการของแต่งได้เฉพาะเจ้าของ/ผู้จัดการ — ทำในแอปได้ที่ 📥 โยนเอกสารให้ AI', quick: [] }
    if (Array.isArray(d.accUpdates) && d.accUpdates.length) return { text: 'ℹ️ อัปเดตของแต่งจากเอกสารนี้ไปแล้วครับ', quick: [] }
    const accs = Array.isArray(d.pending?.accs) ? d.pending.accs : []
    if (!accs.length) return { text: `ℹ️ เอกสาร ${cmd.code} ไม่มีรายการราคาของแต่ง (หรือหมดอายุแล้ว)`, quick: [] }
    const done = []
    const mds = (await runQuery(env, token, 'master_data', null, null, 5, ['accessories']).catch(() => [])) || []
    const md = mds.find(x => Array.isArray(x?.accessories) && x.accessories.length) || mds[0]
    const q = md ? accListDiff(accs, md.accessories || []) : null
    if (md && q && (q.add.length || q.change.length) && await fsPatch(env, token, 'master_data', md.id, { accessories: accMasterNext(md.accessories || [], q) }, now)) done.push({ master: true, before: md.accessories || [] })
    const shop = accListDiff(accs, await runQuery(env, token, 'accessories', null, null, 500, ['name', 'price', 'deleted']).catch(() => []))
    for (const c of shop.change) if (await fsPatch(env, token, 'accessories', c.id, { price: c.newPrice }, now)) done.push({ id: c.id, oldPrice: c.oldPrice })
    for (const a of shop.add) { const id = await fsCreate(env, token, 'accessories', { name: a.name, cat: a.cat, stock: 99, cost: a.cost || 0, price: a.price, popular: false, sold30: 0 }, now); if (id) done.push({ id, created: true }) }
    if (done.length) await fsPatch(env, token, 'ai_documents', d.id, { accUpdates: done }, now)
    const qn = q ? q.add.length + q.change.length : 0
    return { text: done.length ? `✅ อัปเดตของแต่งแล้ว — ใบเสนอราคา: เพิ่ม ${q?.add.length || 0} · เปลี่ยนราคา ${q?.change.length || 0} / ร้านของแต่ง: เพิ่ม ${shop.add.length} · เปลี่ยนราคา ${shop.change.length}${qn ? '\nใบเสนอราคาใหม่ใช้ราคานี้ (ใบที่ออกไปแล้วไม่เปลี่ยน) · ยกเลิกได้ในแอป: 📥 ประวัติ → ↩️' : ''}` : 'ℹ️ ราคาของแต่งในแอปตรงกับเอกสารอยู่แล้วครับ', quick: [] }
  }
  if (cmd.act === 'price') {
    if (!who.isOwner) return { text: '🔒 อัปเดตราคารถได้เฉพาะเจ้าของ/ผู้จัดการ — ทำในแอปได้ที่ 📥 โยนเอกสารให้ AI หรือ ฐานข้อมูลรถ', quick: [] }
    const ch = Array.isArray(d.priceChanges) ? d.priceChanges : []
    if (!ch.length) return { text: Array.isArray(d.priceUpdates) && d.priceUpdates.length ? `ℹ️ อัปเดตราคาจากเอกสารนี้ไปแล้ว ${d.priceUpdates.length} รุ่นครับ` : 'ℹ️ ไม่มีราคาที่ต้องอัปเดตครับ', quick: [] }
    const ov = (await runQuery(env, token, 'vehicle_catalog_overrides', null, null, 1000, null).catch(() => []))
    const byCar = overrideMap(ov)
    const done = []
    for (const c of ch) {
      const ex = byCar[c.id] || ov.find(o => o && !o.deleted && o.vehicleId === c.id)
      const data = { nextPrice: null, nextFrom: '', price: Math.round(Number(c.newPrice) || 0), _verifiedBy: who.name || 'LINE', _verifiedAt: today }
      if (!(data.price > 0)) continue
      const ok = ex ? await fsPatch(env, token, 'vehicle_catalog_overrides', ex.id, data, now) : await fsCreate(env, token, 'vehicle_catalog_overrides', { vehicleId: c.id, ...data }, now)
      if (ok) done.push({ id: c.id, oldPrice: c.oldPrice, had: !!ex, name: c.name, newPrice: data.price })
    }
    await fsPatch(env, token, 'ai_documents', d.id, { priceChanges: [], priceUpdates: done.map(({ id, oldPrice, had }) => ({ id, oldPrice, had })) }, now)
    deps.resetCatalog?.()
    // (v1.0.2519) ใบเสนอราคาที่ค้างอยู่ของรุ่นที่ราคาเปลี่ยน
    let hits = ''
    if (done.length) {
      const qs = await runQuery(env, token, 'quotations', 'createdDate', 'DESCENDING', 800, ['status', 'validUntil', 'vehicleId', 'brand', 'model', 'variant', 'customerName', 'customerId', 'phone', 'salesperson', 'deleted']).catch(() => [])
      hits = quotesHitLine(quotesHitByPrice(qs, ch.filter(c => done.some(x => x.id === c.id)), today))
    }
    return { text: done.length ? `✅ อัปเดตราคารถในแอปแล้ว ${done.length} รุ่น — ใบเสนอราคาใหม่ใช้ราคานี้ (ใบที่ออกไปแล้วไม่เปลี่ยน)\n${done.map(x => `- ${x.name}: ${Number(x.newPrice).toLocaleString('en-US')}`).join('\n')}${hits ? `\n\n${hits}` : ''}\nคืนราคาเดิมได้ในแอป หน้า 📥 โยนเอกสารให้ AI → ประวัติ → ↩️` : '⚠️ อัปเดตไม่สำเร็จ ลองใหม่อีกครั้งครับ', quick: [] }
  }
  const relink = d.status === 'saved' && !!cmd.custQ && canLinkDoc(d)
  if (relink && !d.pending) return lineLinkDoc(env, token, d, cmd.custQ, deps) // (v1.0.2917) ผลอ่านถูกลบไปแล้ว → จดลงแฟ้มอย่างเดียว · ยังอยู่ = บันทึกเต็มเส้นทางด้านล่าง
  if (d.status === 'saved' && !relink) return { text: `ℹ️ เอกสาร "${d.title || cmd.code}" บันทึกไปแล้วครับ`, quick: [] }
  // (v1.0.2531) เจ้าของมอบลีดจากใบลงทะเบียนให้เซลส์: "บันทึกเอกสาร CODE ให้ บี" (ต้องเป็นเซลส์ที่ลงทะเบียน LINE)
  let leadTo = ''
  if (cmd.to) {
    if (!who.isOwner) return { text: '🔒 มอบลีดให้คนอื่นได้เฉพาะเจ้าของ/ผู้จัดการ — พิมพ์ "บันทึกเอกสาร ' + cmd.code + '" ลีดจะเป็นของคุณ', quick: [] }
    const regs = (await runQuery(env, token, 'line_sales_targets', null, null, 500, ['name']).catch(() => [])).map(x => String(x.name || '').trim()).filter(Boolean)
    const k = normSeller(cmd.to)
    const hit = [...new Set(regs)].filter(n => normSeller(n) === k || normSeller(n.split(/\s+/)[0]) === k)
    if (hit.length !== 1) return { text: `❓ ${hit.length ? 'ชื่อนี้ตรงหลายคน' : `ไม่พบเซลส์ชื่อ "${cmd.to}"`}${regs.length ? `\nเซลส์ที่ลงทะเบียน: ${[...new Set(regs)].slice(0, 15).join(', ')}` : ''}`, quick: [] }
    leadTo = hit[0]
  }
  if (!d.pending) return { text: `⌛ ผลอ่านเอกสาร ${cmd.code} หมดอายุแล้ว (เก็บไว้ ${PENDING_DAYS} วันเพื่อความเป็นส่วนตัวของข้อมูลลูกค้า) — ส่งรูป/ไฟล์ใหม่อีกครั้งได้เลยครับ`, quick: [] }
  const res0 = DOC_RESULT(d)
  // (v1.0.2713) รูปรถ/เอกสารที่ไม่มีชื่อลูกค้า + "บันทึกเอกสาร CODE ของ X" → เก็บเข้าแฟ้ม X
  const res = cmd.custQ && PERSON_CATEGORIES.includes(res0.category) && !res0.customer ? { ...res0, customer: res0.byPhone ? { ...res0.byPhone, name: '' } : { name: '', phone: '', docTypes: [res0.car?.photo ? 'รูปรถเทิร์น' : DOC_CATEGORIES[res0.category]?.label || 'เอกสาร'] } } : res0
  const failed = new Set(), { wCreate, wPatch } = trackWrites(failed)
  const plan = defaultSavePlan(res)
  if (d.category === 'finance_payout' && !who.isOwner) return { text: '🔒 ลงยอดเงินค่ารถเข้าร้านได้เฉพาะเจ้าของ/ผู้จัดการ — เอกสารยังอยู่ ให้การเงินเปิดในแอปหน้าโยนเอกสารแล้วกดบันทึกได้เลย', quick: [] }
  const lines = [], savedTo = { programIds: [], kbId: '', customerId: '', customerName: '', noteId: '', tradeInId: '', ...(res.category === 'customer_doc' && res.customer?.docTypes?.length ? { docTypes: res.customer.docTypes } : {}), ...(d.savedTo?.plates?.length ? { plates: d.savedTo.plates } : {}) }
  let closeList = [], finCopy = '', promoBox = false, finRetryQuick = null
  // ลูกค้า: เลือกจากเลขที่แตะ หรือหาใหม่ (เผื่อเพิ่งเพิ่มลีด)
  let cust = null
  if (plan.customer) {
    const custs = await runQuery(env, token, 'customers', null, null, 5000, CUST_FIELDS).catch(() => [])
    const m = matchDocCustomer(custs, res.customer, who.isOwner ? '' : who.name)
    if (cmd.custQ) {
      const r = pickByQuery(custs, cmd.custQ, who.isOwner ? '' : who.name)
      // (v1.0.2980) พิมพ์เบอร์ใหม่ + เอกสารมีชื่อ → ปุ่มเพิ่มลูกค้าใหม่ (เพิ่มแล้วมีปุ่ม 📎 ใส่แฟ้มเลย ต่อให้)
      const nc = !r.one && !r.list.length && res.customer?.name ? docNewCustomer({ ...res, customer: { ...res.customer, phone: cmd.custQ } }, null) : null
      if (nc) return { text: `❓ ยังไม่มีเบอร์ ${nc.phone} ในระบบ — เอกสารนี้ชื่อ ${nc.name}\n➕ แตะเพิ่มเป็นลูกค้าใหม่ แล้วแตะ 📎 ใส่แฟ้มเลย`, quick: [{ label: '➕ เพิ่มลูกค้าใหม่', text: `ลีดใหม่ ${nc.name} ${nc.phone}` }] }
      if (!r.one) return { text: r.list.length ? `🤔 "${cmd.custQ}" ตรงหลายคน — แตะเลือก:\n${r.list.map((x, i) => `${i + 1}. ${custName(x)}${x.phone ? ` · ${String(x.phone).replace(/\D/g, '').slice(-4).padStart(10, 'x')}` : ''}`).join('\n')}` : `❓ ไม่พบลูกค้า "${cmd.custQ}" — ลองพิมพ์เบอร์ หรือเพิ่มก่อน: "ลีดใหม่ ชื่อ เบอร์"`,
        quick: r.list.filter(x => String(x.phone || '').replace(/\D/g, '').length >= 9).map((x, i) => ({ label: `✅ ${i + 1}. ${custName(x)}`.slice(0, 20), text: `บันทึกเอกสาร ${cmd.code} ของ ${String(x.phone).replace(/\D/g, '')}` })) }
      cust = r.one
    } else if (d.pending?.boundId && !cmd.pick) cust = (await fsGet(env, token, 'customers', d.pending.boundId, decode).catch(() => null)) || custs.find(x => x.id === d.pending.boundId) || null
    if (cust) { /* ผูกไว้ก่อนส่งรูป */ } else if (cmd.pick) cust = m.candidates[cmd.pick - 1] || null
    else if (m.sure) cust = m.best
    // (v1.0.2905) ยังไม่มีคนนี้ในระบบ + ชื่อ/เบอร์ครบ → เพิ่มลูกค้าใหม่ให้เลย ไม่ต้องสั่ง "ลีดใหม่" ก่อน
    const nw = !cust && !cmd.pick && deps.addLead ? docNewCustomer(res, m) : null
    if (nw) {
      const out = await deps.addLead(env, token, leadLineCommand({ name: nw.name, phone: nw.phone, model: nw.model }), who.isOwner ? '' : who.name, {}).catch(() => '')
      const again = matchDocCustomer(await runQuery(env, token, 'customers', null, null, 5000, CUST_FIELDS).catch(() => []), { ...res.customer, name: nw.name, phone: nw.phone }, who.isOwner ? '' : who.name)
      if (again.sure) { cust = again.best; if (out && !/มีอยู่แล้ว|^⚠️|✍️/.test(out)) lines.push(`➕ เพิ่มลูกค้าใหม่ ${nw.name} · ${nw.phone} แล้ว`) }
    }
    if (!cust) {
      const r = docReadReply(res, { code: cmd.code, match: m })
      return { text: m.candidates.length ? `🤔 เลือกก่อนว่าเป็นลูกค้าคนไหน\n${r.text.split('\n').filter(l => /^\d+\. /.test(l)).join('\n')}` : `❓ ยังไม่พบลูกค้า ${res.customer.name || ''} ในระบบ — เพิ่มก่อน: "ลีดใหม่ ${res.customer.name || 'ชื่อ'}${res.customer.phone ? ' ' + res.customer.phone : ' เบอร์'}" แล้วแตะ ✅ บันทึก อีกครั้ง`, quick: r.quick.filter(q => / \d+$/.test(q.text) || /^ลีดใหม่ /.test(q.text)).concat(m.candidates.length ? [] : [{ label: '✅ บันทึก (ลองใหม่)', text: `บันทึกเอกสาร ${cmd.code}` }]) }
    }
  }
  const newProgs = []
  if (plan.programs) {
    for (const p of res.programs) {
      const x = { ...p, title: p.title || res.title || 'แคมเปญ', dateFrom: p.dateFrom || res.validFrom || today, dateTo: p.dateTo || res.validTo || '', brand: p.brand || res.brand || '' }
      if (x.type === 'finance' && !x.financeCo) x.financeCo = 'ไม่ระบุ'
      const doc = normalizeProgram({ ...x, status: validateProgram(x) ? 'draft' : 'active', note: `อ่านจากไฟล์ ${d.fileName || ''} โดย AI (ส่งทาง LINE โดย ${who.name})` })
      const id = await wCreate(env, token, 'sales_programs', { ...doc, source: 'ai-doc', aiDocId: d.id, createdByName: who.name, companyId: d.companyId || null }, now)
      if (id) { savedTo.programIds.push(id); newProgs.push({ ...doc, id }) }
    }
    if (savedTo.programIds.length) {
      lines.push(`🎁 เข้าศูนย์แคมเปญ ${savedTo.programIds.length} รายการ`)
      try {
        const custs = await runQuery(env, token, 'customers', null, null, 5000, PROMO_CUST_FIELDS)
        const pl = promoLeadsLine(promoLeadsForDoc(newProgs, custs, { today, mine: who.isOwner ? () => true : n => normSeller(n) === normSeller(who.name) }))
        if (pl) lines.push(pl)
      } catch { /* ไม่มีรายชื่อก็ไม่เป็นไร */ }
      // (v1.0.2650) ข้อความโปรใหม่ส่งลูกค้า (กล่องแยก กดค้างคัดลอก)
      if (!finCopy) { const pt = customerPromoText(newProgs, { today }); if (pt) { finCopy = pt; promoBox = true } }
      // (v1.0.2529) เรทไฟแนนซ์ใหม่ถูกกว่าใบเสนอที่ลูกค้าถืออยู่
      if (newProgs.some(p => p.type === 'finance')) {
        try {
          const qs = await runQuery(env, token, 'quotations', 'createdDate', 'DESCENDING', 800, ['status', 'validUntil', 'brand', 'model', 'term', 'rate', 'finalPrice', 'downPayment', 'customerName', 'customerId', 'salesperson', 'deleted'])
          const rl = quotesHitRateLine(quotesHitByRate((qs || []).filter(q => who.isOwner || normSeller(q.salesperson) === normSeller(who.name)), newProgs.map(p => ({ ...normalizeProgram(p), id: p.id })), today))
          if (rl) lines.push(rl)
        } catch { /* ไม่มีใบเสนอก็ไม่เป็นไร */ }
      }
      if (who.isOwner) {
        try {
          const all = await runQuery(env, token, 'sales_programs', null, null, 2000, ['type', 'title', 'brand', 'models', 'financeCo', 'dateFrom', 'dateTo', 'status', 'deleted', 'role', 'legacy'])
          const mine = all.filter(p => savedTo.programIds.includes(p.id))
          closeList = programsToClose(mine, all).map(({ p, end }) => ({ id: p.id, end, oldTo: p.dateTo || '', title: p.title || '' }))
        } catch { closeList = [] }
      }
    }
  }
  // (v1.0.2871) 📌 วันกำหนดในเอกสาร → งานในปฏิทินของคนส่ง
  if (plan.dates && res.dates?.length) {
    const add = datesTasks(res, { today, who: who.isOwner ? '' : who.name, existing: await runQuery(env, token, 'tasks', null, null, 1000, ['title', 'dueDate', 'assignedTo', 'status', 'deleted']).catch(() => []) })
    const ids = []
    for (const t of add) { const id = await wCreate(env, token, 'tasks', { ...t, department: '', originDept: '', createdAt: now, companyId: null }, now); if (id) ids.push(id) }
    if (ids.length) { savedTo.taskIds = ids; lines.push(`📌 ลงปฏิทินงานให้แล้ว ${ids.length} งาน`, ...add.map(t => `• ${dmy(t.dueDate)} ${t.title.replace('📌 ', '')}`)) }
  }
  if (plan.links && DOC_LINKS[res.category]?.role === 'manager' && !who.isOwner) lines.push('🔒 เงื่อนไขของร้าน ให้เจ้าของหรือผู้จัดการเป็นคนบันทึก')
  else if (plan.links && !SECRET_LINKS.includes(res.category)) await lineSaveLinks(env, token, res, { deps, d, wCreate, savedTo, lines, failed }).catch(() => failed.add(DOC_LINKS[res.category].label))
  // (v1.0.2908) 💸 ไฟแนนซ์โอนค่ารถแล้ว → ลงในใบจอง (เจ้าของ/ผู้จัดการเท่านั้น)
  if (res.category === 'finance_payout' && res.cars?.length) {
    const fp = await runQuery(env, token, 'bookings', null, null, 5000, FIN_PAY_FIELDS).then(l => finPayPlan(res.cars, l), () => null)
    if (!fp) failed.add('ยอดโอนค่ารถ (อ่านใบจองไม่ได้ ลองใหม่)')
    else {
      savedTo.finPay = []
      for (const x of fp.ok) { const p = finPayPatch(x, today); if (await wPatch(env, token, 'bookings', x.b.id, p, now)) savedTo.finPay.push({ id: x.b.id, amount: p.finPaidAmount }) }
      lines.push(...finPayLines(fp))
      if (savedTo.finPay.length) lines.push('', `✅ ลงในใบจองแล้ว ${savedTo.finPay.length} คันว่าไฟแนนซ์โอนค่ารถแล้ว`)
    }
  }
  if (res.category === 'finance_list' && res.cars?.length) {
    const { fl, apps } = await loadFinList(env, token, res.cars, { runQuery, today }).catch(() => ({ fl: { rows: [] }, apps: [] }))
    if (!fl.rows.length) failed.add('ผลไฟแนนซ์ (อ่านข้อมูลในแอปไม่ได้ ลองใหม่)')
    const done = []; savedTo.finList = []
    lines.push(...finListLines(fl))
    for (const x of fl.rows.filter(r => r.state === 'ok')) {
      const { c, plan: fp } = x, u = {}
      if (x.from === 'app') { if (!await wPatch(env, token, 'finance_applications', fp.app.id, fp.data, now)) continue; u.id = fp.app.id; u.before = fp.before }
      const fb = await lineFinBooking(env, token, fp.data.status, { ...fp.app, ...fp.data }, { c, apps, runQuery, today, now })
      if (fb) u.booking = fb.undo; else if (x.from === 'booking') { failed.add(`ผลไฟแนนซ์ ${custName(c)}`); continue }
      const fu = finResultFollowup(fp, c, { today })
      if (fu) u.followupId = await wCreate(env, token, 'followups', { ...fu, salesperson: fu.salesperson || (who.isOwner ? '' : who.name), companyId: c.companyId ?? null }, now) || ''
      savedTo.finList.push(u); done.push(x)
    }
    for (const n of finListNotes(fl, { staff: who.name, now })) { const id = await wCreate(env, token, 'customer_notes', { ...n, via: 'line' }, now); if (id) savedTo.finList.push({ noteId: id }) }
    if (done.length) lines.push('', `✅ ลงผลในแอปแล้ว ${done.length} ราย + นัดโทรให้เซลส์`)
    const told = []
    for (const [s, list] of Object.entries(finListBySeller(done))) if (deps.tellSeller && normSeller(s) !== normSeller(who.name) && await deps.tellSeller(s, `🏦 ผลไฟแนนซ์ลูกค้าของคุณ ${list.length} ราย\n${list.map(t => `• ${t}`).join('\n')}\n(ส่งโดย ${who.name})`).catch(() => false)) told.push(s)
    if (told.length) lines.push(`🔔 แจ้งเซลส์แล้ว: ${told.join(', ')}`)
  }
  if (plan.knowledge) {
    const cat = DOC_CATEGORIES[res.category]
    const content = knowledgeContent(res, { fileName: d.fileName || '', today })
    const title = `${cat.icon} ${res.title}`
    const kbId = await wCreate(env, token, 'kb_articles', { title, cat: 'ai-doc', author: `${who.name} (AI อ่านเอกสาร ทาง LINE)`, views: 0, helpful: 0, updated: now, content, excerpt: (res.summary || content).slice(0, 120), aiDocId: d.id, ...(res.validTo ? { validTo: res.validTo } : {}), companyId: d.companyId || null }, now)
    if (kbId) {
      savedTo.kbId = kbId
      const ok = await indexKb(env, token, kbId, title, content, now, res.validTo || '')
      lines.push(ok ? '🧠 LAMI จำไว้แล้ว — ถาม LAMI หรือถามในแชตนี้ได้เลย' : '🧠 เก็บเข้าคลังความรู้แล้ว (LAMI จะค้นเจอหลังเปิดแอปครั้งถัดไป)')
    }
  }
  let ownerC = null
  if (plan.customer && cust) {
    const c = (await fsGet(env, token, 'customers', cust.id, decode)) || cust
    ownerC = c
    const name = custName(c)
    savedTo.customerId = c.id; savedTo.customerName = name
    const other = otherPersonDoc(res.customer, c) // (v1.0.2701) เอกสารผู้ค้ำ/คู่สมรส
    savedTo.noteId = await wCreate(env, token, 'customer_notes', { customerId: c.id, customer: name, type: 'internal', text: (other ? `👥 เอกสารของ ${other} (ผู้เกี่ยวข้อง ไม่ใช่ตัวลูกค้า)\n` : '') + customerNoteText(res, d.fileName || ''), staff: who.name, time: now, pinned: false, via: 'line', companyId: c.companyId ?? null }, now)
    const patch = {}
    const occ = occupationFromText(res.customer?.occupation || '')
    if (!other && !c.occupation && occ) patch.occupation = occ
    if (!other && !c.monthlyIncome && res.customer?.income > 0) patch.monthlyIncome = Math.round(res.customer.income)
    if (!other && !c.monthlyDebt && res.customer?.debt > 0) patch.monthlyDebt = res.customer.debt
    if (!other && res.customer?.idExpiry && res.customer.idExpiry > String(c.idExpiry || '')) patch.idExpiry = res.customer.idExpiry // (v1.0.2716)
    if (!other && !c.birthDate && res.customer?.birthDate) patch.birthDate = res.customer.birthDate // (v1.0.2640)
    Object.assign(patch, chatCustomerPatch(res.chat, c))
    if (!other) Object.assign(patch, lastNameFill(res.category, res.customer, c) || {}) // (v1.0.2705)
    if (Object.keys(patch).length && await wPatch(env, token, 'customers', c.id, patch, now)) { savedTo.filled = Object.keys(patch); Object.assign(c, patch) }
    lines.push(`🪪 บันทึกในแฟ้ม ${name}${patch.lastName ? ` · เติมนามสกุล ${patch.lastName}` : ''}${patch.occupation ? ` · อาชีพ ${patch.occupation}` : ''}${patch.monthlyIncome ? ` · รายได้ ${patch.monthlyIncome.toLocaleString('en-US')}` : ''}${patch.monthlyDebt ? ` · ผ่อนอยู่เดิม ${patch.monthlyDebt.toLocaleString('en-US')}/เดือน` : ''}${patch.birthDate ? ` · 🎂 ${patch.birthDate.slice(8, 10)}/${patch.birthDate.slice(5, 7)}` : ''}${patch.interestedModel ? ` · รุ่น ${patch.interestedModel}` : ''}${patch.interestedColor ? ` · สี ${patch.interestedColor}` : ''}${patch.budget ? ` · งบ ${Number(patch.budget).toLocaleString('en-US')}` : ''}${patch.temperature ? ` · ${HEAT[patch.temperature] || patch.temperature}` : ''}`)
    if (other) {
      lines.push(otherPersonLine(other, name)); savedTo.other = other
      if (res.category === 'customer_doc') { // (v1.0.2983) ผู้ค้ำคนนี้ยังขาดเอกสารอะไร
        const [ds, as] = await Promise.all([runQuery(env, token, 'ai_documents', 'createdAt', 'DESCENDING', 300, ['category', 'status', 'title', 'savedTo', 'deleted']).catch(() => []), runQuery(env, token, 'finance_applications', null, null, 2000, ['customerId', 'status', 'bank', 'note', 'deleted']).catch(() => [])])
        const gl = guarSavedLine(c.id, other, res, ds, as); if (gl) lines.push(gl)
      }
    }
    // (v1.0.2671) ใบขับขี่ → ติ๊กเช็คใบขับขี่ในนัดทดลองขับที่จะถึง (เหมือนในแอป)
    if (!other && res.customer?.licenseExpiry) {
      const lp = licensePlan(res.customer, c, await runQuery(env, token, 'test_drives', 'date', 'DESCENDING', 300, ['customerId', 'phone', 'date', 'status', 'deleted']).catch(() => []), today)
      if (lp) { savedTo.licTds = lp.tdIds; for (const id of lp.tdIds) await wPatch(env, token, 'test_drives', id, { licenseOk: lp.ok, licenseExpiry: lp.expiry }, now).catch(() => false); lines.push(licenseLine(lp)) }
    }
    // (v1.0.2696) 🚗 ใบขอทดลองขับ → ติ๊กในนัดวันนั้น · ยังไม่มีนัด = ปุ่มลงนัด
    if (res.category === 'testdrive_form' && res.td) {
      const tds = await runQuery(env, token, 'test_drives', 'date', 'DESCENDING', 300, ['customerId', 'phone', 'customerName', 'date', 'time', 'status', 'deleted']).catch(() => null)
      const m = tdFormMatch(res.td, c, tds || [], today)
      const nd = m?.drive || !tds ? null : tdFormDrive(res.td, c, tds, { today, staff: who.name }) // (v1.0.2905) ข้อมูลครบ → ลงนัดให้เลย
      const ndId = nd ? await wCreate(env, token, 'test_drives', { ...nd, companyId: c.companyId ?? null }, now) : null
      if (m?.drive) { if (await wPatch(env, token, 'test_drives', m.drive.id, m.patch, now).catch(() => false)) lines.push(`🚗 แนบใบขอทดลองขับในนัด ${dmy(m.drive.date)}${m.drive.time ? ` ${m.drive.time}` : ''}${res.td.signed ? ' — ลูกค้าเซ็นแล้ว ✓' : ' — ⚠️ ยังไม่เห็นลายเซ็น'}`) }
      else if (ndId) { savedTo.tdNewId = ndId; lines.push(`🚗 ลงนัดทดลองขับ ${nd.model} ${dmy(nd.date)} ${nd.time} แล้ว${nd.formSigned ? ' — ใบขอทดลองขับเซ็นแล้ว ✓' : ''}`) }
      else if (m) { const dd = m.day || today; tdQuick = { label: '🚗 ลงทดลองขับ', text: `นัดทดลองขับ ${String(name).split(/\s+/)[0]} ${dd.slice(8, 10)}/${dd.slice(5, 7)} ${res.td.time || ''}`.trim() }; lines.push(`🚗 ยังไม่มีนัดทดลองขับของ ${name} วันที่ ${dmy(dd)} — แตะ "🚗 ลงทดลองขับ"`) }
    }
    // (v1.0.2874) 📢 ลูกค้าร้องเรียน → หน้าเรื่องร้องเรียน + นัดโทรแก้ไขวันนี้ + บอกเจ้าของ
    if (res.chat?.complaint) {
      const cp = res.chat.complaint
      const rec = complaintRecord(cp, c, { today, rows: await runQuery(env, token, 'complaints', 'createdAt', 'DESCENDING', 300, ['customerId', 'phone', 'category', 'status', 'deleted']).catch(() => []) })
      if (rec?.dup) lines.push('ℹ️ ลูกค้าคนนี้มีเรื่องร้องเรียนแบบนี้เปิดอยู่แล้ว — ไม่เปิดซ้ำ')
      else if (rec) {
        const id = await wCreate(env, token, 'complaints', { ...rec, companyId: c.companyId ?? null }, now)
        if (id) { savedTo.complaintId = id; lines.push(`📢 เปิดเรื่องร้องเรียน "${cp.subject}" แล้ว`) }
        const fu = id && !savedTo.chatFollowupId ? complaintFollowup(cp, c, { today, reply: res.chat.reply, followups: await runQuery(env, token, 'followups', null, null, 30, ['customerId', 'status', 'purpose', 'deleted'], ['customerId', c.id]).catch(() => []) }) : null
        if (fu) { const fid = await wCreate(env, token, 'followups', { ...fu, companyId: c.companyId ?? null }, now); if (fid) { savedTo.chatFollowupId = fid; lines.push(`📅 นัดโทรแก้ไขวันนี้${fu.salesperson ? ` ให้ ${fu.salesperson}` : ''} แล้ว`) } }
        if (id && !who.isOwner && deps.tellOwner) await deps.tellOwner(`📢 ลูกค้าร้องเรียน: ${name} (ส่งโดย ${who.name})\n${complaintLine(cp)}${cp.detail ? `\n${cp.detail}` : ''}`).catch(() => false)
      }
    }
    // (v1.0.2639) แคปแชตที่ลูกค้ายังมีคำถามค้าง → นัดตอบวันนี้
    if (res.chat && !savedTo.chatFollowupId) {
      const fu = chatFollowup(res.chat, c, { today, voice: d.kind === 'audio', followups: await runQuery(env, token, 'followups', null, null, 30, ['customerId', 'status', 'dueDate', 'deleted'], ['customerId', c.id]).catch(() => []) })
      if (fu) { const fid = await wCreate(env, token, 'followups', { ...fu, companyId: c.companyId ?? null }, now); if (fid) { savedTo.chatFollowupId = fid; lines.push(`📅 ${fu.type === 'call' ? 'นัดโทรตามหลังคุย' : 'นัดตอบแชต'}วันนี้${fu.salesperson ? `ให้ ${fu.salesperson} ` : ''}แล้ว (ขึ้นในงานวันนี้)`) } }
    }
    // (v1.0.2731) 📦 ใบส่งมอบมีของค้างส่ง → นัดส่งของอีก 3 วัน
    if (res.category === 'delivery_form' && res.booking && !savedTo.chatFollowupId) {
      const fu = owedFollowup(res.booking, c, { today, followups: await runQuery(env, token, 'followups', null, null, 30, ['customerId', 'status', 'dueDate', 'purpose', 'deleted'], ['customerId', c.id]).catch(() => []) })
      if (fu) { const fid = await wCreate(env, token, 'followups', { ...fu, companyId: c.companyId ?? null }, now); if (fid) { savedTo.chatFollowupId = fid; lines.push(`📅 นัดส่งของค้าง (${res.booking.owed.join(', ')}) วันที่ ${dmy(fu.dueDate)}${fu.salesperson ? ` ให้ ${fu.salesperson}` : ''} แล้ว`) } }
    }
    // (v1.0.2734) ⭐ แบบประเมินกระดาษ → csat · คะแนนต่ำบอกเจ้าของ
    if (res.category === 'csat_form' && res.survey) {
      const rec = csatRecord(res.survey, c, { today, rows: await runQuery(env, token, 'csat', null, null, 20, ['customerId', 'date', 'deleted'], ['customerId', c.id]).catch(() => []) })
      if (rec?.dup) lines.push('ℹ️ มีผลประเมินของลูกค้าคนนี้วันเดียวกันแล้ว — ไม่บันทึกซ้ำ')
      else if (rec) {
        const sid = await wCreate(env, token, 'csat', { ...rec, companyId: c.companyId ?? null }, now)
        if (sid) { savedTo.csatId = sid; lines.push(`⭐ บันทึกผลความพึงพอใจ ${rec.csat}/5 แล้ว`) }
        const fu = sid && rec.low && !savedTo.chatFollowupId ? csatFollowup(res.survey, c, { today, followups: await runQuery(env, token, 'followups', null, null, 30, ['customerId', 'status', 'purpose', 'deleted'], ['customerId', c.id]).catch(() => []) }) : null
        if (fu) { const fid = await wCreate(env, token, 'followups', { ...fu, companyId: c.companyId ?? null }, now); if (fid) { savedTo.chatFollowupId = fid; lines.push(`📅 นัดโทรแก้ไขวันนี้${fu.salesperson ? ` ให้ ${fu.salesperson}` : ''} แล้ว`) } }
        if (sid && rec.low && !who.isOwner && deps.tellOwner) { if (await deps.tellOwner(`⚠️ ลูกค้าให้คะแนนต่ำ ${rec.csat}/5: ${name} (ส่งโดย ${who.name})\n${surveyLine(res.survey)}\nโทรขอโทษ/แก้ไขก่อนลูกค้ารีวิวออนไลน์ครับ`).catch(() => false)) lines.push('🔔 คะแนนต่ำ — แจ้งเจ้าของแล้ว') }
      }
    }
    if (res.car) {
      const tp = tradeInPlan(res.car, c, await runQuery(env, token, 'trade_ins', null, null, 1000, ['customer', 'customerId', 'oldCar', 'plate', 'mileage', 'status', 'date', 'offerPrice', 'marketPrice', 'outstandingLoan', 'payoffUntil', 'grade', 'deleted']).catch(() => []), { today, by: who.name })
      if (tp?.create) { const tid = await wCreate(env, token, 'trade_ins', { ...tp.create, companyId: c.companyId ?? null }, now); if (tid) { savedTo.tradeInId = tid; lines.push(tp.create.offerPrice ? `🔄 เพิ่มรถเทิร์น ${tp.create.oldCar} · เสนอรับซื้อ ${Number(tp.create.offerPrice).toLocaleString('en-US')} บาท` : `🔄 เพิ่มรถเทิร์น ${tp.create.oldCar} (รอประเมิน) — ประเมินแล้วพิมพ์ เช่น "รถเทิร์น ${String(name).split(/\s+/)[0]} 3 แสน"`) } }
      if (tp?.info) lines.push(tp.info)
      if (tp?.note) lines.push(tp.note)
      if (tp?.id && Object.keys(tp.patch).length && await wPatch(env, token, 'trade_ins', tp.id, tp.patch, now)) lines.push(tp.offered ? `🔄 ได้ราคารถเทิร์นแล้ว: เสนอรับซื้อ ${Number(tp.patch.offerPrice).toLocaleString('en-US')} บาท — บอกลูกค้า/ใส่ในใบเสนอราคาได้เลย` : '🔄 เติมข้อมูลรถเทิร์นที่มีอยู่แล้ว')
    }
    // (v1.0.2532) 🏦 หนังสือแจ้งผลไฟแนนซ์ → ใบยื่นไฟแนนซ์ของลูกค้าคนนี้ (ธนาคารเดียวกัน) + ข้อความแจ้งลูกค้าเป็นกล่องแยก
    if (res.finance) {
      const apps = await runQuery(env, token, 'finance_applications', null, null, 1500, ['custName', 'phone', 'customerId', 'bank', 'status', 'submittedDate', 'note', 'loanAmount', 'monthlyPayment', 'tenure', 'rate', 'downPayment', 'bookingId', 'vehicle', 'deleted']).catch(() => [])
      const fp = finResultPlan(res.finance, c, apps, { today })
      const first = String(name).split(/\s+/)[0]
      if (fp?.app && await wPatch(env, token, 'finance_applications', fp.app.id, fp.data, now)) {
        savedTo.finResult = { id: fp.app.id, before: fp.before }
        const dn = finResultDone(fp, c)
        lines.push(dn.line)
        const fb = await lineFinBooking(env, token, fp.data.status, { ...fp.app, ...fp.data }, { c, apps, runQuery, today, now })
        if (fb) { savedTo.finResult.booking = fb.undo; lines.push(fb.line) }
        if (fp.result === 'approved') lines.push(`👉 ขั้นต่อไป: ${fp.stage === 'po' ? `เตรียมรถ แล้วนัด${first}รับรถ` : fp.stage ? 'ตามใบสั่งซื้อ (PO) จากไฟแนนซ์ แล้วเตรียมรถ' : `นัด${first}เซ็นสัญญาไฟแนนซ์`}${fp.app.bookingId ? '' : ' · ยังไม่มีใบจองในใบยื่นนี้ — ทำใบจองให้ด้วย'}`)
        if (fp.result === 'rejected') {
          const banks = await runQuery(env, token, 'finance_banks', null, null, 50, null).then(r => r.filter(b => b && !b.deleted)).catch(() => [])
          lines.push(finRetryHint(first, fp.app.bank || res.finance.bank, banks, apps, fp.app))
          const nb = finNextBanks(fp.app.bank || res.finance.bank, banks, apps, fp.app)[0]
          if (nb) finRetryQuick = { label: `🏦 ยื่น ${nb.n}`.slice(0, 20), text: `ยื่นไฟแนนซ์ ${String(c.phone || '').replace(/\D/g, '') || first} ${nb.n}`.slice(0, 300) }
        }
        if (dn.copy) finCopy = dn.copy
        // (v1.0.2534) นัดโทรวันนี้ให้เซลส์ผู้ดูแล (ขึ้นในงานวันนี้)
        const fu = finResultFollowup(fp, c, { today })
        if (fu) { const fid = await wCreate(env, token, 'followups', { ...fu, salesperson: fu.salesperson || (who.isOwner ? '' : who.name), companyId: c.companyId ?? null }, now); if (fid) { savedTo.finResult.followupId = fid; lines.push(`📅 นัดโทรวันนี้ให้${fu.salesperson || (!who.isOwner && who.name) ? ` ${fu.salesperson || who.name} ` : ''}แล้ว`) } }
      } else if (fp && !fp.app) {
        // (v1.0.2841) ไม่มีใบยื่นในแอป แต่มีใบจองเปิดอยู่ → ลงผลในใบจอง
        const bp = finPlanFromBooking(res.finance, c, await runQuery(env, token, 'bookings', null, null, 5000, [...FIN_BOOKING_FIELDS, 'down', 'installments', 'interestRate', 'monthly', 'salesName']).catch(() => []), { today })
        if (bp) {
          const dn = finResultDone(bp, c), fb = await lineFinBooking(env, token, bp.data.status, { ...bp.app, ...bp.data }, { c, apps, runQuery, today, now })
          savedTo.finResult = fb ? { booking: fb.undo } : {}
          lines.push(dn.line); if (fb) lines.push(fb.line)
          if (dn.copy) finCopy = dn.copy
          const fu = finResultFollowup(bp, c, { today })
          if (fu) { const fid = await wCreate(env, token, 'followups', { ...fu, salesperson: fu.salesperson || (who.isOwner ? '' : who.name), companyId: c.companyId ?? null }, now); if (fid) { savedTo.finResult.followupId = fid; lines.push('📅 นัดโทรวันนี้แล้ว (ขึ้นในงานวันนี้)') } }
        } else {
          savedTo.finAns = { bank: res.finance.bank || '', result: fp.result }
          if (fp.result === 'approved') savedTo.waitBk = { finance: res.finance } // ใบจองเข้าแอปทีหลัง → ลงผลให้เอง (waitingDocs.js)
          lines.push(`ℹ️ ยังไม่มีใบยื่นไฟแนนซ์${res.finance.bank ? ` ${res.finance.bank}` : ''} ของ ${name} ในแอป — เก็บผลไว้ในแฟ้มแล้ว (เปิดใบยื่น: "ยื่นไฟแนนซ์ ${first}${res.finance.bank ? ` ${res.finance.bank}` : ''}")`)
          // (v1.0.2966) ข้อความแจ้งลูกค้า + นัดโทรวันนี้ แม้ไม่มีใบยื่น/ใบจองในแอป
          const vp = finPlanFromCustomer(res.finance, c, { today })
          if (vp) {
            const copy = finResultDone(vp, c).copy; if (copy) finCopy = copy
            const fu = finResultFollowup(vp, c, { today })
            if (fu) { const fid = await wCreate(env, token, 'followups', { ...fu, salesperson: fu.salesperson || (who.isOwner ? '' : who.name), companyId: c.companyId ?? null }, now); if (fid) { savedTo.finResult = { followupId: fid }; lines.push('📅 นัดโทรวันนี้แล้ว (ขึ้นในงานวันนี้)') } }
          }
        }
      }
    }
    // (v1.0.2645) 📄 ใบเสนอของร้านเราที่ทำนอกแอป → รายการใบเสนอราคา
    if (res.quote) {
      const qs = await runQuery(env, token, 'quotations', 'createdDate', 'DESCENDING', 1500, ['customerId', 'phone', 'model', 'basePrice', 'createdDate', 'deleted', 'status', 'bookingId']).catch(() => [])
      const qr = ownQuoteRecord(res.quote, c, { today, sales: who.isOwner ? '' : who.name, quotes: qs, fileName: d.fileName || '' })
      if (qr?.accept) { if (await wPatch(env, token, 'quotations', qr.dup.id, qr.accept, now)) lines.push(`✍️ ลูกค้าเซ็นยอมรับแล้ว — ใบเสนอของ ${name} เปลี่ยนเป็น "ตกลงแล้ว" รอทำใบจอง`) }
      else if (qr?.record) { const qid = await wCreate(env, token, 'quotations', { ...qr.record, companyId: c.companyId ?? null }, now); if (qid) { const back = unlostPatch(c, now); if (back.revivedAt && await wPatch(env, token, 'customers', c.id, back, now).catch(() => false)) lines.push(REVIVED_LINE); savedTo.quoteId = qid; lines.push(`📄 เพิ่มในรายการใบเสนอราคาแล้ว (${qr.record.status === 'accepted' ? 'ลูกค้าเซ็นยอมรับแล้ว · ' : ''}ใช้ได้ถึง ${dmy(qr.record.validUntil)}) — ระบบเตือนให้ตามต่อเอง`) } }
      else if (qr?.dup) lines.push(`📄 มีใบเสนอรุ่นนี้ของ ${name} ในแอปแล้ว — ไม่เพิ่มซ้ำ`)
    }
    // (v1.0.2536) 🛡️ กรมธรรม์ → รายการต่อประกัน
    if (res.insurance) {
      if (res.insurance.isQuote) { // (v1.0.2938)
        const rows = offersFromInsurance(res.insurance), olds = rows.length ? await runQuery(env, token, 'insurance_proposals', null, null, 1000).catch(() => []) : []
        for (const x of rows.filter(x => !olds.some(o => !o.deleted && sameOffer(x, o) && Number(o.premium) === x.premium))) { const id = await wCreate(env, token, 'insurance_proposals', { ...offerDoc(x, today), source: 'ai-doc' }, now); if (id) (savedTo.links = savedTo.links || []).push({ col: 'insurance_proposals', id }) }
        if (rows.length) lines.push(`🛡️ ทีมถามเบี้ยรุ่นนี้ได้แล้ว: "เบี้ยประกัน ${res.insurance.model}"`)
      }
      const ins = await runQuery(env, token, 'insurance_renewals', null, null, 3000, ['policyNo', 'vehiclePlate', 'type', 'expiryDate', 'startDate', 'customerId', 'premium', 'insurer', 'status', 'deleted']).catch(() => [])
      const ip = insurancePlan(res.insurance, c, ins, { by: who.isOwner ? '' : who.name })
      if (ip?.create) { const iid = await wCreate(env, token, 'insurance_renewals', { ...ip.create, companyId: c.companyId ?? null }, now); if (iid) { savedTo.insId = iid; const rt = renewalCopy({ customerName: name, ...ip.create }, today); if (rt && !finCopy) finCopy = rt; lines.push(`🛡️ เพิ่มในรายการต่อประกันแล้ว (หมด ${dmy(ip.create.expiryDate)} — ระบบเตือนก่อนหมด)`) } }
      else if (ip?.patch && await wPatch(env, token, 'insurance_renewals', ip.id, ip.patch, now)) { savedTo.insPatch = { id: ip.id, before: ip.before }; lines.push(`🛡️ อัปเดตรายการต่อประกันเดิมเป็นปีใหม่ (หมด ${dmy(ip.patch.expiryDate)})`) }
      else if (ip?.same) lines.push('🛡️ มีกรมธรรม์นี้ในรายการต่อประกันอยู่แล้ว')
    }
    // (v1.0.2533) 💸 สลิปโอนเงินจอง/ดาวน์ → ใบจองของลูกค้าคนนี้ขึ้นคิว "รอการเงินยืนยัน" (หน้า การเงิน → คืนเงิน/ตรวจยอด)
    if (res.slip) {
      const bks = await runQuery(env, token, 'bookings', null, null, 5000, ['custName', 'customerId', 'phone', 'custPhone', 'bookingNo', 'status', 'bookingDeposit', 'down', 'price', 'financeAmount', 'financeCo', 'finStatus', 'sale', 'rightsOnly', 'paymentVerifyStatus', 'paymentVerifyRequestedAt', 'paymentSlip', 'slipsWait', 'paidSlips', 'payReject', 'refundStatus', 'refundAmount', 'refundedAt', 'refundedBy', 'depositRefunded', 'deleted']).catch(() => [])
      const rf = slipRefundPlan(res.slip, c, bks, { today, by: who.name }) // (v1.0.2843) สลิปคืนเงินให้ลูกค้า
      const sp = rf ? null : slipBookingPlan(res.slip, c, bks, { today })
      if (rf) {
        const ok = !!rf.booking && who.isOwner && await wPatch(env, token, 'bookings', rf.booking.id, rf.patch, now)
        if (ok) savedTo.slip = { id: rf.booking.id, before: rf.before }
        lines.push(slipRefundLine(rf, ok, name))
      } else if (sp?.booking && await wPatch(env, token, 'bookings', sp.booking.id, sp.data, now)) { savedTo.slip = { id: sp.booking.id, before: sp.before, slip: sp.data.paymentSlip }; lines.push(`${slipDoneLine(sp, name)} — การเงินเห็นในคิวตรวจยอดในแอป`) }
      else if (sp?.verified) lines.push(`ℹ️ การเงินยืนยันยอดโอนใบจองของ ${name} ไปแล้ว — เก็บสลิปไว้ในแฟ้ม`)
      else if (sp?.many) lines.push(`ℹ️ ${name} มีหลายใบจองและยอดไม่ตรงใบไหน — เปิดใบจองในแอปแล้วกด 💸 แจ้งการเงินตรวจยอด`)
      else if (sp && !sp.booking) { savedTo.waitBk = { slip: res.slip }; lines.push(`ℹ️ ยังไม่พบใบจองของ ${name} ในแอป — เก็บสลิปไว้แล้ว พอใบจองเข้าแอป (ซิงก์ Google Sheet) จะส่งให้การเงินตรวจให้เอง`) }
    }
    const said = res.category === 'customer_doc' && !other ? finDocSaid(res.customer, today) : ''
    if (said && finDocsGot) {
      const t = await finDocsGot(env, token, c, { said }).catch(() => '')
      if (/^✅/.test(t)) { savedTo.finTick = said; lines.push(...t.split('\n').slice(0, 3)) }
      // (v1.0.2710) ยังไม่มีใบยื่นไฟแนนซ์ → บอกว่าได้อะไรแล้ว/ยังขาดอะไร (รวมไฟล์นี้) + ปุ่มเปิดใบยื่น
      else if (/ยังไม่มีใบยื่นไฟแนนซ์/.test(t)) {
        const earlier = await runQuery(env, token, 'ai_documents', null, null, 50, ['category', 'title', 'summary', 'status', 'savedTo', 'deleted'], ['savedTo.customerId', c.id]).catch(() => [])
        const al = aiDocsHaveLines(c, [...earlier.filter(x => x.id !== d.id), { id: d.id, category: 'customer_doc', status: 'saved', savedTo: { customerId: c.id }, title: res.title, summary: res.summary }])
        if (al.length) {
          lines.push(...al.slice(0, 2))
          const first = String(c.firstName || name).split(/\s+/)[0]
          finQuick = { label: '🏦 เปิดใบยื่นไฟแนนซ์', text: `ยื่นไฟแนนซ์ ${first}` }
        }
      }
    }
    // (v1.0.2648) สลิปเงินเดือน/Statement → ผ่อนไหวไหม
    if (res.category === 'customer_doc' && !other && (res.customer?.income > 0 || res.customer?.debt > 0)) {
      const qs = await runQuery(env, token, 'quotations', 'createdDate', 'DESCENDING', 800, ['customerId', 'phone', 'finalPrice', 'downPayment', 'term', 'rate', 'vehicleLabel', 'brand', 'model', 'createdDate', 'status', 'deleted']).catch(() => [])
      const t = affordForDoc(res, c, qs, { today })
      if (t) lines.push(...t.split('\n'))
    }
  }
  // (v1.0.2638) แฟ้มของเซลส์คนอื่น → แจ้งเซลส์ผู้ดูแลทาง LINE/แอป
  if (ownerC && deps.tellSeller) {
    const on = docOwnerNotice(res, ownerC, who.isOwner ? 'เจ้าของ' : who.name, { lines })
    if (on && await deps.tellSeller(on.names[0], `${on.title}\n${on.body}`, on).catch(() => false)) lines.push(`🔔 แจ้ง ${on.names[0]} (ผู้ดูแลลูกค้า) แล้ว`)
  }
  // (v1.0.2515) 👥 รายชื่อจากใบลงทะเบียน/นามบัตร → ลีดใหม่ทีละคน ผ่านตัวเพิ่มลีดเดิมของ LINE (กันซ้ำ + นัดติดตามให้)
  if (plan.leads && deps.addLead) {
    let added = 0, dup = 0, fail = 0
    // (v1.0.2646) ใบลงทะเบียนที่บูธ → ผูกกับงาน/บูธที่จัดอยู่ (คนส่งอยู่บูธวันนี้ หรือมีงานเดียว)
    const lsrc = DOC_LINKS[res.category]?.leadSource || '' // (v1.0.2953) ใบแนะนำเพื่อน
    const evs = lsrc ? [] : eventsForLeadTag(await runQuery(env, token, 'marketing_events', 'startDate', 'DESCENDING', 60, ['title', 'type', 'startDate', 'endDate', 'days', 'status', 'deleted', 'shifts', 'staff']).catch(() => []), today)
    const ev = evs.find(e => onBoothToday(e, who.isOwner ? leadTo : who.name, today)) || (evs.length === 1 ? evs[0] : null)
    for (const x of (res.leads || []).slice(0, 50)) {
      const t = leadLineCommand(x)
      if (!t) continue
      const out = await deps.addLead(env, token, t, who.isOwner ? leadTo : who.name, ev ? { event: { id: ev.id, title: ev.title || '' } } : lsrc ? { from: { source: lsrc, note: x.note || '' } } : {}).catch(() => '⚠️')
      if (/มีอยู่แล้ว/.test(out)) dup++; else if (/^⚠️|✍️/.test(out)) fail++; else added++
    }
    // (v1.0.2876) 📒 สมุดติดตาม: คนที่มีอยู่แล้ว → จดผลคุย + นัดตามวันที่เขียน
    if ((res.leads || []).some(x => x.note || x.next)) {
      const same = (a, b) => String(a || '').replace(/\s+/g, '') === String(b || '').replace(/\s+/g, '')
      const custs = await runQuery(env, token, 'customers', 'createdAt', 'DESCENDING', 3000, ['firstName', 'lastName', 'nickname', 'phone', 'lineId', 'assignedTo', 'interestedModel', 'companyId', 'createdAt', 'deleted']).catch(() => [])
      const log = followLogPlan(res.leads, custs, { today, can: c => who.isOwner || !c.assignedTo || same(c.assignedTo, who.name) })
      const pend = log.hits.some(h => h.next) ? await runQuery(env, token, 'followups', null, null, 5000, ['customerId', 'status', 'dueDate', 'deleted']).catch(() => []) : []
      savedTo.logNotes = []; savedTo.logFus = []
      for (const h of log.hits) {
        const isNew = Date.parse(now) - Date.parse(h.c.createdAt) < 5 * 60e3, text = isNew ? '' : followLogNote(h), t = followLogTask(h, { today, followups: pend }), companyId = h.c.companyId ?? null
        if (text) { const id = await wCreate(env, token, 'customer_notes', { customerId: h.c.id, customer: [h.c.firstName, h.c.lastName].filter(Boolean).join(' '), type: 'internal', text, staff: who.name, time: now, pinned: false, via: 'line', companyId }, now); if (id) savedTo.logNotes.push(id) }
        if (t) { const id = await wCreate(env, token, 'followups', { ...t, salesperson: t.salesperson || (who.isOwner ? '' : who.name), companyId }, now); if (id) savedTo.logFus.push(id) }
      }
      if (savedTo.logNotes.length || savedTo.logFus.length) lines.push(`📒 ${[savedTo.logNotes.length && `จดผลคุยลงแฟ้มลูกค้าเดิม ${savedTo.logNotes.length} คน`, savedTo.logFus.length && `นัดติดตามตามวันที่เขียน ${savedTo.logFus.length} นัด`].filter(Boolean).join(' · ')}`)
      if (log.unknown.length) lines.push(`❓ ไม่มีเบอร์และหาในระบบไม่เจอ: ${log.unknown.slice(0, 6).join(', ')}`)
    }
    lines.push(`👥 เพิ่มลีดใหม่ ${added} คน${dup ? ` · มีอยู่แล้ว ${dup} คน (ไม่เพิ่มซ้ำ)` : ''}${fail ? ` · เพิ่มไม่ได้ ${fail} คน` : ''}${who.isOwner ? (leadTo ? ` — ผู้ดูแล ${leadTo} (นัดติดตามให้แล้ว)` : ' — ยังไม่มีผู้ดูแล แจกงานในแอปได้ หรือพิมพ์ "บันทึกเอกสาร <รหัส> ให้ <ชื่อเซลส์>" ตอนบันทึก') : ''}`)
  }
  if (failed.size) lines.push(`⚠️ บันทึกไม่สำเร็จ: ${[...failed].join(' · ')} — เปิดหน้า 📥 โยนเอกสารให้ AI ในแอป กดยกเลิกแล้วส่งใหม่`)
  if (!lines.length) lines.push('📚 เก็บสรุปไว้ในประวัติเอกสาร (หน้า 📥 โยนเอกสารให้ AI) แล้ว')
  if (isLooseDoc(d.category, savedTo)) lines.push(`👤 ยังไม่รู้ว่าเป็นของลูกค้าคนไหน — พิมพ์ "บันทึกเอกสาร ${d.code} ของ <ชื่อหรือเบอร์>" ภายใน ${PENDING_DAYS} วัน ระบบลงข้อมูลให้ครบทุกที่`)
  await wPatch(env, token, 'ai_documents', d.id, { status: 'saved', savedTo, pending: isLooseDoc(d.category, savedTo) && !failed.size ? d.pending : null, closeList }, now)
  // (v1.0.2921) 📄 รถเทิร์น/ทดลองขับ/เอกสารลูกค้า → แตะเดียวออกใบเสนอราคา (มีใบจองค้างอยู่แล้ว = ไม่ชวน)
  let qtQuick = null
  if (savedTo.customerId && !savedTo.other && QUOTE_NEXT_CATS.includes(res.category)) {
    const [c, quotes, tradeIns, bks] = await Promise.all([
      fsGet(env, token, 'customers', savedTo.customerId, decode),
      runQuery(env, token, 'quotations', 'createdDate', 'DESCENDING', 1500, ['customerId', 'customerName', 'phone', 'status', 'brand', 'model', 'variant', 'tradeIn', 'createdDate', 'createdAt', 'bookingId', 'deleted']),
      runQuery(env, token, 'trade_ins', null, null, 1000, ['customer', 'customerId', 'oldCar', 'offerPrice', 'outstandingLoan', 'status', 'date', 'deleted']),
      runQuery(env, token, 'bookings', null, null, 5000, ['customerId', 'phone', 'custPhone', 'status', 'rightsOnly', 'deleted']),
    ]).catch(() => [])
    const nx = c ? docQuoteNext(res, { ...c, id: savedTo.customerId }, { quotes, tradeIns, booked: openBookingsOf({ customerId: savedTo.customerId, phone: c.phone }, bks).length > 0, today }) : null
    if (nx?.line) qtQuick = { label: nx.kind === 'redo' ? '📄 ใบเสนอหักเทิร์น' : '📄 ออกใบเสนอ', text: nx.line }
  }
  // (v1.0.2924) ผลไม่ผ่านแต่ไม่มีใบยื่นในแอป ก็ชวนยื่นธนาคารถัดไป
  if (!finRetryQuick && res.finance?.result === 'rejected' && savedTo.customerId && !savedTo.other) {
    const [c, banks] = await Promise.all([fsGet(env, token, 'customers', savedTo.customerId, decode), runQuery(env, token, 'finance_banks', null, null, 50, ['name', 'deleted'])]).catch(() => [])
    const nb = c ? finNextBanks(res.finance.bank || '', banks || [])[0] : null
    if (nb) finRetryQuick = { label: `🏦 ยื่น ${nb.n}`.slice(0, 20), text: `ยื่นไฟแนนซ์ ${String(c.phone || '').replace(/\D/g, '') || String(c.firstName || '').split(/\s+/)[0]} ${nb.n}`.slice(0, 300) }
  }
  const quick = [tdQuick, finQuick, finRetryQuick, qtQuick].filter(Boolean)
  // (v1.0.2976) ยังไม่รู้ว่าเป็นของใคร → ปุ่มลูกค้าที่เพิ่งส่งเอกสารไปใน 3 วันนี้ แตะเดียวจบ
  if (isLooseDoc(d.category, savedTo) && d.byName) {
    const docs = await runQuery(env, token, 'ai_documents', 'createdAt', 'DESCENDING', 100, ['byName', 'savedTo', 'createdAt', 'deleted']).catch(() => [])
    quick.push(...recentDocCustomers(docs, { by: d.byName }).map(c => ({ label: [...`👤 ${c.name}`].slice(0, 20).join(''), text: `บันทึกเอกสาร ${d.code} ของ ${c.name}`.slice(0, 300) })))
  }
  if (closeList.length) {
    lines.push('', `🔁 มีแคมเปญเดิม ${closeList.length} รายการที่รอบใหม่นี้มาแทน:`, ...closeList.map(x => `- ${x.title} (จะสิ้นสุด ${dmy(x.end)})`), '👉 แตะ "🔁 ปิดโปรเดิม" ให้เซลส์เห็นเฉพาะรอบใหม่')
    quick.push({ label: '🔁 ปิดโปรเดิม', text: `ปิดโปรเดิม ${cmd.code}` })
  }
  // (v1.0.2509) เจ้าของบันทึกโปร/เรท/ราคาใหม่ → แตะเดียวประกาศให้ทีมขายรู้ (ใช้คำสั่ง "ประกาศ" เดิม)
  const ann = who.isOwner ? announceDraft(res) : ''
  if (ann) { lines.push('', '📢 แตะ "📢 ประกาศทีมขาย" ให้เซลส์รู้โปรนี้ทาง LINE/แอป'); quick.push({ label: '📢 ประกาศทีมขาย', text: ann }) }
  { // (v1.0.2968) ปุ่มถามต่อของเอกสารแต่ละแบบ
    const na = failed.size ? null : docNextAsk(d.category, savedTo.customerId && !savedTo.other && !quick.length ? savedTo.customerName : '', { boss: !!who.isOwner })
    if (na && quick.length < 4) quick.push(na)
  }
  lines.push('', '↩️ ยกเลิกได้ในแอป หน้า 📥 โยนเอกสารให้ AI')
  return { text: `${failed.size ? '⚠️ บันทึกได้บางส่วน' : '✅ บันทึกแล้ว'}: ${res.title}\n${lines.join('\n')}${finCopy ? `${SPLIT}💬 ${promoBox ? 'ข้อความโปรส่งลูกค้า' : 'ข้อความแจ้งลูกค้า'} (กดค้างที่กล่องถัดไป → คัดลอก)${SPLIT}${finCopy}` : ''}`, quick }
}

// ข้อความประกาศสั้น (ข้อความปุ่ม LINE ได้ไม่เกิน 300 ตัวอักษร) — ใช้คำสั่ง "ประกาศ ทีมขาย …" ที่มีอยู่แล้ว
export function announceDraft(res = {}) {
  const note = announceNote(res, 300 - 'ประกาศ ทีมขาย '.length)
  return note ? `ประกาศ ทีมขาย ${note}` : ''
}
