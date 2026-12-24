// (v1.0.2505) 📥 โยนเอกสารให้ AI — Route: /ai/doc-reader
// โยนรูป / PDF / Excel / Word / PowerPoint / CSV / ข้อความ (หลายไฟล์พร้อมกันได้) → AI อ่าน ทำความเข้าใจ สรุป แยกประเภท
// แล้วเก็บให้เอง: แคมเปญ/ดอกเบี้ย → ศูนย์แคมเปญ (sales_programs) · ความรู้ → คลังความรู้ (kb_articles ที่ LAMI ค้นตอบ)
// · เอกสารลูกค้า → บันทึกแฟ้มลูกค้า (customer_notes) + ติ๊กเอกสารไฟแนนซ์ (finance_applications) · ประวัติทุกไฟล์ → ai_documents
// ไม่เก็บไฟล์ต้นฉบับ (เก็บแค่สรุป) · เอกสารลูกค้าไม่เข้าคลังความรู้ และปิดเลขบัตรประชาชนก่อนเก็บ
// ฟังก์ชันล้วนอยู่ที่ utils/docReader.js
import { guarSavedLine } from '../../utils/finCond.js'
import { docNextAsk } from '../../utils/docNextAsk.js'
import { withdrawFormCheck, withdrawCheckLines, withdrawPrefill, WITHDRAW_PREFILL_KEY } from '../../utils/withdrawDoc.js'
import { isBookingSheetText } from '../../utils/bookingSheetFile.js'
import { sellerView } from '../../utils/sellerView.js'
import { docWorkRows } from '../../utils/docWork.js'
import { isProgramOwner, getVisibilityScope, scopeIncludesRecord } from '../../core/hierarchy.js'
import { commissionCheck, mergeCommission, commissionLines, commissionAskText, historySafe } from '../../utils/commissionDoc.js'
import { bookingListCheck, bookingListLines, missingBookingsText } from '../../utils/bookingListDoc.js'
import { bankFinRows, finPayPlan, finPayLines, finPayPatch } from '../../utils/finPayDoc.js'
import { plateListCheck, plateListLines, plateSellerNotice, ownCarPlateRows } from '../../utils/plateDoc.js'
import { DELIVERY_PREFILL_KEY, deliveryPrefill, deliveryExtra } from '../../utils/deliveryDoc.js'
import { syncFinBooking, undoFinBooking, bookingNow } from '../../utils/finBookingSync.js'
import { isCancelled } from '../../utils/bookingStatus.js'
import { REVIVED_LINE } from '../../utils/reviveCustomer.js'
import { vinOdd } from '../../utils/vin.js'
import { docQuoteNext, QUOTE_NEXT_CATS } from '../../utils/docQuoteNext.js'
import { reviveIfLost, openBookingOf, vinOwner, syncStockForBookings, releaseSwappedVin } from '../../utils/bookingSync.js'
import { carOf } from '../../utils/carLabel.js'
import { paperBookingPrefill, slipBookingPrefill, finBookingPrefill, PAPER_BOOKING_KEY } from '../../utils/paperBooking.js'
import { listLive, createDoc, updateDocData, softDelete, readDoc } from '../../core/db.js'
import { removeSlipPatch, slipPayeeWarn } from '../../utils/paySlips.js'
import { partHint, partLabel, pagesHint, othersLine } from '../../utils/multiDoc.js'
import { tablePrompt, parseTables, tableFileName, canTable } from '../../utils/docTable.js'
import { readFresh, undoPatch } from '../../utils/freshEdit.js'
import { showToast, getState } from '../../core/store.js'
import { navigate } from '../../core/router.js'
import { myEffectiveCompanyId, companyScopeFilters } from '../../core/companyScope.js'
import { isManagerRole, isFinanceRole } from '../../utils/managerRole.js'
import { eventsForLeadTag, onBoothToday } from '../../utils/marketingEvents.js'
import { escHtml as esc } from '../../utils/escape.js'
import { todayBangkok, formatDateTime, formatDate, dmy } from '../../utils/format.js'
import { copyText } from '../../utils/copyText.js'
import { myName } from '../../utils/myName.js'
import { confirmDialog, promptDialog } from '../../utils/modal.js'
import { canPushLine, pushLineToCustomer } from '../../utils/customerLinePush.js'
import { logLineSent } from '../../utils/customerContact.js'
import { notifyTeam } from '../../utils/teamNotify.js'
import { requestNotice } from '../../utils/leaveNotice.js'
import { announceMessage } from '../../utils/commandCenter.js'
import { readDocumentAi, aiErrorText } from '../../utils/ai.js'
import { imageToJpegBase64 } from '../../utils/idCardScan.js'
import { normalizeProgram, validateProgram, canSeeType, programLine, PROGRAM_TYPES, rangeLabel, shortDateTh } from '../../utils/salesPrograms.js'
import { openQuickLead } from '../../utils/quickLead.js'
import { planLeadImport } from '../../utils/leadImport.js'
import { leadTableFromText } from '../../utils/leadTable.js'
import { carTableFromText } from '../../utils/carTable.js'
import { priceTableFromText } from '../../utils/priceTable.js'
import { followLogPlan, followLogNote, followLogTask, followLogLines } from '../../utils/docFollowLog.js'
import { staffChoices, findStaffCompany } from '../../utils/leadAssign.js'
import { scheduleLeadFollowups } from '../../utils/leadFollowups.js'
import { buildQuickLead, findDuplicate } from '../../utils/quickLead.js'
import { docCallList } from '../../utils/docCallList.js'
import { interestFields, carWanted } from '../../utils/carWanted.js'
import { bankSlipMatch, bankSlipLines } from '../../utils/bankSlipMatch.js'
import { confirmBankSlips, undoBankSlips } from '../../utils/bankSlipConfirm.js'
import { finListPlan, finListLines, finListCopies, finListBySeller, finListNotes } from '../../utils/finListDoc.js'
import { customerFullName, matchCustomers } from '../../utils/customerPick.js'
import { isEmlFile, parseEml } from '../../utils/emlReader.js'
import { decodeText } from '../../utils/textDecode.js'
import { odfText, iworkPreview, vcfText } from '../../utils/otherFiles.js'
import { finDocsGotApply, occupationFromText, finRetryHint, finNextBanks, finRetryPrefill, finAppPrefillFromDoc, finDocsMissingText } from '../../utils/finDocList.js'
import {
  DOC_CATEGORIES, KIND_LABEL, MAX_INLINE_BYTES, MAX_TEXT_CHARS, fileKind, unsupportedReason, docxText, pptxText, xlsxText, officeImages, officeTextThin, isZipFile, zipDocFiles, chunkText, sheetsToText, legacyOfficeText,
  docReaderPrompt, parseDocReply, withAiRetry, isTransientAi, UNREAD_TEXT, knowledgeContent, customerNoteText, canLinkDoc, linkNoteText, defaultSavePlan, hasContact, hintFromName, hintFromText, chatTail, catHintText, askSuggest, pickCustomerForDoc, finDocSaid,
  docHash, previousRead, programsToClose, newCustomerFromDoc, docNewCustomer, tdFormDrive, planVinFills, announceNote, promoLeadsForDoc, promoLeadsLine, rivalLine, rivalCompare, tradeInPlan, tradeInCarText, payoffText, PERSON_CATEGORIES, leadRowsFromDoc, rivalQuotePrefill, priceListDiff, rivalSummary, quotesHitByPrice, quotesHitLine, quotesHitByRate, quotesHitRateLine, NO_KB_CATEGORIES, finResultLine, finResultPlan, finPlanFromBooking, slipRefundPlan, slipRefundLine, finResultDone, finPlanFromCustomer, finResultFollowup, slipLine, slipBookingPlan, slipDoneLine, insuranceLine, insurancePlan, customerDocsHad, chatLines, chatCustomerPatch, HEAT,
  docHistMatch,
  mergeImageGroups, mergedName,
  receiptClaim, receiptClaimDup, receiptLine,
  stockListPlan, stockListLines, damagePlan, receivingRows, stockMatchNotice, targetPlan, targetLines, ownQuoteRecord, ownQuoteLine, affordForDoc, customerPromoText,
  docOwnerNotice,
  chatFollowup,
  docPending, docSeen, canReopenDoc, stalePendingIds, stalePatch, isLooseDoc, namedByPhone, lateDocMatches, recentDocCustomers, resultFromHistory,
  audioDirectMime, wavPlan, wavBytes, chatQuotePrefill, licensePlan, licenseLine, chatTdPrefill, ourBrandsFrom, rivalPromoFix, undoRivalPromo, rivalPromoList, bookingFormCheck, bookingCheckLines, deliveryFormCheck, deliveryCheckLines, owedFollowup, surveyLine, csatRecord, csatFollowup, deliveryPlanCheck, deliveryPlanLines, deliveryPlanNotice, ownSoldCar, ownSoldCarLines, plateReadyMsg, carPhotoLines, idExpiryLine, accListDiff, accDiffLines, accMasterNext, tdFormMatch, DOC_ASK_MAX, docAskContext, docAskPrompt, parseAskReply,
  RETAKE_HINT, otherPersonDoc, otherPersonLine, lastNameFill, slipKey, slipDupOf, slipDupLine,
} from '../../utils/docReader.js'
import { chatWorryLines } from '../../utils/chatWorry.js'
import { getVehicles, loadOverrides, saveOverride, clearOverride } from '../../data/vehicleDatabase.js'
import { CORP_PREFILL_KEY, corpPrefill } from '../../utils/corpQuote.js'
import { DOC_LINKS, linkLines, linkSaveLabel, linkPlan, linkDenyText, linkCopy, linkNext, unknownStaff, withStaffNames, teamChoices } from '../../utils/docLinks.js'
import { canSaveLink, linkContext, saveLinks, undoLinks, undoLinksText, staffNames, rememberStaff } from './docLinkSave.js'
import { isDenied, HANDOFF_COL, HANDOFF_ICON } from '../../utils/docHandoff.js'
import { askManager } from '../../utils/askManager.js'
import { approvalItems, waitLabel } from '../../utils/approvals.js'
import { decideFromNotice } from '../../utils/handoffNotice.js'
import { complaintRecord, complaintFollowup, complaintLine } from '../../utils/docComplaint.js'
import { datesTasks, datesAhead, dateLine } from '../../utils/docDates.js'
import { setDropTarget, takeDropped } from '../../utils/globalDrop.js'
import { getAccessories, setList, getSalesStaff } from '../../data/masterData.js'

const COL = 'ai_documents'
const AUTO_KEY = 'lamom.docReader.auto'
const MERGE_KEY = 'lamom.docReader.merge'
const lsGet = (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const lsSet = (k, v) => { try { localStorage.setItem(k, v) } catch {} }
const ACCEPT = 'image/*,audio/*,video/*,.mov,.m4v,.m4a,.mp3,.wav,.ogg,.aac,.flac,.amr,.pdf,.xlsx,.xlsm,.xls,.csv,.docx,.doc,.rtf,.pptx,.txt,.md,.json,.tsv,.htm,.html,.zip,.eml,.msg,.odt,.ods,.odp,.pages,.numbers,.key,.vcf,.tif,.tiff,.jfif,.ics,text/vcard,message/rfc822'

const CSS = `
.dr-askrow{display:flex;gap:6px;margin-top:6px}.dr-askrow input{flex:1;min-width:0}
.dr-qa{margin:6px 0;padding:6px 8px;border-radius:8px;background:var(--bg-secondary,rgba(127,127,127,.08));font-size:.85rem;overflow-wrap:anywhere}.dr-q{font-weight:600;margin-bottom:2px}
.dr-reply-box summary{cursor:pointer;font-weight:600;font-size:.85rem;padding:4px 0}
.dr-reply{margin-top:6px;padding:8px 10px;border-radius:var(--radius-sm);background:var(--surface-2);white-space:normal;overflow-wrap:anywhere}

.dr-had{flex-basis:100%;font-size:.78rem;color:var(--text-secondary);overflow-wrap:anywhere}

.dr-what{margin:8px 0 0;font-size:.82rem;color:var(--text-secondary)}
.dr-what summary{cursor:pointer;padding:6px 2px;font-weight:600;color:var(--text-primary)}
.dr-what ul{list-style:none;margin:4px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:4px 12px}
.dr-what li{display:flex;flex-direction:column;padding:4px 0;border-bottom:1px dashed var(--border);min-width:0}
.dr-what li small{color:var(--text-muted);overflow-wrap:anywhere}

  .dr-drop { border:2px dashed var(--border); border-radius:var(--radius-lg); background:var(--surface); padding:28px 16px; text-align:center; cursor:pointer; transition:border-color .15s, background .15s; }
  .dr-drop:hover, .dr-drop:focus-visible, .dr-drop.over { border-color:var(--primary); background:color-mix(in srgb, var(--primary) 7%, var(--surface)); outline:none; }
  .dr-drop .dr-big { font-size:2.4rem; line-height:1; }
  .dr-drop b { display:block; font-size:1.05rem; margin:8px 0 4px; }
  .dr-drop small { color:var(--text-2); font-size:0.8rem; display:block; overflow-wrap:anywhere; }
  .dr-asksug { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
  .dr-asksug .btn { white-space:normal; text-align:left; border:1px dashed var(--border, rgba(255,255,255,.2)); }
  .dr-recat { margin:2px 0 6px; font-size:0.78rem; color:var(--text-muted); }
  .dr-recat summary { cursor:pointer; display:inline-block; }
  .dr-recat select { margin-top:6px; max-width:100%; font-size:0.84rem; }
  .dr-tools { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin:10px 0 14px; }
  .dr-tray { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin:-4px 0 14px; padding:10px 12px; border-radius:12px; border:1.5px dashed var(--primary, #4f8cff); }
  .dr-tray[hidden] { display:none; }
  .dr-tray b { flex:1 1 100%; font-size:0.88rem; }
  .dr-tray img { width:48px; height:64px; object-fit:cover; border-radius:6px; border:1px solid var(--border, #333); }
  .dr-tools label { display:flex; gap:6px; align-items:center; font-size:0.84rem; cursor:pointer; }
  .dr-paste { margin:0 0 14px; }
  .dr-paste textarea { width:100%; min-height:90px; }
  .dr-paste-row { display:flex; gap:8px; flex-wrap:wrap; margin-top:6px; }
  .dr-paste-row input { flex:1 1 200px; min-width:0; }
  .dr-card { background:var(--surface); border:1px solid var(--border); border-radius:var(--radius-lg); padding:14px; margin-bottom:12px; min-width:0; }
  .dr-card.dr-flash { box-shadow:0 0 0 3px var(--primary, #2563eb); transition:box-shadow .3s; }
  .dr-head { display:flex; gap:10px; align-items:flex-start; justify-content:space-between; flex-wrap:wrap; }
  .dr-name { font-weight:700; overflow-wrap:anywhere; min-width:0; flex:1 1 220px; }
  .dr-name small { display:block; font-weight:400; color:var(--text-muted); font-size:0.74rem; }
  .dr-state { font-size:0.8rem; color:var(--text-2); white-space:nowrap; }
  .dr-meta { font-size:0.8rem; color:var(--text-2); margin-bottom:6px; overflow-wrap:anywhere; }
  .dr-badge { display:inline-flex; gap:4px; align-items:center; padding:3px 10px; border-radius:99px; font-size:0.78rem; font-weight:700; background:color-mix(in srgb, var(--primary) 14%, transparent); color:var(--text); margin:10px 0 6px; }
  .dr-title { font-size:1rem; font-weight:800; margin:2px 0 6px; overflow-wrap:anywhere; }
  .dr-sum { font-size:0.88rem; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; }
  .dr-kp { margin:8px 0 0; padding-left:18px; font-size:0.84rem; line-height:1.55; }
  .dr-kp li { overflow-wrap:anywhere; }
  .dr-save { margin-top:12px; padding:10px 12px; border-radius:var(--radius-md); background:var(--surface-2); border:1px solid var(--border-subtle); }
  .dr-save h4 { margin:0 0 6px; font-size:0.84rem; }
  .dr-opt { display:flex; gap:8px; align-items:flex-start; font-size:0.84rem; padding:5px 0; cursor:pointer; }
  .dr-opt input { margin-top:3px; flex:0 0 auto; }
  .dr-opt span { min-width:0; overflow-wrap:anywhere; }
  .dr-progs { margin:2px 0 4px 24px; display:grid; gap:4px; }
  .dr-progs label { display:flex; gap:6px; align-items:flex-start; font-size:0.78rem; color:var(--text-2); cursor:pointer; }
  .dr-progs label span { min-width:0; overflow-wrap:anywhere; }
  .dr-cust { display:flex; gap:6px; flex-wrap:wrap; margin:4px 0 0 24px; }
  .dr-cust select, .dr-cust input[data-custq] { flex:1 1 220px; min-width:0; }
  .dr-custhits { display:flex; flex-wrap:wrap; gap:4px; flex-basis:100%; }
  .dr-custhits .btn { max-width:100%; white-space:normal; text-align:left; }
  .dr-acts { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; }
  .dr-card .btn { max-width:100%; white-space:normal; overflow-wrap:anywhere; } /* (v1.0.2727) ปุ่มข้อความยาวในจอแคบ ขึ้นบรรทัดใหม่ ไม่ล้นกล่อง */
  .dr-done { margin-top:10px; font-size:0.84rem; color:var(--success); line-height:1.6; overflow-wrap:anywhere; }
  .dr-done a { cursor:pointer; text-decoration:underline; }
  .dr-err { margin-top:10px; font-size:0.84rem; color:var(--danger); overflow-wrap:anywhere; }
  .dr-warn { font-size:0.76rem; color:var(--warning); }
  .dr-forced { margin:10px 0 0; padding:10px 12px; border-radius:var(--radius-md); background:color-mix(in srgb, var(--success) 12%, var(--surface)); border:1px solid var(--border-subtle); font-size:0.86rem; display:flex; gap:8px; flex-wrap:wrap; align-items:center; justify-content:space-between; }
  .dr-forced[hidden] { display:none; }
  .dr-forced b { overflow-wrap:anywhere; }
  .dr-prev { margin-top:10px; padding:10px 12px; border-radius:var(--radius-md); background:var(--surface-2); font-size:0.84rem; line-height:1.55; overflow-wrap:anywhere; }
  .dr-rival { margin-top:10px; padding:10px 12px; border-radius:var(--radius-md); border:1px solid var(--accent, var(--primary)); font-size:0.82rem; line-height:1.55; overflow-wrap:anywhere; }
  .dr-close { margin-top:10px; padding:10px 12px; border-radius:var(--radius-md); border:1px dashed var(--warning); font-size:0.82rem; line-height:1.55; overflow-wrap:anywhere; }
  .dr-hist h3 { font-size:0.95rem; margin:18px 0 8px; }
  .dr-rsum { padding:12px; font-size:0.84rem; line-height:1.6; overflow-wrap:anywhere; display:grid; gap:4px; }
  .dr-chips { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px; }
  .dr-row { display:flex; gap:10px; padding:10px 0; border-bottom:1px solid var(--border-subtle); cursor:pointer; min-width:0; }
  .dr-row:last-child { border-bottom:0; }
  .dr-row .ic { font-size:1.3rem; flex:0 0 auto; }
  .dr-row .tx { min-width:0; flex:1; }
  .dr-link { display:flex; gap:8px; flex-wrap:wrap; margin:10px 0 4px; } .dr-link .input { flex:1 1 200px; min-width:0; min-height:42px; } .dr-link .btn { min-height:42px; }
  .dr-row .tx b { display:block; font-size:0.88rem; overflow-wrap:anywhere; }
  .dr-row .tx small { display:block; color:var(--text-muted); font-size:0.74rem; overflow-wrap:anywhere; }
  .dr-row .more { display:none; font-size:0.82rem; line-height:1.55; margin-top:6px; white-space:pre-wrap; overflow-wrap:anywhere; }
  .dr-row.open .more { display:block; }
  @media (max-width: 520px) { .dr-drop { padding:22px 12px; } .dr-progs, .dr-cust { margin-left:0; } }
`

// (v1.0.2761) เปิดเมนูอื่นตอนยังอ่านไม่ครบ → จำไฟล์ที่เหลือไว้ในหน่วยความจำ (ไม่ส่งไปไหน) กลับมาหน้านี้อ่านต่อให้เอง
let unfinished = null // { key: ผู้ใช้ + ลูกค้าที่ผูกไว้, get: () => รายการ }
const leftOver = x => x.file && (x.status === 'wait' || (x.status === 'error' && x.net))

// (v1.0.2841) หนังสือแจ้งผลไฟแนนซ์ของลูกค้าที่ไม่มีใบยื่นในแอป แต่มีใบจองเปิดอยู่ → ลงผลในใบจอง
async function finFromBooking(fin, c, saved, today) {
  const fp = finPlanFromBooking(fin, c, await listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000), { today })
  if (!fp) return false
  const d = finResultDone(fp, c), fb = await syncFinBooking({ ...fp.app, ...fp.data }, fp.data.status, c)
  if (fb) saved.finResult = { booking: fb.undo }
  saved.lines.push(`${esc(d.line)} <a data-go="/crm/bookings?id=${esc(fp.app.bookingId)}">เปิดใบจอง</a>`)
  if (fb) saved.lines.push(esc(fb.line))
  if (d.copy) saved.finCopy = d.copy
  const fu = finResultFollowup(fp, c, { today })
  if (fu) { try { saved.finFollowupId = await createDoc('followups', { ...fu, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push(`📅 นัดโทรวันนี้ให้${fu.salesperson ? ` ${esc(fu.salesperson)} ` : ''}แล้ว (ขึ้นในงานวันนี้) <a data-go="/crm/my-day">งานวันนี้</a>`) } catch { /* ผลลงใบจองแล้ว */ } }
  return true
}
// (v1.0.2840) ยกเลิกสลิป: เอาออกเฉพาะใบนี้ ไม่ย้อนสลิปอื่นที่ตามมาหรือที่การเงินยืนยันแล้ว
async function undoSlip(u) {
  try {
    const b = u.slip ? await bookingNow(u.id) : null, patch = removeSlipPatch(b, u.slip, u.before) // (v1.0.2851) ใบเดิมถูกลบ/ย้ายเงินแล้ว → ใบที่สลิปย้ายไป
    if (patch) await updateDocData('bookings', b?.id || u.id, patch)
  } catch { /* ข้าม */ }
}

export default async function DocReaderPage(container) {
  const myGen = container.__routerGen
  const alive = () => container.__routerGen === myGen && container.isConnected
  const today = todayBangkok()
  const isManager = isManagerRole()
  // (v1.0.2970) บันทึกแล้วถามต่อได้เลย 1 ปุ่ม (คำถามเดียวกับใน LINE) · มีปุ่มขั้นต่อไปของลูกค้าคนนั้นแล้ว = ไม่ต้องถามซ้ำ
  // (v1.0.2971) ข้อกังวลในแชต → ทำอะไรต่อได้ (พิมพ์คำสั่งในช่อง LAMI ได้เลย)
  const worryHtml = it => {
    const c = (customers || []).find(x => x.id === it.custId), wl = chatWorryLines(it.res?.chat, { name: c ? c.firstName || c.name || '' : '', model: c?.interestedModel, vehicles: getVehicles() })
    return wl.length ? `<div style="margin-top:6px"><b>🧭 ตอบข้อกังวลได้เลย</b> <small>(พิมพ์คำสั่งในช่อง LAMI ได้)</small><br>${wl.map(x => esc(x).replace(/\n/g, '<br>')).join('<br>')}</div>` : ''
  }
  const nextAskOf = it => { const s = it?.saved; if (!s || s.failed?.length) return null; const busy = s.quoteNext || s.finNew || s.finRetry || s.bookQuote || s.bookPre || s.other; return docNextAsk(it.res?.category, busy ? '' : s.customerName, { boss: isManager }) }
  const isSales = (getState('role') || getState('user')?.role) === 'sales'
  let seeCust = () => !isSales // ช่องค้นหาลูกค้าเอง: เซลส์เห็นเฉพาะของตัวเอง
  if (isSales) sellerView().then(see => { seeCust = c => see(c.assignedTo, c) }).catch(() => {})
  const canSyncSheet = ['owner', 'admin'].includes(getState('role') || getState('user')?.role) || isProgramOwner()
  const me = myName()
  let auto = lsGet(AUTO_KEY, '1') === '1'
  let merge = lsGet(MERGE_KEY, '0') === '1'
  let items = [] // { id, name, kind, status: wait|read|done|error, res, plan, err, saved, hist, cust }
  let seq = 0
  let running = 0, saveChain = Promise.resolve()
  const READ_CONC = 2
  const pdfPass = new Set(); let lockChain = Promise.resolve()
  let customers = null
  let staffList = null // (v1.0.2531) ผู้จัดการเลือกเซลส์ผู้ดูแลลีดจากใบลงทะเบียน
  if (isManagerRole()) listLive('staff', companyScopeFilters(), 'firstName', 'asc', 1000).then(r => { staffList = staffChoices(r) }).catch(() => { staffList = [] })
  let finApps = null
  let history = []
  let histCat = 'all'
  // (v1.0.2506) เปิดจากแฟ้มลูกค้า (?customer=id) → ทุกไฟล์ผูกกับลูกค้าคนนี้
  let forcedCust = null
  const forcedId = new URLSearchParams(location.search || '').get('customer') || ''
  let openId = new URLSearchParams(location.search || '').get('open') || ''
  // (v1.0.2649) เปิดจากใบจองที่ยังไม่ผูกแฟ้มลูกค้า → หาลูกค้าจากเบอร์ (ต้องเจอคนเดียว)
  const forcedPhone = String(new URLSearchParams(location.search || '').get('phone') || '').replace(/\D/g, '').slice(-9)
  // (v1.0.2645) ชื่อโชว์รูมเรา → AI แยกใบเสนอของเราเอง (ทำนอกแอป) ออกจากใบเสนอร้านอื่น
  let shopName = ''
  // (v1.0.2646) ใบลงทะเบียนที่บูธ → ผูกลีดกับงาน/บูธที่จัดอยู่ (นับผลงานบูธได้) · เลือกงานที่ตัวเองอยู่บูธวันนี้ไว้ให้
  let leadEvents = []
  listLive('marketing_events', [], 'startDate', 'desc', 60).then(r => { leadEvents = eventsForLeadTag(r, today).slice(0, 4) }).catch(() => {})
  // (v1.0.2687) ยี่ห้อที่เรามีแคมเปญ → โปสเตอร์ยี่ห้ออื่น = โปรของคู่แข่ง (ไม่เข้าศูนย์แคมเปญ)
  let ourBrands = []
  listLive('sales_programs', companyScopeFilters(), 'dateFrom', 'desc', 500).then(r => { ourBrands = ourBrandsFrom(r) }).catch(() => {})
  listLive('company_profile', [], 'createdAt', 'asc', 10).then(r => { const d = (r || []).find(x => x && !x.deleted); shopName = String(d?.nameTh || d?.name || '').trim() }).catch(() => {})
  const leadEvOf = it => it.leadEv ?? (leadEvents.find(e => onBoothToday(e, me, today)) || (leadEvents.length === 1 ? leadEvents[0] : null))?.id ?? ''
  // (v1.0.2744) ใบจองใช้เทียบตอนอ่าน (ใบจอง/ใบส่งมอบ/ตารางส่งมอบ/รถที่เราขายเอง/ใบแจ้งรถเข้า) — โหลดครั้งเดียวต่อ 2 นาที ไม่โหลด 3,000 ใบทุกไฟล์
  let bkCache = null
  const bookingsCached = () => {
    if (!bkCache || Date.now() - bkCache.at > 120000) bkCache = { at: Date.now(), p: listLive('bookings', companyScopeFilters(), 'bookingDate', 'desc', 3000).catch(() => { bkCache = null; return [] }) }
    return bkCache.p
  }
  // (v1.0.2921) เอกสารนี้ควรทำใบเสนอราคาต่อไหม → { kind, label, prefill } หรือ null
  async function quoteNextFor(res, custId, tis = null) {
    const c = (customers || []).find(x => x.id === custId) || await readFresh(() => readDoc('customers', custId))
    const [quotes, tradeIns, bks] = await Promise.all([listLive('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500), tis || listLive('trade_ins', companyScopeFilters(), 'date', 'desc', 500), bookingsCached()])
    return docQuoteNext(res, c, { quotes, tradeIns, booked: !!openBookingOf({ customerId: custId, phone: c?.phone }, bks), today })
  }
  function goQuote(q) {
    if (q?.kind === 'open') return navigate('/crm/quotation?open=' + encodeURIComponent(q.id))
    if (q) { try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify(q.prefill)) } catch { /* เปิดฟอร์มเปล่า */ } }
    navigate('/crm/quotation')
  }
  const seenHash = new Map() // hash → item ที่อ่านในรอบนี้แล้ว

  container.innerHTML = `<div class="page-content animate-slide fx-page"><style>${CSS}</style>
    <section class="fx-hero fx-compact"><div class="page-header"><div><div class="page-title">📥 โยนเอกสารให้ AI</div>
      <div class="page-subtitle">โยนรูป PDF Excel Word หรือเสียงคุยลูกค้า เข้ามา AI อ่าน สรุป และเก็บให้เอง — แคมเปญ ดอกเบี้ย เอกสารลูกค้า สลิป ผลไฟแนนซ์ กรมธรรม์ ใช้ต่อได้ทันที</div></div></div></section>
    <div class="dr-drop" id="dr-drop" tabindex="0" role="button" aria-label="เลือกไฟล์ให้ AI อ่าน">
      <div class="dr-big">📥</div><b>แตะเพื่อเลือกไฟล์ หรือลากไฟล์มาวางตรงนี้</b>
      <small>รูป · PDF · Excel · Word · PowerPoint · อีเมล · 🎙 เสียงคุยลูกค้า · 🎬 วิดีโอ · .zip ทั้งโฟลเดอร์<br>เลือกหลายไฟล์พร้อมกันได้ · กด Ctrl+V วางรูปที่ก๊อปไว้ก็ได้</small>
      <input type="file" id="dr-file" multiple accept="${ACCEPT}" hidden>
    </div>
    <details class="dr-what"><summary>📖 AI อ่านอะไรได้บ้าง แล้วเก็บไว้ที่ไหน</summary><ul>${Object.entries(DOC_CATEGORIES).filter(([k]) => k !== 'other').map(([, v]) => `<li><span>${v.icon} ${esc(v.label)}</span><small>→ ${esc(v.to)}</small></li>`).join('')}</ul></details>
    <div class="dr-forced" id="dr-forced" hidden></div>
    <div class="dr-tools" data-wrap>
      <label><input type="checkbox" id="dr-auto" ${auto ? 'checked' : ''}> ⚡ อ่านเสร็จแล้วบันทึกให้เลย</label>
      <label title="ถ่ายเอกสารหลายหน้าเป็นหลายรูป — เลือกพร้อมกันแล้ว AI อ่านเป็นฉบับเดียว"><input type="checkbox" id="dr-merge" ${merge ? 'checked' : ''}> 📑 หลายรูปที่เลือกพร้อมกัน = เอกสารเดียว</label>
      <button class="btn btn-secondary btn-sm" id="dr-cam" type="button">📷 ถ่ายรูปเอกสาร</button>
      <button class="btn btn-secondary btn-sm" id="dr-rec" type="button" title="อัดเสียงคุยกับลูกค้า (ขออนุญาตลูกค้าก่อน) ครั้งละไม่เกิน 7 นาที แล้ว AI สรุปเข้าแฟ้มลูกค้า">🎙 อัดเสียงคุยลูกค้า</button>
      <button class="btn btn-secondary btn-sm" id="dr-paste-btn" type="button">📋 วางข้อความแทน</button>
      <button class="btn btn-secondary btn-sm" id="dr-vid" type="button" title="ถ่ายวิดีโอรถรอบคัน (รถเทิร์น) — แอปดึงภาพให้ AI ดูสภาพรถ">🎬 ถ่ายวิดีโอรถ</button>
      <input type="file" id="dr-cam-in" accept="image/*" capture="environment" hidden>
      <input type="file" id="dr-vid-in" accept="video/*" capture="environment" hidden>
    </div>
    <div class="dr-tray" id="dr-tray" hidden></div>
    <div class="dr-paste" id="dr-paste" hidden>
      <textarea class="input" id="dr-paste-text" placeholder="วางข้อความประกาศ/ตารางที่ก๊อปจาก LINE หรืออีเมล"></textarea>
      <div class="dr-paste-row"><input class="input" id="dr-paste-name" placeholder="ตั้งชื่อ (ไม่ใส่ก็ได้)"><button class="btn btn-primary btn-sm" id="dr-paste-go" type="button">✨ ให้ AI อ่าน</button></div>
    </div>
    <div class="dr-acts" id="dr-bulk" style="margin:8px 0;display:none"></div>
    <div id="dr-ok" hidden></div>
    <div id="dr-list"></div>
    <div id="dr-work" hidden></div>
    <div id="dr-rivals" hidden></div>
    <div class="dr-hist"><h3>📚 เอกสารที่ AI อ่านแล้ว</h3><input class="input" id="dr-q" type="search" placeholder="🔍 ค้นเอกสาร เช่น ชื่อลูกค้า รุ่นรถ ไฟแนนซ์ ดอกเบี้ย" aria-label="ค้นเอกสารที่อ่านแล้ว" style="width:100%;margin:0 0 8px"><div class="dr-chips" id="dr-chips"></div><div class="dr-card" id="dr-hist"><div class="empty-desc">⏳ กำลังโหลด...</div></div></div>
  </div>`
  const $ = s => container.querySelector(s)

  // ── รับไฟล์ ──
  const drop = $('#dr-drop'), input = $('#dr-file')
  drop.addEventListener('click', e => { if (e.target !== input) input.click() })
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click() } })
  input.addEventListener('change', () => { addFiles([...input.files]); input.value = '' })
  ;['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over') }))
  ;['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over') }))
  drop.addEventListener('drop', e => addFiles([...(e.dataTransfer?.files || [])]))
  const onPaste = e => {
    if (!alive()) { document.removeEventListener('paste', onPaste); return }
    if (e.target?.closest?.('textarea, input')) return
    const files = [...(e.clipboardData?.files || [])]
    if (files.length) { e.preventDefault(); addFiles(files.map((f, i) => f.name && f.name !== 'image.png' ? f : new File([f], `รูปที่วาง-${Date.now()}-${i + 1}.png`, { type: f.type || 'image/png' }))) }
  }
  document.addEventListener('paste', onPaste)
  $('#dr-auto').addEventListener('change', e => { auto = e.target.checked; lsSet(AUTO_KEY, auto ? '1' : '0') })
  $('#dr-merge').addEventListener('change', e => { merge = e.target.checked; lsSet(MERGE_KEY, merge ? '1' : '0') })
  // (v1.0.2660) 🎙 อัดเสียงคุยกับลูกค้า → กดอีกครั้งเพื่อหยุด → เข้าคิวให้ AI ฟังสรุป (ไม่เก็บไฟล์เสียง)
  let rec = null, recTimer = 0
  const recBtn = $('#dr-rec')
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) recBtn.hidden = true
  recBtn.addEventListener('click', async () => {
    if (rec) { rec.stop(); return }
    let stream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch { showToast('เปิดไมค์ไม่ได้ — อนุญาตไมโครโฟนในเบราว์เซอร์ก่อน', 'warning'); return }
    const chunks = [], t0 = Date.now()
    rec = new MediaRecorder(stream)
    rec.ondataavailable = e => { if (e.data?.size) chunks.push(e.data) }
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop()); clearInterval(recTimer); rec = null
      recBtn.textContent = '🎙 อัดเสียงคุยลูกค้า'; recBtn.classList.remove('btn-danger')
      if (!alive() || !chunks.length || Date.now() - t0 < 1500) return
      const type = chunks[0].type || 'audio/webm', ext = /mp4|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm'
      const d = new Date(), hhmm = `${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`
      addFiles([new File(chunks, `อัดเสียงคุยลูกค้า-${hhmm}.${ext}`, { type: type.startsWith('audio/') ? type : 'audio/webm' })])
    }
    rec.start(1000)
    showToast('🔴 กำลังอัดเสียง — แจ้งลูกค้าก่อนว่าอัดไว้ให้ AI สรุปงาน (ไม่เก็บไฟล์เสียง) · กดปุ่มอีกครั้งเพื่อหยุด', 'info')
    recBtn.classList.add('btn-danger')
    const tick = () => { const s = Math.round((Date.now() - t0) / 1000); recBtn.textContent = `⏹ หยุดอัด ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} / 7:00`; if (s >= 420 && rec) rec.stop() } // AI ฟังได้ ~7 นาทีต่อครั้ง (ไฟล์ส่งได้ไม่เกิน 7MB) — ยาวกว่านั้นอัดเป็นช่วงๆ
    tick(); recTimer = setInterval(() => { if (!alive() && rec) { rec.stop(); return } tick() }, 1000)
  })
  // (v1.0.2668) เปิดจากแฟ้มลูกค้า ปุ่ม 🎙 อัดเสียงคุย (?rec=1) → เริ่มอัดเลย
  // (v1.0.2693) แชร์รูป/ไฟล์จากแอปอื่นในมือถือ (แกลเลอรี LINE ไฟล์) → service worker เก็บไว้ → อ่านเลย แล้วลบทิ้ง
  if (new URLSearchParams(location.search || '').get('shared') && typeof caches !== 'undefined') {
    ;(async () => {
      try {
        const c = await caches.open('lamom-share')
        const keys = await c.keys()
        const files = []
        for (const k of keys) {
          const r = await c.match(k)
          if (!r) continue
          if (Date.now() - Number(r.headers.get('x-at') || 0) < 30 * 60000) files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'ไฟล์'), { type: r.headers.get('content-type') || '' }))
        }
        await caches.delete('lamom-share')
        try { history.replaceState(history.state, '', location.pathname + location.search.replace(/([?&])shared=\d+&?/, '$1').replace(/[?&]$/, '')) } catch {}
        if (alive() && files.length) { showToast(`📲 รับไฟล์ที่แชร์มา ${files.length} ไฟล์ — AI กำลังอ่าน`, 'success'); addFiles(files) }
      } catch { /* ไม่มีไฟล์ */ }
    })()
  }
  if (new URLSearchParams(location.search || '').get('rec') === '1' && !recBtn.hidden) setTimeout(() => { if (alive() && !rec) recBtn.click() }, 300)
  // (v1.0.2636) 📷 ถ่ายรูปเอกสารจากกล้องมือถือ · ติ๊ก 📑 ไว้ = ถ่ายทีละหน้าเก็บในถาด แล้วกด ✨ อ่านรวม ครั้งเดียว
  let tray = []
  const camIn = $('#dr-cam-in')
  $('#dr-cam').addEventListener('click', () => camIn.click())
  // (v1.0.2743) 🎬 ถ่ายวิดีโอรถรอบคัน → อ่านเป็นภาพนิ่ง (ในแฟ้มลูกค้า = เข้ารถเทิร์นของคนนั้น)
  const vidIn = $('#dr-vid-in')
  $('#dr-vid').addEventListener('click', () => vidIn.click())
  vidIn.addEventListener('change', () => { const f = vidIn.files?.[0]; vidIn.value = ''; if (f) addFiles([new File([f], f.name && !/^video\./i.test(f.name) ? f.name : 'วิดีโอรถ.mp4', { type: f.type || 'video/mp4' })]) })
  camIn.addEventListener('change', () => {
    const f = camIn.files?.[0]; camIn.value = ''
    if (!f) return
    const named = new File([f], f.name && !/^image\.(?:jpe?g|png)$/i.test(f.name) ? f.name : `ถ่ายเอกสาร-${tray.length + 1}.jpg`, { type: f.type || 'image/jpeg' })
    if (!merge) { addFiles([named]); return }
    tray.push(named); renderTray()
  })
  function renderTray() {
    const box = $('#dr-tray')
    tray.forEach(f => { if (!f._url) f._url = URL.createObjectURL(f) })
    box.hidden = !tray.length
    if (!tray.length) { box.innerHTML = ''; return }
    box.innerHTML = `<b>📑 ถ่ายไว้ ${tray.length} หน้า${tray.length >= 6 ? ' (ครบ 6 หน้าต่อครั้งแล้ว)' : ''}</b>${tray.map(f => `<img src="${esc(f._url)}" alt="">`).join('')}
      ${tray.length < 6 ? '<button class="btn btn-secondary btn-sm" type="button" data-tray="more">📷 ถ่ายหน้าถัดไป</button>' : ''}<button class="btn btn-primary btn-sm" type="button" data-tray="go">✨ อ่านรวม ${tray.length} หน้า</button><button class="btn btn-ghost btn-sm" type="button" data-tray="clear">✕ ทิ้ง</button>`
    box.querySelectorAll('[data-tray]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.tray
      if (a === 'more') camIn.click()
      else { const list = tray; tray = []; list.forEach(f => f._url && URL.revokeObjectURL(f._url)); renderTray(); if (a === 'go') addFiles(list) }
    }))
  }
  $('#dr-paste-btn').addEventListener('click', () => { const p = $('#dr-paste'); p.hidden = !p.hidden; if (!p.hidden) $('#dr-paste-text').focus() })
  $('#dr-paste-go').addEventListener('click', () => {
    const text = $('#dr-paste-text').value.trim()
    if (text.length < 10) { showToast('❗ วางข้อความก่อน (อย่างน้อยสักประโยค)', 'error'); return }
    items.unshift({ id: ++seq, name: $('#dr-paste-name').value.trim() || `ข้อความที่วาง ${formatDateTime(new Date())}`, kind: 'paste', text: text.slice(0, MAX_TEXT_CHARS), status: 'wait' })
    $('#dr-paste-text').value = ''; $('#dr-paste-name').value = ''
    renderList(); pump()
  })

  // (v1.0.2654) .zip → แตกไฟล์ข้างในแล้วอ่านทีละไฟล์ (ไฟล์ที่อ่านไม่ได้ข้ามไป)
  async function expandZips(files) {
    const out = []
    for (const f of files) {
      if (!isZipFile(f)) { out.push(f); continue }
      try {
        const { files: inner, skipped } = await zipDocFiles(await f.arrayBuffer())
        inner.forEach(x => out.push(new File([x.bytes], x.name, { type: '' })))
        showToast(`🗜️ ${f.name}: แตกได้ ${inner.length} ไฟล์${skipped > 0 ? ` · ข้าม ${skipped} ไฟล์ที่อ่านไม่ได้/เกินจำนวน` : ''}`, inner.length ? 'info' : 'warning')
      } catch (e) { showToast(`🗜️ ${f.name}: เปิดไฟล์ zip ไม่ได้ (${e?.message || 'ไฟล์เสีย'})`, 'error') }
    }
    return out
  }
  // (v1.0.2702) 📧 อีเมล .eml → เนื้อความ (อ่านเป็นข้อความ) + ไฟล์แนบแต่ละไฟล์ (โลโก้ในลายเซ็นข้าม)
  async function expandEmls(files) {
    const out = []
    for (const f of files) {
      if (!isEmlFile(f)) { out.push(f); continue }
      try {
        const m = parseEml(await f.arrayBuffer())
        const subj = (m.subject || f.name.replace(/\.(eml|msg)$/i, '')).replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60).trim().replace(/\.+$/, '')
        const bodyLen = m.text.replace(/^(?:หัวเรื่อง|จาก|วันที่ส่ง|ไฟล์แนบ):.*$/gm, '').trim().length
        if (bodyLen >= 20) out.push(new File([m.text], `📧 ${subj || 'อีเมล'}.txt`, { type: 'text/plain' }))
        const att = m.files.filter(x => fileKind({ name: x.name, type: x.type }) !== 'unknown' || /\.zip$/i.test(x.name))
        att.forEach(x => out.push(new File([x.bytes], x.name, { type: x.type || '' })))
        const skip = m.files.length - att.length
        showToast(`📧 ${subj || f.name}: ${bodyLen >= 20 ? 'เนื้อความ' : ''}${bodyLen >= 20 && att.length ? ' + ' : ''}${att.length ? `ไฟล์แนบ ${att.length} ไฟล์` : ''}${!att.length && bodyLen < 20 ? 'ไม่มีอะไรให้อ่าน' : ''}${skip > 0 ? ` · ข้าม ${skip} ไฟล์ที่อ่านไม่ได้` : ''}`, att.length || bodyLen >= 20 ? 'info' : 'warning')
      } catch (e) { showToast(`📧 ${f.name}: เปิดไฟล์อีเมลไม่ได้ (${e?.message || 'ไฟล์เสีย'})`, 'error') }
    }
    return out
  }
  const MAX_PICK = 100 // (v1.0.2761) เดิม 20 — ตอนนี้คิวพักเองเมื่อ AI จำกัดจำนวนครั้ง/นาที จึงโยนทั้งกองได้
  function addFiles(files) {
    if (!files.length) return
    if (files.some(isEmlFile)) { expandEmls(files).then(list => { if (alive() && list.length) addFiles(list) }); return }
    if (files.some(isZipFile)) { expandZips(files).then(list => { if (alive() && list.length) addFiles(list) }); return }
    const groups = mergeImageGroups(files.slice(0, MAX_PICK), merge, fileKind)
    for (const g of groups) {
      const f = g.files[0]
      const it = { id: ++seq, name: mergedName(g.files), kind: fileKind(f), file: f, status: 'wait', ...(g.files.length > 1 ? { files: g.files } : {}) }
      // (v1.0.2627) PDF ใหญ่เกิน → แบ่งเป็นช่วงหน้าแล้วอ่านทีละช่วง (แทนการปฏิเสธ)
      if (it.kind === 'pdf' && f.size > MAX_INLINE_BYTES) { it.status = 'split'; splitBig(it) }
      items.unshift(it)
    }
    if (files.length > MAX_PICK) showToast(`รับครั้งละ ${MAX_PICK} ไฟล์ — อีก ${files.length - MAX_PICK} ไฟล์ท้ายโยนเข้ามาใหม่อีกรอบนะครับ`, 'warning', 8000)
    renderList(); pump()
  }
  async function splitBig(it) {
    try {
      // ไฟล์ล็อกรหัสแบ่งหน้าไม่ได้ → ไปทางถามรหัส (แปลงเป็นภาพ+ตัวหนังสือในเครื่อง)
      if ((await import('../../utils/pdfLock.js')).isEncryptedPdf(await it.file.arrayBuffer())) { it.locked = true; it.status = 'wait'; renderList(); pump(); return }
      const { splitPdf, partName } = await import('../../utils/pdfSplit.js')
      const { parts, total, rest } = await splitPdf(await it.file.arrayBuffer(), MAX_INLINE_BYTES)
      const at = items.indexOf(it)
      if (at < 0) return
      const made = parts.map(p => ({ id: ++seq, name: partName(it.name, p), grp: it.id, grpN: parts.length + (rest ? 1 : 0), kind: 'pdf', file: new File([p.bytes], partName(it.name, p).replace(/[\\/:*?"<>|]/g, '-') + '.pdf', { type: 'application/pdf' }), status: p.tooBig ? 'error' : 'wait', ...(p.tooBig ? { err: `หน้า ${p.from} ใหญ่เกิน ${Math.round(MAX_INLINE_BYTES / 1048576)}MB (รูปความละเอียดสูงมาก) — ถ่ายรูปหน้านี้โยนเข้ามาแทน` } : {}) }))
      items.splice(at, 1, ...made.reverse())
      showToast(`📄 ${it.name} ใหญ่ ${(it.file.size / 1048576).toFixed(1)}MB — แบ่งอ่าน ${parts.length} ช่วง (${total} หน้า)${rest ? ` · อีก ${rest} หน้าท้ายยังไม่อ่าน โยนแยกเข้ามาได้` : ''}`, 'info')
    } catch (e) {
      it.status = 'error'; it.err = `PDF ใหญ่เกิน 7MB และแบ่งหน้าไม่ได้ (${e?.message || 'ไฟล์อาจล็อกไว้'}) — แยกเฉพาะหน้าที่ต้องการ หรือถ่ายรูปหน้าสำคัญโยนเข้ามาแทน`
    }
    renderList(); pump()
  }

  // ── แปลงไฟล์ → สิ่งที่ AI อ่านได้ ──
  async function prepare(it) {
    let heic = null
    // (v1.0.2765) ดูเนื้อไฟล์จริง — นามสกุลผิด/ไม่มีนามสกุล ก็อ่านได้
    if (it.file && !it.files && !['audio', 'video'].includes(it.kind)) {
      const { realKind } = await import('../../utils/fileSniff.js')
      const real = realKind(it.kind, await it.file.arrayBuffer())
      if (real.problem) throw new Error(real.problem)
      it.kind = real.kind; heic = real.heic ?? null
    }
    const bad = unsupportedReason(it.kind, it.name)
    if (bad) throw new Error(bad)
    if (it.kind === 'paste') return { text: it.text }
    const f = it.file
    if (it.files) {
      // (v1.0.2629) หลายรูป = เอกสารเดียว → ย่อแต่ละหน้าให้รวมกันไม่เกินที่ AI รับได้
      const big = it.files.length > 3
      const pages = []
      for (const g of it.files) {
        if (/heic|heif/i.test(g.type + g.name)) { pages.push({ mimeType: 'image/heic', data: await toBase64(g) }); continue } // (v1.0.2766) เบราว์เซอร์ย่อ HEIC ไม่ได้ แต่ AI อ่านได้ → ส่งตรง
        pages.push({ mimeType: 'image/jpeg', data: await imageToJpegBase64(g, big ? 1600 : 2000, big ? 0.8 : 0.85) })
      }
      const bytes = pages.reduce((n, p) => n + p.data.length * 0.75, 0)
      if (bytes > MAX_INLINE_BYTES) throw new Error(`รวม ${pages.length} รูปแล้วใหญ่เกิน ${Math.round(MAX_INLINE_BYTES / 1048576)}MB — แบ่งเลือกทีละ 3–4 รูป`)
      return { files: pages }
    }
    if (it.kind === 'image') {
      if (heic ?? /heic|heif/i.test(f.type + f.name)) {
        if (f.size > MAX_INLINE_BYTES) throw new Error('รูปใหญ่เกิน 7MB')
        return { file: { mimeType: /hei[cf]/i.test(f.type) ? f.type : 'image/heic', data: await toBase64(f) } }
      }
      return { file: { mimeType: 'image/jpeg', data: await imageToJpegBase64(f, 2200, 0.85) } }
    }
    if (it.kind === 'tiff') { // (v1.0.2889) ไฟล์สแกนหลายหน้า
      const { tiffPages } = await import('../../utils/tiffPages.js')
      const { pages, total } = await tiffPages(await f.arrayBuffer(), MAX_INLINE_BYTES)
      if (total > pages.length) showToast(`📄 ${it.name} มี ${total} หน้า — อ่าน ${pages.length} หน้าแรก`, 'info')
      return { files: pages, onlyFirst: total > pages.length }
    }
    if (it.kind === 'audio') return { file: await audioInput(it, f) }
    // (v1.0.2740) 🎬 วิดีโอ → ภาพนิ่ง 6 ภาพเรียงตามเวลา (ดึงในเครื่อง ไม่ส่งวิดีโอขึ้นที่ไหน)
    if (it.kind === 'video') {
      const { videoFrames } = await import('../../utils/videoFrames.js')
      const { frames, duration } = await videoFrames(f)
      it.videoInfo = { n: frames.length, sec: Math.round(duration) }
      return { files: frames.map(({ mimeType, data }) => ({ mimeType, data })) }
    }
    if (it.kind === 'pdf') {
      if (f.size > MAX_INLINE_BYTES && !it.locked) throw new Error(`PDF ใหญ่เกิน 7MB (ไฟล์นี้ ${(f.size / 1048576).toFixed(1)}MB) — แยกเฉพาะหน้าที่ต้องการ หรือถ่ายรูปหน้าสำคัญโยนเข้ามาแทน`)
      // (v1.0.2764) 🔒 สเตทเมนต์/กรมธรรม์ที่ล็อกรหัส → ถามรหัส (จำไว้ใช้กับไฟล์ถัดไปในหน้านี้) เปิดในเครื่องแล้วส่งอ่าน
      const { isEncryptedPdf, readLockedPdf } = await import('../../utils/pdfLock.js')
      const buf = await f.arrayBuffer()
      if (isEncryptedPdf(buf)) {
        const open = () => readLockedPdf(buf, { known: pdfPass, maxBytes: MAX_INLINE_BYTES, ask: wrong => promptDialog({ title: '🔒 PDF นี้ล็อกรหัส', label: `${wrong ? '<b>❌ รหัสไม่ถูก ลองใหม่</b><br>' : ''}${esc(it.name)}<br>มักเป็นวันเกิดลูกค้า เช่น 12052530 หรือเลขท้ายบัตรประชาชน (ระบบไม่บันทึกรหัส)`, placeholder: 'รหัสเปิดไฟล์', confirmText: '🔓 เปิดอ่าน' }) })
        const r = await (lockChain = lockChain.then(open, open)) // ทีละไฟล์ — ไม่ให้กล่องถามรหัสซ้อนกัน
        if (!r.text && !r.files.length) throw new Error('เปิด PDF ได้แต่ไม่พบเนื้อหา')
        it.lockCut = r.cut
        return { ...(r.files.length ? { files: r.files } : {}), text: r.text.slice(0, MAX_TEXT_CHARS) }
      }
      return { file: { mimeType: 'application/pdf', data: await toBase64(f) } }
    }
    if (it.kind === 'excel') {
      const mod = await import('exceljs'); const ExcelJS = mod.default || mod
      const wb = new ExcelJS.Workbook(), buf = await f.arrayBuffer()
      let text = ''
      try {
        await wb.xlsx.load(buf)
        const sheets = wb.worksheets.map(ws => { const rows = []; ws.eachRow({ includeEmpty: false }, r => { rows.push((r.values || []).slice(1)) }); return { name: ws.name, rows } })
        text = sheetsToText(sheets, MAX_TEXT_CHARS * 8)
      } catch {
        // (v1.0.2789) ไฟล์จาก WPS/ระบบบัญชีบางตัว exceljs เปิดไม่ได้ → ใช้ตัวอ่านของเราเอง (ตัวเดียวกับ LINE)
        try { text = await xlsxText(buf, MAX_TEXT_CHARS * 8) } catch { throw new Error('ไฟล์ Excel นี้เสียหรือดาวน์โหลดไม่ครบ — ดาวน์โหลดใหม่ หรือเปิดใน Excel แล้วบันทึกอีกครั้ง') }
      }
      if (isBookingSheetText(text)) return { bookingSheet: true } // (v1.0.2784) ไฟล์ Sheet ใบจองทั้งร้าน → ไม่ส่ง AI พาไปซิงก์
      if (officeTextThin(text)) { const files = await embeddedPics(buf, 'excel'); if (files.length) return { text: String(text || '').trim() || `(Excel ที่เนื้อหาเป็นรูป ${files.length} รูป)`, files } }
      if (!text) throw new Error('ไฟล์ Excel นี้ไม่มีข้อมูล')
      return { text: splitLong(it, text) }
    }
    if (it.kind === 'xls' || it.kind === 'doc') { const t = needText(await legacyOfficeText(it.kind, await f.arrayBuffer())); return isBookingSheetText(t) ? { bookingSheet: true } : { text: t } } // (v1.0.2626)
    if (it.kind === 'word' || it.kind === 'pptx') {
      const buf = await f.arrayBuffer()
      const text = (await (it.kind === 'word' ? docxText(buf) : pptxText(buf))).slice(0, MAX_TEXT_CHARS)
      // (v1.0.2653) ข้อความน้อย = น่าจะเป็นโปสเตอร์/ตารางที่เป็นรูป → ส่งรูปที่ฝังไว้ให้ AI ดูด้วย
      const files = officeTextThin(text) ? await embeddedPics(buf, it.kind) : []
      if (!files.length) return { text: needText(text) }
      return { text: text.trim() ? text : `(${KIND_LABEL[it.kind]} ที่เนื้อหาเป็นรูป ${files.length} รูป)`, files }
    }
    // (v1.0.2788) ไฟล์ LibreOffice / Pages-Numbers-Keynote / รายชื่อ .vcf
    if (it.kind === 'odf') { const t = needText(await odfText(await f.arrayBuffer(), MAX_TEXT_CHARS * 8)); return isBookingSheetText(t) ? { bookingSheet: true } : { text: splitLong(it, t) } }
    if (it.kind === 'iwork') { const p = await iworkPreview(await f.arrayBuffer()); it.cut = true; return { file: { mimeType: p.type, data: await toBase64(new Blob([p.bytes], { type: p.type })) }, onlyFirst: true } }
    let raw = decodeText(await f.arrayBuffer()) // (v1.0.2890) CSV จาก Excel ไทย (Windows-874/UTF-16)
    if (/^\uFEFF?\s*BEGIN:VCARD/i.test(raw)) raw = vcfText(raw)
    if (isBookingSheetText(raw)) return { bookingSheet: true } // (v1.0.2793) ดาวน์โหลดเป็น .csv ก็ข้อมูลลูกค้าทั้งร้านเหมือนกัน
    if (hintFromText(raw)) return { text: needText(chatTail(raw)) } // (v1.0.2742) แชต LINE → ช่วงล่าสุด
    return { text: splitLong(it, needText(raw.slice(0, MAX_TEXT_CHARS * 8))) }
  }
  // (v1.0.2653) รูปที่ฝังในไฟล์ Office → JPEG ให้ AI ดู
  async function embeddedPics(buf, kind) {
    const files = []
    try {
      for (const g of await officeImages(buf, kind)) {
        const data = await imageToJpegBase64(new Blob([g.bytes], { type: g.mimeType }), 1600, 0.82).catch(() => '')
        if (data && files.reduce((n, x) => n + x.data.length * 0.75, 0) + data.length * 0.75 <= MAX_INLINE_BYTES) files.push({ mimeType: 'image/jpeg', data })
      }
    } catch { /* อ่านรูปไม่ได้ ใช้ข้อความอย่างเดียว */ }
    return files
  }
  // (v1.0.2656) ยาวเกิน → อ่านส่วนแรกในรายการนี้ ส่วนที่เหลือเพิ่มเป็นรายการ "(ส่วน 2/3)" … ต่อท้ายคิว
  function splitLong(it, text) {
    const parts = chunkText(text)
    if (parts.length <= 1) return text.slice(0, MAX_TEXT_CHARS)
    const n = parts.length, base = it.name
    it.split = true
    it.cutAll = parts.reduce((k, x) => k + x.length, 0) < text.length * 0.9
    it.name = `${base} (ส่วน 1/${n})`; it.grp = it.id; it.grpN = n
    const at = items.indexOf(it)
    const more = parts.slice(1).map((t, i) => ({ id: ++seq, name: `${base} (ส่วน ${i + 2}/${n})`, kind: 'paste', text: t, status: 'wait', grp: it.id, grpN: n, cut: it.cutAll }))
    if (at >= 0) items.splice(at, 0, ...more.reverse())
    renderList()
    showToast(`📄 ${base} ยาวมาก — แบ่งอ่าน ${n} ส่วน`, 'info')
    return parts[0]
  }
  // (v1.0.2660) 🎙 ไฟล์เสียง: mp3/wav/ogg/aac/flac เล็กพอ = ส่งตรง · อื่นๆ (m4a, webm, amr) หรือใหญ่ = แปลงเป็น WAV mono 8–16 kHz ในเครื่อง (ยาวมาก = ตัดเหลือส่วนแรก)
  async function audioInput(it, f) {
    const direct = audioDirectMime(f)
    if (direct && f.size <= MAX_INLINE_BYTES) return { mimeType: direct, data: await toBase64(f) }
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC || !window.OfflineAudioContext) throw new Error('เครื่องนี้แปลงไฟล์เสียงไม่ได้ — ลองเปิดใน Chrome หรือแปลงเป็น MP3 ก่อน')
    let decoded
    const ctx = new AC()
    try { decoded = await ctx.decodeAudioData((await f.arrayBuffer()).slice(0)) } catch { throw new Error('เปิดไฟล์เสียงนี้ไม่ได้ — ลองแปลงเป็น MP3 หรือ M4A แล้วโยนใหม่') } finally { ctx.close?.().catch?.(() => {}) }
    const plan = wavPlan(decoded.duration)
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(plan.sec * plan.rate)), plan.rate)
    const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start(0)
    const out = await off.startRendering()
    it.audioCut = plan.cut
    it.audioSec = Math.round(decoded.duration)
    return { mimeType: 'audio/wav', data: bytesB64(wavBytes(out.getChannelData(0), plan.rate)) }
  }
  const bytesB64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) }
  const needText = t => { if (!String(t).trim()) throw new Error('ไฟล์นี้ไม่มีตัวหนังสือ — ถ้าเป็นรูปสแกน ลองส่งเป็นรูปหรือ PDF แทน'); return t }
  const toBase64 = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('อ่านไฟล์ไม่ได้')); r.readAsDataURL(f) })

  // ── คิวอ่านทีละไฟล์ ──
  // (v1.0.2706) อ่านพร้อมกัน 2 ไฟล์ (โยนหลายไฟล์เสร็จเร็วขึ้นเกือบเท่าตัว) · ตอนบันทึกเข้าแอปยังทำทีละไฟล์ (กันติ๊กเอกสาร/แฟ้มเดียวกันชนกัน)
  function pump() {
    while (alive() && running < READ_CONC && items.some(x => x.status === 'wait')) {
      running++
      readLoop().finally(() => { running--; if (!alive()) noteLeft(); if (alive() && items.some(x => x.status === 'wait')) pump() })
    }
  }
  let leftNoted = false, mine = null
  function noteLeft() {
    const n = items.filter(leftOver).length
    if (leftNoted || !n || unfinished !== mine) return
    leftNoted = true
    showToast(`⏸ พักอ่านไว้ เหลือ ${n} ไฟล์ — กลับมาหน้าโยนเอกสาร ระบบอ่านต่อให้เอง`, 'info', 7000)
  }
  const saveSerial = fn => (saveChain = saveChain.then(fn, fn))
  async function readLoop() {
    {
      let it
      while (alive() && (it = items.slice().reverse().find(x => x.status === 'wait'))) {
        it.status = 'read'; it.again = 0; it.net = false; renderItem(it)
        try {
          if (!it.force && await checkDuplicate(it)) { if (alive()) renderItem(it); continue }
          const input_ = it.part && it.input ? it.input : await prepare(it)
          if (input_?.bookingSheet) { it.status = 'sheet'; if (alive()) renderItem(it); continue }
          it.input = input_ // (v1.0.2681) เก็บไว้ในเครื่องเพื่อ 💬 ถามต่อ (ไม่ส่งขึ้นที่ไหน หายเมื่อปิดหน้า)
          // (v1.0.2655) ไฟล์ยาวเกินที่ส่งให้ AI ได้ → บอกว่าอ่านแค่ส่วนแรก
          it.cut = it.lockCut || input_?.onlyFirst ? true : it.split ? !!it.cutAll : !!input_?.text && (input_.text.length >= MAX_TEXT_CHARS - 200 || input_.text.includes('ตัดส่วนที่เหลือ'))
          const hint = [it.catHint ? catHintText(it.catHint) : '', it.part ? partHint(it.part, DOC_CATEGORIES) : '', it.videoInfo ? `นี่คือภาพนิ่ง ${it.videoInfo.n} ภาพจากวิดีโอยาว ${it.videoInfo.sec} วินาที (เรียงตามเวลา) — ถ้าเป็นรถมือสอง/รถเทิร์นให้ดูสภาพรอบคัน หน้าปัด เลขไมล์ ถ้าเป็นเอกสาร/หน้าจอแชตให้อ่านรวมกันเป็นฉบับเดียว` : it.files ? pagesHint(it.files.length) : it.part ? '' : hintFromName(it.name), input_?.text ? hintFromText(input_.text) : '', forcedCust ? `ถ้าเป็นเอกสารลูกค้า เป็นของลูกค้าชื่อ ${customerFullName(forcedCust)}` : ''].filter(Boolean).join(' · ')
          // (v1.0.2756) เน็ตสะดุด/AI คนใช้เยอะ → ลองใหม่ให้เอง 2 ครั้งก่อนบอกว่าไม่สำเร็จ
          const table = !it.part && !it.catHint && !input_?.files && input_?.text ? leadTableFromText(input_.text, { fileName: it.name }) || carTableFromText(input_.text, { fileName: it.name }) || priceTableFromText(input_.text, { fileName: it.name }) : null // (v1.0.2876) รายชื่อยาว → อ่านจากตารางตรงๆ
          const raw = table ? JSON.stringify(table) : await withAiRetry(() => readDocumentAi({ ...input_, prompt: docReaderPrompt({ today, fileName: it.name, hint, shop: shopName, brands: ourBrands }) }), { stop: () => !alive() || !items.includes(it), onWait: (n, busy) => { it.again = busy ? 'busy' : n; if (alive()) renderItem(it) } })
          const parsed = parseDocReply(raw, { shop: shopName })
          if (parsed.unread) throw new Error(UNREAD_TEXT)
          if (it.part) delete parsed.others
          it.resRaw = null; it.linksOff = false; it.res = rivalPromoFix(parsed, ourBrands)
          it.res.programs = it.res.programs.map(normalizeProgram).filter(p => canSeeType(p.type, isManager))
          it.plan = defaultSavePlan(it.res)
          it.pick = new Set(it.res.programs.map((_, i) => i))
          await afterRead(it)
          it.status = 'done'
          await recordHistory(it)
          addParts(it)
          // เอกสารลูกค้าที่ยังไม่รู้ว่าเป็นใคร ไม่บันทึกเอง — รอเลือกลูกค้า/เพิ่มลูกค้าใหม่ก่อน
          // รายชื่อลายมือ (ใบลงทะเบียน) ให้ตรวจชื่อ/เบอร์ก่อนกดบันทึกเสมอ
          // (v1.0.2633) AI อ่านไม่จบ (คำตอบถูกตัด) → ให้คนตรวจก่อนกดบันทึกเอง
          if (auto && alive() && quickSaveOk(it)) await saveSerial(() => alive() && quickSaveOk(it) ? saveItem(it, { auto: true }) : null)
        } catch (err) {
          it.status = 'error'; it.net = isTransientAi(err); it.err = err?.message ? aiErrorText(err) : 'อ่านไม่สำเร็จ'
        }
        if (alive()) renderItem(it)
        refreshComm()
      }
    }
  }

  // (v1.0.2863) 📚 ไฟล์เดียวมีหลายเอกสาร → ฉบับที่เหลือเข้าคิวเป็นการ์ดของตัวเอง อ่านไฟล์เดิมเฉพาะฉบับนั้น แยกบันทึกคนละที่
  function addParts(it) {
    if (!it.res?.others?.length || it.part) return
    const mine = x => x.part && x.partOf === it.id
    items = items.filter(x => !mine(x) || x.saved || x.saving) // อ่านใหม่ → แทนที่ฉบับเดิมที่ยังไม่บันทึก
    const had = items.filter(mine).map(x => `${x.part.category}|${x.part.title}|${x.part.who}`)
    const more = it.res.others.filter(o => !had.includes(`${o.category}|${o.title}|${o.who}`))
      .map((o, i) => ({ id: ++seq, name: `${it.name} › ${partLabel(o, DOC_CATEGORIES)}`, kind: it.kind, file: it.file, files: it.files, text: it.text, input: it.input, videoInfo: it.videoInfo, part: o, partOf: it.id, hash: it.hash ? `${it.hash}#${i + 2}-${o.category}` : '', force: it.force, status: 'wait' }))
    if (!more.length || !alive()) return
    items.splice(items.indexOf(it) + 1, 0, ...more)
    renderList()
    showToast(othersLine(more, DOC_CATEGORIES), 'info', 6000)
  }
  // ฉบับย่อยที่ไม่มีชื่อ/ชื่อไม่ตรงใคร (สลิปที่คนอื่นโอนให้) → เสนอลูกค้าของฉบับหลักในไฟล์เดียวกัน
  const partMain = it => { const m = it.part ? items.find(x => x.id === it.partOf) : null; return m?.custId ? (customers || []).find(c => c.id === m.custId) || null : null }

  // ไฟล์เดิม (เนื้อหาเหมือนกันทุกไบต์) เคยอ่านแล้ว → ไม่ส่ง AI ซ้ำ ไม่บันทึกซ้ำ · กด 🔄 อ่านใหม่ได้
  // ข้อมูลประกอบหลัง AI อ่าน (เทียบโปร/สต็อก/เป้า/หาลูกค้า) — ใช้ทั้งตอนอ่านใหม่และตอนเปิดจากประวัติ
  // (v1.0.2796) 💰 ใบค่าคอมหลายหน้า: รวมทุกการ์ดของเดือนเดียวกันแล้วเทียบครั้งเดียว แสดงที่การ์ดบนสุด
  let commBks = []
  function refreshComm(cur = null) {
    const list = items.filter(x => x.commMonth != null && x.res?.category === 'commission_list' && (x === cur || x.status === 'done'))
    if (!list.length) return
    const busy = items.some(x => x !== cur && ['wait', 'read', 'split'].includes(x.status))
    for (const g of mergeCommission(list.map(x => ({ id: x.id, rows: x.res.cars, month: x.commMonth, ok: !x.cut && !x.res.partial, grp: x.grp, grpN: x.grpN })))) {
      const mine = list.filter(x => g.ids.includes(x.id)), lead = mine.find(x => !x.saved) || mine[0]
      for (const x of mine) {
        if (x.saved) continue
        x.comm = x === lead ? commissionCheck(g.rows, commBks, { month: g.month, whole: g.whole && !busy }) : null
        x.commIn = x === lead ? '' : lead.name; x.commN = x === lead ? mine.length : 0
        if (x !== cur && alive()) renderItem(x)
      }
    }
  }
  // เอกสารที่ต้องเทียบกับใบจองของลูกค้า: ใบจองกระดาษ / ใบขอถอน / ใบส่งมอบ — เปลี่ยนลูกค้า = เทียบใหม่ (v1.0.2919 เดิมค้างผลของคนเก่า)
  // (v1.0.2902) เทียบของเดิมในหน้านั้น · (v1.0.2937) ชื่อพนักงานที่ไม่รู้จัก → ให้เลือก + ใช้ที่เคยเลือกไว้
  async function planLinks(it) {
    try {
      const raw = it.resRaw = it.resRaw || it.res, had = !!it.plan.links || !!it.linksOff
      const ctx = await linkContext(raw, { bookings: bookingsCached })
      it.staffAsk = unknownStaff(raw, ctx.staff); it.staffList = teamChoices(ctx.staff)
      if (it.staffAsk.length) it.res = withStaffNames(raw, staffNames())
      it.lplan = linkPlan(it.res, ctx)
      const some = !!(it.lplan.items.length || it.lplan.updates.length)
      it.linksOff = had && !some; it.plan.links = had && some
    } catch { it.lplan = null }
  }
  async function refreshForCust(it) {
    const check = { booking_form: bookingFormCheck, withdraw_form: withdrawFormCheck, delivery_form: deliveryFormCheck }[it.res?.category]
    if (!check || !it.res.booking) return
    try { it.bkCheck = check(it.res.booking, it.custId ? (customers || []).find(x => x.id === it.custId) : null, await bookingsCached()) } catch { it.bkCheck = null }
  }
  async function afterRead(it) {
    if (it.res.accs?.length) loadAccDiff(it) // (v1.0.2718)
    // (v1.0.2708) 💸 สลิปเดิมส่งซ้ำ (ถ่าย/แคปใหม่) → เตือนก่อนแจ้งการเงิน
    if (it.res.slip && slipKey(it.res.slip)) {
      try { it.slipDup = slipDupOf(slipKey(it.res.slip), await listLive(COL, [...companyScopeFilters(), ['slipKey', '==', slipKey(it.res.slip)]], 'createdAt', 'desc', 5), it.histId || '') } catch { it.slipDup = null }
    }
    if (it.res.category === 'rival_quote') {
      // ลูกค้าเอาใบร้านอื่นมาต่อรอง → เทียบกับโปรเราที่ใช้ได้วันนี้ทันที
      if (!it.res.customer && forcedCust) it.res.customer = { name: customerFullName(forcedCust), phone: '', docTypes: ['ใบเสนอราคาร้านอื่น'] }
      if (it.res.customer) it.plan.customer = true
      try { it.cmp = rivalCompare(it.res.rival, (await listLive('sales_programs', companyScopeFilters(), 'dateFrom', 'desc', 500)).filter(p => !p.deleted).map(p => ({ ...normalizeProgram(p), id: p.id })), { today, name: it.res.customer?.name || '', accs: getAccessories() }) } catch { it.cmp = null }
    }
    // (v1.0.2637) 🚚 ใบแจ้งรถเข้า → เทียบลูกค้าที่จองรอรถ + รถที่ยังไม่อยู่ในรายการรถเข้า/สต็อก
    if (it.res.category === 'stock_list' && it.res.cars.length) {
      try {
        const [bookings, vehicles, receiving] = await Promise.all([bookingsCached(), listLive('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 2000).catch(() => []), listLive('vehicle_receiving', companyScopeFilters(), 'eta', 'desc', 1000).catch(() => [])])
        it.stockPlan = stockListPlan(it.res.cars, { bookings, vehicles, receiving })
      } catch { it.stockPlan = null }
    }
    // (v1.0.2737) 🗓️ ตารางนัดส่งมอบ → เทียบวันนัดในใบจอง
    if (it.res.category === 'commission_list' && it.res.cars.length) {
      try { const scope = await getVisibilityScope(); commBks = (await bookingsCached()).filter(b => scopeIncludesRecord(scope, b.salesName, b)); it.commMonth = commissionCheck(it.res.cars, commBks).month; refreshComm(it) } catch { it.comm = null; it.commMonth = null }
    }
    if (it.res.category === 'booking_list' && it.res.cars.length) {
      try { it.blist = bookingListCheck(it.res.cars, await bookingsCached()) } catch { it.blist = null }
    }
    if (it.res.category === 'lead_list' && it.res.leads.some(x => x.note || x.next)) { // (v1.0.2876)
      try { it.flog = followLogPlan(it.res.leads, await loadCustomers(), { can: c => isManager || !c.assignedTo || c.assignedTo === me, today }) } catch { it.flog = null }
    }
    if (it.res.category === 'delivery_plan' && it.res.cars.length) {
      try { it.dplan = deliveryPlanCheck(it.res.cars, await bookingsCached()) } catch { it.dplan = null }
    }
    if (it.res.category === 'finance_list' && it.res.cars.length) { // (v1.0.2906)
      try { await planFinList(it) } catch { it.flist = null }
      if (!(it.flist?.ok || it.flist?.noapp)) it.plan.finlist = false
    }
    if (it.res.category === 'finance_payout' && it.res.cars.length) { // (v1.0.2908)
      try { it.fpay = finPayPlan(it.res.cars, await bookingsCached()) } catch { it.fpay = null }
      it.plan.finpay = canSaveLink('bank_statement') && !!it.fpay?.ok.length
    }
    if (it.res.category === 'plate_list' && it.res.cars.length) {
      try { it.plates = plateListCheck(it.res.cars, await bookingsCached()) } catch { it.plates = null }
    }
    if (it.res.category === 'bank_statement' && canSaveLink('bank_statement')) { // (v1.0.2907) เงินเข้า ↔ สลิปที่รอตรวจ
      try { it.slipHit = bankSlipMatch(it.res.links, await bookingsCached()) } catch { it.slipHit = null }
      it.plan.slipok = !!it.slipHit?.ok.length
      try { const bks = await bookingsCached(), rows = bankFinRows(it.res.links, bks, today); it.fpay = rows.length ? finPayPlan(rows, bks) : null } catch { it.fpay = null } // (v1.0.2909)
      it.plan.finpay = !!it.fpay?.ok.length
    }
    // (v1.0.2902) 🔗 เอกสารงานอื่นๆ → เทียบของเดิมในหน้านั้น (กันซ้ำ) + หาพนักงานตามชื่อ
    if (it.res.links?.length) {
      if (!canSaveLink(it.res.category)) it.plan.links = false
      else await planLinks(it)
    }
    // (v1.0.2643) 🎯 เป้าขาย → เทียบเป้าที่ตั้งไว้ในหน้าเป้าทั้งปี
    if (it.res.category === 'sales_target' && it.res.target) {
      try {
        const d = (await listLive('sales_budgets', [['year', '==', it.res.target.year], ...companyScopeFilters()], 'createdAt', 'asc', 1).catch(() => []))[0] || null
        it.budgetDoc = d
        it.tgtPlan = targetPlan(it.res.target, d || {})
      } catch { it.tgtPlan = targetPlan(it.res.target, {}) }
    }
    // (v1.0.2542) เปิดจากแฟ้มลูกค้า: เอกสารบุคคลที่ AI ไม่เห็นชื่อ (สลิป ผลไฟแนนซ์ แคปแชต ฯลฯ) = ของลูกค้าคนนี้
    if (PERSON_CATEGORIES.includes(it.res.category) && !it.res.customer && forcedCust) { it.res.customer = { name: customerFullName(forcedCust), phone: '', docTypes: [DOC_CATEGORIES[it.res.category].label] }; it.plan.customer = true }
    if (it.part && PERSON_CATEGORIES.includes(it.res.category) && !it.res.customer) {
      const nm = it.part.who || (partMain(it) ? customerFullName(partMain(it)) : '')
      if (nm) { it.res.customer = { name: nm, phone: '', docTypes: [DOC_CATEGORIES[it.res.category].label] }; it.plan.customer = true }
    }
    if (!it.res.customer && it.res.byPhone && PERSON_CATEGORIES.includes(it.res.category)) { const n = namedByPhone(it.res, await loadCustomers()); if (n.customer) { it.res.customer = n.customer; it.plan.customer = true } } // (v1.0.2977) มีแต่เบอร์
    if (PERSON_CATEGORIES.includes(it.res.category) && it.res.customer) await matchCustomer(it)
    // (v1.0.2711) 🪪 เล่มทะเบียนรถที่เราขายเอง → ไม่ใช่รถเทิร์น
    if (it.res.category === 'trade_in' && it.res.car && (it.res.car.vin || it.res.car.plate)) {
      try { const o = ownSoldCar(it.res.car, await bookingsCached()); if (o) it.res.car = { ...it.res.car, own: o } } catch {}
    }
    await refreshForCust(it)
  }

  async function checkDuplicate(it) {
    try {
      if (!it.hash) {
        if (it.kind === 'paste') it.hash = await docHash(it.text)
        else if (it.files) it.hash = await docHash((await Promise.all(it.files.map(async g => docHash(await g.arrayBuffer())))).join('|'))
        else if (it.file && it.file.size <= 40 * 1024 * 1024) it.hash = await docHash(await it.file.arrayBuffer())
      }
    } catch { it.hash = '' }
    if (!it.hash) return false
    const same = seenHash.get(it.hash)
    if (same && same !== it && same.res) { it.status = 'dup'; it.prev = { title: same.res.title, summary: same.res.summary, byName: me, createdAt: new Date().toISOString(), savedTo: same.saved || {}, here: true }; return true }
    const prev = previousRead(await listLive(COL, [['hash', '==', it.hash]], 'createdAt', 'desc', 5).catch(() => []), it.hash)
    if (prev) { it.status = 'dup'; it.prev = prev; return true }
    seenHash.set(it.hash, it)
    return false
  }

  // ใบยื่นไฟแนนซ์: โหลดทั้งหมดครั้งเดียว แต่ใบของลูกค้าคนนี้อ่านล่าสุดเสมอ (LINE/เพื่อนอาจเพิ่งติ๊กเอกสาร)
  // (v1.0.2924) ลีดใหม่จากไฟล์ที่โทรได้เลย (ของฉัน หรือยังไม่มีผู้ดูแล/ผู้จัดการ)
  const callable = saved => { const ids = new Set(saved?.leadIds || []); return ids.size ? (customers || []).filter(c => ids.has(c.id) && !c.deleted && String(c.phone || '').replace(/\D/g, '').length >= 9 && (!c.assignedTo || c.assignedTo === me)) : [] }
  // 📞 ไล่โทรทีละคนจากเอกสารนี้ (คิวเดียวกับงานวันนี้ บันทึกผลโทรให้)
  const callNow = queue => { if (queue?.length) import('../../utils/callQueue.js').then(m => m.openCallQueue(queue, { onOpen: c => navigate(`/crm/customers?id=${encodeURIComponent(c.id)}`), fresh: true })).catch(() => showToast('เปิดคิวโทรไม่สำเร็จ ลองใหม่อีกครั้ง', 'error')) }
  async function loadFinApps(c) {
    if (!finApps) finApps = await listLive('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 1000).catch(() => [])
    const name = c ? customerFullName(c) : ''
    const own = c ? finApps.filter(a => a.customerId === c.id || (name && a.custName === name)).slice(0, 5) : []
    await Promise.all(own.map(async a => { const lv = await readFresh(() => readDoc('finance_applications', a.id)); if (lv) Object.assign(a, lv) }))
  }
  async function loadCustomers() {
    if (!customers) customers = await listLive('customers', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => [])
    return customers
  }
  async function matchCustomer(it) {
    if (forcedCust) { it.cust = { best: forcedCust, candidates: [forcedCust], sure: true }; it.custId = forcedCust.id; it.plan.customer = true; return }
    const m = pickCustomerForDoc(await loadCustomers(), it.res.customer)
    it.cust = m
    it.custId = m.best?.id || ''
    it.newCust = m.sure ? null : docNewCustomer(it.res, m)
    it.plan.newCust = !!it.newCust
    // ไม่มั่นใจว่าใคร → ไม่บันทึกแฟ้มลูกค้าเอง ให้เลือกก่อน
    if (!m.sure) {
      it.plan.customer = false
      const main = partMain(it)
      if (main) { it.newCust = null; it.plan.newCust = false; it.cust = { best: main, candidates: [main, ...(m.candidates || []).filter(x => x.id !== main.id)].slice(0, 6), sure: false }; it.custId = main.id }
    }
  }

  async function recordHistory(it) {
    const r = historySafe(it.res)
    try {
      it.histId = await createDoc(COL, {
        fileName: it.name, kind: it.kind, hash: it.hash || '', category: r.category, title: r.title, summary: r.summary, keyPoints: r.keyPoints,
        brand: r.brand, models: r.models, validFrom: r.validFrom, validTo: r.validTo,
        memory: PERSON_CATEGORIES.includes(r.category) ? '' : r.memory, customerName: r.customer?.name || '', ...(r.rival ? { rival: r.rival } : {}), ...(r.quote ? { quote: r.quote } : {}),
        status: 'read', savedTo: {}, pending: docPending(r), byName: me, companyId: myEffectiveCompanyId() || null, ...(slipKey(r.slip) ? { slipKey: slipKey(r.slip) } : {}),
      })
    } catch { it.histId = '' }
  }

  // (v1.0.2906) 🏦 ผลไฟแนนซ์หลายราย → ลงผลทีละคน (ใบยื่น หรือใบจองถ้าไม่มีใบยื่น) + นัดโทร + แจ้งเซลส์
  async function planFinList(it) {
    const [custs, bks] = await Promise.all([loadCustomers(), bookingsCached().catch(() => [])])
    finApps = await listLive('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 1000).catch(() => finApps || [])
    it.flist = finListPlan(it.res.cars, { customers: custs, apps: finApps, bookings: bks, today })
  }
  async function saveFinList(it, saved) {
    const done = []; saved.finList = []
    for (const x of it.flist.rows.filter(r => r.state === 'ok')) {
      const { c, plan: fp } = x, u = {}, who = customerFullName(c)
      try {
        if (x.from === 'app') { await updateDocData('finance_applications', fp.app.id, fp.data); u.id = fp.app.id; u.before = fp.before }
        const fb = await syncFinBooking(x.from === 'app' ? fp.app.id : { ...fp.app, ...fp.data }, fp.data.status, c)
        if (fb) u.booking = fb.undo
        if (x.from === 'booking' && !fb) { saved.failed.push(`ผลไฟแนนซ์ ${who}`); continue }
        const fu = finResultFollowup(fp, c, { today })
        if (fu) u.followupId = await createDoc('followups', { ...fu, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }).catch(() => '')
        done.push(x)
      } catch { saved.failed.push(`ผลไฟแนนซ์ ${who}`) }
      if (Object.keys(u).length) saved.finList.push(u)
    }
    for (const n of finListNotes(it.flist, { staff: me, now: new Date().toISOString() })) { try { saved.finList.push({ noteId: await createDoc('customer_notes', n) }) } catch { saved.failed.push(`จดผลไฟแนนซ์ ${n.customer}`) } }
    bkCache = null; finApps = null
    if (!done.length) return
    saved.lines.push(`✅ ลงผลในแอปแล้ว ${done.length} ราย + นัดโทรให้เซลส์ <a data-go="/finance/application">ใบยื่นไฟแนนซ์</a>`)
    const by = Object.entries(finListBySeller(done)).filter(([s]) => s !== me)
    for (const [s, list] of by) notifyTeam({ type: 'finance', title: `🏦 ผลไฟแนนซ์ลูกค้าของคุณ ${list.length} ราย`, body: list.join(' · '), link: '/crm/my-day', names: [s] }).catch(() => {})
    if (by.length) saved.lines.push(`🔔 แจ้งเซลส์แล้ว: ${esc(by.map(x => x[0]).join(', '))}`)
    saved.finCopies = finListCopies(done)
  }
  async function undoFinList(list) {
    for (const u of list || []) {
      if (u.followupId) await softDelete('followups', u.followupId).catch(() => {})
      if (u.noteId) await softDelete('customer_notes', u.noteId).catch(() => {})
      await undoFinBooking(u.booking)
      if (u.id) await updateDocData('finance_applications', u.id, u.before).catch(() => {})
    }
    if (list?.length) { finApps = null; bkCache = null }
  }
  // (v1.0.2905) เพิ่มลูกค้าใหม่จากเอกสารตอนกดบันทึก · เบอร์นี้เพิ่งถูกเพิ่ม (จากไฟล์ก่อนหน้า/เพื่อนร่วมทีม) → ใช้คนเดิม ไม่เพิ่มซ้ำ
  async function createFromDoc(it, saved) {
    const n = it.newCust
    const lead = buildQuickLead({ name: n.name, contact: n.phone, model: n.model, source: n.source, hot: n.hot }, { assignedTo: me })
    const dup = findDuplicate(lead, customers) || findDuplicate(lead, await listLive('customers', [['phone', '==', lead.phone]], 'createdAt', 'desc', 3).catch(() => []))
    let c = dup
    if (!c) {
      const doc = { ...lead, ...n.extra, stageChangedAt: new Date().toISOString(), companyId: myEffectiveCompanyId() ?? null }
      if (doc.interestedModel) Object.assign(doc, interestFields(doc.interestedModel, getVehicles()))
      const id = await createDoc('customers', doc)
      c = { ...doc, id }
      saved.newCustId = id
      if (n.followups) await scheduleLeadFollowups(doc, id).catch(() => 0)
      saved.lines.push(`➕ เพิ่มลูกค้าใหม่ ${esc(n.name)} · ${esc(n.phone)} แล้ว <a data-go="/crm/customers?id=${esc(id)}">เปิดแฟ้ม</a>`)
    }
    if (customers && !customers.some(x => x.id === c.id)) customers.unshift(c)
    it.cust = { best: c, candidates: [c], sure: true }; it.custId = c.id; it.plan.customer = true; it.newCust = null
  }
  // ไฟล์อื่นของคนเดียวกันที่รอบันทึกอยู่ → รู้จักลูกค้าคนนี้แล้ว
  async function rematchWaiting() {
    for (const x of items) if (x.status === 'done' && !x.saved && !x.saving && !x.custId && x.res?.customer) { await matchCustomer(x); if (x.custId && alive()) renderItem(x) }
  }

  // ── บันทึก (แตะเดียว) ──
  async function saveItem(it, { auto: isAuto = false } = {}) {
    if (it.saving || it.saved) return
    const r = it.res, plan = it.plan
    it.saving = true; renderItem(it)
    const saved = { programIds: [], kbId: '', noteId: '', customerId: '', customerName: '', finApp: null, lines: [], needOk: [], failed: [] }
    let tiRows = null // รายการรถเทิร์นรวมคันที่เพิ่งบันทึก
    // (v1.0.2752) เขียนไม่ผ่าน → สิทธิ์ไม่ถึง = ฝากผู้จัดการยืนยัน · อย่างอื่น = บอกตรงๆ ว่าไม่สำเร็จ (เดิมเงียบ)
    const miss = (e, label, handoff = null) => { if (handoff && isDenied(e)) saved.needOk.push({ ...handoff, label }); else saved.failed.push(label) }
    // (v1.0.2801) อ่านข้อมูลเดิมไม่ได้เพราะเน็ต ≠ "ไม่มี" (เดิมสร้างใบซ้ำ/บอกว่าไม่พบใบจอง) · สิทธิ์ไม่ถึง = ถือว่าไม่มีเหมือนเดิม
    const orFail = e => { if (isDenied(e)) return []; throw e }
    try {
      if (plan.newCust && it.newCust && !it.custId) { try { await createFromDoc(it, saved) } catch (e) { miss(e, `เพิ่มลูกค้าใหม่ ${it.newCust?.name || ''}`) } }
      const newProgs = []
      if (plan.programs) {
        for (const [i, p] of r.programs.entries()) {
          if (!it.pick.has(i)) continue
          const d = { ...p, title: p.title || r.title || 'แคมเปญ', dateFrom: p.dateFrom || r.validFrom || today, dateTo: p.dateTo || r.validTo || '', brand: p.brand || r.brand || '' }
          if (d.type === 'finance' && !d.financeCo) d.financeCo = 'ไม่ระบุ'
          const doc = normalizeProgram({ ...d, status: validateProgram(d) ? 'draft' : 'active', note: `อ่านจากไฟล์ ${it.name} โดย AI` })
          try { const pid = await createDoc('sales_programs', { ...doc, source: 'ai-doc', aiDocId: it.histId || null, companyId: myEffectiveCompanyId() || null }); saved.programIds.push(pid); newProgs.push({ ...doc, id: pid }) } catch (e) { miss(e, `แคมเปญ ${doc.title || ''}`) }
        }
        if (saved.programIds.length) {
          // รอบใหม่มาแทนของเดิมที่ยังใช้อยู่ไหม (เช่น ไฟแนนซ์ออกเรทเดือนใหม่) → เสนอปิดของเดิมแตะเดียว
          try {
            const all = await listLive('sales_programs', companyScopeFilters(), 'dateFrom', 'desc', 500)
            const mine = all.filter(p => saved.programIds.includes(p.id))
            saved.close = programsToClose(mine.length ? mine : [], all).filter(x => canSeeType(x.p.type, isManager))
          } catch { saved.close = [] }
        }
        if (saved.programIds.length) saved.lines.push(`🎁 เข้าศูนย์แคมเปญ ${saved.programIds.length} รายการ <a data-go="/crm/programs?month=${esc((r.programs[0]?.dateFrom || today).slice(0, 7))}">เปิดดู</a>`)
        // (v1.0.2510) ลูกค้าที่โปรนี้ช่วยได้ (สนใจรุ่นนี้ / เคยติดเรื่องราคา) → ทักวันนี้
        if (newProgs.length) {
          const tellHits = {}
          try {
            const mineName = String(me || '').replace(/\s+/g, '').toLowerCase()
            const rows = promoLeadsForDoc(newProgs, await loadCustomers(), { today, mine: n => isManager || String(n || '').replace(/\s+/g, '').toLowerCase() === mineName }), pl = promoLeadsLine(rows)
            tellHits.promo = rows
            if (pl) saved.lines.push(`${esc(pl)} <a data-go="/crm/my-day">งานวันนี้</a>`)
          } catch {}
          // (v1.0.2650) ข้อความโปรใหม่สำหรับส่งลูกค้า (กดคัดลอก)
          try { saved.promoCopy = customerPromoText(newProgs, { today }) } catch {}
          // (v1.0.2529) เรทไฟแนนซ์ใหม่ถูกกว่าใบเสนอที่ลูกค้าถืออยู่ → บอกว่าใครค่างวดลด
          if (newProgs.some(p => p.type === 'finance')) {
            try {
              const mineName = String(me || '').replace(/\s+/g, '').toLowerCase()
              const qs = (await listLive('quotations', companyScopeFilters(), 'createdDate', 'desc', 500)).filter(q => isManager || String(q.salesperson || '').replace(/\s+/g, '').toLowerCase() === mineName)
              tellHits.rate = quotesHitByRate(qs, newProgs.map(p => ({ ...normalizeProgram(p), id: p.id })), today)
              const rl = quotesHitRateLine(tellHits.rate)
              if (rl) saved.lines.push(`${esc(rl).replace(/\n/g, '<br>')} <a data-go="/crm/quotation">ใบเสนอราคา</a>`)
            } catch {}
          }
          saved.tell = docCallList(customers || [], tellHits)
        }
      }
      // (v1.0.2871) 📌 วันกำหนดในเอกสาร → งานในปฏิทินของฉัน
      if (plan.dates && r.dates?.length) {
        try {
          saved.taskIds = []
          const add = datesTasks(r, { today, who: me || '', existing: await listLive('tasks', companyScopeFilters(), 'createdAt', 'desc', 500).catch(() => []) })
          for (const t of add) saved.taskIds.push(await createDoc('tasks', { ...t, department: '', originDept: '', createdAt: new Date().toISOString(), companyId: myEffectiveCompanyId() || null }))
          saved.lines.push(add.length ? `📌 ลงปฏิทินงานให้แล้ว ${add.length} งาน: ${esc(add.map(t => `${shortDateTh(t.dueDate)} ${t.title.replace('📌 ', '')}`).join(' · '))} <a data-go="/calendar">เปิดปฏิทิน</a>` : '📌 วันกำหนดในเอกสารนี้อยู่ในปฏิทินแล้ว')
        } catch (e) { miss(e, 'ลงปฏิทินงาน') }
      }
      if (plan.slipok && it.slipHit?.ok.length) { // (v1.0.2907)
        const sr = await confirmBankSlips(it.slipHit.ok, today)
        if (sr.done.length) { saved.bankOk = sr.done.map(x => ({ id: x.id, before: x.before })); bkCache = null; saved.lines.push(`✅ ยืนยันรับเงินแล้ว ${sr.done.length} ใบ + แจ้งเซลส์: ${esc(sr.done.map(x => x.b.custName || x.b.bookingNo).join(', '))} <a data-go="/finance/refund">คิวตรวจยอด</a>`) }
        if (sr.failed) saved.failed.push(`ยืนยันรับเงิน ${sr.failed} ใบ (ตรวจเองในหน้าคืนเงิน/ตรวจยอด)`)
      }
      if (plan.links && r.links?.length) { // (v1.0.2902)
        try { it.lplan = await saveLinks(r, saved, { bookings: bookingsCached, histId: it.histId, miss }) } catch (e) { miss(e, DOC_CATEGORIES[r.category].label) }
      }
      if (plan.knowledge) {
        const content = knowledgeContent(r, { fileName: it.name, today })
        const kb = { title: `${DOC_CATEGORIES[r.category].icon} ${r.title}`, cat: 'ai-doc', author: me ? `${me} (AI อ่านเอกสาร)` : 'AI อ่านเอกสาร', views: 0, helpful: 0, updated: new Date().toISOString(), content, excerpt: (r.summary || content).slice(0, 120), aiDocId: it.histId || null, ...(r.validTo ? { validTo: r.validTo } : {}), companyId: myEffectiveCompanyId() || null }
        try {
          saved.kbId = await createDoc('kb_articles', kb)
          saved.lines.push('🧠 LAMI จำไว้แล้ว — ถามได้เลย <a data-go="/ai/ask">ถาม LAMI</a>')
        } catch (e) { miss(e, `ให้ LAMI จำ: ${r.title || it.name}`, { kind: 'kb', data: kb }) }
      }
      if (plan.customer && it.custId) {
        const c = (customers || []).find(x => x.id === it.custId)
        if (c) {
          // (v1.0.2768) รายชื่อโหลดไว้ตั้งแต่เปิดหน้า — ช่องที่เพื่อนร่วมทีมเพิ่งกรอก ห้ามคิดว่ายังว่าง
          const lv = await readFresh(() => readDoc('customers', c.id)); if (lv) Object.assign(c, lv)
          const name = customerFullName(c)
          saved.customerId = c.id; saved.customerName = name
          const other = otherPersonDoc(r.customer, c) // (v1.0.2701) เอกสารผู้ค้ำ/คู่สมรส
          if (other) {
            saved.lines.push(esc(otherPersonLine(other, name))); saved.other = other
            if (r.category === 'customer_doc') { // (v1.0.2983) ผู้ค้ำคนนี้ยังขาดเอกสารอะไร
              const as = await listLive('finance_applications', [['customerId', '==', c.id]], 'createdAt', 'desc', 20).catch(() => [])
              const gl = guarSavedLine(c.id, other, r, history, as); if (gl) saved.lines.push(...gl.split('\n').map(esc))
            }
          }
          try { saved.noteId = await createDoc('customer_notes', { customerId: c.id, customer: name, type: 'internal', text: (other ? `👥 เอกสารของ ${other} (ผู้เกี่ยวข้อง ไม่ใช่ตัวลูกค้า)\n` : '') + customerNoteText(r, it.name), staff: me, time: new Date().toISOString(), pinned: false, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }) } catch (e) { miss(e, 'สรุปในแฟ้มลูกค้า') }
          const patch = {}
          const occ = occupationFromText(r.customer?.occupation || '')
          if (!other && !c.occupation && occ) patch.occupation = occ
          if (!other && !c.monthlyIncome && r.customer?.income > 0) patch.monthlyIncome = Math.round(r.customer.income)
          if (!other && !c.monthlyDebt && r.customer?.debt > 0) patch.monthlyDebt = r.customer.debt
          if (!other && r.customer?.idExpiry && r.customer.idExpiry > String(c.idExpiry || '')) patch.idExpiry = r.customer.idExpiry // (v1.0.2716) หน้าใบยื่นไฟแนนซ์เตือนบัตรหมดอายุ
          if (!other && !c.birthDate && r.customer?.birthDate) patch.birthDate = r.customer.birthDate // (v1.0.2640) หน้าวันเกิดลูกค้าใช้ส่งคำอวยพร
          if (!other && r.customer?.licenseExpiry) {
            // (v1.0.2667) ใบขับขี่ → นัดทดลองขับที่จะถึงของลูกค้าคนนี้ ติ๊กเช็คใบขับขี่แล้ว
            try {
              const lp = licensePlan(r.customer, c, await listLive('test_drives', companyScopeFilters(), 'date', 'desc', 300).catch(() => []), today)
              if (lp) {
                for (const id of lp.tdIds) await updateDocData('test_drives', id, { licenseOk: lp.ok, licenseExpiry: lp.expiry }).catch(() => {})
                saved.lines.push(esc(licenseLine(lp)))
              }
            } catch {}
          }
          Object.assign(patch, chatCustomerPatch(r.chat, c))
          if (!other) { const ln = lastNameFill(r.category, r.customer, c); if (ln) { Object.assign(patch, ln); saved.lines.push(`✍️ เติมนามสกุล "${esc(ln.lastName)}" ในแฟ้มลูกค้าให้แล้ว`) } }
          if (patch.birthDate) saved.lines.push(`🎂 เก็บวันเกิด ${esc(r.customer.birthDate.slice(8, 10))}/${esc(r.customer.birthDate.slice(5, 7))} ไว้ส่งคำอวยพร <a data-go="/crm/birthdays">วันเกิดลูกค้า</a>`)
          if (Object.keys(patch).length) { const before = Object.fromEntries(Object.keys(patch).map(k => [k, c[k] ?? ''])); try { await updateDocData('customers', c.id, patch); Object.assign(c, patch); saved.custPatch = patch; saved.custBefore = before } catch (e) { miss(e, 'เติมข้อมูลในแฟ้มลูกค้า') } }
          // (v1.0.2874) 📢 ลูกค้าร้องเรียน → หน้าเรื่องร้องเรียน + นัดโทรแก้ไขวันนี้ + แจ้งผู้จัดการ
          if (r.chat?.complaint) {
            try {
              const cp = r.chat.complaint, bk = await listLive('bookings', [['customerId', '==', c.id]], 'bookingDate', 'desc', 5).then(x => x[0]).catch(() => null)
              const rec = complaintRecord(cp, c, { today, booking: bk, rows: await listLive('complaints', companyScopeFilters(), 'createdAt', 'desc', 300).catch(() => []) })
              if (rec?.dup) saved.lines.push('ℹ️ ลูกค้าคนนี้มีเรื่องร้องเรียนแบบนี้เปิดอยู่แล้ว — ไม่เปิดซ้ำ <a data-go="/crm/complaints">เรื่องร้องเรียน</a>')
              else if (rec) {
                saved.complaintId = await createDoc('complaints', { ...rec, companyId: c.companyId ?? myEffectiveCompanyId() ?? null })
                saved.lines.push(`📢 เปิดเรื่องร้องเรียน "${esc(cp.subject)}" แล้ว <a data-go="/crm/complaints">เรื่องร้องเรียน</a>`)
                notifyTeam({ type: 'sales', title: `📢 ลูกค้าร้องเรียน: ${name}`, body: `${complaintLine(cp)}${cp.detail ? ` — ${cp.detail}` : ''}`, link: '/crm/complaints' })
                const fu = !saved.chatFollowupId && complaintFollowup(cp, c, { today, reply: r.chat.reply, followups: await listLive('followups', [['customerId', '==', c.id]], 'dueDate', 'asc', 30).catch(() => []) })
                if (fu) { saved.chatFollowupId = await createDoc('followups', { ...fu, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push(`📅 นัดโทรแก้ไขวันนี้${fu.salesperson ? ` ให้ ${esc(fu.salesperson)}` : ''} แล้ว <a data-go="/crm/my-day">งานวันนี้</a>`) }
              }
            } catch (e) { miss(e, 'เรื่องร้องเรียน') }
          }
          // (v1.0.2639) ลูกค้ามีคำถามค้างในแชต → นัดตอบวันนี้ (ขึ้นในงานวันนี้)
          if (r.chat && !saved.chatFollowupId) {
            try {
              const fu = chatFollowup(r.chat, c, { today, voice: it.kind === 'audio', followups: await listLive('followups', [['customerId', '==', c.id]], 'dueDate', 'asc', 30).catch(() => []) })
              if (fu) { saved.chatFollowupId = await createDoc('followups', { ...fu, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push(`📅 ${fu.type === 'call' ? 'นัดโทรตามหลังคุย' : 'นัดตอบแชต'}วันนี้ให้${fu.salesperson ? ` ${esc(fu.salesperson)}` : ''}แล้ว (ขึ้นในงานวันนี้) <a data-go="/crm/my-day">งานวันนี้</a>`) }
            } catch (e) { miss(e, 'นัดตอบลูกค้า') }
          }
          // (v1.0.2731) 📦 ใบส่งมอบมีของค้างส่ง → นัดติดตามส่งของอีก 3 วัน
          if (r.category === 'delivery_form' && r.booking && !saved.chatFollowupId) {
            try {
              const fu = owedFollowup(r.booking, c, { today, followups: await listLive('followups', [['customerId', '==', c.id]], 'dueDate', 'asc', 30).catch(() => []) })
              if (fu) { saved.chatFollowupId = await createDoc('followups', { ...fu, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push(`📅 นัดส่งของค้าง (${esc(r.booking.owed.join(', '))}) วันที่ ${dmy(fu.dueDate)}${fu.salesperson ? ` ให้ ${esc(fu.salesperson)}` : ''} แล้ว <a data-go="/crm/followup">นัดติดตาม</a>`) }
            } catch (e) { miss(e, 'นัดส่งของค้าง') }
          }
          // (v1.0.2734) ⭐ แบบประเมินกระดาษ → หน้า CSAT · คะแนนต่ำแจ้งผู้จัดการ
          if (r.category === 'csat_form' && r.survey) {
            try {
              const rec = csatRecord(r.survey, c, { today, rows: await listLive('csat', [['customerId', '==', c.id]], 'date', 'desc', 20).catch(() => []) })
              if (rec?.dup) saved.lines.push('ℹ️ มีผลประเมินของลูกค้าคนนี้วันเดียวกันแล้ว — ไม่บันทึกซ้ำ')
              else if (rec) {
                saved.csatId = await createDoc('csat', { ...rec, companyId: c.companyId ?? myEffectiveCompanyId() ?? null })
                saved.lines.push(`⭐ บันทึกผลความพึงพอใจ ${rec.csat}/5 แล้ว <a data-go="/crm/csat">ความพึงพอใจ CSAT</a>`)
                if (rec.low) { notifyTeam({ type: 'sales', title: `⚠️ ลูกค้าให้คะแนนต่ำ ${rec.csat}/5: ${name}`, body: surveyLine(r.survey) + ' — โทรขอโทษ/แก้ไขก่อนลูกค้ารีวิวออนไลน์', link: `/crm/customers?id=${c.id}` }).catch(() => {}); saved.lines.push('🔔 คะแนนต่ำ — แจ้งผู้จัดการแล้ว')
                  const fu = !saved.chatFollowupId && csatFollowup(r.survey, c, { today, followups: await listLive('followups', [['customerId', '==', c.id]], 'dueDate', 'asc', 30).catch(() => []) })
                  if (fu) { saved.chatFollowupId = await createDoc('followups', { ...fu, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push(`📅 นัดโทรแก้ไขวันนี้${fu.salesperson ? ` ให้ ${esc(fu.salesperson)}` : ''} แล้ว <a data-go="/crm/followup">นัดติดตาม</a>`) }
                }
              }
            } catch (e) { miss(e, 'ผลความพึงพอใจ') }
          }
          if (r.chat && Object.keys(patch).some(k => ['interestedModel', 'interestedColor', 'budget', 'temperature'].includes(k))) saved.lines.push(`💬 เติมในแฟ้ม: ${esc([patch.interestedModel && `รุ่น ${patch.interestedVariant || patch.interestedModel}`, patch.interestedColor && `สี ${patch.interestedColor}`, patch.budget && `งบ ${Number(patch.budget).toLocaleString('en-US')}`, patch.temperature && `ความสนใจ ${HEAT[patch.temperature] || patch.temperature}`].filter(Boolean).join(' · '))}`)
          // (v1.0.2532) 🏦 หนังสือแจ้งผลไฟแนนซ์ → อัปเดตใบยื่นของลูกค้าคนนี้ (ธนาคารเดียวกัน) + ข้อความแจ้งลูกค้า + ทางไปต่อ
          if (r.finance) {
            try {
              await loadFinApps(c)
              const fp = finResultPlan(r.finance, c, finApps, { today })
              if (fp?.app) {
                const d = finResultDone(fp, c)
                const fuOk = finResultFollowup(fp, c, { today })
                try { await updateDocData('finance_applications', fp.app.id, fp.data) } catch (e) {
                  miss(e, d.line.replace(/^🏦\s*/u, ''), { kind: 'fin', id: fp.app.id, data: fp.data, before: { ...fp.before, status: fp.app.status || '' }, ...(fuOk ? { followup: { ...fuOk, companyId: c.companyId ?? myEffectiveCompanyId() ?? null } } : {}) })
                  e.told = true; throw e
                }
                saved.finResult = { id: fp.app.id, before: fp.before }
                const fb = await syncFinBooking(fp.app.id, fp.data.status, c)
                if (fb) { saved.finResult.booking = fb.undo; saved.lines.push(esc(fb.line)); bkCache = null }
                Object.assign(fp.app, fp.data)
                saved.lines.push(`${esc(d.line)} <a data-go="/finance/application">เปิดดู</a>`)
                if (d.copy) saved.finCopy = d.copy
                // (v1.0.2534) นัดโทรวันนี้ให้เซลส์ผู้ดูแล
                const fu = finResultFollowup(fp, c, { today })
                if (fu) { try { saved.finFollowupId = await createDoc('followups', { ...fu, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push(`📅 นัดโทรวันนี้ให้${fu.salesperson ? ` ${esc(fu.salesperson)} ` : ''}แล้ว (ขึ้นในงานวันนี้) <a data-go="/crm/my-day">งานวันนี้</a>`) } catch (e) { miss(e, 'นัดโทรแจ้งผลไฟแนนซ์') } }
                const first = String(c.firstName || c.nickname || name).split(/\s+/)[0]
                if (fp.result === 'approved') saved.lines.push(`👉 ขั้นต่อไป: ${fp.stage === 'po' ? `เตรียมรถ แล้วนัด${esc(first)}รับรถ` : fp.stage ? 'ตามใบสั่งซื้อ (PO) จากไฟแนนซ์ แล้วเตรียมรถ' : `นัด${esc(first)}เซ็นสัญญาไฟแนนซ์`}${fp.app.bookingId ? '' : ' · ยังไม่มีใบจองในใบยื่นนี้ — ทำใบจองให้ด้วย'}`)
                if (fp.result === 'approved' && !openBookingOf({ customerId: c.id, phone: c.phone }, await bookingsCached())) saved.bookPre = finBookingPrefill(fp.app, c, bookOpts())
                if (fp.result === 'rejected') { const banks = await listLive('finance_banks', [], 'name', 'asc', 50).catch(() => []); const nb = finNextBanks(fp.app.bank || r.finance.bank, banks, finApps, fp.app)[0]; saved.finRetry = { bank: nb?.n || '', label: nb?.label || '', prefill: finRetryPrefill({ ...fp.app, customerId: fp.app.customerId || c.id, phone: fp.app.phone || c.phone || '', occupation: fp.app.occupation || c.occupation || '' }, nb?.n || '') }; saved.lines.push(esc(finRetryHint(first, fp.app.bank || r.finance.bank, banks, finApps, fp.app)).replace(/\n/g, '<br>').replace('💡 ยื่นใหม่พิมพ์:', '💡 ยื่นใหม่พิมพ์ใน LAMI:')) }
              } else if (fp && await finFromBooking(r.finance, c, saved, today)) bkCache = null
              else if (fp) saved.lines.push(`ℹ️ ยังไม่มีใบยื่นไฟแนนซ์${r.finance.bank ? ` ${esc(r.finance.bank)}` : ''} ของ ${esc(name)} ในแอป — เก็บผลไว้ในแฟ้มแล้ว${fp.result === 'approved' ? ' พอมีใบจองจะลงผลให้เอง' : ''} <a data-go="/finance/application">เปิดใบยื่น</a>`), saved.waitBk = fp.result === 'approved' ? { finance: r.finance } : null, saved.finAns = { bank: r.finance.bank || '', result: fp.result }
              // (v1.0.2966) ไม่มีใบยื่นและใบจอง → ข้อความแจ้งลูกค้า + นัดโทรวันนี้ + ปุ่มทำใบจอง
              const vp = saved.finAns ? finPlanFromCustomer(r.finance, c, { today }) : null
              if (vp) {
                const copy = finResultDone(vp, c).copy, fu = finResultFollowup(vp, c, { today })
                if (copy) saved.finCopy = copy
                if (vp.result === 'approved') saved.bookPre = finBookingPrefill({ ...vp.app, ...vp.data }, c, bookOpts())
                if (fu) { try { saved.finFollowupId = await createDoc('followups', { ...fu, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push('📅 นัดโทรวันนี้แล้ว (ขึ้นในงานวันนี้) <a data-go="/crm/my-day">งานวันนี้</a>') } catch (e) { miss(e, 'นัดโทรแจ้งผลไฟแนนซ์') } }
              }
              // (v1.0.2924) ไม่ผ่านแต่ไม่มีใบยื่นในแอป → เปิดใบยื่นธนาคารถัดไปจากใบจอง/รถที่สนใจ
              if (fp?.result === 'rejected' && !saved.finRetry) {
                const [banks, bks] = await Promise.all([listLive('finance_banks', [], 'name', 'asc', 50).catch(() => []), bookingsCached().catch(() => [])])
                const b = openBookingOf({ customerId: c.id, phone: c.phone }, bks), seed = { customerId: c.id, custName: name, bank: r.finance.bank || '' }
                const nb = finNextBanks(r.finance.bank || '', banks, finApps, seed)[0]
                saved.finRetry = { bank: nb?.n || '', label: nb?.label || '', prefill: finRetryPrefill({ ...seed, phone: c.phone || '', occupation: c.occupation || '', vehicle: b ? carOf(b) : carWanted(c), ...(b ? { bookingId: b.id, vehiclePrice: b.price || 0, downPayment: b.down || 0, tenure: b.installments || '' } : {}) }, nb?.n || '') }
              }
            } catch (e) { if (!e?.told) miss(e, 'ผลไฟแนนซ์') }
          }
          // (v1.0.2645) 📄 ใบเสนอของร้านเราที่ทำนอกแอป → รายการใบเสนอราคา (09:00 ตามต่อ / เตือนใกล้หมดอายุ)
          if (r.quote) {
            try {
              const qr = ownQuoteRecord(r.quote, c, { today, sales: me || '', quotes: await listLive('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500).catch(orFail), fileName: it.name })
              if (qr?.accept) { await updateDocData('quotations', qr.dup.id, qr.accept); saved.quoteAccept = { id: qr.dup.id, before: qr.dup.status || 'sent' }; saved.lines.push(`✍️ ลูกค้าเซ็นยอมรับแล้ว — ใบเสนอ ${esc(dmy(qr.dup.createdDate || ''))} ของ ${esc(name)} เปลี่ยนเป็น "ตกลงแล้ว" รอทำใบจอง <a data-go="/crm/quotation?open=${esc(qr.dup.id)}">เปิดใบเสนอ</a>`); saved.bookQuote = qr.dup.id }
              else if (qr?.record) { saved.quoteId = await createDoc('quotations', { ...qr.record, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); if (await reviveIfLost(c.id)) saved.lines.push(REVIVED_LINE); saved.lines.push(`📄 เพิ่มในรายการใบเสนอราคาแล้ว (${qr.record.status === 'accepted' ? 'ลูกค้าเซ็นยอมรับแล้ว · รอทำใบจอง' : 'ส่งแล้ว'} · ใช้ได้ถึง ${esc(dmy(qr.record.validUntil))}) — ระบบเตือนให้ตามต่อเอง <a data-go="/crm/quotation?open=${esc(saved.quoteId)}">เปิดใบเสนอ</a>`); if (qr.record.status === 'accepted') saved.bookQuote = saved.quoteId }
              else if (qr?.dup) saved.lines.push(`📄 มีใบเสนอรุ่นนี้ของ ${esc(name)} ในแอปแล้ว (${esc(dmy(qr.dup.createdDate || ''))}) — ไม่เพิ่มซ้ำ`)
              else saved.lines.push('ℹ️ ใบเสนอไม่มีราคารถ — เก็บไว้ในแฟ้มลูกค้าอย่างเดียว')
            } catch (e) { miss(e, 'ใบเสนอราคา') }
          }
          // (v1.0.2536) 🛡️ กรมธรรม์ → รายการต่อประกัน (หน้า ต่อประกัน เตือนก่อนหมด 60 วัน)
          if (r.insurance) {
            try {
              const ip = insurancePlan(r.insurance, c, await listLive('insurance_renewals', companyScopeFilters(), 'expiryDate', 'desc', 2000).catch(orFail), { by: me || '' })
              if (ip?.create) { saved.insId = await createDoc('insurance_renewals', { ...ip.create, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push(`🛡️ เพิ่มในรายการต่อประกันแล้ว (หมด ${esc(formatDate(ip.create.expiryDate))} — เตือนก่อนหมด) <a data-go="/insurance/renewal">เปิดดู</a>`) }
              if (ip?.create) { const { renewalCopy } = await import('../../utils/insuranceRenewal.js'); const t = renewalCopy({ customerName: name, ...ip.create }, today); if (t && !saved.finCopy) saved.finCopy = t }
              else if (ip?.patch) { await updateDocData('insurance_renewals', ip.id, ip.patch); saved.insPatch = { id: ip.id, before: ip.before }; saved.lines.push(`🛡️ อัปเดตรายการต่อประกันเดิมเป็นปีใหม่ (หมด ${esc(formatDate(ip.patch.expiryDate))}) <a data-go="/insurance/renewal">เปิดดู</a>`) }
              else if (ip?.same) saved.lines.push('🛡️ มีกรมธรรม์นี้ในรายการต่อประกันอยู่แล้ว')
              else if (r.insurance.isQuote) { // (v1.0.2938) เบี้ยในใบเสนอของลูกค้า → ราคาแยกรุ่นที่ทั้งทีมถามได้ (ไม่มีชื่อลูกค้า)
                const { offersFromInsurance, offerDoc, sameOffer } = await import('../../utils/insOffer.js'), rows = offersFromInsurance(r.insurance)
                const olds = rows.length ? await listLive('insurance_proposals', [], 'createdAt', 'desc', 1000).catch(() => []) : []
                const fresh = rows.filter(x => !olds.some(o => sameOffer(x, o) && Number(o.premium) === x.premium))
                for (const x of fresh) (saved.links = saved.links || []).push({ col: 'insurance_proposals', id: await createDoc('insurance_proposals', { ...offerDoc(x, today), source: 'ai-doc' }) })
                if (rows.length) saved.lines.push(`🛡️ ทีมถามเบี้ยรุ่นนี้ได้แล้ว: "เบี้ยประกัน ${esc(r.insurance.model)}"`)
              }
              else if (!r.insurance.isQuote) saved.lines.push('ℹ️ ไม่เห็นวันหมดอายุในกรมธรรม์ — ยังไม่เพิ่มในรายการต่อประกัน')
            } catch (e) { miss(e, 'รายการต่อประกัน') }
          }
          // (v1.0.2533) 💸 สลิปโอนเงินจอง/ดาวน์ → ใบจองของลูกค้าคนนี้ขึ้นคิว "รอการเงินยืนยัน" พร้อมรายละเอียดสลิป + แจ้งฝ่ายการเงิน
          if (r.slip) {
            try {
              const bks = await listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(orFail)
              const rf = slipRefundPlan(r.slip, c, bks, { today, by: me || '' }) // (v1.0.2843) สลิปคืนเงินให้ลูกค้า
              const sp = rf ? null : slipBookingPlan(r.slip, c, bks, { today })
              if (rf) {
                const can = isFinanceRole()
                if (rf.booking && can) { await updateDocData('bookings', rf.booking.id, rf.patch); saved.slip = { id: rf.booking.id, before: rf.before } }
                else if (rf.booking) notifyTeam({ type: 'finance', title: '💸 สลิปคืนเงินจอง รอการเงินยืนยัน', body: `${name} ใบจอง ${rf.booking.bookingNo || ''} · ${slipLine(r.slip)} — กด "โอนคืนลูกค้าแล้ว" ในหน้าคืนเงิน`, link: '/finance/refund', roles: ['finance'] })
                saved.lines.push(`${esc(slipRefundLine(rf, can, name))}${rf.booking ? ' <a data-go="/finance/refund">หน้าคืนเงิน</a>' : ''}`)
              } else if (sp?.booking) {
                await updateDocData('bookings', sp.booking.id, sp.data)
                saved.slip = { id: sp.booking.id, before: sp.before, slip: sp.data.paymentSlip }
                saved.lines.push(`${esc(slipDoneLine(sp, name))} <a data-go="/crm/bookings?id=${esc(sp.booking.id)}">เปิดใบจอง</a>`)
                notifyTeam({ type: 'finance', title: '💸 เซลส์แจ้งตรวจสอบยอดโอน (เงินจอง/ดาวน์)', body: `${name} ใบจอง ${sp.booking.bookingNo || ''} · ${slipLine(r.slip)}${sp.payee ? ` · ${sp.payee}` : ''} — กรุณาตรวจสอบว่ามีเงินเข้าบัญชีจริงแล้วยืนยันให้เซลส์`, link: '/finance/refund', roles: ['finance'] }).catch(() => {})
              } else if (sp?.verified) saved.lines.push(`ℹ️ การเงินยืนยันยอดโอนใบจองของ ${esc(name)} ไปแล้ว — เก็บสลิปไว้ในแฟ้ม`)
              else if (sp?.many) saved.lines.push(`ℹ️ ${esc(name)} มีหลายใบจองและยอดไม่ตรงใบไหน — เปิดใบจองแล้วกด 💸 แจ้งการเงินตรวจยอด เอง <a data-go="/crm/bookings">ใบจอง</a>`)
              else if (sp) saved.lines.push(`ℹ️ ยังไม่พบใบจองของ ${esc(name)} ในแอป — เก็บสลิปไว้แล้ว พอใบจองเข้าแอป (ซิงก์ Google Sheet หรือสร้างใบจอง) จะส่งให้การเงินตรวจให้เอง`), saved.waitBk = { slip: r.slip }, saved.bookPre = slipBookingPrefill(r.slip, c, bookOpts())
            } catch (e) { miss(e, 'ส่งสลิปให้การเงินตรวจ') }
          }
          // (v1.0.2696) 🚗 ใบขอทดลองขับ → ติ๊กว่ามีใบเซ็นแล้วในนัดทดลองขับวันนั้น · ยังไม่มีนัด = ปุ่มลงทดลองขับ (เติมให้)
          if (r.category === 'testdrive_form' && r.td) {
            try {
              const tds = await listLive('test_drives', companyScopeFilters(), 'date', 'desc', 300).catch(() => [])
              const m = tdFormMatch(r.td, c, tds, today)
              const nd = m?.drive ? null : tdFormDrive(r.td, c, tds, { today, staff: me })
              if (m?.drive) {
                await updateDocData('test_drives', m.drive.id, m.patch)
                saved.tdForm = { id: m.drive.id }
                saved.lines.push(`🚗 แนบใบขอทดลองขับในนัด ${esc(formatDate(m.drive.date))}${m.drive.time ? ` ${esc(m.drive.time)}` : ''}${r.td.signed ? ' — ลูกค้าเซ็นแล้ว ✓' : ' — ⚠️ ยังไม่เห็นลายเซ็นลูกค้า'} <a data-go="/crm/testdrive">นัดทดลองขับ</a>`)
              } else if (nd) { // (v1.0.2905) ข้อมูลครบ → ลงนัดให้เลย
                saved.tdForm = { id: await createDoc('test_drives', { ...nd, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }), isNew: true }
                saved.lines.push(`🚗 ลงนัดทดลองขับ ${esc(nd.model)} ${esc(formatDate(nd.date))} ${esc(nd.time)} แล้ว${nd.formSigned ? ' — ใบขอทดลองขับเซ็นแล้ว ✓' : ''} <a data-go="/crm/testdrive">นัดทดลองขับ</a>`)
              } else saved.lines.push(`🚗 ยังไม่มีนัดทดลองขับของ ${esc(name)} วันที่ ${esc(formatDate(m?.day || today))} — กด 🚗 ลงทดลองขับ (เติมชื่อ/รุ่น/เวลาให้)`)
            } catch (e) { miss(e, 'แนบใบขอทดลองขับในนัด') }
          }
          // (v1.0.2692) 📝 ใบจองกระดาษไม่ตรงกับในแอป → แจ้งเจ้าของ/คนคีย์ Sheet ให้แก้ (ครั้งเดียวต่อไฟล์)
          if (r.category === 'booking_form' && it.bkCheck?.booking && it.bkCheck.diffs?.length && !it.bkNotified) {
            it.bkNotified = true
            const b = it.bkCheck.booking
            notifyTeam({ type: 'sales', title: `📝 ใบจองกระดาษไม่ตรงกับในแอป ${b.bookingNo || ''} ${name}`.trim(), body: it.bkCheck.diffs.map(d => `${d.label}: กระดาษ ${d.paper} / ในแอป ${d.app}`).join(' · ') + ' — แก้ใน Google Sheet แล้วซิงก์', link: `/crm/bookings?id=${b.id}` }).catch(() => {})
            saved.lines.push('🔔 แจ้งเจ้าของ/ผู้จัดการให้แก้ใน Google Sheet แล้ว')
          }
          // (v1.0.2731) 📦 รับรถแล้วแต่ในแอปยังไม่ปิดส่งมอบ / ไม่ตรง → แจ้งคนคีย์ Sheet
          if (r.category === 'delivery_form' && it.bkCheck?.booking && (!it.bkCheck.delivered || it.bkCheck.diffs?.length || it.bkCheck.vinMissing) && !it.bkNotified) {
            it.bkNotified = true
            const b = it.bkCheck.booking
            notifyTeam({ type: 'sales', title: `📦 ใบส่งมอบรถ ${b.bookingNo || ''} ${name}: ${it.bkCheck.delivered ? 'ข้อมูลไม่ตรง' : 'ลูกค้ารับรถแล้ว แต่ในแอปยังไม่ปิดส่งมอบ'}`.trim(), body: deliveryCheckLines(it.bkCheck, r.booking).join(' · ') , link: `/crm/bookings?id=${b.id}` }).catch(() => {})
            saved.lines.push('🔔 แจ้งเจ้าของ/ผู้จัดการให้อัปเดตใน Google Sheet แล้ว')
          }
          // (v1.0.2777) 📤 ลูกค้าขอถอน แต่ในแอปยังไม่ถอน → แจ้งทีม (คนคีย์ Sheet)
          if (r.category === 'withdraw_form' && it.bkCheck?.booking && !it.bkCheck.withdrawn && !it.bkNotified) {
            it.bkNotified = true
            const b = it.bkCheck.booking
            notifyTeam({ type: 'sales', title: `📤 ลูกค้าขอถอนจอง ${b.bookingNo || ''} ${name}`.trim(), body: withdrawCheckLines(it.bkCheck, r.booking).join(' · ') + ' — ถอนในแอป และอัปเดตใน Google Sheet', link: `/crm/bookings?id=${b.id}` }).catch(() => {})
            saved.lines.push('🔔 แจ้งเจ้าของ/ผู้จัดการแล้ว')
          }
          const said = r.category === 'customer_doc' && !other ? finDocSaid(r.customer, today) : ''
          if (said) {
            await loadFinApps(c)
            const before = {}
            try {
              const res = await finDocsGotApply({ got: { q: name, said }, c, apps: finApps, save: async (id, data) => { const a = finApps.find(x => x.id === id); before.id = id; before.documents = a?.documents || []; before.added = (data.documents || []).filter(d => !before.documents.includes(d)); await updateDocData('finance_applications', id, data); if (a) Object.assign(a, data) } })
              if (res.saved?.documents) {
                saved.finApp = before
                const tl = res.text.split('\n')
                saved.lines.push(`🏦 ${esc(tl[0].replace(/^✅\s*/, ''))}`)
                // (v1.0.2630) บอกต่อทันทีว่ายังขาดอะไร / ครบแล้วส่งไฟแนนซ์ได้ + ปุ่มคัดลอกข้อความขอเอกสารที่ขาดส่งลูกค้า
                const last = tl[tl.length - 1] || ''
                if (/^ยังขาด|ครบแล้ว/.test(last.replace(/^🎉\s*/, ''))) saved.lines.push(`${/ครบแล้ว/.test(last) ? '' : '📌 '}${esc(last)} <a data-go="/finance/application">ใบยื่นไฟแนนซ์</a>`)
                if (res.copy && !saved.finCopy) saved.finCopy = res.copy
              } else if (/ยังไม่มีใบยื่นไฟแนนซ์/.test(res.text || '')) {
                // (v1.0.2683) ปุ่มเดียวเปิดใบยื่น ติ๊กเอกสารไฟล์นี้ + ที่เคยส่งมา (ไม่ต้องส่งเอกสารซ้ำ)
                const earlier = history.filter(h => h.category === 'customer_doc' && h.status === 'saved' && h.savedTo?.customerId === c.id && !h.savedTo?.other).map(h => `${h.title || ''} ${h.summary || ''}`)
                saved.finNew = finAppPrefillFromDoc(c, said, earlier, occupationFromText(r.customer?.occupation || ''))
                saved.lines.push(`💡 ${esc(name)} ยังไม่มีใบยื่นไฟแนนซ์ในแอป${saved.finNew.documents.length ? ` — เอกสารที่ได้แล้ว: ${esc(saved.finNew.documents.join(' · '))}` : ''}`)
              }
            } catch (e) { miss(e, 'ติ๊กเอกสารในใบยื่นไฟแนนซ์') }
          }
          // (v1.0.2648) สลิปเงินเดือน/Statement → ผ่อนไหวไหม (เทียบใบเสนอล่าสุด หรือรุ่นที่สนใจ)
          if (r.category === 'customer_doc' && !other && (r.customer?.income > 0 || r.customer?.debt > 0)) { try { const t = affordForDoc(r, c, await listLive('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500).catch(() => []), { today }); if (t) saved.lines.push(esc(t).replace(/\n/g, '<br>')) } catch {} }
          saved.lines.push(`🪪 บันทึกในแฟ้ม ${esc(name)} <a data-go="/crm/customers?id=${esc(c.id)}">เปิดแฟ้ม</a>`)
          // (v1.0.2638) แฟ้มของเซลส์คนอื่น → แจ้งเซลส์ผู้ดูแลว่ามีเอกสารใหม่
          const on = docOwnerNotice(r, c, me || '', { lines: saved.lines })
          if (on) { notifyTeam({ type: 'customer', title: on.title, body: on.body, link: on.link, names: on.names }).catch(() => {}); saved.lines.push(`🔔 แจ้ง ${esc(on.names[0])} (ผู้ดูแลลูกค้า) แล้ว`) }
          // (v1.0.2512) เล่มทะเบียนรถเก่า → รายการรถเทิร์นรอประเมิน (มีอยู่แล้ว = เติมช่องที่ว่าง)
          if (r.car) {
            try {
              const tis = await listLive('trade_ins', companyScopeFilters(), 'date', 'desc', 500).catch(orFail)
              const tp = tradeInPlan(r.car, c, tis, { today, by: me || '' })
              if (tp) tiRows = tp.create ? [tp.create, ...tis] : tis.map(t => t.id === tp.id ? { ...t, ...tp.patch } : t) // ราคาที่เพิ่งได้ ใช้ต่อในใบเสนอได้เลย
              if (tp?.create) { saved.tradeInId = await createDoc('trade_ins', { ...tp.create, companyId: c.companyId ?? myEffectiveCompanyId() ?? null }); saved.lines.push(`🔄 เพิ่มรถเทิร์น ${esc(tp.create.oldCar)} (${tp.create.offerPrice ? `เสนอรับซื้อ ${Number(tp.create.offerPrice).toLocaleString('en-US')} บาท` : 'รอประเมิน'}) <a data-go="/dms/tradein">เปิดดู</a>`) }
              if (tp?.info) saved.lines.push(esc(tp.info))
              if (tp?.note) saved.lines.push(`${esc(tp.note)} <a data-go="/dms/tradein">เปิดดู</a>`)
              if (tp?.id && Object.keys(tp.patch).length) {
                let okT = true
                try { await updateDocData('trade_ins', tp.id, tp.patch) } catch (e) { okT = false; miss(e, `${tp.offered ? `ราคารับซื้อรถเทิร์น ${Number(tp.patch.offerPrice).toLocaleString('en-US')} บาท` : 'เติมข้อมูลรถเทิร์น'} ของ ${name}`, { kind: 'trade', id: tp.id, data: tp.patch, before: tp.patch.offerPrice ? { offerPrice: '' } : {} }) }
                if (okT) saved.lines.push(tp.offered ? `🔄 ได้ราคารถเทิร์นแล้ว: เสนอรับซื้อ ${Number(tp.patch.offerPrice).toLocaleString('en-US')} บาท — บอกลูกค้า/ใส่ในใบเสนอราคาได้เลย <a data-go="/dms/tradein">เปิดดู</a>` : `🔄 เติมข้อมูลรถเทิร์นที่มีอยู่ <a data-go="/dms/tradein">เปิดดู</a>`) }
            } catch (e) { miss(e, 'รถเทิร์น') }
          }
        }
      }
      // (v1.0.2515) 👥 รายชื่อจากใบลงทะเบียน/นามบัตร → ลีดใหม่ (กันซ้ำแบบเดียวกับนำเข้า Excel)
      if (plan.leads && r.leads?.length) {
        try {
          // (v1.0.2531) ผู้จัดการเลือกเซลส์ผู้ดูแลได้ (เช่น เซลส์ที่อยู่บูธ) → ลีดเข้าบริษัทของเซลส์คนนั้น + นัดติดตาม 3 ครั้งให้
          const owner = isManager ? (it.leadTo || '') : (me || '')
          const cid = (owner && findStaffCompany(staffList || [], owner)) || myEffectiveCompanyId() || null
          const lsrc = DOC_LINKS[r.category]?.leadSource || '', ev = lsrc ? null : leadEvents.find(e => e.id === leadEvOf(it)) || null
          const lp = planLeadImport(leadRowsFromDoc(r, lsrc || (ev ? 'event' : 'walk-in')), await loadCustomers(), { assignedTo: owner })
          saved.leadIds = []
          let fu = 0
          for (const d of lp.creates) { try { const doc = { ...d, ...(ev ? { source: 'event', eventId: ev.id, eventName: ev.title || '' } : {}), stageChangedAt: new Date().toISOString(), companyId: cid }; const id = await createDoc('customers', doc); saved.leadIds.push(id); customers?.push({ ...doc, id }); if (owner) fu += await scheduleLeadFollowups(doc, id).catch(() => 0) } catch (e) { miss(e, `ลีด ${d.firstName || d.phone || ''}`) } }
          saved.lines.push(`👥 เพิ่มลีดใหม่ ${saved.leadIds.length} คน${lp.duplicates.length ? ` · มีอยู่แล้ว ${lp.duplicates.length} คน (ไม่เพิ่มซ้ำ)` : ''} <a data-go="/crm/customers">เปิดรายชื่อ</a>`)
          // (v1.0.2876) 📒 สมุดติดตาม: จดผลคุย + นัดตามวันที่เขียน ของคนที่มีอยู่แล้ว (ลีดใหม่ = นัดตามวันที่เขียนด้วย)
          const fresh = new Set(saved.leadIds), log = followLogPlan(r.leads, customers || [], { can: c => isManager || !c.assignedTo || c.assignedTo === me, today })
          saved.logNotes = []; saved.logFus = []
          for (const h of log.hits) {
            const cid2 = h.c.companyId ?? myEffectiveCompanyId() ?? null, isNew = fresh.has(h.c.id), text = isNew ? '' : followLogNote(h)
            try {
              if (text) saved.logNotes.push(await createDoc('customer_notes', { customerId: h.c.id, customer: customerFullName(h.c), type: 'internal', text, staff: me, time: new Date().toISOString(), pinned: false, companyId: cid2 }))
              const t = h.next && followLogTask(h, { today, followups: await listLive('followups', [['customerId', '==', h.c.id]], 'dueDate', 'asc', 30).catch(() => []) })
              if (t) saved.logFus.push(await createDoc('followups', { ...t, salesperson: t.salesperson || me || '', companyId: cid2 }))
            } catch (e) { miss(e, `บันทึกติดตามของ ${h.c.firstName || 'ลูกค้า'}`) }
          }
          if (saved.logNotes.length || saved.logFus.length) saved.lines.push(`📒 ${[saved.logNotes.length && `จดผลคุยลงแฟ้มลูกค้า ${saved.logNotes.length} คน`, saved.logFus.length && `นัดติดตามตามวันที่เขียน ${saved.logFus.length} นัด`].filter(Boolean).join(' · ')} <a data-go="/crm/followup">เปิดนัดติดตาม</a>`)
          if (fu) saved.lines.push(`📅 นัดติดตามให้ ${esc(owner)} แล้ว ${fu} นัด (ขึ้นในงานวันนี้)`)
          if (ev && saved.leadIds.length) saved.lines.push(`🎪 นับเป็นลีดจากงาน ${esc(ev.title || 'งาน/บูธ')} (ดูผลงานบูธได้ที่หน้างาน/อีเวนต์) <a data-go="/marketing/events">เปิดดู</a>`)
        } catch {}
      }
      // (v1.0.2637) 🚚 รถเข้า → รายการรถเข้า (ผู้จัดการ) + แจ้งเซลส์ที่ลูกค้าจองรอรุ่น/สีนี้
      if (plan.stock && it.stockPlan) {
        const sp = it.stockPlan
        if (isManager && sp.fresh.length) {
          saved.recvIds = []
          for (const row of receivingRows(sp.fresh, { today })) { try { saved.recvIds.push(await createDoc('vehicle_receiving', { ...row, companyId: myEffectiveCompanyId() ?? null })) } catch {} }
          if (saved.recvIds.length) saved.lines.push(`🚚 เพิ่มในรายการรถเข้าแล้ว ${saved.recvIds.length} คัน (รอตรวจ PDI ก่อนเข้าสต็อกขาย) <a data-go="/dms/receiving">เปิดดู</a>`)
        }
        // (v1.0.2984) รอย/ของขาดในใบส่งรถ → ใบตรวจ PDI ของคันนั้น
        if (r.cars.some(c => c.damage?.length)) {
          try {
            const dp = damagePlan(r.cars, await listLive('pdi', companyScopeFilters(), 'startDate', 'desc', 300), { today })
            for (const row of dp.add) (saved.links = saved.links || []).push({ col: 'pdi', id: await createDoc('pdi', { ...row, companyId: myEffectiveCompanyId() ?? null, source: 'ai-doc' }) })
            for (const u of dp.upd) { await updateDocData('pdi', u.id, { defects: u.defects }); (saved.links = saved.links || []).push({ col: 'pdi', id: u.id, before: { defects: u.before }, patch: { defects: u.defects } }) }
            if (dp.add.length + dp.upd.length) saved.lines.push(`🔍 จดรอย/ของขาดลงใบตรวจรถแล้ว ${dp.add.length + dp.upd.length} คัน <a data-go="/dms/pdi">เปิดหน้า PDI</a>`)
          } catch { saved.failed.push('รอยรถในใบตรวจ PDI') }
        }
        let told = 0
        for (const m of sp.matches) {
          const n = stockMatchNotice(m)
          if (!m.booking.salesName) continue
          try { await notifyTeam({ type: 'stock', title: n.title, body: n.body, link: '/crm/bookings?id=' + encodeURIComponent(m.booking.id), names: [m.booking.salesName] }); told++ } catch {}
        }
        if (sp.matches.length) saved.lines.push(`🔑 แจ้งเซลส์แล้ว ${told} คน — รถตรงกับลูกค้าที่จองรอ (ใส่เลขตัวถังในใบจอง/Sheet เอง) <a data-go="/dms/color-matrix">ตารางสีรถ</a>`)
      }
      // (v1.0.2737) 🗓️ ตารางนัดส่งมอบ → แจ้งเซลส์แต่ละคนให้บอกลูกค้า
      if (it.dplan) saved.lines.push(...deliveryPlanLines(it.dplan).map(esc))
      if (plan.dplan && it.dplan) {
        // (v1.0.2780) ใบจองที่ยังไม่มีวันนัด → ใส่วันจากตารางให้ (วันที่มีอยู่แล้วไม่แตะ)
        const dated = []
        for (const x of it.dplan.rows.filter(x => x.state === 'nodate' && x.b?.id && x.row.date)) {
          try {
            const cur = await readDoc('bookings', x.b.id)
            if (!cur || cur.deleted || String(cur.deliveryDate || '').trim()) continue
            await updateDocData('bookings', x.b.id, { deliveryDate: x.row.date, __fromSheet: true })
            x.b.deliveryDate = x.row.date; dated.push({ id: x.b.id, date: x.row.date })
          } catch { saved.failed.push(`วันนัดส่งมอบใบจอง ${x.b.bookingNo || ''}`) }
        }
        if (dated.length) { saved.planDates = dated; saved.lines.push(`🗓️ ใส่วันนัดส่งมอบในใบจองแล้ว ${dated.length} ใบ`) }
        const vf = planVinFills(it.dplan, await bookingsCached().catch(() => [])) // (v1.0.2905) เลขตัวถังในตาราง → ใบจองที่ยังว่าง
        if (vf.length) await saveBookingFills({ fills: vf }, saved)
        let told = 0
        for (const [seller, list] of Object.entries(it.dplan.bySeller)) {
          const n = deliveryPlanNotice(seller, list)
          try { await notifyTeam({ type: 'sales', title: n.title, body: n.body, link: '/crm/bookings', names: [seller] }); told++ } catch {}
        }
        if (told) saved.lines.push(`🔔 แจ้งเซลส์ ${told} คนให้บอกลูกค้าเรื่องวันรับรถแล้ว`)
      }
      // (v1.0.2779) 🪪 ป้ายทะเบียนมาแล้ว → เติมป้ายขาวในใบจอง + บอกเซลส์
      // (v1.0.2785) 📋 รายการจองหลายคัน → เติมเลขถัง/วันส่งมอบที่ยังว่าง
      if (it.comm) saved.lines.push(...commissionLines(it.comm).map(esc))
      if (it.blist) saved.lines.push(...bookingListLines(it.blist).map(esc))
      if (plan.blist && it.blist?.fills.length) await saveBookingFills(it.blist, saved)
      if (it.flist) { saved.lines.push(...finListLines(it.flist).map(esc)); if (plan.finlist) await saveFinList(it, saved) }
      if (it.fpay) { saved.lines.push(...finPayLines(it.fpay).map(esc)); if (plan.finpay) await saveFinPay(it.fpay, saved) }
      if (it.plates) saved.lines.push(...plateListLines(it.plates).map(esc))
      if (plan.plates && it.plates?.fill.length) await savePlates(it.plates, saved)
      // (v1.0.2643) 🎯 เป้าขาย → หน้าเป้าทั้งปี (ผู้จัดการ) · เก็บค่าเดิมไว้ยกเลิกได้
      if (plan.target && it.tgtPlan && isManager && (it.tgtPlan.changed.length || it.tgtPlan.money)) {
        const tp = it.tgtPlan, d = it.budgetDoc
        try {
          if (d?.id) {
            await updateDocData('sales_budgets', d.id, { units: tp.units, targets: tp.targets })
            saved.budget = { id: d.id, before: { units: Array.isArray(d.units) ? d.units : Array(12).fill(0), targets: Array.isArray(d.targets) ? d.targets : Array(12).fill(0) } }
          } else {
            const id = await createDoc('sales_budgets', { year: tp.year, units: tp.units, targets: tp.targets, focBudget: Array(12).fill(0), companyId: myEffectiveCompanyId() ?? null })
            saved.budget = { id, before: { units: Array(12).fill(0), targets: Array(12).fill(0) } }
          }
          saved.lines.push(`🎯 ใส่เป้าปี ${tp.year + 543} แล้ว (${tp.changed.length} เดือน) <a data-go="/finance/sales-budget?y=${tp.year}">เปิดหน้าเป้าทั้งปี</a>`)
        } catch { saved.lines.push('⚠️ ใส่เป้าไม่สำเร็จ — ลองใหม่ หรือกรอกเองในหน้าเป้าทั้งปี') }
      }
      // สิทธิ์ไม่ถึง → ส่งคำขอให้ผู้จัดการยืนยัน (ส่งสำเร็จก่อน ค่อยบอกว่าส่งแล้ว)
      const asked = []
      for (const x of saved.needOk) { try { await askManager(x, { title: r.title || it.name, aiDocId: it.histId || '' }); asked.push(x) } catch { saved.failed.push(x.label) } }
      saved.needOk = asked
      if (asked.length) saved.lines.push(`⏳ ส่งให้ผู้จัดการยืนยันแล้ว:<br>${asked.map(x => `${HANDOFF_ICON[x.kind]} ${esc(x.label)}`).join('<br>')}`)
      if (saved.failed.length) saved.lines.push(`<span style="color:var(--warning);font-weight:700">⚠️ บันทึกไม่สำเร็จ: ${saved.failed.map(esc).join(' · ')}</span> ${asked.length ? ' — ลองใหม่อีกครั้ง หรือให้ผู้จัดการทำให้' : ' <button class="btn btn-secondary btn-sm" data-act="retry-save">🔁 บันทึกใหม่ทั้งใบ</button>'}`)
      if (!saved.lines.length) saved.lines.push('📚 เก็บสรุปไว้ในประวัติเอกสารด้านล่าง')
      if (r.links?.length && !it.plan.links && !saved.links?.length) for (const w of [...new Set((it.lplan?.blocked || []).map(b => b.why))].slice(0, 3)) saved.lines.push(`⚠️ ยังไม่ได้เข้าหน้างาน: ${esc(w)}`) // (v1.0.2937)
      if (PERSON_CATEGORIES.includes(r.category) && !saved.customerId && !saved.needOk.length) saved.loose = !!it.histId, saved.lines.push(`👤 ยังไม่รู้ว่าเป็นของลูกค้าคนไหน${r.customer?.name ? ` (ในเอกสารชื่อ ${esc(r.customer.name)})` : ''}${it.histId ? ` — บอกตรงนี้ได้เลย ระบบลงข้อมูลให้ครบทุกที่${r.customer?.name ? ' · พิมพ์เบอร์ใหม่ = เพิ่มเป็นลูกค้าใหม่' : ''}` : ''}`)
      // (v1.0.2921) ขายต่อได้ทันที: รถเทิร์น/ทดลองขับ/เอกสารลูกค้า → ใบเสนอราคา (มีใบจองค้างอยู่แล้ว = ไม่ชวน)
      if (saved.customerId && QUOTE_NEXT_CATS.includes(r.category) && !saved.other) {
        try { saved.quoteNext = await quoteNextFor(r, saved.customerId, tiRows) } catch { /* แค่ไม่มีปุ่มลัด */ }
      }
      it.saved = saved
      const savedTo = { ...(r.category === 'customer_doc' && r.customer?.docTypes?.length ? { docTypes: r.customer.docTypes } : {}), ...(saved.finAns ? { finAns: saved.finAns } : {}), programIds: saved.programIds, kbId: saved.kbId, ...(saved.taskIds?.length ? { taskIds: saved.taskIds } : {}), ...(saved.links?.length ? { links: saved.links } : {}), customerId: saved.customerId, customerName: saved.customerName, noteId: saved.noteId, tradeInId: saved.tradeInId || '', leadIds: saved.leadIds || [], ...(saved.logNotes?.length ? { logNotes: saved.logNotes } : {}), ...(saved.logFus?.length ? { logFus: saved.logFus } : {}), ...(saved.recvIds?.length ? { recvIds: saved.recvIds } : {}), ...(saved.chatFollowupId ? { chatFollowupId: saved.chatFollowupId } : {}), ...(saved.csatId ? { csatId: saved.csatId } : {}), ...(saved.complaintId ? { complaintId: saved.complaintId } : {}), ...(saved.plates?.length ? { plates: saved.plates } : {}), ...(saved.planDates?.length ? { planDates: saved.planDates } : {}), ...(saved.bkFills?.length ? { bkFills: saved.bkFills } : {}), ...(saved.budget ? { budget: saved.budget } : {}), ...(saved.finPay?.length ? { finPay: saved.finPay } : {}), ...(saved.finList?.length ? { finList: saved.finList } : {}), ...(saved.bankOk?.length ? { bankOk: saved.bankOk } : {}), ...(saved.quoteId ? { quoteId: saved.quoteId } : {}), ...(saved.tdForm?.isNew ? { tdNewId: saved.tdForm.id } : {}), ...(saved.quoteAccept ? { quoteAccept: saved.quoteAccept } : {}), ...(saved.finResult ? { finResult: { ...saved.finResult, followupId: saved.finFollowupId || '' } } : {}), ...(saved.slip ? { slip: saved.slip } : {}), ...(saved.waitBk ? { waitBk: saved.waitBk } : {}), ...(saved.insId ? { insId: saved.insId } : {}), ...(saved.insPatch ? { insPatch: saved.insPatch } : {}), ...(saved.other ? { other: saved.other } : {}) }
      const pending = isLooseDoc(r.category, savedTo) && !saved.needOk.length ? docPending(r) : null // ยังไม่รู้ว่าของใคร → เก็บผลอ่านไว้ลงให้ครบตอนบอกชื่อ
      if (it.histId) updateDocData(COL, it.histId, { status: 'saved', pending, savedTo }).catch(() => {})
      if (!isAuto || saved.failed.length) showToast(saved.failed.length ? '⚠️ บันทึกได้บางส่วน — ดูในการ์ด' : saved.needOk.length ? '✅ บันทึกแล้ว · บางส่วนรอผู้จัดการยืนยัน' : '✅ บันทึกแล้ว', saved.failed.length ? 'warning' : 'success')
      else if (saved.close?.length) showToast(`🔁 มีแคมเปญเดิม ${saved.close.length} รายการที่รอบใหม่มาแทน — กดปิดของเดิมได้ในการ์ด`, 'info')
    } finally { it.saving = false; if (alive()) { renderItem(it); loadHistory() } }
    if (saved.newCustId && alive()) await rematchWaiting().catch(() => {})
  }

  // (v1.0.2509) โปร/เรทใหม่ → ประกาศทีมขายแตะเดียว (แจ้งในแอป + LINE ของคนที่ลงทะเบียน แบบเดียวกับประกาศในศูนย์บัญชาการ)
  async function announceIt(it) {
    const note = announceNote(it.res)
    if (!note || it.saved?.announced) return
    const ok = await confirmDialog({ title: '📢 ประกาศทีมขาย', message: esc(note).replace(/\n/g, '<br>'), confirmText: '📢 ส่งประกาศ' })
    if (!ok) return
    const m = announceMessage('sales', note, me || '')
    try { await notifyTeam({ type: 'announce', title: m.title, body: m.body, link: m.link, roles: m.roles, names: m.names }); it.saved.announced = true; showToast('📢 ประกาศทีมขายแล้ว', 'success'); renderItem(it) }
    catch { showToast('ส่งไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
  }

  async function closeOld(it) {
    const s = it.saved
    if (!s?.close?.length || s.closed) return
    s.closed = []
    for (const { p, end } of s.close) { try { await updateDocData('sales_programs', p.id, { dateTo: end }); s.closed.push({ id: p.id, oldTo: p.dateTo || '' }) } catch {} }
    if (it.histId && s.closed.length) updateDocData(COL, it.histId, { closed: s.closed }).catch(() => {})
    showToast(s.closed.length ? `✅ ปิดแคมเปญเดิม ${s.closed.length} รายการ — เซลส์จะเห็นเฉพาะรอบใหม่` : 'ปิดไม่สำเร็จ', s.closed.length ? 'success' : 'error')
    renderItem(it)
  }

  // (v1.0.2531) ยกเลิกลีดจากใบลงทะเบียน → ลบนัดติดตามที่สร้างให้ด้วย (ไม่ให้ค้างในงานวันนี้)
  async function undoFollowLog(s) { // (v1.0.2876)
    for (const id of s.logNotes || []) await softDelete('customer_notes', id).catch(() => {})
    for (const id of s.logFus || []) await softDelete('followups', id).catch(() => {})
  }
  async function dropLeadFollowups(customerId) {
    try { for (const f of await listLive('followups', [['customerId', '==', customerId]], 'dueDate', 'asc', 20)) if (f.status !== 'done') await softDelete('followups', f.id).catch(() => {}) } catch { /* ข้าม */ }
  }
  // (v1.0.2752) เซลส์ลบรถเทิร์นเองไม่ได้ (กฎให้ผู้จัดการ) → ขอผู้จัดการยืนยันการลบ แทนที่จะบอกว่ายกเลิกแล้วทั้งที่ยังอยู่
  // + ถอนคำขอของเอกสารนี้ที่ยังรออยู่ (ไม่งั้นผู้จัดการกดยืนยันทีหลัง ของที่ยกเลิกจะกลับมา)
  async function undoTradeIn(id, name, docId, title) {
    for (const q of requests.filter(q => docId && q.aiDocId === docId && q.status === 'pending')) { try { await updateDocData(HANDOFF_COL, q.id, { status: 'cancelled' }); q.status = 'cancelled' } catch { /* ข้าม */ } }
    if (!id) return ''
    try { await softDelete('trade_ins', id); return '' } catch (e) {
      if (!isDenied(e)) return ' · ⚠️ ลบรถเทิร์นไม่สำเร็จ ลบเองได้ที่หน้ารถเทิร์น'
      try { await askManager({ kind: 'trade', id, data: { deleted: true, deletedAt: new Date().toISOString() }, label: `ลบรถเทิร์น${name ? ` ของ ${name}` : ''} (ยกเลิกการบันทึก)` }, { title }); return ' · รถเทิร์นรอผู้จัดการยืนยันลบ' } catch { return ' · ⚠️ ลบรถเทิร์นไม่สำเร็จ — แจ้งผู้จัดการ' }
    }
  }
  // (v1.0.2763) ความรู้ที่ผู้จัดการยืนยันแล้ว เซลส์ลบเองไม่ได้ — เดิมบอกว่ายกเลิกแล้วทั้งที่ LAMI ยังใช้ตอบอยู่
  async function undoKb(id, title) {
    if (!id) return ''
    try { await softDelete('kb_articles', id); return '' } catch (e) {
      if (!isDenied(e)) return ' · ⚠️ ลบความรู้ไม่สำเร็จ ลบเองได้ที่คลังความรู้'
      try { await askManager({ kind: 'kb', id, data: { deleted: true, deletedAt: new Date().toISOString() }, label: `ลบความรู้: ${title || 'จากเอกสาร'} (ยกเลิกการบันทึก)` }, { title }); return ' · ⏳ ส่งผู้จัดการยืนยันลบความรู้แล้ว' } catch { return ' · ⚠️ ลบความรู้ไม่สำเร็จ แจ้งผู้จัดการลบให้' }
    }
  }
  // (v1.0.2801) บันทึกได้บางส่วน → เอาส่วนที่เข้าแล้วออก แล้วบันทึกใหม่ทั้งใบ (ไม่ซ้ำ)
  async function retrySave(it) {
    if (!it.saved?.failed?.length || it.saving) return
    await undoItem(it, true)
    if (!it.saved) await saveItem(it)
  }
  async function undoItem(it, quiet = false) {
    const s = it.saved
    if (!s) return
    const ok = quiet || await confirmDialog({ title: '↩️ ยกเลิกการบันทึก', message: 'เอาแคมเปญ ความรู้ และบันทึกในแฟ้มลูกค้าที่เพิ่งบันทึกจากไฟล์นี้ออก?', confirmText: 'ยกเลิกการบันทึก', danger: true })
    if (!ok) return
    for (const id of s.programIds) await softDelete('sales_programs', id).catch(() => {})
    const askKb = await undoKb(s.kbId, it.res?.title || it.name)
    if (s.noteId) await softDelete('customer_notes', s.noteId).catch(() => {})
    const ask = await undoTradeIn(s.tradeInId, s.customerName, it.histId, it.res?.title || it.name)
    for (const id of s.leadIds || []) { await softDelete('customers', id).catch(() => {}); await dropLeadFollowups(id) }
    await undoFollowLog(s)
    for (const id of s.recvIds || []) await softDelete('vehicle_receiving', id).catch(() => {})
    for (const id of s.taskIds || []) await softDelete('tasks', id).catch(() => {})
    const linkLeft = await undoLinks(s.links)
    if (s.finApp?.id) { // เอาออกเฉพาะที่เอกสารนี้ติ๊กให้ — ที่คนอื่นติ๊กทีหลังอยู่ครบ
      const lv = await readFresh(() => readDoc('finance_applications', s.finApp.id))
      const documents = lv?.documents && s.finApp.added ? lv.documents.filter(d => !s.finApp.added.includes(d)) : s.finApp.documents
      await updateDocData('finance_applications', s.finApp.id, { documents }).catch(() => {})
    }
    if (s.tdForm?.isNew) await softDelete('test_drives', s.tdForm.id).catch(() => {})
    else if (s.tdForm?.id) await updateDocData('test_drives', s.tdForm.id, { formSigned: null, formAt: null }).catch(() => {})
    if (s.slip?.id) await undoSlip(s.slip)
    if (s.insId) await softDelete('insurance_renewals', s.insId).catch(() => {})
    if (s.insPatch?.id) await updateDocData('insurance_renewals', s.insPatch.id, s.insPatch.before).catch(() => {})
    if (s.finFollowupId) await softDelete('followups', s.finFollowupId).catch(() => {})
    if (s.chatFollowupId) await softDelete('followups', s.chatFollowupId).catch(() => {})
    if (s.csatId) await softDelete('csat', s.csatId).catch(() => {})
    if (s.complaintId) await softDelete('complaints', s.complaintId).catch(() => {})
    await undoPlates(s.plates)
    await undoBookingFills(s.bkFills)
    await undoPlanDates(s.planDates)
    if (s.budget?.id) await updateDocData('sales_budgets', s.budget.id, s.budget.before).catch(() => {})
    if (s.quoteId) await softDelete('quotations', s.quoteId).catch(() => {})
    if (s.quoteAccept?.id) await updateDocData('quotations', s.quoteAccept.id, { status: s.quoteAccept.before, acceptedAt: null, acceptedVia: null }).catch(() => {})
    await undoFinList(s.finList)
    await undoFinPay(s.finPay)
    if (s.bankOk) { await undoBankSlips(s.bankOk); bkCache = null }
    await undoFinBooking(s.finResult?.booking)
    if (s.newCustId) { // (v1.0.2905) ลูกค้าที่เพิ่มจากไฟล์นี้ — มีเอกสาร/งานอื่นผูกแล้วไม่ลบ
      const used = items.some(x => x !== it && x.saved?.customerId === s.newCustId)
      if (!used && !((customers || []).find(x => x.id === s.newCustId)?.bookingId)) {
        await softDelete('customers', s.newCustId).catch(() => {}); await dropLeadFollowups(s.newCustId)
        customers = (customers || []).filter(x => x.id !== s.newCustId)
        it.custId = ''; await matchCustomer(it).catch(() => {})
      }
    }
    if (s.finResult?.id) { await updateDocData('finance_applications', s.finResult.id, s.finResult.before).catch(() => {}); const a = finApps?.find(x => x.id === s.finResult.id); if (a) Object.assign(a, s.finResult.before) }
    for (const x of s.closed || []) await updateDocData('sales_programs', x.id, { dateTo: x.oldTo || '' }).catch(() => {})
    if (s.custPatch && s.customerId) {
      const back = undoPatch(s.custPatch, s.custBefore, await readFresh(() => readDoc('customers', s.customerId)))
      if (Object.keys(back).length) await updateDocData('customers', s.customerId, back).catch(() => {})
      const c = (customers || []).find(x => x.id === s.customerId); if (c) Object.assign(c, back)
    }
    if (it.histId) updateDocData(COL, it.histId, { status: 'read', savedTo: {}, closed: [] }).catch(() => {})
    it.saved = null
    if (quiet) return
    showToast('↩️ ยกเลิกการบันทึกแล้ว' + askKb + ask + undoLinksText(linkLeft), 'info')
    renderItem(it); loadHistory()
  }

  // ── แสดงผล ──
  // ลูกค้าที่เลือกไว้ (มั่นใจ/เลือกเอง) และรับ LINE OA ได้ → ปุ่มส่งข้อความตอบ
  function chatLineCust(it) {
    if (!it?.res?.chat?.reply || !it.plan?.customer || !it.custId) return null
    const c = (customers || []).find(x => x.id === it.custId)
    return canPushLine(c) ? c : null
  }
  // บันทึกได้โดยไม่ต้องตรวจทีละใบ (เงื่อนไขเดียวกับ ⚡ บันทึกให้เลย) — รายชื่อลีด/รถเข้า/เป้าขาย/อ่านไม่จบ/ลูกค้าไม่ชัด ต้องเปิดดูเอง
  // (v1.0.2779) เติมป้ายขาวเฉพาะใบที่ยังว่าง (อ่านค่าล่าสุดก่อน) · __fromSheet = ไม่นับเป็น "แก้ในแอป" การซิงก์ Sheet จึงทำงานตามปกติ
  async function savePlates(pc, saved) {
    saved.plates = saved.plates || []
    const done = []
    for (const x of pc.fill) {
      try {
        const cur = await readDoc('bookings', x.b.id)
        if (!cur || cur.deleted || String(cur.whitePlate || '').trim()) continue
        await updateDocData('bookings', x.b.id, { whitePlate: x.row.plate, __fromSheet: true })
        x.b.whitePlate = x.row.plate
        saved.plates.push({ id: x.b.id, plate: x.row.plate }); done.push(x)
      } catch { (saved.failed = saved.failed || []).push(`ป้ายขาวใบจอง ${x.b.bookingNo || ''}`) }
    }
    if (!done.length) return 0
    let told = 0
    for (const [seller, list] of Object.entries(pc.bySeller)) {
      const mine = list.filter(x => done.includes(x))
      if (!mine.length) continue
      const n = plateSellerNotice(mine)
      try { await notifyTeam({ type: 'sales', title: n.title, body: n.body, link: '/dms/plates', names: [seller] }); told++ } catch { /* ข้าม */ }
    }
    saved.lines?.push(`🪪 ใส่ป้ายขาวในใบจองแล้ว ${done.length} ใบ${told ? ` · แจ้งเซลส์ ${told} คนแล้ว` : ''} <a data-go="/dms/plates">ดูติดตามป้าย</a>`)
    return done.length
  }
  // (v1.0.2785) เติมเฉพาะช่องที่ยังว่าง ณ ตอนกดบันทึก · เลขถังที่ใบอื่นใช้อยู่ไม่เติม
  async function saveBookingFills(bc, saved) {
    const done = []; saved.bkFills = saved.bkFills || []
    const all = await bookingsCached().catch(() => [])
    for (const x of bc.fills) {
      try {
        const cur = await readDoc('bookings', x.b.id)
        if (!cur || cur.deleted || isCancelled(cur)) continue
        const patch = Object.fromEntries(Object.entries(x.fill).filter(([k]) => !String(cur[k] || '').trim()))
        if (patch.vin && vinOwner(patch.vin, all, x.b.id)) delete patch.vin
        if (!Object.keys(patch).length) continue
        await updateDocData('bookings', x.b.id, { ...patch, __fromSheet: true })
        Object.assign(x.b, patch); done.push({ b: { ...cur, ...patch, id: x.b.id }, patch })
        saved.bkFills.push({ id: x.b.id, ...patch })
      } catch { (saved.failed = saved.failed || []).push(`ใบจอง ${x.b.bookingNo || x.b.custName || ''}`) }
    }
    const vins = done.filter(d => d.patch.vin)
    if (vins.length) syncStockForBookings(vins.map(d => d.b), undefined, all).catch(() => {})
    const bySeller = {}
    for (const d of vins) if (d.b.salesName) (bySeller[d.b.salesName] = bySeller[d.b.salesName] || []).push(d.b)
    for (const [seller, list] of Object.entries(bySeller)) notifyTeam({ type: 'sales', title: `🚗 ลูกค้าได้เลขตัวถังแล้ว ${list.length} คัน`, body: list.map(b => `${b.custName || '-'} ${b.model || ''} …${String(b.vin).slice(-6)}`).join(' · '), link: list.length === 1 ? `/crm/bookings?id=${list[0].id}` : '/crm/bookings', names: [seller] }).catch(() => {})
    if (done.length) saved.lines?.push(`➕ เติมข้อมูลในใบจองแล้ว ${done.length} ใบ${Object.keys(bySeller).length ? ` · แจ้งเซลส์ ${Object.keys(bySeller).length} คน` : ''}`)
    return done.length
  }
  async function undoBookingFills(list) {
    for (const x of list || []) {
      const cur = await readDoc('bookings', x.id).catch(() => null)
      if (!cur) continue
      const back = Object.fromEntries(['vin', 'deliveryDate'].filter(k => x[k] && cur[k] === x[k]).map(k => [k, '']))
      if (!Object.keys(back).length) continue
      await updateDocData('bookings', x.id, { ...back, __fromSheet: true }).catch(() => {})
      if (back.vin === '') releaseSwappedVin(x.vin, '', await bookingsCached().catch(() => []), x.id).catch(() => {})
    }
  }
  async function undoPlanDates(list) {
    for (const x of list || []) {
      const cur = await readDoc('bookings', x.id).catch(() => null)
      if (cur && cur.deliveryDate === x.date) await updateDocData('bookings', x.id, { deliveryDate: '', __fromSheet: true }).catch(() => {})
    }
  }
  // (v1.0.2908) 💸 ไฟแนนซ์โอนค่ารถแล้ว → ลงในใบจอง (ไม่ทับยอดที่มีคนลงไว้)
  async function saveFinPay(fp, saved) {
    const done = []; saved.finPay = []
    for (const x of fp.ok) {
      const patch = finPayPatch(x, today)
      try {
        const cur = await readDoc('bookings', x.b.id)
        if (!cur || cur.deleted || Number(cur.finPaidAmount) > 0) continue
        await updateDocData('bookings', x.b.id, { ...patch, __fromSheet: true })
        saved.finPay.push({ id: x.b.id, amount: patch.finPaidAmount }); done.push(x)
      } catch { saved.failed.push(`ลงยอดโอนค่ารถ ${x.b.custName || x.b.bookingNo || ''}`) }
    }
    bkCache = null
    if (done.length) saved.lines.push(`✅ ลงในใบจองแล้ว ${done.length} คันว่าไฟแนนซ์โอนค่ารถแล้ว <a data-go="/finance">คันที่ยังรอเงิน</a>`)
  }
  async function undoFinPay(list) {
    for (const x of list || []) {
      const cur = await readDoc('bookings', x.id).catch(() => null)
      if (cur && Number(cur.finPaidAmount) === x.amount) await updateDocData('bookings', x.id, { finPaidAmount: 0, finPaidDate: '', finPaidRef: '', __fromSheet: true }).catch(() => {})
    }
    if (list?.length) bkCache = null
  }
  async function undoPlates(list) {
    for (const x of list || []) {
      const cur = await readDoc('bookings', x.id).catch(() => null)
      if (cur && cur.whitePlate === x.plate) await updateDocData('bookings', x.id, { whitePlate: '', __fromSheet: true }).catch(() => {})
    }
  }
  async function setOwnPlate(it) {
    const own = it.res?.car?.own
    try {
      const n = await savePlates(plateListCheck(ownCarPlateRows(own), await bookingsCached()), {})
      if (n) { own.whiteMissing = false; showToast(`✅ ใส่ป้ายขาว ${own.plate} ในใบจอง ${own.bookingNo} แล้ว`, 'success'); renderItem(it) }
      else showToast('ใบจองนี้มีป้ายขาวแล้ว หรือหาใบจองไม่เจอ', 'warning')
    } catch { showToast('❌ บันทึกไม่สำเร็จ', 'error') }
  }
  function quickSaveOk(it) {
    const r = it.res
    if ((it.lplan?.notes || []).some(n => /^(?:⚠️|🛒|รุ่น|ราคา|เงินดาวน์)/.test(n))) return false // (v1.0.2943) แก้รุ่น/ราคาในใบจอง หรือมีคำเตือน → ให้คนกดเอง
    return !!r && !(it.staffAsk || []).some(n => !staffNames()[n]) && it.status === 'done' && !it.saved && !it.saving && !r.partial && !r.retake && !it.slipDup && !(PERSON_CATEGORIES.includes(r.category) && !(it.plan?.customer && it.custId) && !(it.plan?.newCust && it.newCust)) && !['lead_list', 'stock_list', 'plate_list', 'booking_list', 'commission_list', 'delivery_plan', 'sales_target', 'shift_schedule', 'bank_statement', 'finance_payout', 'car_order', 'holiday_notice'].includes(r.category) && !(r.links && !it.plan?.links) && !r.rivalAuto
  }
  // (v1.0.2662) อ่านเสร็จหลายไฟล์ (ปิด ⚡ ไว้) → ปุ่มเดียว ✅ บันทึกทั้งหมด
  let bulkBusy = false
  // (v1.0.2756) ไฟล์ที่ล้มเพราะเน็ต/AI ล่ม: ปุ่มเดียวลองใหม่ทั้งหมด · เน็ตกลับมา → อ่านต่อให้เอง
  function retryNet() {
    for (const x of items) if (x.status === 'error' && x.net) { Object.assign(x, { status: 'wait', force: true, res: null, err: '', saved: null }); renderItem(x) }
    pump()
  }
  const onOnline = () => { if (!alive()) return window.removeEventListener('online', onOnline); retryNet() }
  window.addEventListener('online', onOnline)
  const onLeave = e => { if (!alive()) return window.removeEventListener('beforeunload', onLeave); if (items.some(x => ['wait', 'read', 'split'].includes(x.status) || x.saving)) { e.preventDefault(); e.returnValue = '' } }
  window.addEventListener('beforeunload', onLeave)
  function renderBulk() {
    const bar = $('#dr-bulk')
    if (!bar) return
    const ready = items.filter(quickSaveOk), waitList = items.filter(x => x.status === 'done' && !x.saved && !x.saving && !quickSaveOk(x)), waiting = waitList.length
    // (v1.0.2714) โยนหลายไฟล์: มีไฟล์ที่ต้องตรวจ/เลือกลูกค้า → ปุ่มพาไปไฟล์นั้นเลย (ไม่ต้องเลื่อนหาเอง)
    const failed = items.filter(x => x.status === 'error' && x.net)
    // (v1.0.2761) โยนหลายไฟล์ → บอกความคืบหน้า และให้เปิดหน้านี้ไว้จนอ่านครบ
    const left = items.filter(x => ['wait', 'read', 'split'].includes(x.status)).length
    const prog = left && items.length >= 4 ? `<div id="dr-prog" role="status" style="width:100%;font-size:0.8rem;color:var(--text-muted)">🔎 อ่านแล้ว ${items.length - left}/${items.length} ไฟล์ — เปิดหน้านี้ไว้จนครบ<div style="height:4px;border-radius:4px;background:var(--surface-2);margin-top:4px;overflow:hidden"><div style="height:100%;width:${Math.round((items.length - left) / items.length * 100)}%;background:var(--primary)"></div></div></div>` : ''
    const off = !prog && ready.length < 2 && !bulkBusy && !(waiting && items.length >= 2) && failed.length < 2
    bar.style.display = off ? 'none' : ''
    if (off) { bar.innerHTML = ''; return }
    bar.innerHTML = `${prog}${ready.length >= 2 || bulkBusy ? `<button class="btn btn-primary btn-sm" id="dr-saveall" ${bulkBusy ? 'disabled' : ''}>${bulkBusy ? '💾 กำลังบันทึก...' : `✅ บันทึกทั้งหมด ${ready.length} ไฟล์`}</button>` : ''}${waiting ? `<button class="btn btn-secondary btn-sm" id="dr-gowait">👉 ไฟล์ที่ต้องตรวจ/เลือกลูกค้า ${waiting} ไฟล์</button>` : ''}${failed.length >= 2 ? `<button class="btn btn-secondary btn-sm" id="dr-retryall">🔄 ลองใหม่ทั้งหมด ${failed.length} ไฟล์</button>` : ''}`
    $('#dr-retryall')?.addEventListener('click', retryNet)
    $('#dr-gowait')?.addEventListener('click', () => {
      const el = $(`#dr-it-${waitList[0]?.id}`)
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      el.classList.add('dr-flash'); setTimeout(() => el.classList.remove('dr-flash'), 1600)
      setTimeout(() => el.querySelector('select, input[data-custq], button')?.focus({ preventScroll: true }), 400)
    })
    $('#dr-saveall')?.addEventListener('click', async () => {
      if (bulkBusy) return
      bulkBusy = true; renderBulk()
      try { for (const it of items.filter(quickSaveOk)) { if (!alive()) break; await saveSerial(() => it.saved || it.saving ? null : saveItem(it)) } } finally { bulkBusy = false; if (alive()) renderBulk() }
    })
  }
  function renderList() {
    const list = $('#dr-list')
    if (!list) return
    list.innerHTML = items.map(it => `<div class="dr-card" id="dr-it-${it.id}"></div>`).join('')
    items.forEach(renderItem)
  }

  function renderItem(it) {
    if (!bulkBusy) queueMicrotask(renderBulk)
    const el = $(`#dr-it-${it.id}`)
    if (!el) return
    const state = { sheet: '🔄 ไฟล์ Sheet', split: '✂️ ไฟล์ใหญ่ กำลังแบ่งหน้า...', dup: '♻️ เคยอ่านแล้ว', wait: '⏳ รอคิว', read: it.again === 'busy' ? '⏳ อ่านหลายไฟล์ติดกัน พักสักครู่แล้วอ่านต่อให้เอง...' : it.again ? '🔄 สัญญาณสะดุด กำลังลองใหม่ให้เอง...' : '🔎 AI กำลังอ่าน...', done: it.saving ? '💾 กำลังบันทึก...' : it.saved ? (it.saved.failed?.length ? '⚠️ บันทึกได้บางส่วน' : '✅ บันทึกแล้ว') : '✨ อ่านเสร็จ', error: '❌ อ่านไม่สำเร็จ' }[it.status]
    let body = ''
    if (it.status === 'error') body = `<div class="dr-err">${esc(it.err)}</div><div class="dr-acts"><button class="btn btn-secondary btn-sm" data-act="retry">🔄 ลองอีกครั้ง</button><button class="btn btn-ghost btn-sm" data-act="remove">✕ เอาออก</button></div>`
    if (it.status === 'sheet') {
      body = `<div class="dr-title">🔄 ไฟล์ Sheet ใบจองของทั้งร้าน</div><div class="dr-sum">ไฟล์นี้มีข้อมูลลูกค้าทุกคน จึงไม่ส่งให้ AI อ่าน — ${canSyncSheet && it.kind !== 'excel' ? 'ถ้าจะซิงก์ ให้ดาวน์โหลดจาก Google Sheet เป็น Microsoft Excel (.xlsx) แล้วโยนใหม่ (ไฟล์ชนิดนี้ซิงก์ไม่ได้)' : canSyncSheet ? 'กดซิงก์ได้เลย ระบบเทียบกับในแอปทุกแถวให้ดูก่อน แล้วค่อยยืนยัน' : 'ให้เจ้าของร้านเป็นคนกดซิงก์ในหน้าใบจอง'}</div>
        <div class="dr-acts">${canSyncSheet && it.kind === 'excel' ? '<button class="btn btn-primary btn-sm" data-act="sheet-sync">🔄 ซิงก์ให้ตรงกับไฟล์นี้</button>' : ''}<button class="btn btn-ghost btn-sm" data-act="remove">✕ เอาออก</button></div>`
    }
    if (it.status === 'dup') {
      const pv = it.prev || {}, to = pv.savedTo || {}
      const where = [to.programIds?.length ? `🎁 แคมเปญ ${to.programIds.length} รายการ` : '', to.kbId ? '🧠 LAMI จำแล้ว' : '', to.customerName ? `🪪 แฟ้ม ${to.customerName}` : ''].filter(Boolean).join(' · ')
      body = `<div class="dr-prev">♻️ ไฟล์นี้${pv.here ? 'ซ้ำกับไฟล์ที่เพิ่งโยนเข้ามา' : `เคยอ่านแล้วเมื่อ ${esc(formatDateTime(pv.createdAt))}${pv.byName ? ` โดย ${esc(pv.byName)}` : ''}`} — ไม่อ่านซ้ำ ไม่บันทึกซ้ำ<br><b>${esc(pv.title || '')}</b>${pv.summary ? `<br>${esc(pv.summary)}` : ''}${where ? `<br>เก็บไว้ที่: ${esc(where)}` : ''}</div>
        <div class="dr-acts"><button class="btn btn-secondary btn-sm" data-act="force">🔄 อ่านใหม่อีกครั้ง</button><button class="btn btn-ghost btn-sm" data-act="remove">✕ เอาออก</button></div>`
    }
    if (it.status === 'done') {
      const r = it.res, cat = DOC_CATEGORIES[r.category]
      const kp = r.keyPoints.length ? `<ul class="dr-kp">${r.keyPoints.map(k => `<li>${esc(k)}</li>`).join('')}</ul>` : ''
      const meta = [r.brand || r.models ? `🚗 ${esc([r.brand, r.models].filter(Boolean).join(' '))}` : '', r.validFrom || r.validTo ? `📅 ${esc(formatDate(r.validFrom))} – ${esc(formatDate(r.validTo))}` : ''].filter(Boolean).join(' · ')
      body = `<div class="dr-badge">${cat.icon} ${esc(cat.label)}</div>${it.saved ? '' : `<details class="dr-recat"><summary>🏷 AI จัดประเภทผิด?</summary><select class="input" data-recat aria-label="เลือกประเภทเอกสารที่ถูก แล้วให้ AI อ่านใหม่"><option value="">— เลือกประเภทที่ถูก แล้วอ่านใหม่ —</option>${Object.entries(DOC_CATEGORIES).filter(([k]) => k !== r.category && k !== 'other').map(([k, v]) => `<option value="${esc(k)}">${v.icon} ${esc(v.label)}</option>`).join('')}</select></details>`}
        <div class="dr-title">${esc(r.title)}</div>
        ${meta ? `<div class="dr-meta">${meta}</div>` : ''}
        ${r.others?.length ? `<div class="dr-rival" style="margin-bottom:6px">${esc(othersLine(r.others, DOC_CATEGORIES, 'แยกเป็นการ์ดถัดไปให้แล้ว'))}</div>` : ''}
        ${it.cut ? '<div class="dr-warn" style="margin-bottom:6px">✂️ ไฟล์ยาวมาก AI อ่านแค่ส่วนแรก — ถ้าข้อมูลที่ต้องการอยู่ท้ายไฟล์ ให้แยกชีต/ไฟล์แล้วโยนใหม่</div>' : ''}
        ${r.partial ? '<div class="dr-err" style="margin-bottom:6px">⚠️ เอกสารยาวมาก AI อ่านไม่จบ — ข้อมูลด้านล่างอาจไม่ครบ ตรวจก่อนบันทึก หรือแบ่งไฟล์ (เช่น ทีละหน้า/ทีละชีต) แล้วโยนใหม่</div>' : ''}
${r.retake && !it.saved ? `<div class="dr-warn" style="margin-bottom:6px">📷 ${esc(r.retake)} — ${esc(RETAKE_HINT)} (ยังไม่บันทึกให้อัตโนมัติ ตรวจข้อมูลก่อนกดบันทึก) <button class="btn btn-secondary btn-sm" data-act="retake">📷 ถ่ายใหม่</button></div>` : ''}
${r.rivalAuto && !it.saved ? `<div class="dr-warn" style="margin-bottom:6px">📢 ยี่ห้อ ${esc(r.brand || '')} ไม่ใช่ยี่ห้อที่ร้านเรามีแคมเปญ (${esc(ourBrands.join(', '))}) — AI จัดเป็นโปรของคู่แข่ง: ให้ LAMI จำไว้เทียบ ไม่เข้าศูนย์แคมเปญ <button class="btn btn-ghost btn-sm" data-act="rival-undo">🎁 เป็นโปรของเรา</button></div>` : ''}
        <div class="dr-sum">${esc(r.summary || 'AI ไม่ได้สรุปมา')}</div>${kp}
        ${r.car?.own ? `<div class="${r.car.own.whiteMissing ? 'dr-warn' : 'dr-rival'}">${ownSoldCarLines(r.car.own).map(esc).join('<br>')}${r.car.own.id ? ` <a data-go="/crm/bookings?id=${esc(r.car.own.id)}">เปิดใบจอง</a>` : ''}${r.car.own.whiteMissing ? `<div class="dr-reply">💬 ข้อความแจ้งลูกค้า:<br>${esc(plateReadyMsg(r.car.own))}</div><div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="plate-set">🪪 ใส่ป้ายขาวในใบจอง</button><button class="btn btn-secondary btn-sm" data-act="plate-copy">📋 คัดลอกข้อความแจ้งลูกค้า</button></div>` : ''}</div>` : ''}
        ${it.bkCheck ? `<div class="${it.bkCheck.diffs?.length || (r.category === 'delivery_form' && it.bkCheck.booking && !it.bkCheck.delivered) || (r.category === 'withdraw_form' && !it.bkCheck.withdrawn) ? 'dr-warn' : 'dr-rival'}">${(r.category === 'delivery_form' ? deliveryCheckLines : r.category === 'withdraw_form' ? withdrawCheckLines : bookingCheckLines)(it.bkCheck, r.booking).map(esc).join('<br>')}${it.bkCheck.booking ? ` <a data-go="/crm/bookings?id=${esc(it.bkCheck.booking.id)}">เปิดใบจอง</a>${r.category === 'withdraw_form' && !it.bkCheck.withdrawn ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="bk-withdraw">📤 ถอนจองในแอป (เติมให้)</button></div>` : ''}${r.category === 'delivery_form' && !it.bkCheck.delivered && !isCancelled(it.bkCheck.booking) ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="bk-deliver">📦 ปิดส่งมอบในแอป (เติมให้)</button></div>` : r.category === 'delivery_form' && it.bkCheck.vinMissing ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="bk-vin">🔢 ใส่เลขตัวถังในใบจอง</button></div>` : ''}` : r.category === 'booking_form' && (r.booking?.model || r.booking?.price > 0) ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="bk-new" ${it.bkOpening || it.saving ? 'disabled' : ''}>${it.saved ? '📝 สร้างใบจองในแอป' : it.custId || it.cust?.candidates?.length ? '📝 บันทึก + สร้างใบจอง' : '📝 เพิ่มลูกค้า + สร้างใบจอง'}</button></div>` : ''}</div>` : ''}
        ${r.survey ? `<div class="${r.survey.csat && r.survey.csat <= 3 ? 'dr-warn' : 'dr-rival'}">${esc(surveyLine(r.survey))}</div>` : ''}
        ${idExpiryLine(r.customer, today) ? `<div class="dr-warn">${esc(idExpiryLine(r.customer, today))}</div>` : ''}
        ${r.car?.photo ? `<div class="dr-rival">${carPhotoLines(r.car).map(esc).join('<br>')}${r.customer ? '' : '<br>👉 อยากเก็บเป็นรถเทิร์นของลูกค้า: เปิดแฟ้มลูกค้าแล้วลากรูปมาวางอีกครั้ง หรือกด 📎 ในแฟ้ม'}</div>` : ''}
        ${r.car && !r.car.photo ? `<div class="dr-rival">🔄 ${esc(tradeInCarText(r.car))}${r.car.plate ? ` · ทะเบียน ${esc([r.car.plate, r.car.province].filter(Boolean).join(' '))}` : ''}${r.car.loan ? ` · ยังติดไฟแนนซ์${r.car.financeCo ? ` (${esc(r.car.financeCo)})` : ''}` : ''}${esc(payoffText(r.car))}</div>` : ''}
        ${r.chat ? `<div class="dr-rival">${chatLines(r.chat).map(esc).join('<br>')}${worryHtml(it)}${r.chat.reply ? `<div class="dr-reply">💬 ร่างข้อความตอบ:<br>${esc(r.chat.reply).replace(/\n/g, '<br>')}</div><div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="chat-copy">📋 คัดลอกข้อความตอบ</button>${chatLineCust(it) ? '<button class="btn btn-primary btn-sm" data-act="chat-line">💚 ส่ง LINE ลูกค้า</button>' : ''}${chatQuotePrefill(r) ? '<button class="btn btn-secondary btn-sm" data-act="chat-quote">📄 ทำใบเสนอราคา</button>' : ''}${chatTdPrefill(r, null, today) ? `<button class="btn btn-secondary btn-sm" data-act="chat-td">🚗 นัดทดลองขับ ${esc(dmy(r.chat.tdDate))}</button>` : ''}</div>` : chatQuotePrefill(r) || chatTdPrefill(r, null, today) ? `<div class="dr-acts" style="margin-top:6px">${chatQuotePrefill(r) ? '<button class="btn btn-secondary btn-sm" data-act="chat-quote">📄 ทำใบเสนอราคา</button>' : ''}${chatTdPrefill(r, null, today) ? `<button class="btn btn-secondary btn-sm" data-act="chat-td">🚗 นัดทดลองขับ ${esc(dmy(r.chat.tdDate))}</button>` : ''}</div>` : ''}</div>` : ''}
        ${r.insurance ? `<div class="dr-rival">${esc(insuranceLine(r.insurance, today)).replace(/\n/g, '<br>')}</div>` : ''}
        ${r.slip ? `<div class="dr-rival">${esc(slipLine(r.slip))}</div>${!it.saved && slipPayeeWarn(r.slip, r.customer?.name) ? `<div class="dr-warn">${esc(slipPayeeWarn(r.slip, r.customer?.name))}</div>` : ''}${it.slipDup && !it.saved ? `<div class="dr-warn">${esc(slipDupLine(it.slipDup))}</div>` : ''}` : ''}
        ${it.stockPlan ? `<div class="dr-rival">${stockListLines(it.stockPlan, r.cars).map(esc).join('<br>')}</div>` : ''}
        ${r.quote ? `<div class="dr-rival">${esc(ownQuoteLine(r.quote))}</div>` : ''}
        ${r.target ? `<div class="dr-rival">${targetLines(r.target, it.tgtPlan).map(esc).join('<br>')}</div>` : ''}
        ${r.receipt ? `<div class="dr-rival">${esc(receiptLine(r.receipt))}${it.claim ? `<br>✅ ส่งเบิกแล้ว รออนุมัติ <a data-go="/hr/expense">ดูใบเบิก</a>` : r.receipt.amount > 0 ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="claim" ${it.claiming ? 'disabled' : ''}>🧾 ส่งเบิกค่าใช้จ่าย ${esc(r.receipt.amount.toLocaleString('en-US'))} บาท</button></div>` : ''}</div>` : ''}
        ${r.finance ? `<div class="dr-rival">${esc(finResultLine(r.finance)).replace(/\n/g, '<br>')}</div>` : ''}
        ${linkBox(it)}
        ${priceBox(it)}
        ${accBox(it)}
        ${r.rival ? `<div class="dr-rival">${esc(rivalLine(r.rival))}${it.cmp?.lines?.length ? `<br>${it.cmp.lines.map(esc).join('<br>')}` : ''}<div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="rival-quote">📄 ทำใบเสนอราคาสู้</button>${it.cmp?.gap > 0 && r.rival.discount > 0 ? `<button class="btn btn-ghost btn-sm" data-act="rival-ask">🙏 ขอส่วนลดเพิ่ม ${Math.round(it.cmp.gap).toLocaleString('en-US')}</button>` : ''}</div></div>` : ''}
        ${it.saved ? `<div class="dr-done">${it.saved.lines.join('<br>')}</div>${it.saved.loose ? looseBox(it) : ''}${(it.saved.finCopies || []).length ? `<div class="dr-acts" style="margin-top:6px">${it.saved.finCopies.slice(0, 20).map((x, i) => `<button class="btn btn-secondary btn-sm" data-act="flcopy-${i}">📋 ข้อความถึง ${esc(x.name)}</button>`).join('')}</div>` : ''}${it.saved.finCopy ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="fin-copy">📋 คัดลอกข้อความแจ้งลูกค้า</button></div>' : ''}${it.saved.finNew ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="fin-new">🏦 เปิดใบยื่นไฟแนนซ์ (ติ๊กเอกสารให้)</button></div>' : ''}${it.saved.finRetry ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="fin-retry">🏦 ยื่นต่อที่${it.saved.finRetry.bank ? ` ${esc(it.saved.finRetry.label)}` : 'ธนาคารอื่น'} (ใช้ข้อมูลเดิม)</button></div>` : ''}${it.saved.tell?.length ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="tell-call">📞 โทรบอกโปรเลย (${it.saved.tell.length} คน)</button></div>` : ''}${callable(it.saved).length ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="lead-call">📞 เริ่มโทรเลย (${callable(it.saved).length} คน)</button></div>` : ''}${it.saved.quoteNext ? `<div class="dr-acts" style="margin-top:6px"><button class="btn ${it.saved.finNew ? 'btn-secondary' : 'btn-primary'} btn-sm" data-act="q-next">${esc(it.saved.quoteNext.label)}</button></div>` : ''}${it.saved.bookQuote || it.saved.bookPre ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="bk-next">📝 ทำใบจองเลย (เติมให้)</button></div>' : ''}${r.category === 'testdrive_form' && !it.saved.tdForm ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="chat-td">🚗 ลงทดลองขับ (เติมให้)</button></div>' : ''}${it.saved.promoCopy ? `<details class="dr-reply-box" style="margin-top:6px"><summary>💬 ข้อความโปรส่งลูกค้า</summary><div class="dr-reply">${esc(it.saved.promoCopy).replace(/\n/g, '<br>')}</div><div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="promo-copy">📋 คัดลอกข้อความโปร</button></div></details>` : ''}${closeBox(it.saved)}${isManager && announceNote(r) && !it.saved.announced ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="announce">📢 ประกาศทีมขาย</button></div>' : it.saved.announced ? '<div class="dr-done">📢 ประกาศทีมขายแล้ว</div>' : ''}${(a => a ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-ghost btn-sm" data-act="ask-next" title="${esc(a.text)}">${esc(a.label)} <small>ถาม LAMI</small></button></div>` : '')(nextAskOf(it))}` : saveBox(it)}
        <div class="dr-acts">
          ${it.saved ? '<button class="btn btn-ghost btn-sm" data-act="undo">↩️ ยกเลิกการบันทึก</button>' : `<button class="btn btn-primary btn-sm" data-act="save" ${it.saving ? 'disabled' : ''}>✅ บันทึก</button>`}
          <button class="btn btn-secondary btn-sm" data-act="copy">📋 คัดลอกสรุป</button>
          ${canTable(it) ? `<button class="btn btn-secondary btn-sm" data-act="table" ${it.tabling ? 'disabled' : ''}>${it.tabling ? '⏳ กำลังดึงตาราง...' : '📊 ตาราง → Excel'}</button>` : ''}
          ${it.saved ? '' : '<button class="btn btn-ghost btn-sm" data-act="retry">🔄 อ่านใหม่</button>'}
          <button class="btn btn-ghost btn-sm" data-act="remove">✕</button>
        </div>
        ${askBox(it)}`
    }
    el.innerHTML = `<div class="dr-head"><div class="dr-name">${esc(it.name)}<small>${esc(KIND_LABEL[it.kind] || 'ไฟล์')}</small></div><div class="dr-state">${state}</div></div>${body}`
    el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => act(it, b.dataset.act)))
    el.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', () => navigate(a.dataset.go)))
    el.querySelectorAll('[data-askq]').forEach(b => b.addEventListener('click', () => { it.askOpen = true; askIt(it, b.dataset.askq) })) // (v1.0.2750)
    if (it.saved?.loose) bindLoose(it, el)
    el.querySelector('.dr-ask-in')?.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); askIt(it) } })
    el.querySelector('.dr-askbox')?.addEventListener('toggle', e => { it.askOpen = e.target.open })
    el.querySelectorAll('[data-plan]').forEach(c => c.addEventListener('change', () => { it.plan[c.dataset.plan] = c.checked }))
    // (v1.0.2937) เลือกว่าชื่อในเอกสารคือพนักงานคนไหน → จำไว้ใช้ครั้งหน้า
    el.querySelectorAll('[data-staffis]').forEach(c => c.addEventListener('change', async () => {
      if (!c.value) return
      rememberStaff(c.dataset.staffis, c.value)
      await planLinks(it)
      if (alive()) renderItem(it)
    }))
    el.querySelectorAll('[data-pi]').forEach(c => c.addEventListener('change', () => { const i = +c.dataset.pi; c.checked ? it.pick.add(i) : it.pick.delete(i) }))
    el.querySelector('[data-leadto]')?.addEventListener('change', e => { it.leadTo = e.target.value })
    el.querySelector('[data-leadev]')?.addEventListener('change', e => { it.leadEv = e.target.value })
    // (v1.0.2748) เลือกประเภทที่ถูก → อ่านใหม่โดยบอก AI ว่าเป็นประเภทนั้น
    el.querySelector('[data-recat]')?.addEventListener('change', e => { const k = e.target.value; if (!k) return; Object.assign(it, { status: 'wait', force: true, res: null, err: '', saved: null, catHint: k }); renderItem(it); pump() })
    el.querySelector('[data-cust]')?.addEventListener('change', e => { it.custId = e.target.value; it.plan.customer = !!it.custId; if (it.custId) it.plan.newCust = false; const box = el.querySelector('[data-plan="customer"]'); if (box) box.checked = it.plan.customer; if (it.bkCheck !== undefined) refreshForCust(it).then(() => { if (alive()) renderItem(it) }) })
    // (v1.0.2699) 🔎 AI อ่านชื่อผิด/ไม่มีในตัวเลือก → ค้นหาลูกค้าทั้งหมดเอง (ชื่อ ชื่อเล่น เบอร์) แตะเลือก = ผูกเอกสารกับคนนั้น ไม่ต้องสร้างลูกค้าซ้ำ
    const q = el.querySelector('[data-custq]'), hitsBox = el.querySelector('[data-custhits]')
    q?.addEventListener('input', () => {
      const hits = matchCustomers((customers || []).filter(c => seeCust(c)), q.value, 6)
      hitsBox.innerHTML = !q.value.trim() ? '' : hits.length ? hits.map(x => `<button type="button" class="btn btn-ghost btn-sm" data-pickc="${esc(x.id)}">👤 ${esc(customerFullName(x))}${x.nickname ? ` (${esc(x.nickname)})` : ''}${x.phone ? ` · ${esc(x.phone)}` : ''}</button>`).join('') : '<span class="dr-warn">ไม่เจอ — ลองพิมพ์เบอร์ 4 ตัวท้าย หรือเพิ่มเป็นลูกค้าใหม่</span>'
      hitsBox.querySelectorAll('[data-pickc]').forEach(b => b.addEventListener('click', () => {
        const x = (customers || []).find(y => y.id === b.dataset.pickc); if (!x) return
        it.cust = { best: x, candidates: [x, ...(it.cust?.candidates || []).filter(y => y.id !== x.id)].slice(0, 6), sure: true, picked: true }
        it.custId = x.id; it.plan.customer = true; it.newCust = null; it.plan.newCust = false; renderItem(it)
        if (it.bkCheck !== undefined) refreshForCust(it).then(() => { if (alive()) renderItem(it) })
      }))
    })
  }

  function closeBox(s) {
    if (!s?.close?.length) return ''
    if (s.closed) return `<div class="dr-done">🔁 ปิดแคมเปญเดิม ${s.closed.length} รายการแล้ว (จบก่อนรอบใหม่เริ่ม)</div>`
    return `<div class="dr-close">🔁 รอบใหม่นี้มาแทนแคมเปญเดิมที่ยังใช้อยู่ ${s.close.length} รายการ:<br>${s.close.map(({ p, end }) => `• ${esc(p.title)} (${esc(rangeLabel(p))}) → ให้จบ ${esc(shortDateTh(end))}`).join('<br>')}
      <div class="dr-acts" style="margin-top:8px"><button class="btn btn-primary btn-sm" data-act="close-old">✅ ปิดของเดิม ใช้เฉพาะรอบใหม่</button></div></div>`
  }

  // (v1.0.2902) 🔗 เอกสารงานอื่นๆ: สิ่งที่อ่านได้ + ปุ่มใช้ต่อ
  function linkBox(it) {
    const r = it.res
    if (!r.links) return ''
    if (!r.links.length) return '<div class="dr-warn">AI อ่านรายละเอียดไม่ครบพอจะเก็บเข้าหน้านั้น — ลองถ่ายให้ชัดขึ้น หรือกด 🔄 อ่านใหม่</div>'
    const cp = linkCopy(r, { today }), nx = linkNext(r)
    const acts = [cp && `<button class="btn btn-secondary btn-sm" data-act="link-copy">${esc(cp.label)}</button>`, nx && `<button class="btn btn-secondary btn-sm" data-act="link-next">${esc(nx.label)}</button>`].filter(Boolean).join('')
    return `<div class="dr-rival">${linkLines(r).map(l => esc(l).replace(/\n/g, '<br>')).join('<br>')}${cp ? `<div class="dr-reply">💬 ${esc(cp.text).replace(/\n/g, '<br>')}</div>` : ''}${acts ? `<div class="dr-acts" style="margin-top:6px">${acts}</div>` : ''}</div>`
  }
  function saveBox(it) {
    const r = it.res, plan = it.plan
    const opts = []
    if (r.programs.length) {
      opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="programs" ${plan.programs ? 'checked' : ''}><span>🎁 เพิ่มเข้าศูนย์แคมเปญ ${r.programs.length} รายการ (เซลส์เห็นในใบเสนอราคา/LAMI/LINE)</span></label>
        <div class="dr-progs">${r.programs.map((p, i) => { const w = validateProgram({ ...p, title: p.title || r.title, dateFrom: p.dateFrom || r.validFrom || today, financeCo: p.financeCo || 'x' }); return `<label><input type="checkbox" data-pi="${i}" ${it.pick.has(i) ? 'checked' : ''}><span>${PROGRAM_TYPES[p.type]?.icon || ''} ${esc(programLine({ ...p, title: p.title || r.title }))}${w ? ` <em class="dr-warn">(${esc(w)} — บันทึกเป็นร่าง)</em>` : ''}</span></label>` }).join('')}</div>`)
    } else if (r.category === 'campaign' || r.category === 'finance_rate') {
      opts.push('<div class="dr-warn">AI ไม่พบรายการแคมเปญที่แยกบันทึกได้ — เก็บเป็นความรู้ให้ LAMI แทน</div>')
    }
    if (datesAhead(r, today).length) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="dates" ${plan.dates ? 'checked' : ''}><span>📌 ลงปฏิทินงานของฉัน<br>${datesAhead(r, today).map(d => esc(dateLine(d))).join('<br>')}</span></label>`)
    if (bankSlipLines(it.slipHit).length) {
      opts.push(`<div class="${it.slipHit.unsure.length ? 'dr-warn' : 'dr-rival'}">${bankSlipLines(it.slipHit).map(esc).join('<br>')}</div>`)
      if (it.slipHit.ok.length) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="slipok" ${plan.slipok ? 'checked' : ''}><span>✅ ยืนยันรับเงิน ${it.slipHit.ok.length} ใบ + แจ้งเซลส์</span></label>`)
    }
    if (r.links?.length) {
      const lp = it.lplan
      if (!canSaveLink(r.category)) opts.push(`<div class="dr-warn">${esc(linkDenyText(r.category))}</div>`)
      else {
        if (!lp || lp.items.length || lp.updates.length) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="links" ${plan.links ? 'checked' : ''}><span>${esc(linkSaveLabel(r))}${lp?.tasks.length ? `<br>📌 ลงปฏิทินงาน ${lp.tasks.length} งาน: ${lp.tasks.slice(0, 5).map(t => esc(`${dmy(t.dueDate)} ${t.title.replace('📌 ', '')}${t.assignedTo ? ` (${t.assignedTo})` : ''}`)).join(' · ')}` : ''}</span></label>`)
        if (lp?.notes?.length) opts.push(`<div class="dr-rival">${lp.notes.slice(0, 20).map(esc).join('<br>')}</div>`) // (v1.0.2943) เดิม → ใหม่
        else if (lp?.updates.length) opts.push(`<div class="dr-meta">🔄 มีอยู่แล้ว ${lp.updates.length} รายการ — อัปเดตข้อมูลล่าสุดให้ ไม่เพิ่มซ้ำ</div>`)
        if (lp?.dups) opts.push(`<div class="dr-meta">ℹ️ มีในแอปอยู่แล้ว ${lp.dups} รายการ — ไม่เพิ่มซ้ำ</div>`)
        for (const n of it.staffList?.length ? it.staffAsk || [] : []) opts.push(`<label class="dr-opt" style="flex-wrap:wrap"><span>👤 "${esc(n)}" คือใครในทีม?</span><select class="input" data-staffis="${esc(n)}" style="flex:1 1 180px;min-width:0"><option value="">— เลือกพนักงาน —</option>${it.staffList.map(s => `<option value="${esc(s.name)}" ${staffNames()[n] === s.name ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>`) // (v1.0.2937)
        for (const w of [...new Set((lp?.blocked || []).map(b => b.why))].slice(0, 5)) if (!(it.staffList?.length && it.staffAsk?.length && w.startsWith('ไม่พบพนักงาน'))) opts.push(`<div class="dr-warn">⚠️ ${esc(w)}</div>`)
      }
    }
    if (!NO_KB_CATEGORIES.includes(r.category)) {
      opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="knowledge" ${plan.knowledge ? 'checked' : ''}><span>🧠 ให้ LAMI จำไว้ (คลังความรู้) — ถาม LAMI เรื่องนี้ได้ทีหลัง</span></label>`)
    }
    if (PERSON_CATEGORIES.includes(r.category) && r.customer) {
      const c = r.customer || {}
      const cands = it.cust?.candidates || []
      opts.push(`<label class="dr-opt"${it.newCust ? ' style="display:none"' : ''}><input type="checkbox" data-plan="customer"${plan.customer ? 'checked' : ''}><span>🪪 บันทึกในแฟ้มลูกค้า${r.category === 'trade_in' && !r.car?.own ? ' + เพิ่มรายการรถเทิร์น (รอประเมิน)' : r.category === 'rival_quote' ? ' (ข้อเสนอร้านอื่น ไว้ต่อรอง)' : r.category === 'finance_result' ? ' + อัปเดตใบยื่นไฟแนนซ์ (ผล / ยอดจัด / ค่างวด)' : r.category === 'payment_slip' ? ' + แจ้งการเงินตรวจยอดโอนในใบจอง' : r.category === 'insurance_policy' ? (r.insurance?.isQuote ? ' (ข้อเสนอเบี้ยประกัน ไว้คุยกับลูกค้า)' : ' + รายการต่อประกัน (เตือนก่อนหมด)') : r.category === 'chat_capture' ? ' (สรุปความต้องการ + เติมรุ่น/สี/งบที่ยังว่าง)' : r.category === 'delivery_form' ? ' (ใบส่งมอบ + ของค้างส่ง)' : r.category === 'withdraw_form' ? ' (ใบถอนจอง + เหตุผล)' : r.category === 'csat_form' ? ' + หน้าความพึงพอใจ CSAT' : r.category === 'customer_doc' && c.docTypes?.length ? ` + ติ๊กเอกสารไฟแนนซ์ (${esc(c.docTypes.join(', '))})` : ''}${c.name ? ` · ในเอกสาร: ${esc(c.name)}` : ''}</span></label>
        <div class="dr-cust"${it.newCust ? ' style="display:none"' : ''}><select class="input" data-cust aria-label="เลือกลูกค้า"><option value="">— เลือกลูกค้า —</option>${cands.map(x => `<option value="${esc(x.id)}" ${x.id === it.custId ? 'selected' : ''}>${esc(customerFullName(x))}${x.phone ? ` · ${esc(x.phone)}` : ''}</option>`).join('')}</select></div>
        ${it.newCust ? `<label class="dr-opt"><input type="checkbox" data-plan="newCust" ${plan.newCust ? 'checked' : ''}><span>➕ ยังไม่มีในระบบ — เพิ่ม <b>${esc(it.newCust.name)}</b> · ${esc(it.newCust.phone)}${it.newCust.model ? ` · ${esc(it.newCust.model)}` : ''} เป็นลูกค้าใหม่ แล้วผูกเอกสารนี้ให้เลย</span></label>` : ''}
        ${it.cust?.sure ? '' : `<div class="dr-warn" style="margin-left:24px">${cands.length ? 'ไม่แน่ใจว่าเป็นลูกค้าคนไหน — เลือกก่อนกดบันทึก หรือเพิ่มเป็นลูกค้าใหม่' : it.newCust ? 'เป็นลูกค้าเดิมแต่ชื่อ/เบอร์อ่านผิด? ค้นหาแล้วเลือกได้' : 'ยังไม่มีลูกค้าคนนี้ในระบบ'}</div>
        <div class="dr-cust"><input class="input" data-custq type="search" placeholder="🔎 หาลูกค้า: ชื่อ ชื่อเล่น หรือเบอร์" aria-label="ค้นหาลูกค้าในระบบ"><div class="dr-custhits" data-custhits></div></div>
        <div class="dr-cust"${it.newCust ? ' style="display:none"' : ''}><button class="btn btn-secondary btn-sm" data-act="new-cust" type="button">➕ เพิ่ม${c.name ? ` ${esc(c.name)}` : ''} เป็นลูกค้าใหม่</button></div>`}`)
    }
    if ((r.category === 'lead_list' || (plan.leads !== undefined && DOC_LINKS[r.category]?.leads)) && r.leads?.length) {
      opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="leads" ${plan.leads ? 'checked' : ''}><span>👥 ${it.flog?.hits.length ? `บันทึกรายชื่อ ${r.leads.length} คน — คนใหม่เพิ่มเป็นลีด คนที่มีอยู่แล้วจดผลคุย + นัดให้` : `เพิ่มเป็นลีดใหม่ ${r.leads.filter(hasContact).length} คน${isManager ? '' : ' (ผู้ดูแล = คุณ)'} — คนที่มีเบอร์/LINE อยู่แล้วไม่เพิ่มซ้ำ`}</span></label>${it.flog ? `<div class="dr-progs">${followLogLines(it.flog).map(x => `<div>${esc(x)}</div>`).join('')}</div>` : ''}
        ${isManager ? `<div class="dr-cust"><select class="input" data-leadto aria-label="เซลส์ผู้ดูแลลีด"><option value="">— ยังไม่มีผู้ดูแล (แจกทีหลัง) —</option>${(staffList || []).map(x => `<option value="${esc(x.name)}" ${x.name === it.leadTo ? 'selected' : ''}>${esc(x.name)}${x.nickname ? ` (${esc(x.nickname)})` : ''}</option>`).join('')}</select></div>` : ''}
        ${leadEvents.length && r.category === 'lead_list' ? `<div class="dr-cust"><select class="input" data-leadev aria-label="ลีดจากงาน/บูธไหน"><option value="">— ไม่ได้มาจากงาน/บูธ (walk-in) —</option>${leadEvents.map(e => `<option value="${esc(e.id)}" ${e.id === leadEvOf(it) ? 'selected' : ''}>🎪 ${esc(String(e.title || 'งาน/บูธ').slice(0, 40))}</option>`).join('')}</select></div>` : ''}
        <div class="dr-progs">${r.leads.slice(0, 50).map(x => `<div>• ${esc(x.name)} ${hasContact(x) ? ` · ${esc(x.phone || x.lineId)}` : ''}${x.model ? ` · ${esc(x.model)}` : ''}${x.next ? ` · 📅 ${esc(dmy(x.next))}` : ''}</div>`).join('')}${r.leads.length > 50 ? `<div>…และอีก ${r.leads.length - 50} คน</div>` : ''}</div>`)
    }
    if (r.category === 'stock_list' && it.stockPlan) {
      const sp = it.stockPlan, nRecv = isManager ? sp.fresh.length : 0
      if (nRecv || sp.matches.length) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="stock" ${plan.stock ? 'checked' : ''}><span>🚚 ${[nRecv ? `เพิ่ม ${nRecv} คันในรายการรถเข้า (รอตรวจ PDI)` : '', sp.matches.length ? `แจ้งเซลส์ของลูกค้าที่รถตรง ${sp.matches.length} คน` : ''].filter(Boolean).join(' + ')}</span></label>`)
      else if (!isManager && sp.fresh.length) opts.push('<div class="dr-warn">รถที่ยังไม่อยู่ในรายการรถเข้า — ให้ผู้จัดการเพิ่ม (หรือโยนเอกสารนี้จากบัญชีผู้จัดการ)</div>')
    }
    if (r.category === 'commission_list' && it.commIn) opts.push(`<div class="dr-rival">🔗 รวมไปเทียบพร้อมกันในการ์ด "${esc(it.commIn)}" แล้ว</div>`)
    if (r.category === 'commission_list' && it.comm) {
      const cc = it.comm
      opts.push(`${it.commN > 1 ? `<div class="dr-meta">🔗 รวม ${it.commN} หน้า/ไฟล์เข้าด้วยกันแล้ว</div>` : ''}<div class="${cc.less || cc.omitted.length ? 'dr-warn' : 'dr-rival'}">${commissionLines(cc).map(esc).join('<br>')}${commissionAskText(cc) ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="cm-copy">📋 คัดลอกข้อความขอให้ตรวจ</button></div>' : ''}</div><div class="dr-meta">🔒 ตัวเลขค่าคอมไม่เก็บไว้ในประวัติ เห็นเฉพาะหน้าจอนี้</div>`)
    }
    if (r.category === 'booking_list' && it.blist) {
      const bc = it.blist
      opts.push(`<div class="${bc.diff || bc.many || bc.missing ? 'dr-warn' : 'dr-rival'}">${bookingListLines(bc).map(esc).join('<br>')}${bc.missing ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-act="bl-copy">📋 คัดลอกรายชื่อที่ยังไม่มีในแอป</button></div>' : ''}</div>`)
      if (bc.fills.length) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="blist" ${plan.blist ? 'checked' : ''}><span>➕ เติมเลขถัง/วันส่งมอบที่ยังว่างในใบจอง ${bc.fills.length} ใบ + แจ้งเซลส์</span></label>`)
    }
    if (r.category === 'delivery_plan' && it.dplan) {
      opts.push(`<div class="${it.dplan.diff || it.dplan.nodate || it.dplan.missing ? 'dr-warn' : 'dr-rival'}">${deliveryPlanLines(it.dplan).map(esc).join('<br>')}</div>`)
      const ns = Object.keys(it.dplan.bySeller).length
      if (ns) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="dplan" ${plan.dplan ? 'checked' : ''}><span>🔔 แจ้งเซลส์ ${ns} คน ให้บอกลูกค้าเรื่องวันรับรถ${it.dplan.nodate ? ` + ใส่วันนัดในใบจองที่ยังว่าง ${it.dplan.nodate} ใบ` : ''}</span></label>`)
    }
    if (r.category === 'finance_list' && it.flist) {
      const fl = it.flist
      opts.push(`<div class="${fl.nocust || fl.noapp ? 'dr-warn' : 'dr-rival'}">${finListLines(fl).map(esc).join('<br>')}</div>`)
      if (fl.ok || fl.noapp) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="finlist" ${plan.finlist ? 'checked' : ''}><span>🏦 ${[fl.ok && `ลงผลในใบยื่น/ใบจอง ${fl.ok} ราย + นัดโทร + แจ้งเซลส์`, fl.noapp && `จดผลในแฟ้มลูกค้า ${fl.noapp} ราย`].filter(Boolean).join(' · ')}</span></label>`)
    }
    if (it.fpay) {
      opts.push(`<div class="${it.fpay.ok.length === it.fpay.rows.length ? 'dr-rival' : 'dr-warn'}">${finPayLines(it.fpay).map(esc).join('<br>')}</div>`)
      if (it.fpay.ok.length) opts.push(canSaveLink('bank_statement') ? `<label class="dr-opt"><input type="checkbox" data-plan="finpay" ${plan.finpay ? 'checked' : ''}><span>💸 ลงในใบจองว่าไฟแนนซ์โอนค่ารถแล้ว ${it.fpay.ok.length} คัน</span></label>` : '<div class="dr-warn">🔒 ลงยอดเงินเข้าได้เฉพาะการเงิน/ผู้จัดการ</div>')
    }
    if (r.category === 'plate_list' && it.plates) {
      const pc = it.plates, ns = Object.keys(pc.bySeller).length
      opts.push(`<div class="${pc.diff || pc.many || pc.missing ? 'dr-warn' : 'dr-rival'}">${plateListLines(pc).map(esc).join('<br>')}</div>`)
      if (pc.fill.length) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="plates" ${plan.plates ? 'checked' : ''}><span>🪪 ใส่ป้ายขาวในใบจอง ${pc.fill.length} ใบ${ns ? ` + แจ้งเซลส์ ${ns} คนให้นัดลูกค้ามารับ` : ''}</span></label>`)
    }
    if (r.category === 'sales_target' && it.tgtPlan) {
      const tp = it.tgtPlan
      if (!(tp.changed.length || tp.money)) { /* ตรงแล้ว ไม่มีอะไรให้ใส่ */ }
      else if (isManager) opts.push(`<label class="dr-opt"><input type="checkbox" data-plan="target" ${plan.target ? 'checked' : ''}><span>🎯 ${tp.had ? `อัปเดตเป้าปี ${tp.year + 543} ในแอป ${tp.changed.length} เดือน` : `ตั้งเป้าปี ${tp.year + 543} ในแอปตามเอกสาร`} (หน้าเป้าทั้งปี — ยอดเงินเดิมคงไว้ถ้าเอกสารไม่มี)</span></label>`)
      else opts.push('<div class="dr-warn">ให้ผู้จัดการโยนเอกสารนี้ เพื่อใส่เป้าในหน้าเป้าทั้งปี</div>')
    }
    return opts.length ? `<div class="dr-save"><h4>จะเก็บไว้ที่</h4>${opts.join('')}</div>` : ''
  }

  // (v1.0.2518) 🏷️ ตารางราคาใหม่ → ราคารถในแอป (ใบเสนอราคา/คำนวณค่างวดใช้ราคานี้) — ผู้จัดการแตะอัปเดตทีเดียว
  function priceBox(it) {
    const r = it.res
    if (!r?.prices?.length) return ''
    if (!it.priceDiff) it.priceDiff = priceListDiff(r.prices, getVehicles())
    const d = it.priceDiff, b = n => Number(n || 0).toLocaleString('th-TH')
    if (it.priceDone) return `<div class="dr-done">💰 อัปเดตราคารถในแอปแล้ว ${it.priceDone.length} รุ่น — ใบเสนอราคาใหม่ใช้ราคานี้ <button class="btn btn-ghost btn-sm" data-act="price-undo">↩️ คืนราคาเดิม</button></div>${it.priceHits ? `<div class="dr-close">${esc(it.priceHits).replace(/\n/g, '<br>')}<div class="dr-acts" style="margin-top:6px">${it.priceTell?.length ? `<button class="btn btn-primary btn-sm" data-act="price-call">📞 โทรบอกเลย (${it.priceTell.length} คน)</button>` : ''}<button class="btn btn-secondary btn-sm" data-go="/crm/quotation">📄 เปิดใบเสนอราคา</button></div></div>` : ''}`
    if (!d.changes.length) return `<div class="dr-rival">💰 ราคาในแอปตรงกับเอกสาร${d.same ? ` (${d.same} รุ่น)` : ''}${d.unknown.length ? ` · ไม่พบในแอป/ไม่แน่ใจ ${d.unknown.length} แถว` : ''}</div>`
    return `<div class="dr-close">💰 ราคาในแอปไม่ตรงกับเอกสาร ${d.changes.length} รุ่น:<br>${d.changes.map(c => `- ${esc(c.name)}: ${b(c.oldPrice)} → <b>${b(c.newPrice)}</b> (${c.diff > 0 ? '+' : ''}${b(c.diff)})`).join('<br>')}${d.unknown.length ? `<br><small>ไม่พบในแอป/ไม่แน่ใจรุ่นย่อย ${d.unknown.length} แถว — แก้เองได้ที่ ฐานข้อมูลรถ</small>` : ''}
      ${isManager ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="price-apply">✅ อัปเดตราคาในแอป</button></div>' : '<br><small>ให้ผู้จัดการ/เจ้าของกดอัปเดต</small>'}</div>`
  }
  async function applyPrices(it) {
    const ch = it.priceDiff?.changes || []
    if (!ch.length || !isManager) return
    const ok = await confirmDialog({ title: '💰 อัปเดตราคารถในแอป', message: `เปลี่ยนราคา ${ch.length} รุ่นตามเอกสาร "${it.res.title || it.name}"? ใบเสนอราคาที่ออกไปแล้วไม่เปลี่ยน`, confirmText: 'อัปเดต' })
    if (!ok) return
    const ov = loadOverrides(), done = []
    for (const c of ch) {
      const had = !!ov[c.id]
      try { await saveOverride(c.id, { price: c.newPrice }, me); done.push({ id: c.id, oldPrice: c.oldPrice, had, hadPrice: had && ov[c.id].price != null }) } catch { /* ข้ามรุ่นที่บันทึกไม่ได้ */ }
    }
    it.priceDone = done
    // (v1.0.2519) ใบเสนอราคาที่ค้างอยู่ของรุ่นที่ราคาเปลี่ยน → บอกว่าใครต้องโทร
    try {
      const qs = await listLive('quotations', companyScopeFilters(), 'createdDate', 'desc', 500)
      const hits = quotesHitByPrice(qs, ch.filter(c => done.some(x => x.id === c.id)), today)
      it.priceHits = quotesHitLine(hits)
      it.priceTell = docCallList(await loadCustomers(), { price: hits })
    } catch { it.priceHits = ''; it.priceTell = null }
    if (it.histId) updateDocData(COL, it.histId, { priceUpdates: done }).catch(() => {})
    showToast(done.length ? `💰 อัปเดตราคา ${done.length} รุ่นแล้ว` : 'อัปเดตไม่สำเร็จ', done.length ? 'success' : 'error')
    renderItem(it)
  }
  // (v1.0.2718) 🧩 ราคาของแต่ง → รายการของแต่งในแอป (หน้าร้านของแต่ง / ใบเสนอราคา) — ผู้จัดการแตะอัปเดตทีเดียว
  function accBox(it) {
    const r = it.res
    if (!r?.accs?.length) return ''
    if (it.accDone) return `<div class="dr-done">🧩 อัปเดตของแต่งแล้ว${it.accDone.some(x => x.master) ? ' (ใบเสนอราคาใหม่ใช้ราคานี้)' : ''} <a data-go="/dms/accessories">เปิดร้านของแต่ง</a> <button class="btn btn-ghost btn-sm" data-act="acc-undo">↩️ ยกเลิก</button></div>`
    if (!it.accDiff) return '<div class="dr-rival">🧩 กำลังเทียบกับรายการของแต่งในแอป...</div>'
    const d = it.accDiff, q = it.accDiffQ || { add: [], change: [], same: 0 }
    const n = x => x.add.length + x.change.length
    // (v1.0.2719) เทียบ 2 ที่: รายการที่ใบเสนอราคาใช้ (Master Data) + ร้านของแต่ง
    const lines = [...accDiffLines(q, 'ในใบเสนอราคา'), ...accDiffLines(d, 'ในร้านของแต่ง')].map(esc).join('<br>')
    if (!n(d) && !n(q)) return `<div class="dr-rival">${lines}</div>`
    return `<div class="dr-close">${lines}${isManager ? `<div class="dr-acts" style="margin-top:6px"><button class="btn btn-primary btn-sm" data-act="acc-apply" style="white-space:normal;max-width:100%;text-align:left">✅ อัปเดตของแต่งในแอป (ใบเสนอราคา ${n(q)} · ร้าน ${n(d)})</button></div>` : '<br><small>ให้ผู้จัดการ/เจ้าของกดอัปเดต</small>'}</div>`
  }
  async function loadAccDiff(it) {
    if (!it.res?.accs?.length || it.accDiff) return
    try { it.accDiffQ = accListDiff(it.res.accs, getAccessories()) } catch { it.accDiffQ = null }
    try { it.accDiff = accListDiff(it.res.accs, await listLive('accessories', [], 'sold30', 'desc', 500)) } catch { it.accDiff = accListDiff(it.res.accs, []) }
    if (alive()) renderItem(it)
  }
  async function applyAccs(it) {
    const d = it.accDiff, q = it.accDiffQ
    if (!d || !isManager || (!d.add.length && !d.change.length && !(q && (q.add.length || q.change.length)))) return
    const ok = await confirmDialog({ title: '🧩 อัปเดตรายการของแต่ง', message: `ตามเอกสาร "${it.res.title || it.name}": ใบเสนอราคา เพิ่ม ${q?.add.length || 0} · เปลี่ยนราคา ${q?.change.length || 0} / ร้านของแต่ง เพิ่ม ${d.add.length} · เปลี่ยนราคา ${d.change.length} — ใบเสนอราคาที่ออกไปแล้วไม่เปลี่ยน`, confirmText: 'อัปเดต' })
    if (!ok) return
    const done = []
    if (q && (q.add.length || q.change.length)) {
      const before = getAccessories()
      try { await setList('accessories', accMasterNext(before, q)); done.push({ master: true, before }) } catch { /* ข้าม */ }
    }
    for (const c of d.change) { try { await updateDocData('accessories', c.id, { price: c.newPrice }); done.push({ id: c.id, oldPrice: c.oldPrice }) } catch { /* ข้าม */ } }
    for (const a of d.add) { try { const id = await createDoc('accessories', { name: a.name, cat: a.cat, stock: 99, cost: a.cost || 0, price: a.price, popular: false, sold30: 0 }); if (id) done.push({ id, created: true }) } catch { /* ข้าม */ } }
    it.accDone = done
    if (it.histId) updateDocData(COL, it.histId, { accUpdates: done }).catch(() => {})
    showToast(done.length ? `🧩 อัปเดตของแต่ง ${done.length} รายการแล้ว` : 'อัปเดตไม่สำเร็จ', done.length ? 'success' : 'error')
    renderItem(it)
  }
  async function undoAccs(list) {
    for (const x of list || []) { try { if (x.master) await setList('accessories', x.before || []); else await updateDocData('accessories', x.id, x.created ? { deleted: true } : { price: x.oldPrice }) } catch { /* ข้าม */ } }
  }
  async function undoPrices(list) {
    for (const x of list || []) {
      try { if (x.had) await saveOverride(x.id, { price: x.oldPrice }, me); else await clearOverride(x.id) } catch { /* ข้าม */ }
    }
  }
  // (v1.0.2681) 💬 ถามต่อเกี่ยวกับเอกสารนี้
  function askBox(it) {
    const asks = it.asks || []
    const list = asks.map(h => `<div class="dr-qa"><div class="dr-q">🙋 ${esc(h.q)}</div><div class="dr-a">${h.a ? esc(h.a).replace(/\n/g, '<br>') : '🔎 AI กำลังหาคำตอบ...'}</div></div>`).join('')
    const busy = asks.some(h => !h.a)
    const full = asks.length >= DOC_ASK_MAX
    return `<details class="dr-reply-box dr-askbox" ${asks.length || it.askOpen ? 'open' : ''}><summary>💬 ถามเกี่ยวกับเอกสารนี้</summary>${list}
      ${full ? '<small>ถามครบ 8 ข้อแล้ว — โยนไฟล์ใหม่ถ้าต้องการถามต่อ</small>' : `<div class="dr-askrow"><input class="form-control dr-ask-in" maxlength="300" placeholder="${it.input ? 'เช่น ดาวน์ 25% ผ่อน 72 งวดเท่าไร / โปรนี้หมดวันไหน' : 'ถามจากสรุปที่อ่านไว้ (ไม่มีไฟล์แล้ว)'}" ${busy ? 'disabled' : ''}><button class="btn btn-primary btn-sm" data-act="ask" ${busy ? 'disabled' : ''}>ถาม</button></div>${asks.length || busy ? '' : `<div class="dr-asksug" data-wrap>${askSuggest(it.res?.category).map(q => `<button class="btn btn-ghost btn-sm" type="button" data-askq="${esc(q)}">${esc(q)}</button>`).join('')}</div>`}`}</details>`
  }
  // (v1.0.2865) 📊 รูป/PDF ที่เป็นตาราง → ดาวน์โหลดเป็น Excel
  async function tableToExcel(it) {
    if (it.tabling || !it.input) return
    it.tabling = true; renderItem(it)
    try {
      const r = parseTables(await withAiRetry(() => readDocumentAi({ ...it.input, prompt: tablePrompt(it.part ? partHint(it.part, DOC_CATEGORIES).split(' — ')[0] : '') }), { stop: () => !alive() }))
      if (!r.sheets.length) showToast('ไม่พบตารางหรือรายการในเอกสารนี้', 'warning')
      else {
        const { exportMultiSheet } = await import('../../utils/importExport.js')
        await exportMultiSheet(r.sheets, tableFileName(it.res?.title, it.name))
        showToast(`📊 ได้ Excel ${r.sheets.length} ตาราง ${r.rows} แถวแล้ว${r.partial || it.cut ? ' — เอกสารยาวมาก อาจไม่ครบทุกแถว' : ''} · ตรวจตัวเลขกับต้นฉบับก่อนใช้`, r.partial || it.cut ? 'warning' : 'success', 8000)
      }
    } catch (err) { showToast('❌ ' + (err?.message ? aiErrorText(err) : 'ดึงตารางไม่สำเร็จ'), 'error') }
    it.tabling = false
    if (alive()) renderItem(it)
  }
  async function askIt(it, preset = '') {
    const el = $(`#dr-it-${it.id}`)
    const q = preset || el?.querySelector('.dr-ask-in')?.value?.trim()
    if (!q) return
    it.asks = it.asks || []
    if (it.asks.length >= DOC_ASK_MAX || it.asks.some(h => !h.a)) return
    const h = { q, a: '' }
    const prevAsks = it.asks.slice()
    it.asks.push(h); renderItem(it)
    try {
      const fromSummary = !it.input
      const input_ = it.input || { text: docAskContext(it.res) }
      h.a = parseAskReply(await readDocumentAi({ ...input_, prompt: docAskPrompt({ question: q, today, history: prevAsks, fromSummary }) }))
    } catch (err) {
      h.a = '❌ ' + (err?.code === 'NOT_ENABLED' || /ล็อกอิน|AI Proxy|Unauthorized|บ่อยเกินไป/.test(err?.message || '') ? aiErrorText(err) : (err?.message || 'ถามไม่สำเร็จ'))
    }
    if (alive()) { renderItem(it); $(`#dr-it-${it.id} .dr-ask-in`)?.focus() }
  }

  const bookOpts = () => ({ vehicles: getVehicles(), staff: getSalesStaff(), today, me: getState('user')?.role === 'sales' ? me : '' })
  // (v1.0.2775) เอกสารที่แปลว่า "พร้อมจอง" (ใบเสนอที่เซ็นแล้ว / ไฟแนนซ์อนุมัติ / สลิปเงินจอง) → ฟอร์มจองที่เติมให้
  function bookNext(it) {
    const s = it.saved || {}
    if (s.bookQuote) { navigate(`/crm/bookings?fromQuote=${encodeURIComponent(s.bookQuote)}`); return }
    if (!s.bookPre) return
    try { sessionStorage.setItem(PAPER_BOOKING_KEY, JSON.stringify(s.bookPre)) } catch { showToast('เปิดฟอร์มจองไม่สำเร็จ', 'error'); return }
    navigate('/crm/bookings?fromDoc=1')
  }
  // (v1.0.2777) 📤 ใบขอถอนจอง → เก็บเข้าแฟ้ม (ถ้ายัง) แล้วเปิดฟอร์มถอนจองของใบนั้นที่เติมเหตุผล/วันที่/ยอดหัก
  async function openWithdraw(it) {
    const b = it.bkCheck?.booking
    if (!b) return
    if (!it.saved && it.custId) await saveSerial(() => it.saved || !alive() ? null : saveItem(it))
    if (!alive()) return
    try { sessionStorage.setItem(WITHDRAW_PREFILL_KEY, JSON.stringify(withdrawPrefill(it.res.booking, b, today))) } catch { /* เปิดฟอร์มเปล่า */ }
    navigate(`/crm/bookings?id=${encodeURIComponent(b.id)}&status=${encodeURIComponent('ถอนจอง')}`)
  }
  // (v1.0.2780) 📦 ใบส่งมอบที่เซ็นแล้ว → เก็บเข้าแฟ้ม (ถ้ายัง) แล้วปิดส่งมอบใบจองด้วยวันจริงในใบ
  async function openDeliver(it) {
    const b = it.bkCheck?.booking
    if (!b) return
    if (!it.saved && it.custId) await saveSerial(() => it.saved || !alive() ? null : saveItem(it))
    if (!alive()) return
    try { sessionStorage.setItem(DELIVERY_PREFILL_KEY, JSON.stringify(deliveryPrefill(it.res.booking, b, today))) } catch { /* ใช้วันนี้ */ }
    navigate(`/crm/bookings?id=${encodeURIComponent(b.id)}&status=${encodeURIComponent('ส่งมอบแล้ว')}`)
  }
  async function fillVin(it) {
    const b = it.bkCheck?.booking, all = await bookingsCached().catch(() => [])
    const pre = deliveryPrefill(it.res.booking, b, today), owner = pre.vin ? vinOwner(pre.vin, all, b.id) : null
    if (owner) { showToast(`⚠️ เลขถังนี้อยู่ในใบจอง ${owner.bookingNo || '-'} ของ ${owner.custName || '-'} แล้ว`, 'warning', 7000); return }
    if (vinOdd(pre.vin, all.map(x => x.vin)) && !await confirmDialog({ title: '🔎 ตรวจเลขถังก่อนใส่', message: `AI อ่านได้ <b>${esc(pre.vin)}</b><br>เลขนี้ไม่ผ่านสูตรตรวจสอบเหมือนคันอื่นในร้าน อาจอ่านเพี้ยน เทียบกับกระดาษแล้วตรงกันไหม`, confirmText: 'ตรงกัน ใส่เลย' })) return
    try {
      const cur = await readDoc('bookings', b.id), { vin } = deliveryExtra(pre, { ...cur, id: b.id })
      if (vin) { await updateDocData('bookings', b.id, { vin, __fromSheet: true }); b.vin = vin; syncStockForBookings([b], undefined, all).catch(() => {}) }
      it.bkCheck.vinMissing = false; renderItem(it)
      showToast(vin ? `✅ ใส่เลขตัวถังในใบจอง ${b.bookingNo || ''} แล้ว` : 'ใบจองนี้มีเลขตัวถังแล้ว', vin ? 'success' : 'info')
    } catch { showToast('❌ บันทึกไม่สำเร็จ', 'error') }
  }
  // (v1.0.2774) 📝 ใบจองกระดาษที่ยังไม่มีในแอป → บันทึกแฟ้มลูกค้า (ถ้ายัง) แล้วเปิดฟอร์มจองที่เติมครบ
  async function openPaperBooking(it) {
    if (it.bkOpening) return
    if (!it.saved && !it.custId) {
      if (it.cust?.candidates?.length) { showToast('เลือกก่อนว่าเป็นลูกค้าคนไหน (หรือเพิ่มเป็นลูกค้าใหม่)', 'warning'); $(`#dr-it-${it.id} [data-cust]`)?.focus(); return }
      addCustomer(it, () => openPaperBooking(it)); return
    }
    it.bkOpening = true; renderItem(it)
    try {
      if (!it.saved) await saveSerial(() => it.saved || !alive() ? null : saveItem(it))
      if (!alive() || !it.saved) return
      const cid = it.saved.customerId || it.custId || ''
      const c = cid ? (customers || []).find(x => x.id === cid) || await readDoc('customers', cid).catch(() => null) : null
      // เพิ่งมีคนคีย์/ซิงก์ Sheet เข้ามา → เปิดใบนั้น ไม่สร้างซ้ำ
      const fresh = await listLive('bookings', companyScopeFilters(), 'createdAt', 'desc', 3000).catch(() => null)
      if (fresh) {
        const chk = bookingFormCheck(it.res.booking, c, fresh)
        if (chk?.booking) { it.bkCheck = chk; showToast('มีใบจองนี้ในแอปแล้ว', 'info'); return }
      }
      const pre = paperBookingPrefill(it.res.booking, { customer: c, docCustomer: it.res.customer, ...bookOpts() })
      sessionStorage.setItem(PAPER_BOOKING_KEY, JSON.stringify(pre))
      navigate('/crm/bookings?fromDoc=1')
    } catch (e) { showToast('เปิดฟอร์มจองไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
    finally { it.bkOpening = false; if (alive()) renderItem(it) }
  }

  function act(it, a) {
    if (a === 'ask') askIt(it)
    else if (a === 'rival-undo') { it.res = undoRivalPromo(it.res); it.res.programs = it.res.programs.map(normalizeProgram).filter(p => canSeeType(p.type, isManager)); it.plan = defaultSavePlan(it.res); it.pick = new Set(it.res.programs.map((_, i) => i)); renderItem(it) }
    else if (a === 'fin-new') { try { sessionStorage.setItem('lamom_finance_prefill', JSON.stringify(it.saved?.finNew || {})) } catch {} navigate('/finance/application') }
    else if (a === 'save') { if (!it.saving && !it.saved) { it.saving = true; renderItem(it); saveSerial(() => { it.saving = false; return it.saved ? null : saveItem(it) }) } }
    else if (a.startsWith('flcopy-')) copyText(it.saved?.finCopies?.[Number(a.slice(7))]?.text || '', '📋 คัดลอกแล้ว วางส่งลูกค้าได้เลย')
    else if (a === 'link-copy') copyText(linkCopy(it.res, { today })?.text || '')
    else if (a === 'link-next') {
      const nx = linkNext(it.res)
      if (!nx) return
      try {
        if (nx.corp) sessionStorage.setItem(CORP_PREFILL_KEY, JSON.stringify(corpPrefill({ ...DOC_LINKS[it.res.category].data(it.res.links[0], { today, by: '' }), source: 'ai-doc', id: it.saved?.links?.[0]?.id || '' })))
        else if (nx.social) sessionStorage.setItem('lamom_social_draft', nx.social)
      } catch { /* ฟอร์มเปล่า */ }
      navigate(nx.go)
    }
    else if (a === 'bk-new') openPaperBooking(it)
    else if (a === 'bk-next') bookNext(it)
    else if (a === 'fin-retry') { try { sessionStorage.setItem('lamom_finance_prefill', JSON.stringify(it.saved?.finRetry?.prefill || {})) } catch {} navigate('/finance/application') }
    else if (a === 'lead-call') callNow(callable(it.saved).map(c => ({ c, why: `ลีดใหม่จากไฟล์${c.interestedModel ? ` · สนใจ ${c.interestedModel}` : ''}` })))
    else if (a === 'tell-call') callNow(it.saved?.tell)
    else if (a === 'price-call') callNow(it.priceTell)
    else if (a === 'q-next') goQuote(it.saved?.quoteNext)
    else if (a === 'bk-withdraw') openWithdraw(it)
    else if (a === 'bk-deliver') openDeliver(it)
    else if (a === 'bk-vin') fillVin(it)
    else if (a === 'undo') undoItem(it)
    else if (a === 'retry-save') saveSerial(() => retrySave(it))
    else if (a === 'close-old') closeOld(it)
    else if (a === 'announce') announceIt(it)
    else if (a === 'price-apply') applyPrices(it)
    else if (a === 'acc-apply') applyAccs(it)
    else if (a === 'acc-undo') { undoAccs(it.accDone).then(() => { it.accDone = null; it.accDiff = null; if (it.histId) updateDocData(COL, it.histId, { accUpdates: [] }).catch(() => {}); showToast('↩️ ยกเลิกการอัปเดตของแต่งแล้ว', 'info'); loadAccDiff(it) }) }
    else if (a === 'price-undo') { undoPrices(it.priceDone).then(() => { it.priceDone = null; it.priceDiff = null; if (it.histId) updateDocData(COL, it.histId, { priceUpdates: [] }).catch(() => {}); showToast('↩️ คืนราคาเดิมแล้ว', 'info'); renderItem(it) }) }
    else if (a === 'rival-ask') {
      // (v1.0.2525) ร้านอื่นลดมากกว่าโปรเรา → เปิดคำขอส่วนลด (ชื่อ รุ่น ส่วนต่าง กรอกให้) ส่งผู้จัดการอนุมัติ
      const c = it.custId ? (customers || []).find(x => x.id === it.custId) : null
      const v = it.res.rival || {}
      const url = `/crm/price-negotiation?new=1&c=${encodeURIComponent(c ? customerFullName(c) : (it.res.customer?.name || ''))}&m=${encodeURIComponent([v.brand, v.model].filter(Boolean).join(' '))}&d=${Math.round(it.cmp?.gap || 0)}`
      if (document.documentElement.dataset.device !== 'mobile') import('../../utils/multiWindow.js').then(m => m.openInNewWindow(url)).catch(() => navigate(url))
      else navigate(url)
    }
    else if (a === 'table') tableToExcel(it)
    else if (a === 'rival-quote') {
      // (v1.0.2517) เปิดฟอร์มใบเสนอราคาพร้อมลูกค้า + รุ่นที่ร้านอื่นเสนอ (หน้านั้นโชว์กล่องเทียบคู่แข่งของลูกค้าคนนี้ให้ด้วย)
      const c = it.custId ? (customers || []).find(x => x.id === it.custId) : null
      try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify(rivalQuotePrefill(it.res, c))) } catch { /* เปิดฟอร์มเปล่า */ }
      navigate('/crm/quotation')
    }
    else if (a === 'chat-line') {
      // (v1.0.2670) ส่งข้อความตอบเข้า LINE ลูกค้า (ผูก OA แล้ว) — กดเอง + ยืนยันก่อนส่งทุกครั้ง
      const c = chatLineCust(it), text = String(it.res?.chat?.reply || '').trim()
      if (!c || !text) return
      ;(async () => {
        const ok = await confirmDialog({ title: '💚 ส่ง LINE ลูกค้า', message: `ส่งถึง ${esc(customerFullName(c))}:<br><br>${esc(text).replace(/\n/g, '<br>')}`, confirmText: '💚 ส่ง LINE' })
        if (!ok) return
        try { await pushLineToCustomer(c, text); logLineSent(c.id, text); showToast('💚 ส่ง LINE ลูกค้าแล้ว', 'success') } catch (e) { showToast(e?.message || 'ส่ง LINE ไม่สำเร็จ', 'error') }
      })()
    }
    else if (a === 'chat-td') {
      // (v1.0.2680) ลูกค้าบอกวันจะมาทดลองขับ → ฟอร์มนัดทดลองขับพร้อมวัน/เวลา/รุ่น
      const c = it.custId && it.plan?.customer ? (customers || []).find(x => x.id === it.custId) : null
      const pf = chatTdPrefill(it.res, c, today)
      if (pf) { try { sessionStorage.setItem('lamom_td_prefill', JSON.stringify(pf)) } catch { /* ฟอร์มเปล่า */ } }
      navigate('/crm/testdrive?new=1')
    }
    else if (a === 'chat-quote') {
      // (v1.0.2661) ลูกค้าในแชต/เสียงสนใจรุ่นชัด → ใบเสนอราคาพร้อมรุ่น/สี/งวด ผูกแฟ้มลูกค้าที่เลือกไว้
      const c = it.custId && it.plan?.customer ? (customers || []).find(x => x.id === it.custId) : null // ไม่แน่ใจว่าใคร = ใช้ชื่อ/เบอร์จากแชต
      const pf = chatQuotePrefill(it.res, c)
      if (pf) { try { sessionStorage.setItem('lamom_quote_prefill', JSON.stringify(pf)) } catch { /* เปิดฟอร์มเปล่า */ } }
      navigate('/crm/quotation')
    }
    else if (a === 'force') { Object.assign(it, { status: 'wait', force: true, prev: null }); renderItem(it); pump() }
    else if (a === 'new-cust') addCustomer(it)
    else if (a === 'claim') claimReceipt(it)
    else if (a === 'ask-next') { const n = nextAskOf(it); if (n) import('../../utils/lamiPanel.js').then(m => { m.closeLamiPanel(); m.openLamiPanel({ navigate })?.ask(n.text) }) }
    else if (a === 'fin-copy') copyText(it.saved?.finCopy || '')
    else if (a === 'promo-copy') copyText(it.saved?.promoCopy || '')
    else if (a === 'chat-copy') copyText(it.res?.chat?.reply || '')
    else if (a === 'plate-set') setOwnPlate(it)
    else if (a === 'cm-copy') copyText(commissionAskText(it.comm))
    else if (a === 'bl-copy') copyText(missingBookingsText(it.blist), '📋 คัดลอกแล้ว ส่งให้ทีมคีย์ได้เลย')
    else if (a === 'plate-copy') copyText(plateReadyMsg(it.res?.car?.own))
    else if (a === 'copy') { const r = it.res; copyText([`${DOC_CATEGORIES[r.category].icon} ${r.title}`, r.summary, ...r.keyPoints.map(k => `• ${k}`)].filter(Boolean).join('\n')) }
    else if (a === 'retry') { Object.assign(it, { status: 'wait', force: true, res: null, err: '', saved: null }); renderItem(it); pump() }
    else if (a === 'sheet-sync') { it.file.arrayBuffer().then(async buf => (await import('../../utils/sheetReconcileModal.js')).reconcileFromBuffer(buf, { name: it.name })).catch(() => showToast('❌ เปิดไฟล์ไม่สำเร็จ', 'error')) }
    else if (a === 'remove') { items = items.filter(x => x !== it); renderList(); if (it.commMonth != null) refreshComm() }
    else if (a === 'retake') { items = items.filter(x => x !== it); renderList(); camIn.click() } // (v1.0.2698) ทิ้งผลเดิม แล้วเปิดกล้องถ่ายใหม่
  }

  // (v1.0.2631) 🧾 ใบเสร็จที่จ่ายเอง → ใบเบิกค่าใช้จ่ายรออนุมัติ (กดเองเท่านั้น · กันเบิกซ้ำ ยอด+วันเดียวกัน)
  async function claimReceipt(it) {
    if (it.claiming || it.claim) return
    const claim = receiptClaim(it.res?.receipt, { staff: me || '', today, title: it.res?.title || '' })
    if (!claim) { showToast('❗ ใบเสร็จนี้ไม่เห็นยอดเงิน — เบิกเองที่หน้าเบิกค่าใช้จ่าย', 'error'); return }
    it.claiming = true; renderItem(it)
    try {
      const old = receiptClaimDup(claim, await listLive('expense_claims', companyScopeFilters(), 'date', 'desc', 300).catch(() => []))
      if (old && !await confirmDialog({ title: '🧾 เคยเบิกยอดนี้แล้ว?', message: `มีใบเบิก ${claim.amount.toLocaleString('en-US')} บาท วันที่ ${formatDate(claim.date)} ของคุณอยู่แล้ว (${old.desc || ''}) — ส่งเบิกอีกใบไหม?`, confirmText: 'ส่งเบิกอีกใบ' })) return
      const id = await createDoc('expense_claims', { ...claim, companyId: myEffectiveCompanyId() ?? null })
      it.claim = id
      notifyTeam({ ...requestNotice({ type: 'finance', roles: ['finance', 'hr', 'manager'], what: `เบิกค่าใช้จ่าย ${claim.amount.toLocaleString('en-US')} บาท`, staff: claim.staffName, link: '/hr/expense', detail: claim.desc }), apprRef: id ? 'expense_claims/' + id : '' }).catch(() => {})
      if (it.histId) updateDocData(COL, it.histId, { claimId: id }).catch(() => {})
      showToast('🧾 ส่งเบิกแล้ว รอผู้จัดการ/การเงินอนุมัติ', 'success')
    } catch { showToast('❗ ส่งเบิกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') } finally { it.claiming = false; if (alive()) renderItem(it) }
  }

  // เอกสารของคนที่ยังไม่มีในระบบ → แบบฟอร์มเพิ่มลูกค้าเร็ว (กรอกชื่อ/เบอร์/อาชีพจากเอกสารให้) → ผูกกับไฟล์นี้ทันที
  function addCustomer(it, then = null) {
    const d = newCustomerFromDoc(it.res?.customer || {})
    openQuickLead({ name: d.name, contact: d.contact, extra: Object.keys(d.extra).length ? d.extra : null, onSaved: c => {
      if (customers) customers.unshift(c)
      it.cust = { best: c, candidates: [c, ...(it.cust?.candidates || [])].slice(0, 6), sure: true }
      it.custId = c.id; it.plan.customer = true
      if (alive()) renderItem(it)
      if (then && alive()) then()
    } })
  }

  // ── ประวัติ ──
  // (v1.0.2526) 🥊 สรุปคู่แข่ง 90 วัน (ผู้จัดการ/เจ้าของ) — จากใบเสนอร้านอื่นที่ลูกค้าเอามา
  async function loadRivalSummary() {
    if (!isManager) return
    try {
      const [docs, custs, promoDocs] = await Promise.all([listLive(COL, [...companyScopeFilters(), ['category', '==', 'rival_quote']], 'createdAt', 'desc', 300), loadCustomers(), listLive(COL, [...companyScopeFilters(), ['category', '==', 'rival_promo']], 'createdAt', 'desc', 100).catch(() => [])])
      const sm = rivalSummary(docs.filter(d => !d.deleted), custs || [], { today })
      const promos = rivalPromoList(promoDocs, today)
      const box = $('#dr-rivals')
      if ((!sm && !promos.length) || !box || !alive()) return
      const b = n => Number(n || 0).toLocaleString('th-TH')
      box.hidden = false
      // (v1.0.2688) 📢 โปรคู่แข่งที่ยังไม่หมด
      const promoHtml = promos.length ? `<div class="dr-card dr-rsum" style="margin-top:8px"><div><b>📢 โปรคู่แข่งที่ยังไม่หมด</b></div>${promos.map(p => `<div>• ${esc([p.brand, p.models].filter(Boolean).join(' '))}${p.brand || p.models ? ': ' : ''}${esc(p.title)}${p.validTo ? ` <small>(ถึง ${esc(formatDate(p.validTo))})</small>` : ''}</div>`).join('')}</div>` : ''
      if (!sm) { box.innerHTML = `<div class="dr-hist"><h3>🥊 คู่แข่ง</h3>${promoHtml}</div>`; return }
      box.innerHTML = `<div class="dr-hist"><h3>🥊 คู่แข่งที่ลูกค้าเอาใบเสนอมา (90 วัน)</h3><div class="dr-card dr-rsum">
        <div>ลูกค้า <b>${sm.customers}</b> คน · จองกับเราแล้ว <b>${sm.won}</b> · เสียลูกค้า <b>${sm.lost}</b> · ยังตัดสินใจ <b>${sm.open}</b></div>
        <div>🏪 ร้านที่เจอบ่อย: ${sm.dealers.map(d => `${esc(d.name)} (${d.n})`).join(' · ')}</div>
        <div>🚗 รุ่นที่โดนเทียบ: ${sm.models.map(m => `${esc(m.name)} (${m.n}${m.avgDiscount ? ` · ร้านอื่นลดเฉลี่ย ${b(m.avgDiscount)}` : ''})`).join(' · ')}</div>
        ${sm.open ? '<div class="dr-acts" style="margin-top:6px"><button class="btn btn-secondary btn-sm" data-go="/crm/my-day">📋 ดูลูกค้าที่ยังไม่มีใบเสนอเรา (งานวันนี้)</button></div>' : ''}</div>${promoHtml}</div>`
      box.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', () => navigate(a.dataset.go)))
    } catch { /* ไม่โชว์การ์ด */ }
  }
  let qTimer = 0
  $('#dr-q')?.addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(() => { if (alive()) renderHistory() }, 200) })
  // (v1.0.2978) เอกสารมาก่อนลูกค้า: บันทึกไว้โดยยังไม่รู้เจ้าของ พอลูกค้าเข้าระบบแล้ว (เพิ่มเอง/ซิงก์ Sheet) → ใส่แฟ้มให้เอง
  // ใช้เกณฑ์เดียวกับตอนอ่าน: เบอร์หรือชื่อเต็มตรงคนเดียวเท่านั้น · เฉพาะเอกสารที่ตัวเองโยน
  let lateDone = false
  async function linkLate() {
    const wait = history.filter(h => canLinkDoc(h) && h.pending && me && h.byName === me)
    if (!wait.length) return
    const hits = lateDocMatches(wait, await loadCustomers()).slice(0, 5)
    for (const { doc, customer } of hits) { if (!alive()) return; await linkHistory(doc, '', null, customer.id) }
    if (hits.length && alive()) showToast(`🔗 ใส่แฟ้มให้แล้ว ${hits.length} เอกสาร — ลูกค้าเพิ่งเข้าระบบ`, 'success')
  }
  async function loadHistory() {
    try { history = (await listLive(COL, companyScopeFilters(), 'createdAt', 'desc', 300)).filter(d => !d.deleted) } catch { history = [] }
    // (v1.0.2658) ผลอ่านที่ไม่ได้บันทึกเกิน 3 วัน → ล้างข้อมูลลูกค้าทิ้ง
    for (const id of stalePendingIds(history)) {
      const h = history.find(x => x.id === id), patch = stalePatch(h)
      updateDocData(COL, id, patch).catch(() => {}); if (h) Object.assign(h, patch)
    }
    // เซลส์: ซ่อนเอกสารลูกค้าของเซลส์คนอื่น (ลิงก์ ?open= ของเอกสารตัวเองยังเปิดได้แม้ชื่อใน LINE สะกดต่างกัน)
    if (isSales) { const [see, cs] = await Promise.all([sellerView(), loadCustomers()]); const byId = new Map((cs || []).map(c => [c.id, c])); history = history.filter(h => h.id === openId || docSeen(h, see, id => byId.get(id))) }
    try { requests = await listLive(HANDOFF_COL, companyScopeFilters(), 'date', 'desc', 200) } catch { requests = [] }
    if (alive()) { renderHistory(); renderConfirm(); loadWork().catch(() => {}) }
    if (!lateDone && !forcedCust) { lateDone = true; linkLate().catch(() => {}) }
    // (v1.0.2659) เปิดจาก My Day / ลิงก์ ?open=<id> → ดึงเอกสารที่ยังไม่บันทึกขึ้นมาให้กดบันทึก
    if (openId && alive()) { const h = history.find(x => x.id === openId); openId = ''; if (h && canReopenDoc(h)) reopenHistory(h); else showToast(h?.status === 'saved' ? 'เอกสารนี้บันทึกเข้าแฟ้มไปแล้ว — ดูได้ในประวัติด้านล่าง' : 'ไม่พบเอกสารนี้ (อาจเกิน 3 วันหรือถูกลบ) — โยนไฟล์ใหม่ได้เลย', 'info') }
  }
  // (v1.0.2988) 👉 ลูกค้าที่ส่งเอกสารแล้วยังไม่จอง → ปุ่มก้าวถัดไปปุ่มเดียวต่อคน (ชุดเดียวกับ LAMI/LINE "งานจากเอกสาร")
  let workAll = false
  const WORK_BTN = { book: '📝 ทำใบจอง', finance: '🏦 ยื่นไฟแนนซ์', retry: '🏦 ยื่นธนาคารอื่น', quote: '🧾 ทำใบเสนอ', docs: '📋 ข้อความขอเอกสาร', call: '📞 โทร' }
  async function loadWork() {
    const box = $('#dr-work'); if (!box || forcedCust) return
    if (!history.some(h => h.status === 'saved' && h.savedTo?.customerId)) { box.hidden = true; return }
    const [cs, bookings, apps, quotations, see] = await Promise.all([loadCustomers(), bookingsCached(), listLive('finance_applications', companyScopeFilters(), 'submittedDate', 'desc', 500).catch(() => []), listLive('quotations', companyScopeFilters(), 'createdDate', 'desc', 1500).catch(() => []), isSales ? sellerView() : null])
    if (!alive()) return
    const rows = docWorkRows({ docs: history, customers: (cs || []).filter(c => !see || see(c.assignedTo, c)), bookings, apps, quotations }, { today }).filter(r => r.step !== 'wait')
    const draw = () => {
      box.hidden = !rows.length
      box.innerHTML = rows.length ? `<div class="dr-hist"><h3>👉 ทำต่อจากเอกสาร ${rows.length} คน</h3>${rows.slice(0, workAll ? 30 : 4).map((r, i) => `<div class="dr-card dr-rsum"><div><b>${esc(r.name)}</b> <small>เอกสารล่าสุด ${formatDate(r.day)}</small><br>${esc(r.text)}</div>
        <div class="dr-acts" style="margin-top:4px"><button class="btn btn-primary btn-sm" data-work="${i}">${WORK_BTN[r.step]}</button><button class="btn btn-ghost btn-sm" data-workc="${i}">👤 แฟ้มลูกค้า</button></div></div>`).join('')}${rows.length > 4 && !workAll ? `<button class="btn btn-secondary btn-sm" id="dr-workall">ดูอีก ${Math.min(rows.length, 30) - 4} คน</button>` : ''}</div>` : ''
      box.querySelector('#dr-workall')?.addEventListener('click', () => { workAll = true; draw() })
      box.querySelectorAll('[data-workc]').forEach(b => b.addEventListener('click', () => navigate(`/crm/customers?id=${encodeURIComponent(rows[b.dataset.workc].c.id)}`)))
      box.querySelectorAll('[data-work]').forEach(b => b.addEventListener('click', () => doWork(rows[b.dataset.work])))
    }
    draw()
  }
  function doWork(r) {
    const c = r.c, put = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)) } catch { /* เปิดฟอร์มเปล่า */ } }
    if (r.step === 'book') {
      const vp = r.app ? null : r.fin ? finPlanFromCustomer(r.fin, c, { today }) : null
      const pre = r.slip ? slipBookingPrefill(r.slip, c, bookOpts()) : finBookingPrefill(r.app || { ...vp?.app, ...vp?.data }, c, bookOpts())
      if (!pre) { navigate(`/crm/customers?id=${encodeURIComponent(c.id)}`); return }
      put(PAPER_BOOKING_KEY, pre); navigate('/crm/bookings?fromDoc=1')
    } else if (r.step === 'finance' || r.step === 'retry') {
      put('lamom_finance_prefill', r.pre || finAppPrefillFromDoc(c, '', [])); navigate('/finance/application')
    } else if (r.step === 'quote') goQuote({ kind: 'new', prefill: { customerId: c.id, customerName: customerFullName(c), phone: c.phone || '', email: c.email || '', lineId: c.lineId || '', interestedModel: carWanted(c) } })
    else if (r.step === 'docs') copyText(finDocsMissingText(r.miss || [], c.firstName || ''), '📋 คัดลอกแล้ว วางใน LINE ส่งลูกค้าได้เลย')
    else if (c.phone) callNow([{ c, why: r.text }])
    else navigate(`/crm/customers?id=${encodeURIComponent(c.id)}`)
  }
  // (v1.0.2752) ⏳ เรื่องจากทีมที่รอผู้จัดการยืนยัน — แตะครั้งเดียว (คิวเดียวกับศูนย์บัญชาการ/กระดิ่ง/LINE)
  let requests = []
  const waiting = h => requests.some(q => q.aiDocId === h.id && q.status === 'pending')
  function renderConfirm() {
    const box = $('#dr-ok'); if (!box) return
    const list = isManager ? approvalItems({ mgr: requests }) : []
    box.hidden = !list.length
    box.innerHTML = list.length ? `<div class="dr-hist"><h3>⏳ รอคุณยืนยัน ${list.length} รายการ</h3>${list.map(x => `<div class="dr-card dr-rsum"><div><b>${HANDOFF_ICON[x.doc.kind] || ''} ${esc(x.what)}</b>${x.detail ? `<br><small>${esc(x.detail)}</small>` : ''}<br><small>${esc([x.who, waitLabel(x.since)].filter(Boolean).join(' · '))}</small></div>
      <div class="dr-acts" data-wrap><button class="btn btn-primary btn-sm" data-okgo="${esc(x.id)}">✅ ยืนยัน</button><button class="btn btn-ghost btn-sm" data-okno="${esc(x.id)}">✗ ไม่ใช้</button></div></div>`).join('')}</div>` : ''
    box.querySelectorAll('[data-okgo],[data-okno]').forEach(b => b.addEventListener('click', async () => {
      const both = b.closest('.dr-acts').querySelectorAll('button'); both.forEach(x => { x.disabled = true })
      const ok = await decideFromNotice(HANDOFF_COL, b.dataset.okgo || b.dataset.okno, !!b.dataset.okgo).catch(() => '')
      if (!alive()) return
      if (ok) loadHistory(); else both.forEach(x => { x.disabled = false })
    }))
  }
  function renderHistory() {
    // (v1.0.2666) ชิป ⏳ รอบันทึก = เอกสารที่อ่านแล้วยังเปิดมาบันทึกได้ (3 วัน)
    const nWait = history.filter(h => canReopenDoc(h)).length
    if (histCat === 'wait' && !nWait) histCat = 'all'
    // (v1.0.2726) 🙋 ของฉัน = เอกสารที่ตัวเองโยน (มีคนอื่นโยนด้วยถึงจะโชว์)
    const nMine = me ? history.filter(h => h.byName === me).length : 0
    const showMine = nMine > 0 && history.some(h => h.byName && h.byName !== me)
    if (histCat === 'mine' && !showMine) histCat = 'all'
    const cats = ['all', ...(showMine ? ['mine'] : []), ...(nWait ? ['wait'] : []), ...Object.keys(DOC_CATEGORIES).filter(k => history.some(h => h.category === k))]
    $('#dr-chips').innerHTML = cats.length > 2 || nWait ? cats.map(k => `<button class="btn btn-sm ${k === histCat ? 'btn-primary' : 'btn-secondary'}" data-cat="${k}">${k === 'all' ? 'ทั้งหมด' : k === 'mine' ? `🙋 ของฉัน ${nMine}` : k === 'wait' ? `⏳ รอบันทึก ${nWait}` : `${DOC_CATEGORIES[k].icon} ${esc(DOC_CATEGORIES[k].label)}`}</button>`).join('') : ''
    $('#dr-chips').querySelectorAll('[data-cat]').forEach(b => b.addEventListener('click', () => { histCat = b.dataset.cat; renderHistory() }))
    const q = ($('#dr-q')?.value || '').trim()
    const rows = history.filter(h => (histCat === 'all' || (histCat === 'mine' ? h.byName === me : histCat === 'wait' ? canReopenDoc(h) : h.category === histCat)) && docHistMatch(h, q))
    const box = $('#dr-hist')
    if (!rows.length) { box.innerHTML = q ? `<div class="empty-desc">ไม่เจอเอกสารที่มีคำว่า "${esc(q)}"</div>` : '<div class="empty-desc">ยังไม่มี — โยนไฟล์แรกเข้ามาด้านบนได้เลย</div>'; return }
    box.innerHTML = rows.map(h => {
      const cat = DOC_CATEGORIES[h.category] || DOC_CATEGORIES.other
      const to = h.savedTo || {}
      const where = [waiting(h) ? '⏳ รอผู้จัดการยืนยัน' : '', to.programIds?.length ? `🎁 แคมเปญ ${to.programIds.length}` : '', to.kbId ? '🧠 LAMI จำแล้ว' : '', to.customerName ? `🪪 ${to.customerName}` : '', h.priceUpdates?.length ? `💰 ราคารถ ${h.priceUpdates.length} รุ่น` : '', h.accUpdates?.length ? `🧩 ของแต่ง ${h.accUpdates.length} รายการ` : ''].filter(Boolean).join(' · ') || (h.status === 'saved' ? 'เก็บในประวัติ' : canReopenDoc(h) ? '⏳ ยังไม่ได้บันทึก (เปิดมาบันทึกได้ภายใน 3 วัน)' : 'ยังไม่ได้บันทึก')
      const more = [h.summary, ...(h.keyPoints || []).map(k => `• ${k}`)].filter(Boolean).join('\n')
      return `<div class="dr-row" data-hid="${esc(h.id)}" tabindex="0"><div class="ic">${cat.icon}</div><div class="tx"><b>${esc(h.title || h.fileName || '-')}</b>
        <small>${esc([formatDateTime(h.createdAt), h.byName, h.fileName].filter(Boolean).join(' · '))}</small><small>${esc(where)}</small>
        <div class="more">${esc(more || '-')}${to.customerId ? `\n<a data-go="/crm/customers?id=${esc(to.customerId)}">เปิดแฟ้มลูกค้า</a>` : ''}${to.customerId && h.status === 'saved' && !to.other && QUOTE_NEXT_CATS.includes(h.category) ? ` · <a data-hquote="${esc(h.id)}">📄 ทำใบเสนอราคา</a>` : ''}${canLinkDoc(h) && (isManager || (me && h.byName === me)) ? `<div class="dr-link"><input class="input" list="dr-link-list" data-linkq="${esc(h.id)}" placeholder="เป็นของลูกค้าคนไหน พิมพ์ชื่อหรือเบอร์"><button class="btn btn-primary btn-sm" data-link="${esc(h.id)}">🔗 ใส่แฟ้ม</button></div>` : ''}${(h.status === 'saved' && (waiting(h) || to.finResult?.id || to.tradeInId || to.programIds?.length || to.kbId || to.noteId || to.leadIds?.length || to.logNotes?.length || to.logFus?.length || to.recvIds?.length || to.plates?.length || to.finPay?.length || to.finList?.length || to.bankOk?.length || to.bkFills?.length || to.planDates?.length || to.links?.length || to.taskIds?.length)) || (isManager && (h.priceUpdates?.length || h.accUpdates?.length)) ? `\n<button class="btn btn-ghost btn-sm" data-undo="${esc(h.id)}">↩️ ยกเลิกการบันทึก</button>` : ''}${canReopenDoc(h) ? `\n<button class="btn btn-primary btn-sm" data-reopen="${esc(h.id)}">✅ เปิดมาบันทึก</button>` : ''}${isManager || (me && h.byName === me) ? `\n<button class="btn btn-ghost btn-sm" data-hdel="${esc(h.id)}">🗑 ลบออกจากประวัติ</button>` : ''}</div></div></div>`
    }).join('')
    box.querySelectorAll('.dr-row').forEach(r => {
      const tog = () => r.classList.toggle('open')
      r.addEventListener('click', e => { if (e.target.closest('[data-go], [data-hquote], .dr-link')) return; tog() })
      r.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('.dr-link')) tog() })
    })
    box.querySelectorAll('[data-go]').forEach(a => a.addEventListener('click', () => navigate(a.dataset.go)))
    box.querySelectorAll('[data-hquote]').forEach(a => a.addEventListener('click', async () => {
      const h = history.find(x => x.id === a.dataset.hquote); if (!h || a.dataset.busy) return
      a.dataset.busy = '1'
      const c = h.savedTo.customerId
      const q = await quoteNextFor({ category: 'trade_in' }, c).catch(() => undefined) // กดเอง = มีใบเดิมก็เปิดให้
      delete a.dataset.busy
      if (!alive()) return
      if (q === undefined) showToast('โหลดข้อมูลไม่สำเร็จ ลองกดอีกครั้ง', 'error')
      else if (!q) { showToast('ลูกค้าคนนี้มีใบจองแล้ว เปิดแฟ้มให้ดู', 'info'); navigate('/crm/customers?id=' + encodeURIComponent(c)) }
      else goQuote(q)
    }))
    box.querySelectorAll('[data-undo]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); undoHistory(history.find(h => h.id === b.dataset.undo)) }))
    box.querySelectorAll('[data-reopen]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); reopenHistory(history.find(h => h.id === b.dataset.reopen), b) }))
    bindLinkRows(box)
    box.querySelectorAll('[data-hdel]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); deleteHistory(history.find(h => h.id === b.dataset.hdel)) }))
  }

  // (v1.0.2917) 🔗 บันทึกไปแล้วแต่ยังไม่รู้ว่าเป็นของใคร → เลือกลูกค้าทีหลัง
  const custLine = c => [[c.firstName, c.lastName].filter(Boolean).join(' '), c.phone].filter(Boolean).join(' · ')
  function bindLinkRows(box) {
    box.querySelectorAll('[data-linkq]').forEach(inp => inp.addEventListener('focus', async () => {
      if (document.getElementById('dr-link-list')) return
      const dl = Object.assign(document.createElement('datalist'), { id: 'dr-link-list' })
      box.parentElement.append(dl)
      dl.innerHTML = (await loadCustomers()).slice(0, 1500).map(c => `<option value="${esc(custLine(c))}"></option>`).join('')
    }))
    box.querySelectorAll('[data-link]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); linkHistory(history.find(h => h.id === b.dataset.link), b.parentElement.querySelector('[data-linkq]')?.value || '', b) }))
  }
  // (v1.0.2976) บอกเจ้าของเอกสารในการ์ดผลอ่านได้เลย: ลูกค้าที่เพิ่งโยนเอกสารไป = แตะเดียว · คนอื่น = พิมพ์ชื่อ/เบอร์
  const recentCusts = () => recentDocCustomers(history, { by: me || '' })
  function looseBox(it) {
    const rc = recentCusts()
    return `<div class="dr-loose">${rc.length ? `<div class="dr-acts" style="margin-top:8px">${rc.map(c => `<button class="btn btn-secondary btn-sm" data-loosec="${esc(c.id)}">👤 ${esc(c.name)}</button>`).join('')}</div>` : ''}
      <div class="dr-link"><input class="input" list="dr-link-list" data-linkq="${esc(it.histId)}" aria-label="เป็นของลูกค้าคนไหน" placeholder="พิมพ์ชื่อหรือเบอร์ลูกค้า"><button class="btn btn-primary btn-sm" data-loose="1">🔗 ใส่แฟ้ม</button></div></div>`
  }
  function bindLoose(it, el) {
    const box = el.querySelector('.dr-loose')
    if (!box) return
    bindLinkRows(box)
    const go = async (btn, cid) => {
      if (btn.disabled) return
      let h = history.find(x => x.id === it.histId)
      if (!h || h.status !== 'saved') { await loadHistory(); h = history.find(x => x.id === it.histId) }
      if (!h) { showToast('⏳ กำลังเก็บเอกสาร ลองแตะอีกครั้ง', 'info'); return }
      await linkHistory(h, box.querySelector('[data-linkq]').value, btn, cid)
    }
    const b = box.querySelector('[data-loose]')
    b.addEventListener('click', () => go(b))
    box.querySelectorAll('[data-loosec]').forEach(x => x.addEventListener('click', () => go(x, x.dataset.loosec)))
    box.querySelector('[data-linkq]').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(b) } })
  }
  async function linkHistory(h, q, btn, cid = '') {
    const k = String(q).replace(/\s+/g, '').toLowerCase(), dg = k.replace(/\D/g, '')
    if (!h || (k.length < 2 && !cid)) { showToast('❗ พิมพ์ชื่อหรือเบอร์ลูกค้าก่อน', 'error'); return }
    const all = await loadCustomers(), flat = c => custLine(c).replace(/\s+/g, '').toLowerCase()
    const hit = all.filter(c => (cid ? c.id === cid : flat(c) === k)), some = hit.length ? hit : all.filter(c => (dg.length >= 6 ? String(c.phone || '').replace(/\D/g, '').includes(dg) : flat(c).includes(k)))
    // (v1.0.2980) เอกสารมีชื่อ แต่ยังไม่มีลูกค้าคนนี้ + พิมพ์เบอร์ใหม่ → เพิ่มลูกค้าแล้วลงข้อมูลให้ครบในครั้งเดียว
    if (!some.length && h.pending?.customer?.name && /^0?[689]\d{8}$/.test(dg)) {
      const phone = dg.length === 9 ? '0' + dg : dg, nc = docNewCustomer({ ...resultFromHistory(h), customer: { ...h.pending.customer, phone } }, null)
      if (nc) {
        if (!await confirmDialog({ title: '➕ เพิ่มลูกค้าใหม่', message: `ยังไม่มีเบอร์ ${esc(phone)} ในระบบ<br>เพิ่ม <b>${esc(nc.name)}</b> เป็นลูกค้าใหม่ แล้วใส่เอกสารนี้ในแฟ้มเลยไหม`, confirmText: '➕ เพิ่มและใส่แฟ้ม' })) return
        if (btn) btn.disabled = true
        items = items.filter(x => x.histId !== h.id)
        h.status = 'read'
        await reopenHistory(h)
        const it = items.find(x => x.histId === h.id)
        if (it) { it.res.customer.phone = phone; it.cust = { best: null, candidates: [], sure: false }; it.custId = ''; it.newCust = nc; it.plan.newCust = true; await saveItem(it); return }
        h.status = 'saved'; if (btn) btn.disabled = false
      }
    }
    if (some.length !== 1) { showToast(some.length ? `มี ${some.length} คนที่ตรง เลือกจากรายการหรือพิมพ์เบอร์` : '🔍 ไม่พบลูกค้าคนนี้', 'error'); return }
    const c = some[0], name = [c.firstName, c.lastName].filter(Boolean).join(' ')
    if (btn) btn.disabled = true
    if (h.pending) { // (v1.0.2919) ผลอ่านยังอยู่ → บันทึกเต็มเส้นทาง (ใบจอง การเงิน รถเทิร์น ไฟแนนซ์) ไม่ใช่แค่โน้ต
      items = items.filter(x => x.histId !== h.id)
      h.status = 'read'
      await reopenHistory(h)
      const it = items.find(x => x.histId === h.id)
      if (it) {
        it.cust = { best: c, candidates: [c], sure: true }; it.custId = c.id; it.plan.customer = true; it.newCust = null; it.plan.newCust = false
        if (!it.res.customer) it.res.customer = it.res.byPhone ? { ...it.res.byPhone, name } : { name, phone: '', docTypes: [DOC_CATEGORIES[h.category]?.label || 'เอกสาร'] }
        await refreshForCust(it)
        await saveItem(it)
        return
      }
      h.status = 'saved'
    }
    try {
      const noteId = await createDoc('customer_notes', { customerId: c.id, customer: name, type: 'internal', text: linkNoteText(h), staff: me || '', time: new Date().toISOString(), pinned: false, companyId: c.companyId || null })
      const savedTo = { ...(h.savedTo || {}), customerId: c.id, customerName: name, noteId }
      await updateDocData(COL, h.id, { savedTo, customerName: name })
      Object.assign(h, { savedTo, customerName: name })
      items.filter(x => x.histId === h.id && x.saved?.loose).forEach(x => { Object.assign(x.saved, { loose: false, customerId: c.id, customerName: name, noteId, lines: x.saved.lines.filter(l => !l.startsWith('👤 ยังไม่รู้')).concat(`🔗 ใส่แฟ้ม ${esc(name)} แล้ว`) }); renderItem(x) })
      renderHistory()
      showToast(`🔗 ใส่แฟ้ม ${name} แล้ว`, 'success')
    } catch { showToast('❗ บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); if (btn) btn.disabled = false }
  }

  // (v1.0.2703) 🗑 ลบเอกสารออกจากประวัติ (เช่น ลูกค้าขอให้ลบข้อมูล / อ่านผิดไฟล์) — ล้างสรุป ผลอ่านที่รอบันทึก และรหัสไฟล์ใน LINE
  // ที่บันทึกเข้าแฟ้ม/แคมเปญ/LAMI ไปแล้วยังอยู่ (กด ↩️ ยกเลิกการบันทึก ก่อน ถ้าจะเอาออกด้วย)
  async function deleteHistory(h) {
    if (!h) return
    const to = h.savedTo || {}
    const filed = h.status === 'saved' && (to.programIds?.length || to.kbId || to.noteId || to.leadIds?.length || to.logNotes?.length || to.logFus?.length)
    if (waiting(h)) { showToast('เอกสารนี้มีเรื่องรอผู้จัดการยืนยันอยู่ — กด ↩️ ยกเลิกการบันทึก ก่อนลบ', 'warning'); return }
    const ok = await confirmDialog({ title: '🗑 ลบออกจากประวัติ', message: `ลบ "${esc(h.title || h.fileName || 'เอกสาร')}" ออกจากประวัติ — สรุปและข้อมูลที่อ่านได้จะถูกล้างทิ้ง${filed ? '<br><br>⚠️ ที่บันทึกเข้าแฟ้มลูกค้า/แคมเปญ/LAMI ไปแล้วยังอยู่ — ถ้าจะเอาออกด้วย กด ↩️ ยกเลิกการบันทึก ก่อน' : ''}`, confirmText: '🗑 ลบ', danger: true })
    if (!ok) return
    try {
      await updateDocData(COL, h.id, { deleted: true, deletedBy: me || '', deletedAt: new Date().toISOString(), summary: '', keyPoints: [], memory: '', pending: null, lineMsgIds: null, customerName: '' })
      history = history.filter(x => x.id !== h.id)
      items.filter(x => x.histId === h.id).forEach(x => { x.histId = null })
      renderHistory()
      showToast('🗑 ลบออกจากประวัติแล้ว', 'success')
    } catch { showToast('❗ ลบไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
  }

  // (v1.0.2658) เอกสารที่อ่านแล้วยังไม่บันทึก (เว็บหรือ LINE) → เปิดกลับขึ้นมาบนหน้า ตรวจแล้วกด ✅ บันทึก
  async function reopenHistory(h, btn) {
    if (!h || !canReopenDoc(h)) return
    const open = items.find(x => x.histId === h.id)
    if (open) { $(`#dr-it-${open.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    if (btn) btn.disabled = true
    const it = { id: ++seq, name: h.fileName || h.title || 'เอกสาร', kind: h.kind || 'file', status: 'done', histId: h.id, hash: h.hash || '', reopened: true }
    it.res = resultFromHistory(h)
    it.res.programs = it.res.programs.map(normalizeProgram).filter(p => canSeeType(p.type, isManager))
    it.plan = defaultSavePlan(it.res)
    it.pick = new Set(it.res.programs.map((_, i) => i))
    try {
      await afterRead(it)
      const bound = h.pending?.boundId && !forcedCust ? (await loadCustomers()).find(c => c.id === h.pending.boundId) : null
      if (bound) { it.cust = { best: bound, candidates: [bound], sure: true }; it.custId = bound.id; it.plan.customer = true }
    } catch { /* ข้อมูลประกอบไม่ครบก็ยังบันทึกได้ */ }
    if (!alive()) return
    items.unshift(it)
    renderList()
    $(`#dr-it-${it.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (btn) btn.disabled = false
  }

  // (v1.0.2507) ยกเลิกการบันทึกจากประวัติ — ใช้กับเอกสารที่บันทึกทาง LINE หรือรอบก่อน (หลังปิดหน้าไปแล้ว)
  async function undoHistory(h) {
    const to = h?.savedTo
    if (!to) return
    const ok = await confirmDialog({ title: '↩️ ยกเลิกการบันทึก', message: `เอาแคมเปญ ความรู้ และบันทึกในแฟ้มลูกค้าที่บันทึกจาก "${h.title || h.fileName || 'เอกสารนี้'}" ออก?`, confirmText: 'ยกเลิกการบันทึก', danger: true })
    if (!ok) return
    for (const id of to.programIds || []) await softDelete('sales_programs', id).catch(() => {})
    const askKb = await undoKb(to.kbId, h.title || h.fileName)
    if (to.noteId) await softDelete('customer_notes', to.noteId).catch(() => {})
    const ask = await undoTradeIn(to.tradeInId, to.customerName, h.id, h.title || h.fileName)
    for (const id of to.leadIds || []) { await softDelete('customers', id).catch(() => {}); await dropLeadFollowups(id) }
    await undoFollowLog(to)
    for (const id of to.recvIds || []) await softDelete('vehicle_receiving', id).catch(() => {})
    if (to.chatFollowupId) await softDelete('followups', to.chatFollowupId).catch(() => {})
    if (to.csatId) await softDelete('csat', to.csatId).catch(() => {})
    if (to.complaintId) await softDelete('complaints', to.complaintId).catch(() => {})
    for (const id of to.taskIds || []) await softDelete('tasks', id).catch(() => {})
    const linkLeft = await undoLinks(to.links)
    await undoPlates(to.plates)
    await undoBookingFills(to.bkFills)
    await undoPlanDates(to.planDates)
    await undoFinList(to.finList)
    await undoFinPay(to.finPay)
    if (to.bankOk) await undoBankSlips(to.bankOk)
    if (to.tdNewId) await softDelete('test_drives', to.tdNewId).catch(() => {})
    if (to.quoteId) await softDelete('quotations', to.quoteId).catch(() => {})
    if (to.quoteAccept?.id) await updateDocData('quotations', to.quoteAccept.id, { status: to.quoteAccept.before, acceptedAt: null, acceptedVia: null }).catch(() => {})
    if (to.budget?.id && to.budget.before && isManager) await updateDocData('sales_budgets', to.budget.id, to.budget.before).catch(() => {})
    if (to.insId) await softDelete('insurance_renewals', to.insId).catch(() => {})
    if (to.insPatch?.id && to.insPatch.before) await updateDocData('insurance_renewals', to.insPatch.id, to.insPatch.before).catch(() => {})
    if (to.slip?.id && to.slip.before) await undoSlip(to.slip)
    if (to.finResult?.followupId) await softDelete('followups', to.finResult.followupId).catch(() => {})
    await undoFinBooking(to.finResult?.booking)
    if (to.finResult?.id && to.finResult.before) await updateDocData('finance_applications', to.finResult.id, to.finResult.before).catch(() => {})
    for (const x of h.closed || []) await updateDocData('sales_programs', x.id, { dateTo: x.oldTo || '' }).catch(() => {})
    if (h.priceUpdates?.length && isManager) await undoPrices(h.priceUpdates)
    if (h.accUpdates?.length && isManager) await undoAccs(h.accUpdates)
    await updateDocData(COL, h.id, { status: 'read', savedTo: {}, closed: [], priceUpdates: [], accUpdates: [] }).catch(() => {})
    items.forEach(it => { if (it.histId === h.id && it.saved) { it.saved = null; renderItem(it) } })
    showToast('↩️ ยกเลิกการบันทึกแล้ว' + askKb + ask + undoLinksText(linkLeft), 'info')
    loadHistory()
  }

  const forcedP = !(forcedId || forcedPhone.length === 9) ? Promise.resolve() : (() => {
    return loadCustomers().then(list => {
      const byPhone = forcedPhone.length === 9 ? list.filter(c => !c.deleted && String(c.phone || '').replace(/\D/g, '').slice(-9) === forcedPhone) : []
      forcedCust = (forcedId && list.find(c => c.id === forcedId)) || (byPhone.length === 1 ? byPhone[0] : null)
      const box = $('#dr-forced')
      if (!forcedCust || !box || !alive()) return
      box.hidden = false
      box.innerHTML = `<span>🪪 เอกสารของ <b>${esc(customerFullName(forcedCust))}</b> — ไฟล์ที่โยนตอนนี้จะบันทึกในแฟ้มคนนี้</span><span style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-secondary btn-sm" data-go="/crm/customers?id=${esc(forcedCust.id)}">เปิดแฟ้ม</button><button class="btn btn-ghost btn-sm" id="dr-unforce">✕ ไม่ผูก</button></span>`
      box.querySelector('[data-go]').addEventListener('click', e => navigate(e.currentTarget.dataset.go))
      box.querySelector('#dr-unforce').addEventListener('click', () => { forcedCust = null; box.hidden = true; try { window.history.replaceState(window.history.state, '', '/ai/doc-reader') } catch {} })
      // (v1.0.2539) เอกสารที่ลูกค้าคนนี้เคยส่งแล้ว — ไม่ต้องขอซ้ำ
      listLive(COL, [...companyScopeFilters(), ['savedTo.customerId', '==', forcedCust.id]], 'createdAt', 'desc', 50).catch(() => []).then(docs => {
        const had = customerDocsHad(docs, forcedCust?.id)
        if (!had.length || !alive() || box.hidden) return
        box.insertAdjacentHTML('beforeend', `<div class="dr-had">📂 เคยได้แล้ว: ${had.map(x => `${x.icon} ${esc(x.what)}${x.date ? ` <small>(${esc(x.date)})</small>` : ''}`).join(' · ')}</div>`)
      })
    })
  })().catch(() => {})
  // (v1.0.2712) ไฟล์ที่ลากมาวางจากหน้าอื่น / วางนอกกล่องในหน้านี้
  setDropTarget(files => { if (!alive()) { setDropTarget(null); return false } addFiles(files) })
  // ไฟล์ที่อ่านค้างจากรอบก่อน (คนเดิม ลูกค้าเดิมเท่านั้น)
  mine = { key: `${getState('user')?.uid || ''}|${location.search || ''}`, get: () => items }
  const rest = unfinished?.key === mine.key ? unfinished.get().filter(leftOver) : []
  unfinished = mine
  if (rest.length) {
    items.unshift(...rest.map(x => ({ id: ++seq, name: x.name, kind: x.kind, file: x.file, files: x.files, status: 'wait' })))
    showToast(`▶️ อ่านต่อจากเมื่อกี้อีก ${rest.length} ไฟล์`, 'info')
    renderList(); pump()
  }
  const dropped = takeDropped()
  if (dropped.length) forcedP.finally(() => { if (alive()) { showToast(`📥 รับไฟล์ที่ลากมาวาง ${dropped.length} ไฟล์ — AI กำลังอ่าน`, 'success'); addFiles(dropped) } })
  loadHistory()
  loadRivalSummary()
}
