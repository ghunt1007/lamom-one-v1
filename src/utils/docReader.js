import { vinK, vinOdd, vinNear } from './vin.js'
import { stripTitle } from '../../workers/greetName.js'
import { ratesFromPays, knownRate, quoteRate } from './installment.js'
import { shortLoan, shortLoanLine } from './shortLoan.js'
import { withdrawNoteLine } from './withdrawDoc.js'
import { bookingColor, bookingDiscount } from './bookingFields.js'
import { dmy } from './format.js'
import { cellText } from './cellText.js'
import { matchCustomers, customerFullName } from './customerPick.js'
import { supersededBy, dayBefore, programsForCar, carSummary, CUSTOMER_TYPES, bestRates } from './salesPrograms.js'
import { occupationFromText, idExpired, idExpiryLine, pickFinApp, matchBankOption, finApprovedText, finRejectedText, finSignedText } from './finDocList.js'
import { campaignLeads } from './campaignLeads.js'
import { modelMatches } from './salesAi.js'
import { VEHICLES } from '../data/vehicleList.js'
import { interestFields, carWanted } from './carWanted.js'
// (v1.0.2505) 📥 โยนเอกสารให้ AI — ฟังก์ชันล้วน (ไม่แตะ db/ไม่เรียก AI) ใช้กับหน้า /ai/doc-reader
// โยนรูป / PDF / Excel / Word / PowerPoint / CSV / ข้อความ → แปลงเป็นสิ่งที่ AI อ่านได้ → AI แยกประเภท + สรุป + ดึงข้อมูล
// → ผู้ใช้แตะ ✅ บันทึก ครั้งเดียว: แคมเปญ/ดอกเบี้ย เข้าศูนย์แคมเปญ (sales_programs) · ความรู้เข้าคลังความรู้ที่ LAMI ใช้ตอบ (kb_articles)
// · เอกสารลูกค้าบันทึกในแฟ้มลูกค้า + ติ๊กเอกสารไฟแนนซ์ให้
// แก้ประเภทเอกสาร: แก้ DOC_CATEGORIES ด้านล่าง (และคำอธิบายใน DOC_READER_PROMPT ให้ตรงกัน)

export const DOC_CATEGORIES = {
  campaign:     { icon: '🎁', label: 'แคมเปญ / โปรโมชั่น', to: 'ศูนย์แคมเปญ + คลังความรู้ LAMI' },
  finance_rate: { icon: '🏦', label: 'ตารางดอกเบี้ยไฟแนนซ์', to: 'ศูนย์แคมเปญ (ดอกเบี้ย) + คลังความรู้ LAMI' },
  customer_doc: { icon: '🪪', label: 'เอกสารลูกค้า', to: 'แฟ้มลูกค้า + เอกสารไฟแนนซ์' },
  price_list:   { icon: '🏷️', label: 'ราคา / สเปครถ', to: 'คลังความรู้ LAMI + เทียบ/อัปเดตราคารถในแอป' },
  accessory_list: { icon: '🧩', label: 'ราคาของแต่ง / อุปกรณ์เสริม', to: 'คลังความรู้ LAMI + เทียบ/อัปเดตรายการของแต่งในแอป' },
  knowledge:    { icon: '📘', label: 'ประกาศ / คู่มือ / ความรู้', to: 'คลังความรู้ LAMI' },
  own_quote:    { icon: '📄', label: 'ใบเสนอราคาของร้านเรา (ทำนอกแอป)', to: 'แฟ้มลูกค้า + รายการใบเสนอราคา (ตามต่อ/เตือนโปรหมด)' },
  rival_quote:  { icon: '🥊', label: 'ใบเสนอราคาร้านอื่น', to: 'แฟ้มลูกค้า + เทียบโปรของเรา' },
  rival_promo:  { icon: '📢', label: 'โปรของคู่แข่ง (ยี่ห้อ/ร้านอื่น)', to: 'คลังความรู้ LAMI (ไม่เข้าศูนย์แคมเปญ)' },
  booking_form: { icon: '📝', label: 'ใบจอง / สัญญาจอง (กระดาษ)', to: 'เทียบกับใบจองในแอป + แฟ้มลูกค้า' },
  delivery_form: { icon: '📦', label: 'ใบส่งมอบรถ / ใบรับรถ (ลูกค้าเซ็น)', to: 'เทียบใบจองในแอป (ปิดส่งมอบ/เลขตัวถัง/ป้าย) + แฟ้มลูกค้า' },
  withdraw_form: { icon: '📤', label: 'ใบขอยกเลิก / ถอนจอง (ลูกค้าเซ็น)', to: 'เทียบใบจองในแอป + เติมฟอร์มถอนจอง/คืนเงิน + แฟ้มลูกค้า' },
  testdrive_form: { icon: '🚗', label: 'ใบขอทดลองขับ / ใบยินยอม (กระดาษ)', to: 'นัดทดลองขับ + แฟ้มลูกค้า' },
  trade_in:     { icon: '🔄', label: 'เล่มทะเบียน / รถเทิร์น', to: 'แฟ้มลูกค้า + รายการรถเทิร์น' },
  finance_result: { icon: '🏦', label: 'ผลพิจารณาไฟแนนซ์ (อนุมัติ/ไม่ผ่าน)', to: 'แฟ้มลูกค้า + อัปเดตใบยื่นไฟแนนซ์' },
  finance_list: { icon: '🏦', label: 'สรุปผลไฟแนนซ์หลายราย', to: 'ลงผลในใบยื่น/ใบจองทุกราย + นัดโทร + แจ้งเซลส์' },
  finance_payout: { icon: '💸', label: 'ใบแจ้งโอนเงินค่ารถจากไฟแนนซ์', to: 'ลงในใบจองว่าไฟแนนซ์โอนค่ารถแล้ว' },
  payment_slip: { icon: '💸', label: 'สลิปโอนเงิน (เงินจอง/ดาวน์)', to: 'แฟ้มลูกค้า + แจ้งการเงินตรวจยอดในใบจอง' },
  insurance_policy: { icon: '🛡️', label: 'กรมธรรม์ / ตารางประกันรถ', to: 'แฟ้มลูกค้า + รายการต่อประกัน (เตือนก่อนหมด)' },
  csat_form:    { icon: '⭐', label: 'แบบประเมินความพึงพอใจ (กระดาษ)', to: 'หน้าความพึงพอใจ CSAT + แฟ้มลูกค้า (คะแนนต่ำแจ้งผู้จัดการ)' },
  chat_capture: { icon: '💬', label: 'แคปแชตลูกค้า', to: 'แฟ้มลูกค้า (สรุปความต้องการ) + ร่างข้อความตอบ' },
  lead_list:    { icon: '👥', label: 'รายชื่อลูกค้า / นามบัตร / สมุดติดตาม', to: 'เพิ่มเป็นลีด (ไม่ซ้ำ) + จดผลคุยและนัดของคนที่มีอยู่แล้ว' },
  delivery_plan: { icon: '🗓️', label: 'ตารางนัดส่งมอบรถ (หลายคัน)', to: 'เทียบวันนัดส่งมอบในใบจอง + บอกเซลส์ให้แจ้งลูกค้า' },
  plate_list:   { icon: '🪪', label: 'รายการป้ายทะเบียน / เล่มทะเบียนที่มาแล้ว', to: 'เติมป้ายขาวในใบจอง + บอกเซลส์ให้นัดลูกค้ามารับ' },
  booking_list: { icon: '📋', label: 'รายการจองรถ (หลายคัน)', to: 'เทียบกับใบจองในแอป + เติมเลขถัง/วันส่งมอบที่ยังว่าง' },
  stock_list:   { icon: '🚚', label: 'ใบแจ้งรถเข้า / รายการรถ (เลขตัวถัง)', to: 'เทียบลูกค้าที่จองรอรถ + รายการรถเข้า (รอตรวจ PDI)' },
  sales_target: { icon: '🎯', label: 'เป้าขาย (จากแบรนด์/บริษัท)', to: 'หน้าเป้าทั้งปี (Sales Budget) — ผู้จัดการกดยืนยัน' },
  commission_list: { icon: '💰', label: 'ใบแจ้งค่าคอม / เงินได้การขาย', to: 'เทียบกับใบจอง หาคันที่ตกหล่นหรือได้ไม่ครบ (ไม่เก็บตัวเลขไว้)' },
  // (v1.0.2902) งานอื่นๆ ในโชว์รูม → เข้าหน้าที่ใช้จริง (docLinks.js)
  ...Object.fromEntries(Object.entries(DOC_LINKS).map(([k, d]) => [k, { icon: d.icon, label: d.label, to: d.to }])),
  receipt:      { icon: '🧾', label: 'ใบเสร็จ / ใบกำกับภาษี (จ่ายแล้ว)', to: 'ประวัติเอกสาร + กดส่งเบิกค่าใช้จ่ายได้' },
  other:        { icon: '📄', label: 'เอกสารอื่นๆ', to: 'ประวัติเอกสาร' },
}
export const PROGRAM_CATEGORIES = ['campaign', 'finance_rate']
// เอกสารลูกค้ามีข้อมูลส่วนตัว — ห้ามเข้าคลังความรู้ที่ทุกคนเปิดอ่านได้
export const NO_KB_CATEGORIES = ['booking_form', 'withdraw_form', 'delivery_form', 'csat_form', 'testdrive_form', 'own_quote', 'customer_doc', 'receipt', 'stock_list', 'plate_list', 'booking_list', 'commission_list', 'delivery_plan', 'sales_target', 'rival_quote', 'trade_in', 'lead_list', 'finance_result', 'finance_list', 'finance_payout', 'payment_slip', 'insurance_policy', 'chat_capture', ...LINK_CATEGORIES.filter(k => !DOC_LINKS[k].kb)]
// เอกสารที่ผูกกับลูกค้าหนึ่งคน (มีช่อง customer)
export const PERSON_CATEGORIES = ['customer_doc', 'booking_form', 'withdraw_form', 'delivery_form', 'csat_form', 'testdrive_form', 'own_quote', 'rival_quote', 'trade_in', 'finance_result', 'payment_slip', 'insurance_policy', 'chat_capture']

/** (v1.0.2917) เอกสารของลูกค้าที่บันทึกไปแล้วแต่ยังไม่รู้ว่าเป็นของใคร → ผูกทีหลังได้ */
export const canLinkDoc = d => !!d && !d.deleted && d.status === 'saved' && PERSON_CATEGORIES.includes(d.category) && !d.savedTo?.customerId
/** (v1.0.2919) เอกสารลูกค้าที่บันทึกโดยยังไม่รู้เจ้าของ และยังไม่ได้ลงข้อมูลที่ไหน → เก็บผลอ่านไว้ก่อน (ลบเองใน 3 วันเหมือนเอกสารที่ยังไม่บันทึก)
 *  พอบอกชื่อลูกค้า จะลงใบจอง/การเงิน/รถเทิร์น/ไฟแนนซ์ให้ครบเหมือนบันทึกครั้งแรก */
export const isLooseDoc = (category, savedTo = {}) => PERSON_CATEGORIES.includes(category) && !Object.entries(savedTo || {}).some(([k, v]) => k !== 'docTypes' && v && (typeof v !== 'object' || Object.keys(v).length)) // docTypes = แค่ชนิดเอกสาร ยังไม่ใช่การลงข้อมูล (v1.0.2976)
/** (v1.0.2976) ลูกค้าที่เพิ่งผูกเอกสารไปใน 3 วันนี้ (ใหม่สุดก่อน ไม่ซ้ำ) — เซลส์มักส่งเอกสารของคนเดียวกันต่อเนื่อง */
export function recentDocCustomers(docs = [], { by = '', now = Date.now(), max = 3 } = {}) {
  const seen = new Set(), ms = v => (v?.toDate ? v.toDate().getTime() : v?.seconds ? v.seconds * 1000 : Date.parse(v || '') || 0)
  return (docs || []).filter(d => d && !d.deleted && d.savedTo?.customerId && d.savedTo.customerName && (!by || d.byName === by) && ms(d.createdAt) >= now - 3 * 864e5)
    .sort((a, b) => ms(b.createdAt) - ms(a.createdAt))
    .filter(d => !seen.has(d.savedTo.customerId) && seen.add(d.savedTo.customerId)).slice(0, max)
    .map(d => ({ id: d.savedTo.customerId, name: d.savedTo.customerName }))
}
/** (v1.0.2977) เอกสารไม่มีชื่อ มีแต่เบอร์ → เบอร์ตรงกับลูกค้าคนเดียวในระบบ = ของคนนั้น (ไม่ตรง/ตรงหลายคน = คืนของเดิม ไม่เดา) */
export function namedByPhone(res = {}, customers = []) {
  const p9 = v => String(v || '').replace(/\D/g, '').slice(-9), k = p9(res.byPhone?.phone)
  if (res.customer || k.length !== 9) return res
  const hit = (customers || []).filter(c => c && !c.deleted && c.id && p9(c.phone) === k)
  if (hit.length !== 1 || !customerFullName(hit[0])) return res
  return { ...res, customer: { ...res.byPhone, name: customerFullName(hit[0]) } }
}
/** (v1.0.2978) เอกสารที่ยังไม่รู้เจ้าของ × ลูกค้าในระบบตอนนี้ → [{ doc, customer }] เฉพาะที่มั่นใจ (เกณฑ์เดียวกับตอนอ่าน) */
export function lateDocMatches(docs = [], customers = []) {
  return (docs || []).map(doc => { const c = namedByPhone({ customer: doc?.pending?.customer || null, byPhone: doc?.pending?.byPhone }, customers).customer, m = c ? pickCustomerForDoc(customers, c) : null; return m?.sure ? { doc, customer: m.best } : null }).filter(Boolean)
}
export const linkNoteText = d => ['📄 AI อ่านเอกสาร: ' + (d.title || d.fileName || 'เอกสาร'), d.summary, ...(Array.isArray(d.keyPoints) ? d.keyPoints : []).slice(0, 6).map(k => `• ${k}`)].filter(Boolean).join('\n').slice(0, 1500)

// ขนาดไฟล์ที่ส่งให้ AI ได้ (ตัวกลาง AI รับคำขอที่มีไฟล์ได้ 10MB หลังแปลง base64 → ไฟล์จริง ~7MB)
export const MAX_INLINE_BYTES = 7 * 1024 * 1024
export const MAX_TEXT_CHARS = 60000

import { DOC_LINKS, LINK_CATEGORIES, LINK_CATS_PROMPT, LINK_PROMPT, cleanLinks } from './docLinks.js'
import { isCfb, xlsSheets, docText, htmlToText, rtfToText, bytesText } from './oldOffice.js'
import { cleanFinPayRows } from './finPayDoc.js'
import { cleanPlateRows } from './plateDoc.js'
import { cleanCommissionRows } from './commissionDoc.js'
import { looseNum, looseDate, looseDateTime, looseTime, looseMonth, loosePhones, withSparePhone, looseText, looseFinResult, looseInterest, looseYes, looseCategory } from './looseRead.js'
import { cleanBookingRows } from './bookingListDoc.js'
import { modelKey, needsBooking } from './orderNeeds.js'
import { colorMatch } from './stockLeads.js'
import { isCancelled, isDelivered } from './bookingStatus.js'
import { bareName, personKey, nearName } from './personKey.js'
import { bestCar, trustNo, ownerDiff } from './bookingMatch.js'
import { bookingOfFinApp } from './finBooking.js'
import { isCashBooking } from './finance.js'
import { balanceFits, collectText } from './saleDoc.js'
import { refundStatusOf, refundDue } from './financeQueue.js'
import { slipConfirmed, addSlipPatch, waitingSlips, sameSlip, paidSlipsText, rejectText, slipPayeeWarn, payMethod } from './paySlips.js'
import { affordLine, AFFORD_PCT } from './payQuestions.js'
import { OTHERS_PROMPT, cleanOthers } from './multiDoc.js'
import { COMPLAINT_PROMPT, cleanComplaint, complaintLine } from './docComplaint.js'
import { FOLLOW_LOG_PROMPT, cleanFollowRow } from './docFollowLog.js'
import { DATES_PROMPT, cleanDates, DATE_CATEGORIES } from './docDates.js'

const AUDIO_EXT = ['mp3', 'm4a', 'wav', 'ogg', 'oga', 'opus', 'aac', 'flac', 'aiff', 'aif', 'amr', '3gp', 'weba']
const EXT = s => (String(s || '').toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || ''

// ชนิดไฟล์ → วิธีอ่าน · 'image' 'pdf' ส่งไฟล์ให้ AI ดูตรงๆ · ที่เหลือแปลงเป็นข้อความในเครื่องก่อน
export function fileKind(file = {}) {
  const t = String(file.type || '').toLowerCase()
  const e = EXT(file.name)
  if (e === 'tif' || e === 'tiff' || t === 'image/tiff') return 'tiff' // (v1.0.2889) ไฟล์จากเครื่องสแกน/แฟกซ์
  if (t.startsWith('image/') || ['jpg', 'jpeg', 'jfif', 'avif', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif'].includes(e)) return 'image'
  if (t === 'application/pdf' || e === 'pdf') return 'pdf'
  if (t.startsWith('video/') || ['mp4', 'mov', 'm4v', 'avi', 'mkv', 'webm'].includes(e) && !t.startsWith('audio/')) return 'video' // (v1.0.2740) แอปดึงภาพนิ่งจากวิดีโอให้ AI ดู
  if (t.startsWith('audio/') || AUDIO_EXT.includes(e)) return 'audio' // (v1.0.2660) เสียงคุยกับลูกค้า/ประชุม
  if (['xlsx', 'xlsm'].includes(e) || t.includes('spreadsheetml')) return 'excel'
  if (e === 'xls' || t === 'application/vnd.ms-excel') return 'xls'
  if (e === 'csv' || t === 'text/csv') return 'csv'
  if (e === 'docx' || t.includes('wordprocessingml')) return 'word'
  if (e === 'doc' || e === 'rtf' || t === 'application/msword' || t === 'application/rtf' || t === 'text/rtf') return 'doc'
  if (e === 'pptx' || t.includes('presentationml')) return 'pptx'
  if (['odt', 'ods', 'odp'].includes(e) || t.includes('opendocument')) return 'odf' // (v1.0.2788) LibreOffice / Google Docs ที่ส่งออกเป็น ODF
  if (['pages', 'numbers', 'key'].includes(e)) return 'iwork' // (v1.0.2788) ไฟล์จาก iPhone/Mac
  if (e === 'vcf' || /vcard/.test(t)) return 'text' // (v1.0.2788) นามบัตร/รายชื่อจากมือถือ
  if (e === 'eml' || e === 'msg' || t === 'message/rfc822') return 'eml' // (v1.0.2702) อีเมล — แอปแตกเป็นเนื้อความ + ไฟล์แนบก่อนอ่าน
  if (['txt', 'md', 'json', 'html', 'htm', 'xml', 'tsv', 'log', 'ics'].includes(e) || t.startsWith('text/')) return 'text'
  return 'unknown'
}

export const KIND_LABEL = { image: 'รูปภาพ', pdf: 'PDF', excel: 'Excel', csv: 'CSV', word: 'Word', pptx: 'PowerPoint', text: 'ข้อความ', audio: 'ไฟล์เสียง', paste: 'ข้อความที่วาง', xls: 'Excel แบบเก่า', doc: 'Word แบบเก่า', eml: 'อีเมล', odf: 'LibreOffice', iwork: 'Pages/Numbers/Keynote', video: 'วิดีโอ', tiff: 'ไฟล์สแกน (TIFF)', unknown: 'ไฟล์' }

// ไฟล์ที่อ่านไม่ได้ → ข้อความบอกวิธีแก้ ('' = อ่านได้)
// (v1.0.2626) .xls / .doc แบบเก่าอ่านได้แล้ว (src/utils/oldOffice.js) — เหลือแต่ชนิดที่ไม่รู้จัก
export function unsupportedReason(kind, name = '') {
  if (kind === 'unknown') {
    const e = EXT(name) // (v1.0.2889) บอกวิธีแก้ตรงชนิดไฟล์
    if (['gdoc', 'gsheet', 'gslides', 'gform', 'url', 'webloc', 'lnk'].includes(e)) return 'ไฟล์นี้เป็นแค่ลิงก์ ไม่มีเนื้อหาข้างใน — เปิดลิงก์ แล้วดาวน์โหลดเป็น PDF หรือ Excel ก่อนโยน'
    if (['rar', '7z', 'gz', 'tar'].includes(e)) return `ยังแตกไฟล์ .${e} ไม่ได้ — แตกไฟล์ก่อน หรือบีบใหม่เป็น .zip แล้วโยนในแอป`
    if (['xlsb', 'xltx', 'wps', 'et', 'pub', 'vsd', 'vsdx', 'dwg', 'psd', 'ai', 'indd', 'mdb', 'accdb'].includes(e)) return `ยังอ่านไฟล์ .${e} ไม่ได้ — เปิดในโปรแกรมเดิม แล้วบันทึกเป็น PDF หรือ Excel (.xlsx) ก่อนโยน`
  }
  if (kind === 'unknown') return 'ยังอ่านไฟล์ชนิดนี้ไม่ได้ — ใช้ได้: รูป, PDF, Excel (.xlsx/.xls), CSV, Word (.docx/.doc), PowerPoint (.pptx), อีเมล (.eml/.msg), ข้อความ (ไฟล์ .zip และอีเมล .eml ทั้งโฟลเดอร์ โยนในหน้า 📥 โยนเอกสารให้ AI ในแอป)'
  return ''
}

/** (v1.0.2626) ไฟล์ .xls/.doc → ข้อความ: แบบเก่าจริง (CFB) / จริงๆ เป็น .xlsx/.docx (zip) / HTML / RTF / ข้อความ */
export async function legacyOfficeText(kind, buf, max = MAX_TEXT_CHARS) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  const head = String.fromCharCode(...u8.subarray(0, 8))
  let text = ''
  try {
    if (isCfb(u8)) text = kind === 'xls' ? sheetsToText(xlsSheets(u8), max) : docText(u8)
    else if (head.startsWith('PK')) text = kind === 'xls' ? await xlsxText(u8, max) : await docxText(u8)
    else {
      const raw = bytesText(u8)
      text = /^\s*\{\\rtf/.test(raw) ? rtfToText(raw) : /<(table|html|body|tr|p|div)[\s>]/i.test(raw) ? htmlToText(raw) : raw
    }
  } catch (e) {
    const msg = String(e?.message || '')
    if (/รหัสผ่าน|รุ่นเก่ามาก/.test(msg)) throw e
    throw new Error(kind === 'xls' ? 'อ่านไฟล์ Excel แบบเก่านี้ไม่สำเร็จ — เปิดใน Excel แล้ว "บันทึกเป็น" .xlsx หรือถ่ายรูปหน้าจอโยนเข้ามาแทน' : 'อ่านไฟล์ Word แบบเก่านี้ไม่สำเร็จ — เปิดใน Word แล้ว "บันทึกเป็น" .docx หรือ PDF ก่อน')
  }
  return String(text || '').slice(0, max)
}

// ── อ่านไฟล์ zip (docx / pptx / xlsx เป็น zip ข้างใน) ──
// ใช้ DecompressionStream ของเบราว์เซอร์ (ไม่ต้องติดตั้งไลบรารีเพิ่ม) · คืน Map ชื่อไฟล์ → ฟังก์ชันอ่านเป็นข้อความ
export function zipEntries(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength)
  let eocd = -1
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break } }
  if (eocd < 0) throw new Error('ไฟล์เสียหรือไม่ใช่ไฟล์ Office')
  const count = dv.getUint16(eocd + 10, true)
  let p = dv.getUint32(eocd + 16, true)
  const out = new Map()
  const dec = new TextDecoder()
  // (v1.0.2654) zip จาก Windows ภาษาไทยไม่ได้ติดธง UTF-8 → ชื่อไฟล์เป็น TIS-620
  let th = null
  try { th = new TextDecoder('windows-874') } catch { th = null }
  for (let n = 0; n < count && p + 46 <= u8.length; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break
    const utf8 = !!(dv.getUint16(p + 8, true) & 0x800)
    if (dv.getUint16(p + 8, true) & 1) throw new Error('🔒 ไฟล์ล็อกรหัส — แตกไฟล์ในเครื่องด้วยรหัสก่อน แล้วโยนไฟล์ข้างในเข้ามา')
    const method = dv.getUint16(p + 10, true)
    const csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true)
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), cmtLen = dv.getUint16(p + 32, true)
    const local = dv.getUint32(p + 42, true)
    const nb = u8.subarray(p + 46, p + 46 + nameLen)
    const name = !utf8 && th && nb.some(x => x > 127) && dec.decode(nb).includes('\uFFFD') ? th.decode(nb) : dec.decode(nb)
    out.set(name, { method, csize, usize, local })
    p += 46 + nameLen + extraLen + cmtLen
  }
  const read = async name => {
    const e = out.get(name)
    if (!e) return ''
    const lNameLen = dv.getUint16(e.local + 26, true), lExtra = dv.getUint16(e.local + 28, true)
    const start = e.local + 30 + lNameLen + lExtra
    const data = u8.subarray(start, start + e.csize)
    if (e.method === 0) return dec.decode(data)
    if (e.method !== 8 || typeof DecompressionStream === 'undefined') throw new Error('อ่านไฟล์นี้ในเบราว์เซอร์นี้ไม่ได้')
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return await new Response(stream).text()
  }
  // (v1.0.2653) ไฟล์ไบนารี (รูปที่ฝังใน Word/PowerPoint)
  const readBytes = async name => {
    const e = out.get(name)
    if (!e) return null
    const lNameLen = dv.getUint16(e.local + 26, true), lExtra = dv.getUint16(e.local + 28, true)
    const start = e.local + 30 + lNameLen + lExtra
    const data = u8.slice(start, start + e.csize)
    if (e.method === 0) return data
    if (e.method !== 8 || typeof DecompressionStream === 'undefined') return null
    return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
  }
  const size = name => out.get(name)?.usize || 0
  return { names: [...out.keys()], read, readBytes, size }
}

// (v1.0.2653) Word/PowerPoint ที่เนื้อหาเป็นรูป (โปสเตอร์แคมเปญ ตารางดอกเบี้ยที่แคปมาวาง) → ดึงรูปที่ฝังไว้ให้ AI ดูด้วย
// ข้ามรูปเล็ก (โลโก้/ไอคอน) · เรียงตามชื่อ (image1, image2 … ≈ ลำดับในเอกสาร) · ไม่เกิน max รูป / maxTotal ไบต์
export const OFFICE_IMG_MAX = 6
export async function officeImages(buf, kind, { max = OFFICE_IMG_MAX, minBytes = 15000, maxTotal = 6 * 1024 * 1024 } = {}) {
  const z = zipEntries(buf)
  const dir = { pptx: 'ppt/media/', excel: 'xl/media/' }[kind] || 'word/media/' // (v1.0.2789) Excel ที่แปะรูปตาราง/โปสเตอร์ไว้
  const num = n => Number((n.match(/(\d+)\.[a-z]+$/i) || [])[1]) || 0
  const names = z.names.filter(n => n.startsWith(dir) && /\.(png|jpe?g)$/i.test(n) && z.size(n) >= minBytes).sort((a, b) => num(a) - num(b) || a.localeCompare(b))
  const out = []
  let total = 0
  for (const n of names) {
    if (out.length >= max) break
    if (total + z.size(n) > maxTotal) continue
    const bytes = await z.readBytes(n)
    if (!bytes?.length) continue
    total += bytes.length
    out.push({ name: n.slice(dir.length), mimeType: /\.png$/i.test(n) ? 'image/png' : 'image/jpeg', bytes })
  }
  return out
}
// ข้อความจาก Word/PowerPoint น้อยจนน่าจะเป็นเอกสารรูป (ไม่นับหัวสไลด์ที่ใส่เอง)
export const officeTextThin = t => String(t || '').replace(/---\s*สไลด์ \d+\s*---/g, '').replace(/\s+/g, '').length < 1500

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
export function xmlDecode(s) {
  return String(s || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, k) => {
    if (k[0] === '#') { const n = k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m }
    return ENT[k.toLowerCase()] ?? m
  })
}
const tidy = s => s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

// Word: ย่อหน้า = </w:p> · แท็บ/ขึ้นบรรทัดในย่อหน้า · ช่องตาราง = แท็บ
export function docxXmlToText(xml) {
  return tidy(xmlDecode(String(xml || '')
    .replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:tc>/g, '\t').replace(/<\/w:p>/g, '\n').replace(/<\/w:tr>/g, '\n')
    .replace(/<[^>]+>/g, '')))
}
// PowerPoint: ย่อหน้า = </a:p>
export function pptxXmlToText(xml) {
  return tidy(xmlDecode(String(xml || '').replace(/<a:br[^>]*\/>/g, '\n').replace(/<\/a:p>/g, '\n').replace(/<[^>]+>/g, '')))
}

export async function docxText(buf) {
  const z = zipEntries(buf)
  if (!z.names.includes('word/document.xml')) throw new Error('ไม่ใช่ไฟล์ Word (.docx)')
  return docxXmlToText(await z.read('word/document.xml'))
}
export async function pptxText(buf) {
  const z = zipEntries(buf)
  const slides = z.names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))
  if (!slides.length) throw new Error('ไม่ใช่ไฟล์ PowerPoint (.pptx)')
  const parts = []
  for (const [i, n] of slides.entries()) parts.push(`--- สไลด์ ${i + 1} ---\n${pptxXmlToText(await z.read(n))}`)
  return parts.join('\n\n')
}

// Excel: แต่ละชีตเป็นตาราง (คั่นช่องด้วย " | ") · ค่าเป็นวันที่ → DD/MM/YYYY · สูตร → ผลลัพธ์
export { cellText }
export function sheetsToText(sheets = [], max = MAX_TEXT_CHARS) {
  const out = []
  let len = 0
  for (const s of sheets) {
    const rows = (s.rows || []).map(r => r.map(cellText)).filter(r => r.some(Boolean))
    if (!rows.length) continue
    const head = `=== ชีต: ${s.name || 'Sheet'} (${rows.length} แถว) ===`
    out.push(head); len += head.length
    for (const r of rows) {
      while (r.length && !r[r.length - 1]) r.pop()
      const line = r.join(' | ')
      if (len + line.length > max) { out.push('… (ตัดส่วนที่เหลือ ไฟล์ยาวเกิน)'); return out.join('\n') }
      out.push(line); len += line.length + 1
    }
  }
  return out.join('\n')
}

// ── คำสั่งให้ AI ── (คำตอบ JSON เดียว: ประเภท + สรุป + ข้อมูลที่เอาไปใช้ต่อได้)
export function docReaderPrompt({ today = '', fileName = '', hint = '', shop = '', brands = [] } = {}) {
  return `คุณคือผู้ช่วยฝ่ายขายโชว์รูมรถยนต์ (ประเทศไทย) หน้าที่: อ่านเอกสารที่แนบมา ทำความเข้าใจ สรุป และดึงข้อมูลที่เอาไปใช้งานได้
วันนี้: ${today || '-'}${fileName ? ` · ชื่อไฟล์: ${fileName}` : ''}${shop && shopKey(shop).length >= 4 ? `\nโชว์รูมของเรา (ผู้ใช้ทำงานที่นี่): ${shop}` : ''}${(brands || []).length ? `\nยี่ห้อที่โชว์รูมเราขาย: ${brands.join(', ')} — โปรของยี่ห้ออื่น = rival_promo` : ''}${hint ? `\nผู้ใช้บอกว่า: ${hint}` : ''}

1) category เลือก 1 อย่าง:
- "campaign" ประกาศ/บูโรติน/โปสเตอร์แคมเปญ โปรโมชั่น ส่วนลด ของแถม เงินรางวัล มาร์จิ้น ค่าบริหาร
- "finance_rate" ตารางดอกเบี้ย/เงื่อนไขไฟแนนซ์ (ดาวน์ งวด ดอกเบี้ย ซับซิดี้ คอมไฟแนนซ์) รวมตารางค่างวดสำเร็จรูปของรุ่นรถ (ราคา ดาวน์ กี่งวด ผ่อนเดือนละเท่าไร) ที่ไม่ใช่ของลูกค้าคนใดคนหนึ่ง
- "customer_doc" เอกสารของลูกค้าคนหนึ่ง (บัตรประชาชน ทะเบียนบ้าน สลิปเงินเดือน หนังสือรับรองเงินเดือน Statement หนังสือรับรองบริษัท ใบขับขี่ ทะเบียนสมรส รายงานเครดิตบูโร ใบจอง/สัญญา)
- "price_list" ราคารถ สเปครถ ตารางรุ่น/สี
- "accessory_list" ราคาของแต่ง/อุปกรณ์เสริม/แพ็กเกจของแต่ง (ฟิล์ม เคลือบแก้ว ที่ชาร์จ พรม ฯลฯ) — ไม่ใช่ราคารถ
- "knowledge" ประกาศภายใน นโยบาย คู่มือ ขั้นตอนทำงาน ความรู้ทั่วไป
- "own_quote" ใบเสนอราคาที่โชว์รูมของเราออกให้ลูกค้าเอง (หัวกระดาษเป็นชื่อร้านเรา หรือผู้ใช้บอกว่าเป็นของเรา) — ทำจากระบบอื่น/เขียนมือ
- "rival_quote" ใบเสนอราคา/ข้อเสนอจากโชว์รูมหรือดีลเลอร์อื่น (ลูกค้าเอามาให้ดูเพื่อต่อรอง) — ไม่ใช่ประกาศแคมเปญทั่วไป
- "rival_promo" โฆษณา/โปสเตอร์/โพสต์โปรโมชั่นของยี่ห้ออื่นหรือโชว์รูมอื่นที่ไม่ใช่ของเรา (คู่แข่ง) — ไม่ใช่แคมเปญของเรา ไม่ใช่ใบเสนอราคาของลูกค้าคนใด (ใส่ brand, models, validTo และ memory ให้ครบ: ยี่ห้อ รุ่น ส่วนลด ดอกเบี้ย ของแถม ถึงวันไหน)
- "booking_form" ใบจองรถ/สัญญาจอง/ใบสั่งซื้อรถของโชว์รูมเรา ที่กรอกให้ลูกค้าคนหนึ่ง (มีเลขที่ใบจอง เงินจอง ลายเซ็น) — ไม่ใช่ใบเสนอราคา
- "delivery_form" ใบส่งมอบรถ/ใบรับรถใหม่/ใบตรวจรับรถ ที่ลูกค้าเซ็นรับรถใหม่จากโชว์รูมเรา (มีเลขตัวถัง วันที่รับรถ รายการของที่ได้รับ) — ไม่ใช่ใบจอง
- "withdraw_form" ใบคำขอยกเลิกการสั่งจอง/ใบถอนจอง/ใบขอคืนเงินจอง ของลูกค้าคนหนึ่ง — ไม่ใช่ใบจอง
- "csat_form" แบบประเมิน/แบบสอบถามความพึงพอใจที่ลูกค้ากรอก (ให้ดาว/คะแนน ติชม) หลังรับรถหรือหลังเข้าศูนย์
- "testdrive_form" ใบขอทดลองขับ/ใบยินยอมทดลองขับรถ ที่ลูกค้ากรอก/เซ็นที่โชว์รูม (มีชื่อ เบอร์ ใบขับขี่ รุ่นที่ขับ)
- "trade_in" เล่มทะเบียนรถ (รายการจดทะเบียน) / ใบประเมินรถเก่า ของรถคันเดิมที่ลูกค้าจะเอามาเทิร์น — รวมถึง "รูปถ่ายตัวรถจริง" (รอบคัน ภายใน หน้าปัดเลขไมล์) ของรถมือสอง/รถที่จะเทิร์น (ไม่ใช่รูปโฆษณารถใหม่) — รวมถึงหนังสือ/ใบแจ้ง "ยอดปิดบัญชี" หรือใบแจ้งค่างวด/การ์ดผ่อนรถ ของรถคันเก่าที่ลูกค้าจะเทิร์น
- "finance_result" หนังสือ/ข้อความแจ้งผลพิจารณาสินเชื่อรถของลูกค้าคนหนึ่ง จากธนาคาร/ไฟแนนซ์ (อนุมัติ ไม่อนุมัติ อนุมัติแบบมีเงื่อนไข) รวมรูปแคปหน้าจอระบบไฟแนนซ์/แชตเจ้าหน้าที่ไฟแนนซ์ และสัญญาเช่าซื้อ/ตารางผ่อนที่ไฟแนนซ์ออกให้ลูกค้าแล้ว (ถือเป็น approved พร้อมยอดจัด ค่างวด งวด ดอกเบี้ย) รวมใบสั่งซื้อรถ (PO)/หนังสือแจ้งส่งมอบรถที่ไฟแนนซ์ออกให้โชว์รูม (approved เหมือนกัน ใส่ stage)
- "payment_slip" สลิปโอนเงิน/สลิปรูดบัตรเครดิต (เครื่อง EDC)/รูปเช็คหรือแคชเชียร์เช็คที่ลูกค้าจ่ายร้าน (เงินจอง มัดจำ เงินดาวน์ ค่ารถ) — ไม่ใช่ใบเสร็จที่บริษัทออก
- "insurance_policy" กรมธรรม์/ตารางกรมธรรม์/ใบเตือนต่ออายุ ประกันภัยรถยนต์ หรือ พ.ร.บ. ของลูกค้าคนหนึ่ง — รวมถึงใบเสนอราคา/ใบเปรียบเทียบเบี้ยประกันที่ยังไม่ได้ซื้อ (ใส่ isQuote)
- "chat_capture" รูปแคปหน้าจอแชต (LINE/Messenger/อื่นๆ) หรือไฟล์เสียงบันทึกการคุย/โทร ระหว่างเซลส์กับลูกค้าคนหนึ่ง ที่คุยเรื่องซื้อรถหรือร้องเรียน — รวมถึงหนังสือ/โพสต์/รีวิวร้องเรียนที่รู้ชื่อลูกค้า และรูปโน้ต/สมุดที่เซลส์จดเรื่องลูกค้าคนหนึ่งด้วยลายมือ และเสียงที่เซลส์พูดเล่าเรื่องลูกค้าให้ระบบฟัง (จดหลายคนในหน้าเดียว = คนแรกเป็นหลัก คนที่เหลือใส่ใน others ประเภท chat_capture คนละ 1 รายการ)
- "lead_list" รายชื่อผู้สนใจหลายคน / ใบลงทะเบียนที่บูธ / แบบฟอร์มกระดาษ / นามบัตร / รายชื่อจากงานอีเวนต์ (ยังไม่ได้เป็นลูกค้า) — รวมถึงตาราง/สมุด/ไฟล์ติดตามลูกค้าหลายคนที่จดผลคุยหรือวันนัดครั้งหน้า (ตั้งแต่ 3 คนขึ้นไป)
- "delivery_plan" ตาราง/รายการนัดส่งมอบรถหลายคัน (ชื่อลูกค้า วัน-เวลารับรถ) จากฝ่ายส่งมอบ/ทีม — ไม่ใช่ใบส่งมอบที่ลูกค้าเซ็นคันเดียว
- "plate_list" รายการป้ายทะเบียน/ป้ายขาว/เล่มทะเบียนที่จดเสร็จหรือมาถึงแล้ว ของรถใหม่ที่ขายไป (จากคนรับจดทะเบียน/ขนส่ง มีเลขทะเบียนคู่กับชื่อลูกค้าหรือเลขตัวถัง หลายคัน) — เล่มทะเบียนคันเดียวให้เป็น trade_in
- "booking_list" ตาราง/รายงานรายการจองรถของลูกค้าหลายคน (แต่ละแถวเป็นลูกค้าที่จองแล้ว: ชื่อ เลขใบจอง รุ่น วันที่จอง สถานะ อาจมีเลขตัวถัง) รวมรูปแคปหน้าจอระบบจองของแบรนด์ — ถ้าจุดประสงค์คือนัดวันรับรถให้เป็น delivery_plan ถ้าเป็นรายการรถที่ไม่มีชื่อลูกค้าให้เป็น stock_list
- "finance_list" สรุป/รายงาน/ข้อความแจ้งผลพิจารณาสินเชื่อของลูกค้าตั้งแต่ 2 คนขึ้นไปในเอกสารเดียว (ชื่อลูกค้าคู่กับผล อนุมัติ/ไม่ผ่าน/รอผล) — คนเดียวให้เป็น finance_result
- "finance_payout" ใบแจ้งโอนเงิน/รายงานจ่ายเงินค่ารถจากธนาคารหรือไฟแนนซ์เข้าบัญชีร้าน (ค่ารถของลูกค้าที่จัดไฟแนนซ์ คันเดียวหรือหลายคัน มีชื่อผู้เช่าซื้อ/เลขถัง/เลขสัญญาคู่กับยอดที่โอน) — สลิปที่ลูกค้าโอนเองให้เป็น payment_slip ถ้าเป็นการแจ้งผลอนุมัติที่ยังไม่โอนเงินให้เป็น finance_result หรือ finance_list
- "stock_list" ใบแจ้งรถเข้า/ใบส่งรถ/รายการรถจากแบรนด์หรือคลัง (allocation, delivery note) หรือใบรับรถจากรถเทรลเลอร์ที่วงรอย/ของขาดไว้ ที่มีรุ่น สี เลขตัวถัง (VIN) ของรถที่ส่งมาให้โชว์รูม
- "sales_target" เป้าขาย/เป้ายอดจอง-ส่งมอบที่แบรนด์หรือบริษัทกำหนดให้โชว์รูม (รายเดือน/ไตรมาส/ทั้งปี) — ไม่ใช่แคมเปญ
- "commission_list" ใบแจ้ง/ตาราง "ค่าคอมมิชชั่นการขายรถ" ของเซลส์ในร้านเรา แยกรายคันหรือรายลูกค้า — ไม่ใช่สลิปเงินเดือนของลูกค้า (นั่นคือ customer_doc) และไม่ใช่ประกาศอัตราค่าคอม (นั่นคือ commission_rule)
- "receipt" ใบเสร็จ/ใบกำกับภาษีของที่ร้านเราหรือพนักงานเป็นคนจ่าย (น้ำมัน อาหาร ของใช้ ฯลฯ) — ใบเสร็จที่ร้านเราออกให้ลูกค้าใช้ shop_receipt — ยังไม่ได้จ่ายให้เป็น vendor_bill
${LINK_CATS_PROMPT}
- "other" อย่างอื่น
${OTHERS_PROMPT}

2) ตอบเป็น JSON object เดียวเท่านั้น (ไม่มีข้อความอื่น):
{"category":"...","title":"ชื่อเอกสารสั้นๆ","summary":"สรุปใจความ 2-5 ประโยค ภาษาไทยอ่านง่าย","keyPoints":["ข้อสำคัญ (ตัวเลข เงื่อนไข วันที่) ข้อละบรรทัด สูงสุด 10 ข้อ"],
"brand":"ยี่ห้อ","models":"รุ่นคั่นด้วย ,","validFrom":"YYYY-MM-DD","validTo":"YYYY-MM-DD",
"programs":[],"customer":null,"others":[], (เอกสารของลูกค้าที่ไม่เห็นชื่อแต่เห็นเบอร์ลูกค้า ให้ใส่ customer โดย name เป็น "" และใส่ phone — ห้ามใช้เบอร์เซลส์/เบอร์ร้าน)
"memory":"ความรู้ที่ควรจำไว้ตอบคำถามภายหลัง เขียนครบในตัว (ใคร อะไร รุ่นไหน กี่บาท กี่% เงื่อนไข ใช้ได้ถึงวันไหน) ไม่เกิน 1500 ตัวอักษร",
"retake":"ถ้าเป็นรูปถ่ายที่เบลอ/มืด/แสงสะท้อน/ถูกตัดขอบ จนชื่อ ตัวเลข หรือวันที่สำคัญอ่านไม่ชัด ให้บอกสั้นๆ ว่าควรถ่ายใหม่เพราะอะไร (เช่น \"รูปเบลอ ยอดเงินอ่านไม่ชัด\") ถ้าอ่านได้ชัดให้เว้นว่าง \"\""}

3) ถ้า category เป็น campaign หรือ finance_rate ให้ใส่ programs = รายการแคมเปญ 1 รายการต่อ 1 แคมเปญ ฟิลด์:
type ("finance" ดอกเบี้ย/ไฟแนนซ์ · "brand" จากแบรนด์/มอเตอร์ · "showroom" จากโชว์รูม/ดีลเลอร์ · "team" ทีมขาย · "sales" เซลส์ · "margin" มาร์จิ้นโชว์รูม · "mgmtfee" ค่าบริหารผู้จัดการ · "bonus" เงินรางวัล/อินเซนทีฟ),
title, brand, models (คั่น , ว่าง=ทุกรุ่น), dateFrom, dateTo (YYYY-MM-DD ค.ศ.), amount (บาท/คัน), gift, conditions,
financeCo, rates [{"down":ดาวน์%,"months":งวด,"rate":ดอกเบี้ย%ต่อปี,"price":ราคารถ,"monthly":ค่างวด}] (ตารางค่างวดสำเร็จรูปที่ไม่ได้เขียนดอกเบี้ย ให้ rate = null แล้วใส่ price กับ monthly ของแต่ละช่องแทน ห้ามคิดดอกเบี้ยเอง), financeCommission, subsidy (type finance), percent (margin), role ("teamManager"|"salesManager"), targetUnits (bonus)
ดอกเบี้ยหลายแบบของไฟแนนซ์เดียวกันในแคมเปญเดียวกัน = 1 รายการที่มีหลายแถวใน rates

4) ถ้า category เป็น customer_doc ให้ใส่ customer:
{"name":"ชื่อ นามสกุล (ไม่ต้องมีคำนำหน้า)","phone":"เบอร์ถ้ามี","docTypes":["ประเภทเอกสาร เช่น บัตรประชาชน, ทะเบียนบ้าน, สลิปเงินเดือน, Statement, หนังสือรับรองบริษัท, ทะเบียนพาณิชย์, ภ.พ.20, 50 ทวิ, สัญญาจ้าง, ทะเบียนเกษตรกร, โฉนดที่ดิน, หนังสือยินยอมคู่สมรส, ใบอนุญาตทำงาน, รายงานเครดิตบูโร"],"occupation":"อาชีพถ้ารู้","income":รายได้ต่อเดือนตัวเลข (50 ทวิที่เป็นยอดทั้งปีให้หาร 12 · งบการเงิน/ภ.พ.30 เป็นยอดของกิจการ ให้ใส่ 0),"debt":ยอดผ่อนหนี้เดิมรวมต่อเดือนตัวเลข (เงินกู้/สหกรณ์/กยศ. ที่หักในสลิป รายการผ่อนประจำใน Statement หรือค่างวดในรายงานเครดิตบูโร ไม่รวมภาษี ประกันสังคม และกองทุนสำรองเลี้ยงชีพ) ไม่เห็นให้ 0,"employer":"ที่ทำงานถ้ามี","province":"จังหวัด","birthDate":"วันเกิด YYYY-MM-DD (ค.ศ.) ถ้ามีในบัตรประชาชน/ใบขับขี่","licenseExpiry":"วันหมดอายุ YYYY-MM-DD (ค.ศ.) เฉพาะเมื่อเป็นใบขับขี่","idExpiry":"วันบัตรหมดอายุ YYYY-MM-DD (ค.ศ.) เฉพาะบัตรประชาชน (บัตรตลอดชีพ ใส่ \"lifetime\")"}
5) ถ้า category เป็น rival_quote ให้ใส่ rival:
{"dealer":"ชื่อโชว์รูม/ดีลเลอร์","brand":"ยี่ห้อ","model":"รุ่น+รุ่นย่อย","price":ราคารถ,"discount":ส่วนลดเงินสดรวม,"gifts":["ของแถม"],"down":เงินดาวน์บาท,"downPct":ดาวน์%,"months":งวด,"rate":ดอกเบี้ย%ต่อปี,"monthly":ค่างวดต่อเดือน,"validTo":"YYYY-MM-DD"}
และ customer = {"name":"ชื่อลูกค้าที่ระบุในใบ","phone":"เบอร์ถ้ามี","docTypes":["ใบเสนอราคาร้านอื่น"]} ถ้ามีชื่อลูกค้า (ไม่มีให้ null)
5.1) ถ้า category เป็น own_quote ให้ใส่ rival แบบเดียวกับข้อ 5 (dealer = ชื่อร้านเรา) และ customer แบบเดียวกัน (docTypes ["ใบเสนอราคา"]) + rival.sales = ชื่อเซลส์ที่ลงชื่อในใบถ้ามี + rival.signed = true ถ้าลูกค้าเซ็นชื่อในช่องยอมรับ/ตกลงซื้อแล้ว (เห็นลายเซ็นจริง ไม่ใช่ช่องว่าง)
6) ถ้า category เป็น trade_in ให้ใส่ car:
{"brand":"ยี่ห้อ","model":"รุ่น","year":ปีรถ ค.ศ.,"color":"สี","plate":"เลขทะเบียน","province":"จังหวัดทะเบียน","mileage":เลขไมล์ถ้ามี,"loan":true ถ้าผู้ครอบครองเป็นบริษัทไฟแนนซ์/ลีสซิ่ง (ยังผ่อนอยู่),"financeCo":"ชื่อไฟแนนซ์ผู้ครอบครองถ้ามี","offer":ราคารับซื้อที่เสนอ (ถ้าเป็นใบประเมินราคา) บาท,"market":ราคากลางตลาดถ้ามี,"loanLeft":ยอดหนี้ไฟแนนซ์คงเหลือถ้ามี,"grade":"เกรดสภาพรถ A/B/C/D ถ้ามี","vin":"เลขตัวถัง 17 หลัก (ใช้เทียบกับรถที่ร้านขายเท่านั้น)","photo":true ถ้าเป็นรูปถ่ายตัวรถ (ไม่ใช่เอกสาร),"issues":["สิ่งที่เห็นจากรูปที่ต้องตรวจจริง เช่น รอยบุบประตูหลังซ้าย ยางหน้าสึก ไฟเตือนเครื่องยนต์ติด (สูงสุด 6)"]}
ถ้าเป็นหนังสือ/ใบแจ้งยอดปิดบัญชีรถเก่า: car.payoff = true, loan = true, loanLeft = ยอดรวมที่ต้องจ่ายเพื่อปิดบัญชี (หลังหักส่วนลดดอกเบี้ย รวมค่าใช้จ่ายแล้ว), payoffUntil = "YYYY-MM-DD วันสุดท้ายที่ยอดนี้ใช้ได้" (ใบแจ้งค่างวด/การ์ดผ่อนที่ไม่มียอดปิดบัญชี: payoff = false, loan = true, loanLeft = ยอดคงเหลือถ้าเขียนไว้ ไม่มีให้ 0 ห้ามคูณเอง และบอกค่างวดกับงวดที่เหลือใน keyPoints) · customer = ชื่อผู้เช่าซื้อ docTypes ["ใบแจ้งยอดปิดบัญชี"]
ถ้าเป็นรูปถ่ายตัวรถ: เดายี่ห้อ/รุ่น/ปีจากรูปได้ อ่านเลขไมล์จากหน้าปัด ให้ grade ตามสภาพที่เห็น ห้ามเดาราคา (offer/market ไม่ต้องใส่) และ customer = null ถ้าไม่มีชื่อในรูป
และ customer = {"name":"ชื่อผู้ถือกรรมสิทธิ์/เจ้าของรถ","phone":"","docTypes":["เล่มทะเบียนรถ"]} (ห้ามใส่เลขตัวถัง/เลขเครื่อง/เลขบัตรใน summary)
7) ถ้า category เป็น lead_list ให้ใส่ leads = [{"name":"ชื่อ นามสกุล","phone":"เบอร์","lineId":"LINE ID","model":"รุ่นที่สนใจ","note":"หมายเหตุสั้นๆ เช่น งบ/สะดวกติดต่อ"}] ทุกคนที่อ่านออก (สูงสุด 50) ลายมืออ่านไม่ออกให้ข้าม
${FOLLOW_LOG_PROMPT}
8.1) ถ้า category เป็น accessory_list ให้ใส่ accs = [{"name":"ชื่อของแต่งตามเอกสาร","price":ราคาขาย (บาท),"cost":ราคาทุนถ้ามี,"cat":"charging" (ที่ชาร์จ/สายชาร์จ) | "protect" (ฟิล์ม เคลือบ กันชน พรม) | "comfort" (ความสะดวก ภายใน) | "exterior" (ภายนอก ล้อ สปอยเลอร์),"model":"รุ่นรถที่ใช้ได้ถ้าระบุ"}] ทุกแถวที่มีราคา (สูงสุด 60)
8) ถ้า category เป็น price_list ให้ใส่ prices = [{"brand":"ยี่ห้อ","model":"รุ่น","variant":"รุ่นย่อยตามที่เขียนในเอกสาร","price":ราคาขายปลีกแนะนำ (บาท)}] ทุกแถวที่มีราคา (สูงสุด 60) ใช้ราคาปกติก่อนหักส่วนลด
9) ถ้า category เป็น finance_result ให้ใส่ finance:
{"result":"approved" | "rejected" | "conditional" (อนุมัติแต่ขอเพิ่มดาวน์/ผู้ค้ำ/เอกสาร) | "pending","bank":"ชื่อธนาคาร/ไฟแนนซ์","loanAmount":ยอดจัด,"down":เงินดาวน์บาท,"months":งวด,"rate":ดอกเบี้ย%ต่อปี,"monthly":ค่างวดต่อเดือน,"conditions":"เงื่อนไขที่ต้องทำเพิ่ม สั้นๆ","reason":"เหตุผลที่ไม่ผ่านถ้าระบุ","car":"รุ่นรถถ้ามี","stage":"signed" ถ้าเป็นสัญญาเช่าซื้อที่ลูกค้าเซ็นแล้ว | "po" ถ้าเป็นใบสั่งซื้อรถ (PO)/หนังสือแจ้งให้ส่งมอบรถที่ไฟแนนซ์ออกให้โชว์รูม | "" ถ้าเป็นแค่ผลพิจารณา,"signDate":"YYYY-MM-DD วันที่เซ็นสัญญา ถ้ามี","contractNo":"เลขที่สัญญาเช่าซื้อ ถ้ามี","firstDue":"YYYY-MM-DD วันครบกำหนดงวดแรก ถ้าเขียนไว้ในสัญญา/ตารางผ่อน"}
และ customer = {"name":"ชื่อผู้กู้/ผู้เช่าซื้อ","phone":"เบอร์ถ้ามี","docTypes":["ผลพิจารณาไฟแนนซ์"]}
10) ถ้า category เป็น payment_slip ให้ใส่ slip:
{"amount":ยอดเงินบาท,"paidAt":"YYYY-MM-DDTHH:mm (ค.ศ. เวลาไทย)","bank":"ธนาคารผู้โอน","toName":"ชื่อบัญชีผู้รับ","ref":"เลขอ้างอิงรายการ เฉพาะ 4 ตัวท้าย","purpose":"เงินจอง/ดาวน์/ค่ารถ ถ้าเขียนไว้","method":"transfer|card (สลิปรูดบัตร)|cheque (เช็ค)|cashier (แคชเชียร์เช็ค/ดราฟต์)"}
ถ้าเป็นเช็ค: paidAt = วันที่บนเช็ค · bank = ธนาคารเจ้าของเช็ค · ref = เลขที่เช็ค 4 ตัวท้าย · toName = สั่งจ่ายใคร · ถ้าเป็นสลิปรูดบัตร: ref = APPR CODE 4 ตัวท้าย · toName = ชื่อร้านบนสลิป (ห้ามใส่เลขบัตร)
และ customer = {"name":"ชื่อผู้โอน","phone":"","docTypes":["สลิปโอนเงิน"]} (ห้ามใส่เลขบัญชีเต็ม)
11) ถ้า category เป็น insurance_policy ให้ใส่ insurance:
{"insurer":"บริษัทประกัน","policyNo":"เลขกรมธรรม์","type":"class1|class2|class2plus|class3|class3plus|compulsory (พ.ร.บ.)","premium":เบี้ยรวม,"coverAmount":ทุนประกัน,"startDate":"YYYY-MM-DD","expiryDate":"YYYY-MM-DD","plate":"ทะเบียน","province":"จังหวัด","model":"ยี่ห้อรุ่นรถ","year":ปีรถ ค.ศ.}
ถ้าเป็นใบเสนอราคา/เปรียบเทียบเบี้ยประกัน (ยังไม่ซื้อ): insurance.isQuote = true และ insurance.offers = [{"insurer":"บริษัท","type":"class1 ฯลฯ","premium":เบี้ยรวมที่ลูกค้าจ่าย,"coverAmount":ทุนประกัน,"repair":"อู่|ศูนย์"}] ทุกบริษัทในใบ (สูงสุด 8) · policyNo/expiryDate เว้นว่าง
และ customer = {"name":"ชื่อผู้เอาประกัน","phone":"เบอร์ถ้ามี","docTypes":["กรมธรรม์ประกันรถ"]}
12) ถ้า category เป็น chat_capture ให้ใส่ chat:
{"model":"รุ่นที่ลูกค้าสนใจ","color":"สี","budget":งบซื้อรถทั้งคันบาท (ไม่ใช่ค่างวด),"monthly":ค่างวดที่ผ่อนไหวต่อเดือนบาท,"downPct":ดาวน์%,"months":งวดที่อยากผ่อน,"when":"จะซื้อเมื่อไหร่ ตามที่ลูกค้าพูด","interest":"hot" (พร้อมซื้อ/ถามโปร-ดาวน์-จอง) | "warm" | "cold","questions":["คำถามของลูกค้าที่ยังไม่ได้ตอบ"],"objections":["ข้อกังวล เช่น แพง รอโปร ผ่อนไม่ไหว"],"nextStep":"สิ่งที่เซลส์ควรทำต่อ 1 ประโยค","tdDate":"YYYY-MM-DD ถ้าลูกค้านัด/อยากมาทดลองขับวันไหน (ไม่มี = ว่าง)","tdTime":"HH:MM ถ้าบอกเวลา","reply":"ร่างข้อความตอบลูกค้าสุภาพ เป็นกันเอง 2-4 บรรทัด ลงท้ายด้วยครับ ห้ามสัญญาราคา/ส่วนลด/ของแถมที่ไม่มีในแชต"}
และ customer = {"name":"ชื่อลูกค้าที่เห็นในแชต (ชื่อ LINE)","phone":"เบอร์ถ้ามีในแชต","docTypes":["แคปแชต"]}
${COMPLAINT_PROMPT}
13) ถ้า category เป็น receipt ให้ใส่ receipt:
{"vendor":"ชื่อร้าน/ผู้ออกใบเสร็จ","amount":ยอดรวมที่จ่าย (รวม VAT),"date":"YYYY-MM-DD","cat":"fuel (น้ำมัน) | meals (อาหาร/เครื่องดื่ม) | transport (ค่าเดินทาง ทางด่วน ที่จอดรถ แท็กซี่) | phone (ค่าโทรศัพท์/เน็ต) | accom (ที่พัก) | marketing (ป้าย โฆษณา ของแจก บูธ) | office (เครื่องเขียน ถ่ายเอกสาร) | other","what":"ซื้ออะไร สั้นๆ","vat":true ถ้าเป็นใบกำกับภาษีเต็มรูป,"toCustomer":true เฉพาะเมื่อเป็นใบเสร็จ/ใบรับเงิน/ใบกำกับภาษีที่โชว์รูมรถออกให้ลูกค้าที่ซื้อรถ (เงินจอง เงินดาวน์ ค่ารถ)}
และถ้า toCustomer ให้ใส่ customer = {"name":"ชื่อลูกค้าในใบ","phone":"เบอร์ถ้ามี"}
14.1) ถ้า category เป็น delivery_plan ให้ใส่ cars = [{"custName":"ชื่อลูกค้า","bookingNo":"เลขใบจองถ้ามี","vin":"เลขตัวถังถ้ามี","model":"รุ่น","color":"สี","date":"YYYY-MM-DD วันนัดรับรถ","time":"HH:MM","sales":"ชื่อเซลส์ถ้ามี"}] ทุกคันในตาราง
14.2) ถ้า category เป็น plate_list ให้ใส่ cars = [{"custName":"ชื่อลูกค้า","bookingNo":"เลขใบจองถ้ามี","vin":"เลขตัวถัง (หรือเท่าที่เห็น)","plate":"เลขทะเบียน เช่น 1กข 1234","province":"จังหวัด","model":"รุ่น"}] เฉพาะคันที่มีเลขทะเบียนแล้ว
14.3) ถ้า category เป็น booking_list ให้ใส่ cars = [{"custName":"ชื่อลูกค้า","phone":"เบอร์ถ้ามี","bookingNo":"เลขใบจอง","model":"รุ่น","color":"สี","vin":"เลขตัวถังเต็มถ้ามี","date":"YYYY-MM-DD วันที่จอง","delivery":"YYYY-MM-DD วันนัด/กำหนดส่งมอบ","status":"สถานะตามเอกสาร","price":ราคารถ,"sales":"ชื่อเซลส์"}] ทุกแถว (ช่องที่ไม่มีให้ว่าง ห้ามเดา)
14.5) ถ้า category เป็น finance_list ให้ใส่ cars = [{"custName":"ชื่อลูกค้า/ผู้กู้","phone":"เบอร์ถ้ามี","result":"approved" | "rejected" | "conditional" | "pending","bank":"ธนาคาร/ไฟแนนซ์","loanAmount":ยอดจัด,"down":เงินดาวน์บาท,"months":งวด,"rate":ดอกเบี้ย%,"monthly":ค่างวด,"conditions":"เงื่อนไขถ้ามี","reason":"เหตุผลที่ไม่ผ่านถ้ามี"}] ทุกคน (ช่องที่ไม่มีให้ว่าง ห้ามเดา)
14.6) ถ้า category เป็น finance_payout ให้ใส่ cars = [{"custName":"ชื่อลูกค้า/ผู้เช่าซื้อ","bookingNo":"เลขใบจองถ้ามี","vin":"เลขตัวถังถ้ามี","bank":"ธนาคาร/ไฟแนนซ์","loanAmount":ยอดจัด,"amount":ยอดสุทธิที่โอนเข้าร้านของคันนี้,"date":"YYYY-MM-DD วันที่โอน","ref":"เลขสัญญา/เลขอ้างอิง","note":"รายการที่หัก สั้นๆ เช่น หักค่าประกัน"}] ทุกคัน ไม่รวมแถวผลรวม (ช่องที่ไม่มีให้ว่าง ห้ามเดา)
14.4) ถ้า category เป็น commission_list ให้ใส่ cars = [{"custName":"ชื่อลูกค้า","bookingNo":"เลขใบจองถ้ามี","vin":"เลขตัวถังถ้ามี","model":"รุ่น","sales":"ชื่อเซลส์","amount":เงินที่เซลส์ได้จากคันนี้ (บาท ก่อนหักภาษี),"month":"YYYY-MM เดือนของค่าคอม"}] ทุกแถว ไม่รวมแถวผลรวม
14) ถ้า category เป็น stock_list ให้ใส่ cars = [{"brand":"ยี่ห้อ","model":"รุ่น","variant":"รุ่นย่อย","color":"สี","vin":"เลขตัวถัง","eta":"YYYY-MM-DD วันที่รถจะถึง/ถึงแล้ว","arrived":true ถ้าเอกสารบอกว่ารถถึงแล้ว,"damage":["รอย/ของขาดของคันนั้นที่เขียนหรือวงไว้ในใบส่งรถ เช่น รอยขีดข่วนกันชนหน้าซ้าย, ขาดกุญแจสำรอง (ไม่มีให้เป็น [])"]}] ทุกคัน (สูงสุด 80)
15) ถ้า category เป็น sales_target ให้ใส่ target:
{"year":ปี ค.ศ.,"months":[{"month":1-12,"units":เป้าคัน,"amount":เป้ายอดเงินบาทถ้ามี}],"total":เป้าคันทั้งปีถ้าเอกสารให้แค่ยอดรวม,"byModel":[{"model":"รุ่น","units":คัน}],"kind":"retail" (ส่งมอบ/ขายปลีก) | "booking" (ยอดจอง) | "wholesale" (สั่งรถจากแบรนด์)}
ใส่เฉพาะเดือนที่มีตัวเลขในเอกสาร (ไตรมาส = แบ่ง 3 เดือนเท่าๆ กันได้ถ้าเอกสารไม่ได้แยก)
16) ถ้า category เป็น booking_form ให้ใส่ booking:
{"bookingNo":"เลขที่ใบจอง","date":"YYYY-MM-DD วันที่จอง","model":"รุ่น","variant":"รุ่นย่อย","color":"สี","price":ราคารถ,"discount":ส่วนลดเงินสดรวม,"deposit":เงินจอง,"down":เงินดาวน์,"financeCo":"ไฟแนนซ์ (ซื้อเงินสด = ซื้อสด, ไม่ได้เขียน = ว่าง)","months":งวด,"sales":"ชื่อพนักงานขาย","signed":true ถ้ามีลายเซ็นลูกค้า}
และ customer = {"name":"ชื่อผู้จอง","phone":"เบอร์","docTypes":["ใบจอง"]}
16.1) ถ้า category เป็น delivery_form ให้ใส่ booking:
{"bookingNo":"เลขที่ใบจองถ้ามี","date":"YYYY-MM-DD วันที่รับรถ","model":"รุ่น","variant":"รุ่นย่อย","color":"สี","vin":"เลขตัวถัง","plate":"ทะเบียน (ป้ายแดง/ขาว) ถ้ามี","signed":true ถ้าลูกค้าเซ็นรับรถแล้ว,"owed":["ของที่ยังค้างส่ง/ยังไม่ได้รับ ตามที่เขียนในใบ"]}
และ customer = {"name":"ชื่อผู้รับรถ","phone":"เบอร์","docTypes":["ใบส่งมอบรถ"]}
16.3) ถ้า category เป็น withdraw_form ให้ใส่ booking:
{"bookingNo":"เลขที่ใบจอง","date":"YYYY-MM-DD วันที่ขอยกเลิก","model":"รุ่น","deposit":เงินจองที่จ่ายไว้,"refund":ยอดที่ขอคืน/อนุมัติคืนถ้าเขียนไว้,"reason":"เหตุผลที่ยกเลิกตามที่เขียน","competitor":"ยี่ห้อ/รุ่นที่ไปซื้อแทนถ้าเขียนไว้","signed":true ถ้าลูกค้าเซ็นแล้ว}
และ customer = {"name":"ชื่อผู้จอง","phone":"เบอร์","docTypes":["ใบถอนจอง"]} (ห้ามใส่เลขบัญชีรับเงินคืนเต็ม)
16.2) ถ้า category เป็น csat_form ให้ใส่ survey = {"csat":คะแนนรวม 1-5 (ถ้าเป็นคะแนนเต็ม 10 หรือ 100 ให้แปลงเป็น 1-5),"nps":0-10 ถ้ามีข้อ "จะแนะนำเพื่อนไหม","comment":"คำติชมของลูกค้าตามที่เขียน","model":"รุ่นรถ","date":"YYYY-MM-DD","kind":"delivery" (หลังรับรถ) | "service" (หลังเข้าศูนย์),"staff":"ชื่อพนักงานที่ลูกค้าพูดถึง"}
และ customer = {"name":"ชื่อลูกค้า","phone":"เบอร์","docTypes":["แบบประเมินความพึงพอใจ"]}
17) ถ้า category เป็น testdrive_form ให้ใส่ td = {"model":"รุ่นที่ทดลองขับ","date":"YYYY-MM-DD","time":"HH:MM","signed":true ถ้ามีลายเซ็น}
และ customer = {"name":"ชื่อผู้ขับ","phone":"เบอร์","docTypes":["ใบขอทดลองขับ"],"licenseExpiry":"YYYY-MM-DD วันหมดอายุใบขับขี่ถ้ามี"} (ห้ามใส่เลขใบขับขี่/เลขบัตรเต็ม)
${DATES_PROMPT}
${LINK_PROMPT}
ห้ามใส่เลขบัตรประชาชนเต็ม 13 หลัก เลขบัญชี หรือรหัสผ่านใน summary/keyPoints/memory (ถ้าจำเป็นให้ปิดเป็น x เหลือ 4 ตัวท้าย)

กฎ: ใช้เฉพาะข้อมูลที่อยู่ในเอกสารจริง ห้ามเดา ช่องไหนไม่มีใส่ "" หรือ 0 · ปี พ.ศ. แปลงเป็น ค.ศ. (ลบ 543) ในช่องวันที่ · ใน summary/keyPoints/memory เขียนวันที่แบบ DD/MM/YYYY (พ.ศ.) และเวลาแบบ 24 ชม.
ถ้าเอกสารอ่านไม่ออก ให้ category "other" และ summary บอกว่าอ่านไม่ออกเพราะอะไร`
}

const str = looseText // object หลุดมา → ไม่ขึ้น [object Object] · "ไม่ระบุ" = ว่าง
const num = looseNum // (v1.0.2806) "5,000.-" "1.2 ล้าน" เลขไทย
const ymd = looseDate // (v1.0.2806) "22/12/2569" "22 ธ.ค. 69" · ปี พ.ศ. → ค.ศ.
// (v1.0.2640) วันเกิดจากบัตร — ต้องเป็นผู้ใหญ่ (อายุ 15–100 ปี) ไม่งั้นทิ้ง (AI อ่านผิด/วันออกบัตร)
const okBirth = d => { const y = Number(String(d).slice(0, 4)), now = new Date().getFullYear(); return d && y >= now - 100 && y <= now - 15 ? d : '' }

// ปิดเลขบัตรประชาชน 13 หลัก / เลขบัญชียาว ในข้อความที่จะเก็บ (เหลือ 4 ตัวท้าย)
export function maskSensitive(s) {
  return String(s ?? '')
    .replace(/\b(\d)[\s-]?(\d{4})[\s-]?(\d{5})[\s-]?(\d{2})[\s-]?(\d)\b/g, (m, a, b, c, d, e) => `x-xxxx-xxxx${c.slice(-1)}-${d}-${e}`)
    .replace(/\b\d{3}-\d-\d{5}-\d\b/g, m => 'xxx-x-x' + m.replace(/\D/g, '').slice(-4))
}

// ตัดคำตอบ AI → object ที่ปลอดภัยใช้ต่อได้เสมอ (AI ตอบเพี้ยน/ไม่ครบ ก็ไม่พัง)
// (v1.0.2633) คำตอบ AI ถูกตัดกลางทาง (เอกสารยาวมาก ตอบเกินโควตา) → ซ่อม JSON ให้ได้ส่วนที่อ่านมาแล้ว
// ถอยกลับไปที่ค่าสุดท้ายที่สมบูรณ์ แล้วปิดวงเล็บที่ค้าง · คืน null ถ้าซ่อมไม่ได้
export function repairJson(text) {
  const t = String(text || '')
  const start = t.indexOf('{')
  if (start < 0) return null
  const stack = [], cuts = []
  let inStr = false, esc = false
  for (let i = start; i < t.length; i++) {
    const ch = t[i]
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue }
    if (ch === '"') inStr = true
    else if (ch === '{' || ch === '[') stack.push(ch === '{' ? '}' : ']')
    else if (ch === '}' || ch === ']') { stack.pop(); cuts.push({ at: i + 1, close: stack.slice() }); if (!stack.length) break }
    else if (ch === ',') cuts.push({ at: i, close: stack.slice() })
  }
  for (let k = cuts.length - 1; k >= 0 && k >= cuts.length - 400; k--) {
    const c = cuts[k]
    try { const v = JSON.parse(t.slice(start, c.at) + c.close.reverse().join('')); if (v && typeof v === 'object' && !Array.isArray(v)) return v } catch { /* ถอยต่อ */ }
  }
  return null
}

// (v1.0.2756) AI ตอบว่าง/ตอบเป็นคำพูด/ถูกบล็อก = ไม่ได้อ่านจริง → ห้ามขึ้นว่า "บันทึกแล้ว"
const hasValue = v => Array.isArray(v) ? v.some(hasValue) : v && typeof v === 'object' ? Object.values(v).some(hasValue) : typeof v === 'number' ? true : !!v && !!String(v).trim()
const emptyReply = raw => !Object.entries(raw).some(([k, v]) => k !== 'category' && hasValue(v))
export const UNREAD_TEXT = 'AI อ่านเอกสารนี้ไม่ออก — ลองใหม่อีกครั้ง หรือถ่ายรูปให้ชัดขึ้น/ส่งเฉพาะหน้าที่สำคัญ'
// ปัญหาชั่วคราว (เน็ตหลุด / AI คนใช้เยอะ / ระบบ AI ล่ม) → ลองใหม่เองได้ ไม่ต้องให้คนกด
// ถูกจำกัดจำนวนครั้ง/นาที (โยนหลายสิบไฟล์) → รอนานกว่าเน็ตสะดุด
export const isBusyAi = e => Number(e?.status) === 429 || /บ่อยเกินไป/.test(String(e?.message || ''))
export const isTransientAi = e => /failed to fetch|networkerror|load failed|network request failed|429|quota|rate.?limit|resource.?exhausted|overloaded|unavailable|internal error|AI Proxy Error 5\d\d/i.test(String(e?.message || e || '')) || isBusyAi(e) || Number(e?.status) >= 500
export async function withAiRetry(fn, { waits = [2500, 8000], busyWaits = [15000, 35000], onWait = () => {}, stop = () => false } = {}) {
  for (let i = 0; ; i++) {
    try { return await fn() } catch (e) {
      if (i >= waits.length || !isTransientAi(e) || stop()) throw e
      onWait(i + 1, isBusyAi(e))
      await new Promise(r => setTimeout(r, (isBusyAi(e) ? busyWaits : waits)[i] ?? waits[i]))
      if (stop()) throw e
    }
  }
}

export const SHOP_RECEIPT_DOC = 'ใบเสร็จจากโชว์รูม'
export function parseDocReply(text, { shop = '' } = {}) {
  let raw = {}, partial = false
  try { raw = JSON.parse(String(text || '').match(/\{[\s\S]*\}/)?.[0] || '{}') } catch { raw = repairJson(text) || {}; partial = !!Object.keys(raw).length }
  if (!partial && !Object.keys(raw).length && /\{/.test(String(text || ''))) { const r = repairJson(text); if (r && Object.keys(r).length) { raw = r; partial = true } }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {}
  let category = looseCategory(raw.category, DOC_CATEGORIES) || 'other'
  // (v1.0.2866) ใบเสร็จที่ร้านเราออกให้ลูกค้า (เงินจอง/ดาวน์) ≠ ค่าใช้จ่ายของพนักงาน → เอกสารในแฟ้มลูกค้า ไม่ชวนเบิก
  const rcpt = category === 'receipt' && raw.receipt && typeof raw.receipt === 'object' ? raw.receipt : null
  const shopReceipt = !!rcpt && !!str(raw.customer?.name) && (looseYes(rcpt.toCustomer) || isOurShop(str(rcpt.vendor), shop))
  if (shopReceipt) { category = 'customer_doc'; raw = { ...raw, customer: { ...raw.customer, docTypes: [SHOP_RECEIPT_DOC], income: 0 } } }
  const keyPoints = (Array.isArray(raw.keyPoints) ? raw.keyPoints : []).map(str).filter(Boolean).slice(0, 12)
  const programs = PROGRAM_CATEGORIES.includes(category) && Array.isArray(raw.programs)
    ? raw.programs.filter(p => p && typeof p === 'object').map(p => ({ ...p, title: str(p.title), models: str(p.models), financeCo: str(p.financeCo), gift: str(p.gift), conditions: str(p.conditions), note: str(p.note), type: p.type || (category === 'finance_rate' ? 'finance' : 'brand'), ...ratesFromPays(p) }))
    : []
  if (shopReceipt && num(rcpt.amount) > 0) keyPoints.unshift(`ร้านออกใบเสร็จให้ลูกค้า ${num(rcpt.amount).toLocaleString('en-US')} บาท${ymd(rcpt.date) ? ` วันที่ ${dmy(ymd(rcpt.date))}` : ''}${str(rcpt.what) ? ` (${str(rcpt.what).slice(0, 60)})` : ''}`)
  let customer = null
  const spare = loosePhones(raw.customer?.phone).others
  if (spare.length && PERSON_CATEGORIES.includes(category)) keyPoints.push(`เบอร์สำรอง: ${spare.join(', ')}`)
  let byPhone = null // (v1.0.2977) ไม่มีชื่อลูกค้า → หาเจ้าของจากเบอร์ (namedByPhone) หรือรอคนบอก
  if (PERSON_CATEGORIES.includes(category) && raw.customer && typeof raw.customer === 'object') {
    const c = raw.customer
    customer = {
      name: stripTitle(str(c.name)),
      phone: loosePhones(c.phone).phone, // (v1.0.2809)
      docTypes: (Array.isArray(c.docTypes) ? c.docTypes : str(c.docTypes).split(/[,、]/)).map(str).filter(Boolean).slice(0, 8),
      occupation: str(c.occupation),
      income: num(c.income),
      ...(num(c.debt) >= 500 && num(c.debt) < 500000 ? { debt: Math.round(num(c.debt)) } : {}),
      employer: str(c.employer),
      province: str(c.province),
      birthDate: okBirth(ymd(c.birthDate)),
      ...(ymd(c.licenseExpiry) ? { licenseExpiry: ymd(c.licenseExpiry) } : {}),
      ...(ymd(c.idExpiry) ? { idExpiry: ymd(c.idExpiry) } : {}),
    }
    if (!customer.name) { if (customer.phone || customer.income || customer.occupation || customer.birthDate || customer.docTypes.length) byPhone = customer; customer = null } // ไม่มีชื่อ → เก็บที่อ่านได้ไว้ลงตอนบอกเจ้าของ
  }
  let rival = null
  if (category === 'rival_quote' || category === 'own_quote') {
    const v = raw.rival && typeof raw.rival === 'object' ? raw.rival : {}
    rival = { dealer: str(v.dealer), brand: str(v.brand), model: str(v.model), price: num(v.price), discount: num(v.discount), gifts: (Array.isArray(v.gifts) ? v.gifts : str(v.gifts).split(/[,、]/)).map(str).filter(Boolean).slice(0, 8),
      down: num(v.down), downPct: num(v.downPct), months: num(v.months), rate: num(v.rate), monthly: num(v.monthly), validTo: ymd(v.validTo), ...(str(v.sales) ? { sales: str(v.sales).slice(0, 60) } : {}), ...(looseYes(v.signed) ? { signed: true } : {}) }
  }
  const leads = category === 'lead_list' && Array.isArray(raw.leads)
    ? raw.leads.filter(x => x && typeof x === 'object').map(x => ({ x, tel: loosePhones(x.phone) })).map(({ x, tel }) => ({ name: stripTitle(str(x.name)), phone: tel.phone, lineId: str(x.lineId), model: str(x.model), note: withSparePhone(str(x.note), tel.others).slice(0, 200), ...cleanFollowRow(x) }))
        .filter(x => x.name && (hasContact(x) || x.next || x.note)).slice(0, raw.table === true ? 500 : 50)
    : DOC_LINKS[category]?.leads ? DOC_LINKS[category].leads(cleanLinks(category, raw.link ?? raw.links)) : [] // (v1.0.2953) ใบแนะนำเพื่อน
  // (v1.0.2718) 🧩 ราคาของแต่ง
  const ACC_CAT_KEYS = ['charging', 'protect', 'comfort', 'exterior']
  const accs = category === 'accessory_list' && Array.isArray(raw.accs)
    ? raw.accs.filter(x => x && typeof x === 'object').map(x => ({ name: str(x.name).slice(0, 80), price: Math.round(num(x.price)), cost: Math.round(num(x.cost)) || 0, cat: ACC_CAT_KEYS.includes(str(x.cat)) ? str(x.cat) : 'comfort', model: str(x.model).slice(0, 60) }))
        .filter(x => x.name && x.price >= 50 && x.price <= 2000000).slice(0, raw.table === true ? 500 : 60)
    : []
  const prices = category === 'price_list' && Array.isArray(raw.prices)
    ? raw.prices.filter(x => x && typeof x === 'object').map(x => ({ brand: str(x.brand), model: str(x.model), variant: str(x.variant), price: Math.round(num(x.price)) }))
        .filter(x => x.model && x.price >= 100000 && x.price <= 50000000).slice(0, 60)
    : []
  let car = null
  if (category === 'trade_in') {
    const v = raw.car && typeof raw.car === 'object' ? raw.car : {}
    let year = num(v.year); if (year > 2400) year -= 543
    car = { brand: str(v.brand), model: str(v.model), year: year > 1950 && year < 2100 ? year : 0, color: str(v.color), plate: str(v.plate), province: str(v.province), mileage: num(v.mileage), loan: v.loan === true || /^(true|yes|ใช่|มี)$/i.test(str(v.loan)), financeCo: str(v.financeCo),
      ...(num(v.offer) > 1000 && num(v.offer) < 2e7 ? { offer: Math.round(num(v.offer)) } : {}), ...(num(v.market) > 1000 && num(v.market) < 2e7 ? { market: Math.round(num(v.market)) } : {}), ...(num(v.loanLeft) > 0 && num(v.loanLeft) < 2e7 ? { loanLeft: Math.round(num(v.loanLeft)) } : {}), ...(/^[A-D][+-]?$/i.test(str(v.grade)) ? { grade: str(v.grade).toUpperCase() } : {}),
      ...(looseYes(v.payoff) && num(v.loanLeft) > 0 ? { payoff: true, loan: true, ...(ymd(v.payoffUntil) ? { payoffUntil: ymd(v.payoffUntil) } : {}) } : {}),
      ...(looseYes(v.photo) ? { photo: true } : {}), ...(Array.isArray(v.issues) && v.issues.length ? { issues: v.issues.map(x => str(x).slice(0, 80)).filter(Boolean).slice(0, 6) } : {}),
      ...(/^[A-Z0-9]{11,17}$/.test(vinK(str(v.vin))) ? { vin: vinK(str(v.vin)).slice(0, 17) } : {}) }
  }
  if (car?.photo) { delete car.offer; delete car.market } // (v1.0.2713) รูปถ่ายรถ: ราคาต้องให้คนประเมินจริง
  let finance = null
  if (category === 'finance_result') {
    const v = raw.finance && typeof raw.finance === 'object' ? raw.finance : {}
    finance = { result: looseFinResult(v.result), bank: str(v.bank), loanAmount: Math.round(num(v.loanAmount)), down: Math.round(num(v.down)), months: Math.round(num(v.months)), rate: num(v.rate), monthly: Math.round(num(v.monthly)), conditions: str(v.conditions).slice(0, 200), reason: str(v.reason).slice(0, 200), car: str(v.car).slice(0, 80) }
  }
  // (v1.0.2864) สัญญาเช่าซื้อที่เซ็นแล้ว / ใบสั่งซื้อ (PO) จากไฟแนนซ์ = เลยขั้นอนุมัติแล้ว
  if (finance) {
    const v = raw.finance || {}, st = str(v.stage).toLowerCase()
    const stage = /^po$|ใบสั่งซื้อ|purchase/.test(st) ? 'po' : /sign|เซ็น/.test(st) && !/ยังไม่|not/.test(st) ? 'signed' : ''
    if (stage && ['approved', 'pending'].includes(finance.result)) { finance.result = 'approved'; finance.stage = stage; if (ymd(v.signDate)) finance.signDate = ymd(v.signDate) }
    // (v1.0.2954) เลขที่สัญญา + วันครบกำหนดงวดแรก
    if (finance.result === 'approved') { if (str(v.contractNo)) finance.contractNo = str(v.contractNo).slice(0, 40); if (ymd(v.firstDue)) finance.firstDue = ymd(v.firstDue) }
  }
  let slip = null
  if (category === 'payment_slip') {
    const v = raw.slip && typeof raw.slip === 'object' ? raw.slip : {}
    const at = looseDateTime(v.paidAt)
    slip = { amount: Math.round(num(v.amount) * 100) / 100, paidAt: at, bank: str(v.bank), toName: str(v.toName).slice(0, 80), ref: str(v.ref).replace(/[^0-9A-Za-z]/g, '').slice(-4), purpose: str(v.purpose).slice(0, 40), ...(payMethod(v.method) ? { method: payMethod(v.method) } : {}) }
  }
  let insurance = null
  if (category === 'insurance_policy') {
    const v = raw.insurance && typeof raw.insurance === 'object' ? raw.insurance : {}
    const type = insType(v.type)
    let year = num(v.year); if (year > 2400) year -= 543
    insurance = { insurer: str(v.insurer).slice(0, 60), policyNo: str(v.policyNo).slice(0, 40), type, premium: Math.round(num(v.premium)), coverAmount: Math.round(num(v.coverAmount)), startDate: ymd(v.startDate), expiryDate: ymd(v.expiryDate),
      plate: str(v.plate).slice(0, 20), province: str(v.province).slice(0, 30), model: str(v.model).slice(0, 60), year: year > 1950 && year < 2100 ? year : 0 }
    // (v1.0.2870) ใบเสนอ/เปรียบเทียบเบี้ยประกัน = ยังไม่ได้ซื้อ → เก็บเป็นข้อเสนอในแฟ้ม ไม่สร้างกรมธรรม์/ไม่เตือนต่ออายุ
    const offers = (Array.isArray(v.offers) ? v.offers : []).filter(o => o && typeof o === 'object').map(o => ({ insurer: str(o.insurer).slice(0, 60), type: insType(o.type), premium: Math.round(num(o.premium)), coverAmount: Math.round(num(o.coverAmount)), repair: /ศูนย์|ห้าง|dealer/i.test(str(o.repair)) ? 'ศูนย์' : /อู่/.test(str(o.repair)) ? 'อู่' : '' })).filter(o => o.insurer && o.premium > 0).slice(0, 8)
    if (v.isQuote === true || /^(true|yes|ใช่)$/i.test(str(v.isQuote)) || (offers.length > 1 && !insurance.policyNo)) insurance = { ...insurance, isQuote: true, policyNo: '', expiryDate: '', startDate: '', offers: offers.length ? offers : insurance.insurer && insurance.premium > 0 ? [{ insurer: insurance.insurer, type, premium: insurance.premium, coverAmount: insurance.coverAmount, repair: '' }] : [] }
  }
  let chat = null
  if (category === 'chat_capture') {
    const v = raw.chat && typeof raw.chat === 'object' ? raw.chat : {}
    const arr = x => (Array.isArray(x) ? x : str(x) ? [x] : []).map(str).filter(Boolean).slice(0, 5).map(t => t.slice(0, 120))
    chat = { model: str(v.model).slice(0, 60), color: str(v.color).slice(0, 30), ...chatMoney(num(v.budget), num(v.monthly)), downPct: num(v.downPct), months: Math.round(num(v.months)), when: str(v.when).slice(0, 60),
      interest: looseInterest(v.interest), questions: arr(v.questions), objections: arr(v.objections), nextStep: str(v.nextStep).slice(0, 160), reply: str(v.reply).slice(0, 600),
      ...(ymd(v.tdDate) ? { tdDate: ymd(v.tdDate), ...(looseTime(v.tdTime) ? { tdTime: looseTime(v.tdTime) } : {}) } : {}) }
    const cp = cleanComplaint(v.complaint); if (cp) chat.complaint = cp
  }
  let cars = []
  if (category === 'stock_list' && Array.isArray(raw.cars)) {
    const seen = new Set()
    cars = raw.cars.filter(x => x && typeof x === 'object').map(x => ({ brand: str(x.brand).slice(0, 30), model: str(x.model).slice(0, 60), variant: str(x.variant).slice(0, 60), color: str(x.color).slice(0, 40), vin: vinK(str(x.vin)).slice(0, 17), eta: ymd(x.eta), arrived: looseYes(x.arrived), ...(d => d.length ? { damage: d } : {})(cleanDamage(x.damage)) }))
      .filter(x => (x.model || x.vin) && (!x.vin || !seen.has(x.vin)) && (x.vin ? seen.add(x.vin) : true)).slice(0, raw.table === true ? 500 : 80)
  }
  // (v1.0.2737) 🗓️ ตารางนัดส่งมอบ (ใช้ช่อง cars)
  if (category === 'delivery_plan' && Array.isArray(raw.cars)) {
    cars = raw.cars.filter(x => x && typeof x === 'object').map(x => ({ custName: str(x.custName).slice(0, 80), bookingNo: str(x.bookingNo).slice(0, 40), vin: vinK(str(x.vin)).slice(0, 17),
      model: str(x.model).slice(0, 60), color: str(x.color).slice(0, 40), date: ymd(x.date), time: looseTime(x.time), sales: str(x.sales).slice(0, 60) }))
      .filter(x => (x.custName || x.bookingNo || x.vin) && x.date).slice(0, raw.table === true ? 500 : 60)
  }
  if (category === 'finance_list' && Array.isArray(raw.cars)) { // (v1.0.2906)
    cars = raw.cars.filter(x => x && typeof x === 'object' && str(x.custName)).slice(0, raw.table === true ? 500 : 80).map(v => ({ custName: str(v.custName).slice(0, 80), phone: loosePhones(v.phone).phone, result: looseFinResult(v.result), bank: str(v.bank).slice(0, 60),
      loanAmount: Math.round(num(v.loanAmount)), down: Math.round(num(v.down)), months: Math.round(num(v.months)), rate: num(v.rate), monthly: Math.round(num(v.monthly)), conditions: str(v.conditions).slice(0, 200), reason: str(v.reason).slice(0, 200) }))
  }
  if (category === 'finance_payout') cars = cleanFinPayRows(raw.cars, raw.table === true ? 500 : 80) // (v1.0.2908)
  if (category === 'plate_list') cars = cleanPlateRows(raw.cars, raw.table === true ? 500 : 80) // (v1.0.2779)
  if (category === 'commission_list') cars = cleanCommissionRows(raw.cars, raw.table === true ? 500 : 120) // (v1.0.2786)
  if (category === 'booking_list') cars = cleanBookingRows(raw.cars, raw.table === true ? 500 : 120) // (v1.0.2785)
  let target = null
  if (category === 'sales_target') target = parseTarget(raw.target, raw.validFrom || raw.validTo)
  let receipt = null
  if (category === 'receipt') {
    const v = raw.receipt && typeof raw.receipt === 'object' ? raw.receipt : {}
    const c = str(v.cat).toLowerCase()
    receipt = { vendor: str(v.vendor).slice(0, 80), amount: Math.round(num(v.amount) * 100) / 100, date: ymd(v.date), cat: RECEIPT_CATS.includes(c) ? c : 'other', what: str(v.what).slice(0, 120), vat: looseYes(v.vat) }
  }
  // (v1.0.2691) 📝 ใบจองกระดาษ
  let booking = null
  if (category === 'booking_form' && raw.booking && typeof raw.booking === 'object') {
    const v = raw.booking
    booking = { bookingNo: str(v.bookingNo).slice(0, 40), date: ymd(v.date), model: str(v.model).slice(0, 80), variant: str(v.variant).slice(0, 80), color: str(v.color).slice(0, 40),
      price: num(v.price), discount: num(v.discount), deposit: num(v.deposit), down: num(v.down), financeCo: str(v.financeCo).slice(0, 60), months: num(v.months), sales: str(v.sales).slice(0, 60), signed: looseYes(v.signed) }
  }
  // (v1.0.2731) 📦 ใบส่งมอบรถ (ใช้ช่อง booking เดียวกับใบจอง)
  if (category === 'delivery_form' && raw.booking && typeof raw.booking === 'object') {
    const v = raw.booking
    booking = { bookingNo: str(v.bookingNo).slice(0, 40), date: ymd(v.date), model: str(v.model).slice(0, 80), variant: str(v.variant).slice(0, 80), color: str(v.color).slice(0, 40),
      vin: vinK(str(v.vin)).slice(0, 24), plate: str(v.plate).slice(0, 30), signed: looseYes(v.signed),
      owed: (Array.isArray(v.owed) ? v.owed : []).map(x => str(x).slice(0, 80)).filter(Boolean).slice(0, 8) }
  }
  // (v1.0.2777) 📤 ใบขอถอนจอง (ใช้ช่อง booking เดียวกับใบจอง)
  if (category === 'withdraw_form' && raw.booking && typeof raw.booking === 'object') {
    const v = raw.booking
    booking = { bookingNo: str(v.bookingNo).slice(0, 40), date: ymd(v.date), model: str(v.model).slice(0, 80), deposit: num(v.deposit), refund: num(v.refund), reason: maskSensitive(str(v.reason)).slice(0, 200), competitor: str(v.competitor).slice(0, 60), signed: looseYes(v.signed) }
  }
  // (v1.0.2734) ⭐ แบบประเมินความพึงพอใจกระดาษ
  let survey = null
  if (category === 'csat_form' && raw.survey && typeof raw.survey === 'object') {
    const v = raw.survey
    const sc = Math.round(num(v.csat)), np = v.nps === '' || v.nps == null ? null : Math.round(num(v.nps))
    survey = { csat: sc >= 1 && sc <= 5 ? sc : 0, nps: np != null && np >= 0 && np <= 10 ? np : null, comment: str(v.comment).slice(0, 500), model: str(v.model).slice(0, 80), date: ymd(v.date),
      kind: v.kind === 'service' ? 'service' : 'delivery', staff: str(v.staff).slice(0, 60) }
  }
  // (v1.0.2696) 🚗 ใบขอทดลองขับ
  let td = null
  if (category === 'testdrive_form') {
    const v = raw.td && typeof raw.td === 'object' ? raw.td : {}
    td = { model: str(v.model).slice(0, 80), date: ymd(v.date), time: looseTime(v.time), signed: looseYes(v.signed) }
  }
  // (v1.0.2645) AI ตอบว่าร้านอื่น แต่ชื่อร้านในใบคือร้านเรา → ใบเสนอของเราเอง
  const cat2 = category === 'rival_quote' && rival && isOurShop(rival.dealer, shop) ? 'own_quote' : category
  const others = cleanOthers(raw.others, category, DOC_CATEGORIES, { who: customer?.name || str(raw.customer?.name) })
  const out = {
    category: cat2,
    title: str(raw.title).slice(0, 120) || DOC_CATEGORIES[category].label,
    summary: str(raw.summary).slice(0, 2000),
    keyPoints,
    brand: str(raw.brand),
    models: str(raw.models),
    validFrom: ymd(raw.validFrom),
    validTo: ymd(raw.validTo),
    programs,
    customer,
    ...(byPhone ? { byPhone } : {}),
    rival: cat2 === 'own_quote' ? null : rival,
    quote: cat2 === 'own_quote' ? rival : null,
    car,
    leads,
    prices,
    ...(accs.length ? { accs } : {}),
    finance,
    slip,
    insurance,
    chat,
    receipt,
    cars,
    target,
    ...(booking ? { booking } : {}),
    ...(td ? { td } : {}),
    ...(survey ? { survey } : {}),
    ...(DOC_LINKS[category] ? { links: cleanLinks(category, raw.link ?? raw.links) } : {}),
    memory: str(raw.memory).slice(0, 3000),
    ...(partial || (raw.table === true && raw.partial === true) ? { partial: true } : {}),
    ...(DATE_CATEGORIES.includes(category) && cleanDates(raw.dates, category).length ? { dates: cleanDates(raw.dates, category) } : {}), // (v1.0.2871)
    ...(others.length ? { others } : {}), // (v1.0.2863) ฉบับอื่นในไฟล์เดียวกัน
    ...(emptyReply(raw) ? { unread: true } : {}),
    ...(retakeText(raw.retake) ? { retake: retakeText(raw.retake) } : {}),
  }
  if (PERSON_CATEGORIES.includes(category)) { out.summary = maskSensitive(out.summary); out.keyPoints = out.keyPoints.map(maskSensitive); out.memory = maskSensitive(out.memory) }
  return out
}

// (v1.0.2701) 👥 เอกสารเป็นของคนอื่น (ผู้ค้ำ ผู้กู้ร่วม คู่สมรส) แต่ผูกกับลูกค้าคนนี้ → คืนชื่อในเอกสาร ('' = คนเดียวกัน/ไม่รู้)
// เทียบชื่อจริงแบบยอมให้ AI อ่านผิดเล็กน้อย (คล้าย ≥ 75%) · เบอร์ตรงกัน = คนเดียวกัน · นามสกุลตรงแต่ชื่อต่าง = คนในครอบครัว (คนอื่น)
const simi = (a, b) => {
  if (!a || !b) return 0
  if (a === b) return 1
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 1; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return 1 - d[m][n] / Math.max(m, n)
}
export function otherPersonDoc(dc = null, c = null) {
  const nm = String(dc?.name || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim()
  if (!nm || !c) return ''
  const p9 = x => String(x || '').replace(/\D/g, '').slice(-9)
  if (p9(dc.phone).length === 9 && p9(dc.phone) === p9(c.phone)) return ''
  const first = String(c.firstName || '').replace(/\s+/g, '').toLowerCase()
  if (!first) return ''
  const [df = ''] = nm.toLowerCase().split(/\s+/)
  const full = nm.replace(/\s+/g, '').toLowerCase(), cFull = (first + String(c.lastName || '')).replace(/\s+/g, '').toLowerCase()
  if (simi(df, first) >= 0.75 || simi(full, cFull) >= 0.8) return ''
  const nick = String(c.nickname || '').replace(/\s+/g, '').toLowerCase()
  if (nick && df === nick) return ''
  return nm
}
// (v1.0.2705) ลีดที่มีแต่ชื่อ (ยังไม่มีนามสกุล) + เอกสารทางการของคนเดียวกัน → เติมนามสกุลให้ (ไม่ทับที่มีอยู่)
const NAME_DOCS = ['customer_doc', 'booking_form', 'delivery_form', 'testdrive_form', 'finance_result', 'insurance_policy']
export function lastNameFill(category, dc = null, c = null) {
  if (!NAME_DOCS.includes(category) || !c || String(c.lastName || '').trim() || !String(c.firstName || '').trim()) return null
  const parts = String(dc?.name || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)
  if (parts.length < 2) return null
  const last = parts.slice(1).join(' ').slice(0, 60)
  if (!/^[\u0E00-\u0E7Fa-zA-Z][\u0E00-\u0E7Fa-zA-Z .'-]*$/.test(last)) return null
  if (simi(parts[0].toLowerCase(), String(c.firstName).replace(/\s+/g, '').toLowerCase()) < 0.75) return null
  return { lastName: last }
}
export const otherPersonLine = (who, name) => `👥 เอกสารนี้เป็นของ ${who} (ไม่ใช่ชื่อ ${name}) — เก็บในแฟ้มเป็นเอกสารประกอบ (ผู้ค้ำ/ผู้กู้ร่วม/คู่สมรส) · ไม่เอาวันเกิด/รายได้/อาชีพ/ใบขับขี่ไปใส่ข้อมูลลูกค้า และไม่ติ๊กเอกสารผู้กู้หลัก`

// (v1.0.2698) 📷 รูปไม่ชัด — AI บอกเหตุผลให้ถ่ายใหม่ · "ไม่มี/ชัด/-" = ไม่ต้องถ่ายใหม่
export function retakeText(v) {
  const t = str(v).replace(/\s+/g, ' ').slice(0, 120)
  if (!t || t.length < 4 || /^(?:-|ไม่มี|ไม่ต้อง|ชัด(?:เจน)?(?:ดี)?|อ่านได้(?:ชัด)?|none|n\/a|null|ok|false)\.?$/i.test(t)) return ''
  return t
}
export const RETAKE_HINT = 'ถ่ายใหม่ให้เต็มกรอบ ไม่เอียง ไม่มีแสงสะท้อน แล้วโยนอีกครั้ง'

// ข้อความที่จะเก็บเข้าคลังความรู้ (kb_articles → LAMI ค้นเจอเมื่อถามเรื่องที่เกี่ยวข้อง)
export function knowledgeContent(r = {}, { fileName = '', today = '' } = {}) {
  const dmyBE = s => s ? dmy(s) : ''
  const lines = []
  if (r.summary) lines.push(r.summary)
  if (r.keyPoints?.length) lines.push('', 'ข้อสำคัญ:', ...r.keyPoints.map(k => `• ${k}`))
  if (r.memory && r.memory !== r.summary) lines.push('', r.memory)
  const meta = []
  if (r.brand || r.models) meta.push(`รถ: ${[r.brand, r.models].filter(Boolean).join(' ')}`)
  if (r.validFrom || r.validTo) meta.push(`ใช้ได้: ${dmyBE(r.validFrom) || '-'} ถึง ${dmyBE(r.validTo) || '-'}`)
  if (fileName) meta.push(`จากไฟล์: ${fileName}`)
  if (today) meta.push(`AI อ่านเมื่อ ${dmyBE(today)}`)
  if (meta.length) lines.push('', meta.join(' · '))
  return lines.join('\n').trim()
}

// บันทึกในแฟ้มลูกค้า (customer_notes) — สั้น อ่านง่าย ไม่มีเลขบัตร
export function customerNoteText(r = {}, fileName = '') {
  const c = r.customer || {}
  const bits = [`📄 AI อ่านเอกสาร${c.docTypes?.length ? `: ${c.docTypes.join(', ')}` : ''}`]
  if (r.summary) bits.push(r.summary)
  const extra = [c.occupation && `อาชีพ ${c.occupation}`, c.employer && `ที่ทำงาน ${c.employer}`, c.income && `รายได้ ${Math.round(c.income).toLocaleString('en-US')} บาท/เดือน`].filter(Boolean)
  if (extra.length) bits.push(extra.join(' · '))
  if (r.rival) bits.push(rivalLine(r.rival))
  if (r.quote) bits.push(ownQuoteLine(r.quote))
  if (r.finance) bits.push(finResultLine(r.finance))
  if (r.slip) bits.push(slipLine(r.slip))
  if (r.insurance) bits.push(insuranceLine(r.insurance))
  if (r.chat) bits.push(chatLines(r.chat).join('\n'))
  if (r.category === 'delivery_form' && r.booking) bits.push(deliveryNoteLine(r.booking))
  if (r.category === 'withdraw_form' && r.booking) bits.push(withdrawNoteLine(r.booking))
  if (r.survey) bits.push(surveyLine(r.survey))
  if (r.car) bits.push(`🔄 รถเทิร์น: ${tradeInCarText(r.car)}${r.car.plate ? ` · ทะเบียน ${[r.car.plate, r.car.province].filter(Boolean).join(' ')}` : ''}${r.car.loan ? ` · ยังติดไฟแนนซ์${r.car.financeCo ? ` (${r.car.financeCo})` : ''}` : ''}${payoffText(r.car)}`)
  if (fileName) bits.push(`(ไฟล์ ${fileName})`)
  return maskSensitive(bits.join('\n')).slice(0, 1500)
}

// แผนการบันทึกเริ่มต้นของแต่ละประเภท (ติ๊กไว้ให้ก่อน ผู้ใช้เอาออกได้)
export function defaultSavePlan(r = {}) {
  return {
    programs: PROGRAM_CATEGORIES.includes(r.category) && (r.programs || []).length > 0,
    knowledge: !NO_KB_CATEGORIES.includes(r.category) && r.category !== 'other' && !!(r.summary || r.memory),
    customer: PERSON_CATEGORIES.includes(r.category) && !!r.customer,
    ...(r.category === 'lead_list' ? { leads: (r.leads || []).length > 0 } : DOC_LINKS[r.category]?.leads ? { leads: (r.leads || []).some(hasContact) } : {}),
    ...(r.category === 'stock_list' ? { stock: (r.cars || []).length > 0 } : {}),
    ...(r.category === 'delivery_plan' ? { dplan: (r.cars || []).length > 0 } : {}),
    ...(r.category === 'finance_list' ? { finlist: (r.cars || []).length > 0 } : {}),
    ...(r.category === 'finance_payout' ? { finpay: (r.cars || []).length > 0 } : {}),
    ...(r.category === 'plate_list' ? { plates: (r.cars || []).length > 0 } : {}),
    ...(r.category === 'booking_list' ? { blist: (r.cars || []).length > 0 } : {}),
    ...(r.category === 'sales_target' ? { target: !!r.target } : {}),
    ...(r.dates?.length ? { dates: true } : {}),
    ...(r.links ? { links: r.links.length > 0 } : {}),
  }
}

// เดาว่าเป็นเอกสารประเภทอะไรจากชื่อไฟล์ (บอกใบ้ AI เฉยๆ)
export function hintFromName(name = '') {
  const s = String(name).toLowerCase()
  if (fileKind({ name }) === 'audio') return AUDIO_HINT
  if (/ถอนจอง|ยกเลิก.*จอง|คืนเงินจอง/.test(s)) return 'น่าจะเป็นใบขอถอนจองของลูกค้า (withdraw_form)'
  if (/อนุมัติ|approv|ผลพิจารณา|ผลไฟแนน|ไม่ผ่าน|reject/.test(s)) return 'น่าจะเป็นผลพิจารณาไฟแนนซ์ของลูกค้า'
  if (/เป้าขาย|เป้ายอด|เป้าส่งมอบ|sales ?target|target 25|target 20/.test(s)) return 'น่าจะเป็นเป้าขายจากแบรนด์/บริษัท'
  if (/กรมธรรม์|policy|ต่อประกัน|ตารางประกัน/.test(s)) return 'น่าจะเป็นกรมธรรม์ประกันรถของลูกค้า'
  if (/สลิป|slip|โอนเงิน|transfer/.test(s)) return 'น่าจะเป็นสลิปโอนเงินของลูกค้า'
  if (/^(?:screenshot|line_|แชต|chat)/.test(s)) return 'ถ้าเป็นรูปแคปหน้าจอแชตกับลูกค้า ให้เป็น chat_capture'
  if (/ดอกเบี้ย|rate|ไฟแนนซ์|finance|leasing/.test(s)) return 'น่าจะเป็นตารางดอกเบี้ยไฟแนนซ์'
  if (/แคมเปญ|campaign|โปร|promo|bulletin|บูโร/.test(s)) return 'น่าจะเป็นประกาศแคมเปญ'
  if (/บัตร|idcard|id_card|ทะเบียนบ้าน|สลิป|slip|statement/.test(s)) return 'น่าจะเป็นเอกสารลูกค้า'
  if (/ราคา|price|spec|สเปค/.test(s)) return 'น่าจะเป็นราคา/สเปครถ'
  if (/ส่งมอบ|delivery|รับรถ/.test(s)) return 'น่าจะเป็นใบส่งมอบรถ (คันเดียว = delivery_form) หรือตารางนัดส่งมอบ (หลายคัน = delivery_plan)' // (v1.0.2741)
  if (/ค่าคอม|commission|incentive/.test(s)) return 'อาจเป็นใบแจ้งค่าคอมรายคันของเซลส์ (commission_list) หรือประกาศอัตราค่าคอมของร้าน (commission_rule)'
  if (/รายการจอง|รายงานจอง|ยอดจอง|booking ?(?:list|report)/.test(s)) return 'น่าจะเป็นรายการจองรถหลายคัน (booking_list)'
  if (/ป้ายขาว|ป้ายทะเบียน|งานทะเบียน/.test(s)) return 'น่าจะเป็นรายการป้ายทะเบียนที่มาแล้ว (plate_list)'
  if (/ประเมิน|ความพึงพอใจ|survey|csat|แบบสอบถาม/.test(s)) return 'น่าจะเป็นแบบประเมินความพึงพอใจของลูกค้า (csat_form)'
  return ''
}
// (v1.0.2742) แชต LINE ยาวเกิน → เก็บหัวไฟล์ (ชื่อห้อง) + ข้อความล่าสุด (ท้ายไฟล์สำคัญกว่าต้นไฟล์)
export function chatTail(text = '', max = MAX_TEXT_CHARS) {
  const s = String(text || '')
  if (s.length <= max || !hintFromText(s)) return s
  const head = s.slice(0, s.indexOf('\n') > 0 && s.indexOf('\n') < 200 ? s.indexOf('\n') : 120)
  let tail = s.slice(s.length - (max - head.length - 80))
  const nl = tail.indexOf('\n'); if (nl >= 0 && nl < 400) tail = tail.slice(nl + 1)
  return `${head}\n(ตัดข้อความเก่าออก — เหลือช่วงล่าสุด)\n${tail}`
}
// (v1.0.2748) AI จัดหมวดผิด → ผู้ใช้เลือกหมวดที่ถูก แล้วอ่านใหม่โดยบอก AI ตรงๆ
export function catHintText(key = '') {
  const c = DOC_CATEGORIES[key]
  return c ? `ผู้ใช้ยืนยันว่าเอกสารนี้คือ "${c.label}" — ต้องตอบ category เป็น "${key}" และใส่ข้อมูลตามรูปแบบของหมวดนี้ให้ครบ` : ''
}
// (v1.0.2749) คำที่คนพิมพ์ → หมวด (LINE "อ่านใหม่ CODE เป็น ใบส่งมอบ") — คำยาว/เฉพาะก่อน
const CAT_WORDS = [
  ['customer_doc', /มอบอำนาจ|ทะเบียนสมรส|เปลี่ยนชื่อ(?!\s*(?:ผู้|ใน|คน|ใบจอง))|หนังสือรับรอง\s*(?:บริษัท|เงินเดือน|นิติบุคคล)|ยืนยันเงินเดือน|ภพ\.?\s*20/],
  // (v1.0.2964) ชื่อเอกสารที่ทีมขายพิมพ์กันจริง
  ['bank_statement', /เดินบัญชี\s*(?:ของ)?\s*(?:ร้าน|บริษัทเรา|โชว์รูม)/],
  ['customer_doc', /เดินบัญชี|ใบขับขี่|พาสปอร์ต|หนังสือเดินทาง|passport|work\s*permit|เวิร์[คก]\s*เพอร์มิต|ใบอนุญาตทำงาน|ภ\.?\s*ง\.?\s*ด|(?:50|ห้าสิบ)\s*ทวิ|ทะเบียนพาณิชย์|ทะเบียนการค้า|โฉนด|สัญญาเช่า\s*(?:บ้าน|ห้อง|หอ|คอนโด)|ทะเบียนหย่า|การหย่า|ใบหย่า|สลิป\s*เงินเดือน|เครดิตบูโร/i],
  ['insurance_policy', /พ\.?\s*ร\.?\s*บ\.?(?!ี)/], ['trade_in', /โอนลอย|เล่ม(?:เขียว|รถ|น้ำเงิน)/],
  ['pdi_form', /pdi|พีดีไอ|ตรวจรถก่อนส่ง/i], ['plate_list', /ใบนัด\s*(?:รับ)?\s*(?:ทะเบียน|ป้าย)/], ['car_invoice', /ใบลดหนี้/], ['delivery_form', /ใบมอบรถ/],
  ['fleet_request', /สั่งซื้อรถ\s*(?:ของ)?\s*(?:บริษัท|หน่วยงาน|ราชการ)/], ['booking_list', /รายงาน\s*(?:ยอด)?\s*ขาย/],
  ['gear_doc', /สมุดรับประกัน/],
  ['receipt', /หัก\s*ณ?\s*ที่จ่าย/],
  ['shop_receipt', /ใบเสร็จ(?:รับเงิน)?\s*(?:ที่)?(?:ร้าน|เรา|โชว์รูม)?\s*(?:ออกให้)?\s*(?:ของ)?\s*(?:ลูกค้า|เงินจอง|เงินดาวน์|ค่ารถ)|ใบรับเงิน/], ['used_buy', /รับซื้อ\s*รถ|ซื้อขาย\s*รถ\s*(?:เก่า|มือสอง)|รถมือสอง/], ['commission_rule', /(?:อัตรา|กติกา|ประกาศ|ตาราง|เรท)\s*(?:จ่าย)?\s*(?:ค่าคอม|คอมมิชชั่น|อินเซน)/],
  ['loan_form', /(?:ใบ)?(?:สมัคร|คำขอ|ขอ)\s*(?:สินเชื่อ|เช่าซื้อ|กู้|ไฟแนนซ์)/],
  ['red_plate', /ป้ายแดง/],
  ['shop_faq', /คำถาม(?:ที่)?(?:ลูกค้า)?(?:ถาม)?บ่อย|ถาม.?ตอบ|คำตอบของร้าน|\bfaq\b|q&a/i],
  ['visit_log', /สมุด(?:เยี่ยม|ลงชื่อ|ลงทะเบียน)|เยี่ยมชม|walk.?in|วอล์?คอิน|ลูกค้าเข้าร้าน/i],
  ['referral_form', /แนะนำเพื่อน|เพื่อนแนะนำ|ใบแนะนำ|friend\s*get/i], ['pdpa_form', /pdpa|พีดีพีเอ|ความยินยอม|ใบยินยอม(?!ทดลองขับ)|ข้อมูลส่วนบุคคล/i],
  ['ins_offer', /ใบเสนอ\s*(?:ราคา)?\s*(?:เบี้ย|ประกัน)/], ['customer_doc', /บูโร|คู่สมรส|ทะเบียนสมรส|ผู้ค้ำ|คนค้ำ/], ['price_list', /โบรชัวร์|เทียบรุ่น|แคตตาล็อก/], // (v1.0.2972)
  ['gift_form', /(?:ใบ)?เบิก\s*(?:ของแถม|ของแต่ง|อุปกรณ์)|ใบ\s*(?:สรุป)?\s*ของแถม|สั่งติดตั้งของแต่ง/],
  ['booking_change', /(?:เปลี่ยน(?:แปลง)?|แก้ไข?)\s*(?:การ|ใบ|สี|รุ่น)?\s*(?:ใบ)?\s*จอง|เปลี่ยน\s*(?:สี|รุ่น)/], ['discount_form', /(?:ขอ|อนุมัติ)\s*(?:อนุมัติ)?\s*(?:ส่วนลด|ราคาพิเศษ)/],
  ['ins_offer', /(?:ตาราง|เรท|เทียบ|รวม)\s*(?:ราคา)?\s*(?:เบี้ย|ประกัน)/],
  ['car_invoice', /(?:ใบกำกับ(?:ภาษี)?|ใบแจ้งหนี้|อินวอยซ์|invoice)\s*(?:ค่า)?\s*รถ|ต้นทุนรถ|ราคาทุน/i],
  ['finance_payout', /(?:ไฟแนนซ์|ธนาคาร|แบงก์)\s*โอน|โอน\s*(?:เงิน)?\s*ค่ารถ|จ่าย\s*(?:เงิน)?\s*ค่ารถ/], ['commission_list', /ค่าคอม|คอมมิช/], ['finance_list', /ผล\s*ไฟแนนซ์\s*(?:หลาย|ทุก|รวม)|สรุป\s*ผล\s*(?:ไฟแนนซ์|สินเชื่อ)/],
  ['car_tax', /ป้ายภาษี|(?:ต่อ|เสีย|ใบเสร็จ)\s*ภาษี\s*(?:รถ|ประจำปี)|ภาษีรถ/],
  ['gear_doc', /ใบรับประกัน|การ์ดรับประกัน|ใบติดตั้ง|รับประกัน(?:ฟิล์ม|เคลือบ|ของแต่ง)/],
  ['content_plan', /(?:แผน|ตาราง|ปฏิทิน)\s*(?:คอนเทนต์|content|โพสต์|ลงเพจ)/i],
  ['vendor_bill', /บิลรอจ่าย|ใบวางบิล|ใบแจ้งหนี้|ใบเสนอราคาผู้ขาย|ซัพพลายเออร์/], ['fleet_request', /ขอราคา|ลูกค้าองค์กร|ลูกค้าบริษัท|ประกวดราคา|ประมูล|\btor\b|fleet/i], ['lead_list', /(?:รายชื่อ|ลีด|ลูกค้า)\S{0,12}\s*(?:จาก|ที่)?\s*(?:งาน)?\s*(?:บูธ|อีเวนต์)/], ['event_plan', /บูธ|อีเวนต์|อีเว้นท์|แผนงาน\s*(?:บูธ|อีเวนต์)|เช่าพื้นที่/],
  ['review_capture', /รีวิว|review/i], ['meeting_notes', /ประชุม/], ['license_doc', /ใบอนุญาต/], ['accident_claim', /ใบเคลม|อุบัติเหตุ|แจ้งเคลม/], ['recall_notice', /recall|เรียกคืน/i], ['service_doc', /ใบนัดศูนย์|เข้าศูนย์|ใบรับรถเข้าซ่อม|ใบซ่อม/],
  ['leave_form', /ใบลา|ใบรับรองแพทย์/], ['resume', /ใบสมัคร|เรซูเม่|resume|\bcv\b/i], ['holiday_notice', /วันหยุด/], ['shift_schedule', /ตารางเวร|ตารางกะ/], ['bank_statement', /เดินบัญชี\s*(?:ของ)?\s*(?:ร้าน|บริษัท)|กระทบยอด/], ['car_order', /ใบสั่งรถ|สั่งซื้อรถ/],
  ['booking_list', /รายการ\s*(?:ใบ)?\s*จอง|รายงาน\s*(?:ยอด)?\s*จอง|ตาราง\s*จอง/],
  ['plate_list', /ป้ายขาว|ป้ายทะเบียน|รายการทะเบียน/],
  ['delivery_plan', /ตาราง\s*(?:นัด)?\s*ส่งมอบ|นัดส่งมอบหลาย/], ['delivery_form', /ใบ\s*(?:ส่งมอบ|รับรถ)|ส่งมอบ/], ['testdrive_form', /ทดลองขับ|ลองขับ/], ['csat_form', /ประเมิน|ความพึงพอใจ|แบบสอบถาม/],
  ['withdraw_form', /ถอนจอง|ยกเลิก\s*(?:การ)?\s*(?:สั่ง)?จอง|คืนเงินจอง/], ['booking_form', /ใบจอง|สัญญาจอง/], ['payment_slip', /สลิป|โอนเงิน|แคชเชียร์เช็ค|(?:รูป|จ่าย|ใบ)เช็ค|^เช็ค$|รูดบัตร|edc/i], ['finance_result', /ผล\s*ไฟแนนซ์|อนุมัติ|ผลพิจารณา|สัญญาเช่าซื้อ/], ['insurance_policy', /กรมธรรม์|ประกันรถ|ประกันภัย/],
  ['rival_promo', /โปร\s*คู่แข่ง|โปร\s*ร้านอื่น|โปร\s*ยี่ห้ออื่น/], ['rival_quote', /ใบเสนอ\s*(?:ร้านอื่น|คู่แข่ง)|คู่แข่ง/], ['own_quote', /ใบเสนอ\s*(?:ของ)?\s*(?:เรา|ร้านเรา)|ใบเสนอราคา/],
  ['trade_in', /ยอดปิด|ปิดบัญชี|เล่มทะเบียน|รถเทิร์น|เทิร์น|รถเก่า/], ['chat_capture', /แชต|แชท|chat|โน้ตลูกค้า|จดเรื่องลูกค้า/i], ['lead_list', /ลีด|นามบัตร|รายชื่อ/], ['stock_list', /รถเข้า|ใบส่งรถ|ใบแจ้งรถ|สต็อก|สต๊อก/],
  ['sales_target', /เป้า/], ['receipt', /ใบเสร็จ|บิล/], ['accessory_list', /ของแต่ง|อุปกรณ์/], ['price_list', /ราคารถ|สเปค|ใบราคา/], ['finance_rate', /ดอกเบี้ย|ตาราง\s*(?:ค่างวด|ผ่อน)/],
  ['contract_doc', /สัญญาเช่า(?!ซื้อ)|สัญญาบริการ|สัญญาของร้าน/],
  ['campaign', /แคมเปญ|โปร/], ['customer_doc', /เอกสารลูกค้า|บัตร|ทะเบียนบ้าน|สเตทเมนท์|statement|สลิปเงินเดือน/i], ['knowledge', /ประกาศ|คู่มือ|ความรู้/],
]
export function catFromWords(t = '') {
  const s = String(t || '').trim()
  if (DOC_CATEGORIES[s]) return s
  return (CAT_WORDS.find(([, re]) => re.test(s)) || [''])[0]
}
// (v1.0.2750) คำถามที่ถามบ่อยของแต่ละประเภท → แตะถามได้เลย ไม่ต้องพิมพ์
const ASK_SUGGEST = {
  shop_receipt: ['รวมรับเงินเท่าไร', 'ใบไหนจ่ายเงินสด', 'ใบไหนยังไม่มีเลขใบจอง'],
  used_buy: ['รับซื้อมาเท่าไร', 'มีเงื่อนไขอะไรบ้าง', 'รถยังติดไฟแนนซ์ไหม'],
  commission_rule: ['ขายเดือนละ 5 คันได้เท่าไร', 'เริ่มใช้วันไหน', 'มีเงื่อนไขหักเงินไหม'],
  loan_form: ['ลูกค้าผ่อนไหวไหม', 'กรอกครบทุกช่องหรือยัง', 'ต้องแนบเอกสารอะไรบ้าง'],
  red_plate: ['ป้ายแดงแผ่นไหนยังไม่คืน', 'ใครใช้ป้ายแดงนานสุด', 'มัดจำป้ายรวมเท่าไร'],
  shop_faq: ['มีเรื่องเงินจองอะไรบ้าง', 'สรุปเงื่อนไขไฟแนนซ์', 'ข้อไหนยังไม่ชัด'],
  visit_log: ['ใครสนใจมากที่สุด', 'มีกี่คนได้ลองขับ', 'ใครยังไม่ได้คุยต่อ'],
  referral_form: ['ใครแนะนำใครบ้าง', 'เพื่อนสนใจรุ่นไหน', 'ร่างข้อความขอบคุณผู้แนะนำ'],
  pdpa_form: ['ลูกค้ายินยอมเรื่องอะไรบ้าง', 'รับข่าวสารไหม', 'เซ็นครบไหม'],
  gift_form: ['มีของแถมอะไรบ้าง', 'ลูกค้าต้องจ่ายเพิ่มเท่าไร', 'ร่างข้อความสรุปของแถมให้ลูกค้า'],
  booking_change: ['ลูกค้าขอเปลี่ยนอะไรบ้าง', 'มีค่าใช้จ่ายเพิ่มไหม', 'ร่างข้อความยืนยันกับลูกค้า'],
  discount_form: ['ขอลดเท่าไร เพราะอะไร', 'คิดเป็นกี่เปอร์เซ็นต์', 'ใครอนุมัติแล้วบ้าง'],
  campaign: ['โปรนี้หมดวันไหน', 'รุ่นไหนได้ส่วนลดมากสุด', 'สรุปเป็นข้อความส่งลูกค้าให้หน่อย'],
  finance_rate: ['ดาวน์ 25% ผ่อน 72 งวดเท่าไร', 'ไฟแนนซ์ไหนดอกต่ำสุด', 'มีเงื่อนไขอะไรบ้าง'],
  price_list: ['รุ่นไหนถูกสุด', 'ต่างจากรุ่นท็อปเท่าไร', 'ราคาขึ้นหรือลงจากเดิม'],
  rival_quote: ['ร้านนี้ให้ของแถมอะไรบ้าง', 'ราคาสุทธิที่ลูกค้าจ่ายจริงเท่าไร', 'ควรตอบลูกค้ายังไงให้ปิดได้'],
  rival_promo: ['โปรนี้ดีกว่าเราตรงไหน', 'หมดวันไหน', 'ควรตอบลูกค้ายังไง'],
  customer_doc: ['เอกสารครบยื่นไฟแนนซ์หรือยัง', 'รายได้ต่อเดือนเท่าไร', 'ผ่อนได้ไม่เกินเดือนละเท่าไร'],
  finance_result: ['อนุมัติยอดจัดเท่าไร ค่างวดเท่าไร', 'มีเงื่อนไขเพิ่มอะไร', 'ร่างข้อความแจ้งลูกค้าให้หน่อย'],
  finance_payout: ['โอนมาทั้งหมดเท่าไหร่', 'คันไหนโอนน้อยกว่ายอดจัด', 'หักค่าอะไรบ้าง'],
  finance_list: ['ใครผ่านบ้าง', 'ใครไม่ผ่าน เพราะอะไร', 'ใครยังรอผล'],
  chat_capture: ['ลูกค้าอยากได้อะไร', 'ร่างคำตอบสั้นๆ ให้หน่อย', 'ควรนัดลูกค้ายังไงต่อ'],
  trade_in: ['ยอดปิดบัญชีเท่าไร', 'มีจุดที่ต้องซ่อมไหม', 'ยังติดไฟแนนซ์ไหม'],
  accessory_list: ['ฟิล์มราคาเท่าไร', 'ชิ้นไหนแพงสุด', 'จัดชุดแถมลูกค้า 20,000 ได้อะไรบ้าง'],
  insurance_policy: ['หมดอายุวันไหน', 'ทุนประกันเท่าไร', 'ชั้นอะไร'],
  delivery_form: ['ยังค้างส่งของอะไร', 'เลขตัวถังอะไร', 'ลูกค้าเซ็นรับแล้วไหม'],
  withdraw_form: ['ลูกค้ายกเลิกเพราะอะไร', 'ต้องคืนเงินเท่าไร', 'ร่างข้อความชวนกลับมาจอง'],
  csat_form: ['ลูกค้าไม่พอใจเรื่องอะไร', 'ร่างข้อความขอบคุณ/ขอโทษลูกค้า', 'ชมพนักงานคนไหน'],
  commission_list: ['รวมได้เท่าไร', 'คันไหนได้น้อยสุด', 'หักภาษีเท่าไร'],
  booking_list: ['มีคันไหนยังไม่ได้เลขตัวถัง', 'แต่ละรุ่นจองกี่คัน', 'ใครจองนานสุดแล้วยังไม่ได้รถ'],
  plate_list: ['คันไหนได้ป้ายแล้วบ้าง', 'มีคันไหนยังไม่ได้เลขทะเบียน', 'ร่างข้อความแจ้งลูกค้ามารับป้าย'],
  ins_offer: ['เจ้าไหนถูกสุด', 'ชั้น 1 ซ่อมศูนย์มีเจ้าไหนบ้าง', 'ทุนประกันสูงสุดเท่าไหร่'],
  car_invoice: ['รวมทั้งใบเท่าไหร่', 'คันไหนทุนสูงสุด', 'ใบนี้ลงวันที่เท่าไหร่'],
  car_tax: ['ภาษีหมดวันไหน', 'ค่าต่อภาษีเท่าไหร่', 'ต่อล่วงหน้าได้กี่วัน'],
  gear_doc: ['รับประกันถึงวันไหน', 'อะไรที่ไม่อยู่ในประกัน', 'เคลมต้องทำยังไง'],
  fleet_request: ['ต้องส่งใบเสนอวันไหน', 'เขาต้องการรุ่นไหนกี่คัน', 'ร่างอีเมลตอบรับสั้นๆ'],
  content_plan: ['สัปดาห์นี้ต้องโพสต์อะไรบ้าง', 'ชิ้นไหนต้องถ่ายคลิป', 'ใครรับผิดชอบชิ้นไหน'],
  event_plan: ['ต้องเตรียมอะไรบ้าง', 'ค่าใช้จ่ายรวมเท่าไร', 'จัดวันไหนถึงวันไหน'],
  review_capture: ['ลูกค้าไม่พอใจเรื่องอะไร', 'ร่างข้อความตอบอีกแบบ', 'ควรแก้ไขอะไรที่ร้าน'],
  meeting_notes: ['ใครต้องทำอะไรบ้าง', 'สรุปส่งกลุ่มไลน์สั้นๆ', 'เรื่องไหนด่วนสุด'],
  contract_doc: ['หมดสัญญาวันไหน', 'ยกเลิกก่อนกำหนดเสียค่าปรับไหม', 'มีข้อไหนที่ร้านเสียเปรียบ'],
  vendor_bill: ['ต้องจ่ายวันไหน เท่าไร', 'มีรายการอะไรบ้าง', 'รวม VAT หรือยัง'],
  knowledge: ['สรุปสั้นๆ 3 ข้อ', 'ต้องทำอะไรบ้าง', 'มีผลกับงานขายยังไง'],
}
export function askSuggest(category = '') {
  return ASK_SUGGEST[category] || ['สรุปสั้นๆ 3 ข้อ', 'มีตัวเลขสำคัญอะไรบ้าง']
}
// (v1.0.2741) ไฟล์ข้อความที่ export จาก LINE ("[LINE] ประวัติการแชท…" / "[LINE] Chat history…") → แชตกับลูกค้า
export function hintFromText(text = '') {
  const head = String(text || '').slice(0, 400)
  if (/^\uFEFF?\[LINE\]\s*(?:Chat history|ประวัติการแช[ทต])/i.test(head)) return 'ไฟล์นี้คือประวัติแชต LINE ที่ export มา — ถ้าคุยกับลูกค้า ให้เป็น chat_capture (สรุปความต้องการ คำถามที่ยังค้าง ร่างข้อความตอบ) ดูข้อความล่าสุดท้ายไฟล์เป็นหลัก'
  return ''
}

// หาลูกค้าในระบบที่ตรงกับเอกสาร → { best, candidates, sure } · sure = มั่นใจพอให้บันทึกเองได้
// (เบอร์ตรง 9 หลักท้ายคนเดียว หรือชื่อ-นามสกุลตรงกันคนเดียว) · ไม่มั่นใจ = ให้ผู้ใช้เลือกเอง
export function pickCustomerForDoc(customers = [], c = null) {
  if (!c) return { best: null, candidates: [], sure: false }
  const live = (customers || []).filter(x => x && !x.deleted && x.id), name = bareName(c.name), full = personKey(c.name)
  const exact = full ? live.filter(x => personKey(customerFullName(x)) === full) : []
  const p9 = String(c.phone || '').replace(/\D/g, '').slice(-9)
  if (p9.length === 9) {
    const hit = live.filter(x => String(x.phone || '').replace(/\D/g, '').slice(-9) === p9)
    // (v1.0.2920) เบอร์เป็นของคนหนึ่ง แต่ชื่อเต็มตรงกับอีกคน = ไม่แน่ใจ ให้เลือกเอง (เดิมเข้าแฟ้มเจ้าของเบอร์เลย)
    const others = name.includes(' ') && hit.length && !hit.some(h => exact.includes(h)) ? exact : []
    if (hit.length === 1 && !others.length) return { best: hit[0], candidates: hit, sure: true }
    if (hit.length === 1) return { best: others[0], candidates: [...others, ...hit].slice(0, 6), sure: false }
  }
  if (exact.length === 1) return { best: exact[0], candidates: exact, sure: true }
  if (exact.length > 1) return { best: exact[0], candidates: exact.slice(0, 6), sure: false }
  const first = name.split(/\s+/)[0] || ''
  const near = full.length >= 6 ? live.filter(x => nearName(customerFullName(x), name, full.length >= 14 ? 2 : 1)) : [] // อ่านเพี้ยนตัวสองตัว = ให้เลือก ไม่ถือว่าเป็นคนใหม่
  const cand = [...new Map([...near, ...matchCustomers(live, c.phone || '', 4), ...matchCustomers(live, name, 6), ...(first.length >= 2 ? matchCustomers(live, first, 6) : [])].map(x => [x.id, x])).values()].slice(0, 6)
  return { best: cand[0] || null, candidates: cand, sure: false }
}

// เอกสารลูกค้า → ข้อความที่ finDocList.matchDocNames เข้าใจ (ใช้ติ๊กเอกสารไฟแนนซ์)
export { idExpired, idExpiryLine } // (v1.0.2715) อยู่ใน finDocList.js (หน้าไฟแนนซ์ใช้ด้วย)
export function finDocSaid(c = {}, today = '') {
  // (v1.0.2715) บัตรประชาชนหมดอายุ = ไฟแนนซ์ไม่รับ → ยังไม่ติ๊กบัตรให้
  const idDead = idExpired(c, today)
  return (c.docTypes || []).filter(t => t !== SHOP_RECEIPT_DOC && !(idDead && /บัตร\s*(?:ประชาชน|ปชช)|สำเนาบัตร$/.test(t))).join(' ')
}

// (v1.0.2506) ลายนิ้วมือไฟล์ (SHA-256) — โยนไฟล์เดิมซ้ำ จะรู้ว่าเคยอ่านแล้ว ไม่เสียค่า AI และไม่บันทึกซ้ำ
export async function docHash(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data.replace(/\s+/g, ' ').trim()) : data instanceof Uint8Array ? data : new Uint8Array(data)
  const h = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('')
}

// เคยอ่านไฟล์นี้แล้ว (ล่าสุดก่อน · ไม่นับที่ลบ)
export function previousRead(history = [], hash = '') {
  if (!hash) return null
  return (history || []).filter(h => h && !h.deleted && h.hash === hash)
    .sort((a, b) => String(b.createdAt?.seconds ?? b.createdAt ?? '').localeCompare(String(a.createdAt?.seconds ?? a.createdAt ?? ''), undefined, { numeric: true }))[0] || null
}

// (v1.0.2506) แคมเปญ/เรทรอบใหม่ที่เพิ่งบันทึก มาแทนของเดิมที่ยังใช้อยู่ → [{ p, end }] ของเดิมควรจบวันก่อนรอบใหม่เริ่ม
// newOnes = โปรแกรมที่เพิ่งบันทึก (มี id) · existing = sales_programs ทั้งหมด
export function programsToClose(newOnes = [], existing = []) {
  const ids = new Set(newOnes.map(n => n.id).filter(Boolean))
  const ends = new Map()
  for (const n of newOnes) {
    if (n.status === 'draft') continue
    for (const p of supersededBy(n, existing)) {
      if (ids.has(p.id)) continue
      const end = dayBefore(n.dateFrom)
      if (!ends.has(p.id) || end < ends.get(p.id).end) ends.set(p.id, { p, end })
    }
  }
  return [...ends.values()]
}

// ลูกค้าใหม่จากเอกสาร (ส่งเข้าแบบฟอร์มเพิ่มลูกค้าเร็ว ให้ผู้ใช้ตรวจก่อนบันทึก)
export function newCustomerFromDoc(c = {}) {
  const extra = {}
  const occ = occupationFromText(c.occupation || '')
  if (occ) extra.occupation = occ
  if (c.income > 0) extra.monthlyIncome = Math.round(c.income)
  if (c.debt > 0) extra.monthlyDebt = c.debt
  if (c.province) extra.province = c.province
  return { name: String(c.name || '').trim(), contact: String(c.phone || '').trim(), extra }
}

// (v1.0.2905) ลูกค้าในเอกสารยังไม่มีในระบบเลย + มีชื่อและเบอร์มือถือครบ → กดบันทึกครั้งเดียว เพิ่มลูกค้าใหม่ให้พร้อมผูกเอกสาร
// (เดิมกด ✅ บันทึก แล้วเก็บแค่ประวัติ สลิป/นัดลองขับ/รถเทิร์นไม่เข้าหน้าไหนเลย) · มีคนชื่อคล้าย = ให้เลือกเองเหมือนเดิม
const DOC_LEAD_SRC = { chat_capture: 'other' }
const EARLY_DOCS = ['chat_capture', 'testdrive_form', 'trade_in', 'own_quote', 'rival_quote']
export function docNewCustomer(res = {}, match = null) {
  const c = res?.customer
  if (!c || !PERSON_CATEGORIES.includes(res.category) || match?.candidates?.length) return null
  const name = stripTitle(String(c.name || '')).replace(/\s+/g, ' ').trim(), d = String(c.phone || '').replace(/\D/g, '')
  const phone = d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d
  if (!/^0[689]\d{8}$/.test(phone) || !/[\u0E01-\u0E2Ea-z]{2}/i.test(name) || /ไม่ระบุ|ไม่ทราบ|^ลูกค้า$|unknown/i.test(name)) return null
  const model = [res.chat?.model, res.td?.model, res.quote?.model, res.booking?.model, ...(res.category === 'chat_capture' ? [] : (res.models || []).slice(0, 1))].find(Boolean) || ''
  return { name, phone, model: String(['rival_quote', 'trade_in', 'insurance_policy'].includes(res.category) ? '' : model), hot: res.chat?.interest === 'hot', source: DOC_LEAD_SRC[res.category] || 'walk-in', extra: newCustomerFromDoc(c).extra, followups: EARLY_DOCS.includes(res.category) }
}

// (v1.0.2507) Excel (.xlsx) → ข้อความ โดยไม่ต้องใช้ exceljs (ใช้ใน worker ของ LINE ได้) — อ่าน sharedStrings + ทุกชีต
// วันที่ที่เก็บเป็นเลข Excel จะเป็นตัวเลข (AI อ่านเข้าใจได้จากหัวคอลัมน์) · สูตร = ค่าผลลัพธ์ที่บันทึกไว้
export async function xlsxText(buf, max = MAX_TEXT_CHARS) {
  const z = zipEntries(buf)
  if (!z.names.includes('xl/workbook.xml')) throw new Error('ไม่ใช่ไฟล์ Excel (.xlsx)')
  const shared = []
  if (z.names.includes('xl/sharedStrings.xml')) {
    const xml = await z.read('xl/sharedStrings.xml')
    for (const m of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(xmlDecode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => t[1]).join('')))
  }
  const wb = await z.read('xl/workbook.xml')
  const sheetNames = [...wb.matchAll(/<sheet\b[^>]*name="([^"]*)"/g)].map(m => xmlDecode(m[1]))
  const files = z.names.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]))
  const colIdx = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1 }
  const sheets = []
  for (const [i, f] of files.entries()) {
    const xml = await z.read(f)
    const rows = []
    for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = []
      for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1], inner = c[2] || ''
        const ref = (attrs.match(/\br="([A-Z]+)\d+"/) || [])[1]
        const t = (attrs.match(/\bt="(\w+)"/) || [])[1]
        const v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1]
        let val = ''
        if (t === 's') val = shared[Number(v)] ?? ''
        else if (t === 'inlineStr') val = xmlDecode([...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''))
        else if (v != null) val = xmlDecode(v)
        if (ref) row[colIdx(ref)] = val; else row.push(val)
      }
      rows.push(Array.from(row, x => x ?? ''))
    }
    sheets.push({ name: sheetNames[i] || `Sheet${i + 1}`, rows })
  }
  return sheetsToText(sheets, max)
}

// (v1.0.2509) ข้อความประกาศทีมขายเมื่อมีโปร/เรท/ราคาใหม่ (ใช้ทั้งปุ่มในแอปและปุ่มใน LINE) · '' = เอกสารประเภทนี้ไม่ต้องประกาศ
export function announceNote(res = {}, max = 480) {
  if (!['campaign', 'finance_rate', 'price_list'].includes(res.category)) return ''
  const icon = { campaign: '🎁 โปรใหม่', finance_rate: '🏦 เรทไฟแนนซ์ใหม่', price_list: '💰 ราคาใหม่' }[res.category]
  const until = res.validTo ? ` ถึง ${dmy(res.validTo)}` : ''
  const progs = (res.programs || []).slice(0, 3).map(p => [p.title, p.financeCo && !String(p.title || '').includes(p.financeCo) ? p.financeCo : '', Number(p.amount) > 0 ? `${Number(p.amount).toLocaleString('en-US')} บาท` : ''].filter(Boolean).join(' ')).filter(Boolean)
  const head = `${icon}: ${String(res.title || '').slice(0, 110)}${until}`
  const tail = 'ถาม LAMI หรือพิมพ์ "โปร" ใน LINE ดูรายละเอียด'
  const room = Math.max(0, max - head.length - tail.length - 2)
  const body = (progs.length ? progs.map(x => `• ${x}`).join('\n') : String(res.summary || '')).slice(0, room)
  return [head, body, tail].filter(Boolean).join('\n').slice(0, max)
}

// (v1.0.2510) โปรที่เพิ่งบันทึกจากเอกสาร ช่วยลูกค้าคนไหนได้บ้าง (สนใจรุ่นนั้นอยู่ / เคยติดเรื่องราคา-ขอรอ) → บรรทัดเดียวบอกเซลส์ให้ทักวันนี้
// newProgs = โปรแกรมที่บันทึกแล้ว (ฟิลด์แบบ normalizeProgram) · mine(assignedTo) = ลูกค้าของคนที่ดู
export function promoLeadsForDoc(newProgs = [], customers = [], { today = '', mine = () => true } = {}) {
  // เพิ่งเข้าระบบ = "โปรใหม่" สำหรับเซลส์ แม้ในเอกสารจะเริ่มมาก่อนหน้า (นับวันเริ่มเป็นวันนี้เฉพาะตอนคำนวณ)
  const live = (newProgs || []).filter(p => p && p.status !== 'draft' && (!p.dateFrom || p.dateFrom <= today)).map(p => ({ ...p, dateFrom: today }))
  if (!live.length || !today) return []
  // ยี่ห้อของรุ่นที่ลูกค้าสนใจ (จากแคตตาล็อก) — ไม่รู้ยี่ห้อ = ไม่จับคู่กับโปรที่ระบุยี่ห้อ (กันโปร DEEPAL ไปขึ้นกับลูกค้า AION)
  const memo = new Map()
  const brandOf = m => { if (!memo.has(m)) memo.set(m, modelMatches(m, VEHICLES, 1)[0]?.brand || '?'); return memo.get(m) }
  return campaignLeads(live, customers, { today, mine, brandOf })
}
export function promoLeadsLine(rows = [], max = 5) {
  if (!rows.length) return ''
  const names = rows.slice(0, max).map(r => `${r.name} (${r.model}${r.reason === 'lost' ? ` · ${r.lostWhy}` : ''})`)
  return `🎯 โปรนี้ช่วยปิดลูกค้าได้ ${rows.length} คน: ${names.join(', ')}${rows.length > max ? ' …' : ''} — ทักวันนี้เลย`
}

// (v1.0.2511) 🥊 ใบเสนอราคาร้านอื่น — สรุปข้อเสนอคู่แข่งบรรทัดเดียว + เทียบกับโปรของเราที่ใช้ได้วันนี้
const baht = n => `${Math.round(n).toLocaleString('en-US')} บาท`
// ใบร้านอื่นมักเขียนแค่ค่างวด หรือเป็นโปรผ่อน 0% → คิดดอกเบี้ยย้อนให้ จะได้เทียบกับเราได้
export function rivalRate(v = {}) {
  const net = (v.price || 0) - (v.discount || 0), down = v.down > 0 ? v.down : v.downPct > 0 ? net * v.downPct / 100 : 0
  return v.rate > 0 ? v.rate : down > 0 ? knownRate({ loan: net - down, months: v.months, monthly: v.monthly }) : null
}
export function rivalLine(v = {}) {
  const car = [v.brand, v.model].filter(Boolean).join(' ')
  const bits = [v.dealer ? `🥊 ${v.dealer}` : '🥊 ร้านอื่น', car, v.price > 0 ? `ราคา ${baht(v.price)}` : '', v.discount > 0 ? `ลด ${baht(v.discount)}` : '',
    v.gifts?.length ? `แถม ${v.gifts.join(', ')}` : '', v.rate > 0 || v.months > 0 ? `ดอกเบี้ย ${rivalRate(v) ?? '-'}% ${v.months || '-'} งวด${v.downPct > 0 ? ` ดาวน์ ${v.downPct}%` : v.down > 0 ? ` ดาวน์ ${baht(v.down)}` : ''}` : '',
    v.monthly > 0 ? `งวดละ ${baht(v.monthly)}` : '', v.validTo ? `ถึง ${dmy(v.validTo)}` : '']
  return bits.filter(Boolean).join(' · ')
}
// programs = sales_programs ทั้งหมด (normalizeProgram แล้ว) · คืน { lines, ours, gap } — gap > 0 = คู่แข่งลดมากกว่าเรา
// (v1.0.2723) 🎁 ของแถมในใบเสนอร้านอื่น → ประเมินมูลค่าจากราคาของแต่งร้านเรา (รายการที่ใบเสนอราคาใช้)
// จับคู่: คำในของแถม (เช่น "ฟิล์มกรองแสง", "กล้องหน้า") กับชื่อของแต่ง — ชิ้นละ 1 รายการ (ราคาต่ำสุดที่ตรง เพื่อไม่ประเมินเกิน)
const GIFT_WORDS = ['ฟิล์มกรองแสง', 'ฟิล์มกันรอย', 'ฟิล์ม', 'เคลือบแก้ว', 'เคลือบ', 'กล้อง', 'พรม', 'ถาด', 'wallcharger', 'ที่ชาร์จ', 'แผ่นยาง', 'กันชน', 'สปอยเลอร์', 'ล้อแม็ก']
export function giftValue(gifts = [], accs = []) {
  const k = x => String(x || '').toLowerCase().replace(/[\s\-_]+/g, '')
  const items = (accs || []).filter(a => a && a.name && Number(a.price) > 0)
  const hits = []
  for (const g of gifts || []) {
    const gk = k(g)
    const w = GIFT_WORDS.find(x => gk.includes(x))
    if (!w) continue
    const m = items.filter(a => k(a.name).includes(w)).sort((a, b) => Number(a.price) - Number(b.price))[0]
    if (m) hits.push({ gift: String(g).slice(0, 40), name: m.name, price: Math.round(Number(m.price)), ...(m.id ? { id: m.id } : {}) })
  }
  return { hits, sum: hits.reduce((s, h) => s + h.price, 0) }
}
export function giftValueLine(gv) {
  if (!gv?.hits?.length) return ''
  return `🎁 ของแถมร้านอื่นประเมินจากราคาของแต่งเรา ≈ ${baht(gv.sum)}: ${gv.hits.map(h => `${h.gift} ~${baht(h.price)}`).join(' · ')} — เวลาเทียบราคาสุทธิให้นับส่วนนี้ด้วย`
}
export function rivalCompare(v = {}, programs = [], { today = '', name = '', accs = [] } = {}) {
  if (!v || !(v.model || v.brand)) return { lines: [], ours: null, gap: 0 }
  const gvLine = giftValueLine(giftValue(v.gifts, accs))
  const brand = v.brand || modelMatches(`${v.brand} ${v.model}`, VEHICLES, 1)[0]?.brand || ''
  const list = programsForCar(programs || [], { brand, model: v.model || '', date: today, isManager: false }).filter(p => CUSTOMER_TYPES.includes(p.type))
  const ours = carSummary(list)
  const lines = []
  if (gvLine) lines.push(gvLine)
  if (!list.length) { lines.push('ℹ️ ตอนนี้เรายังไม่มีโปรที่ใช้กับรุ่นนี้ในศูนย์แคมเปญ'); return { lines, ours, gap: v.discount || 0, ourModel: false } }
  const gap = (v.discount || 0) - (ours.customerCash || 0)
  lines.push(`💪 โปรเราวันนี้: ${[ours.customerCash ? `ส่วนลด ${baht(ours.customerCash)}` : '', ours.bestRate ? `ดอกเบี้ย ${ours.bestRate.rate}% ${ours.bestRate.months} งวด ดาวน์ ${ours.bestRate.down}%${ours.bestRate.financeCo ? ` (${ours.bestRate.financeCo})` : ''}` : '', ...[...new Set(ours.gifts)].map(g => `แถม ${g}`)].filter(Boolean).join(' · ') || 'มีโปร (ดูในศูนย์แคมเปญ)'}`)
  if (v.discount > 0 && gap > 0) lines.push(`⚠️ ร้านอื่นลดมากกว่าเรา ${baht(gap)} — ขอส่วนลดเพิ่มจากผู้จัดการได้ (LINE: "ขอส่วนลด ${String(name || '').trim().split(/\s+/)[0] || '<ชื่อลูกค้า>'} ${Math.round(gap)}")`)
  else if (v.discount > 0) lines.push(`✅ ส่วนลดเงินสดเราเท่าหรือมากกว่า${gap < 0 ? ` (มากกว่า ${baht(-gap)})` : ''}`)
  const vr = rivalRate(v)
  if (vr != null && ours.bestRate && ours.bestRate.rate < vr) lines.push(`✅ ดอกเบี้ยเราต่ำกว่า (${ours.bestRate.rate}% กับ ${vr}%)`)
  else if (vr != null && ours.bestRate && ours.bestRate.rate > vr) lines.push(`⚠️ ดอกเบี้ยร้านอื่นต่ำกว่า (${vr}% กับ ${ours.bestRate.rate}%) — เทียบค่างวดรวมให้ลูกค้าดู หรือหาเรทไฟแนนซ์อื่น`)
  return { lines, ours, gap, ourModel: true }
}

// (v1.0.2512) 🔄 เล่มทะเบียนรถเก่า → รายการรถเทิร์น (trade_ins) ของลูกค้าคนนั้น
/** " · ยอดปิดบัญชี 312,000 บาท (ใช้ได้ถึง 31/12/2569)" */
export const payoffText = car => car?.loanLeft > 0 ? ` · ${car.payoff ? 'ยอดปิดบัญชี' : 'หนี้คงเหลือ'} ${car.loanLeft.toLocaleString('en-US')} บาท${car.payoffUntil ? ` (ใช้ได้ถึง ${dmy(car.payoffUntil)})` : ''}` : ''
export function tradeInCarText(car = {}) {
  return [car.brand, car.model, car.year ? String(car.year) : '', car.color].filter(Boolean).join(' ') || 'รถเดิม'
}
// rows = trade_ins ทั้งหมด · c = ลูกค้า → { create } (ยังไม่มีรายการ) | { id, patch } (มีที่ยังเปิดอยู่ เติมช่องที่ว่าง) | null (ไม่มีอะไรต้องทำ)
// (v1.0.2711) 🪪 เล่มทะเบียนของรถที่ร้านเราขายเอง (ได้ป้ายขาวแล้ว) ≠ รถเทิร์น
// จับคู่ด้วยเลขตัวถัง (หรือเลขทะเบียนที่ตรงกับป้ายแดง/ป้ายขาวในใบจอง) → { id, bookingNo, custName, model, plate, whiteMissing }
const plateK = v => String(v || '').replace(/[\s-]/g, '')
export function ownSoldCar(car = null, bookings = []) {
  if (!car) return null
  const vin = vinK(car.vin), pl = plateK(car.plate)
  const b = (bookings || []).find(x => x && !x.deleted && !x.rightsOnly && (
    (vin.length >= 11 && vinK(x.vin).length >= 11 && (vinK(x.vin) === vin || vinK(x.vin).endsWith(vin) || vin.endsWith(vinK(x.vin)))) ||
    (pl.length >= 4 && (plateK(x.whitePlate) === pl || plateK(x.redPlate) === pl))))
  if (!b) return null
  const plate = [car.plate, car.province].filter(Boolean).join(' ')
  return { id: b.id || '', bookingNo: String(b.bookingNo || ''), custName: String(b.custName || b.customerName || ''), model: String(b.model || ''), plate,
    whiteMissing: !String(b.whitePlate || '').trim() && !!plate && plateK(b.redPlate) !== pl }
}
export function carPhotoLines(car) {
  if (!car?.photo) return []
  return [`📷 AI ดูจากรูปรถ: ${tradeInCarText(car)}${car.mileage > 0 ? ` · ไมล์ ${Math.round(car.mileage).toLocaleString('en-US')} กม.` : ''}${car.grade ? ` · สภาพประมาณเกรด ${car.grade}` : ''}`,
    ...(car.issues || []).map(x => `⚠️ ${x}`), 'ราคารับซื้อต้องให้คนประเมินดูรถจริงก่อนเสนอลูกค้าทุกครั้ง']
}
export function ownSoldCarLines(o) {
  if (!o) return []
  return [`🪪 เป็นรถที่ร้านเราขายเอง (ใบจอง ${o.bookingNo || '-'} · ${o.custName || 'ลูกค้า'}${o.model ? ' · ' + o.model : ''}) — ไม่ใช่รถเทิร์น จะไม่เพิ่มในรายการรถเทิร์น`,
    o.whiteMissing ? `📝 ได้ทะเบียน "${o.plate}" แล้ว แต่ใบจองยังไม่มีป้ายขาว — กดใส่ให้ได้เลย แล้วแจ้งลูกค้ามารับป้าย` : '✅ ใบจองมีป้ายขาวแล้ว']
}
export function plateReadyMsg(o) {
  return o?.plate ? `ป้ายทะเบียน ${o.plate}${o.model ? ` ของรถ ${o.model}` : ''} มาถึงโชว์รูมแล้วครับ สะดวกเข้ามารับวันไหน แจ้งได้เลยครับ` : ''
}
export function tradeInPlan(car = null, c = {}, rows = [], { today = '', by = '' } = {}) {
  if (!car || !(car.brand || car.model || car.plate)) return null
  if (car.own) return null // (v1.0.2711) รถที่เราขายเอง
  const name = customerFullName(c)
  const nm = x => String(x || '').replace(/\s+/g, '')
  const mine = (rows || []).filter(t => t && !t.deleted && !['declined', 'sold'].includes(t.status) && ((c.id && t.customerId === c.id) || (!t.customerId && nm(t.customer) && nm(t.customer) === nm(name))))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  // (v1.0.2846) ลูกค้ามีรถเทิร์นหลายคัน: ทะเบียนตรง > รายการที่ยังไม่มีทะเบียนและยี่ห้อ/รุ่นไม่ขัดกัน · ไม่มีเลย = คนละคัน เพิ่มรายการใหม่ (เดิมข้อมูลคันที่สองหายเงียบ)
  const pl = v => String(v || '').replace(/[^0-9A-Za-z\u0E01-\u0E2E]/g, ''), samePl = (a, b) => a.startsWith(b) || b.startsWith(a)
  const words = v => String(v || '').toLowerCase().match(/[a-z0-9\u0E00-\u0E7F]+/g)?.filter(w => !/^\d{4}$/.test(w)) || []
  const mod = words([car.brand, car.model].filter(Boolean).join(' ')), p0 = pl(car.plate)
  const fits = t => { const w = words(t.oldCar).filter(x => x !== '—'); const en = l => l.some(x => /[a-z]/.test(x)); return !w.length || !mod.length || en(w) !== en(mod) || mod.some(x => w.includes(x)) } // คนละภาษา (โตโยต้า/Toyota) → เทียบไม่ได้ ถือว่าคันเดิม
  const open = p0 ? mine.find(t => pl(t.plate) && samePl(pl(t.plate), p0)) || mine.find(t => !pl(t.plate) && fits(t)) : mine.find(fits)
  const oldCar = tradeInCarText(car)
  const plate = [car.plate, car.province].filter(Boolean).join(' ')
  if (open) {
    const blank = v => !v || v === '—' || v === '-'
    const patch = {}
    if (blank(open.oldCar)) patch.oldCar = oldCar
    if (blank(open.plate) && plate) patch.plate = plate
    if (!Number(open.mileage) && car.mileage > 0) patch.mileage = Math.round(car.mileage)
    if (!open.customerId && c.id) patch.customerId = c.id
    // (v1.0.2647) ใบประเมินราคา → ใส่ราคาเสนอให้รายการที่ยังรอประเมิน (ราคาที่ใส่ไว้แล้วไม่ทับ)
    if (car.offer > 0 && !Number(open.offerPrice)) {
      patch.offerPrice = car.offer
      if (car.market > 0 && !Number(open.marketPrice)) patch.marketPrice = car.market
      if (car.grade && blank(open.grade)) patch.grade = car.grade
      if (open.status === 'appraisal' || !open.status) patch.status = 'offered'
    }
    // (v1.0.2870) ยอดหนี้: ใบแจ้งยอดปิดจากไฟแนนซ์ = ตัวเลขจริงล่าสุด ใช้แทนยอดเดิม · เอกสารอื่นเติมเฉพาะช่องว่าง (เดิมไม่บันทึกเลยถ้าใบนั้นไม่มีราคาเสนอ)
    if (car.loanLeft > 0 && car.loanLeft !== Number(open.outstandingLoan) && (car.payoff || !Number(open.outstandingLoan))) patch.outstandingLoan = car.loanLeft
    if (car.payoffUntil && open.payoffUntil !== car.payoffUntil) patch.payoffUntil = car.payoffUntil
    const owe = Number(patch.outstandingLoan) || 0, worth = Number(patch.offerPrice || open.offerPrice) || 0, bn = x => x.toLocaleString('en-US')
    const info = owe > 0 ? `🏦 ใส่${car.payoff ? 'ยอดปิดบัญชี' : 'หนี้คงเหลือ'}รถเทิร์น ${bn(owe)} บาท${Number(open.outstandingLoan) > 0 ? ` (เดิม ${bn(Number(open.outstandingLoan))})` : ''}${car.payoffUntil ? ` ใช้ได้ถึง ${dmy(car.payoffUntil)}` : ''}${worth > 0 ? worth >= owe ? ` · ราคารับซื้อ ${bn(worth)} หักหนี้แล้วเหลือ ${bn(worth - owe)} บาท ใช้เป็นเงินดาวน์ได้` : ` · ⚠️ หนี้มากกว่าราคารับซื้อ ${bn(owe - worth)} บาท ลูกค้าต้องเติมเงิน` : ''}` : ''
    const was = Number(open.offerPrice) || 0
    const note = car.offer > 0 && was > 0 && Math.abs(was - car.offer) >= 1 ? `ℹ️ รถเทิร์น ${open.oldCar || oldCar} มีราคาเสนอ ${was.toLocaleString('en-US')} บาทอยู่แล้ว เอกสารนี้ ${Number(car.offer).toLocaleString('en-US')} บาท — ไม่ทับให้ ถ้าใช้ราคาใหม่ให้แก้ในรายการรถเทิร์น` : ''
    return Object.keys(patch).length || note ? { id: open.id, patch, ...(note ? { note } : {}), ...(info ? { info } : {}), ...(patch.offerPrice ? { offered: true } : {}) } : null
  }
  return { create: { customer: name, customerId: c.id || '', oldCar, plate: plate || '—', mileage: car.mileage > 0 ? Math.round(car.mileage) : 0, grade: car.grade || '-', marketPrice: car.market || 0, offerPrice: car.offer || 0, outstandingLoan: car.loanLeft || 0, ...(car.payoffUntil ? { payoffUntil: car.payoffUntil } : {}), accidentHistory: false, status: car.offer > 0 ? 'offered' : 'appraisal', newCar: c.interestedModel || '—', date: today, createdBy: by, note: [car.loan ? `ยังติดไฟแนนซ์${car.financeCo ? ' ' + car.financeCo : ''} ${car.payoff ? payoffText(car) : ' (จากเล่มทะเบียน)'}` : '', car.issues?.length ? `ดูจากรูป (ต้องตรวจจริง): ${car.issues.join(', ')}` : ''].filter(Boolean).join(' · ') } }
}

// (v1.0.2513) ใบเสนอราคาร้านอื่นล่าสุดของลูกค้าคนนี้ (ai_documents ที่บันทึกในแฟ้มแล้ว ภายใน 60 วัน) → โชว์ตอนทำใบเสนอราคา
export function rivalForCustomer(docs = [], { customerId = '', name = '', today = '', days = 60 } = {}) {
  const nm = x => String(x || '').replace(/^(?:คุณ|นาย|นางสาว|นาง)\s*/, '').replace(/\s+/g, '').toLowerCase()
  const n = nm(name)
  const since = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const day = d => String(d?.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d?.createdAt || '').slice(0, 10)
  return (docs || []).filter(d => d && !d.deleted && d.category === 'rival_quote' && d.rival && d.status === 'saved'
    && ((customerId && d.savedTo?.customerId === customerId) || (n.length >= 3 && (nm(d.savedTo?.customerName) === n || nm(d.customerName) === n)))
    && (!since || !day(d) || day(d) >= since))
    .sort((a, b) => day(b).localeCompare(day(a)))[0] || null
}

export const hasContact = x => String(x?.phone || '').replace(/\D/g, '').length >= 9 || !!x?.lineId
// (v1.0.2515) 👥 รายชื่อจากใบลงทะเบียน/นามบัตร → แถวสำหรับ planLeadImport (ใช้ตัวกันซ้ำเดียวกับนำเข้า Excel)
export function leadRowsFromDoc(r = {}, source = '') {
  return (r.leads || []).filter(hasContact).map(x => ({ 'ชื่อ-นามสกุล': x.name, 'เบอร์': x.phone, 'LINE ID': x.lineId, 'รุ่นที่สนใจ': x.model, 'หมายเหตุ': [x.note, 'AI อ่านจากเอกสาร'].filter(Boolean).join(' · '), 'ที่มา': source }))
}
// ข้อความคำสั่ง LINE "ลีดใหม่ …" ต่อคน (worker ใช้ตัวเพิ่มลีดเดิมที่กันซ้ำ + นัดติดตามให้)
export function leadLineCommand(x = {}) {
  const contact = x.phone || (x.lineId ? '@' + String(x.lineId).replace(/^@/, '') : '')
  return contact ? ['ลีดใหม่', x.name, contact, x.model].filter(Boolean).join(' ').slice(0, 280) : ''
}

// (v1.0.2517) 🥊 ใบเสนอคู่แข่ง → ข้อมูลตั้งต้นฟอร์มใบเสนอราคาของเรา (รูปแบบ lamom_quote_prefill)
// ลูกค้าที่จับคู่แล้ว (c) มาก่อน ไม่มีก็ใช้ชื่อจากเอกสาร · รุ่น = รุ่นที่ร้านอื่นเสนอ (รุ่นในแอปจับคู่เองจาก interestedModel)
// ไม่ใส่ส่วนลดเพิ่มให้เอง — แคมเปญเราเลือกในฟอร์ม ส่วนต่างให้ขอผู้จัดการ
export function rivalQuotePrefill(res = {}, c = null) {
  const v = res.rival || {}
  const model = [v.brand, v.model].filter(Boolean).join(' ') || res.models || ''
  return {
    customerId: c?.id || '',
    customerName: c ? customerFullName(c) : (res.customer?.name || ''),
    phone: c?.phone || res.customer?.phone || '', email: c?.email || '', lineId: c?.lineId || '',
    interestedModel: model || c?.interestedModel || '',
  }
}

// (v1.0.2661) 💬 แชต/เสียงคุยลูกค้าที่สนใจรุ่นชัด (ไม่ใช่ cold) → ฟอร์มใบเสนอราคาพร้อมรุ่น สี จำนวนงวด
export function chatQuotePrefill(res = {}, c = null) {
  const ch = res.chat || {}
  if (!ch.model || ch.interest === 'cold') return null
  const months = Math.round(Number(ch.months) || 0)
  return {
    customerId: c?.id || '',
    customerName: c ? customerFullName(c) : (res.customer?.name || ''),
    phone: c?.phone || res.customer?.phone || '', email: c?.email || '', lineId: c?.lineId || '',
    interestedModel: ch.model,
    ...(ch.color ? { interestedColor: ch.color } : {}),
    ...([24, 36, 48, 60, 72, 84].includes(months) ? { term: months } : {}),
  }
}

// (v1.0.2518) 🏷️ ตารางราคาใหม่ → เทียบกับราคารถในแอป (แคตตาล็อกที่ใบเสนอราคาใช้)
// จับคู่แบบเข้ม: ยี่ห้อ+รุ่น ต้องตรง และรุ่นย่อยต้องตรงตัว (ไม่สนช่องว่าง/ตัวเล็กใหญ่) — ไม่ชัวร์ = ไม่แตะ
const vnorm = x => String(x || '').toLowerCase().replace(/[^a-z0-9ก-๙.]+/g, '')
export function matchPriceRow(row = {}, vehicles = []) {
  const brand = vnorm(row.brand), model = vnorm(row.model), variant = vnorm(row.variant)
  if (!model) return null
  const same = (vehicles || []).filter(v => v && vnorm(v.model) === model && (!brand || vnorm(v.brand) === brand || vnorm(v.brand).includes(brand) || brand.includes(vnorm(v.brand))))
  if (!same.length) return null
  if (variant) { const hit = same.filter(v => vnorm(v.variant) === variant); return hit.length === 1 ? hit[0] : null }
  return same.length === 1 ? same[0] : null
}
// → { changes: [{ id, name, oldPrice, newPrice, diff }], same, unknown: [แถวที่ไม่พบ] }
// (v1.0.2718) 🧩 ราคาของแต่งในเอกสาร เทียบกับรายการของแต่งในแอป (accessories) — จับคู่ด้วยชื่อ (ไม่สนช่องว่าง/ตัวเล็กใหญ่)
// คืน { add:[{name,cat,price,cost}], change:[{id,name,oldPrice,newPrice}], same }
export const accKey = s => String(s || '').toLowerCase().replace(/[\s\-_/().,'"]+/g, '')
export function accListDiff(accs = [], items = []) {
  const by = new Map((items || []).filter(a => a && !a.deleted && accKey(a.name)).map(a => [accKey(a.name), a]))
  const out = { add: [], change: [], same: 0 }, seen = new Set()
  for (const x of accs || []) {
    const k = accKey(x.name)
    if (!k || seen.has(k)) continue
    seen.add(k)
    // ชื่อสั้น/ยาวกว่ากันนิดหน่อย เช่น "Wall Charger 7kW" กับ "Wall Charger 7kW (ติดตั้ง)" — นับเป็นชิ้นเดียวกันเมื่อเจอแค่ชิ้นเดียว
    let a = by.get(k)
    if (!a && k.length >= 6) { const hits = [...by.entries()].filter(([kk]) => kk.length >= 6 && (kk.includes(k) || k.includes(kk))); if (hits.length === 1) a = hits[0][1] }
    if (!a) out.add.push({ name: x.name, cat: x.cat || 'comfort', price: x.price, cost: x.cost || 0 })
    else if (Math.round(Number(a.price) || 0) !== x.price) out.change.push({ id: a.id, name: a.name, oldPrice: Math.round(Number(a.price) || 0), newPrice: x.price })
    else out.same++
  }
  return out
}
export function accDiffLines(d, where = 'ในแอป') {
  if (!d) return []
  const b = n => Number(n || 0).toLocaleString('en-US')
  if (!d.add.length && !d.change.length) return [`🧩 ราคาของแต่ง${where}ตรงกับเอกสาร${d.same ? ` (${d.same} รายการ)` : ''}`]
  return [
    ...(d.change.length ? [`🧩 ราคา${where}ไม่ตรง ${d.change.length} รายการ:`, ...d.change.slice(0, 10).map(c => `- ${c.name}: ${b(c.oldPrice)} → ${b(c.newPrice)}`), ...(d.change.length > 10 ? [`…อีก ${d.change.length - 10} รายการ`] : [])] : []),
    ...(d.add.length ? [`🆕 ยังไม่มี${where} ${d.add.length} รายการ: ${d.add.slice(0, 8).map(x => `${x.name} ${b(x.price)}`).join(' · ')}${d.add.length > 8 ? ' …' : ''}`] : []),
  ]
}
// (v1.0.2719) รายการของแต่งที่ใบเสนอราคาใช้ (Master Data: accessories [{id,name,price,priceByVehicle}]) → รายการใหม่หลังอัปเดตตาม diff
export function accMasterNext(list = [], d = null, stamp = Date.now()) {
  if (!d) return list
  const ch = new Map(d.change.map(c => [c.id, c.newPrice]))
  const next = (list || []).map(a => ch.has(a.id) ? { ...a, price: ch.get(a.id) } : a)
  d.add.forEach((x, i) => next.push({ id: `AI${String(stamp).slice(-7)}${i}`, name: x.name, price: x.price, priceByVehicle: {} }))
  return next
}
export function priceListDiff(prices = [], vehicles = []) {
  const changes = [], unknown = [], seen = new Set()
  let same = 0
  for (const r of prices || []) {
    const v = matchPriceRow(r, vehicles)
    if (!v) { unknown.push(r); continue }
    if (seen.has(v.id)) continue
    seen.add(v.id)
    const old = Number(v.price) || 0
    if (old === r.price) { same++; continue }
    // ราคาต่างเกิน 40% น่าจะอ่านผิด (เช่นอ่านเป็นราคาผ่อน) → ไม่เสนอแก้
    if (old > 0 && Math.abs(r.price - old) / old > 0.4) { unknown.push(r); continue }
    changes.push({ id: v.id, name: [v.brand, v.model, v.variant].filter(Boolean).join(' '), brand: v.brand || '', model: v.model || '', variant: v.variant || '', oldPrice: old, newPrice: r.price, diff: r.price - old })
  }
  return { changes, same, unknown }
}

// (v1.0.2519) ราคาเปลี่ยน → ใบเสนอราคาที่ยังเปิดอยู่ของรุ่นนั้น (ร่าง/ส่งแล้ว ยังไม่หมดอายุ)
// ราคาลด = ข่าวดี ทำใบใหม่ให้ลูกค้า · ราคาขึ้น = ใบเดิมยังใช้ราคาเก่าได้ถึงวันหมดอายุ รีบปิด
export function quotesHitByPrice(quotes = [], changes = [], today = '') {
  const out = []
  for (const q of quotes || []) {
    if (!q || q.deleted || !['draft', 'sent'].includes(q.status || 'draft')) continue
    if (today && q.validUntil && String(q.validUntil).slice(0, 10) < today) continue
    const c = (changes || []).find(x => (q.vehicleId && q.vehicleId === x.id) || (vnorm(q.model) && vnorm(q.model) === vnorm(x.model) && vnorm(q.variant) === vnorm(x.variant) && (!q.brand || !x.brand || vnorm(q.brand) === vnorm(x.brand))))
    if (c) out.push({ id: q.id, customerName: q.customerName || '', customerId: q.customerId || '', phone: q.phone || '', salesperson: q.salesperson || '', validUntil: q.validUntil || '', name: c.name, diff: c.diff })
  }
  return out
}
export function quotesHitLine(hits = [], max = 8) {
  if (!hits.length) return ''
  const down = hits.filter(h => h.diff < 0), up = hits.filter(h => h.diff > 0)
  const b = n => Math.abs(Number(n || 0)).toLocaleString('en-US')
  const row = h => `- ${h.customerName || 'ลูกค้า'} · ${h.name}${h.salesperson ? ` · ${h.salesperson}` : ''}${h.validUntil ? ` · ถึง ${dmy(h.validUntil)}` : ''}`
  const lines = []
  if (down.length) lines.push(`🎉 ราคาลด — ลูกค้า ${down.length} คนมีใบเสนอรุ่นนี้ค้างอยู่ ทำใบใหม่ราคาถูกลง ${b(down[0].diff)} บาท แล้วโทรบอกได้เลย:`, ...down.slice(0, max).map(row), ...(down.length > max ? [`… อีก ${down.length - max} คน`] : []))
  if (up.length) lines.push(`⏰ ราคาขึ้น — ลูกค้า ${up.length} คนยังถือใบเสนอราคาเก่า (ถูกกว่า ${b(up[0].diff)} บาท) รีบปิดก่อนใบหมดอายุ:`, ...up.slice(0, max).map(row), ...(up.length > max ? [`… อีก ${up.length - max} คน`] : []))
  return lines.join('\n')
}

// (v1.0.2523) ในฟอร์มใบเสนอราคา: เทียบราคาสุทธิของใบนี้กับใบร้านอื่น (ราคารถ − ส่วนลด) — ไม่มีราคาร้านอื่น เทียบแค่ส่วนลด
export function rivalGapText(rival = {}, { price = 0, discount = 0 } = {}) {
  const b = n => Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-US')
  const rp = Number(rival?.price) || 0, rd = Number(rival?.discount) || 0
  if (rp > 0 && price > 0) {
    const ours = price - discount, theirs = rp - rd, gap = ours - theirs
    if (Math.abs(rp - price) / price > 0.3) return '' // คนละรุ่น/คนละรุ่นย่อย เทียบไม่ได้
    if (gap > 0) return `⚠️ ราคาสุทธิใบนี้ ${b(ours)} แพงกว่าร้านอื่น (${b(theirs)}) อยู่ ${b(gap)} บาท — ใส่แคมเปญ/ของแถม หรือขอส่วนลดเพิ่มจากผู้จัดการ`
    return gap < 0 ? `✅ ราคาสุทธิใบนี้ ${b(ours)} ถูกกว่าร้านอื่น ${b(-gap)} บาท` : `✅ ราคาสุทธิเท่าร้านอื่น (${b(ours)})`
  }
  if (rd > 0) return discount >= rd ? `✅ ส่วนลดใบนี้ ${b(discount)} ไม่น้อยกว่าร้านอื่น (${b(rd)})` : `⚠️ ส่วนลดใบนี้ ${b(discount)} น้อยกว่าร้านอื่น ${b(rd - discount)} บาท`
  return ''
}

// (v1.0.2525) บาทที่ใบเราแพงกว่าร้านอื่น (0 = ไม่แพงกว่า/เทียบไม่ได้) — ใช้เป็นยอดขอส่วนลดเพิ่ม
export function rivalGapAmount(rival = {}, { price = 0, discount = 0 } = {}) {
  const rp = Number(rival?.price) || 0, rd = Number(rival?.discount) || 0
  if (rp > 0 && price > 0) { if (Math.abs(rp - price) / price > 0.3) return 0; return Math.max(0, Math.round((price - discount) - (rp - rd))) }
  return rd > discount ? Math.round(rd - discount) : 0
}

// (v1.0.2526) 🥊 สรุปคู่แข่ง (ผู้จัดการ): ใบเสนอร้านอื่นที่ลูกค้าเอามา N วัน → ร้านไหนเจอบ่อย ลดเฉลี่ยเท่าไหร่ ลูกค้าจองกับเรากี่คน
export function rivalSummary(docs = [], customers = [], { today = '', days = 90 } = {}) {
  const day = d => String(d?.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d?.createdAt || '').slice(0, 10)
  const since = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const nm = x => String(x || '').replace(/^(?:คุณ|นาย|นางสาว|นาง)\s*/, '').replace(/\s+/g, '').toLowerCase()
  const rows = (docs || []).filter(d => d && !d.deleted && d.category === 'rival_quote' && d.rival && (!since || day(d) >= since))
  if (!rows.length) return null
  const byDealer = new Map(), byModel = new Map(), seen = new Map()
  for (const d of rows) {
    const v = d.rival, dealer = String(v.dealer || '').trim() || 'ไม่ระบุร้าน', model = [v.brand, v.model].filter(Boolean).join(' ').trim() || 'ไม่ระบุรุ่น'
    const a = byDealer.get(dealer) || { name: dealer, n: 0 }; a.n++; byDealer.set(dealer, a)
    const m = byModel.get(model) || { name: model, n: 0, disc: [] }; m.n++; if (Number(v.discount) > 0) m.disc.push(Number(v.discount)); byModel.set(model, m)
    const cid = d.savedTo?.customerId || ''
    const c = (cid && customers.find(x => x && x.id === cid)) || customers.find(x => x && !x.deleted && nm([x.firstName, x.lastName].filter(Boolean).join(' ')) && nm([x.firstName, x.lastName].filter(Boolean).join(' ')) === nm(d.savedTo?.customerName || d.customerName))
    const key = c?.id || nm(d.savedTo?.customerName || d.customerName) || d.id
    if (!seen.has(key)) seen.set(key, { c, date: day(d) })
  }
  let won = 0, lost = 0, open = 0
  for (const { c, date } of seen.values()) {
    const booked = c && (String(c.bookingDate || '').slice(0, 10) >= date || String(c.deliveryDate || '').slice(0, 10) >= date || ['booked', 'delivered'].includes(c.stage))
    if (booked) won++
    else if (c && (c.isLost || c.status === 'lost' || c.stage === 'lost')) lost++
    else open++
  }
  const avg = a => a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : 0
  return {
    docs: rows.length, customers: seen.size, won, lost, open,
    dealers: [...byDealer.values()].sort((a, b) => b.n - a.n).slice(0, 5),
    models: [...byModel.values()].sort((a, b) => b.n - a.n).slice(0, 5).map(m => ({ name: m.name, n: m.n, avgDiscount: avg(m.disc) })),
  }
}

// (v1.0.2529) เรทไฟแนนซ์ใหม่ → ใบเสนอราคาที่ยังเปิด (ร่าง/ส่งแล้ว ยังไม่หมดอายุ) ที่ดอกเบี้ยใหม่ถูกกว่า (งวดเท่าเดิม ดาวน์ผ่านขั้นต่ำ)
// progs = แคมเปญไฟแนนซ์ที่เพิ่งบันทึก (normalizeProgram แล้ว) → [{ id, customerName, ..., oldRate, newRate, financeCo, save (บาท/เดือน) }]
export function quotesHitByRate(quotes = [], progs = [], today = '') {
  const fin = (progs || []).filter(p => p && p.type === 'finance')
  if (!fin.length) return []
  const out = []
  for (const q of quotes || []) {
    if (!q || q.deleted || !['draft', 'sent'].includes(q.status || 'draft')) continue
    if (today && q.validUntil && String(q.validUntil).slice(0, 10) < today) continue
    const term = Number(q.term) || 0, rate = Number(q.rate) || 0, price = Number(q.finalPrice) || 0, down = Number(q.downPayment) || 0
    if (!term || !rate || price <= down) continue
    const list = programsForCar(fin, { brand: q.brand || '', model: q.model || '', date: today, isManager: false })
    const best = bestRates(list, { months: term, down: price > 0 ? Math.floor(down / price * 100) : null })[0]
    if (!best || !(best.rate < rate)) continue
    const loan = price - down
    const m = r => Math.round(loan * (1 + r / 100 * term / 12) / term)
    out.push({ id: q.id, customerName: q.customerName || '', customerId: q.customerId || '', salesperson: q.salesperson || '', model: [q.brand, q.model].filter(Boolean).join(' '), oldRate: rate, newRate: best.rate, financeCo: best.financeCo || '', term, save: m(rate) - m(best.rate) })
  }
  return out.sort((a, b) => b.save - a.save)
}
export function quotesHitRateLine(hits = [], max = 8) {
  if (!hits.length) return ''
  const b = n => Number(n || 0).toLocaleString('en-US')
  return [`💸 ดอกเบี้ยใหม่ถูกกว่าใบเสนอที่ลูกค้าถืออยู่ ${hits.length} ใบ — ทำใบใหม่แล้วโทรบอก ค่างวดลดลง:`,
    ...hits.slice(0, max).map(h => `- ${h.customerName || 'ลูกค้า'}${h.model ? ` · ${h.model}` : ''} · ${h.oldRate}% → ${h.newRate}%${h.financeCo ? ` (${h.financeCo})` : ''} · ถูกลง ~${b(h.save)}/เดือน${h.salesperson ? ` · ${h.salesperson}` : ''}`),
    ...(hits.length > max ? [`… อีก ${hits.length - max} ใบ`] : [])].join('\n')
}

// ── (v1.0.2532) 🏦 ผลพิจารณาไฟแนนซ์ (หนังสืออนุมัติ / แคปหน้าจอไฟแนนซ์) → อัปเดตใบยื่นไฟแนนซ์ของลูกค้าคนนั้น ──
export const FIN_RESULT_LABEL = { approved: '✅ อนุมัติ', rejected: '⛔ ไม่ผ่าน', conditional: '📝 อนุมัติแบบมีเงื่อนไข', pending: '⏳ ยังรอผล' }
export const FIN_STAGE_LABEL = { signed: '✍️ เซ็นสัญญาแล้ว', po: '📃 ออกใบสั่งซื้อ (PO) แล้ว' }
export function finResultLine(f = {}) {
  const nums = [f.loanAmount > 0 && `ยอดจัด ${baht(f.loanAmount)}`, f.down > 0 && `ดาวน์ ${baht(f.down)}`, f.monthly > 0 && `งวดละ ${baht(f.monthly)}${f.months > 0 ? ` × ${f.months}` : ''}`, !(f.monthly > 0) && f.months > 0 && `${f.months} งวด`, f.contractNo && `สัญญา ${f.contractNo}`, f.firstDue && `งวดแรก ${dmy(f.firstDue)}`, f.rate > 0 && `ดอกเบี้ย ${f.rate}%`].filter(Boolean)
  return [`🏦 ${f.stage ? 'ไฟแนนซ์' : 'ผลไฟแนนซ์'}${f.bank ? ` ${f.bank}` : ''}: ${f.stage ? `${FIN_STAGE_LABEL[f.stage]}${f.signDate ? ` ${dmy(f.signDate)}` : ''}` : FIN_RESULT_LABEL[f.result] || FIN_RESULT_LABEL.pending}`, nums.join(' · '), f.conditions && `เงื่อนไข: ${f.conditions}`, f.result === 'rejected' && f.reason && `เหตุผล: ${f.reason}`].filter(Boolean).join('\n')
}
// หาใบยื่นที่ผลนี้ตอบ: ลูกค้าคนนี้ + ธนาคารเดียวกัน (ถ้าเอกสารบอกธนาคาร) · ไม่เจอ = app null (ไม่เดาใบของธนาคารอื่น)
// คืน { app, data, before, result } — data = ช่องที่จะเขียน, before = ค่าเดิมไว้ย้อนกลับ · null = ผลยังไม่ชัด (รอผล)
export function finResultPlan(fin, c, apps = [], { today = '' } = {}) {
  if (!fin || !c || !['approved', 'rejected', 'conditional'].includes(fin.result)) return null
  const mine = (apps || []).filter(a => a && !a.deleted && a.status !== 'cancelled')
  const sameBank = fin.bank ? mine.filter(a => !a.bank || matchBankOption(fin.bank, [a.bank]) || matchBankOption(a.bank, [fin.bank])) : mine
  const app = pickFinApp(sameBank, c, { withRejected: true })
  if (!app) return { app: null, data: null, before: null, result: fin.result }
  const data = {}
  if (fin.result === 'approved') { data.status = 'approved'; if (!(fin.stage && app.approvedDate)) data.approvedDate = today }
  else if (fin.result === 'rejected') { data.status = 'rejected'; data.rejectedDate = today }
  else if (!['approved'].includes(app.status)) data.status = 'pending'
  if (fin.stage) { // (v1.0.2864) PO ไม่บอกวันเซ็น = ไม่เดาวัน
    const d = fin.signDate && (!today || fin.signDate <= today) ? fin.signDate : fin.stage === 'signed' ? today : ''
    if (d && !app.signedDate) data.signedDate = d
    if (fin.stage === 'po' && !app.poDate) data.poDate = today
  }
  if (fin.result !== 'rejected') {
    if (fin.loanAmount > 0) data.loanAmount = fin.loanAmount
    if (fin.monthly > 0) data.monthlyPayment = fin.monthly
    if (fin.months > 0) data.tenure = fin.months
    if (fin.rate > 0) data.rate = fin.rate
    if (fin.down > 0) data.downPayment = fin.down
    if (fin.contractNo) data.contractNo = fin.contractNo
    if (fin.firstDue) data.firstDueDate = fin.firstDue
    Object.assign(data, shortLoan(fin, app) || {})
  }
  const extra = [fin.conditions && `เงื่อนไขไฟแนนซ์: ${fin.conditions}`, fin.result === 'rejected' && fin.reason && `ไม่ผ่านเพราะ: ${fin.reason}`].filter(Boolean).join(' · ')
  if (extra) data.note = [String(app.note || '').trim(), `${extra} (AI อ่านเอกสาร ${dmy(today) || ''})`.trim()].filter(Boolean).join('\n').slice(0, 1000)
  if (!app.bank && fin.bank) data.bank = fin.bank
  const before = Object.fromEntries(Object.keys(data).map(k => [k, app[k] ?? null]))
  return { app, data, before, result: fin.result, ...(fin.stage ? { stage: fin.stage } : {}) }
}
// (v1.0.2841) ไม่มีใบยื่นไฟแนนซ์ในแอป แต่ลูกค้ามีใบจองที่ยังเปิดอยู่ → ใช้ตัวเลขจากใบจองแทนใบยื่น (ผลลงใบจอง + ข้อความลูกค้า + นัดโทร)
// เดิมบอกแค่ "ยังไม่มีใบยื่น" ใบจองยังค้าง "รอผล"
export function finPlanFromBooking(fin, c, bookings = [], { today = '' } = {}) {
  if (!fin || !c?.id || !['approved', 'rejected'].includes(fin.result)) return null
  const b = bookingOfFinApp({ customerId: c.id, phone: c.phone, bank: fin.bank, loanAmount: fin.loanAmount }, c, bookings)
  if (!b || isCancelled(b) || isDelivered(b) || isCashBooking(b)) return null
  const app = { customerId: c.id, custName: customerFullName(c) || b.custName || '', phone: c.phone || b.phone || '', bank: fin.bank || b.financeCo || '', status: 'submitted', bookingId: b.id, vehicle: [b.brand, b.model, b.variant].filter(Boolean).join(' '),
    loanAmount: Number(b.financeAmount) || 0, downPayment: Number(b.down) || 0, tenure: Number(b.installments) || 0, rate: b.interestRate ?? '', monthlyPayment: Number(b.monthly) || 0, salesperson: b.salesName || '', virtual: true }
  const plan = finResultPlan(fin, c, [app], { today })
  return plan?.app ? plan : null
}
// (v1.0.2966) ไม่มีทั้งใบยื่นและใบจอง → ยังมีข้อความแจ้งลูกค้า นัดโทร และปุ่มทำใบจองให้ (เดิมเก็บผลไว้เฉยๆ)
export function finPlanFromCustomer(fin, c, { today = '' } = {}) {
  if (!fin || !c?.id || !['approved', 'rejected'].includes(fin.result)) return null
  const app = { customerId: c.id, custName: customerFullName(c), phone: c.phone || '', bank: fin.bank || '', status: 'submitted', vehicle: carWanted(c), salesperson: c.assignedTo || '', virtual: true }
  const plan = finResultPlan(fin, c, [app], { today })
  return plan?.app ? plan : null
}
// ข้อความสั้นหลังอัปเดต + ข้อความแจ้งลูกค้า (คัดลอกไปวางใน LINE ลูกค้า)
export function finResultDone(plan, c = {}) {
  if (!plan?.app) return { line: '', copy: '' }
  const a = { ...plan.app, ...plan.data }
  const name = customerFullName(c) || a.custName || ''
  const stage = plan.stage || ''
  const line = `🏦 ${plan.app.virtual ? 'ผล' : 'ใบยื่น'}ไฟแนนซ์ ${name}${a.bank ? ` (${a.bank})` : ''} → ${stage ? FIN_STAGE_LABEL[stage] : FIN_RESULT_LABEL[plan.result]}${plan.result === 'conditional' && a.note ? ' (ใส่เงื่อนไขในหมายเหตุแล้ว)' : ''}${plan.result !== 'rejected' && plan.data?.askedLoan ? `\n${shortLoanLine(a)}` : ''}`
  const copy = stage ? finSignedText({ ...a, custName: name }, stage) : plan.result === 'approved' ? finApprovedText({ ...a, custName: name }) : plan.result === 'rejected' ? finRejectedText({ ...a, custName: name }) : ''
  return { line, copy }
}

// ── (v1.0.2533) 💸 สลิปโอนเงินจอง/ดาวน์ → ใบจองของลูกค้าคนนั้น: แจ้งการเงินตรวจยอด (คิวในหน้า การเงิน → คืนเงิน/ตรวจยอด) ──
// (v1.0.2708) ลายนิ้วมือสลิป (ยอด + เวลาโอนถึงนาที + เลขอ้างอิง 4 ตัวท้าย) — สลิปเดิมถ่าย/แคปใหม่ ส่งซ้ำ จะรู้ (ไฟล์ต่างกันก็จับได้)
export function slipKey(v = null) {
  if (/^(?:cheque|cashier)$/.test(v?.method) && Number(v.amount) > 0 && v.ref) return `${Math.round(Number(v.amount) * 100)}|chq|${String(v.ref).slice(-4)}|${String(v.bank || '').slice(0, 12)}` // (v1.0.2963) เช็คไม่มีเวลา ใช้เลขที่เช็ค
  if (!v || !(Number(v.amount) > 0) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(v.paidAt || ''))) return ''
  return `${Math.round(Number(v.amount) * 100)}|${String(v.paidAt).slice(0, 16)}|${String(v.ref || '').slice(-4)}`
}
export function slipDupOf(key = '', docs = [], selfId = '') {
  if (!key) return null
  return (docs || []).find(d => d && !d.deleted && d.id !== selfId && d.slipKey === key) || null
}
export function slipDupLine(d = {}) {
  const at = String(d.createdAt || '').slice(0, 10)
  return `⚠️ สลิปนี้เคยส่งให้ AI อ่านแล้ว${d.customerName ? ` (ของ ${d.customerName})` : ''}${at ? ` เมื่อ ${dmy(at)}` : ''}${d.byName ? ` โดย ${d.byName}` : ''} — ตรวจก่อนว่าไม่ใช่สลิปเดิมส่งซ้ำ ก่อนแจ้งการเงิน`
}
const PAY_HEAD = { card: '💳 สลิปรูดบัตร', cheque: '🧾 เช็ค', cashier: '🧾 แคชเชียร์เช็ค' }
export function slipLine(v = {}) {
  const at = v.paidAt ? `${dmy(v.paidAt.slice(0, 10))}${v.paidAt.length > 10 ? ' ' + v.paidAt.slice(11, 16) : ''}` : ''
  return `${PAY_HEAD[v.method] || '💸 สลิปโอน'} ${v.amount > 0 ? Number(v.amount).toLocaleString('en-US') + ' บาท' : '(ไม่เห็นยอด)'}${at ? ` · ${at}` : ''}${v.bank ? ` · ${v.bank}` : ''}${v.toName ? ` → ${v.toName}` : ''}${v.ref ? ` · อ้างอิง …${v.ref}` : ''}${v.purpose ? ` (${v.purpose})` : ''}`
}
const p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
const nm = personKey
// ใบจองที่สลิปนี้น่าจะจ่าย: ของลูกค้าคนนี้ ยังไม่ถอนจอง/ยกเลิก มีเงินจอง/ดาวน์ และการเงินยังไม่ยืนยัน · ยอดตรงเงินจองหรือดาวน์มาก่อน
export function slipBookingPlan(slip, c, bookings = [], { today = '' } = {}) {
  if (!slip || !c) return null
  const full = nm([c.firstName, c.lastName].filter(Boolean).join(' '))
  const mine = (bookings || []).filter(b => b && !b.deleted && !['ถอนจอง', 'ยกเลิก'].includes(b.status) && !b.rightsOnly
    && ((b.customerId && b.customerId === c.id) || (p9(c.phone).length === 9 && p9(b.phone || b.custPhone) === p9(c.phone)) || (full && nm(b.custName) === full)))
  // (v1.0.2840) เงินจองยืนยันแล้ว สลิปเงินดาวน์ที่ตามมาเป็นคนละก้อน → เข้าคิวตรวจต่อได้ · สลิปเดิมส่งซ้ำ → ไม่เปิดคิวใหม่
  const open = mine.some(b => slipConfirmed(b, slip) && (slip.ref || mine.length === 1)) ? [] : mine.filter(b => !slipConfirmed(b, slip))
  const amt = Number(slip.amount) || 0
  const hit = x => amt > 0 && [Number(x.bookingDeposit) || 0, Number(x.down) || 0].some(v => v > 0 && Math.abs(v - amt) < 1) || !!balanceFits(x, amt)
  // (v1.0.2839) จองหลายคันเงินจองเท่ากัน: สลิปใหม่ลงใบที่ยังไม่มีสลิปก่อน ไม่ทับสลิปของคันแรก (สลิปเดิมส่งซ้ำ → ใบเดิม)
  const fresh = open.filter(b => b.paymentVerifyStatus !== 'ยืนยันแล้ว'), hits = open.filter(hit), same = slip.ref ? hits.find(x => waitingSlips(x).some(s => sameSlip(s, slip))) : null
  const pick = same || hits.find(x => !x.paymentSlip) || hits[0] || (fresh.length === 1 ? fresh[0] : open.length === 1 ? open[0] : null)
  if (!pick) return { booking: null, data: null, before: null, verified: mine.length > 0 && !open.length, many: open.length > 1 }
  const data = addSlipPatch(pick, { amount: amt, paidAt: slip.paidAt || '', bank: slip.bank || '', ref: slip.ref || '', toName: slip.toName || '', ...(slip.method ? { method: slip.method } : {}), via: 'ai-doc' }, today)
  const before = Object.fromEntries(Object.keys(data).map(k => [k, pick[k] ?? null]))
  const dep = Number(pick.bookingDeposit) || 0, down = Number(pick.down) || 0
  const match = !amt ? '' : Math.abs(dep - amt) < 1 ? 'ตรงกับเงินจอง' : Math.abs(down - amt) < 1 ? 'ตรงกับเงินดาวน์' : balanceFits(pick, amt) === 'down' ? 'ตรงกับเงินดาวน์ที่หักเงินจองแล้ว' : balanceFits(pick, amt) ? 'ตรงกับยอดคงเหลือวันรับรถ' : `⚠️ ไม่ตรงกับเงินจอง ${dep.toLocaleString('en-US')}${down ? ` / ดาวน์ ${down.toLocaleString('en-US')}` : ''} — ให้การเงินเช็กด้วย`
  const payee = slipPayeeWarn(slip, full || pick.custName)
  return { booking: pick, data, before, match: [match, payee].filter(Boolean).join(' · '), ...(payee ? { payee } : {}) }
}
// (v1.0.2843) สลิปที่ร้านโอนคืนให้ลูกค้า (ชื่อผู้รับ = ลูกค้า) ไม่ใช่เงินเข้า → ใบจองที่ถอนและรอคืนเงินยอดนั้น
// คืน null = ไม่ใช่สลิปคืนเงิน · { booking, patch, before } · booking null = โอนให้ลูกค้าแต่ไม่พบใบที่รอคืน
export function slipRefundPlan(slip, c, bookings = [], { today = '', by = '' } = {}) {
  const to = nm(slip?.toName), first = nm(c?.firstName)
  if (!slip || !c || first.length < 2 || !to.startsWith(first)) return null
  const last = nm(c.lastName), rest = to.slice(first.length).replace(/[*x.…]/g, '')
  if (last && rest && !last.startsWith(rest) && !rest.startsWith(last)) return null // คนละนามสกุล (ธนาคารย่อ/ปิดนามสกุลได้)
  const full = first + last, amt = Number(slip.amount) || 0, due = refundDue
  const mine = (bookings || []).filter(b => b && !b.deleted && b.status === 'ถอนจอง' && refundStatusOf(b) === 'รอคืนเงิน'
    && ((b.customerId && b.customerId === c.id) || (p9(c.phone).length === 9 && p9(b.phone || b.custPhone) === p9(c.phone)) || nm(b.custName) === full))
  const b = mine.find(x => amt > 0 && Math.abs(due(x) - amt) < 1) || null
  if (!b) return { booking: null }
  const patch = { refundStatus: 'คืนเงินแล้ว', depositRefunded: 'Y', refundAmount: amt, refundedAt: String(slip.paidAt || today).slice(0, 10), refundedBy: by }
  return { booking: b, patch, before: Object.fromEntries(Object.keys(patch).map(k => [k, b[k] ?? null])) }
}
export function slipRefundLine(plan, canRefund, name = '') {
  if (!plan?.booking) return `ℹ️ สลิปนี้เป็นเงินที่โอนเข้าบัญชีของ ${name} ไม่ใช่เงินเข้าร้าน และไม่พบใบจองที่รอคืนเงินยอดนี้ — เก็บไว้ในแฟ้มอย่างเดียว`
  const t = `ใบจอง ${plan.booking.bookingNo || ''} ${name} ${plan.patch.refundAmount.toLocaleString('en-US')} บาท`
  return canRefund ? `💸 บันทึกว่าคืนเงินจองแล้ว — ${t}` : `💸 สลิปคืนเงินจอง — ${t} · แจ้งการเงินให้กดยืนยัน "โอนคืนลูกค้าแล้ว"`
}
export function slipDoneLine(plan, name = '') {
  if (!plan?.booking) return ''
  const b = plan.booking
  return `💸 แจ้งการเงินตรวจยอดโอนแล้ว — ใบจอง ${b.bookingNo || ''} ${name || b.custName || ''}${plan.match ? ` (${plan.match})` : ''}`.replace(/\s+/g, ' ').trim()
}

// (v1.0.2534) ผลไฟแนนซ์ → นัดโทรวันนี้ให้เซลส์ผู้ดูแล (ขึ้นในงานวันนี้ / 09:00) — ไม่ลืมแจ้งลูกค้า
export function finResultFollowup(plan, c = {}, { today = '' } = {}) {
  if (!plan?.app || !today) return null
  const a = { ...plan.app, ...plan.data }
  const bank = a.bank ? ` ${a.bank}` : ''
  const note = plan.stage ? `🏦 ไฟแนนซ์${bank} ${FIN_STAGE_LABEL[plan.stage]} — ${plan.stage === 'po' ? 'ส่งมอบรถได้' : 'ตามใบสั่งซื้อ (PO) จากไฟแนนซ์'} · โทรนัดวันรับรถกับลูกค้า`
    : plan.result === 'approved' ? `🏦 ไฟแนนซ์${bank} อนุมัติแล้ว — ${plan.data?.askedLoan ? shortLoanLine(a) + ' · คุยเรื่องดาวน์ก่อน' : 'โทรแจ้งข่าวดี'} นัดวันเซ็นสัญญา${a.bookingId ? '' : ' + ทำใบจอง'}`
    : plan.result === 'rejected' ? `🏦 ไฟแนนซ์${bank} ไม่ผ่าน — โทรแจ้งลูกค้า เสนอทางไปต่อ (ธนาคารอื่น / เพิ่มดาวน์ / ผู้กู้ร่วม)`
    : `🏦 ไฟแนนซ์${bank} ขอเพิ่ม: ${String(a.note || '').split('\n').pop().replace(/^เงื่อนไขไฟแนนซ์:\s*/, '').replace(/\s*\(AI อ่านเอกสาร.*$/, '') || 'เงื่อนไขเพิ่ม'} — แจ้งลูกค้าเตรียม`
  return { customerId: c.id || a.customerId || '', customerName: customerFullName(c) || a.custName || 'ลูกค้า', phone: c.phone || a.phone || '', vehicleModel: a.vehicle || c.interestedModel || '',
    salesperson: c.assignedTo || a.salesperson || '', type: 'call', purpose: 'ไฟแนนซ์', note: note.slice(0, 300), dueDate: today, status: 'pending', result: '', finResult: plan.result }
}

// (v1.0.2535) เอกสารที่ส่งให้บอท LINE อ่านแล้วแต่ยังไม่กดบันทึก (ผลอ่านเก็บไว้ 3 วัน แล้วลบข้อมูลลูกค้าทิ้ง) → เตือนคนส่งตอน 09:00
export function unsavedLineDocs(docs = [], nowIso = '', days = 3) {
  const now = Date.parse(nowIso)
  if (!Number.isFinite(now)) return []
  // (v1.0.2664) รวมเอกสารที่อ่านในแอปแล้วยังไม่กดบันทึก (มีผลอ่านเก็บไว้ = pending) → code '' = เปิดในแอป
  return (docs || []).filter(d => d && !d.deleted && d.status === 'read' && d.byName && ((d.via === 'line' && d.code) || (d.via !== 'line' && d.pending && typeof d.pending === 'object')))
    .map(d => ({ d, t: Date.parse(d.createdAt || '') }))
    .filter(x => Number.isFinite(x.t) && now - x.t < days * 86400000)
    .map(({ d, t }) => ({ by: String(d.byName).trim(), code: d.via === 'line' ? d.code : '', title: String(d.title || DOC_CATEGORIES[d.category]?.label || 'เอกสาร').slice(0, 40), icon: DOC_CATEGORIES[d.category]?.icon || '📄', name: d.customerName || '', left: Math.max(0, days - Math.floor((now - t) / 86400000) - 1) }))
}

// ── (v1.0.2536) 🛡️ กรมธรรม์ประกันรถ → รายการต่อประกัน (insurance_renewals) เตือนก่อนหมด + แฟ้มลูกค้า ──
const insType = x => { const t = str(x).toLowerCase().replace(/\s+/g, ''); return ['class1', 'class2', 'class2plus', 'class3', 'class3plus', 'compulsory'].includes(t) ? t : /พ\.?ร\.?บ/.test(t) ? 'compulsory' : /2\+/.test(t) ? 'class2plus' : /3\+/.test(t) ? 'class3plus' : /3/.test(t) ? 'class3' : /2/.test(t) ? 'class2' : 'class1' }
const INS_TH = { class1: 'ชั้น 1', class2: 'ชั้น 2', class2plus: 'ชั้น 2+', class3: 'ชั้น 3', class3plus: 'ชั้น 3+', compulsory: 'พ.ร.บ.' }
export function insuranceLine(v = {}, today = '') {
  if (v.isQuote) {
    const o = [...(v.offers || [])].sort((a, b) => a.premium - b.premium), n = x => x.toLocaleString('en-US')
    return o.length ? `🛡️ ใบเสนอเบี้ยประกัน (ยังไม่ซื้อ)${v.model ? ` · ${v.model}` : ''}\n${o.map((x, i) => `• ${x.insurer} ${INS_TH[x.type] || ''} เบี้ย ${n(x.premium)}${x.coverAmount > 0 ? ` · ทุน ${n(x.coverAmount)}` : ''}${x.repair ? ` · ซ่อม${x.repair}` : ''}${i === 0 && o.length > 1 ? ' ✅ ถูกสุด' : ''}`).join('\n')}` : '🛡️ ใบเสนอเบี้ยประกัน (ยังไม่ซื้อ)'
  }
  const left = today && v.expiryDate ? Math.round((Date.parse(v.expiryDate) - Date.parse(today)) / 86400000) : null
  return `🛡️ ประกัน${INS_TH[v.type] || ''}${v.insurer ? ` ${v.insurer}` : ''}${v.plate ? ` · ${[v.plate, v.province].filter(Boolean).join(' ')}` : ''}${v.premium > 0 ? ` · เบี้ย ${v.premium.toLocaleString('en-US')}` : ''}${v.expiryDate ? ` · หมด ${dmy(v.expiryDate)}` : ''}${left == null ? '' : left < 0 ? ' (หมดแล้ว)' : left <= 60 ? ` (อีก ${left} วัน — ชวนต่อได้เลย)` : ''}`
}
// สร้างใหม่ หรือ เติมช่องว่างของรายการเดิม (คันเดียวกัน = ทะเบียนเดียวกัน หรือเลขกรมธรรม์เดียวกัน) · ไม่มีวันหมดอายุ = ไม่สร้าง
export function insurancePlan(v, c, list = [], { by = '' } = {}) {
  if (!v || v.isQuote || !v.expiryDate) return null
  const sq = x => String(x || '').replace(/[\s-]/g, '').toLowerCase()
  const name = customerFullName(c) || ''
  const same = (list || []).find(p => p && !p.deleted && ((v.policyNo && sq(p.policyNo) === sq(v.policyNo)) || (v.plate && sq(p.vehiclePlate).startsWith(sq(v.plate)) && (p.type || 'class1') === v.type)))
  const plate = [v.plate, v.province].filter(Boolean).join(' ')
  const doc = { customerId: c?.id || '', customerName: name, phone: c?.phone || '', vehiclePlate: plate, vehicleModel: v.model || c?.interestedModel || '', vehicleYear: v.year || 0, insurer: v.insurer, policyNo: v.policyNo, type: v.type,
    premium: v.premium || 0, coverAmount: v.coverAmount || 0, expiryDate: v.expiryDate, startDate: v.startDate || '', status: 'renewed', lastRenewedDate: v.startDate || '', salesperson: c?.assignedTo || by || '', notes: 'AI อ่านจากกรมธรรม์' }
  if (!same) return { create: doc }
  if (same.expiryDate && same.expiryDate >= v.expiryDate) return { same: true, id: same.id }
  // กรมธรรม์ปีใหม่ของคันเดิม = ต่อแล้ว → อัปเดตรายการเดิม
  const patch = { expiryDate: v.expiryDate, startDate: v.startDate || same.startDate || '', lastRenewedDate: v.startDate || '', status: 'renewed', ...(v.premium ? { premium: v.premium } : {}), ...(v.insurer ? { insurer: v.insurer } : {}), ...(v.policyNo ? { policyNo: v.policyNo } : {}), ...(!same.customerId && c?.id ? { customerId: c.id } : {}) }
  const before = Object.fromEntries(Object.keys(patch).map(k => [k, same[k] ?? null]))
  return { id: same.id, patch, before }
}

// (v1.0.2538) LINE "หา <ชื่อ>": สถานะเงินจอง/ดาวน์ของใบจอง (การเงินยืนยันยัง) — ยังไม่แจ้ง = บอกให้ส่งรูปสลิป
export function depositLine(b, opt = {}) {
  const due = b && !b.deleted ? collectText(b) : '' // (v1.0.2855) + ยอดที่ต้องเก็บวันรับรถ
  return [slipStateLine(b, opt), due && `💵 เก็บเงินวันรับรถ ${due}`].filter(Boolean).join('\n')
}
function slipStateLine(b, { asked = false, hint = 'ส่งรูปสลิปโอนมาในแชตนี้ แตะ ✅ บันทึก ได้เลย' } = {}) {
  if (!b || b.deleted || b.rightsOnly || ['ถอนจอง', 'ยกเลิก'].includes(b.status)) return ''
  const dep = Number(b.bookingDeposit) || 0
  if (!(dep > 0) && !b.paymentSlip?.amount) return asked ? '💸 ยังไม่ได้ลงเงินจองในใบจอง และยังไม่มีสลิป' : ''
  const amt = `${b.paymentSlip?.amount ? 'ยอดโอน' : 'เงินจอง'} ${Number(b.paymentSlip?.amount || dep).toLocaleString('en-US')}`
  if (b.payReject && b.paymentVerifyStatus !== 'รอการเงินยืนยัน') return `💸 ❌ ${rejectText(b)} — ตรวจกับลูกค้าแล้วส่งสลิปใหม่`
  if (b.paymentVerifyStatus === 'ยืนยันแล้ว') return `💸 ${paidSlipsText(b) || amt}: ✅ การเงินยืนยันแล้ว${b.paymentVerifiedAt ? ` (${dmy(String(b.paymentVerifiedAt).slice(0, 10))})` : ''}`
  if (b.paymentVerifyStatus === 'รอการเงินยืนยัน') return `💸 ${amt}: ⏳ รอการเงินตรวจยอด${b.paymentVerifyRequestedAt ? ` (แจ้ง ${dmy(String(b.paymentVerifyRequestedAt).slice(0, 10))})` : ''}`
  return `💸 ${amt}: ยังไม่แจ้งการเงินตรวจยอด — ${hint}`
}

// (v1.0.2539) เอกสารของลูกค้าคนนี้ที่ AI อ่านและบันทึกแล้ว (ล่าสุดก่อน ไม่ซ้ำประเภท) — โชว์ตอนเปิดหน้าโยนเอกสารจากแฟ้มลูกค้า
export function customerDocsHad(docs = [], customerId = '', max = 8) {
  if (!customerId) return []
  const seen = new Set(), out = []
  for (const d of [...(docs || [])].filter(d => d && !d.deleted && d.status === 'saved' && d.savedTo?.customerId === customerId).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))) {
    const cat = DOC_CATEGORIES[d.category] || DOC_CATEGORIES.other
    const what = (d.category === 'customer_doc' ? (String(d.title || '').trim() || cat.label) : cat.label) + (d.savedTo?.other ? ` (ของ ${String(d.savedTo.other).split(/\s+/)[0]})` : '')
    const k = d.category + '|' + what
    if (seen.has(k)) continue
    seen.add(k)
    out.push({ icon: cat.icon, what: what.slice(0, 40), date: dmy(String(d.createdAt || '').slice(0, 10)) })
    if (out.length >= max) break
  }
  return out
}

// (v1.0.2905) "ผ่อนไม่เกิน 12,000" ไม่ใช่งบซื้อรถทั้งคัน — เดิมลงช่องงบ 12,000 แล้วระบบหารถไม่เจอสักคัน
export function chatMoney(budget = 0, monthly = 0) {
  const b = Math.round(budget), m = Math.round(monthly) || (b > 0 && b < 60000 ? b : 0)
  return { budget: b >= 60000 ? b : 0, ...(m > 0 ? { monthly: m } : {}) }
}
// ── (v1.0.2541) 💬 แคปแชตลูกค้า → สรุปความต้องการเข้าแฟ้ม + เติมรุ่น/สี/งบที่ยังว่าง + ร่างข้อความตอบ ──
export const HEAT = { hot: '🔥 Hot', warm: '🌤️ Warm', cold: '❄️ Cold' }
export function chatLines(v = {}) {
  const want = [v.model && `🚗 ${v.model}`, v.color && `🎨 ${v.color}`, v.budget > 0 && `💰 งบ ${v.budget.toLocaleString('en-US')}`, v.monthly > 0 && `ผ่อนไหว ${v.monthly.toLocaleString('en-US')}/เดือน`, v.downPct > 0 && `ดาวน์ ${v.downPct}%`, v.months > 0 && `${v.months} งวด`, v.when && `🗓️ ${v.when}`, HEAT[v.interest]].filter(Boolean).join(' · ')
  return [complaintLine(v.complaint), want && `💬 ลูกค้าอยากได้: ${want}`, v.questions?.length && `❓ ยังไม่ได้ตอบ: ${v.questions.join(' / ')}`, v.objections?.length && `⚠️ กังวล: ${v.objections.join(' / ')}`, v.nextStep && `👉 ${v.nextStep}`].filter(Boolean)
}
// เติมเฉพาะช่องที่ยังว่างในแฟ้ม (ไม่ทับของที่เซลส์กรอกเอง) · ความร้อนแรง: อัปได้อย่างเดียว (cold→warm→hot)
export function chatCustomerPatch(v, c = {}) {
  if (!v) return {}
  const p = {}
  if (v.model && !c.interestedModel) Object.assign(p, interestFields(v.model, VEHICLES)) // (v1.0.2899) "S05 MAX" → รุ่น + รุ่นย่อย
  if (v.color && !c.interestedColor) p.interestedColor = v.color
  if (v.budget > 0 && !(Number(c.budget) > 0)) p.budget = v.budget
  const rank = { cold: 1, warm: 2, hot: 3 }
  if (v.interest && (rank[v.interest] || 0) > (rank[c.temperature] || 0)) p.temperature = v.interest
  return p
}

// (v1.0.2628) ค้นประวัติเอกสารที่ AI อ่านแล้ว — ทุกคำต้องเจอ (ชื่อเรื่อง สรุป ประเด็น ชื่อไฟล์ ลูกค้า คู่แข่ง รหัส)
export function docHistMatch(h, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const r = h?.rival || {}
  const hay = [h?.title, h?.summary, ...(h?.keyPoints || []), h?.fileName, h?.byName, h?.code, h?.savedTo?.customerName,
    h?.customer?.name, h?.customer?.phone, r.dealer, r.brand, r.model, ...(h?.programs || []).map(p => p?.name || p?.title)]
    .filter(Boolean).join(' ').toLowerCase()
  const digits = hay.replace(/[^0-9]/g, '')
  return words.every(w => hay.includes(w) || (/^[0-9-]{4,}$/.test(w) && digits.includes(w.replace(/-/g, ''))))
}

// (v1.0.2629) ถ่ายเอกสารหลายหน้าเป็นหลายรูป → รวมรูปที่โยนพร้อมกันเป็นเอกสารเดียว (ครั้งละไม่เกิน max รูป)
// คืน [{ files:[...] }] — ไฟล์ที่ไม่ใช่รูปอยู่เดี่ยวเหมือนเดิม
export const MERGE_MAX_IMAGES = 6
export function mergeImageGroups(files, on, kindOf, max = MERGE_MAX_IMAGES) {
  const list = [...(files || [])]
  if (!on) return list.map(f => ({ files: [f] }))
  const imgs = list.filter(f => kindOf(f) === 'image')
  if (imgs.length < 2) return list.map(f => ({ files: [f] }))
  const out = list.filter(f => kindOf(f) !== 'image').map(f => ({ files: [f] }))
  const n = Math.ceil(imgs.length / max), size = Math.ceil(imgs.length / n)
  for (let i = 0; i < imgs.length; i += size) out.push({ files: imgs.slice(i, i + size) })
  return out
}
export function mergedName(files) {
  const f = files || []
  if (f.length < 2) return f[0]?.name || 'ไฟล์'
  return `${f[0]?.name || 'รูป'} + อีก ${f.length - 1} รูป (รวม ${f.length} หน้า)`
}

// (v1.0.2631) 🧾 ใบเสร็จที่เซลส์จ่ายเอง (น้ำมัน ทางด่วน ป้ายบูธ ฯลฯ) → ใบเบิกค่าใช้จ่าย (expense_claims) รออนุมัติ
// ไม่บันทึกเอง — กดปุ่มเท่านั้น (ใบเสร็จบางใบเป็นของลูกค้า/ของบริษัท ไม่ใช่ของที่เซลส์จะเบิก)
export const RECEIPT_CATS = ['fuel', 'meals', 'transport', 'phone', 'accom', 'marketing', 'office', 'other']
export function receiptClaim(rc, { staff = '', today = '', title = '' } = {}) {
  if (!rc || !(rc.amount > 0)) return null
  const date = rc.date && rc.date <= today ? rc.date : today
  const desc = [rc.what || title, rc.vendor ? `(${rc.vendor})` : ''].filter(Boolean).join(' ').slice(0, 160) || 'ค่าใช้จ่ายตามใบเสร็จ'
  return { staffName: staff, dept: 'other', cat: RECEIPT_CATS.includes(rc.cat) ? rc.cat : 'other', desc, amount: rc.amount, date, status: 'pending', approvedBy: null, paidDate: null, receipt: true, source: 'ai-doc' }
}
// ใบเบิกซ้ำ: คนเดิม ยอดเดิม วันเดียวกัน (ยังไม่ถูกยกเลิก)
export function receiptClaimDup(claim, claims) {
  if (!claim) return null
  return (claims || []).find(c => c && !c.deleted && c.status !== 'cancelled' && c.status !== 'rejected' && String(c.staffName || '') === claim.staffName && Number(c.amount) === Number(claim.amount) && String(c.date || '') === claim.date) || null
}
export function receiptLine(rc) {
  if (!rc) return ''
  return `🧾 ${[rc.vendor, rc.what].filter(Boolean).join(' · ') || 'ใบเสร็จ'}${rc.amount ? ` · ${rc.amount.toLocaleString('en-US')} บาท` : ''}${rc.date ? ` · ${dmy(rc.date)}` : ''}${rc.vat ? ' · ใบกำกับภาษีเต็มรูป' : ''}`
}

// (v1.0.2984) รอย/ของขาดในใบส่งรถ — "ไม่มี" "ปกติ" "ครบ" ไม่ใช่รอย
export function cleanDamage(v) {
  const list = Array.isArray(v) ? v : String(v || '').split(/[,;\n]/)
  return [...new Set(list.map(x => String(typeof x === 'string' ? x : '').replace(/\s+/g, ' ').trim().slice(0, 100))
    .filter(x => x.length > 2 && !/^(?:ไม่มี(?:รอย|ตำหนิ|ความเสียหาย|ของขาด)?|ไม่พบ.*|ปกติ|สภาพ(?:ดี|ปกติ|สมบูรณ์).*|เรียบร้อย(?:ดี)?|ครบ(?:ถ้วน)?|none|ok|good|n\/?a|null)$/i.test(x)))].slice(0, 20)
}
// รถที่มีรอย → ใบตรวจ PDI (เลขถังเดิมที่มีใบอยู่แล้ว: เติมรอยที่ยังไม่มี · ผ่านไปแล้วไม่แตะ)
export function damagePlan(cars = [], pdis = [], { today = '' } = {}) {
  const add = [], upd = []
  for (const c of cars) {
    if (!c?.damage?.length || String(c.vin || '').length < 6) continue
    const o = (pdis || []).find(p => p && !p.deleted && p.status !== 'cancelled' && vinK(p.vin || '').slice(-8) === c.vin.slice(-8))
    if (!o) add.push({ vehicleId: '', brand: c.brand || '', model: c.model || '', color: c.color || '', vin: c.vin, techName: '', status: 'inprogress', checks: {}, defects: c.damage, startDate: today, notes: 'รอย/ของขาดจากใบส่งรถ (AI อ่าน) — ตรวจกับรถจริงแล้วแจ้งบริษัทขนส่ง' })
    else if (o.status !== 'passed') { const d = [...new Set([...(o.defects || []), ...c.damage])]; if (d.length > (o.defects || []).length) upd.push({ id: o.id, defects: d, before: o.defects || [] }) }
  }
  return { add, upd }
}
export function damageLines(cars = [], matches = []) {
  const bad = cars.filter(c => c.damage?.length)
  if (!bad.length) return []
  const who = c => { const m = matches.find(m => m.car === c || (c.vin && m.car.vin === c.vin)); return m ? ` — รถที่คุณ${String(m.booking.custName || 'ลูกค้า').trim().replace(/^คุณ\s*/, '')} รออยู่` : '' }
  return [`⚠️ มีรอย/ของขาด ${bad.length} คัน:`, ...bad.slice(0, 10).map(c => `• ${stockCarText(c)}: ${c.damage.join(', ')}${who(c)}`), ...(bad.length > 10 ? [`…อีก ${bad.length - 10} คัน`] : []), '📸 ถ่ายรูปรอย ให้คนขับเซ็นรับทราบในใบส่งรถ แล้วแจ้งบริษัทขนส่ง']
}

// (v1.0.2637) 🚚 ใบแจ้งรถเข้า → รถคันไหนตรงกับลูกค้าที่จองรอ (รุ่น+สี · จองก่อนได้ก่อน) + คันไหนยังไม่อยู่ในรายการรถเข้า/สต็อก
// ไม่ผูกเลขตัวถังกับใบจองเอง — แจ้งเซลส์ให้ใส่เอง (เหมือนหน้าตารางสีรถ)
export function stockListPlan(cars = [], { bookings = [], vehicles = [], receiving = [] } = {}) {
  const vn = vinK
  const known = new Set([...vehicles, ...receiving].filter(v => v && !v.deleted).map(v => vn(v.vin)).filter(x => x.length >= 6))
  const takenVin = new Set(bookings.filter(b => b && !b.deleted).map(b => vn(b.vin)).filter(Boolean))
  const waiting = bookings.filter(b => b && !b.deleted && needsBooking(b))
    .sort((a, b) => String(a.bookingDate || a.createdAt || '9').localeCompare(String(b.bookingDate || b.createdAt || '9')))
  const used = new Set()
  const matches = []
  for (const c of cars) {
    if (c.vin && takenVin.has(c.vin)) continue
    const mk = modelKey(c)
    if (!mk) continue
    const b = waiting.find(x => !used.has(x) && modelKey(x) === mk && (!(x.colorOut || x.color) || !c.color || colorMatch(c.color, x.colorOut || x.color)))
    if (b) { used.add(b); matches.push({ car: c, booking: b }) }
  }
  const fresh = cars.filter(c => !(c.vin && known.has(c.vin)))
  return { matches, fresh, known: cars.length - fresh.length, odd: fresh.filter(c => vinOdd(c.vin, [...known, ...takenVin])) }
}
export function stockCarText(c = {}) {
  return [[c.brand && !String(c.model).toLowerCase().includes(String(c.brand).toLowerCase()) ? c.brand : '', c.model, c.variant].filter(Boolean).join(' '), c.color ? `สี${String(c.color).replace(/^สี/, '')}` : '', c.vin ? `ตัวถัง …${c.vin.slice(-6)}` : ''].filter(Boolean).join(' · ')
}
export function stockListLines(plan, cars = []) {
  if (!plan) return []
  const when = c => c.arrived ? 'ถึงแล้ว' : c.eta ? `ถึง ${dmy(c.eta)}` : 'กำลังมา'
  const out = [`🚚 รถในเอกสาร ${cars.length} คัน${plan.known ? ` · อยู่ในรายการรถเข้า/สต็อกแล้ว ${plan.known} คัน` : ''}`]
  if (plan.matches.length) out.push(`🔑 ตรงกับลูกค้าที่จองรอรถ ${plan.matches.length} คน (จองก่อนได้ก่อน):`, ...plan.matches.slice(0, 15).map(m => `• ${String(m.booking.custName || 'ลูกค้า').trim()}${m.booking.salesName ? ` (เซลส์ ${m.booking.salesName})` : ''} ← ${stockCarText(m.car)} · ${when(m.car)}`), ...(plan.matches.length > 15 ? [`…อีก ${plan.matches.length - 15} คน`] : []))
  else out.push('ไม่มีคันที่ตรงกับลูกค้าที่จองรอรถ (รุ่น+สี)')
  if (plan.fresh.length) out.push(`➕ ยังไม่อยู่ในรายการรถเข้า ${plan.fresh.length} คัน`)
  if (plan.odd?.length) out.push(`🔎 เลขถังอาจอ่านเพี้ยน ${plan.odd.length} คัน เทียบกับเอกสารก่อนใช้: ${plan.odd.slice(0, 5).map(c => c.vin).join(', ')}`)
  out.push(...damageLines(cars, plan.matches))
  return out
}
// รถที่ยังไม่อยู่ในระบบ → รายการรถเข้า (vehicle_receiving) สถานะ กำลังขนส่ง/ถึงแล้ว รอตรวจ PDI
export function receivingRows(fresh = [], { today = '', supplier = '' } = {}) {
  return fresh.map(c => ({ orderId: '', brand: c.brand || '', model: c.model || '', variant: c.variant || '', color: c.color || '', year: Number(today.slice(0, 4)) || new Date().getFullYear(), vin: c.vin || '', cost: 0, supplier: String(supplier || '').slice(0, 60),
    status: c.arrived ? 'arrived' : 'transit', eta: c.eta || '', arrivedDate: c.arrived ? (c.eta && c.eta <= today ? c.eta : today) : null, stockedDate: null, pdiStatus: 'pending', branch: 'สาขาหลัก',
    checklist: { exterior: false, interior: false, mechanical: false, documents: false, keys: false }, ...(c.damage?.length ? { damage: c.damage } : {}), source: 'ai-doc' }))
}
// ข้อความแจ้งเซลส์ทีละคน
export function stockMatchNotice(m) {
  const b = m.booking, c = m.car
  return { title: `🚚 รถของ ${String(b.custName || 'ลูกค้า').trim()} ${c.arrived ? 'มาถึงแล้ว' : 'กำลังมา'}`, body: `${stockCarText(c)}${c.arrived ? '' : c.eta ? ` · คาดว่าถึง ${dmy(c.eta)}` : ''} — ตรงกับใบจอง ${b.bookingNo || ''} (จองก่อนได้ก่อน) ${c.damage?.length ? `⚠️ ใบส่งรถมีรอย/ของขาด: ${c.damage.join(', ')} — แก้ให้เสร็จก่อนนัดลูกค้ามารับ` : 'ใส่เลขตัวถังในใบจอง/Sheet แล้วแจ้งลูกค้าได้เลย'}`.trim() }
}

// (v1.0.2638) คนอื่นบันทึกเอกสารลงแฟ้มลูกค้าของเรา (เช่น แอดมินรับสลิป/ผลไฟแนนซ์) → แจ้งเซลส์ผู้ดูแล
export function docOwnerNotice(r = {}, c = {}, me = '', { lines = [] } = {}) {
  const owner = String(c?.assignedTo || '').trim()
  const nm = s => String(s || '').replace(/^คุณ\s*/, '').replace(/\s+/g, '').toLowerCase()
  if (!owner || nm(owner) === nm(me)) return null
  const cat = DOC_CATEGORIES[r.category] || DOC_CATEGORIES.other
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.name || 'ลูกค้า'
  const extra = lines.map(l => String(l).replace(/<[^>]+>/g, '').trim()).filter(l => l && !/^🪪 บันทึกในแฟ้ม/.test(l)).slice(0, 3)
  return { names: [owner], title: `📥 ${me || 'ทีม'} บันทึก${cat.label}ของ ${name}`, body: [r.title, String(r.summary || '').slice(0, 160), ...extra].filter(Boolean).join('\n'), link: `/crm/customers?id=${encodeURIComponent(c.id || '')}` }
}

// (v1.0.2639) แคปแชตที่ลูกค้ายังมีคำถามค้าง / มีขั้นต่อไป → นัดติดตามวันนี้ (ขึ้นในงานวันนี้ + 09:00) · มีนัดค้างของลูกค้าคนนี้อยู่แล้ว (ถึงพรุ่งนี้) = ไม่สร้างซ้ำ
export function chatFollowup(v, c = {}, { today = '', followups = [], voice = false } = {}) {
  if (!v || !today || !c?.id) return null
  const ask = (v.questions || []).filter(Boolean)
  if (!ask.length && !v.nextStep) return null
  const tmr = new Date(Date.parse(today) + 864e5).toISOString().slice(0, 10)
  if ((followups || []).some(f => f && !f.deleted && f.customerId === c.id && f.status !== 'done' && String(f.dueDate || '') <= tmr)) return null
  // (v1.0.2665) มาจากเสียงคุย/โทร → โทรตามหลังคุย (ไม่ใช่ตอบแชต)
  const ic = voice ? '🎙' : '💬'
  const note = ask.length ? `${ic} ตอบคำถามลูกค้า: ${ask.join(' / ')}${v.nextStep ? ` · ${v.nextStep}` : ''}` : `${ic} ${v.nextStep}`
  return { customerId: c.id, customerName: customerFullName(c) || 'ลูกค้า', phone: c.phone || '', vehicleModel: v.model || c.interestedModel || '',
    salesperson: c.assignedTo || '', type: voice ? 'call' : 'line', purpose: voice ? 'ติดตามหลังคุย' : 'ตอบแชต', note: note.slice(0, 300), dueDate: today, status: 'pending', result: '', via: 'ai-doc',
    ...(v.reply ? { draft: String(v.reply).slice(0, 1000) } : {}) } // (v1.0.2672) ข้อความที่ AI ร่าง → คัดลอกจากหน้านัดติดตาม
}

// ── (v1.0.2643) เป้าขายจากแบรนด์/บริษัท → หน้าเป้าทั้งปี (sales_budgets { year, units[12], targets[12] }) ──
// AI ให้รายเดือน (หรือยอดรวมทั้งปี → แบ่งเท่าๆ กัน เศษไปเดือนท้ายๆ) · ไม่บันทึกเอง ผู้จัดการกดยืนยัน
export function parseTarget(v, dateHint = '') {
  if (!v || typeof v !== 'object') return null
  let year = Math.round(num(v.year))
  if (year >= 50 && year < 100) year += 2500 // "69"
  if (year > 2400) year -= 543
  if (!(year >= 2000 && year <= 2100)) year = Number(String(dateHint || '').slice(0, 4)) || 0
  if (!year) return null
  const units = Array(12).fill(0), amounts = Array(12).fill(0)
  ;(Array.isArray(v.months) ? v.months : []).forEach(m => {
    const i = looseMonth(m?.month) - 1
    if (i < 0 || i > 11) return
    const u = Math.round(num(m.units)), a = Math.round(num(m.amount))
    if (u > 0 && u < 100000) units[i] = u
    if (a > 0 && a < 1e11) amounts[i] = a
  })
  const total = Math.round(num(v.total))
  if (!units.some(Boolean) && total > 0 && total < 1e6) {
    const base = Math.floor(total / 12), extra = total - base * 12
    for (let i = 0; i < 12; i++) units[i] = base + (i >= 12 - extra ? 1 : 0)
  }
  if (!units.some(Boolean)) return null
  const byModel = (Array.isArray(v.byModel) ? v.byModel : []).map(x => ({ model: str(x?.model).slice(0, 60), units: Math.round(num(x?.units)) })).filter(x => x.model && x.units > 0).slice(0, 20)
  const kind = ['retail', 'booking', 'wholesale'].includes(str(v.kind)) ? str(v.kind) : ''
  return { year, units, amounts: amounts.some(Boolean) ? amounts : null, byModel, kind }
}

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const TARGET_KIND = { retail: 'ส่งมอบ', booking: 'ยอดจอง', wholesale: 'สั่งรถจากแบรนด์' }

// เทียบกับเป้าที่ตั้งไว้ในแอป (budget = { units:[12]|null, targets:[12]|null }) → ค่าใหม่ที่จะเขียน + เดือนที่เปลี่ยน
// เดือนที่เอกสารไม่ได้ให้ตัวเลข = คงค่าเดิม
export function targetPlan(t, budget = {}) {
  if (!t) return null
  const oldU = Array.isArray(budget?.units) && budget.units.length === 12 ? budget.units.map(x => Number(x) || 0) : Array(12).fill(0)
  const oldA = Array.isArray(budget?.targets) && budget.targets.length === 12 ? budget.targets.map(x => Number(x) || 0) : Array(12).fill(0)
  const units = oldU.map((o, i) => t.units[i] || o)
  const targets = oldA.map((o, i) => (t.amounts && t.amounts[i]) || o)
  const changed = units.map((u, i) => ({ m: i + 1, old: oldU[i], now: u })).filter(x => x.old !== x.now)
  const money = targets.some((a, i) => a !== oldA[i])
  return { year: t.year, units, targets, changed, money, had: oldU.some(Boolean) }
}

export function targetLines(t, plan = null) {
  if (!t) return []
  const sum = t.units.reduce((a, v) => a + v, 0)
  const out = [`🎯 เป้า${TARGET_KIND[t.kind] ? TARGET_KIND[t.kind] : ''}ปี ${t.year + 543}: รวม ${sum.toLocaleString('en-US')} คัน${t.amounts ? ` · ยอดเงิน ${(t.amounts.reduce((a, v) => a + v, 0) / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 })} ล้านบาท` : ''}`]
  const ms = t.units.map((u, i) => (u ? `${TH_MONTHS[i]} ${u}` : '')).filter(Boolean)
  if (ms.length) out.push(ms.join(' · '))
  if (t.byModel.length) out.push('ตามรุ่น: ' + t.byModel.slice(0, 8).map(x => `${x.model} ${x.units}`).join(' · '))
  if (plan) {
    if (!plan.changed.length && !plan.money) out.push('✅ ตรงกับเป้าที่ตั้งไว้ในแอปแล้ว')
    else if (plan.had) out.push(`✏️ ต่างจากเป้าในแอป ${plan.changed.length} เดือน: ` + plan.changed.slice(0, 6).map(x => `${TH_MONTHS[x.m - 1]} ${x.old}→${x.now}`).join(' · ') + (plan.changed.length > 6 ? ' …' : ''))
    else out.push('🆕 ปีนี้ยังไม่ได้ตั้งเป้าในแอป — ใส่ให้ได้แตะเดียว')
  }
  return out
}

// ── (v1.0.2645) 📄 ใบเสนอราคาของร้านเราที่ทำนอกแอป (ระบบดีลเลอร์/เขียนมือ) → quotations ให้ตามต่อได้ ──
const SHOP_GENERIC = /บริษัท|จำกัด|\(?มหาชน\)?|ห้างหุ้นส่วน|หจก\.?|บจก\.?|co\.?,?|ltd\.?|limited|company|สาขา|showroom|โชว์รูม|[\s.,()\-_/&]+/gi
// ชื่อยี่ห้อรถไม่นับ (ร้าน "DEEPAL บางบัวทอง" กับ "DEEPAL รามอินทรา" เป็นคนละร้าน)
let BRAND_WORDS = null
const stripBrands = x => { BRAND_WORDS ||= [...new Set(VEHICLES.map(v => String(v.brand || '').toLowerCase().replace(/[\s.-]+/g, '')).filter(w => w.length >= 2))].sort((p, q) => q.length - p.length); return BRAND_WORDS.reduce((t, w) => t.split(w).join(''), x) }
function shopKey(x) { return stripBrands(String(x || '').toLowerCase().replace(SHOP_GENERIC, '')) }
export function isOurShop(dealer = '', shop = '') {
  const a = shopKey(dealer), b = shopKey(shop)
  if (a.length < 4 || b.length < 4) return false
  return a.includes(b) || b.includes(a)
}
// คืน { record } ไว้ createDoc('quotations') · { dup } ถ้ามีใบรุ่นเดียวกันของลูกค้าคนนี้ใน 7 วัน · null ถ้าข้อมูลไม่พอ
export function ownQuoteRecord(v = {}, c = {}, { today = '', sales = '', quotes = [], fileName = '' } = {}) {
  if (!v || !(v.model || v.brand) || !(v.price > 0) || !c?.id) return null
  const nm = x => String(x || '').toLowerCase().replace(/[\s-]/g, '')
  const since = today ? new Date(Date.parse(today + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10) : ''
  const ph = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
  const same = q => q && !q.deleted && (q.customerId ? q.customerId === c.id : (ph(q.phone) && ph(q.phone) === ph(c.phone)))
    && String(q.createdDate || '') >= since && (nm(q.model) && nm(v.model) ? (nm(q.model).includes(nm(v.model)) || nm(v.model).includes(nm(q.model))) : true)
    && Math.abs((Number(q.basePrice) || 0) - v.price) <= Math.max(1000, v.price * 0.02)
  const dup = (quotes || []).find(same)
  // (v1.0.2674) ลูกค้าเซ็นยอมรับในใบ → ใบเดิมในแอปเปลี่ยนเป็น "ตกลงแล้ว" (รอทำใบจอง)
  if (dup) return { dup, ...(v.signed && !['accepted', 'rejected'].includes(dup.status) && !dup.bookingId ? { accept: { status: 'accepted', acceptedAt: today ? `${today}T12:00:00.000Z` : new Date().toISOString(), acceptedVia: 'ai-doc' } } : {}) }
  const brand = v.brand || modelMatches(`${v.brand} ${v.model}`, VEHICLES, 1)[0]?.brand || ''
  const discount = v.discount > 0 && v.discount < v.price ? Math.round(v.discount) : 0
  const finalPrice = Math.round(v.price - discount)
  const downPayment = v.down > 0 && v.down < finalPrice ? Math.round(v.down) : v.downPct > 0 && v.downPct < 100 ? Math.round(finalPrice * v.downPct / 100) : 0
  const term = v.months > 0 && v.months <= 96 ? Math.round(v.months) : 0
  // ใบไม่ได้เขียนดอกเบี้ย → คิดย้อนจากค่างวด · คิดไม่ได้ = ไม่ระบุ (เดิมลงเป็น 0% แล้วค่างวดต่ำเกินจริง)
  const rate = v.rate > 0 && v.rate < 30 ? v.rate : knownRate({ loan: finalPrice - downPayment, months: term, monthly: v.monthly })
  const monthlyPayment = v.monthly > 0 ? Math.round(v.monthly) : (term && downPayment && rate != null ? Math.round((finalPrice - downPayment) * (1 + rate / 100 * term / 12) / term) : 0)
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
  const validUntil = v.validTo && v.validTo >= today ? v.validTo : (today ? addDays(today, 30) : '')
  const name = [c.firstName, c.lastName].filter(Boolean).join(' ').trim()
  return { record: {
    customerId: c.id, customerName: name, phone: c.phone || '',
    vehicleLabel: [brand, v.model].filter(Boolean).join(' ').trim(), brand, model: (brand && String(v.model || '').toLowerCase().startsWith(brand.toLowerCase()) ? String(v.model).slice(brand.length) : String(v.model || '')).trim(), variant: '',
    basePrice: Math.round(v.price), regFee: 0, downPayment, term, rate, accessories: [], discount, tradeIn: 0, finalPrice, monthlyPayment,
    gifts: (v.gifts || []).slice(0, 8), programIds: [], financeCo: '', status: v.signed ? 'accepted' : 'sent', ...(v.signed ? { acceptedAt: new Date().toISOString(), acceptedVia: 'ai-doc' } : {}), createdDate: today, sentDate: today, validUntil,
    salesperson: c.assignedTo || sales || v.sales || '', notes: `จากใบเสนอที่โยนให้ AI อ่าน${fileName ? ` (${fileName})` : ''}${v.gifts?.length ? ` · แถม ${v.gifts.join(', ')}` : ''}`.slice(0, 200), via: 'ai-doc',
  } }
}
export function ownQuoteLine(v = {}) {
  return rivalLine(v).replace(/^🥊 [^·]*·?\s*/, '📄 ใบเสนอของเรา · ') + (v.signed ? ' · ✍️ ลูกค้าเซ็นยอมรับแล้ว' : '')
}

// ── (v1.0.2648) เอกสารรายได้ (สลิปเงินเดือน/Statement) → ผ่อนไหวไหม เทียบใบเสนอล่าสุด (หรือรุ่นที่สนใจ) ──
// ใบเสนอล่าสุดของลูกค้า (90 วัน) ใช้ราคาสุทธิ/ดาวน์/งวด/ดอกเบี้ยตามใบ · ไม่มี = ราคารุ่นที่สนใจ ดาวน์ 20% 84 งวด
export function affordForDoc(r = {}, c = {}, quotes = [], { today = '' } = {}) {
  const inc = Number(r.customer?.income) || Number(c?.monthlyIncome) || 0
  const debt = Number(r.customer?.debt) || Number(c?.monthlyDebt) || 0
  if (r.category !== 'customer_doc' || !(Number(r.customer?.income) > 0 || Number(r.customer?.debt) > 0) || inc <= 0) return ''
  const ph = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
  const since = today ? new Date(Date.parse(today + 'T00:00:00Z') - 90 * 864e5).toISOString().slice(0, 10) : ''
  const q = (quotes || []).filter(x => x && !x.deleted && !['cancelled', 'rejected', 'lost'].includes(x.status) && Number(x.finalPrice) > 0
    && ((c.id && x.customerId === c.id) || (ph(c.phone) && ph(x.phone) === ph(c.phone))) && (!since || String(x.createdDate || '') >= since))
    .sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))[0]
  let spec = null, label = ''
  if (q) {
    const fp = Number(q.finalPrice)
    const dp = Number(q.downPayment) > 0 ? Math.round(Number(q.downPayment) / fp * 100) : 20
    spec = { price: fp, downPct: dp, months: Number(q.term) || 84, ...(quoteRate(q) != null ? { rate: quoteRate(q) } : {}) }
    label = `ตามใบเสนอ ${q.vehicleLabel || [q.brand, q.model].filter(Boolean).join(' ')}`.trim()
  } else if (c.interestedModel) {
    const v = modelMatches(carWanted(c), VEHICLES, 1)[0]
    if (v?.price > 0) { spec = { price: Number(v.price) }; label = c.interestedVariant && carWanted(c) !== c.interestedModel ? `รุ่นที่สนใจ ${carWanted(c)}` : `รุ่นที่สนใจ ${c.interestedModel} (ราคาเริ่มต้น)` }
  }
  if (!spec) return `💵 รายได้ ${Math.round(inc).toLocaleString('en-US')} บาท/เดือน · ผ่อนไหวราว ${Math.max(0, Math.round(inc * AFFORD_PCT / 100) - debt).toLocaleString('en-US')} บาท (${AFFORD_PCT}%${debt ? ` หักที่ผ่อนอยู่เดิม ${debt.toLocaleString('en-US')}` : ''})`
  return `🧮 ${label}\n${affordLine(spec, inc, debt)}`
}

// ── (v1.0.2650) แคมเปญใหม่ → ข้อความสั้นส่งลูกค้า (กดคัดลอกส่ง LINE ลูกค้าที่โปรนี้ช่วยได้) ──
// เฉพาะสิ่งที่ลูกค้าได้จากแบรนด์/โชว์รูม/ไฟแนนซ์ — ไม่มีมาร์จิ้น ค่าคอม รางวัล หรือส่วนลดงบเซลส์/ทีม (ต่อรองเป็นรายคน)
export function customerPromoText(programs = [], { today = '' } = {}) {
  const live = (programs || []).filter(p => p && ['brand', 'showroom', 'finance'].includes(p.type) && p.status !== 'draft' && (!p.dateTo || !today || p.dateTo >= today))
  if (!live.length) return ''
  const n = v => Math.round(Number(v) || 0).toLocaleString('en-US')
  const items = live.slice(0, 4).map(p => {
    const bits = []
    if (p.type === 'finance') {
      const best = (Array.isArray(p.rates) ? p.rates : []).filter(r => Number(r?.rate) >= 0 && Number(r?.months) > 0).sort((a, b) => Number(a.rate) - Number(b.rate))[0]
      if (best) bits.push(`ดอกเบี้ย${Number(best.rate) === 0 ? ' 0%' : `เริ่ม ${best.rate}%`}${best.months ? ` ${best.months} งวด` : ''}${best.down ? ` (ดาวน์ ${best.down}%)` : ''}${p.financeCo ? ` กับ ${p.financeCo}` : ''}`)
    } else if (Number(p.amount) > 0) bits.push(`ส่วนลด ${n(p.amount)} บาท`)
    if (p.gift) bits.push(`แถม ${String(p.gift).slice(0, 80)}`)
    const car = [p.brand, p.models].filter(Boolean).join(' ')
    return bits.length ? `• ${car ? `${car}: ` : ''}${bits.join(' · ')}` : ''
  }).filter(Boolean)
  if (!items.length) return ''
  const ends = live.map(p => p.dateTo).filter(Boolean).sort()[0]
  return ['สวัสดีครับ 🙏 มีโปรใหม่มาแจ้งครับ', ...items, ends ? `⏰ ถึง ${dmy(ends)} เท่านั้น` : '', 'สนใจดูรถ ทดลองขับ หรือให้คำนวณค่างวด ทักกลับได้เลยครับ'].filter(Boolean).join('\n')
}

// ── (v1.0.2654) โยนไฟล์ .zip (ทั้งโฟลเดอร์) → แตกเป็นไฟล์ที่อ่านได้ ทีละไฟล์ ──
export const isZipFile = (f = {}) => EXT(f.name) === 'zip' || /zip/i.test(String(f.type || ''))
export async function zipDocFiles(buf, { max = 20, maxBytes = 40 * 1024 * 1024 } = {}) {
  const z = zipEntries(buf)
  const ok = z.names.filter(n => !n.endsWith('/') && !/(^|\/)(__MACOSX|\.)/.test(n) && !/thumbs\.db$/i.test(n) && fileKind({ name: n }) !== 'unknown' && z.size(n) > 0 && z.size(n) <= maxBytes)
  const out = []
  for (const n of ok.slice(0, max)) {
    const bytes = await z.readBytes(n)
    if (bytes?.length) out.push({ name: n.split('/').pop(), path: n, bytes })
  }
  return { files: out, skipped: z.names.filter(n => !n.endsWith('/')).length - out.length }
}

// ── (v1.0.2656) ตาราง/ข้อความยาวเกินที่ AI อ่านได้ครั้งเดียว → แบ่งเป็นส่วนๆ (ทุกส่วนมีชื่อชีต + แถวหัวตาราง) ──
export function chunkText(text = '', max = MAX_TEXT_CHARS, maxParts = 8) {
  const t = String(text || '')
  if (t.length <= max) return [t]
  const lines = t.split('\n')
  const parts = []
  let cur = [], len = 0, sheet = '', head = ''
  const ctx = () => [sheet, head].filter(Boolean)
  for (const l of lines) {
    if (/^=== ชีต: /.test(l)) { sheet = l; head = ''; if (len) { parts.push(cur.join('\n')); cur = []; len = 0 } cur.push(l); len += l.length + 1; continue }
    if (sheet && !head && l.trim()) head = l
    if (len + l.length + 1 > max && cur.length) {
      parts.push(cur.join('\n'))
      if (parts.length >= maxParts) break
      cur = [...ctx().filter(x => x !== l), '(ต่อ)']; len = cur.join('\n').length + 1
    }
    cur.push(l.slice(0, max)); len += Math.min(l.length, max) + 1
  }
  if (cur.length && parts.length < maxParts) parts.push(cur.join('\n'))
  return parts.filter(x => x.replace(/^=== ชีต: .*$|^\(ต่อ\)$/gm, '').trim())
}

// ── (v1.0.2658) อ่านแล้วยังไม่บันทึก → เก็บผลอ่านไว้ 3 วัน กลับมาเปิดบันทึกจากประวัติได้ (เว็บ + LINE ใช้รูปแบบเดียวกัน)
export const DOC_PENDING_DAYS = 3
const PENDING_KEYS = ['programs', 'customer', 'rival', 'quote', 'car', 'leads', 'prices', 'accs', 'finance', 'slip', 'insurance', 'chat', 'receipt', 'cars', 'target', 'booking', 'td', 'survey', 'dates', 'links', 'byPhone']
export function docPending(r = {}) {
  const p = {}
  for (const k of PENDING_KEYS) {
    const v = r[k]
    if (v == null || (Array.isArray(v) && !v.length)) continue
    p[k] = v
  }
  if (r.memory && !PERSON_CATEGORIES.includes(r.category)) p.memory = r.memory
  return p
}
const msOf = t => {
  if (!t) return 0
  if (typeof t.toDate === 'function') return t.toDate().getTime()
  if (typeof t.seconds === 'number') return t.seconds * 1000
  const n = Date.parse(t)
  return Number.isFinite(n) ? n : 0
}
// (v1.0.2823) ประวัติเอกสาร: เซลส์เห็นเอกสารส่วนตัวลูกค้าเฉพาะที่ตัวเอง/ลูกทีมโยน หรือเป็นของลูกค้าตัวเอง
// โปร/ราคา/สต็อก/ความรู้ (ไม่มีชื่อลูกค้า) เห็นทั้งทีม · see(ชื่อ, รายการ) มาจาก sellerView() (ตำแหน่งอื่น = เห็นหมด)
export function docSeen(h, see, customerOf = () => null) {
  if (!h) return false
  if (!PERSON_CATEGORIES.includes(h.category) && !h.customerName && !h.savedTo?.customerId) return true
  if (h.byName && see(h.byName, h)) return true
  const c = h.savedTo?.customerId ? customerOf(h.savedTo.customerId) : null
  return c ? !!see(c.assignedTo, c) : !h.byName
}
export function canReopenDoc(h, now = Date.now(), days = DOC_PENDING_DAYS) {
  if (!h || h.deleted || !h.pending || typeof h.pending !== 'object' || h.status === 'saved' || h.status === 'expired') return false
  const at = msOf(h.createdAt)
  return !!at && now - at < days * 86400000
}
// ผลอ่านที่ค้างเกิน 3 วัน → ลบข้อมูลลูกค้าออก (ความเป็นส่วนตัว)
export function stalePendingIds(docs = [], now = Date.now(), days = DOC_PENDING_DAYS) {
  return (docs || []).filter(h => h && h.id && h.pending && msOf(h.createdAt) && now - msOf(h.createdAt) >= days * 86400000).map(h => h.id)
}
/** ช่องที่ล้างเมื่อผลอ่านค้างเกินกำหนด: บันทึกแล้ว = ล้างแค่ผลอ่าน · ยังไม่บันทึก = หมดอายุ */
export const stalePatch = h => h?.status === 'saved' ? { pending: null } : { pending: null, customerName: '', status: 'expired', lineMsgIds: null }
export function resultFromHistory(h = {}) {
  const p = h.pending || {}
  const arr = v => Array.isArray(v) ? v : []
  return {
    category: DOC_CATEGORIES[h.category] ? h.category : 'other',
    title: str(h.title) || DOC_CATEGORIES[DOC_CATEGORIES[h.category] ? h.category : 'other'].label,
    summary: str(h.summary), keyPoints: arr(h.keyPoints).map(str).filter(Boolean),
    brand: str(h.brand), models: str(h.models), validFrom: str(h.validFrom), validTo: str(h.validTo),
    programs: arr(p.programs), customer: p.customer || null, ...(p.byPhone ? { byPhone: p.byPhone } : {}), rival: p.rival || null, quote: p.quote || h.quote || null,
    car: p.car || null, leads: arr(p.leads), prices: arr(p.prices), ...(arr(p.accs).length ? { accs: arr(p.accs) } : {}), finance: p.finance || null, slip: p.slip || null,
    insurance: p.insurance || null, chat: p.chat || null, receipt: p.receipt || null, cars: arr(p.cars), target: p.target || null, ...(p.booking ? { booking: p.booking } : {}), ...(p.td ? { td: p.td } : {}), ...(p.survey ? { survey: p.survey } : {}), ...(arr(p.dates).length ? { dates: arr(p.dates) } : {}), ...(DOC_LINKS[h.category] ? { links: arr(p.links) } : {}),
    memory: str(h.memory || p.memory),
  }
}

// ── (v1.0.2660) ไฟล์เสียง: เซลส์อัดเสียงคุยกับลูกค้า/โทร/ประชุมทีม → AI ฟังแล้วสรุปเข้าแฟ้มลูกค้า
export const AUDIO_HINT = 'ไฟล์นี้เป็นเสียง — ฟังให้จบ ถ้าเป็นการคุย/โทรกับลูกค้าเรื่องซื้อรถ ให้เป็น chat_capture (summary = ใจความที่คุย ลูกค้าต้องการอะไร ตกลงอะไรไว้ · reply = ข้อความส่งลูกค้าหลังคุย) ถ้าเป็นประชุม/อบรม/ประกาศโปร ให้เลือกหมวดตามเนื้อหา (campaign / finance_rate / knowledge) และใส่ keyPoints ให้ครบ'
// Gemini รับตรง: mp3 wav aiff aac ogg flac · ที่เหลือ (m4a ไลน์/iPhone, webm, amr) แปลงเป็น WAV ในเครื่องก่อน
export function audioDirectMime(file = {}) {
  const e = EXT(file.name), t = String(file.type || '').toLowerCase()
  if (e === 'mp3' || t === 'audio/mpeg' || t === 'audio/mp3') return 'audio/mp3'
  if (e === 'wav' || t === 'audio/wav' || t === 'audio/x-wav') return 'audio/wav'
  if (e === 'aiff' || e === 'aif') return 'audio/aiff'
  if (e === 'aac' || t === 'audio/aac') return 'audio/aac'
  if (e === 'ogg' || e === 'oga' || t === 'audio/ogg') return 'audio/ogg'
  if (e === 'flac' || t === 'audio/flac') return 'audio/flac'
  return ''
}
// อัตราสุ่ม (Hz) ที่ทำให้ WAV mono 16-bit ยาว sec วินาที ไม่เกิน maxBytes · คำพูดชัดพอที่ 8–16 kHz · ยาวเกิน = ตัด (cut)
export function wavPlan(sec, maxBytes = MAX_INLINE_BYTES) {
  const s = Math.max(1, Number(sec) || 1)
  const fit = Math.floor((maxBytes - 64) / (2 * s))
  const rate = Math.max(8000, Math.min(16000, fit))
  const keep = Math.min(s, Math.floor((maxBytes - 64) / (2 * rate)))
  return { rate, sec: keep, cut: keep < s - 0.5 }
}
// Float32 mono → ไฟล์ WAV (PCM 16-bit)
export function wavBytes(samples, rate) {
  const n = samples.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf)
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true)
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, samples[i] || 0)); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true) }
  return new Uint8Array(buf)
}

// ── (v1.0.2667) 🪪 ใบขับขี่ลูกค้า → นัดทดลองขับที่จะถึง (14 วัน) ติ๊ก "เช็คใบขับขี่แล้ว" · หมดอายุก่อนวันขับ = เตือน
const TD_CLOSED = ['done', 'completed', 'cancelled', 'no_show']
export function licensePlan(cust = {}, c = {}, testDrives = [], today = '') {
  const exp = cust?.licenseExpiry
  if (!exp || !today || !c?.id) return null
  const p9 = String(c.phone || '').replace(/\D/g, '').slice(-9)
  const end = new Date(Date.parse(today) + 14 * 864e5).toISOString().slice(0, 10)
  const tds = (testDrives || []).filter(t => t && !t.deleted && !TD_CLOSED.includes(t.status) && String(t.date || '') >= today && String(t.date || '') <= end
    && (t.customerId === c.id || (p9.length === 9 && String(t.phone || '').replace(/\D/g, '').slice(-9) === p9)))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const first = tds[0]?.date || today
  return { expiry: exp, ok: exp >= first, tdIds: tds.map(t => t.id), first: tds[0] || null }
}
export function licenseLine(lp) {
  if (!lp) return ''
  if (!lp.ok) return `⚠️ ใบขับขี่หมดอายุ ${dmy(lp.expiry)}${lp.first ? ` — ก่อนวันนัดทดลองขับ ${dmy(lp.first.date)}` : ''} ให้ลูกค้าต่ออายุ หรือให้คนที่มีใบขับขี่ขับแทน`
  return `🪪 ใบขับขี่ใช้ได้ถึง ${dmy(lp.expiry)}${lp.tdIds.length ? ` — ติ๊ก "เช็คใบขับขี่แล้ว" ในนัดทดลองขับ ${dmy(lp.first.date)} ให้แล้ว` : ''}`
}

// ── (v1.0.2680) 🚗 ลูกค้าบอกในแชต/เสียงคุยว่าจะมาทดลองขับวันไหน → ฟอร์มนัดทดลองขับพร้อมวัน/เวลา/รุ่น
export function chatTdPrefill(res = {}, c = null, today = '') {
  // (v1.0.2696) ใบขอทดลองขับกระดาษ → ใช้วัน/เวลา/รุ่นจากใบ (ไม่มีวัน = วันนี้)
  const ch = res.chat || (res.td ? { tdDate: res.td.date || today, tdTime: res.td.time, model: res.td.model } : {})
  if (!ch.tdDate || (today && ch.tdDate < today)) return null
  return {
    ...(c?.id ? { customerId: c.id } : {}),
    name: c ? customerFullName(c) : (res.customer?.name || ''),
    phone: c?.phone || res.customer?.phone || '',
    model: ch.model || c?.interestedModel || '',
    staff: c?.assignedTo || '',
    date: ch.tdDate, ...(ch.tdTime ? { time: ch.tdTime } : {}),
  }
}

// (v1.0.2681) 💬 ถามต่อเกี่ยวกับเอกสารที่ AI เพิ่งอ่าน — ส่งไฟล์เดิม (ยังอยู่ในเครื่อง) + คำถาม
// เปิดจากประวัติ (ไม่มีไฟล์แล้ว) → ใช้สรุป/ประเด็นสำคัญที่อ่านไว้แทน
export const DOC_ASK_MAX = 8
export function docAskContext(res = {}) {
  const lines = [res.title, res.summary, ...(res.keyPoints || []).map(k => `- ${k}`)]
  for (const p of res.programs || []) lines.push(`- โปร: ${[p.name, p.brand, p.models, p.detail].filter(Boolean).join(' · ')}`)
  for (const p of res.prices || []) lines.push(`- ราคา: ${[p.model, p.variant, p.price].filter(v => v !== undefined && v !== '').join(' ')}`)
  return lines.filter(Boolean).join('\n').slice(0, 12000)
}
export function docAskPrompt({ question = '', today = '', history = [], fromSummary = false } = {}) {
  const prev = (history || []).filter(h => h?.q && h?.a).slice(-3).map(h => `ถาม: ${h.q}\nตอบ: ${h.a}`).join('\n')
  return [
    `วันนี้ ${today}. คุณคือผู้ช่วยฝ่ายขายรถในโชว์รูม ตอบคำถามของพนักงานเกี่ยวกับเอกสารข้างบน`,
    fromSummary ? 'ตอนนี้มีแค่สรุปของเอกสาร (ไม่มีไฟล์ต้นฉบับ) — ถ้าข้อมูลในสรุปไม่พอ ให้บอกตรงๆ ว่าในสรุปไม่มี และแนะนำให้โยนไฟล์ใหม่' : 'ตอบจากเนื้อหาเอกสารเท่านั้น ถ้าเอกสารไม่มีข้อมูลนั้น ให้บอกตรงๆ ว่าไม่มีในเอกสาร ห้ามเดา',
    'ตอบภาษาไทย สั้น ชัด ใช้ตัวเลขจริงจากเอกสาร วันที่เป็น DD/MM/YYYY เวลา 24 ชั่วโมง ไม่เกิน 6 บรรทัด',
    'ห้ามใส่เลขบัตรประชาชนหรือเลขบัญชีเต็ม (ปิดให้เหลือ 4 ตัวท้าย)',
    prev ? `คำถามก่อนหน้า:\n${prev}` : '',
    `คำถาม: ${String(question).trim().slice(0, 500)}`,
    'ตอบเป็น JSON เท่านั้น: {"answer": "..."}',
  ].filter(Boolean).join('\n')
}
export function parseAskReply(raw = '') {
  const t = String(raw || '').trim()
  let a = ''
  try { a = JSON.parse(t)?.answer } catch {
    const m = t.match(/"answer"\s*:\s*"((?:[^"\\]|\\.)*)/)
    if (m) { try { a = JSON.parse(`"${m[1]}"`) } catch { a = m[1] } } else if (!t.startsWith('{')) a = t
  }
  a = maskSensitive(String(a || '').trim())
  return a || 'AI ตอบไม่ได้ ลองถามใหม่อีกครั้ง'
}

// (v1.0.2687) 📢 โปรของคู่แข่ง — กันโปสเตอร์ยี่ห้ออื่นหลุดเข้าศูนย์แคมเปญของเรา
// ยี่ห้อที่เรามีแคมเปญอยู่ (จาก sales_programs) = ยี่ห้อที่เราขาย
const brandKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
export function ourBrandsFrom(programs = []) {
  const out = new Map()
  for (const p of programs || []) {
    if (!p || p.deleted) continue
    for (const b of String(p.brand || '').split(/[,/]/)) { const k = brandKey(b); if (k.length >= 2 && !out.has(k)) out.set(k, b.trim()) }
  }
  return [...out.values()].slice(0, 12)
}
const sameBrand = (a, b) => { const x = brandKey(a), y = brandKey(b); return !!x && !!y && (x === y || (x.length >= 3 && y.includes(x)) || (y.length >= 3 && x.includes(y))) }
export function rivalPromoFix(res = {}, ourBrands = []) {
  if (!res) return res
  const tag = r => {
    const b = r.brand || ''
    const mem = String(r.memory || r.summary || '')
    return { ...r, programs: [], title: /คู่แข่ง/.test(r.title || '') ? r.title : `โปรคู่แข่ง${b ? ` ${b}` : ''}: ${r.title || ''}`.trim(), memory: /คู่แข่ง/.test(mem) ? mem : `[โปรโมชั่นของคู่แข่ง${b ? ` ยี่ห้อ ${b}` : ''} — ไม่ใช่โปรของร้านเรา] ${mem}`.trim() }
  }
  if (res.category === 'rival_promo') return tag(res)
  if (res.category !== 'campaign' || !(ourBrands || []).length) return res
  const brands = [res.brand, ...(res.programs || []).map(p => p.brand)].flatMap(b => String(b || '').split(/[,/]/)).map(b => b.trim()).filter(Boolean)
  if (!brands.length || brands.some(b => ourBrands.some(o => sameBrand(o, b)))) return res
  if ((res.programs || []).length && res.programs.every(p => p.type === 'finance')) return res // โปรไฟแนนซ์/ธนาคาร ไม่ใช่ยี่ห้อรถ
  return { ...tag({ ...res, category: 'rival_promo' }), rivalAuto: { title: res.title || '', memory: res.memory || '', programs: res.programs || [] } }
}
// กด "🎁 เป็นโปรของเรา" → คืนเป็นแคมเปญเดิม
export function undoRivalPromo(res = {}) {
  if (!res?.rivalAuto) return res
  const { rivalAuto, ...rest } = res
  return { ...rest, category: 'campaign', title: rivalAuto.title, memory: rivalAuto.memory, programs: rivalAuto.programs }
}

// (v1.0.2688) 📢 โปรคู่แข่งที่ยังไม่หมด (ล่าสุดก่อน) — การ์ดสรุปคู่แข่ง + LINE "โปรคู่แข่ง"
export function rivalPromoList(docs = [], today = '', { days = 60, max = 8 } = {}) {
  const day = d => String(d?.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d?.createdAt || '').slice(0, 10)
  const since = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  return (docs || []).filter(d => d && !d.deleted && d.category === 'rival_promo' && d.status !== 'expired' && (!since || day(d) >= since) && !(d.validTo && today && String(d.validTo).slice(0, 10) < today))
    .sort((a, b) => day(b).localeCompare(day(a))).slice(0, max)
    .map(d => ({ id: d.id, title: String(d.title || '').replace(/^โปรคู่แข่ง\s*[^:]*:\s*/, '') || '-', brand: d.brand || '', models: d.models || '', validTo: String(d.validTo || '').slice(0, 10), date: day(d), summary: d.summary || '' }))
}
// (v1.0.2874) "BYD ลดเท่าไหร่" / "MG มีโปรอะไร" → โปรของยี่ห้อนั้นที่ทีมโยนให้ AI อ่านไว้ (เฉพาะยี่ห้ออื่น)
const RIVAL_BRANDS = 'BYD|MG|GWM|ORA|HAVAL|TANK|NETA|AION|GAC|ZEEKR|XPENG|TESLA|VOLVO|OMODA|JAECOO|GEELY|RIDDARA|LEAPMOTOR|DENZA|WULING|HYUNDAI|KIA|HONDA|TOYOTA|NISSAN|MAZDA|MITSUBISHI|ISUZU|FORD|SUZUKI|BMW|BENZ|บีวายดี|เอ็มจี|เทสล่า|ฮอนด้า|โตโยต้า|นิสสัน|มาสด้า|มิตซู|อีซูซุ|ฟอร์ด|เนต้า|ไอออน'
export function rivalPromoBrand(t = '') {
  const m = String(t || '').trim().replace(/^(โปร(?:โมชั่น)?)\s*(?:ของ)?\s*คู่แข่ง\s*(?=\S)/, '$1 ').replace(/[?？]+$/, '').match(new RegExp(`^(?:ตอนนี้|เดือนนี้)?\\s*(?:โปร(?:โมชั่น)?\\s*(?:ของ)?\\s*)?(${RIVAL_BRANDS})(?![A-Za-z])\\s*(?:[A-Za-z0-9 ]{0,16}?)\\s*(?:(?:ตอนนี้|เดือนนี้|เขา|เค้า)?\\s*(?:ลด|แถม|มีโปร(?:โมชั่น)?|มีส่วนลด|โปร(?:โมชั่น)?|จัดโปร|ออกโปร)\\s*(?:ให้)?\\s*(?:เท่าไห?ร่?|อะไร|กี่บาท|ยังไง|ไหม|ล่าสุด)?|(?:ตอนนี้|ล่าสุด|เดือนนี้)?)\\s*(?:บ้าง|ตอนนี้|เดือนนี้)*$`, 'i'))
  return m && /ลด|แถม|โปร/.test(t) ? m[1] : ''
}
const BRAND_TH = { บีวายดี: 'BYD', เอ็มจี: 'MG', เทสล่า: 'TESLA', ฮอนด้า: 'HONDA', โตโยต้า: 'TOYOTA', นิสสัน: 'NISSAN', มาสด้า: 'MAZDA', มิตซู: 'MITSUBISHI', อีซูซุ: 'ISUZU', ฟอร์ด: 'FORD', เนต้า: 'NETA', ไอออน: 'AION' }
export function isRivalPromoQuestion(t = '') {
  return !!rivalPromoBrand(t) || /^(?:📢\s*)?(?:โปร(?:โมชั่น)?\s*(?:ของ)?\s*คู่แข่ง|คู่แข่ง\s*(?:ให้|มี|ออก|จัด|ทำ)?\s*โปร(?:โมชั่น)?)\s*(?:อะไร)?\s*(?:อยู่|บ้าง|ล่าสุด|ตอนนี้|เดือนนี้|ช่วงนี้)*\s*\??$/.test(String(t || '').trim())
}
export function rivalPromoText(list = [], brand = '') {
  if (brand) {
    const en = BRAND_TH[brand] || brand.toUpperCase(), th = Object.keys(BRAND_TH).find(k => BRAND_TH[k] === en)
    const hit = list.filter(p => { const s = `${p.brand} ${p.models} ${p.title}`; return new RegExp(`(?<![A-Za-z])${en}(?![A-Za-z])`, 'i').test(s) || (th && s.includes(th)) })
    if (!hit.length) return `📢 ยังไม่มีโปร ${en} ที่ยังไม่หมดในระบบ — เห็นโปสเตอร์/โพสต์ของเขา ส่งรูปให้ AI อ่านได้เลย จะเก็บไว้เทียบให้`
    list = hit
  }
  list = list.slice(0, 12)
  if (!list.length) return '📢 ยังไม่มีโปรของคู่แข่งที่ยังไม่หมด — เห็นโปสเตอร์/โพสต์โปรยี่ห้ออื่น ส่งรูปมาในแชตนี้ได้เลย AI จะเก็บไว้เทียบให้'
  return [`📢 โปรคู่แข่งที่ยังไม่หมด ${list.length} รายการ`, ...list.map(p => `• ${[p.brand, p.models].filter(Boolean).join(' ')}${p.brand || p.models ? ': ' : ''}${p.title}${p.validTo ? ` (ถึง ${dmy(p.validTo)})` : ''}${p.summary ? `\n   ${p.summary.slice(0, 140)}` : ''}`)].join('\n')
}
// (v1.0.2690) 09:00 บอกทีม: โปรคู่แข่งที่เพิ่งอ่านเมื่อวาน/วันนี้ (ยังไม่หมด)
export function rivalPromoNewLine(docs = [], today = '') {
  if (!today) return ''
  const yest = new Date(Date.parse(today + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10)
  const fresh = rivalPromoList(docs, today, { days: 2, max: 4 }).filter(p => p.date >= yest)
  if (!fresh.length) return ''
  return `📢 คู่แข่งออกโปรใหม่ (เตรียมคำตอบลูกค้าไว้): ${fresh.map(p => `${[p.brand, p.models].filter(Boolean).join(' ')}${p.brand || p.models ? ' ' : ''}${p.title}${p.validTo ? ` ถึง ${dmy(p.validTo)}` : ''}`).join(' · ')}`
}

// (v1.0.2691) 📝 ใบจองกระดาษ → เทียบกับใบจองในแอป (ตรวจอย่างเดียว ไม่แก้ใบจอง — Sheet ยังเป็นที่คีย์หลัก)
const bkNorm = s => String(s || '').toLowerCase().replace(/[\s\-_/.]/g, '')
export function bookingFormCheck(bf, c, bookings = []) {
  if (!bf) return null
  const full = nm([c?.firstName, c?.lastName].filter(Boolean).join(' ') || c?.name || '')
  const live = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly)
  let b = trustNo(bf.bookingNo ? live.find(x => bkNorm(x.bookingNo) && bkNorm(x.bookingNo) === bkNorm(bf.bookingNo)) : null, c, live)
  if (!b && c) {
    const mine = live.filter(x => !['ถอนจอง', 'ยกเลิก'].includes(x.status) && ((x.customerId && x.customerId === c.id) || (p9(c.phone).length === 9 && p9(x.phone || x.custPhone) === p9(c.phone)) || (full && nm(x.custName) === full)))
      .sort((a, z) => String(z.bookingDate || '').localeCompare(String(a.bookingDate || '')))
    b = bestCar(mine, bf, x => bookingColor(x) && colorMatch(bf.color, bookingColor(x)))
  }
  if (!b) return { booking: null, diffs: [] }
  const diffs = ownerDiff(b, c)
  const money = (label, paper, app) => { if (paper > 0 && Number(app) > 0 && Math.abs(paper - Number(app)) >= 1) diffs.push({ label, paper: paper.toLocaleString('en-US'), app: Number(app).toLocaleString('en-US') }) }
  const text = (label, paper, app) => { const a = bkNorm(paper), z = bkNorm(app); if (a && z && !a.includes(z) && !z.includes(a)) diffs.push({ label, paper, app: String(app) }) }
  text('รุ่น', [bf.model, bf.variant].filter(Boolean).join(' '), [b.model, b.variant].filter(Boolean).join(' '))
  if (bf.color && bookingColor(b) && !colorMatch(bf.color, bookingColor(b))) diffs.push({ label: 'สี', paper: bf.color, app: bookingColor(b) })
  money('ราคารถ', bf.price, b.price)
  money('ส่วนลด', bf.discount, bookingDiscount(b))
  money('เงินจอง', bf.deposit, b.bookingDeposit)
  money('เงินดาวน์', bf.down, b.down)
  if (bf.bookingNo && b.bookingNo && bkNorm(bf.bookingNo) !== bkNorm(b.bookingNo)) diffs.push({ label: 'เลขที่ใบจอง', paper: bf.bookingNo, app: b.bookingNo })
  return { booking: b, diffs }
}
export function bookingCheckLines(chk, bf = {}) {
  if (!chk) return []
  if (!chk.booking) return [`ℹ️ ยังไม่พบใบจอง${bf.bookingNo ? ` ${bf.bookingNo}` : ''} ในแอป — ถ้าคีย์ใน Google Sheet แล้วให้ซิงก์ก่อน ถ้ายังไม่ได้คีย์ กดสร้างใบจองจากกระดาษได้เลย`]
  const no = chk.booking.bookingNo || ''
  if (!chk.diffs.length) return [`✅ ใบจองกระดาษตรงกับใบจอง ${no} ในแอป${bf.signed ? ' · ลูกค้าเซ็นแล้ว' : ''}`]
  return [`⚠️ ใบจองกระดาษไม่ตรงกับใบจอง ${no} ในแอป ${chk.diffs.length} จุด — แก้ใน Google Sheet ให้ถูกต้อง:`, ...chk.diffs.map(d => `• ${d.label}: กระดาษ ${d.paper} / ในแอป ${d.app}`)]
}

// (v1.0.2731) 📦 ใบส่งมอบรถ → หาใบจอง (เลขใบจอง > เลขตัวถัง > ลูกค้า) แล้วบอกว่าในแอปปิดส่งมอบหรือยัง (ตรวจอย่างเดียว — Sheet เป็นที่คีย์หลัก)
export function deliveryFormCheck(dv, c, bookings = []) {
  if (!dv) return null
  const live = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly)
  const vin = vinK(dv.vin)
  let b = trustNo(dv.bookingNo ? live.find(x => bkNorm(x.bookingNo) && bkNorm(x.bookingNo) === bkNorm(dv.bookingNo)) : null, c, live)
  if (!b && vin.length >= 11) b = live.find(x => { const v = vinK(x.vin); return v.length >= 11 && (v === vin || v.endsWith(vin) || vin.endsWith(v)) }) || null
  if (!b && c) {
    const full = nm([c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || '')
    b = bestCar(live.filter(x => !isCancelled(x) && ((x.customerId && x.customerId === c.id) || (p9(c.phone).length === 9 && p9(x.phone || x.custPhone) === p9(c.phone)) || (full && nm(x.custName) === full)))
      .sort((a, z) => (isDelivered(a) ? 1 : 0) - (isDelivered(z) ? 1 : 0) || String(z.bookingDate || '').localeCompare(String(a.bookingDate || ''))), dv, x => bookingColor(x) && colorMatch(dv.color, bookingColor(x)))
  }
  if (!b) return { booking: null, delivered: false, diffs: [] }
  const diffs = ownerDiff(b, c)
  if (dv.bookingNo && b.bookingNo && bkNorm(dv.bookingNo) !== bkNorm(b.bookingNo)) diffs.push({ label: 'เลขที่ใบจอง', paper: dv.bookingNo, app: b.bookingNo })
  const text = (label, paper, app) => { const a = bkNorm(paper), z = bkNorm(app); if (a && z && !a.includes(z) && !z.includes(a)) diffs.push({ label, paper, app: String(app) }) }
  text('รุ่น', [dv.model, dv.variant].filter(Boolean).join(' '), [b.model, b.variant].filter(Boolean).join(' '))
  if (dv.color && bookingColor(b) && !colorMatch(dv.color, bookingColor(b))) diffs.push({ label: 'สี', paper: dv.color, app: bookingColor(b) })
  const bv = vinK(b.vin)
  if (vin.length >= 11 && bv.length >= 11 && !(bv === vin || bv.endsWith(vin) || vin.endsWith(bv))) diffs.push({ label: vinNear(dv.vin, b.vin) ? 'เลขตัวถัง (ต่างตัวเดียว อาจอ่านเพี้ยน)' : 'เลขตัวถัง', paper: dv.vin, app: String(b.vin) })
  return { booking: b, delivered: isDelivered(b), diffs, vinMissing: vin.length >= 11 && !bv }
}
export function deliveryCheckLines(chk, dv = {}) {
  if (!chk) return []
  const owed = (dv.owed || []).length ? [`🧾 ของค้างส่งลูกค้า: ${dv.owed.join(', ')} — อย่าลืมนัดส่งให้ครบ`] : []
  if (!chk.booking) return [`ℹ️ ยังไม่พบใบจอง${dv.bookingNo ? ` ${dv.bookingNo}` : ''}${dv.vin ? ` (ตัวถัง ${dv.vin})` : ''} ในแอป — ถ้าเพิ่งคีย์ใน Google Sheet ให้ซิงก์ก่อน แล้วโยนใหม่เพื่อเทียบ`, ...owed]
  const b = chk.booking, no = b.bookingNo || ''
  const out = [chk.delivered ? `✅ ใบจอง ${no} ปิดส่งมอบในแอปแล้ว${b.status ? ` (${b.status})` : ''}${dv.signed ? ' · ลูกค้าเซ็นรับรถแล้ว' : ''}`
    : `📦 ลูกค้ารับรถแล้ว${dv.date ? ` (${dmy(dv.date)})` : ''} แต่ใบจอง ${no} ในแอปยังเป็น "${b.status || '-'}" — กด "ปิดส่งมอบในแอป" (แล้วแก้ใน Google Sheet ด้วย) ยอดส่งมอบ/ค่าคอมจะนับให้`]
  if (chk.diffs.length) out.push(`⚠️ ใบส่งมอบไม่ตรงกับใบจอง ${chk.diffs.length} จุด:`, ...chk.diffs.map(d => `• ${d.label}: ใบส่งมอบ ${d.paper} / ในแอป ${d.app}`))
  if (chk.vinMissing) out.push(`📝 ใบจองยังไม่มีเลขตัวถัง — ในใบส่งมอบคือ "${dv.vin}"`)
  return [...out, ...owed]
}

export function deliveryNoteLine(dv = {}) {
  return [`📦 รับรถใหม่${dv.date ? ` ${dmy(dv.date)}` : ''}${[dv.model, dv.variant].filter(Boolean).length ? ` ${[dv.model, dv.variant].filter(Boolean).join(' ')}` : ''}${dv.color ? ` สี${dv.color}` : ''}`,
    dv.vin && `ตัวถัง ${dv.vin}`, dv.plate && `ทะเบียน ${dv.plate}`, dv.signed && 'ลูกค้าเซ็นรับแล้ว', (dv.owed || []).length && `ค้างส่ง: ${dv.owed.join(', ')}`].filter(Boolean).join(' · ')
}
// ของค้างส่งในใบส่งมอบ → นัดติดตาม "ส่งของค้าง" อีก 3 วัน (มีนัดแบบนี้ค้างอยู่แล้ว = ไม่ซ้ำ)
export function owedFollowup(dv, c = {}, { today = '', followups = [] } = {}) {
  const owed = (dv?.owed || []).filter(Boolean)
  if (!owed.length || !today || !c?.id) return null
  if ((followups || []).some(f => f && !f.deleted && f.customerId === c.id && f.status !== 'done' && f.purpose === 'ส่งของค้าง')) return null
  const due = new Date(Date.parse(today + 'T00:00:00Z') + 3 * 864e5).toISOString().slice(0, 10)
  return { customerId: c.id, customerName: customerFullName(c) || 'ลูกค้า', phone: c.phone || '', vehicleModel: dv.model || c.interestedModel || '',
    salesperson: c.assignedTo || '', type: 'call', purpose: 'ส่งของค้าง', note: `🧾 นัดส่งของค้างหลังรับรถ: ${owed.join(', ')}`.slice(0, 300), dueDate: due, status: 'pending', result: '', via: 'ai-doc' }
}

// (v1.0.2734) ⭐ แบบประเมินกระดาษ → แถวในหน้า CSAT (วันเดียวกัน ลูกค้าคนเดียวกัน = ไม่ซ้ำ) · คะแนน ≤ 3 = แจ้งผู้จัดการ
export const CSAT_LOW = 3
export function surveyLine(sv = {}) {
  if (!sv) return ''
  return `⭐ ความพึงพอใจ${sv.kind === 'service' ? 'หลังเข้าศูนย์' : 'หลังรับรถ'} ${sv.csat ? `${'★'.repeat(sv.csat)}${'☆'.repeat(5 - sv.csat)} (${sv.csat}/5)` : 'ไม่เห็นคะแนน'}${sv.nps != null ? ` · แนะนำเพื่อน ${sv.nps}/10` : ''}${sv.staff ? ` · พูดถึง ${sv.staff}` : ''}${sv.comment ? ` · "${sv.comment.slice(0, 160)}"` : ''}`
}
export function csatRecord(sv, c = {}, { today = '', rows = [] } = {}) {
  if (!sv?.csat || !c?.id) return null
  const day = sv.date || today
  if ((rows || []).some(x => x && !x.deleted && (x.customerId === c.id) && String(x.date || '').slice(0, 10) === day)) return { dup: true }
  return { customer: customerFullName(c) || 'ลูกค้า', customerId: c.id, phone: c.phone || '', model: sv.model || c.interestedModel || '', date: `${day}T12:00:00.000Z`,
    csat: sv.csat, ...(sv.nps != null ? { nps: sv.nps } : {}), comment: sv.comment || '', surveyed: true, via: 'ai-doc', kind: sv.kind || 'delivery', ...(sv.staff ? { staff: sv.staff } : {}), low: sv.csat <= CSAT_LOW }
}

// (v1.0.2735) คะแนนต่ำ → นัดโทรแก้ไขวันนี้ให้ผู้ดูแลลูกค้า (มีนัดค้างแบบนี้อยู่แล้ว = ไม่ซ้ำ)
export function csatFollowup(sv, c = {}, { today = '', followups = [] } = {}) {
  if (!sv?.csat || sv.csat > CSAT_LOW || !c?.id || !today) return null
  if ((followups || []).some(f => f && !f.deleted && f.customerId === c.id && f.status !== 'done' && f.purpose === 'ลูกค้าให้คะแนนต่ำ')) return null
  return { customerId: c.id, customerName: customerFullName(c) || 'ลูกค้า', phone: c.phone || '', vehicleModel: sv.model || c.interestedModel || '', salesperson: c.assignedTo || '',
    type: 'call', purpose: 'ลูกค้าให้คะแนนต่ำ', note: `⚠️ ลูกค้าให้ ${sv.csat}/5 — โทรขอโทษ/ถามว่าไม่พอใจเรื่องอะไร แก้ให้ก่อนลูกค้ารีวิวออนไลน์${sv.comment ? ` · ลูกค้าเขียนว่า "${sv.comment.slice(0, 150)}"` : ''}`.slice(0, 300),
    dueDate: today, status: 'pending', result: '', via: 'ai-doc' }
}

// (v1.0.2737) 🗓️ ตารางนัดส่งมอบ → เทียบ deliveryDate ในใบจอง (ตรวจอย่างเดียว — แก้ใน Sheet) + จัดกลุ่มตามเซลส์ไว้แจ้ง
export function deliveryPlanCheck(rows = [], bookings = []) {
  const live = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly && !isCancelled(b))
  const out = (rows || []).map(row => {
    const vin = vinK(row.vin), name = nm(row.custName)
    let b = row.bookingNo ? live.find(x => bkNorm(x.bookingNo) && bkNorm(x.bookingNo) === bkNorm(row.bookingNo)) : null
    if (!b && vin.length >= 11) b = live.find(x => { const v = vinK(x.vin); return v.length >= 11 && (v === vin || v.endsWith(vin) || vin.endsWith(v)) }) || null
    if (!b && name) b = live.filter(x => !isDelivered(x) && nm(x.custName) === name).sort((a, z) => String(z.bookingDate || '').localeCompare(String(a.bookingDate || '')))[0] || null
    if (!b) return { row, b: null, state: 'missing' }
    const app = /^\d{4}-\d{2}-\d{2}/.test(String(b.deliveryDate || '')) ? String(b.deliveryDate).slice(0, 10) : ''
    return { row, b, app, state: isDelivered(b) ? 'done' : !app ? 'nodate' : app === row.date ? 'same' : 'diff' }
  })
  const bySeller = {}
  for (const x of out) { const s = x.b?.salesName || x.row.sales; if (s && x.state !== 'done') (bySeller[s] = bySeller[s] || []).push(x) }
  const n = st => out.filter(x => x.state === st).length
  return { rows: out, bySeller, same: n('same'), diff: n('diff'), nodate: n('nodate'), missing: n('missing'), done: n('done') }
}
const dpWhen = r => `${dmy(r.date)}${r.time ? ` ${r.time}` : ''}`
export function deliveryPlanLines(dp, { max = 12 } = {}) {
  if (!dp?.rows?.length) return []
  const head = `🗓️ ตารางส่งมอบ ${dp.rows.length} คัน: ${[dp.same && `ตรงกับใบจอง ${dp.same}`, dp.diff && `วันไม่ตรง ${dp.diff}`, dp.nodate && `ใบจองยังไม่มีวันนัด ${dp.nodate}`, dp.missing && `ไม่พบใบจอง ${dp.missing}`, dp.done && `ส่งมอบไปแล้ว ${dp.done}`].filter(Boolean).join(' · ')}`
  const odd = dp.rows.filter(x => x.state !== 'same')
  const st = x => x.state === 'diff' ? `ในแอป ${dmy(x.app)}` : x.state === 'nodate' ? 'ใบจองยังไม่มีวันนัด' : x.state === 'missing' ? 'ไม่พบใบจองในแอป' : 'ส่งมอบแล้วในแอป'
  const lines = [head, ...odd.slice(0, max).map(x => `• ${x.row.custName || x.b?.custName || '-'}${x.row.model || x.b?.model ? ' · ' + (x.row.model || x.b.model) : ''} · ตาราง ${dpWhen(x.row)} · ${st(x)}${x.b?.salesName || x.row.sales ? ' · 👤 ' + (x.b?.salesName || x.row.sales) : ''}`)]
  if (odd.length > max) lines.push(`…อีก ${odd.length - max} คัน`)
  if (dp.diff) lines.push('📝 วันที่ไม่ตรง: แก้ "วันนัดส่งมอบ" ใน Google Sheet ให้ตรงตาราง แล้วซิงก์')
  return lines
}
export function deliveryPlanNotice(seller, list = []) {
  return { title: `🗓️ นัดส่งมอบลูกค้าของคุณ ${list.length} คัน — แจ้งลูกค้าให้ทราบ`, body: list.map(x => `${x.row.custName || x.b?.custName || '-'} ${dpWhen(x.row)}${x.state === 'diff' ? ` (เดิมในแอป ${dmy(x.app)})` : ''}`).join(' · ') }
}

// (v1.0.2905) ใบขอทดลองขับที่ยังไม่มีนัดในแอป + มีวัน/เวลา/รุ่นครบ → ลงนัดให้เลย (เวลาชนกับคนอื่น/ข้อมูลขาด = ปุ่มเติมให้เหมือนเดิม)
export function tdFormDrive(td, c, testDrives = [], { today = '', staff = '' } = {}) {
  const date = td?.date || '', time = td?.time || '', model = td?.model || c?.interestedModel || ''
  if (!c?.id || !date || !time || !model || (today && Math.abs(Date.parse(date) - Date.parse(today)) > 45 * 864e5)) return null
  if ((testDrives || []).some(t => t && !t.deleted && t.date === date && t.time === time && !['cancelled', 'no_show'].includes(t.status))) return null
  return { customerId: c.id, customerName: [c.firstName, c.lastName].filter(Boolean).join(' '), phone: c.phone || '', model, date, time, staff: c.assignedTo || staff, status: 'scheduled', result: null, notes: '', km: 0, duration: 30, formSigned: !!td.signed, formAt: today, via: 'ai-doc' }
}
// (v1.0.2905) ตารางส่งมอบมีเลขตัวถัง แต่ใบจองยังว่าง → เติมให้ (เลขที่ใบอื่นใช้อยู่แล้วไม่แตะ)
export function planVinFills(dp, bookings = []) {
  const used = new Set((bookings || []).filter(b => b && !b.deleted && !isCancelled(b)).map(b => vinK(b.vin)).filter(v => v.length >= 11))
  const own = [...used]
  return (dp?.rows || []).filter(x => x.b?.id && !vinOdd(x.row.vin, own) && x.state !== 'done' && vinK(x.row.vin).length === 17 && !vinK(x.b.vin) && !used.has(vinK(x.row.vin))).map(x => ({ b: x.b, fill: { vin: vinK(x.row.vin) } }))
}
// (v1.0.2696) 🚗 ใบขอทดลองขับกระดาษ → นัดทดลองขับของลูกค้าคนนี้วันนั้น (ไม่มีวันในใบ = วันนี้)
export function tdFormMatch(td, c, testDrives = [], today = '') {
  if (!td || !c) return null
  const day = td.date || today
  const p = String(c.phone || '').replace(/\D/g, '').slice(-9)
  const full = nm([c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || '')
  const hit = (testDrives || []).filter(t => t && !t.deleted && !['cancelled', 'no_show'].includes(t.status) && String(t.date || '') === day
    && ((c.id && t.customerId === c.id) || (p.length === 9 && String(t.phone || '').replace(/\D/g, '').slice(-9) === p) || (full && nm(t.customerName || t.name) === full)))
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))[0]
  return hit ? { drive: hit, patch: { formSigned: !!td.signed, formAt: today } } : { drive: null, day }
}
