/**
 * LAMOM ONE — Daily Report Worker (Telegram + LINE)
 * Deploy: wrangler deploy --config wrangler-daily-report.toml
 *
 * ทำไมต้องเป็น Worker แยกจาก comms-send.js: รายงานนี้ต้องทำงาน "เอง" ทุกวันตาม Cron Trigger โดยไม่มีใคร
 * ล็อกอินอยู่เลย — ต่างจาก comms-send.js ที่ทุก request ต้องมี Firebase ID token ของพนักงานที่ล็อกอินอยู่
 * ยืนยันตัวตนก่อนเสมอ Worker นี้จึงต้องอ่าน Firestore เองด้วย Firebase Service Account (เซ็น JWT ขอ access
 * token เอง) แทนที่จะพึ่ง token ของใคร — ใช้ pattern เดียวกับ getFcmAccessToken() ใน comms-send.js เป๊ะๆ
 * (เปลี่ยนแค่ scope จาก firebase.messaging เป็น datastore) แต่ละไฟล์ worker ในโปรเจกต์นี้ตั้งใจให้ยืนอ่าน
 * เข้าใจได้ครบในตัวเอง (ไม่แชร์โมดูลข้ามไฟล์) จึงคัดลอก helper พวกนี้มาแทนที่จะ import { handleFormView, handleFormReply } from './publicForm.js'
import จาก comms-send.js
 *
 * Binding/vars ที่ต้องตั้งใน Cloudflare Dashboard หรือ wrangler-daily-report.toml:
 *   Var:    FIREBASE_PROJECT_ID            (เช่น "lamom-one-v1")
 *   Var:    FIREBASE_API_KEY               (Firebase Web API key — public, ใช้ verify ID token เท่านั้น)
 *   Var:    ALLOWED_ORIGIN                 (origin ของแอปจริง เช่น https://lamom-one.pages.dev)
 *   Secret: FIRESTORE_SERVICE_ACCOUNT_JSON (JSON key ทั้งไฟล์ของ Firebase service account แบบ string เดียว —
 *                                            Firebase Console > Project Settings > Service Accounts >
 *                                            Generate new private key)
 *   Secret: TELEGRAM_BOT_TOKEN             (จาก @BotFather ใน Telegram)
 *   Secret: TELEGRAM_CHAT_ID               (chat id ปลายทาง — เปิด https://api.telegram.org/bot<TOKEN>/getUpdates
 *                                            หลังทักบอทไปสักข้อความ จะเห็น "chat":{"id":...})
 *   Secret: LINE_CHANNEL_ACCESS_TOKEN      (LINE Developers Console > Messaging API — ใช้ตัวเดียวกับ
 *                                            comms-send.js ได้ถ้าเป็น LINE OA เดียวกัน)
 *   Secret: LINE_CHANNEL_SECRET            (ใช้ตรวจลายเซ็น webhook เท่านั้น — คนละค่ากับ Channel Access Token)
 *   Secret: LINE_TARGET_ID (ไม่บังคับ)      (LINE userId ปลายทาง — ถ้าไม่ตั้งเอง worker จะจับให้อัตโนมัติจาก
 *                                            webhook ครั้งแรกที่มีคนทัก LINE OA แล้วเก็บไว้ใน Firestore
 *                                            doc system_integrations/line_daily_report แทน — ต้องตั้ง webhook
 *                                            URL ของ worker นี้ (…/line/webhook) ไว้ใน LINE Console ก่อน)
 *
 * แต่ละช่องทาง (Telegram/LINE) เปิดใช้งานอิสระต่อกัน — ถ้ายังไม่ตั้ง secret ของช่องทางไหนจะข้ามช่องทางนั้น
 * ไปแบบรายงานสถานะ configured:false ตรงๆ (ไม่ throw จนพังทั้งงาน) ตาม pattern เดียวกับ comms-send.js
 */

import { unifyInsurance, INS_COLS } from '../src/utils/insuranceAll.js'
import { dutyAsk, withPii } from '../src/utils/dutyAsk.js'
import { programRates, bestProgramRate } from '../src/utils/liveRates.js'
import { festivalAsk } from '../src/utils/festivalTemplates.js'
import { waitSlipLine } from '../src/utils/docWait.js'
import { docWorkRows } from '../src/utils/docWork.js'
import { looksFollowUp, resolveFollowUp, readLastAsk, saveLastAsk } from './lineFollowMem.js'
import { signDayAsk } from '../src/utils/signDay.js'
import { finDayAsk } from '../src/utils/finDay.js'
import { insOfferAsk } from '../src/utils/insOffer.js'
import { carQueueAsk } from '../src/utils/carQueue.js'
import { oldCarAsk } from '../src/utils/oldCarAsk.js'
import { otherCar, bookingLinkTail } from '../src/utils/quickBooking.js'
import { finPlanFromBooking, finResultPlan, finResultDone, canLinkDoc, lateDocMatches } from '../src/utils/docReader.js'
import { FIN_BOOKING_FIELDS } from '../src/utils/finBooking.js'
import { healStage } from '../src/utils/customerStage.js'
import { officeAsk, officeAnswer, officeDeny, OFFICE_TOPICS } from '../src/utils/officeAsk.js'
import { holidayHeadsUp, isHolidayQuestion, holidayListText, holidayNoteFor, holidayYearOf, holidayYearText, holidayDateAsk, holidayDateText } from './holidayHeadsUp.js'
import { otWeekHours, otWeekWarn } from '../src/utils/otWeek.js'
import { leaveOverlap, overlapText } from '../src/utils/leaveOverlap.js'
import { countLeaveDays, leaveTotals, weeklyOffOf, HALF_LABEL, leaveBalance, afterRequestLine } from '../src/utils/leavePolicy.js'
import { yearReviewText, yearEndPushLine, sellerYearLine, stockCountLine, oldYearStockLine } from './yearReview.js'
import { BACKUP_CRON, runNightlyBackup, handleLatestBackup, isProgramOwnerUser, backupDecodeValue } from './nightly-backup.js'
import { DRIVE_SCOPE, handleSheetPull } from './sheet-pull.js'
import { metaAds, handleSocial, recordLineInbound, handleExtraLineWebhook, lineThreadId } from './social.js'
import { fetchLineQuota, lineQuotaLine, quotaReserved } from './lineQuota.js'
import { bookingDataIssues } from '../src/utils/bookingDataCheck.js'
import { isDelivered, isCancelled } from '../src/utils/bookingStatus.js'
import { handleAgentView } from './agentPortal.js'
import { handleAgentJoin } from './agentJoin.js'
import { withBookings } from '../src/utils/freelance.js'
import { pickOnlineSeller } from './onlineAssign.js'
import { onlineDayLines } from '../src/utils/onlineTeam.js'
import { referralOwed, referralUrl, newReferralCode } from '../src/utils/publicLinks.js'
import { insMorningLine } from '../src/utils/insuranceRenewal.js'
import { taxDueLine } from '../src/utils/taxDeadlines.js'
import { chequeMorningLine } from '../src/utils/chequeIn.js'
import { claimMorningLine } from '../src/utils/claimBook.js'
import { ssoRegList, ssoDueLine } from '../src/utils/ssoReg.js'
import { probationList, probationLine } from '../src/utils/probation.js'
import { contractsDue, contractDueText } from '../src/utils/contractDue.js'
import { isFormerSeller } from '../src/utils/formerStaff.js'
import { payrollDue, payDueText } from '../src/utils/payDue.js'
import { floorMorningLine } from '../src/utils/floorPlan.js'
import { debtMorningLine } from '../src/utils/debtRows.js'
import { staffDocsLine } from '../src/utils/staffDocsDue.js'
import { isTaxDueAsk, taxDueText, isAnnualLeftAsk, annualLeftText, isHrDueAsk, hrDueText } from '../src/utils/hrAsk.js'
import { entryPointLine } from '../src/utils/entryPoints.js'
import { saveReportStatus } from './reportStatus.js'
import { lineUnknownReply } from './lineSuggest.js'
import { clashWho } from '../src/utils/tradeInOwner.js'
import { LINE_OPS, lineOpsAnswer } from './lineOps.js'
import { planAsk } from '../src/utils/planAsk.js'
import { promoRisk, promoRiskWhy } from '../src/utils/promoRisk.js'
import { overrideMap } from '../src/utils/vehicleOverrides.js'
import { priceToday, quoteUntil } from '../src/utils/priceNext.js'
import { serviceVisitsForSales, serviceVisitLine, serviceVisitTip } from '../src/utils/serviceVisitSales.js'
import { houseLine, HOUSE_FIRST } from './houseLine.js'
import { leaveNotice, leaveCode, pendingLeaveText, parseLeaveRequest, isMyLeaveQuestion, myLeaveText, parseOtRequest, requestNotice, parseClaimRequest, CLAIM_LABEL } from '../src/utils/leaveNotice.js'
import { pendingDiscountText, myDiscountText, parseDiscDecision, findByDiscCode, discountNotice, parseDiscRequest, discRequestRecord, discCode } from '../src/utils/discountApproval.js'
import { unlostPatch, REVIVED_LINE } from '../src/utils/reviveCustomer.js'
import { CONTACT_COLS, contactDocPatch, contactNote } from '../src/utils/contactSync.js'
import { performHandoff } from '../src/utils/docHandoff.js'
import { pendingDoubles } from '../src/utils/moneyReview.js'
import { APPROVAL_SOURCES, approvalCounts, approvalsText, approvalLineForRole, APPROVAL_DETAIL, pendingItemsText, findApprovalByCode, approvalResultNotice, isMyRequestsQuestion, myRequestsText, parseReqCancel, findMyPendingByCode, myRequestLabel, otSummarySpec, otSummaryText } from '../src/utils/approvals.js'
import { isAgedStockQuestion, isOldYearStockQuestion, stockAnswer as stockQAnswer } from '../src/utils/stockQuestions.js'
import { sellerDeliveriesText, sellerDlvSpec, dlvMonthSpec, dlvMonthText, monthMention } from '../src/utils/sellerDeliveries.js'
import { isIncomeQuestion, incomeStats, incomeBriefText, wantsPrevMonth, yearIncomeAsk, yearIncomeText, nextIncomeAsk, nextIncomeText } from '../src/utils/incomeBrief.js'
import { readInboxAuto, aiAutoReply, lineReplySender, recordBotReply } from './inboxAuto.js'
import { handleStatusAsk } from './statusAsk.js'
import { handleLeadWebhook, handleMetaWebhook, metaVerifyChallenge, fillPhoneFromChat, handleLeadForm, handleLeadInfo, buildLeadFields, shopInfo, closedDays, lineBasicId } from './leadIntake.js'
import { handleEstView, handleEstReply } from './estimateShare.js'
import { handleQuoteView, handleQuoteReply, handleTrackView, handleTrackReply, handleTdView, handleTdReply, mapLink } from './quoteShare.js'
import { parseTdLinkCmd, pickTdForLink, tdShareUrl, tdLinkLine, apptAsTd, pendingWish, tdReplyBadge, quoteAskNeed } from '../src/utils/tdShare.js'
import { runRateAsk, RATE_ASK_HOUR } from './rateAsk.js'
import { shopRating, csatBySeller } from '../src/utils/csatStats.js'
import { parseTrackLinkCmd, pickBookingsForTrack, bookingsViaCustomer, bookingTrackUrl, bookingShareMessage, canPickDelivery, parseWishOkCmd, parseDeliveryMsgCmd, parseCarHereCmd, carHereText, deliveryConfirmText } from '../src/utils/bookingShare.js'
import { carOf } from '../src/utils/carLabel.js'
import { parseRenameCmd, RENAME_SHEET_NOTE } from '../src/utils/renameCmd.js'
import { callbackDay, afterNewYear, spanToDays } from '../src/utils/nextFollowup.js'
import { newShareToken, validShareToken, quoteShareUrl, viewedQuotesToChase, viewedQuoteLine, SHARE_REPLIES, parseQuoteLinkCmd, isQuoteViewsQuestion, isQuoteUnseenQuestion, unseenQuotesText, quoteShareMessage, quoteViewBadge, quoteLinkWeekLine, quoteLinkLift, quoteLinkBySeller } from '../src/utils/quoteShare.js'
import { parseLineLead } from '../src/utils/leadText.js'
import { buildLeadFollowups } from '../src/utils/leadFollowupPlan.js'
import { buildTestDriveFollowup } from '../src/utils/testDriveFollowupPlan.js'
import { parseTdResult, pickTdForResult, TD_RESULT_LABEL, TD_RESULT_HELP } from '../src/utils/tdResultCmd.js'
import { parseQuoteResult, parseQuoteNameOnly, pickQuoteForResult, rejectNextStep, guessLostReason } from '../src/utils/quoteResultCmd.js'
import { buildQuoteFollowup, buildRejectRecall } from '../src/utils/quoteFollowupPlan.js'
import { typedLoanPatch, finAmountFromText, shortLoanLine } from '../src/utils/shortLoan.js'
import { earlierQuote, inheritQuote } from '../src/utils/quoteCopy.js'
import { splitInterest, carWanted, wantedPrice, variantChange } from '../src/utils/carWanted.js'
import { variantIn, thaiCarWords, storeModel } from '../src/utils/variantPick.js'
import { regFeeOf } from '../src/utils/regFee.js'
import { parseQuoteCreate, splitNameModel, pickVariant, quoteRecordFromLine, approvedDiscountFor, approvedNoQuote, QUOTE_CREATE_HELP } from '../src/utils/quoteLineCmd.js'
import { quoteText } from '../src/utils/quoteText.js'
import { latestNegFor, negLine, negQuoteTip, quoteStatusLine, quotesByCustomer } from '../src/utils/customerSalesLines.js'
import { quoteRejectPatch, quotesReplacedBy } from '../src/utils/quoteQuestions.js'
export { parseTdResult, pickTdForResult, TD_RESULT_LABEL } from '../src/utils/tdResultCmd.js'
import { buildNoShowFollowup } from '../src/utils/showroomFollowupPlan.js'
import { testDriveThanks, firstReplyMessage } from '../src/utils/bookingNotify.js'
import { testDriveApptText, showroomApptText } from '../src/utils/apptConfirmText.js'
import { handleNotify, userNames, normName as notifyNorm, notificationWrites, notifyTargets, handoffLineTargets } from './notify.js'
import { parseAckCommand, parseUrgentCommand, parsePlainHandoffCommand, parseNameHandoff, bookingsByName, parseBookingMsgCommand, sameBookingNo, toFsValue, ackPlan } from './handoffAck.js'
import { withStoredSecrets, handleSecrets } from './secretStore.js'
import { alertNewLead, salesLineId } from './leadAlert.js'
import { runLeadNudge, newLeadsAnswer } from './leadNudge.js'
import { SEND_CRON, runScheduledSends, scheduleSend, unscheduleSend } from './scheduledSend.js'
import { runChatNudge } from './chatNudge.js'
import { extractThaiTime, thaiMonthDates } from './thaiClock.js'
import { parseNoAnswer } from './noAnswerCmd.js'
import { reminderToPlan } from '../src/utils/planPhrase.js'
import { custPrefLine, modelsInBudget } from '../src/utils/custPref.js'
import { tradeInForCustomer, tradeInLine, tradeInMorningLines, tradeInTip, tradeInsWaiting, payoffExpiring, payoffLeftText } from '../src/utils/tradeInQuote.js'
import { flatMonthly } from '../src/utils/installment.js'
import { splitNameFirst, namePhraseRewrite, parseTradeInCmd, parseTradeInPrice, parseTradeInResult, nameFirstVisitNoDay, parsePromoForCust, nameFirstDeliveryStory } from '../src/utils/namePhrase.js'
import { englishShorthand } from '../src/utils/englishShorthand.js'
import { parseReassign, pickSeller } from './reassignCmd.js'
import { parseInterest, parsePrefCmd } from './interestCmd.js'
import { parseCustFacts, factsIn, factsLabel, PROFILE } from '../src/utils/custFacts.js'
import { isTeamQuestion, teamStats, teamBriefText } from '../src/utils/teamBrief.js'
import { pickWakeLeads } from '../src/utils/wakeLeads.js'
import { orderForecast, forecastOrderMessage } from '../src/utils/orderForecast.js'
import { runApptRemind } from './apptRemind.js'
import { runServiceDue, dueListAnswer, serviceDueMorningLine } from './serviceDueRemind.js'
import { runJobReady } from './jobReadyLine.js'
import { matchReadyCars, etaForBookings, needsBooking, ORDER_LIVE, orderNeeds as orderNeedsRows } from '../src/utils/orderNeeds.js'
import { waitEtaAnswer, forecastAnswer, refundAnswer, testDriveAnswer, serviceAnswer, leaveAnswer, lateAnswer, lateMonthAnswer, noBookSellerAnswer, boothShiftAnswer, plateAnswer, plateNotifyAnswer, accAnswer, parseOpsSpec, silentSpec, isTopModelQuestion, isTopColorQuestion, isMyLinkQuestion, myLinkAnswer } from '../src/utils/opsQuestions.js'
import { sellerCardUrl } from '../src/utils/publicLinks.js'
import { parseQuoteSpec, quoteStats, quoteBriefText, oldPriceText, quoteFollowItems, tdNeedQuote, hotNeedQuote, hasRecentQuote, rivalNeedQuote, markBooked, quoteShortAsk, quotePromoLeft } from '../src/utils/quoteQuestions.js'
import { greetFirst } from './greetName.js'
import { parseCallDone } from './callDoneCmd.js'
import { isMyDayDoneQuestion, myDayDoneText } from '../src/utils/myDayDone.js'
import { parseAheadSpec, spanRange } from '../src/utils/aheadBrief.js'
import { afterCallMessage } from '../src/utils/afterCallMsg.js'
import { OCC_DOCS, parseFinDocsQuestion, finDocsStaffText, finDocsCustomerText, parseOccupationCmd, parseFinDocsGot, matchDocNames, pickFinApp, docsFor, docsProgress, finDocsMissingText, finDocsPending, finDocsReady, finResultFromText, finConditional, bankNamed, bankResults, appsOfBank, finStageFromText, parseFinApplyCmd, finAppLine, finSubmitFromText, quoteFinHint, finApprovedText, finRejectedText, finAppsSummaryLines, finApprovedNoBooking, finApprovedNoBookingLines, isFinOkQuestion, finRetryHint, finDayLine, finWeekLines, quoteNeedsFinApp, finNextTip, finAppPrefillFromDoc, aiDocsHaveLines, aiDocsReadyNoApp } from '../src/utils/finDocList.js'
import { journeyText } from '../src/utils/salesBoost.js'
import { isRateQuestion, ratesAnswer, maybePayQuestion, parsePaySpec, isGenericPayAsk, payOverview, parsePayCustomer, withRealRates, payAnswer, payCustomerText, realRates, affordLine, realSpecRate } from '../src/utils/payQuestions.js'
import { VEHICLES as CATALOG, DEALER_BRANDS } from '../src/data/vehicleList.js'
import { maybeModelQuestion, parseModelSpec, modelAnswer, findModels, worryLines } from '../src/utils/modelQuestions.js'
import { isCallListQuestion, callList } from '../src/utils/callList.js'
import { modelKey } from '../src/utils/orderNeeds.js'
import { parseLinkCode, parseOptCommand, linkByCode, setOptOut, markFollow, runStatusLine, STATUS_BOOKING_FIELDS, STATUS_CUSTOMER_FIELDS, codeFresh } from './lineLink.js'
import { makeLinkCode, lineLinkUrl } from '../src/utils/lineLinkCode.js'
import { runScheduledPosts, schedulePost, unschedulePost, listScheduledPosts } from './scheduledPost.js'
// (v1.0.982) ใช้ตรรกะเดียวกับหน้า "งานของฉันวันนี้" หา Lead ที่ควรบอกโปร (ไฟล์ล้วน ไม่แตะ DOM/Firebase SDK)
import { normalizeProgram, programEarnings, myBonusProgress, programsForCar, carSummary, bestRates, CUSTOMER_TYPES } from '../src/utils/salesPrograms.js'
import { campaignLeads } from '../src/utils/campaignLeads.js'
import { thaiMoney } from '../src/utils/thaiNumerals.js'
import { billsMorningLine, partsBills } from '../src/utils/payables.js'
import { FIN_PAY_FIELDS, isFinPayQuestion, finPayAnswer, finPayMorningLine } from '../src/utils/finPayDoc.js'
import { financeQueue, financeWaitAnswer, financeFailAnswer, failedAppsLines, bookingFinanceLine } from '../src/utils/financeQueue.js'
import { finApproveDays, finSlowNote } from '../src/utils/finSpeed.js'
import { normalizeQuery, quickTypos } from '../src/utils/queryNormalize.js'
import { yearTargetProgress } from '../src/utils/yearSummary.js'
import { monthStats, monthBriefText, findSeller, periodSpec, periodStats, periodBriefText, isWhoTop, isMonthQuestion, namedMonthEnd, currentMonthAsk, isYoyMonthQuestion, yoyMonthText, isPrevMonthQuestion, prevMonthEnd } from '../src/utils/monthBrief.js'
import { salesBoard } from '../src/utils/dashStats.js'
import { bookingJourneyLine, JOURNEY_STEPS, journeyStuck, journeyStuckText } from '../src/utils/bookingJourney.js'
import { DEPTS as CC_DEPTS, parseAnnounceCommand, announceMessage, ccDayText, ccUrgentText, mySentText, ccGuideText, agendaText, todayAgenda, mySentPendingLine, handoffMessage, bookingMessage, morningHuddleText, deliveryRisks, deliveryRiskText, ackSpeedText, stageDurationText, commandRows, commandMorningLine, deptBriefText, deptFromText, sellerWaitingLines, pendingHandoffLine, deptMorningLines, commandSnapshot, applyCommandSla, ackRemindHours, ackReminderRows, ackReminderMessages, stageTransitions, autoHandoffMessages, sellerProgressMessages, autoHandoffHour, handoffTarget } from '../src/utils/commandCenter.js'
import { collectText } from '../src/utils/saleDoc.js'
import { payAskName } from '../src/utils/payAsk.js'
import { ourBrandsFrom, customerPromoText } from '../src/utils/docReader.js'
import { lineKbAnswer, isKbQuestion } from './lineKb.js'
import { lineFaq, faqKind, faqHint, faqForDraft } from './lineFaq.js'
import { custWant, maybeCarPick, parseCarPick, carPick, parseRankPick, rankPick } from '../src/utils/carPick.js'
import { dueTasksText, morningTasks } from '../src/utils/docDates.js'
import { parseDeliverySet } from '../src/utils/deliverySet.js'
import { parseCarChange, carChangeText } from '../src/utils/carChange.js'
import { parseGiftCmd, giftText } from '../src/utils/giftForm.js'
import { parseServiceSet, serviceSetPlan, serviceSetText } from '../src/utils/serviceSet.js'
import { parseSelfRemind, remindTask, remindWhen, parseTaskDone, openTasksLike } from '../src/utils/selfRemind.js'
import { howtoAsk, howtoText } from '../src/utils/saleHowto.js'
import { appHowto } from '../src/utils/appHowto.js'
import { postCheckAsk, checkPost, postCheckReply } from '../src/utils/postCheck.js'
import { docHelpText } from '../src/utils/docHelp.js'
import { askedBy, askedQuestion, offerQuestion, offerMissing } from '../src/utils/askedBy.js'
import { parseBudgetAsk, budgetText } from '../src/utils/budgetPick.js'
import { parseDraftAsk, draftFacts, lineDraft } from './lineDraft.js'
import { mentionedCustomers } from '../src/utils/aiActions.js'
import { complaintFromStory, complaintRecord, openComplaintLine } from '../src/utils/docComplaint.js'
import { storyTip, bargainOff } from '../src/utils/storyTips.js'
import { nameJoinFix, salesPhraseRewrite, isAskingAbout, newCustToday, newCustText, isBankAccountAsk, bankAccountText, isShopLocationAsk, shopLocationText, leadTimeAsk, leadTimeText, withdrawAsk, bookingOpenAsk, isUnhappyStory } from '../src/utils/salesPhrase.js'
import { parseBookingListSpec } from '../src/utils/bookingQuestions.js'
import { docAskSpec } from '../src/utils/docAsk.js'
import { closedDayAsk, closedDays as shutDaysOf, closedClash, clashLine } from '../src/utils/closedDay.js'
import { templateDraft } from '../src/utils/draftTemplates.js'
import { carMatchLine } from '../src/utils/carMatch.js'
import { parsePayChange, payChangeAnswer } from '../src/utils/payChange.js'
import { custAsk, custAskLine, CUST_ASK_FIELDS, actualPayLine, drivesOf, visitsOf } from '../src/utils/custAsk.js'
import { prepForQuestion, prepNamedMiss, deliveryPrepMorningLines, deliveryPrepWeekLine, sellerPrepLines, prepBriefLine, prepProgressLine, deliveryPrepText, prepMissingFor, allocatedAgingText, deliveryPrepBySellerText, afterDeliveryText, PREP_STEPS, AFTER_STEPS } from '../src/utils/deliveryPrep.js'
// (v1.0.1557) ช่องขั้นเตรียมส่งมอบ/หลังส่งมอบ (Allocate, แจ้งประกัน, เลขรับแจ้ง …)
export const PREP_FIELDS = [...PREP_STEPS, ...AFTER_STEPS].map(s => s.f).filter(f => f !== 'vin')
import { incomeForecast, incomeForecastLine } from '../src/utils/incomeForecast.js'
import { leadCountByModel, newArrivalLeadLine } from '../src/utils/stockLeads.js'
import { testDriveConversion } from '../src/utils/testDriveConversion.js'
import { discountWatch } from '../src/utils/discountWatch.js'
import { speedImpact } from '../src/utils/speedImpact.js'
import { modelFunnel } from '../src/utils/modelFunnel.js'
import { cancelRisk, cancelRiskText } from '../src/utils/cancelRisk.js'
import { forecastOverview } from '../src/utils/forecastOverview.js'
import { deliveryWeekAnswer, deliveryWeekList } from '../src/utils/deliveryWeek.js'
import { stockLineAnswer } from '../src/utils/stockList.js'
import { promoLineAnswer, promoAnswer, promoLineSpec, carPromo } from '../src/utils/promoQuestions.js'
import { serviceTodayLines, showroomVisitLine, jobsAwaitingPickupLines, serviceJobsAnswer, serviceEveningLines, serviceWeekLines } from '../src/utils/apptFacts.js'
import { officeDigestLines } from '../src/utils/aiAgents.js'
import { deliveryForecast, nextMonthOutlook, nextMonthOutlookText } from '../src/utils/deliveryForecast.js'
import { statusCounts, statusBoard, pickPrevCounts } from '../src/utils/statusBoard.js'
import { bookingPace } from '../src/utils/bookingPace.js'
import { monthRecap, monthRecapLines } from '../src/utils/monthRecap.js'
import { modelMatches } from '../src/utils/salesAi.js'
import { csatOfCustomer, csatCustomerLine } from '../src/utils/csatStats.js'
import { dmy, ymdBangkok } from '../src/utils/format.js'
import { nextTask } from '../src/utils/repeatTask.js'
import { rivalForCustomer, rivalLine, rivalGapText, rivalSummary, unsavedLineDocs, depositLine, customerDocsHad, isRivalPromoQuestion, rivalPromoBrand, rivalPromoNewLine } from '../src/utils/docReader.js'
import { parseLastDocCmd, lineLastDoc, lineDocInfo, parseDocCmd, lineDocIncoming, lineDocCommand, parseBindCmd, lineDocBind, parsePasteDoc, lineDocPaste, isRecentDocsQuestion, lineRecentDocs, isRivalListQuestion, lineRivalList, parseDocAsk, lineDocAsk, lineRivalPromos, fsCreate, fsPatch, indexKb, lineFinBooking } from './lineDoc.js'

const FIRESTORE_SCOPE = 'https://www.googleapis.com/auth/datastore'
const DELIVERED_STATUSES = ['ส่งมอบแล้ว', 'ตัดตัวเลขรอส่งมอบ']
const PENDING_STATUSES = ['จัดไฟแนนซ์ก่อนจอง', 'ผ่านไฟแนนซ์รอจอง', 'รอผลไฟแนนซ์', 'ยอดจองคงค้าง', 'ผ่านไฟแนนซ์รอเบิก', 'ซื้อสดรอเบิกรถ', 'รอรถ', 'ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ']
const PENDING_ALWAYS_SHOWN = ['รอผลไฟแนนซ์', 'ยอดจองคงค้าง', 'รอรถ', 'รอส่งมอบ']
const CANCELLED_STATUSES = ['ถอนจอง', 'ยกเลิก']
// รอรถ/รอส่งมอบ/ตัดตัวเลข/ส่งมอบแล้ว = ไฟแนนซ์ผ่านแล้วเสมอ (เจ้าของกำหนด) — ตรงกับ src/utils/finance.js
const FIN_PASSED_STATUSES = ['ผ่านไฟแนนซ์รอจอง', 'ผ่านไฟแนนซ์รอเบิก', 'รอรถ', 'ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ', 'ส่งมอบแล้ว']
const STAFF_ROLES = ['owner', 'admin', 'manager', 'sales', 'service', 'finance', 'hr', 'staff']
// 02:00 UTC = 09:00 เวลาไทย — ต้องตรงกับบรรทัดใน [triggers] crons ของ wrangler-daily-report.toml
const MORNING_CRON = '0 2 * * *'
// 11:00 UTC = 18:00 เวลาไทย — รายงานประจำวัน
const EVENING_CRON = '0 11 * * *'
// ป้ายช่องทางที่มาของลูกค้า — key เดียวกับหน้าลูกค้า (Customers.js SOURCE)
const SOURCE_LABELS = { facebook: 'Facebook', line: 'LINE', tiktok: 'TikTok', instagram: 'Instagram', 'walk-in': 'Walk-in', referral: 'แนะนำ', event: 'บูธ/อีเวนต์', email: 'อีเมล', google: 'Google', website: 'เว็บไซต์', phone: 'โทรเข้า', other: 'อื่นๆ' }
const STALE_LEAD_DAYS = 3
const STUCK_BOOKING_DAYS = 14

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const origin = env.ALLOWED_ORIGIN || '*'
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    }
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors })

    // (v1.0.1141) กุญแจที่เจ้าของใส่จากในแอป (เข้ารหัสใน Firestore) ทับค่าใน Cloudflare — ดู workers/secretStore.js
    const baseEnv = env
    try { env = await withStoredSecrets(baseEnv, () => getFirestoreAccessToken(baseEnv)) } catch { env = baseEnv }

    try {
      if (request.method === 'POST' && url.pathname === '/social/secrets') {
        const authHeader = request.headers.get('Authorization') || ''
        const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
        const verified = idToken ? await withProgramOwnerFlag(await verifyFirebaseToken(idToken, baseEnv.FIREBASE_API_KEY), idToken, baseEnv) : null
        if (!verified) return json({ error: 'Unauthorized' }, 401, cors)
        if (!isProgramOwnerUser(verified)) return json({ error: 'เฉพาะเจ้าของโปรแกรมเท่านั้นที่ตั้งค่ากุญแจได้' }, 403, cors)
        let body
        try { body = await request.json() } catch { body = {} }
        try { return json(await handleSecrets(baseEnv, body || {}, { getToken: () => getFirestoreAccessToken(baseEnv), by: verified.email || verified.localId }), 200, cors) }
        catch (e) { return json({ error: e.message || 'secrets error' }, e.status || 400, cors) }
      }
      if (request.method === 'POST' && url.pathname === '/line/webhook') return await handleLineWebhook(request, env, cors)
      // (v1.0.1129) ช่องรับลีดกลาง (TikTok/เว็บ/ฟอร์ม/อีเมลผ่าน Zapier) + Facebook/IG webhook — ดู workers/leadIntake.js
      if (request.method === 'POST' && url.pathname === '/lead/webhook') { const r = await handleLeadWebhook(request, env, () => getFirestoreAccessToken(env), leadDeps(env)); return json(r.body, r.status, cors) }
      if (request.method === 'GET' && url.pathname === '/lead/info') { const r = await handleLeadInfo(env, () => getFirestoreAccessToken(env), leadDeps(env)); return json(r.body, r.status, cors) }
      // (v1.0.2544) ลิงก์ใบเสนอราคาออนไลน์ (public/quote.html) — ดู workers/quoteShare.js
      if (request.method === 'GET' && url.pathname === '/quote/view') { const r = await handleQuoteView(url, quoteShareDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      // (v1.0.2551) ลิงก์ติดตามรถของลูกค้า (public/track.html)
      // (v1.0.3409) หน้าดูผลงานของฟรีแลนซ์ (public/agent.html)
      if (request.method === 'POST' && url.pathname === '/agent/join') { const r = await handleAgentJoin(request, agentJoinDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      if (request.method === 'GET' && url.pathname === '/agent/view') { const r = await handleAgentView(url, agentDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      if (request.method === 'GET' && url.pathname === '/track/view') { const r = await handleTrackView(url, quoteShareDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      if (request.method === 'POST' && url.pathname === '/track/reply') { const r = await handleTrackReply(request, quoteShareDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      // (v1.0.2616) ลิงก์ยืนยันนัดทดลองขับ (public/td.html)
      if (request.method === 'GET' && url.pathname === '/td/view') { const r = await handleTdView(url, quoteShareDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      if (request.method === 'POST' && url.pathname === '/td/reply') { const r = await handleTdReply(request, quoteShareDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      // (v1.0.3332) ลิงก์ใบประเมินราคาซ่อม (public/estimate.html)
      if (request.method === 'GET' && url.pathname === '/est/view') { const r = await handleEstView(url, quoteShareDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      if (request.method === 'POST' && url.pathname === '/est/reply') { const r = await handleEstReply(request, quoteShareDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      if (request.method === 'POST' && url.pathname === '/quote/reply') { const r = await handleQuoteReply(request, quoteShareDeps(env), request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      if (request.method === 'POST' && url.pathname === '/lead/form') { const r = await handleLeadForm(request, env, () => getFirestoreAccessToken(env), leadDeps(env)); return json(r.body, r.status, cors) }
      // (v1.0.3310) ฟอร์มที่ร้านสร้างเอง (public/form.html)
      if (request.method === 'GET' && url.pathname === '/form/view') { const r = await handleFormView(url, () => getFirestoreAccessToken(env), env, {}, request.headers.get('CF-Connecting-IP') || ''); return json(r.body, r.status, cors) }
      if (request.method === 'POST' && url.pathname === '/form/reply') { const r = await handleFormReply(request, () => getFirestoreAccessToken(env), env, leadDeps(env)); return json(r.body, r.status, cors) }
      if (url.pathname === '/meta/webhook') {
        if (request.method === 'GET') { const c = metaVerifyChallenge(url, env); return c === null ? new Response('Forbidden', { status: 403 }) : new Response(c, { status: 200, headers: { 'Content-Type': 'text/plain' } }) }
        if (request.method === 'POST') { const r = await handleMetaWebhook(request, env, () => getFirestoreAccessToken(env), leadDeps(env)); return json(r.body, r.status, cors) }
      }
      // (v1.0.977) LINE OA เพิ่มเติม (ทีม/โชว์รูม/เซลส์) — เก็บแชตลูกค้าเข้ากล่องรวม
      if (request.method === 'POST' && url.pathname.startsWith('/line/webhook/')) {
        const r = await handleExtraLineWebhook(env, url.pathname.slice('/line/webhook/'.length), await request.text(), request.headers.get('X-Line-Signature') || '', () => getFirestoreAccessToken(env), (ev, chan, token) => afterCustomerLine(env, token, ev, chan))
        return json(r.body, r.status, cors)
      }
      // ?kind=morning = ข้อความเตือนตอนเช้า (ไม่ใส่ = รายงานสรุป 18:00 เหมือนเดิม)
      const morning = url.searchParams.get('kind') === 'morning'
      // สำรองข้อมูล: /backup/latest = ดาวน์โหลดชุดล่าสุด, /backup/run = สำรองขึ้นคลาวด์ตอนนี้ (เจ้าของโปรแกรมเท่านั้น)
      if (url.pathname === '/backup/latest' || url.pathname === '/backup/run') {
        const authHeader = request.headers.get('Authorization') || ''
        const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
        const verified = idToken ? await withProgramOwnerFlag(await verifyFirebaseToken(idToken, env.FIREBASE_API_KEY), idToken, env) : null
        if (!verified) return json({ error: 'Unauthorized' }, 401, cors)
        if (url.pathname === '/backup/latest') return await handleLatestBackup(env, verified, cors)
        if (!isProgramOwnerUser(verified)) return json({ error: 'เฉพาะเจ้าของโปรแกรม' }, 403, cors)
        const result = await runNightlyBackup(env, backupDeps(env))
        return json(result, result.ok ? 200 : 500, cors)
      }
      // ดึงไฟล์ DATA Booking จาก Google Drive ให้แอป (เจ้าของโปรแกรมเท่านั้น) — ดู workers/sheet-pull.js
      if (url.pathname === '/sheet/latest' || url.pathname === '/sheet/status') {
        const authHeader = request.headers.get('Authorization') || ''
        const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
        const verified = idToken ? await withProgramOwnerFlag(await verifyFirebaseToken(idToken, env.FIREBASE_API_KEY), idToken, env) : null
        if (!verified) return json({ error: 'Unauthorized' }, 401, cors)
        if (!isProgramOwnerUser(verified)) return json({ error: 'เฉพาะเจ้าของโปรแกรม' }, 403, cors)
        return await handleSheetPull(env, { getToken: () => getGoogleAccessToken(env, DRIVE_SCOPE) }, cors, { metaOnly: url.pathname === '/sheet/status' })
      }
      // ช่องทางโซเชียล (เพจ FB/IG/โฆษณา Meta/กล่องแชต LINE OA) — พนักงานที่อนุมัติแล้วเท่านั้น ดู workers/social.js
      if (request.method === 'POST' && url.pathname.startsWith('/social/')) {
        const authHeader = request.headers.get('Authorization') || ''
        const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
        const verified = idToken ? await verifyFirebaseToken(idToken, env.FIREBASE_API_KEY) : null
        if (!verified) return json({ error: 'Unauthorized' }, 401, cors)
        const info = await staffInfo(idToken, verified.localId, env)
        if (!info) return json({ error: 'Unauthorized — บัญชีนี้ยังไม่ได้รับอนุมัติให้เป็นพนักงาน' }, 403, cors)
        let body
        try { body = await request.json() } catch { body = {} }
        try {
          // (v1.0.1143) ตั้ง/ยกเลิกเวลาส่ง LINE Broadcast อัตโนมัติ — ดู workers/scheduledSend.js
          if (url.pathname === '/social/line/schedule') return json(await scheduleSend(env, await getFirestoreAccessToken(env), body || {}, { role: info.role, by: info.name }), 200, cors)
          if (url.pathname === '/social/line/unschedule') return json(await unscheduleSend(env, await getFirestoreAccessToken(env), body || {}, { role: info.role }), 200, cors)
          // (v1.0.1152) ตั้งเวลาโพสต์ลงเพจ Facebook/Instagram — ดู workers/scheduledPost.js
          if (url.pathname === '/social/meta/post/schedule') return json(await schedulePost(env, await getFirestoreAccessToken(env), body || {}, { role: info.role, by: info.name }), 200, cors)
          if (url.pathname === '/social/meta/post/unschedule') return json(await unschedulePost(env, await getFirestoreAccessToken(env), body || {}, { role: info.role }), 200, cors)
          if (url.pathname === '/social/meta/post/scheduled') return json(await listScheduledPosts(env, await getFirestoreAccessToken(env)), 200, cors)
          const out = await handleSocial(url.pathname, body || {}, env, { uid: verified.localId, role: info.role, name: info.name, getAccessToken: () => getFirestoreAccessToken(env) })
          if (out === null) return json({ error: 'Not found' }, 404, cors)
          return json(out, 200, cors)
        } catch (e) { return json({ error: e.message || 'social error' }, e.status || 400, cors) }
      }
      // (v1.0.1006) แจ้งเตือนในแอปถึงฝ่าย/คนที่ระบุชื่อ — พนักงานที่อนุมัติแล้วเท่านั้น ดู workers/notify.js
      if (request.method === 'POST' && url.pathname === '/notify') {
        const auth_ = await requireStaff(request, env)
        if (auth_.error) return json({ error: auth_.error }, auth_.status, cors)
        let body
        try { body = await request.json() } catch { body = {} }
        const r = await handleNotify(body || {}, {
          uid: auth_.uid, projectId: env.FIREBASE_PROJECT_ID, fetch: (...a) => fetch(...a),
          getAccessToken: () => getFirestoreAccessToken(env),
          runQuery: (tok, c, f) => runQuery(env, tok, c, null, null, 1000, f),
          appUrl: env.ALLOWED_ORIGIN || '',
          pushLine: env.LINE_CHANNEL_ACCESS_TOKEN ? (to, text, opts) => pushLine(env, to, text, opts) : null,
          ownerTarget: async () => env.LINE_TARGET_ID || await readLineTarget(env, await getFirestoreAccessToken(env)),
          quotaLow: async () => quotaReserved(await fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN).catch(() => null)),
          lineTargets: async () => runQuery(env, await getFirestoreAccessToken(env), 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []),
        })
        return json(r.body, r.status, cors)
      }
      if (url.pathname === '/test-send') return await handleTestSend(request, env, cors, morning)
      if (url.pathname === '/preview') return await handlePreview(request, env, cors, morning)
      return json({ error: 'Not found' }, 404, cors)
    } catch (err) {
      return json({ error: err.message || 'Daily report worker error' }, 500, cors)
    }
  },

  // Cron Trigger เรียกจุดนี้ตามตารางเวลาใน wrangler-daily-report.toml (ไม่มี HTTP request ผูกมาด้วยเลย)
  // มี 2 รอบ: 09:00 เตือนงานค้างรายคน, 18:00 สรุปประจำวัน — แยกด้วย event.cron
  async scheduled(event, env, ctx) {
    if (event.cron === BACKUP_CRON) {
      ctx.waitUntil(runNightlyBackup(env, backupDeps(env)))
      return
    }
    // (v1.0.1143) cron ทุก 10 นาที = ส่ง Broadcast ที่ตั้งเวลาไว้ — ต้องแยกออกก่อน ไม่งั้นจะตกไปส่งรายงานประจำวันทุก 10 นาที
    if (event.cron === SEND_CRON) {
      ctx.waitUntil((async () => {
        const e2 = await withStoredSecrets(env, () => getFirestoreAccessToken(env))
        const tok = await getFirestoreAccessToken(env)
        await runScheduledSends(e2, tok).catch(() => null)
        await runScheduledPosts(e2, tok).catch(() => null)
        await runLeadNudgeJob(e2, tok).catch(() => null)
        await runChatNudgeJob(e2, tok).catch(() => null)
        await runStatusLineJob(e2, tok).catch(() => null)
        await runApptRemindJob(e2, tok).catch(() => null)
        await runServiceDueJob(e2, tok).catch(() => null)
        await runJobReadyJob(e2, tok).catch(() => null)
        await runRateAskJob(e2, tok).catch(() => null)
        await runCcAutoHandoffJob(e2, tok).catch(() => null)
        await runCcAckRemindJob(e2, tok).catch(() => null)
      })())
      return
    }
    if (event.cron === MORNING_CRON) { ctx.waitUntil(runReportAndRecord(env, 'morning')); return }
    // รายงานเย็นส่งเฉพาะ cron 18:00 เท่านั้น — cron ที่ไม่รู้จักจะไม่ทำอะไร (กันส่งรายงานซ้ำถ้ามีการเพิ่ม cron ใหม่ในอนาคต)
    if (event.cron === EVENING_CRON) ctx.waitUntil(runReportAndRecord(env, 'evening'))
  },
}

// (v1.0.1144) ลีดใหม่เข้า → แจ้ง LINE (เซลส์ที่ดูแล + เจ้าของ) และแจ้งเตือนในแอป — ดู workers/leadAlert.js
function leadDeps(env) {
  return {
    shopRating: () => shopRatingFor(env, () => getFirestoreAccessToken(env)), // (v1.0.2603)
    onLead: async (lead, result) => {
      const token = await getFirestoreAccessToken(env)
      if (!token) return
      return alertNewLead(lead, result, await leadTools(env, token))
    },
  }
}
// (v1.0.2544) เครื่องมือของลิงก์ใบเสนอราคาออนไลน์ — หาใบจากรหัส, บันทึกการเปิด/ปุ่มที่ลูกค้ากด, แจ้ง LINE เซลส์เจ้าของใบ (ไม่เจอ = เจ้าของร้าน)
let journeyCache = { at: 0, rows: [] }
let shopRatingCache = { at: 0, v: null }
let stockRowsCache = { at: 0, rows: [] }
let etaCache = { at: 0, map: new Map() }
async function shopRatingFor(env, tok) {
  if (shopRatingCache.at && Date.now() - shopRatingCache.at < 6 * 3600e3) return shopRatingCache.v
  const rows = await runQuery(env, await tok(), 'csat', null, null, 1000, ['csat', 'date', 'deleted']).catch(() => null)
  if (!rows) return null
  shopRatingCache = { at: Date.now(), v: shopRating(rows, todayBangkok()) }
  return shopRatingCache.v
}
function agentJoinDeps(env) {
  const tok = () => getFirestoreAccessToken(env)
  return {
    today: todayBangkok(),
    findByPhone: async ph => { const token = await tok(); return (await runQuery(env, token, 'referrers', null, null, 3, ['phone', 'deleted'], ['phone', ph])) || [] },
    codeTaken: async c => { const token = await tok(); return ((await runQuery(env, token, 'referrers', null, null, 1, ['code'], ['code', c])) || []).length > 0 },
    create: async data => fsCreate(env, await tok(), 'referrers', data, new Date().toISOString()),
  }
}
function agentDeps(env) {
  const tok = () => getFirestoreAccessToken(env)
  return {
    today: todayBangkok(),
    findAgent: async t => { const token = await tok(); const rows = await runQuery(env, token, 'referrers', null, null, 3, null, ['portalToken', t]); return (rows || []).find(r => r && r.portalToken === t) || null },
    // (v1.0.3427) โปรที่บอกลูกค้าได้ ให้ฟรีแลนซ์ส่งต่อ
    promos: async () => { const token = await tok(); const rows = await runQuery(env, token, 'sales_programs', null, null, 1000).catch(() => []); return customerPromoText((rows || []).filter(r => r && !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id })), { today: todayBangkok() }) },
    bookingsFor: async () => { const token = await tok(); return (await runQuery(env, token, 'bookings', null, null, 5000, ['customerId', 'phone', 'status', 'cutDate', 'actualDeliveryDate', 'bookingNo', 'rightsOnly', 'deleted']).catch(() => [])) || [] },
    customersOf: async code => { const token = await tok(); return (await runQuery(env, token, 'customers', null, null, 500, ['firstName', 'lastName', 'phone', 'stage', 'createdAt', 'deliveredAt', 'stageChangedAt', 'updatedAt', 'interestedModel', 'isLost', 'referralCode', 'deleted'], ['referralCode', String(code || '')]).catch(() => [])) || [] },
    shop: async () => shopInfo(env, await tok(), fetch),
  }
}

function quoteShareDeps(env) {
  const tok = () => getFirestoreAccessToken(env)
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  return {
    today: todayBangkok(),
    // (v1.0.2562) ใบเสนออื่นของลูกค้าคนเดียวกัน (รหัสลูกค้า หรือเบอร์ตรงตัว)
    customerQuotes: async q => { const token = await tok(); const by = q.customerId ? ['customerId', q.customerId] : q.phone ? ['phone', q.phone] : null; if (!by) return []; return (await runQuery(env, token, 'quotations', null, null, 30, null, by).catch(() => [])) || [] },
    findByToken: async t => { const token = await tok(); const rows = await runQuery(env, token, 'quotations', null, null, 3, null, ['shareToken', t]); return (rows || []).find(r => r && r.shareToken === t) || null },
    patch: async (id, data) => {
      const token = await tok()
      const q = [...Object.keys(data).map(k => `updateMask.fieldPaths=${k}`), 'currentDocument.exists=true'].join('&')
      const res = await fetch(`${base}/quotations/${encodeURIComponent(id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
      return !!res?.ok
    },
    shop: async () => shopInfo(env, await tok(), fetch),
    findBooking: async t => { const token = await tok(); const rows = await runQuery(env, token, 'bookings', null, null, 3, null, ['shareToken', t]); return (rows || []).map(cleanBookingDates).find(r => r && r.shareToken === t) || null },
    patchBooking: async (id, data) => {
      const token = await tok()
      const q = [...Object.keys(data).map(k => `updateMask.fieldPaths=${k}`), 'currentDocument.exists=true'].join('&')
      const res = await fetch(`${base}/bookings/${encodeURIComponent(id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
      return !!res?.ok
    },
    // (v1.0.2616) นัดทดลองขับจากรหัสลิงก์
    findTd: async t => {
      const token = await tok()
      const td = ((await runQuery(env, token, 'test_drives', null, null, 3, null, ['shareToken', t])) || []).find(r => r && r.shareToken === t)
      if (td) return { ...td, _col: 'test_drives' }
      const a = ((await runQuery(env, token, 'appointments', null, null, 3, null, ['shareToken', t]).catch(() => [])) || []).find(r => r && r.shareToken === t)
      return a ? { ...apptAsTd(a), _col: 'appointments' } : null
    },
    findEst: async t => ((await runQuery(env, await tok(), 'repair_estimates', null, null, 3, null, ['shareToken', t])) || []).find(r => r && r.shareToken === t) || null,
    patchEst: async (id, data) => {
      const q = [...Object.keys(data).map(k => `updateMask.fieldPaths=${k}`), 'currentDocument.exists=true'].join('&')
      const res = await fetch(`${base}/repair_estimates/${encodeURIComponent(id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${await tok()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFsValue(v)])) }) })
      return !!res?.ok
    },
    patchTd: async (id, data, col = 'test_drives') => {
      const token = await tok()
      const q = [...Object.keys(data).map(k => `updateMask.fieldPaths=${k}`), 'currentDocument.exists=true'].join('&')
      const res = await fetch(`${base}/${col === 'appointments' ? 'appointments' : 'test_drives'}/${encodeURIComponent(id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
      return !!res?.ok
    },
    finApps: async () => runQuery(env, await tok(), 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'documents', 'occupation', 'submittedDate', 'deleted']).catch(() => []),
    journeyRows: async () => {
      if (journeyCache.at && Date.now() - journeyCache.at < 6 * 3600e3) return journeyCache.rows
      const rows = await runQuery(env, await tok(), 'bookings', null, null, 2000, ['submitDate', 'approveDate', 'signDate', 'allocateDate', 'cutDate', 'deleted']).catch(() => null)
      if (rows) journeyCache = { at: Date.now(), rows: rows.filter(r => r && !r.deleted).map(cleanBookingDates) }
      return journeyCache.rows
    },
    closedDays: async () => closedDays(env, await tok(), fetch),
    // (v1.0.2559) ลูกค้ายังไม่ผูก LINE → ปุ่ม "รับแจ้งทาง LINE" ในหน้าลิงก์ (ใช้รหัสผูกเดิมถ้ายังไม่หมดอายุ ไม่งั้นสร้างใหม่ 30 วัน)
    getCustomer: async id => {
      if (!id) return null
      const res = await fetch(`${base}/customers/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${await tok()}` } }).catch(() => null)
      if (!res?.ok) return null
      const d = await res.json().catch(() => null)
      return d?.fields ? { id, ...Object.fromEntries(Object.entries(d.fields).map(([k, v]) => [k, decodeFsValue(v)])) } : null
    },
    // (v1.0.2563) ลิงก์แนะนำเพื่อนของลูกค้าที่รับรถแล้ว: ใช้รหัสเดิม (ใบจอง/ผู้แนะนำเบอร์เดียวกัน) ไม่งั้นสร้างผู้แนะนำใหม่
    referInvite: async b => {
      if (!b?.id || b.deleted) return ''
      if (/^R[A-Z0-9]{5}$/.test(String(b.referCode || ''))) return referralUrl(b.referCode)
      const token = await tok()
      let code = ''
      if (b.phone) { const ex = await runQuery(env, token, 'referrers', null, null, 1, ['code'], ['phone', String(b.phone)]).catch(() => []); code = String(ex?.[0]?.code || '') }
      if (!/^R[A-Z0-9]{5}$/.test(code)) {
        code = newReferralCode()
        const f = { name: String(b.custName || '').trim().slice(0, 80) || 'ลูกค้า', phone: String(b.phone || ''), code, qrUrl: referralUrl(code), clicks: 0, leads: 0, sales: 0, commission: 0, paid: 0, createdAt: todayBangkok(), companyId: String(b.companyId || ''), source: 'track', bookingId: b.id }
        const res = await fetch(`${base}/referrers`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
        if (!res?.ok) return ''
      }
      await fetch(`${base}/bookings/${encodeURIComponent(b.id)}?updateMask.fieldPaths=referCode&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { referCode: toFsValue(code) } }) }).catch(() => null)
      return referralUrl(code)
    },
    lineInvite: async (col, doc) => {
      if (!doc?.id || doc.deleted || doc.lineUserId || doc.lineOptOut === true || !['customers', 'bookings'].includes(col)) return ''
      const oa = await lineBasicId(env, fetch).catch(() => '')
      if (!oa) return ''
      let code = doc.lineLinkCode && codeFresh(doc) ? String(doc.lineLinkCode) : ''
      if (!code) {
        code = makeLinkCode()
        const f = { lineLinkCode: code, lineLinkCodeAt: new Date().toISOString() }
        const res = await fetch(`${base}/${col}/${encodeURIComponent(doc.id)}?updateMask.fieldPaths=lineLinkCode&updateMask.fieldPaths=lineLinkCodeAt&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${await tok()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
        if (!res?.ok) return ''
      }
      return lineLinkUrl(oa, code)
    },
    // (v1.0.2549) 🔔 แจ้งในแอปด้วย (เซลส์ที่ไม่ได้ผูก LINE ก็ยังเห็น) — แตะแล้วเปิดใบเสนอนั้น
    notifyApp: async (sales, title, body, quoteId) => {
      if (!String(sales || '').trim()) return false
      const r = await handleNotify({ title, body, link: String(quoteId || '').startsWith('/') ? quoteId : '/crm/quotation?open=' + encodeURIComponent(quoteId || ''), type: 'sales', names: [String(sales).trim()] }, { uid: '', projectId: env.FIREBASE_PROJECT_ID, fetch: (...a) => fetch(...a), getAccessToken: tok, runQuery: (t, c, f) => runQuery(env, t, c, null, null, 1000, f) }).catch(() => null)
      return !!r && r.status === 200
    },
    // (v1.0.2547) ลูกค้าเลือกวันนัดจากหน้าใบเสนอ → ลงนัดทดลองขับ (สถานะ scheduled เหมือนฟอร์มลีด) ให้เซลส์เจ้าของใบ
    createVisit: async (q, td) => {
      const token = await tok(), now = new Date().toISOString()
      const fields = Object.fromEntries(Object.entries({ customerName: String(q.customerName || '').trim(), phone: String(q.phone || ''), model: String(q.vehicleLabel || '').trim(), date: td.date, time: td.time, staff: String(q.salesperson || ''), status: 'scheduled', result: null, notes: 'ลูกค้าขอนัดเองจากลิงก์ใบเสนอราคา — โทรยืนยันวันเวลาและรถก่อน', km: 0, duration: 30, companyId: q.companyId || null, customerId: String(q.customerId || ''), source: 'quote-link', sourceQuotationId: q.id }).map(([k, v]) => [k, toFsValue(v)]))
      fields.createdAt = { timestampValue: now }; fields.updatedAt = { timestampValue: now }
      const res = await fetch(`${base}/test_drives`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) }).catch(() => null)
      return !!res?.ok
    },
    // (v1.0.2609) ตารางรถว่าง/กำลังมา เทียบลูกค้าจองรอ (จำ 30 นาที)
    stockRows: async () => {
      if (stockRowsCache.at && Date.now() - stockRowsCache.at < 1800e3) return stockRowsCache.rows
      const token = await tok()
      const [bookings, vehicles, orders] = await Promise.all([
        runQuery(env, token, 'bookings', null, null, 5000, ['status', 'vin', 'colorOut', 'color', 'brand', 'model', 'custName', 'deleted']),
        runQuery(env, token, 'vehicles', null, null, 3000, ['status', 'vin', 'color', 'brand', 'model', 'deleted']),
        runQuery(env, token, 'vehicle_orders', null, null, 1000, ['status', 'color', 'brand', 'model', 'qty', 'deleted']).catch(() => []),
      ])
      stockRowsCache = { at: Date.now(), rows: orderNeedsRows({ bookings, vehicles, orders }) }
      return stockRowsCache.rows
    },
    // (v1.0.2610) คิวรถของใบจองนี้ (ข้อมูลทั้งร้าน จำ 30 นาที)
    etaFor: async b => {
      if (!etaCache.at || Date.now() - etaCache.at >= 1800e3) {
        const token = await tok()
        const BK = ['status', 'custName', 'brand', 'model', 'colorOut', 'color', 'vin', 'bookingDate', 'createdAt', 'deliveryDate', 'deleted']
        const [all, avail, transit, orders] = await Promise.all([
          runQuery(env, token, 'bookings', null, null, 5000, BK),
          runQuery(env, token, 'vehicles', null, null, 3000, ['status', 'brand', 'model', 'color', 'vin', 'arrivedAt', 'deleted'], ['status', 'available']),
          runQuery(env, token, 'vehicles', null, null, 3000, ['status', 'brand', 'model', 'color', 'vin', 'arrivedAt', 'eta', 'expectedDate', 'deleted'], ['status', 'transit']),
          runQuery(env, token, 'vehicle_orders', null, null, 1000, ['status', 'brand', 'model', 'color', 'qty', 'expectedDate', 'deleted']).catch(() => []),
        ])
        etaCache = { at: Date.now(), map: etaForBookings({ bookings: (all || []).map(cleanBookingDates), vehicles: [...(avail || []), ...(transit || [])], orders: orders || [], today: todayBangkok() }) }
      }
      return etaCache.map.get(b.id) || null
    },
    // (v1.0.2602) คะแนนรวมร้าน (จำ 6 ชม.)
    shopRating: () => shopRatingFor(env, tok),
    // (v1.0.2588) คะแนนจากหน้าติดตามรถ → csat
    addCsat: async (f, iso) => {
      const res = await fetch(`${base}/csat`, { method: 'POST', headers: { Authorization: `Bearer ${await tok()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])), createdAt: { timestampValue: iso } } }) }).catch(() => null)
      return !!res?.ok
    },
    // (v1.0.2588) แจ้งเจ้าของ (คะแนนต่ำ) — ถ้าเซลส์ไม่มี LINE ข้อความเซลส์ก็ไปถึงเจ้าของอยู่แล้ว ไม่ส่งซ้ำ
    notifyOwner: async (text, sales) => {
      if (!env.LINE_CHANNEL_ACCESS_TOKEN) return false
      const token = await tok()
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, token)
      if (!owner) return false
      const targets = await runQuery(env, token, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
      const seller = salesLineId(targets || [], sales)
      if (!seller || seller === owner) return false
      const res = await fetch('https://api.line.me/v2/bot/message/push', { method: 'POST', headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ to: owner, messages: lineMessages(text) }) }).catch(() => null)
      return !!res?.ok
    },
    notifySeller: async (sales, text, quick = []) => {
      if (!env.LINE_CHANNEL_ACCESS_TOKEN) return false
      const token = await tok()
      const targets = await runQuery(env, token, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
      const to = salesLineId(targets || [], sales) || env.LINE_TARGET_ID || await readLineTarget(env, token)
      if (!to) return false
      const res = await fetch('https://api.line.me/v2/bot/message/push', { method: 'POST', headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ to, messages: lineMessages(text, { quickItems: quick }) }) }).catch(() => null) // (v1.0.2586) ปุ่มตอบด่วนท้ายข้อความ
      return !!res?.ok
    },
  }
}
// เครื่องมือร่วมของ "แจ้งลีดใหม่ทันที" (leadAlert.js) และ "เตือนซ้ำเมื่อยังไม่มีใครติดต่อ" (leadNudge.js)
async function leadTools(env, token) {
  const inbox = await readInboxAuto(env, token).catch(() => null)
  return {
    enabled: inbox ? inbox.leadAlert !== false : true,
    appUrl: env.ALLOWED_ORIGIN,
    salesTargets: () => runQuery(env, token, 'line_sales_targets', null, null, 500, ['name', 'userId']),
    ownerTarget: async () => env.LINE_TARGET_ID || await readLineTarget(env, token),
    pushLine: env.LINE_CHANNEL_ACCESS_TOKEN ? async (to, text) => {
      const res = await fetch('https://api.line.me/v2/bot/message/push', { method: 'POST', headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ to, messages: splitLineText(text).map(t => ({ type: 'text', text: t })) }) })
      return res.ok
    } : null,
    notify: body => handleNotify(body, { uid: '', projectId: env.FIREBASE_PROJECT_ID, fetch: (...a) => fetch(...a), getAccessToken: async () => token, runQuery: (tok, c, f) => runQuery(env, tok, c, null, null, 1000, f) }),
  }
}
// (v1.0.1146) cron ทุก 10 นาที: ลีดใหม่ที่ยังไม่มีใครติดต่อเกิน 30 นาที → เตือนซ้ำครั้งเดียว
async function runLeadNudgeJob(env, token) {
  if (!token) return { stale: 0, nudged: 0 }
  const inbox = await readInboxAuto(env, token).catch(() => null)
  return runLeadNudge({
    ...(await leadTools(env, token)),
    listRecent: () => runQuery(env, token, 'customers', 'createdAt', 'DESCENDING', 40, ['firstName', 'lastName', 'phone', 'interestedModel', 'interestedVariant', 'assignedTo', 'stage', 'autoLead', 'isLost', 'deleted', 'lastContactAt', 'leadNudgedAt', 'createdAt', 'eventId', 'eventName', 'utmMedium', 'utmSource', 'autoOnline', 'onlineMovedFrom']),
    // (v1.0.3418) ส่งต่อลีดทีมออนไลน์ที่ยังไม่มีใครติดต่อ (สวิตช์ onlineReassign)
    reassign: inbox?.onlineReassign && inbox?.onlineAssign ? async c => {
      const iso = new Date().toISOString()
      const s = await pickOnlineSeller(env, token, fetch, iso, { exclude: c.assignedTo }).catch(() => null)
      if (!s?.name) return ''
      const ok = await fsPatch(env, token, 'customers', c.id, { assignedTo: s.name, onlineMovedFrom: c.assignedTo, onlineMovedAt: iso }, iso).catch(() => false)
      return ok ? s.name : ''
    } : null,
    mark: async (id, iso) => {
      const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customers/${encodeURIComponent(id)}?updateMask.fieldPaths=leadNudgedAt&currentDocument.exists=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { leadNudgedAt: { stringValue: iso } } }),
      })
      return res.ok
    },
    // (v1.0.1214) ลูกค้าเดิมที่ทักมาอีกครั้ง (เรียงตาม reEnquiredAt — ลูกค้าที่ไม่มีช่องนี้ไม่ถูกดึงมา)
    listBack: () => runQuery(env, token, 'customers', 'reEnquiredAt', 'DESCENDING', 20, ['firstName', 'lastName', 'phone', 'interestedModel', 'interestedVariant', 'assignedTo', 'isLost', 'deleted', 'lastContactAt', 'reEnquiredAt', 'reEnquiredModel', 'backNudgedAt']),
    markBack: async (id, iso) => {
      const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customers/${encodeURIComponent(id)}?updateMask.fieldPaths=backNudgedAt&currentDocument.exists=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { backNudgedAt: { stringValue: iso } } }),
      })
      return res.ok
    },
  })
}

// (v1.0.1153) cron ทุก 10 นาที: แชตลูกค้าที่รอคนตอบเกิน 15 นาที → เตือนครั้งเดียวต่อข้อความล่าสุด (workers/chatNudge.js)
async function runChatNudgeJob(env, token) {
  if (!token) return { waiting: 0, nudged: 0 }
  return runChatNudge({
    ...(await leadTools(env, token)),
    listThreads: () => runQuery(env, token, 'social_threads', 'lastAt', 'DESCENDING', 60, ['unread', 'lastDirection', 'lastText', 'lastAt', 'deleted', 'needsHuman', 'name', 'channelName', 'chatNudgedAt']),
    mark: async (id, iso) => {
      const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/social_threads/${encodeURIComponent(id)}?updateMask.fieldPaths=chatNudgedAt&currentDocument.exists=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { chatNudgedAt: { stringValue: iso } } }),
      })
      return res.ok
    },
  })
}

// (v1.0.1230) cron ทุก 10 นาที: แจ้งสถานะรถให้ลูกค้าที่ผูก LINE แล้ว เมื่อสถานะใบจองเปลี่ยน — เฉพาะเมื่อเปิดสวิตช์ในแอป (workers/lineLink.js)
async function runStatusLineJob(env, token) {
  if (!token) return null
  const inbox = await readInboxAuto(env, token).catch(() => null)
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  return runStatusLine({
    enabled: !!inbox?.statusLine,
    listBookings: () => runQuery(env, token, 'bookings', null, null, 5000, STATUS_BOOKING_FIELDS),
    listCustomers: () => runQuery(env, token, 'customers', null, null, 5000, STATUS_CUSTOMER_FIELDS),
    pushLine: env.LINE_CHANNEL_ACCESS_TOKEN ? async (to, text) => (await pushLine(env, to, text)).sent : null,
    mark: async (id, fields) => {
      const mask = Object.keys(fields).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&')
      const res = await fetch(`${base}/bookings/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
      }).catch(() => null)
      return !!res?.ok
    },
  })
}

// (v1.0.1244) เตือนนัดพรุ่งนี้ทาง LINE (รับรถ/ทดลองขับ/เข้าโชว์รูม) ช่วง 17:00 — เฉพาะเมื่อเปิดสวิตช์ในแอป (workers/apptRemind.js)
async function runApptRemindJob(env, token) {
  if (!token) return null
  const now = new Date(Date.now() + 7 * 3600e3)
  const hour = now.getUTCHours()
  if (hour !== 17) return null
  const inbox = await readInboxAuto(env, token).catch(() => null)
  if (!inbox?.apptLine) return null
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const tomorrow = new Date(now.getTime() + 864e5).toISOString().slice(0, 10)
  const map = mapLink(await shopInfo(env, token, fetch).catch(() => ({}))) // (v1.0.2613) แนบแผนที่โชว์รูม
  return runApptRemind({
    enabled: true, hour, tomorrow, map,
    list: (col, fields) => runQuery(env, token, col, null, null, 5000, fields).catch(() => []),
    pushLine: env.LINE_CHANNEL_ACCESS_TOKEN ? async (to, text) => (await pushLine(env, to, text)).sent : null,
    mark: async (col, id, fields) => {
      const mask = Object.keys(fields).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&')
      const res = await fetch(`${base}/${col}/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
      }).catch(() => null)
      return !!res?.ok
    },
  })
}

// (v1.0.2597) ขอคะแนนหลังรับรถทาง LINE ช่วง 11:00 — เฉพาะเมื่อเปิดสวิตช์ในแอป (workers/rateAsk.js)
async function runRateAskJob(env, token) {
  if (!token) return null
  const now = new Date(Date.now() + 7 * 3600e3)
  const hour = now.getUTCHours()
  if (hour !== RATE_ASK_HOUR) return null
  const inbox = await readInboxAuto(env, token).catch(() => null)
  if (!inbox?.rateAskLine) return null
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  return runRateAsk({
    enabled: true, hour, today: now.toISOString().slice(0, 10), newToken: newShareToken,
    list: (col, fields) => runQuery(env, token, col, null, null, 5000, fields).catch(() => []),
    pushLine: env.LINE_CHANNEL_ACCESS_TOKEN ? async (to, text) => (await pushLine(env, to, text)).sent : null,
    mark: async (id, data) => {
      const mask = Object.keys(data).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&')
      const res = await fetch(`${base}/bookings/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFsValue(v)])) }),
      }).catch(() => null)
      return !!res?.ok
    },
  })
}

// (v1.0.1260) เตือนรถใกล้ถึงกำหนดเข้าศูนย์ทาง LINE ช่วง 10:00 — เฉพาะเมื่อเปิดสวิตช์ในแอป (workers/serviceDueRemind.js)
async function runServiceDueJob(env, token) {
  if (!token) return null
  const now = new Date(Date.now() + 7 * 3600e3)
  const hour = now.getUTCHours()
  if (hour !== 10) return null
  const inbox = await readInboxAuto(env, token).catch(() => null)
  if (!inbox?.serviceDueLine) return null
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  return runServiceDue({
    enabled: true, hour, today: now.toISOString().slice(0, 10),
    list: (col, fields) => runQuery(env, token, col, null, null, 5000, fields).catch(() => []),
    pushLine: env.LINE_CHANNEL_ACCESS_TOKEN ? async (to, text) => (await pushLine(env, to, text)).sent : null,
    mark: async (col, id, fields) => {
      const mask = Object.keys(fields).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&')
      const res = await fetch(`${base}/${col}/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
      }).catch(() => null)
      return !!res?.ok
    },
  })
}

// (v1.0.1265) แจ้งลูกค้าทาง LINE เมื่อใบงานศูนย์บริการเสร็จ (รถพร้อมรับ) — เฉพาะเมื่อเปิดสวิตช์ (workers/jobReadyLine.js)
async function runJobReadyJob(env, token) {
  if (!token) return null
  const hour = new Date(Date.now() + 7 * 3600e3).getUTCHours()
  if (hour < 8 || hour > 19) return null
  const inbox = await readInboxAuto(env, token).catch(() => null)
  if (!inbox?.jobReadyLine) return null
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  return runJobReady({
    enabled: true, hour, nowMs: Date.now(),
    list: (col, fields) => runQuery(env, token, col, null, null, 5000, fields).catch(() => []),
    pushLine: env.LINE_CHANNEL_ACCESS_TOKEN ? async (to, text) => (await pushLine(env, to, text)).sent : null,
    mark: async (col, id, fields) => {
      const mask = Object.keys(fields).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&')
      const res = await fetch(`${base}/${col}/${encodeURIComponent(id)}?${mask}&currentDocument.exists=true`, {
        method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
      }).catch(() => null)
      return !!res?.ok
    },
  })
}

function backupDeps(env) {
  return {
    getToken: () => getFirestoreAccessToken(env),
    decode: backupDecodeValue,
    notify: text => sendTelegram(env, text),
    today: todayBangkok(),
  }
}

// ── รายงานหลัก — ใช้ร่วมกันทั้ง scheduled() และ /test-send ─────────────────────
// (v1.0.1161) ส่งรายงานตาม cron แล้วบันทึกผลล่าสุดไว้ให้การ์ดความพร้อมใช้งาน — บันทึกพลาดต้องไม่กระทบการส่ง
export async function runReportAndRecord(env, kind, { run = runDailyReport, getToken = getFirestoreAccessToken, save = saveReportStatus } = {}) {
  let res
  try { res = await run(env, kind === 'morning') } catch (e) { res = { error: e?.message || String(e) } }
  try { await save(env, await getToken(env), kind, res) } catch { /* ไม่ให้ cron ล้ม */ }
  return res
}

async function runDailyReport(env, morning = false) {
  const accessToken = await getFirestoreAccessToken(env)
  if (!accessToken) return { error: 'อ่าน Firestore ไม่ได้ — ตรวจสอบ secret FIRESTORE_SERVICE_ACCOUNT_JSON' }
  await loadCommandSlaFor(env, accessToken)
  if (morning) return runMorningReminder(env, accessToken)
  const text = await buildReportText(env, accessToken)
  const [telegram, line] = await Promise.all([
    sendTelegram(env, text),
    // (v1.0.1848) ปุ่มคำสั่งที่ใช้บ่อยใต้รายงาน — แตะแทนพิมพ์
    sendLineTarget(env, accessToken, text, { quickTexts: REPORT_QUICK.evening }),
  ])
  return { text, telegram, line }
}

// 09:00 — สรุปรวมทุกคนส่งเจ้าของ (Telegram + LINE เดิม) แล้วส่งส่วนของใครของมันให้เซลส์ที่ลงทะเบียน LINE ไว้
async function runMorningReminder(env, accessToken) {
  const { text, sections, today, data } = await buildMorningData(env, accessToken)
  // (v1.0.2927) งานส่วนตัวที่ตั้งเตือนไว้ — ของเจ้าของต่อท้ายใน LINE เท่านั้น (ไม่ลงกลุ่ม Telegram)
  const taskRows = await runQuery(env, accessToken, 'tasks', null, null, 1000, ['title', 'dueDate', 'time', 'assignedTo', 'status', 'deleted']).catch(() => [])
  let ownTasks = ''
  try {
    const own = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
    if (own && taskRows.length) ownTasks = morningTasks(taskRows, { today, name: (await readSalesTarget(env, accessToken, own))?.name || '' }).text
  } catch {}
  const [telegram, line] = await Promise.all([
    sendTelegram(env, text),
    sendLineTarget(env, accessToken, ownTasks ? `${text}\n\n${ownTasks}` : text, { quickTexts: withTdQuick(text, (data.approvals || []).length ? ['รออนุมัติ', ...REPORT_QUICK.morning] : REPORT_QUICK.morning) }),
  ])
  // วันจันทร์: ส่งสรุปสัปดาห์ที่แล้วตามไปอีกข้อความ (แทนสรุปรายสัปดาห์ของ CRM เก่าที่ปิดไปแล้ว)
  let weekly = null
  if (isMonday(today)) {
    // นัดที่ทำแล้ว (ข้อมูลเช้าดึงเฉพาะนัดค้าง) — ใช้คิด % การติดตามของสัปดาห์ที่แล้ว
    const followupsDone = await runQuery(env, accessToken, 'followups', null, null, 5000, ['dueDate', 'status', 'salesperson', 'deleted'], ['status', 'done']).catch(() => null)
    // (v1.0.1234) รถในสต็อก + ใบสั่งรถ — ใช้คาดการณ์ว่าควรสั่งรถเพิ่มกี่คัน
    const [vehicles, vehicleOrders, jobCards, forecastLogs] = await Promise.all([
      runQuery(env, accessToken, 'vehicles', null, null, 3000, ['status', 'brand', 'model', 'color', 'vin', 'deleted']).catch(() => null),
      runQuery(env, accessToken, 'vehicle_orders', null, null, 1000, ['status', 'brand', 'model', 'color', 'qty', 'deleted']).catch(() => null),
      // (v1.0.1294) ใบงานศูนย์บริการ — สรุปเปิดใหม่/ส่งคืนของสัปดาห์
      runQuery(env, accessToken, 'job_cards', null, null, 3000, ['status', 'createdAt', 'updatedAt', 'deleted']).catch(() => []),
      // (v1.0.1397) ภาพจำนวนใบค้างที่เก็บทุกวัน 18:00 — เทียบกับสัปดาห์ก่อน
      runQuery(env, accessToken, 'delivery_forecast_log', 'date', 'DESCENDING', 10).catch(() => []),
    ])
    // (v1.0.1923) ใบเสนอราคา 90 วัน (มีผล/เหตุผล) — สรุปผลใบเสนอสัปดาห์ที่แล้ว
    const weekQuotes = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, ['status', 'createdDate', 'rejectReason', 'customerId', 'phone', 'bookingId', 'salesperson', 'deleted', 'shareAt', 'shareToken', 'shareViews', 'shareReply']).catch(() => null)
    const weekFinApps = await runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['status', 'bank', 'submittedDate', 'approvedDate', 'rejectedDate', 'deleted']).catch(() => null)
    // (v1.0.2611) คะแนนหลังรับรถ (csat) — สรุปสัปดาห์
    const weekCsat = await runQuery(env, accessToken, 'csat', null, null, 1000, ['csat', 'date', 'salesName', 'deleted']).catch(() => [])
    const wText = buildWeeklyReport({ ...data, followupsDone, vehicles, vehicleOrders, jobCards, forecastLogs, weekQuotes, weekFinApps, weekCsat }, { today })
    const [wt, wl] = await Promise.all([sendTelegram(env, wText), sendLineTarget(env, accessToken, wText)])
    weekly = { text: wText, telegram: wt, line: wl }
  }
  // (v1.0.2420) 1 ม.ค.: สรุปทั้งปีที่แล้วให้เจ้าของ อีกข้อความ
  let yearly = null
  try {
    const yText = yearReviewText(data.bookings || [], today)
    if (yText) { const [yt, yl] = await Promise.all([sendTelegram(env, yText), sendLineTarget(env, accessToken, yText)]); yearly = { text: yText, telegram: yt, line: yl } }
  } catch {}
  const personal = []
  if (env.LINE_CHANNEL_ACCESS_TOKEN) {
    const targets = await runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
    const goals = await readSalesGoals(env, accessToken, today.slice(0, 7))
    // หัวหน้า/แอดมินได้งานของทั้งทีมตามผังองค์กร · LINE เจ้าของได้สรุปรวมด้านบนแล้ว ไม่ส่งซ้ำ
    const [staff, users] = await readStaffAndUsers(env, accessToken)
    const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
    for (const t of targets) {
      if (!t.userId || !t.name || t.userId === owner) continue
      if (isFormerSeller(t.name, staff)) continue // (v1.0.3089) ลาออกแล้วไม่ได้รับงาน/ข้อมูลลูกค้าตอนเช้า
      const mine = sectionsForScope(sections, teamScopeFor(t.name, staff, users), t.name)
      // (v1.0.1719) คนในฝ่าย (การเงิน/ผู้จัดการ) ได้คิวงานค้างของฝ่ายตัวเองด้วย — แม้ไม่มีงานขายของตัวเอง
      let deptLines = []
      try {
        const u = (users || []).find(x => x && userNames(x, staff).includes(notifyNorm(t.name)))
        // (v1.0.1726) + ฝ่ายที่เจ้าของตั้งชื่อคนนี้เป็นผู้รับผิดชอบ (ไม่ต้องมีตำแหน่งตรง)
        deptLines = deptMorningLines(data.bookings, today, u?.role, { appUrl: env.ALLOWED_ORIGIN || '', names: [t.name, ...(u ? userNames(u, staff) : [])] })
      } catch {}
      // (v1.0.1804) ผู้จัดการ/HR/การเงิน: เรื่องที่รอตัวเองอนุมัติ
      try { const u = (users || []).find(x => x && userNames(x, staff).includes(notifyNorm(t.name))); const al = approvalLineForRole(data.approvals || [], u?.role, env.ALLOWED_ORIGIN || ''); if (al) deptLines = [...deptLines, al] } catch {}
      // (v1.0.1767) เรื่องที่คนนี้แจ้งฝ่ายไปแล้วยังไม่มีคนรับ
      try { const u = (users || []).find(x => x && userNames(x, staff).includes(notifyNorm(t.name))); const sl = mySentPendingLine(data.bookings, { uid: u?.id || '', names: [t.name, ...(u ? userNames(u, staff) : [])] }); if (sl) deptLines = [...deptLines, sl] } catch {}
      // (v1.0.3062) การเงิน/HR: เงินเดือนใกล้/เลยวันจ่าย · การเงิน: กำหนดยื่นภาษี 3 วัน (เหมือนบรรทัดของเจ้าของ)
      try {
        const u = (users || []).find(x => x && userNames(x, staff).includes(notifyNorm(t.name)))
        if (['finance', 'hr'].includes(u?.role)) { const pl = payDueText(data.payDue); if (pl) deptLines = [...deptLines, pl] }
        if (u?.role === 'finance') { const tx = taxDueLine(today, new Set(data.complianceDone || [])); if (tx) deptLines = [...deptLines, tx]; const cl = claimMorningLine(data.programs, data.bookings, today); if (cl) deptLines = [...deptLines, cl]; if (data.debtLine) deptLines = [...deptLines, data.debtLine] }
      } catch {}
      // (v1.0.3056) นัดของคนนี้ 3 วันข้างหน้าที่ตรงวันโชว์รูมปิด → โทรเลื่อนก่อนลูกค้ามาเก้อ
      try {
        const until = new Date(Date.parse(today + 'T00:00:00Z') + 3 * 864e5).toISOString().slice(0, 10)
        const days = new Map([...shutDaysOf(data.holidays || [], today)].filter(([d]) => d <= until))
        const mineClash = days.size ? closedClash(days, { bookings: data.bookings, drives: data.testDrives, appts: data.appointments }).filter(x => x.seller && notifyNorm(x.seller) === notifyNorm(t.name)) : []
        if (mineClash.length) deptLines = [...deptLines, `🚪 นัดของคุณตรงวันที่โชว์รูมปิด ${mineClash.length} นัด — โทรเลื่อนด้วยครับ`, ...mineClash.slice(0, 5).map(clashLine)]
      } catch {}
      const own = morningTasks(taskRows, { today, name: t.name }) // (v1.0.2927)
      if (own.text && (mine.length || deptLines.length || own.due)) deptLines = [...deptLines, own.text]
      if (!mine.length) {
        if (deptLines.length) { const r = await pushLine(env, t.userId, clipLine(deptLines.join('\n'))); personal.push({ name: t.name, team: false, dept: true, ...r }) }
        continue
      }
      const team = mine.length > 1 || normSalesName(mine[0].name) !== normSalesName(t.name)
      const text = team
        ? teamTasksText(mine, today, env.ALLOWED_ORIGIN).replace('📋 งานค้างของทีมตอนนี้', '☀️ งานค้างของทีมเช้านี้')
        : buildPersonalReminder(mine[0], today, env.ALLOWED_ORIGIN, withSellerForecast(sellerGoal(data, goals, t.name, today), data.bookings, t.name, today))
      // (v1.0.1579) + รถของเซลส์คนนี้ที่ขั้นเตรียมส่งมอบยังไม่ครบ/งานหลังส่งมอบเกินกำหนด
      const mineCars = team ? [] : [...readyPairLines(data, t.name), ...noSupplyLines(data, today, t.name), ...sellerPrepLines(data.bookings, today, b => normSalesName(b.salesName) === normSalesName(t.name)), ...(() => { try { return sellerWaitingLines(data.bookings, today, b => normSalesName(b.salesName) === normSalesName(t.name)) } catch { return [] } })()]
      // (v1.0.1799) รถเข้าใหม่ 3 วันที่ลูกค้าของคนนี้สนใจรุ่นนั้น
      if (!team) { try { const nl = newArrivalLeadLine(data.vehicles || [], data.customers || [], t.name, today); if (nl) mineCars.push(nl) } catch {} }
      // (v1.0.1902) วันจันทร์: ผลงานสัปดาห์ที่แล้วของคนนี้ (ลีด → ทดลองขับ → ใบเสนอ → จอง) ต่อท้ายข้อความเดิม ไม่ส่งเพิ่ม
      if (!team && isMonday(today)) { try { const wl = sellerWeekLine(data, t.name, today); if (wl) mineCars.push(wl) } catch {} }
      // (v1.0.2435) 1 ม.ค.: ยอดทั้งปีที่แล้วของคนนี้
      if (!team) { try { const yl = sellerYearLine(data.bookings || [], t.name, today); if (yl) mineCars.push(yl) } catch {} }
      const body = mineCars.length && !team ? text + '\n\n' + mineCars.join('\n') : text
      const r = await pushLine(env, t.userId, clipLine(deptLines.length ? body + '\n\n' + deptLines.join('\n') : body), { quickTexts: withTdQuick(body, REPORT_QUICK.seller) })
      personal.push({ name: t.name, team, ...r })
    }
  }
  return { text, telegram, line, personal, weekly, yearly }
}

async function handleTestSend(request, env, cors, morning = false) {
  const auth = await requireStaff(request, env)
  if (auth.error) return json({ error: auth.error }, auth.status, cors)
  return json(await runDailyReport(env, morning), 200, cors)
}

async function handlePreview(request, env, cors, morning = false) {
  const auth = await requireStaff(request, env)
  if (auth.error) return json({ error: auth.error }, auth.status, cors)
  const accessToken = await getFirestoreAccessToken(env)
  if (!accessToken) return json({ error: 'อ่าน Firestore ไม่ได้ — ตรวจสอบ secret FIRESTORE_SERVICE_ACCOUNT_JSON' }, 500, cors)
  return json({ text: morning ? (await buildMorningData(env, accessToken)).text : await buildReportText(env, accessToken) }, 200, cors)
}

// ── LINE webhook — จับ userId ของคนที่ทัก LINE OA มาเก็บเป็นปลายทางส่งรายงาน ──────
// ทำไมต้องมีจุดนี้: LINE Messaging API "push" (ส่งเจาะจงคนเดียว ไม่ broadcast หาลูกค้าทุกคน — ตามที่เลือกไว้)
// ต้องรู้ userId ปลายทางก่อนเสมอ แต่เจ้าของระบบไม่มีทางรู้ userId ของตัวเองในแอป LINE ได้เองตรงๆ วิธีที่ LINE
// ให้มาคือรับ userId จาก webhook event ตอนมีคนทักแชทกับ OA เท่านั้น — endpoint นี้เก็บ userId แรกที่ทักมา
// ไว้ใน Firestore (system_integrations/line_daily_report) แล้วตอบกลับยืนยันให้รู้ว่าลงทะเบียนสำเร็จ
async function handleLineWebhook(request, env, cors) {
  const rawBody = await request.text()
  const signature = request.headers.get('X-Line-Signature') || ''
  if (!(await verifyLineSignature(rawBody, signature, env.LINE_CHANNEL_SECRET))) {
    return json({ error: 'Invalid signature' }, 401, cors)
  }
  let body
  try { body = JSON.parse(rawBody) } catch { body = {} }
  const events = Array.isArray(body.events) ? body.events : []
  const accessToken = await getFirestoreAccessToken(env)
  if (accessToken && events.length) await loadCommandSlaFor(env, accessToken)
  for (const ev of events) {
    const userId = ev.source?.userId
    if (!userId || !accessToken) continue
    // (v1.0.3239) คำถามต่อ "แล้วเดือนก่อนล่ะ" / "เขาเบอร์อะไร" → ต่อกับคำถามก่อนหน้าของคนนี้ (10 นาที) — เดิม LINE ไม่เข้าใจ
    if (ev.type === 'message' && ev.message?.type === 'text' && (!ev.source?.type || ev.source.type === 'user') && looksFollowUp(ev.message.text)) {
      const full = resolveFollowUp(ev.message.text, await readLastAsk(env, accessToken, userId).catch(() => null))
      if (full) ev.message = { ...ev.message, text: full }
    }
    // (v1.0.2507) 📥 ทีมส่งรูป/ไฟล์ (บูโรติน ตารางดอกเบี้ย เอกสารลูกค้า) → AI อ่าน สรุป + แตะ ✅ บันทึก — ลูกค้าส่งมา = แบบเดิม
    if (ev.type === 'message' && (!ev.source?.type || ev.source.type === 'user') && !ev.deliveryContext?.isRedelivery) {
      const tx = ev.message?.type === 'text' ? String(ev.message.text || '') : ''
      const docCmd = tx ? parseDocCmd(tx) : null
      const bindCmd = tx && !docCmd ? parseBindCmd(tx) : null
      const paste = tx && !docCmd && !bindCmd ? parsePasteDoc(tx) : ''
      const recent = tx && !docCmd && !bindCmd && !paste && isRecentDocsQuestion(tx)
      const rivals = tx && !docCmd && !bindCmd && !paste && !recent && (isRivalListQuestion(tx) || isRivalListQuestion(normalizeQuery(tx)))
      const docAsk = tx && !docCmd && !bindCmd && !paste && !recent && !rivals ? parseDocAsk(tx) : null // (v1.0.2682)
      const rivalPromos = tx && !docCmd && !bindCmd && !paste && !recent && !rivals && !docAsk && (isRivalPromoQuestion(tx) || isRivalPromoQuestion(normalizeQuery(tx))) // (v1.0.2688)
      const lastDoc = tx && !docCmd && !paste && !recent && !rivals && !docAsk && !rivalPromos ? parseLastDocCmd(tx) : null // (v1.0.2913)
      if (docCmd || bindCmd || paste || recent || rivals || docAsk || rivalPromos || lastDoc || lineDocInfo(ev.message)) {
        const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
        const isOwner = !!owner && owner === userId
        const name = isOwner ? 'เจ้าของ' : ((await readSalesTarget(env, accessToken, userId))?.name || '')
        if (isOwner || name) {
          const deps = { runQuery, decode: decodeFsValue, today: todayBangkok(), now: new Date().toISOString(), who: { userId, name, isOwner }, finDocsGot: lineFinDocsGot, addLead: lineAddLead, catalog: lineCatalog, resetCatalog: () => { catalogCache = { at: 0, list: null } },
            // (v1.0.2638) เอกสารลงแฟ้มลูกค้าของเซลส์คนอื่น → push บอกเซลส์คนนั้น (ไม่มี LINE = ข้าม)
            shopName: async (e, t) => (await shopInfo(e, t, fetch)).name || '', // (v1.0.2645)
            tellOwner: async text => { if (!env.LINE_CHANNEL_ACCESS_TOKEN || !owner || owner === userId) return false; return !!(await pushLine(env, owner, text).catch(() => null))?.sent }, // (v1.0.2692)
            tellSeller: async (sales, text) => { if (!env.LINE_CHANNEL_ACCESS_TOKEN) return false; const to = salesLineId(await runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) || [], sales); if (!to || to === userId) return false; return !!(await pushLine(env, to, text).catch(() => null))?.sent },
            // (v1.0.2520) บริษัทของคนส่ง → ai_documents.companyId (คนที่เห็นเฉพาะบริษัทตัวเองในแอปก็เห็นเอกสารจาก LINE)
            companyOf: async n => staffCompanyFor(await runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'companyId', 'companyIds', 'deleted']).catch(() => []), n) || env.LINE_LEAD_COMPANY_ID || null }
          const r = await (docCmd ? lineDocCommand(env, accessToken, docCmd, deps) : lastDoc ? lineLastDoc(env, accessToken, lastDoc, deps) : bindCmd ? lineDocBind(env, accessToken, bindCmd, deps) : paste ? lineDocPaste(env, accessToken, paste, deps) : recent ? lineRecentDocs(env, accessToken, deps) : rivals ? lineRivalList(env, accessToken, deps) : docAsk ? lineDocAsk(env, accessToken, docAsk, deps) : rivalPromos ? lineRivalPromos(env, accessToken, deps, rivalPromoBrand(tx)) : lineDocIncoming(env, accessToken, ev, deps)).catch(e => ({ text: `⚠️ อ่านเอกสารไม่สำเร็จ: ${String(e?.message || e).slice(0, 120)}`, quick: [] }))
          if (r?.text && ev.replyToken && env.LINE_CHANNEL_ACCESS_TOKEN) {
            const rr = await fetch('https://api.line.me/v2/bot/message/reply', {
              method: 'POST',
              headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ replyToken: ev.replyToken, messages: lineMessages(r.text, { quickItems: r.quick }) }),
            }).catch(() => null)
            // (v1.0.2514) AI อ่าน PDF ยาวนานจน reply token หมดอายุ → ส่งผลแบบ push แทน (ผลการอ่านไม่หาย)
            if (rr && !rr.ok && rr.status === 400 && !docCmd && !bindCmd && !recent && !rivals) await pushLine(env, userId, r.text, { quickItems: r.quick }).catch(() => null)
          }
          if (!(lastDoc && !r)) continue // null = ไม่ได้พูดถึงเอกสาร → ให้คำสั่งปกติตอบ
        }
      }
    }
    let cmd = parseLineCommand(ev.type === 'message' && ev.message?.type === 'text' ? ev.message.text : '')
    let reply = null
    let replyQuick = [] // (v1.0.1852) ปุ่มคำสั่งลัดใต้คำตอบ
    let otherMessage = false
    // (v1.0.1230) ลูกค้าบล็อก/เพิ่มเพื่อน OA กลับ → จดไว้ (ไม่ส่งข้อความอัตโนมัติหาคนที่บล็อก) — ไม่เปลี่ยนการทำงานเดิม
    if (ev.type === 'follow' || ev.type === 'unfollow') await markFollow(env, accessToken, { userId, follow: ev.type === 'follow' }).catch(() => 0)
    // (v1.0.1230) ลูกค้าส่ง "ผูก XXXXXX" จาก QR ในแอป → ผูก LINE เข้าแฟ้มลูกค้า/ใบจอง · "เลิกรับ"/"รับข่าว" = PDPA เลิกรับ/กลับมารับ
    const plainText = ev.type === 'message' && ev.message?.type === 'text' ? ev.message.text : ''
    const linkCode = parseLinkCode(plainText)
    const optCmd = linkCode ? '' : parseOptCommand(plainText)
    let handled = false
    if (linkCode || optCmd) {
      const r = linkCode
        ? ((await linkByCode(env, accessToken, { code: linkCode, userId }).catch(() => null))?.reply || '')
        : await setOptOut(env, accessToken, { userId, out: optCmd === 'out' }).catch(() => '')
      if (r) {
        handled = true
        reply = r
        // ให้ทีมเห็นในกล่องแชต LINE ของแอปด้วยว่าลูกค้าผูก/เลิกรับแล้ว
        await recordLineInbound(env, accessToken, ev).catch(() => null)
      }
    }
    // (v1.0.2916) สอน: คำถาม = คำตอบ · คำถามที่ร้านตอบไว้แล้ว → ตอบตามนั้นก่อน (เดิม "รับเทิร์นรถเก่าไหม" ไปขึ้นรายการรถเทิร์น)
    if (!handled && plainText && (!ev.source?.type || ev.source.type === 'user') && faqKind(plainText)) {
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken), isOwner = !!owner && owner === userId
      const r = await lineFaq(env, accessToken, plainText, { isOwner, name: isOwner ? 'เจ้าของ' : (await readSalesTarget(env, accessToken, userId))?.name || '', runQuery, today: todayBangkok() }).catch(() => '')
      if (r) { handled = true; reply = r }
    }
    // (v1.0.2943) "มาลีขอเปลี่ยนสีเป็นดำ" → มีใบจองเปิดอยู่แก้ใบจอง · ไม่มี = บันทึกสี/รุ่นที่สนใจตามเดิม
    if (!handled && cmd.type === 'carchange') {
      const me = await readSalesTarget(env, accessToken, userId), owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken), boss = !!owner && owner === userId
      const r = me?.name || boss ? await lineCarChange(env, accessToken, cmd, boss ? '' : me.name).catch(() => '⚠️ แก้ใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ') : ''
      if (r) { handled = true; reply = r } else cmd = cmd.color ? { type: 'setpref', q: cmd.q, color: cmd.color } : { type: 'interest', q: cmd.q, model: cmd.model }
    }
    // (v1.0.2945) "แถมฟิล์มให้วิภา" → ลงของแถมในใบจอง · ยังไม่มีใบจอง = จดเป็นโน้ตตามเดิม
    if (!handled && cmd.type === 'giftset') {
      const me = await readSalesTarget(env, accessToken, userId), owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken), boss = !!owner && owner === userId
      if (me?.name || boss) {
        const who = boss ? '' : me.name
        reply = await lineGiftSet(env, accessToken, cmd, who).catch(() => '⚠️ แก้ใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ')
        if (!reply) reply = await lineNameNote(env, accessToken, `${cmd.q} ${cmd.items.map(i => `${i.free ? 'แถม' : 'ซื้อ'}${i.name}${i.price ? ' ' + i.price : ''}`).join(' ')}`, who, boss ? 'เจ้าของ' : me.name).catch(() => '')
        if (!reply) reply = `🔍 ไม่พบลูกค้าหรือใบจองของ "${cmd.q}"`
        handled = true
      } else cmd = { type: 'none' }
    }
    // (v1.0.2913/2957) "มานะถามว่าแบตประกันกี่ปี" / "แนะนำรถให้มานะ" → ตอบคำถามเลย (ไม่บอกรุ่น = ใช้รุ่น/งบของลูกค้าคนนั้น)
    const asked = !handled && ev.message?.type === 'text' ? askedBy(ev.message.text) : null
    if (asked) {
      const me = await readSalesTarget(env, accessToken, userId), owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken), boss = !!owner && owner === userId
      if (me?.name || boss) {
        const cs = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'budget', 'monthlyIncome', 'monthlyDebt', 'bookingId', 'stage', 'isLost', 'deleted']).catch(() => [])
        const c = pickTouchTarget(boss ? cs : (cs || []).filter(x => normSalesName(x.assignedTo) === normSalesName(me.name)), asked.name).customer
        const q = asked.offer ? (c ? offerQuestion(c) : '') : askedQuestion(asked.q, { model: c?.interestedModel, name: asked.name, booked: !!c?.bookingId && c.stage !== 'delivered' })
        if (asked.offer && c && !q) { handled = true; reply = offerMissing(asked.name) }
        else if (q) {
          const faq = asked.offer ? '' : await lineFaq(env, accessToken, asked.q, { isOwner: boss, name: boss ? 'เจ้าของ' : me.name, runQuery, today: todayBangkok() }).catch(() => '')
          const alt = parseLineCommand(q)
          if (faq && !/^❓/.test(faq)) { handled = true; reply = faq }
          else if (c || ['model', 'pay', 'promo', 'budget', 'howto', 'shoploc', 'leadtime', 'stock'].includes(alt.type)) { if (alt.type !== 'none') cmd = alt; else if (faq) { handled = true; reply = faq } }
        }
      }
    }
    // (v1.0.2881) "วิภาขอคิดดูก่อน" แต่ยังไม่มีใบเสนอที่เปิดอยู่ → บันทึกเป็นผลโทร + นัดโทรกลับ (เดิมตอบแค่ "ไม่พบใบเสนอ")
    if (!handled && cmd.type === 'quoteresult' && cmd.act === 'think' && cmd.nameFirst) {
      const rows = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, ['status', 'customerName', 'phone', 'bookingId', 'deleted']).catch(() => null)
      const same = rows && pickQuoteForResult(rows, cmd.q).filter(r => String(r.customerName || '').trim().replace(/^คุณ\s*/, '').split(/\s+/)[0] === cmd.q || /\d{6}/.test(cmd.q))
      if (rows && !same.length) { const alt = parseLineCommand(`โทรแล้ว ${cmd.q} ขอคิดดูก่อน${cmd.note ? ' ' + cmd.note : ''}`); if (alt.type === 'touch') cmd = alt }
    }
    // (v1.0.2914) เซลส์ถาม "ใครยังไม่ได้โทรวันนี้" = ลูกค้าของตัวเองที่ควรโทร (เจ้าของ = ดูทั้งทีมเหมือนเดิม)
    if (!handled && cmd.type === 'ops' && cmd.kind === 'calls' && /ยังไม่(?:ได้)?โทร/.test(cmd.q || '') && (env.LINE_TARGET_ID || await readLineTarget(env, accessToken)) !== userId) cmd = { type: 'calllist' }
    // (v1.0.2913) "สรุปมานะ" / "มานะเงินเดือนเท่าไหร่" — มานะไม่ใช่ทีมงานแต่เป็นลูกค้า → การ์ดลูกค้า (เดิมไปหาเซลส์/เงินเดือนพนักงาน)
    { const pay = cmd.type === 'ops' && cmd.kind === 'payroll' ? String(cmd.q || '').match(/^(?:คุณ\s*)?([ก-๙]{2,20}?)\s*(?:ได้|มี)?\s*เงินเดือน\s*(?:เท่าไหร่|เท่าไร|กี่บาท)/)?.[1] : ''
      const who = pay || (cmd.type === 'sellerbrief' && cmd.what === 'stats' && !/กี่\s*คัน|ยอด/.test(cmd.q || '') ? cmd.who : '')
      if (!handled && who) {
        const cs = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'assignedTo', 'deleted']).catch(() => []) || []
        const staff = [...cs.map(c => c.assignedTo), ...((await runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'nickname', 'deleted']).catch(() => [])) || []).flatMap(x => [x.firstName, x.nickname])]
        if (!nameIsKnown(who, staff) && matchCustomers(cs.filter(c => !c.deleted), who).length) cmd = pay ? { type: 'find', q: who, ask: 'job' } : { type: 'find', q: who }
      } }
    if (handled) { /* ตอบด้านล่าง */ } else if (cmd.type === 'register') {
      // เซลส์ลงทะเบียนชื่อตัวเอง → เช้าวันถัดไปได้งานค้างของตัวเองทาง LINE (ชื่อต้องตรงกับชื่อเซลส์/ผู้ดูแลในแอป)
      await writeSalesTarget(env, accessToken, userId, cmd.name)
      reply = `✅ ลงทะเบียนชื่อ "${cmd.name}" แล้วครับ\nทุกเช้า 9 โมงจะส่งงานค้างของคุณมาที่นี่ หรือพิมพ์ "งาน" เพื่อดูได้ทันที\n(ชื่อต้องตรงกับชื่อเซลส์ในแอป LAMOM ONE — พิมพ์ "ยกเลิก" เพื่อหยุดรับ)`
      replyQuick = ['งาน', 'ช่วยเหลือ', 'คำขอของฉัน'] // (v1.0.1860) ลองคำสั่งแรกได้ในแตะเดียว
      // เตือนทันทีถ้าชื่อนี้ไม่เคยเป็นผู้ดูแลลูกค้า/เซลส์ในใบจองเลย (มักพิมพ์ผิด) — ไม่งั้นจะไม่ได้รับงานโดยไม่รู้ตัว
      try {
        const [cs, bs] = await Promise.all([
          runQuery(env, accessToken, 'customers', null, null, 5000, ['assignedTo']),
          runQuery(env, accessToken, 'bookings', null, null, 5000, ['salesName']),
        ])
        if (!nameIsKnown(cmd.name, [...cs.map(c => c.assignedTo), ...bs.map(b => b.salesName)])) {
          reply += `\n\n⚠️ ยังไม่พบชื่อ "${cmd.name}" เป็นผู้ดูแลลูกค้าหรือเซลส์ในใบจองเลย — ถ้าพิมพ์ผิด ให้พิมพ์ "ลงทะเบียน ชื่อที่ถูกต้อง" ใหม่ได้เลย (ชื่อต้องตรงกับช่องผู้ดูแล/เซลส์ในแอป)`
        }
      } catch { /* ตรวจไม่ได้ก็ไม่เป็นไร */ }
    } else if (cmd.type === 'report') {
      // เฉพาะเจ้าของ (ปลายทางรายงานประจำวัน) เท่านั้น — คนอื่นพิมพ์มาไม่ตอบ
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (!owner) {
        await writeLineTarget(env, accessToken, userId)
        reply = '✅ ลงทะเบียนรับรายงานประจำวัน LAMOM ONE เรียบร้อยแล้วครับ (พิมพ์ "สรุป" อีกครั้งเพื่อดูรายงานตอนนี้)'
      } else if (owner === userId) {
        try { reply = clipLine(await buildReportText(env, accessToken)) } catch { reply = '⚠️ ดึงรายงานไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) {
        // (v1.0.1883) เซลส์พิมพ์ "สรุป" เคยเงียบ → บอกคำสั่งของตัวเอง + ปุ่มกด
        reply = 'ℹ️ รายงานภาพรวมทั้งร้านส่งให้เจ้าของ — ของคุณพิมพ์:\n• ยอด — ยอด/ค่าคอมเดือนนี้\n• งาน — งานค้างวันนี้\n• คำขอของฉัน — ลา/เบิก/ส่วนลดที่ขอไป'
        replyQuick = ['ยอด', 'งาน', 'คำขอของฉัน']
      } else otherMessage = true
    } else if (cmd.type === 'find' || cmd.type === 'help') {
      // เฉพาะเซลส์ที่ลงทะเบียน/เจ้าของ — ข้อมูลลูกค้าไม่ตอบให้คนนอก
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        if (cmd.type === 'help') { reply = lineHelpFor(!!owner && owner === userId); replyQuick = owner && owner === userId ? ['รออนุมัติ', ...REPORT_QUICK.morning] : REPORT_QUICK.seller }
        else {
          try {
            const [customers, followups, bookings] = await Promise.all([
              runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'stage', 'assignedTo', 'interestedModel', 'interestedVariant', 'temperature', 'isLost', 'lostReason', 'lastContactAt', 'bookingId', 'interestedColor', 'budget', 'occupation', 'monthlyIncome', 'birthDate', 'idExpiry', 'email', 'address', 'source', 'notes', 'deleted']),
              runQuery(env, accessToken, 'followups', null, null, 5000, ['dueDate', 'status', 'customerId', 'deleted'], ['status', 'pending']),
              // (v1.0.1583) ใบจองของลูกค้าที่เจอ → ถึงขั้นไหนแล้ว + ขั้นเตรียมส่งมอบ
              runQuery(env, accessToken, 'bookings', null, null, 5000, [...new Set([...PREP_BOOKING_FIELDS, ...JOURNEY_STEPS.map(x => x.f), 'finStatus', 'financeCo', 'bookingNo', 'submitDate', 'approveDate', 'lastHandoff', 'ccUrgent', 'bookingDeposit', 'rightsOnly', 'paymentVerifyStatus', 'payReject', 'paymentVerifyRequestedAt', 'paymentVerifiedAt', 'paymentSlip', 'paidSlips', 'price', 'down', 'financeAmount', 'sale', 'customerId', 'bookingDate', ...CUST_ASK_FIELDS])]).catch(() => []),
            ])
            // นโยบายการมองเห็นเดียวกับในแอป: เซลส์เห็นเฉพาะลูกค้าที่ตัวเองดูแล — เจ้าของเห็นทั้งหมด
            const isOwner = owner && owner === userId
            const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
            // (v1.0.2867) ถามเจาะเรื่องเดียว: ชื่อต้นตรงเป๊ะคนเดียว → คนนั้น · หลายคน → ตอบคนละบรรทัด
            if (cmd.ask) {
              const all = matchCustomers(mine, cmd.q), exact = all.filter(c => String(c.firstName || '').trim() === cmd.q)
              if (all.length > 1 && exact.length === 1) cmd.q = custFullName(exact[0])
              const many = matchCustomers(mine, cmd.q)
              if (many.length > 1 && !['quote', 'insurance', 'notes', 'docs', 'old', 'td', 'visits', 'service', 'svclast', 'rival', 'why', 'paytype'].includes(cmd.ask)) cmd.askMany = many.slice(0, 5).map(c => `• ${custFullName(c)}: ${custAskLine(cmd.ask, { c, b: latestBookingOf(c, bookings), today: todayBangkok() })}`).join('\n')
            }
            // (v1.0.3245) "สมพรรถมาหรือยัง" — ไม่มีแฟ้มลูกค้า แต่มีใบจอง (จาก Sheet) → ตอบจากใบจองแทน "ไม่พบลูกค้า"
            if (!cmd.askMany && cmd.ask === 'delivery' && !matchCustomers(mine, cmd.q).length) {
              const key = String(cmd.q || '').replace(/\s+/g, '')
              const bs = (bookings || []).filter(b => b && !b.deleted && key.length >= 2 && String(b.custName || b.customerName || '').replace(/\s+/g, '').includes(key) && (isOwner || normSalesName(b.salesName || b.salesPerson) === normSalesName(me?.name)))
              if (bs.length) cmd.askMany = bs.slice(0, 5).map(b => { const n = String(b.custName || b.customerName).trim(); return `• ${n}: ${custAskLine('delivery', { c: { firstName: n }, b, today: todayBangkok() })}` }).join('\n')
            }
            reply = cmd.askMany || findCustomersText(mine, followups, cmd.q, todayBangkok(), bookings)
            // (v1.0.1858) เจอคนเดียว → ต่อท้ายโน้ตล่าสุด 2 รายการ (จดจาก LINE/LAMI/แอป) ให้เห็นก่อนโทร
            try {
              const one = matchCustomers(mine, cmd.q)
              if (one.length === 1) {
                let askQuotes = null, askDocs = [], askTrade = '', askRival = ''
                const notes = await runQuery(env, accessToken, 'customer_notes', null, null, 50, ['text', 'time', 'staff', 'deleted'], ['customerId', one[0].id]).catch(() => [])
                const nl = lastNotesText(notes)
                if (nl) reply = clipLine(reply + '\n' + nl)
                // (v1.0.1929) ใบเสนอราคาล่าสุด + คำขอส่วนลด (ลีด/Prospect) ของลูกค้าคนนี้
                const c1 = one[0], open1 = !c1.isLost && ['lead', 'pp'].includes(c1.stage)
                // (v1.0.2086) สี/งบ/อาชีพที่บันทึกไว้
                { const pl = custPrefLine(c1); if (pl) reply = clipLine(reply + '\n' + pl) }
                // (v1.0.2113) รถเทิร์นของลูกค้า
                let tiTip1 = ''
                try { const tiRows = await runQuery(env, accessToken, 'trade_ins', null, null, 1000, ['customer', 'customerId', 'oldCar', 'offerPrice', 'outstandingLoan', 'status', 'date', 'deleted']); tiTip1 = tradeInTip(tiRows, c1); const tl = askTrade = tradeInLine(tiRows, c1); if (tl) reply = clipLine(reply + '\n' + tl) } catch {}
                // (v1.0.2538) 💸 เงินจองของใบจองล่าสุด: การเงินยืนยันยัง
                try { const bk1 = latestBookingOf(c1, bookings); const dl = depositLine(bk1, { asked: !!cmd.pay }); if (dl) reply = clipLine(cmd.pay ? dl + '\n' + reply : reply + '\n' + dl) } catch {}
                // (v1.0.2514) 🥊 ลูกค้าเคยเอาใบเสนอราคาร้านอื่นมา (AI อ่านเก็บในแฟ้ม) → เห็นตัวเลขคู่แข่งก่อนโทร
                try {
                  const aiDocs = await runQuery(env, accessToken, 'ai_documents', 'createdAt', 'DESCENDING', 300, ['category', 'status', 'rival', 'savedTo', 'customerName', 'createdAt', 'deleted', 'title'])
                  const rd = rivalForCustomer(aiDocs, { customerId: c1.id, name: custFullName(c1), today: todayBangkok() }); if (rd) { askRival = rivalLine(rd.rival); reply = clipLine(reply + '\n' + askRival) }
                  if (cmd.pay) { const wl = waitSlipLine(aiDocs, c1); if (wl) reply = clipLine(wl + '\n' + reply) } // (v1.0.2942) สลิปมาก่อนใบจอง
                  // (v1.0.2543) 📂 เอกสารที่ลูกค้าคนนี้ส่งมาแล้ว (AI อ่านเก็บในแฟ้ม)
                  const had = askDocs = customerDocsHad(aiDocs, c1.id, 5); if (had.length) reply = clipLine(reply + '\n📂 เอกสารที่ได้แล้ว: ' + had.map(x => `${x.icon} ${x.what}`).join(' · '))
                } catch {}
                // (v1.0.2874) 🚨 เรื่องร้องเรียนที่ยังไม่ปิด
                try { const ol = openComplaintLine(await runQuery(env, accessToken, 'complaints', 'createdAt', 'DESCENDING', 300, ['customerId', 'phone', 'subject', 'status', 'deleted']).catch(() => []), c1); if (ol) reply = clipLine(reply + '\n' + ol) } catch {}
                // (v1.0.2747) ⭐ ความพึงพอใจล่าสุด (คะแนนต่ำ = ดูแลเป็นพิเศษ)
                try { const cl = csatCustomerLine(csatOfCustomer(await runQuery(env, accessToken, 'csat', null, null, 1000, ['customerId', 'phone', 'csat', 'nps', 'comment', 'date', 'deleted']).catch(() => []), c1), dmy); if (cl) reply = clipLine(reply + '\n' + cl) } catch {}
                // (v1.0.2101) สถานะใบยื่นไฟแนนซ์ + เอกสารที่ยังขาด
                let fa1 = null
                try { const fa = pickFinApp(await runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'documents', 'occupation', 'bank', 'submittedDate', 'bookingId', 'deleted']), c1, { withRejected: true }); fa1 = fa; const fl = finAppLine(fa); if (fl) reply = clipLine(reply + '\n' + fl) } catch {}
                const QF = ['status', 'vehicleLabel', 'createdDate', 'rejectReason', 'bookingId', 'deleted', 'customerId', 'phone', 'customerName', 'finalPrice', 'downPayment', 'monthlyPayment', 'payType', 'term', 'sentDate', 'validUntil', 'promoUntil', 'shareViews', 'shareLastViewAt', 'shareReply', 'discount', 'accessories']
                const [qsId, ng1, qsRecent] = await Promise.all([
                  runQuery(env, accessToken, 'quotations', null, null, 20, QF, ['customerId', c1.id]).catch(() => []),
                  open1 || cmd.ask === 'discreq' || cmd.ask === 'why' ? runQuery(env, accessToken, 'price_negotiations', null, null, 500, ['customer', 'customerId', 'phone', 'model', 'discount', 'status', 'sales', 'date', 'deleted']).catch(() => []) : [],
                  // (v1.0.1955) ใบที่ออกจาก LINE โดยไม่ได้ผูกรหัสลูกค้า → จับด้วยเบอร์ (เหมือนหน้าลูกค้า)
                  c1.phone ? runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 300, QF).catch(() => []) : [],
                ])
                const qs1 = quotesByCustomer([...(qsId || []), ...(qsRecent || [])])(c1)
                const ng = open1 || cmd.ask === 'discreq' || cmd.ask === 'why' ? latestNegFor(ng1, c1, todayBangkok()) : null
                const tip = negQuoteTip(ng, qs1, c1)
                // (v1.0.2162) 🧭 เส้นทางการขาย (ลีด/Prospect) — ข้อมูลเดียวกับรายละเอียดลูกค้าในแอป
                let jt = ''
                if (open1) { try { const tds = await runQuery(env, accessToken, 'test_drives', null, null, 1000, ['customerId', 'customerName', 'phone', 'status', 'deleted']).catch(() => []); jt = journeyText(c1, { testDrives: tds, quotes: qs1, finApps: fa1 ? [fa1] : [] }) } catch { jt = '' } }
                askQuotes = qs1
                const extra = [jt, cmd.ask === 'quote' ? '' : quoteStatusLine(qs1), negLine(ng), tip ? '💡 ' + tip : '', finNextTip(c1, fa1, qs1), tiTip1].filter(Boolean).join('\n')
                if (extra) reply = clipLine(reply + '\n' + extra)
                if (cmd.ask) { // (v1.0.2867) คำตอบตรงคำถามขึ้นบรรทัดแรก
                  const p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
                  const policies = cmd.ask === 'insurance' ? (await loadInsurance(env, accessToken)).filter(p => p && ((p.customerId && p.customerId === c1.id) || (p9(p.phone).length === 9 && p9(p.phone) === p9(c1.phone)))) : null
                  const drives = cmd.ask === 'td' || cmd.ask === 'why' ? drivesOf(await runQuery(env, accessToken, 'test_drives', null, null, 3000, ['customerId', 'customerName', 'phone', 'model', 'date', 'time', 'status', 'result', 'deleted']).catch(() => []), c1) : null
                  const visits = cmd.ask === 'visits' ? visitsOf(Object.fromEntries(await Promise.all([['appts', 'appointments', ['date', 'time', 'status', 'custName', 'purpose']], ['walkins', 'walk_ins', ['name', 'visitTime', 'interestedIn']], ['drives', 'test_drives', ['customerName', 'date', 'time', 'status', 'model']]].map(async ([k, col, f]) => [k, await runQuery(env, accessToken, col, null, null, 3000, ['customerId', 'phone', 'deleted', ...f]).catch(() => [])]))), c1) : null // (v1.0.2987)
                  const appts = cmd.ask === 'service' || cmd.ask === 'svclast' ? await runQuery(env, accessToken, 'service_appointments', null, null, 3000, ['date', 'time', 'status', 'custName', 'customerId', 'phone', 'type', 'plate', 'deleted']).catch(() => []) : null
                  const matchText = cmd.ask === 'match' ? carMatchLine({ c: c1, b: latestBookingOf(c1, bookings), data: await carMatchData(env, accessToken) }) : ''
                  const al = custAskLine(cmd.ask, { matchText, visits, drives, appts, rivalText: askRival, neg: ng, reminders: cmd.ask === 'service' || cmd.ask === 'svclast' ? await runQuery(env, accessToken, 'service_reminders', null, null, 3000, ['phone', 'plate', 'detail', 'dueDate', 'booked', 'bookedDate', 'bookedTime', 'contacted', 'deleted']).catch(() => []) : null, c: c1, b: latestBookingOf(c1, bookings), quotes: askQuotes, policies, notes, docs: askDocs, tradeLine: askTrade, today: todayBangkok() })
                  if (al) reply = clipLine(al + '\n\n' + reply)
                }
              }
            } catch {}
          } catch { reply = '⚠️ ค้นหาไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
        }
      } else otherMessage = true
    } else if (cmd.type === 'plan') {
      // นัดติดตามลูกค้าผ่าน LINE — สิทธิ์เดียวกับ "โทรแล้ว" (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน) ต้องเจอรายเดียว
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        const today = todayBangkok()
        const due = parseThaiDue(cmd.when, today)
        if (!due) reply = `⚠️ ไม่เข้าใจวันนัด "${cmd.when}" — ใช้ได้เช่น พรุ่งนี้ / มะรืน / เสาร์นี้ / จันทร์หน้า / 3วัน / 28/10 / 28/10/69`
        else if (due < today) reply = '⚠️ วันนัดผ่านไปแล้ว ลองใหม่อีกครั้งครับ'
        else {
          try {
            const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'interestedModel', 'interestedVariant', 'companyId', 'isLost', 'lostReason', 'deleted'])
            const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
            const t = pickTouchTarget(mine, cmd.q)
            // (v1.0.2913) "นัดมานะกับสมชายพรุ่งนี้ 10 โมง" → นัดให้ครบทุกคน
            const names = t.customer ? [] : String(cmd.q).split(/\s*(?:กับ|และ|,)\s*/).filter(Boolean), group = names.length > 1 ? names.map(n => pickTouchTarget(mine, n).customer) : []
            if (group.length && group.every(Boolean)) {
              const done = []
              for (const c of group) {
                const fields = buildPlannedFollowupFields(c, { dueDate: due, salesperson: String(c.assignedTo || '').trim() || me?.name || '', now: new Date().toISOString(), time: cmd.time || '' })
                const r = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/followups`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) }).catch(() => null)
                done.push(`${r?.ok ? '✅' : '⚠️ ไม่สำเร็จ'} ${custFullName(c)}`)
              }
              reply = `📅 นัดติดตาม ${group.length} คน วันที่ ${formatThaiDate(due)}${cmd.time ? ` เวลา ${cmd.time} น.` : ''}\n${done.join('\n')}`
            } else if (t.customer) {
              const fields = buildPlannedFollowupFields(t.customer, { dueDate: due, salesperson: String(t.customer.assignedTo || '').trim() || me?.name || '', now: new Date().toISOString(), time: cmd.time || '' })
              const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/followups`, {
                method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
              }).catch(() => null)
              reply = res?.ok ? `📅 นัดติดตาม ${custFullName(t.customer)} วันที่ ${formatThaiDate(due)}${cmd.time ? ` เวลา ${cmd.time} น.` : ''} แล้วครับ` : '⚠️ บันทึกนัดไม่สำเร็จ ลองใหม่อีกครั้งครับ'
            } else reply = t.reply.replace('"โทรแล้ว 0812345678"', '"นัด 0812345678 พรุ่งนี้"')
          } catch { reply = '⚠️ บันทึกนัดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
        }
      } else otherMessage = true
    } else if (cmd.type === 'note') {
      // (v1.0.1858) จดโน้ตลงลูกค้าของตัวเอง (เจ้าของ: ทุกคน) — ชื่อ 1 คำ ไม่พอ ลอง 2 คำ (ชื่อ+นามสกุล)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'companyId', 'interestedModel', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const hit = pickNoteTarget(mine, cmd.words)
          if (!hit.customer) reply = hit.reply || `🔍 ไม่พบลูกค้า "${cmd.words[0]}" (ค้นเฉพาะลูกค้าที่คุณดูแล)`
          else {
            const c = hit.customer
            const rec = { customerId: c.id, customer: custFullName(c), type: 'internal', text: hit.text.slice(0, 1000), staff: me?.name || 'เจ้าของ', time: new Date().toISOString(), pinned: false, via: 'line', companyId: c.companyId || null }
            const fields = Object.fromEntries(Object.entries(rec).map(([k, x]) => [k, toFsValue(x)]))
            const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customer_notes`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) }).catch(() => null)
            const tip = storyTip(hit.text, { first: String(c.firstName || '').trim().split(/\s+/)[0], model: c.interestedModel }) // (v1.0.2914)
            reply = res?.ok ? `📝 จดไว้ที่ ${rec.customer} แล้ว: "${rec.text.length > 80 ? rec.text.slice(0, 80) + '…' : rec.text}"\n${tip || 'ดูในไทม์ไลน์ลูกค้า · ค้นทีหลังได้ เช่น ถาม LAMI "ลูกค้าที่จดไว้ว่า…"'}` : '⚠️ บันทึกโน้ตไม่สำเร็จ ลองใหม่อีกครั้งครับ'
          }
        } catch { reply = '⚠️ บันทึกโน้ตไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'apptarrive') {
      // (v1.0.1869) ลูกค้ามาถึง/ไม่มาตามนัดโชว์รูม — เซลส์: นัดของตัวเอง · เจ้าของ: ทุกนัด
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineApptArrive(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่ หรือกดในหน้า นัดหมายโชว์รูม' }
      } else otherMessage = true
    } else if (cmd.type === 'tdresult') {
      // (v1.0.1864) บันทึกผลทดลองขับ 0–7 วันที่แล้ว — เซลส์: ของตัวเอง · เจ้าของ: ทุกคัน
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        if (cmd.bad) reply = TD_RESULT_HELP
        else try { reply = await lineTdResult(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ บันทึกผลไม่สำเร็จ ลองใหม่ หรือบันทึกที่หน้า Test Drive' }
      } else otherMessage = true
    } else if (cmd.type === 'quotecreate') {
      // (v1.0.1898) ออกใบเสนอราคา (ร่าง) — เซลส์: ลูกค้าของตัวเอง/ชื่อใหม่ · เจ้าของ: ทุกคน
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        if (cmd.bad) reply = QUOTE_CREATE_HELP
        else try { reply = await lineCreateQuote(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ ออกใบเสนอราคาไม่สำเร็จ ลองใหม่ หรือทำในหน้า ใบเสนอราคา' }
      } else otherMessage = true
    } else if (cmd.type === 'wishok') {
      // (v1.0.2572) ใช้วันที่ลูกค้าเลือกจากลิงก์เป็นวันส่งมอบ — เซลส์: ใบของตัวเอง · เจ้าของ: ทุกใบ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineWishOk(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง หรือเปิดใบจองในแอป' }
      } else otherMessage = true
    } else if (cmd.type === 'tdlink') {
      // (v1.0.2617) ลิงก์ยืนยันนัดทดลองขับ — เซลส์: นัดของตัวเอง · เจ้าของ: ทุกนัด
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineTdLink(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง' }
      } else otherMessage = true
    } else if (cmd.type === 'dlvset') {
      // (v1.0.2928) ลงวันส่งมอบในใบจอง — เซลส์: ใบจองของตัวเอง · เจ้าของ: ทุกใบ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          reply = await lineDeliverySet(env, accessToken, cmd, isOwner ? '' : me.name)
          if (cmd.story && /^🔍 ไม่พบ/.test(reply)) reply = (await lineNameNote(env, accessToken, String(ev.message?.text || '').trim(), isOwner ? '' : me.name, me?.name || 'เจ้าของ')) || reply // (v1.0.2934) ยังไม่มีใบจอง = จดโน้ต + นัดตาม
        } catch { reply = '⚠️ ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง' }
      } else otherMessage = true
    } else if (cmd.type === 'svcset') {
      // (v1.0.2934) ลงนัดเข้าศูนย์ให้ลูกค้า — เซลส์: ลูกค้าของตัวเอง · เจ้าของ: ทุกคน
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineServiceSet(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง' }
      } else otherMessage = true
    } else if (cmd.type === 'dlvmsg') {
      // (v1.0.2594) ข้อความยืนยันนัดรับรถ + สิ่งที่ต้องเตรียม — สิทธิ์เดียวกับลิงก์ติดตามรถ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineDeliveryMsg(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง' }
      } else otherMessage = true
    } else if (cmd.type === 'tracklink') {
      // (v1.0.2553) ลิงก์ติดตามรถ — เซลส์: ใบจองของตัวเอง · เจ้าของ: ทุกใบ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineTrackLink(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง หรือเปิดใบจองในแอปกด 🔗 ลิงก์ติดตามรถ' }
      } else otherMessage = true
    } else if (cmd.type === 'quotelink' || cmd.type === 'quoteviews') {
      // (v1.0.2546) เซลส์: ใบของตัวเอง · เจ้าของ: ทุกใบ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = cmd.type === 'quotelink' ? await lineQuoteLink(env, accessToken, cmd, isOwner ? '' : me.name) : await lineQuoteViews(env, accessToken, isOwner ? '' : me.name, cmd.unseen) } catch { reply = '⚠️ ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง หรือเปิดหน้า ใบเสนอราคา ในแอป' }
      } else otherMessage = true
    } else if (cmd.type === 'quoteresult') {
      // (v1.0.1895) ผลใบเสนอราคา — เซลส์: ใบของตัวเอง · เจ้าของ: ทุกใบ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          reply = await lineQuoteResult(env, accessToken, cmd, isOwner ? '' : me.name)
          // (v1.0.2869) "วิภาตกลงแล้ว" แต่ไม่มีใบเสนอที่เปิดอยู่ → จดโน้ตไว้ในแฟ้มลูกค้าให้เลย ไม่ต้องพิมพ์ซ้ำ
          if (cmd.nameFirst && cmd.act === 'accept' && /^🔍/.test(reply)) { const nt = await lineNameNote(env, accessToken, ev.message.text, isOwner ? '' : me.name, isOwner ? 'เจ้าของ' : me.name, /ไม่ใช่รุ่นที่บอก/.test(reply) ? factsIn(String(cmd.note).replace(/จอง/, 'เอา ')) : null).catch(() => ''); if (/^📝/.test(nt)) reply = `${nt}\nℹ️ ${/ไม่ใช่รุ่นที่บอก/.test(reply) ? reply.replace(/^🔍 /, '') : 'ลูกค้าคนนี้ไม่มีใบเสนอราคาที่เปิดอยู่'}` }
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่ หรือกดในหน้า ใบเสนอราคา' }
      } else otherMessage = true
    } else if (cmd.type === 'apptchange') {
      // (v1.0.1841) เลื่อน/ยกเลิกนัดที่ยังไม่ถึง (ทดลองขับ + นัดโชว์รูม) — เซลส์: นัดของตัวเอง · เจ้าของ: ทุกนัด
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineChangeAppt(env, accessToken, cmd, isOwner ? '' : me.name) } catch { reply = '⚠️ แก้นัดไม่สำเร็จ ลองใหม่ หรือแก้ในแอป' }
      } else otherMessage = true
    } else if (cmd.type === 'tdbook') {
      // (v1.0.1832) นัดทดลองขับให้ลูกค้าของตัวเอง (เจ้าของ: ทุกคน) → test_drives เหมือนหน้า Test Drive · เวลาซ้อนกัน = ไม่บันทึก
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        reply = await lineTdBook(env, accessToken, cmd, me, isOwner)
      } else otherMessage = true
    } else if (cmd.type === 'callbatch') {
      // (v1.0.2048) สิทธิ์เดียวกับ "โทรแล้ว" — ทำทีละบรรทัด ตอบรวมข้อความเดียว
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineCallBatch(env, accessToken, cmd.items, isOwner ? '' : me?.name, me?.name || 'เจ้าของ') } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'reassign') {
      // (v1.0.2051) เจ้าของเท่านั้น — ย้ายผู้ดูแลลูกค้า + นัดค้างย้ายตาม
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try { reply = await lineReassign(env, accessToken, cmd) } catch { reply = '⚠️ ย้ายไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = '👤 การย้ายลูกค้าให้เซลส์คนอื่นทำได้เฉพาะเจ้าของ — แจ้งเจ้าของ หรือย้ายในหน้าลูกค้าของแอป (ถ้ามีสิทธิ์) ครับ'
      else otherMessage = true
    } else if (cmd.type === 'setphone') {
      // (v1.0.2063) สิทธิ์เดียวกับ "โทรแล้ว" — เบอร์ซ้ำกับลูกค้าคนอื่น = ไม่เปลี่ยน (บอกว่าเป็นของใคร)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineSetPhone(env, accessToken, cmd, isOwner ? '' : me?.name) } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'touch') {
      // บันทึก "ติดต่อลูกค้าแล้ว" — เฉพาะเซลส์ที่ลงทะเบียน (ลูกค้าของตัวเอง) / เจ้าของ (ทุกคน) ต้องเจอลูกค้ารายเดียวเท่านั้น
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'isLost', 'firstContactAt', 'interestedModel', 'interestedVariant', 'companyId', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          let t = pickTouchTarget(mine, cmd.q)
          // "ทักแล้ว วิภา ส่งรูปให้" — คำที่สองไม่ใช่นามสกุล → ใช้คำแรกเป็นชื่อ ที่เหลือเป็นโน้ต
          if (!t.customer && /\s/.test(cmd.q) && !matchCustomers(mine, cmd.q).length) {
            const [a, ...b] = cmd.q.split(/\s+/); const t2 = pickTouchTarget(mine, a)
            if (t2.customer) { t = t2; cmd.note = [b.join(' '), cmd.note].filter(Boolean).join(' '); cmd.q = a }
          }
          if (t.customer) {
            const ok = await patchCustomerContact(env, accessToken, t.customer, new Date().toISOString())
            reply = !ok ? '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
              : (cmd.note || cmd.model || cmd.when) ? await lineCallResult(env, accessToken, t.customer, cmd, me?.name || 'เจ้าของ')
              // (v1.0.2029) "โทรแล้ว วิภา" เฉยๆ ก็นับเป็นสายที่โทร (comm_logs) + ปิดนัดที่ถึงกำหนด
              : ((await lineCallResult(env, accessToken, t.customer, cmd, me?.name || 'เจ้าของ').catch(() => '')) || `✅ บันทึกผลโทร ${custFullName(t.customer)} แล้วครับ`).replace(/^✅ บันทึกผล(?:โทร|ทัก LINE) /, '✅ บันทึกว่าติดต่อ ') + `\n💡 ครั้งหน้าพิมพ์ผลต่อท้ายได้: "โทรแล้ว ${String(t.customer.firstName || cmd.q).split(/\s+/)[0]} สนใจ S07 นัดพรุ่งนี้ บ่าย 2"`
            // (v1.0.2061) "โทรแล้ว วิภา สนใจ S07 ทดลองขับเสาร์นี้ 10 โมง" → ลงนัดทดลองขับ/นัดโชว์รูมให้ด้วยในข้อความเดียว
            if (ok) { const td = tdBookFromNote(cmd.note, t.customer.phone || cmd.q)
              if (td) { const r2 = await lineTdBook(env, accessToken, td, me, isOwner).catch(() => ''); if (r2) reply = reply.replace(/\n💡 ยังไม่มีนัดครั้งถัดไป[^\n]*/, '') + '\n\n' + r2 } }
          } else reply = t.reply
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'teambrief') {
      // (v1.0.2017) เจ้าของเท่านั้น (เห็นทั้งโชว์รูม) — เซลส์ได้คำแนะนำให้ใช้ "งาน"
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try { reply = await lineTeamBrief(env, accessToken) } catch { reply = '⚠️ ดึงข้อมูลทีมไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = '👥 ภาพรวมทีมดูได้เฉพาะเจ้าของ — งานของคุณพิมพ์ "งาน" ได้เลยครับ'
      else otherMessage = true
    } else if (cmd.type === 'custfacts') {
      // (v1.0.2912) "มานะสนใจ S05 สีขาว งบ 8 แสน โทรกลับพรุ่งนี้" → เก็บครบทุกเรื่องในครั้งเดียว · สิทธิ์เดียวกับ "โทรแล้ว"
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          reply = await lineNameNote(env, accessToken, `${cmd.q} ${cmd.rest}`, isOwner ? '' : me.name, isOwner ? 'เจ้าของ' : me.name, cmd.facts)
          if (!reply) {
            const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'isLost', 'deleted'])
            const t = pickTouchTarget(isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name)), cmd.q)
            reply = (t.reply || `🔍 ไม่พบลูกค้าชื่อ "${cmd.q}"`) + (/ไม่พบ/.test(t.reply || 'ไม่พบ') ? `\n➕ ลูกค้าใหม่พิมพ์: ลีดใหม่ ${cmd.q} 08xxxxxxxx${cmd.facts.model ? ' สนใจ ' + cmd.facts.model : ''}` : '')
          }
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'interest') {
      // (v1.0.1997) ตั้งรุ่นที่สนใจ — สิทธิ์เดียวกับ "โทรแล้ว" (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const [customers, catalog] = await Promise.all([
            runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'interestedModel', 'interestedVariant', 'interestedColor', 'companyId', 'isLost', 'lostReason', 'deleted']),
            lineCatalog(env, accessToken)])
          const car = splitInterest(cmd.model, catalog), model = car?.model
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = model ? pickTouchTarget(mine, cmd.q) : null
          if (!model) reply = `🔍 ไม่พบรุ่น "${cmd.model}" ในรายการรถ — พิมพ์แบบนี้: ${cmd.q}สนใจ S07`
          else if (!t.customer) reply = t.reply.replace('"โทรแล้ว 0812345678"', `"0812345678 สนใจ ${model}"`)
          else {
            reply = await lineSetInterest(env, accessToken, t.customer, model, me?.name || 'เจ้าของ', car.variant, { also: cmd.also })
            // (v1.0.2084) "วิภาสนใจ S07 สีขาว" → สีด้วย
            if (cmd.color) reply = reply.split('\n')[0] + '\n' + (await lineSetPref(env, accessToken, t.customer, { color: cmd.color }, me?.name || 'เจ้าของ')).split('\n')[0]
          }
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'findocsgot') {
      // (v1.0.2079) ติ๊กเอกสารไฟแนนซ์ที่ได้แล้ว / ถามว่าขาดอะไร — สิทธิ์เดียวกับ "โทรแล้ว" (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'occupation', 'idExpiry', 'companyId', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply
          else reply = await lineFinDocsGot(env, accessToken, t.customer, cmd)
        } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'tradeinadd') {
      // (v1.0.2083) รถเทิร์นของลูกค้า — สิทธิ์เดียวกับ "โทรแล้ว" (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'companyId', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply.replace('"โทรแล้ว 0812345678"', '"0812345678 มีรถเทิร์น ซิตี้ 2018"')
          else reply = await lineTradeInAdd(env, accessToken, t.customer, cmd, me?.name || 'เจ้าของ')
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'tradeinresult') {
      // (v1.0.2115) ลูกค้าตอบราคารับเทิร์น — สิทธิ์เดียวกับ "โทรแล้ว"
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'companyId', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          reply = !t.customer ? t.reply : await lineTradeInResult(env, accessToken, t.customer, cmd)
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'tradeinprice') {
      // (v1.0.2111) ราคารับเทิร์น — สิทธิ์เดียวกับ "โทรแล้ว"
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'companyId', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply
          else reply = await lineTradeInPrice(env, accessToken, t.customer, cmd, me?.name || 'เจ้าของ')
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'setpref') {
      // (v1.0.2084) สีที่อยากได้ / งบ — สิทธิ์เดียวกับ "โทรแล้ว"
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'interestedColor', 'budget', 'companyId', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply.replace('"โทรแล้ว 0812345678"', '"0812345678 อยากได้สีขาว"')
          else reply = await lineSetPref(env, accessToken, t.customer, cmd, me?.name || 'เจ้าของ')
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'promocust') {
      // (v1.0.2090) โปรสำหรับลูกค้าคนนี้ — สิทธิ์เดียวกับ "โทรแล้ว" (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'companyId', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply
          else {
            const c = t.customer, name = custFullName(c), first = greetFirst(name) || cmd.q
            const model = String(c.interestedModel || '').trim()
            if (!model) reply = `🤔 ยังไม่รู้ว่า ${name} สนใจรุ่นไหน — บอกก่อน: "${first}สนใจ S07" แล้วพิมพ์ "ส่งโปรให้${first}" อีกครั้ง\n💡 ดูโปรทั้งหมด: "โปร"`
            else {
              const rows = await runQuery(env, accessToken, 'sales_programs', null, null, 1000)
              const progs = rows.filter(r => r && !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id }))
              const r = promoAnswer({ programs: progs, spec: promoLineSpec(model), today: todayBangkok() })
              reply = clipLine(`👤 ${name} · สนใจ ${model}\n` + r.text) + (r.copy ? `${MSG_SPLIT}💬 ข้อความส่ง${first} (กดค้างที่กล่องถัดไป → คัดลอก)${MSG_SPLIT}สวัสดีครับคุณ${first} 😊 ${r.copy}` : '')
            }
          }
        } catch { reply = '⚠️ ดึงข้อมูลโปรไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'finapply') {
      // (v1.0.2098) เปิดใบยื่นไฟแนนซ์ — สิทธิ์เดียวกับ "โทรแล้ว" (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'occupation', 'monthlyIncome', 'idExpiry', 'companyId', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply
          else reply = await lineFinApply(env, accessToken, t.customer, cmd, me?.name || 'เจ้าของ')
        } catch { reply = '⚠️ เปิดใบยื่นไฟแนนซ์ไม่สำเร็จ ลองใหม่ หรือเปิดในแอปครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'setocc') {
      // (v1.0.2078) อาชีพ/รายได้ลูกค้า — สิทธิ์เดียวกับ "โทรแล้ว" (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'occupation', 'monthlyIncome', 'companyId', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply.replace('"โทรแล้ว 0812345678"', '"0812345678 เป็นเจ้าของกิจการ"')
          else reply = await lineSetOccupation(env, accessToken, t.customer, cmd, me?.name || 'เจ้าของ')
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'noanswer') {
      // (v1.0.1996) โทรไม่ติด — สิทธิ์เดียวกับ "โทรแล้ว" · บันทึก comm_logs (ขึ้นในรายการ "ลูกค้าที่ไม่รับสาย") + นัดโทรใหม่พรุ่งนี้ถ้ายังไม่มีนัดค้าง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'interestedModel', 'interestedVariant', 'companyId', 'isLost', 'lostReason', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply.replace('"โทรแล้ว 0812345678"', '"0812345678 ไม่รับสาย"')
          else reply = await lineNoAnswer(env, accessToken, t.customer, me?.name || 'เจ้าของ')
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'lost') {
      // บันทึกเสียดีล — สิทธิ์เดียวกับ "โทรแล้ว" ต้องเจอลูกค้ารายเดียว และต้องเป็น Lead/Prospect ที่ยังไม่เสียดีล
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        if (!cmd.q || !cmd.reason) reply = '⚠️ พิมพ์แบบนี้ครับ: เสียดีล 0812345678 ราคา\n(เหตุผลเช่น ราคา / ซื้อคู่แข่ง / ไฟแนนซ์ไม่ผ่าน / ยังไม่พร้อม / ติดต่อไม่ได้)'
        else {
          try {
            reply = await lineMarkLost(env, accessToken, cmd, isOwner ? '' : me?.name)
          } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
        }
      } else otherMessage = true
    } else if (cmd.type === 'temp') {
      // ตั้ง Hot/Warm/Cold — สิทธิ์เดียวกับ "โทรแล้ว" (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน) ต้องเจอรายเดียว
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'isLost', 'deleted'])
          const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          const t = pickTouchTarget(mine, cmd.q)
          if (!t.customer) reply = t.reply.replace('"โทรแล้ว 0812345678"', '"ร้อน 0812345678"')
          else {
            const nowIso = new Date().toISOString()
            const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customers/${encodeURIComponent(t.customer.id)}?updateMask.fieldPaths=temperature&updateMask.fieldPaths=updatedAt&currentDocument.exists=true`, {
              method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ fields: { temperature: { stringValue: cmd.temp }, updatedAt: { timestampValue: nowIso } } }),
            }).catch(() => null)
            const label = { hot: '🔴 Hot', warm: '🟡 Warm', cold: '🔵 Cold' }[cmd.temp]
            reply = res?.ok ? `✅ ตั้ง ${custFullName(t.customer)} เป็น ${label} แล้วครับ` : '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
          }
        } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'ops') {
      // (v1.0.1661) คำถามแบบ LAMI ที่ LINE คำนวณเองได้ — เจ้าของเห็นทั้งโชว์รูม เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      const def = LINE_OPS[cmd.kind]
      if (def && (isOwner || (me?.name && !def.ownerOnly))) {
        try {
          const cols = Object.keys(def.cols)
          const lists = await Promise.all(cols.map(c => (def.limit?.[c] ? runQuery(env, accessToken, c, 'createdAt', 'DESCENDING', def.limit[c], null) : runQuery(env, accessToken, c, null, null, 5000, null)).catch(() => [])))
          const raw = Object.fromEntries(cols.map((c, i) => [c, lists[i]]))
          ;(raw.bookings || []).forEach(cleanBookingDates)
          let mine = isOwner ? () => true : (r, who) => normSalesName(r?.[who]) === normSalesName(me.name)
          // (v1.0.1677) เจ้าของถามเจาะเซลส์ "ลูกค้าของวิภากี่คน" / "วิภามีลูกค้า hot ใครบ้าง" → เฉพาะของคนนั้น (เดิมได้ของทั้งโชว์รูม)
          let head = ''
          if (isOwner && !['apptday', 'custappt'].includes(cmd.kind)) {
            const names = Object.entries(def.cols).filter(([, who]) => who).flatMap(([c, who]) => (raw[c] || []).map(r => r?.[who]))
            const seller = names.length ? findSeller(cmd.q || '', names) : ''
            if (seller) { mine = (r, who) => normSalesName(r?.[who]) === normSalesName(seller); head = `👤 ${seller}\n` }
          }
          // (v1.0.1681) ถามชื่อคนที่ไม่ใช่เซลส์ ("ลูกค้าของ<ชื่อที่ไม่มี>") → ตอบแบบคำถามที่ไม่เข้าใจ ไม่ใช่ตอบของทั้งร้าน
          if (cmd.spec?.who && isOwner && !head && !['apptday', 'custappt'].includes(cmd.kind)) throw Object.assign(new Error('noseller'), { noseller: true })
          if (cmd.spec?.who && !isOwner && !['apptday', 'custappt'].includes(cmd.kind) && !findSeller(cmd.q || '', [me.name])) throw Object.assign(new Error('locked'), { locked: true })
          if (def.catalog) raw.catalog = await lineCatalog(env, accessToken).catch(() => [])
          const ans = lineOpsAnswer(cmd.kind, cmd.spec || {}, raw, todayBangkok(), mine, cmd.q || '')
          reply = clipLine(ans ? head + ans : 'ℹ️ ยังไม่มีข้อมูลสำหรับคำถามนี้ครับ')
        } catch (e) { if (e?.noseller) { cmd.type = 'none'; otherMessage = true } else if (e?.locked) { reply = '🔒 ดูได้เฉพาะของตัวเองครับ' } else { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' } }
      } else if (def && me?.name && def.ownerOnly) reply = '🔒 คำถามนี้ดูได้เฉพาะเจ้าของ/ผู้จัดการครับ'
      else otherMessage = true
    } else if (cmd.type === 'period') {
      // (v1.0.1659) "ปีนี้ส่งมอบไปแล้วกี่คัน" / "ยอดไตรมาสนี้" / "ยอดปีที่แล้ว" — สูตรเดียวกับ LAMI · เจ้าของเห็นทั้งโชว์รูม เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, [...DLVFC_BOOKING_FIELDS, 'colorOut', 'color', 'totalIncome', 'com70', 'comFinance'])).filter(b => !b.deleted)
          // (v1.0.1669) เจ้าของถามยอดของเซลส์รายคน "วิภาส่งมอบปีนี้กี่คัน" → เฉพาะคนนั้น (เดิมได้ยอดทั้งโชว์รูม)
          const seller = isOwner ? findSeller(cmd.q || '', rows.map(b => b.salesName)) : ''
          const mine = seller ? rows.filter(b => normSalesName(b.salesName) === normSalesName(seller)) : isOwner ? rows : rows.filter(b => normSalesName(b.salesName) === normSalesName(me.name))
          const s = periodStats({ bookings: mine, today: todayBangkok(), period: cmd.period, prev: !!cmd.prev })
          // (v1.0.2431) ยอดทั้งปีของทั้งโชว์รูม → ต่อท้ายด้วยเป้าทั้งปี (sales_budgets units[12]) ถ้าตั้งไว้
          let goal = ''
          if (cmd.period === 'year' && isOwner && !seller) {
            const y = Number(todayBangkok().slice(0, 4)) - (cmd.prev ? 1 : 0)
            const docs = await runQuery(env, accessToken, 'sales_budgets', null, null, 50, ['year', 'units', 'deleted']).catch(() => [])
            const tp = yearTargetProgress(docs.find(d => Number(d.year) === y && !d.deleted), { span: s.perMonth.length, delivered: s.delivered, today: cmd.prev ? '' : todayBangkok() })
            if (tp) goal = `\n🎯 เป้าปี ${y + 543}: ส่งมอบ ${tp.done}/${tp.total} คัน (${tp.pct}%)${tp.done >= tp.total ? ' — ถึงเป้าแล้ว 🎉' : cmd.prev ? ` — ขาด ${tp.left} คัน` : tp.ahead >= 0 ? ` — นำแผน ${tp.ahead} คัน` : ` — ตามหลังแผน ${-tp.ahead} คัน (แผนถึงวันนี้ ${tp.toDate})`}`
          }
          reply = clipLine(periodBriefText(s, { scope: seller ? `👤 ${seller}` : isOwner ? 'ทั้งโชว์รูม' : 'ของคุณ', best: !!cmd.best, who: !seller && isWhoTop(cmd.q) }) + goal)
        } catch { reply = '⚠️ ดึงยอดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'mystats') {
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try {
          const { data, today } = await buildMorningData(env, accessToken)
          const goals = await readSalesGoals(env, accessToken, today.slice(0, 7))
          reply = myStatsText(data, me.name, today, sellerGoal(data, goals, me.name, today))
        } catch { reply = '⚠️ ดึงยอดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((env.LINE_TARGET_ID || await readLineTarget(env, accessToken)) === userId) {
        // (v1.0.1637) เจ้าของ (ไม่ได้ลงทะเบียนเป็นเซลส์) พิมพ์ "ยอด" → ยอดทั้งโชว์รูม + อันดับเซลส์ (เหมือน "ยอดทีม")
        try { reply = await teamBoardReply(env, accessToken) } catch { reply = '⚠️ ดึงยอดเดือนนี้ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'taxdue' || cmd.type === 'annualleft' || cmd.type === 'hrdue') {
      // (v1.0.3007) ข้อมูลบริษัท/พนักงาน — เฉพาะเจ้าของ (บัญชีที่รับรายงาน)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          const today = todayBangkok()
          if (cmd.type === 'taxdue') {
            const done = (await runQuery(env, accessToken, 'compliance_events', null, null, 500, ['key', 'status', 'deleted']).catch(() => [])).filter(e => e && e.key && !e.deleted && e.status === 'done').map(e => e.key)
            reply = clipLine(taxDueText(today, done) + appPageLine(env, '/finance/compliance-calendar', 'ดูในแอป'))
          } else if (cmd.type === 'hrdue') {
            const [staff, offboard] = await Promise.all([
              runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'startDate', 'status', 'ssoInAt', 'deleted', 'contractEndDate']).catch(() => []),
              runQuery(env, accessToken, 'offboarding_staff', null, null, 300, ['name', 'lastDay', 'ssoOutAt', 'deleted']).catch(() => []),
            ])
            const ym = today.slice(0, 7), [yy, mm] = ym.split('-').map(Number)
            const pm = mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, '0')}`
            const [r1, r2, cfg] = await Promise.all([
              runQuery(env, accessToken, 'payroll_records', null, null, 1000, ['staffId', 'month', 'status', 'deleted'], ['month', pm]).catch(() => []),
              runQuery(env, accessToken, 'payroll_records', null, null, 1000, ['staffId', 'month', 'status', 'deleted'], ['month', ym]).catch(() => []),
              readSettingsDoc(env, accessToken, 'payroll').catch(() => null),
            ])
            const payDue = payrollDue({ staff: staff || [], records: [...(r1 || []), ...(r2 || [])], today, payDay: cfg?.payDay || 'last' })
            reply = clipLine(hrDueText({ staff: staff || [], offboard: offboard || [], today, payDue }) + appPageLine(env, '/hr', 'ดูในแอป'))
          } else {
            const [staff, leaves, policy] = await Promise.all([
              runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'startDate', 'status', 'deleted']),
              runQuery(env, accessToken, 'leave_requests', null, null, 3000, ['staff', 'type', 'from', 'to', 'days', 'status', 'deleted', 'half']),
              readSettingsDoc(env, accessToken, 'leave_policy'),
            ])
            reply = clipLine(annualLeftText({ staff, leaves, policy: policy || {}, today }) + appPageLine(env, '/hr/leave', 'ดูในแอป'))
          }
        } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = cmd.type === 'taxdue' ? 'ℹ️ กำหนดยื่นภาษีดูได้เฉพาะเจ้าของ' : cmd.type === 'hrdue' ? 'ℹ️ งาน HR ดูได้เฉพาะเจ้าของ' : 'ℹ️ วันพักร้อนของทุกคนดูได้เฉพาะเจ้าของ — ดูของคุณเอง พิมพ์ "เหลือวันลากี่วัน"'
      else otherMessage = true
    } else if (cmd.type === 'otsum') {
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          const today = todayBangkok()
          const month = cmd.prev ? new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7) : today.slice(0, 7)
          const rows = await runQuery(env, accessToken, 'overtime_records', null, null, 3000, ['staff', 'hours', 'hourlyRate', 'date', 'status', 'deleted'])
          reply = clipLine(otSummaryText(rows, month, { label: cmd.prev ? 'เดือนที่แล้ว' : 'เดือนนี้' }) + appPageLine(env, '/hr/overtime', 'ดูในแอป'))
        } catch { reply = '⚠️ ดึงข้อมูล OT ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = 'ℹ️ สรุป OT ทั้งร้านดูได้เฉพาะเจ้าของ — ดู OT ที่คุณขอ พิมพ์ "คำขอของฉัน"'
      else otherMessage = true
    } else if (cmd.type === 'agenda') {
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          reply = await lineAgenda(env, accessToken, cmd.day)
        } catch { reply = '⚠️ ดึงตารางไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = `ℹ️ ตารางทั้งร้านดูได้เฉพาะเจ้าของ — พิมพ์ "${cmd.day === 'tomorrow' ? 'พรุ่งนี้' : 'งาน'}" ดูนัดของคุณ`
      else otherMessage = true
    } else if (cmd.type === 'tomorrow') {
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try {
          const { data, today } = await buildMorningData(env, accessToken)
          reply = clipLine(buildTomorrowText(data, me.name, today))
        } catch { reply = '⚠️ ดึงงานพรุ่งนี้ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((env.LINE_TARGET_ID || await readLineTarget(env, accessToken)) === userId) { // (v1.0.2874) เจ้าของที่ไม่ได้ลงทะเบียนเป็นเซลส์ → ทั้งร้าน (เดิมเงียบ)
        try { reply = await lineAgenda(env, accessToken, 'tomorrow') } catch { reply = '⚠️ ดึงงานพรุ่งนี้ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'mydone') {
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try {
          reply = await lineMyDone(env, accessToken, me.name, !!cmd.week)
        } catch { reply = '⚠️ ดึงสรุปไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((env.LINE_TARGET_ID || await readLineTarget(env, accessToken)) === userId) reply = '👥 ภาพรวมทีมวันนี้ พิมพ์ "ทีมวันนี้เป็นไง" ครับ'
      else otherMessage = true
    } else if (cmd.type === 'week') {
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name || (env.LINE_TARGET_ID || await readLineTarget(env, accessToken)) === userId) { // (v1.0.2874) เจ้าของ = ทั้งทีม
        try {
          const { data, today } = await buildMorningData(env, accessToken)
          reply = clipLine(buildWeekText(data, me?.name || '', today, cmd.mode, cmd.span))
        } catch { reply = '⚠️ ดึงตารางนัดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'tasks') {
      // ตอบเฉพาะคนที่ลงทะเบียนเป็นเซลส์แล้ว — คนอื่น (เช่น ลูกค้าพิมพ์คำว่า "งาน") ไม่ตอบ ไม่ให้ข้อมูลภายในหลุด
      // เจ้าของ (ปลายทางรายงาน) เห็นงานทั้งทีมแม้ไม่ได้ลงทะเบียนชื่อ · หัวหน้า/แอดมินเห็นงานของลูกทีมตามผังองค์กร
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) reply = await buildTasksReply(env, accessToken, me?.name || '', owner === userId)
      else otherMessage = true
    } else if (cmd.type === 'remind' || cmd.type === 'taskdone') {
      // (v1.0.2927) งานส่วนตัวของคนพิมพ์ — ทีมงานที่ลงทะเบียน/เจ้าของเท่านั้น
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name) {
        const now = new Date().toISOString()
        if (cmd.type === 'remind') {
          const id = await fsCreate(env, accessToken, 'tasks', { ...remindTask(cmd, me.name), via: 'line' }, now)
          reply = id ? `⏰ ตั้งเตือนแล้ว: ${cmd.title}\n📅 ${remindWhen(cmd)}\nจะขึ้นในข้อความเช้าวันนั้น และในหน้างานของแอป\n✅ ทำเสร็จพิมพ์ "งานเสร็จ ${cmd.title.slice(0, 30)}"` : '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
        } else {
          let rows = null
          try { rows = await runQuery(env, accessToken, 'tasks', null, null, 1000, ['title', 'dueDate', 'assignedTo', 'status', 'deleted', 'repeat', 'repeatDay', 'steps', 'desc', 'department', 'originDept', 'priority', 'time', 'companyId', '_nextMade']) } catch {}
          const hit = rows ? openTasksLike(rows, cmd.q, me.name) : []
          if (!rows) reply = '⚠️ อ่านรายการงานไม่สำเร็จ ลองใหม่อีกครั้งครับ'
          else if (!hit.length) reply = `ไม่พบงานค้างของคุณที่ชื่อ "${cmd.q}" — พิมพ์ "งาน" เพื่อดูรายการ`
          else if (hit.length > 1) reply = [`มี ${hit.length} งานที่ชื่อคล้ายกัน พิมพ์ชื่อให้เต็มขึ้นอีกนิดครับ`, ...hit.slice(0, 6).map(x => `• ${x.title}`)].join('\n')
          else {
            // (v1.0.3344) งานประจำ: ขึ้นรอบถัดไปให้เหมือนปิดในแอป
            const next = nextTask(hit[0], todayBangkok())
            const ok = await fsPatch(env, accessToken, 'tasks', hit[0].id, { status: 'done' }, now), id = ok && next ? await fsCreate(env, accessToken, 'tasks', next, now) : ''
            if (id) await fsPatch(env, accessToken, 'tasks', hit[0].id, { _nextMade: true }, now)
            reply = ok ? `✅ ปิดงาน "${hit[0].title}" แล้ว${id ? `\n🔁 รอบถัดไป ${dmy(next.dueDate)}` : ''}` : '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
          }
        }
      } else if (owner && owner === userId) reply = 'ℹ️ งานเตือนบันทึกในชื่อของแต่ละคนครับ พิมพ์ "ลงทะเบียน ชื่อของคุณ" ก่อน 1 ครั้ง แล้วพิมพ์อีกที'
      else otherMessage = true
    } else if (cmd.type === 'waitcar') {
      // (v1.0.1245) ตอบเฉพาะเซลส์ที่ลงทะเบียน/เจ้าของ — ลูกค้าพิมพ์ "รอรถ" = ข้อความปกติ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = clipLine(await buildWaitCarText(env, accessToken, isOwner ? '' : me.name)) } catch { reply = '⚠️ ดึงข้อมูลรอรถไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'jobs') {
      // (v1.0.1279) งานศูนย์บริการ — ทีมงานที่ลงทะเบียน/เจ้าของเท่านั้น (ลูกค้าพิมพ์ = ข้อความปกติ ให้ระบบตอบสถานะรถของลูกค้าเองตามสวิตช์)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const jobs = await runQuery(env, accessToken, 'job_cards', null, null, 3000, ['status', 'custName', 'plate', 'updatedAt', 'lineReadySent', 'techName', 'deleted'])
          reply = clipLine(serviceJobsAnswer(jobs, todayBangkok()))
        } catch { reply = '⚠️ ดึงงานซ่อมไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'service') {
      // (v1.0.1609) นัดเข้าศูนย์วันนี้/พรุ่งนี้ + งานซ่อมที่ยังไม่คืน · "รออะไหล่" = เฉพาะงานรออะไหล่ (คำตอบเดียวกับ LAMI)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const [ap, jobs] = await Promise.all([
            cmd.parts ? Promise.resolve([]) : runQuery(env, accessToken, 'service_appointments', null, null, 3000, ['date', 'time', 'status', 'custName', 'model', 'plate', 'type', 'tech', 'deleted']),
            runQuery(env, accessToken, 'job_cards', null, null, 3000, ['status', 'custName', 'plate', 'model', 'createdAt', 'techName', 'waitSince', 'waitParts', 'deleted']),
          ])
          reply = clipLine(serviceAnswer(ap, jobs, { today: todayBangkok(), day: cmd.day, parts: !!cmd.parts }).text)
        } catch { reply = '⚠️ ดึงนัดเข้าศูนย์ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'leave') {
      // (v1.0.1610) ใครลา วันนี้/พรุ่งนี้/สัปดาห์นี้/เดือนนี้ — เจ้าของเท่านั้น (ข้อมูลพนักงาน) · เซลส์ได้คำตอบว่าดูไม่ได้
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          const rows = await runQuery(env, accessToken, 'leave_requests', null, null, 3000, ['staff', 'type', 'from', 'to', 'status', 'deleted'])
          reply = clipLine(leaveAnswer(rows, { today: todayBangkok(), day: cmd.day }).text)
        } catch { reply = '⚠️ ดึงข้อมูลการลาไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = '👥 ข้อมูลการลาของพนักงานดูได้เฉพาะเจ้าของ — ดูของตัวเองได้ในหน้าการลาในแอป'
      else otherMessage = true
    } else if (cmd.type === 'nobook') {
      // (v1.0.1626) เซลส์ที่เดือนนี้ยังไม่มีใบจอง + ลูกค้าที่ดูแลอยู่ (คำตอบเดียวกับ LAMI) — เจ้าของเท่านั้น
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          const [bookings, customers] = await Promise.all([
            runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingDate', 'status', 'salesName', 'cutDate', 'actualDeliveryDate', 'deleted']),
            runQuery(env, accessToken, 'customers', null, null, 5000, ['assignedTo', 'isLost', 'bookingId', 'stage', 'temperature', 'deleted']),
          ])
          reply = clipLine(noBookSellerAnswer({ bookings, customers, today: todayBangkok(), dlv: !!cmd.dlv }).text)
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = '📊 ยอดทั้งทีมดูได้เฉพาะเจ้าของ — พิมพ์ "ยอด" เพื่อดูยอดของคุณเดือนนี้'
      else otherMessage = true
    } else if (cmd.type === 'board') {
      // (v1.0.1625) ยอดเดือนนี้ทั้งโชว์รูม + อันดับเซลส์ทุกคน — เจ้าของเท่านั้น · เซลส์แนะนำคำสั่ง "ยอด" ของตัวเอง
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          reply = await teamBoardReply(env, accessToken)
        } catch { reply = '⚠️ ดึงยอดเดือนนี้ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = '📊 ยอดทั้งทีมดูได้เฉพาะเจ้าของ — พิมพ์ "ยอด" เพื่อดูยอดของคุณเดือนนี้'
      else otherMessage = true
    } else if (cmd.type === 'late') {
      // (v1.0.1624) ลงเวลาวันนี้/ทั้งเดือน — เจ้าของเท่านั้น (คำตอบเดียวกับ LAMI) · เซลส์ได้คำตอบว่าดูไม่ได้
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          const today = todayBangkok()
          const att = ['date', 'status', 'checkIn', 'checkOut', 'staffId', 'staffName', 'name', 'deleted']
          if (cmd.month) {
            const rows = await runQuery(env, accessToken, 'attendance', null, null, 5000, att)
            reply = clipLine(lateMonthAnswer(rows, { today }).text)
          } else {
            const [rows, staff, leaves] = await Promise.all([
              runQuery(env, accessToken, 'attendance', null, null, 500, att, ['date', today]),
              runQuery(env, accessToken, 'staff', null, null, 500, ['firstName', 'lastName', 'name', 'active', 'status', 'weeklyOff', 'deleted']),
              runQuery(env, accessToken, 'leave_requests', null, null, 3000, ['staff', 'from', 'to', 'status', 'deleted']),
            ])
            reply = clipLine(lateAnswer(rows, staff, leaves, { today, out: !!cmd.out }).text)
          }
        } catch { reply = '⚠️ ดึงข้อมูลลงเวลาไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) reply = '🕘 ข้อมูลลงเวลาของพนักงานดูได้เฉพาะเจ้าของ — ดูของตัวเองได้ที่หน้า "ลงเวลา" ในแอป'
      else otherMessage = true
    } else if (cmd.type === 'multicmd') {
      // (v1.0.3188) หลายคำสั่งในข้อความเดียว (นัด/จอง/hot คนละคน) — เดิมรวมเป็นคำสั่งเดียวชื่อเพี้ยน → ขอให้ส่งทีละข้อความ ไม่บันทึกอะไรผิด
      reply = `📋 ข้อความนี้มี ${cmd.lines.length} คำสั่ง — ส่งทีละข้อความนะครับ จะได้บันทึกถูกคน\n${cmd.lines.slice(0, 6).map(l => '• ' + l.slice(0, 50)).join('\n')}\n💡 ผลโทรหลายคน ("มาลี โทรแล้ว" / "สมพร ไม่รับสาย") ส่งรวมกันได้`
    } else if (cmd.type === 'draft') {
      // (v1.0.2868) ✍️ AI ร่างข้อความ — ทีมงานที่ลงทะเบียน/เจ้าของเท่านั้น (เซลส์: ใช้ข้อมูลลูกค้าของตัวเอง)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const today = todayBangkok()
          const [cs, programs] = await Promise.all([
            runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'interestedColor', 'budget', 'bookingId', 'deleted']),
            runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => [])])
          const c = mentionedCustomers(cmd.text, cs.filter(x => isOwner || normSalesName(x.assignedTo) === normSalesName(me.name)), 1)[0] || null
          let facts = []
          if (c) {
            const QF = ['status', 'vehicleLabel', 'createdDate', 'finalPrice', 'downPayment', 'monthlyPayment', 'term', 'customerId', 'phone', 'deleted']
            const [bk, notes, qs, aiDocs] = await Promise.all([
              runQuery(env, accessToken, 'bookings', null, null, 5000, ['custName', 'customerId', 'status', 'finStatus', 'brand', 'model', 'bookingDate', 'deliveryDate', 'deleted']).catch(() => []),
              runQuery(env, accessToken, 'customer_notes', null, null, 50, ['text', 'time', 'deleted'], ['customerId', c.id]).catch(() => []),
              runQuery(env, accessToken, 'quotations', null, null, 20, QF, ['customerId', c.id]).catch(() => []),
              runQuery(env, accessToken, 'ai_documents', 'createdAt', 'DESCENDING', 300, ['category', 'status', 'rival', 'savedTo', 'customerName', 'createdAt', 'deleted']).catch(() => [])])
            const b = latestBookingOf(c, bk)
            facts = draftFacts({ c, b: b && !['ถอนจอง', 'ยกเลิก'].includes(b.status) ? b : null, notes: (notes || []).sort((x, y) => String(y.time || '').localeCompare(String(x.time || ''))),
              quote: (qs || []).filter(q => q && !q.deleted && q.status !== 'rejected').sort((x, y) => String(y.createdDate || '').localeCompare(String(x.createdDate || '')))[0] || null,
              rival: rivalForCustomer(aiDocs, { customerId: c.id, name: custFullName(c), today })?.rival || null })
          }
          // (v1.0.2916) ลูกค้าถามเรื่องที่ร้านตอบไว้แล้ว → AI ใช้คำตอบของร้าน · AI ล่ม = ส่งคำตอบของร้านตรงๆ
          const said = await faqForDraft(env, accessToken, cmd.text, runQuery, today)
          facts = [...facts, ...said.map(x => `คำตอบของร้าน "${x.q}": ${x.a}`)]
          const ai = await lineDraft(env, cmd.text, { facts, programs, today }) || (said.length ? `สวัสดีครับ ${said[0].a}` : '')
          const out = ai || templateDraft(cmd.text, { c }) // (v1.0.2949) AI ไม่ว่าง → ข้อความสำเร็จรูป
          // (v1.0.3234) ข้อความที่ร่างพูดถึงโปร/สเปกที่ไม่ตรงข้อมูลในระบบ → บอกให้แก้ก่อนส่ง
          const bad = out ? checkPost({ text: out, date: today, programs, vehicles: await lineCatalog(env, accessToken).catch(() => []), prices: !c }) : []
          reply = out ? [`✍️ ${ai ? 'ร่างให้แล้ว' : 'AI ไม่ว่าง ใช้ข้อความสำเร็จรูปให้ก่อน'}${c ? ` (ลูกค้า ${custFullName(c)})` : ''} — แตะค้างข้อความล่างเพื่อคัดลอก อ่านก่อนส่งทุกครั้งครับ${bad.length ? `\n⚠️ ตรวจก่อนส่ง:\n${bad.map(w => '• ' + w.replace('แต่จะโพสต์', 'แต่วันนี้คือ')).join('\n')}` : ''}`, out].join(MSG_SPLIT)
            : `⚠️ AI ยังร่างให้ไม่ได้ตอนนี้ ลองใหม่อีกครั้ง หรือถาม LAMI ในแอป:\n${env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev'}/?lami=${encodeURIComponent(cmd.text.slice(0, 120))}`
        } catch { reply = '⚠️ ร่างข้อความไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (['bankacct', 'shoploc', 'howto', 'newcust', 'leadtime', 'withdrawlink', 'budget', 'postcheck'].includes(cmd.type)) {
      // (v1.0.2867) เลขบัญชีบริษัท · ลูกค้าใหม่วันนี้ · จองวันนี้ได้รถเมื่อไหร่ · เปิดฟอร์มถอนจอง — ทีมงานที่ลงทะเบียน/เจ้าของเท่านั้น
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        const own = c => isOwner || normSalesName(c.assignedTo) === normSalesName(me.name)
        try {
          if (cmd.type === 'bankacct') reply = bankAccountText(await runQuery(env, accessToken, 'org_companies', null, null, 50, ['name', 'bankName', 'bankAccount', 'bankAccountName', 'deleted']).catch(() => []))
          else if (cmd.type === 'postcheck') {
            const programs = await runQuery(env, accessToken, 'sales_programs', null, null, 1000)
            reply = clipLine(postCheckReply(checkPost({ text: cmd.text, date: todayBangkok(), programs, vehicles: await lineCatalog(env, accessToken) }), todayBangkok()))
          }
          else if (cmd.type === 'howto') reply = cmd.what.startsWith('doc:') ? docHelpText(cmd.what.slice(4)) : howtoText(cmd.what) + (appHowto(cmd.what)?.go && env.ALLOWED_ORIGIN ? `\n\n👉 ${env.ALLOWED_ORIGIN}${appHowto(cmd.what).go.path}` : '')
          else if (cmd.type === 'shoploc') { const s = await shopInfo(env, accessToken, fetch); reply = shopLocationText({ ...s, map: mapLink(s) }) }
          else if (cmd.type === 'newcust') reply = clipLine(newCustText((await runQuery(env, accessToken, 'customers', 'createdAt', 'DESCENDING', 500, ['firstName', 'lastName', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'createdAt', 'lastContactAt', 'isLost', 'deleted'])).filter(c => own(c) || !String(c.assignedTo || '').trim()), todayBangkok(), cmd.back))
          else if (cmd.type === 'budget') {
            const [banks, catalog, programs, stock] = await Promise.all([runQuery(env, accessToken, 'finance_banks', null, null, 50, null).then(r => r.filter(b => b && !b.deleted)).catch(() => []), lineCatalog(env, accessToken), runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => []), runQuery(env, accessToken, 'vehicles', null, null, 3000, ['brand', 'deleted']).catch(() => [])])
            const brands = ourBrandsFrom([...programs, ...stock]).map(x => String(x).toLowerCase())
            const own1 = { dealerRank: b => brands.includes(String(b || '').toLowerCase()) ? 0 : 99, dealerCount: 1 }
            reply = clipLine(cmd.rank ? rankPick(cmd.rank, catalog, own1).text : cmd.pick ? carPick(cmd.pick, catalog, own1).text : budgetText(cmd.ask, catalog, { banks, brands, programs, today: todayBangkok() }))
          }
          else if (cmd.type === 'leadtime') {
            const [bk, st] = await Promise.all([runQuery(env, accessToken, 'bookings', null, null, 5000, ['status', 'brand', 'model', 'bookingDate', 'deliveryDate', 'actualDeliveryDate', 'deleted']), runQuery(env, accessToken, 'vehicles', null, null, 3000, ['status', 'brand', 'model', 'deleted']).catch(() => [])])
            reply = clipLine(leadTimeText(bk, { model: cmd.model, today: todayBangkok(), stock: st }))
          } else {
            const [cs, bk] = await Promise.all([runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'bookingId', 'deleted']), runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'customerId', 'status', 'brand', 'model', 'bookingDate', 'refundStatus', 'depositRefunded', 'deleted'])])
            const found = matchCustomers(cs.filter(own), cmd.q).map(c => ({ c, b: latestBookingOf(c, bk) }))
            const app = env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev'
            if (cmd.open) { // (v1.0.2869) เปิด/ทำใบจองของลูกค้าคนนี้
              reply = found.length ? ['📝 แตะลิงก์เพื่อเปิดใบจอง', ...found.slice(0, 5).map(x => { const b = x.b && !['ถอนจอง', 'ยกเลิก'].includes(x.b.status) ? x.b : null; return `\n• ${custFullName(x.c)}${b ? ` · ${[b.brand, b.model].filter(Boolean).join(' ')} · ${b.status}` : ' · ยังไม่มีใบจอง (เปิดฟอร์มจองให้ เติมจากใบเสนอราคาอัตโนมัติ)'}\n${app}${b ? `/crm/bookings?id=${encodeURIComponent(b.id)}` : `/crm/customers?id=${encodeURIComponent(x.c.id)}&book=1${cmd.tail || ''}`}${b && otherCar(cmd.tail, b) ? `\n➕ จะจอง ${otherCar(cmd.tail, b)} อีกคัน:\n${app}/crm/customers?id=${encodeURIComponent(x.c.id)}&book=1${cmd.tail}` : ''}` })].join('\n') : `🔍 ไม่พบลูกค้า "${cmd.q}"`
            } else {
            const gone = found.filter(x => x.b && ['ถอนจอง', 'ยกเลิก'].includes(x.b.status))
            const hits = found.filter(x => x.b && !['ถอนจอง', 'ยกเลิก', 'ส่งมอบแล้ว'].includes(x.b.status)).slice(0, 5)
            const url = b => `${env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev'}/crm/bookings?id=${encodeURIComponent(b.id)}&status=${encodeURIComponent('ถอนจอง')}`
            reply = hits.length ? ['❌ ถอนจอง — แตะลิงก์ ฟอร์มเปิดให้ ใส่เหตุผลแล้วบันทึก (ปริ้นใบคำขอยกเลิกได้เลย)', ...hits.map(x => `\n• ${custFullName(x.c)} · ${[x.b.brand, x.b.model].filter(Boolean).join(' ')}${x.b.bookingNo ? ` · ${x.b.bookingNo}` : ''}\n${url(x.b)}`)].join('\n') : gone.length ? `ℹ️ ใบจองของ ${custFullName(gone[0].c)} ${gone[0].b.status}ไปแล้ว · ${gone[0].b.refundStatus ? `คืนเงิน: ${gone[0].b.refundStatus}` : gone[0].b.depositRefunded ? 'คืนเงินแล้ว' : 'ยังไม่มีสถานะคืนเงิน'}` : `🔍 ไม่พบใบจองที่เปิดอยู่ของ "${cmd.q}"`
            }
          }
        } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'leads') {
      // (v1.0.1290) ลีดที่ยังไม่มีใครติดต่อ — เซลส์เห็นของตัวเอง + ลีดที่ยังไม่มีผู้ดูแล / เจ้าของเห็นทั้งหมด · คนอื่นพิมพ์ = ข้อความปกติ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const customers = await runQuery(env, accessToken, 'customers', 'createdAt', 'DESCENDING', 300, ['firstName', 'lastName', 'phone', 'stage', 'assignedTo', 'interestedModel', 'interestedVariant', 'createdAt', 'lastContactAt', 'isLost', 'deleted'])
          const mine = isOwner ? () => true : c => !String(c.assignedTo || '').trim() || normSalesName(c.assignedTo) === normSalesName(me.name)
          reply = clipLine(newLeadsAnswer(customers, { now: Date.now(), mine, appUrl: env.ALLOWED_ORIGIN }))
        } catch { reply = '⚠️ ดึงลีดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'due') {
      // (v1.0.1291) รถครบระยะที่ยังไม่ได้นัด — ทีมงานที่ลงทะเบียน/เจ้าของเท่านั้น · คนอื่นพิมพ์ = ข้อความปกติ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const rows = await runQuery(env, accessToken, 'service_reminders', null, null, 3000, ['customer', 'phone', 'plate', 'model', 'dueDate', 'booked', 'lineDueSent', 'deleted'])
          reply = clipLine(dueListAnswer(rows, todayBangkok(), { appUrl: env.ALLOWED_ORIGIN || '' }))
        } catch { reply = '⚠️ ดึงรายการครบระยะไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'finwait') {
      // (v1.0.1295) ใบจองที่รอไฟแนนซ์ — เซลส์เห็นของตัวเอง / เจ้าของเห็นทั้งหมด · คนอื่นพิมพ์ = ข้อความปกติ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, ['status', 'finStatus', 'submitDate', 'financeCo', 'custName', 'model', 'salesName', 'customerId', 'phone', 'bookingDate', 'createdAt', 'deleted'])
          const mine = isOwner ? () => true : b => normSalesName(b.salesName) === normSalesName(me.name)
          reply = financeWaitAnswer(rows, todayBangkok(), { mine })
          // (v1.0.2118) + ใบยื่นไฟแนนซ์ในแอป (เซลส์: เฉพาะลูกค้าที่ตัวเองดูแล)
          try {
            const [apps, custs] = await Promise.all([
              runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'bank', 'documents', 'occupation', 'submittedDate', 'approvedDate', 'rejectedDate', 'bookingId', 'vehicle', 'deleted']),
              runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'stage', 'bookingId', 'deleted']),
            ])
            const myCusts = isOwner ? null : (custs || []).filter(c => c && !c.deleted && normSalesName(c.assignedTo) === normSalesName(me.name))
            const myApps = isOwner ? apps : (apps || []).filter(a => myCusts.some(c => pickFinApp([a], c, { withRejected: true })))
            const fl = finAppsSummaryLines(myApps, todayBangkok())
            // (v1.0.2120) ผ่านแล้วยังไม่จอง → ขึ้นก่อน (ดีลที่ใกล้ปิดที่สุด)
            const ok = finApprovedNoBookingLines(finApprovedNoBooking(myApps, { bookings: rows, customers: custs, today: todayBangkok() }))
            if (cmd.ok) {
              // + ใบจองใน Sheet ที่สถานะผ่านไฟแนนซ์ (รอจอง/รอเบิก)
              const sb = (rows || []).filter(b => b && !b.deleted && mine(b) && /ผ่านไฟแนนซ์|ไฟแนนซ์อนุมัติ/.test(String(b.status || b.finStatus || '')))
              const sbLine = sb.length ? `📋 ใบจองสถานะผ่านไฟแนนซ์ ${sb.length} ใบ: ${sb.slice(0, 8).map(b => String(b.custName || '').trim().split(/\s+/)[0] || 'ลูกค้า').join(', ')}${sb.length > 8 ? ' …' : ''}` : ''
              reply = ok.length ? ok.join('\n') + '\n  💡 กด 📋 ในงานของฉันวันนี้ได้ข้อความแจ้งข่าวดีลูกค้า' : '✅ ตอนนี้ไม่มีลูกค้าที่ไฟแนนซ์ผ่านแล้วแต่ยังไม่ทำใบจองครับ'
              if (sbLine) reply += '\n\n' + sbLine
              fl.length = 0
            }
            if (ok.length && !cmd.ok) fl.unshift(...ok, '')
            if (fl.length) reply = (/^✅ ไม่มีใบจองที่รอไฟแนนซ์/.test(reply) ? '' : reply + '\n\n') + fl.join('\n')
          } catch {}
          reply = clipLine(reply) + appPageLine(env, '/finance/application', 'ใบยื่นไฟแนนซ์')
        } catch { reply = '⚠️ ดึงข้อมูลไฟแนนซ์ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'sellerdlv') {
      // (v1.0.1657) "<เซลส์> ส่งมอบปีไหน เดือนไหน กี่คัน" — เจ้าของเห็นทุกคน (หรือคนที่ระบุชื่อ) · เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, ['status', 'salesName', 'actualDeliveryDate', 'cutDate', 'deliveryDate', 'deleted'])).filter(b => !b.deleted)
          const mineRows = isOwner ? rows : rows.filter(b => normSalesName(b.salesName) === normSalesName(me.name))
          const seller = isOwner ? findSeller(cmd.q || '', rows.map(b => b.salesName)) : me.name
          reply = clipLine(sellerDeliveriesText(mineRows, { seller, year: cmd.year ?? null }) + appPageLine(env, '/analytics/seller-deliveries'))
        } catch { reply = '⚠️ ดึงยอดส่งมอบไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'calllist') {
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (isOwner || me?.name) {
        try {
          const [customers, followups, vehicles] = await Promise.all([
            runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'stage', 'assignedTo', 'interestedModel', 'interestedVariant', 'temperature', 'isLost', 'lastContactAt', 'createdAt', 'deleted', 'score', 'source', 'budget', 'occupation', 'monthlyIncome', 'lostReason', 'status', 'stageChangedAt', 'updatedAt']),
            runQuery(env, accessToken, 'followups', null, null, 5000, ['dueDate', 'time', 'status', 'customerId', 'purpose', 'note', 'deleted'], ['status', 'pending']),
            runQuery(env, accessToken, 'vehicles', null, null, 2000, ['status', 'brand', 'model', 'deleted']).catch(() => []),
          ])
          reply = clipLine(callListLineText({ customers: isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me.name)), followups, vehicles, today: todayBangkok(), owner: isOwner }))
        } catch { reply = '⚠️ ดึงรายชื่อที่ควรโทรไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'model') {
      // (v1.0.1743) ราคา/สเปค/เทียบรุ่นรถ (ฟังก์ชันเดียวกับ LAMI) — ใช้ราคาที่แก้ไว้ในแอป · เฉพาะทีมงาน
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const catalog = await lineCatalog(env, accessToken)
          const spec = parseModelSpec(cmd.q, catalog)
          const res = spec && modelAnswer(spec, catalog)
          let pm = '' // (v1.0.2942) ถามราคา → เห็นแคมเปญที่ใช้ได้วันนี้ด้วย
          if (res?.vehicleId && spec.mode === 'info') { const v = catalog.find(x => x.id === res.vehicleId); pm = v ? carPromo(await runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => []), { car: `${v.brand} ${v.model}`, today: todayBangkok() }).text : '' }
          reply = res ? clipLine(res.text + (pm ? '\n' + pm : '') + (res.copy ? '\n\n— ข้อความส่งลูกค้า (กดค้างคัดลอก) —\n' + res.copy : '') + appPageLine(env, spec.mode === 'compare' ? '/dms/compare?ids=' + encodeURIComponent(res.ids.join(',')) : '/dms/vehicle-db?q=' + encodeURIComponent(res.query), spec.mode === 'compare' ? 'เปรียบเทียบเต็มในแอป' : 'ดูข้อมูลรุ่นนี้ในแอป')) : '🤔 ไม่พบรุ่นนี้ในฐานข้อมูลรถ'
          // (v1.0.2052) "วิภาขอราคา S07" — ชื่อลูกค้าขึ้นก่อน → บอกทางออกใบเสนอให้ลูกค้าคนนั้นต่อ
          { const nm = String(cmd.q).match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ขอ|ถาม|อยากรู้)\s*(?:ราคา|ค่างวด|โปร)/)
            if (res && nm && spec.mode !== 'compare' && !/^(?:ลูกค้า|ใคร|คน|ฉัน|ผม|เรา|เขา|เค้า)/.test(nm[1])) reply += `\n\n📄 ออกใบเสนอให้เลย: ออกใบเสนอ ${nm[1]} ${res.query || ''}`.trimEnd() }
        } catch { reply = '⚠️ ดึงข้อมูลรถไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'pay') {
      // (v1.0.1742) คิดค่างวดใน LINE (สูตรเดียวกับ LAMI/หน้าคำนวณ) — ราคาจากแคตตาล็อกรถ + ราคาที่แก้ในแอป · เรทจริงจาก finance_banks · เฉพาะทีมงาน
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const [banks, catalog, programs] = await Promise.all([
            runQuery(env, accessToken, 'finance_banks', null, null, 50, null).then(r => r.filter(b => b && !b.deleted)).catch(() => []),
            lineCatalog(env, accessToken),
            runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => []), // (v1.0.2940) ดอกเบี้ยจากแคมเปญ/ตารางที่โยนให้ AI อ่าน
          ])
          const spec = cmd.all ? null : withRealRates(parsePaySpec(cmd.q, catalog), banks, programs, todayBangkok())
          const pm = spec?.car ? carPromo(programs, { car: spec.car, price: spec.discount ? 0 : spec.price, today: todayBangkok() }).text : '' // (v1.0.2942)
          reply = cmd.all ? clipLine(payOverview(catalog, sp => withRealRates(sp, banks, programs, todayBangkok()), { brands: DEALER_BRANDS }) + appPageLine(env, '/finance/loan-calc', 'คำนวณค่างวด')) : spec ? clipLine(payAnswer(spec) + (pm ? '\n' + pm : '') + '\n\n— ข้อความส่งลูกค้า (กดค้างคัดลอก) —\n' + payCustomerText(spec) + appPageLine(env, '/finance/loan-calc', 'คำนวณละเอียด/พิมพ์ใบเสนอในแอป')) : '🤔 ไม่พบรุ่น/ราคารถในคำถาม — ลองพิมพ์ เช่น "ผ่อน S07 ดาวน์ 20% 60 งวด" หรือ "ราคา 899,000 ดาวน์ 25% 72 งวด"'
        } catch { reply = '⚠️ คำนวณค่างวดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'paycust') {
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try { reply = await linePayForCustomer(env, accessToken, cmd, owner && owner === userId ? '' : me.name) || `🔍 ไม่พบลูกค้าชื่อ "${cmd.q}"${owner && owner === userId ? '' : ' (ของคุณ)'} — คิดจากรุ่นแทนได้: ผ่อน S07 ดาวน์ 20%` } catch { reply = '⚠️ คำนวณค่างวดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'rates') {
      // (v1.0.1693) เรทดอกเบี้ยไฟแนนซ์ที่ตั้งไว้ในหน้าคำนวณค่างวด (ไม่มี = บอกตรงๆ ไม่เดาเรท) · เฉพาะทีมงาน
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const [banks, programs] = await Promise.all([runQuery(env, accessToken, 'finance_banks', null, null, 50, null).then(r => r.filter(b => b && !b.deleted)), runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => [])])
          reply = clipLine(ratesAnswer(banks, programs, { q: cmd.q || '', today: todayBangkok() }).replace(/LAMI จะตอบ/g, 'LAMI/LINE จะตอบ') + appPageLine(env, '/finance/loan-calc', 'คำนวณค่างวดในแอป'))
        } catch { reply = '⚠️ ดึงเรทไฟแนนซ์ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'quote') {
      // (v1.0.1690) ใบเสนอราคาค้าง/ใกล้หมดอายุ — เจ้าของเห็นทั้งโชว์รูม (ระบุชื่อเซลส์ได้) · เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (isOwner || me?.name) {
        try {
          const bks = await runQuery(env, accessToken, 'bookings', null, null, 5000, ['customerId', 'phone', 'bookingDate', 'createdAt', 'status', 'deleted']).catch(() => [])
          // (v1.0.1911) ลูกค้าที่จองแล้ว (ใบจองจาก Sheet ไม่ผูกใบเสนอ) ไม่นับเป็นใบค้าง
          const rows = markBooked((await runQuery(env, accessToken, 'quotations', null, null, 3000, null)).filter(r => r && !r.deleted), { bookings: bks })
          const seller = isOwner ? findSeller(cmd.q || '', rows.map(r => r.salesperson)) : me.name
          const mineRows = seller ? rows.filter(r => normSalesName(r.salesperson) === normSalesName(seller)) : rows
          reply = clipLine((isOwner && seller ? `👤 ${seller}\n` : '') + (cmd.spec?.focus === 'oldprice' ? oldPriceText(quoteStats({ quotes: mineRows, today: todayBangkok() }), await lineCatalog(env, accessToken)) : quoteBriefText(quoteStats({ quotes: mineRows, today: todayBangkok() }), cmd.spec || {})) + appPageLine(env, '/crm/quotation' + (cmd.spec?.focus === 'all' || !cmd.spec ? '?status=chase' : ''), 'เปิดหน้าใบเสนอราคา'))
        } catch { reply = '⚠️ ดึงใบเสนอราคาไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'mylink') {
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try {
          const users = await runQuery(env, accessToken, 'users', null, null, 1000, ['displayName', 'active', 'deleted', 'role'])
          reply = clipLine(myLinkLineText(me.name, users))
        } catch { reply = '⚠️ ดึงลิงก์ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else reply = 'ℹ️ ลงทะเบียนชื่อเซลส์ก่อนครับ พิมพ์ "ลงทะเบียน ชื่อของคุณ" แล้วถามใหม่ได้เลย'
    } else if (cmd.type === 'lineregs') {
      // (v1.0.1683) เจ้าของ: เซลส์คนไหนลงทะเบียนรับงาน 9 โมงทาง LINE แล้ว/ยัง (เทียบกับเซลส์ที่มีใบจอง/ลูกค้าใน 90 วัน)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          const [targets, bs, cs] = await Promise.all([
            runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']),
            runQuery(env, accessToken, 'bookings', null, null, 5000, ['salesName', 'bookingDate', 'deleted']),
            runQuery(env, accessToken, 'customers', null, null, 5000, ['assignedTo', 'createdAt', 'deleted']),
          ])
          reply = clipLine(lineRegsText(targets, [...bs, ...cs], todayBangkok()))
        } catch { reply = '⚠️ ดึงรายชื่อไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'sellerbrief') {
      // (v1.0.1681) เจ้าของถามถึงเซลส์รายคน — ยอดเดือนนี้ / งานค้าง ของคนนั้น · เซลส์ถามถึงตัวเองได้ ถามคนอื่น = 🔒
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (isOwner || me?.name) {
        try {
          const { data, today } = await buildMorningData(env, accessToken)
          const seller = findSeller(cmd.q || '', [...(data.bookings || []).map(b => b?.salesName), ...(data.customers || []).map(c => c?.assignedTo)])
          const self = !!(me?.name && seller && normSalesName(seller) === normSalesName(me.name))
          if (!seller) { cmd.type = 'none'; otherMessage = true }
          else if (!isOwner && !self) reply = '🔒 ดูได้เฉพาะของตัวเองครับ'
          else if (cmd.what === 'tasks') reply = await buildTasksReply(env, accessToken, seller, false)
          else if (cmd.what === 'done') reply = await lineMyDone(env, accessToken, seller, !!cmd.week)
          else {
            const goals = await readSalesGoals(env, accessToken, today.slice(0, 7))
            reply = myStatsText(data, seller, today, sellerGoal(data, goals, seller, today)).replace('📊 ยอดของคุณ', `📊 ยอดของ ${seller} · `)
          }
        } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'incomemonth') {
      // (v1.0.1673) รายได้เดือนที่ระบุ — สูตรเดียวกับ LAMI · เจ้าของเห็นทั้งโชว์รูม (หรือเซลส์ที่ระบุชื่อ) เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, null)).filter(b => !b.deleted)
          rows.forEach(cleanBookingDates)
          const seller = isOwner ? findSeller(cmd.q || '', rows.map(b => b.salesName)) : ''
          const mine = seller ? rows.filter(b => normSalesName(b.salesName) === normSalesName(seller)) : isOwner ? rows : rows.filter(b => normSalesName(b.salesName) === normSalesName(me.name))
          const scope = seller ? `👤 ${seller}` : isOwner ? 'ทั้งโชว์รูม' : 'ของคุณ'
          reply = clipLine(cmd.next ? nextIncomeText(mine, todayBangkok(), { scope }) : cmd.year ? yearIncomeText(mine, todayBangkok(), { prev: !!cmd.prev, scope }) : incomeBriefText(incomeStats({ bookings: mine, today: todayBangkok(), month: cmd.ym < todayBangkok().slice(0, 7) ? cmd.ym : '' }), { scope }))
        } catch { reply = '⚠️ ดึงรายได้ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'yoy') {
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, null)).filter(b => !b.deleted)
          rows.forEach(cleanBookingDates)
          const seller = isOwner ? findSeller(cmd.q || '', rows.map(b => b.salesName)) : ''
          const mine = seller ? rows.filter(b => normSalesName(b.salesName) === normSalesName(seller)) : isOwner ? rows : rows.filter(b => normSalesName(b.salesName) === normSalesName(me.name))
          reply = clipLine(yoyMonthText(mine, todayBangkok(), { scope: seller ? `👤 ${seller}` : isOwner ? 'ทั้งโชว์รูม' : 'ของคุณ' }))
        } catch { reply = '⚠️ ดึงยอดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'monthpast') {
      // (v1.0.1670) สรุปเดือนที่ระบุชื่อ — สูตรเดียวกับ LAMI · เจ้าของเห็นทั้งโชว์รูม (หรือเซลส์ที่ระบุชื่อ) เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, null)).filter(b => !b.deleted)
          rows.forEach(cleanBookingDates)
          const seller = isOwner ? findSeller(cmd.q || '', rows.map(b => b.salesName)) : ''
          const mine = seller ? rows.filter(b => normSalesName(b.salesName) === normSalesName(seller)) : isOwner ? rows : rows.filter(b => normSalesName(b.salesName) === normSalesName(me.name))
          reply = clipLine(monthBriefText(monthStats({ bookings: mine, today: cmd.end, target: 0 }), { scope: seller ? `👤 ${seller}` : isOwner ? 'ทั้งโชว์รูม' : 'ของคุณ', past: true, named: !cmd.prev }))
        } catch { reply = '⚠️ ดึงยอดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'dlvmonth') {
      // (v1.0.1669) รถที่ส่งมอบในเดือนที่ระบุ — เจ้าของเห็นทุกคน (หรือคนที่ระบุชื่อ) · เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, ['status', 'salesName', 'actualDeliveryDate', 'cutDate', 'deliveryDate', 'custName', 'brand', 'model', 'deleted'])).filter(b => !b.deleted)
          const mineRows = isOwner ? rows : rows.filter(b => normSalesName(b.salesName) === normSalesName(me.name))
          const seller = isOwner ? findSeller(cmd.q || '', rows.map(b => b.salesName)) : me.name
          reply = clipLine(dlvMonthText(mineRows, { year: cmd.year, month: cmd.month, seller }) + appPageLine(env, '/analytics/seller-deliveries'))
        } catch { reply = '⚠️ ดึงยอดส่งมอบไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'finpay') { // (v1.0.2909) ไฟแนนซ์ยังไม่โอนค่ารถ — เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, FIN_PAY_FIELDS)
          reply = clipLine(finPayAnswer(isOwner ? rows : rows.filter(b => normSalesName(b.salesName) === normSalesName(me.name)), todayBangkok(), { showSeller: isOwner }).text)
        } catch { reply = '⚠️ ดึงข้อมูลไฟแนนซ์ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'finfail') {
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, ['status', 'finStatus', 'financeCo', 'custName', 'model', 'salesName', 'customerId', 'phone', 'bookingDate', 'deleted'])
          const mine = isOwner ? () => true : b => normSalesName(b.salesName) === normSalesName(me.name)
          const apps = await runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'bank', 'vehicle', 'salesperson', 'submittedDate', 'rejectedDate', 'bookingId', 'deleted']).catch(() => [])
          const no = failedAppsLines(apps, rows, { today: todayBangkok(), showSeller: isOwner, mine: a => isOwner || normSalesName(a.salesperson) === normSalesName(me.name) })
          reply = clipLine([financeFailAnswer(rows, { mine, showSeller: isOwner }), ...(no.length ? ['', ...no] : [])].join('\n'))
        } catch { reply = '⚠️ ดึงข้อมูลไฟแนนซ์ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'deliveries') {
      // (v1.0.1302) นัดส่งมอบ — เซลส์เห็นของตัวเอง / เจ้าของเห็นทั้งหมด · คนอื่นพิมพ์ = ข้อความปกติ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, ['status', 'deliveryDate', 'deliveryTime', 'custName', 'model', 'salesName', 'deleted', 'deliveryPlace', 'vin', ...PREP_FIELDS])
          const mine = isOwner ? () => true : b => normSalesName(b.salesName) === normSalesName(me.name)
          reply = clipLine(deliveryWeekAnswer(rows, todayBangkok(), { mine, day: cmd.day }))
        } catch { reply = '⚠️ ดึงนัดส่งมอบไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'testdrive') {
      // (v1.0.1608) นัดทดลองขับ — เซลส์เห็นของตัวเอง / เจ้าของเห็นทั้งหมด (คำตอบเดียวกับ LAMI)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'test_drives', null, null, 3000, ['date', 'time', 'status', 'customerName', 'model', 'staff', 'deleted'])
          const mine = isOwner ? rows : rows.filter(t => normSalesName(t.staff) === normSalesName(me.name))
          reply = clipLine(testDriveAnswer(mine, { today: todayBangkok(), day: cmd.day }).text)
        } catch { reply = '⚠️ ดึงนัดทดลองขับไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'dlvfc') {
      // (v1.0.1385) คาดการณ์ส่งมอบเดือนนี้ — เซลส์เห็นของตัวเอง / เจ้าของเห็นทั้งร้าน · คนอื่นพิมพ์ = ข้อความปกติ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const [rows, targets] = await Promise.all([
            runQuery(env, accessToken, 'bookings', null, null, 5000, DLVFC_BOOKING_FIELDS),
            isOwner ? runQuery(env, accessToken, 'team_targets', null, null, 500).catch(() => []) : Promise.resolve([]),
          ])
          reply = clipLine(cmd.next ? nextMonthOutlookText(nextMonthOutlook({ bookings: rows.filter(b => b && !b.deleted), today: todayBangkok() }), { seller: isOwner ? '' : me.name }) : deliveryForecastLineAnswer(rows, todayBangkok(), { seller: isOwner ? '' : me.name, teamTargets: targets })) // (v1.0.3209) next = เดือนหน้า
        } catch { reply = '⚠️ ดึงข้อมูลคาดการณ์ส่งมอบไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'swing') {
      // (v1.0.1413) เซลส์เห็นใบของตัวเอง / เจ้าของเห็นทั้งร้าน · คนอื่นพิมพ์ = ข้อความปกติ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, DLVFC_BOOKING_FIELDS)
          reply = clipLine(swingLineAnswer(rows, todayBangkok(), { seller: isOwner ? '' : me.name }))
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'refund') {
      // (v1.0.1520) ใบถอนจองที่รอคืนเงิน — เจ้าของเห็นทั้งร้าน / เซลส์เห็นของตัวเอง (ข้อความเดียวกับ LAMI)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, REFUND_BOOKING_FIELDS)
          const mine = isOwner ? rows : rows.filter(b => String(b.salesName || '').trim() === me.name)
          reply = clipLine(refundAnswer(mine).text.replace(/\n💡 กด[^\n]*$/, '\n💡 กดส่งเอกสาร/โอนคืนได้ที่หน้าคืนเงินในแอป'))
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'bkmsg') {
      // (v1.0.1752) 💬 ข้อความในใบจองจาก LINE — ทีมงานที่ลงทะเบียน LINE/เจ้าของ (เซลส์ได้เฉพาะใบตัวเอง ฝ่ายอื่นได้ทุกใบที่ค้างอยู่)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineBookingMsg(env, accessToken, cmd, me?.name || 'เจ้าของ') } catch { reply = '⚠️ ส่งข้อความไม่สำเร็จ ลองใหม่อีกครั้ง หรือกด 💬 ในใบจองในแอป' }
      } else otherMessage = true
    } else if (cmd.type === 'urgent') {
      // (v1.0.1740) 🔥 ตั้ง/ยกเลิกงานด่วนจาก LINE — เจ้าของได้ทุกใบ เซลส์ได้เฉพาะใบของตัวเอง · ตั้งด่วน = แจ้งฝ่ายที่งานค้างอยู่ทันที
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineUrgent(env, accessToken, cmd, { isOwner, name: me?.name || '' }) } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง หรือกด 🔥 ในใบจองในแอป' }
      } else otherMessage = true
    } else if (cmd.type === 'ack') {
      // (v1.0.1724) ✋ รับเรื่องจาก LINE — เหมือนกด ✋ รับเรื่องแล้ว ในหน้าใบจอง (เฉพาะคนที่ลงทะเบียน LINE แล้ว/เจ้าของ)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try { reply = await lineAckHandoff(env, accessToken, cmd.bookingNo, me?.name || 'เจ้าของ', cmd.note || '') } catch { reply = '⚠️ บันทึกรับเรื่องไม่สำเร็จ ลองใหม่อีกครั้ง หรือกด ✋ ในแอป' }
      } else otherMessage = true
    } else if (cmd.type === 'command') {
      // (v1.0.1702) งานค้างรายฝ่าย (ศูนย์บัญชาการ) — เจ้าของเห็นทั้งร้าน / เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const all = await runQuery(env, accessToken, 'bookings', null, null, 5000, CC_AUTO_FIELDS) // (v1.0.2776) เดิมไม่ขอ วันส่งเคส/อนุมัติ → "ค้าง N วัน" นับจากวันจอง
          const today = todayBangkok()
          const rows = commandRows(all, { today, isMine: b => isOwner || normSalesName(b.salesName) === normSalesName(me.name) })
          const pick = cmd.dept ? rows.filter(r => r.dept === cmd.dept) : rows
          const url = String(env.ALLOWED_ORIGIN || '').split(',')[0].trim().replace(/\/$/, '')
          const body = cmd.risk ? (deliveryRiskText(deliveryRisks(rows, today)) || '✅ รถที่นัดส่งมอบใน 3 วันนี้ ขั้นก่อนส่งมอบครบทุกคัน (หรือยังไม่มีนัด)') : deptBriefText(pick, cmd.dept, { today, max: 15 })
          reply = clipLine(body + (url ? `
👉 ${url}/crm/command` : ''))
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'prep') {
      // (v1.0.1557) รถเตรียมส่งมอบถึงขั้นไหน ขาดอะไร (แจ้งประกัน/เลขรับแจ้ง …) — เจ้าของเห็นทั้งร้าน / เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, [...PREP_BOOKING_FIELDS, 'bookingNo', 'customerId', 'stepDates'])
          // (v1.0.1633) ถามเป็นประโยคที่มีชื่อลูกค้า/เลขใบจอง ("สมหญิง แจ้งประกันหรือยัง") → ตอบคันนั้น (หาจากชื่อในใบจอง แล้วชื่อในหน้าลูกค้า)
          let one = null
          if (cmd.q) {
            const mineRows = isOwner ? rows : rows.filter(b => normSalesName(b.salesName) === normSalesName(me.name))
            one = prepForQuestion(mineRows, cmd.q, { today: todayBangkok(), focus: cmd.focus || '' })
            if (!one) { const cs = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'bookingId', 'deleted']).catch(() => []); one = prepForQuestion(mineRows, cmd.q, { today: todayBangkok(), customers: cs, focus: cmd.focus || '' }) || prepNamedMiss(cmd.q) }
          }
          reply = clipLine(one ? one.text : cmd.after ? afterDeliveryText(rows, { today: todayBangkok(), seller: isOwner ? '' : me.name, focus: cmd.focus || '' }).text : cmd.bySeller && isOwner ? deliveryPrepBySellerText(rows, { today: todayBangkok() }).text : cmd.alloc ? allocatedAgingText(rows, { today: todayBangkok(), seller: isOwner ? '' : me.name }).text
            : deliveryPrepText(rows, { today: todayBangkok(), seller: isOwner ? '' : me.name, focus: cmd.focus || '', done: !!cmd.done, day: cmd.day || '' }).text)
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'ccguide') {
      reply = ccGuideText(env.ALLOWED_ORIGIN || '')
    } else if (cmd.type === 'huddle') {
      // (v1.0.1738) สรุปประชุมเช้า — เจ้าของเห็นทั้งร้าน / เซลส์เห็นของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const all = await runQuery(env, accessToken, 'bookings', null, null, 5000, [...new Set([...CC_AUTO_FIELDS, 'cutDate', 'actualDeliveryDate', 'cancelDate'])])
          const mineB = isOwner ? all : all.filter(b => normSalesName(b.salesName) === normSalesName(me.name))
          const url = String(env.ALLOWED_ORIGIN || '').split(',')[0].trim().replace(/\/$/, '')
          reply = clipLine(morningHuddleText(mineB, todayBangkok()) + (url ? `\n👉 ${url}/crm/command` : ''))
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'ccstat') {
      // (v1.0.1732) ความเร็วรับเรื่องรายฝ่าย / แต่ละช่วงงานใช้เวลากี่วัน — คิดจากทั้งร้าน (ตัวเลขรวม ไม่มีชื่อลูกค้า)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (!!owner && owner === userId)) {
        try {
          if (cmd.what === 'ccurgent') {
            // (v1.0.1779) งานด่วนที่ยังค้าง — เซลส์เห็นเฉพาะใบของตัวเอง เจ้าของเห็นทั้งร้าน
            const all = await runQuery(env, accessToken, 'bookings', null, null, 5000, CC_AUTO_FIELDS)
            const isOwner = !!owner && owner === userId
            const crows = commandRows(all, { today: todayBangkok(), isMine: b => isOwner || normSalesName(b.salesName) === normSalesName(me?.name) })
            reply = clipLine(ccUrgentText(crows) || '✅ ตอนนี้ไม่มีงานด่วนค้าง (ตั้งด่วนได้: พิมพ์ ด่วน BK1234 เหตุผล)')
          } else if (cmd.what === 'ccmine') {
            // (v1.0.1779) เรื่องที่ฉันแจ้งฝ่าย 7 วัน — จับคนจากชื่อที่ลงทะเบียน LINE (uid ในแอป + ชื่อ)
            const [all, users, staff] = await Promise.all([
              runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'deleted', 'lastHandoff']),
              runQuery(env, accessToken, 'users', null, null, 1000, ['displayName', 'active', 'deleted', 'role']).catch(() => []),
              runQuery(env, accessToken, 'staff', null, null, 1000, ['uid', 'nickname', 'firstName', 'lastName', 'deleted']).catch(() => []),
            ])
            const nm = me?.name || ''
            const u = nm ? (users || []).find(x => x && userNames(x, staff).includes(notifyNorm(nm))) : null
            reply = clipLine(mySentText(all, { uid: u?.id || '', names: [nm, ...(u ? [u.displayName, String(u.displayName || '').split(/\s+/)[0]] : [])] }) || (nm ? '📣 7 วันนี้คุณยังไม่ได้แจ้งฝ่ายเรื่องไหน (พิมพ์ แจ้งฝ่าย BK1234 ข้อความ)' : 'ℹ️ ลงทะเบียนชื่อก่อนครับ พิมพ์ "ลงทะเบียน ชื่อของคุณ"'))
          } else {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'bookingDate', 'createdAt', 'status', 'deleted', 'submitDate', 'approveDate', 'cutDate', 'deliveryDate', 'actualDeliveryDate', 'lastHandoff', 'handoffLog'])
          reply = clipLine(cmd.what === 'ccday' ? (ccDayText(rows, todayBangkok()) || '🛰️ วันนี้ยังไม่มีการแจ้งฝ่าย/รับเรื่องเลย') : cmd.what === 'ccspeed'
            ? (ackSpeedText(rows) || '✋ 30 วันล่าสุดยังไม่มีการแจ้งฝ่ายจากศูนย์บัญชาการ')
            : (stageDurationText(rows, todayBangkok()) || '⏱️ ยังไม่มีรถที่ส่งมอบใน 90 วันล่าสุดที่มีวันที่ครบพอจะคำนวณ'))
          }
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'journeyslow') {
      // (v1.0.1592) ใบจองค้างขั้นนานกว่าปกติของร้าน — ค่าปกติคิดทั้งร้าน เซลส์เห็นเฉพาะใบของตัวเอง
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, [...new Set([...PREP_BOOKING_FIELDS, ...JOURNEY_STEPS.map(x => x.f), 'finStatus', 'financeCo'])])
          reply = clipLine(journeyStuckText(rows, todayBangkok(), { keep: isOwner ? null : b => normSalesName(b.salesName) === normSalesName(me.name) }).text)
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'acc') {
      // (v1.0.2722) ราคาของแต่ง (รายการที่ใบเสนอราคาใช้ใน Master Data) — พนักงานที่ลงทะเบียน/เจ้าของ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (!!owner && owner === userId)) {
        const md = await runQuery(env, accessToken, 'master_data', null, null, 5, ['accessories']).catch(() => [])
        reply = accAnswer((md || []).find(x => Array.isArray(x?.accessories) && x.accessories.length)?.accessories || [], { all: cmd.all, words: cmd.words }).text
      }
    } else if (cmd.type === 'plate') {
      // (v1.0.1567) ป้ายขาว — เจ้าของเห็นทั้งร้าน / เซลส์เห็นของตัวเอง (มีชื่อ/เบอร์ลูกค้า ส่งให้คนในทีมเท่านั้น)
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, PLATE_BOOKING_FIELDS)).filter(b => isOwner || String(b.salesName || '').trim() === me.name)
          reply = clipLine((cmd.notify ? plateNotifyAnswer : plateAnswer)(rows, { today: todayBangkok(), no: cmd.no, vin: cmd.vin }).text.replace(cmd.no || cmd.vin ? /^$/ : /\n💡 [^\n]*$/, ''))
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'booth') {
      // (v1.0.1523) เวรบูธ 7 วันข้างหน้า (หรือวันนี้/พรุ่งนี้) — ตารางเวรเป็นข้อมูลทีม ไม่มีข้อมูลลูกค้า แต่ให้เฉพาะคนในทีม (ลงทะเบียนแล้ว) หรือเจ้าของ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (!!owner && owner === userId)) {
        try {
          const events = await runQuery(env, accessToken, 'marketing_events', null, null, 300, BOOTH_EVENT_FIELDS)
          reply = clipLine(boothShiftAnswer(events, { today: todayBangkok(), day: cmd.day }).text.replace(/\n💡 [^\n]*$/, '\n💡 จัดเวรได้ที่หน้าออกบูธในแอป'))
        } catch { reply = '⚠️ ดึงข้อมูลงานออกบูธไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'cxrisk') {
      // (v1.0.1456) ใบจองเสี่ยงถอน — สถิติทั้งร้าน · เซลส์เห็นใบของตัวเอง / เจ้าของเห็นทั้งร้าน
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, DLVFC_BOOKING_FIELDS)
          reply = clipLine(cancelRiskLineAnswer(rows, todayBangkok(), { seller: isOwner ? '' : me.name }))
        } catch { reply = '⚠️ ดึงข้อมูลใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'sboard') {
      // (v1.0.1394) สถานะใบจองที่ค้าง แยกหมวด — เจ้าของเห็นทั้งร้าน + เทียบสัปดาห์ก่อน / เซลส์เห็นของตัวเองพร้อมชื่อลูกค้า · คนอื่นพิมพ์ = ข้อความปกติ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (me?.name || isOwner) {
        try {
          const [rows, logs] = await Promise.all([
            runQuery(env, accessToken, 'bookings', null, null, 5000, SBOARD_BOOKING_FIELDS),
            isOwner ? runQuery(env, accessToken, 'delivery_forecast_log', 'date', 'DESCENDING', 10).catch(() => []) : Promise.resolve([]),
          ])
          reply = clipLine(statusBoardLineAnswer(rows, todayBangkok(), { seller: isOwner ? '' : me.name, logs }))
        } catch { reply = '⚠️ ดึงสถานะใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'stock') {
      // (v1.0.1312) รถในสต็อก — ทีมงานที่ลงทะเบียน/เจ้าของเท่านั้น (ลูกค้าพิมพ์ = ข้อความปกติ) · ไม่มีราคา/ต้นทุนในคำตอบ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const [rows, custs] = await Promise.all([
            runQuery(env, accessToken, 'vehicles', null, null, 3000, ['status', 'brand', 'model', 'variant', 'color', 'deleted']),
            runQuery(env, accessToken, 'customers', null, null, 5000, ['stage', 'isLost', 'interestedModel', 'interestedVariant', 'assignedTo', 'deleted']).catch(() => []),
          ])
          // (v1.0.1424) ลูกค้าที่สนใจแต่ละรุ่น — เซลส์นับเฉพาะลูกค้าของตัวเอง เจ้าของนับทั้งร้าน
          const isOwner = owner && owner === userId
          const mineC = isOwner ? custs : custs.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
          reply = clipLine(stockLineAnswer(rows, { q: cmd.q, leadCounts: leadCountByModel(mineC) }))
        } catch { reply = '⚠️ ดึงข้อมูลสต็อกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'announce') {
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const isOwner = !!owner && owner === userId
      if (isOwner || me?.name) {
        try { reply = await lineAnnounce(env, accessToken, cmd, { isOwner, name: me?.name || '' }) } catch { reply = '⚠️ ส่งประกาศไม่สำเร็จ ลองใหม่อีกครั้ง หรือประกาศจากศูนย์บัญชาการในแอป' }
      } else otherMessage = true
    } else if (cmd.type === 'discdecide') {
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try { reply = await lineDecideDiscount(env, accessToken, cmd.code, cmd.ok) || await lineDecideLeave(env, accessToken, cmd.code, cmd.ok) || await lineDecideOther(env, accessToken, cmd.code, cmd.ok) || `🔍 ไม่พบเรื่องรออนุมัติรหัส ${cmd.code} (อาจอนุมัติไปแล้ว) — พิมพ์ "รออนุมัติ" ดูรายการล่าสุด` } catch { reply = '⚠️ บันทึกไม่สำเร็จ ลองใหม่ หรืออนุมัติในแอป' }
        replyQuick = ['รออนุมัติ'] // (v1.0.1853) แตะดูเรื่องที่เหลือต่อได้เลย
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) {
        // (v1.0.1884) อนุมัติด้วยรหัสใน LINE ได้เฉพาะเจ้าของ (ชื่อที่ลงทะเบียนพิมพ์เองได้ — ปลอมได้) → บอกทางในแอปแทนเงียบ
        reply = `🔒 อนุมัติทาง LINE ได้เฉพาะเจ้าของ — ผู้จัดการ/HR อนุมัติในแอป: ศูนย์สั่งการ › ✅ อนุมัติที่นี่${env.ALLOWED_ORIGIN ? `\n👉 ${env.ALLOWED_ORIGIN}/crm/command` : ''}`
      } else otherMessage = true
    } else if (cmd.type === 'barehelp') {
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if ((owner && owner === userId) || (await readSalesTarget(env, accessToken, userId))?.name) { reply = bareHelpText(cmd.kw) || 'พิมพ์ "คำสั่ง" เพื่อดูคำสั่งทั้งหมดครับ'; replyQuick = ['คำสั่ง'] }
      else otherMessage = true
    } else if (cmd.type === 'reqhelp') {
      // (v1.0.1837) พิมพ์คำขอไม่ครบรูปแบบ → บอกวิธีพิมพ์ (เฉพาะคนที่ลงทะเบียน)
      if ((await readSalesTarget(env, accessToken, userId))?.name) { reply = REQ_HELP[cmd.what] || REQ_HELP.leave; replyQuick = ['leave', 'ot', 'claim', 'disc', 'cancel'].includes(cmd.what) ? ['คำขอของฉัน', ...(cmd.what === 'leave' ? ['ใบลาของฉัน'] : [])] : [] }
      else otherMessage = true
    } else if (cmd.type === 'claimreq') {
      // (v1.0.1827) ขอเบิกค่าใช้จ่ายจาก LINE (≤ ฿20,000) → expense_claims รออนุมัติ แจ้งการเงิน/HR/ผู้จัดการ
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try { reply = await lineRequestClaim(env, accessToken, cmd, me.name) } catch { reply = '⚠️ ส่งเบิกไม่สำเร็จ ลองใหม่ หรือเบิกในแอป (หน้า เบิกค่าใช้จ่าย)' }
      } else otherMessage = true
    } else if (cmd.type === 'otreq') {
      // (v1.0.1824) ขอ OT จาก LINE — ต้องมีชื่อในทะเบียนพนักงาน (ใช้เงินเดือนคิดค่าแรงต่อชม.เหมือนหน้า OT)
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try { reply = await lineRequestOt(env, accessToken, cmd, me.name) } catch { reply = '⚠️ ส่งคำขอ OT ไม่สำเร็จ ลองใหม่ หรือขอในแอป (หน้า OT)' }
      } else otherMessage = true
    } else if (cmd.type === 'leavereq') {
      // (v1.0.1822) คนที่ลงทะเบียน LINE: ยื่นใบลาเหมือนหน้า ลางาน ในแอป → HR/ผู้จัดการได้แจ้ง (ในแอป + LINE) · เจ้าของได้รหัสอนุมัติ
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try { reply = await lineRequestLeave(env, accessToken, cmd, me.name) } catch { reply = '⚠️ ส่งใบลาไม่สำเร็จ ลองใหม่ หรือยื่นในแอป (หน้า ลางาน)' }
      } else otherMessage = true
    } else if (cmd.type === 'discreq') {
      // (v1.0.1821) เซลส์ที่ลงทะเบียน: สร้างคำขอส่วนลด (ราคา List จากแคตตาล็อก) → แจ้งผู้จัดการ/เจ้าของ (ในแอป + LINE) พร้อมรหัสอนุมัติ
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try { reply = await lineRequestDiscount(env, accessToken, cmd, me.name) } catch { reply = '⚠️ ส่งคำขอไม่สำเร็จ ลองใหม่ หรือขอในแอป (หน้า ต่อราคา)' }
      } else otherMessage = true
    } else if (cmd.type === 'addlead') {
      // (v1.0.1831) เซลส์ที่ลงทะเบียนเพิ่มลีดเอง → ลูกค้า (ผู้ดูแล = คนพิมพ์) + นัดติดตาม 3 ครั้ง เหมือน + Lead ในแอป
      // (v1.0.2516) เจ้าของเพิ่มได้ด้วย (เช่น แตะ ➕ จากเอกสารที่ AI อ่าน) → ลีดยังไม่มีผู้ดูแล ไปแจกต่อในแอป
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = me?.name ? '' : (env.LINE_TARGET_ID || await readLineTarget(env, accessToken))
      if (me?.name || (owner && owner === userId)) {
        try { reply = await lineAddLead(env, accessToken, cmd.text, me?.name || '') } catch { reply = '⚠️ เพิ่มลีดไม่สำเร็จ ลองใหม่ หรือกด + Lead ในแอป' }
        if (!me?.name && /^✅/.test(String(reply))) { const note = '\n👤 ยังไม่มีเซลส์ดูแล — แจกงานได้ที่ ลูกค้า ในแอป', i = reply.indexOf(MSG_SPLIT); reply = i < 0 ? reply + note : reply.slice(0, i) + note + reply.slice(i) }
      } else otherMessage = true
    } else if (cmd.type === 'reqcancel') {
      // (v1.0.1839) ถอนคำขอของตัวเอง (status pending → cancelled) — ของคนอื่นถอนไม่ได้
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try { reply = await lineCancelRequest(env, accessToken, cmd.code, me.name) } catch { reply = '⚠️ ยกเลิกไม่สำเร็จ ลองใหม่ หรือแจ้งผู้อนุมัติในแอป' }
      } else reply = 'ℹ️ ลงทะเบียนชื่อก่อนครับ พิมพ์ "ลงทะเบียน ชื่อของคุณ"'
    } else if (cmd.type === 'myreq') {
      // (v1.0.1828) ทุกคำขอของคนที่ลงทะเบียน 30 วัน (ชื่อ LINE + ชื่อในทะเบียนพนักงาน)
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try {
          const [got, staff] = await Promise.all([
            Promise.all(APPROVAL_SOURCES.map(src => runQuery(env, accessToken, src.col, null, null, 500, src.key === 'discount' ? ['customer', 'model', 'discount', 'status', 'sales', 'date', 'createdAt', 'deleted'] : src.key === 'leave' ? ['staff', 'type', 'from', 'to', 'status', 'createdAt', 'deleted'] : [...(APPROVAL_DETAIL[src.key]?.fields || []), 'status', 'deleted']).catch(() => []))),
            runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'deleted']).catch(() => []),
          ])
          const key = notifyNorm(me.name)
          const st = (staff || []).find(x => x && !x.deleted && [x.nickname, x.firstName, [x.firstName, x.lastName].filter(Boolean).join(' ')].some(n => n && notifyNorm(n) === key))
          const names = [me.name, ...(st ? [st.nickname, st.firstName, [st.firstName, st.lastName].filter(Boolean).join(' ')] : [])]
          reply = clipLine(myRequestsText(Object.fromEntries(APPROVAL_SOURCES.map((src, i) => [src.key, got[i]])), names, todayBangkok()) || '📨 30 วันนี้คุณยังไม่มีคำขอ — ขอได้เลย เช่น "ขอลาป่วย วันนี้" / "ขอ OT วันนี้ 2 ชม." / "ขอเบิกค่าน้ำมัน 500"')
        } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else reply = 'ℹ️ ลงทะเบียนชื่อก่อนครับ พิมพ์ "ลงทะเบียน ชื่อของคุณ"'
    } else if (cmd.type === 'myleave') {
      // (v1.0.1823) วันลาปีนี้ของคนที่ลงทะเบียน (ชื่อ LINE + ชื่อในทะเบียนพนักงาน)
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try {
          const [rows, staff] = await Promise.all([
            runQuery(env, accessToken, 'leave_requests', null, null, 1000, ['staff', 'type', 'from', 'to', 'days', 'status', 'deleted']),
            runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'startDate', 'deleted']).catch(() => []),
          ])
          const key = notifyNorm(me.name)
          const st = (staff || []).find(x => x && !x.deleted && [x.nickname, x.firstName, [x.firstName, x.lastName].filter(Boolean).join(' ')].some(n => n && notifyNorm(n) === key))
          const names = [me.name, ...(st ? [st.nickname, st.firstName, [st.firstName, st.lastName].filter(Boolean).join(' ')] : [])]
          // (v1.0.3001) สิทธิ์ตามกฎหมาย/บริษัท (settings/leave_policy) + ลาพักร้อนตามอายุงาน
          const policy = await readSettingsDoc(env, accessToken, 'leave_policy')
          reply = clipLine(myLeaveText(rows, names, todayBangkok(), { totals: leaveTotals(policy, st?.startDate || '', +todayBangkok().slice(0, 4), { leaves: rows, names }) }))
        } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else reply = 'ℹ️ ลงทะเบียนชื่อก่อนครับ พิมพ์ "ลงทะเบียน ชื่อของคุณ"'
    } else if (cmd.type === 'mydisc') {
      // (v1.0.1790) ส่วนลดที่เซลส์คนนี้ขอไว้ 30 วัน — รออนุมัติขึ้นก่อน
      const me = await readSalesTarget(env, accessToken, userId)
      if (me?.name) {
        try {
          const rows = await runQuery(env, accessToken, 'price_negotiations', null, null, 500, ['customer', 'model', 'discount', 'discPct', 'status', 'sales', 'date', 'approver', 'deleted'])
          reply = clipLine(myDiscountText(rows, me.name, todayBangkok()) || '💰 30 วันนี้คุณยังไม่ได้ขออนุมัติส่วนลด (ขอได้ที่หน้า ต่อราคา/ขออนุมัติส่วนลด ในแอป)')
        } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else reply = 'ℹ️ ลงทะเบียนชื่อก่อนครับ พิมพ์ "ลงทะเบียน ชื่อของคุณ"'
    } else if (cmd.type === 'discpending') {
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try {
          const url = env.ALLOWED_ORIGIN || ''
          const got = await Promise.all(APPROVAL_SOURCES.map(src => runQuery(env, accessToken, src.col, null, null, 500, src.key === 'discount' ? ['customer', 'model', 'discount', 'discPct', 'status', 'sales', 'date', 'deleted', 'reason'] : src.key === 'leave' ? ['staff', 'type', 'from', 'to', 'days', 'status', 'deleted'] : [...(APPROVAL_DETAIL[src.key]?.fields || []), 'cat', 'status', 'deleted']).catch(() => [])))
          const at = k => got[APPROVAL_SOURCES.findIndex(x => x.key === k)] || [], warn = pendingDoubles({ claims: at('expense'), petty: at('petty'), approvals: at('expappr') })
          const counts = approvalCounts(Object.fromEntries(APPROVAL_SOURCES.map((src, i) => [src.key, got[i]])))
          const disc = pendingDiscountText(got[0])
          // (v1.0.1786) ถาม "รออนุมัติ" = ทุกเรื่อง · ถามส่วนลด = รายการส่วนลด + เรื่องอื่นที่ค้างบรรทัดเดียว
          const others = counts.filter(c => c.key !== 'discount')
          reply = clipLine(cmd.all
            ? (approvalsText(counts, url) ? [approvalsText(counts, url), disc, pendingLeaveText(got[APPROVAL_SOURCES.findIndex(x => x.key === 'leave')]), ...APPROVAL_SOURCES.map((src, i) => APPROVAL_DETAIL[src.key] ? pendingItemsText(src.key, got[i], { max: 4, warn }) : '')].filter(Boolean).join('\n\n') : '✅ ไม่มีเรื่องรออนุมัติ')
            : (disc ? disc + (url ? `\n👉 อนุมัติในแอป: ${url}/crm/price-negotiation` : '') : '✅ ไม่มีส่วนลดที่รออนุมัติ') + (others.length ? `\n📥 รออนุมัติอื่นๆ: ${others.map(c => `${c.icon} ${c.label} ${c.n}`).join(' · ')}` : ''))
        } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else if ((await readSalesTarget(env, accessToken, userId))?.name) {
        // (v1.0.1884) เซลส์พิมพ์ "รออนุมัติ" เคยเงียบ → ดูคำขอของตัวเองแทน
        reply = 'ℹ️ รายการรออนุมัติทั้งร้านดูได้เฉพาะเจ้าของ — ดูเรื่องที่คุณขอไป (ลา/เบิก/ส่วนลด/OT) พิมพ์ "คำขอของฉัน"'
        replyQuick = ['คำขอของฉัน']
      } else otherMessage = true
    } else if (cmd.type === 'stockaged') {
      // (v1.0.1780) รถพร้อมขายที่ค้างสต็อกนาน (ดอกเบี้ยฟลอร์แพลนเดินทุกวัน) — ทีมงานที่ลงทะเบียน/เจ้าของ
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const rows = await runQuery(env, accessToken, 'vehicles', null, null, 3000, ['status', 'brand', 'model', 'variant', 'color', 'year', 'arrivedAt', 'deleted', ...(cmd.value ? ['price', 'listPrice', 'salePrice'] : [])])
          reply = clipLine(stockQAnswer({ vehicles: rows, spec: cmd.value ? { value: true, model: '', brand: '', color: '' } : cmd.oldYear ? { oldYear: true } : { aged: true, ...(cmd.days ? { agedDays: cmd.days } : {}) }, today: todayBangkok() }).text)
        } catch { reply = '⚠️ ดึงข้อมูลสต็อกไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'findocs') {
      // (v1.0.2076) เอกสารยื่นไฟแนนซ์ตามอาชีพ — ทีมงานที่ลงทะเบียน/เจ้าของ · กล่องที่ 2 = ข้อความกดค้างคัดลอกส่งลูกค้า
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        // (v1.0.2077) "เอกสารไฟแนนซ์ วิภา" → อาชีพจากข้อมูลลูกค้า (เซลส์: ลูกค้าของตัวเอง / เจ้าของ: ทุกคน)
        let occ = cmd.occupation || '', who = '', head = ''
        if (cmd.name) {
          try {
            const isOwner = owner && owner === userId
            const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'occupation', 'idExpiry', 'companyId', 'isLost', 'deleted'])
            const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
            const pk = pickTouchTarget(mine, cmd.name)
            if (pk.customer) {
              who = custFullName(pk.customer); occ = pk.customer.occupation || ''
              head = occ ? `👤 ${who} · อาชีพ ${occ}\n` : `👤 ${who} · ยังไม่ได้บันทึกอาชีพ (แก้ได้ในข้อมูลลูกค้า) — ส่งรายการทั่วไปให้ก่อน\n`
            } else head = pk.reply + '\n\n'
          } catch { /* ค้นไม่ได้ก็ส่งรายการทั่วไป */ }
        }
        reply = head + finDocsStaffText(occ) + (occ || cmd.name ? '' : '\n\n💡 ระบุอาชีพหรือชื่อลูกค้าได้ เช่น "เอกสารไฟแนนซ์ เจ้าของกิจการ" / "เอกสารไฟแนนซ์ วิภา"')
          + `${MSG_SPLIT}💬 ข้อความส่งลูกค้า (กดค้างที่กล่องถัดไป → คัดลอก)${MSG_SPLIT}${finDocsCustomerText(occ, who)}`
      } else otherMessage = true
    } else if (cmd.type === 'holiday') {
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const hs = await runQuery(env, accessToken, 'holidays', null, null, 500, ['date', 'name', 'type', 'showroomOpen', 'deleted', 'departments'])
          reply = clipLine(cmd.date ? holidayDateText(hs, cmd.date) : cmd.year ? holidayYearText(hs, cmd.year) : holidayListText(hs, todayBangkok()))
        } catch { reply = '⚠️ ดึงปฏิทินวันหยุดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'office') {
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      const boss = !!owner && owner === userId
      if (!me?.name && !boss) otherMessage = true
      else if (OFFICE_TOPICS[cmd.topic].gate && !boss) reply = `${officeDeny(cmd.topic)} — ใน LINE ตอบเฉพาะเจ้าของร้าน เปิดดูในแอปตามสิทธิ์ของคุณได้ครับ`
      else try {
        const T = OFFICE_TOPICS[cmd.topic]
        const rows = await Promise.all(T.cols.map(c => runQuery(env, accessToken, c, null, null, 2000)))
        reply = clipLine(`${officeAnswer(cmd.topic, Object.fromEntries(T.cols.map((c, i) => [c, rows[i]])), { today: todayBangkok(), q: cmd.q })}\n\n${env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev'}${T.page}`)
      } catch { reply = '⚠️ ดึงข้อมูลไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
    } else if (cmd.type === 'promo') {
      // (v1.0.1319) โปรที่ใช้ได้วันนี้ (เฉพาะที่บอกลูกค้าได้ — ไม่มีมาร์จิ้น/ค่าบริหาร/รางวัล) · ทีมงานที่ลงทะเบียน/เจ้าของเท่านั้น
      const me = await readSalesTarget(env, accessToken, userId)
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (me?.name || (owner && owner === userId)) {
        try {
          const rows = await runQuery(env, accessToken, 'sales_programs', null, null, 1000)
          const progs = rows.filter(r => r && !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id }))
          let extra = ''
          // (v1.0.2478) "โปรใกล้หมด" → ใบเสนอที่แคมเปญจะหมดใน 7 วัน (ของฉัน / เจ้าของเห็นทั้งร้าน) = ลูกค้าที่ต้องรีบปิด
          if (promoLineSpec(cmd.q).ending) {
            const today = todayBangkok()
            const qs = (await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, ['status', 'customerName', 'customerId', 'phone', 'vehicleLabel', 'model', 'sentDate', 'createdDate', 'validUntil', 'payType', 'promoUntil', 'bookingId', 'salesperson', 'deleted']).catch(() => []))
              .filter(q => q && !q.deleted && !q.bookingId && ['draft', 'sent'].includes(q.status) && (!me?.name || normSalesName(q.salesperson) === normSalesName(me.name)))
              .map(q => ({ q, pl: quotePromoLeft(q, today) })).filter(x => x.pl != null && x.pl >= 0 && x.pl <= 7 && String(x.q.validUntil || '9999').slice(0, 10) >= today).sort((a, b) => a.pl - b.pl)
            if (qs.length) extra = `\n\n👥 ใบเสนอที่แคมเปญจะหมดใน 7 วัน — ${qs.length} ราย (โทรชวนจองก่อน)\n` + qs.slice(0, 8).map(({ q, pl }) => `• ${q.customerName || 'ลูกค้า'}${q.vehicleLabel || q.model ? ` (${String(q.vehicleLabel || q.model).trim()})` : ''} · ${pl === 0 ? 'หมดวันนี้' : `อีก ${pl} วัน`}${!me?.name && q.salesperson ? ` · ${q.salesperson}` : ''}`).join('\n') + (qs.length > 8 ? `\n…และอีก ${qs.length - 8} ราย` : '')
          }
          reply = clipLine(promoLineAnswer(progs, cmd.q, todayBangkok()) + extra)
        } catch { reply = '⚠️ ดึงข้อมูลโปรไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'fcall') {
      // (v1.0.1442) เฉพาะเจ้าของ — ตัวเลขทั้งร้านรวมรายได้ · คนอื่นพิมพ์ = ข้อความปกติ
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try { reply = clipLine(await buildForecastOverviewText(env, accessToken)) } catch { reply = '⚠️ ดึงข้อมูลคาดการณ์ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'forecast') {
      // (v1.0.1256) เฉพาะเจ้าของ (ปลายทางรายงาน) — การสั่งรถเป็นเรื่องของเจ้าของ คนอื่นพิมพ์ = ข้อความปกติ
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (owner && owner === userId) {
        try { reply = clipLine(await buildForecastText(env, accessToken)) } catch { reply = '⚠️ ดึงข้อมูลคาดการณ์ไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
      } else otherMessage = true
    } else if (cmd.type === 'unregister') {
      await deleteSalesTarget(env, accessToken, userId)
      reply = '✅ ยกเลิกการรับเตือนงานค้างแล้วครับ'
    } else {
      otherMessage = true
    }
    // ข้อความทั่วไป หรือคำสั่งที่คนพิมพ์ไม่มีสิทธิ์ใช้ (เช่น ลูกค้าพิมพ์ "หา รถ") → ทำแบบข้อความปกติ (จับ Lead ได้ตามเดิม)
    if (otherMessage) {
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      if (!owner) {
        // ยังไม่มีปลายทางรายงานเจ้าของ → คนแรกที่ทักคือเจ้าของ (พฤติกรรมเดิม) — เดิมทุกข้อความที่เข้ามาจะเขียนทับ
        // ปลายทางเจ้าของทุกครั้ง พอเซลส์เริ่มทัก OA รายงานเจ้าของจะไปเข้า LINE เซลส์แทน จึงเขียนครั้งแรกครั้งเดียว
        await writeLineTarget(env, accessToken, userId)
        reply = '✅ ลงทะเบียนรับรายงานประจำวัน LAMOM ONE เรียบร้อยแล้วครับ'
      } else if (cmd.type === 'none' && ev.type === 'message' && ev.message?.type === 'text' && (!ev.source?.type || ev.source.type === 'user') && String(ev.message.text || '').trim()
        && (userId === owner || (await readSalesTarget(env, accessToken, userId))?.name)) {
        // (v1.0.1660) เจ้าของ/เซลส์ถามแล้วระบบไม่เข้าใจ → ไม่เงียบ ตอบตัวอย่างคำถามใกล้เคียง + จดคำถามไว้ปรับปรุง
        // (v1.0.2006) พิมพ์ชื่อลูกค้าเฉยๆ "วิภา" / "คุณสมชาย ใจดี" → ถ้าตรงลูกค้าของตัวเอง ตอบเหมือน "หา วิภา"
        const bare = await lineBareNameFind(env, accessToken, ev.message.text, userId === owner ? '' : (await readSalesTarget(env, accessToken, userId))?.name || '').catch(() => '')
        if (bare) reply = bare
        else if ((reply = await lineNameNote(env, accessToken, ev.message.text, userId === owner ? '' : (await readSalesTarget(env, accessToken, userId))?.name || '', userId === owner ? 'เจ้าของ' : (await readSalesTarget(env, accessToken, userId))?.name || '').catch(() => ''))) { /* (v1.0.2034) ชื่อ + เรื่องเล่า = จดโน้ต */ }
        // (v1.0.2869) คำถามสินค้า/เงื่อนไขร้าน → AI ตอบจากคลังความรู้ของร้าน (ไม่มีในคลัง = ตอบแบบเดิม)
        else if (isKbQuestion(ev.message.text) && (reply = clipLine(await lineKbAnswer(env, ev.message.text, (await Promise.all(['kb_articles', 'product_knowledge'].map(c => runQuery(env, accessToken, c, null, null, 500, null).catch(() => [])))).flat(), todayBangkok()).catch(() => '')))) { /* ตอบแล้ว */ }
        else {
          reply = lineUnknownReply(ev.message.text, { appUrl: env.ALLOWED_ORIGIN || 'https://lamom-one.pages.dev' })
          if (reply) reply += faqHint(ev.message.text, userId === owner) // (v1.0.2916)
          if (reply) await logUnknownLine(env, accessToken, ev.message.text).catch(() => {})
        }
      } else if (userId === owner && cmd.type !== 'none' && (!ev.source?.type || ev.source.type === 'user')) {
        // (v1.0.2874) เจ้าของพิมพ์คำสั่งส่วนตัว (ลา/OT/เบิก/ขอส่วนลด/นัดของฉัน) แต่ยังไม่มีชื่อผูกกับ LINE → บอกวิธี (เดิมเงียบ)
        reply = 'ℹ️ คำสั่งนี้บันทึกในชื่อของแต่ละคนครับ พิมพ์ "ลงทะเบียน ชื่อของคุณ" ก่อน แล้วส่งใหม่อีกครั้ง'
      } else if (userId !== owner && ev.type === 'message' && !(await readSalesTarget(env, accessToken, userId))?.name) {
        // ลูกค้าทักมา → เก็บลงกล่องแชต LINE OA ในแอป (หน้าเชื่อมช่องทาง) ให้ทีมตอบจากแอปได้ — ล้มเหลวไม่กระทบส่วนอื่น
        await recordLineInbound(env, accessToken, ev)
        await afterCustomerLine(env, accessToken, ev, null)
      }
    }
    if (reply && !/^🤖 (?:คำถามนี้ LINE ยังตอบ|ยังไม่เข้าใจ)|^⚠️/.test(reply) && ev.message?.type === 'text' && (!ev.source?.type || ev.source.type === 'user')) await saveLastAsk(env, accessToken, userId, ev.message.text).catch(() => false)
    // ข้อความอื่น (เช่น ลูกค้าทักมา) ไม่ตอบอะไร — OA นี้อาจเป็นช่องทางคุยกับลูกค้าด้วย
    if (reply && ev.replyToken && env.LINE_CHANNEL_ACCESS_TOKEN) {
      await fetch('https://api.line.me/v2/bot/message/reply', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyToken: ev.replyToken, messages: lineMessages(reply, { quickTexts: replyQuick, quickItems: waitDocQuick(reply), quick: approvalCodesIn(reply).length > 0 && (env.LINE_TARGET_ID || await readLineTarget(env, accessToken).catch(() => '')) === userId }) }),
      }).catch(() => {})
    }
  }
  return json({ ok: true }, 200, cors)
}

// (v1.0.1694) รายชื่อที่ควรโทรวันนี้ทาง LINE — เลยนัด → นัดวันนี้ → Hot/Warm ที่เงียบ (เบอร์แตะโทรได้ใน LINE)
export function callListLineText({ customers = [], followups = [], vehicles = [], today, owner = false }) {
  const readyByModel = new Map()
  ;(vehicles || []).filter(v => v && !v.deleted && ['available', 'pdi'].includes(v.status)).forEach(v => { const k = modelKey(v); if (k) readyByModel.set(k, (readyByModel.get(k) || 0) + 1) })
  const list = callList({ customers, followups, today, readyByModel, limit: 10 })
  if (!list.length) return '📞 วันนี้ไม่มีลูกค้าที่ต้องโทรตาม — ไม่มีนัดเลยกำหนด/นัดวันนี้ และลูกค้า Hot/Warm ติดต่อภายใน 3 วันแล้ว 👍'
  return [`📞 ควรโทรวันนี้ ${list.length} คน (เร่งด่วนก่อน)`, ...list.map((r, i) => {
    const c = r.customer, name = [c.firstName, c.lastName].filter(Boolean).join(' ') || c.nickname || 'ลูกค้า'
    return `${i + 1}. ${name}${r.phone ? ' · ' + r.phone : ' (ไม่มีเบอร์)'}\n   ${r.why}${c.interestedModel ? ' · 🚗 ' + c.interestedModel : ''}${owner && c.assignedTo ? ' · 👤 ' + c.assignedTo : ''}`
  })].join('\n')
}

// (v1.0.1688) ลิงก์ฟอร์มลีดประจำตัวเซลส์ทาง LINE — หา user ในแอปที่ชื่อตรงกับชื่อที่ลงทะเบียน LINE ไว้ (ชื่อซ้ำ/ไม่เจอ = ไม่เดา)
export function myLinkLineText(name, users = []) {
  const ok = (users || []).filter(u => u && !u.deleted && u.active !== false && u.role !== 'pending' && normSalesName(u.displayName) && normSalesName(u.displayName) === normSalesName(name))
  if (ok.length !== 1) return `ℹ️ ${ok.length ? 'มีผู้ใช้ชื่อ' : 'ไม่พบผู้ใช้ในแอปชื่อ'} "${name}"${ok.length ? ' มากกว่า 1 คน' : ''} — เปิดหน้า My Day ในแอปเพื่อดู QR/ลิงก์ของคุณได้เลยครับ`
  const u = ok[0]
  return myLinkAnswer({ uid: u.id, name: u.displayName, url: sellerCardUrl(u.id, u.displayName) }).text.replace(' · กด 📋 คัดลอก แล้วส่งทาง LINE/SMS ได้เลย', ' · กดค้างที่ลิงก์เพื่อคัดลอก แล้วส่งต่อให้ลูกค้าได้เลย')
}

// "ลงทะเบียน สมชาย" / "ลงทะเบียนเซลส์: สมชาย" / "register Somchai" → { type:'register', name }, "ยกเลิก" → unregister
// (v1.0.2048) "โทรแล้ว วิภา สนใจ S07\nมานีไม่รับสาย\nโทรแล้ว สมชาย รอโบนัส" → { type: 'callbatch', items }
const BATCH_TYPES = ['touch', 'noanswer', 'interest']
export function parseCallBatch(text) {
  const lines = String(text || '').split(/\r?\n/).map(x => x.replace(/^\s*(?:[-•*·]|\d{1,2}[.)])\s*/, '').trim()).filter(Boolean)
  if (lines.length < 2 || lines.length > 15) return null
  const items = []
  for (const line of lines) {
    const c = parseLineCommand(line)
    if (!c || !BATCH_TYPES.includes(c.type)) return null
    items.push({ ...c, line })
  }
  return { type: 'callbatch', items }
}

let rewriteDepth = 0 // (v1.0.2928) กันประโยคที่แปลงวนกันเอง
// (v1.0.3174) คำสั่งที่บันทึกข้อมูล แต่ "ชื่อ/เรื่อง" เป็นแค่คำถาม/คำวัน ("ขอลาวันนี้กี่ราย" · "เตือนพรุ่งนี้ยัง" · "ส่งใบเสนอวันนี้แล้ว" · "ยื่นไฟแนนซ์เดือนนี้")
// = คำถาม ไม่ใช่คำสั่ง → ไม่ทำอะไร (เดิมยื่นใบลาเหตุผล "กี่ราย" / ตั้งเตือนชื่อ "ยัง" / หาลูกค้าชื่อ "วันนี้")
const LINE_WRITE_TYPES = new Set(['lost', 'plan', 'tdbook', 'apptchange', 'leavereq', 'otreq', 'noanswer', 'quoteresult', 'withdrawlink', 'promocust', 'note', 'touch', 'remind', 'taskdone', 'tdresult', 'dlvset', 'finapply', 'findocsgot', 'apptarrive', 'paycust', 'giftset', 'setphone', 'setocc', 'setpref', 'reassign', 'discreq', 'claimreq', 'carchange', 'refund', 'interest', 'tradeinadd'])
const FILLER_WORD = /^(?:หา|ติด|ไม่|ยัง|แล้ว|เท่าไหร่|เท่าไร|กี่\S*|มีใคร|ใคร(?:บ้าง)?|บ้าง|อะไร|ไหน|วันนี้|พรุ่งนี้|เมื่อวาน|มะรืน(?:นี้)?|สัปดาห์(?:นี้|หน้า)|อาทิตย์(?:นี้|หน้า)|เดือน(?:นี้|หน้า))(?:\s*(?:เท่าไหร่|เท่าไร|ยัง|แล้ว|บ้าง|มีใคร|ใครบ้าง|กี่\S*))?$/
export function lineFillerCommand(r) {
  if (!r || !LINE_WRITE_TYPES.has(r.type)) return false
  const v = String(r.type === 'leavereq' || r.type === 'otreq' ? (r.reason || '') : r.type === 'remind' ? (r.title || '') : r.type === 'note' ? ((r.words || [])[0] || '') : (r.q || '')).trim()
  if (['touch', 'tradeinadd'].includes(r.type) && /^(?:อะไร|ยังไง|ยัง|บ้าง|เหรอ|หรอ)$/.test(String(r.note ?? r.car ?? '').trim())) return true // (v1.0.3178) "มาลีโทรแล้วอะไร" · "มาลีเทิร์นรถยัง"
  if (!v) return false
  if (FILLER_WORD.test(v)) return true
  // "ทีมเลื่อนนัดพรุ่งนี้" · "เซลส์โทรแล้ว" · "ลูกค้าที่ทดลองขับวันนี้" → คำรวม ไม่ใช่ชื่อลูกค้า
  return !['leavereq', 'otreq', 'remind'].includes(r.type) && /^(?:(?:ทีม|เซลส์|เซลล์|เซล|ลูกค้า|ใคร|ลีด|ใบจอง|ใบเสนอ|รถ|ทุกคน|ทั้งหมด)(?:ที่)?(?:ติด)?(?:\s+(?:วันนี้|พรุ่งนี้|เมื่อวาน))?|(?:ฉัน|ผม|หนู|เรา)(?:ไม่|\s+(?:วันนี้|พรุ่งนี้|เมื่อวาน))?|คน(?:ที่|ไหน)?|ที่(?:ไม่)?)$/.test(v)
}
export function parseLineCommand(text) {
  // (v1.0.3201) "พี่ นัด มาลี…" / "น้องลามิ ขอลาป่วยพรุ่งนี้" / "มาลีไม่รับสายค้าบ 🙏" — ตัดคำเรียก/คำลงท้ายก่อนอ่านคำสั่ง (เดิมไม่ทำอะไร หรือตอบเป็นรายการ)
  if (typeof text === 'string' && !/\n/.test(text.trim())) {
    const t2 = text.trim()
      .replace(/^(?:(?:พี่|แอดมิน|admin|บอท|bot)\s+|(?:น้อง\s*)?(?:ลามิ|lami)\s*[,:]?\s*|รบกวน(?:หน่อย)?\s*|ช่วย(?=นัด|ลา|ขอ|เบิก|บันทึก|จด|เลื่อน|ยกเลิก|ปิด|ลง)\s*)/i, '')
      .replace(/(?:\s*(?:ค้าบ|คับ|ครับผม|(?<![ก-๙])ค่า|(?<!ห)น้า|จ้า|จ้ะ|นะคะ|นะครับ)|\s*[🙏😊👍!~]+|\s*\.{2,})+\s*$/u, '').trim()
    if (t2 && t2 !== text.trim() && t2.length >= 3) return parseLineCommand(t2)
  }
  // (v1.0.3232) "ตรวจโพสต์ <ข้อความ>" — ต้องมาก่อน เพราะข้อความโพสต์มีคำสั่งอื่นปนได้
  { const p = typeof text === 'string' ? postCheckAsk(text) : ''; if (p) return { type: 'postcheck', text: p } }
  // (v1.0.3223) ขั้นตอนงานในร้าน — ต้องมาก่อน เพราะ "พิมพ์ใบจอง…" ถูกตัดคำว่า "พิมพ์" ออกด้านล่าง
  { const h = typeof text === 'string' && !/\n/.test(text.trim()) ? howtoAsk(text.trim()) : ''; if (['wdsteps', 'bkprint', 'mkquote', 'dlvcheck', 'needincome', 'myslip', 'pwreset'].includes(h)) return { type: 'howto', what: h } }
  // (v1.0.3224) "walk in วันนี้" / "มีใครมาโชว์รูมบ้าง" → รายการ walk-in (เดิม LINE ไม่เข้าใจ)
  if (typeof text === 'string' && text.length <= 60 && !/\n/.test(text.trim())) { const n = normalizeQuery(text.trim()); if (/^(?:วันนี้|เมื่อวาน)?\s*(?:มี)?\s*(?:ใคร|ลูกค้า)?\s*(?:มา|เข้า(?:มา)?)?\s*(?:ที่)?\s*(?:walk\s*-?\s*in|โชว์รูม|วอล์?คอิน)\s*(?:วันนี้|เมื่อวาน|สัปดาห์นี้|เดือนนี้)?\s*(?:บ้าง|กี่คน|ไหม|มั้ย)?$/i.test(n)) { const o = parseOpsSpec(n); if (o?.kind === 'walkin') { const { kind, ...spec } = o; return { type: 'ops', kind, spec, q: text.trim() } } } }
  // (v1.0.3208) "ของแต่งขายได้เท่าไหร่เดือนนี้" (เคยเป็นยอดของเซลส์ชื่อ "ของแต่ง") · "อัตราลูกค้ามาโชว์รูมแล้วจอง"
  if (typeof text === 'string' && text.length <= 60 && !/\n/.test(text.trim())) { const t = text.trim(); const o = /ของแต่ง|อุปกรณ์|ประกัน|^อัตรา|วัน\s*ไหน|ช่วง\s*(?:ไหน|เวลา)|กี่โมง|รุ่น.*(?:ถอน|ยกเลิก)|(?:ถอน|ยกเลิก).*รุ่น/.test(t) ? parseOpsSpec(normalizeQuery(t)) : null
    if (o && (['addonsales', 'closerate', 'peak'].includes(o.kind) || (o.kind === 'withdrawn' && o.byModel))) { const { kind, ...spec } = o; return { type: 'ops', kind, spec, q: t } } }
  // (v1.0.3315) เช็กระยะตามรุ่น แผนงาน รถที่ยังไม่มีรูป ฯลฯ — ถามแบบเดียวกับใน LAMI
  if (typeof text === 'string' && !/\n/.test(text.trim())) { const p = planAsk(text.trim()); if (p && !['reportok', 'ottop'].includes(p.kind)) { const { kind, who, ...spec } = p; return { type: 'ops', kind: 'pa_' + kind, spec: { ...spec, ...(who ? { nm: who } : {}) }, q: text.trim() } } }
  // (v1.0.3318) เรื่องในร้านที่ LAMI ตอบได้แต่ไลน์ยังไม่ได้ (รถสำรอง รถฝากขาย คำชม การแข่ง จังหวัดลูกค้า …)
  const hl = typeof text === 'string' && !/\n/.test(text.trim()) ? houseLine(text.trim()) : null
  if (hl && HOUSE_FIRST.has(hl.kind)) return hl
  let r = parseLineCommandRaw(thaiMonthDates(text).replace(/^(\s*ขอ\s*ลา[^\n]*?)วันที่\s*(?=\d)/, '$1')) // (v1.0.3190) "28 ธ.ค." → "28/12" · "ขอลากิจ วันที่ 5 ม.ค."
  if (hl && (!r || ['none', 'find'].includes(r.type))) return hl
  // (v1.0.3214) "ลูกค้าที่บอกว่าแพง" เคยเป็นคำสั่งจดโน้ตให้ลูกค้าชื่อ "ลูกค้าที่…" · "ลูกค้าที่ปิดไม่ได้เพราะไฟแนนซ์" เคยหาลูกค้าชื่อนั้น → ถามรายการแทน
  if ((!r || ['note', 'find', 'none'].includes(r.type)) && typeof text === 'string' && /^\s*ลูกค้า\s*(?:ที่|คนที่|คนไหน)/.test(text) && !/\n/.test(text.trim())) { const o = parseOpsSpec(normalizeQuery(text.trim())); if (o && LINE_OPS[o.kind]) { const { kind, ...spec } = o; return { type: 'ops', kind, spec, q: text.trim() } } }
  if (r && LINE_WRITE_TYPES.has(r.type) && r.type !== 'promocust' && !/\n/.test(String(text || '').trim()) && /แล้ว\s*(?:หรือ|รึ)?\s*ยัง\s*(?:ครับ|คะ|ค่ะ|คับ|จ้ะ)?\s*[?？]?$|(?:เหรอ|หรอ|หรือ|หรือเปล่า|รึเปล่า|ใช่ไหม|ใช่มั้ย|เมื่อไหร่|เมื่อไร|ตอนไหน|กี่ครั้ง|กี่รอบ)\s*(?:ครับ|คะ|ค่ะ|คับ|จ้ะ)?\s*[?？]?$/.test(String(text || '').trim())) return { type: 'none' } // (v1.0.3176) "มาลีโทรแล้วยัง" = คำถาม (เดิมบันทึกว่าโทรแล้ว)
  // (v1.0.3183) "ร่างข้อความแจ้งรถมาถึงแล้ว" (เดิมหาใบจองชื่อ "ร่างข้อความแจ้ง") · "ลูกค้าบอกว่าไปซื้อที่อื่นแล้ว" (เดิมจะปิดลูกค้าชื่อ "บอกว่า") → ร่างข้อความ
  if (r && (r.type === 'dlvmsg' || r.type === 'lost') && /^(?:ร่าง|เขียน|ข้อความ|บอกว่า|ลูกค้า|แจ้ง)/.test(String(r.q || '').replace(/\s+/g, ''))) return { type: 'draft', text: String(text || '').trim() }
  // (v1.0.3184) "ลูกค้าถามว่าจองแล้ว" / "ตอบลูกค้าว่าไม่สนใจแล้ว" / "ร่างข้อความรอโปร" / "ช่วยร่างไลน์รถมาถึงแล้ว" — เรื่องที่ลูกค้าพูด หรือขอร่างข้อความ ไม่ใช่คำสั่งบันทึก (เดิมจอง/ปิด/มาถึง ให้ลูกค้าชื่อ "ถามว่า")
  { const flat = String(text || '').replace(/\s+/g, '')
    if (r && r.type !== 'draft' && (LINE_WRITE_TYPES.has(r.type) || r.type === 'dlvmsg' || r.type === 'lost') && !/\n/.test(String(text || '').trim()) && /^(?:ลูกค้า(?:ที่|คนที่)?(?:บอก|ถาม|อยากรู้|สงสัย|กังวล|ขอ)|(?:ช่วย|ขอ)?(?:ร่าง|เขียน)(?:ข้อความ|ไลน์|แชท|คำตอบ)|ตอบลูกค้า)/.test(flat)) return /^(?:ลูกค้า(?:ที่|คนที่)?ขอ)/.test(flat) && !/ว่า/.test(flat) ? { type: 'none' } : { type: 'draft', text: String(text || '').trim() } }
  // (v1.0.3184) "ลูกค้าถามว่านัดทดลองขับ…" / "ตอบลูกค้าว่า…" = อยากได้คำตอบส่งลูกค้า ไม่ใช่รายงาน
  if (r && r.type !== 'draft' && !/\n/.test(String(text || '').trim()) && /^(?:ลูกค้า(?:ที่|คนที่)?(?:ถาม|อยากรู้|สงสัย)ว่า|ตอบลูกค้า)/.test(String(text || '').replace(/\s+/g, '')) && !(r.type !== 'none' && !LINE_WRITE_TYPES.has(r.type) && r.type !== 'dlvmsg' && /(?:ไหม|มั้ย|เท่าไหร่|เท่าไร|กี่|อะไร|ยังไง|หรือเปล่า|รึเปล่า)\s*[?？]?$/.test(String(text || '').trim()))) return { type: 'draft', text: String(text || '').trim() }
  // (v1.0.3187) "มาลีโทรมาว่าจองแล้ว" / "มาลีทักมา จองแล้ว" → บันทึกการติดต่อพร้อมโน้ต (เดิมบันทึกจอง/ปิด ให้ลูกค้าชื่อ "มาลีโทรมาว่า")
  //              "บอกมาลีว่ารถมาแล้ว" → ร่างข้อความส่งมาลี · "ลูกค้าโทรมาว่า…" (ไม่มีชื่อ) → ไม่บันทึก
  { const one = String(text || '').trim()
    if (!/\n/.test(one)) {
      const flat = one.replace(/\s+/g, ' ')
      const EXC = /^(?:ลูกค้า|ใคร|ทีม|เซลส์|หัวหน้า|ผู้จัดการ|เจ้าของ|ฉัน|ผม|หนู|เรา|แฟน|เขา|คน|แอดมิน|บอส)$/
      const ch = flat.match(/^(?:คุณ)?([ก-๙]{2,20}?)\s*(โทรมา|ทักมา|ไลน์มา|แชทมา|ส่งข้อความมา|อินบ็อกซ์มา)\s*(?:บอก)?\s*(?:ว่า\s*|\s+)(\S.{1,})$/)
      if (ch && !EXC.test(ch[1])) return { type: 'touch', q: ch[1], note: `${ch[2]} ว่า${ch[3].trim()}`, via: /โทร/.test(ch[2]) ? 'call' : 'line' }
      if (ch && EXC.test(ch[1]) && r && (LINE_WRITE_TYPES.has(r.type) || r.type === 'dlvmsg')) return { type: 'none' }
      const tell = flat.match(/^(?:ฉัน|ผม|หนู)?\s*(?:บอก|แจ้ง)\s*(?:คุณ)?([ก-๙]{2,20}?)\s*ว่า\s*(\S.{1,})$/)
      if (tell && !EXC.test(tell[1]) && !/^(?:ทีม|ทุกคน|ผู้จัดการ|หัวหน้า|ฝ่าย|บัญชี|การเงิน|ช่าง|ศูนย์|ไฟแนนซ์|ประกัน|แอดมิน|เซลส์|สต็อก|ธุรการ|การตลาด|HR)/.test(tell[1])) return { type: 'draft', text: one }
      const inf = flat.match(/^(?:คุณ)?([ก-๙]{2,20}?)\s*แจ้ง\s*ว่า\s*(\S.{1,})$/)
      if (inf && !EXC.test(inf[1])) return { type: 'note', words: [inf[1], 'แจ้งว่า' + inf[2].trim()] }
    } }
  // (v1.0.3186) "มาลีถามว่าจองแล้ว" → ร่างคำตอบ · "มาลีบอกว่าแพงไป" → จดที่มาลี (เดิมเป็นคำสั่งจอง/ปิด/มาถึง ให้ลูกค้าชื่อ "มาลีถามว่า")
  { const one = String(text || '').trim(), m = !/\n/.test(one) && one.replace(/\s+/g, '').match(/^(?:คุณ)?([ก-๙]{2,20}?)(บอก|ถาม|อยากรู้|สงสัย)ว่า(.{2,})$/)
    if (m && !/^(?:ลูกค้า\S*|ใคร|ทีม|เซลส์|หัวหน้า|ผู้จัดการ|เจ้าของ|ฉัน|ผม|หนู|เรา|แฟน|พี่|น้อง|เขา|คน|แอดมิน|บอส)$/.test(m[1]) && (!r || r.type !== 'draft')) {
      if (m[2] !== 'บอก') { if (r && r.type !== 'none' && !LINE_WRITE_TYPES.has(r.type) && r.type !== 'dlvmsg' && /(?:ไหม|มั้ย|เท่าไหร่|เท่าไร|กี่|อะไร|ยังไง|หรือเปล่า|รึเปล่า)\s*[?？]?$/.test(one)) return r; return { type: 'draft', text: one } } // "วิภาถามว่ามีรถพร้อมส่งไหม" = ตอบสต็อก
      return { type: 'note', words: [m[1], 'บอกว่า' + one.replace(/^.*?บอก\s*ว่า\s*/, '')] }
    }
    if (m && r && (LINE_WRITE_TYPES.has(r.type) || r.type === 'dlvmsg') && new RegExp(`^${m[1]}`).test(String(r.q || r.words?.[0] || '').replace(/\s+/g, ''))) return { type: 'none' } } // "หัวหน้าบอกว่าจองแล้ว"
  if (r && r.type === 'lost' && /^ปิด(?:การขาย)?\s*\S/.test(String(r.q || ''))) r.q = String(r.q).replace(/^ปิด(?:การขาย)?\s*/, '') // "ปิดมาลี ซื้อที่อื่นแล้ว"
  // (v1.0.3188) "นัด มาลี พรุ่งนี้ 10 โมง\nนัด สมพร ศุกร์ 14:00" / "มาลีจองแล้ว\nสมพรขอคิดก่อน" — หลายคำสั่งปนกัน เดิมรวมเป็นคำสั่งเดียว (นัดลูกค้าชื่อ "มาลี พรุ่งนี้ 10 โมง นัด สมพร")
  if (r && r.type !== 'callbatch' && LINE_WRITE_TYPES.has(r.type) && /\n/.test(String(text || '').trim())) {
    const lines = String(text || '').split(/\r?\n/).map(x => x.replace(/^\s*(?:[-•*·]|\d{1,2}[.)])\s*/, '').trim()).filter(Boolean)
    if (lines.length >= 2 && lines.length <= 15 && lines.filter(l => LINE_WRITE_TYPES.has(parseLineCommandRaw(l)?.type) || parseLineCommandRaw(l)?.type === 'temp').length >= 2) return { type: 'multicmd', lines }
  }
  // (v1.0.3197) "นัด วันที่ 30 มีใคร" / "ส่งใบเสนอพรุ่งนี้ไหม" / "เลื่อนนัดวันที่ 30 กี่คน" = คำถาม (เดิมนัด/เลื่อนนัดให้ลูกค้าชื่อ "วันที่ 30")
  // (v1.0.3198) "มาลีเลือกสียัง" / "มาลีเทิร์นหรือยัง" = ถาม (เดิมบันทึกสี "ยัง" / เปิดรถเทิร์นชื่อ "หรือยัง")
  // (v1.0.3199) "มาลียังไม่รับสาย/ยังไม่มา" ชื่อลูกค้าไม่ติด "ยัง" · "มาลียังไม่ตัดสินใจ/ไม่ทดลองขับ" = สถานะของมาลี (จดโน้ต) ไม่ใช่รายการทั้งทีม
  if (r && (r.type === 'noanswer' || r.type === 'apptarrive') && typeof r.q === 'string' && /\S{2,}ยัง$/.test(r.q)) r = { ...r, q: r.q.replace(/ยัง$/, '') }
  { const m = String(text || '').trim().match(/^(?:คุณ)?([ก-๙]{2,15}?)\s*(?:ยัง)?\s*ไม่(?:ได้)?\s*(?:ทดลองขับ|ลองขับ|ตัดสินใจ)$/)
    if (m && r && r.type !== 'none' && !/^(?:ลูกค้า|ใคร|ทีม|เซลส์|คน|ฉัน|ผม|หนู|เรา|ทุกคน|พวก|โทร)|แล้ว$/.test(m[1])) return { type: 'none' } }
  // (v1.0.3200) "มาลีป่วย ขอเลื่อนนัด" (ไม่บอกวัน) / "มาลีมาดูรถกับสามี" = เล่าเรื่องลูกค้า → จดโน้ต (เดิมหานัดของ "มาลีป่วย" / ตอบ walk-in ทั้งร้าน)
  { const tt = String(text || '').trim(), GRP = /^(?:ลูกค้า|ใคร|ทีม|เซลส์|คน|ฉัน|ผม|หนู|เรา|ทุกคน|พวก|วันนี้|พรุ่งนี้)/
    if (r && r.type === 'apptchange' && r.act === 'move' && !r.time && /^(?:นัด)?$/.test(String(r.when || '').trim()) && /^[ก-๙]{2,15}\S*\s+(?:ขอ)?เลื่อนนัด$/.test(tt) && !GRP.test(tt)) return { type: 'none' }
    const wm = tt.match(/^(?:คุณ)?([ก-๙]{2,15}?)(?:พา\S{0,10})?มา(?:ดูรถ|โชว์รูม|ที่ร้าน|ร้าน|ลองรถ|คุย)/)
    if (wm && r && r.type === 'ops' && !GRP.test(wm[1]) && !/(?:กี่|ใคร|บ้าง|ไหม|มั้ย|ยัง)\s*$/.test(tt)) return { type: 'none' } }
  const qWord = /^(?:(?:หรือ|แล้ว|ได้)?ยัง|ไหม|มั้ย|หรือเปล่า|อะไร|รุ่นอะไร|รถอะไร|สีอะไร)\s*(?:ครับ|คะ|ค่ะ)?\s*[?？]?$/
  if (r && r.q && ((r.type === 'setpref' && r.color && qWord.test(String(r.color).trim())) || (r.type === 'tradeinadd' && !r.year && r.car && qWord.test(String(r.car).trim()))))
    return { type: 'find', q: r.q, ask: r.type === 'setpref' ? 'car' : 'old' }
  const qTail = r && LINE_WRITE_TYPES.has(r.type) && r.type !== 'paycust' && !/\n/.test(String(text || '').trim()) && (/(?:มีใคร|ใครบ้าง|กี่คน|กี่ราย|กี่คัน|กี่ใบ|บ้าง|(?<!ได้\s*)(?:ไหม|มั้ย)|หรือเปล่า)\s*(?:ครับ|คะ|ค่ะ)?\s*[?？]?$/.test(String(text || '').trim()) || /^(?:วันที่|\d{1,2}\s*\/|ทีม\s)/.test(String(r.q || (r.type === 'note' && r.words && r.words[0]) || '').trim()))
  if (qTail || lineFillerCommand(r)) {
    // (v1.0.3196) คำสั่งที่ชื่อลูกค้าเป็นคำถาม ("ส่งมอบ 30/12 มีใคร") → ลองตอบเป็นคำถามแทนการเงียบ
    const t = thaiMonthDates(String(text || '').trim())
    if (t.length <= 60 && !/\n/.test(t)) { let o = null; try { o = parseOpsSpec(normalizeQuery(t)) } catch { o = null } if (o?.kind && LINE_OPS[o.kind] && !LINE_OPS[o.kind].ownerOnly) { const { kind, ...spec } = o; return { type: 'ops', kind, spec, q: t } } }
    return { type: 'none' }
  }
  return r
}
function parseLineCommandRaw(text) {
  // (v1.0.1963) ตัดคำลงท้ายสุภาพ ("…ครับ" / "…ค่ะ") ก่อนแยกคำสั่ง — เดิม "ขอส่วนลด วิภา S07 20000 ครับ" ไม่เข้าใจ
  // ข้อความที่ส่งต่อให้คนอื่น/บันทึกไว้ (แจ้งฝ่าย ด่วน ประกาศ ลีดใหม่ จด) ใช้ข้อความเดิมทั้งหมด
  { const o = String(text || '').trim(), f = nameJoinFix(o, { line: true }); if (f !== o && /^(?:จด|ลีดใหม่|แจ้งผู้จัดการ)\s/.test(f)) return parseLineCommand(f) } // (v1.0.2913)
  // (v1.0.2962) "นัดโทรวิภาอีก 1 อาทิตย์" = อีก 7 วัน (เดิมนัดวันอาทิตย์)
  if (/นัด|โทร|ตาม|เตือน|ทัก|เลื่อน/.test(text || '') && !/\n|^(?:จด|บันทึก|โน้ต|note|แจ้ง|ประกาศ|ตอบ|ด่วน)/i.test(String(text).trim())) text = spanToDays(text)
  const said = String(text || '').trim(), raw = /^(?:จด|บันทึก|โน้ต|note|แจ้ง|ประกาศ|ตอบ|ด่วน)/i.test(said) || /\n/.test(said) ? thaiCarWords(said) : thaiMoney(thaiCarWords(said)) // (v1.0.2910) "ดาวน์แสนนึง"
  // (v1.0.2068) ตัดอีโมจิ/เครื่องหมายท้ายข้อความ ("วิภาไม่รับสาย!!" / "นัดวิภาพรุ่งนี้ค่ะ 🙏" / "งาน 🙏") — เก็บ ? ไว้ (ใช้แยกคำถาม)
  // จุดท้ายตัดเฉพาะที่ไม่ใช่ตัวย่อ (ต.ค. / ธ.ค. / น.ส. ต้องคงไว้)
  const tail = /(?:[\s!…~,]|(?<![ก-๙A-Za-z]\.[ก-๙A-Za-z]{1,3})\.|\p{Extended_Pictographic}|\uFE0F|\u200D|[\u{1F3FB}-\u{1F3FF}])+$/u
  const t = nameJoinFix(raw.replace(tail, '').replace(/(?:\s*(?:ครับผม|ครับ|คับ|ค่ะ|คะ|จ้า|จ้ะ|(?<!มา|ถา|[ชธฒต])นะ))+$/, '').replace(tail, '').trim() || raw, { line: true })
  // (v1.0.3163) "ลูกค้าเบอร์ซ้ำ" (เดิมค้นชื่อ "ซ้ำ") · "เล่มทะเบียนที่ยังไม่ได้รับ" (เดิมเข้าใจว่าลูกค้าไม่รับสาย)
  if (/^(?:ลูกค้า)?\s*(?:เบอร์|ชื่อ|ข้อมูล)\s*(?:โทร)?\s*ซ้ำ(?:กัน)?\s*(?:มีไหม|บ้าง|กี่คน)?$/.test(t)) return { type: 'ops', kind: 'dup', spec: {}, q: t }
  if (/^(?:เล่ม|เล่มทะเบียน|ป้ายขาว|ป้ายทะเบียน|ป้ายแดง)/.test(t) && /ยังไม่|ค้าง|รอ/.test(t)) { const o = parseOpsSpec(normalizeQuery(t)); if (o?.kind === 'plate') return { type: 'plate', ...(o.notify ? { notify: true } : {}), ...(o.no ? { no: o.no } : {}), ...(o.vin ? { vin: o.vin } : {}) } }
  // (v1.0.3166) "ส่งมอบแล้วยังไม่ได้ขอรีวิว" (เดิมเป็นคำสั่งจดโน้ต) · "รถติดฟิล์มเสร็จหรือยัง"
  if (!/\n/.test(t) && /^(?:ลูกค้า)?\s*(?:ที่)?\s*(?:ส่งมอบ|รับรถ)\s*(?:รถ)?\s*แล้ว\s*(?:แต่)?\s*ยังไม่.{0,12}(?:รีวิว|คะแนน|ประเมิน)|^(?:รถ)?\s*(?:ที่)?\s*(?:ติด)?\s*ฟิล์ม.{0,10}(?:ยัง|ค้าง|บ้าง)/.test(t)) { const o = parseOpsSpec(normalizeQuery(t)); if (o?.kind) return { type: 'ops', kind: o.kind, spec: o, q: t } }
  // (v1.0.3170) "นัดทดลองขับพรุ่งนี้" = ดูรายการนัด (เดิมเป็นคำสั่งนัดลูกค้าชื่อ "ทด")
  { const m = t.match(/^นัด\s*(?:ทดลองขับ|ลองขับ|เทสไดร(?:ฟ|ฟ์|ว์)|test\s?drive)\s*(วันนี้|พรุ่งนี้|เมื่อวาน|สัปดาห์นี้|อาทิตย์นี้|เดือนนี้)\s*(?:มี)?\s*(?:ใคร|กี่คัน|กี่คน)?\s*(?:บ้าง)?$/i)
    if (m) return { type: 'testdrive', day: { พรุ่งนี้: 'tomorrow', เมื่อวาน: 'yesterday', สัปดาห์นี้: 'week', อาทิตย์นี้: 'week', เดือนนี้: 'month' }[m[1]] || 'today' } }
  // (v1.0.3173) "ยกเลิกจองวันนี้" / "ถอนจองสัปดาห์นี้" = รายการถอนจอง (เดิมกลายเป็นผลใบเสนอของลูกค้าชื่อ "ยกเลิก")
  if (/^(?:ยกเลิก|ถอน)\s*(?:การ|ใบ)?\s*จอง\s*(?:รถ)?\s*(?:วันนี้|เมื่อวาน|สัปดาห์นี้|อาทิตย์นี้|เดือนนี้)\s*(?:มี)?\s*(?:ใคร|กี่(?:คน|คัน|ราย|ใบ))?\s*(?:บ้าง)?$/.test(String(text || '').trim().replace(/(?:ครับ|ค่ะ|คะ)$/, '').trim())) return { type: 'ops', kind: 'withdrawn', spec: { prev: false }, q: t }
  // (v1.0.3171) "นัดเข้าโชว์รูมพรุ่งนี้" / "นัดดูรถสัปดาห์นี้" = รายการนัดโชว์รูม (เดิมนัดลูกค้าชื่อ "เข้า")
  { const m = t.match(/^นัด\s*(?:เข้า)?\s*(?:โชว์รูม|ดูรถ|เข้าร้าน)\s*(วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้)\s*(?:มี)?\s*(?:ใคร|กี่คน)?\s*(?:บ้าง)?$/)
    if (m) { const o = parseOpsSpec(normalizeQuery(`นัดโชว์รูม${m[1]}`)); if (o?.kind === 'showroom') return { type: 'ops', kind: 'showroom', spec: o, q: t } } }
  // (v1.0.3169) "ลีดวันนี้กี่คน" / "ลีดเมื่อวาน" = ลีดใหม่ (เดิมตอบลีดค้าง) · "ลีดที่ไม่มีเบอร์" / "ลีดที่ไม่รับสาย" (เดิมค้นลูกค้าชื่อ "ลีดที่…")
  if (/^ลีด/.test(t) && !/\n|\d{3,}|^ลีดใหม่\s/.test(t) && t.length <= 40) { const o = parseOpsSpec(normalizeQuery(t)); if (['newcust', 'nophone', 'noanswer', 'closerate'].includes(o?.kind)) return { type: 'ops', kind: o.kind, spec: o, q: t } }
  // (v1.0.3168) "คำขอที่รอฉันอนุมัติ" (เดิมค้นลูกค้าชื่อ "คำขอที่รอ")
  if (/^(?:คำขอ|เรื่อง|รายการ)\s*(?:ที่)?\s*(?:รอ|ต้องให้|ค้าง)\s*(?:ฉัน|ผม|หนู|เรา)\s*(?:อนุมัติ|เซ็น|กดอนุมัติ)/.test(String(text || '').replace(/\s+/g, ''))) return { type: 'discpending', all: true }
  // (v1.0.3166) "คู่แข่งหลักคือใคร" / "คู่แข่งให้ราคาเท่าไหร่" (เดิมค้นลูกค้าชื่อ "คู่แข่งหลัก") → ยี่ห้อคู่แข่งจากใบเสนอร้านอื่น/ลูกค้าที่เสีย
  if (/^(?:คู่แข่ง|ร้านอื่น|ดีลเลอร์อื่น)/.test(t) && !/\n/.test(t)) { const o = parseOpsSpec(normalizeQuery(t)); if (o?.kind === 'rivalbrands') return { type: 'ops', kind: 'rivalbrands', spec: o, q: t } }
  // (v1.0.3160) พิมพ์เร็ว "ยอดวันนี้เปนไง" · "มีไรบ้าง" · เว้นวรรคทุกคำ → แก้คำแล้วแยกใหม่
  if (rewriteDepth < 4 && !/\n/.test(t)) { const q2 = quickTypos(t); if (q2 !== t) { rewriteDepth++; let c; try { c = parseLineCommand(q2) } finally { rewriteDepth-- } if (c && c.type !== 'none') return c } }
  // (v1.0.2424) "วันหยุด" / "พรุ่งนี้ธนาคารหยุดไหม" → รายการวันหยุดจากปฏิทินวันหยุดในแอป
  if (!/\n/.test(t)) { const hd = holidayDateAsk(t, todayBangkok()); if (hd) return { type: 'holiday', date: hd } } // (v1.0.3244)
  if (!/\n/.test(t) && isHolidayQuestion(t)) return { type: 'holiday', year: holidayYearOf(t, todayBangkok()) }
  // (v1.0.2968) ลีดที่ยังไม่ได้โทร · คะแนนต่ำ · ป้ายใครมาแล้ว (LAMI ตอบเองอยู่แล้ว)
  if (t !== 'ลีดที่ยังไม่ได้โทร' && /^(?:มี)?(?:ใคร|ลีด(?:ใหม่)?(?:ไหน|คนไหน)?|ลูกค้า(?:ใหม่|คนไหน)?)(?:ที่)?ยังไม่(?:ได้|เคย|มีใคร)*(?:โทร(?:หา|ไป)?|ติดต่อ(?:กลับ)?|ทัก)(?:เลย|บ้าง|มีใคร)*$/.test(t.replace(/\s+/g, ''))) return parseLineCommand('ลีดที่ยังไม่ได้โทร')
  if (/^คะแนน(?:ลูกค้า|ความพึงพอใจ)?ต่ำ(?:มีใคร|ใคร)?(?:บ้าง)?$/.test(t.replace(/\s+/g, ''))) return parseLineCommand('ลูกค้าให้คะแนนต่ำ')
  if (/^ป้าย(?:ขาว|ทะเบียน)?(?:ของ)?(?:ใคร|คนไหน)(?:บ้าง)?(?:ที่)?มา(?:ถึง)?แล้ว(?:บ้าง)?$/.test(t.replace(/\s+/g, ''))) return parseLineCommand('ป้ายที่ยังไม่มารับ')
  if (!/\n/.test(t)) { const r = parseDeliverySet(t, todayBangkok()); if (r) return { type: 'dlvset', ...r } } // (v1.0.2928)
  if (!/\n/.test(t)) { const r = parseServiceSet(t, todayBangkok()); if (r) { const { type: job, ...x } = r; return { type: 'svcset', ...x, job } } } // (v1.0.2934)
  // (v1.0.2927) เตือนงานส่วนตัว / ปิดงานส่วนตัว
  if (!/\n/.test(t)) { const r = parseSelfRemind(t, todayBangkok()); if (r) return { type: 'remind', ...r }; const d = parseTaskDone(t); if (d) return { type: 'taskdone', q: d } }
  // (v1.0.2904) 🗂 บิลรอจ่าย / สัญญาใกล้หมด / ดีลองค์กร / รีวิว / ประชุม / Recall / ผลโฆษณา / ผู้สมัครงาน
  { const office = officeAsk(t); if (office) return { type: 'office', topic: office, q: t } }
  // (v1.0.2874) ถามเอกสารที่โยนให้ AI / สลิปรอตรวจ
  if (!/\n/.test(t)) { const sl = silentSpec(t); if (sl) return { type: 'ops', kind: 'stale', spec: sl, q: t } } // (v1.0.2912)
  if (!/\n/.test(t)) { const o = dutyAsk(t); if (o) return { type: 'ops', kind: o.m === 'bankin' ? 'bankin' : o.m === 'bday' ? 'staffbday' : 'duty', spec: o, q: t } } // (v1.0.2941)
  if (!/\n/.test(t)) { const o = festivalAsk(t); if (o) return { type: 'ops', kind: 'greeting', spec: o, q: t } } // (v1.0.2939)
  if (!/\n/.test(t)) { const o = signDayAsk(t); if (o) return { type: 'ops', kind: 'signday', spec: o, q: t } } // (v1.0.2942)
  if (!/\n/.test(t)) { const o = finDayAsk(t); if (o) return { type: 'ops', kind: 'finday', spec: o, q: t } }
  if (!/\n/.test(t)) { const o = insOfferAsk(t); if (o) return { type: 'ops', kind: 'insoffer', spec: o, q: t } } // (v1.0.2938)
  if (!/\n/.test(t)) { const c = carQueueAsk(t); if (c) return { type: 'ops', kind: 'carqueue', spec: c, q: t } } // (v1.0.2937)
  if (!/\n/.test(t)) { const o = oldCarAsk(t); if (o) return { type: 'ops', kind: 'oldcar', spec: o, q: t } } // (v1.0.2918)
  if (!/\n/.test(t)) { const d = docAskSpec(t); if (d) { const { kind, ...spec } = d; return { type: 'ops', kind, spec, q: t } } }
  // (v1.0.2572) "ตกลงวันรับรถ วิภา" — ก่อนคำสั่ง "ตกลง" อื่นๆ
  if (!/\n/.test(t)) { const r = parseWishOkCmd(t); if (r) return { type: 'wishok', ...r } }
  if (!/\n/.test(t)) { const r = parseCarChange(t); if (r) return { type: 'carchange', ...r } } // (v1.0.2943)
  if (!/\n/.test(t)) { const r = parseGiftCmd(t); if (r) return { type: 'giftset', ...r } } // (v1.0.2945)
  // (v1.0.2594) "ข้อความนัดรับรถ วิภา" — ก่อนคำสั่ง "นัด" อื่นๆ
  if (!/\n/.test(t)) { const r = parseDeliveryMsgCmd(t); if (r) return { type: 'dlvmsg', ...r } }
  if (!/\n/.test(t)) { const r = parseCarHereCmd(t); if (r) return { type: 'dlvmsg', here: true, ...r } }
  // (v1.0.2617) "ลิงก์นัดทดลองขับ วิภา" — ข้อความยืนยันนัด + ลิงก์ให้ลูกค้ากดยืนยัน/ขอเลื่อน
  if (!/\n/.test(t)) { const r = parseTdLinkCmd(t); if (r) return { type: 'tdlink', ...r } }
  // (v1.0.2066) ตัวย่ออังกฤษที่เซลส์ชอบพิมพ์: "fu วิภา พรุ่งนี้" / "TD วิภา พรุ่งนี้ 10:00" / "QT วิภา S07" / "na วิภา" / "วิภา TD แล้ว ชอบ"
  if (!/\n/.test(t)) { const e = englishShorthand(t); if (e && e !== t) { const c = parseLineCommand(e); if (c && c.type !== 'none') return c } }
  // (v1.0.2048) หลายบรรทัด = บันทึกผลโทรหลายคนในข้อความเดียว (ทุกบรรทัดต้องเป็น โทรแล้ว/ไม่รับสาย/สนใจ)
  if (/\n/.test(raw)) { const b = parseCallBatch(raw); if (b) return b }
  // (v1.0.2072) "พรุ่งนี้โทรหาวิภา" / "เตือนฉันโทรวิภาเสาร์นี้ บ่าย 2" / "อย่าลืมโทรวิภา" → นัดติดตาม
  // (v1.0.2867) ประโยคที่เซลส์พิมพ์จริง → คำสั่งที่มีอยู่แล้ว + คำถามใหม่
  if (!/\n/.test(t)) {
    { const a = custAsk(t); if (['last', 'td', 'delivery', 'visits', 'track'].includes(a?.topic)) return { type: 'find', q: a.who, ask: a.topic } } // (v1.0.2880) ก่อนคำสั่ง "โทรหา" / "ทดลองขับ"
    { const o = closedDayAsk(t); if (o) { const { kind, ...spec } = o; return { type: 'ops', kind, spec, q: t } } } // (v1.0.2998)
    { const d = parseDraftAsk(t); if (d) return { type: 'draft', ...d } } // (v1.0.2868) ให้ AI ร่างข้อความ/คำตอบลูกค้า
    if (isBankAccountAsk(t)) return { type: 'bankacct' }
    { const h = howtoAsk(t); if (h) return { type: 'howto', what: h } } // (v1.0.2884) ขั้นตอนจอง/เอกสารซื้อสด/วันรับรถ
    if (isShopLocationAsk(t)) return { type: 'shoploc' } // (v1.0.2875)
    { const back = newCustToday(t); if (back != null) return { type: 'newcust', back } }
    { const lt = leadTimeAsk(t); if (lt) return { type: 'leadtime', ...lt } }
    { const bq = parseBudgetAsk(t); if (bq) return { type: 'budget', ask: bq } // (v1.0.2869)
      const cw = custWant(t); { const rk = parseRankPick(t); if (rk) return { type: 'budget', rank: rk } } // (v1.0.2893) "รถไฟฟ้ารุ่นไหนถูกสุด"
      if (maybeCarPick(cw)) { const sp = parseCarPick(cw); if (sp) return { type: 'budget', pick: sp } } }
    if (isUnhappyStory(t)) return { type: 'none' }
    { const q = bookingOpenAsk(t); if (q) return { type: 'withdrawlink', q, open: true, ...(bookingLinkTail(t) ? { tail: bookingLinkTail(t) } : {}) } }
    { const q = withdrawAsk(t); if (q) return { type: 'withdrawlink', q } }
    { const cf = parseCustFacts(thaiCarWords(t)); if (cf) return { type: 'custfacts', ...cf } } // (v1.0.2912) หลายเรื่องของลูกค้าในประโยคเดียว
    const sp = rewriteDepth < 4 ? salesPhraseRewrite(t) : ''; if (sp && sp !== t) { rewriteDepth++; let c; try { c = parseLineCommand(sp) } finally { rewriteDepth-- } if (c && c.type !== 'none') return c; if (/ขอเลื่อนวันรับรถเป็น|ไฟแนนซ์ออก PO แล้ว$/.test(sp) || /^จด\s*(?:ไว้)?ว่า/.test(t)) return { type: 'none' } }
  }
  if (!/\n/.test(t)) { const rp = reminderToPlan(t); if (rp) { const c = parseLineCommand(rp); if (c && c.type === 'plan') return c } }
  // (v1.0.2083) ขึ้นต้นด้วยชื่อลูกค้า: "วิภาขอใบเสนอราคา S07" / "วิภาขอทดลองขับพรุ่งนี้ 10 โมง" / "วิภาเปลี่ยนเบอร์ 081…" → รูปคำสั่งเดิม
  if (!/\n/.test(t)) { const nr = namePhraseRewrite(t); if (nr) { const c = parseLineCommand(nr); if (c && c.type !== 'none') return c } }
  // (v1.0.2083) "วิภามีรถเทิร์น ฮอนด้า ซิตี้ 2018" → เปิดรายการประเมินรถเทิร์น (เดิมไปเป็นรายการรถเทิร์นทั้งร้าน)
  // (v1.0.2111) "รถเทิร์นวิภา 3 แสน" / "ประเมินรถวิภา 320000" → ราคารับเทิร์น (หักในใบเสนออัตโนมัติ)
  if (!/\n/.test(t)) { const tp = parseTradeInPrice(t); if (tp) return { type: 'tradeinprice', ...tp } }
  // (v1.0.2115) "วิภาตกลงราคาเทิร์น" / "วิภาไม่เอาราคาเทิร์น" → สถานะรถเทิร์น
  if (!/\n/.test(t)) { const tr = parseTradeInResult(t); if (tr) return { type: 'tradeinresult', ...tr } }
  if (!/\n/.test(t)) { const ti = parseTradeInCmd(t); if (ti) return { type: 'tradeinadd', ...ti } }
  // (v1.0.2089) "วิภาจะมาดูรถ" (ไม่บอกวัน) → จดโน้ตลูกค้า
  if (/^วัน(?:รับ|ออก|ส่งมอบ)รถ/.test(t) && payAskName(t)) return { type: 'find', q: payAskName(t), pay: true } // (v1.0.2862)
  if (!/\n/.test(t)) { const a = custAsk(t); if (a) return a.topic === 'pay' ? { type: 'find', q: a.who, pay: true } : { type: 'find', q: a.who, ask: a.topic } } // (v1.0.2867) ถามเจาะเรื่องเดียว
  if (!/\n/.test(t) && nameFirstVisitNoDay(t)) return { type: 'none' }
  if (!/\n/.test(t) && nameFirstDeliveryStory(t)) return { type: 'none' }
  // (v1.0.2090) "ส่งโปรให้วิภา" → โปรรุ่นที่ลูกค้าสนใจ + ข้อความทักลูกค้า
  if (!/\n/.test(t)) { const pc = parsePromoForCust(t); if (pc) return { type: 'promocust', ...pc } }
  // (v1.0.2076) "เอกสารไฟแนนซ์ เจ้าของกิจการ" / "ยื่นไฟแนนซ์ต้องใช้อะไรบ้าง" → รายการเอกสาร + ข้อความส่งลูกค้า
  // (v1.0.2079) "วิภาได้บัตรประชาชนแล้ว" / "เอกสารวิภาครบแล้ว" / "วิภาขาดเอกสารอะไร" → ติ๊กในใบยื่นไฟแนนซ์
  if (!/\n/.test(t)) { const g = parseFinDocsGot(t); if (g) return { type: 'findocsgot', ...g } }
  // (v1.0.2098) "ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด" → เปิดใบยื่นไฟแนนซ์ในแอป
  if (!/\n/.test(t)) { const fa = parseFinApplyCmd(t); if (fa) return { type: 'finapply', ...fa } }
  { const f = parseFinDocsQuestion(t); if (f) return { type: 'findocs', ...f } }
  // (v1.0.1812) "ตารางวันนี้" / "ตารางพรุ่งนี้" / "วันนี้ทั้งร้านมีนัดอะไร" = ตารางทั้งร้าน (เจ้าของ) · คนอื่นได้นัดของตัวเองเหมือนเดิม
  if (t.length <= 40 && /^(?:ตาราง(?:งาน|นัด)?(?:ทั้งร้าน|ร้าน)?(?:วันนี้|พรุ่งนี้)|(?:วันนี้|พรุ่งนี้)ทั้งร้าน(?:มี)?(?:นัด)?(?:อะไร)?)(?:มี)?(?:อะไร)?(?:บ้าง)?(?:ครับ|คะ|ค่ะ)?$/.test(t.replace(/\s+/g, ''))) return { type: 'agenda', day: /พรุ่งนี้/.test(t) ? 'tomorrow' : 'today' }
  // (v1.0.1810) "ใครขายดีสุดเดือนนี้" / "ใครปิดการขายได้มากสุด" = อันดับทีม (เดิมตกไปเป็นยอดของตัวเอง)
  if (t.length <= 40 && /^ใคร(?:ทำ)?(?:ยอด|ขาย|ปิด(?:การขาย)?|จอง|ส่งมอบ)(?:ได้)?(?:ดี|เยอะ|มาก)(?:ที่)?สุด(?:เดือนนี้)?(?:ครับ|คะ|ค่ะ)?$/.test(t.replace(/\s+/g, ''))) return { type: 'board' }
  // (v1.0.2010) "เดือนนี้ใครส่งมอบเยอะสุด" / "ฉันอยู่อันดับที่เท่าไหร่" / "อันดับฉัน" → ตารางอันดับ · "เป้าฉัน" / "เป้าเหลือเท่าไหร่" → ยอดของฉัน (มีเป้า)
  { const u = t.replace(/\s+/g, '')
    if (u.length <= 40 && /^(?:เดือนนี้)?ใคร(?:ทำ)?(?:ยอด|ขาย|ปิด(?:การขาย)?|จอง|ส่งมอบ)(?:ได้)?(?:ดี|เยอะ|มาก|เก่ง)(?:ที่)?สุด/.test(u)) return { type: 'board' }
    // (v1.0.3240) "อันดับเซลส์เดือนนี้" / "ใครขายเก่งสุด" / "เซลส์คนไหนยอดดีสุด" (เดิมได้ยอดของตัวเอง)
    if (/^(?:ขอ|ดู)?(?:อันดับ|ลำดับ|ตารางอันดับ)(?:ยอด)?(?:ขาย|จอง)?(?:เซลส์|เซล|ทีม|พนักงานขาย)?(?:เดือนนี้)?(?:หน่อย|บ้าง)?$|^(?:เซลส์|เซล)(?:คนไหน|ใคร)(?:ยอด|ขาย|ปิด)(?:ได้)?(?:ดี|เยอะ|มาก|เก่ง)(?:ที่)?สุด(?:เดือนนี้)?$/.test(u)) return { type: 'board' }
    if (/^(?:ฉัน|ผม|หนู|เรา)?(?:อยู่)?อันดับ(?:ที่)?(?:ฉัน|ผม|หนู|เรา|ของฉัน|ของผม)?(?:เท่าไหร่|เท่าไร|ที่เท่าไหร่|ไหน|อะไร)?(?:เดือนนี้)?$/.test(u) && /ฉัน|ผม|หนู|เรา/.test(u)) return { type: 'board' }
    if (/^(?:เป้า|เป้าหมาย|เป้าขาย)(?:ของ)?(?:ฉัน|ผม|หนู|เรา)?(?:เดือนนี้)?(?:เหลือ|ขาด)?(?:อีก)?(?:กี่คัน|เท่าไหร่|เท่าไร)?$/.test(u) && u.length >= 4) return { type: 'mystats' }
    // (v1.0.2071) "ต้องขายอีกกี่คัน / อีกกี่คันถึงเป้า" = เป้าของฉัน
    if (/^(?:ต้อง|ยังต้อง)?(?:ขาย|ปิด|จอง)?อีกกี่คัน(?:ถึงเป้า|จะถึงเป้า|ถึงจะถึงเป้า)?$|^(?:ฉัน|ผม|หนู|เรา)?(?:ต้อง)?(?:ขาย|ปิด)อีกกี่คัน/.test(u) && /อีกกี่คัน/.test(u)) return { type: 'mystats' } }
  // (v1.0.1724) ✋ "รับ BK1000" — คนในฝ่ายรับเรื่องที่ถูกแจ้งจาก LINE ได้เลย
  { const m = raw.length <= 340 ? parseBookingMsgCommand(raw) : null; if (m) return { type: 'bkmsg', ...m } }
  { const u = raw.length <= 340 ? parseUrgentCommand(raw) || parseNameHandoff(raw) : null; if (u) return { type: 'urgent', ...u } }
  // (v1.0.1795) 📢 ประกาศถึงฝ่าย/ทุกคน (เจ้าของ/ผู้จัดการ)
  { const a = raw.length <= 600 ? parseAnnounceCommand(raw) : null; if (a) return { type: 'announce', ...a } }
  // (v1.0.1791) เจ้าของอนุมัติส่วนลดจาก LINE: "อนุมัติ ab12c" / "ไม่อนุมัติ ab12c"
  { const d = parseDiscDecision(t); if (d) return { type: 'discdecide', ...d } }
  // (v1.0.1821) เซลส์ขอส่วนลดทาง LINE
  { const r = t.length <= 120 ? parseDiscRequest(t) : null; if (r) return { type: 'discreq', ...r } }
  // (v1.0.1831) เซลส์เพิ่มลีดทาง LINE (ต้องมีเบอร์/LINE ID) — รุ่นจับจากแคตตาล็อกตอนบันทึก
  { const r = raw.length <= 300 ? parseLineLead(raw) : null; if (r) return { type: 'addlead', text: raw } }
  // (v1.0.1828) คำขอของฉัน (ทุกเรื่อง)
  if (isMyRequestsQuestion(t)) return { type: 'myreq' }
  // (v1.0.1856) สรุป OT รายเดือน (เจ้าของ)
  { const o = otSummarySpec(t); if (o) return { type: 'otsum', ...o } }
  // (v1.0.1858) จดโน้ตลูกค้าจาก LINE: "จด สมชาย ชอบสีขาว รอโบนัส" → ไทม์ไลน์ลูกค้า (customer_notes) เหมือน LAMI
  { const n = parseLineNote(raw); if (n) return { type: 'note', ...n } }
  // (v1.0.1839) ถอนคำขอของตัวเองที่ยังรออนุมัติ
  { const code = parseReqCancel(t); if (code) return { type: 'reqcancel', code } }
  // (v1.0.3007) เจ้าของ: กำหนดยื่นภาษี/ประกันสังคม · ใครยังเหลือพักร้อน
  if (isTaxDueAsk(t)) return { type: 'taxdue' }
  if (isAnnualLeftAsk(t)) return { type: 'annualleft' }
  if (isHrDueAsk(t)) return { type: 'hrdue' } // (v1.0.3017)
  // (v1.0.1823) ใบลา/วันลาของฉัน
  if (isMyLeaveQuestion(t)) return { type: 'myleave' }
  // (v1.0.1837) คำขอทาง LINE พิมพ์ลงท้าย ครับ/ค่ะ ได้ · ขึ้นต้น ขอลา/ขอ OT/ขอเบิก แต่รูปแบบไม่ครบ = ตอบวิธีพิมพ์ (ไม่เงียบ)
  const tq = politeStrip(t)
  // (v1.0.1827) ขอเบิกค่าใช้จ่ายทาง LINE
  { const r = tq.length <= 160 ? parseClaimRequest(tq) : null; if (r) return { type: 'claimreq', ...r } }
  // (v1.0.1824) ขอ OT ทาง LINE
  { const r = tq.length <= 160 ? parseOtRequest(tq, todayBangkok()) : null; if (r) return { type: 'otreq', ...r } }
  // (v1.0.1822) พนักงานขอลาทาง LINE
  // (v1.0.1876) "ลาป่วยวันนี้" (ไม่มี ขอ) = ขอลาเหมือนกัน
  { const tl = /^ลา(?:ป่วย|กิจ|พักร้อน)\s*(?:วันนี้|พรุ่งนี้|มะรืน|\d)/.test(tq) ? 'ขอ' + tq : tq
    const r = tl.length <= 160 && !/(?:มี)?ใคร|บ้าง|กี่คน/.test(tl.split('\n')[0]) ? parseLeaveRequest(tl, todayBangkok()) : null; if (r) return { ...r, leaveType: r.type, type: 'leavereq' } } // (v1.0.3173) "ขอลาวันนี้มีใคร" = คำถาม (เดิมยื่นใบลาเหตุผล "มีใคร")
  { const h = tq.length <= 120 && tq.match(/^ขอ\s*(ลา|OT|โอที|เบิก)/i); if (h && !/^ขอลาออก/.test(tq)) return { type: 'reqhelp', what: /^ลา/.test(h[1]) ? 'leave' : /^เบิก/.test(h[1]) ? 'claim' : 'ot' } }
  // (v1.0.1838) ขอส่วนลด/ลีดใหม่/นัดทดลองขับ ที่พิมพ์ไม่ครบ → วิธีพิมพ์
  if (tq.length <= 120 && /^ขอ(?:อนุมัติ)?ส่วนลด(?:\s|$)/.test(tq) && !parseDiscRequest(tq)) return { type: 'reqhelp', what: 'disc' }
  if (tq.length <= 120 && /^(?:ลีดใหม่|เพิ่มลีด|เพิ่มลูกค้า)\s+\S/.test(tq) && !parseLineLead(tq)) return { type: 'reqhelp', what: 'lead' }
  if (tq.length <= 120 && /^นัด(?:ทดลองขับ|ลองขับ|โชว์รูม|เข้าโชว์รูม|เซ็นสัญญา|คุยไฟแนนซ์)(?:\s|$)/.test(tq) && !parseTdBooking(tq)) return { type: 'reqhelp', what: 'appt' }
  if (tq.length <= 120 && /^(?:เลื่อน|ยกเลิก)\s*นัด/.test(tq) && !parseApptChange(tq)) return { type: 'reqhelp', what: 'appt' }
  // (v1.0.1876) พิมพ์แค่คำสั่ง → บอกวิธีพิมพ์
  if (/^(?:จด|จดโน้ต|จดไว้|โน้ต|note)$/i.test(tq)) return { type: 'reqhelp', what: 'note' }
  if (/^ยกเลิกคำขอ$/.test(tq)) return { type: 'reqhelp', what: 'cancel' }
  // (v1.0.1790) เซลส์ถามส่วนลดที่ตัวเองขอ: "ส่วนลดที่ขอไปอนุมัติยัง" · "ใบลารออนุมัติ" / "OT รออนุมัติ" = รออนุมัติทุกเรื่อง (เจ้าของ)
  if (t.length <= 40 && /ส่วนลด.{0,10}(?:ที่)?(?:ฉัน|ผม|หนู)?ขอ(?:ไป)?.{0,6}(?:อนุมัติ|ผ่าน)(?:หรือ)?ยัง|ส่วนลดของ(?:ฉัน|ผม|หนู)/.test(t.replace(/\s+/g, ''))) return { type: 'mydisc' }
  if (t.length <= 40 && /^(?:ใบลา|ใบเบิก|OT|โอที|เบิกเงิน|ค่าใช้จ่าย|คืนเงิน)(?:ที่)?(?:รอ|ค้าง)อนุมัติ/i.test(t.replace(/\s+/g, ''))) return { type: 'discpending', all: true }
  // (v1.0.1783/1786) เจ้าของ: รออนุมัติ (ทุกเรื่อง) / ส่วนลดที่เซลส์ขออนุมัติค้างอยู่
  // (v1.0.1818) "มีอะไรต้องอนุมัติไหม" / "ขออนุมัติอะไรค้างบ้าง" → รออนุมัติทุกเรื่อง
  if (t.length <= 40 && /^(?:มี)?(?:อะไร|เรื่องอะไร|เรื่อง)(?:ที่)?(?:ต้อง|ให้|รอ)(?:ฉัน|ผม)?อนุมัติ(?:บ้าง|ไหม|มั้ย|อยู่)*(?:ครับ|คะ|ค่ะ)?$|^ขออนุมัติ(?:อะไร)?(?:ค้าง|รอ)(?:อยู่)?(?:บ้าง|ไหม|มั้ย)?(?:ครับ|คะ|ค่ะ)?$/.test(t.replace(/\s+/g, ''))) return { type: 'discpending', all: true }
  // (v1.0.1818) "การเงินค้างกี่ใบ" · "สต็อกค้างผูกรถกี่คัน" · "ใบจองไหนยังไม่ได้คีย์ระบบ" → งานค้างของฝ่ายนั้น · "ใครยังไม่ได้รับเรื่อง" → ประสานงานวันนี้
  { const z = t.replace(/\s+/g, '')
    const m = t.length <= 40 && z.match(/^(?:ฝ่าย)?(การเงิน|ไฟแนนซ์|บัญชี|สต็อก|สต๊อก|ธุรการ|เตรียมส่งมอบ)(?:ยัง)?ค้าง(?:ผูกรถ|อยู่)?(?:กี่ใบ|กี่คัน|กี่เรื่อง|อะไร(?:บ้าง)?|เท่าไหร่)?(?:ครับ|คะ|ค่ะ)?$/)
    if (m) { const d = deptFromText(m[1]); if (d) return { type: 'command', dept: d } }
    if (/^ใบจอง(?:ไหน|ที่)?(?:ยัง)?ไม่ได้คีย์(?:ระบบ|ดีลเลอร์|DMS)?(?:บ้าง)?$/i.test(z)) return { type: 'command', dept: 'admin' }
    // (v1.0.2122) "ใครไฟแนนซ์ผ่านแล้วบ้าง" / "ไฟแนนซ์ผ่านแล้วยังไม่จอง" → รายชื่อผ่านแล้วยังไม่ทำใบจอง (เดิมตกไปบันทึกโน้ต)
    if (isFinOkQuestion(t)) return { type: 'finwait', ok: true }
    // (v1.0.1941) "ใบจองรอไฟแนนซ์ / ใครรอผลไฟแนนซ์" → คิวไฟแนนซ์ (เหมือน "ใครรอไฟแนนซ์" · เดิมไม่มีคำตอบ)
    if (t.length <= 40 && /^(?:มี)?(?:ใบจอง|ใคร|ลูกค้า|คัน)?(?:ไหน|ที่)?(?:ยัง)?(?:รอ|ค้าง)(?:ผล)?ไฟแนน(?:ซ์|ท์)(?:อยู่)?(?:กี่ใบ|กี่คัน|กี่ราย|กี่คน|ใครบ้าง|บ้าง|อะไรบ้าง)?$/.test(z)) return { type: 'finwait' }
    // (v1.0.1980) "ลูกค้าที่จองแต่ยังไม่ส่งมอบ" / "จองแล้วยังไม่ได้รับรถ" → ลูกค้ารอรถ
    if (t.length <= 40 && /^(?:มี)?(?:ลูกค้า|ใคร|ใบจอง)?(?:คนไหน|ที่)?จอง(?:แล้ว)?(?:แต่)?ยังไม่(?:ได้)?(?:ส่งมอบ|รับรถ|ได้รถ)(?:บ้าง|กี่คน|กี่คัน|กี่ใบ)?$/.test(z)) return { type: 'waitcar' }
    // (v1.0.1941) "ตกลงแล้วยังไม่จอง" → ใบเสนอที่ลูกค้าตกลงแล้วแต่ยังไม่ทำใบจอง
    { const qs = t.length <= 40 ? quoteShortAsk(z) : null; if (qs) return { type: 'quote', spec: qs, q: t } }
    if (/^ใคร(?:ยัง)?ไม่ได้รับเรื่อง(?:บ้าง)?$/.test(z)) return { type: 'ccstat', what: 'ccday' }
  }
  if (t.length <= 40 && /^(?:มี)?(?:อะไร|เรื่อง|งาน)?(?:ที่)?(?:รอ|ค้าง)(?:การ)?อนุมัติ(?:อะไร|บ้าง|ไหม|มั้ย|กี่เรื่อง|กี่รายการ|อยู่)*(?:ครับ|คะ|ค่ะ)?$/.test(t.replace(/\s+/g, ''))) return { type: 'discpending', all: true }
  // (v1.0.1783) เจ้าของ: ส่วนลดที่เซลส์ขออนุมัติค้างอยู่
  if (/^(?:มี)?(?:ส่วนลด)?(?:ที่)?(?:รอ|ขอ)อนุมัติ(?:ส่วนลด)?(?:มี)?(?:กี่|อะไร|ไหม|มั้ย|บ้าง|อยู่)*|^ส่วนลดรออนุมัติ|^ขอส่วนลด(?:ค้าง|มี|รอ)/.test(t.replace(/\s+/g, '')) && /ส่วนลด/.test(t) && !/BK|\d{3,}/i.test(t)) return { type: 'discpending' }
  { const u = raw.length <= 340 ? parsePlainHandoffCommand(raw) : null; if (u) return { type: 'urgent', ...u } }
  { const a = raw.length <= 340 ? parseAckCommand(raw) : null; if (a) return { type: 'ack', bookingNo: a.bookingNo, ...(a.note ? { note: a.note } : {}) } }
  // (v1.0.1688) "ขอ QR ของฉันหน่อย" / "ลิงก์ฟอร์มลีดของผม" → ลิงก์ฟอร์มลงทะเบียนประจำตัวเซลส์ (ลีดเข้าชื่อคนนั้น)
  if (t.length <= 60 && isMyLinkQuestion(t)) return { type: 'mylink' }
  if (t.length <= 60 && !/ฟลอร์|floor/i.test(t) && (/^(?:เรท|อัตรา|ดอกเบี้ย)/.test(t) || /(?:แบงก์|แบงค์|ธนาคาร|ไฟแนนซ์|ที่)\s*ไหน.{0,12}ดอก/.test(t)) && isRateQuestion(t)) return { type: 'rates', q: t }
  // (v1.0.1742) ค่างวด: "ผ่อน S07 ดาวน์ 20% 60 งวด" · "ราคา 899,000 ดาวน์ 25% 72 งวดเท่าไหร่"
  if (maybePayQuestion(t) && parsePaySpec(t, CATALOG)) return { type: 'pay', q: t }
  if (isGenericPayAsk(t)) return { type: 'pay', q: t, all: true } // (v1.0.3218) "ค่างวดเท่าไหร่" ไม่บอกรุ่น
  // (v1.0.2022) "วิภาผ่อนเท่าไหร่" / "ค่างวดวิภา ดาวน์ 20%" → ใช้รุ่นที่ลูกค้าสนใจในแอป
  { const c = parsePayChange(t); if (c) return { type: 'paycust', change: c, q: c.q } } // (v1.0.2969)
  { const c = t.length <= 90 ? parsePayCustomer(t) : null; if (c) return { type: 'paycust', ...c } }
  // (v1.0.1743) ราคา/สเปค/เทียบรุ่น: "ราคา S07 เท่าไหร่" · "S05 วิ่งได้กี่กิโล" · "เทียบ AION V กับ S07"
  if (t.length <= 80 && maybeModelQuestion(t) && parseModelSpec(t, CATALOG)) return { type: 'model', q: t }
  // (v1.0.1698) "ถอนจองเดือนนี้" / "ยกเลิกจองเดือนที่แล้ว" → รายการถอนจองของเดือนนั้น (เดิมเงียบ/ได้ยอดรวม)
  { const wm = t.replace(/\s+/g, '').match(/^(?:ใคร)?(?:ถอน|ยกเลิก)(?:การ)?(?:จอง|ใบจอง)(?:กี่คัน|บ้าง)?(เดือนนี้|เดือนที่แล้ว|เดือนก่อน)(?:กี่คัน|บ้าง|มีใครบ้าง)?$/)
    if (wm) return { type: 'ops', kind: 'withdrawn', spec: { prev: wm[1] !== 'เดือนนี้' }, q: t } }
  // (v1.0.1683) ถามสถานะการลงทะเบียน "ใครยังไม่ลงทะเบียน" / "ลงทะเบียนครบยัง" → รายชื่อ (เดิม "ลงทะเบียนครบยัง" = ลงทะเบียนชื่อ "ครบยัง")
  if (/ลง\s*ทะเบียน/.test(t) && (/ใคร|กี่\s*คน|ครบ|บ้าง|หรือ\s*ยัง|รึ\s*ยัง|ยัง\s*ไม่/.test(t) && !/^(?:ลงทะเบียน|register)\s*(?:เซลส์|เซลล์|sales)?\s*[:：]?\s*[^\s]+\s+[^\s]+$/i.test(t))) return { type: 'lineregs' }
  const m = t.match(/^(?:ลงทะเบียน|register)\s*(?:เซลส์|เซลล์|sales)?\s*[:：]?\s*(.+)$/i)
  if (m && m[1].trim()) return { type: 'register', name: m[1].trim().slice(0, 60) }
  if (/^(?:ยกเลิก|unregister)$/i.test(t)) return { type: 'unregister' }
  // เจ้าของขอดูรายงานสรุปตอนนี้ (เนื้อหาเดียวกับรายงาน 18:00)
  if (/^(?:สรุป|รายงาน|สรุปวันนี้|report)$/i.test(t.replace(/\s+/g, ''))) return { type: 'report' }
  // ค้นหาลูกค้าจากเบอร์/ชื่อ: "หา 0812345678" / "ค้นหา สมชาย"
  // (v1.0.1692) "หาลูกค้าชื่อสมชาย" / "ลูกค้าเบอร์ 081…" / พิมพ์เบอร์เฉยๆ "0812345678"
  const f2 = t.match(/^(?:(?:หา|ค้นหา)\s*)?ลูกค้า\s*(?:ชื่อ|เบอร์)\s*(.+)$/) || t.match(/^(?:หา|ค้นหา)\s*(?:ลูกค้า)?\s*(?:ชื่อ|เบอร์)\s*(.+)$/)
  if (f2 && f2[1].trim().length >= 2) return { type: 'find', q: f2[1].trim().slice(0, 40) }
  if (/^(?:\+?66|0)\d{8,9}$/.test(t.replace(/[\s-]/g, ''))) return { type: 'find', q: t.replace(/[\s-]/g, '').slice(0, 20) }
  const f = t.match(/^(?:หา|ค้นหา|find)\s+(.+)$/i)
  if (f && f[1].trim().length >= 2) return { type: 'find', q: f[1].trim().slice(0, 40) }
  // (v1.0.1996) "หาวิภา" (ไม่เว้นวรรค) — คำเดียว ไม่ใช่คำทั่วไป/คำถาม
  { const fn = t.match(/^(?:ค้นหา|หา)(?:คุณ)?([^\s\d]{2,20})$/)
    if (fn && !/^(?:ลูกค้า|ลีด|เบอร์|รถ|ใคร|ที่|งาน|ไม่|ยัง|เงิน|อะไร|ข้อมูล|โปร|ราคา|เซลส์|ใบ|ทาง|ให้|เจอ|ย|ก|ว่า|ดู|อยู่|ซื้อ|ของ|คน|ทุก|นัด|เวลา|เรื่อง)/.test(fn[1]) && !/ไหม|มั้ย|บ้าง|กี่|ไหน|อะไร|เมื่อ|ยังไง|อย่างไร/.test(fn[1])) return { type: 'find', q: fn[1].slice(0, 40) } }
  // (v1.0.2050) ถามเรื่องลูกค้าคนเดียว: "วิภาสนใจรุ่นอะไร" / "วิภานัดวันไหน" / "นัดวิภาวันไหน" / "วิภามีนัดไหม" / "วิภาใครดูแล" / "วิภาโทรล่าสุดเมื่อไหร่" → การ์ดลูกค้า (มีรุ่น/ผู้ดูแล/นัดถัดไป/ติดต่อล่าสุด)
  { const m = t.match(/^(?:คุณ\s*)?([^\d]{2,30}?)\s*(?:สนใจ\s*(?:รุ่น|รถ)?\s*(?:อะไร|ไหน|คันไหน)|(?:มี)?นัด(?:ครั้งหน้า|ถัดไป|ครั้งต่อไป)?\s*(?:วันไหน|เมื่อไหร่|เมื่อไร|ไหม|มั้ย|หรือยัง)|(?:โทร|ติดต่อ|คุย)\s*(?:ครั้ง)?ล่าสุด\s*(?:วันไหน|เมื่อไหร่|เมื่อไร)|(?:ใคร(?:เป็นคน)?ดูแล|เป็นลูกค้า(?:ของ)?ใคร|อยู่กับใคร|เซลส์(?:คน)?ไหน(?:ดูแล)?|ใครเป็นเซลส์))$/)
      || t.match(/^นัด(?:คุณ\s*)?([^\d\s]{2,20}?)\s*(?:วันไหน|เมื่อไหร่|เมื่อไร)$/)
      || t.match(/^(?:ใคร(?:เป็นคน)?ดูแล|เซลส์(?:คน)?ไหนดูแล)\s*(?:ลูกค้า)?\s*(?:คุณ\s*)?([^\d]{2,30})$/)
    if (m && !/^(?:ลูกค้า|ลีด|ใคร|คน|ที่|ทุก|มี|ยัง|เขา|เค้า|ฉัน|ผม|หนู|เรา|วันนี้|พรุ่งนี้|รถ|ส่วนใหญ่|ส่วนมาก|เดือน|สัปดาห์|งาน|ทีม|เซลส์|นัด|ทดลอง|ลองขับ|ส่งมอบ|ใบ|ของฉัน|เยอะ|มาก|น้อย|กี่)/.test(m[1].trim())) return { type: 'find', q: m[1].trim() } } // (v1.0.3159) "เซลส์คนไหนดูแลลูกค้าเยอะสุด" ไม่ใช่ชื่อลูกค้า
  // (v1.0.1617) พิมพ์เลขใบจองเฉยๆ "BK-1028" = หาใบจองนั้น
  if (/^[A-Za-z]{2,6}-?\d{3,}$/.test(t.trim()) && !/^(?:hot|warm|cold)/i.test(t.trim())) return { type: 'find', q: t.trim().slice(0, 40) }
  // (v1.0.1869) นัดโชว์รูมวันนี้: "มาแล้ว สมชาย" / "ไม่มา สมชาย"
  { const a = parseApptArrive(t); if (a && !/(?:โทร|ทัก|ไลน์|แชท|LINE)(?:เข้า)?$/i.test(a.q)) return { type: 'apptarrive', ...a } }
  // (v1.0.1864) บันทึกผลทดลองขับ: "ผลทดลองขับ สมชาย สนใจมาก ชอบช่วงล่าง"
  { const r = parseTdResult(t); if (r) return { type: 'tdresult', ...r } }
  // (v1.0.1895) ผลใบเสนอราคา: ตกลง/ไม่เอา/ส่งแล้ว
  { const r = parseQuoteResult(t); if (r) return { type: 'quoteresult', ...r } }
  // (v1.0.2546) ลิงก์ใบเสนอออนไลน์ / ใครเปิดใบเสนอ
  { const r = parseQuoteLinkCmd(t); if (r) return { type: 'quotelink', ...r } }
  { const r = parseTrackLinkCmd(t); if (r) return { type: 'tracklink', ...r } }
  if (isQuoteUnseenQuestion(t)) return { type: 'quoteviews', unseen: true }
  if (isQuoteViewsQuestion(t)) return { type: 'quoteviews' }
  // (v1.0.1898) ออกใบเสนอราคาจาก LINE
  { const r = parseQuoteCreate(t); if (r) return { type: 'quotecreate', ...r } }
  // (v1.0.1841) เลื่อน/ยกเลิกนัดทดลองขับ-นัดโชว์รูม: "เลื่อนนัด สมชาย มะรืน 15:00" / "ยกเลิกนัดทดลองขับ สมชาย"
  { const ch = parseApptChange(t); if (ch && !/(?:มี)?ใคร|บ้าง|กี่(?:คน|ราย|นัด)|^(?:วันนี้|พรุ่งนี้|เมื่อวาน|สัปดาห์|เดือน|ที่)/.test(ch.q || '')) return { type: 'apptchange', ...ch } } // (v1.0.3172) "ยกเลิกนัดวันนี้มีใคร" = คำถาม
  // (v1.0.1832) นัดทดลองขับ: "นัดทดลองขับ สมชาย พรุ่งนี้ 14:00" (ไม่บอกเวลา = 10:00)
  { const td = parseTdBooking(t); if (td) return { type: 'tdbook', ...td } }
  // (v1.0.2004) ไม่มีคำว่านัด: "ทดลองขับ วิภา พรุ่งนี้ 14:00" / ชื่อขึ้นก่อน "วิภามาทดลองขับพรุ่งนี้บ่ายสอง" "วิภาจะมาลองขับเสาร์นี้ 10 โมง"
  { const DUE = /(?:^|\s)(?:วันนี้|พรุ่งนี้|มะรืน(?:นี้)?|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|(?:วัน)?(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(?:นี้|หน้า)?|(?:สัปดาห์|วีค)หน้า)(?:\s|$)/
    const spaceOut = x => x.replace(/(วันนี้|พรุ่งนี้|มะรืน(?:นี้)?|เสาร์นี้|อาทิตย์นี้)(?=\S)/, '$1 ').replace(/([^\s\d:.])(บ่าย|เที่ยง|\d{1,2}\s*โมง|\d{1,2}[:.]\d{2})/, '$1 $2')
    const a = t.match(/^(?:ทดลองขับ|ลองขับ)\s+(\S.*)$/)
    // (v1.0.2032) "นัดวิภาทดลองขับเสาร์นี้" / "นัดวิภามาโชว์รูมพรุ่งนี้ 10 โมง"
    { const d = t.match(/^นัด(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:มา)?(ทดลองขับ|ลองขับ|โชว์รูม|เข้าโชว์รูม|ดูรถ|เซ็นสัญญา)\s*(\S.*)$/)
      if (d && !/^(?:ติดตาม|โทร|ใคร|ลูกค้า)/.test(d[1]) && !/ไหม|มั้ย|กี่|ใคร|บ้าง|[?？]/.test(t)) { const r = spaceOut(d[3]); if (DUE.test(' ' + r)) { const td = parseTdBooking(`นัด${d[2]} ${d[1]} ${r}`); if (td) return { type: 'tdbook', ...td } } } }
    const b = t.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:จะ|ขอ)?\s*(?:มา|เข้ามา|นัด(?:มา)?)\s*(?:ทดลองขับ|ลองขับ)(?:รถ)?\s*(\S.*)$/)
    if (b && !/^(?:ใคร|ลูกค้า|คน|ที่|มี|ยัง|เขา|เค้า)/.test(b[1]) && !/ไหม|มั้ย|กี่|ใคร|บ้าง|[?？]/.test(t)) { const r = spaceOut(b[2]); if (DUE.test(r)) { const td = parseTdBooking(`นัดทดลองขับ ${b[1]} ${r}`); if (td) return { type: 'tdbook', ...td } } }
    // (v1.0.2025) "วิภาจะมาโชว์รูมพรุ่งนี้ 10 โมง" / "วิภาจะมาดูรถเสาร์นี้" / "วิภาจะเข้ามาเซ็นสัญญาพรุ่งนี้บ่าย 2" → นัดโชว์รูม
    const c = t.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:จะ|ขอ)?\s*(?:มา|เข้ามา|แวะ(?:มา)?|นัด(?:มา|เข้า)?)\s*(?:ที่)?(ดูรถ|โชว์รูม|ร้าน|เซ็นสัญญา|คุยไฟแนนซ์|ปิดดีล)\s*(\S.*)$/)
    if (c && !/^(?:ใคร|ลูกค้า|คน|ที่|มี|ยัง|เขา|เค้า|วันนี้|พรุ่งนี้)/.test(c[1]) && !/ไหม|มั้ย|กี่|ใคร|บ้าง|[?？]/.test(t)) { const r = spaceOut(c[3]); if (DUE.test(' ' + r)) { const td = parseTdBooking(`นัด${c[2] === 'ร้าน' ? 'โชว์รูม' : c[2]} ${c[1]} ${r}`); if (td) return { type: 'tdbook', ...td } } }
    if (a && !/ไหม|มั้ย|กี่|ใคร|บ้าง|ยังไม่|[?？]/.test(t)) { const r = spaceOut(a[1]); if (DUE.test(r) && !DUE.test(' ' + r.split(/\s+/)[0] + ' ')) { const td = parseTdBooking(`นัดทดลองขับ ${r}`); if (td) return { type: 'tdbook', ...td } } } }
  // เซลส์นัดติดตามลูกค้าผ่าน LINE: "นัด 0812345678 พรุ่งนี้" / "นัด สมชาย 28/10" (คำสุดท้าย = วันนัด)
  // (v1.0.1996) ใส่เวลาได้ "นัด วิภา พรุ่งนี้ 10 โมง" / "บ่าย 2" / "14:00" · ชื่อติดคำว่านัดได้ "นัดวิภา พรุ่งนี้"
  { const pm = t.match(/^นัด(?:ติดตาม|โทร)?(\s*)(.+)$/)
    if (pm) {
      const TM = [['ม\\.?ค\\.?|มกรา(?:คม)?|มค', 1], ['ก\\.?พ\\.?|กุมภา(?:พันธ์)?|กพ', 2], ['มี\\.?ค\\.?|มีนา(?:คม)?|มีค', 3], ['เม\\.?ย\\.?|เมษา(?:ยน)?|เมย', 4], ['พ\\.?ค\\.?|พฤษภา(?:คม)?|พค', 5], ['มิ\\.?ย\\.?|มิถุนา(?:ยน)?|มิย', 6], ['ก\\.?ค\\.?|กรกฎา(?:คม)?|กค', 7], ['ส\\.?ค\\.?|สิงหา(?:คม)?|สค', 8], ['ก\\.?ย\\.?|กันยา(?:ยน)?|กย', 9], ['ต\\.?ค\\.?|ตุลา(?:คม)?|ตค', 10], ['พ\\.?ย\\.?|พฤศจิกา(?:ยน)?|พย', 11], ['ธ\\.?ค\\.?|ธันวา(?:คม)?|ธค', 12]]
      let pm2 = pm[2]; for (const [w, n] of TM) pm2 = pm2.replace(new RegExp(`(^|\\s)(\\d{1,2})\\s*(?:${w})(?=\\s|$)`), `$1$2/${n}`) // (v1.0.3189) "นัด มาลี 28 ธ.ค. 10 โมง" (เดิมชื่อ "มาลี 28" วัน "ธ.ค.")
      const tx = extractThaiTime(pm2), rest = tx ? tx.text : pm2
      // "นัดวิภาพรุ่งนี้" / "นัดวิภาวันเสาร์" — ชื่อติดวันนัด
      const pl = rest.match(/^(.+?)\s+(\S+)$/) || rest.match(/^([^\s\d]{2,20}?)(หลังปีใหม่|ต้นเดือนหน้า|เดือนหน้า|วันนี้|พรุ่งนี้|มะรืน(?:นี้)?|(?:วัน)?(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(?:นี้|หน้า)?|(?:สัปดาห์|วีค)หน้า)$/)
      const dateLike = pl && /^(?:หลังปีใหม่|ต้นเดือนหน้า|เดือนหน้า|วันนี้|พรุ่งนี้|มะรืน(?:นี้)?|\+?\d{1,3}\s*วัน|\+\d{1,3}|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|(?:สัปดาห์|อาทิตย์|วีค)หน้า|(?:วัน)?(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(?:นี้|หน้า)?)$/.test(pl[2])
      const spaced = pm[1].length > 0
      const okNoSpace = dateLike && !/^(?:ทดลอง|ลองขับ|เทส|test|โชว์รูม|เข้า|ดูรถ|เซ็น|ปิดดีล|คุย|ไฟแนนซ์|พรุ่งนี้|วันนี้|มะรืน|ใคร|ส่งมอบ|รับรถ|ลูกค้า|ประชุม|ซ่อม|ศูนย์|ที่|หมาย|ไหน|อะไร|ของ|กี่|ยัง|ไม่|ทั้ง|สัปดาห์|อาทิตย์|เดือน)/i.test(pm[2]) && !/[?？]|ไหม|มั้ย|บ้าง|ใคร|อะไร|เมื่อไหร่/.test(pm[2])
      if (pl && (spaced || okNoSpace) && pl[1].replace(/^คุณ\s*/, '').trim().length >= 2 && !/^(?:ใหม่|ไลน์|line|ใบเสนอ|ใบจอง|งาน|ลูกค้า|ทั้งหมด|ทุกคน)$/i.test(pl[1].trim())) return { type: 'plan', q: pl[1].replace(/^คุณ\s*/, '').trim().slice(0, 40), when: pl[2], ...(tx ? { time: tx.time } : {}) }
    } }
  // เซลส์บันทึกว่าโทร/ทักลูกค้าแล้ว: "โทรแล้ว 0812345678" / "ติดต่อแล้ว สมชาย"
  // (v1.0.1996) โทรไม่ติด: "วิภาไม่รับสาย" / "โทรหาวิภาไม่ติด" → บันทึกผลโทร + นัดโทรใหม่พรุ่งนี้
  // (v1.0.2051) เจ้าของย้ายลูกค้า: "โอนวิภาให้บี" / "เปลี่ยนเซลส์วิภาเป็นบี"
  { const ra = parseReassign(t); if (ra) return { type: 'reassign', ...ra } }
  { const na = parseNoAnswer(t); if (na) return { type: 'noanswer', ...na } }
  // (v1.0.1997) "วิภาสนใจ S07" → อัปเดตรุ่นที่สนใจ
  // (v1.0.2078) "วิภาเป็นเจ้าของกิจการ" / "วิภาทำงานบริษัท เงินเดือน 30000" → บันทึกอาชีพ/รายได้ลูกค้า
  { const oc = !/^(?:โทร|คุย|ทัก|ติดต่อ|ตาม)/.test(t) && parseOccupationCmd(t); if (oc) return { type: 'setocc', ...oc } }
  { const it = parseInterest(t); if (it) return { type: 'interest', ...it } }
  // (v1.0.2084) "วิภาอยากได้สีขาว" / "วิภางบ 8 แสน" → สี/งบในข้อมูลลูกค้า
  { const pf = parsePrefCmd(t); if (pf) return { type: 'setpref', ...pf } }
  // (v1.0.2024) ผลโทรในข้อความเดียว: "โทรแล้ว วิภา สนใจ S07 นัดพรุ่งนี้ บ่าย 2" / "วิภาไม่ว่าง โทรใหม่พรุ่งนี้" / "คุยกับวิภาแล้ว รอโบนัส"
  { const cd = parseCallDone(t); if (cd) return { type: 'touch', ...cd } }
  // เซลส์บันทึกเสียดีล: "เสียดีล 0812345678 ราคา" / "เสียดีล สมชาย ไฟแนนซ์ไม่ผ่าน" (คำแรก = ลูกค้า ที่เหลือ = เหตุผล)
  // (v1.0.1979) ชื่อขึ้นก่อน: "วิภาซื้อที่อื่นแล้ว" / "สมชายไปซื้อ BYD แล้ว" → บันทึกเสียดีล (เหตุผล = ซื้อที่อื่น/ยี่ห้อนั้น)
  { const lb = t.match(/^(?:ลูกค้า\s*)?(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ไป)?ซื้อ(?:รถ)?\s*(ที่อื่น|ร้านอื่น|ยี่ห้ออื่น|คันอื่น|(?:byd|mg|tesla|aion|neta|ora|toyota|honda|nissan|mazda|isuzu|ford|bmw|benz|volvo|zeekr|gac|changan|xpeng)(?:\s*\S+)?)\s*(?:ไป)?แล้ว$/i)
    if (lb && !/^(?:ใคร|คนไหน|ไหน|ที่|ใบ|ทุก|มี|ยัง|เขา|เค้า|ผม|ฉัน|หนู|เรา|พี่|น้อง|คน|ทีม|เซลส์|ส่วนใหญ่|หลาย|กี่)/.test(lb[1])) return { type: 'lost', q: lb[1], reason: /ที่อื่น|ร้านอื่น|คันอื่น/.test(lb[2]) ? 'ซื้อที่อื่น' : `ซื้อ ${lb[2].trim()}` } }
  const lo = t.match(/^เสียดีล\s+(\S+)\s+(.+)$/)
  if (lo && lo[1].length >= 2) return { type: 'lost', q: lo[1].slice(0, 40), reason: lo[2].trim().replace(/^[-–—:]\s*/, '').slice(0, 200) }
  if (/^เสียดีล(?:\s+\S+)?$/.test(t)) return { type: 'lost', q: '', reason: '' }
  // (v1.0.3241) "ลูกค้า warm มีใครบ้าง" / "ลูกค้าวอร์ม" / "ลูกค้า cold มีกี่คน" (เดิม LINE ไม่เข้าใจ มีแต่ hot)
  { const wm = t.replace(/\s+/g, '').match(/^(?:ลูกค้า|ลีด)(warm|cold|อุ่น|เย็น|วอร์ม|โคลด์)(?:ของ(?:ฉัน|ผม|หนู|เรา|ตัวเอง))?(?:มี)?(?:ใคร(?:บ้าง)?|กี่คน|บ้าง|คนไหน)?(?:ครับ|คะ|ค่ะ)?$/i) || t.replace(/\s+/g, '').match(/^(warm|cold|วอร์ม|โคลด์)(?:มี)?(?:กี่คน|ใครบ้าง|บ้าง|คนไหน)$/i)
    if (wm) return { type: 'ops', kind: 'hotlist', spec: { temp: /warm|อุ่น|วอร์ม/i.test(wm[1]) ? 'warm' : 'cold' }, q: t } }
  // (v1.0.1978) "ลูกค้า hot ของฉัน" / "ลีดร้อนมีใครบ้าง" → รายชื่อ HOT · "สรุปยอดวันนี้" / "สรุปงานขายวันนี้" → สรุปวันนี้
  if (/^(?:ลูกค้า|ลีด)\s*(?:hot|ร้อน)\s*(?:ของ\s*(?:ฉัน|ผม|หนู|เรา|ตัวเอง))?\s*(?:มี)?\s*(?:ใคร(?:บ้าง)?|กี่คน|บ้าง|คนไหน)?$/i.test(t) || /^(?:hot|ร้อน)\s*ของ\s*(?:ฉัน|ผม|หนู|เรา|ตัวเอง)$/i.test(t)) return { type: 'ops', kind: 'hotlist', spec: {}, q: t }
  if (/^สรุป\s*(?:ยอด|งานขาย|การขาย|ยอดขาย)\s*(?:ของ)?\s*วันนี้$|^สรุป\s*(?:งานขาย|การขาย)$/.test(t)) return { type: 'report' }
  // (v1.0.1978) "เบอร์วิภา" / "วิภา เบอร์อะไร" / "ขอเบอร์ คุณสมชาย" → ค้นหาลูกค้า (เหมือน "หา วิภา")
  { const bm = t.match(/^(?:ขอ)?เบอร์(?:โทร)?(?:ของ)?\s*(?:คุณ\s*)?([^\s\d][^\d]{1,29})$/) || t.match(/^(?:คุณ\s*)?([^\s\d][^\d]{1,29}?)\s*(?:ขอ)?เบอร์(?:โทร)?\s*(?:อะไร|เท่าไหร่|เท่าไร|ไร|หน่อย)?$/)
    if (bm && !/^(?:ลูกค้า|ใคร|ไหน|ที่|โทร|ร้าน|โชว์รูม|ศูนย์|เซลส์|ฉัน|ผม)/.test(bm[1].trim()) && !/^(?:หา|ค้นหา|ขอ|ดู)$/.test(bm[1].trim())) return { type: 'find', q: bm[1].trim().slice(0, 40) } }
  // เซลส์ตั้งความสนใจลูกค้า: "ร้อน 0812345678" / "อุ่น สมชาย" / "เย็น 0812345678"
  const tp = t.match(/^(ร้อน|อุ่น|เย็น|hot|warm|cold)\s+(\S+)$/i)
  // (v1.0.1696) "hot มีกี่คน" / "hot ใครบ้าง" = ถามรายชื่อ ไม่ใช่ตั้งสถานะลูกค้าชื่อ "มีกี่คน"
  if (tp && /^(?:hot|ร้อน)$/i.test(tp[1]) && /^(?:มี)?(?:กี่คน|ใครบ้าง|บ้าง|คนไหน)$/.test(tp[2])) return { type: 'ops', kind: 'hotlist', spec: {}, q: t }
  if (tp && /^(?:มี)?(?:กี่คน|ใครบ้าง|บ้าง|คนไหน)$/.test(tp[2])) return { type: 'none' }
  // (v1.0.1941) "hot ที่ยังไม่ได้โทร" เคยกลายเป็นตั้งสถานะลูกค้าชื่อ "ที่ยังไม่ได้โทร" → รายชื่อ HOT
  // (v1.0.2028) "ลูกค้า hot ที่ยังไม่มีนัด" → HOT ที่ไม่มีนัดติดตาม
  if (/^(?:ลูกค้า|ลีด)?\s*(?:hot|ร้อน)\s*(?:ที่)?\s*(?:ยัง)?\s*ไม่(?:ได้)?\s*(?:มี)?\s*นัด/i.test(t) && !/ใคร|กี่/.test(t.replace(/บ้าง|กี่คน|กี่ราย/g, ''))) return { type: 'ops', kind: 'nofu', spec: { hot: true }, q: t }
  if (tp && /^(?:ที่|ยัง|ไม่|กี่|ใคร)/.test(tp[2])) return /^(?:hot|ร้อน)$/i.test(tp[1]) ? { type: 'ops', kind: 'hotlist', spec: {}, q: t } : { type: 'none' }
  if (/^ลูกค้า\s*(?:hot|ร้อน)\s*(?:ที่)?\s*(?:ยัง)?\s*ไม่(?:ได้)?\s*(?:โทร|ติดต่อ|ตาม|ทัก|จอง|ปิด)/i.test(t)) return { type: 'ops', kind: 'hotlist', spec: {}, q: t }
  // (v1.0.2058) "ลีดไม่มีเจ้าของ" → ยังไม่มีผู้ดูแล · "ทีมโทรรวมกี่สาย" → การโทรทั้งทีมวันนี้
  if (/^(?:ลีด|ลูกค้า)(?:ที่)?(?:ยัง)?ไม่มี(?:เจ้าของ|คนดูแล|ผู้ดูแล|เซลส์)(?:บ้าง|กี่คน|กี่ราย)?$/.test(t.replace(/\s+/g, ''))) return { type: 'ops', kind: 'unassigned', spec: {}, q: t }
  if (/^(?:ทีม|ทั้งทีม|ทั้งร้าน)(?:วันนี้)?โทร(?:ไป)?(?:รวม)?(?:กี่สาย|เท่าไหร่|เท่าไร)(?:วันนี้)?$/.test(t.replace(/\s+/g, ''))) return { type: 'ops', kind: 'calls', spec: { day: 'today', team: true }, q: t }
  // (v1.0.2053) "วันนี้ได้กี่คัน" / "วันนี้จองได้กี่คัน" → จองวันนี้
  if (/^วันนี้(?:ทีม|ร้าน|เรา)?(?:จอง|ขาย|ปิด(?:การขาย)?)?ได้(?:กี่คัน|เท่าไหร่|เท่าไร)(?:แล้ว)?$/.test(t.replace(/\s+/g, ''))) return { type: 'ops', kind: 'bookday', spec: { day: 'today' }, q: t }
  if (tp && tp[2].length >= 2) return { type: 'temp', temp: { ร้อน: 'hot', อุ่น: 'warm', เย็น: 'cold' }[tp[1]] || tp[1].toLowerCase(), q: tp[2].slice(0, 40) }
  // (v1.0.2003) ชื่อขึ้นก่อน: "วิภา hot" / "วิภาร้อน" / "0812345678 warm" / "วิภาเป็น hot แล้ว"
  { const nt = t.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?|\d{9,10})\s*(?:เป็น|ปรับเป็น|เปลี่ยนเป็น)?\s*(hot|warm|cold|ร้อน|อุ่น)(?:\s*แล้ว)?$/i)
    if (nt && !/^(?:ลูกค้า|ลีด|ใคร|คน|ที่|ยัง|มี|รถ|อากาศ|แอร์|เครื่อง|แดด|น้ำ|กาแฟ|ชา|ห้อง|เขา|เค้า|ผม|ฉัน|หนู|เรา|วันนี้|ข้างนอก|ทั้ง|ทุก)/.test(nt[1])) return { type: 'temp', temp: { ร้อน: 'hot', อุ่น: 'warm' }[nt[2]] || nt[2].toLowerCase(), q: nt[1].slice(0, 40) } }
  // (v1.0.2063) "วิภาร้อนมาก" / "วิภาสนใจมาก" = hot · "วิภาเย็นลง" / "วิภาไม่ค่อยสนใจ" / "วิภาสนใจน้อย" = cold
  { const nt = t.match(/^(?:ลูกค้า\s*)?(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(ร้อนมาก|สนใจมาก(?:ๆ|\s*ๆ)?|hot\s*มาก|เย็นลง(?:แล้ว)?|เย็นแล้ว|ไม่ค่อยสนใจ(?:แล้ว)?|สนใจน้อย(?:ลง)?|(?:hot|warm|cold|ร้อน|อุ่น))$/i)
    if (nt && !/^(?:ลูกค้า|ลีด|ใคร|คน|ที่|ยัง|มี|รถ|อากาศ|แอร์|เครื่อง|แดด|น้ำ|กาแฟ|ชา|ห้อง|เขา|เค้า|ผม|ฉัน|หนู|เรา|วันนี้|ข้างนอก|ทั้ง|ทุก|ส่วนใหญ่|หลาย|อาหาร|ข้าว|ตอน)/.test(nt[1])) {
      const w = nt[2].toLowerCase()
      const temp = /ร้อน|สนใจมาก|hot/.test(w) ? 'hot' : /อุ่น|warm/.test(w) ? 'warm' : 'cold'
      return { type: 'temp', temp, q: nt[1].slice(0, 40) } } }
  // (v1.0.2063) เปลี่ยน/เพิ่มเบอร์ลูกค้า: "วิภาเปลี่ยนเบอร์เป็น 0812345678" / "เพิ่มเบอร์วิภา 081-234-5678" / "แก้เบอร์ วิภา 0812345678"
  { const rn = !/\n/.test(t) && parseRenameCmd(t); if (rn) return { type: 'setphone', rename: true, ...rn } } // (v1.0.2880)
  { const ph = '((?:\\+?66|0)\\d[\\d\\s-]{7,11}\\d)'
    const a = t.match(new RegExp('^(?:เปลี่ยน|แก้|เพิ่ม|อัปเดต|อัพเดท|บันทึก|ใส่)\\s*เบอร์(?:โทร)?(?:ใหม่)?\\s*(?:ของ|ให้)?\\s*(?:คุณ\\s*)?([^\\s\\d]{2,20}(?:\\s+[^\\s\\d]{2,20})?)\\s*(?:เป็น|=|:)?\\s*' + ph + '$'))
      || t.match(new RegExp('^(?:คุณ\\s*)?([^\\s\\d]{2,20}?)\\s*(?:เปลี่ยน|มี|ได้|ให้)?\\s*เบอร์(?:โทร)?(?:ใหม่)?\\s*(?:เป็น|คือ|=|:)\\s*' + ph + '$'))
    if (a && !/^(?:ลูกค้า|ใคร|ฉัน|ผม|หนู|เรา|เขา|เค้า|ร้าน|โชว์รูม)/.test(a[1].trim())) {
      let d = a[2].replace(/\D/g, ''); if (d.startsWith('66') && d.length === 11) d = '0' + d.slice(2)
      if (/^0\d{8,9}$/.test(d)) return { type: 'setphone', q: a[1].trim().slice(0, 40), phone: d } } }
  // (v1.0.2017) เจ้าของถามภาพรวมทีมเหมือนใน LAMI: "ทีมวันนี้เป็นไง" / "เซลส์คนไหนนัดค้างเยอะ" / "วันนี้ใครโทรลูกค้าบ้าง"
  if ((isTeamQuestion(t) && !/^ใคร\s*(?:มี)?\s*งาน\s*ค้าง/.test(t)) || /^(?:วันนี้)?\s*(?:ใคร|เซลส์คนไหน)\s*(?:โทร|ติดต่อ)\s*(?:หา)?\s*ลูกค้า\s*(?:ไป)?\s*(?:แล้ว)?\s*(?:บ้าง|กี่คน)(?:\s*วันนี้)?$/.test(t) || /^(?:เซลส์|ลูกทีม|ทีม)\s*(?:คนไหน)?\s*(?:มี)?\s*นัด\s*ค้าง\s*(?:เยอะ|มาก)(?:ที่)?(?:สุด)?$/.test(t)) return { type: 'teambrief' }
  if (/^(?:ช่วยเหลือ|คำสั่ง|help|\?|เมนู|menu|ช่วยด้วย)$/i.test(t)) return { type: 'help' }
  // (v1.0.1885) พิมพ์แค่ชื่อคำสั่ง (เช่น "โทรแล้ว" "ด่วน" "ราคา") เคยได้ลิงก์ LAMI → ตอบวิธีพิมพ์จากคู่มือ
  { const kw = BARE_HELP[t.trim().replace(/\s+/g, '')]; if (kw) return { type: 'barehelp', kw } }
  // (v1.0.1892) "สรุป<เรื่อง>เดือนนี้" (ทดลองขับ/ลีด/วอล์คอิน/เสียดีล/งานซ่อม/ใบเสนอราคา…) เคยตกเป็นยอดขายของฉัน → ตอบเรื่องนั้น
  { const sm = t.trim().match(/^สรุป\s*(?!ยอด|เดือน|วันนี้|ผล|คอม)(\S.{1,29}?)\s*(เดือนนี้|เดือนก่อน|เดือนที่แล้ว|สัปดาห์นี้|อาทิตย์นี้)$/)
    if (sm) { const sub = parseLineCommand(`${sm[1]} ${sm[2]}`); if (sub && !['none', 'mystats', 'sellerbrief', 'report'].includes(sub.type)) return sub } }
  // (v1.0.1875) "ประวัติ วิภา" / "โน้ตลูกค้า วิภา" / "ข้อมูลลูกค้า วิภา" → ค้นลูกค้า (ผลค้นมีโน้ตล่าสุด)
  { const h = t.match(/^(?:ประวัติ(?:ลูกค้า)?|ดูโน้ต|โน้ตลูกค้า|ข้อมูลลูกค้า|ดูลูกค้า)\s+(.+)$/); if (h && h[1].trim().length >= 2) return { type: 'find', q: h[1].trim().replace(/^คุณ\s*/, '').slice(0, 40) } }
  // เซลส์ดูยอดของตัวเองเดือนนี้ (ส่งมอบ/รายได้/จอง/เป้า)
  if (/^(?:ยอด|ยอดฉัน|ยอดของฉัน|ยอดเดือนนี้|สรุปยอด|สรุปเดือนนี้|ยอดวันนี้|ยอดขาย(?:เดือนนี้)?|ยอดจองเดือนนี้|ค่าคอม(?:ฉัน|ของฉัน|เดือนนี้)?|รายได้(?:ฉัน|ของฉัน|เดือนนี้)?|mystats)$/i.test(t.replace(/\s+/g, ''))) return { type: 'mystats' }
  // เซลส์ดูแผนพรุ่งนี้ของตัวเอง (นัดติดตาม/ส่งมอบ/ทดลองขับ)
  if (/^(?:พรุ่งนี้|งานพรุ่งนี้|นัดพรุ่งนี้|พรุ่งนี้มีอะไร(?:บ้าง)?|tomorrow)$/i.test(t.replace(/\s+/g, ''))) return { type: 'tomorrow' }
  // (v1.0.2040) "สรุปวันนี้ของฉัน" / "วันนี้ฉันทำอะไรไปบ้าง" → ผลงานวันนี้ของคนถาม
  { const md = t.length <= 40 && isMyDayDoneQuestion(t); if (md) return md === 'week' ? { type: 'mydone', week: true } : { type: 'mydone' } }
  // (v1.0.2027) "นัดสัปดาห์นี้" / "งาน 7 วันข้างหน้า" / "สัปดาห์หน้ามีนัดอะไรบ้าง" → ตารางนัดรายวัน
  { const a = t.length <= 60 ? parseAheadSpec(t) : null; if (a && a.mode !== 'tomorrow') return { type: 'week', mode: a.mode, ...(a.mode === 'span' ? { span: a } : {}) } }
  // เซลส์ขอดูงานค้างของตัวเองตอนไหนก็ได้ (ไม่ต้องรอ 9 โมง)
  // (v1.0.1702) ศูนย์บัญชาการ: "งานค้างรายฝ่าย" / "งานค้างฝ่ายการเงิน" / "ฝ่ายสต็อกค้างอะไร"
  { const z = t.replace(/\s+/g, '')
    const m = z.match(/^(?:ศูนย์บัญชาการ|งานค้าง(?:ทุก|ราย|แต่ละ)ฝ่าย|ค้างที่ฝ่ายไหน(?:บ้าง)?|งานค้างฝ่าย(.+)|ฝ่าย(.+?)ค้างอะไร(?:บ้าง)?|ฝ่าย(.+?)มีงานค้าง(?:อะไร)?(?:บ้าง)?)$/)
    if (m) { const d = deptFromText(m[1] || m[2] || m[3] || ''); if (d !== null) return { type: 'command', dept: d } }
    if (/^(?:ยังไม่(?:ได้)?คีย์(?:เว็บ)?(?:DEEPAL|ดีพาล|DMS|ดีลเลอร์|เว็บดีลเลอร์|ระบบแบรนด์)?|ใบไหนยังไม่คีย์(?:เว็บ|DMS)?|คีย์(?:DMS|เว็บ)ค้าง)$/i.test(z)) return { type: 'command', dept: 'admin' } }
  // (v1.0.1759) 📖 คู่มือประสานงาน (ไม่มีข้อมูลลูกค้า — ตอบได้ทุกคน)
  if (/^(?:วิธีใช้|คู่มือ)(?:ศูนย์)?(?:ประสานงาน|บัญชาการ|แจ้งฝ่าย)$|^วิธีแจ้งฝ่าย$/.test(t.replace(/\s+/g, ''))) return { type: 'ccguide' }
  // (v1.0.1738) 🗓️ สรุปประชุมเช้า
  if (/^(?:ประชุมเช้า|สรุปประชุม(?:เช้า)?|สรุปเช้านี้|huddle)$/i.test(t.replace(/\s+/g, ''))) return { type: 'huddle' }
  if (/^(?:คิวฝ่าย(?:ฉัน|ของฉัน)?|งานฝ่าย(?:ฉัน|ของฉัน)|งานฝ่ายฉันมีอะไร(?:บ้าง)?)$/.test(t.replace(/\s+/g, ''))) return { type: 'tasks' }
  if (/^(?:งาน|งานวันนี้|งานค้าง|งานของฉัน|งาน(?:ที่)?(?:ฉัน|ผม|หนู)?(?:ต้อง)?ทำ(?:วันนี้)?|งานที่(?:ฉัน|ผม|หนู)ต้องทำ(?:วันนี้)?(?:มีอะไร)?(?:บ้าง)?|งาน(?:ที่)?ค้าง(?:อยู่)?(?:ของ)?(?:ฉัน|ผม|หนู|ตัวเอง)(?:มีอะไร)?(?:บ้าง)?|(?:วันนี้)?ต้องทำอะไร(?:บ้าง)?|(?:วันนี้)?โทรใคร(?:ดี|บ้าง)?|วันนี้|นัดวันนี้|งานวันนี้มีอะไร(?:บ้าง)?|tasks?|todo)$/i.test(t.replace(/\s+/g, ''))) return { type: 'tasks' }
  // (v1.0.1245) ลูกค้าที่จองรอรถ + รถจะมาเมื่อไหร่ (เซลส์เห็นของตัวเอง เจ้าของเห็นทั้งหมด)
  if (/^(?:รอรถ|ลูกค้ารอรถ|รถมาเมื่อไหร่|waitcar|ใบจอง(?:ของ)?(?:ฉัน|ผม)|ลูกค้า(?:ของ)?(?:ฉัน|ผม)?ที่จอง(?:แล้ว|ไว้)?|รถลูกค้า(?:ของ)?(?:ฉัน|ผม)?มา(?:หรือ)?ยัง)$/i.test(t.replace(/\s+/g, ''))) return { type: 'waitcar' }
  // (v1.0.1279) ทีมงานดูงานศูนย์บริการ (กำลังซ่อม/รออะไหล่/เสร็จรอรับ)
  if (/^(?:งานซ่อม|งานศูนย์|ใบงาน|jobs)$/i.test(t.replace(/\s+/g, ''))) return { type: 'jobs' }
  // (v1.0.1609) "เข้าศูนย์" / "เข้าศูนย์พรุ่งนี้" / "นัดศูนย์สัปดาห์นี้" / "รออะไหล่"
  { const u = t.replace(/\s+/g, '')
    if (/^(?:รถ)?รออะไหล่$/.test(u)) return { type: 'service', day: 'today', parts: true }
    const m = u.match(/^(?:รถ)?(?:นัด)?(?:เข้าศูนย์|ศูนย์|ซ่อม|เซอร์วิส|เช็คระยะ)(วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้|เดือนนี้)?$/)
    if (m) return { type: 'service', day: { พรุ่งนี้: 'tomorrow', สัปดาห์นี้: 'week', อาทิตย์นี้: 'week', เดือนนี้: 'month' }[m[1]] || 'today' } }
  if (/^(?:ลีด|ลีดใหม่|ลีดค้าง|ลูกค้าใหม่|ลีดวันนี้|leads?)$/i.test(t.replace(/\s+/g, ''))) return { type: 'leads' }
  if (/^(?:ครบระยะ|รถครบระยะ|due)$/i.test(t.replace(/\s+/g, ''))) return { type: 'due' }
  // (v1.0.1610) "ใครลา" / "ลาพรุ่งนี้" / "ใครลาสัปดาห์นี้" / "คนลาเดือนนี้"
  // (v1.0.1891) + "สรุปการลาเดือนนี้" (เคยตกเป็นยอดขายของฉัน)
  { const m = t.replace(/\s+/g, '').match(/^(?:สรุป|ยอด)?(?:การ)?(?:ใคร|คน|พนักงาน)?ลา(?:งาน)?(วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้|เดือนนี้)?(?:บ้าง)?$/)
    if (m) return { type: 'leave', day: { พรุ่งนี้: 'tomorrow', สัปดาห์นี้: 'week', อาทิตย์นี้: 'week', เดือนนี้: 'month' }[m[1]] || 'today' } }
  // (v1.0.1625) ภาพรวมยอดทั้งโชว์รูมเดือนนี้ + อันดับเซลส์ทุกคน (เจ้าของ): "ยอดทีม" / "อันดับ" / "ยอดโชว์รูม"
  if (/^(?:ยอดทีม|ยอดรวม|ยอดโชว์รูม|ยอดทั้งร้าน|ยอดทั้งโชว์รูม|อันดับ|อันดับเซลส์|อันดับเซล|อันดับทีม|ภาพรวมเดือนนี้|ใครขายดีสุด|ใครขายเยอะสุด|ใคร(?:จอง|ส่งมอบ|ปิด)(?:ได้)?(?:เยอะ|มาก|ดี)สุด|ยอด(?:จอง|ขาย)(?:ราย)?(?:เซลส์|เซล|ทีม)|ยอดขายรายคน|เซลส์คนไหนขายดีสุด|board|ranking)$/i.test(t.replace(/\s+/g, ''))) return { type: 'board' }
  // (v1.0.1626) เซลส์ที่เดือนนี้ยังไม่มีใบจอง (เจ้าของ): "ใครยังไม่มีจอง" / "ยังไม่มียอด"
  if (/^(?:ใคร|เซลส์|เซล|ทีม(?:ขาย)?|เซลส์คนไหน)?(?:ยังไม่มี(?:ใบ)?จอง|ยังไม่มียอด|ยังไม่ปิด(?:การขาย|ได้)?)(?:เดือนนี้)?(?:บ้าง)?$/.test(t.replace(/\s+/g, ''))) return { type: 'nobook' }
  // (v1.0.1624) ลงเวลา: "ใครมาสาย" / "ลงเวลา" / "ใครยังไม่ลงเวลา" / "ขาดงาน" · "มาสายเดือนนี้" = รายคนทั้งเดือน
  { const u = t.replace(/\s+/g, '')
    if (/^(?:ใคร|คน)?(?:มาสาย|ขาดงาน|มาสายขาดงาน)(?:เดือนนี้|ทั้งเดือน)$/.test(u)) return { type: 'late', month: true }
    if (/^(?:ใคร|คน)?(?:มาสาย|ขาดงาน|ยังไม่(?:ได้)?ลงเวลา|ยังไม่เข้างาน)(?:วันนี้)?(?:บ้าง)?$|^(?:ลงเวลา|ลงเวลาวันนี้|เข้างานวันนี้|ใครเข้างาน(?:วันนี้)?(?:บ้าง)?)$/.test(u)) return { type: 'late' } }
  // (v1.0.1608) "ทดลองขับ" / "ทดลองขับพรุ่งนี้" / "เทสไดรฟ์สัปดาห์นี้"
  { const m = t.replace(/\s+/g, '').match(/^(?:นัด)?(?:ทดลองขับ|ลองขับ|เทสไดร(?:ฟ|ว)์?|testdrive)(วันนี้|พรุ่งนี้|เมื่อวาน|สัปดาห์นี้|อาทิตย์นี้|เดือนนี้)?$/i)
    if (m) return { type: 'testdrive', day: { พรุ่งนี้: 'tomorrow', เมื่อวาน: 'yesterday', สัปดาห์นี้: 'week', อาทิตย์นี้: 'week', เดือนนี้: 'month' }[m[1]] || 'today' } }
  if (t.length <= 60 && isFinPayQuestion(t)) return { type: 'finpay' } // (v1.0.2909)
  // (v1.0.1623) "ไฟแนนซ์ไม่ผ่าน" / "ผ่อนไม่ผ่าน" / "กู้ไม่ผ่าน" → ใบจองที่ไฟแนนซ์ปฏิเสธ
  if (/^(?:ใคร|ใบจอง|ลูกค้า)?(?:ไฟแนนซ์|ไฟแนนท์|ไฟแนน|ผ่อน|กู้|ยื่น(?:ไฟแนนซ์)?)(?:ไม่ผ่าน|ไม่อนุมัติ|ตก)(?:บ้าง)?$|^(?:ไม่ผ่านไฟแนนซ์|finfail)$/i.test(t.replace(/\s+/g, ''))) return { type: 'finfail' }
  if (/^(?:ไฟแนนซ์|รอไฟแนนซ์|ใครรอไฟแนนซ์|ลูกค้ารอไฟแนนซ์|ไฟแนนท์|รอเซ็น(?:ต์)?(?:สัญญา)?|finance)$/i.test(t.replace(/\s+/g, ''))) return { type: 'finwait' }
  // (v1.0.2118) "ใบยื่นไฟแนนซ์" / "ใครยื่นไฟแนนซ์บ้าง" / "ไฟแนนซ์รอผล" / "ไฟแนนซ์ค้าง"
  if (/^(?:ใบ)?(?:ยื่น|สมัคร)?ไฟแนน(?:ซ์|ท์)(?:ที่)?(?:รอผล|ค้าง|ทั้งหมด|ยังไม่ออก(?:ผล)?)?(?:บ้าง)?$|^ใคร(?:ยื่น|ส่ง)ไฟแนน(?:ซ์|ท์)(?:ไป)?(?:แล้ว)?(?:บ้าง)?$|^ใบยื่นไฟแนน(?:ซ์|ท์)(?!.*(?:ร่าง|ยังไม่(?:ได้)?ส่ง|รอส่ง|ค้างส่ง))/.test(t.replace(/\s+/g, ''))) return { type: 'finwait' }
  // (v1.0.1302) นัดส่งมอบ 7 วันข้างหน้า + ที่เลยวันนัดแล้วยังไม่ส่ง
  { const d = t.replace(/\s+/g, '').match(/^(?:นัด)?ส่งมอบ(วันนี้|พรุ่งนี้)$/); if (d) return { type: 'deliveries', day: d[1] === 'วันนี้' ? 'today' : 'tomorrow' } } // (v1.0.2875)
  if (/^(?:ส่งมอบ|นัดส่งมอบ|ค้างส่งมอบ|รอส่งมอบ|deliver(?:y|ies)?)$/i.test(t.replace(/\s+/g, ''))) return { type: 'deliveries' }
  // (v1.0.1394) สถานะใบจองที่ค้าง: "สถานะ" / "สถานะใบจอง" / "ใบจองค้าง" / "ค้างกี่ใบ"
  if (/^(?:สถานะ|สถานะใบจอง|ใบจองค้าง|ค้างกี่ใบ|ยอดจองค้าง(?:กี่ใบ)?)$/i.test(t.replace(/\s+/g, ''))) return { type: 'sboard' }
  // (v1.0.1520) ใบถอนจองที่รอคืนเงิน: "คืนเงิน" / "รอคืนเงิน" / "คืนจอง"
  { const m = t.replace(/\s+/g, '').match(/^(?:เวร)?(?:บูธ|ออกบูธ)(วันนี้|พรุ่งนี้|ครั้งหน้า|ถัดไป)?$|^เวร(วันนี้|พรุ่งนี้)?$/); if (m) return { type: 'booth', day: /ครั้งหน้า|ถัดไป/.test(m[1] || '') ? 'next' : (m[1] || m[2]) === 'วันนี้' ? 'today' : (m[1] || m[2]) === 'พรุ่งนี้' ? 'tomorrow' : 'week' } }
  // (v1.0.1557) "เตรียมส่งมอบ" / "แจ้งประกัน" / "เลขรับแจ้ง" → ขั้นเตรียมส่งมอบที่ยังขาด
  { const u = t.replace(/\s+/g, ''); if (/^(?:เตรียมส่งมอบ|เช็คส่งมอบ|ส่งมอบถึงไหน|งานส่งมอบ)$/.test(u)) return { type: 'prep' }
    if (/^(?:แจ้งประกัน|ยังไม่แจ้งประกัน)(?:หรือยัง)?$/.test(u)) return { type: 'prep', focus: 'แจ้งประกัน' }
    if (/^(?:เลขรับแจ้ง|ยังไม่ได้เลขรับแจ้ง)(?:หรือยัง)?$/.test(u)) return { type: 'prep', focus: 'เลขรับแจ้ง' }
    if (/^(?:allocate|อัลโลเคท|แอลโลเคท)(?:ค้าง|แล้ว)?$/i.test(u)) return { type: 'prep', alloc: true }
    // (v1.0.1612) งานหลังส่งมอบ: "หลังส่งมอบ" · "dms" · "ให้สายชาร์จ"
    if (/^(?:งาน)?หลังส่งมอบ(?:ค้าง)?$/.test(u)) return { type: 'prep', after: true }
    if (/^(?:ลง|ส่งมอบ(?:ใน)?)?dms$/i.test(u)) return { type: 'prep', after: true, focus: 'ส่งมอบใน DMS' }
    if (/^(?:ยังไม่)?ให้สายชาร์จ$/.test(u)) return { type: 'prep', after: true, focus: 'ให้สายชาร์จ' }
    // (v1.0.1605) พิมพ์ชื่อขั้นสั้นๆ: "ป้ายแดง" · "ตัวถัง" · "สายชาร์จ" · "ชุดขาย" · "เช็ครายการ" → คันที่ยังขาดขั้นนั้น
    { const w = u.replace(/^ยังไม่(?:ได้)?/, '').replace(/(?:หรือยัง|รึยัง|ยัง)$/, '')
      const st = PREP_STEPS.find(x => x.f !== 'allocated' && (x.label === w || x.label.replace(/^(?:ทำ|เบิก|เลข)/, '') === w))
      if (st) return { type: 'prep', focus: st.label } }
    if (/^(?:เตรียมส่งมอบ(?:ราย(?:เซลส์|เซล|คน)|ทีม)|ส่งมอบทีม)$/.test(u)) return { type: 'prep', bySeller: true }
    // (v1.0.1567) ป้ายขาว: ใครยังไม่ได้ป้าย · "รับป้าย" = ป้ายมาแล้วยังไม่แจ้ง/ยังไม่มารับ
    if (/^(?:ป้ายขาว|ป้ายทะเบียน|ทะเบียนค้าง|ยังไม่ได้ป้าย(?:ขาว)?)$/.test(u)) return { type: 'plate' }
    if (/^(?:รับป้าย|แจ้งรับป้าย|ป้ายมาแล้ว|ยังไม่มารับป้าย)$/.test(u)) return { type: 'plate', notify: true } }
  if (/^(?:คืนเงิน|คืนเงินจอง|รอคืนเงิน|รอคืนเงินจอง|คืนจอง|ถอนจอง|คืนมัดจำ|refunds?)$/i.test(t.replace(/\s+/g, ''))) return { type: 'refund' }
  // (v1.0.1456) ใบจองเสี่ยงถอน
  if (/^(?:เสี่ยงถอน|ใบเสี่ยงถอน|ใบจองเสี่ยงถอน|เสี่ยงหลุด|ใครเสี่ยงถอน)$/i.test(t.replace(/\s+/g, ''))) return { type: 'cxrisk' }
  // (v1.0.1413) "ลุ้น" — ใบจองที่โอกาสส่งทันเดือนนี้ 15–74% (เร่งแล้วเพิ่มยอดได้) เรียงโอกาสมาก→น้อย
  if (/^(?:ลุ้น|ใบลุ้น|ลุ้นเดือนนี้|ลุ้นส่งทัน|ใบที่ลุ้น)$/i.test(t.replace(/\s+/g, ''))) return { type: 'swing' }
  // (v1.0.1385) คาดการณ์ส่งมอบเดือนนี้: "คาดการณ์ส่งมอบ" / "ส่งทันไหม" / "ทันเป้าไหม" / "เดือนนี้ได้กี่คัน"
  if (/^(?:คาดการณ์ส่งมอบ|พยากรณ์ส่งมอบ|คาดส่งมอบ|ส่งทัน(?:ไหม|มั้ย)?|ทันเป้า(?:ไหม|มั้ย)?|เดือนนี้(?:จะ)?(?:ส่งมอบ)?ได้กี่คัน|ยอดส่งมอบสิ้นเดือน)$/i.test(t.replace(/\s+/g, ''))) return { type: 'dlvfc' }
  // (v1.0.1312) รถในสต็อกแยกรุ่น/สี: "สต็อก" ทั้งหมด / "สต็อก S07" เฉพาะรุ่น
  const st = t.match(/^(?:สต็อก|สต๊อก|สต็อค|รถว่าง|รถพร้อมขาย|stock)(?:\s*(.+))?$/i)
  // (v1.0.1980) "รถว่างมีรุ่นอะไรบ้าง" / "สต็อกเหลือกี่คัน" (ไม่เว้นวรรค) = ถามทั้งหมด ไม่ใช่ชื่อรุ่น
  if (st) { const sq = (st[1] || '').trim(), onlyAsk = /^(?:มี|เหลือ|ตอนนี้|ทั้งหมด|อยู่|รุ่น|อะไร|ไหน|บ้าง|กี่|คัน|เท่าไหร่|เท่าไร|ไหม|มั้ย|\s)*$/.test(sq.replace(/(?:ครับ|ค่ะ|คะ)$/, ''))
    if (onlyAsk || !sq || /^(?:สต็อก|สต๊อก|สต็อค|รถว่าง|รถพร้อมขาย|stock)\s/i.test(t)) return { type: 'stock', q: onlyAsk ? '' : sq.slice(0, 30) } }
  // (v1.0.1319) โปรที่ใช้ได้วันนี้: "โปร" ทั้งหมด / "โปร S07" เฉพาะรุ่น / "โปรใกล้หมด" / "โปร ดอกเบี้ย"
  const pr = t.match(/^(?:โปรโมชั่น|โปรโมชัน|โปร|แคมเปญ|promo)(?:\s+(.+)|(ใกล้หมด|เดือนนี้|ดอกเบี้ย.*))?$/i)
  { const nx = t.match(/^(?:มี)?\s*(?:([A-Za-z]{0,6}\s?[A-Za-z]?\d{1,3})\s*)?(?:มี)?(?:โปรโมชั่น|โปรโมชัน|โปร|แคมเปญ)\s*(?:ของ)?\s*([A-Za-z]{0,6}\s?[A-Za-z]?\d{1,3})?\s*(?:เดือนหน้า|เดือนถัดไป|ปีหน้า|หลังปีใหม่)\s*(?:จะ)?(?:มี|ออก|ได้|เป็น)?\s*(?:อะไร|ไหม|มั้ย|ยัง|หรือยัง|บ้าง|ไง|\s)*$/); if (nx) return { type: 'promo', q: `${nx[1] || nx[2] || ''} เดือนหน้า`.trim() } } // (v1.0.2969)
  if (/^(?:โปรโมชั่น|โปรโมชัน|โปร|แคมเปญ)\s*(?:ไหน|อะไร|ตัวไหน|อันไหน)?\s*(?:ที่)?\s*(?:ใกล้|จะ)?\s*(?:หมด|หมดเขต|หมดอายุ|สิ้นสุด)\s*(?:เขต)?\s*(?:เร็วๆ\s*นี้|เร็ว\s*ๆ\s*นี้|เร็วๆนี้|สัปดาห์นี้|อาทิตย์นี้|เดือนนี้)?\s*(?:บ้าง|มีอะไร(?:บ้าง)?)?(?:ครับ|คะ|ค่ะ)?[?？]*$/.test(t)) return { type: 'promo', q: 'ใกล้หมด' } // (v1.0.3147)
  if (/^(?:โปรโมชั่น|โปรโมชัน|โปร|แคมเปญ)\s*(?:ที่)?\s*(?:ใช้|มี|เปิด|จัด|ใช้ได้|ยังใช้ได้|วิ่ง)?\s*(?:อยู่)?\s*(?:ตอนนี้|วันนี้|ปัจจุบัน|เดือนนี้)\s*(?:มี)?\s*(?:อะไรบ้าง|อะไร|บ้าง)?$|^(?:โปรโมชั่น|โปรโมชัน|โปร|แคมเปญ)\s*ที่\s*(?:ใช้|เปิด|จัด|ใช้ได้)\s*อยู่$/.test(t.replace(/\s+/g, ''))) return { type: 'promo', q: '' } // (v1.0.3155) "แคมเปญที่ใช้อยู่ตอนนี้"
  if (pr) return { type: 'promo', q: (pr[1] || pr[2] || '').trim().slice(0, 40) }
  // (v1.0.2074) "ของแถม S07" / "S07 แถมอะไรบ้าง" / "S07 มีโปรไหม" / "ประกันชั้น 1 ฟรีไหม" → โปรที่ใช้ได้วันนี้ (รุ่นต้องมีตัวอักษรอังกฤษ/ตัวเลข)
  { const g = t.match(/^(?:ของแถม|แถมอะไร(?:บ้าง)?)\s*(.*?)\s*(?:มี(?:อะไร)?(?:บ้าง)?|อะไรบ้าง)?(?:ไหม|มั้ย)?(?:ครับ|ค่ะ|คะ)?$/)
    if (g && (!g[1] || /[A-Za-z0-9]/.test(g[1])) && !/ลูกค้า|ใคร/.test(t)) return { type: 'promo', q: g[1].slice(0, 30) }
    const g2 = t.match(/^((?=[^\n]*[A-Za-z0-9])[A-Za-z0-9ก-๙ .()-]{2,25}?)\s*(?:มี|ได้)?\s*(?:โปร(?:โมชั่น)?|ของแถม|แถม)\s*(?:อะไร)?\s*(?:บ้าง)?\s*(?:ไหม|มั้ย)?(?:ครับ|ค่ะ|คะ)?$/i)
    if (g2 && !/^(?:ลูกค้า|ใคร|ฉัน|ผม|เดือน|วันนี้|มี)/.test(g2[1]) && !/\d{6,}/.test(g2[1])) return { type: 'promo', q: g2[1].trim().slice(0, 30) }
    if (/^(?:ประกัน(?:ชั้น\s*1)?|ฟรีประกัน|ฟรีค่าจด|ค่าจด(?:ทะเบียน)?|ฟรีดาวน์|ดาวน์\s*0)\s*(?:ฟรี|แถม)?\s*(?:ได้)?\s*(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า)(?:ครับ|ค่ะ|คะ)?$/.test(t.replace(/\s+(?=ไหม|มั้ย)/g, ''))) return { type: 'promo', q: '' } }
  // (v1.0.1442) เจ้าของดูภาพรวมคาดการณ์เดือนนี้ทุกเรื่อง (ส่งมอบ/จอง/ลูกค้าใหม่/รายได้/เดือนหน้า/รถเข้าศูนย์) — "คาดการณ์" เฉยๆ ยังเป็นคาดการณ์สั่งรถเหมือนเดิม
  if (/^(?:คาดการณ์เดือนนี้|ภาพรวมคาดการณ์|คาดการณ์ทั้งหมด|คาดการณ์ภาพรวม|สิ้นเดือน|สิ้นเดือนจะได้เท่าไหร่)$/i.test(t.replace(/\s+/g, ''))) return { type: 'fcall' }
  // (v1.0.1256) เจ้าของดูคาดการณ์สั่งรถ 45 วัน (สูตรเดียวกับหน้าตารางสีรถ)
  if (/^(?:สั่งรถ|ควรสั่งรถ|คาดการณ์สั่งรถ|คาดการณ์|forecast)$/i.test(t.replace(/\s+/g, ''))) return { type: 'forecast' }
  // (v1.0.1655) "BK-1028 ถึงไหนแล้ว" / "ใบจอง BK-1028" → หาใบจองนั้น (เหมือนพิมพ์เลขเฉยๆ)
  { const m = t.match(/^(?:ใบจอง\s*)?([A-Za-z]{2,6}\s*-?\s*\d{3,})(?:\s*\S.{0,40})?$/)
    if (m && !/^(?:line|help|vin|hot|warm|cold)/i.test(m[1]) && !/ประกัน|รับแจ้ง|ป้าย|ตัวถัง|สาย\s*ชาร์จ|allocate|อัลโล|ทะเบียน|dms|ชุดขาย|เช็ค\s*รายการ/i.test(t)) return { type: 'find', q: m[1].replace(/\s+/g, '') } }
  // (v1.0.1650) "ยังไม่เซ็นสัญญา" → คิวไฟแนนซ์ · "<ชื่อ> เซ็นสัญญายัง" / "<ชื่อ> ไฟแนนซ์" → ค้นลูกค้าคนนั้น (มีบรรทัด 🏦 ไฟแนนซ์)
  if (/^(?:ใคร)?ยังไม่(?:ได้)?(?:เซ็น(?:ต์)?สัญญา|ยื่นไฟแนนซ์|ส่งเคส)(?:บ้าง)?$/.test(t.replace(/\s+/g, ''))) return { type: 'finwait' }
  // (v1.0.2082) "วิภาไฟแนนซ์อนุมัติแล้ว" = เล่าผล (จด + อัปเดตใบยื่นไฟแนนซ์) ไม่ใช่ค้นชื่อ "วิภาไฟแนนซ์"
  if (!finResultFromText(t) && !finStageFromText(t))
  { const m = t.match(/^(?:คุณ|ลูกค้า)?\s*(\S{2,30}?)\s*(?:เซ็น(?:ต์)?\s*สัญญา|อนุมัติ|ยื่น\s*(?:เคส|ไฟแนนซ์)|ไฟแนนซ์|ไฟแนนท์)\s*(?:แล้ว)?\s*(?:หรือ|รึ)?\s*(?:ยัง|ผ่าน\s*ยัง|ไปถึงไหน|ถึงไหน)?\s*(?:แล้ว)?\s*(?:ครับ|คะ|ค่ะ)?$/)
    if (m && !/^(?:ใคร|คันไหน|ใบไหน|ใบจอง|รอ|ยัง|ตาม|เรื่อง|ลูกค้า|กี่|เดือน|วันนี้|สัปดาห์|อาทิตย์|สถานะ|ผล|เคส|งาน|ธนาคาร|บริษัท|รถ|เซลส์|เซล|ทีม|ทั้งหมด|สรุป|ดู|เช็ค|ค่า|ยอด|ส่วนลด|มีส่วนลด|ใบลา|ใบเบิก|โอที|OT)/.test(m[1]) && !/(?:ผ่าน|ไม่|ยื่น|ได้|ส่ง|เอกสาร|ส่งเอกสาร|ยื่นเอกสาร|เตรียมเอกสาร|เข้า)$/.test(m[1])) return { type: 'find', q: m[1] } } // (v1.0.2073) "วิภาผ่านไฟแนนซ์แล้ว" = เล่าผล → จดโน้ต ไม่ใช่ค้นชื่อ "วิภาผ่าน"
  // (v1.0.1592) ถามเป็นประโยคแบบ LAMI ("ใครยังไม่ได้เลขรับแจ้ง", "คันไหนยังไม่ทำป้ายแดง", "คอขวดอยู่ตรงไหน") → ใช้ตัวแยกคำถามเดียวกับ LAMI
  // (v1.0.1658) ส่งมอบรายเซลส์ แยกปี/เดือน — เช็คจากข้อความดิบก่อน (ไม่ให้ "ส่งมอบรายเซลส์" กลายเป็นรายการเตรียมส่งมอบ)
  // + "ยอดส่งมอบสมชาย" / "สมชายส่งมอบกี่คัน" (ชื่อเซลส์ หาจากใบจองจริงตอนตอบ)
  if (t.length <= 80) {
    // (v1.0.1669) ระบุเดือน "ตุลาคมส่งมอบกี่คัน" / "วิภาส่งมอบเดือน 10" · "ยอดส่งมอบเดือนที่แล้ว" → รายการรถที่ส่งมอบเดือนนั้น
    const dm = dlvMonthSpec(t, todayBangkok())
    if (dm) return { type: 'dlvmonth', q: t, year: dm.year, month: dm.month }
    if (/ส่ง\s*มอบ/.test(t) && /เดือน\s*(?:ที่\s*แล้ว|ก่อน)/.test(t) && !/คาดการณ์|น่าจะ|นัด|เตรียม|ค้าง|ยัง\s*ไม่|ขาด|ถอน/.test(t)) {
      const [y, m] = todayBangkok().slice(0, 7).split('-').map(Number)
      return { type: 'dlvmonth', q: t, year: m === 1 ? y - 1 : y, month: m === 1 ? 11 : m - 2 }
    }
    const sd = sellerDlvSpec(t)
    if (sd && !periodSpec(t)) return { type: 'sellerdlv', q: t, year: sd.year }
    const nm = t.replace(/\s+/g, ' ').match(/^ยอด\s*ส่ง\s*มอบ\s*(?:ของ|เซลส์|เซลล์)?\s*(?:คุณ)?\s*([^\s\d]{2,20})\s*(?:ทั้งหมด)?$|^(?:เซลส์|เซลล์|คุณ)?\s*([^\s\d]{2,20}?)\s*ส่ง\s*มอบ\s*(?:ไป|ได้)?\s*(?:แล้ว)?\s*(?:ทั้งหมด)?\s*กี่\s*คัน(?:แล้ว)?$/)
    const who = nm && (nm[1] || nm[2])
    if (who && !/^(?:เดือน|วันนี้|เมื่อวาน|พรุ่งนี้|สัปดาห์|อาทิตย์|ปี|ไตรมาส|ทั้ง|รวม|ทีม|ร้าน|ใคร|เรา|ของ|รถ|รุ่น|คัน|ยัง|จะ|น่าจะ|คาด|นัด|ตัด)/.test(who) && !/เดือน|วันนี้|ปีนี้|สัปดาห์|อาทิตย์|ไตรมาส/.test(who)) return { type: 'sellerdlv', q: t, year: null }
  }
  // (v1.0.2975) ค่าคอมทีมเดือนนี้ → รายได้รายเซลส์ทั้งโชว์รูม (เจ้าของ) · เซลส์เห็นของตัวเอง
  if (/^(?:ค่า)?คอม(?:มิชชั่น|มิชชัน)?\s*(?:ของ)?\s*(?:ทั้ง)?\s*(?:ทีม|ร้าน|ทุกคน|แต่ละคน|รายคน|เซลส์ทุกคน)\s*(?:เดือนนี้)?\s*(?:เท่าไหร่|เท่าไร)?$/.test(t)) return { type: 'incomemonth', ym: todayBangkok().slice(0, 7), q: t }
  // (v1.0.3222) "ใครได้ค่าคอมเยอะสุด" / "ค่าคอมรวมทั้งทีม" / "ค่าคอมวิภาเดือนนี้" / "ค่าคอมเดือนนี้ของวิภา" → รายได้เดือนนี้ (เจ้าของเลือกเซลส์จากชื่อในคำถาม)
  if (/^ใคร\s*(?:ได้)?\s*(?:ค่า)?คอม(?:มิชชั่น|มิชชัน)?\s*(?:เยอะ|มาก|สูง)\s*(?:ที่)?สุด\s*(?:เดือนนี้)?$|^(?:ค่า)?คอม(?:มิชชั่น|มิชชัน)?\s*(?:รวม)\s*(?:ทั้ง)?\s*(?:ทีม|ร้าน)?\s*(?:เดือนนี้)?\s*(?:เท่าไหร่|เท่าไร)?$/.test(t)) return { type: 'incomemonth', ym: todayBangkok().slice(0, 7), q: t }
  { const m = t.match(/^(?:ค่า)?คอม(?:มิชชั่น|มิชชัน)?\s*(?:เดือนนี้)?\s*(?:ของ)?\s*(?:คุณ|เซลส์|น้อง|พี่)?\s*([ก-๙]{2,20}?)\s*(?:เดือนนี้)?\s*(?:ได้)?\s*(?:เท่าไหร่|เท่าไร)?$/)
    if (m && /เดือนนี้/.test(t) && !/^(?:ฉัน|ผม|หนู|เรา|ทีม|ร้าน|ทั้ง|รวม|เดือน|ปี|ใคร|ทุก|แต่ละ|ราย|เซลส์|ของ|ได้|ค้าง|ยัง|จะ|ที่|ทำ|คิด|ต่อ|เท่า)/.test(m[1]) && !/เดือน|ปี|สัปดาห์/.test(m[1])) return { type: 'incomemonth', ym: todayBangkok().slice(0, 7), q: t } }
  // (v1.0.1673) "ค่าคอมเดือนตุลาคม" / "รายได้เดือน ก.ย. 2568" → รายได้ของเดือนนั้น
  if (t.length <= 60 && !/เดือน\s*(?:ก่อน|ที่แล้ว|นี้)/.test(t)) {
    const mm = monthMention(t, todayBangkok())
    const ym = mm && isIncomeQuestion(mm.rest) ? `${mm.year}-${String(mm.month + 1).padStart(2, '0')}` : ''
    if (ym && ym <= todayBangkok().slice(0, 7)) return { type: 'incomemonth', ym, q: t }
  }
  // (v1.0.1670) "ยอดจองตุลาคม" / "ตุลาคมขายได้กี่คัน" / "ยอด ก.ย. 2568" → สรุปทั้งเดือนนั้น
  if (t.length <= 60 && isYoyMonthQuestion(t)) return { type: 'yoy', q: t } // (v1.0.1675) เดือนนี้เทียบปีที่แล้ว
  // (v1.0.1686) เดือนก่อน: "ยอดเดือนที่แล้ว" / "สรุปเดือนก่อน" → สรุปทั้งเดือนก่อน · "ค่าคอมเดือนก่อน" → รายได้เดือนก่อน (เดิมเงียบ)
  if (nextIncomeAsk(t)) return { type: 'incomemonth', next: true, ym: '', q: t } // (v1.0.3272)
  { const yr = yearIncomeAsk(t); if (yr) return { type: 'incomemonth', year: true, prev: yr.prev, ym: '', q: t } } // (v1.0.3149) รายได้ทั้งปี
  if (t.length <= 60 && isIncomeQuestion(t) && wantsPrevMonth(t)) return { type: 'incomemonth', ym: prevMonthEnd(todayBangkok()).slice(0, 7), q: t }
  if (t.length <= 60 && isPrevMonthQuestion(t) && !/ส่ง\s*มอบ.*(?:คันไหน|ใคร|บ้าง)|(?:คันไหน|ใคร).*ส่ง\s*มอบ|ถอน/.test(t)) return { type: 'monthpast', end: prevMonthEnd(todayBangkok()), q: t, prev: true }
  if (t.length <= 60) { const end = namedMonthEnd(t, todayBangkok()); if (end) return { type: 'monthpast', end, q: t } }
  // (v1.0.1874) "สรุปเบิกเดือนนี้" เคยตกเป็นยอดขายของฉัน → ค่าใช้จ่าย/เบิก (เจ้าของ)
  if (t.length <= 60 && /เบิก/.test(t) && !/ขอ/.test(t)) { let o = null; try { o = parseOpsSpec(normalizeQuery(t)) } catch { o = null } if (o?.kind === 'expense') { const { kind, ...spec } = o; return { type: 'ops', kind, spec, q: t } } }
  // (v1.0.1940) "รุ่นไหนขายดี / ยอดขายรายรุ่น" ก่อนตีความเป็นยอดของฉัน
  if (isTopColorQuestion(t)) return { type: 'ops', kind: 'topcolor', spec: { period: /ปีนี้/.test(t) ? 'year' : /เดือนนี้/.test(t) ? 'month' : '90d' }, q: t } // (v1.0.2893)
  if (t.length <= 60 && isTopModelQuestion(t)) { const o = parseOpsSpec(normalizeQuery(t)); if (o?.kind === 'topmodel') { const { kind, ...spec } = o; return { type: 'ops', kind, spec, q: t } } }
  // (v1.0.3159) "สมชายเดือนนี้ขายได้กี่คัน" · "ยอดสมชายเดือนนี้" → ยอดของเซลส์คนนั้น (เดิมตอบยอดของคนถาม/ทั้งร้าน)
  { const m = t.match(/^(?:ยอด\s*)?(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*(?:เดือนนี้)?\s*(?:ขาย|ส่งมอบ|ปิด)\s*(?:ได้)?\s*(?:กี่\s*คัน|เท่าไหร่)\s*(?:แล้ว)?\s*(?:เดือนนี้)?$/) || t.match(/^ยอด\s*(?:ของ)?\s*(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*เดือนนี้$/) || t.match(/^(?:ยอด)?\s*(?:ขาย|ส่งมอบ|จอง)\s*เดือนนี้\s*ของ\s*(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20})$/) // (v1.0.3166) "ส่งมอบเดือนนี้ของสมชาย"
    if (m && t.length <= 40 && !/^(?:เทียบ|เป้า|ทีม|ร้าน|โชว์รูม|เดือน|วันนี้|พรุ่งนี้|เมื่อวาน|ปี|ยอด|งาน|ลูกค้า|รถ|ทั้ง|รวม|เรา|ฉัน|ผม|หนู|ใคร|มัน|ระบบ|แอป|ไลน์|line|ขาย|จอง|ส่งมอบ|ใบ|ทดลองขับ|ลีด|นัด|ส่วนลด|คอม|สัปดาห์|อาทิตย์|ไตรมาส|รุ่น|สี|คัน|เซลส์|แต่ละ|ทุก|คน|อยาก|ประกัน|ภาษี|เงิน|โบนัส|ค่า|กำไร|ต้นทุน|สต็อก|ot|โอที|เบิก|มัดจำ|โอน|รายได้|รายจ่าย|การตลาด|โฆษณา|ไฟแนนซ์|แบงก์|ซ่อม|บริการ|อะไหล่|vat)/i.test(m[1])) return { type: 'sellerbrief', what: 'stats', who: m[1], q: t } }
  if (t.length <= 60 && currentMonthAsk(t, todayBangkok()) && !/ส่ง\s*มอบ.*(?:คันไหน|ใคร|บ้าง)|(?:คันไหน|ใคร).*ส่ง\s*มอบ/.test(t)) return { type: 'mystats' } // (v1.0.1674) "ยอดพฤศจิกายน"
  // (v1.0.1659) ยอดทั้งช่วง: "ปีนี้ส่งมอบไปแล้วกี่คัน" / "ยอดไตรมาสนี้" → period · "เดือนนี้ส่งมอบกี่คัน" / "ส่งมอบไปกี่คันแล้ว" → ยอดเดือนนี้
  if (t.length <= 60) {
    const ps = periodSpec(t)
    if (ps) return { type: 'period', ...ps, q: t }
    if (isMonthQuestion(t)) return { type: 'mystats' }
  }
  if (t.length <= 60) {
    let o = null
    try { o = parseOpsSpec(normalizeQuery(t)) } catch { o = null }
    // (v1.0.1656) ภาษาอังกฤษ "finance rejected" → ไฟแนนซ์ไม่ผ่าน
    if (/^ไฟแนนซ์ไม่ผ่าน$/.test(normalizeQuery(t).replace(/\s+/g, ''))) return { type: 'finfail' }
    if (o?.kind === 'prep') return { type: 'prep', ...(o.focus ? { focus: o.focus } : {}), ...(o.bySeller ? { bySeller: true } : {}), ...(o.after ? { after: true } : {}), ...(o.done ? { done: true } : {}), ...(o.day ? { day: o.day } : {}), ...(!o.bySeller && !o.done && (!o.after || o.focus) ? { q: t } : {}) }
    if (o?.kind === 'sellerdlv') return { type: 'sellerdlv', q: t, year: o.year }
    // (v1.0.1660) คำถามแบบ LAMI ที่ LINE มีคำสั่งตอบอยู่แล้ว → ส่งไปคำสั่งนั้น (เดิมเงียบ)
    { const DAYS = ['today', 'tomorrow', 'week', 'nextweek', 'month', 'yesterday']
      if (o?.kind === 'testdrive' && !o.asOf && DAYS.includes(o.day || 'today')) return { type: 'testdrive', day: o.day || 'today' }
      if (o?.kind === 'leave' && /ใคร|กี่|บ้าง/.test(t) && ['today', 'tomorrow', 'week', 'month'].includes(o.day || 'today')) return { type: 'leave', day: o.day || 'today' }
      if (o?.kind === 'service' && ['today', 'tomorrow', 'week', 'month'].includes(o.day || 'today') && !o.slow && !o.top) return { type: 'service', day: o.day || 'today' }
      if (o?.kind === 'daysum') return o.day === 'yesterday' && LINE_OPS.yesterday ? { type: 'ops', kind: 'yesterday', spec: {}, q: t } : { type: 'report' } // (v1.0.3160) "ยอดวันนี้เป็นไง" → สรุปวันนี้
      if (o?.kind === 'approvals' && o.only !== 'discount') return { type: 'discpending', all: true } // (v1.0.3157) "ใครเบิกเงินยังไม่เคลียร์" · "ใบเบิกที่ยังไม่จ่าย"
      if (o?.kind === 'late') return { type: 'late', ...(o.out ? { out: true } : {}) }
      if (o?.kind === 'refund') return { type: 'refund' }
      if (o?.kind === 'waiteta') return { type: 'waitcar' }
      if (o?.kind === 'forecast') return { type: 'forecast' }
      if (o?.kind === 'nobookseller') return { type: 'nobook', ...(o.dlv ? { dlv: true } : {}) }
      if (o?.kind === 'dlvfc') return { type: 'dlvfc', ...(o.next ? { next: true } : {}) }
      if (o?.kind === 'fcall') return { type: 'fcall' }
      if (o?.kind === 'sboard') return { type: 'sboard' }
      if (o?.kind === 'boothshift') return { type: 'booth', day: o.next ? 'next' : o.day === 'today' ? 'today' : o.day === 'tomorrow' ? 'tomorrow' : 'week' }
      if (o?.kind === 'newcust' && ['today', 'yesterday'].includes(o.period) && !o.source) return { type: 'leads' }
      if (o?.kind === 'overdue') return { type: 'tasks' }
      // (v1.0.1661) ที่เหลือที่ LINE คำนวณเองได้ (ฟังก์ชันคำตอบเดียวกับ LAMI)
      if (o?.kind && LINE_OPS[o.kind] && !(o.kind === 'leave' && !/ใคร|กี่|บ้าง|คนไหน|เยอะ|มาก/.test(t)) && !(o.kind === 'delivery' && !/เดือน|สัปดาห์|อาทิตย์|วัน|พรุ่งนี้|หน้า|ปี|\d{1,2}\/\d{1,2}/.test(t)) && !(o.kind === 'delivery' && ['today', 'tomorrow', 'week'].includes(o.day) && /วันนี้|พรุ่งนี้|สัปดาห์|อาทิตย์/.test(t) && !/หน้า/.test(t))) { const { kind, ...spec } = o; return { type: 'ops', kind, spec, q: t } } }
    if (o?.kind === 'allocage') return { type: 'prep', alloc: true }
    if (o?.kind === 'plate') return { type: 'plate', ...(o.notify ? { notify: true } : {}), ...(o.no ? { no: o.no } : {}), ...(o.vin ? { vin: o.vin } : {}) }
    if (o?.kind === 'acc') return { type: 'acc', all: !!o.all, words: o.words || [] } // (v1.0.2722) ราคาของแต่ง
    if (o?.kind === 'journeyslow' || /^คอขวด$/.test(t.replace(/\s+/g, ''))) return { type: 'journeyslow' }
    // (v1.0.1732) ศูนย์บัญชาการแบบถามธรรมดา: "งานค้างฝ่ายการเงินมีอะไร" · "ฝ่ายไหนรับเรื่องช้า" · "จองถึงส่งมอบกี่วัน"
    if (o?.kind === 'ccdept') return o.mine ? { type: 'tasks' } : { type: 'command', dept: o.dept || '' }
    if (o?.kind === 'ccspeed' || o?.kind === 'ccdur' || o?.kind === 'ccday' || o?.kind === 'ccurgent' || o?.kind === 'ccmine') return { type: 'ccstat', what: o.kind }
    if (o?.kind === 'ccrisk') return { type: 'command', dept: '', risk: true }
    if (o?.kind === 'cchuddle') return { type: 'huddle' }
    if (o?.kind === 'delivery' && ['today', 'tomorrow', 'week'].includes(o.day) && /วันนี้|พรุ่งนี้|สัปดาห์|อาทิตย์/.test(t)) return { type: 'deliveries', ...(o.day === 'week' ? {} : { day: o.day }) }
    // (v1.0.1669) "ใครยังไม่ได้ส่งมอบ" → นัดส่งมอบ 7 วัน + ที่เลยวันนัด (เดิมเงียบ)
    if (o?.kind === 'delivery' && /ยัง\s*ไม่\s*(?:ได้)?\s*ส่งมอบ/.test(t)) return { type: 'deliveries' }
    // (v1.0.1644) "ลูกค้าใหม่วันนี้" → ลีดใหม่ · "ยังไม่ได้ allocate" → คันที่เตรียมส่งมอบแต่ยังไม่ Allocate
    if (o?.kind === 'newcust' && ['today', 'yesterday'].includes(o.period) && !o.source) return { type: 'leads' }
    if (/ยัง\s*ไม่\s*(?:ได้)?\s*(?:allocate|อัลโลเคท|แอลโลเคท)/i.test(t)) return { type: 'prep', focus: 'Allocate', q: t }
  }
  // (v1.0.1681) ถามถึงเซลส์รายคน: "สรุปวิภา" / "วิภาเป็นไงบ้าง" → ยอดเดือนนี้ของคนนั้น · "วิภามีงานค้างอะไรบ้าง" → งานค้างของคนนั้น
  // "ลูกค้าของวิภา" / "วิภามีลูกค้ากี่คน" → ลูกค้าของคนนั้น · ชื่อตรวจกับข้อมูลจริงตอนตอบ (ไม่พบ = ตอบแบบคำถามที่ไม่เข้าใจ)
  if (t.length <= 40) {
    const NOTNAME = /^(?:ไลค์|เพจ|ผู้ติดตาม|คนติดตาม|ยอดวิว|วิว|เทียบ|เป้า|ทีม|ร้าน|โชว์รูม|เดือน|วันนี้|พรุ่งนี้|เมื่อวาน|ปี|ยอด|งาน|ลูกค้า|รถ|ทั้ง|รวม|เรา|ฉัน|ผม|หนู|ใคร|มัน|อากาศ|ระบบ|แอป|ไลน์|line|ขาย|จอง|ส่งมอบ|ใบเสนอ|ใบจอง|ทดลองขับ|ลีด|นัด|ส่วนลด|คอม|สัปดาห์|อาทิตย์|ไตรมาส|ของแต่ง|อุปกรณ์|มัดจำ|ประกัน|เงิน|อัตรา)/i
    let m = t.match(/^(?:สรุป|ยอด)\s*(?:ของ)?\s*(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20})$/) || t.match(/^(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*(?:ยอด\s*)?(?:เป็น\s*ไง|ทำ\s*ได้\s*กี่\s*คัน)\s*(?:บ้าง)?\s*(?:แล้ว)?$/)
    if (m && !NOTNAME.test(m[1])) return { type: 'sellerbrief', what: 'stats', who: m[1], q: t }
    // (v1.0.2058) เจ้าของถามว่าเซลส์คนนั้นทำอะไรไปบ้างวันนี้/สัปดาห์นี้: "บีวันนี้ทำอะไรไปบ้าง" / "สรุปวันนี้ของบี" / "ผลงานสัปดาห์นี้ของบี"
    m = t.match(/^(?:สรุป(?:งาน|ผลงาน)?|ผลงาน)\s*(วันนี้|สัปดาห์นี้|อาทิตย์นี้)\s*(?:ของ)?\s*(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20})$/)
    if (m && !NOTNAME.test(m[2])) return { type: 'sellerbrief', what: 'done', week: m[1] !== 'วันนี้', who: m[2], q: t }
    m = t.match(/^(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*(วันนี้|สัปดาห์นี้|อาทิตย์นี้)\s*(?:โทร|ทำ)\s*(?:อะไร)?\s*ไป\s*(?:แล้ว)?\s*(?:บ้าง|เท่าไหร่|เท่าไร|กี่อย่าง)$/)
    if (m && !NOTNAME.test(m[1])) return { type: 'sellerbrief', what: 'done', week: m[2] !== 'วันนี้', who: m[1], q: t }
    m = t.match(/^(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*มี\s*งาน\s*ค้าง\s*(?:กี่\s*(?:อัน|อย่าง|งาน|รายการ))?\s*(?:อะไร)?\s*(?:บ้าง)?\s*(?:ไหม|มั้ย)?$/)
    if (m && !NOTNAME.test(m[1])) return { type: 'sellerbrief', what: 'tasks', who: m[1], q: t }
    // (v1.0.2038) "งานของบี" / "บีเดือนนี้ได้กี่คัน" / "เทียบเซลส์"
    m = t.match(/^งาน\s*(?:ค้าง)?\s*ของ\s*(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20})$/)
    if (m && !NOTNAME.test(m[1])) return { type: 'sellerbrief', what: 'tasks', who: m[1], q: t }
    m = t.match(/^(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*(?:เดือนนี้)?\s*(?:ได้|ปิดได้|ขายได้|จองได้|ส่งมอบได้)\s*กี่\s*คัน(?:แล้ว)?$/)
    if (m && !NOTNAME.test(m[1]) && !/^(?:ใคร|ทีม|เรา)/.test(m[1])) return { type: 'sellerbrief', what: 'stats', who: m[1], q: t }
    if (/^(?:เปรียบ)?เทียบ\s*(?:ยอด)?\s*(?:เซลส์|เซลล์|พนักงานขาย)(?:ทุกคน)?$/.test(t)) return { type: 'board' }
    { const w = t.match(/^(ฉัน|ผม|หนู|ทีม|เรา|ร้าน|ใคร)\s*(?:เดือนนี้)?\s*(?:ได้|ปิดได้|ขายได้|จองได้)\s*กี่\s*คัน(?:แล้ว)?$/)
      if (w) return /^(?:ฉัน|ผม|หนู)$/.test(w[1]) ? { type: 'mystats' } : /^ใคร$/.test(w[1]) ? { type: 'board' } : { type: 'ops', kind: 'bookday', spec: { day: 'month' }, q: t } }
    m = t.match(/^ลูกค้า\s*ของ\s*(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*(?:มี)?\s*(?:กี่\s*คน|ใคร\s*บ้าง)?$/) || t.match(/^(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*มี\s*ลูกค้า\s*(?:hot|ร้อน)?\s*(?:กี่\s*คน|ใคร\s*บ้าง|เท่าไหร่|เท่าไร)?$/i)
    if (m && !NOTNAME.test(m[1])) return { type: 'ops', kind: 'mycust', spec: { who: m[1] }, q: t }
  }
  // (v1.0.1690) สำนวนถามที่เดิมเงียบ → คำสั่งที่มีอยู่แล้ว
  if (t.length <= 60) {
    const z = t.replace(/\s+/g, '')
    if (/^(?:รถ)?(?:ใน)?(?:สต็อก|สต๊อก|สต็อค)(?:รถ)?(?:เหลือ|มี|ตอนนี้)*(?:อยู่)?(?:กี่คัน|เท่าไหร่|เท่าไร|อะไรบ้าง|บ้าง|รุ่นอะไรบ้าง)(?:ครับ|คะ|ค่ะ)?$/.test(z)) return { type: 'stock', q: '' }
    if (/^(?:ใคร|ลูกค้า(?:คนไหน|ใคร)?)(?:ยัง)?รอรถ(?:อยู่)?(?:นาน(?:ที่)?สุด|บ้าง|กี่คน)?(?:ครับ|คะ|ค่ะ)?$/.test(z)) return { type: 'waitcar' }
    // (v1.0.1780) "ลูกค้าคนไหนรอนานสุด" · "รถคันไหนจอดนานสุด" / "รถค้างสต็อก" · "ลีดที่ยังไม่โทร"
    if (/^(?:ใคร|ลูกค้า(?:คนไหน|ใคร)?)(?:ยัง)?รอ(?:รถ)?นาน(?:ที่)?สุด/.test(z)) return { type: 'waitcar' }
    if (isOldYearStockQuestion(t)) return { type: 'stockaged', oldYear: true }
    if (isAgedStockQuestion(t)) { const d = t.match(/(\d{1,3})\s*วัน/); return { type: 'stockaged', ...(d ? { days: +d[1] } : {}) } }
    if (/^(?:รวม)?\s*มูลค่า\s*(?:รถ)?\s*(?:ใน|ที่อยู่ใน)?\s*(?:สต็อก|สต๊อก|สต็อค)\s*(?:รถ)?\s*(?:ทั้งหมด|ตอนนี้|รวม)?\s*(?:เท่าไหร่|เท่าไร|กี่บาท)?$/.test(t.trim()) || /^(?:รถ)?\s*(?:ใน)?\s*(?:สต็อก|สต๊อก|สต็อค)\s*(?:ทั้งหมด)?\s*(?:มูลค่า|รวม|เป็นเงิน|\s)+(?:เท่าไหร่|เท่าไร|กี่บาท)$/.test(t.trim())) return { type: 'stockaged', value: true } // (v1.0.3154) มูลค่าสต็อก (ราคาขาย)
    if (/^(?:ลีด|ลูกค้าใหม่|lead)(?:ที่)?(?:ยัง)?ไม่(?:ได้)?(?:โทร|ติดต่อ|ตาม|ทัก)/i.test(z)) return { type: 'leads' }
    if (/(?:ไฟแนนซ์|ไฟแนนท์|ไฟแนน)(?:ไม่ผ่าน|ไม่อนุมัติ|ตก)/.test(z) && /ใคร|บ้าง|กี่|คันไหน|ใบไหน/.test(z)) return { type: 'finfail' }
    // (v1.0.1699) ถามถึงลูกค้ารายคน "สมชายถึงไหนแล้ว" / "รถของสมชายมาหรือยัง" / "0812345678 จองหรือยัง" → ค้นหาลูกค้า (บอกขั้นใบจองให้)
    { const cm = t.match(/^(?:ลูกค้า\s*(?:คนนี้)?\s*)?(?:คุณ|คุณ\s*)?([^\s]{2,20}?)\s*(?:ถึง\s*(?:ขั้น)?\s*ไหน\s*แล้ว|จอง\s*รถ\s*(?:อะไร|รุ่นไหน)|จอง\s*(?:หรือ|รึ)\s*ยัง|ได้\s*รถ\s*(?:เมื่อไหร่|วันไหน|หรือยัง)|รถ\s*มา\s*(?:หรือ|รึ)\s*ยัง|ส่งมอบ\s*(?:หรือ|รึ)\s*ยัง|ไฟแนนซ์\s*ผ่าน\s*(?:หรือ|รึ)\s*ยัง)(?:ครับ|คะ|ค่ะ)?$/)
        || t.match(/^รถ\s*(?:ของ)\s*(?:คุณ|ลูกค้า)?\s*([^\s]{2,20}?)\s*(?:มา|ถึง|ได้)\s*(?:หรือ|รึ)?\s*(?:ยัง|เมื่อไหร่|ไหนแล้ว)(?:ครับ|คะ|ค่ะ)?$/)
      if (cm && !/^(?:ฉัน|ผม|หนู|เรา|ของฉัน|ของผม|ใคร|คนไหน|ลูกค้า|เดือน|วันนี้|รถ|ทุกคน|ยัง|ใบ|งาน|ไฟแนนซ์|เอกสาร|ป้าย|ทะเบียน|เคส|ทีม|ร้าน|นัด)/.test(cm[1])) return { type: 'find', q: (/^[\d+][\d\s-]+$/.test(cm[1]) ? cm[1].replace(/[\s-]/g, '') : cm[1]).slice(0, 40) } }
    // (v1.0.1697) "ลีดจากเฟซ" (ไม่บอกช่วง) = เดือนนี้ · "ใครไม่ได้มาทำงาน" = มาสาย/ขาด · "ลูกค้าเก่ากลับมา" = ลูกค้าที่กลับมา
    if (/^(?:ลีด|ลูกค้า(?:ใหม่)?)(?:ที่)?(?:มา)?จาก/.test(z) && !/วัน|สัปดาห์|อาทิตย์|เดือน|ปี/.test(z)) {
      let o2 = null; try { o2 = parseOpsSpec(normalizeQuery(t + ' เดือนนี้')) } catch { o2 = null }
      if (o2?.kind === 'newcust' && o2.source) { const { kind, ...spec } = o2; return { type: 'ops', kind, spec, q: t } }
    }
    if (/^ใคร(?:ไม่ได้|ไม่)มา(?:ทำงาน|งาน)(?:วันนี้)?(?:บ้าง)?$/.test(z)) return { type: 'late' }
    if (/^(?:วันนี้)?(?:ใคร|มีใคร|กี่คน)(?:มา(?:ทำงาน|งาน)|เข้างาน)(?:แล้ว)?(?:วันนี้)?(?:บ้าง)?$/.test(z)) return { type: 'late' } // (v1.0.1891)
    if (/^ลูกค้าเก่า(?:ที่)?(?:กลับมา|ทักกลับ|กลับมาทัก)(?:กี่คน|บ้าง|ใครบ้าง)?$/.test(z)) return { type: 'ops', kind: 'back', spec: {}, q: t }
    // (v1.0.1696) "วันนี้มีอะไรบ้าง" → งานวันนี้ · "ทำอะไรได้บ้าง" → วิธีใช้ · "รถ S07 สีขาวมีไหม" → สต็อกรุ่นนั้น (แยกสีให้ในคำตอบ)
    // (v1.0.1809) สำนวนที่เดิมเงียบ: งานของฉันวันนี้ · ลูกค้าจองแล้วยังไม่ได้รถ · โปรเดือนนี้มีอะไร · ค่าคอมฉันเท่าไหร่ · รถสีขาวเหลือกี่คัน
    if (/^(?:สรุป)?(?:งาน|นัด)(?:ของ)?(?:ฉัน|ผม|หนู|เรา)?(?:วันนี้)(?:มี)?(?:อะไร)?(?:บ้าง)?(?:ครับ|คะ|ค่ะ)?$/.test(z) || /^สรุปงาน(?:วันนี้)?$/.test(z)) return { type: 'tasks' }
    if (/^(?:ลูกค้า|ใคร)(?:ที่|คนไหน)?(?:จอง(?:แล้ว)?)?(?:ยัง)?ไม่ได้รถ(?:บ้าง|กี่คน|อยู่)?(?:ครับ|คะ|ค่ะ)?$/.test(z)) return { type: 'waitcar' }
    { const pm = z.match(/^(?:มี)?(?:โปร|โปรโมชั่น|โปรโมชัน)(?:เดือนนี้|ตอนนี้|วันนี้)?(?:มี)?(?:อะไร(?:บ้าง)?|ไหม|มั้ย)?(?:ครับ|คะ|ค่ะ)?$/); if (pm && z.length > 3) return { type: 'promo', q: '' } }
    if (/^(?:ฉัน|ผม|หนู|เรา)?(?:ได้)?(?:ค่าคอม|คอม|คอมมิชชั่น|คอมมิชชัน)(?:ของ)?(?:ฉัน|ผม|หนู|เรา)?(?:เดือนนี้)?(?:ได้)?(?:เท่าไหร่|เท่าไร|กี่บาท|เท่าไห่)?(?:แล้ว)?(?:ครับ|คะ|ค่ะ)?$/.test(z) && /คอม/.test(z) && z.length > 4) return { type: 'mystats' }
    { const sc = z.match(/^(?:รถ)?สี(ขาว|ดำ|เทา|เงิน|แดง|น้ำเงิน|ฟ้า|เขียว|ทอง|ส้ม|เหลือง|ม่วง|ชมพู|บรอนซ์|ครีม)(?:เหลือ|มี|ว่าง)(?:อยู่)?(?:กี่คัน|ไหม|มั้ย|บ้าง)?$/) || z.match(/^(?:รถ)?(?:ใน)?(?:สต็อก|สต๊อก|สต็อค)(?:รถ)?สี(ขาว|ดำ|เทา|เงิน|แดง|น้ำเงิน|ฟ้า|เขียว|ทอง|ส้ม|เหลือง|ม่วง|ชมพู|บรอนซ์|ครีม)(?:เหลือ|มี|ว่าง)?(?:อยู่)?(?:กี่คัน|ไหม|มั้ย|บ้าง)?$/); if (sc) return { type: 'stock', q: 'สี' + sc[1] } } // (v1.0.3149) + "สต็อกสีขาวเหลือกี่คัน"
    if (/^(?:วันนี้|งานวันนี้)(?:มี)?(?:อะไร|งานอะไร)(?:บ้าง)?(?:ครับ|คะ|ค่ะ)?$/.test(z)) return { type: 'tasks' }
    if (/^(?:(?:ช่วย|ทำ|ถาม)อะไรได้บ้าง|ใช้(?:ยังไง|อย่างไร)|วิธีใช้|คำสั่ง(?:มีอะไรบ้าง)?|มีคำสั่งอะไรบ้าง)(?:ครับ|คะ|ค่ะ)?$/.test(z)) return { type: 'help' }
    if (/^(?:มี)?รถ(?:รุ่นไหน|สี\S+?)?(?:เหลือ|ว่าง|พร้อมขาย)?(?:เยอะ(?:สุด)?|ไหม|มั้ย|บ้าง)$/.test(z) && /เหลือ|ว่าง|มี|พร้อม/.test(z)) return { type: 'stock', q: '' }
    { const sm2 = t.match(/^(?:รถ\s*)?([A-Za-z][A-Za-z0-9 .-]{0,18}?)\s*(?:สี\s*(\S+?))?\s*(?:มี|เหลือ|ว่าง|พร้อมขาย)\s*(?:ของ|รถ)?\s*(?:อยู่)?\s*(?:ไหม|มั้ย|กี่คัน|บ้าง|หรือเปล่า|ป่ะ)(?:ครับ|คะ|ค่ะ)?$/)
      if (sm2 && !/^(?:line|lami|hot|warm|cold|vip|qr|ok)$/i.test(sm2[1].trim())) return { type: 'stock', q: sm2[1].trim().slice(0, 30) + (sm2[2] && !/อะไร|ไหน|ใด/.test(sm2[2]) ? ` สี${sm2[2].slice(0, 12)}` : '') } } // (v1.0.2910) เก็บสีที่ถามไว้
    if (/^ใคร(?:ทำ)?(?:ยอด|ขาย|ปิด|จอง|ส่งมอบ)(?:ได้)?(?:ดี|เยอะ|มาก)(?:ที่)?สุด(?:เดือนนี้)?$/.test(z)) return { type: 'board' }
    if (/^(?:เป้าทีม|ยอดเทียบเป้า|เทียบเป้า|(?:เดือนนี้)?(?:ได้|ถึง)?กี่(?:เปอร์เซ็นต์|%)(?:ของเป้า|แล้ว)?)$/.test(z)) return { type: 'mystats' }
    if (/^ใครมีงานค้าง(?:เยอะ|มาก)(?:ที่)?สุด$/.test(z)) return { type: 'tasks' }
    // (v1.0.1694) "วันนี้ควรโทรหาใคร" / "ลูกค้าที่ต้องโทรวันนี้" / "นัดติดตามวันนี้" → รายชื่อที่ควรโทร (สูตรเดียวกับ LAMI utils/callList.js)
    if (/พรุ่งนี้/.test(t) && /(?:ต้อง|ควร)\s*(?:โทร|ตาม)|นัด\s*ติดตาม/.test(t)) return { type: 'tomorrow' }
    if (isCallListQuestion(t) || /^(?:นัด\s*)?(?:ติดตาม|follow\s*up)\s*(?:ลูกค้า)?\s*วันนี้(?:มี)?(?:ใคร)?(?:บ้าง)?$/i.test(t)) return { type: 'calllist' }
    if (/^ลูกค้า(?:hot|ร้อน)(?:มี)?(?:ใคร)?(?:บ้าง|กี่คน|คนไหน)?(?:ครับ|คะ|ค่ะ)?$/i.test(z)) return { type: 'ops', kind: 'hotlist', spec: {}, q: t }
    if (/^(?:รถ)?(?:ที่จองแล้ว|ที่ส่งมอบแล้ว)?(?:คันไหน|ใคร)?ยังไม่(?:ได้)?ป้าย(?:ขาว|ทะเบียน)?(?:บ้าง)?$/.test(z)) return { type: 'plate' }
    if (/^ลูกค้า(?:คนไหน|ใคร)?ยังไม่(?:ได้)?รับรถ(?:บ้าง)?$/.test(z)) return { type: 'deliveries' }
    if (/^ยอดขาย(วันนี้|เมื่อวาน)$/.test(z)) return { type: 'ops', kind: 'bookday', spec: { day: /เมื่อวาน/.test(z) ? 'yesterday' : 'today' }, q: t }
    // "ค่าคอมของวิภา" / "วิภาได้ค่าคอมเท่าไหร่" / "ยอดจองของวิภา" → ยอดเดือนนี้ของคนนั้น
    const sm = t.match(/^(?:ค่าคอม|คอมมิชชั่น|ยอดจอง|ยอดขาย|ยอดส่งมอบ)\s*ของ\s*(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20})$/) || t.match(/^(?:คุณ|เซลส์|เซลล์)?\s*([^\s\d]{2,20}?)\s*ได้\s*(?:ค่าคอม|คอม)\s*(?:เท่าไหร่|เท่าไร|กี่บาท)?$/)
    if (sm && !/^(?:ทีม|ร้าน|โชว์รูม|เดือน|วันนี้|ปี|ฉัน|ผม|หนู|เรา|ทุกคน)/.test(sm[1])) return { type: 'sellerbrief', what: 'stats', who: sm[1], q: t }
    if (/^ใบจอง(?:ใบ)?(?:ไหน|ที่)?ค้าง(?:อยู่)?(?:นาน(?:ที่)?สุด|นาน(?:ๆ)?(?:บ้าง)?|บ้าง)(?:ครับ|คะ|ค่ะ)?$/.test(z)) return { type: 'ops', kind: 'cancelrisk', spec: {}, q: t }
    if (/^(?:มี|ตอนนี้มี|เดือนนี้มี)?(?:โปร|โปรโมชั่น|โปรโมชัน|แคมเปญ)(?:อะไร|ไร)?(?:บ้าง|มั้ย|ไหม)(?:ครับ|คะ|ค่ะ)?$|^(?:โปร|โปรโมชั่น)มีอะไรบ้าง$/.test(z)) return { type: 'promo', q: '' }
    if (isRateQuestion(t) && !/^ลูกค้า\s*(?:บอก|บ่น|กลัว)/.test(t)) return { type: 'rates', q: t }
    // ใบเสนอราคา: ค้าง/ใกล้หมดอายุ/ยังไม่ส่ง (สูตรเดียวกับ LAMI · utils/quoteQuestions.js)
    const qs = /ใบ\s*เสนอ|quotation/i.test(t) && !/ยัง\s*ไม่\s*(?:มี|ได้)\s*(?:ทำ|ออก|ส่ง|รับ)?\s*ใบ\s*เสนอ|ต้อง\s*(?:ส่ง|ออก|ทำ)\s*ใบ\s*เสนอ/.test(t) ? parseQuoteSpec(t) : null
    // (v1.0.1952) "ใบเสนอ วิภา" (มีแค่ชื่อลูกค้า) → ใบของลูกค้าคนนั้น + สถานะ + ข้อความส่งลูกค้า (เดิมได้รายการใบเสนอทั้งหมด)
    if (qs && qs.focus === 'all') { const nm = parseQuoteNameOnly(t); if (nm) return { type: 'quoteresult', ...nm } }
    if (qs) return { type: 'quote', spec: qs, q: t }
  }
  // (v1.0.2862) "วิภาต้องจ่ายอีกเท่าไหร่" → หา วิภา (มีบรรทัดเงินที่รับแล้ว + ยอดเก็บวันรับรถ)
  { const who = /\n/.test(t) ? '' : payAskName(t); if (who) return { type: 'find', q: who, pay: true } }
  // (v1.0.2875) "ใบจองไหนยังไม่ได้มัดจำ" / "ใครยังไม่ได้ใส่สีรถ" → รายการใบจองสูตรเดียวกับ LAMI
  { const spec = /\n/.test(t) ? null : parseBookingListSpec(t); if (spec && !spec.seller) return { type: 'ops', kind: 'booklist', spec, q: t } }
  // (v1.0.2880) "ลูกค้าถามว่าชาร์จเต็มกี่บาท" ไม่มีข้อมูลในระบบ → AI ร่างคำตอบให้ส่งต่อ
  if (/^ลูกค้า\s*(?:ถาม|สงสัย|กังวล|กลัว)\s*(?:ว่า|เรื่อง|มา)*\s*\S.{3,150}$/.test(t) && !/ใคร|คนไหน|กี่คน|บ้าง$/.test(t)) return { type: 'draft', text: `ร่างคำตอบ: ${t}` }
  // (v1.0.2989) "ลูกค้าบอกดาวน์ไม่พอ" · "ลูกค้าอยากเปลี่ยนสี" ที่ไม่ตรงคำสั่งอื่น → ร่างคำตอบให้
  if (!/\n/.test(t) && /^ลูกค้า\s*(?:บอก|ไม่อยาก|ไม่กล้า|ไม่สะดวก|อยาก(?:ได้|เปลี่ยน|เลื่อน)|ขอ(?:เลื่อน|เปลี่ยน|แถม|ของแถม|ส่วนลด))\s*\S?.{0,150}$/.test(t) && !/ใคร|คนไหน|กี่คน|บ้าง$/.test(t)) return { type: 'draft', text: `ร่างคำตอบ: ${t}` }
  // (v1.0.3162) ไม่เข้าใจ → ลองคำที่ LAMI แปลงแล้ว ("ปฏิทินพรุ่งนี้มีอะไร" → "งานที่ต้องทำพรุ่งนี้") รับเฉพาะคำตอบแบบอ่านอย่างเดียว ไม่ทำคำสั่งบันทึก
  if (rewriteDepth < 4 && !/\n/.test(t) && t.length <= 60) {
    const nq = normalizeQuery(t)
    if (nq && nq !== t) { rewriteDepth++; let c; try { c = parseLineCommand(nq) } finally { rewriteDepth-- }
      if (c && ['ops', 'report', 'tomorrow', 'mystats', 'stock', 'leave', 'tasks', 'finwait', 'late', 'holiday', 'booth', 'testdrive', 'service', 'discpending', 'finpay', 'sellerbrief', 'leads', 'jobs'].includes(c.type)) return c }
  }
  return { type: 'none' }
}

async function verifyLineSignature(rawBody, signature, channelSecret) {
  if (!channelSecret || !signature) return false
  try {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(channelSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody))
    let binary = ''
    new Uint8Array(sigBuf).forEach(b => { binary += String.fromCharCode(b) })
    return btoa(binary) === signature
  } catch { return false }
}

// ── เนื้อหารายงาน — ดึงเลขเดียวกับที่ Dashboard.js ใช้จริง (bookingDate/actualDeliveryDate/status ฯลฯ) ──
// ไม่ใช้ where()+orderBy() คนละฟิลด์ (ต้องมี composite index — ปัญหาที่เจอซ้ำหลายรอบในโปรเจกต์นี้) ดึงมา
// เรียงตาม field เดียวแล้วกรองวันที่ฝั่งนี้แทน เหมือน listDocs()/pattern ฝั่ง client ทั้งหมด
async function buildReportText(env, accessToken) {
  // select เฉพาะ field ที่รายงานใช้ — ใบจองหลายพันใบทั้งเอกสารใหญ่เกินจน parse JSON เกินโควตา CPU ของ cron
  const fuFields = ['dueDate', 'status', 'customerId', 'updatedAt', 'deleted']
  const [bookings, customers, fuPending, fuDone, testDrives, teamTargets] = await Promise.all([
    runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingDate', 'customerId', 'rightsOnly', 'status', 'cutDate', 'actualDeliveryDate', 'cancelDate', 'salesName', 'totalIncome', 'com70', 'comFinance', 'deliveryDate', 'deliveryTime', 'custName', 'model', 'cancelReason', 'deleted', 'bookingNo', 'deliveryPlace', 'vin', 'allocateDate', 'finStatus', 'financeCo', 'submitDate', 'approveDate', 'signDate', 'stepDates', 'phone', 'price', 'brand', 'campaign', 'createdAt', 'dmsBooked', 'dealerPortalId', 'dealerPortalStatus', 'lastHandoff', 'handoffLog', ...PREP_FIELDS, 'rated']),
    runQuery(env, accessToken, 'customers', null, null, 5000, EVENING_CUSTOMER_FIELDS),
    // แยกดึงนัดค้าง/นัดที่ทำแล้ว — ถ้าดึงรวมแบบจำกัดจำนวน พอนัดอัตโนมัติสะสมเยอะจะตกหล่นนัดของวันนี้
    runQuery(env, accessToken, 'followups', null, null, 5000, fuFields, ['status', 'pending']),
    runQuery(env, accessToken, 'followups', null, null, 5000, fuFields, ['status', 'done']),
    runQuery(env, accessToken, 'test_drives', null, null, 3000, ['date', 'deleted', 'via', 'createdAt', 'status', 'result', 'resultVia', 'resultAt', 'startedVia', 'startedAt', 'customerName', 'customerId', 'phone', 'model', 'staff', 'time', 'shareToken', 'custConfirmedAt', 'moveWish', 'tdCallAt']),
    runQuery(env, accessToken, 'team_targets', null, null, 500, ['period', 'metric', 'target', 'deleted']),
  ])
  const [events, socialAccounts, appointments, referrers, jobCards, masterData] = await Promise.all([
    runQuery(env, accessToken, 'marketing_events', null, null, 300, ['title', 'venue', 'startDate', 'endDate', 'status', 'targetLeads', 'budget', 'spent', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'social_channels', null, null, 300, ['spend', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'appointments', 'date', 'DESCENDING', 500, ['date', 'status', 'deleted', 'via', 'createdAt', 'arrivedVia', 'arrivedAt', 'noshowVia', 'noshowAt', 'custName', 'phone', 'customerId', 'salesperson', 'time', 'shareToken', 'custConfirmedAt', 'moveWish', 'tdCallAt']).catch(() => []),
    runQuery(env, accessToken, 'referrers', null, null, 500, ['name', 'code', 'sales', 'commission', 'paid', 'deleted', 'kind', 'rate', 'status']).catch(() => []),
    runQuery(env, accessToken, 'job_cards', null, null, 3000, ['status', 'createdAt', 'updatedAt', 'doneAt', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'master_data', null, null, 1, ['salesStaffChannel']).catch(() => []),
  ])
  // (v1.0.3413) ทีมขายออนไลน์ = ชื่อที่ตั้งช่องทาง 'online'
  const onlineTeam = Object.entries(masterData?.[0]?.salesStaffChannel || {}).filter(([, v]) => v === 'online').map(([k]) => k)
  // (v1.0.1897) ใบเสนอราคาวันนี้ (ออกใหม่/ตกลง/ไม่เอา) — อ่านไม่ได้ = ไม่ใส่บรรทัด
  const quotes = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 800, ['status', 'createdDate', 'acceptedAt', 'rejectedAt', 'rejectReason', 'customerName', 'customerId', 'phone', 'deleted', 'shareLastViewAt', 'shareFirstViewAt', 'shareReply', 'bookingId']).catch(() => [])
  // (v1.0.2127) ไฟแนนซ์วันนี้ (ใบยื่นในแอป) — อ่านไม่ได้ = ไม่ใส่บรรทัด
  const finApps = await runQuery(env, accessToken, 'finance_applications', null, null, 1500, ['custName', 'status', 'submittedDate', 'approvedDate', 'rejectedDate', 'deleted']).catch(() => [])
  // (v1.0.2678) เอกสาร/เสียงคุยที่ทีมโยนให้ AI อ่านวันนี้ — อ่านไม่ได้ = ไม่ใส่บรรทัด
  const aiDocs = await runQuery(env, accessToken, 'ai_documents', 'createdAt', 'DESCENDING', 300, ['category', 'kind', 'status', 'createdAt', 'deleted']).catch(() => [])
  const holidays = await runQuery(env, accessToken, 'holidays', null, null, 500, ['date', 'name', 'type', 'showroomOpen', 'deleted']).catch(() => [])
  // (v1.0.2433) ธ.ค.: เป้าทั้งปีสำหรับบรรทัด "อีก N วันปิดปี"
  const budgets = todayBangkok().slice(5, 7) === '12' ? await runQuery(env, accessToken, 'sales_budgets', null, null, 50, ['year', 'units', 'deleted']).catch(() => []) : []
  // (v1.0.2442) 24–31 ธ.ค.: รอบตรวจนับสต็อก (null = อ่านไม่ได้ → ไม่เตือน)
  const stockAudits = todayBangkok().slice(5, 10) >= '12-24' ? await runQuery(env, accessToken, 'stock_audits', null, null, 50, ['date', 'deleted']).catch(() => null) : []
  // (v1.0.1406) วันที่ 1–2: สรุปเดือนที่แล้ว คาดไว้ vs ได้จริง (ต้องใช้ตัวเลขคาดการณ์ที่เก็บไว้)
  const forecastLogs = Number(todayBangkok().slice(8, 10)) <= 2 ? await runQuery(env, accessToken, 'delivery_forecast_log', 'date', 'DESCENDING', 40).catch(() => []) : []
  const followups = [...fuPending, ...fuDone]
  const [metaAdsData, lineQuota] = await Promise.all([
    fetchMetaAdsForReport(env),
    Promise.race([fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN), new Promise(r => setTimeout(() => r(null), 5000))]).catch(() => null),
  ])
  // (v1.0.1386) เก็บตัวเลขคาดการณ์ส่งมอบของวันนี้ไว้ เทียบกับยอดจริงตอนจบเดือน (หน้า คาดการณ์ส่งมอบ › ความแม่นยำ)
  try { await saveForecastSnapshot(env, accessToken, forecastSnapshot(bookings, todayBangkok(), teamTargets, parseInt(env.MONTHLY_DELIVERY_TARGET) || 0)) } catch { /* ไม่ให้รายงานล้ม */ }
  // (v1.0.1793) 📥 เรื่องที่ยังรออนุมัติ ณ 18:00 (นับอย่างเดียว) — เคลียร์ก่อนปิดวัน
  let approvals = [], lineUsage = null
  try {
    const got = await Promise.all(APPROVAL_SOURCES.map(src => runQuery(env, accessToken, src.col, null, null, 500, ['status', 'deleted', 'createdAt', 'date', 'submitDate', 'time', 'via']).catch(() => [])))
    approvals = approvalCounts(Object.fromEntries(APPROVAL_SOURCES.map((src, i) => [src.key, got[i]])))
    // (v1.0.1842) 📱 วันนี้ทีมทำงานผ่าน LINE (ลีด/นัด/คำขอ ที่บันทึกด้วยคำสั่ง LINE)
    lineUsage = lineUsageCounts({ leads: customers, testDrives, appointments, requests: got.flat() }, todayBangkok())
  } catch {}
  return buildReport({ holidays, budgets, stockAudits, bookings, customers, followups, testDrives, teamTargets, events, socialAccounts, appointments, referrers, jobCards, onlineTeam, metaAds: metaAdsData, lineQuota, forecastLogs, approvals, lineUsage, quotes, finApps, aiDocs }, {
    today: todayBangkok(),
    time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()),
    defaultTarget: parseInt(env.MONTHLY_DELIVERY_TARGET) || 0,
  })
}

// (v1.0.1842) นับรายการที่ทีมบันทึกผ่านคำสั่ง LINE วันนี้ (via === 'line', createdAt เป็นวันนี้ตามเวลาไทย)
export function lineUsageCounts({ leads = [], testDrives = [], appointments = [], requests = [] } = {}, today = '') {
  const n = rows => (rows || []).filter(x => x && !x.deleted && x.via === 'line' && toBangkokDate(x.createdAt) === today).length
  // (v1.0.1879) อัปเดตนัดทาง LINE: ผลทดลองขับ · เริ่มขับ · มาแล้ว/ไม่มา (นับครั้งที่ทำวันนี้)
  const u = (rows, pairs) => (rows || []).filter(x => x && !x.deleted).reduce((a, x) => a + pairs.filter(([v, at]) => x[v] === 'line' && toBangkokDate(x[at]) === today).length, 0)
  return { leads: n(leads), appts: n(testDrives) + n(appointments), requests: n(requests), updates: u(testDrives, [['resultVia', 'resultAt'], ['startedVia', 'startedAt']]) + u(appointments, [['arrivedVia', 'arrivedAt'], ['noshowVia', 'noshowAt']]) }
}
export function lineUsageText(u) {
  if (!u) return ''
  const parts = [u.leads && `ลีดใหม่ ${u.leads}`, u.appts && `ลงนัด ${u.appts}`, u.updates && `อัปเดตนัด/ผลลองขับ ${u.updates}`, u.requests && `ยื่นคำขอ ${u.requests}`].filter(Boolean)
  return parts.length ? `📱 วันนี้ทีมทำงานผ่าน LINE: ${parts.join(' · ')}` : ''
}

// ── สร้างข้อความรายงานจากข้อมูลล้วนๆ (ไม่แตะเครือข่าย) — export ไว้เทสตรงๆ ──────────────
// นิยามตัวเลขทุกตัวตาม Dashboard.js: "ส่งมอบ" = ส่งมอบแล้ว/ตัดตัวเลขรอส่งมอบ นับตามวันตัดตัวเลข (cutDate),
// รายได้ = totalIncome (มาร์จิ้นคงเหลือ + คอม) ของคันที่ส่งมอบ, Lead = ลูกค้า stage lead/pp, เซลส์ = salesName
// หัวข้อเหตุผลเสียดีล: คำหน้าเครื่องหมาย " - " (เช่น "ราคา - คู่แข่งลดให้ 20,000" → "ราคา") ใช้นับแยกตามเหตุผล
export function lostReasonHead(reason) {
  return String(reason || '').split(/\s+[-–—:]\s+/)[0].replace(/\s*[-–—:]$/, '').trim().slice(0, 30) || '(ไม่ระบุเหตุผล)'
}

// (v1.0.989) วันที่ 1..วันนี้ ของเดือนก่อน (เดือนก่อนสั้นกว่า → ถึงวันสุดท้ายของเดือนนั้น)
export function lastMonthSpan(today) {
  const [y, m, d] = today.split('-').map(Number)
  const py = m === 1 ? y - 1 : y, pm = m === 1 ? 12 : m - 1
  const last = new Date(Date.UTC(py, pm, 0)).getUTCDate()
  const p2 = n => String(n).padStart(2, '0')
  return { from: `${py}-${p2(pm)}-01`, to: `${py}-${p2(pm)}-${p2(Math.min(d, last))}`, days: Math.min(d, last) }
}
// " (เดือนก่อนช่วงเดียวกัน 4 ▲2)" — ทั้งคู่เป็น 0 ไม่ต้องแสดง
export function vsLast(cur, prev, lm) {
  if (!cur && !prev) return ''
  const diff = cur - prev
  return ` (1–${lm.days} เดือนก่อน ${prev}${diff ? ` ${diff > 0 ? '▲' : '▼'}${Math.abs(diff)}` : ' เท่ากัน'})`
}

// (v1.0.1000) ค่าการตลาดเดือนนี้ = ค่าโฆษณาที่ใส่ในบัญชีโซเชียล (spend.YYYY-MM) + ค่างานออกบูธที่เริ่มเดือนนี้ (spent หรืองบ)
// ÷ ใบจองเดือนนี้ = ต้นทุนต่อใบจอง (สูตรเดียวกับ CAC ในหน้าตัวชี้วัด) · ไม่มีค่าใช้จ่าย = ไม่แสดง
export function marketingSpendLine(accounts, events, today, bookedMonth) {
  const ym = today.slice(0, 7)
  const n = v => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0 }
  const ad = (accounts || []).filter(a => a && !a.deleted).reduce((s, a) => s + n(a.spend?.[ym]), 0)
  const ev = (events || []).filter(e => e && !e.deleted && String(e.startDate || '').slice(0, 7) === ym).reduce((s, e) => s + (n(e.spent) || n(e.budget)), 0)
  if (!ad && !ev) return ''
  const b = v => '฿' + Math.round(v).toLocaleString('en-US')
  return `  • 💸 ค่าการตลาดเดือนนี้: ${b(ad + ev)}${ad && ev ? ` (โฆษณา ${b(ad)} + ออกบูธ ${b(ev)})` : ''}${bookedMonth ? ` · ต่อใบจอง ${b((ad + ev) / bookedMonth)}` : ''}`
}

// (v1.0.1165) ใบจองที่ข้อมูลใน Sheet ขาดจนรายงานนับพลาด — เฉพาะข้อที่ตรวจได้จากฟิลด์ที่รายงานดึงมา (ไม่รวมราคา/เบอร์)
export const REPORT_DATA_CHECKS = ['noDeliveredDate', 'noSales', 'noBookingDate', 'badStatus', 'futureDate', 'dupNo']
export function dataCheckLine(bookings, today) {
  // เฉพาะใบที่ยังเกี่ยวกับตัวเลขปีนี้ (ใบเก่าหลายปีก่อนไม่ต้องเตือนทุกวัน): ยังเปิดอยู่ หรือมีวันที่ใดๆ ในปีนี้ หรือไม่มีวันที่เลย
  const year = String(today).slice(0, 4)
  const recent = (bookings || []).filter(b => {
    const ds = [b.bookingDate, b.cutDate, b.actualDeliveryDate].map(v => String(v || '').slice(0, 10)).filter(Boolean)
    return !ds.length || ds.some(d => d.slice(0, 4) >= year) || (!isDelivered(b) && !isCancelled(b))
  })
  const issues = bookingDataIssues(recent, { today }).filter(i => REPORT_DATA_CHECKS.includes(i.key))
  const n = new Set(issues.flatMap(i => i.rows.map(r => r.id || r.bookingNo))).size
  if (!n) return ''
  const top = issues.slice(0, 2).map(i => `${i.title} ${i.rows.length}`).join(', ')
  return `🧹 ใบจองข้อมูลไม่ครบ ${n} ใบ (${top}) — ตัวเลขข้างบนอาจนับพลาด แก้ใน Sheet ได้ ดูรายการที่ปุ่ม 🧹 หน้าใบจอง`
}

// (v1.0.1182) ค่าแนะนำเพื่อนที่ถึงเวลาจ่าย (เพื่อนที่แนะนำมาส่งมอบแล้ว แต่ยังไม่กด "จ่าย" ในหน้าลิงก์แนะนำเพื่อน)
// จ่ายช้า = ลูกค้าเก่าไม่แนะนำต่อ · ไม่มียอดค้าง = ไม่แสดง
// (v1.0.3415) ใบสมัครฟรีแลนซ์ที่รอร้านอนุมัติ
export function joinPendingLine(referrers) {
  const n = (referrers || []).filter(r => r && !r.deleted && r.kind === 'freelance' && r.status === 'pending')
  return n.length ? `📝 มีคนสมัครเป็นฟรีแลนซ์รออนุมัติ ${n.length} คน (${n.slice(0, 3).map(r => r.name || '-').join(', ')}${n.length > 3 ? ' …' : ''}) — กดอนุมัติที่หน้า 🧑‍💼 ฟรีแลนซ์` : ''
}
export function referralOwedLine(referrers, customers) {
  // (v1.0.3408) ฟรีแลนซ์แยกบรรทัด จ่ายที่หน้า 🧑‍💼 ฟรีแลนซ์
  const fl = (referrers || []).filter(r => r && r.kind === 'freelance'), cr = (referrers || []).filter(r => r && r.kind !== 'freelance')
  const b = v => '฿' + Math.round(v).toLocaleString('en-US')
  const one = (list, label, page) => {
    const { rows, total } = referralOwed(list, customers || [])
    if (!total) return ''
    const names = rows.slice(0, 3).map(r => `${String(r.name).trim().slice(0, 30)} ${b(r.owed)}`).join(', ')
    return `💸 ${label}ค้างจ่าย ${b(total)} (${rows.length} คน: ${names}${rows.length > 3 ? ' …' : ''}) — กดจ่ายที่หน้า ${page}`
  }
  return [one(cr, 'ค่าแนะนำเพื่อน', '🔗 ลิงก์แนะนำเพื่อน'), one(fl, 'ค่าตอบแทนฟรีแลนซ์', '🧑‍💼 ฟรีแลนซ์')].filter(Boolean).join('\n')
}

// (v1.0.1154) ยอดโฆษณา Meta จริงของเดือนนี้ (ดึงจากบัญชีโฆษณาที่เชื่อมไว้) — ไม่มีโทเค็น/ยังไม่ใช้เงิน = ไม่แสดง
// แยกบรรทัดจาก "ค่าการตลาดเดือนนี้" (ตัวเลขที่ทีมกรอกเอง) เพื่อไม่ให้นับซ้ำ
export function metaAdsLine(ads) {
  const accs = (ads?.accounts || []).filter(a => a && !a.error)
  const camps = accs.flatMap(a => a.campaigns || [])
  const spend = camps.reduce((s, c) => s + (Number(c.spend) || 0), 0)
  if (!spend) return ''
  const leads = camps.reduce((s, c) => s + (Number(c.leads) || 0), 0)
  const active = camps.filter(c => c.effective === 'ACTIVE').length
  const b = v => '฿' + Math.round(v).toLocaleString('en-US')
  return `  • 📣 โฆษณา Meta เดือนนี้ (ยอดจริง): ใช้ไป ${b(spend)}${leads ? ` · Lead ${leads} · ${b(spend / leads)}/Lead` : ' · ยังไม่มี Lead'}${active ? ` · เปิดอยู่ ${active} แคมเปญ` : ' · ไม่มีแคมเปญเปิดอยู่'}`
}
// ดึงยอดโฆษณา — พังหรือช้าเกิน 8 วินาทีต้องไม่ทำให้รายงานประจำวันไม่ออก
async function fetchMetaAdsForReport(env) {
  try {
    const e2 = await withStoredSecrets(env, () => getFirestoreAccessToken(env))
    if (!e2.META_SYSTEM_USER_TOKEN) return null
    return await Promise.race([metaAds(e2), new Promise(r => setTimeout(() => r(null), 8000))])
  } catch { return null }
}

// (v1.0.994) งานออกบูธที่จัดอยู่วันนี้: Lead วันนี้/รวมทั้งงาน แยกรายคน (ใช้ eventId ที่ติดตอนกด ➕ Lead ระหว่างงาน)
export function boothTodayLines(events, customers, today) {
  const out = []
  ;(events || []).filter(e => e && !e.deleted && e.status !== 'cancelled' && e.startDate && e.startDate.slice(0, 10) <= today && (e.endDate || e.startDate).slice(0, 10) >= today)
    .forEach(e => {
      const all = (customers || []).filter(c => c && !c.deleted && c.eventId === e.id)
      const todays = all.filter(c => toBangkokDate(c.createdAt) === today)
      const by = {}
      todays.forEach(c => { const n = (c.assignedTo || '').trim() || '(ไม่ระบุ)'; by[n] = (by[n] || 0) + 1 })
      const who = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${v}`).join(' · ')
      out.push(`  • ${e.title || 'งานออกบูธ'}${e.venue ? ` @ ${e.venue}` : ''}: Lead วันนี้ ${todays.length} ราย · รวมทั้งงาน ${all.length}${Number(e.targetLeads) ? `/${Number(e.targetLeads)}` : ''}`)
      if (who) out.push(`    ${who}`)
    })
  return out
}

// (v1.0.1429) ลูกค้าใหม่ (ลีด) เดือนนี้ + คาดสิ้นเดือน จากรูปแบบ 6 เดือนก่อน (สูตรเดียวกับคาดยอดจอง) — ประวัติไม่พอ/วันท้ายเดือน = ไม่ขึ้น
export function leadPaceLine(customers, today) {
  const dates = (customers || []).filter(c => c && !c.deleted).map(c => toBangkokDate(c.createdAt))
  const ym = today.slice(0, 7)
  const count = dates.filter(d => d.startsWith(ym)).length
  const p = bookingPace(dates, today)
  if (!p || p.method !== 'history' || p.daysInMonth - p.day < 2) return null
  const exp = Math.max(count, p.expected), lo = Math.max(count, p.low), hi = Math.max(count, p.high)
  return `  • ลูกค้าใหม่เดือนนี้ ${count} ราย · 🔮 คาดสิ้นเดือน ≈ ${exp} ราย${hi > lo ? ` (${lo}–${hi})` : ''}`
}

// (v1.0.1402) คาดยอดจองสิ้นเดือน จากรูปแบบการจองของ 6 เดือนก่อน (bookingPace) — ประวัติไม่พอ/วันท้ายเดือน ไม่ขึ้น (ไม่เดาเส้นตรง)
export function bookingPaceLine(bookings, today, monthCount = 0) {
  const p = bookingPace((bookings || []).filter(b => b && !b.deleted && !isCancelled(b)).map(b => String(b.bookingDate || '').slice(0, 10)), today)
  if (!p || p.method !== 'history' || p.daysInMonth - p.day < 2) return null
  const exp = Math.max(monthCount, p.expected), lo = Math.max(monthCount, p.low), hi = Math.max(monthCount, p.high)
  return `  • 🔮 คาดจองสิ้นเดือน ≈ ${exp} คัน${hi > lo ? ` (${lo}–${hi})` : ''} · เดือนก่อนๆ ถึงวันที่ ${p.day} ได้ราว ${Math.round(p.share * 100)}% ของทั้งเดือน`
}

// (v1.0.1416) คาดรายได้สิ้นเดือน = รายได้ที่กรอกแล้ว + คันที่คาดส่งมอบเพิ่ม × เฉลี่ยต่อคัน 3 เดือนก่อน (ประวัติไม่ถึง 3 คัน/วันสุดท้าย = ไม่ขึ้น)
export function incomeForecastReportLine(bookings, today) {
  const d = new Date(today + 'T00:00:00Z'), dim = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  if (dim - d.getUTCDate() < 1) return null
  const x = incomeForecast({ bookings: (bookings || []).filter(b => b && !b.deleted), today })
  return x ? '  ' + incomeForecastLine(x) : null
}

// (v1.0.1383) คาดการณ์ยอดส่งมอบสิ้นเดือน ในรายงาน 18:00 — สูตรเดียวกับหน้า "คาดการณ์ส่งมอบเดือนนี้" ในแอป
// วันสุดท้ายของเดือนไม่ต้องคาด (ตัวเลขจริงอยู่แล้ว) · ไม่มีใบจองค้างเลยก็ไม่ขึ้น
export function forecastReportLines(bookings, today, target = 0) {
  const fc = deliveryForecast({ bookings, today, target: target > 0 ? target : null })
  const out = []
  if (fc.daysLeft > 1 && fc.open) {
    out.push(`  • 🔮 คาดว่าสิ้นเดือนส่งมอบได้ ≈ ${fc.expected} คัน (แย่สุด ${fc.worst} · ดีสุด ${fc.best})`)
    if (fc.target) out.push(`    = ${fc.targetPct}% ของเป้า ${fc.target} คัน${fc.expected >= fc.target ? ' 👍 น่าจะทันเป้า' : ' ⚠️ ต้องเร่ง'}`)
    if (fc.atRisk.length) out.push(`    ⚠️ ใบจองเสี่ยงหลุดเดือนนี้ ${fc.atRisk.length} ใบ (เลยวันนัด/นัดแล้วแต่ยังไม่พร้อม) ดูได้ที่หน้า คาดการณ์ส่งมอบ`)
    out.push('    (พิมพ์ "คาดการณ์ส่งมอบ" ใน LINE นี้ ดูแยกรายเซลส์)')
  }
  // (v1.0.1391) สัปดาห์สุดท้ายของเดือน: บอกภาพเดือนหน้าจากใบจองที่มีตอนนี้ ไว้วางแผนเบิก/สั่งรถ
  if (fc.daysLeft <= 7) {
    const nx = nextMonthOutlook({ bookings, today })
    if (nx.count && nx.expected > 0) out.push(`  • 🗓 เดือนหน้า (จากใบจองที่มีตอนนี้) คาดส่งมอบ ≈ ${nx.expected} คัน (แย่สุด ${nx.worst} · ดีสุด ${nx.best})`)
  }
  return out
}

// (v1.0.1386) ภาพถ่ายตัวเลขคาดการณ์ 1 วัน → delivery_forecast_log/{YYYY-MM-DD}
export function forecastSnapshot(bookings, today, teamTargets = [], defaultTarget = 0) {
  const ym = today.slice(0, 7)
  const tgt = (teamTargets || []).filter(t => t && !t.deleted && t.period === ym && t.metric === 'units').reduce((s, t) => s + (Number(t.target) || 0), 0) || defaultTarget
  const live = (bookings || []).filter(b => b && !b.deleted)
  const fc = deliveryForecast({ bookings: live, today, target: tgt > 0 ? tgt : null })
  // (v1.0.1393) จำนวนใบค้างแต่ละหมวด ให้หน้าภาพรวมเทียบกับสัปดาห์ก่อน
  const sb = Object.fromEntries(Object.entries(statusCounts(live, today)).map(([k, v]) => ['sb_' + k, v]))
  // (v1.0.1406) คาดยอดจองสิ้นเดือนด้วย (เฉพาะเมื่อประวัติพอ) — ไว้เทียบกับยอดจริงตอนสรุปเดือน
  const bp = bookingPace(live.filter(b => !CANCELLED_STATUSES.includes(b.status)).map(b => String(b.bookingDate || '').slice(0, 10)), today)
  const bk = bp?.method === 'history' ? { bk_exp: bp.expected, bk_lo: bp.low, bk_hi: bp.high } : {}
  // (v1.0.1721) งานค้างรายฝ่ายของศูนย์บัญชาการ — หน้า /crm/command เทียบ ▲▼ กับสัปดาห์ก่อน
  let cc = {}
  try { cc = commandSnapshot(live, today) } catch {}
  return { date: today, ym, day: fc.day, expected: Math.round(fc.expectedRaw * 10) / 10, worst: fc.worst, best: fc.best, delivered: fc.delivered, open: fc.open, target: fc.target || 0, atRisk: fc.atRisk.length, ...sb, ...bk, ...cc }
}
async function saveForecastSnapshot(env, accessToken, snap) {
  if (!snap?.date) return
  const enc = v => typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : { stringValue: String(v) }
  const fields = Object.fromEntries(Object.entries({ ...snap, savedAt: new Date().toISOString() }).map(([k, v]) => [k, enc(v)]))
  await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/delivery_forecast_log/${snap.date}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
  })
}

export const SBOARD_BOOKING_FIELDS = ['status', 'bookingDate', 'cutDate', 'actualDeliveryDate', 'cancelDate', 'custName', 'model', 'salesName', 'price', 'deleted']
// คำตอบ LINE "สถานะ": seller ว่าง = ทั้งร้าน (ตัวเลข + ▲▼ เทียบภาพที่เก็บตอน 18:00) · มี seller = ของคนนั้น + ชื่อลูกค้า (ส่งให้เจ้าของใบเท่านั้น)
export function statusBoardLineAnswer(rows, today, { seller = '', logs = [], maxNames = 4 } = {}) {
  const mine = seller ? (rows || []).filter(b => b && normSalesName(b.salesName) === normSalesName(seller)) : (rows || [])
  const sb = statusBoard(mine, [], { today, scope: 'open' })
  const prev = seller ? null : pickPrevCounts(logs, today)
  const dl = (now, before) => before == null ? '' : now === before ? ' (=)' : ` (${now > before ? '▲' : '▼'}${Math.abs(now - before)})`
  const lines = [`🗂 ใบจองที่ค้างตอนนี้${seller ? ` · ${seller}` : ''}: ${sb.summary.pending} ใบ${prev ? dl(sb.summary.pending, prev.counts.pending) : ''}`]
  if (prev) lines.push(`(▲▼ เทียบ${prev.weekAgo ? 'สัปดาห์ก่อน' : 'วันก่อน'} ${formatShortThai(prev.date).slice(0, 5)})`)
  if (!sb.summary.pending) { lines.push('ไม่มีใบจองค้าง 👍'); return lines.join('\n') }
  sb.groups.filter(g => g.count).forEach(g => {
    lines.push('', `${g.icon} ${g.label} ${g.count} ใบ${prev ? dl(g.count, prev.counts[g.key]) : ''}`)
    g.items.filter(i => i.count).forEach(i => {
      const age = i.avgAge != null ? ` · เฉลี่ย ${i.avgAge} วัน` : ''
      if (!seller) { lines.push(`• ${i.status} ${i.count}${age}`); return }
      const names = i.rows.slice().sort((a, b) => String(a.bookingDate || '9').localeCompare(String(b.bookingDate || '9'))).slice(0, maxNames).map(b => String(b.custName || 'ลูกค้า').trim())
      lines.push(`• ${i.status} ${i.count}${age}: ${names.join(', ')}${i.count > maxNames ? ` +${i.count - maxNames}` : ''}`)
    })
  })
  return lines.join('\n')
}

export const BOOTH_EVENT_FIELDS = ['title', 'venue', 'startDate', 'endDate', 'startTime', 'status', 'shifts', 'staff', 'deleted']
export const PLATE_BOOKING_FIELDS = ['status', 'actualDeliveryDate', 'cutDate', 'deliveryDate', 'custName', 'brand', 'model', 'salesName', 'phone', 'redPlate', 'whitePlate', 'vin', 'customerNotified', 'whitePlateReceived', 'deleted']
export const PREP_BOOKING_FIELDS = ['status', 'deliveryDate', 'allocateDate', 'actualDeliveryDate', 'cutDate', 'custName', 'brand', 'model', 'salesName', 'vin', 'deleted', ...PREP_FIELDS]
export const REFUND_BOOKING_FIELDS = ['paidSlips', 'paymentSlip', 'paymentVerifyStatus', 'status', 'refundStatus', 'depositRefunded', 'refundDocsSent', 'refundDocsDate', 'refundAmount', 'bookingDeposit', 'down', 'cancelDate', 'bookingDate', 'custName', 'salesName', 'deleted']
async function teamBoardReply(env, accessToken) {
  const [rows, targets] = await Promise.all([
    runQuery(env, accessToken, 'bookings', null, null, 5000, [...DLVFC_BOOKING_FIELDS, 'totalIncome', 'colorOut', 'color']),
    runQuery(env, accessToken, 'team_targets', null, null, 500, ['period', 'metric', 'target', 'deleted']).catch(() => []),
  ])
  return clipLine(teamBoardText(rows, todayBangkok(), targets))
}
// (v1.0.1625) LINE "ยอดทีม"/"อันดับ": ยอดเดือนนี้แบบเดียวกับ LAMI แต่อันดับแสดงทุกคน (ไม่ใช่แค่ 3 อันดับแรก)
export function teamBoardText(bookings = [], today, teamTargets = []) {
  const ym = today.slice(0, 7)
  const target = (teamTargets || []).filter(t => t && !t.deleted && t.period === ym && t.metric === 'units').reduce((a, t) => a + (Number(t.target) || 0), 0)
  const s = monthStats({ bookings, today, target })
  const board = salesBoard(bookings.filter(b => b && !b.deleted), [ym]).filter(r => r.delivered || r.booked)
  const text = monthBriefText({ ...s, board: [] }, { scope: 'ทั้งโชว์รูม' })
  if (!board.length) return text + '\n🏆 เดือนนี้ยังไม่มีเซลส์คนไหนมียอดจองหรือส่งมอบ'
  const top = board.slice(0, 15)
  return [text, '🏆 อันดับเซลส์เดือนนี้', ...top.map((r, i) => `${i + 1}. ${r.name} — ส่งมอบ ${r.delivered} · จอง ${r.booked}`), ...(board.length > top.length ? [`…และอีก ${board.length - top.length} คน`] : [])].join('\n')
}
// (v1.0.1627) ทุกคันที่ส่งมอบยังไม่กรอกรายได้ → อย่าแสดง "0 บาท" (กฎ: ไม่มีข้อมูลบอกตรงๆ ไม่ใช่ ฿0)
export function incomeOrMissing(amount, delivered, missing) {
  return amount === 0 && delivered > 0 && missing >= delivered ? 'ยังไม่มีข้อมูล (ยังไม่กรอกรายได้ในใบจอง)' : fmtBaht(amount)
}
export const DLVFC_BOOKING_FIELDS = ['status', 'bookingDate', 'cutDate', 'actualDeliveryDate', 'cancelDate', 'deliveryDate', 'custName', 'brand', 'model', 'salesName', 'price', 'deleted']
// คำตอบ LINE "คาดการณ์ส่งมอบ": seller ว่าง = ทั้งร้าน (มีเป้าทีม) · มี seller = เฉพาะใบของคนนั้น + ใบที่ควรเร่ง (ชื่อลูกค้า ส่งให้เซลส์เจ้าของเท่านั้น)
// (v1.0.1413) คำสั่ง LINE "ลุ้น": ใบที่โอกาสส่งทันเดือนนี้ 15–74% + ขั้นต่อไปที่ต้องทำ (ชื่อต้นลูกค้า)
// (v1.0.1456) LINE "เสี่ยงถอน" — ข้อความเดียวกับ LAMI (cancelRisk.js) · seller = เฉพาะใบของเซลส์คนนั้น
export function cancelRiskLineAnswer(rows, today, { seller = '' } = {}) {
  const r = cancelRisk(rows, today)
  return cancelRiskText(r, { mine: (name) => !seller || normSalesName(name) === normSalesName(seller) })
}
export function swingLineAnswer(rows, today, { seller = '', max = 10 } = {}) {
  const mine = (rows || []).filter(b => b && !b.deleted && (!seller || normSalesName(b.salesName) === normSalesName(seller)))
  const fc = deliveryForecast({ bookings: mine, today, fmt: formatShortThai })
  const swing = fc.items.filter(i => i.p >= 0.15 && i.p < 0.75)
  const head = `🔮 ใบที่ลุ้นส่งทันเดือนนี้${seller ? ` · ${seller}` : ''} (เหลือ ${fc.daysLeft} วัน)`
  if (!swing.length) return [head, fc.open ? '✅ ไม่มีใบที่อยู่ระหว่างลุ้น — ใบค้างที่เหลือค่อนข้างแน่หรือน่าจะไม่ทันเดือนนี้' : 'ไม่มีใบจองค้าง'].join('\n')
  const gain = swing.reduce((s, i) => s + (1 - i.p), 0)
  return [head, `${swing.length} ใบ · ถ้าปิดได้ครบ ยอดเดือนนี้เพิ่มได้อีก ≈ ${gain.toFixed(1)} คัน (คาดตอนนี้ ≈ ${fc.expected})`,
    ...swing.slice(0, max).map(i => `• ${String(i.name).split(/\s+/)[0]} (${i.car}) ${i.status} ${Math.round(i.p * 100)}%${seller ? '' : ` · ${i.sales}`}${i.risk ? `\n   ⚠️ ${i.risk}` : ''}`),
    ...(swing.length > max ? [`…และอีก ${swing.length - max} ใบ (ดูในแอป › ใบจอง › 🔮 ลุ้นเดือนนี้)`] : [])].join('\n')
}

// (v1.0.1442) ภาพรวมคาดการณ์ (LINE "คาดการณ์เดือนนี้") — ตัวเลขชุดเดียวกับหน้าศูนย์คาดการณ์/LAMI (forecastOverview.js)
export const FCALL_BOOKING_FIELDS = [...DLVFC_BOOKING_FIELDS, 'totalIncome', 'com70', 'comFinance']
export function forecastOverviewLineText({ bookings = [], customers = [], reminders = [], jobs = [], teamTargets = [], today }) {
  const ym = today.slice(0, 7)
  const live = (bookings || []).filter(b => b && !b.deleted)
  const tgt = (teamTargets || []).filter(t => t && !t.deleted && t.period === ym && t.metric === 'units').reduce((s, t) => s + (Number(t.target) || 0), 0)
  const fc = deliveryForecast({ bookings: live, today, target: tgt || null, fmt: formatShortThai })
  const next = nextMonthOutlook({ bookings: live, today })
  return forecastOverview({ fc, next, bookings: live, customers, reminders, jobs, today }).text.replace(/\n💡 .*$/, '\n💡 ดูการ์ดทั้งหมดได้ที่เมนู "ศูนย์คาดการณ์" ในแอป')
}
async function buildForecastOverviewText(env, accessToken) {
  const [bookings, customers, reminders, jobs, teamTargets] = await Promise.all([
    runQuery(env, accessToken, 'bookings', null, null, 5000, FCALL_BOOKING_FIELDS),
    runQuery(env, accessToken, 'customers', null, null, 5000, ['createdAt', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'service_reminders', null, null, 3000, ['dueDate', 'booked', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'job_cards', null, null, 3000, ['status', 'type', 'createdAt', 'jobDate', 'total', 'labor', 'partsCost', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'team_targets', null, null, 500).catch(() => []),
  ])
  return forecastOverviewLineText({ bookings, customers, reminders, jobs, teamTargets, today: todayBangkok() })
}

export function deliveryForecastLineAnswer(rows, today, { seller = '', teamTargets = [] } = {}) {
  const ym = today.slice(0, 7)
  const mine = seller ? rows.filter(b => b && normSalesName(b.salesName) === normSalesName(seller)) : rows
  const tgt = seller ? 0 : (teamTargets || []).filter(t => t && !t.deleted && t.period === ym && t.metric === 'units').reduce((s, t) => s + (Number(t.target) || 0), 0)
  const fc = deliveryForecast({ bookings: mine, today, target: tgt || null, fmt: formatShortThai })
  const lines = [`🚚 คาดการณ์ส่งมอบเดือนนี้${seller ? ` · ${seller}` : ''}`,
    `✅ ส่งมอบแล้ว ${fc.delivered} คัน · เหลือ ${fc.daysLeft} วัน`]
  if (fc.open && fc.daysLeft > 0) lines.push(`🔮 คาดว่าได้ ≈ ${fc.expected} คัน (แย่สุด ${fc.worst} · ดีสุด ${fc.best})`)
  else lines.push('ไม่มีใบจองค้างที่จะส่งได้เพิ่มเดือนนี้')
  if (fc.daysLeft <= 7) { const nx = nextMonthOutlook({ bookings: mine, today }); if (nx.count && nx.expected > 0) lines.push(`🗓 เดือนหน้า (จากใบจองตอนนี้) ≈ ${nx.expected} คัน (${nx.worst}–${nx.best})`) }
  if (fc.target) lines.push(`🎯 เป้า ${fc.target} คัน → คาด ${fc.targetPct}%${fc.expected < fc.target && fc.needPerDay != null ? ` · ต้องส่งวันละ ${fc.needPerDay.toFixed(1)} คัน` : ' 👍'}`)
  if (seller) {
    const push = fc.items.filter(i => i.tier !== 'unlikely').slice(0, 5)
    if (push.length) lines.push('', '👉 ใบที่ลุ้นได้เดือนนี้:', ...push.map(i => `• ${i.name} (${i.car}) ${i.status} ${Math.round(i.p * 100)}%${i.risk ? ' ⚠️ ' + i.risk : ''}`))
  } else {
    if (fc.atRisk.length) lines.push(`⚠️ เสี่ยงหลุดเดือนนี้ ${fc.atRisk.length} ใบ`)
    const by = fc.bySales.filter(r => r.expected > 0).slice(0, 6).map(r => `• ${r.key}: ส่งแล้ว ${r.delivered} · คาด ≈ ${Math.round(r.expected)}`)
    if (by.length) lines.push('', '👤 แยกเซลส์:', ...by)
  }
  return lines.join('\n')
}
const formatShortThai = d => { const [y, m, dd] = String(d || '').slice(0, 10).split('-'); return dd ? `${dd}/${m}/${Number(y) + 543}` : '' }

export function buildReport(data, { today, time, defaultTarget = 0 }) {
  const thisMonth = today.slice(0, 7)
  const thisYear = today.slice(0, 4)
  const alive = rows => (rows || []).filter(r => r && !r.deleted)
  const bookings = alive(data.bookings)
  const customers = alive(data.customers)
  const followups = alive(data.followups)
  const testDrives = alive(data.testDrives)

  const isCancelled = b => CANCELLED_STATUSES.includes(b.status)
  const bkDate = b => (b.bookingDate || '').slice(0, 10)
  const cutDate = b => (b.cutDate || b.actualDeliveryDate || '').slice(0, 10)
  const cancelDate = b => (b.cancelDate || b.bookingDate || '').slice(0, 10)

  // Lead
  const leads = customers.filter(c => c.stage === 'lead' || c.stage === 'pp')
  const newLeadsTodayList = leads.filter(c => toBangkokDate(c.createdAt) === today)
  const newLeadsToday = newLeadsTodayList.length
  const srcCount = {}
  newLeadsTodayList.forEach(c => { const k = SOURCE_LABELS[c.source] || SOURCE_LABELS.other; srcCount[k] = (srcCount[k] || 0) + 1 })
  // Lead ใหม่วันนี้ที่ติดต่อแล้ว: กด "ติดตามแล้ว" (lastContactAt) หรือบันทึกผล Follow-up ของลูกค้ารายนั้นแล้ววันนี้
  const touchedToday = new Set(followups.filter(f => f.status === 'done' && f.customerId && toBangkokDate(f.updatedAt) === today).map(f => f.customerId))
  const contactedToday = newLeadsTodayList.filter(c => toBangkokDate(c.lastContactAt) === today || touchedToday.has(c.id)).length
  const srcLine = Object.entries(srcCount).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')
  // ลูกค้าที่ยังไม่มีผู้ดูแล (เช่น ทัก LINE OA เข้ามาเอง) — ถ้าไม่มีใครรับ จะไม่มีใครโทรหา
  // นับเฉพาะที่เข้ามาใน 30 วันล่าสุด — ลูกค้าเก่าที่นำเข้าจาก Excel โดยไม่มีผู้ดูแลจะไม่ทำให้ตัวเลขนี้ล้น
  const [uy, um, ud] = today.split('-').map(Number)
  const since30 = new Date(Date.UTC(uy, um - 1, ud - 30)).toISOString().slice(0, 10)
  const unassigned = leads.filter(c => !c.isLost && !String(c.assignedTo || '').trim() && (toBangkokDate(c.createdAt) || '') >= since30).length
  // ลูกค้าที่ทีมติดต่อวันนี้ (ทุกสถานะ) — กด "ติดต่อแล้ว"/บันทึกการคุย/ทำนัดเสร็จ/พิมพ์ "โทรแล้ว" ใน LINE แยกตามผู้ดูแล
  const contactedAll = customers.filter(c => toBangkokDate(c.lastContactAt) === today || touchedToday.has(c.id))
  const contactBy = {}
  contactedAll.forEach(c => { const k = String(c.assignedTo || '').trim() || '(ไม่มีผู้ดูแล)'; contactBy[k] = (contactBy[k] || 0) + 1 })
  const contactLine = Object.entries(contactBy).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v}`).join(' · ')
  // เสียดีลวันนี้ แยกตามเหตุผล (กดปุ่มเสียดีลในหน้าลูกค้า)
  const lostToday = customers.filter(c => c.isLost && toBangkokDate(c.lostAt) === today)
  const lostBy = {}
  lostToday.forEach(c => { const k = lostReasonHead(c.lostReason); lostBy[k] = (lostBy[k] || 0) + 1 })
  const lostLine = Object.entries(lostBy).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(' · ')
  // ลูกค้า Hot (Lead/Prospect) และกี่รายที่ยังไม่มีนัดติดตามเลย — โอกาสปิดสูงแต่ไม่มีแผนต่อ
  const pendingFor = new Set(followups.filter(f => f.status === 'pending' && f.customerId).map(f => f.customerId))
  const hotList = leads.filter(c => c.temperature === 'hot' && !c.isLost)
  const hotNoPlan = hotList.filter(c => !pendingFor.has(c.id)).length
  const followUpToday = followups.filter(f => f.status === 'pending' && f.dueDate === today).length
  const followUpOverdue = followups.filter(f => f.status === 'pending' && f.dueDate && f.dueDate < today).length
  const testDriveToday = testDrives.filter(t => (t.date || '').slice(0, 10) === today).length

  // จอง
  const newBkToday = bookings.filter(b => bkDate(b) === today && !isCancelled(b)).length
  const newBkMonth = bookings.filter(b => bkDate(b).startsWith(thisMonth) && !isCancelled(b)).length
  // (v1.0.989) เทียบช่วงเดียวกันของเดือนก่อน (วันที่ 1..วันนี้) — เห็นทันทีว่าเดือนนี้เร็วหรือช้ากว่า
  const lm = lastMonthSpan(today)
  const inLm = d => !!d && d >= lm.from && d <= lm.to
  const newBkLm = bookings.filter(b => inLm(bkDate(b)) && !isCancelled(b)).length
  const cnt = s => bookings.filter(b => b.status === s).length
  const totalPending = bookings.filter(b => PENDING_STATUSES.includes(b.status)).length

  // ส่งมอบ + รายได้
  const delivered = bookings.filter(b => DELIVERED_STATUSES.includes(b.status) && cutDate(b))
  const dlvToday = delivered.filter(b => cutDate(b) === today)
  const dlvMonth = delivered.filter(b => cutDate(b).startsWith(thisMonth))
  const dlvYear = delivered.filter(b => cutDate(b).startsWith(thisYear))
  const income = b => Number(b.totalIncome) || 0
  const revMonth = dlvMonth.reduce((s, b) => s + income(b), 0)
  const revYear = dlvYear.reduce((s, b) => s + income(b), 0)
  const noIncomeMonth = dlvMonth.filter(b => !income(b)).length
  const dlvLm = delivered.filter(b => inLm(cutDate(b))).length
  // นัดส่งมอบพรุ่งนี้ (ใบจองที่ยังไม่ส่งมอบ/ไม่ถอน ที่ตั้งวันส่งมอบไว้ในปฏิทินส่งมอบ)
  const [ty, tm, td] = today.split('-').map(Number)
  const tomorrow = new Date(Date.UTC(ty, tm - 1, td + 1)).toISOString().slice(0, 10)
  const dlvTomorrow = bookings.filter(b => (b.deliveryDate || '').slice(0, 10) === tomorrow && b.status !== 'ส่งมอบแล้ว' && !isCancelled(b))

  // ถอนจอง
  const cancelled = bookings.filter(isCancelled)
  const cancelMonth = cancelled.filter(b => cancelDate(b).startsWith(thisMonth)).length
  const cancelYear = cancelled.filter(b => cancelDate(b).startsWith(thisYear)).length
  // ถอนจองวันนี้ พร้อมเหตุผล — ผู้จัดการเห็นทันทีว่าเสียเพราะอะไร (ใช้ cancelDate จริงเท่านั้น ไม่เดาจากวันจอง)
  const cancelTodayList = cancelled.filter(b => (b.cancelDate || '').slice(0, 10) === today)

  // เป้า: เป้าแบบ "ยอดขาย (คัน)" ของเดือนนี้จากหน้าเป้าหมายทีม รวมทุกทีม ถ้าไม่มีใช้ค่าตั้งต้นของ worker
  const unitTargets = (data.teamTargets || []).filter(t => !t.deleted && t.period === thisMonth && t.metric === 'units')
  const target = unitTargets.reduce((s, t) => s + (Number(t.target) || 0), 0) || defaultTarget
  const [y, m, d] = today.split('-').map(Number)
  const daysLeft = new Date(Date.UTC(y, m, 0)).getUTCDate() - d

  // ทีมขาย
  const sellers = {}
  const seller = b => (b.salesName || '').trim() || '(ไม่ระบุ)'
  const bump = (k, f) => { (sellers[k] = sellers[k] || { bk: 0, dlv: 0 })[f]++ }
  bookings.forEach(b => { if (bkDate(b).startsWith(thisMonth) && !isCancelled(b)) bump(seller(b), 'bk') })
  dlvMonth.forEach(b => bump(seller(b), 'dlv'))
  const medals = ['🥇', '🥈', '🥉']
  const sellerLines = Object.entries(sellers)
    .sort(([, a], [, b]) => b.dlv - a.dlv || b.bk - a.bk)
    .map(([n, v], i) => `  ${medals[i] || '•'} ${n}: ส่งมอบ ${v.dlv} · จอง ${v.bk}`)

  const lines = [
    '📊 LAMOM ONE สรุปประจำวัน',
    `🗓 ${formatThaiDate(today)}${time ? ` เวลา ${time}` : ''}`,
    '─────────────────────',
    '',
    // (v1.0.2419) วันหยุดพรุ่งนี้–3 วันข้างหน้า → เตือนเคลียร์งานธนาคารก่อน
    ...(() => { try { const h = holidayHeadsUp(data.holidays, today, { bookings: data.bookings, drives: data.testDrives, appts: data.appointments, service: data.serviceAppts }); return h.length ? [...h, ''] : [] } catch { return [] } })(),
    ...(() => { try { const l = [yearEndPushLine(data.bookings, data.budgets, today), data.stockAudits ? stockCountLine(data.stockAudits, today) : null].filter(Boolean); return l.length ? [...l, ''] : [] } catch { return [] } })(),
    '👥 LEADS',
    `  • Lead ใหม่วันนี้: ${newLeadsToday} ราย`,
    srcLine ? `    มาจาก: ${srcLine}` : null,
    leadPaceLine(customers, today),
    // (v1.0.1199) ลีดที่สแกน/กดจากลิงก์-QR ของเราเอง (บูธ ติดรถ นามบัตร แนะนำเพื่อน …) — ดูว่า QR ไหนได้ผล
    entryPointLine(newLeadsTodayList) ? `    ผ่านลิงก์/QR ของเรา: ${entryPointLine(newLeadsTodayList)}` : null,
    newLeadsToday ? `    ติดต่อแล้ว ${contactedToday}/${newLeadsToday} ราย${contactedToday < newLeadsToday ? ' ⚠️ ที่เหลือควรโทรก่อนพรุ่งนี้' : ' 👍'}` : null,
    // (v1.0.1217) ความเร็วโทรหาลีดที่เข้ามาเอง (ฟอร์ม/QR/แชต) วันนี้ — ค่ากลางเป็นนาที + กี่รายโทรภายใน 30 นาที
    ...(() => {
      const ms = v => { const t = new Date(v || '').getTime(); return Number.isFinite(t) ? t : 0 }
      const auto = newLeadsTodayList.filter(c => c.autoLead === true)
      const mins = auto.map(c => ms(c.firstContactAt) && ms(c.createdAt) ? Math.max(0, Math.round((ms(c.firstContactAt) - ms(c.createdAt)) / 60000)) : null).filter(v => v != null).sort((a, b) => a - b)
      if (!auto.length || !mins.length) return []
      const med = mins[Math.floor((mins.length - 1) / 2)]
      const fast = mins.filter(m => m <= 30).length
      const fmt = m => m >= 120 ? `${Math.floor(m / 60)} ชม.` : `${m} นาที`
      return [`    ⚡ ลีดฟอร์ม/QR/แชต ${auto.length} ราย · โทรหาแล้ว ${mins.length} · ใช้เวลาประมาณ ${fmt(med)} · ภายใน 30 นาที ${fast} ราย${med > 30 ? ' ⚠️ ยิ่งช้ายิ่งปิดยาก' : ' 👍'}`]
    })(),
    // (v1.0.1215) ลูกค้าเดิมกรอกฟอร์ม/สแกน QR เข้ามาอีกครั้งวันนี้ — โทรกลับแล้วกี่ราย
    ...(() => {
      const ms = v => { const t = new Date(v || '').getTime(); return Number.isFinite(t) ? t : 0 }
      const back = customers.filter(c => toBangkokDate(c.reEnquiredAt) === today)
      if (!back.length) return []
      const called = back.filter(c => ms(c.lastContactAt) > ms(c.reEnquiredAt)).length
      return [`  • 📣 ลูกค้าเดิมทักกลับมาวันนี้: ${back.length} ราย · โทรกลับแล้ว ${called}${called < back.length ? ' ⚠️' : ' 👍'}`]
    })(),
    `  • Lead ที่ดูแลอยู่: ${leads.length} ราย`,
    unassigned ? `  • ⚠️ ยังไม่มีผู้ดูแล: ${unassigned} ราย (มอบให้เซลส์ได้ที่หน้า "งานของฉันวันนี้")` : null,
    ...onlineDayLines(customers, data.onlineTeam || [], today, Date.now(), (data.referrers || []).filter(r => r && r.kind === 'freelance' && !r.deleted).map(r => r.code)),
    `  • ติดต่อลูกค้าวันนี้: ${contactedAll.length} ราย${contactLine ? ` (${contactLine})` : ''}`,
    hotList.length ? `  • 🔴 ลูกค้า Hot: ${hotList.length} ราย${hotNoPlan ? ` · ⚠️ ยังไม่มีนัดติดตาม ${hotNoPlan} ราย` : ''}` : null,
    lostToday.length ? `  • 💔 เสียดีลวันนี้: ${lostToday.length} ราย (${lostLine})` : null,
    `  • Follow-up วันนี้: ${followUpToday} ราย`,
    followUpOverdue ? `  • ⚠️ Follow-up เลยกำหนด: ${followUpOverdue} ราย` : null,
    tdTodayLine(testDrives, today, testDriveToday),
    quoteDayLine(data.quotes, today),
    quoteLinkDayLine(data.quotes, today),
    finDayLine(data.finApps, today),
    tdNoQuoteLine(data.testDrives, data.quotes, data.bookings, data.customers, today),
    showroomVisitLine(data.appointments, today),
    visitNoQuoteLine(data.appointments, data.quotes, today),
    aiDocDayLine(data.aiDocs, today),
    apptTomorrowLine(data.testDrives, data.appointments, today),
    ...(() => { const b = boothTodayLines(data.events, customers, today); return b.length ? ['', '🎪 ออกบูธวันนี้', ...b] : [] })(),
    '',
    '📋 การจอง',
    `  • จองใหม่วันนี้: ${newBkToday} คัน`,
    `  • จองใหม่เดือนนี้: ${newBkMonth} คัน${vsLast(newBkMonth, newBkLm, lm)}`,
    bookingPaceLine(bookings, today, newBkMonth),
    marketingSpendLine(data.socialAccounts, data.events, today, newBkMonth) || null,
    metaAdsLine(data.metaAds) || null,
    '',
    '🚗 สถานะปัจจุบัน',
    ...PENDING_STATUSES.filter(s => cnt(s) > 0 || PENDING_ALWAYS_SHOWN.includes(s)).map(s => `  • ${s}: ${cnt(s)} คัน`),
    `  • รวมทั้งหมด: ${totalPending} คัน`,
    '',
    '✅ ส่งมอบ',
    `  • ส่งมอบวันนี้: ${dlvToday.length} คัน${dlvToday.length ? ' 🎉' : ''}`,
    `  • ส่งมอบเดือนนี้: ${dlvMonth.length} คัน${vsLast(dlvMonth.length, dlvLm, lm)}`,
    `  • ส่งมอบปีนี้: ${dlvYear.length} คัน`,
    ratingDayLine(bookings, today),
    ...forecastReportLines(bookings, today, target),
    ...(r => r.length ? ['', ...r] : [])(monthRecapLines(monthRecap({ bookings, logs: data.forecastLogs || [], today }))),
  ]
  const svc = serviceEveningLines(data.jobCards, today)
  if (svc.length) lines.push('', ...svc)
  if (dlvTomorrow.length) {
    lines.push('', `📅 นัดส่งมอบพรุ่งนี้: ${dlvTomorrow.length} คัน`,
      // (v1.0.1559) ต่อท้ายขั้นเตรียมส่งมอบที่ยังขาด (ตามช่องใน Sheet) — พรุ่งนี้ส่งแล้วต้องเร่ง
      ...dlvTomorrow.slice(0, 10).map(b => { const miss = prepMissingFor(b, bookings); return `  • ${b.deliveryTime ? b.deliveryTime + ' ' : ''}${b.custName || 'ลูกค้า'}${b.model ? ` (${b.model})` : ''} · ${(b.salesName || '').trim() || '(ไม่ระบุ)'}${String(b.deliveryPlace || '').trim() ? ' · 📍 ' + String(b.deliveryPlace).trim() : ''}${miss.length ? `\n     ⛔ ยังขาด: ${miss.join(', ')}` : ''}${collectText(b) ? `\n     💵 เก็บเงิน ${collectText(b)}` : ''}` }),
      dlvTomorrow.length > 10 ? `  • …และอีก ${dlvTomorrow.length - 10} คัน` : null)
  }
  // (v1.0.1596) ความคืบหน้าวันนี้ของขั้นเตรียมส่งมอบ/ทะเบียน (วันที่จดตอนซิงก์ Sheet)
  { const pl = prepProgressLine(bookings, today); if (pl) lines.push('', pl) }
  { let cl = ''; try { cl = ccDayText(bookings, today) } catch {} if (cl) lines.push('', cl) }
  { const lu = lineUsageText(data.lineUsage); if (lu) lines.push('', lu) }
  { const ap = data.approvals || []; if (ap.length) lines.push('', `📥 ยังรออนุมัติ ${ap.reduce((a, x) => a + x.n, 0)}: ${ap.map(x => `${x.icon} ${x.label} ${x.n}`).join(' · ')} (ใน LINE แตะปุ่ม รออนุมัติ แล้วแตะ ✅/❌ ได้เลย)`) }
  if (target > 0) {
    const pct = Math.round(dlvMonth.length / target * 100)
    const need = Math.max(0, target - dlvMonth.length)
    const filled = Math.round(Math.min(pct, 100) / 100 * 12)
    lines.push('', `🎯 เป้าเดือนนี้: ${target} คัน`,
      `  [${'█'.repeat(filled)}${'░'.repeat(12 - filled)}] ${dlvMonth.length}/${target} (${pct}%)`,
      need > 0
        ? `  ต้องทำอีก ${need} คัน ใน ${daysLeft} วัน${daysLeft > 0 ? ` (${(need / daysLeft).toFixed(1)} คัน/วัน)` : ''}`
        : '  ทำได้ครบเป้าแล้ว! 🎉')
  }
  lines.push('',
    `💰 รายได้เดือนนี้: ${incomeOrMissing(revMonth, dlvMonth.length, noIncomeMonth)}`,
    noIncomeMonth ? `  ⚠️ ยังไม่กรอกรายได้ ${noIncomeMonth} จาก ${dlvMonth.length} คันที่ส่งมอบเดือนนี้` : null,
    incomeForecastReportLine(bookings, today),
    `💰 รายได้ปีนี้: ${incomeOrMissing(revYear, dlvYear.length, dlvYear.filter(b => !income(b)).length)}`)
  if (sellerLines.length) lines.push('', '👤 ทีมขาย (เดือนนี้)', ...sellerLines)
  lines.push('', `❌ ถอนจองเดือนนี้: ${cancelMonth} คัน | ปีนี้: ${cancelYear} คัน`,
    ...(cancelTodayList.length ? [`  วันนี้ ${cancelTodayList.length} คัน:`, ...cancelTodayList.slice(0, 5).map(b => `  • ${b.custName || 'ลูกค้า'}${b.model ? ` (${b.model})` : ''} · ${(b.salesName || '').trim() || '(ไม่ระบุ)'}${b.cancelReason ? ` — ${String(b.cancelReason).trim().slice(0, 60)}` : ''}`)] : []),
    ...(dataCheckLine(bookings, today) ? ['', dataCheckLine(bookings, today)] : []),
    ...(referralOwedLine(data.referrers, withBookings(customers, bookings)) ? ['', referralOwedLine(data.referrers, withBookings(customers, bookings))] : []),
    ...(joinPendingLine(data.referrers) ? ['', joinPendingLine(data.referrers)] : []),
    ...(lineQuotaLine(data.lineQuota) ? ['', lineQuotaLine(data.lineQuota)] : []),
    '', '─────────────────────', '🤖 LAMOM ONE Auto Report')
  return lines.filter(l => l !== null).join('\n')
}

// ── เตือนงานค้างตอนเช้า (09:00) — แยกรายเซลส์ ─────────────────────────────────
// ช่องของลูกค้าที่รายงาน 18:00 อ่าน (รวมที่ entryPointOf ใช้แยกลิงก์/QR: autoLead/utm*/tags — v1.0.1211 เดิมขาด ลีดจากลิงก์แคมเปญ/ติดรถไม่ถูกนับ)
export const EVENING_CUSTOMER_FIELDS = ['via', 'phone', 'stage', 'createdAt', 'source', 'assignedTo', 'firstName', 'sourceAccountId', 'fbAdName', 'temperature', 'isLost', 'lostAt', 'lostReason', 'lastContactAt', 'eventId', 'referralCode', 'deleted', 'autoLead', 'utmMedium', 'utmSource', 'utmCampaign', 'tags', 'reEnquiredAt', 'firstContactAt']
// ช่องของลูกค้าที่ buildMorningSections อ่าน — ขาดช่องไหน หัวข้อนั้นจะเงียบหายในรายงานจริง (เทสต์เช็กไว้)
// (v1.0.1211) เดิมไม่มี autoLead → หัวข้อ "🆕 Lead ใหม่ที่ยังไม่มีใครโทร" ไม่เคยขึ้นในรายงานจริง
export const MORNING_CUSTOMER_FIELDS = ['birthDate', 'idExpiry', 'stage', 'firstName', 'lastName', 'assignedTo', 'interestedModel', 'temperature', 'isLost', 'lostAt', 'lostReason', 'createdAt', 'updatedAt', 'stageChangedAt', 'lastContactAt', 'source', 'bookingId', 'deleted', 'lineUserId', 'autoLead', 'reEnquiredAt', 'reEnquiredModel', 'phone', 'wakeSentAt', 'lineOptOut', 'lineBlockedAt', 'marketingConsent', 'firstContactAt', 'interestedColor', 'occupation', 'deliveryDate', 'budget', 'monthlyIncome', 'nickname']
// (v1.0.2641) ลูกค้าที่วันนี้เป็นวันเกิด — birthDate 'YYYY-MM-DD' (29 ก.พ. ปีไม่อธิกสุรทิน = 28 ก.พ.)
export function birthdaysToday(customers, today) {
  const [ty, tm, td] = String(today || '').split('-')
  if (!ty) return []
  const leap = (+ty % 4 === 0 && +ty % 100 !== 0) || +ty % 400 === 0
  return (customers || []).flatMap(c => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(c?.birthDate || ''))
    if (!m || c.deleted) return []
    const md = m[2] === '02' && m[3] === '29' && !leap ? '02-28' : `${m[2]}-${m[3]}`
    if (md !== `${tm}-${td}`) return []
    const age = +ty - +m[1]
    return [{ ...c, age: age > 0 && age < 120 ? age : 0 }]
  })
}
// (v1.0.3083) 15/11–31/12 ทุกวันจันทร์ (และ 25–31/12 ทุกวัน): วันหยุดตามประเพณีปีหน้าที่ทุกฝ่ายหยุดยังไม่ถึง 13 วัน → เตือนเจ้าของ
// (v1.0.3103) เช้านี้: พนักงานวันเกิด / ครบรอบปีทำงานวันนี้ (คนที่ยังทำงานอยู่) → บรรทัดเดียวให้เจ้าของ
export function staffDayLine(staff = [], today = '') {
  const md = today.slice(5, 10), y = Number(today.slice(0, 4))
  const act = (staff || []).filter(x => x && !x.deleted && x.status !== 'inactive' && x.active !== false)
  const nm = x => String(x.nickname || '').trim() || [x.firstName, x.lastName].filter(Boolean).join(' ')
  const bd = act.filter(x => String(x.birthDate || '').slice(5, 10) === md).map(nm)
  const an = act.filter(x => /^\d{4}-/.test(String(x.startDate || '')) && String(x.startDate).slice(5, 10) === md && y - Number(String(x.startDate).slice(0, 4)) >= 1).map(x => `${nm(x)} ครบ ${y - Number(String(x.startDate).slice(0, 4))} ปี`)
  const parts = [bd.length ? `🎂 วันเกิด ${bd.join(', ')}` : '', an.length ? `🏅 ครบรอบทำงาน ${an.join(', ')}` : ''].filter(Boolean)
  return parts.length ? parts.join(' · ') + ' — อย่าลืมอวยพรในกลุ่มทีม' : ''
}
export function nextYearHolidayLine(holidays = [], today = '') {
  const m = +String(today).slice(5, 7), d = +String(today).slice(8, 10)
  if (!(m === 12 || (m === 11 && d >= 15))) return ''
  const dow = new Date(String(today).slice(0, 10) + 'T00:00:00Z').getUTCDay()
  if (dow !== 1 && !(m === 12 && d >= 25)) return ''
  const ny = +String(today).slice(0, 4) + 1
  const n = new Set((holidays || []).filter(h => h && !h.deleted && h.type !== 'special' && String(h.date || '').startsWith(ny + '-') && !(Array.isArray(h.departments) && h.departments.length)).map(h => String(h.date).slice(0, 10))).size
  return n >= 13 ? '' : `📅 วันหยุดตามประเพณีปี ${ny + 543} มี ${n} วัน ยังไม่ครบ 13 วันตามกฎหมาย — เพิ่มที่หน้าปฏิทินวันหยุดแล้วกด 🖨 ประกาศให้พนักงานก่อนขึ้นปีใหม่`
}

async function buildMorningData(env, accessToken) {
  const [bookings, customers, followups, testDrives, programs, events, appointments, serviceAppts, lineThreads, pdis, complaints, leaves, vehicles, transit, orders, doneJobs, dueReminders] = await Promise.all([
    runQuery(env, accessToken, 'bookings', null, null, 5000, ['status', 'bookingDate', 'createdAt', 'cutDate', 'actualDeliveryDate', 'cancelDate', 'cancelReason', 'deliveryDate', 'deliveryTime', 'salesName', 'custName', 'customerId', 'phone', 'brand', 'model', 'totalIncome', 'com70', 'comFinance', 'finStatus', 'submitDate', 'approveDate', 'financeCo', 'deleted', 'paymentVerifyStatus', 'payReject', 'paymentVerifyRequestedAt', 'refundStatus', 'depositRefunded', 'refundDocsSent', 'refundDocsDate', 'refundAmount', 'paidSlips', 'paymentSlip', 'bookingDeposit', 'down', 'financeAmount', 'sale', 'finPaidAmount', 'finWaitWhy', 'finWaitNext', 'rightsOnly', 'colorOut', 'color', 'vin', 'lineUserId', 'price', 'extraDiscount', 'allocateDate', 'bookingNo', 'campaign', 'dmsBooked', 'dealerPortalId', 'dealerPortalStatus', 'stepDates', 'lastHandoff', 'handoffLog', 'ccUrgent', 'deliveryWish', 'trackAsk', ...PREP_FIELDS]),
    runQuery(env, accessToken, 'customers', null, null, 5000, MORNING_CUSTOMER_FIELDS),
    // เฉพาะนัดที่ยังไม่ทำ — นัดอัตโนมัติ (Lead/หลังส่งมอบ) สะสมเร็ว ถ้าดึงทั้งหมดแบบจำกัดจำนวนจะตกหล่นนัดของวันนี้
    runQuery(env, accessToken, 'followups', null, null, 5000, ['dueDate', 'time', 'status', 'salesperson', 'customerName', 'customerId', 'autoLead', 'sourceQuotationId', 'note', 'deleted'], ['status', 'pending']),
    runQuery(env, accessToken, 'test_drives', null, null, 3000, ['date', 'time', 'status', 'staff', 'customerName', 'model', 'customerId', 'phone', 'result', 'deleted', 'shareToken', 'custConfirmedAt', 'moveWish', 'tdCallAt', 'shareLastViewAt', 'quoteAskAt', 'licenseOk']).catch(() => []),
    runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => []),
    runQuery(env, accessToken, 'marketing_events', null, null, 300).catch(() => []),
    runQuery(env, accessToken, 'appointments', 'date', 'DESCENDING', 500, ['date', 'time', 'status', 'salesperson', 'custName', 'interestedIn', 'purpose', 'deleted', 'customerId', 'phone', 'quoteAskAt']).catch(() => []),
    runQuery(env, accessToken, 'service_appointments', 'date', 'DESCENDING', 500, ['date', 'time', 'status', 'custName', 'model', 'plate', 'type', 'tech', 'deleted', 'phone', 'customerId']).catch(() => []),
    runQuery(env, accessToken, 'social_threads', 'lastAt', 'DESCENDING', 300, ['platform', 'userId', 'unread', 'lastDirection', 'lastText', 'deleted', 'needsHuman', 'aiPaused', 'name', 'channelName']).catch(() => []),
    // (v1.0.1133) งานแผนกหลังบ้านให้ทีม AI สรุปท้ายข้อความเจ้าของ
    runQuery(env, accessToken, 'pdi', 'startDate', 'DESCENDING', 300, ['status', 'startDate', 'brand', 'model', 'color', 'vin', 'inspector', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'complaints', 'createdAt', 'DESCENDING', 300, ['status', 'priority', 'subject', 'assignedTo', 'createdAt', 'customerName', 'custName', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'leave_requests', 'from', 'DESCENDING', 300, ['status', 'from', 'to', 'staff', 'type', 'deleted']).catch(() => []),
    // (v1.0.1239) รถว่าง — จับคู่กับลูกค้าที่จองรอ (อ่านไม่ได้ = null ไม่ใส่บรรทัด)
    runQuery(env, accessToken, 'vehicles', null, null, 3000, ['status', 'brand', 'model', 'color', 'vin', 'arrivedAt', 'year', 'deleted'], ['status', 'available']).catch(() => null),
    // (v1.0.1246) รถกำลังขนส่ง + ใบสั่งรถ — ใช้หาลูกค้าที่จองรอแต่ยังไม่มีรถรองรับเลย (อ่านไม่ได้ = ไม่ใส่บรรทัดนั้น)
    runQuery(env, accessToken, 'vehicles', null, null, 3000, ['status', 'brand', 'model', 'color', 'vin', 'arrivedAt', 'eta', 'expectedDate', 'deleted'], ['status', 'transit']).catch(() => null),
    runQuery(env, accessToken, 'vehicle_orders', null, null, 2000, ['status', 'brand', 'model', 'color', 'qty', 'expectedDate', 'orderNo', 'deleted']).catch(() => null),
    // (v1.0.1270) ใบงานซ่อมที่เสร็จแล้วรอลูกค้ามารับ
    runQuery(env, accessToken, 'job_cards', null, null, 500, ['status', 'custName', 'plate', 'updatedAt', 'lineReadySent', 'deleted'], ['status', 'done']).catch(() => []),
    // (v1.0.1292) รถครบระยะที่ยังไม่ได้นัด
    runQuery(env, accessToken, 'service_reminders', null, null, 3000, ['dueDate', 'booked', 'deleted']).catch(() => []),
  ])
  // (v1.0.1893) ใบเสนอราคาที่ต้องตาม (ตกลงแล้วยังไม่จอง/ใกล้หมดอายุ/ส่งแล้วเงียบ) — อ่านไม่ได้ = ไม่ใส่บรรทัด
  const quotes = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, ['status', 'customerName', 'customerId', 'phone', 'vehicleLabel', 'model', 'sentDate', 'createdDate', 'validUntil', 'payType', 'promoUntil', 'bookingId', 'salesperson', 'deleted', 'finalPrice', 'downPayment', 'monthlyPayment', 'term', 'shareViews', 'shareLastViewAt', 'shareReply']).catch(() => [])
  // (v1.0.2080) ใบยื่นไฟแนนซ์ที่เอกสารยังไม่ครบ — อ่านไม่ได้ = ไม่ใส่บรรทัด
  const finApps = await runQuery(env, accessToken, 'finance_applications', null, null, 1000, ['custName', 'status', 'documents', 'occupation', 'submittedDate', 'bank', 'customerId', 'phone', 'approvedDate', 'bookingId', 'vehicle', 'salesperson', 'createdAt', 'deleted']).catch(() => [])
  // (v1.0.2114) รถเทิร์นที่ยังไม่ได้ให้ราคา
  const tradeIns = await runQuery(env, accessToken, 'trade_ins', null, null, 1000, ['customer', 'customerId', 'oldCar', 'offerPrice', 'status', 'date', 'deleted', 'outstandingLoan', 'payoffUntil', 'receivedDate', 'payoffPaidDate']).catch(() => [])
  // (v1.0.2521) ใบเสนอคู่แข่งที่โยนให้ AI อ่าน (14 วัน) → ลูกค้าที่ยังไม่มีใบเสนอของเรา
  const rivalDocs = await runQuery(env, accessToken, 'ai_documents', 'createdAt', 'DESCENDING', 300, ['category', 'rival', 'status', 'savedTo', 'customerName', 'byName', 'createdAt', 'deleted', 'via', 'code', 'title', 'pending', 'brand', 'models', 'validTo', 'summary']).catch(() => [])
  // (v1.0.1922) ส่วนลดที่อนุมัติแล้วแต่ยังไม่ออกใบเสนอ
  const discNegs = await runQuery(env, accessToken, 'price_negotiations', null, null, 500, ['customer', 'customerId', 'phone', 'model', 'discount', 'status', 'sales', 'date', 'deleted']).catch(() => [])
  // แก้สถานะไฟแนนซ์ที่ค้าง "รอผล" ของใบจองที่ไปถึงรอรถ/รอส่งมอบ/ส่งมอบแล้ว ให้เป็น "ผ่าน" ในฐานข้อมูลจริงทุกเช้า
  const fixes = bookings.filter(b => b.id && finPassPatch(b))
  if (fixes.length && await commitFinancePassed(env, accessToken, fixes.map(b => b.id))) fixes.forEach(b => { b.finStatus = 'ผ่าน' })
  const today = todayBangkok()
  // (v1.0.1728) ภาพงานค้างรายฝ่ายที่เก็บตอน 18:00 — ใส่ ▲▼ ในบรรทัด 🛰️ ของเจ้าของ
  const ccLogs = await runQuery(env, accessToken, 'delivery_forecast_log', 'date', 'DESCENDING', 10).catch(() => [])
  // (v1.0.2237) ประกันใกล้หมด/หมดแล้ว — อ่านไม่ได้ = ไม่ใส่บรรทัด
  const insPolicies = await loadInsurance(env, accessToken)
  // (v1.0.2419) วันหยุดข้างหน้า (หน้าปฏิทินวันหยุด) — อ่านไม่ได้ = ไม่ใส่บรรทัด
  const holidays = await runQuery(env, accessToken, 'holidays', null, null, 500, ['date', 'name', 'type', 'showroomOpen', 'deleted', 'departments']).catch(() => [])
  // (v1.0.3006) กำหนดยื่นภาษี/ประกันสังคมที่กด "ยื่นแล้ว" ในหน้าปฏิทินยื่นภาษี — อ่านไม่ได้ = เตือนตามกำหนดทั้งหมด
  const complianceDone = (await runQuery(env, accessToken, 'compliance_events', null, null, 500, ['key', 'status', 'deleted']).catch(() => [])).filter(e => e && e.key && !e.deleted && e.status === 'done').map(e => e.key)
  // (v1.0.3011) แจ้งเข้า/ออกประกันสังคมที่ใกล้ครบกำหนด
  let ssoReg = [], probation = [], payDue = null, staffDocLine = '', contractLine = '', teamDayLine = ''
  try {
    const [ssoStaff, ssoOff] = await Promise.all([
      runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'startDate', 'status', 'ssoInAt', 'deleted', 'contractEndDate', 'birthDate', 'active']).catch(() => []),
      runQuery(env, accessToken, 'offboarding_staff', null, null, 300, ['name', 'lastDay', 'ssoOutAt', 'deleted']).catch(() => []),
    ])
    ssoReg = ssoRegList({ staff: ssoStaff || [], offboard: ssoOff || [], today })
    probation = probationList(ssoStaff || [], today)
    // (v1.0.3025) ใกล้/เลยวันจ่ายเงินเดือน แต่ยังไม่กดจ่ายครบ (อ่านไม่ได้ = ไม่ใส่บรรทัด)
    try {
      const ym = today.slice(0, 7), [yy, mm] = ym.split('-').map(Number)
      const pm = mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, '0')}`
      const [r1, r2, cfg] = await Promise.all([
        runQuery(env, accessToken, 'payroll_records', null, null, 1000, ['staffId', 'month', 'status', 'deleted'], ['month', pm]),
        runQuery(env, accessToken, 'payroll_records', null, null, 1000, ['staffId', 'month', 'status', 'deleted'], ['month', ym]),
        readSettingsDoc(env, accessToken, 'payroll').catch(() => null),
      ])
      payDue = payrollDue({ staff: ssoStaff || [], records: [...(r1 || []), ...(r2 || [])], today, payDay: cfg?.payDay || 'last' })
    } catch {}
    // (v1.0.3036) เอกสารพนักงานหมดอายุ/เหลือ ≤ 7 วัน
    // (v1.0.3084) สัญญาจ้างหมดใน 7 วัน / หมดแล้วแต่ยังทำงาน → เจ้าของ
    try { const cd = contractsDue(ssoStaff || [], today, 7); if (cd.length) contractLine = `📝 สัญญาจ้าง: ${cd.slice(0, 3).map(contractDueText).join(' · ')}${cd.length > 3 ? ` และอีก ${cd.length - 3} คน` : ''}` } catch {}
    try { const pii = await runQuery(env, accessToken, 'staff_pii', null, null, 1000, ['birthDate']).catch(() => []); teamDayLine = staffDayLine(withPii(ssoStaff || [], pii), today) } catch {} // (v1.0.3103) · (v1.0.3114) วันเกิดอยู่ใน staff_pii
    try { staffDocLine = staffDocsLine(await runQuery(env, accessToken, 'staff_documents', null, null, 500, ['staff', 'name', 'expiry', 'deleted']), ssoStaff || [], today) } catch {}
  } catch {}
  // (v1.0.3284) ลูกหนี้ที่ควรตามวันนี้ (นัดจ่ายถึงกำหนด/เลยกำหนดแล้วไม่ได้ตาม 3 วัน) — อ่านไม่ได้ = ไม่ใส่บรรทัด
  const DEBT_FIELDS = ['customer', 'amount', 'used', 'dueDate', 'oldest', 'status', 'promiseDate', 'lastContact', 'deleted']
  const [debtA, debtB] = await Promise.all(['debts', 'debt_settlements'].map(c => runQuery(env, accessToken, c, null, null, 3000, DEBT_FIELDS).catch(() => [])))
  let debtLine = ''
  try { debtLine = debtMorningLine([...(debtA || []), ...(debtB || [])], today) } catch {}
  // (v1.0.3405) เช็คที่รับไว้และถึงวันนำเข้าแล้ว
  try { const cq = chequeMorningLine(await runQuery(env, accessToken, 'cashier_payments', null, null, 1000, ['method', 'amount', 'cheque', 'deleted'], ['method', 'cheque']), today); if (cq) debtLine = debtLine ? debtLine + '\n' + cq : cq } catch {}
  // (v1.0.3334) บิลผู้ขายที่เลยกำหนดหรือครบใน 3 วัน
  let billLine = ''
  try {
    const cols = ['supplier', 'status', 'billNo', 'billAmount', 'billDate', 'dueDate', 'paidDate', 'requestDate', 'cat', 'deleted', 'credits', 'paidCredits', 'paidCheque', 'paidCut']
    const [po, parts] = await Promise.all([runQuery(env, accessToken, 'purchase_orders', null, null, 2000, cols), runQuery(env, accessToken, 'parts_orders', null, null, 2000, [...cols, 'createdDate', 'total', 'poNo']).catch(() => [])])
    billLine = billsMorningLine([...po, ...partsBills(parts)], today)
  } catch {}
  // (v1.0.3367) รถที่ขายแล้วแต่ยังไม่ปิดยอดกับแบงก์
  let floorLine = ''
  try { floorLine = floorMorningLine(await runQuery(env, accessToken, 'floor_plan', null, null, 2000, ['kind', 'status', 'model', 'vin', 'principal', 'payDays', 'deleted']), bookings, today) } catch {}
  const data = { debtLine, billLine, floorLine, ssoReg, probation, payDue, staffDocLine, contractLine, teamDayLine, complianceDone, holidays, insPolicies, bookings, customers, followups, testDrives, programs, events, appointments, serviceAppts, lineThreads, pdis, complaints, leaves, vehicles, transit, orders, doneJobs, dueReminders, ccLogs, quotes, discNegs, finApps, tradeIns, rivalDocs }
  // (v1.0.1787) 📥 รออนุมัติ (ส่วนลด/ลา/OT/เบิกเงิน …) — บรรทัดเดียวในข้อความเจ้าของ
  try {
    const got = await Promise.all(APPROVAL_SOURCES.map(src => runQuery(env, accessToken, src.col, null, null, 500, ['status', 'deleted', 'createdAt', 'date', 'submitDate', 'time']).catch(() => [])))
    data.approvals = approvalCounts(Object.fromEntries(APPROVAL_SOURCES.map((src, i) => [src.key, got[i]])))
  } catch { data.approvals = [] }
  return { today, data, text: buildMorningReminder(data, { today, appUrl: env.ALLOWED_ORIGIN }), sections: buildMorningSections(data, { today }) }
}

// คืน { finStatus: 'ผ่าน' } ถ้าใบจองนี้ต้องแก้สถานะไฟแนนซ์อัตโนมัติ (ไม่แตะซื้อสด) — ตรงกับ src/utils/finance.js
export function finPassPatch(b) {
  if (!b || b.deleted || !FIN_PASSED_STATUSES.includes(b.status)) return null
  if (b.finStatus === 'ซื้อสด' || b.financeCo === 'ซื้อสด' || b.finStatus === 'ผ่าน') return null
  return { finStatus: 'ผ่าน' }
}

// เขียน finStatus = 'ผ่าน' ทีละไม่เกิน 500 ใบในคำขอเดียว (Firestore commit) — แตะเฉพาะช่องนี้ช่องเดียว
export function financePassedWrites(projectId, ids) {
  return ids.slice(0, 500).map(id => ({
    update: { name: `projects/${projectId}/databases/(default)/documents/bookings/${id}`, fields: { finStatus: { stringValue: 'ผ่าน' } } },
    updateMask: { fieldPaths: ['finStatus'] },
    currentDocument: { exists: true },
  }))
}

async function commitFinancePassed(env, accessToken, ids) {
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents:commit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: financePassedWrites(env.FIREBASE_PROJECT_ID, ids) }),
    })
    if (!res.ok) console.error('commitFinancePassed', res.status, await res.text().catch(() => ''))
    return res.ok
  } catch (e) { console.error('commitFinancePassed', e); return false }
}

// สร้างข้อความเตือนจากข้อมูลล้วนๆ (export ไว้เทส) — ต่อเซลส์ 1 คน มี 3 เรื่อง:
//   1) Lead/Prospect ที่ไม่มีใครแตะเกิน STALE_LEAD_DAYS วัน (ดูจาก lastContactAt/updatedAt/stageChangedAt/createdAt ล่าสุด
//      — แก้ข้อมูลหรือบันทึกการติดต่อในหน้าลูกค้าแล้ว updatedAt จะขยับเอง)
//   2) Follow-up ที่ครบกำหนดวันนี้หรือเลยมาแล้ว
//   3) คันที่ส่งมอบเดือนนี้แต่ยังไม่กรอกรายได้ (นิยามเดียวกับ buildReport)
// สรุปรวมทุกคนส่งเข้าแชทเจ้าของ (แชทเดียวกับรายงาน 18:00) ส่วนเซลส์ที่ลงทะเบียน LINE ไว้ได้เฉพาะส่วนของตัวเองด้วย
// คืน [{ name, text }] เรียงคนที่งานค้างมากสุดก่อน
// สถานะนัดเข้าโชว์รูมที่ยังต้องรอลูกค้า (ตรงกับ APPT_STATUS ใน src/pages/crm/ShowroomAppointment.js)
export const APPT_OPEN = ['scheduled', 'confirmed']
export { serviceTodayLines, showroomVisitLine }


// (v1.0.2045) โน้ตสั้นของนัดที่จดจาก LINE ("ตามผล: จะโอนจองพรุ่งนี้" / ผลโทรครั้งก่อน) — ไม่แสดงโน้ตอัตโนมัติของระบบ
export function fuNoteShort(n) {
  const t = String(n || '').replace(/^ตามผล:\s*/, '').replace(/\s*\(บันทึกผ่าน LINE\)$/, '').trim()
  if (!t || /^(?:นัดผ่าน LINE|โทรไม่ติด — โทรใหม่|นัดติดตาม|ติดตามผล|ติดตาม Lead|Lead ใหม่|ติดตามหลังส่งมอบ)/.test(t) || /^เลื่อนจาก/.test(t)) return ''
  return t.length > 40 ? t.slice(0, 40) + '…' : t
}
// (v1.0.2510) ยี่ห้อของรุ่นที่ลูกค้าสนใจจากแคตตาล็อก — เดิมไม่ส่งยี่ห้อ โปรไม่ระบุรุ่นของ DEEPAL ขึ้นให้ลูกค้าที่สนใจ AION ด้วย
const catalogBrandMemo = new Map()
export function catalogBrandOf(model) {
  if (!catalogBrandMemo.has(model)) catalogBrandMemo.set(model, modelMatches(model, CATALOG, 1)[0]?.brand || '')
  return catalogBrandMemo.get(model)
}
export function buildMorningSections(data, { today, staleDays = STALE_LEAD_DAYS, maxNames = 5 }) {
  const thisMonth = today.slice(0, 7)
  const alive = rows => (rows || []).filter(r => r && !r.deleted)
  const dayNum = d => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd) / 86400000 }
  const people = {}
  const person = n => (people[(n || '').trim() || '(ยังไม่มีผู้ดูแล)'] ||= { deliver: [], unsched: [], risk: [], td: [], appt: [], fin: [], stale: [], fu: [], income: [], stuck: [], promo: [], booth: [], line: [], fresh: [], back: [], tdres: [], quote: [], tdq: [], hotq: [], disc: [], finok: [], fready: [], fdocs: [], tiw: [], tip: [], rivq: [], docq: [], qview: [], dwish: [], tqask: [], tdqa: [], bday: [], fnew: [], dbook: [], svc: [] })

  alive(data.customers)
    .filter(c => (c.stage === 'lead' || c.stage === 'pp') && !c.isLost)
    .forEach(c => {
      const last = [c.lastContactAt, c.updatedAt, c.stageChangedAt, c.createdAt].map(toBangkokDate).filter(Boolean).sort().pop()
      if (!last) return
      const days = dayNum(today) - dayNum(last)
      // (v1.0.1196) ลีดที่เข้ามาเมื่อคืน/เมื่อวาน/เมื่อวานซืน แต่ยังไม่มีใครติดต่อเลย (เช่นสแกน QR ตอนกลางคืน) — เดิมรอครบ 3 วันถึงขึ้น
      // เฉพาะลีดที่เข้ามาเอง (autoLead: ฟอร์ม/QR/แชต/webhook) — ลีดที่เซลส์กรอกเองคุยกับลูกค้ามาแล้ว
      const born = toBangkokDate(c.createdAt)
      if (c.autoLead === true && !c.lastContactAt && born && dayNum(today) - dayNum(born) < staleDays) { person(c.assignedTo).fresh.push({ name: [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ', days: dayNum(today) - dayNum(born), model: c.interestedModel }); return }
      if (days >= staleDays) person(c.assignedTo).stale.push({ name: [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ', days, model: c.interestedModel, hot: c.temperature === 'hot', id: c.id })
    })
  // 📣 (v1.0.1208) ลูกค้าเดิมกรอกฟอร์ม/สแกน QR เข้ามาอีกครั้ง (reEnquiredAt จาก workers/leadIntake.js) ภายใน 3 วัน ยังไม่มีใครโทรหลังจากนั้น
  // เกณฑ์เดียวกับ buildMyDay().returning — รวมลูกค้าที่เสียดีลไปแล้วด้วย
  alive(data.customers).forEach(c => {
    const at = toBangkokDate(c.reEnquiredAt)
    if (!at || at > today || dayNum(today) - dayNum(at) > 2) return
    const ms = v => { const d = v?.toDate ? v.toDate() : v ? new Date(v) : null; return d && !isNaN(d) ? d.getTime() : 0 }
    if (ms(c.lastContactAt) > ms(c.reEnquiredAt)) return
    person(c.assignedTo).back.push({ name: [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ', days: dayNum(today) - dayNum(at), model: c.reEnquiredModel || c.interestedModel, lost: !!c.isLost, id: c.id })
  })
  // คนที่ทักกลับมาแล้ว ไม่ต้องขึ้นซ้ำใน "Lead ไม่ได้ติดตาม"
  Object.values(people).forEach(p => { if (p.back.length) { const ids = new Set(p.back.map(x => x.id)); p.stale = p.stale.filter(x => !ids.has(x.id)) } })
  // 🗓 (v1.0.987) เวรออกบูธ/อีเวนต์วันนี้ (จัดเวรที่หน้า "ออกบูธ & อีเวนต์")
  alive(data.events).filter(e => e.status !== 'cancelled' && e.shifts && Array.isArray(e.shifts[today]))
    .forEach(e => e.shifts[today].forEach(n => person(n).booth.push({ title: e.title || 'งานออกบูธ', venue: e.venue || '', time: e.startTime || '' })))
  // 🎁 Lead ที่สนใจรุ่นซึ่งโปรจะหมดใน 7 วัน/โปรเพิ่งเริ่ม → โทรบอกโปร (เกณฑ์เดียวกับหน้า "งานของฉันวันนี้")
  try {
    const progs = (data.programs || []).filter(r => r && !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id }))
    if (progs.length) campaignLeads(progs, alive(data.customers), { today, brandOf: catalogBrandOf }).forEach(r => person(r.c.assignedTo).promo.push({ name: r.name, model: r.model, left: r.reason === 'ending' ? r.left : null, lost: r.reason === 'lost' ? r.lostWhy : '' }))
  } catch (e) { console.error('promo leads', e) }
  // นัดติดตาม Lead อัตโนมัติ (autoLead) ของลูกค้าที่จองไปแล้ว/เสียดีลแล้ว ไม่ต้องเตือนต่อ
  const custById = new Map((data.customers || []).map(c => [c.id, c]))
  const autoDone = f => {
    if (!f.autoLead && !f.sourceQuotationId) return false
    const c = custById.get(f.customerId)
    return !!c && (c.deleted || c.isLost || !['lead', 'pp'].includes(c.stage))
  }
  alive(data.followups)
    .filter(f => f.status === 'pending' && f.dueDate && f.dueDate <= today && !autoDone(f))
    // (v1.0.2000) นัดที่มีเวลา (นัดผ่าน LINE "บ่าย 2" / ฟอร์มในแอป) เรียงตามเวลา แสดงเวลาด้วย
    .sort((x, y) => (y.dueDate < today) - (x.dueDate < today) || String(x.time || '99').localeCompare(String(y.time || '99')))
    .forEach(f => person(f.salesperson).fu.push({ name: f.customerName || 'ลูกค้า', late: f.dueDate < today, time: f.dueDate === today && /^\d{2}:\d{2}$/.test(f.time || '') ? f.time : '', note: fuNoteShort(f.note) }))
  alive(data.bookings)
    .filter(b => DELIVERED_STATUSES.includes(b.status) && (b.cutDate || b.actualDeliveryDate || '').startsWith(thisMonth) && !(Number(b.totalIncome) || 0))
    .forEach(b => person(b.salesName).income.push({ name: b.custName || 'ลูกค้า', model: b.model }))

  // นัดส่งมอบวันนี้/พรุ่งนี้ — ขึ้นก่อนเรื่องอื่น เพราะต้องเตรียมรถ/เอกสาร
  // "ตัดตัวเลขรอส่งมอบ" ยังไม่ได้ส่งรถจริง ต้องเตือนด้วย — ตัดออกเฉพาะที่ส่งมอบแล้วจริง/ถอนจอง
  alive(data.bookings)
    .filter(b => b.status !== 'ส่งมอบแล้ว' && !CANCELLED_STATUSES.includes(b.status) && /^\d{4}-\d{2}-\d{2}/.test(b.deliveryDate || ''))
    .forEach(b => {
      const inDays = dayNum(b.deliveryDate.slice(0, 10)) - dayNum(today)
      // (v1.0.1640) แนบขั้นเตรียมส่งมอบที่ยังขาดของคันนั้น (แจ้งประกัน/เลขรับแจ้ง/ป้ายแดง …) ให้เห็นในบรรทัดเดียว
      if (inDays === 0 || inDays === 1) person(b.salesName).deliver.push({ name: b.custName || 'ลูกค้า', model: b.model, time: b.deliveryTime, inDays, miss: prepMissingFor(b, data.bookings), collect: collectText(b) })
    })
  // รถพร้อมส่ง (รอส่งมอบ/ตัดตัวเลขแล้ว) แต่ยังไม่ได้นัดวันส่งมอบ หรือวันนัดผ่านไปแล้ว (เกณฑ์เดียวกับ src/utils/myDay.js)
  alive(data.bookings)
    .filter(b => ['รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'].includes(b.status))
    .forEach(b => {
      const dd = (b.deliveryDate || '').slice(0, 10)
      const has = /^\d{4}-\d{2}-\d{2}$/.test(dd)
      if (!has || dd < today) person(b.salesName).unsched.push({ name: b.custName || 'ลูกค้า', model: b.model, missed: has })
    })

  // ไฟแนนซ์รอผลเกิน 3 วัน / ไม่ผ่านแต่ยังไม่ถอนจอง (เกณฑ์เดียวกับ src/utils/myDay.js)
  // รอรถ/รอส่งมอบ = ไฟแนนซ์ผ่านแล้วเสมอ แม้ช่องสถานะไฟแนนซ์ยังค้าง "รอผล"
  const inFin = new Set()
  // (v1.0.1580) ค่าปกติของแต่ละบริษัท (มัธยฐานวันส่งเคส→ผ่าน) — รอเกินค่านี้บอก "ปกติ ~N วัน"
  const finSpeed = finApproveDays(alive(data.bookings), today)
  alive(data.bookings)
    .filter(b => !DELIVERED_STATUSES.includes(b.status) && !CANCELLED_STATUSES.includes(b.status) && !FIN_PASSED_STATUSES.includes(b.status) && b.status !== 'ซื้อสดรอเบิกรถ' && b.finStatus !== 'ผ่าน')
    .forEach(b => {
      const sent = /^\d{4}-\d{2}-\d{2}/.test(b.submitDate || '') ? b.submitDate.slice(0, 10) : (b.bookingDate || '').slice(0, 10)
      const days = /^\d{4}-\d{2}-\d{2}$/.test(sent) ? dayNum(today) - dayNum(sent) : 0
      if (b.finStatus === 'ไม่ผ่าน') { person(b.salesName).fin.push({ name: b.custName || 'ลูกค้า', co: b.financeCo, rejected: true, days }); inFin.add(b) }
      else if ((b.finStatus === 'รอผล' || b.status === 'รอผลไฟแนนซ์') && days >= 3) { person(b.salesName).fin.push({ name: b.custName || 'ลูกค้า', co: b.financeCo, rejected: false, days, usual: finSlowNote(finSpeed, b.financeCo, days) }); inFin.add(b) }
    })
  // ใบจองที่ยังไม่ส่งมอบ/ไม่ถอน จองมาเกิน STUCK_BOOKING_DAYS วัน — เกณฑ์เดียวกับ Intelligence Center บน Dashboard
  // ใบที่ขึ้นในหัวข้อไฟแนนซ์แล้วไม่ขึ้นซ้ำตรงนี้ (เดิมคนเดียวนับ 2 ครั้ง)
  // (v1.0.1454) อายุใบจองที่ในอดีตถอนสูงผิดปกติ → ใบค้างที่เลยอายุนั้นติด ⚠️ เสี่ยงถอน (ข้อมูลไม่พอ = ไม่ติด)
  let riskAge = null
  try { riskAge = cancelRisk(data.bookings, today)?.threshold?.age ?? null } catch { riskAge = null }
  alive(data.bookings)
    .filter(b => !inFin.has(b) && !DELIVERED_STATUSES.includes(b.status) && !CANCELLED_STATUSES.includes(b.status) && /^\d{4}-\d{2}-\d{2}/.test(b.bookingDate || ''))
    .forEach(b => {
      const days = dayNum(today) - dayNum(b.bookingDate.slice(0, 10))
      if (days >= STUCK_BOOKING_DAYS) person(b.salesName).stuck.push({ name: b.custName || 'ลูกค้า', status: b.status || '—', days, risk: riskAge != null && days >= riskAge })
    })

  // นัดทดลองขับวันนี้ที่ยังไม่จบ
  alive(data.testDrives)
    .filter(t => (t.date || '').slice(0, 10) === today && ['scheduled', 'confirmed', 'in_progress'].includes(t.status || 'scheduled'))
    .forEach(t => person(t.staff).td.push({ name: t.customerName || 'ลูกค้า', model: t.model, time: t.time, noQ: !hasRecentQuote(t, alive(data.quotes), today), rb: tdReplyBadge(t, today), link: !!t.shareToken, lic: t.licenseOk === false }))
  // (v1.0.1862) ทดลองขับ 1–7 วันที่แล้วที่ยังไม่บันทึกผล — ไม่บันทึก = ระบบนัดโทรตามให้ไม่ได้ และไม่รู้ว่าขับแล้วจองไหม
  alive(data.testDrives)
    .filter(t => { const d = (t.date || '').slice(0, 10); const ago = /^\d{4}-\d{2}-\d{2}$/.test(d) ? dayNum(today) - dayNum(d) : -1; return ago >= 1 && ago <= 7 && ['scheduled', 'confirmed', 'in_progress'].includes(t.status || 'scheduled') && !t.result })
    .forEach(t => person(t.staff).tdres.push({ name: t.customerName || 'ลูกค้า', model: t.model, date: (t.date || '').slice(0, 10) }))

  // (v1.0.1893) ใบเสนอราคาที่ต้องตาม — แยกตามเซลส์ผู้ออกใบ
  const qBy = new Map()
  alive(data.quotes).forEach(q => { const k = String(q.salesperson || '').trim(); if (!qBy.has(k)) qBy.set(k, []); qBy.get(k).push(q) })
  qBy.forEach((rows, k) => quoteFollowItems(rows, today, { bookings: alive(data.bookings), customers: data.customers || [], followups: alive(data.followups) }).forEach(q => person(k).quote.push({ name: q.customerName || 'ลูกค้า', car: String(q.vehicleLabel || q.model || '').trim(), why: q._why, left: q._left, days: q._days, ago: q._ago, pleft: q._promoLeft, puntil: q.promoUntil, nofin: q._why === 'book' && quoteNeedsFinApp(q, alive(data.finApps)) })))

  // (v1.0.1909) ทดลองขับแล้วสนใจ แต่ยังไม่มีใบเสนอราคา (10 วัน) → ออกใบเสนอวันนี้
  let tdqIds = []
  try { const tq = tdNeedQuote(alive(data.testDrives), alive(data.quotes), today, { customers: data.customers || [], bookings: alive(data.bookings) }); tdqIds = tq.map(x => x.customerId); tq.forEach(x => person(x.staff).tdq.push(x)) } catch (e) { console.error('tdq', e) }
  // (v1.0.2484) ลูกค้า Hot ยังไม่มีใบเสนอราคา (60 วัน) — ไม่ซ้ำกับรายการทดลองขับด้านบน
  try { hotNeedQuote(alive(data.customers || []), alive(data.quotes), today, { bookings: alive(data.bookings), skip: tdqIds, limit: 200 }).forEach(x => person(x.c.assignedTo).hotq.push({ name: [x.c.firstName, x.c.lastName].filter(Boolean).join(' ') || 'ลูกค้า', model: x.c.interestedModel || '' })) } catch (e) { console.error('hotq', e) }

  // (v1.0.1922) ส่วนลดอนุมัติแล้ว (7 วัน) แต่ยังไม่ออกใบเสนอราคา → ออกใบเสนอพร้อมส่วนลดนั้น
  try { approvedNoQuote(alive(data.discNegs), alive(data.quotes), today).forEach(x => person(x.sales).disc.push(x)) } catch (e) { console.error('disc', e) }

  // (v1.0.2128) ไฟแนนซ์ผ่านแล้วแต่ยังไม่ทำใบจอง → เซลส์ผู้ดูแลลูกค้า (customerId → เบอร์/ชื่อ)
  try {
    const custs = alive(data.customers)
    const byId = new Map(custs.map(c => [c.id, c]))
    finApprovedNoBooking(alive(data.finApps), { bookings: alive(data.bookings), customers: custs, today }).forEach(({ a, d }) => {
      const c = (a.customerId && byId.get(a.customerId)) || custs.find(x => pickFinApp([a], x, { withRejected: true }))
      person(c?.assignedTo || a.salesperson).finok.push({ name: String(a.custName || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim(), bank: a.bank || '', days: d })
    })
  } catch (e) { console.error('finok', e) }
  // (v1.0.2641) วันเกิดลูกค้าวันนี้ (เก็บจากบัตรประชาชนที่โยนให้ AI / แฟ้มลูกค้า) → ส่งคำอวยพร
  try {
    birthdaysToday(alive(data.customers), today).forEach(({ assignedTo, firstName, lastName, age }) => person(assignedTo).bday.push({ name: [firstName, lastName].filter(Boolean).join(' ').trim() || 'ลูกค้า', age }))
  } catch (e) { console.error('bday', e) }
  // 🔧 (v1.0.3329) ลูกค้าที่ซื้อกับเราเอารถเข้าศูนย์วันนี้/พรุ่งนี้ → เซลส์ที่ขายคันนั้นแวะไปทัก (Service to Sales)
  try { serviceVisitsForSales({ appts: alive(data.serviceAppts), bookings: alive(data.bookings), today }).forEach(v => person(v.seller).svc.push(v)) } catch (e) { console.error('svc visits', e) }
  // (v1.0.3339) จองแล้วแต่อาจรับรถไม่ทันแคมเปญที่ต้องรับรถภายในวันสิ้นสุด
  try { promoRisk(alive(data.programs).map(normalizeProgram), alive(data.bookings), today).forEach(r => person(r.b.salesName).risk.push({ name: r.b.custName || 'ลูกค้า', why: promoRiskWhy(r, today), left: r.left })) } catch (e) { console.error('promo risk', e) }
  // (v1.0.2632) ใบยื่นฉบับร่างที่เอกสารครบแล้ว → ส่งธนาคารวันนี้
  try {
    const custs = alive(data.customers)
    const byId = new Map(custs.map(c => [c.id, c]))
    finDocsReady(alive(data.finApps), today).forEach(({ a, days }) => {
      const c = (a.customerId && byId.get(a.customerId)) || custs.find(x => pickFinApp([a], x))
      person(c?.assignedTo || a.salesperson).fready.push({ name: String(a.custName || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim(), bank: a.bank || '', days })
    })
  } catch (e) { console.error('fready', e) }
  // (v1.0.2707) เอกสารที่ AI อ่านเข้าแฟ้มครบแล้ว แต่ยังไม่มีใบยื่นไฟแนนซ์ → เปิดใบยื่น
  try {
    aiDocsReadyNoApp(alive(data.customers), alive(data.rivalDocs), alive(data.finApps), { today }).forEach(({ c }) => person(c.assignedTo).fnew.push({ name: [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || 'ลูกค้า', first: String(c.firstName || '').trim() }))
  } catch (e) { console.error('fnew', e) }
  // (v1.0.2991) ส่งสลิป/ไฟแนนซ์ผ่าน (จากเอกสารที่โยน) แต่ยังไม่มีใบจอง
  try {
    docWorkRows({ docs: alive(data.rivalDocs), customers: alive(data.customers), bookings: alive(data.bookings) }, { today }).filter(r => r.step === 'book').forEach(r => person(r.c.assignedTo).dbook.push(r))
  } catch (e) { console.error('dbook', e) }
  // (v1.0.2143) เอกสารไฟแนนซ์ที่ลูกค้ายังส่งไม่ครบ → เซลส์ผู้ดูแล (เดิมขึ้นเฉพาะภาพรวมท้ายข้อความ)
  try {
    const custs = alive(data.customers)
    const byId = new Map(custs.map(c => [c.id, c]))
    finDocsPending(alive(data.finApps)).forEach(({ a, pg }) => {
      const c = (a.customerId && byId.get(a.customerId)) || custs.find(x => pickFinApp([a], x))
      if (!c?.assignedTo && !a.salesperson) return
      person(c?.assignedTo || a.salesperson).fdocs.push({ name: String(a.custName || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim(), missing: pg.missing })
    })
  } catch (e) { console.error('fdocs', e) }
  // (v1.0.2144) รถเทิร์นรอประเมินเกิน 2 วัน → เซลส์ผู้ดูแลลูกค้า
  try {
    const custs = alive(data.customers)
    const byId = new Map(custs.map(c => [c.id, c]))
    const nmz = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '')
    tradeInsWaiting(alive(data.tradeIns), today).forEach(({ t, days }) => {
      const c = (t.customerId && byId.get(t.customerId)) || custs.find(x => nmz([x.firstName, x.lastName].filter(Boolean).join(' ')) === nmz(t.customer))
      if (c?.assignedTo) person(c.assignedTo).tiw.push({ name: String(t.customer || 'ลูกค้า').trim(), car: String(t.oldCar || '').replace(/^—$/, '').trim(), days })
    })
    payoffExpiring(alive(data.tradeIns), today).forEach(({ t, left }) => { // (v1.0.2873)
      const c = (t.customerId && byId.get(t.customerId)) || custs.find(x => nmz([x.firstName, x.lastName].filter(Boolean).join(' ')) === nmz(t.customer))
      if (c?.assignedTo) person(c.assignedTo).tip.push({ name: String(t.customer || 'ลูกค้า').trim(), left })
    })
  } catch (e) { console.error('tiw', e) }
  // (v1.0.2521) 🥊 ลูกค้าเอาใบเสนอร้านอื่นมา ยังไม่มีใบเสนอของเรา → เซลส์ผู้ดูแล (ไม่มีผู้ดูแล = คนที่ส่งเอกสาร)
  try {
    rivalNeedQuote(alive(data.rivalDocs), alive(data.quotes), alive(data.customers), today, { limit: 200 }).forEach(x => {
      const who = x.c?.assignedTo || (x.by && x.by !== 'เจ้าของ' ? x.by : '')
      if (who) person(who).rivq.push({ name: x.name, model: x.model, dealer: x.dealer, discount: x.discount })
    })
  } catch (e) { console.error('rivq', e) }
  // (v1.0.2545) 👀 ลูกค้าเปิดลิงก์ใบเสนอ (36 ชม.) / กดปุ่มตอบ (3 วัน) ยังไม่จอง → เซลส์เจ้าของใบ
  try { viewedQuotesToChase(alive(data.quotes), Date.now()).forEach(x => { if (x.q.salesperson) person(x.q.salesperson).qview.push(x) }) } catch (e) { console.error('qview', e) }
  // (v1.0.2569/2570) 📅 ลูกค้าเลือกวันรับรถจากลิงก์ติดตามรถ ยังไม่ได้ใส่วันส่งมอบ → เซลส์โทรยืนยัน
  // (v1.0.2608) ลูกค้าที่จองแล้วพิมพ์ถามในหน้าติดตามรถ (2 วันล่าสุด)
  // (v1.0.2625) ลูกค้ากดขอใบเสนอราคาในลิงก์นัด (หลังทดลองขับ/มาโชว์รูม) ยังไม่ได้ออกใบ
  try { quoteAskNeed([...alive(data.testDrives || []), ...alive(data.appointments || []).map(apptAsTd)], alive(data.quotes || []), today, hasRecentQuote).forEach(x => person(x.staff).tdqa.push({ name: String(x.customerName || '').trim() || 'ลูกค้า', model: x.kind === 'showroom' ? '' : String(x.model || '').trim(), phone: x.phone || '' })) } catch (e) { console.error('tdqa', e) }
  try { const nowMs = Date.now(); alive(data.bookings).filter(b => b.trackAsk?.text && nowMs - Date.parse(b.trackAsk.at || '') <= 2 * 864e5).forEach(b => { if (b.salesName) person(b.salesName).tqask.push({ name: String(b.custName || '').trim() || 'ลูกค้า', text: String(b.trackAsk.text).replace(/\s+/g, ' ').slice(0, 100), phone: b.phone || '' }) }) } catch (e) { console.error('tqask', e) }
  try { alive(data.bookings).filter(b => b.deliveryWish?.date && canPickDelivery(b)).forEach(b => { if (b.salesName) person(b.salesName).dwish.push({ name: String(b.custName || '').trim() || 'ลูกค้า', car: [b.brand, b.model].filter(Boolean).join(' '), when: `${formatThaiDate(b.deliveryWish.date)}${b.deliveryWish.time ? ' ' + b.deliveryWish.time : ''}`, phone: b.phone || '' }) }) } catch (e) { console.error('dwish', e) }
  // (v1.0.2535) 📥 ส่งเอกสารให้บอทอ่านแล้ว ยังไม่กดบันทึก → คนที่ส่ง (เจ้าของไม่รวม — เห็นในแอป)
  try { unsavedLineDocs(alive(data.rivalDocs), new Date().toISOString()).forEach(x => { if (x.by !== 'เจ้าของ') person(x.by).docq.push(x) }) } catch (e) { console.error('docq', e) }

  // (v1.0.1012) นัดลูกค้าเข้าโชว์รูมวันนี้ (หน้านัดหมายโชว์รูม) ที่ยังไม่มา/ไม่ยกเลิก
  alive(data.appointments)
    .filter(a => (a.date || '').slice(0, 10) === today && APPT_OPEN.includes(a.status || 'scheduled'))
    .forEach(a => person(a.salesperson).appt.push({ name: a.custName || 'ลูกค้า', model: a.interestedIn, time: a.time, noQ: !hasRecentQuote({ customerId: a.customerId, phone: a.phone, customerName: a.custName }, alive(data.quotes), today) }))

  // (v1.0.1027) ลูกค้าทัก LINE OA มายังไม่มีใครตอบ → เตือนเซลส์ผู้ดูแล (จับจาก lineUserId)
  const byLine = new Map(alive(data.customers).filter(c => c.lineUserId && !c.isLost).map(c => [c.lineUserId, c]))
  alive(data.lineThreads)
    .filter(t => t.platform === 'line' && t.unread && t.lastDirection === 'in' && byLine.has(t.userId))
    .forEach(t => { const c = byLine.get(t.userId); person(c.assignedTo).line.push({ name: [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ลูกค้า', text: String(t.lastText || '').slice(0, 40) }) })

  const list = items => {
    const shown = items.slice(0, maxNames).map(i => `      - ${i}`)
    if (items.length > maxNames) shown.push(`      - …และอีก ${items.length - maxNames} ราย`)
    return shown
  }
  return Object.entries(people)
    .map(([n, p]) => ({ n, p, total: (p.dbook || []).length + p.deliver.length + p.unsched.length + p.td.length + p.appt.length + p.fin.length + p.stale.length + p.fu.length + p.income.length + p.stuck.length + p.promo.length + p.booth.length + p.line.length + p.fresh.length + p.back.length + p.tdres.length + p.quote.length + p.tdq.length + (p.hotq || []).length + p.disc.length + p.finok.length + (p.fready || []).length + p.fdocs.length + (p.tip || []).length + p.tiw.length + (p.rivq || []).length + (p.docq || []).length + (p.qview || []).length + (p.dwish || []).length + (p.tqask || []).length + (p.tdqa || []).length + (p.bday || []).length + (p.fnew || []).length + (p.svc || []).length }))
    .filter(x => x.total)
    .sort((a, b) => b.total - a.total || a.n.localeCompare(b.n))
    .map(({ n, p }) => {
      const out = [`👤 ${n}`]
      if (p.booth.length) out.push(`  🗓 เวรออกบูธวันนี้: ${p.booth.map(x => `${x.title}${x.venue ? ` @ ${x.venue}` : ''}${x.time ? ` (${x.time})` : ''}`).join(' · ')}`)
      if (p.line.length) out.push(`  💬 ลูกค้าทัก LINE รอตอบ: ${p.line.length} ราย`, ...list(p.line.map(x => `${x.name}${x.text ? ` · "${x.text}"` : ''}`)))
      if (p.deliver.length) {
        p.deliver.sort((a, b) => a.inDays - b.inDays || String(a.time || '').localeCompare(String(b.time || '')))
        out.push(`  🚗 นัดส่งมอบวันนี้/พรุ่งนี้: ${p.deliver.length} คัน`, ...list(p.deliver.map(d => `${d.inDays ? 'พรุ่งนี้' : 'วันนี้'}${d.time ? ' ' + d.time : ''} · ${d.name}${d.model ? ` (${d.model})` : ''}${d.miss?.length ? ` · ⛔ ยังขาด ${d.miss.join(', ')}` : ''}${d.collect ? ` · 💵 เก็บเงิน ${d.collect}` : ''}`)))
        // (v1.0.2595) นัดพรุ่งนี้ → บอกคำสั่งส่งข้อความยืนยันนัด + สิ่งที่ต้องเตรียมให้ลูกค้า
        const tmr = p.deliver.find(d => d.inDays === 1)
        if (tmr) out.push(`    💬 ยืนยันนัดกับลูกค้า พิมพ์: ข้อความนัดรับรถ ${String(tmr.name || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0] || 'ชื่อลูกค้า'}`)
      }
      if (p.unsched.length) {
        out.push(`  📆 รถพร้อมส่งแต่ยังไม่นัดวันส่งมอบ: ${p.unsched.length} คัน`, ...list(p.unsched.map(d => `${d.name}${d.model ? ` (${d.model})` : ''}${d.missed ? ' · เลยวันนัดแล้ว' : ''}`)))
      }
      if (p.td.length) {
        p.td.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
        out.push(`  🚙 นัดทดลองขับวันนี้: ${p.td.length} ราย · ขับเสร็จพิมพ์: ผลทดลองขับ <ชื่อ> สนใจมาก`, ...list(p.td.map(t => `${t.time ? t.time + ' · ' : ''}${t.name}${t.model ? ` (${t.model})` : ''}${t.noQ ? ' · ยังไม่มีใบเสนอ' : ''}${t.rb ? ' · ' + t.rb.replace(' ลูกค้า', ' ') : ''}${t.lic ? ' · ⚠️ ใบขับขี่หมดอายุ' : ''}`)))
        if (p.td.some(t => t.noQ)) out.push(`    📄 เตรียมใบเสนอไว้ก่อนลูกค้ามา — พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น>`)
        // (v1.0.2621) ยังไม่เคยส่งลิงก์ยืนยัน → บอกคำสั่ง (ลูกค้ากดยืนยัน/ขอเลื่อนเองได้)
        { const nl = p.td.find(t => !t.link); if (nl) out.push(`    🔗 ส่งลิงก์ให้ลูกค้ากดยืนยันนัด พิมพ์: ลิงก์นัดทดลองขับ ${String(nl.name || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0] || 'ชื่อลูกค้า'}`) }
      }
      if (p.tdres.length) {
        out.push(`  📝 ทดลองขับแล้วยังไม่บันทึกผล: ${p.tdres.length} ราย · ตอบใน LINE: ผลทดลองขับ <ชื่อ> สนใจมาก`, ...list(p.tdres.map(t => `${t.name}${t.model ? ` (${t.model})` : ''} · ${formatThaiDate(t.date)}`)))
      }
      if (p.appt.length) {
        p.appt.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
        out.push(`  🏬 นัดเข้าโชว์รูมวันนี้: ${p.appt.length} ราย · มาถึงแล้วพิมพ์: มาแล้ว <ชื่อ>`, ...list(p.appt.map(t => `${t.time ? t.time + ' · ' : ''}${t.name}${t.model ? ` (${t.model})` : ''}${t.noQ ? ' · ยังไม่มีใบเสนอ' : ''}`)))
        if (p.appt.some(t => t.noQ)) out.push(`    📄 เตรียมใบเสนอไว้ก่อนลูกค้ามา — พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น>`)
      }
      if (p.tip?.length) out.push(`  🏦 ยอดปิดบัญชีรถเก่าใกล้หมดอายุ: ${p.tip.length} ราย · ขอยอดใหม่จากไฟแนนซ์เดิม`, ...list(p.tip.map(x => `${x.name} · ${payoffLeftText(x.left)}`)))
      if (p.tiw.length) out.push(`  🚘 รถเทิร์นยังไม่ได้ให้ราคา: ${p.tiw.length} ราย · ได้ราคาแล้วพิมพ์: รถเทิร์น<ชื่อ> 3 แสน`, ...list(p.tiw.map(x => `${x.name}${x.car ? ` (${x.car})` : ''} · รอ ${x.days} วัน`)))
      if (p.risk.length) out.push(`  🏁 อาจรับรถไม่ทันแคมเปญ: ${p.risk.length} คัน · นัดวันรับหรือคุยกับลูกค้าก่อน`, ...list(p.risk.map(x => `${x.name} · ${x.why}`)))
      if ((p.svc || []).length) out.push(`  🔧 ลูกค้าของคุณเข้าศูนย์: ${p.svc.length} ราย · แวะไปทักที่ศูนย์`, ...list(p.svc.map(serviceVisitLine)))
      if ((p.bday || []).length) out.push(`  🎂 วันเกิดลูกค้าวันนี้: ${p.bday.length} ราย · ส่งคำอวยพรสั้นๆ ทางไลน์/โทรหา`, ...list(p.bday.map(x => `${x.name}${x.age ? ` (${x.age} ปี)` : ''}`)))
      if ((p.dbook || []).length) out.push(`  📝 ส่งสลิปหรือไฟแนนซ์ผ่านแล้ว ยังไม่มีใบจอง: ${p.dbook.length} ราย · พิมพ์: ทำใบจองให้ <ชื่อ>`, ...list(p.dbook.map(r => `${r.name} · ${r.slip ? `สลิป ฿${Math.round(r.slip.amount || 0).toLocaleString('en-US')}` : 'ไฟแนนซ์ผ่าน'}`)))
      if ((p.fnew || []).length) out.push(`  🏦 เอกสารครบแล้ว (ส่งให้ AI อ่าน) ยังไม่เปิดใบยื่นไฟแนนซ์: ${p.fnew.length} ราย · พิมพ์: ยื่นไฟแนนซ์ <ชื่อ> <ธนาคาร>`, ...list(p.fnew.map(x => x.name)))
      if ((p.fready || []).length) out.push(`  📨 เอกสารไฟแนนซ์ครบแล้ว ยังไม่ส่งธนาคาร: ${p.fready.length} ราย · ส่งวันนี้`, ...list(p.fready.map(x => `${x.name}${x.bank ? ` (${x.bank})` : ''}${x.days ? ` · ร่างไว้ ${x.days} วัน` : ''}`)))
      if (p.fdocs.length) out.push(`  📄 เอกสารไฟแนนซ์ยังไม่ครบ: ${p.fdocs.length} ราย · ได้แล้วพิมพ์: <ชื่อ>ได้บัตรประชาชนแล้ว`, ...list(p.fdocs.map(x => `${x.name} ขาด ${x.missing.slice(0, 2).join(', ')}${x.missing.length > 2 ? ' …' : ''}`)))
      if (p.finok.length) out.push(`  ✅ ไฟแนนซ์ผ่านแล้ว ยังไม่ทำใบจอง: ${p.finok.length} ราย · โทรนัดเซ็นจองวันนี้`, ...list(p.finok.map(x => `${x.name}${x.bank ? ` (${x.bank})` : ''} · ผ่านมา ${x.days} วัน`)))
      if (p.quote.length) {
        const QW = { book: 0, expiring: 1, promo: 1, quiet: 2, expired: 3 }
        p.quote.sort((a, b) => QW[a.why] - QW[b.why])
        out.push(`  📄 ใบเสนอราคาต้องตาม: ${p.quote.length} ใบ · ตอบใน LINE: ใบเสนอ <ชื่อ> ตกลง / ไม่เอา / ยังคิดอยู่`, ...list(p.quote.map(q => `${q.name}${q.car ? ` (${q.car})` : ''} · ${q.why === 'book' ? `ลูกค้าตกลงแล้ว ยังไม่ทำใบจอง${q.nofin ? ' · 🏦 ยังไม่ยื่นไฟแนนซ์' : ''}` : q.why === 'promo' ? `🎯 แคมเปญในใบนี้${q.pleft === 0 ? 'หมดวันนี้' : `หมด ${String(q.puntil || '').slice(8, 10)}/${String(q.puntil || '').slice(5, 7)} (อีก ${q.pleft} วัน)`} ชวนจองก่อน` : q.why === 'expired' ? `หมดอายุแล้ว ${q.ago} วัน (ต่ออายุ: ใบเสนอ ${q.name.split(' ')[0]} ต่ออายุ)` : q.why === 'expiring' ? (q.left === 0 ? 'หมดอายุวันนี้' : `หมดอายุใน ${q.left} วัน`) + ' (ต่ออายุ: ใบเสนอ ' + q.name.split(' ')[0] + ' ต่ออายุ)' : `ส่งไป ${q.days} วันยังเงียบ`}`)))
      }
      if (p.disc.length) {
        out.push(`  💰 ส่วนลดอนุมัติแล้ว ยังไม่ออกใบเสนอราคา: ${p.disc.length} ราย · พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น> (ใส่ส่วนลดให้เอง)`, ...list(p.disc.map(x => `${x.name}${x.model ? ` (${x.model})` : ''} · ลด ฿${x.discount.toLocaleString('en-US')}`)))
      }
      if (p.tdq.length) {
        out.push(`  🧾 ทดลองขับแล้วสนใจ ยังไม่ได้ออกใบเสนอราคา: ${p.tdq.length} ราย · พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น>`, ...list(p.tdq.map(x => `${x.name}${x.model ? ` (${x.model})` : ''} · ขับเมื่อ ${x.ago === 0 ? 'วันนี้' : x.ago === 1 ? 'เมื่อวาน' : `${x.ago} วันก่อน`}${x.result === 'interested' ? ' · สนใจมาก' : ''}`)))
      }
      if (p.tdqa?.length) out.push(`  📄 ลูกค้ากดขอใบเสนอราคาในลิงก์นัด: ${p.tdqa.length} ราย · พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น>`, ...list(p.tdqa.map(x => `${x.name}${x.model ? ` (${x.model})` : ''}${x.phone ? ` · 📞 ${x.phone}` : ''}`)))
      if (p.tqask?.length) out.push(`  ❓ ลูกค้าที่จองแล้วถามมา (หน้าติดตามรถ): ${p.tqask.length} ราย`, ...list(p.tqask.map(x => `${x.name} · "${x.text}"${x.phone ? ` · 📞 ${x.phone}` : ''}`)))
      if (p.dwish?.length) out.push(`  📅 ลูกค้าเลือกวันรับรถแล้ว รอคุณโทรยืนยัน: ${p.dwish.length} ราย`, ...list(p.dwish.map(x => `${x.name}${x.car ? ` (${x.car})` : ''} · ${x.when}${x.phone ? ` · 📞 ${x.phone}` : ''}`)))
      if (p.qview?.length) out.push(`  👀 ลูกค้าเปิดดูลิงก์ใบเสนอ/กดปุ่มตอบ ยังไม่จอง: ${p.qview.length} ราย · โทรตอนนี้ กำลังสนใจ`, ...list(p.qview.map(viewedQuoteLine)))
      if (p.docq?.length) out.push(`  📥 เอกสารที่ส่งให้ AI อ่านแล้ว ยังไม่กดบันทึก: ${p.docq.length} ฉบับ (ผลอ่านเก็บไว้ 3 วัน) · ${p.docq.some(x => x.code) ? 'พิมพ์: บันทึกเอกสาร <รหัส>' : 'เปิดแอป หน้า 📥 โยนเอกสารให้ AI → ✅ เปิดมาบันทึก'}`, ...list(p.docq.map(x => `${x.icon} ${x.title}${x.name ? ` · ${x.name}` : ''} · ${x.code ? `รหัส ${x.code}` : 'อ่านในแอป'}${x.left === 0 ? ' · หมดอายุวันนี้' : ''}`)))
      if (p.rivq?.length) out.push(`  🥊 ลูกค้าเอาใบเสนอร้านอื่นมา ยังไม่มีใบเสนอของเรา: ${p.rivq.length} ราย · พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น>`, ...list(p.rivq.map(x => `${x.name}${x.model ? ` (${x.model})` : ''}${x.discount ? ` · ร้านอื่นลด ${Number(x.discount).toLocaleString('en-US')}` : ''}`)))
      if (p.hotq?.length) {
        out.push(`  🔥 ลูกค้า Hot ยังไม่มีใบเสนอราคา: ${p.hotq.length} ราย · พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น>`, ...list(p.hotq.map(x => `${x.name}${x.model ? ` (${x.model})` : ''}`)))
      }
      if (p.fin.length) {
        p.fin.sort((a, b) => Number(b.rejected) - Number(a.rejected) || b.days - a.days)
        out.push(`  🏦 ไฟแนนซ์รอผลนาน/ไม่ผ่าน: ${p.fin.length} ราย`, ...list(p.fin.map(f => `${f.name}${f.co ? ` (${f.co})` : ''} · ${f.rejected ? 'ไม่ผ่าน ❗' : `รอ ${f.days} วัน${f.usual ? ` (${f.usual})` : ''}`}`)))
      }
      if (p.back.length) {
        p.back.sort((a, b) => a.days - b.days)
        out.push(`  📣 ลูกค้าเดิมทักกลับมา รอโทรกลับ: ${p.back.length} ราย`, ...list(p.back.map(x => `${x.name}${x.model ? ` (${x.model})` : ''} · ${x.days === 0 ? 'ทักมาเมื่อคืน/เช้านี้' : x.days === 1 ? 'ทักมาเมื่อวาน' : `ทักมา ${x.days} วันก่อน`}${x.lost ? ' · เคยเสียดีล' : ''}`)))
      }
      if (p.fresh.length) {
        p.fresh.sort((a, b) => b.days - a.days)
        out.push(`  🆕 Lead ใหม่ที่ยังไม่มีใครโทร: ${p.fresh.length} ราย`, ...list(p.fresh.map(x => `${x.name}${x.model ? ` (${x.model})` : ''} · ${x.days === 0 ? 'เข้ามาเมื่อคืน/เช้านี้' : x.days === 1 ? 'เข้ามาเมื่อวาน' : `เข้ามา ${x.days} วันก่อน`}`)))
      }
      if (p.stale.length) {
        p.stale.sort((a, b) => Number(b.hot) - Number(a.hot) || b.days - a.days)
        out.push(`  🧲 Lead ไม่ได้ติดตามเกิน ${staleDays} วัน: ${p.stale.length} ราย`, ...list(p.stale.map(s => `${s.hot ? '🔴 ' : ''}${s.name}${s.model ? ` (${s.model})` : ''} · ${s.days} วัน`)))
      }
      if (p.promo.length) {
        p.promo.sort((a, b) => (a.left ?? 99) - (b.left ?? 99))
        out.push(`  🎁 บอกโปรลูกค้า (โปรใกล้หมด/โปรใหม่): ${p.promo.length} ราย`, ...list(p.promo.map(x => `${x.name}${x.model ? ` (${x.model})` : ''} · ${x.lost ? `🔁 ${x.lost} — มีโปรใหม่ ลองทักอีกครั้ง` : x.left === null ? 'โปรใหม่' : x.left === 0 ? 'โปรหมดวันนี้' : `โปรหมดใน ${x.left} วัน`}`)))
      }
      if (p.fu.length) out.push(`  📞 Follow-up วันนี้/เลยกำหนด: ${p.fu.length} ราย`, ...list(p.fu.map(f => `${f.time ? f.time + ' ' : ''}${f.name}${f.late ? ' ⚠️ เลยกำหนด' : ''}${f.note ? ` — ${f.note}` : ''}`)))
      if (p.income.length) out.push(`  💰 ส่งมอบแล้วยังไม่กรอกรายได้: ${p.income.length} คัน`, ...list(p.income.map(i => `${i.name}${i.model ? ` (${i.model})` : ''}`)))
      if (p.stuck.length) {
        p.stuck.sort((a, b) => b.days - a.days)
        out.push(`  ⏳ ใบจองค้างเกิน ${STUCK_BOOKING_DAYS} วัน: ${p.stuck.length} ใบ`, ...list(p.stuck.map(b => `${b.name} · ${b.status} · ${b.days} วัน${b.risk ? ' ⚠️ เสี่ยงถอน' : ''}`)))
      }
      return { name: n, text: out.join('\n'), focus: focusLines(p) }
    })
}

// "เริ่มจาก 3 อย่างนี้ก่อน" — ลำดับเดียวกับการ์ดในหน้า "งานของฉันวันนี้" (topPriorities ใน src/utils/myDay.js):
// ส่งมอบวันนี้ > ลูกค้า Hot ที่เงียบ > นัดเลยกำหนด > ไฟแนนซ์ไม่ผ่าน > รถพร้อมส่งยังไม่นัด > ทดลองขับวันนี้ > ที่เหลือ
export function focusLines(p, limit = 3) {
  const out = []
  const push = (score, text, who) => out.push({ score, text, who })
  ;(p.booth || []).forEach(x => push(97, `ไปเวรบูธ ${x.title}${x.venue ? ` @ ${x.venue}` : ''}${x.time ? ` ${x.time}` : ''}`, '__booth:' + x.title))
  p.deliver.filter(d => !d.inDays).forEach(d => push(95, `ส่งมอบรถ ${d.name}${d.time ? ` เวลา ${d.time}` : ''} วันนี้`, d.name))
  ;(p.back || []).forEach(x => push(96 - Math.min(4, x.days * 2), `โทรกลับ ${x.name} (ลูกค้าเดิมทักมาอีกครั้ง${x.days === 0 ? '' : x.days === 1 ? ' เมื่อวาน' : ` ${x.days} วันก่อน`})`, x.name))
  ;(p.fresh || []).forEach(x => push(90 + Math.min(5, x.days), `โทรหา Lead ใหม่ ${x.name} (${x.days === 0 ? 'เข้ามาเมื่อคืน' : x.days === 1 ? 'เข้ามาเมื่อวาน' : `เข้ามา ${x.days} วันก่อน`} ยังไม่มีใครโทร)`, x.name))
  p.stale.filter(s => s.hot).forEach(s => push(85 + Math.min(10, s.days), `ทักลูกค้า Hot ${s.name} (เงียบมา ${s.days} วัน)`, s.name))
  p.fu.forEach(f => push(f.late ? 82 : 78, `ติดต่อ ${f.name}${f.late ? ' (เลยกำหนดแล้ว)' : f.time ? ` เวลา ${f.time}` : ' ตามนัดวันนี้'}`, f.name))
  p.fin.forEach(f => push(f.rejected ? 76 : 60 + Math.min(10, f.days), f.rejected ? `หาไฟแนนซ์ใหม่ให้ ${f.name}` : `ตามผลไฟแนนซ์ ${f.name} (รอ ${f.days} วัน)`, f.name))
  p.unsched.forEach(d => push(d.missed ? 74 : 68, `โทรนัดวันส่งมอบ ${d.name}`, d.name))
  p.td.forEach(t => push(70, `ทดลองขับ ${t.name}${t.time ? ` เวลา ${t.time}` : ''}`, t.name))
  ;(p.line || []).forEach(x => push(88, `ตอบ LINE ${x.name} (ทักมายังไม่มีใครตอบ)`, x.name))
  ;(p.appt || []).forEach(a => push(71, `รับลูกค้านัดเข้าโชว์รูม ${a.name}${a.time ? ` เวลา ${a.time}` : ''}`, a.name))
  p.stale.filter(s => !s.hot).forEach(s => push(40 + Math.min(10, s.days), `ทักลูกค้าที่เงียบไป ${s.name} (${s.days} วัน)`, s.name))
  ;(p.promo || []).forEach(x => push(x.left !== null && x.left <= 2 ? 72 : 48, `บอกโปร ${x.name}${x.left === null ? ' (โปรใหม่)' : x.left === 0 ? ' (โปรหมดวันนี้)' : ` (โปรหมดใน ${x.left} วัน)`}`, x.name))
  ;(p.tip || []).forEach(x => push(57, `ขอยอดปิดบัญชีรถเก่าใหม่ ${x.name} (${payoffLeftText(x.left)})`, x.name))
  ;(p.tiw || []).forEach(x => push(58, `ให้ราคารถเทิร์น ${x.name} (รอ ${x.days} วัน)`, x.name))
  ;(p.bday || []).forEach(x => push(40, `อวยพรวันเกิด ${x.name}`, x.name))
  ;(p.risk || []).filter(x => x.left >= 0 && x.left <= 3).forEach(x => push(90, `นัดรับรถให้ทันแคมเปญ ${x.name} (${x.why})`, x.name))
  ;(p.svc || []).filter(v => v.when === 'today').forEach(v => push(v.upgrade ? 72 : 55, `แวะทัก ${v.name} ที่ศูนย์${v.time ? ` ${v.time}` : ''} (${serviceVisitTip(v)})`, v.name))
  ;(p.dbook || []).forEach(r => push(92, `ทำใบจอง ${r.name} — ${r.slip ? 'ส่งสลิปแล้ว' : 'ไฟแนนซ์ผ่านแล้ว'}`, r.name))
  ;(p.fnew || []).forEach(x => push(84, `เปิดใบยื่นไฟแนนซ์ ${x.name} — เอกสารครบแล้ว`, x.name))
  ;(p.fready || []).forEach(x => push(x.days >= 2 ? 88 : 82, `ส่งไฟแนนซ์ ${x.name}${x.bank ? ` (${x.bank})` : ''} — เอกสารครบแล้ว`, x.name))
  ;(p.fdocs || []).forEach(x => push(62, `ตามเอกสารไฟแนนซ์ ${x.name} (ขาด ${x.missing.length} อย่าง)`, x.name))
  ;(p.finok || []).forEach(x => push(93, `นัดเซ็นใบจอง ${x.name} (ไฟแนนซ์${x.bank ? ' ' + x.bank : ''}ผ่านแล้ว)`, x.name))
  ;(p.disc || []).forEach(x => push(84, `ออกใบเสนอราคาให้ ${x.name} พร้อมส่วนลดที่อนุมัติแล้ว ฿${x.discount.toLocaleString('en-US')}`, x.name))
  ;(p.tdqa || []).forEach(x => push(86, `ส่งใบเสนอให้ ${x.name} (ลูกค้าขอเองในลิงก์นัด)`, x.name))
  ;(p.tqask || []).forEach(x => push(87, `ตอบคำถาม ${x.name} — "${x.text.slice(0, 40)}"`, x.name))
  ;(p.dwish || []).forEach(x => push(86, `โทรยืนยันวันรับรถกับ ${x.name} — ลูกค้าเลือก ${x.when}`, x.name))
  ;(p.qview || []).forEach(x => push(x.act && x.act !== 'think' ? 89 : x.act ? 60 : 79, x.act && x.act !== 'think' ? `โทรหา ${x.name} — กด "${SHARE_REPLIES[x.act].say}" ในใบเสนอราคา` : x.act ? `ถาม ${x.name} ว่าติดเรื่องอะไร — กด "ขอคิดดูก่อน" ในใบเสนอ` : `โทรหา ${x.name} — เพิ่งเปิดดูใบเสนอราคา${x.car ? ' ' + x.car : ''}`, x.name))
  ;(p.docq || []).forEach(x => push(x.left === 0 ? 70 : 55, `กดบันทึกเอกสาร ${x.title}${x.name ? ` (${x.name})` : ''} — ${x.code ? `พิมพ์ "บันทึกเอกสาร ${x.code}"` : 'เปิดในแอป หน้า 📥 โยนเอกสารให้ AI'}`, x.name || x.title))
  ;(p.rivq || []).forEach(x => push(64, `ส่งใบเสนอราคาสู้ให้ ${x.name}${x.model ? ` (${x.model})` : ''} — กำลังเทียบกับ${x.dealer || 'ร้านอื่น'}`, x.name))
  ;(p.hotq || []).forEach(x => push(62, `ส่งใบเสนอราคาให้ ${x.name}${x.model ? ` (${x.model})` : ''} — ลูกค้า Hot ยังไม่เห็นตัวเลข`, x.name))
  ;(p.tdq || []).forEach(x => push(x.result === 'interested' ? 80 : 66, `ออกใบเสนอราคาให้ ${x.name}${x.model ? ` (${x.model})` : ''} — ทดลองขับแล้วสนใจ`, x.name))
  ;(p.quote || []).forEach(q => push(q.why === 'book' ? 87 : q.why === 'expiring' ? 73 : q.why === 'promo' ? 75 : 50, q.why === 'book' ? `ทำใบจอง ${q.name} (ตกลงตามใบเสนอราคาแล้ว)` : q.why === 'expiring' ? `โทรชวน ${q.name} จองก่อนใบเสนอราคาหมดอายุ` : q.why === 'promo' ? `โทรชวน ${q.name} จองก่อนแคมเปญหมด${q.pleft === 0 ? 'วันนี้' : ` (อีก ${q.pleft} วัน)`}` : q.why === 'expired' ? `ต่ออายุ/ถามผลใบเสนอราคา ${q.name} (หมดอายุแล้ว ${q.ago} วัน)` : `ตามผลใบเสนอราคา ${q.name} (ส่งไป ${q.days} วัน)`, q.name))
  p.income.forEach(i => push(45, `กรอกรายได้ ${i.name}`, i.name))
  p.stuck.forEach(b => push(30, `เคลียร์ใบจอง ${b.name} (ค้าง ${b.days} วัน)`, b.name))
  const seen = new Set()
  // คนเดียวกันขึ้นแค่ครั้งเดียว (เช่น ลูกค้า Hot ที่มีนัดเลยกำหนดด้วย)
  return out.sort((a, b) => b.score - a.score).filter(x => !seen.has(x.who) && seen.add(x.who)).map(x => x.text).slice(0, limit)
}

// (v1.0.1009) งานฝ่ายการเงินที่ค้าง — ตรรกะอยู่ที่ src/utils/financeQueue.js (หน้าภาพรวมการเงินใช้ตัวเดียวกัน)
// (v1.0.2080) 09:00: ใบยื่นไฟแนนซ์ที่ยังรอผลแต่เอกสารยังไม่ครบ — นานสุดก่อน · ชื่อต้น + ขาดกี่อย่าง + ยื่นมากี่วัน
export function finDocsMorningLines(apps, today, max = 6) {
  const list = finDocsPending(apps).sort((x, y) => String(x.a.submittedDate || '9').localeCompare(String(y.a.submittedDate || '9')))
  if (!list.length) return []
  const days = d => { const t = Date.parse(String(d || '').slice(0, 10)), n = Date.parse(today); return Number.isFinite(t) && Number.isFinite(n) ? Math.max(0, Math.round((n - t) / 86400000)) : null }
  const first = n => String(n || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  const rows = list.slice(0, max).map(({ a, pg }) => { const d = days(a.submittedDate); return `  • ${first(a.custName)} ขาด ${pg.missing.length} อย่าง (${pg.missing.slice(0, 2).join(', ')}${pg.missing.length > 2 ? ' …' : ''})${d ? ` · ยื่นมา ${d} วัน` : ''}` })
  return [`📄 เอกสารไฟแนนซ์ยังไม่ครบ ${list.length} ราย`, ...rows, ...(list.length > max ? [`  …อีก ${list.length - max} ราย`] : []), `  💡 ได้เอกสารแล้วพิมพ์ใน LINE: "${first(list[0].a.custName)}ได้บัตรประชาชนแล้ว" / "เอกสาร${first(list[0].a.custName)}ครบแล้ว"`]
}

// (v1.0.2105) 09:00: ใบยื่นไฟแนนซ์ที่ส่งแล้วแต่ยังไม่มีผลเกิน N วัน → โทรตามแบงก์ (นานสุดก่อน)
export function finWaitMorningLines(apps, today, minDays = 5, max = 6) {
  const n0 = Date.parse(today)
  const first = n => String(n || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0]
  const list = (apps || []).filter(a => a && !a.deleted && ['submitted', 'pending'].includes(a.status))
    .map(a => { const t = Date.parse(String(a.submittedDate || '').slice(0, 10)); return { a, d: Number.isFinite(t) && Number.isFinite(n0) ? Math.round((n0 - t) / 86400000) : null } })
    .filter(x => x.d != null && x.d >= minDays).sort((x, y) => y.d - x.d)
  if (!list.length) return []
  return [`⏳ ไฟแนนซ์รอผลเกิน ${minDays} วัน ${list.length} ราย — โทรตามแบงก์`, ...list.slice(0, max).map(({ a, d }) => `  • ${first(a.custName)}${a.bank ? ` (${a.bank})` : ''} · ${d} วัน`),
    ...(list.length > max ? [`  …อีก ${list.length - max} ราย`] : []), `  💡 ผลออกแล้วพิมพ์: "${first(list[0].a.custName)}ไฟแนนซ์ผ่านแล้ว" / "…ไม่ผ่าน"`]
}

export function financeQueueLine(bookings = [], today) {
  const q = financeQueue(bookings, today)
  if (!q.total) return null
  const parts = []
  if (q.verify.length) parts.push(`รอยืนยันยอดโอน ${q.verify.length} ใบ${q.oldestDays > 0 ? ` (นานสุด ${q.oldestDays} วัน)` : ''}`)
  if (q.refund.length) parts.push(`รอคืนเงินจอง ${q.refund.length} ใบ${q.refundAmt ? ` ${fmtBaht(q.refundAmt)}` : ''}${q.noDocs ? ` (ยังไม่ส่งเอกสาร ${q.noDocs})` : ''}`)
  return `💸 งานการเงินค้าง: ${parts.join(' · ')}`
}


export function buildMorningReminder(data, opts) {
  const { today } = opts
  const sections = buildMorningSections(data, opts).map(s => s.text)
  const finLine = [financeQueueLine(data.bookings, today), finPayMorningLine(data.bookings, today), data.billLine, data.floorLine].filter(Boolean).join('\n')
  const finDocs = finDocsMorningLines(data.finApps, today)
  const finWait = finWaitMorningLines(data.finApps, today)
  const finOk = finApprovedNoBookingLines(finApprovedNoBooking(data.finApps, { bookings: data.bookings, customers: data.customers, today }))
  const tiWait = tradeInMorningLines(data.tradeIns, today)
  const svc = serviceTodayLines(data.serviceAppts, today)
  const pickup = jobsAwaitingPickupLines(data.doneJobs, today)
  const dueLine = serviceDueMorningLine(data.dueReminders, today, { appUrl: opts.appUrl || '' })
  const insLine = insMorningLine(data.insPolicies, today, { appUrl: opts.appUrl || '' })
  const office = officeDigestLines({ today, threads: data.lineThreads, pdis: data.pdis, complaints: data.complaints, leaves: data.leaves }, { appUrl: opts.appUrl || '' })
  const pairs = readyPairLines(data)
  const noCar = noSupplyLines(data, today)
  const lateOrd = lateOrderLines(data, today)
  const swing = swingMorningLines(data.bookings, today)
  const prep = deliveryPrepMorningLines(data.bookings, today)
  let holLines = []
  try { holLines = holidayHeadsUp(data.holidays, today, { includeToday: true, bookings: data.bookings, drives: data.testDrives, appts: data.appointments, service: data.serviceAppts }) } catch {}
  // (v1.0.2456) 1–15 ม.ค.: รถปีเก่าที่ยังพร้อมขาย (ปีรถ < ปีนี้) — เร่งระบายก่อนลูกค้าต่อราคา
  try { const oy = oldYearStockLine(data.vehicles, today); if (oy) holLines = [...holLines, oy] } catch {}
  try { const rp = rivalPromoNewLine((data.rivalDocs || []).filter(d => d && !d.deleted), today); if (rp) holLines = [...holLines, rp] } catch {} // (v1.0.2690)
  let cmdLine = ''
  try { cmdLine = commandMorningLine(data.bookings, today, opts.appUrl || '', data.ccLogs || null) } catch {}
  try { const ph = pendingHandoffLine(data.bookings, today); if (ph) cmdLine = cmdLine ? cmdLine + '\n' + ph : ph } catch {}
  try { const nh = nextYearHolidayLine(data.holidays, today); if (nh) cmdLine = cmdLine ? cmdLine + '\n' + nh : nh } catch {} // (v1.0.3083)
  try { const tx = taxDueLine(today, new Set(data.complianceDone || [])); if (tx) cmdLine = cmdLine ? cmdLine + '\n' + tx : tx } catch {} // (v1.0.3006)
  try { const cl = claimMorningLine(data.programs, data.bookings, today); if (cl) cmdLine = cmdLine ? cmdLine + '\n' + cl : cl } catch {} // (v1.0.3402)
  try { const sl = ssoDueLine(data.ssoReg); if (sl) cmdLine = cmdLine ? cmdLine + '\n' + sl : sl } catch {} // (v1.0.3011)
  try { const pl = probationLine(data.probation); if (pl) cmdLine = cmdLine ? cmdLine + '\n' + pl : pl } catch {} // (v1.0.3015)
  try { const yl = payDueText(data.payDue); if (yl) cmdLine = cmdLine ? cmdLine + '\n' + yl : yl } catch {} // (v1.0.3025)
  if (data.debtLine) cmdLine = cmdLine ? cmdLine + '\n' + data.debtLine : data.debtLine // (v1.0.3284) ลูกหนี้ที่ควรตามวันนี้
  if (data.staffDocLine) cmdLine = cmdLine ? cmdLine + '\n' + data.staffDocLine : data.staffDocLine // (v1.0.3036)
  if (data.contractLine) cmdLine = cmdLine ? cmdLine + '\n' + data.contractLine : data.contractLine // (v1.0.3084)
  if (data.teamDayLine) cmdLine = cmdLine ? cmdLine + '\n' + data.teamDayLine : data.teamDayLine // (v1.0.3103)
  try { const ap = data.approvals || []; if (ap.length) { const l = `📥 รออนุมัติ ${ap.reduce((a, c) => a + c.n, 0)}: ${ap.map(c => `${c.icon} ${c.label} ${c.n}`).join(' · ')} (ใน LINE แตะปุ่ม รออนุมัติ แล้วแตะ ✅/❌ ได้เลย)`; cmdLine = cmdLine ? cmdLine + '\n' + l : l } } catch {}

  // (v1.0.1618) ข้อความ LINE ยาวได้ ~5,000 ตัวอักษร — ร้านที่มีเซลส์หลายคน รายชื่อรายคนยาวจนส่วนรวมทั้งร้าน
  // (เตรียมส่งมอบ / ไฟแนนซ์ / ศูนย์บริการ) ถูกตัดทิ้งท้าย → ถ้ายาวเกิน ย่อส่วนรายคนเหลือแค่หัวข้อ+จำนวน
  // (รายชื่อเต็มเซลส์ได้รับในข้อความส่วนตัวอยู่แล้ว)
  const build = secs => [
    '☀️ LAMOM ONE เตือนงานเช้านี้',
    `🗓 ${formatThaiDate(today)}`,
    '─────────────────────',
    '',
    ...(holLines.length ? [...holLines, ''] : []),
    ...(secs.length ? secs.flatMap((s, i) => i ? ['', s] : [s]) : ['✅ ไม่มีงานค้าง ขอให้ขายดีทั้งวันครับ 🎉']),
    ...(finLine ? ['', finLine] : []),
    ...(finOk.length ? ['', ...finOk] : []),
    ...(finDocs.length ? ['', ...finDocs] : []),
    ...(finWait.length ? ['', ...finWait] : []),
    ...(tiWait.length ? ['', ...tiWait] : []),
    ...(cmdLine ? ['', cmdLine] : []),
    ...(pairs.length ? ['', ...pairs] : []),
    ...(noCar.length ? ['', ...noCar] : []),
    ...(lateOrd.length ? ['', ...lateOrd] : []),
    ...(swing.length ? ['', ...swing] : []),
    ...(prep.length ? ['', ...prep] : []),
    ...(svc.length ? ['', ...svc] : []),
    ...(pickup.length ? ['', ...pickup] : []),
    ...(dueLine ? ['', dueLine] : []),
    ...(insLine ? ['', insLine] : []),
    ...(office.length ? ['', ...office] : []),
    '',
    '─────────────────────',
    '🤖 LAMOM ONE Auto Reminder',
  ].join('\n')
  let text = build(sections)
  if (text.length > 4900 && sections.length) {
    const compact = sections.map(t => t.split('\n').filter(l => !/^\s{4,}\S/.test(l)).join('\n'))
    text = build([...compact, 'ℹ️ ย่อรายชื่อรายคนไว้ (ข้อความยาวเกิน LINE) — เซลส์แต่ละคนได้รายชื่อเต็มทาง LINE ส่วนตัว'])
  }
  return clipLine(text)
}

// (v1.0.1409) 10 วันสุดท้ายของเดือน: ใบจองที่ "ลุ้น" ส่งทันเดือนนี้ (โอกาส 15–74%) ทั้งร้าน — เร่งแล้วเพิ่มยอดเดือนนี้ได้
// ชื่อต้นลูกค้า + รุ่น + % + เซลส์ (กลุ่ม LINE ทีมงาน) · ไม่มีใบลุ้น/วันสุดท้ายของเดือน = ไม่ขึ้น
export function swingMorningLines(bookings, today, max = 6) {
  const fc = deliveryForecast({ bookings: (bookings || []).filter(b => b && !b.deleted), today })
  if (fc.daysLeft > 10 || fc.daysLeft < 1) return []
  const swing = fc.items.filter(i => i.p >= 0.15 && i.p < 0.75)
  if (!swing.length) return []
  return [`🔮 ลุ้นส่งทันเดือนนี้ ${swing.length} ใบ (เหลือ ${fc.daysLeft} วัน · คาดรวม ≈ ${fc.expected} คัน)`,
    ...swing.slice(0, max).map(i => `  • ${String(i.name).split(/\s+/)[0]} (${i.car}) ${i.status} ${Math.round(i.p * 100)}% · ${i.sales}`),
    ...(swing.length > max ? [`  • …และอีก ${swing.length - max} ใบ (ดูที่หน้าใบจอง › ชิป 🔮 ลุ้นเดือนนี้)`] : [])]
}

// (v1.0.1239) รถว่างที่รุ่น+สีตรงกับลูกค้าที่จองรอ (จองก่อนได้ก่อน) — seller = เฉพาะลูกค้าของเซลส์คนนี้
export function readyPairLines(data, seller = '') {
  if (!Array.isArray(data?.vehicles)) return []
  let pairs = matchReadyCars({ bookings: data.bookings || [], vehicles: data.vehicles })
  if (seller) pairs = pairs.filter(p => normSalesName(p.booking.salesName) === normSalesName(seller))
  if (!pairs.length) return []
  return [`🔑 มีรถว่างตรงกับลูกค้าที่จองรอ ${pairs.length} คัน — ใส่เลขตัวถังในใบจองแล้วแจ้งลูกค้าได้เลย`,
    ...pairs.slice(0, 5).map(({ booking: b, vehicle: v }) => `  • ${String(b.custName || '').trim() || 'ลูกค้า'} ← ${[v.model, v.color && 'สี' + v.color].filter(Boolean).join(' ')}${v.vin ? ` (${v.vin})` : ''}${!seller && b.salesName ? ` · ${b.salesName}` : ''}`),
    ...(pairs.length > 5 ? [`  …และอีก ${pairs.length - 5} คัน ดูที่เมนูรถ › ตารางสีรถ`] : [])]
}

// (v1.0.1251) ใบสั่งรถที่เลยวันคาดว่าถึงแล้วแต่ยังไม่ถึง — ตามผู้ขาย/ไฟแนนซ์ฟลอร์แพลน · บอกจำนวนลูกค้าที่รอจากใบนั้น
export function lateOrderLines(data, today) {
  if (!Array.isArray(data?.orders)) return []
  const late = data.orders.filter(o => o && !o.deleted && ORDER_LIVE.includes(o.status) && /^\d{4}-\d{2}-\d{2}/.test(String(o.expectedDate || '')) && String(o.expectedDate).slice(0, 10) < today)
  if (!late.length) return []
  let waitBy = new Map()
  if (Array.isArray(data.vehicles) && Array.isArray(data.transit)) {
    const eta = etaForBookings({ bookings: data.bookings || [], vehicles: [...data.vehicles, ...data.transit], orders: data.orders, today })
    for (const e of eta.values()) if (e.orderId) waitBy.set(e.orderId, (waitBy.get(e.orderId) || 0) + 1)
  }
  const days = o => Math.round((Date.parse(today) - Date.parse(String(o.expectedDate).slice(0, 10))) / 864e5)
  late.sort((a, b) => days(b) - days(a))
  return [`📦 ใบสั่งรถเลยวันคาดว่าถึงแล้ว ${late.length} ใบ — ควรตามผู้ขาย/อัปเดตวันที่ในเมนูรถ › ใบสั่งรถ`,
    ...late.slice(0, 5).map(o => `  • ${[o.orderNo, [o.model, o.color && 'สี' + o.color].filter(Boolean).join(' ')].filter(Boolean).join(' — ')}${Number(o.qty) > 1 ? ` ×${o.qty}` : ''} · เลยมา ${days(o)} วัน${waitBy.get(o.id) ? ` · ลูกค้ารอ ${waitBy.get(o.id)} คน` : ''}`),
    ...(late.length > 5 ? [`  …และอีก ${late.length - 5} ใบ`] : [])]
}

// (v1.0.1246) ลูกค้าที่จองรอรถแต่ยังไม่มีรถรองรับเลย (ไม่มีทั้งรถว่าง รถกำลังขนส่ง และใบสั่งรถ — จองก่อนได้ก่อน)
// ต้องอ่านรถว่าง/ขนส่ง/ใบสั่งรถได้ครบ ไม่งั้นไม่บอก (กันบอกผิดว่าไม่มีรถ) · seller = เฉพาะลูกค้าของเซลส์คนนี้
export function noSupplyLines(data, today, seller = '') {
  if (!Array.isArray(data?.vehicles) || !Array.isArray(data?.transit) || !Array.isArray(data?.orders)) return []
  // ยังไม่ได้ใช้เมนูสต็อก/ใบสั่งรถเลย (ไม่มีรถว่าง รถขนส่ง หรือใบสั่ง) → ไม่บอก ไม่งั้นลูกค้ารอรถทุกคนจะขึ้นว่า "ไม่มีรถรองรับ" ทุกเช้า
  if (!data.vehicles.length && !data.transit.length && !data.orders.length) return []
  const eta = etaForBookings({ bookings: data.bookings || [], vehicles: [...data.vehicles, ...data.transit], orders: data.orders, today })
  const age = b => { const d = String(b.bookingDate || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? Math.max(0, Math.round((Date.parse(today) - Date.parse(d)) / 864e5)) : null }
  let rows = (data.bookings || []).filter(b => b && !b.deleted && needsBooking(b) && eta.get(b.id)?.kind === 'none')
  if (seller) rows = rows.filter(b => normSalesName(b.salesName) === normSalesName(seller))
  if (!rows.length) return []
  rows = rows.map(b => ({ b, days: age(b) })).sort((x, y) => (y.days ?? -1) - (x.days ?? -1))
  const oldest = rows[0].days
  return [`🚨 ลูกค้าจองรอรถแต่ยังไม่มีรถรองรับ ${rows.length} คน${oldest ? ` (รอนานสุด ${oldest} วัน)` : ''} — ไม่มีทั้งรถว่าง รถกำลังมา และใบสั่งรถ ควรสั่งรถหรือคุยกับลูกค้าเรื่องเปลี่ยนสี`,
    ...rows.slice(0, 5).map(({ b, days }) => `  • ${String(b.custName || '').trim() || 'ลูกค้า'} — ${[b.model, (b.colorOut || b.color) && 'สี' + (b.colorOut || b.color)].filter(Boolean).join(' ')}${days != null ? ` · รอ ${days} วัน` : ''}${!seller && b.salesName ? ` · ${b.salesName}` : ''}`),
    ...(rows.length > 5 ? [`  …และอีก ${rows.length - 5} คน ดูที่เมนูรถ › ตารางสีรถ`] : [])]
}

// LINE รับข้อความได้ไม่เกิน 5,000 ตัวอักษร — ตัดท้ายแทนที่จะส่งไม่ออกทั้งข้อความ
// (v1.0.1844) ข้อความตอบกลับยาวเกิน 5,000 ตัวอักษร LINE จะปฏิเสธทั้งข้อความ (ผู้ใช้ไม่ได้อะไรเลย)
// → แบ่งตามบรรทัดเป็นหลายข้อความ (reply ส่งได้ 5 ข้อความ ไม่นับโควตา) เกินนั้นตัดท้าย
export function splitLineText(text, max = 4900, maxParts = 5) {
  const t = String(text || '')
  if (t.length <= max) return [t]
  const parts = []; let cur = ''
  for (const ln of t.split('\n')) {
    const piece = ln.length > max ? ln.slice(0, max) : ln
    if (cur && cur.length + 1 + piece.length > max) { parts.push(cur); cur = piece } else cur = cur ? cur + '\n' + piece : piece
  }
  if (cur) parts.push(cur)
  if (parts.length <= maxParts) return parts
  const out = parts.slice(0, maxParts)
  out[maxParts - 1] = clipLine(out[maxParts - 1].slice(0, max - 60) + '\n…(ตัดข้อความ ดูต่อในแอป)')
  return out
}
// (v1.0.1846) ปุ่มกดตอบ (Quick Reply) ใต้ข้อความที่มีรหัสอนุมัติ — เจ้าของแตะ ✅/❌ แทนพิมพ์ (สูงสุด 6 รหัส = 12 ปุ่ม)
export function approvalCodesIn(text = '') {
  return [...new Set([...String(text).matchAll(/อนุมัติ ([a-z0-9]{4,8}) \/ ไม่อนุมัติ \1/g)].map(m => m[1]))].slice(0, 6)
}
// (v1.0.1886) มีหัวข้อ "ทดลองขับแล้วยังไม่บันทึกผล" ในข้อความ → เพิ่มปุ่ม "ลองขับค้างผล" (ตอบรายชื่อ + วิธีบันทึกทาง LINE)
export function withTdQuick(text, quick = []) {
  return /ทดลองขับแล้วยังไม่บันทึกผล/.test(String(text || '')) ? [...quick, 'ลองขับค้างผล'] : quick
}
export const REPORT_QUICK = { seller: ['งาน', 'พรุ่งนี้', 'ยอด', 'คำขอของฉัน'], morning: ['ตารางวันนี้', 'งานด่วน', 'สถานะ', 'ใครขายดีสุด'], evening: ['รออนุมัติ', 'ตารางพรุ่งนี้', 'คาดการณ์เดือนนี้', 'ใครขายดีสุด'] }
// (v1.0.1871) MSG_SPLIT ในข้อความ = แยกเป็นอีกกล่องข้อความ (เช่น ข้อความให้กดค้างคัดลอกส่งลูกค้า) · รวมไม่เกิน 5 กล่อง
export const MSG_SPLIT = '\n\u2063\n'
// (v1.0.2979) "บันทึกเอกสาร abcde ของ 081…" ในคำตอบเพิ่มลีด → ปุ่มใส่แฟ้มแตะเดียว
export const waitDocQuick = t => (/^✅ เพิ่มลีดแล้ว/.test(String(t || '')) ? [...String(t).matchAll(/^บันทึกเอกสาร [a-z2-9]{5} ของ .{2,60}$/gm)].map((m, i) => ({ label: i ? `📎 ใส่แฟ้มใบที่ ${i + 1}` : '📎 ใส่แฟ้มเลย', text: m[0] })) : [])
export function lineMessages(text, { quick = false, quickTexts = [], quickItems = [] } = {}) {
  const chunks = String(text ?? '').split(MSG_SPLIT).map(x => x.trim()).filter(Boolean)
  const msgs = (chunks.length > 1 ? chunks.flatMap(c => splitLineText(c)).slice(0, 5) : splitLineText(text)).map(t => ({ type: 'text', text: t }))
  const codes = quick ? approvalCodesIn(text) : []
  const items = [
    ...codes.flatMap(c => [
      { type: 'action', action: { type: 'message', label: `✅ อนุมัติ ${c}`, text: `อนุมัติ ${c}` } },
      { type: 'action', action: { type: 'message', label: `❌ ไม่อนุมัติ ${c}`, text: `ไม่อนุมัติ ${c}` } },
    ]),
    ...[...new Set(quickTexts)].map(t => ({ type: 'action', action: { type: 'message', label: String(t).slice(0, 20), text: String(t) } })),
    ...(quickItems || []).filter(q => q && q.text).map(q => ({ type: 'action', action: { type: 'message', label: String(q.label || q.text).slice(0, 20), text: String(q.text) } })),
  ].slice(0, 13)
  if (items.length) msgs[msgs.length - 1].quickReply = { items }
  return msgs
}
// (v1.0.1865) ทดลองขับวันนี้ + ผลที่บันทึกแล้ว (สนใจ/จอง/ไม่มา) และที่ยังไม่บันทึก
// (v1.0.1897) 📄 ใบเสนอราคาวันนี้: ออกใหม่ · ลูกค้าตกลง · ไม่เอา (เหตุผลที่เจอบ่อย) — ไม่มีอะไรเลย = ไม่ใส่บรรทัด
// (v1.0.1919) เจ้าของเห็นภาพรวม: ทดลองขับแล้วสนใจ (10 วัน) แต่ยังไม่มีใบเสนอราคา — แยกรายเซลส์
// (v1.0.2496) ลูกค้ามาโชว์รูมวันนี้ (มาถึง/เสร็จ) แต่ยังไม่มีใบเสนอราคาใน 30 วัน → กลับบ้านมือเปล่า ควรส่งใบตามไป
// (v1.0.2619) 18:00 นัดพรุ่งนี้ (ทดลองขับ + โชว์รูม) ลูกค้ายืนยันในลิงก์กี่ราย ขอเลื่อน/ให้โทร กี่ราย ยังไม่ได้ส่งลิงก์กี่ราย
export function apptTomorrowLine(testDrives = [], appointments = [], today = '') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null
  const tmr = new Date(Date.parse(today + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10)
  const rows = [...(testDrives || []), ...(appointments || []).map(apptAsTd)].filter(t => t && !t.deleted && String(t.date || '').slice(0, 10) === tmr && ['scheduled', 'confirmed', ''].includes(String(t.status || '')))
  if (!rows.length) return null
  const ok = rows.filter(t => t.custConfirmedAt && !pendingWish(t)).length
  const mv = rows.filter(t => pendingWish(t) || t.tdCallAt).length
  const nolink = rows.filter(t => !t.shareToken).length
  const bits = [ok ? `ยืนยันแล้ว ${ok}` : '', mv ? `⚠️ ขอเลื่อน/ให้โทร ${mv}` : '', nolink ? `ยังไม่ได้ส่งลิงก์ยืนยัน ${nolink}` : ''].filter(Boolean)
  return `  • 📅 นัดพรุ่งนี้ ${rows.length} ราย${bits.length ? ` — ${bits.join(' · ')}` : ''}`
}
// (v1.0.2678) 📥 วันนี้ทีมใช้ AI อ่านเอกสาร/เสียงคุยกี่ฉบับ บันทึกแล้วกี่ฉบับ (ไม่มี = ไม่ใส่บรรทัด)
export function aiDocDayLine(docs = [], today = '') {
  const bkk = t => { const ms = Date.parse(t || ''); return Number.isFinite(ms) ? new Date(ms + 7 * 36e5).toISOString().slice(0, 10) : '' }
  const day = (docs || []).filter(d => d && !d.deleted && bkk(d.createdAt) === today)
  if (!day.length) return null
  const voice = day.filter(d => d.kind === 'audio').length
  const chat = day.filter(d => d.category === 'chat_capture' && d.kind !== 'audio').length
  const cust = day.filter(d => ['customer_doc', 'finance_result', 'payment_slip', 'rival_quote', 'own_quote', 'trade_in', 'insurance_policy', 'booking_form', 'testdrive_form'].includes(d.category)).length
  const dlv = day.filter(d => ['delivery_form', 'delivery_plan'].includes(d.category)).length, svy = day.filter(d => d.category === 'csat_form').length // (v1.0.2739)
  const saved = day.filter(d => d.status === 'saved').length
  const parts = [voice ? `🎙 เสียงคุย ${voice}` : '', chat ? `💬 แชต ${chat}` : '', cust ? `🪪 เอกสารลูกค้า ${cust}` : '', dlv ? `📦 ส่งมอบ ${dlv}` : '', svy ? `⭐ แบบประเมิน ${svy}` : ''].filter(Boolean).join(' · ')
  return `  • 📥 ให้ AI อ่านวันนี้: ${day.length} ฉบับ${parts ? ` (${parts})` : ''} · บันทึกแล้ว ${saved}${day.length - saved > 0 ? ` · ยังไม่บันทึก ${day.length - saved}` : ''}`
}

export function visitNoQuoteLine(appointments = [], quotes = [], today = '') {
  if (!today) return null
  const qs = (quotes || []).filter(q => q && !q.deleted)
  const list = (appointments || []).filter(a => a && !a.deleted && String(a.date || '').slice(0, 10) === today && ['arrived', 'done'].includes(a.status))
    .filter(a => !hasRecentQuote({ customerId: a.customerId, phone: a.phone, customerName: a.custName }, qs, today))
  if (!list.length) return null
  const names = list.slice(0, 5).map(a => `${String(a.custName || 'ลูกค้า').trim()}${a.salesperson ? `/${String(a.salesperson).trim().split(/\s+/)[0]}` : ''}`)
  return `  • 🏪 มาโชว์รูมวันนี้ ยังไม่มีใบเสนอราคา: ${list.length} ราย (${names.join(', ')}${list.length > 5 ? ' …' : ''}) — ส่งใบตามไปคืนนี้`
}
export function tdNoQuoteLine(drives = [], quotes = [], bookings = [], customers = [], today = '') {
  let list = []
  try { list = tdNeedQuote((drives || []).filter(t => t && !t.deleted), (quotes || []).filter(q => q && !q.deleted), today, { customers: customers || [], bookings: (bookings || []).filter(b => b && !b.deleted) }) } catch { return null }
  if (!list.length) return null
  const by = {}
  list.forEach(x => { const k = String(x.staff || '').trim() || 'ไม่ระบุ'; by[k] = (by[k] || 0) + 1 })
  return `  • 🧾 ทดลองขับแล้วสนใจ ยังไม่มีใบเสนอราคา: ${list.length} ราย (${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')})`
}
// (v1.0.2583) 18:00: วันนี้ลูกค้าเปิดลิงก์ใบเสนอกี่ราย กดอะไรบ้าง (ยังไม่จอง) — ให้เจ้าของเห็นว่าลูกค้าสนใจแค่ไหน
// (v1.0.2611) Monday: คะแนนความพึงพอใจสัปดาห์ที่แล้ว (เฉลี่ย + ตามเซลส์)
export function ratingWeekLine(rows = [], range = null) {
  const [a, z] = Array.isArray(range) ? range : []
  if (!a || !z) return null
  const wk = (rows || []).filter(r => r && !r.deleted && String(r.date || '').slice(0, 10) >= a && String(r.date || '').slice(0, 10) <= z && Number(r.csat) >= 1 && Number(r.csat) <= 5)
  if (!wk.length) return null
  const avg = wk.reduce((a, r) => a + Number(r.csat), 0) / wk.length
  const low = wk.filter(r => Number(r.csat) <= 3).length
  const bs = csatBySeller(wk)
  return `⭐ ความพึงพอใจหลังรับรถสัปดาห์ที่แล้ว: ${wk.length} คน เฉลี่ย ${avg.toFixed(1)}/5${low ? ` · ≤3 ดาว ${low} คน` : ''}${bs.length > 1 ? ` · ${bs.slice(0, 4).map(x => `${String(x.name).split(/\s+/)[0]} ${x.avg.toFixed(1)}`).join(', ')}` : ''}`
}
// (v1.0.2589) ลูกค้าให้คะแนนหลังรับรถวันนี้ (หน้าติดตามรถ) — ≤3 ดาวบอกชื่อ ให้โทรตาม
export function ratingDayLine(rows = [], today = '') {
  const got = (rows || []).filter(b => b && !b.deleted && Number(b.rated?.score) >= 1 && toBangkokDate(b.rated.at) === today)
  if (!got.length) return null
  const avg = got.reduce((a, b) => a + Number(b.rated.score), 0) / got.length
  const low = got.filter(b => Number(b.rated.score) <= 3)
  return `  • ⭐ ลูกค้าให้คะแนนหลังรับรถวันนี้: ${got.length} ราย เฉลี่ย ${avg.toFixed(1)}/5${low.length ? ` · ⚠️ ต่ำ: ${low.slice(0, 3).map(b => `${String(b.custName || 'ลูกค้า').slice(0, 30)} ${b.rated.score}/5${b.salesName ? ` (${String(b.salesName).split(/\s+/)[0]})` : ''}`).join(', ')}${low.length > 3 ? ` +${low.length - 3}` : ''} — โทรถามแก้ไขด่วน` : ''}`
}
export function quoteLinkDayLine(rows = [], today = '') {
  const live = (rows || []).filter(q => q && !q.deleted)
  const opened = live.filter(q => toBangkokDate(q.shareLastViewAt) === today).length
  const cnt = {}
  live.filter(q => q.shareReply?.act && SHARE_REPLIES[q.shareReply.act] && toBangkokDate(q.shareReply.at) === today).forEach(q => { cnt[q.shareReply.act] = (cnt[q.shareReply.act] || 0) + 1 })
  const said = Object.keys(SHARE_REPLIES).filter(k => cnt[k]).map(k => `${SHARE_REPLIES[k].say} ${cnt[k]}`).join(', ')
  if (!opened && !said) return null
  return `  • 🔗 ลูกค้าเปิดลิงก์ใบเสนอวันนี้: ${opened} ราย${said ? ` · กด ${said}` : ''}`
}
export function quoteDayLine(rows = [], today = '') {
  const live = (rows || []).filter(q => q && !q.deleted)
  const fresh = live.filter(q => String(q.createdDate || '').slice(0, 10) === today).length
  const acc = live.filter(q => q.status === 'accepted' && toBangkokDate(q.acceptedAt) === today).length
  const rej = live.filter(q => q.status === 'rejected' && String(q.rejectedAt || '').slice(0, 10) === today)
  if (!fresh && !acc && !rej.length) return null
  const why = {}
  rej.forEach(q => { const k = q.rejectReason || 'อื่นๆ'; why[k] = (why[k] || 0) + 1 })
  const whyTxt = Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')
  return `  • 📄 ใบเสนอราคาวันนี้: ออกใหม่ ${fresh} · ลูกค้าตกลง ${acc}${rej.length ? ` · ไม่เอา ${rej.length} (${whyTxt})` : ''}`
}
export function tdTodayLine(rows = [], today = '', n = 0) {
  const day = (rows || []).filter(t => t && !t.deleted && String(t.date || '').slice(0, 10) === today && t.status !== 'cancelled')
  const cnt = k => day.filter(k).length
  const parts = [
    [cnt(t => t.result === 'booked'), '📝 จอง'], [cnt(t => t.result === 'interested'), '🔥 สนใจมาก'], [cnt(t => t.result === 'maybe'), '🤔 อาจจะ'],
    [cnt(t => t.status === 'no_show'), '👻 ไม่มา'], [cnt(t => !t.result && ['scheduled', 'confirmed', 'in_progress', undefined, ''].includes(t.status)), '⏳ ยังไม่บันทึกผล'],
  ].filter(([c]) => c).map(([c, l]) => `${l} ${c}`)
  return `  • ทดลองขับวันนี้: ${n} ราย${n && parts.length ? ` (${parts.join(' · ')})` : ''}`
}
function clipLine(text) {
  return text.length > 4900 ? text.slice(0, 4850) + '\n…(ตัดข้อความ ดูต่อในแอป)' : text
}

// ข้อความส่วนตัวของเซลส์ 1 คน (ส่วนของตัวเองจาก buildMorningSections)
// appUrl = origin ของแอป (env.ALLOWED_ORIGIN) — ใส่ลิงก์เปิดหน้า "งานของฉันวันนี้" ที่กดทำงานได้ทันที
// goal = { done, target } เป้าส่งมอบเดือนนี้ของเซลส์คนนี้ (ตั้งที่หน้ารายได้รายเซลส์) — ไม่มีเป้าไม่แสดง
export function buildPersonalReminder(section, today, appUrl = '', goal = null) {
  return clipLine([
    '☀️ งานค้างของคุณเช้านี้',
    `🗓 ${formatThaiDate(today)}`,
    goal?.target ? `🎯 เป้าเดือนนี้: ส่งมอบแล้ว ${goal.done}/${goal.target} คัน${goal.done >= goal.target ? ' ถึงเป้าแล้ว! 🎉' : ` (เหลือ ${goal.target - goal.done} คัน)`}` : null,
    goal?.bonus?.length ? goal.bonus.join('\n') : null,
    goal?.forecast?.length ? goal.forecast.join('\n') : null,
    '',
    section.focus?.length ? ['⭐ เริ่มจาก ' + section.focus.length + ' อย่างนี้ก่อน:', ...section.focus.map((f, i) => `  ${i + 1}. ${f}`), ''].join('\n') : null,
    section.text,
    '',
    // (v1.0.2065) ตัวอย่างแบบพูดที่ทำทุกอย่างในข้อความเดียว + โทรหลายคนพิมพ์บรรทัดละคน
    '💡 โทรเสร็จพิมพ์ "โทรแล้ว สมชาย สนใจ S07 นัดพรุ่งนี้ บ่าย 2" · ไม่ติดพิมพ์ "สมชายไม่รับสาย" · โทรหลายคน พิมพ์บรรทัดละคนในข้อความเดียว',
    appUrl ? `👉 กดทำงานได้ที่: ${String(appUrl).replace(/\/+$/, '')}/crm/my-day` : 'เปิดแอป LAMOM ONE เพื่อจัดการได้เลยครับ 💪',
    // (v1.0.2213) เปิดคิวโทรในแอปได้เลย (โทร → เลือกผล → คนถัดไป)
    appUrl ? `📞 โทรไล่ทีละคน: ${String(appUrl).split(',')[0].trim().replace(/\/+$/, '')}/crm/my-day?callq=1` : null,
  ].filter(l => l !== null).join('\n'))
}

// เป้ารายเซลส์: sales_targets/{YYYY-MM} = { targets: { ชื่อ: คัน } } (ดู src/utils/salesTargets.js)
async function readSalesGoals(env, accessToken, month) {
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/sales_targets/${month}`, { headers: { Authorization: `Bearer ${accessToken}` } })
    if (!res.ok) return {}
    const doc = await res.json()
    return doc.fields?.targets ? decodeFsValue(doc.fields.targets) || {} : {}
  } catch { return {} }
}
// (v1.0.990) เงินรางวัลพิเศษเดือนนี้ของเซลส์คนนี้ (หน้าโปร & เงินพิเศษ → รางวัล "เซลส์ทุกคน"/"เฉพาะคน") → ข้อความสั้นๆ
export function sellerBonus(data, name, today) {
  try {
    const progs = (data.programs || []).filter(r => r && !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id }))
      .filter(p => p.type === 'bonus' && p.bonusFor !== 'team' && p.bonusFor !== 'manager')
    if (!progs.length || !name) return []
    const baht = n => '฿' + Math.round(n || 0).toLocaleString('en-US')
    return myBonusProgress(programEarnings(progs, data.bookings || [], { month: today.slice(0, 7), staff: [name] }), name)
      .slice(0, 3)
      .map(({ p, row }) => `🏆 ${p.title || 'รางวัลพิเศษ'}: ${row.units}${row.target ? `/${row.target}` : ''} คัน · ${row.earned ? `ได้แล้ว ${baht(row.earned)} 🎉` : row.target ? `อีก ${row.left} คัน ได้ ${baht(p.amount)}` : `คันละ ${baht(p.amount)}`}`)
  } catch { return [] }
}

export function sellerGoal(data, goals, name, today) {
  const key = normSalesName(name)
  const entry = Object.entries(goals || {}).find(([n]) => normSalesName(n) === key)
  const target = entry ? Number(entry[1]) || 0 : 0
  const bonus = sellerBonus(data, name, today)
  if (!target) return bonus.length ? { done: 0, target: 0, bonus } : null
  const month = today.slice(0, 7)
  const done = (data.bookings || []).filter(b => b && !b.deleted && DELIVERED_STATUSES.includes(b.status)
    && (b.cutDate || b.actualDeliveryDate || '').startsWith(month) && normSalesName(b.salesName) === key).length
  return bonus.length ? { done, target, bonus } : { done, target }
}

// (v1.0.1396) เช้า 09:00 บอกเซลส์ว่าเดือนนี้คาดส่งได้กี่คัน + 3 ใบที่ลุ้นได้ (สูตรเดียวกับหน้าคาดการณ์ส่งมอบ) — ไม่มีใบค้าง/วันสุดท้ายของเดือน = ไม่บอก
export function sellerForecastLines(bookings, name, today, max = 3) {
  const key = normSalesName(name)
  if (!key) return []
  const mine = (bookings || []).filter(b => b && !b.deleted && normSalesName(b.salesName) === key)
  const fc = deliveryForecast({ bookings: mine, today })
  if (!fc.open || fc.daysLeft <= 1) return []
  const push = fc.items.filter(i => i.tier !== 'unlikely').slice(0, max)
  return [`🔮 คาดว่าเดือนนี้คุณส่งมอบได้ ≈ ${fc.expected} คัน (แย่สุด ${fc.worst} · ดีสุด ${fc.best})`,
    ...(push.length ? ['👉 ใบที่ลุ้นได้เดือนนี้:', ...push.map(i => `  • ${i.name} (${i.car}) ${i.status} ${Math.round(i.p * 100)}%${i.risk ? ' ⚠️ ' + i.risk : ''}`)] : [])]
}
export function withSellerForecast(goal, bookings, name, today) {
  const forecast = sellerForecastLines(bookings, name, today)
  return forecast.length ? { ...(goal || { done: 0, target: 0 }), forecast } : goal
}

// เทียบชื่อแบบไม่สนช่องว่าง/ตัวพิมพ์ คำนำหน้า "คุณ" — ชื่อที่ลงทะเบียนต้องตรงกับชื่อเซลส์/ผู้ดูแลในแอป
export function nameIsKnown(name, names) {
  const k = normSalesName(name)
  return !!k && (names || []).some(n => normSalesName(n) === k)
}
export function normSalesName(n) {
  return String(n || '').toLowerCase().replace(/^คุณ/, '').replace(/[\s.]/g, '')
}
export function matchSalesTargets(sections, targets) {
  const out = []
  ;(targets || []).forEach(t => {
    const key = normSalesName(t.name)
    const section = key && t.userId && (sections || []).find(s => normSalesName(s.name) === key)
    if (section) out.push({ name: section.name, userId: t.userId, section })
  })
  return out
}

// (v1.0.1902) "📊 สัปดาห์ที่แล้วของคุณ" — นับตามวันที่สร้าง/นัด จันทร์–อาทิตย์ก่อนหน้า (ข้อมูลเดียวกับข้อความเช้า)
export function sellerWeekLine(data = {}, name = '', today = '') {
  const end = new Date(Date.parse(today + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10)
  const start = new Date(Date.parse(today + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10)
  const inWk = d => { const x = String(d || '').slice(0, 10); return x >= start && x <= end }
  const me = n => normSalesName(n) === normSalesName(name)
  const live = rows => (rows || []).filter(r => r && !r.deleted)
  const leads = live(data.customers).filter(c => me(c.assignedTo) && inWk(toBangkokDate(c.createdAt))).length
  const td = live(data.testDrives).filter(t => me(t.staff) && inWk(t.date) && !['cancelled', 'no_show'].includes(t.status)).length
  const qRows = markBooked(live(data.quotes).filter(q => me(q.salesperson) && inWk(q.createdDate) && q.status !== 'cancelled'), { bookings: live(data.bookings), customers: live(data.customers) })
  const qs = qRows.length
  // (v1.0.1925) ใบเสนอที่ออกสัปดาห์ที่แล้ว ลูกค้าตกลง/จองแล้วกี่ใบ
  const qWon = qRows.filter(q => q.status === 'accepted' || q.bookingId).length
  const bk = live(data.bookings).filter(b => me(b.salesName) && inWk(b.bookingDate) && b.status !== 'ถอนจอง').length
  if (!leads && !td && !qs && !bk) return null
  return `📊 สัปดาห์ที่แล้วของคุณ (${formatThaiDate(start)}–${formatThaiDate(end)}): ลีดใหม่ ${leads} · ทดลองขับ ${td} · ใบเสนอราคา ${qs}${qWon ? ` (ตกลง ${qWon})` : ''} · จอง ${bk} คัน${bk ? ' 👏' : ''}`
}
// (v1.0.1923) สรุปใบเสนอราคาสัปดาห์ที่แล้ว (ส่งวันจันทร์): ออกกี่ใบ ผลเป็นยังไง เหตุผลที่ไม่เอา + % ปิดได้ 90 วัน
// ใบที่ลูกค้าจองใน Sheet แล้ว (ไม่ได้ผูกใบเสนอ) นับเป็นตกลง · ไม่มีใบเสนอเลย = ไม่แสดง
export function quoteWeekLines(quotes, { bookings = [], customers = [], range, prevRange, today } = {}) {
  if (!Array.isArray(quotes) || !range) return []
  const qs = markBooked(quotes.filter(q => q && !q.deleted && q.status !== 'cancelled'), { bookings, customers })
  const inR = (q, r) => { const d = String(q.createdDate || '').slice(0, 10); return !!d && !!r && d >= r[0] && d <= r[1] }
  const won = q => q.status === 'accepted' || !!q.bookingId
  const lost = q => q.status === 'rejected' && !q.bookingId
  const wk = qs.filter(q => inR(q, range))
  const prevN = prevRange ? qs.filter(q => inR(q, prevRange)).length : null
  const d90 = today ? new Date(Date.parse(today + 'T00:00:00Z') - 90 * 864e5).toISOString().slice(0, 10) : range[0]
  const q90 = qs.filter(q => inR(q, [d90, range[1]]))
  const w90 = q90.filter(won).length, l90 = q90.filter(lost)
  if (!wk.length && !w90 && !l90.length) return []
  const w = wk.filter(won).length, l = wk.filter(lost).length
  const diffTxt = prevN == null ? '' : wk.length === prevN ? ' (➖ เท่าเดิม)' : wk.length > prevN ? ` (🔺 +${wk.length - prevN})` : ` (🔻 −${prevN - wk.length})`
  const why = {}
  l90.forEach(q => { const k = String(q.rejectReason || 'ไม่ระบุเหตุผล').trim() || 'ไม่ระบุเหตุผล'; why[k] = (why[k] || 0) + 1 })
  const whyTxt = Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} ${n}`).join(' · ')
  const dec = w90 + l90.length
  return [
    '',
    `📄 ใบเสนอราคา: ออก ${wk.length} ใบ${diffTxt}${wk.length ? ` → ตกลง/จองแล้ว ${w} · ไม่เอา ${l} · ยังรอ ${wk.length - w - l}` : ''}`,
    dec ? `    ปิดได้ (90 วัน): ${Math.round(w90 / dec * 100)}% — ตกลง ${w90}/${dec} ใบที่รู้ผล` : null,
    whyTxt ? `    เหตุผลที่ไม่เอา: ${whyTxt}` : null,
  ].filter(x => x != null)
}
export function isMonday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 1
}

// ── สรุปรายสัปดาห์ (ส่งเช้าวันจันทร์) — 7 วันก่อนหน้า (จันทร์–อาทิตย์) เทียบกับสัปดาห์ก่อนนั้น ──────
export function buildWeeklyReport(data, { today }) {
  const shift = (d, n) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10) }
  const weeks = [[shift(today, -7), shift(today, -1)], [shift(today, -14), shift(today, -8)]]
  const alive = rows => (rows || []).filter(r => r && !r.deleted)
  const bookings = alive(data.bookings)
  const customers = alive(data.customers)
  const inRange = (d, [a, b]) => !!d && d >= a && d <= b
  const isCancelled = b => CANCELLED_STATUSES.includes(b.status)
  const cut = b => (b.cutDate || b.actualDeliveryDate || '').slice(0, 10)

  const stats = range => {
    const delivered = bookings.filter(b => DELIVERED_STATUSES.includes(b.status) && inRange(cut(b), range))
    return {
      leads: customers.filter(c => inRange(toBangkokDate(c.createdAt), range)).length,
      booked: bookings.filter(b => inRange((b.bookingDate || '').slice(0, 10), range) && !isCancelled(b)).length,
      delivered: delivered.length,
      income: delivered.reduce((t, b) => t + (Number(b.totalIncome) || 0), 0),
      missing: delivered.filter(b => !(Number(b.totalIncome) || 0)).length,
      cancelled: bookings.filter(b => isCancelled(b) && inRange((b.cancelDate || b.bookingDate || '').slice(0, 10), range)).length,
      delivList: delivered,
    }
  }
  const [cur, prev] = weeks.map(stats)
  const diff = (a, b) => a === b ? '➖ เท่าเดิม' : a > b ? `🔺 +${a - b}` : `🔻 −${b - a}`
  const diffBaht = (a, b) => a === b ? '➖ เท่าเดิม' : a > b ? `🔺 +${fmtBaht(a - b)}` : `🔻 −${fmtBaht(b - a)}`

  const sellers = {}
  const seller = n => (sellers[(n || '').trim() || '(ไม่ระบุ)'] ||= { bk: 0, dlv: 0, inc: 0 })
  bookings.forEach(b => { if (inRange((b.bookingDate || '').slice(0, 10), weeks[0]) && !isCancelled(b)) seller(b.salesName).bk++ })
  cur.delivList.forEach(b => { const s = seller(b.salesName); s.dlv++; s.inc += Number(b.totalIncome) || 0 })
  const medals = ['🥇', '🥈', '🥉']
  const sellerLines = Object.entries(sellers)
    .sort(([, a], [, b]) => b.dlv - a.dlv || b.inc - a.inc || b.bk - a.bk)
    .map(([n, v], i) => `  ${medals[i] || '•'} ${n}: ส่งมอบ ${v.dlv} · จอง ${v.bk}${v.inc ? ` · รายได้ ${fmtBaht(v.inc)}` : v.dlv ? ' · รายได้ยังไม่กรอก' : ''}`)

  // ช่องทาง: Lead ใหม่สัปดาห์ที่แล้วมาจากไหน + 90 วันล่าสุดช่องทางไหนปิดเป็นใบจองได้ดีที่สุด (ต้องมีอย่างน้อย 3 ราย)
  const srcName = c => SOURCE_LABELS[c.source] || SOURCE_LABELS.other
  const weekSrc = {}
  customers.filter(c => inRange(toBangkokDate(c.createdAt), weeks[0])).forEach(c => { weekSrc[srcName(c)] = (weekSrc[srcName(c)] || 0) + 1 })
  const srcWeekLine = Object.entries(weekSrc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')
  const conv = {}
  customers.filter(c => inRange(toBangkokDate(c.createdAt), [shift(today, -90), shift(today, -1)])).forEach(c => {
    const r = (conv[srcName(c)] ||= { n: 0, bk: 0 })
    r.n++
    if (['booking', 'delivered'].includes(c.stage) || c.bookingId) r.bk++
  })
  const convLines = Object.entries(conv).filter(([, v]) => v.n >= 3)
    .map(([k, v]) => ({ k, ...v, pct: Math.round(v.bk / v.n * 100) }))
    .sort((a, b) => b.pct - a.pct || b.n - a.n).slice(0, 5)
    .map(r => `  • ${r.k}: จอง ${r.bk}/${r.n} ราย (${r.pct}%)`)

  // การติดตามลูกค้า: นัดที่ครบกำหนดสัปดาห์ที่แล้ว ทำแล้วกี่ % (ต้องมีข้อมูลนัดที่ทำแล้วส่งมาด้วย) + ใครค้างมากสุด
  let fuLines = []
  if (Array.isArray(data.followupsDone)) {
    const inWeek = f => inRange(String(f.dueDate || '').slice(0, 10), weeks[0])
    const done = alive(data.followupsDone).filter(f => f.status === 'done' && inWeek(f))
    const late = alive(data.followups).filter(f => f.status === 'pending' && inWeek(f))
    if (done.length + late.length) {
      const pct = Math.round(done.length / (done.length + late.length) * 100)
      const bySeller = {}
      late.forEach(f => { const k = (f.salesperson || '').trim() || '(ไม่ระบุ)'; bySeller[k] = (bySeller[k] || 0) + 1 })
      const worst = Object.entries(bySeller).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join(' · ')
      fuLines = ['', `📞 ติดตามลูกค้าตามนัด: ทำแล้ว ${done.length}/${done.length + late.length} นัด (${pct}%)`, worst ? `    ยังค้าง: ${worst}` : null]
    }
  }

  // Lead/Prospect ที่เงียบไป 7 วันขึ้นไป (ไม่มีการติดต่อ/แก้ไข/เปลี่ยนสถานะ) — เสี่ยงหลุด แยกตามผู้ดูแล
  const dayNum = d => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd) / 86400000 }
  const quietBy = {}
  let quietN = 0
  customers.filter(c => ['lead', 'pp'].includes(c.stage) && !c.isLost).forEach(c => {
    const last = [c.lastContactAt, c.updatedAt, c.stageChangedAt, c.createdAt].map(toBangkokDate).filter(Boolean).sort().pop()
    if (!last || dayNum(today) - dayNum(last) < 7) return
    quietN++
    const k = (c.assignedTo || '').trim() || '(ยังไม่มีผู้ดูแล)'
    quietBy[k] = (quietBy[k] || 0) + 1
  })
  const quietTop = Object.entries(quietBy).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join(' · ')
  const quietLines = quietN ? ['', `💤 Lead/Prospect เงียบ 7 วัน+: ${quietN} ราย`, `    มากสุด: ${quietTop}`] : []
  // (v1.0.1231) ลีดเงียบเกิน 30 วันที่ทักได้ (ไม่เลิกรับ/ไม่ได้ทักใน 30 วัน) → ชวนเปิดหน้า "ปลุกลีดเก่า" ส่งทีเดียว
  const wake = pickWakeLeads(customers, { today })
  const wakeLine = wake.length ? `😴 ลีดเงียบ 30 วัน+ ที่ควรทัก: ${wake.length} ราย (ส่ง LINE ได้ ${wake.filter(w => w.channel === 'line').length}) → เมนู "ปลุกลีดเก่า"` : null

  // (v1.0.1234) คาดการณ์สั่งรถ 45 วัน (เฉพาะเมื่ออ่านสต็อกได้ — อ่านไม่ได้ไม่ใส่ ดีกว่าบอกว่าต้องสั่งทุกอย่าง)
  let fcLine = null
  if (Array.isArray(data.vehicles)) {
    const fc = orderForecast({ bookings, vehicles: data.vehicles, orders: data.vehicleOrders || [], customers, today, leadDays: 45 })
    const top = fc.models.filter(m => m.suggest > 0).slice(0, 3).map(m => `${m.car} ${m.suggest}`).join(' · ')
    if (fc.total) fcLine = `📈 ควรสั่งรถ (รถมาใน 45 วัน): ~${fc.total} คัน — ${top} → เมนู "ตารางสีรถ"`
    // (v1.0.1253) ยังไม่ได้คีย์สต็อก/ใบสั่งรถเลย → บอกว่าตัวเลขยังไม่หักรถที่มีจริง
    if (fcLine && !data.vehicles.some(v => v && !v.deleted) && !(data.vehicleOrders || []).some(o => o && !o.deleted)) fcLine += ' (ยังไม่หักรถที่มีจริง — ยังไม่ได้บันทึกสต็อก/ใบสั่งรถในแอป)'
  }

  // (v1.0.1236) ลูกค้าที่จองแล้วยังไม่ส่งมอบ ผูก LINE กี่คน — ผูกแล้วระบบแจ้งสถานะรถ/นัดส่งมอบเองได้
  const openBk = bookings.filter(b => !isCancelled(b) && !DELIVERED_STATUSES.includes(b.status))
  const linkedN = openBk.filter(b => b.lineUserId).length
  const linkLine = openBk.length ? `🔗 ลูกค้าจองที่ผูก LINE แล้ว: ${linkedN}/${openBk.length} คน${linkedN < openBk.length ? ' → เมนูใบจอง กดชิป "🔗 ยังไม่ผูก LINE" แล้วกด "📱 ส่ง SMS ชวนผูก LINE" ส่งทีเดียวทุกคน' : ' ✅'}` : null

  // เสียดีลสัปดาห์ที่แล้ว แยกตามเหตุผล (ใช้คำหน้าเครื่องหมาย " - " เช่น "ราคา - คู่แข่งลดให้ 20,000" นับเป็น "ราคา")
  const lostBy = {}
  let lostN = 0
  customers.filter(c => c.isLost && inRange(toBangkokDate(c.lostAt), weeks[0])).forEach(c => {
    lostN++
    const k = lostReasonHead(c.lostReason)
    lostBy[k] = (lostBy[k] || 0) + 1
  })
  const lostTop = Object.entries(lostBy).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(' · ')
  // ถอนจองสัปดาห์ที่แล้ว แยกเหตุผล (หลักการเดียวกับเสียดีล)
  const cancelBy = {}
  bookings.filter(b => isCancelled(b) && inRange((b.cancelDate || b.bookingDate || '').slice(0, 10), weeks[0])).forEach(b => {
    const k = lostReasonHead(b.cancelReason)
    cancelBy[k] = (cancelBy[k] || 0) + 1
  })
  const cancelWhy = Object.entries(cancelBy).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(' · ')
  const lostLines = lostN ? ['', `💔 เสียดีล: ${lostN} ราย`, `    เหตุผล: ${lostTop}`] : []
  // (v1.0.1305) นัดส่งมอบสัปดาห์นี้ (วันนี้–อาทิตย์) + ที่เลยวันนัดแล้วยังไม่ส่ง — ไม่มีทั้งคู่ = ไม่แสดง
  const dw = deliveryWeekList(bookings, today, () => true, { ahead: 6 })
  const dwLine = dw.upcoming.length || dw.overdue.length
    ? `🚗 นัดส่งมอบสัปดาห์นี้: ${dw.upcoming.length} คัน${dw.overdue.length ? ` · เลยวันนัดยังไม่ส่ง ${dw.overdue.length} คัน` : ''} (พิมพ์ "ส่งมอบ" ดูรายชื่อ)`
    : null

  return [
    '📅 LAMOM ONE สรุปสัปดาห์ที่แล้ว',
    `🗓 ${formatThaiDate(weeks[0][0])} – ${formatThaiDate(weeks[0][1])}`,
    '─────────────────────',
    '',
    `👥 Lead ใหม่: ${cur.leads} ราย (${diff(cur.leads, prev.leads)})`,
    srcWeekLine ? `    มาจาก: ${srcWeekLine}` : null,
    `📋 จองใหม่: ${cur.booked} คัน (${diff(cur.booked, prev.booked)})`,
    `✅ ส่งมอบ: ${cur.delivered} คัน (${diff(cur.delivered, prev.delivered)})`,
    cur.income === 0 && cur.delivered > 0 && cur.missing >= cur.delivered ? `💰 รายได้: ยังไม่มีข้อมูล (ยังไม่กรอกรายได้ในใบจอง)` : `💰 รายได้: ${fmtBaht(cur.income)} (${diffBaht(cur.income, prev.income)})`,
    cur.missing ? `  ⚠️ ยังไม่กรอกรายได้ ${cur.missing} คัน — ตัวเลขจริงสูงกว่านี้` : null,
    `❌ ถอนจอง: ${cur.cancelled} คัน (${diff(cur.cancelled, prev.cancelled)})`,
    cancelWhy ? `    เหตุผล: ${cancelWhy}` : null,
    ...(sellerLines.length ? ['', '👤 ทีมขาย (สัปดาห์ที่แล้ว)', ...sellerLines] : []),
    ...fuLines,
    ...quietLines,
    wakeLine,
    fcLine,
    linkLine,
    dwLine,
    deliveryPrepWeekLine(bookings, today),
    journeyWeekLine(bookings, today),
    // (v1.0.1741) ประสานงานสัปดาห์ที่แล้ว: แต่ละฝ่ายรับเรื่องเร็วแค่ไหน
    ackSpeedText(bookings, { days: 7 }) || null,
    ...weeklyPipelineLines(bookings, today, data.forecastLogs),
    ...lostLines,
    ...serviceWeekLines(data.jobCards, weeks[0], weeks[1]),
    tdConvWeekLine(data.testDrives, data.bookings, data.customers, today),
    ...quoteWeekLines(data.weekQuotes, { bookings, customers, range: weeks[0], prevRange: weeks[1], today }),
    ...finWeekLines(data.weekFinApps, { range: weeks[0], today }),
    rivalWeekLine(data.rivalDocs, customers, today),
    (() => { try { return quoteLinkWeekLine(data.weekQuotes || []) } catch { return null } })(),
    (() => { try { return quoteLinkBySeller(data.weekQuotes || [], today) } catch { return null } })(),
    (() => { try { return quoteLinkLift(markBooked(data.weekQuotes || [], { bookings: data.bookings || [], customers: data.customers || [] }), today)?.text || null } catch { return null } })(),
    discountWeekLine(data.bookings, today),
    ratingWeekLine(data.weekCsat, weeks[0]),
    ...insightWeekLines(data.customers, today),
    ...(convLines.length ? ['', '🎯 ช่องทางที่ปิดจองได้ดี (Lead 90 วันล่าสุด)', ...convLines] : []),
    '',
    '─────────────────────',
    '🤖 LAMOM ONE Weekly Report',
  ].filter(l => l !== null).join('\n')
}

// (v1.0.2530) สรุปจันทร์: ใบเสนอราคาร้านอื่นที่ลูกค้าเอามา 7 วัน (ร้านไหน รุ่นไหน ลดเฉลี่ย) — ไม่มี = ไม่ขึ้นบรรทัด
export function rivalWeekLine(docs, customers, today) {
  try {
    const sm = rivalSummary((docs || []).filter(d => d && !d.deleted), customers || [], { today, days: 7 })
    if (!sm) return null
    const b = n => Number(n || 0).toLocaleString('en-US')
    return `🥊 คู่แข่ง 7 วัน: ลูกค้าเอาใบเสนอร้านอื่นมา ${sm.customers} คน (จองกับเราแล้ว ${sm.won}) · ร้านที่เจอบ่อย ${sm.dealers.slice(0, 3).map(d => `${d.name} ${d.n}`).join(', ')}${sm.models[0] ? ` · รุ่นที่โดนเทียบมากสุด ${sm.models[0].name}${sm.models[0].avgDiscount ? ` (ร้านอื่นลดเฉลี่ย ${b(sm.models[0].avgDiscount)})` : ''}` : ''}`
  } catch { return null }
}

// (v1.0.1585) สรุปจันทร์: ใบจองค้างขั้นนานกว่าปกติของร้าน (ไม่มีชื่อลูกค้า) — ช่วงที่ค้างบ่อยสุด · ไม่มี/ข้อมูลไม่พอ = null
export function journeyWeekLine(bookings, today) {
  let r
  try { r = journeyStuck(bookings, today) } catch { return null }
  if (!r.rows.length) return null
  const c = {}
  r.rows.forEach(x => { const k = `${x.from}→${x.next}`; c[k] = (c[k] || 0) + 1 })
  const [k, v] = Object.entries(c).sort((a, b) => b[1] - a[1])[0]
  return `🐢 ใบจองค้างขั้นนานกว่าปกติ ${r.rows.length} ใบ · ค้างบ่อยสุด ${k} ${v} ใบ (ปกติ ~${r.usual.get(k)} วัน) — ถาม LAMI "คอขวดอยู่ตรงไหน"`
}

// (v1.0.1438) สรุปจันทร์: ทดลองขับแล้วจองจริงกี่ % (ใบจองของลูกค้าคนเดียวกันภายใน 45 วัน) + ที่ยังไม่จองให้ตาม — ไม่มีข้อมูลพอ = null
export function tdConvWeekLine(testDrives, bookings, customers, today) {
  const r = testDriveConversion({ testDrives, bookings, customers, today })
  if (!r || (r.rate == null && !r.chase.length)) return null
  const parts = []
  if (r.rate != null) parts.push(`ขับแล้วจองจริง ${Math.round(r.rate * 100)}% (${r.booked}/${r.n})`)
  if (r.chase.length) parts.push(`ขับแล้วยังไม่จอง ${r.chase.length} ราย ควรโทรตาม`)
  return `🚙 ทดลองขับ: ${parts.join(' · ')}`
}

// (v1.0.1445) สรุปจันทร์: ส่วนลดเพิ่มเติม (นอกแคมเปญ) เฉลี่ยต่อคัน + ใบเดือนนี้ที่ให้เกินปกติ (ไม่มีชื่อลูกค้า) — ไม่มีใครกรอก/ตัวอย่างไม่พอ = null
export function discountWeekLine(bookings, today) {
  const w = discountWatch(bookings, today)
  if (!w || !w.models.length) return null
  const top = w.flags.length ? [...new Set(w.flags.map(f => String(f.b.salesName || '').trim()).filter(Boolean))].slice(0, 3).join(', ') : ''
  return `💸 ส่วนลดเพิ่มเติม 6 เดือน เฉลี่ย ฿${Math.round(w.avg).toLocaleString('en-US')}/คัน · ${w.flags.length ? `⚠️ เดือนนี้เกินปกติ ${w.flags.length} ใบ${top ? ` (${top})` : ''}` : 'เดือนนี้ยังไม่มีใบที่เกินปกติ'}`
}

// (v1.0.1451) สรุปจันทร์: โทรลีดเร็ว ปิดได้ต่างกันแค่ไหน + รุ่นที่คนสนใจแต่ปิดยาก (ทั้งร้าน ไม่มีชื่อ) — ข้อมูลไม่พอ = ไม่มีบรรทัด
export function insightWeekLines(customers, today) {
  const now = Date.parse(today + 'T05:00:00Z')
  const out = []
  const sp = speedImpact(customers, now)
  if (sp && sp.fast.rate > sp.slow.rate) out.push(`⚡ ลีดที่โทรภายใน 1 ชม. ปิดได้ ${Math.round(sp.fast.rate * 100)}% · ช้ากว่า 24 ชม. ${Math.round(sp.slow.rate * 100)}% (${sp.n} ลีด)`)
  const mf = modelFunnel(customers, now)
  const hard = mf && mf.models.filter(m => m.rate <= mf.overall - 0.1).sort((a, b) => b.n - a.n)[0]
  if (hard) out.push(`🚘 ${hard.label} คนสนใจ ${hard.n} ราย ปิดได้ ${Math.round(hard.rate * 100)}% (ร้านเฉลี่ย ${Math.round(mf.overall * 100)}%) — ดูโปร/ทดลองขับรุ่นนี้`)
  return out
}

// (v1.0.1397) สรุปจันทร์: ใบจองค้างแยกหมวด (▲▼ เทียบภาพสัปดาห์ก่อน) + คาดการณ์ส่งมอบเดือนนี้
export function weeklyPipelineLines(bookings, today, logs = []) {
  const live = (bookings || []).filter(b => b && !b.deleted)
  const sb = statusBoard(live, [], { today, scope: 'open' })
  const out = []
  if (sb.summary.pending) {
    const prev = pickPrevCounts(logs, today)
    const dl = (now, before) => before == null ? '' : now === before ? ' (=)' : ` (${now > before ? '▲' : '▼'}${Math.abs(now - before)})`
    out.push('', `🗂 ใบจองค้างตอนนี้ ${sb.summary.pending} ใบ${prev ? dl(sb.summary.pending, prev.counts.pending) + ` เทียบ${prev.weekAgo ? 'สัปดาห์ก่อน' : 'วันก่อน'}` : ''}`)
    out.push('    ' + sb.groups.filter(g => g.count).map(g => `${g.icon} ${g.label.split(' ')[0]} ${g.count}${prev ? dl(g.count, prev.counts[g.key]) : ''}`).join(' · '))
  }
  const fc = deliveryForecast({ bookings: live, today })
  if (fc.open && fc.daysLeft > 1) {
    out.push(`🔮 คาดส่งมอบเดือนนี้ ≈ ${fc.expected} คัน (แย่สุด ${fc.worst} · ดีสุด ${fc.best}) · ส่งแล้ว ${fc.delivered}`)
    // (v1.0.1422) คาดรายได้สิ้นเดือน (สูตรเดียวกับรายงาน 18:00/หน้ารายได้รายเซลส์)
    let x = null
    try { x = incomeForecast({ bookings: live, today, fc }) } catch { x = null }
    if (x && x.moreCars > 0) out.push(incomeForecastLine(x))
  }
  return out
}

function fmtBaht(n) { return `${Math.round(n || 0).toLocaleString('en-US')} บาท` }

// createdAt เก็บเป็น timestamp (UTC) — ต้องแปลงเป็นวันที่ไทยก่อนเทียบกับ "วันนี้" ไม่งั้นช่วง 00:00–07:00 จะตกวันผิด
export function toBangkokDate(v) {
  if (!v || typeof v !== 'string') return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const t = Date.parse(v)
  if (Number.isNaN(t)) return v.slice(0, 10)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t))
}

// ── ส่ง Telegram ────────────────────────────────────────────────
async function sendTelegram(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    return { configured: false, error: 'Telegram ยังไม่ได้ตั้งค่า (ต้องตั้ง secret TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID)' }
  }
  // (v1.0.1618) Telegram รับได้ข้อความละไม่เกิน 4096 ตัวอักษร — ยาวกว่านั้นแบ่งส่งทีละท่อนตามบรรทัด (เดิมส่งไม่ออกทั้งข้อความ)
  for (const part of splitByLines(text, 4000)) {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: part }),
    })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      return { configured: true, sent: false, error: data.description || `Telegram ${res.status}` }
    }
  }
  return { configured: true, sent: true }
}

// แบ่งข้อความยาวเป็นท่อน ≤ max ตัวอักษร ตัดที่ขึ้นบรรทัดใหม่ (บรรทัดเดียวที่ยาวเกินจะถูกหั่นตรงๆ)
export function splitByLines(text, max = 4000) {
  const out = []
  let cur = ''
  for (const line of String(text ?? '').split('\n')) {
    let l = line
    while (l.length > max) { if (cur) { out.push(cur); cur = '' } out.push(l.slice(0, max)); l = l.slice(max) }
    if (cur && cur.length + 1 + l.length > max) { out.push(cur); cur = l } else cur = cur ? cur + '\n' + l : l
  }
  if (cur || !out.length) out.push(cur)
  return out
}

// ── ส่ง LINE — push เจาะจงคนเดียว (ไม่ broadcast หาลูกค้า ตามที่เลือกไว้) ──────────
async function sendLineTarget(env, accessToken, text, opts = {}) {
  if (!env.LINE_CHANNEL_ACCESS_TOKEN) {
    return { configured: false, error: 'LINE ยังไม่ได้ตั้งค่า (ต้องตั้ง secret LINE_CHANNEL_ACCESS_TOKEN)' }
  }
  const targetId = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
  if (!targetId) {
    return { configured: true, sent: false, error: 'ยังไม่มี LINE User ID ปลายทาง — ตั้ง webhook URL ของ worker นี้ (…/line/webhook) ไว้ใน LINE Console แล้วทัก LINE OA ครั้งแรก ระบบจะจับ userId ให้อัตโนมัติ' }
  }
  const res = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: targetId, messages: lineMessages(text, opts) }),
  })
  if (res.ok) return { configured: true, sent: true }
  const data = await res.json().catch(() => ({}))
  return { configured: true, sent: false, error: data.message || `LINE ${res.status}` }
}

async function readLineTarget(env, accessToken) {
  if (!accessToken) return null
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/system_integrations/line_daily_report`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return null
    const doc = await res.json()
    return doc.fields?.userId?.stringValue || null
  } catch { return null }
}
async function writeLineTarget(env, accessToken, userId) {
  try {
    await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/system_integrations/line_daily_report`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { userId: { stringValue: userId }, capturedAt: { timestampValue: new Date().toISOString() } } }),
    })
  } catch { /* ครั้งหน้าทักมาใหม่ก็จับได้อีก ไม่ critical ถ้าครั้งนี้เขียนไม่สำเร็จ */ }
}
// (v1.0.1660) คำถาม LINE ที่ระบบยังไม่เข้าใจ (จากเจ้าของ/เซลส์) เก็บ 50 รายการล่าสุด — ไว้ดูว่าทีมถามอะไรแล้วเพิ่มคำตอบ
async function logUnknownLine(env, accessToken, text) {
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/system_integrations/line_unknown_questions`
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const doc = await fetch(url, { headers }).then(r => (r.ok ? r.json() : {})).catch(() => ({}))
  let items = []
  try { items = JSON.parse(doc.fields?.items?.stringValue || '[]') } catch { items = [] }
  items = [{ q: String(text).slice(0, 120), at: new Date().toISOString() }, ...items].slice(0, 50)
  await fetch(url, { method: 'PATCH', headers, body: JSON.stringify({ fields: { items: { stringValue: JSON.stringify(items) }, updatedAt: { timestampValue: new Date().toISOString() } } }) })
}
// (v1.0.1685) ลิงก์เปิดหน้าในแอปต่อท้ายคำตอบ LINE (ไม่มีโดเมนแอป = ไม่ใส่)
export function appPageLine(env, path, label = 'ดูแยกปี/เดือนในแอป') {
  const base = String(env?.ALLOWED_ORIGIN || '').split(',')[0].trim().replace(/\/+$/, '')
  return /^https:\/\//.test(base) ? `\n\n📱 ${label}: ${base}${path}` : ''
}
// (v1.0.1684) เซลส์ไม่ต้องเห็นหมวด "เจ้าของ" (คำสั่งเหล่านั้นตอบเฉพาะเจ้าของ) — ตัดตั้งแต่หัว 👑 ถึงบรรทัดว่างถัดไป
export function lineHelpFor(isOwner) {
  if (isOwner) return LINE_HELP_TEXT
  const lines = LINE_HELP_TEXT.split('\n')
  const i = lines.findIndex(l => l.startsWith('👑'))
  if (i < 0) return LINE_HELP_TEXT
  let j = i; while (j < lines.length && lines[j] !== '') j++
  return [...lines.slice(0, i), ...lines.slice(j + 1)].join('\n')
}
// (v1.0.1683) รายชื่อเซลส์ที่ลงทะเบียน LINE แล้ว/ยัง · active = มีใบจองหรือได้ลูกค้าใหม่ใน 90 วัน (นับจากชื่อในข้อมูลจริง)
export function lineRegsText(targets = [], rows = [], today) {
  const since = new Date(Date.parse(today + 'T00:00:00Z') - 90 * 864e5).toISOString().slice(0, 10)
  const reg = [...new Set((targets || []).map(x => String(x?.name || '').trim()).filter(Boolean))]
  const regKeys = new Set(reg.map(normSalesName))
  const active = new Map()
  for (const r of rows || []) {
    if (!r || r.deleted) continue
    const n = String(r.salesName || r.assignedTo || '').trim()
    const d = String(r.bookingDate || (typeof r.createdAt === 'string' ? r.createdAt : '') || '').slice(0, 10)
    if (!n || !d || d < since) continue
    const k = normSalesName(n)
    if (k && !active.has(k)) active.set(k, n)
  }
  const missing = [...active.entries()].filter(([k]) => !regKeys.has(k)).map(([, n]) => n)
  const lines = [`📲 ลงทะเบียน LINE รับงาน 9 โมงแล้ว ${reg.length} คน${reg.length ? ': ' + reg.slice(0, 20).join(', ') : ''}`]
  if (missing.length) lines.push(`⬜ ยังไม่ลงทะเบียน ${missing.length} คน (มีใบจอง/ลูกค้าใน 90 วัน): ${missing.slice(0, 20).join(', ')}`, '💡 ให้เซลส์เพิ่มเพื่อน LINE นี้แล้วพิมพ์ "ลงทะเบียน ชื่อตัวเอง" (ชื่อให้ตรงกับในแอป)')
  else if (active.size) lines.push('✅ เซลส์ที่มีงานใน 90 วันลงทะเบียนครบแล้ว')
  return lines.join('\n')
}
// LINE ของเซลส์แต่ละคน: collection line_sales_targets/{userId} = { name, userId }
async function writeSalesTarget(env, accessToken, userId, name) {
  await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/line_sales_targets/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { name: { stringValue: name }, userId: { stringValue: userId }, registeredAt: { timestampValue: new Date().toISOString() } } }),
  }).catch(() => {})
}
export const LINE_HELP_TEXT = [
  '📖 คำสั่งที่ใช้ได้ใน LINE นี้ (พิมพ์สั้นๆ หรือถามเป็นประโยคก็ได้)',
  '',
  '👤 งานของฉัน',
  '• งาน / วันนี้ — งานค้างตอนนี้ · พรุ่งนี้ — นัด/ส่งมอบ/ทดลองขับพรุ่งนี้ · นัดสัปดาห์นี้ / สัปดาห์หน้ามีนัดอะไร — ตารางรายวัน · สรุปวันนี้ของฉัน — ผลงานวันนี้',
  '• ยอด — ยอดส่งมอบ/รายได้/จองเดือนนี้ (เจ้าของพิมพ์ = ยอดทั้งโชว์รูม)',
  '• สรุปปี / เป้าปี — ยอดทั้งปีนี้ เดือนที่ขายดีสุด อันดับเซลส์/รุ่น และเทียบเป้าทั้งปี (ม.ค. พิมพ์ สรุปปี = ปีที่เพิ่งจบ)',
  '• ลีด — ลีด 3 วันล่าสุดที่ยังไม่มีใครติดต่อ',
  '• ทดลองขับ / ทดลองขับพรุ่งนี้ / ทดลองขับสัปดาห์นี้',
  '',
  '📇 ลูกค้า',
  '• หา 0812345678 / หา สมชาย / BK-1028 — ค้นหาลูกค้าหรือใบจอง',
  '• 📥 ส่งรูป/ไฟล์ (บูโรตินแคมเปญ ตารางดอกเบี้ย ราคารถ เอกสารลูกค้า ใบเสนอร้านอื่น เล่มทะเบียน สลิปโอนเงินจอง ผลไฟแนนซ์ กรมธรรม์ ใบลงทะเบียนบูธ ใบจองกระดาษ ใบส่งมอบรถ ตารางนัดส่งมอบ แบบประเมินความพึงพอใจ โปสเตอร์โปรคู่แข่ง ใบราคาของแต่ง รูปถ่ายรถเทิร์น ไฟล์เสียงคุยลูกค้า — รูป PDF Excel Word อีเมล .eml) มาในแชตนี้ — AI อ่าน สรุปให้ แตะ ✅ บันทึก = เข้าศูนย์แคมเปญ / LAMI จำ / แฟ้มลูกค้า · ส่งเอกสาร วิภา — แล้วส่งรูปบัตร/สลิปตาม เข้าแฟ้มวิภาเลย · อ่าน <วางข้อความประกาศ> — ให้ AI อ่านข้อความ · เอกสารล่าสุด · ใบเสนอคู่แข่ง — ลูกค้าที่เอาใบเสนอร้านอื่นมา ยังไม่มีใบเสนอเรา · ถามเอกสาร ผ่อน 72 งวดเท่าไร — ถามต่อจากเอกสารล่าสุด · โปรคู่แข่ง — โปรยี่ห้ออื่นที่ยังไม่หมด · ลบเอกสาร <รหัส> — ลบออกจากประวัติ · บันทึกเอกสาร <รหัส> ของ ต้น — AI อ่านชื่อผิด เลือกลูกค้าเอง (ชื่อเล่น/เบอร์) · อ่านใหม่ <รหัส> เป็น ใบส่งมอบ — AI จัดประเภทผิด · ฟิล์มราคาเท่าไหร่ — ราคาของแต่งในใบเสนอราคา',
  '• โทรแล้ว สมชาย สนใจ S07 นัดพรุ่งนี้ บ่าย 2 — บันทึกผลโทร+ปิดนัดวันนี้+นัดครั้งหน้าในข้อความเดียว · สมชายไม่ว่าง โทรใหม่เสาร์นี้ · สมชายไม่รับสาย — บันทึก+นัดโทรใหม่พรุ่งนี้ · นัด สมชาย 28/10 บ่าย 2 — นัดติดตาม · สมชายสนใจ S07 — เปลี่ยนรุ่นที่สนใจ · โทรหลายคนพิมพ์บรรทัดละคนในข้อความเดียว',
  '• ช่วยเขียนข้อความตามสมชาย / สมชายบอกว่าแพงไป ตอบยังไงดี — ✍️ AI ร่างให้ คัดลอกส่งลูกค้าได้เลย',
  '• เงินเดือน 25000 ซื้อรุ่นไหนได้ / ผ่อนไม่เกิน 12000 ได้รุ่นไหน — 🎯 รุ่นที่ลูกค้าซื้อไหว',
  '• แบตรับประกันกี่ปี / เงื่อนไขต่างๆ — 🧠 ตอบจากคลังความรู้ของร้าน',
  '• คำถามที่ยังไม่มีคำตอบ / สอน: ป้ายแดงใช้ได้กี่วัน = 30 วัน — 🧠 เจ้าของใส่คำตอบของร้านครั้งเดียว ทั้งทีมถามได้',
  '• สมชายจองสีอะไร / รับรถวันไหน / ดาวน์เท่าไหร่ / เซ็นสัญญาแล้ว / จองวันนี้ได้รถเมื่อไหร่ / เลขบัญชีบริษัท',
  '• ร้อน / อุ่น / เย็น 0812345678 — ตั้งความสนใจ · เสียดีล 0812345678 ราคา — บันทึกเสียดีล',
  '',
  '🚗 ใบจอง / ส่งมอบ',
  '• ส่งมอบ — นัดส่งมอบ 7 วัน + ที่เลยวันนัด · รอรถ — ลูกค้าที่จองรอรถ',
  '• เตรียมส่งมอบ — ถึงขั้นไหน ขาดอะไร · แจ้งประกัน / เลขรับแจ้ง / ป้ายแดง / ตัวถัง / สายชาร์จ / ชุดขาย — คันที่ยังขาดขั้นนั้น',
  '• ถามรายคันได้: "สมชาย แจ้งประกันหรือยัง" · "BK-1028 ได้เลขรับแจ้งยัง" · "สมชาย จดทะเบียนยัง"',
  '• คันไหนได้เลขรับแจ้งแล้ว · ส่งมอบวันนี้ขาดอะไร',
  '• หลังส่งมอบ / dms / ให้สายชาร์จ — งานหลังส่งมอบที่ยังค้าง · ป้ายขาว / รับป้าย — งานป้ายทะเบียน',
  '• allocate — รถ Allocate ค้างกี่วัน · คอขวด — ใบจองค้างขั้นนานกว่าปกติ',
  '• สถานะ — ใบจองค้างแยกสถานะ · ลุ้น — ใบที่ลุ้นส่งทันเดือนนี้ · เสี่ยงถอน — ใบที่ควรโทรเช็ก',
  '• คาดการณ์ส่งมอบ — เดือนนี้น่าจะส่งมอบได้กี่คัน · คืนเงิน — ใบถอนจองที่รอคืนเงิน',
  '',
  '📡 ประสานงาน (ศูนย์บัญชาการ)',
  '• งานค้างรายฝ่าย / งานค้างฝ่ายการเงิน · คิวฝ่าย — คิวงานของฝ่ายที่คุณดูแล · ประชุมเช้า — สรุปเดียวอ่านตอนประชุม',
  '• แจ้งฝ่าย BK-1028 <ข้อความ> — 📣 ส่งงานถึงฝ่ายที่งานค้างอยู่ · ด่วน BK-1028 <ข้อความ> — 🔥 ตั้งด่วน + แจ้งทันที',
  '• รับ BK-1028 <ข้อความตอบกลับ> — ✋ รับเรื่อง · ตอบ BK-1028 <ข้อความ> — 💬 คุยงานในใบจอง',
  '• มีงานด่วนไหม · เรื่องที่ฉันแจ้งไปรับยัง · ส่วนลดที่ขอไปอนุมัติยัง · ใครยังไม่รับเรื่อง · ฝ่ายไหนรับเรื่องช้า · ส่งมอบไม่ทัน',
  '• ประกาศ ข้อความ — 📢 ถึงทุกคน · ประกาศ ฝ่ายการเงิน ข้อความ — ถึงฝ่ายเดียว (เจ้าของ/ผู้จัดการ)',
  '• นัดทดลองขับ สมชาย พรุ่งนี้ 14:00 — 🚙 ลงนัดทดลองขับให้ลูกค้าของคุณ (เวลาซ้อนจะเตือน)',
  '• นัดโชว์รูม สมชาย พรุ่งนี้ 14:00 / นัดเซ็นสัญญา … / นัดคุยไฟแนนซ์ … — 🏬 ลงนัดหมายโชว์รูม',
  '• เลื่อนนัด สมชาย เสาร์นี้ บ่าย 2 / เลื่อนสมชายไปพรุ่งนี้ / ยกเลิกนัด สมชาย — 📅 แก้นัดทดลองขับ/นัดโชว์รูม (ไม่มีก็เลื่อนนัดโทรให้)',
  '• ผลทดลองขับ สมชาย สนใจมาก — 📝 บันทึกผลหลังลูกค้าขับเสร็จ · ลองขับค้างผล — ดูคันที่ยังไม่บันทึก',
  '• ออกใบเสนอ สมชาย S07 ลด 20000 ดาวน์ 20% 72 งวด — 📄 ออกใบเสนอราคา + ข้อความส่งลูกค้า (มีลิงก์ให้ลูกค้าเปิดดู/กดจองได้)',
  '• ลิงก์ติดตามรถ สมชาย (หรือเลขใบจอง/เบอร์) — 📦 ลิงก์ให้ลูกค้าที่จองแล้วเปิดดูว่ารถถึงขั้นไหน',
  '• ตกลงวันรับรถ สมชาย — 📅 ใช้วันที่ลูกค้าเลือกจากลิงก์ติดตามรถเป็นวันส่งมอบ',
  '• ข้อความนัดรับรถ สมชาย — 🚗 ข้อความยืนยันนัด + สิ่งที่ต้องเตรียม + ลิงก์ติดตามรถ ส่งต่อให้ลูกค้า',
  '• ลิงก์นัดทดลองขับ สมชาย / ลิงก์นัดโชว์รูม สมชาย — 🚗 ข้อความยืนยันนัด + ลิงก์ให้ลูกค้ากดยืนยัน/ขอเลื่อนเอง',
  '• ลิงก์ใบเสนอ สมชาย — 🔗 ลิงก์ใบเสนอออนไลน์ส่งลูกค้า (ลูกค้าเปิด/กดอยากจอง บอทแจ้งทันที) · ใครเปิดใบเสนอบ้าง — ลูกค้าที่กำลังสนใจ',
  '• ใบเสนอ สมชาย ตกลง / ไม่เอา ราคาสูง / ส่งแล้ว / ต่ออายุ / ข้อความ — 📄 บันทึกผลใบเสนอราคา (ข้อความ = ขอข้อความส่งลูกค้าอีกรอบ) (ส่งแล้ว = นัดโทรถามผลอีก 2 วันให้) · ทดลองขับแล้วยังไม่ออกใบเสนอ — ดูใครยังไม่ได้ใบเสนอ',
  '• มาแล้ว สมชาย / ไม่มา สมชาย — 🏬 ลูกค้านัดวันนี้ (โชว์รูม/ทดลองขับ) มาถึง/ไม่มา',
  '• จด สมชาย ชอบสีขาว รอโบนัส — 📝 จดโน้ตลงไทม์ไลน์ลูกค้า',
  '• ลีดใหม่ สมชาย 0812345678 S07 — 🧲 เพิ่มลูกค้าเองจาก LINE (นัดติดตามให้ 3 ครั้ง · เบอร์ซ้ำจะบอกผู้ดูแลเดิม)',
  '• โอนสมชายให้บี / ให้บีดูแลสมชาย — 👤 ย้ายลูกค้าให้เซลส์คนอื่น พร้อมนัดค้าง (เจ้าของ)',
  '• สมชายเปลี่ยนเบอร์เป็น 0812345678 — 📞 แก้เบอร์ลูกค้า (เบอร์ซ้ำคนอื่นจะไม่เปลี่ยน) · สมชายสนใจมาก / สมชายไม่ค่อยสนใจ — ตั้ง Hot/Cold',
  '• คำขอของฉัน — 📨 ดูทุกเรื่องที่ขอไป (ลา/OT/เบิก/ส่วนลด) ว่าอนุมัติหรือยัง',
  '• ยกเลิกคำขอ abcde — 🚫 ถอนคำขอของตัวเองที่ยังรออนุมัติ (รหัสดูจาก คำขอของฉัน)',
  '• ขอเบิกค่าน้ำมัน 500 ไปส่งรถลูกค้า — 🧾 เบิกค่าใช้จ่ายจาก LINE (ไม่เกิน ฿20,000)',
  '• ขอ OT วันนี้ 2 ชม. เคลียร์งาน — ⏱ ขอ OT จาก LINE (HR/ผู้จัดการได้แจ้งพร้อมรหัสอนุมัติ)',
  '• ขอลาป่วย วันนี้ ไม่สบาย / ขอลาพักร้อน 20/12 ถึง 22/12 — 🏖 ยื่นใบลาจาก LINE · ใบลาของฉัน / เหลือวันลากี่วัน — ดูวันลาปีนี้',
  '• ขอส่วนลด สมชาย S07 30000 — 💰 เซลส์ขออนุมัติส่วนลดจาก LINE (ราคา List จากแคตตาล็อก) ผู้จัดการ/เจ้าของได้แจ้งพร้อมรหัสอนุมัติ',
  '• รออนุมัติ — 📥 ทุกเรื่องพร้อมรหัส → อนุมัติ <รหัส> / ไม่อนุมัติ <รหัส> (ส่วนลด ลา OT เบิกเงิน ค่าใช้จ่าย คืนเงิน เงินสดย่อย · เจ้าของ)',
  '• วิธีแจ้งฝ่าย — 📖 คู่มือย่อส่งต่อทีม',
  '',
  '🏦 ไฟแนนซ์',
  '• ผ่อน S07 ดาวน์ 20% 60 งวด — คิดค่างวด (เรทจริง) + ข้อความส่งลูกค้า · วิภาผ่อนเท่าไหร่ = รุ่นที่ลูกค้าสนใจ · ราคา S07 / เทียบ AION V กับ S07 — ราคา สเปค',
  '• เอกสารไฟแนนซ์ เจ้าของกิจการ / เอกสารไฟแนนซ์ วิภา — เอกสารที่ลูกค้าต้องเตรียม + ข้อความส่งลูกค้า',
  '• ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด — เปิดใบยื่นไฟแนนซ์ (รุ่นที่สนใจ + ค่างวด) + รายการเอกสาร',
  '• วิภาได้บัตรประชาชน ทะเบียนบ้านแล้ว / เอกสารวิภาครบแล้ว / วิภาขาดเอกสารอะไร — ติ๊กเอกสารในใบยื่นไฟแนนซ์ + ข้อความตามที่ยังขาด',
  '• วิภามีรถเทิร์น ซิตี้ 2018 ไมล์ 8 หมื่น — เปิดรายการประเมินรถเทิร์น · วิภาขอใบเสนอราคา S07 / วิภาขอทดลองขับพรุ่งนี้ 10 โมง / วิภาเปลี่ยนเบอร์ 081… ก็ได้',
  '• รถเทิร์นวิภา 3 แสน (ค้างไฟแนนซ์ 5 หมื่น) — บันทึกราคารับเทิร์น ใบเสนอราคาหักให้เอง',
  '• วิภาตกลงราคาเทิร์น / วิภาไม่เทิร์นแล้ว — บันทึกผลรถเทิร์น',
  '• ใครไฟแนนซ์ผ่านแล้วบ้าง — ผ่านแล้วแต่ยังไม่ทำใบจอง (โทรนัดเซ็นจอง) · แบงก์ไหนผ่านง่าย — อัตราผ่านแยกธนาคาร',
  '• วิภาไฟแนนซ์ผ่านแล้ว / ไม่ผ่าน — อัปเดตใบยื่น + ข้อความแจ้งลูกค้า (ไม่ผ่าน = แนะนำธนาคารอื่นให้)',
  '• วิภาอยากได้สีขาว / วิภางบ 8 แสน / วิภาสนใจ S07 สีขาว — บันทึกสี/งบลูกค้า (รถสีนั้นเข้า ลูกค้าขึ้นก่อน)',
  '• ส่งโปรให้วิภา — โปรของรุ่นที่ลูกค้าสนใจ + ข้อความทักลูกค้าพร้อมส่ง',
  '• วิภาเป็นเจ้าของกิจการ / วิภาทำงานบริษัท เงินเดือน 30000 — บันทึกอาชีพ/รายได้ลูกค้า',
  '• ไฟแนนซ์ — ใบที่รอผล/รอเซ็นสัญญา · ไฟแนนซ์ไม่ผ่าน — ใบที่ถูกปฏิเสธ · "สมชาย เซ็นสัญญายัง"',
  '',
  '🏪 สต็อก / โปร / บูธ / ศูนย์',
  '• สต็อก (สต็อก S07) — รถพร้อมขาย/กำลังมา · รถค้างสต็อก — คันที่จอดนานเกิน 60 วัน · รถปีเก่า — คันที่ปีรถเก่ากว่าปีนี้ · โปร (โปร S07 / โปรใกล้หมด) · ตรวจโพสต์ <ข้อความ> — เช็คราคา/โปร/วันหมดเขตก่อนลงเพจ',
  '• ใครสนใจ S07 บ้าง — รายชื่อลีดที่สนใจรุ่นนั้น (HOT ก่อน) · รถสีขาวเหลือกี่คัน / สต็อก S07 สีเทา — กรองตามสี',
  '• บูธ / บูธพรุ่งนี้ / บูธครั้งหน้า — งานออกบูธ + ใครเข้าเวร',
  '• วันหยุด / พรุ่งนี้ธนาคารหยุดไหม — วันหยุดและวันที่ธนาคารปิด 60 วันข้างหน้า',
  '• นัดเข้าศูนย์สมชาย พรุ่งนี้ 10 โมง แอร์ไม่เย็น — ลงคิวหน้านัดหมายศูนย์ให้เลย',
  '• เข้าศูนย์ / เข้าศูนย์พรุ่งนี้ · งานซ่อม · รออะไหล่ · ครบระยะ — รถถึงกำหนดเช็คระยะ',
  '',
  '👑 เจ้าของ',
  '• สรุป — รายงานวันนี้ · ยอดทีม / อันดับ — ยอดทั้งโชว์รูม + อันดับเซลส์',
  '• ใครยังไม่มีจอง — เซลส์ที่เดือนนี้ยังไม่มีใบจอง · เตรียมส่งมอบรายเซลส์',
  '• ส่งมอบรายเซลส์ / ยอดส่งมอบ ชื่อเซลส์ — แยกปี/เดือน กี่คัน',
  '• มาสาย / มาสายเดือนนี้ — ลงเวลา · ใครลา / ลาพรุ่งนี้ / ลาสัปดาห์นี้',
  '• สั่งรถ — ควรสั่งรุ่น/สีไหน · คาดการณ์เดือนนี้ — ภาพรวมทุกเรื่อง · รออนุมัติ — ส่วนลด/ลา/OT/เบิกเงินที่ค้าง · รออนุมัติส่วนลด — รายการส่วนลด · OT เดือนนี้ — ชม./ค่า OT รายคน',
  '• บิลที่ต้องจ่าย · สัญญาใกล้หมด · ผลโฆษณา · ใบสมัครงาน (ทุกคนถามได้: ดีลองค์กร · รีวิวรอตอบ · สรุปประชุมล่าสุด · recall)',
  '• กำไรเดือนนี้ · ค่าใช้จ่ายเดือนนี้ · เงินเดือนรวมเดือนนี้ · ค่าการตลาดเดือนนี้ · ใบจองที่ข้อมูลไม่ครบ',
  '• งาน HR ที่ต้องทำ · ต้องยื่นภาษีอะไรบ้าง · ใครยังเหลือพักร้อน · ใครต้องแจ้งประกันสังคม · ใครใกล้ครบทดลองงาน · ใครนัดวันร้านปิด · วันหยุดปีหน้า',
  '• ใครลาออกเดือนนี้ · ใครค้างเงินกู้ · ประกันสังคมเดือนนี้เท่าไหร่ · เป้าปีหน้าเท่าไหร่ · พนักงานวันเกิดเดือนนี้ · ใครลงเวลาออกแล้ว',
  '• ถามรายคน: "สรุปสมชาย" · "สมชายมีงานค้างอะไรบ้าง" · "ลูกค้าของสมชาย"',
  '• ถามย้อนหลัง: "ตุลาคมส่งมอบกี่คัน" · "ยอดจองตุลาคม" · "ยอดเดือนนี้เทียบปีที่แล้ว"',
  '',
  '💬 ถามแบบเดียวกับ LAMI ในแอปได้เลย เช่น',
  '• "วิภามีนัดอะไรพรุ่งนี้" · "มีลูกค้าทัก LINE รอตอบไหม" · "ลูกค้าที่ทดลองขับแล้วยังไม่จอง"',
  '• "เรื่องร้องเรียนค้างไหม" · "อะไหล่ไหนใกล้หมด" · "รุ่นไหนขายยาก" · "เมื่อวานมีอะไรเกิดขึ้นบ้าง"',
  '• "วันนี้ควรโทรหาใคร" · "ใบเสนอราคาค้างอยู่กี่ใบ" · "ใครรอรถนานสุด" · "สต็อกเหลือกี่คัน"',
  '',
  '• ลงทะเบียน ชื่อเซลส์ — รับงานค้างทุก 9 โมงเช้า · ยกเลิก — หยุดรับ',
  '• "ขอ QR ของฉัน" — ลิงก์ฟอร์มลีดประจำตัว ส่งให้ลูกค้า ลีดเข้าชื่อคุณเอง',
].join('\n')
const CUST_STAGE = { lead: 'Lead', pp: 'Prospect', booking: 'จองแล้ว', delivered: 'ส่งมอบแล้ว' }
// ค้นหาลูกค้า: ตัวเลข ≥ 4 หลัก = เทียบเบอร์ (เฉพาะตัวเลข) ไม่งั้นเทียบชื่อ/LINE ID แบบมีคำนี้อยู่ — ตอบสูงสุด 5 ราย
export function matchCustomers(customers, q) {
  const pkey = p => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d } // +66 = 0
  const digits = pkey(q)
  const needle = String(q).trim().toLowerCase()
  const byPhone = digits.length >= 4 && /^\+?[\d\s\-]+$/.test(String(q).trim())
  return (customers || []).filter(c => c && !c.deleted).filter(c => byPhone
    ? pkey(c.phone).includes(digits)
    : `${c.firstName || ''} ${c.lastName || ''}`.toLowerCase().includes(needle) || String(c.lineId || '').toLowerCase().includes(needle))
    // (v1.0.2869) "นิด" ตรงชื่อต้นเป๊ะ → เอาเฉพาะ "นิด" (ไม่ปน นิดา/วนิดา)
    .filter((c, _, all) => byPhone || !all.some(x => firstKey(x) === needle) || firstKey(c) === needle)
}
const firstKey = c => String(c?.firstName || '').trim().replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(/\s+/)[0].toLowerCase()
// ใบจองล่าสุดของลูกค้า (ผูกรหัส → ชื่อเต็มตรงกัน)
const latestBookingOf = (c, bookings) => (bookings || []).filter(b => b && !b.deleted && ((c.bookingId && b.id === c.bookingId) || (b.customerId && b.customerId === c.id) || (!b.customerId && String(b.custName || '').replace(/\s+/g, '') === custFullName(c).replace(/\s+/g, '')))).sort((a, b) => String(b.bookingDate || b.createdAt || '').localeCompare(String(a.bookingDate || a.createdAt || '')))[0] || null
const custFullName = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ'
// คำสั่ง "โทรแล้ว ..." ต้องเจอลูกค้ารายเดียว — เจอหลายรายให้พิมพ์เจาะจงขึ้น (กันบันทึกผิดคน)
// (v1.0.1837) ตัดคำลงท้ายสุภาพออกก่อนแยกคำสั่งคำขอ ("ขอลาป่วยครับ วันนี้" = "ขอลาป่วย วันนี้")
export const politeStrip = t => String(t || '').replace(/(?:นะ)?(?:ครับผม|ครับ|ค่ะ|คะ|จ้า|จ้ะ)(?=\s|$)/g, '').replace(/\s+/g, ' ').trim()
// (v1.0.1885) คำสั่งเปล่า → คำค้นบรรทัดคู่มือ (LINE_HELP_TEXT)
const BARE_HELP = { 'หา': '• หา ', 'ค้นหา': '• หา ', 'โทรแล้ว': 'โทรแล้ว', 'ติดต่อแล้ว': 'โทรแล้ว', 'นัด': 'นัด สมชาย 28', 'ร้อน': 'ร้อน / อุ่น', 'อุ่น': 'ร้อน / อุ่น', 'เย็น': 'ร้อน / อุ่น',
  'ด่วน': 'ด่วน', 'รับเรื่อง': 'รับเรื่อง', 'แจ้งฝ่าย': 'แจ้งฝ่าย BK', 'มาแล้ว': 'มาแล้ว สมชาย', 'ราคา': 'ราคา', 'ค่างวด': 'ผ่อน S07', 'ผ่อน': 'ผ่อน S07', 'ใครสนใจ': 'ใครสนใจ', 'จอง': 'ใบจอง', 'ประกาศ': 'ประกาศ' }
export function bareHelpText(kw, help = LINE_HELP_TEXT) {
  const lines = String(help).split('\n').filter(l => /^\s*•/.test(l) && l.includes(kw)).slice(0, 3)
  return lines.length ? ['พิมพ์แบบนี้ครับ:', ...lines].join('\n') : ''
}
const REQ_HELP = {
  leave: '🏖 ขอลาทาง LINE พิมพ์แบบนี้:\n• ขอลาป่วย วันนี้ ไม่สบาย\n• ขอลากิจ พรุ่งนี้ ไปธุระ\n• ขอลากิจ พรุ่งนี้ ครึ่งเช้า ไปธนาคาร\n• ขอลาพักร้อน 20/12 ถึง 22/12 เที่ยว\n(ประเภท: ป่วย/กิจ/พักร้อน/ไม่รับค่าจ้าง · วัน: วันนี้/พรุ่งนี้/มะรืน/วว/ดด)\nดูวันลาคงเหลือ: พิมพ์ "ใบลาของฉัน"',
  ot: '⏱ ขอ OT ทาง LINE พิมพ์แบบนี้:\n• ขอ OT วันนี้ 2 ชม. เคลียร์งานส่งรถ\n• ขอ OT พรุ่งนี้ 3 ชม.\n• ขอ OT 10/12 1.5 ชม.\n(ครั้งละ 0.5–8 ชม.)',
  disc: '💰 ขออนุมัติส่วนลดทาง LINE พิมพ์แบบนี้:\n• ขอส่วนลด สมชาย S07 30000\n• ขอส่วนลด คุณวิภา DEEPAL S05 3หมื่น\n• วิภาขอส่วนลด 10000 (ไม่ใส่รุ่น = รุ่นที่ลูกค้าสนใจในแอป)\n(ชื่อลูกค้า รุ่น จำนวนเงิน · ราคา List จากแคตตาล็อก · เกิน 30% ขอในแอป)',
  lead: '🧲 เพิ่มลีดทาง LINE ต้องมีเบอร์หรือ LINE ID:\n• ลีดใหม่ สมชาย 0812345678 S07\n• ลีดใหม่ วิภา @vipa สนใจ S05 จากเฟส hot',
  appt: '📅 ลงนัดทาง LINE พิมพ์ ชื่อ/เบอร์ลูกค้า + วัน (+ เวลา):\n• นัดทดลองขับ สมชาย พรุ่งนี้ 14:00\n• นัดโชว์รูม 0812345678 10/12 10:30\n• นัดเซ็นสัญญา สมชาย มะรืน\nแก้นัด: เลื่อนนัด สมชาย มะรืน 15:00 · ยกเลิกนัด สมชาย',
  note: '📝 จดโน้ตลงไทม์ไลน์ลูกค้า พิมพ์ ชื่อ/เบอร์ + ข้อความ:\n• จด สมชาย ชอบสีขาว รอโบนัส\n• จด 0812345678 ให้โทรกลับหลัง 6 โมง',
  cancel: '🚫 ถอนคำขอที่ยังรออนุมัติ พิมพ์รหัสคำขอ:\n• ยกเลิกคำขอ ab12c\nดูรหัสได้จาก "คำขอของฉัน"',
  claim: '🧾 ขอเบิกค่าใช้จ่ายทาง LINE พิมพ์แบบนี้:\n• ขอเบิกค่าน้ำมัน 500 ไปส่งรถลูกค้า\n• ขอเบิกค่าทางด่วน 120\n• ขอเบิก 350 ค่าอาหารลูกค้า\n(ไม่เกิน ฿20,000 · เบิกเงินเดือนล่วงหน้า ทำในแอปหน้า เบิกเงินล่วงหน้า)',
}
export function lastNotesText(notes = [], max = 2) {
  const rows = (notes || []).filter(x => x && !x.deleted && String(x.text || '').trim()).sort((a, b) => String(b.time || '').localeCompare(String(a.time || ''))).slice(0, max)
  if (!rows.length) return ''
  const one = x => { const t = String(x.text).replace(/\s+/g, ' ').trim(); return t.length > 70 ? t.slice(0, 70) + '…' : t }
  return ['📝 โน้ตล่าสุด:', ...rows.map(x => `  • ${x.time ? formatThaiDate(ymdBangkok(x.time)) + ' ' : ''}${one(x)}${x.staff ? ` (${x.staff})` : ''}`)].join('\n')
}
// (v1.0.1858) "จด <ลูกค้า> <ข้อความ>" → { words } (ยังไม่รู้ว่าชื่อยาวกี่คำ — ไปตัดสินตอนเทียบกับรายชื่อลูกค้า)
export function parseLineNote(t = '') {
  // (v1.0.2014) "จดวิภา ชอบสีขาว" (ชื่อติดคำว่าจด) ก็ได้
  const m = String(t).trim().match(/^(?:จด(?:ไว้|โน้ต)?|โน้ต|note)(?:ว่า)?\s+(.+)$/i) || String(t).trim().replace(/^จด(?!ไว้|โน้ต|ว่า|ทะเบียน|หมาย)((?:คุณ)?[^\s\d]{2,20})\s+(\S)/, 'จด $1 $2').match(/^จด\s+(.+)$/)
  if (!m) return null
  const words = m[1].replace(/^คุณ\s*/, '').trim().split(/\s+/)
  return words.length >= 2 && words[0].length >= 2 ? { words: words.slice(0, 60) } : null
}
// ชื่อ 1 คำเจอคนเดียว = ใช้เลย · เจอหลายคน = ลองชื่อ+นามสกุล 2 คำ · ข้อความ = คำที่เหลือ
export function pickNoteTarget(customers, words = []) {
  for (const n of [1, 2]) {
    if (words.length <= n) break
    const list = matchCustomers(customers, words.slice(0, n).join(' '))
    if (list.length === 1) return { customer: list[0], text: words.slice(n).join(' ') }
    if (!list.length && n === 1) return { reply: `🔍 ไม่พบลูกค้า "${words[0]}" (ค้นเฉพาะลูกค้าที่คุณดูแล)` }
    if (n === 2 || words.length <= 2) return { reply: [`พบ ${list.length || 'หลาย'} ราย — ใส่เบอร์แทนชื่อ เช่น "จด 0812345678 ${words.slice(1).join(' ').slice(0, 20)}"`, ...list.slice(0, 5).map(c => `• ${custFullName(c)} · 📱 ${c.phone || '-'}`)].join('\n') }
  }
  return { reply: 'พิมพ์แบบนี้: จด สมชาย ชอบสีขาว รอโบนัส' }
}
// (v1.0.1869) "มาแล้ว <ลูกค้า>" / "ลูกค้ามาถึงแล้ว <ลูกค้า>" / "ไม่มา <ลูกค้า>" → { act: 'arrived'|'noshow', q }
// คำถาม ("ลูกค้าไม่มาตามนัด สัปดาห์นี้ มีใครบ้าง") ไม่ใช่คำสั่ง
export function parseApptArrive(t = '') {
  const s0 = String(t).trim()
  let m = s0.match(/^(?:ลูกค้า)?(มา(?:ถึง)?แล้ว|ไม่มา(?:ตามนัด)?)\s+(.+)$/)
  // (v1.0.1966) ชื่อขึ้นก่อนแบบพูด: "วิภามาแล้ว" / "คุณวิภา มาถึงโชว์รูมแล้ว" / "วิภา ไม่มาตามนัด"
  if (!m) { const r = s0.match(/^(?:ลูกค้า\s*)?(?:คุณ\s*)?([^\s\d]{2,30}?|\d{9,10})\s*(มา(?:ถึง)?(?:โชว์รูม|ร้าน|ดูรถ|เซ็น(?:ต์)?สัญญา)?แล้ว|ไม่มา(?:ตามนัด)?)$/); if (r && !/^(?:รถ|ของ|เงิน|ไฟแนนซ์|ป้าย|สลิป|เอกสาร|พัสดุ|อะไหล่|ช่าง|เซลส์|ทะเบียน|ใบ|งาน|โปร|ลีด|ใคร|ทุกคน|ยัง|เขา|เค้า|แฟน|ลูกค้า|คน)/.test(r[1])) m = [r[0], r[2], r[1]] }
  if (!m) return null
  const q = m[2].replace(/^คุณ\s*/, '').trim()
  if (/สลิป|เอกสาร|เงิน|รูป|บัตร|ส่ง|โอน/.test(q)) return null // (v1.0.2913) "มานะส่งสลิปมาแล้ว" = โอนเงิน ไม่ใช่มาตามนัด
  if (q.length < 2 || q.length > 40 || /ใคร|กี่|บ้าง|ไหม|มั้ย|สัปดาห์|อาทิตย์|เดือน|วันนี้|เมื่อวาน|ทำไม|\?/.test(q)) return null
  return { act: /^ไม่มา/.test(m[1]) ? 'noshow' : 'arrived', q }
}
// นัดโชว์รูมที่ยังเปิดอยู่ของลูกค้าคนนั้น: มาแล้ว = วันนี้ · ไม่มา = วันนี้หรือเมื่อวาน
export function pickOpenShowAppt(rows = [], q = '', today = '', act = 'arrived') {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const qd = String(q).replace(/\D/g, ''), qk = k(q)
  const from = act === 'noshow' ? new Date(Date.parse(today + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10) : today
  return rows.filter(r => r && !r.deleted && ['scheduled', 'confirmed', '', undefined].includes(r.status))
    .filter(r => { const d = String(r.date || '').slice(0, 10); return d >= from && d <= today })
    .filter(r => (qd.length >= 9 && String(r.phone || '').replace(/\D/g, '').endsWith(qd.slice(-9))) || (qk.length >= 2 && k(r.custName || r.customerName).includes(qk)))
    .sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`))
}
export async function lineApptArrive(env, accessToken, cmd, myName) {
  const today = todayBangkok()
  const rows = await runQuery(env, accessToken, 'appointments', 'date', 'DESCENDING', 500, ['date', 'time', 'status', 'custName', 'customerName', 'phone', 'salesperson', 'purpose', 'interestedIn', 'companyId', 'noshowFollowupAt', 'deleted']).catch(() => [])
  const mine = myName ? (rows || []).filter(r => normSalesName(r.salesperson) === normSalesName(myName)) : (rows || [])
  const hits = pickOpenShowAppt(mine, cmd.q, today, cmd.act)
  const name = r => r.custName || r.customerName || '-'
  const label = r => `🏬 ${name(r)} · ${formatThaiDate(String(r.date || '').slice(0, 10))}${r.time ? ' ' + r.time : ''}${r.purpose ? ` · ${r.purpose}` : ''}`
  if (!hits.length) {
    // (v1.0.1878) ไม่ใช่นัดโชว์รูม → ลองนัดทดลองขับวันนี้ (มาแล้ว = กำลังขับ · ไม่มา = no_show + นัดโทรตาม)
    if (cmd.act === 'noshow') {
      const r2 = await lineTdResult(env, accessToken, { q: cmd.q, result: null, status: 'no_show', note: '' }, myName)
      if (!/^🔍/.test(r2)) return r2
    } else {
      const tds = await runQuery(env, accessToken, 'test_drives', 'date', 'DESCENDING', 300, ['date', 'time', 'status', 'result', 'customerName', 'customerId', 'phone', 'staff', 'model', 'deleted']).catch(() => [])
      const tdHits = pickTdForResult((tds || []).filter(x => String(x.date || '').slice(0, 10) === today && (!myName || normSalesName(x.staff) === normSalesName(myName))), cmd.q, today)
      if (tdHits.length === 1) {
        const t = tdHits[0]
        const base0 = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
        const fields = { status: 'in_progress', startedAt: new Date().toISOString(), startedVia: 'line' }
        const q0 = [...Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`), 'currentDocument.exists=true'].join('&')
        const ok = await fetch(`${base0}/test_drives/${encodeURIComponent(t.id)}?${q0}`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, toFsValue(x)])) }) }).then(x => x.ok).catch(() => false)
        const first = String(t.customerName || cmd.q).split(/\s+/)[0]
        if (!ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
        // (v1.0.2494) ระหว่างลูกค้าขับ เตรียมใบเสนอไว้ให้ดูตอนกลับมา (ถ้ายังไม่มีใน 30 วัน)
        let qHint = ''
        try { const qs = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, ['customerId', 'phone', 'customerName', 'createdDate', 'status', 'deleted']).catch(() => []); if (!hasRecentQuote({ customerId: t.customerId, phone: t.phone, customerName: t.customerName }, qs || [], today)) qHint = `\n📄 ระหว่างขับ เตรียมใบเสนอไว้เลย: ออกใบเสนอ ${first}${t.model ? ' ' + t.model : ''}` } catch { qHint = '' }
        return `🚗 ${t.customerName || cmd.q} มาถึงแล้ว — กำลังทดลองขับ${t.model ? ` ${t.model}` : ''}\nขับเสร็จพิมพ์: ผลทดลองขับ ${first} สนใจมาก${qHint}`
      }
    }
    // (v1.0.2924) ลูกค้าแวะมาเองไม่ได้นัด → ลงว่ามาโชว์รูมวันนี้ให้เลย (เจอคนเดียวเท่านั้น)
    if (cmd.act === 'arrived') {
      const cs = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'firstContactAt', 'stage', 'isLost', 'companyId', 'deleted']).catch(() => [])
      const who = matchCustomers((cs || []).filter(c => !c.deleted && (!myName || normSalesName(c.assignedTo) === normSalesName(myName))), cmd.q)
      if (who.length > 1) return `🔍 "${cmd.q}" มี ${who.length} คน — พิมพ์ชื่อเต็มหรือเบอร์: ${who.slice(0, 5).map(c => custFullName(c)).join(' · ')}`
      if (who.length === 1) {
        const c = who[0], t = new Date().toISOString(), f = c.firstContactAt ? { lastContactAt: t } : { lastContactAt: t, firstContactAt: t }
        const ok = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customers/${encodeURIComponent(c.id)}?${Object.keys(f).map(k => `updateMask.fieldPaths=${k}`).join('&')}&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])) }) }).then(x => x.ok).catch(() => false)
        if (!ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
        const first = String(c.firstName || cmd.q).split(/\s+/)[0], r = await lineCallResult(env, accessToken, c, { via: 'visit', note: 'มาโชว์รูม (ไม่ได้นัด)' }, myName || String(c.assignedTo || '').trim() || 'เจ้าของ')
        let qh = ''
        if (!['booking', 'delivered'].includes(c.stage)) { const qs = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, ['customerId', 'phone', 'customerName', 'createdDate', 'status', 'deleted']).catch(() => null); if (qs && !hasRecentQuote({ customerId: c.id, phone: c.phone, customerName: custFullName(c) }, qs, today)) qh = `\n📄 ยังไม่มีใบเสนอราคา — พิมพ์: ออกใบเสนอ ${first}${c.interestedModel ? ' ' + c.interestedModel : ''}` }
        return `${r}${qh}\n🚗 ถ้าได้ลองขับ พิมพ์: ${first}ขับแล้วชอบมาก`
      }
    }
    return `🔍 ไม่พบนัดโชว์รูม/ทดลองขับ${cmd.act === 'noshow' ? 'วันนี้/เมื่อวาน' : 'วันนี้'}ของ "${cmd.q}"${myName ? ' (ค้นเฉพาะนัดของคุณ)' : ''}`
  }
  if (hits.length > 1) return [`พบ ${hits.length} นัด — พิมพ์ให้เจาะจงขึ้น (เช่นใส่เบอร์)`, ...hits.slice(0, 5).map(r => '• ' + label(r))].join('\n')
  const r = hits[0]
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const patch = async (col, id, fields) => {
    const q = [...Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`), 'currentDocument.exists=true'].join('&')
    const res = await fetch(`${base}/${col}/${encodeURIComponent(id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
    return !!res?.ok
  }
  const now = new Date().toISOString()
  // ลูกค้าในรายชื่อ (เบอร์ตรง 9 หลักท้าย) — มาแล้ว = บันทึกว่าติดต่อวันนี้ · ไม่มา = ผูกนัดโทรกับลูกค้าคนนั้น
  let cust = null
  const ph = String(r.phone || '').replace(/\D/g, '').slice(-9)
  if (ph.length === 9) {
    const cs = await runQuery(env, accessToken, 'customers', null, null, 5000, ['phone', 'firstName', 'deleted', 'firstContactAt']).catch(() => [])
    cust = (cs || []).find(c => !c.deleted && String(c.phone || '').replace(/\D/g, '').endsWith(ph)) || null
  }
  if (cmd.act === 'arrived') {
    if (!await patch('appointments', r.id, { status: 'arrived', arrivedAt: now, arrivedVia: 'line' })) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
    let touched = false
    if (cust) touched = await patch('customers', cust.id, cust.firstContactAt ? { lastContactAt: now } : { lastContactAt: now, firstContactAt: now })
    // (v1.0.2493) ลูกค้ามาถึงแล้วแต่ยังไม่มีใบเสนอราคา (30 วัน) → บอกคำสั่งออกใบเสนอ
    let qHint = ''
    if (cust) {
      try {
        const qs = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, ['customerId', 'phone', 'customerName', 'createdDate', 'status', 'deleted']).catch(() => [])
        if (!hasRecentQuote({ customerId: cust.id, phone: r.phone, customerName: name(r) }, qs || [], today)) qHint = `\n📄 ยังไม่มีใบเสนอราคา — พิมพ์: ออกใบเสนอ ${name(r).split(/\s+/)[0]}${r.interestedIn ? ' ' + r.interestedIn : ''}`
      } catch { qHint = '' }
    }
    return `🏪 บันทึกแล้ว: ${name(r)} มาถึงโชว์รูม${r.time ? ` (นัด ${r.time})` : ''}${touched ? '\n✅ อัปเดตว่าติดต่อลูกค้าวันนี้แล้ว' : !cust ? `\n🧲 ยังไม่อยู่ในรายชื่อลูกค้า — เพิ่มได้: ลีดใหม่ ${name(r).split(/\s+/)[0]} ${r.phone || '<เบอร์>'}` : ''}${qHint}`
  }
  if (!await patch('appointments', r.id, { status: 'noshow', noshowAt: now, noshowVia: 'line', noshowFollowupAt: now })) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const fu = buildNoShowFollowup(r, { customerId: cust?.id || '', today })
  let fuOk = false
  if (fu) {
    const r2 = await fetch(`${base}/followups`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries({ ...fu, companyId: r.companyId || null, via: 'line' }).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
    fuOk = !!r2?.ok
  }
  return `👻 บันทึกแล้ว: ${name(r)} ไม่มาตามนัด${fuOk ? '\n📞 เพิ่ม "โทรนัดใหม่" ในงานวันนี้แล้ว' : ''}\n💡 นัดใหม่: นัดโชว์รูม ${name(r).split(/\s+/)[0]} พรุ่งนี้ 14:00`
}
// (v1.0.1864) "ผลทดลองขับ <ลูกค้า> <สนใจมาก|อาจจะ|ไม่สนใจ|จองแล้ว|ไม่มา> [หมายเหตุ]" → { q, result, status, note }
// ผลตรงกับหน้า Test Drive (TD_RESULT) · ไม่มา = status no_show ไม่มีผล
export async function lineTdResult(env, accessToken, cmd, myName) {
  const today = todayBangkok()
  const rows = await runQuery(env, accessToken, 'test_drives', 'date', 'DESCENDING', 500, ['date', 'time', 'status', 'result', 'customerName', 'phone', 'staff', 'model', 'notes', 'customerId', 'companyId', 'deleted']).catch(() => [])
  const mine = myName ? (rows || []).filter(r => normSalesName(r.staff) === normSalesName(myName)) : (rows || [])
  const hits = pickTdForResult(mine, cmd.q, today)
  const label = r => `🚙 ${r.customerName || '-'}${r.model ? ` (${r.model})` : ''} · ${formatThaiDate(String(r.date || '').slice(0, 10))}${r.time ? ' ' + r.time : ''}`
  // (v1.0.2054) ไม่มีนัดไว้ก่อน (ลูกค้า walk-in ขับเลย) แต่เป็นลูกค้าในระบบคนเดียว → ลงทดลองขับวันนี้พร้อมผล
  if (!hits.length && cmd.status === 'done') {
    const cs = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'interestedModel', 'interestedVariant', 'companyId', 'isLost', 'lostReason', 'deleted']).catch(() => [])
    const pick = pickTouchTarget(myName ? (cs || []).filter(c => c && normSalesName(c.assignedTo) === normSalesName(myName)) : (cs || []), cmd.q)
    if (pick.customer) {
      const c = pick.customer, now = new Date()
      const hhmm = new Date(now.getTime() + 7 * 3600e3).toISOString().slice(11, 16)
      const rec = { customerName: custFullName(c), phone: c.phone || '', model: c.interestedModel || '', date: today, time: hhmm, staff: String(c.assignedTo || '').trim() || myName || '', status: 'done', result: cmd.result || null, notes: ['ทดลองขับ (ไม่ได้นัดล่วงหน้า) บันทึกทาง LINE', cmd.note].filter(Boolean).join('\n'), km: 0, duration: 30, customerId: c.id, via: 'line', companyId: c.companyId || null, createdAt: now.toISOString(), resultAt: now.toISOString(), resultVia: 'line' }
      const base0 = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
      const H0 = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
      const res0 = await fetch(`${base0}/test_drives`, { method: 'POST', headers: H0, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(rec).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
      if (!res0?.ok) return '⚠️ บันทึกผลไม่สำเร็จ ลองใหม่อีกครั้งครับ'
      const fu0 = buildTestDriveFollowup(rec, { status: 'done', result: rec.result }, today)
      let fuOk0 = false
      if (fu0) fuOk0 = !!(await fetch(`${base0}/followups`, { method: 'POST', headers: H0, body: JSON.stringify({ fields: Object.fromEntries(Object.entries({ ...fu0, companyId: rec.companyId, createdAt: rec.resultAt, via: 'line' }).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null))?.ok
      const first = String(c.firstName || cmd.q).trim().split(/\s+/)[0]
      const revived = await lineRevive(env, accessToken, c)
      return `✅ ลงทดลองขับวันนี้ + ผลแล้ว: 🚙 ${rec.customerName}${rec.model ? ` (${rec.model})` : ''} · ${formatThaiDate(today)} ${hhmm}\nผล: ${TD_RESULT_LABEL[rec.result || 'interested']}${cmd.note ? `\n📝 ${cmd.note.slice(0, 80)}` : ''}${fuOk0 ? `\n📞 นัดโทรตามพรุ่งนี้ให้แล้ว (${formatThaiDate(fu0.dueDate)})` : ''}${cmd.result !== 'notinterested' ? `\n📄 ออกใบเสนอต่อเลย พิมพ์: ออกใบเสนอ ${first} ${rec.model || '<รุ่น>'}` : ''}${revived}`
    }
  }
  if (!hits.length) return `🔍 ไม่พบทดลองขับที่ยังไม่บันทึกผลของ "${cmd.q}" (7 วันล่าสุด${myName ? ' · เฉพาะของคุณ' : ''})`
  if (hits.length > 1 && new Set(hits.map(r => String(r.customerName || '').trim())).size > 1) return [`พบ ${hits.length} คัน — พิมพ์ให้เจาะจงขึ้น (เช่นใส่เบอร์)`, ...hits.slice(0, 5).map(r => '• ' + label(r))].join('\n')
  const r = hits[0]
  const notes = [String(r.notes || '').trim(), cmd.note].filter(Boolean).join('\n').slice(0, 2000)
  const fields = { status: cmd.status, result: cmd.result || null, notes, resultAt: new Date().toISOString(), resultVia: 'line' }
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const q = [...Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`), 'currentDocument.exists=true'].join('&')
  const res = await fetch(`${base}/test_drives/${encodeURIComponent(r.id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
  if (!res?.ok) return '⚠️ บันทึกผลไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  // (v1.0.1866) นัดโทรตามพรุ่งนี้ให้เหมือนบันทึกในแอป
  const fu = buildTestDriveFollowup(r, fields, today)
  let fuOk = false
  if (fu) {
    const r2 = await fetch(`${base}/followups`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries({ ...fu, companyId: r.companyId || null, createdAt: fields.resultAt, via: 'line' }).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
    fuOk = !!r2?.ok
  }
  const tip = (fuOk ? `\n📞 นัดโทรตามพรุ่งนี้ให้แล้ว (${formatThaiDate(fu.dueDate)})` : '') + (cmd.status === 'no_show' ? '\n💡 นัดใหม่: นัดทดลองขับ ' + (r.customerName || cmd.q) + ' พรุ่งนี้ 14:00' : cmd.result === 'interested' || cmd.result === 'maybe' ? '\n💡 ส่งข้อความขอบคุณได้จากหน้า Test Drive' : '') + ((cmd.result === 'interested' || cmd.result === 'maybe') ? `\n📄 ออกใบเสนอต่อเลย พิมพ์: ออกใบเสนอ ${String(r.customerName || cmd.q).trim().split(/\s+/)[0]} ${r.model || '<รุ่น>'}` : '')
  // (v1.0.1871) ขับเสร็จ → ข้อความขอบคุณแยกกล่อง กดค้างคัดลอกส่งให้ลูกค้าเองได้ทันที (ระบบไม่ส่งหาลูกค้าเอง)
  const thanks = cmd.status === 'done' ? `${MSG_SPLIT}💬 ข้อความขอบคุณ (กดค้างที่กล่องถัดไป → คัดลอก → ส่งให้ลูกค้า)${MSG_SPLIT}${testDriveThanks(r, cmd.result, await tdPromoFor(env, accessToken, r, today))}` : ''
  return `✅ บันทึกผลแล้ว: ${label(r)}\nผล: ${TD_RESULT_LABEL[cmd.result || cmd.status]}${cmd.note ? `\n📝 ${cmd.note.slice(0, 80)}` : ''}${tip.replace('\n💡 ส่งข้อความขอบคุณได้จากหน้า Test Drive', '')}${thanks}`
}
// (v1.0.2477) โปรที่รุ่นนี้ได้วันนี้ สำหรับต่อท้ายข้อความขอบคุณหลังทดลองขับ
async function tdPromoFor(env, accessToken, r, today) {
  try {
    const rows = await runQuery(env, accessToken, 'sales_programs', null, null, 1000)
    const v = CATALOG.find(x => String(x.model || '').toLowerCase() === String(r.model || '').toLowerCase())
    const list = programsForCar(rows.filter(x => x && !x.deleted).map(x => ({ ...normalizeProgram(x), id: x.id })), { brand: v?.brand || '', model: r.model, date: today }).filter(p => CUSTOMER_TYPES.includes(p.type))
    if (!list.length) return null
    const s = carSummary(list)
    const lines = [s.customerCash ? `ส่วนลดรวม ${s.customerCash.toLocaleString('en-US')} บาท` : '', s.bestRate ? `ดอกเบี้ยพิเศษ ${s.bestRate.rate}%` : '', ...[...new Set(s.gifts)].map(g => `แถม ${g}`)].filter(Boolean)
    return { lines, until: list.map(p => p.dateTo).filter(Boolean).sort()[0] || '' }
  } catch { return null }
}
// (v1.0.2797) ออกใบเสนอ/นัดทดลองขับให้ลูกค้าที่เคยเสียดีล = กลับมาสนใจ → เอากลับเข้ารายชื่อที่ต้องตาม · คืนข้อความต่อท้าย
async function lineRevive(env, accessToken, c) {
  const now = new Date().toISOString(), p = unlostPatch(c, now)
  return p.revivedAt && c.id && await fsPatch(env, accessToken, 'customers', c.id, p, now).catch(() => false) ? `\n${REVIVED_LINE}` : ''
}
// (v1.0.1898) "ออกใบเสนอ <ลูกค้า> <รุ่น> [ลด X] [ดาวน์ N%] [N งวด]" → POST quotations (ร่าง) + ข้อความส่งลูกค้า
// พิมพ์ชื่อรุ่นย่อยมาเองไหม (พิมพ์มา = ไม่ใช้รุ่นย่อยของใบเดิม)
const typedVariant = (catalog, sp) => !!variantIn(sp.modelText, catalog.filter(x => x && x.model === sp.model))
export async function lineCreateQuote(env, accessToken, cmd, myName) {
  const [catalog, banks, customers, staff, negs, oldQuotes, progRows, shopCfg] = await Promise.all([
    lineCatalog(env, accessToken),
    runQuery(env, accessToken, 'finance_banks', null, null, 50, null).then(r => r.filter(b => b && !b.deleted)).catch(() => []),
    runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'companyId', 'isLost', 'lostReason', 'interestedModel', 'interestedVariant', 'interestedColor', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'companyId', 'companyIds', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'price_negotiations', null, null, 500, ['customer', 'customerId', 'phone', 'model', 'discount', 'status', 'sales', 'date', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 300, ['status', 'customerId', 'customerName', 'phone', 'vehicleLabel', 'brand', 'model', 'variant', 'color', 'regFee', 'accessories', 'discount', 'tradeIn', 'payType', 'downPayment', 'term', 'rate', 'promoUntil', 'createdDate', 'createdAt', 'bookingId', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => []),
    runQuery(env, accessToken, 'service_settings', null, null, 20, null).catch(() => []), // (v1.0.3275) ค่าจดทะเบียนที่ร้านตั้ง
  ])
  let sp = cmd.nameOnly ? null : splitNameModel(cmd.words, catalog, findModels)
  // (v1.0.2031) ไม่ใส่รุ่น → รุ่นที่ลูกค้าสนใจในแอป (ต้องเจอลูกค้าคนเดียว)
  if (!sp) {
    const pool = myName ? customers.filter(c => c && !c.deleted && normSalesName(c.assignedTo) === normSalesName(myName)) : customers.filter(c => c && !c.deleted)
    const one = matchCustomers(pool, cmd.words)
    const im = one.length === 1 ? carWanted(one[0]) : ''
    if (im) sp = splitNameModel(`${cmd.words} ${im}`, catalog, findModels)
    if (!sp) return one.length === 1 ? `🔍 ยังไม่รู้ว่า ${custFullName(one[0])} สนใจรุ่นไหน — พิมพ์รุ่นด้วย: ออกใบเสนอ ${cmd.words} S07` : one.length > 1 ? `🔍 ชื่อ "${cmd.words}" มี ${one.length} คน — พิมพ์ชื่อ-นามสกุลหรือเบอร์ + รุ่น: ออกใบเสนอ 0812345678 S07` : cmd.nameOnly ? `🔍 ไม่พบลูกค้า "${cmd.words}" — พิมพ์รุ่นด้วยได้: ออกใบเสนอ ${cmd.words} S07` : `🔍 ไม่พบรุ่นรถในข้อความ\n${QUOTE_CREATE_HELP}`
  }
  const mine = myName ? customers.filter(c => c && !c.deleted && normSalesName(c.assignedTo) === normSalesName(myName)) : customers.filter(c => c && !c.deleted)
  const hit = matchCustomers(mine, sp.name)
  const c = hit.length === 1 ? hit[0] : null
  // (v1.0.2831) ลูกค้ามีใบเดิมรุ่นนี้ (60 วัน) → ไม่พิมพ์รุ่นย่อย = รุ่นย่อยเดิม · ช่องที่ไม่ได้พิมพ์ใช้ของใบเดิม
  const since = new Date(Date.parse(todayBangkok() + 'T00:00:00Z') - 60 * 864e5).toISOString().slice(0, 10)
  const old = c ? earlierQuote({ customerId: c.id, phone: c.phone, customerName: custFullName(c), interestedModel: sp.model }, (oldQuotes || []).filter(q => String(q.createdDate || '') >= since)) : null
  // (v1.0.2944) "ลดเพิ่ม 10000" = บวกจากส่วนลดในใบเดิม
  if (cmd.more) {
    if (!old) return `🔍 ไม่พบใบเสนอเดิมของ "${sp.name}" (60 วันล่าสุด) — พิมพ์ยอดลดทั้งหมดแทน: ออกใบเสนอ ${sp.name} ลด ${cmd.discount}`
    cmd = { ...cmd, discount: cmd.discount + (Number(old.discount) || 0) }
  }
  const v0 = pickVariant(catalog, sp.model, sp.modelText)
  const v = (old?.variant && v0 && pickVariant(catalog, sp.model, sp.modelText + ' ' + old.variant)?.variant === old.variant && !typedVariant(catalog, sp) ? catalog.find(x => x.model === v0.model && x.variant === old.variant && Number(x.price) > 0) : null) || v0
  const term = cmd.months || 60
  const today = todayBangkok()
  // (v1.0.2470) แคมเปญที่ใช้ได้วันนี้กับรุ่นนี้ (หน้า "แคมเปญ & เงื่อนไขขาย") → ใส่ส่วนลด/ดอกเบี้ยดีสุด/ของแถมให้เหมือนกด ✨ ในแอป
  const camp = (() => { try { const list = programsForCar((progRows || []).filter(r => r && !r.deleted).map(r => ({ ...normalizeProgram(r), id: r.id })), { brand: v?.brand, model: v?.model, date: today }).filter(p => CUSTOMER_TYPES.includes(p.type)); return list.length ? { list, s: carSummary(list), best: bestRates(list, { months: term })[0] || null } : null } catch { return null } })()
  // (v1.0.3274) ดอกเบี้ยที่พิมพ์มา > แคมเปญ/เรทที่ร้านตั้ง (ตัวต่ำกว่า) · ไม่มีเลย = ไม่คิดค่างวด ไม่ใส่ตัวเลขเดาลงใบเสนอ
  const bankRate = realRates(banks)?.[term]?.rate ?? null
  const rate = cmd.rate ?? (camp?.best && (bankRate == null || camp.best.rate < bankRate) ? camp.best.rate : bankRate)
  const validUntil = quoteUntil(v, today, new Date(Date.parse(today + 'T00:00:00Z') + 30 * 864e5).toISOString().slice(0, 10))
  const sales = myName || String(c?.assignedTo || '').trim()
  // (v1.0.1905) มีส่วนลดที่อนุมัติแล้วของลูกค้าคนนี้/รุ่นนี้ → ไม่พิมพ์ส่วนลด = ใช้ยอดที่อนุมัติ · พิมพ์เอง = ใช้ได้ถึงยอดที่อนุมัติ
  const appr = approvedDiscountFor(negs, { name: c ? c.firstName : sp.name, customerId: c?.id || '', phone: c?.phone || '', model: sp.model, sales, today, norm: normSalesName })
  const campCash = cmd.discount == null && !appr && camp?.s.customerCash > 0 ? camp.s.customerCash : 0
  const discount = cmd.discount == null && appr ? appr.discount : cmd.discount == null && campCash ? campCash : cmd.discount
  // (v1.0.2110) ลูกค้ามีรถเทิร์นที่ประเมินราคาแล้ว → หักมูลค่าเทิร์น (สุทธิหลังหักหนี้) ในใบเสนอ
  const ti = c ? tradeInForCustomer(await runQuery(env, accessToken, 'trade_ins', null, null, 1000, ['customer', 'customerId', 'oldCar', 'offerPrice', 'outstandingLoan', 'status', 'date', 'deleted']).catch(() => []), { customerId: c.id, name: custFullName(c) }) : null
  let rec = quoteRecordFromLine({ customer: c || {}, name: sp.name, v, discount: discount || 0, downPct: cmd.downPct, downAmount: cmd.downAmount || 0, months: cmd.months, rate, sales, today, validUntil, approvedDiscount: Math.max(appr?.discount || 0, campCash), tradeIn: ti?.net || 0, cash: !!cmd.cash, regFee: regFeeOf((shopCfg || []).find(d => d?.id === 'quote')) })
  if (!rec && cmd.downAmount) return `⚠️ ดาวน์ ฿${cmd.downAmount.toLocaleString('en-US')} ต้องน้อยกว่าราคารถหลังหักส่วนลด — ลองใหม่ เช่น ดาวน์ 2 แสน หรือ ดาวน์ 20%`
  if (!rec) return `⚠️ ส่วนลด ฿${(cmd.discount || 0).toLocaleString('en-US')} เกิน 15% ของราคา หรือไม่พบราคา ${sp.model} — ขอส่วนลดก่อน: ขอส่วนลด ${sp.name} ${sp.model} ${cmd.discount}`
  if (rec && camp) {
    const until = camp.list.map(p => String(p.dateTo || '').slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] || ''
    Object.assign(rec, { programIds: camp.list.map(p => p.id).filter(Boolean), ...(until ? { promoUntil: until } : {}), ...(rate === camp.best?.rate && !cmd.cash ? { financeCo: camp.best.financeCo || '' } : {}) })
    if (camp.s.gifts.length) rec.notes = `ออกจาก LINE · แถม ${camp.s.gifts.join(', ')}`
    rec._campLine = `🎯 แคมเปญ: ${camp.list.slice(0, 3).map(p => p.title).join(', ')}${camp.list.length > 3 ? ' …' : ''}${until ? ` (ถึง ${until.slice(8, 10)}/${until.slice(5, 7)})` : ''}${campCash ? ` · ลด ${'฿' + campCash.toLocaleString('en-US')}` : ''}${rate === camp.best?.rate && !cmd.cash ? ` · ดอกเบี้ย ${rate}%${camp.best.financeCo ? ' ' + camp.best.financeCo : ''}` : ''}${camp.s.gifts.length ? ` · แถม ${camp.s.gifts.join(', ')}` : ''}`
  }
  let kept = []
  if (old) ({ rec, kept } = inheritQuote(rec, old, { cmd, today, keepDiscount: cmd.discount == null && !appr && !campCash }))
  const campLine = rec?._campLine || ''
  if (rec) delete rec._campLine
  const companyId = c?.companyId || staffCompanyFor(staff, sales) || null
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  // (v1.0.2544) ลิงก์ใบเสนอออนไลน์ติดไปกับข้อความส่งลูกค้า — ลูกค้าเปิดเมื่อไหร่ LINE แจ้งเซลส์
  Object.assign(rec, { shareToken: newShareToken(), shareAt: new Date().toISOString() })
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const fields = Object.fromEntries(Object.entries({ ...rec, ...(companyId ? { companyId } : {}), createdAt: new Date().toISOString() }).map(([k, x]) => [k, toFsValue(x)]))
  const res = await fetch(`${base}/quotations?documentId=${id}`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) }).catch(() => null)
  if (!res?.ok) return '⚠️ บันทึกใบเสนอราคาไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const fmt = n => '฿' + Math.round(n).toLocaleString('en-US')
  // (v1.0.2523) ลูกค้าเคยเอาใบเสนอร้านอื่นมา → เทียบราคาสุทธิใบนี้ให้ทันที
  let rivalTxt = ''
  try {
    const rd = await runQuery(env, accessToken, 'ai_documents', 'createdAt', 'DESCENDING', 300, ['category', 'rival', 'status', 'savedTo', 'customerName', 'createdAt', 'deleted']).catch(() => [])
    const rv = rivalForCustomer((rd || []).filter(d => d && !d.deleted), { customerId: c?.id || '', name: rec.customerName, today })
    if (rv) rivalTxt = [rivalLine(rv.rival), rivalGapText(rv.rival, { price: rec.basePrice, discount: rec.discount })].filter(Boolean).join('\n')
  } catch { rivalTxt = '' }
  const head = [`✅ ออกใบเสนอราคาแล้ว (ร่าง): ${rec.customerName} · ${rec.vehicleLabel}`,
    `ราคา ${fmt(rec.basePrice)} + ค่าจด ${fmt(rec.regFee)}${rec.discount ? ` − ส่วนลด ${fmt(rec.discount)}${appr && cmd.discount == null ? ' (ที่อนุมัติแล้ว)' : ''}` : ''}${rec.tradeIn ? ` − รถเทิร์น${ti?.car ? ' ' + ti.car : ''} ${fmt(rec.tradeIn)}` : ''} = ${fmt(rec.finalPrice)}`,
    rec.payType === 'cash' ? '💵 ชำระเงินสด (ไม่คิดค่างวด)' : rec.rate == null ? `ดาวน์ ${fmt(rec.downPayment)} · ${rec.term} งวด\n⚠️ ยังไม่ได้คิดค่างวด เพราะร้านยังไม่ได้ตั้งดอกเบี้ย ${rec.term} งวด — พิมพ์คำสั่งเดิมต่อท้ายด้วย "ดอก 2.5" (ใส่ตามที่ไฟแนนซ์แจ้ง)` : `ดาวน์ ${fmt(rec.downPayment)} · ผ่อน ${fmt(rec.monthlyPayment)} × ${rec.term} งวด (${rec.rate}%)${(cmd.downPct == null && !cmd.downAmount) || !cmd.months ? ' · เปลี่ยนได้: ดาวน์ 20% 72 งวด' : ''}`,
    kept.length ? `📄 ใช้ตามใบเดิม ${formatThaiDate(String(old.createdDate || '').slice(0, 10))}: ${kept.join(' · ')}` : '',
    campLine,
    rivalTxt,
    c ? (await lineRevive(env, accessToken, c)).trim() : `ℹ️ ไม่ได้ผูกกับลูกค้าในระบบ${hit.length > 1 ? ' (ชื่อซ้ำหลายราย)' : ''} — เพิ่มลูกค้า: ลีดใหม่ ${sp.name} <เบอร์>`,
    // (v1.0.1970) ลูกค้าคนนี้มีใบที่ยังเปิดอยู่แล้ว → บอกไว้ (ใบเก่ายังขึ้นเตือนตาม) พร้อมวิธีปิด
    (o => o.length ? `ℹ️ มีใบเสนอเดิมที่ยังเปิดอยู่ ${o.length} ใบ (ล่าสุด${o[0].vehicleLabel ? ' ' + String(o[0].vehicleLabel).trim() : ''} ${formatThaiDate(String(o[0].createdDate || '').slice(0, 10))}) — ไม่ใช้แล้วเปิดในแอปกด ✗ ลูกค้าไม่เอา` : '')(c ? quotesByCustomer(oldQuotes || [])(c).filter(q => ['draft', 'sent'].includes(q.status || 'draft') && !q.bookingId) : []),
    `📤 ส่งให้ลูกค้าแล้วพิมพ์: ใบเสนอ ${rec.customerName.split(' ')[0]} ส่งแล้ว`].filter(Boolean).join('\n')
  return head + appPageLine(env, '/crm/quotation?open=' + encodeURIComponent(id), 'พิมพ์/แก้ไขในแอป') + `${MSG_SPLIT}💬 ข้อความส่งลูกค้า (กดค้างที่กล่องถัดไป → คัดลอก)${MSG_SPLIT}${quoteText(rec, rec.accessories || [])}\n📄 ดูใบเสนอออนไลน์ กดจอง/นัดดูรถได้: ${quoteShareUrl(rec.shareToken)}`
}
// (v1.0.1895) "ใบเสนอ <ลูกค้า> ตกลง|ไม่เอา [เหตุผล]|ส่งแล้ว" → PATCH quotations (+ ปิดนัดโทรตามใบนี้เมื่อไม่เอา)
// (v1.0.1982) เสียดีลจาก LINE → ใบเสนอที่ยังเปิด (ร่าง/ส่งแล้ว/ตกลงแต่ยังไม่จอง) ของลูกค้าคนนั้น = ลูกค้าไม่เอา + ปิดนัดโทรถามผล
export async function lineTeamBrief(env, accessToken) {
  const today = todayBangkok()
  const [customers, followups] = await Promise.all([
    runQuery(env, accessToken, 'customers', null, null, 5000, ['assignedTo', 'stage', 'temperature', 'isLost', 'bookingId', 'createdAt', 'lastContactAt', 'deleted']),
    runQuery(env, accessToken, 'followups', null, null, 5000, ['customerId', 'status', 'dueDate', 'deleted'], ['status', 'pending']).catch(() => []),
  ])
  const st = teamStats({ customers, followups, today })
  const text = teamBriefText(st, formatThaiDate(today))
  // + ติดต่อลูกค้าแล้ววันนี้ (lastContactAt วันนี้) ต่อเซลส์
  const bkk = v => { const d = v ? new Date(v) : null; return d && !isNaN(d) ? new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10) : '' }
  const n = new Map()
  ;(customers || []).filter(c => c && !c.deleted && bkk(c.lastContactAt) === today).forEach(c => { const k = String(c.assignedTo || '').trim() || 'ยังไม่มีผู้ดูแล'; n.set(k, (n.get(k) || 0) + 1) })
  const contacted = [...n.entries()].sort((a, b) => b[1] - a[1])
  return text + (contacted.length ? `\n☎️ ติดต่อลูกค้าแล้ววันนี้: ${contacted.slice(0, 10).map(([k, v]) => `${k} ${v}`).join(' · ')}` : '\n☎️ วันนี้ยังไม่มีใครบันทึกการติดต่อลูกค้า')
}

export async function lineSetInterest(env, accessToken, c, model, staff, variant = '', { quiet = false, also = '' } = {}) {
  const want = variant || model
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const name = custFullName(c)
  const first = String(c.firstName || name).trim().split(/\s+/)[0]
  const tip = `\n💡 ต่อเลย: "ออกใบเสนอ ${first} ${want}" · "นัดทดลองขับ ${first} พรุ่งนี้ 10 โมง"`
  if (String(c.interestedModel || '').trim() === model && String(c.interestedVariant || '') === variant) return `ℹ️ ${name} สนใจ ${want} อยู่แล้วครับ${tip}`
  const now = new Date().toISOString()
  const res = await fetch(`${base}/customers/${encodeURIComponent(c.id)}?updateMask.fieldPaths=interestedModel&updateMask.fieldPaths=interestedVariant&updateMask.fieldPaths=updatedAt&currentDocument.exists=true`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { interestedModel: { stringValue: model }, interestedVariant: { stringValue: variant }, updatedAt: { timestampValue: now } } }),
  }).catch(() => null)
  if (!res?.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const old = carWanted(c)
  const s = v => ({ stringValue: String(v ?? '') })
  if (!quiet) await fetch(`${base}/customer_notes`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { customerId: s(c.id), customer: s(name), type: s('internal'), text: s((old ? `เปลี่ยนรุ่นที่สนใจ ${old} → ${want}` : `สนใจ ${want}`) + (also ? ` · กำลังเทียบกับ ${also}` : '')), staff: s(staff), time: s(now), pinned: { booleanValue: false }, via: s('line'), companyId: c.companyId ? s(c.companyId) : { nullValue: null } } }) }).catch(() => null)
  return `🚗 บันทึกว่า ${name} สนใจ ${want}${old ? ` (เดิม ${old})` : ''}${also ? ` · กำลังเทียบกับ ${also}` : ''} แล้วครับ${also ? `\n💡 เทียบให้ลูกค้า: "เทียบ ${model} กับ ${also}"` : ''}${tip}`
}

// (v1.0.2098) เปิดใบยื่นไฟแนนซ์จาก LINE — รุ่นที่ลูกค้าสนใจ + ราคาแคตตาล็อก + ดาวน์/งวด (ไม่ระบุ = 20% 60 งวด) + เรทของไฟแนนซ์ที่บอก (ไม่มี = ต่ำสุด/ค่าเริ่มต้น)
// มีใบที่ยังไม่จบอยู่แล้ว = ไม่เปิดซ้ำ บอกสถานะ/เอกสารแทน · ตามด้วยรายการเอกสารตามอาชีพ + ข้อความขอเอกสารส่งลูกค้า
export async function lineFinApply(env, accessToken, c, cmd, staff) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const name = custFullName(c)
  const first = String(c.firstName || name).trim().split(/\s+/)[0]
  const [apps, banks, catalog, aiDocs, programs] = await Promise.all([
    runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'documents', 'occupation', 'bank', 'submittedDate', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'finance_banks', null, null, 50, null).then(r => (r || []).filter(b => b && !b.deleted)).catch(() => []),
    lineCatalog(env, accessToken).catch(() => []),
    // (v1.0.2684) เอกสารลูกค้าที่ AI อ่านเข้าแฟ้มแล้ว → ติ๊กให้ตั้งแต่เปิดใบ
    runQuery(env, accessToken, 'ai_documents', 'createdAt', 'DESCENDING', 400, ['category', 'title', 'summary', 'status', 'savedTo', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => []), // (v1.0.2940) ดอกเบี้ยแคมเปญ
  ])
  const open = pickFinApp(apps || [], c)
  if (open) return `ℹ️ ${name} มีใบยื่นไฟแนนซ์อยู่แล้ว${open.bank ? ` (${open.bank})` : ''} · สถานะ ${({ draft: 'ร่าง', submitted: 'ส่งแล้ว', pending: 'รออนุมัติ', approved: 'อนุมัติ' })[open.status] || open.status || '-'}\n💡 ดูเอกสาร: "${first}ขาดเอกสารอะไร" · ผลออกแล้ว: "${first}ไฟแนนซ์ผ่านแล้ว"` + appPageLine(env, '/finance/application', 'ใบยื่นไฟแนนซ์')
  const model = cmd.model || carWanted(c)
  if (!model) return `🤔 ยังไม่รู้ว่า ${name} สนใจรุ่นไหน — บอกก่อน: "${first}สนใจ S07" แล้วพิมพ์ "ยื่นไฟแนนซ์ ${first}" อีกครั้ง`
  const downPct = cmd.downPct != null ? cmd.downPct : 20, months = cmd.months || 60
  const spec0 = parsePaySpec(`ผ่อน ${model} ดาวน์ ${downPct}% ${months} งวด`, catalog)
  if (!spec0) return `🤔 ไม่พบราคารุ่น "${model}" ในแคตตาล็อก — เปิดใบในแอปแทน` + appPageLine(env, '/finance/application', 'ยื่นไฟแนนซ์ในแอป')
  const nk = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const bankRow = cmd.bank ? (banks || []).find(b => nk(b.name) && (nk(b.name).includes(nk(cmd.bank)) || nk(cmd.bank).includes(nk(b.name)))) : null
  // ระบุธนาคาร = เรทของธนาคารนั้น (แคมเปญ/ที่ตั้งเอง ใช้ตัวที่ต่ำกว่า) · ไม่ระบุ = ต่ำสุดที่ดาวน์นี้ใช้ได้
  const bankCamp = cmd.bank ? bestProgramRate(programRates(programs, { car: spec0.car, today: todayBangkok() }).filter(r => nk(r.name).includes(nk(cmd.bank)) || nk(cmd.bank).includes(nk(r.name))), months, downPct) : null
  const bankOwn = Number(bankRow?.rates?.[months]) > 0 ? Number(bankRow.rates[months]) : null
  const rate = bankCamp || bankOwn != null ? Math.min(bankCamp?.rate ?? 99, bankOwn ?? 99) : realSpecRate(withRealRates(spec0, banks, programs, todayBangkok()), months, downPct)
  const price = spec0.price
  const d = rate == null ? { ...flatMonthly(price, downPct, months, 0), monthly: 0 } : flatMonthly(price, downPct, months, rate) // ไม่มีเรทจริง = ยังไม่คิดค่างวด
  const occ = c.occupation || ''
  const had = finAppPrefillFromDoc(c, '', (aiDocs || []).filter(x => x && !x.deleted && x.category === 'customer_doc' && x.status === 'saved' && x.savedTo?.customerId === c.id && !x.savedTo?.other).map(x => `${x.title || ''} ${x.summary || ''}`), occ).documents
  const today = todayBangkok(), now = new Date().toISOString()
  const s = v => ({ stringValue: String(v ?? '') }), n = v => ({ integerValue: String(Math.round(Number(v) || 0)) })
  const fields = {
    custName: s(name), phone: s(c.phone || ''), vehicle: s(spec0.car ? spec0.car.replace(' (รุ่นเริ่มต้น)', '') : model), vehiclePrice: n(price), downPayment: n(d.down), loanAmount: n(d.loan), tenure: n(months),
    bank: s(bankRow?.name || cmd.bank || ''), monthlyPayment: n(d.monthly), rate: rate == null ? { nullValue: null } : { doubleValue: rate }, occupation: occ ? s(occ) : { nullValue: null },
    status: s('submitted'), submittedDate: s(today), approvedDate: { nullValue: null }, note: s(`เปิดจาก LINE โดย ${staff}`), documents: { arrayValue: { values: had.map(s) } },
    bookingId: { nullValue: null }, customerId: s(c.id), companyId: c.companyId ? s(c.companyId) : { nullValue: null }, createdAt: { timestampValue: now }, via: s('line'),
  }
  const res = await fetch(`${base}/finance_applications`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) }).catch(() => null)
  if (!res?.ok) return '⚠️ เปิดใบยื่นไฟแนนซ์ไม่สำเร็จ ลองใหม่ หรือเปิดในแอปครับ'
  const fmt = x => Number(x).toLocaleString('en-US')
  const lines = [`🏦 เปิดใบยื่นไฟแนนซ์ ${name} แล้วครับ`, `🚗 ${fields.vehicle.stringValue} ${fmt(price)} · ดาวน์ ${downPct}% (${fmt(d.down)}) · ยอดจัด ${fmt(d.loan)}`, `💳 ${months} งวด ${rate == null ? '· ยังไม่ได้คิดค่างวด (ร้านยังไม่ได้ตั้งดอกเบี้ยงวดนี้ ใส่ในแอปได้)' : `ดอก ${rate}% → ${fmt(d.monthly)}/เดือน`}${fields.bank.stringValue ? ` · ${fields.bank.stringValue}` : ' · ยังไม่ระบุไฟแนนซ์ (แก้ในแอป)'}`]
  const aff = rate == null ? '' : affordLine({ ...spec0, rate, downPct, months }, c.monthlyIncome, c.monthlyDebt)
  if (aff) lines.push(aff)
  const missing = docsFor(occ).filter(x => !had.includes(x))
  if (had.length) lines.push('', `✅ ติ๊กเอกสารที่ส่งให้ AI อ่านแล้ว: ${had.join(' · ')}`, missing.length ? `📌 ยังขาด: ${missing.join(' · ')}` : '🎉 เอกสารครบแล้ว ส่งไฟแนนซ์ได้เลย')
  else lines.push('', `📄 เอกสาร${occ ? ` (${occ})` : ' (ยังไม่ระบุอาชีพ — บอกได้: "' + first + 'เป็นพนักงานบริษัท")'}: ${docsFor(occ).join(' · ')}`)
  lines.push(`💡 ได้เอกสารแล้วพิมพ์: "${first}ได้บัตรประชาชนแล้ว" · ผลออก: "${first}ไฟแนนซ์ผ่านแล้ว"`)
  return lines.join('\n') + appPageLine(env, '/finance/application', 'ใบยื่นไฟแนนซ์') + (had.length && !missing.length ? '' : `${MSG_SPLIT}💬 ข้อความขอเอกสาร (กดค้างที่กล่องถัดไป → คัดลอก)${MSG_SPLIT}${had.length ? finDocsMissingText(missing, name) : finDocsCustomerText(occ, name)}`)
}

// (v1.0.2079) เอกสารไฟแนนซ์ของลูกค้าคนนี้: ติ๊กที่ได้แล้วในใบยื่นไฟแนนซ์ (finance_applications.documents) / บอกว่ายังขาดอะไร
export async function lineFinDocsGot(env, accessToken, c, cmd) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const name = custFullName(c)
  const first = String(c.firstName || name).trim().split(/\s+/)[0]
  const apps = await runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'documents', 'occupation', 'bank', 'submittedDate', 'deleted']).catch(() => [])
  const app = pickFinApp(apps || [], c)
  if (!app && cmd.ask) {
    const aiDocs = await runQuery(env, accessToken, 'ai_documents', 'createdAt', 'DESCENDING', 400, ['category', 'title', 'summary', 'status', 'savedTo', 'deleted']).catch(() => [])
    const al = aiDocsHaveLines(c, aiDocs)
    if (al.length) return [`📄 ยังไม่มีใบยื่นไฟแนนซ์ของ ${name} ในแอป`, ...al, `💡 เปิดใบยื่น: "ยื่นไฟแนนซ์ ${first} <ชื่อไฟแนนซ์>" — ติ๊กเอกสารที่ได้แล้วให้เอง`].join('\n') + appPageLine(env, '/finance/application', 'ยื่นไฟแนนซ์ในแอป')
  }
  if (!app && cmd.ask) { const o = OCC_DOCS[c.occupation] ? c.occupation : ''; return [`📄 ยังไม่มีใบยื่นไฟแนนซ์ของ ${name} ในแอป`, `📋 เอกสารที่ต้องเตรียม${o ? ` (${o})` : ' (ยังไม่รู้อาชีพ ใช้ชุดพนักงานประจำ)'}`, ...docsFor(o).map(d => '☐ ' + d), `💡 เปิดใบยื่น: "ยื่นไฟแนนซ์ ${first} <ชื่อไฟแนนซ์>"`, '', '— ข้อความส่งลูกค้า (กดค้างคัดลอก) —', finDocsCustomerText(o, first)].join('\n') } // (v1.0.3123)
  if (!app) return `📄 ยังไม่มีใบยื่นไฟแนนซ์ของ ${name} ในแอปครับ\n💡 เปิดใบเลย: "ยื่นไฟแนนซ์ ${first} <ชื่อไฟแนนซ์> ดาวน์ 20% 60 งวด" แล้วค่อยพิมพ์ "${first}ได้บัตรประชาชนแล้ว" อีกครั้ง\n💡 ดูรายการเอกสาร: "เอกสารไฟแนนซ์ ${first}"` + appPageLine(env, '/finance/application', 'ยื่นไฟแนนซ์ในแอป')
  const occ = app.occupation || c.occupation || ''
  const need = docsFor(occ)
  let docs = Array.isArray(app.documents) ? app.documents.slice() : []
  let added = []
  if (cmd.all) added = need.filter(d => !docs.includes(d))
  else if (cmd.said) {
    const hit = matchDocNames(cmd.said, need)
    if (!hit.length) return `🤔 ไม่แน่ใจว่า "${cmd.said}" คือเอกสารไหนในรายการของ ${name}\nรายการ: ${need.join(' · ')}\nพิมพ์แบบนี้: "${first}ได้บัตรประชาชน ทะเบียนบ้านแล้ว" / "${first}ส่งสลิปแล้ว"`
    added = hit.filter(d => !docs.includes(d))
  }
  const fields = {}
  if (added.length) {
    docs = [...docs, ...added]
    fields.documents = { arrayValue: { values: docs.map(d => ({ stringValue: d })) } }
  }
  if (!app.occupation && c.occupation) fields.occupation = { stringValue: c.occupation }
  if (Object.keys(fields).length) {
    fields.updatedAt = { timestampValue: new Date().toISOString() }
    const mask = Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`).join('&')
    const res = await fetch(`${base}/finance_applications/${encodeURIComponent(app.id)}?${mask}&currentDocument.exists=true`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
    }).catch(() => null)
    if (!res?.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  }
  const pg = docsProgress(docs, occ)
  const lines = []
  if (added.length) lines.push(`✅ ติ๊กเอกสาร ${name}: ${added.join(' · ')}`)
  else if (!cmd.ask) lines.push(`ℹ️ ${name}: ติ๊กไว้ครบตามที่บอกอยู่แล้วครับ`)
  lines.push(`📄 ${name}${app.bank ? ` (${app.bank})` : ''} · เอกสาร ${pg.have.length}/${pg.need.length}${occ ? ` · ${occ}` : ' · ยังไม่ระบุอาชีพ'}`)
  if (pg.missing.length) lines.push('ยังขาด: ' + pg.missing.map(d => '☐ ' + d).join('  '))
  else lines.push(`🎉 เอกสารครบแล้ว — ส่งไฟแนนซ์ได้เลยครับ${app.status === 'draft' ? `\n📤 ส่งแล้วพิมพ์: "${first}ส่งไฟแนนซ์แล้ว" (อัปเดตใบเป็นส่งแล้ว รอผล)` : `\n✅ ผลออกแล้วพิมพ์: "${first}ไฟแนนซ์ผ่านแล้ว" / "…ไม่ผ่าน"`}`)
  if (!occ) lines.push(`💡 บอกอาชีพให้ได้รายการตรงขึ้น: "${first}เป็นพนักงานบริษัท"`)
  let out = lines.join('\n') + appPageLine(env, '/finance/application', 'ใบยื่นไฟแนนซ์')
  if (pg.missing.length) out += `${MSG_SPLIT}💬 ข้อความตามเอกสารที่ขาด (กดค้างที่กล่องถัดไป → คัดลอก)${MSG_SPLIT}${finDocsMissingText(pg.missing, name)}`
  return out
}

// (v1.0.2083) รถเทิร์น: ลูกค้าคนนี้มีรายการที่ยังประเมินอยู่แล้ว = เติมรุ่น/ปี/ไมล์ที่บอกเพิ่ม · ไม่มี = เปิดรายการใหม่ (รอประเมิน) + โน้ต
// (v1.0.2115) ลูกค้าตกลง/ไม่เอาราคารับเทิร์น → PATCH สถานะรายการรถเทิร์นที่ยังเปิด
export async function lineTradeInResult(env, accessToken, c, cmd) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const H = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const name = custFullName(c)
  const first = String(c.firstName || name).trim().split(/\s+/)[0]
  const rows = await runQuery(env, accessToken, 'trade_ins', null, null, 1000, ['customer', 'customerId', 'oldCar', 'status', 'offerPrice', 'outstandingLoan', 'date', 'deleted']).catch(() => [])
  const nm = x => String(x || '').replace(/\s+/g, '')
  const open = (rows || []).filter(r => r && !r.deleted && ['appraisal', 'offered', 'accepted'].includes(r.status) && (r.customerId === c.id || (!r.customerId && nm(r.customer) === nm(name))))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
  if (!open) return `🔍 ยังไม่มีรายการรถเทิร์นที่เปิดอยู่ของ ${name}\n💡 บันทึกราคาก่อน: "รถเทิร์น${first} 3 แสน"`
  const f = { status: { stringValue: cmd.result }, updatedAt: { timestampValue: new Date().toISOString() } }
  const mask = Object.keys(f).map(k => `updateMask.fieldPaths=${k}`).join('&')
  const ok = (await fetch(`${base}/trade_ins/${encodeURIComponent(open.id)}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) }).catch(() => null))?.ok
  if (!ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const car = open.oldCar && open.oldCar !== '—' ? ` (${open.oldCar})` : ''
  const offer = Number(open.offerPrice) || 0, net = Math.max(offer - (Number(open.outstandingLoan) || 0), 0)
  return cmd.result === 'accepted'
    ? `✅ ${name} ตกลงราคารับเทิร์น${car}${offer ? ` ฿${net.toLocaleString('en-US')} (สุทธิ)` : ''}\n📄 ออกใบเสนอ/ใบจองต่อ: "ออกใบเสนอ ${first}" (หักเทิร์นให้เอง)` + appPageLine(env, '/dms/tradein', 'หน้ารถเทิร์น')
    : `❌ บันทึกว่า ${name} ไม่เอาราคารับเทิร์น${car} แล้ว — ใบเสนอใหม่จะไม่หักเทิร์น\n💡 ถ้ามีใบเสนอเดิมที่หักเทิร์นไว้ ออกใบใหม่: "ออกใบเสนอ ${first}"`
}

// (v1.0.2111) ราคารับเทิร์นของลูกค้า → รายการรถเทิร์นที่ยังเปิด (ไม่ปฏิเสธ/ไม่ขายต่อ) = เสนอราคาแล้ว · ไม่มีรายการ → เปิดใหม่
export async function lineTradeInPrice(env, accessToken, c, cmd, staff) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const H = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const s = v => ({ stringValue: String(v ?? '') }), n = v => ({ integerValue: String(Math.round(Number(v) || 0)) })
  const name = custFullName(c)
  const first = String(c.firstName || name).trim().split(/\s+/)[0]
  const now = new Date().toISOString(), today = todayBangkok()
  const rows = await runQuery(env, accessToken, 'trade_ins', null, null, 1000, ['customer', 'customerId', 'oldCar', 'status', 'offerPrice', 'outstandingLoan', 'date', 'deleted']).catch(() => [])
  const nm = x => String(x || '').replace(/\s+/g, '')
  const open = (rows || []).filter(r => r && !r.deleted && !['declined', 'sold', 'received'].includes(r.status) && (r.customerId === c.id || (!r.customerId && nm(r.customer) === nm(name))))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0]
  let ok
  if (open) {
    const f = { offerPrice: n(cmd.offer), status: s(open.status === 'accepted' ? 'accepted' : 'offered'), updatedAt: { timestampValue: now }, ...(cmd.loan != null ? { outstandingLoan: n(cmd.loan) } : {}), ...(open.customerId ? {} : { customerId: s(c.id) }) }
    const mask = Object.keys(f).map(k => `updateMask.fieldPaths=${k}`).join('&')
    ok = (await fetch(`${base}/trade_ins/${encodeURIComponent(open.id)}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) }).catch(() => null))?.ok
  } else {
    ok = (await fetch(`${base}/trade_ins`, { method: 'POST', headers: H, body: JSON.stringify({ fields: {
      customer: s(name), customerId: s(c.id), oldCar: s('—'), plate: s('—'), mileage: n(0), grade: s('-'), marketPrice: n(0), offerPrice: n(cmd.offer), outstandingLoan: n(cmd.loan || 0),
      accidentHistory: { booleanValue: false }, status: s('offered'), newCar: s(c.interestedModel || '—'), date: s(today), createdBy: s(staff), via: s('line'), createdAt: { timestampValue: now },
      companyId: c.companyId ? s(c.companyId) : { nullValue: null } } }) }).catch(() => null))?.ok
  }
  if (!ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const loan = cmd.loan != null ? cmd.loan : Number(open?.outstandingLoan) || 0
  const fmt = v => '฿' + Math.round(v).toLocaleString('en-US')
  const car = open && open.oldCar && open.oldCar !== '—' ? ` (${open.oldCar})` : ''
  return [`🔄 บันทึกราคารับเทิร์นของ ${name}${car}: ${fmt(cmd.offer)}${loan ? ` − ค้างไฟแนนซ์ ${fmt(loan)} = สุทธิ ${fmt(Math.max(cmd.offer - loan, 0))}` : ''}`,
    `📄 ออกใบเสนอราคาจะหักให้เอง: "ออกใบเสนอ ${first}"`, ...(open ? [] : [`💡 บอกรุ่นรถเก่าเพิ่มได้: "${first}มีรถเทิร์น ซิตี้ 2018"`])].join('\n') + appPageLine(env, '/dms/tradein', 'หน้ารถเทิร์น')
}

export async function lineTradeInAdd(env, accessToken, c, cmd, staff, { quiet = false } = {}) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const H = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const s = v => ({ stringValue: String(v ?? '') })
  const name = custFullName(c)
  const first = String(c.firstName || name).trim().split(/\s+/)[0]
  const now = new Date().toISOString(), today = todayBangkok()
  const oldCar = [cmd.car, cmd.year ? String(cmd.year) : ''].filter(Boolean).join(' ')
  const rows = await runQuery(env, accessToken, 'trade_ins', null, null, 1000, ['customer', 'customerId', 'oldCar', 'status', 'mileage', 'deleted']).catch(() => [])
  const open = (rows || []).filter(r => r && !r.deleted && r.status === 'appraisal' && (r.customerId === c.id || (!r.customerId && String(r.customer || '').replace(/\s+/g, '') === name.replace(/\s+/g, ''))))[0]
  let ok, updated = false
  if (open) {
    const f = { updatedAt: { timestampValue: now } }
    if (oldCar) f.oldCar = s(oldCar)
    if (cmd.mileage) f.mileage = { integerValue: String(cmd.mileage) }
    if (!open.customerId) f.customerId = s(c.id)
    const mask = Object.keys(f).map(k => `updateMask.fieldPaths=${k}`).join('&')
    ok = (await fetch(`${base}/trade_ins/${encodeURIComponent(open.id)}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) }).catch(() => null))?.ok
    updated = true
  } else {
    ok = (await fetch(`${base}/trade_ins`, { method: 'POST', headers: H, body: JSON.stringify({ fields: {
      customer: s(name), customerId: s(c.id), oldCar: s(oldCar || '—'), plate: s('—'), mileage: { integerValue: String(cmd.mileage || 0) }, grade: s('-'),
      marketPrice: { integerValue: '0' }, offerPrice: { integerValue: '0' }, outstandingLoan: { integerValue: '0' }, accidentHistory: { booleanValue: false },
      status: s('appraisal'), newCar: s(c.interestedModel || '—'), date: s(today), createdBy: s(staff), via: s('line'), createdAt: { timestampValue: now },
      companyId: c.companyId ? s(c.companyId) : { nullValue: null } } }) }).catch(() => null))?.ok
  }
  if (!ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  if (!quiet) await fetch(`${base}/customer_notes`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { customerId: s(c.id), customer: s(name), type: s('internal'), text: s(`มีรถเทิร์น${oldCar ? ' ' + oldCar : ''}${cmd.mileage ? ` ไมล์ ${cmd.mileage.toLocaleString('en-US')} กม.` : ''}`), staff: s(staff), time: s(now), pinned: { booleanValue: false }, via: s('line'), companyId: c.companyId ? s(c.companyId) : { nullValue: null } } }) }).catch(() => null)
  const lines = [`🔄 ${updated ? 'อัปเดต' : 'เปิด'}รายการรถเทิร์นของ ${name} แล้วครับ${oldCar ? ` · ${oldCar}` : ''}${cmd.mileage ? ` · ไมล์ ${cmd.mileage.toLocaleString('en-US')} กม.` : ''} (รอประเมิน)`]
  if (!oldCar) lines.push(`💡 บอกรุ่น/ปีเพิ่มได้: "${first}มีรถเทิร์น ซิตี้ 2018 ไมล์ 8 หมื่น"`)
  lines.push('📸 ขอรูปรถจากลูกค้า (หน้า หลัง ข้าง ภายใน เลขไมล์) แล้วกด 🤖 ประเมินจากรูป ในหน้ารถเทิร์น')
  return lines.join('\n') + appPageLine(env, '/dms/tradein', 'หน้ารถเทิร์น')
}

// (v1.0.2084) สีที่อยากได้ (interestedColor — ใช้จับคู่รถเข้าใหม่) / งบ (budget) + โน้ต
export async function lineSetPref(env, accessToken, c, cmd, staff, { quiet = false } = {}) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const H = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const s = v => ({ stringValue: String(v ?? '') })
  const name = custFullName(c)
  const first = String(c.firstName || name).trim().split(/\s+/)[0]
  const now = new Date().toISOString()
  const fields = { updatedAt: { timestampValue: now } }, parts = []
  if (cmd.color) { fields.interestedColor = s(cmd.color); parts.push(`สีที่อยากได้ ${cmd.color}${c.interestedColor && c.interestedColor !== cmd.color ? ` (เดิม ${c.interestedColor})` : ''}`) }
  if (cmd.budget) { fields.budget = { integerValue: String(cmd.budget) }; parts.push(`งบ ${Number(cmd.budget).toLocaleString('en-US')} บาท`) }
  const mask = Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`).join('&')
  const res = await fetch(`${base}/customers/${encodeURIComponent(c.id)}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields }) }).catch(() => null)
  if (!res?.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  if (!quiet) await fetch(`${base}/customer_notes`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { customerId: s(c.id), customer: s(name), type: s('internal'), text: s(parts.join(' · ')), staff: s(staff), time: s(now), pinned: { booleanValue: false }, via: s('line'), companyId: c.companyId ? s(c.companyId) : { nullValue: null } } }) }).catch(() => null)
  const tip = cmd.color ? `💡 รถ${c.interestedModel ? ' ' + c.interestedModel : ''} สี${cmd.color} เข้าเมื่อไหร่ ${first}จะขึ้นก่อนในรายการลีดที่ตรงกับรถเข้าใหม่` : `💡 ต่อเลย: "${first}ผ่อนเท่าไหร่" · "ออกใบเสนอ ${first}"`
  // (v1.0.2092) งบ → รุ่นที่เข้างบ + เตือนถ้ารุ่นที่สนใจเกินงบ
  let fit = ''
  if (cmd.budget) {
    try {
      const cat = await lineCatalog(env, accessToken)
      // (v1.0.2912) แนะนำเฉพาะยี่ห้อที่ร้านขาย (เดิมขึ้นรุ่นของคู่แข่งด้วย)
      const [pg, st] = await Promise.all([runQuery(env, accessToken, 'sales_programs', null, null, 1000, ['brand', 'deleted']).catch(() => []), runQuery(env, accessToken, 'vehicles', null, null, 3000, ['brand', 'status', 'deleted']).catch(() => [])])
      const own = ourBrandsFrom([...(pg || []), ...(st || [])]).map(x => String(x).toLowerCase())
      const ok = modelsInBudget(own.length ? cat.filter(v => own.includes(String(v?.brand || '').toLowerCase())) : cat, cmd.budget)
      const want = c.interestedModel ? findModels(c.interestedModel, cat)[0] : ''
      const wantPrice = want ? Math.min(...cat.filter(v => `${v.brand || ''} ${v.model || ''}`.trim() === want || v.model === want).map(v => Number(v.price) || Infinity)) : Infinity
      if (Number.isFinite(wantPrice) && wantPrice > cmd.budget) fit += `\n⚠️ ${c.interestedModel} เริ่ม ${Number(wantPrice).toLocaleString('en-US')} บาท เกินงบ ${Number(wantPrice - cmd.budget).toLocaleString('en-US')} — คุยเรื่องดาวน์/ผ่อน หรือรุ่นที่เข้างบ`
      if (ok.length) fit += `\n🚗 รุ่นที่เข้างบ: ${ok.map(x => `${x.label} (${Number(x.price).toLocaleString('en-US')})`).join(' · ')}`
    } catch { /* ไม่มีแคตตาล็อกก็ข้าม */ }
  }
  return `🎨 บันทึก ${name}: ${parts.join(' · ')} แล้วครับ${fit}\n${tip}`
}

// (v1.0.2078) บันทึกอาชีพ/รายได้ลูกค้า (แก้เฉพาะ field ที่บอกมา) + โน้ต · ชี้ต่อไปที่เอกสารไฟแนนซ์
export async function lineSetOccupation(env, accessToken, c, cmd, staff, { quiet = false } = {}) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const name = custFullName(c)
  const first = String(c.firstName || name).trim().split(/\s+/)[0]
  const now = new Date().toISOString()
  const fields = { updatedAt: { timestampValue: now } }
  if (cmd.occupation) fields.occupation = { stringValue: cmd.occupation }
  if (cmd.monthlyIncome) fields.monthlyIncome = { integerValue: String(cmd.monthlyIncome) }
  const mask = Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`).join('&')
  const res = await fetch(`${base}/customers/${encodeURIComponent(c.id)}?${mask}&currentDocument.exists=true`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
  }).catch(() => null)
  if (!res?.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const parts = []
  if (cmd.occupation) parts.push(`อาชีพ ${cmd.occupation}${c.occupation && c.occupation !== cmd.occupation ? ` (เดิม ${c.occupation})` : ''}`)
  if (cmd.monthlyIncome) parts.push(`รายได้ ${Number(cmd.monthlyIncome).toLocaleString('en-US')} บาท/เดือน`)
  const s = v => ({ stringValue: String(v ?? '') })
  if (!quiet) await fetch(`${base}/customer_notes`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { customerId: s(c.id), customer: s(name), type: s('internal'), text: s(parts.join(' · ')), staff: s(staff), time: s(now), pinned: { booleanValue: false }, via: s('line'), companyId: c.companyId ? s(c.companyId) : { nullValue: null } } }) }).catch(() => null)
  return `💼 บันทึก ${name}: ${parts.join(' · ')} แล้วครับ\n💡 ต่อเลย: "เอกสารไฟแนนซ์ ${first}" (เอกสารที่ต้องเตรียม + ข้อความส่งลูกค้า) · "${first}ผ่อนเท่าไหร่"`
}

// (v1.0.2912) เรื่องอื่นของลูกค้าที่พิมพ์มาในประโยคเดียวกัน (รุ่น สี งบ อาชีพ รายได้ รถเทิร์น) → ลงช่องของลูกค้า · โน้ตจดประโยคเต็มไว้แล้วจึงไม่จดซ้ำ
export async function lineApplyFacts(env, accessToken, c, facts, staff) {
  const f = facts || {}, out = [], quiet = { quiet: true }
  const keep = r => String(r || '').split('\n').filter(l => l && !/^💡/.test(l)).map(l => l.replace(` ${custFullName(c)}`, '').replace(/ แล้วครับ$/, '').replace(/ บันทึก(?:ว่า|:)/, '').replace('เปิดรายการรถเทิร์นของ แล้วครับ', 'เปิดรายการรถเทิร์นแล้ว').replace('อัปเดตรายการรถเทิร์นของ แล้วครับ', 'อัปเดตรายการรถเทิร์นแล้ว'))
  if (f.model) {
    const car = splitInterest(f.model, await lineCatalog(env, accessToken).catch(() => []))
    if (car?.model) { out.push(...keep(await lineSetInterest(env, accessToken, c, car.model, staff, car.variant, quiet))); Object.assign(c, { interestedModel: car.model, interestedVariant: car.variant }) }
    else out.push(`🔍 ไม่พบรุ่น "${f.model}" ในรายการรถ — ตั้งทีหลังได้: ${String(c.firstName || '').split(/\s+/)[0]}สนใจ S07`)
  }
  if (f.color || f.budget) out.push(...keep(await lineSetPref(env, accessToken, c, { color: f.color, budget: f.budget }, staff, quiet)))
  if (f.occupation || f.monthlyIncome) out.push(...keep(await lineSetOccupation(env, accessToken, c, f, staff, quiet)))
  const pf = Object.fromEntries(PROFILE.filter(k => f[k]).map(k => [k, f[k]])) // (v1.0.2913)
  if (Object.keys(pf).length) {
    const ok = (await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customers/${encodeURIComponent(c.id)}?${Object.keys(pf).map(k => `updateMask.fieldPaths=${k}`).join('&')}&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(pf).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }])) }) }).catch(() => null))?.ok
    out.push(ok ? `👤 ลงข้อมูลลูกค้าแล้ว: ${factsLabel(pf)}` : '⚠️ ลงข้อมูลลูกค้าไม่สำเร็จ ลองใหม่อีกครั้งครับ')
  }
  if (f.trade) out.push(...keep(await lineTradeInAdd(env, accessToken, c, f.trade, staff, quiet)).filter(l => /^[🔄⚠]/u.test(l)))
  return out
}

// (v1.0.2024) ผลโทร: จดใน comm_logs · ปิดนัดติดตามที่ถึงกำหนดแล้ว (done + ผล) · รุ่นที่สนใจ · นัดครั้งถัดไป (วัน/เวลา)
export async function lineCallResult(env, accessToken, c, cmd, staff) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const H = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const now = new Date().toISOString(), today = todayBangkok()
  const s = v => ({ stringValue: String(v ?? '') })
  const name = custFullName(c), first = String(c.firstName || name).trim().split(/\s+/)[0]
  const note = String(cmd.note || '').trim()
  const lines = [`✅ บันทึก${cmd.via === 'visit' ? 'ว่าวันนี้มาโชว์รูม:' : cmd.via === 'line' ? 'ผลทัก LINE' : 'ผลโทร'} ${name} แล้วครับ${note ? `\n📝 ${note}` : ''}`]
  await fetch(`${base}/comm_logs`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { customerId: s(c.id), type: s(['line', 'visit'].includes(cmd.via) ? cmd.via : 'call'), note: s((note || 'ติดต่อแล้ว') + ' (บันทึกผ่าน LINE)'), createdBy: s(staff), companyId: c.companyId ? s(c.companyId) : { nullValue: null }, createdAt: { timestampValue: now } } }) }).catch(() => null)
  const patch = (id, f) => fetch(`${base}/followups/${encodeURIComponent(id)}?${[...Object.keys(f).map(k => `updateMask.fieldPaths=${k}`), 'currentDocument.exists=true'].join('&')}`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) }).then(r => !!r?.ok).catch(() => false)
  const fus = (await runQuery(env, accessToken, 'followups', null, null, 5000, ['customerId', 'status', 'dueDate', 'time', 'sourceQuotationId', 'deleted'], ['status', 'pending']).catch(() => []) || [])
    .filter(f => f && !f.deleted && f.customerId === c.id && f.dueDate)
  // นัดที่ถึงกำหนดแล้ว (วันนี้/เลยมา) = โทรรอบนี้ทำแล้ว
  let closed = 0
  for (const f of fus.filter(f => String(f.dueDate).slice(0, 10) <= today)) if (await patch(f.id, { status: s('done'), result: s(note || 'ติดต่อแล้ว (LINE)'), updatedAt: { timestampValue: now } })) closed++
  if (closed) lines.push(`☑️ ปิดนัดติดตามที่ถึงกำหนด ${closed} รายการ`)
  if (cmd.model) {
    const car = splitInterest(cmd.model, await lineCatalog(env, accessToken)), model = car?.model
    if (model) { lines.push((await lineSetInterest(env, accessToken, c, model, staff, car.variant)).split('\n')[0].replace(/ แล้วครับ$/, '')); c = { ...c, interestedModel: model, interestedVariant: car.variant } } // นัด/งบข้างล่างใช้รุ่นใหม่
    else lines.push(`🔍 ไม่พบรุ่น "${cmd.model}" — ตั้งทีหลังได้: ${first}สนใจ S07`)
  }
  { const { model: _m, ...more } = factsIn(note); if (Object.keys(more).length) lines.push(...await lineApplyFacts(env, accessToken, c, more, staff).catch(() => [])) } // (v1.0.2912) สี/งบ/อาชีพ/รถเทิร์นในประโยคเดียวกัน
  let due = null
  if (cmd.when) {
    const n = String(cmd.when).match(/^อีก(\d{1,2})วัน$/)
    if (n) { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + Number(n[1])); due = d.toISOString().slice(0, 10) }
    else due = parseThaiDue(cmd.when, today)
  }
  const time = extractThaiTime(note.replace(/\d{1,2}[/.]\d{1,2}[/.]\d{2,4}/g, ' '))?.time || ''
  if (due === today && time) due = callbackDay(time, today) // (v1.0.2877) "โทรกลับ 4 โมง" แต่เลย 4 โมงแล้ว = พรุ่งนี้
  if (due) {
    const qid = fus.find(f => f.sourceQuotationId && String(f.dueDate).slice(0, 10) <= today)?.sourceQuotationId // (v1.0.2798) นัดตามใบเสนอ → นัดถัดไปผูกใบเดิม
    const later = fus.filter(f => String(f.dueDate).slice(0, 10) > today).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0]
    let ok
    if (later) ok = await patch(later.id, { dueDate: s(due), ...(time ? { time: s(time) } : {}), note: s(note.slice(0, 200)), updatedAt: { timestampValue: now } })
    else ok = !!(await fetch(`${base}/followups`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { ...buildPlannedFollowupFields(c, { dueDate: due, salesperson: String(c.assignedTo || '').trim() || staff, now, time }), note: s(note.slice(0, 200) || 'นัดผ่าน LINE'), ...(qid ? { sourceQuotationId: s(qid) } : {}) } }) }).catch(() => null))?.ok
    lines.push(ok ? `📅 นัดครั้งถัดไป ${formatThaiDate(due)}${time ? ` เวลา ${time} น.` : ''}${later ? ' (เลื่อนนัดเดิม)' : ''}` : '⚠️ ลงนัดถัดไปไม่สำเร็จ — พิมพ์: นัด' + first + ' ' + cmd.when)
  } else if (cmd.when) lines.push(`⚠️ อ่านวันนัด "${cmd.when}" ไม่ออก — พิมพ์: นัด${first} พรุ่งนี้ บ่าย 2`)
  else if (!fus.some(f => String(f.dueDate).slice(0, 10) > today)) lines.push(`💡 ยังไม่มีนัดครั้งถัดไป — พิมพ์: นัด${first} พรุ่งนี้ บ่าย 2`)
  // (v1.0.2502) คุยแล้วสนใจ/ถามราคา แต่ยังไม่มีใบเสนอราคา (30 วัน) → บอกคำสั่งออกใบ
  if (/สนใจ|ราคา|ใบเสนอ/.test(note) && !/ไม่สนใจ|ไม่เอา/.test(note) && !c.isLost && !['booking', 'delivered'].includes(c.stage)) {
    try {
      const qs = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, ['customerId', 'phone', 'customerName', 'createdDate', 'status', 'deleted']).catch(() => [])
      if (!hasRecentQuote({ customerId: c.id, phone: c.phone, customerName: name }, qs || [], today)) lines.push(`📄 ยังไม่มีใบเสนอราคา — พิมพ์: ออกใบเสนอ ${first}${c.interestedModel ? ' ' + c.interestedModel : ''}`)
    } catch { /* ไม่มีคำแนะนำ */ }
  }
  return lines.join('\n')
}

// (v1.0.2034) เซลส์พิมพ์ "ชื่อลูกค้า + เรื่องเล่า" ที่ระบบไม่รู้จัก เช่น "วิภาจะโอนจองพรุ่งนี้" / "วิภาขอเวลาคิด 3 วัน" / "วิภารอเงินเดือน"
// → จดโน้ตที่ลูกค้าคนนั้น (customer_notes) + มีวันในข้อความ = นัดติดตามวันนั้น (เลื่อนนัดที่ค้างอยู่ถ้ามี) · ชื่อต้องตรงลูกค้าของคนพิมพ์คนเดียว
export { splitNameFirst } // ย้ายไป src/utils/namePhrase.js (v1.0.2872) ใช้ร่วมกับ LAMI
export function dueFromStory(rest, today) {
  const n = String(rest).match(/(?:อีก|ขอเวลา(?:คิด)?|คิด)\s*(\d{1,2})\s*วัน/)
  if (n) { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + Number(n[1])); return d.toISOString().slice(0, 10) }
  const w = String(rest).match(/(พรุ่งนี้|มะรืน(?:นี้)?|(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์|อาทิตย์)(?:นี้|หน้า)|วัน(?:จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์|อาทิตย์)|สัปดาห์หน้า|อาทิตย์หน้า|สิ้นเดือน|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/)
  return w ? parseThaiDue(w[1].replace(/^วัน/, ''), today) : null
}
// (v1.0.2948) ข้อมูลสำหรับหารถให้ลูกค้า: ใบจองทั้งร้าน (รู้ว่าใครรอคันไหนก่อน) + รถ + ใบสั่งรถ
async function carMatchData(env, accessToken) {
  const get = (c, f) => runQuery(env, accessToken, c, null, null, 5000, f).catch(() => [])
  const [bookings, vehicles, orders] = await Promise.all([
    get('bookings', ['status', 'brand', 'model', 'variant', 'colorOut', 'color', 'vin', 'bookingDate', 'createdAt', 'custName', 'deleted']),
    get('vehicles', ['status', 'brand', 'model', 'variant', 'color', 'vin', 'deleted']),
    get('vehicle_orders', null),
  ])
  return { bookings, vehicles, orders }
}
export async function lineNameNote(env, accessToken, text, myName, staff, facts = null) {
  const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'interestedColor', 'occupation', 'companyId', 'isLost', 'deleted'])
  const mine = myName ? (customers || []).filter(c => c && normSalesName(c.assignedTo) === normSalesName(myName)) : (customers || [])
  // (v1.0.2102) "ส่งแบงก์วิภาแล้ว" (ชื่ออยู่กลาง) → "วิภาส่งไฟแนนซ์แล้ว"
  text = thaiCarWords(text)
  if (!facts) text = nameJoinFix(text, { line: true }) // (v1.0.2913)
  if (!facts) { const sp = salesPhraseRewrite(String(text || '').trim()); if (sp) text = sp } // (v1.0.2867)
  { const nr = namePhraseRewrite(String(text || '').trim()); if (nr && /ส่งไฟแนนซ์แล้ว$/.test(nr)) text = nr }
  const hit = splitNameFirst(text, mine)
  let finBubble = null
  if (!hit) return ''
  // (v1.0.2947) "วิภา ttb ไม่ผ่าน scb ผ่าน" → ลงผลทีละธนาคาร
  if (!facts) {
    const two = bankResults(hit.rest)
    if (two.length) {
      const nm = custFullName(hit.c), out = []
      for (const r of two) {
        const t = await lineNameNote(env, accessToken, `${nm} ไฟแนนซ์${r.result === 'rejected' ? 'ไม่ผ่าน' : 'ผ่านแล้ว'} ${r.bank}`, myName, staff).catch(() => '')
        // มีธนาคารที่ผ่าน → ไม่ส่งข้อความ "ไม่ผ่าน" ให้ลูกค้า
        out.push(r.result === 'rejected' && two.some(x => x.result === 'approved') ? String(t || '').split(MSG_SPLIT)[0].split('\n').filter(l => !/^(?:🔁|💡|💬|🏦 อย่าลืม)/.test(l)).join('\n') : t)
      }
      return out.filter(Boolean).join(MSG_SPLIT)
    }
  }
  const { c, rest } = hit
  const first = String(c.firstName || '').trim().split(/\s+/)[0] || 'ลูกค้า'
  // (v1.0.2894) เป็นคำถาม → ไม่จดเป็นโน้ต ตอบภาพรวมของลูกค้าคนนั้นแทน
  if (isAskingAbout(rest)) { const brief = await lineBareNameFind(env, accessToken, first, myName).catch(() => ''); return brief ? `ℹ️ ไม่มีข้อมูล "${rest.slice(0, 60)}" ในระบบ (ไม่ได้จดเป็นโน้ต) — ภาพรวมลูกค้า:\n${brief}` : '' }
  if (hit.many) return `🔍 ชื่อ "${first}" มี ${hit.many} คน — จดให้ถูกคนพิมพ์เบอร์: จด 0812345678 ${rest}`
  // (v1.0.2915) "มานะเปลี่ยนเป็นตัวท็อป" → เปลี่ยนรุ่นย่อยที่สนใจ (ใบเสนอ/ค่างวดใช้ราคารุ่นนั้นต่อ)
  if (/ตัว|รุ่น/.test(rest) && c.interestedModel) {
    const vc = variantChange(rest, c, await lineCatalog(env, accessToken).catch(() => []))
    if (vc) return lineSetInterest(env, accessToken, c, vc.interestedModel, staff, vc.interestedVariant)
  }
  // (v1.0.2944) "ยกเลิกเสียดีลวิภา" · "วิภากลับมาสนใจแล้ว" → เอาออกจากเสียดีลจริง ไม่ใช่แค่จดโน้ต
  const cameBack = /^กลับมา\s*(?:สนใจ|คุย|ติดต่อ|ทัก)/.test(rest)
  if (/^ไม่ได้เสียดีล/.test(rest)) return (await lineRevive(env, accessToken, c)).trim() ? `↩️ เอา ${custFullName(c)} กลับเข้ารายชื่อที่ต้องตามแล้วครับ\n📞 ต่อเลย: นัด${first} พรุ่งนี้ 10 โมง` : `ℹ️ ${custFullName(c)} ไม่ได้อยู่ในเสียดีลครับ`
  const back = cameBack ? await lineRevive(env, accessToken, c) : ''
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const H = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const now = new Date().toISOString(), today = todayBangkok()
  const s = v => ({ stringValue: String(v ?? '') })
  const name = custFullName(c)
  const res = await fetch(`${base}/customer_notes`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { customerId: s(c.id), customer: s(name), type: s('internal'), text: s(rest.slice(0, 300)), staff: s(staff), time: s(now), pinned: { booleanValue: false }, via: s('line'), companyId: c.companyId ? s(c.companyId) : { nullValue: null } } }) }).catch(() => null)
  if (!res?.ok) return '⚠️ จดไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const lines = [`📝 จดไว้ที่ ${name} แล้วครับ: ${rest.slice(0, 120)}`]
  if (back) lines.push(back.trim())
  if (facts) lines.push(...await lineApplyFacts(env, accessToken, c, facts, staff))
  // (v1.0.2912) "… เสาร์นี้มาทดลองขับ 10 โมง" → ลงคิวทดลองขับ แทนนัดโทร
  const tdNote = facts && /ทดลองขับ|ลองขับ|โชว์รูม|ดูรถ/.test(rest) ? tdBookFromNote(rest, c.phone || first) : null
  if (tdNote) lines.push(...String(await lineTdBook(env, accessToken, tdNote, myName ? { name: myName } : null, !myName).catch(() => '')).split(MSG_SPLIT)[0].split('\n').filter(Boolean).slice(0, 2))
  const due = tdNote ? null : dueFromStory(rest, today)
  if (due && due >= today) {
    const time = extractThaiTime(rest.replace(/\d{1,2}[/.]\d{1,2}[/.]\d{2,4}/g, ' '))?.time || ''
    const fus = (await runQuery(env, accessToken, 'followups', null, null, 5000, ['customerId', 'status', 'dueDate', 'deleted'], ['status', 'pending']).catch(() => []) || [])
      .filter(f => f && !f.deleted && f.customerId === c.id && f.dueDate).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))
    const later = fus.find(f => String(f.dueDate).slice(0, 10) >= today)
    const fNote = s(`ตามผล: ${rest.slice(0, 180)}`)
    let ok
    if (later) ok = !!(await fetch(`${base}/followups/${encodeURIComponent(later.id)}?updateMask.fieldPaths=dueDate&updateMask.fieldPaths=note&updateMask.fieldPaths=updatedAt${time ? '&updateMask.fieldPaths=time' : ''}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { dueDate: s(due), note: fNote, updatedAt: { timestampValue: now }, ...(time ? { time: s(time) } : {}) } }) }).catch(() => null))?.ok
    else ok = !!(await fetch(`${base}/followups`, { method: 'POST', headers: H, body: JSON.stringify({ fields: { ...buildPlannedFollowupFields(c, { dueDate: due, salesperson: String(c.assignedTo || '').trim() || staff, now, time }), note: fNote } }) }).catch(() => null))?.ok
    if (ok) lines.push(`📅 นัดติดตาม ${formatThaiDate(due)}${time ? ` เวลา ${time} น.` : ''}${later ? ' (เลื่อนนัดเดิม)' : ''} ให้แล้ว`)
  }
  // (v1.0.2869) โอนแล้ว/มัดจำแล้ว → ขอสลิป · ไม่พอใจ → โทรดูแล
  if (/(?:โอน|จ่าย|วาง|ชำระ)\S{0,12}แล้ว/.test(rest) && !/ไม่/.test(rest)) lines.push('📸 ส่งรูปสลิปมาในแชตนี้ ระบบใส่ในใบจองและแจ้งการเงินตรวจยอดให้')
  // (v1.0.2874) บอกเรื่องที่ร้องเรียนชัดเจน → เปิดในหน้าเรื่องร้องเรียนให้ (ขึ้นในรายงานผู้จัดการ)
  const cpl = complaintFromStory(rest)
  if (cpl) {
    const rec = complaintRecord(cpl, c, { today, rows: await runQuery(env, accessToken, 'complaints', 'createdAt', 'DESCENDING', 300, ['customerId', 'phone', 'category', 'status', 'deleted']).catch(() => []) || [] })
    if (rec?.dup) lines.push('ℹ️ มีเรื่องร้องเรียนแบบนี้เปิดอยู่แล้ว — ไม่เปิดซ้ำ')
    else if (rec) {
      const fields = { ...Object.fromEntries(Object.entries({ ...rec, via: 'line', companyId: c.companyId || null }).map(([k, x]) => [k, toFsValue(x)])), createdAt: { timestampValue: now } }
      const okc = await fetch(`${base}/complaints`, { method: 'POST', headers: H, body: JSON.stringify({ fields }) }).catch(() => null)
      if (okc?.ok) lines.push(`📢 เปิดเรื่องร้องเรียน "${cpl.subject}" ให้แล้ว (ขึ้นในรายงานผู้จัดการ)`)
    }
  }
  if (/ไม่(?:ค่อย)?พอใจ|ร้องเรียน|บ่น|โวย|โกรธ|ตำหนิ|ฟ้อง|โพสต์/.test(rest)) lines.push('⚠️ โทรดูแลลูกค้าภายในวันนี้ แล้วแจ้งผู้จัดการด้วยครับ')
  let worry = ''
  // (v1.0.2056) ลูกค้าบอกแพง/ต่อราคา/ขอลด → ชี้ไปคำสั่งขอส่วนลด (ส่งเจ้าของอนุมัติ) แทนคำแนะนำทั่วไป
  if (/แพง|ต่อ(?:รอง)?ราคา|ขอลด|ลดอีก|ลดได้|ส่วนลด|ของแถม|แถม|ต่อเหลือ/.test(rest) && !/(?:ดอก(?:เบี้ย)?|ประกัน(?:ภัย)?|เบี้ย)\S{0,8}(?:แพง|สูง)/.test(rest)) {
    // (v1.0.2915) บอกราคาที่อยากได้ → คิดส่วนลดจากราคาตั้งให้
    const wp = /เหลือ|ที่|เป็น|ต่อรองราคา/.test(rest) ? wantedPrice(c, await lineCatalog(env, accessToken).catch(() => [])) : null, off = bargainOff(rest, wp?.price)
    if (off) lines.push(`🧮 ราคาตั้ง ${wp.car} ฿${wp.price.toLocaleString('en-US')} → ต้องลด ฿${off.toLocaleString('en-US')} (${Math.round(off / wp.price * 1000) / 10}%)`)
    if (!/แถม/.test(rest) || /แพง|ต่อ|ลด/.test(rest)) lines.push(`💰 ขออนุมัติส่วนลดให้: ${first}ขอส่วนลด ${(m => m && !/เหลือ/.test(m[0]) ? m[1].replace(/,/g, '') : off || '10000 (ใส่ยอดจริง)')(rest.match(/(?:แพงกว่า\D{0,20}|(?:ลด|ส่วนลด)\S*?\s*(?:อีก\s*)?|ต่อ(?:รอง)?(?:ราคา)?\s*อีก\s*)(\d[\d,]{3,})/))}`)
    if (/แถม/.test(rest)) lines.push(storyTip(rest, { first, model: c.interestedModel }))
  }
  // (v1.0.2073) เล่าผลไฟแนนซ์/สัญญา → ใบจองยังแก้ที่ Google Sheet (แหล่งข้อมูลหลัก)
  // (v1.0.2093) รับรถ/ส่งมอบ → วันส่งมอบ/สถานะใบจองแก้ที่ Google Sheet
  else if (/รับรถ|ออกรถ|ส่งมอบ/.test(rest)) lines.push(`📌 อย่าลืมแก้วันส่งมอบ/สถานะในใบจอง (Google Sheet) ด้วยครับ`)
  // (v1.0.2867) เซ็นสัญญา/ได้ PO แล้ว → ลงวันเซ็นในใบยื่น + ใบจอง แล้วบอกขั้นต่อไป (ชุดเดียวกับโยนรูปสัญญา)
  else if (finStageFromText(rest, today)) {
    const fin = finStageFromText(rest, today)
    const apps = await runQuery(env, accessToken, 'finance_applications', null, null, 2000, null).catch(() => [])
    let fp = finResultPlan(fin, c, apps || [], { today })
    if (!fp?.app) fp = finPlanFromBooking(fin, c, await runQuery(env, accessToken, 'bookings', null, null, 5000, [...FIN_BOOKING_FIELDS, 'down', 'installments', 'interestRate', 'monthly', 'salesName']).catch(() => []), { today })
    if (fp?.app) {
      let ok = true
      if (!fp.app.virtual && Object.keys(fp.data).length) {
        const f = { ...Object.fromEntries(Object.entries(fp.data).map(([k, v]) => [k, toFsValue(v)])), updatedAt: { timestampValue: now } }
        ok = !!(await fetch(`${base}/finance_applications/${encodeURIComponent(fp.app.id)}?${Object.keys(f).map(k => `updateMask.fieldPaths=${k}`).join('&')}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) }).catch(() => null))?.ok
      }
      const fb = ok ? await lineFinBooking(env, accessToken, 'approved', { ...fp.app, ...fp.data }, { c, apps: apps || [], runQuery, today, now }) : null
      const dn = finResultDone(fp, c)
      if (ok) lines.push(dn.line)
      if (fb) lines.push(fb.line)
      lines.push(fin.stage === 'po' ? `👉 ขั้นต่อไป: เตรียมรถ แล้วนัด${first}รับรถ` : '👉 ขั้นต่อไป: ตามใบสั่งซื้อ (PO) จากไฟแนนซ์')
      if (ok && dn.copy) return [lines.join('\n'), dn.copy].join(MSG_SPLIT)
    } else lines.push('ℹ️ ยังไม่พบใบยื่นไฟแนนซ์หรือใบจองที่เปิดอยู่ของลูกค้าคนนี้ — จดโน้ตไว้ให้แล้ว')
  }
  else if (/ไฟแนนซ์|ไฟแนน|อนุมัติ|เซ็นสัญญา|ยื่นเคส|บูโร/.test(rest) || finResultFromText(rest)) {
    // (v1.0.2082) ผลไฟแนนซ์ชัดเจน → อัปเดตใบยื่นไฟแนนซ์ในแอป · (v1.0.2781) + ช่องไฟแนนซ์ในใบจอง
    let finSheetNote = ''
    const fr = finResultFromText(rest)
    if (finConditional(rest)) lines.push(`⏳ ผ่านแบบมีเงื่อนไข ยังไม่ลงว่าอนุมัติ\n👉 คุยกับลูกค้าก่อน ถ้ารับได้พิมพ์ "${first}ไฟแนนซ์ผ่านแล้ว" · คิดค่างวดใหม่: "ผ่อน ${c.interestedModel || 'S05'} ดาวน์ 30%"`)
    if (fr) {
      finBubble = { custName: [c.firstName, c.lastName].filter(Boolean).join(' '), status: fr }
      const apps = await runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'bank', 'bookingId', 'submittedDate', 'vehicle', 'loanAmount', 'monthlyPayment', 'tenure', 'rate', 'downPayment', 'deleted']).catch(() => [])
      const bankSaid = bankNamed(rest), mineApps = (apps || []).filter(a => a && a.status !== 'approved')
      const app = pickFinApp(appsOfBank(mineApps, bankSaid), c)
      const other = !app && bankSaid ? pickFinApp(mineApps, c) : null
      if (other) { lines.push(`ℹ️ ใบยื่นในแอปเป็นของ ${other.bank} ไม่ใช่ ${bankSaid} จึงยังไม่เปลี่ยนสถานะใบนั้น`); if (fr === 'rejected') finBubble = null }
      if (app) {
        const typed = fr === 'approved' ? typedLoanPatch(rest, app) : {} // (v1.0.2836) "ผ่านแล้ว 7 แสน" = ยอดที่ไฟแนนซ์ให้
        const f = { status: s(fr), updatedAt: { timestampValue: now }, ...Object.fromEntries(Object.entries(typed).map(([k, v]) => [k, toFsValue(v)])), ...(fr === 'approved' ? { approvedDate: s(today) } : { rejectedDate: s(today) }) }
        const mask = Object.keys(f).map(k => `updateMask.fieldPaths=${k}`).join('&')
        const ok = (await fetch(`${base}/finance_applications/${encodeURIComponent(app.id)}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) }).catch(() => null))?.ok
        finBubble = { ...app, ...typed, custName: app.custName || [c.firstName, c.lastName].filter(Boolean).join(' '), status: fr }
        const fb = ok ? await lineFinBooking(env, accessToken, fr, { ...app, ...typed }, { c, apps, runQuery, today, now }) : null
        if (fb) finSheetNote = fb.line
        if (ok && typed.askedLoan) lines.push(shortLoanLine({ ...app, ...typed }))
        if (ok) lines.push(fr === 'approved' ? `✅ อัปเดตใบยื่นไฟแนนซ์${app.bank ? ` (${app.bank})` : ''} เป็น "อนุมัติ" ในแอปแล้ว` : `❌ อัปเดตใบยื่นไฟแนนซ์${app.bank ? ` (${app.bank})` : ''} เป็น "ไม่อนุมัติ" ในแอปแล้ว — ลองไฟแนนซ์อื่น: "${first}ผ่อนเท่าไหร่" / แนะนำธนาคารในหน้ายื่นไฟแนนซ์`)
      }
      // (v1.0.2841) ไม่มีใบยื่นในแอป แต่มีใบจองเปิดอยู่ → ลงผลในใบจอง + ใช้ยอดจากใบจองในข้อความลูกค้า
      else if (!pickFinApp(apps || [], c, { withRejected: true })) {
        const bp = finPlanFromBooking({ result: fr, loanAmount: finAmountFromText(rest) }, c, await runQuery(env, accessToken, 'bookings', null, null, 5000, [...FIN_BOOKING_FIELDS, 'down', 'installments', 'interestRate', 'monthly', 'salesName']).catch(() => []), { today })
        if (bp) {
          finBubble = { ...bp.app, ...bp.data }
          const fb = await lineFinBooking(env, accessToken, fr, finBubble, { c, apps, runQuery, today, now })
          if (fb) finSheetNote = fb.line
          if (finBubble.askedLoan) lines.push(shortLoanLine(finBubble))
        }
      }
      // (v1.0.2124) ไม่ผ่าน → ธนาคารอื่น + คำสั่งยื่นใหม่
      if (fr === 'rejected') {
        const banks = await runQuery(env, accessToken, 'finance_banks', null, null, 50, ['name', 'deleted']).catch(() => [])
        lines.push(finRetryHint(first, app?.bank || '', banks, apps, app || null))
      }
    }
    // (v1.0.2102) "วิภาส่งไฟแนนซ์แล้ว" → ใบยื่นไฟแนนซ์ที่ยังเป็นร่าง = ส่งแล้ว (วันที่ยื่น = วันนี้)
    else if (finSubmitFromText(rest)) {
      const apps = await runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'bank', 'bookingId', 'submittedDate', 'documents', 'occupation', 'deleted']).catch(() => [])
      const app = pickFinApp((apps || []).filter(a => a && a.status === 'draft'), c)
      if (app) {
        const f = { status: s('submitted'), submittedDate: s(today), updatedAt: { timestampValue: now } }
        const mask = Object.keys(f).map(k => `updateMask.fieldPaths=${k}`).join('&')
        const ok = (await fetch(`${base}/finance_applications/${encodeURIComponent(app.id)}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: f }) }).catch(() => null))?.ok
        if (ok) {
          const fb = await lineFinBooking(env, accessToken, 'submitted', app, { c, apps, runQuery, today, now })
          if (fb) finSheetNote = fb.line
          const pg = docsProgress(app.documents, app.occupation)
          lines.push(`📤 อัปเดตใบยื่นไฟแนนซ์${app.bank ? ` (${app.bank})` : ''} เป็น "ส่งแล้ว รอผล" ในแอปแล้ว${pg.missing.length ? `\n⚠️ เอกสารในแอปยังขาด ${pg.missing.join(', ')} — ได้แล้วพิมพ์ "${first}ได้${pg.missing[0]}แล้ว"` : ''}`)
        }
      } else if (!pickFinApp(apps || [], c)) lines.push(`💡 ยังไม่มีใบยื่นไฟแนนซ์ในแอป สร้างได้: "ยื่นไฟแนนซ์ ${first} กสิกร ดาวน์ 20% 60 งวด"`)
    }
    lines.push(finSheetNote || `🏦 อย่าลืมอัปเดตสถานะไฟแนนซ์ในใบจอง (Google Sheet) ด้วยครับ`)
  }
  else if (facts) lines.push(`💡 ต่อเลย: "ออกใบเสนอ ${first}${/ดาวน์|งวด|เงินสด/.test(rest) && /[SLE]\d{2}/i.test(rest) ? ' ' + rest.slice(rest.search(/[SLE]\d{2}/i)).slice(0, 60).trim() : ''}" · "${first}ผ่อนเท่าไหร่"`)
  else if ((worry = worryLines(rest, c.interestedModel, /แบต|ชาร์จ|คอนโด|กิโล|กม|หอพัก|อพาร์|ไกล|ค่าไฟ|น้ำมัน/.test(rest) ? await lineCatalog(env, accessToken).catch(() => []) : []))) lines.push(worry) // (v1.0.2914)
  else if (storyTip(rest, { first })) lines.push(storyTip(rest, { first, model: c.interestedModel }))
  else lines.push(`💡 คำสั่งอื่น: "โทรแล้ว ${first} …" · "${first}สนใจ S07" · "ออกใบเสนอ ${first}"`)
  // (v1.0.2104) ผลไฟแนนซ์ → ข้อความแจ้งลูกค้า (กล่องแยก กดค้างคัดลอก)
  if (finBubble) return lines.join('\n') + `${MSG_SPLIT}💬 ข้อความแจ้ง${first} (กดค้างที่กล่องถัดไป → คัดลอก)${MSG_SPLIT}${finBubble.status === 'approved' ? finApprovedText(finBubble) : finRejectedText(finBubble)}`
  return lines.join('\n')
}

export async function lineCallBatch(env, accessToken, items, myName, staff) {
  const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'isLost', 'firstContactAt', 'interestedModel', 'interestedVariant', 'companyId', 'deleted'])
  const mine = myName ? customers.filter(c => normSalesName(c.assignedTo) === normSalesName(myName)) : customers
  const catalog = items.some(i => i.type === 'interest') ? await lineCatalog(env, accessToken).catch(() => []) : []
  const short = r => String(r || '').split('\n').filter(l => l && !/^💡/.test(l)).join('\n')
  const out = []
  let ok = 0
  for (const it of items) {
    const cmd = { ...it }
    let t = pickTouchTarget(mine, cmd.q)
    if (!t.customer && cmd.type === 'touch' && /\s/.test(cmd.q) && !matchCustomers(mine, cmd.q).length) {
      const [a, ...b] = cmd.q.split(/\s+/); const t2 = pickTouchTarget(mine, a)
      if (t2.customer) { t = t2; cmd.note = [b.join(' '), cmd.note].filter(Boolean).join(' '); cmd.q = a }
    }
    if (!t.customer) { out.push(`❓ "${it.line.slice(0, 60)}" — ${String(t.reply || 'ไม่พบลูกค้า').split('\n')[0]}`); continue }
    let r
    try {
      if (cmd.type === 'noanswer') r = await lineNoAnswer(env, accessToken, t.customer, staff)
      else if (cmd.type === 'interest') {
        const car = splitInterest(cmd.model, catalog), model = car?.model
        r = model ? await lineSetInterest(env, accessToken, t.customer, model, staff, car.variant, { also: cmd.also }) : `🔍 ไม่พบรุ่น "${cmd.model}" (${custFullName(t.customer)})`
      } else {
        const patched = await patchCustomerContact(env, accessToken, t.customer, new Date().toISOString())
        r = patched ? await lineCallResult(env, accessToken, t.customer, cmd, staff) : '⚠️ บันทึกไม่สำเร็จ'
        const td = patched && tdBookFromNote(cmd.note, t.customer.phone || cmd.q)
        if (td) { const r2 = await lineTdBook(env, accessToken, td, myName ? { name: myName } : null, !myName).catch(() => ''); if (r2) r = r.replace(/\n💡 ยังไม่มีนัดครั้งถัดไป[^\n]*/, '') + '\n' + r2.split(MSG_SPLIT)[0].split('\n')[0] }
      }
    } catch { r = `⚠️ บันทึก ${custFullName(t.customer)} ไม่สำเร็จ` }
    if (!/^[⚠🔍❓]/u.test(r)) ok++
    out.push(short(r).split('\n').slice(0, 4).join('\n'))
  }
  const head = `🗂 บันทึก ${ok}/${items.length} รายการ`
  return [head, ...out].join('\n\n').slice(0, 4900)
}

export async function lineReassign(env, accessToken, cmd) {
  const [customers, targets] = await Promise.all([
    runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'lineId', 'assignedTo', 'isLost', 'deleted']),
    runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name']).catch(() => [])])
  const to = pickSeller([...(customers || []).map(c => c && c.assignedTo), ...(targets || []).map(x => x && x.name)], cmd.to, normSalesName)
  if (!to) return `🔍 ไม่รู้จักเซลส์ "${cmd.to}" — ใช้ชื่อเดียวกับช่องผู้ดูแลในแอป เช่น: โอน${cmd.q}ให้บี`
  const t = pickTouchTarget(customers, cmd.q)
  if (!t.customer) return t.reply.replace(' (ค้นเฉพาะลูกค้าที่คุณดูแล)', '').replace('"โทรแล้ว 0812345678"', `"โอน 0812345678 ให้${to}"`)
  const c = t.customer, from = String(c.assignedTo || '').trim()
  if (normSalesName(from) === normSalesName(to)) return `ℹ️ ${custFullName(c)} อยู่กับ ${to} อยู่แล้วครับ`
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const H = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const now = new Date().toISOString()
  const res = await fetch(`${base}/customers/${encodeURIComponent(c.id)}?updateMask.fieldPaths=assignedTo&updateMask.fieldPaths=updatedAt&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { assignedTo: { stringValue: to }, updatedAt: { timestampValue: now } } }) }).catch(() => null)
  if (!res?.ok) return '⚠️ ย้ายไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const fus = (await runQuery(env, accessToken, 'followups', null, null, 5000, ['customerId', 'status', 'deleted'], ['status', 'pending']).catch(() => []) || []).filter(f => f && !f.deleted && f.customerId === c.id)
  let moved = 0
  for (const f of fus) if ((await fetch(`${base}/followups/${encodeURIComponent(f.id)}?updateMask.fieldPaths=salesperson&updateMask.fieldPaths=updatedAt&currentDocument.exists=true`, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { salesperson: { stringValue: to }, updatedAt: { timestampValue: now } } }) }).catch(() => null))?.ok) moved++
  return `👤 ย้าย ${custFullName(c)} ${from ? `จาก ${from} ` : ''}ให้ ${to} แล้วครับ${moved ? `\n📅 นัดติดตามที่ค้าง ${moved} รายการย้ายตามไปด้วย` : ''}\n💡 ${to} เห็นในงานพรุ่งนี้เช้า หรือพิมพ์ "งาน" ได้ทันที`
}

export async function lineMyDone(env, accessToken, name, week = false) {
  const today = todayBangkok()
  const [logs, quotes, drives, notes, customers, followups] = await Promise.all([
    runQuery(env, accessToken, 'comm_logs', 'createdAt', 'DESCENDING', 1500, ['type', 'note', 'createdBy', 'createdAt', 'customerId', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 300, ['createdDate', 'salesperson', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'test_drives', null, null, 3000, ['date', 'staff', 'status', 'result', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'customer_notes', 'time', 'DESCENDING', 500, ['time', 'staff', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'customers', null, null, 5000, ['assignedTo', 'createdAt', 'lastContactAt', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'followups', null, null, 5000, ['dueDate', 'status', 'salesperson', 'deleted'], ['status', 'pending']).catch(() => []),
  ])
  // (v1.0.2053) สัปดาห์นี้ = ตั้งแต่วันจันทร์
  const from = week ? (() => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10) })() : ''
  return myDayDoneText({ logs, quotes, drives, notes, customers, followups }, { name, today, toDate: toBangkokDate, norm: normSalesName, fmtDate: formatThaiDate, from })
}

// (v1.0.2061) โน้ตผลโทรมี "ทดลองขับ/มาโชว์รูม/มาดูรถ/เซ็นสัญญา + วัน (+เวลา)" → คำสั่งนัด (ไม่มีวัน = ไม่นัด)
export function tdBookFromNote(note, q) {
  const m = String(note || '').match(/(?:นัด)?(?:จะ)?(?:มา|เข้ามา)?\s*(ทดลองขับ|ลองขับ|โชว์รูม|ดูรถ|เซ็นสัญญา)\s*(.+)$/)
  if (!m || !q) return null
  const r = m[2].replace(/(วันนี้|พรุ่งนี้|มะรืน(?:นี้)?|เสาร์นี้|อาทิตย์นี้)(?=\S)/, '$1 ').replace(/([^\s\d:.])(บ่าย|เที่ยง|\d{1,2}\s*โมง|\d{1,2}[:.]\d{2})/, '$1 $2').trim()
  if (!/(?:^|\s)(?:วันนี้|พรุ่งนี้|มะรืน(?:นี้)?|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|(?:วัน)?(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(?:นี้|หน้า)?|(?:สัปดาห์|วีค)หน้า)(?:\s|$)/.test(' ' + r + ' ')) return null
  const kw = /ทดลองขับ|ลองขับ/.test(m[1]) ? 'ทดลองขับ' : m[1]
  return parseTdBooking(`นัด${kw} ${q} ${r}`)
}
// (v1.0.2061) นัดทดลองขับ/นัดโชว์รูม (แยกออกมาใช้ซ้ำใน "โทรแล้ว … ทดลองขับเสาร์นี้ 10 โมง")
export async function lineTdBook(env, accessToken, cmd, me, isOwner) {
  let reply = ''
  const today = todayBangkok()
  const due = parseThaiDue(cmd.when, today)
  if (!due) reply = `⚠️ ไม่เข้าใจวันนัด "${cmd.when}" — เช่น นัดทดลองขับ สมชาย พรุ่งนี้ 14:00`
  else if (due < today) reply = '⚠️ วันนัดผ่านไปแล้ว ลองใหม่อีกครั้งครับ'
  else {
    try {
      const [customers, tds, staff, hols] = await Promise.all([
        runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'interestedModel', 'interestedVariant', 'companyId', 'isLost', 'lostReason', 'deleted']),
        runQuery(env, accessToken, cmd.kind === 'show' ? 'appointments' : 'test_drives', 'date', 'DESCENDING', 500, ['date', 'time', 'status', 'customerName', 'custName', 'salesperson', 'staff', 'deleted']).catch(() => []),
        runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'companyId', 'companyIds', 'deleted']).catch(() => []),
        runQuery(env, accessToken, 'holidays', null, null, 500, ['date', 'name', 'type', 'showroomOpen', 'deleted']).catch(() => []),
      ])
      const mine = isOwner ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(me?.name))
      const pick = pickTouchTarget(mine, cmd.q)
      const c = pick.customer
      // ทดลองขับ: รถคันเดียว ห้ามซ้อนทั้งร้าน · นัดโชว์รูม: ห้ามซ้อนเฉพาะเซลส์คนเดียวกัน
      const clash = (tds || []).find(x => x && !x.deleted && x.date === due && x.time === cmd.time && !['cancelled', 'no_show', 'noshow'].includes(x.status) && (cmd.kind !== 'show' || normSalesName(x.salesperson) === normSalesName(String(c?.assignedTo || '').trim() || me?.name)))
      if (!c) reply = pick.reply.replace('"โทรแล้ว 0812345678"', '"นัดทดลองขับ 0812345678 พรุ่งนี้ 14:00"')
      else if (clash) reply = `❗ ${formatThaiDate(due)} ${cmd.time} มีนัด${cmd.kind === 'show' ? '' : 'ทดลองขับ'}ของ ${clashWho(clash, isOwner || normSalesName(clash.staff || clash.salesperson) === normSalesName(me?.name))} อยู่แล้ว — เลือกเวลาอื่นครับ`
      else if (cmd.kind === 'show') {
        const seller = String(c.assignedTo || '').trim() || me?.name || ''
        const companyId = c.companyId || staffCompanyFor(staff, seller) || null
        const rec = { custName: custFullName(c), phone: c.phone || '', date: due, time: cmd.time, purpose: cmd.purpose, interestedIn: c.interestedModel || '', salesperson: seller, source: 'Sale Team', budget: 0, note: 'นัดทาง LINE' + (cmd.place ? ` · 📍 ${cmd.place}` : ''), status: 'scheduled', email: '', customerId: c.id, via: 'line', companyId, createdAt: new Date().toISOString(), shareToken: newShareToken() }
        const fields = Object.fromEntries(Object.entries(rec).map(([k, x]) => [k, toFsValue(x)]))
        const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/appointments`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) }).catch(() => null)
        reply = res?.ok ? `🏬 นัดเข้าโชว์รูมแล้ว: ${rec.custName} · ${cmd.purpose} · ${formatThaiDate(due)} ${cmd.time} น.\nขึ้นในหน้า นัดหมายโชว์รูม/ตารางวันนี้ · ลูกค้ามาถึงพิมพ์: มาแล้ว ${String(rec.custName).split(/\s+/)[0]}${MSG_SPLIT}💬 ข้อความยืนยันนัด (กดค้างที่กล่องถัดไป → คัดลอก → ส่งให้ลูกค้า)${MSG_SPLIT}${showroomApptText(rec, todayBangkok())}${tdLinkLine(tdShareUrl(rec.shareToken))}` : '⚠️ บันทึกนัดไม่สำเร็จ ลองใหม่อีกครั้งครับ'
      } else {
        const seller = String(c.assignedTo || '').trim() || me?.name || ''
        const companyId = c.companyId || staffCompanyFor(staff, seller) || null
        const asked = cmd.model ? findModels(cmd.model, await lineCatalog(env, accessToken).catch(() => []))[0] : null
        const rec = { customerName: custFullName(c), phone: c.phone || '', model: (asked && carOf(asked)) || c.interestedModel || cmd.model || '', date: due, time: cmd.time, staff: seller, status: 'scheduled', result: null, notes: 'นัดทาง LINE' + (cmd.place ? ` · 📍 ${cmd.place}` : ''), km: 0, duration: 30, customerId: c.id, via: 'line', companyId, createdAt: new Date().toISOString(), shareToken: newShareToken() }
        const fields = Object.fromEntries(Object.entries(rec).map(([k, x]) => [k, toFsValue(x)]))
        const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/test_drives`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) }).catch(() => null)
        reply = res?.ok ? `🚙 นัดทดลองขับแล้ว: ${rec.customerName}${rec.model ? ` · ${rec.model}` : ''} · ${formatThaiDate(due)} ${cmd.time} น.${cmd.place ? ` · 📍 ${cmd.place}` : ''}\nขึ้นในหน้า Test Drive/ตารางวันนี้ · ขับเสร็จพิมพ์: ผลทดลองขับ ${String(rec.customerName).split(/\s+/)[0]} สนใจมาก${MSG_SPLIT}💬 ข้อความยืนยันนัด (กดค้างที่กล่องถัดไป → คัดลอก → ส่งให้ลูกค้า)${MSG_SPLIT}${testDriveApptText(rec, todayBangkok())}${tdLinkLine(tdShareUrl(rec.shareToken))}` : '⚠️ บันทึกนัดไม่สำเร็จ ลองใหม่อีกครั้งครับ'
      }
      if (c && /^(?:🏬 นัดเข้าโชว์รูมแล้ว|🚙 นัดทดลองขับแล้ว)/.test(reply)) reply += await lineRevive(env, accessToken, c)
      // (v1.0.2450) นัดตรงวันหยุด/โชว์รูมปิด → บอกท้ายคำตอบ
      if (/^(?:🏬 นัดเข้าโชว์รูมแล้ว|🚙 นัดทดลองขับแล้ว)/.test(reply)) { const hn = holidayNoteFor(hols, due); if (hn) reply += `\n${hn}` }
    } catch { reply = '⚠️ บันทึกนัดไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
  }
  return reply
}

// (v1.0.2880) "แก้ชื่อวิภาเป็นวิภาวรรณ" → เปลี่ยนชื่อ + งานที่ยังค้างใช้ชื่อใหม่
export async function lineRename(env, accessToken, cmd, myName) {
  const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'lineId', 'assignedTo', 'bookingId', 'isLost', 'deleted'])
  const mine = myName ? customers.filter(c => normSalesName(c.assignedTo) === normSalesName(myName)) : customers
  const k = x => String(x || '').replace(/\s+/g, ''), exact = mine.filter(c => c && !c.deleted && [c.firstName, c.nickname, custFullName(c)].some(n => k(n) && k(n) === k(cmd.q)))
  if (exact.length !== 1) return exact.length ? `🔍 "${cmd.q}" มี ${exact.length} คน: ${exact.slice(0, 5).map(custFullName).join(', ')} — พิมพ์ชื่อเต็ม เช่น: แก้ชื่อ ${custFullName(exact[0])} เป็น ${cmd.firstName || cmd.q} ${cmd.lastName || ''}`.trim() : `🔍 ไม่พบลูกค้าชื่อ "${cmd.q}"${myName ? ' (เฉพาะลูกค้าของคุณ)' : ''}`
  const c = exact[0], next = { ...(cmd.firstName ? { firstName: cmd.firstName } : {}), ...(cmd.lastName ? { lastName: cmd.lastName } : {}) }, after = { ...c, ...next }, now = new Date().toISOString()
  if (custFullName(after) === custFullName(c)) return `ℹ️ ชื่อ ${custFullName(c)} อยู่แล้วครับ`
  if (!await fsPatch(env, accessToken, 'customers', c.id, next, now).catch(() => false)) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  let synced = 0
  for (const col of Object.keys(CONTACT_COLS)) {
    const rows = await runQuery(env, accessToken, col, null, null, 200, ['customerId', 'phone', 'status', 'deleted', CONTACT_COLS[col].name], ['customerId', c.id]).catch(() => [])
    for (const d of rows || []) {
      const p = d && d.customerId === c.id ? contactDocPatch(col, d, c, after) : null
      if (p && await fsPatch(env, accessToken, col, d.id, p, now).catch(() => false)) synced++
    }
  }
  return `✏️ แก้ชื่อ ${custFullName(c)} เป็น ${custFullName(after)} แล้วครับ${contactNote(synced)}${c.bookingId ? '\n' + RENAME_SHEET_NOTE : ''}`
}

export async function lineSetPhone(env, accessToken, cmd, myName) {
  if (cmd.rename) return lineRename(env, accessToken, cmd, myName)
  const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'lineId', 'assignedTo', 'isLost', 'deleted'])
  const mine = myName ? customers.filter(c => normSalesName(c.assignedTo) === normSalesName(myName)) : customers
  const t = pickTouchTarget(mine, cmd.q)
  if (!t.customer) return t.reply.replace('"โทรแล้ว 0812345678"', `"เปลี่ยนเบอร์ ${cmd.q} นามสกุล ${cmd.phone}"`)
  const c = t.customer, k9 = x => String(x || '').replace(/\D/g, '').slice(-9)
  if (k9(c.phone) === k9(cmd.phone)) return `ℹ️ ${custFullName(c)} ใช้เบอร์ ${cmd.phone} อยู่แล้วครับ`
  const dup = customers.find(x => x && !x.deleted && x.id !== c.id && k9(x.phone) === k9(cmd.phone))
  if (dup) return `⚠️ เบอร์ ${cmd.phone} เป็นของ ${custFullName(dup)}${dup.assignedTo ? ` (ผู้ดูแล ${dup.assignedTo})` : ''} อยู่แล้ว — ไม่ได้เปลี่ยน ถ้าเป็นคนเดียวกันให้รวมรายชื่อในหน้า ลูกค้าซ้ำ ของแอปครับ`
  const now = new Date().toISOString()
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customers/${encodeURIComponent(c.id)}?updateMask.fieldPaths=phone&updateMask.fieldPaths=updatedAt&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { phone: { stringValue: cmd.phone }, updatedAt: { timestampValue: now } } }) }).catch(() => null)
  if (!res?.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  // (v1.0.2813) นัด/ใบเสนอที่ยังค้างจำเบอร์เก่าไว้ → เปลี่ยนตาม (ไม่งั้น SMS ยืนยันนัดไปเบอร์เก่า)
  let synced = 0
  for (const col of Object.keys(CONTACT_COLS)) {
    const rows = await runQuery(env, accessToken, col, null, null, 200, ['customerId', 'phone', 'status', 'deleted', CONTACT_COLS[col].name], ['customerId', c.id]).catch(() => [])
    for (const d of rows || []) {
      const p = d && d.customerId === c.id ? contactDocPatch(col, d, c, { ...c, phone: cmd.phone }) : null
      if (p && await fsPatch(env, accessToken, col, d.id, p, now).catch(() => false)) synced++
    }
  }
  return `📞 บันทึกเบอร์ ${custFullName(c)} เป็น ${cmd.phone} แล้วครับ${c.phone ? ` (เดิม ${c.phone})` : ''}${contactNote(synced)}`
}

export async function lineNoAnswer(env, accessToken, c, staff) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const now = new Date().toISOString()
  const post = (col, rec) => fetch(`${base}/${col}`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: rec }) }).catch(() => null)
  const s = v => ({ stringValue: String(v ?? '') })
  const log = await post('comm_logs', { customerId: s(c.id), type: s('call'), note: s('ไม่รับสาย (บันทึกผ่าน LINE)'), createdBy: s(staff), companyId: c.companyId ? s(c.companyId) : { nullValue: null }, createdAt: { timestampValue: now } })
  if (!log?.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const fus = await runQuery(env, accessToken, 'followups', null, null, 5000, ['customerId', 'status', 'dueDate', 'deleted'], ['status', 'pending']).catch(() => [])
  const next = (fus || []).filter(f => f && !f.deleted && f.customerId === c.id && f.dueDate).map(f => String(f.dueDate).slice(0, 10)).sort()[0]
  const name = custFullName(c)
  if (next) return `📵 บันทึกว่าโทรหา ${name} ไม่ติดแล้วครับ\n📅 มีนัดติดตามอยู่แล้ววันที่ ${formatThaiDate(next)}\n💡 ลองโทรอีกช่วงเวลา (เย็นหลัง 17:00) หรือทัก LINE สั้นๆ ก่อน` + noAnswerBubble(c, staff)
  const due = parseThaiDue('พรุ่งนี้', todayBangkok())
  const fields = { ...buildPlannedFollowupFields(c, { dueDate: due, salesperson: String(c.assignedTo || '').trim() || staff, now }), note: s('โทรไม่ติด — โทรใหม่ (ลองช่วงเย็น)') }
  const fu = await post('followups', fields)
  return `📵 บันทึกว่าโทรหา ${name} ไม่ติดแล้วครับ${fu?.ok ? `\n📅 นัดโทรใหม่พรุ่งนี้ ${formatThaiDate(due)} ให้แล้ว` : ''}\n💡 ลองโทรอีกช่วงเวลา (เย็นหลัง 17:00) หรือทัก LINE สั้นๆ ก่อน` + noAnswerBubble(c, staff)
}
// (v1.0.2209) ข้อความทักลูกค้าหลังโทรไม่ติด (กล่องแยก กดค้างคัดลอกส่งต่อได้)
function noAnswerBubble(c, staff) {
  const seller = /^เจ้าของ$|@/.test(String(staff || '')) ? '' : String(staff || '').trim().split(/\s+/)[0]
  const t = afterCallMessage('noanswer', c, { seller })
  return t ? `${MSG_SPLIT}💬 ข้อความทักลูกค้า (กดค้างที่กล่องถัดไป → คัดลอก)${MSG_SPLIT}${t}` : ''
}

// (v1.0.2035) เสียดีลจาก LINE (ใช้ทั้ง "เสียดีล X เหตุผล" และ "วิภาไม่สนใจแล้ว" ที่ไม่มีใบเสนอค้าง)
export async function lineMarkLost(env, accessToken, cmd, myName) {
  const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'stage', 'isLost', 'deleted'])
  const mine = !myName ? customers : customers.filter(c => normSalesName(c.assignedTo) === normSalesName(myName))
  const t = pickTouchTarget(mine, cmd.q)
  if (!t.customer) return t.reply.replace('"โทรแล้ว 0812345678"', '"เสียดีล 0812345678 ราคา"')
  if (t.customer.isLost) return `ℹ️ ${custFullName(t.customer)} เป็นเสียดีลอยู่แล้วครับ`
  if (!['lead', 'pp'].includes(t.customer.stage)) return `⚠️ ${custFullName(t.customer)} จองแล้ว/ส่งมอบแล้ว — ถ้าลูกค้าถอนจอง ให้ทำในหน้าใบจองของแอปครับ`
  {
    const { query, body } = customerLostPatch(cmd.reason, new Date().toISOString())
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customers/${encodeURIComponent(t.customer.id)}?${query}`, {
      method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).catch(() => null)
    let reply = res?.ok ? `⬛ บันทึก ${custFullName(t.customer)} เป็นเสียดีลแล้ว (${cmd.reason})\nถ้าลูกค้ากลับมา กด "ยกเลิกเสียดีล" ในหน้าลูกค้าได้ครับ` : '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
    // (v1.0.1982) ปิดใบเสนอที่ยังเปิดอยู่ของลูกค้าคนนี้ด้วย (เหตุผลเดียวกัน) — หน้าใบเสนอ/ยอดปิดได้ ตรงกับความจริง
    if (res?.ok) { const n = await closeOpenQuotesForLost(env, accessToken, t.customer, cmd.reason).catch(() => 0); if (n) reply += `\n📄 ปิดใบเสนอราคาที่ค้างอยู่ให้ด้วย ${n} ใบ` }
    return reply
  }
}

export async function closeOpenQuotesForLost(env, accessToken, customer, reason) {
  const ph = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
  const cp = ph(customer.phone)
  const rows = await runQuery(env, accessToken, 'quotations', null, null, 1500, ['status', 'customerId', 'phone', 'bookingId', 'deleted']).catch(() => [])
  const open = (rows || []).filter(q => q && !q.deleted && !q.bookingId && ['draft', 'sent', 'accepted'].includes(q.status) && ((customer.id && q.customerId === customer.id) || (cp && ph(q.phone) === cp)))
  if (!open.length) return 0
  const today = todayBangkok()
  const f = { ...quoteRejectPatch(guessLostReason(reason), String(reason || '').slice(0, 200), today), resultVia: 'line-lost' }
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const patch = async (col, id, x) => {
    const q = [...Object.keys(x).map(k => `updateMask.fieldPaths=${k}`), 'currentDocument.exists=true'].join('&')
    const res = await fetch(`${base}/${col}/${encodeURIComponent(id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
    return !!res?.ok
  }
  const done = (await Promise.all(open.map(q => patch('quotations', q.id, f)))).filter(Boolean).length
  const ids = new Set(open.map(q => q.id))
  const fus = await runQuery(env, accessToken, 'followups', null, null, 5000, ['sourceQuotationId', 'status', 'deleted'], ['status', 'pending']).catch(() => [])
  await Promise.all((fus || []).filter(x => x && ids.has(x.sourceQuotationId)).map(x => patch('followups', x.id, { status: 'done', result: 'ลูกค้าไม่ซื้อ (บันทึกเสียดีล)' })))
  return done
}

// (v1.0.2572) "ตกลงวันรับรถ <ชื่อ/เบอร์/เลขใบจอง>" → deliveryDate/deliveryTime = วันที่ลูกค้าเลือก (deliveryWish)
export async function lineWishOk(env, accessToken, cmd, myName) {
  const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'phone', 'brand', 'model', 'status', 'salesName', 'deliveryDate', 'deliveryWish', 'deleted']).catch(() => [])).map(cleanBookingDates)
  const mine = (myName ? rows.filter(r => normSalesName(r.salesName) === normSalesName(myName)) : rows).filter(r => r && r.deliveryWish?.date && canPickDelivery(r))
  if (!mine.length) return `📅 ไม่มีลูกค้าที่เลือกวันรับรถรอยืนยัน${myName ? ' (ของคุณ)' : ''}\n💡 ส่งลิงก์ติดตามรถให้ลูกค้าที่รถพร้อมแล้ว พิมพ์: ลิงก์ติดตามรถ <ชื่อ>`
  const hits = pickBookingsForTrack(mine, cmd.q)
  if (!hits.length) return `🔍 ไม่พบ "${cmd.q}" ในรายการที่ลูกค้าเลือกวันรับรถไว้ — มี: ${mine.slice(0, 5).map(r => String(r.custName || '').trim()).join(', ')}`
  const names = [...new Set(hits.map(r => String(r.custName || '').trim()))]
  if (names.length > 1) return `🔍 "${cmd.q}" ตรงกับ ${names.length} คน: ${names.slice(0, 5).join(', ')} — พิมพ์ชื่อเต็ม เบอร์ หรือเลขใบจอง`
  const b = hits[0], w = b.deliveryWish
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const f = { deliveryDate: w.date, ...(w.time ? { deliveryTime: w.time } : {}), updatedAt: new Date().toISOString(), appEditedAt: new Date().toISOString() }
  const res = await fetch(`${base}/bookings/${encodeURIComponent(b.id)}?${Object.keys(f).map(k => `updateMask.fieldPaths=${k}`).join('&')}&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
  if (!res?.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  return `📅 ใส่วันส่งมอบ ${String(b.custName || '').trim()}${b.bookingNo ? ' · ' + b.bookingNo : ''}: ${formatThaiDate(w.date)}${w.time ? ' ' + w.time : ''} แล้ว\n💡 เตรียมรถ/เอกสาร/ป้ายแดงให้พร้อมก่อนวันนัด`
}
// (v1.0.2553) "ลิงก์ติดตามรถ <ชื่อ/เบอร์/เลขใบจอง>" → ลิงก์ติดตามรถ + ข้อความพร้อมส่ง (ยังไม่มีรหัส = สร้างให้)
/** (v1.0.2928) "นัดส่งมอบ <ชื่อ> <วัน> [เวลา]" → deliveryDate/deliveryTime ในใบจองที่ยังไม่ส่งมอบ */
export async function lineDeliverySet(env, accessToken, cmd, myName) {
  const today = todayBangkok()
  if (cmd.date < today) return '⚠️ วันที่ผ่านไปแล้ว ลองใหม่อีกครั้งครับ'
  const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'customerId', 'phone', 'brand', 'model', 'status', 'salesName', 'bookingDate', 'deliveryDate', 'deliveryTime', 'deleted'])).map(cleanBookingDates)
  const mine = myName ? rows.filter(r => normSalesName(r.salesName) === normSalesName(myName)) : rows
  const hits = (await bookingsForQ(env, accessToken, mine, cmd.q)).filter(b => b.status !== 'ส่งมอบแล้ว')
  if (!hits.length) return `🔍 ไม่พบใบจองที่ยังไม่ส่งมอบของ "${cmd.q}"${myName ? ' (เฉพาะของคุณ)' : ''} — ลองพิมพ์เลขใบจองหรือเบอร์แทนชื่อ`
  const names = [...new Set(hits.map(r => String(r.custName || '').trim()))]
  if (names.length > 1) return `🔍 "${cmd.q}" ตรงกับ ${names.length} คน: ${names.slice(0, 5).join(', ')} — พิมพ์ชื่อเต็ม เบอร์ หรือเลขใบจองแทนชื่อ`
  if (hits.length > 1) return [`${names[0]} มีใบจองที่ยังไม่ส่งมอบ ${hits.length} ใบ — พิมพ์เลขใบจองแทนชื่อครับ`, ...hits.slice(0, 5).map(b => `• ${b.bookingNo || '-'} · ${b.model || '-'}`)].join('\n')
  const b = hits[0], old = String(b.deliveryDate || '').slice(0, 10), now = new Date().toISOString()
  const f = { deliveryDate: cmd.date, ...(cmd.time ? { deliveryTime: cmd.time } : {}), appEditedAt: now }
  if (!await fsPatch(env, accessToken, 'bookings', b.id, f, now)) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  const name = String(b.custName || '').trim(), when = `${formatThaiDate(cmd.date)}${cmd.time ? ` ${cmd.time} น.` : ''}`
  const same = rows.filter(r => r && !r.deleted && r.id !== b.id && r.status !== 'ส่งมอบแล้ว' && !['ถอนจอง', 'ยกเลิก'].includes(r.status) && String(r.deliveryDate || '').slice(0, 10) === cmd.date)
  const clash = cmd.time ? same.find(r => r.deliveryTime === cmd.time) : null
  const hn = holidayNoteFor(await runQuery(env, accessToken, 'holidays', null, null, 500, ['date', 'name', 'type', 'showroomOpen', 'deleted']).catch(() => []), cmd.date)
  return [`🚗 ${/^\d{4}-/.test(old) && old !== cmd.date ? `เลื่อนวันส่งมอบ ${name} จาก ${formatThaiDate(old)} เป็น` : `ลงวันส่งมอบ ${name}`} ${when} แล้ว${b.model ? ` · ${b.model}` : ''}`,
    clash ? `⚠️ เวลานี้มีส่งมอบ ${String(clash.custName || '').trim()} อยู่แล้ว` : same.length ? `📅 วันนั้นมีส่งมอบคันอื่นอีก ${same.length} คัน` : '',
    hn, `💬 ข้อความยืนยันให้ลูกค้า พิมพ์: ข้อความนัดรับรถ ${b.bookingNo || name}`, '📌 อย่าลืมแก้วันส่งมอบใน Google Sheet ด้วยครับ'].filter(Boolean).join('\n')
}
/** (v1.0.2943) เปลี่ยนสี/รุ่นในใบจองที่ยังไม่ส่งมอบ · '' = ไม่มีใบจอง */
export async function lineCarChange(env, accessToken, cmd, myName) {
  const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'customerId', 'phone', 'vin', 'brand', 'model', 'variant', 'colorOut', 'colorIn', 'status', 'salesName', 'price', 'down', 'financeAmount', 'installments', 'interestRate', 'monthly', 'sale', 'finStatus', 'approveDate', 'financeCo', 'finRecheck', 'deliveryDate', 'deleted'])).map(cleanBookingDates)
  const mine = myName ? rows.filter(r => normSalesName(r.salesName) === normSalesName(myName)) : rows
  const hits = (await bookingsForQ(env, accessToken, mine, cmd.q)).filter(b => !b.deleted && !['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก'].includes(b.status))
  if (!hits.length) return ''
  if (hits.length > 1) return [`🔍 "${cmd.q}" ตรงกับ ${hits.length} ใบจอง — พิมพ์เลขใบจองแทนชื่อครับ`, ...hits.slice(0, 5).map(b => `• เปลี่ยน${cmd.color ? 'สี' : 'รุ่น'} ${b.bookingNo || b.phone || '-'} เป็น ${cmd.color || cmd.model} (${String(b.custName || '').trim()} · ${b.model || '-'})`)].join('\n')
  const now = new Date().toISOString(), r = carChangeText(cmd, hits[0], { now, catalog: await lineCatalog(env, accessToken).catch(() => []) })
  if (Object.keys(r.patch).length && !await fsPatch(env, accessToken, 'bookings', hits[0].id, r.patch, now)) return '⚠️ แก้ใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  return r.text
}
export async function lineGiftSet(env, accessToken, cmd, myName) {
  // อ่านทั้งใบ เพราะต้องคิดยอดเก็บวันรับรถจากทุกช่องเงิน
  const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, null)).map(cleanBookingDates)
  const mine = myName ? rows.filter(r => normSalesName(r.salesName) === normSalesName(myName)) : rows
  const hits = (await bookingsForQ(env, accessToken, mine, cmd.q)).filter(b => !b.deleted && !['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก'].includes(b.status))
  if (!hits.length) return ''
  if (hits.length > 1) return [`🔍 "${cmd.q}" ตรงกับ ${hits.length} ใบจอง — ก๊อปบรรทัดที่ใช่แล้วส่งได้เลย`, ...hits.slice(0, 5).map(b => `\n• ${b.custName} · ${b.model || '-'}\nใส่ของ${cmd.items[0].free ? 'แถม' : 'แต่ง'} ${b.bookingNo} ${cmd.items.map(i => [i.name, i.price || ''].filter(Boolean).join(' ')).join(', ')}`)].join('\n')
  const r = giftText(cmd, hits[0])
  if (r.patch.sale && !await fsPatch(env, accessToken, 'bookings', hits[0].id, r.patch, new Date().toISOString())) return '⚠️ แก้ใบจองไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  return r.text
}
export async function lineServiceSet(env, accessToken, cmd, myName) {
  const today = todayBangkok()
  if (cmd.date < today) return '⚠️ วันที่ผ่านไปแล้ว ลองใหม่อีกครั้งครับ'
  const customers = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'companyId', 'deleted'])
  const hits = matchCustomers(myName ? (customers || []).filter(c => c && normSalesName(c.assignedTo) === normSalesName(myName)) : customers, cmd.q)
  if (!hits.length) return `🔍 ไม่พบลูกค้า "${cmd.q}"${myName ? ' (เฉพาะของคุณ)' : ''} — ลองพิมพ์เบอร์แทนชื่อ`
  if (hits.length > 1) return `🔍 "${cmd.q}" ตรงกับ ${hits.length} คน: ${hits.slice(0, 5).map(custFullName).join(', ')} — พิมพ์ชื่อเต็มหรือเบอร์แทนชื่อ`
  const c = hits[0], now = new Date().toISOString(), job = { ...cmd, type: cmd.job }
  const [bookings, appts] = await Promise.all([
    runQuery(env, accessToken, 'bookings', null, null, 5000, ['custName', 'customerId', 'phone', 'model', 'status', 'deliveryDate', 'whitePlate', 'redPlate', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'service_appointments', null, null, 3000, ['date', 'time', 'status', 'custName', 'customerId', 'phone', 'note', 'deleted'])])
  const plan = serviceSetPlan(job, c, { bookings: (bookings || []).map(cleanBookingDates), appts, today })
  const ok = plan.id ? await fsPatch(env, accessToken, 'service_appointments', plan.id, plan.patch, now) : await fsCreate(env, accessToken, 'service_appointments', { ...plan.row, companyId: c.companyId || null, via: 'line' }, now)
  return ok ? serviceSetText(job, c, plan) : '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
}
async function bookingsForQ(env, accessToken, rows, q) {
  const hits = pickBookingsForTrack(rows, q)
  if (hits.length) return hits
  return bookingsViaCustomer(rows, await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'deleted']).catch(() => []), q)
}
export async function lineTrackLink(env, accessToken, cmd, myName) {
  const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'customerId', 'phone', 'brand', 'model', 'status', 'salesName', 'bookingDate', 'shareToken', 'shareViews', 'shareLastViewAt', 'deleted']).catch(() => [])).map(cleanBookingDates)
  const mine = myName ? rows.filter(r => normSalesName(r.salesName) === normSalesName(myName)) : rows
  const hits = await bookingsForQ(env, accessToken, mine, cmd.q)
  if (!hits.length) return `🔍 ไม่พบใบจองของ "${cmd.q}"${myName ? ' (เฉพาะของคุณ)' : ''} — ลองพิมพ์เลขใบจองหรือเบอร์ เช่น ลิงก์ติดตามรถ BK-1028`
  const names = [...new Set(hits.map(r => String(r.custName || '').trim()))]
  if (names.length > 1) return `🔍 "${cmd.q}" ตรงกับ ${names.length} คน: ${names.slice(0, 5).join(', ')} — พิมพ์ชื่อเต็ม เบอร์ หรือเลขใบจอง`
  const b = hits[0]
  let tok = b.shareToken
  if (!tok) {
    tok = newShareToken()
    const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
    const f = { shareToken: tok, shareAt: new Date().toISOString() }
    const res = await fetch(`${base}/bookings/${encodeURIComponent(b.id)}?updateMask.fieldPaths=shareToken&updateMask.fieldPaths=shareAt&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
    if (!res?.ok) return '⚠️ สร้างลิงก์ไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  }
  const seen = Number(b.shareViews) > 0 ? `👀 ลูกค้าเปิดดูแล้ว ${Number(b.shareViews)} ครั้ง` : 'ลูกค้ายังไม่เคยเปิดลิงก์'
  return `📦 ลิงก์ติดตามรถ ${String(b.custName || '').trim()} · ${b.bookingNo || ''} · ${String(b.status || '').trim()}\n${seen}\nส่งข้อความกล่องถัดไปให้ลูกค้า (กดค้าง → คัดลอก) — ลูกค้าเห็นขั้นปัจจุบันเองตลอด ไม่ต้องโทรถาม${MSG_SPLIT}${bookingShareMessage(b, bookingTrackUrl(tok))}`
}
// (v1.0.2617) "ลิงก์นัดทดลองขับ <ชื่อ>" → ข้อความยืนยันนัด + ลิงก์ td.html (ไม่มีรหัส = สร้างให้) กล่องที่ 2 ส่งต่อให้ลูกค้า
export async function lineTdLink(env, accessToken, cmd, myName) {
  const TF = ['phone', 'date', 'time', 'status', 'deleted', 'shareToken', 'shareViews', 'custConfirmedAt', 'moveWish', 'tdCallAt']
  const tds = cmd.kind === 'showroom' ? [] : ((await runQuery(env, accessToken, 'test_drives', 'date', 'DESCENDING', 1500, [...TF, 'customerName', 'model', 'staff']).catch(() => [])) || []).map(r => ({ ...r, _col: 'test_drives' }))
  const aps = cmd.kind === 'td' ? [] : ((await runQuery(env, accessToken, 'appointments', 'date', 'DESCENDING', 1500, [...TF, 'custName', 'purpose', 'interestedIn', 'salesperson']).catch(() => [])) || []).map(r => ({ ...apptAsTd(r), _col: 'appointments' }))
  const rows = [...tds, ...aps]
  const mine = myName ? (rows || []).filter(r => normSalesName(r.staff) === normSalesName(myName)) : (rows || [])
  const hits = pickTdForLink(mine, cmd.q, todayBangkok())
  if (!hits.length) return `🔍 ไม่พบนัด${cmd.kind === 'showroom' ? 'โชว์รูม' : cmd.kind === 'td' ? 'ทดลองขับ' : 'ทดลองขับ/นัดโชว์รูม'}ที่ยังมาไม่ถึงของ "${cmd.q}"${myName ? ' (เฉพาะของคุณ)' : ''} — ลงนัดพิมพ์: นัดทดลองขับ ${cmd.q} พรุ่งนี้ 10:00`
  const names = [...new Set(hits.map(r => String(r.customerName || '').trim()))]
  if (names.length > 1) return `🔍 "${cmd.q}" ตรงกับ ${names.length} คน: ${names.slice(0, 5).join(', ')} — พิมพ์ชื่อเต็มหรือเบอร์`
  const td = hits[0]
  let tok = td.shareToken
  if (!tok) {
    tok = newShareToken()
    const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
    const f = { shareToken: tok, shareAt: new Date().toISOString() }
    const res = await fetch(`${base}/${td._col}/${encodeURIComponent(td.id)}?updateMask.fieldPaths=shareToken&updateMask.fieldPaths=shareAt&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
    if (!res?.ok) return '⚠️ สร้างลิงก์ไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  }
  const st = td.custConfirmedAt ? '✅ ลูกค้ายืนยันในลิงก์แล้ว' : Number(td.shareViews) > 0 ? `👀 ลูกค้าเปิดลิงก์แล้ว ${Number(td.shareViews)} ครั้ง` : 'ลูกค้ายังไม่เคยเปิดลิงก์'
  return `${td._col === 'appointments' ? '🏬 นัดเข้าโชว์รูม' : '🚗 นัดทดลองขับ'} ${String(td.customerName || '').trim()}${td.model ? ' · ' + String(td.model).trim() : ''} · ${formatThaiDate(String(td.date).slice(0, 10))}${td.time ? ' ' + String(td.time).slice(0, 5) + ' น.' : ''}\n${st}\nกดค้างกล่องถัดไป → คัดลอก → ส่งลูกค้า (ลูกค้ากดยืนยัน/ขอเลื่อนแล้วคุณจะได้แจ้งเตือนทันที)${MSG_SPLIT}${td._col === 'appointments' ? showroomApptText({ ...td, custName: td.customerName }, todayBangkok()) : testDriveApptText(td, todayBangkok())}${tdLinkLine(tdShareUrl(tok))}`
}
// (v1.0.2594) "ข้อความนัดรับรถ <ชื่อ>" → ข้อความยืนยันนัด + สิ่งที่ต้องเตรียม + ลิงก์ติดตามรถ (กล่องที่ 2 ส่งต่อให้ลูกค้า)
export async function lineDeliveryMsg(env, accessToken, cmd, myName) {
  const rows = (await runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'customerId', 'phone', 'brand', 'model', 'status', 'salesName', 'bookingDate', 'deliveryDate', 'deliveryTime', 'financeCo', 'financeAmount', 'shareToken', 'deleted']).catch(() => [])).map(cleanBookingDates)
  const mine = myName ? rows.filter(r => normSalesName(r.salesName) === normSalesName(myName)) : rows
  const hits = (await bookingsForQ(env, accessToken, mine, cmd.q)).filter(b => b.status !== 'ส่งมอบแล้ว')
  if (!hits.length) return `🔍 ไม่พบใบจองที่ยังไม่ส่งมอบของ "${cmd.q}"${myName ? ' (เฉพาะของคุณ)' : ''} — ลองพิมพ์เลขใบจองหรือเบอร์`
  const names = [...new Set(hits.map(r => String(r.custName || '').trim()))]
  if (names.length > 1) return `🔍 "${cmd.q}" ตรงกับ ${names.length} คน: ${names.slice(0, 5).join(', ')} — พิมพ์ชื่อเต็ม เบอร์ หรือเลขใบจอง`
  const b = hits[0]
  if (!cmd.here && !/^\d{4}-\d{2}-\d{2}/.test(String(b.deliveryDate || ''))) return `📅 ใบจอง ${String(b.custName || '').trim()} ยังไม่มีวันนัดส่งมอบ — ลงวันในแอป (งานของฉัน → 📅 นัดวันส่งมอบ) แล้วพิมพ์คำสั่งนี้อีกครั้ง`
  let tok = b.shareToken
  if (!tok) {
    tok = newShareToken()
    const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
    const f = { shareToken: tok, shareAt: new Date().toISOString() }
    const res = await fetch(`${base}/bookings/${encodeURIComponent(b.id)}?updateMask.fieldPaths=shareToken&updateMask.fieldPaths=shareAt&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
    if (!res?.ok) tok = ''
  }
  if (cmd.here) return `🚗 แจ้งลูกค้าว่ารถถึงแล้ว: ${String(b.custName || '').trim()} · ${b.bookingNo || ''}\n📌 สถานะใบจองตอนนี้: ${b.status || '-'}${b.salesName && !myName ? ` · 👤 ${b.salesName}` : ''}\nกดค้างกล่องถัดไป → คัดลอก → ส่งลูกค้า${MSG_SPLIT}${carHereText({ ...b, shareToken: tok })}`
  return `🚗 ข้อความยืนยันนัดรับรถ ${String(b.custName || '').trim()} · ${b.bookingNo || ''}\nกดค้างกล่องถัดไป → คัดลอก → ส่งลูกค้า${MSG_SPLIT}${deliveryConfirmText({ ...b, shareToken: tok })}`
}
// (v1.0.2546) "ลิงก์ใบเสนอ <ชื่อ>" → ลิงก์ใบเสนอออนไลน์ของใบล่าสุดที่ยังเปิดอยู่ (ไม่มีรหัส = สร้างให้) + ข้อความพร้อมส่งลูกค้า
const SHARE_QF = ['status', 'customerName', 'customerId', 'phone', 'vehicleLabel', 'salesperson', 'createdDate', 'bookingId', 'deleted', 'shareToken', 'shareAt', 'shareViews', 'shareLastViewAt', 'shareReply', 'finalPrice']
export async function lineQuoteLink(env, accessToken, cmd, myName) {
  const rows = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, SHARE_QF).catch(() => [])
  const mine = myName ? (rows || []).filter(r => normSalesName(r.salesperson) === normSalesName(myName)) : (rows || [])
  const hits = pickQuoteForResult(mine, cmd.q)
  if (!hits.length) return `🔍 ไม่พบใบเสนอราคาที่ยังเปิดอยู่ของ "${cmd.q}"${myName ? ' (เฉพาะของคุณ)' : ''} — ออกใบใหม่พิมพ์: ออกใบเสนอ ${cmd.q} <รุ่น> (มีลิงก์ให้ในตัว)`
  const names = [...new Set(hits.map(r => String(r.customerName || '').trim()))]
  if (names.length > 1) return `🔍 "${cmd.q}" ตรงกับลูกค้า ${names.length} คน: ${names.slice(0, 5).join(', ')} — พิมพ์ชื่อเต็มหรือเบอร์ เช่น ลิงก์ใบเสนอ 0812345678`
  const q = hits[0]
  let tok = q.shareToken
  if (!tok) {
    tok = newShareToken()
    const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
    const f = { shareToken: tok, shareAt: new Date().toISOString() }
    const res = await fetch(`${base}/quotations/${encodeURIComponent(q.id)}?updateMask.fieldPaths=shareToken&updateMask.fieldPaths=shareAt&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, toFsValue(v)])) }) }).catch(() => null)
    if (!res?.ok) return '⚠️ สร้างลิงก์ไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  }
  const seen = quoteViewBadge(q)
  return `🔗 ลิงก์ใบเสนอราคา ${String(q.customerName || '').trim()}${q.vehicleLabel ? ' · ' + String(q.vehicleLabel).trim() : ''}\n${seen || 'ลูกค้ายังไม่เคยเปิดลิงก์'}\nส่งข้อความกล่องถัดไปให้ลูกค้า (กดค้าง → คัดลอก) — ลูกค้าเปิดหรือกดอยากจองเมื่อไหร่ บอทแจ้งคุณทันที${MSG_SPLIT}${quoteShareMessage(q, quoteShareUrl(tok))}`
}
// (v1.0.2546) "ใครเปิดใบเสนอบ้าง" → ลูกค้าที่เปิดลิงก์ 3 วัน / กดปุ่มตอบ 7 วัน ยังไม่จอง
export async function lineQuoteViews(env, accessToken, myName, unseen = false) {
  const rows = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, SHARE_QF).catch(() => [])
  const mine = myName ? (rows || []).filter(r => normSalesName(r.salesperson) === normSalesName(myName)) : (rows || [])
  if (unseen) return unseenQuotesText(mine, Date.now(), { who: !myName })
  const list = viewedQuotesToChase(mine, Date.now(), { hours: 72, replyDays: 7 })
  if (!list.length) return `👀 3 วันนี้ยังไม่มีลูกค้าเปิดลิงก์ใบเสนอ${myName ? 'ของคุณ' : ''}\n💡 ส่งลิงก์ให้ลูกค้า พิมพ์: ลิงก์ใบเสนอ <ชื่อ> (เปิดเมื่อไหร่บอทแจ้งทันที)`
  return [`👀 ลูกค้าเปิดใบเสนอ/กดปุ่มตอบ ยังไม่จอง ${list.length} ราย — โทรตอนนี้ กำลังสนใจ`,
    ...list.slice(0, 12).map((x, i) => `${i + 1}. ${viewedQuoteLine(x)}${!myName && x.q.salesperson ? ` · 👤 ${x.q.salesperson}` : ''}${x.q.phone ? ` · 📞 ${x.q.phone}` : ''}`),
    list.length > 12 ? `…และอีก ${list.length - 12} ราย (ดูในแอป: งานของฉันวันนี้)` : ''].filter(Boolean).join('\n')
}

export async function lineQuoteResult(env, accessToken, cmd, myName) {
  const today = todayBangkok()
  // (v1.0.1924) ขอข้อความ = ต้องใช้ตัวเลขทั้งใบ → ดึงทุกช่อง
  const rows = await runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1500, cmd.act === 'show' ? null : ['status', 'customerName', 'customerId', 'phone', 'vehicleLabel', 'model', 'salesperson', 'createdDate', 'sentDate', 'bookingId', 'finalPrice', 'monthlyPayment', 'downPayment', 'term', 'companyId', 'deleted']).catch(() => [])
  const mine = myName ? (rows || []).filter(r => normSalesName(r.salesperson) === normSalesName(myName)) : (rows || [])
  let hits = pickQuoteForResult(mine, cmd.q)
  // (v1.0.2869) มีลูกค้าชื่อต้นตรงเป๊ะ แต่ใบที่เจอเป็นของคนชื่อคล้าย (วิภา → วิภาดา) → ไม่แตะใบของคนอื่น
  if (hits.length && cmd.act !== 'show' && !/\d{6}/.test(String(cmd.q))) {
    const first = x => firstKey({ firstName: x }), q1 = first(cmd.q)
    if (!hits.some(r => first(r.customerName) === q1)) {
      const cs = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'assignedTo', 'deleted']).catch(() => [])
      if ((cs || []).some(c => c && !c.deleted && first(c.firstName) === q1)) hits = []
    }
  }
  const label = r => `📄 ${r.customerName || '-'}${r.vehicleLabel ? ` · ${String(r.vehicleLabel).trim()}` : ''} · ${formatThaiDate(String(r.createdDate || '').slice(0, 10))}`
  if (!hits.length) {
    // (v1.0.1969) ขอดูใบ แต่ใบปิดไปแล้ว (ไม่เอา/จองแล้ว) → บอกสถานะใบล่าสุดแทน "ไม่พบ"
    if (cmd.act === 'show') {
      const k = x => String(x || '').replace(/\s+/g, '').toLowerCase(), qk = k(cmd.q), qd = String(cmd.q).replace(/\D/g, '')
      const all = mine.filter(r => r && !r.deleted && ((qd.length >= 9 && String(r.phone || '').replace(/\D/g, '').endsWith(qd.slice(-9))) || (qk.length >= 2 && k(r.customerName).includes(qk))))
      if (all.length && new Set(all.map(r => String(r.customerName || '').trim())).size === 1) return `${quoteStatusLine(all)}\nℹ️ ไม่มีใบที่ยังเปิดอยู่ — ออกใบใหม่พิมพ์: ออกใบเสนอ ${String(all[0].customerName || cmd.q).trim().split(/\s+/)[0]} <รุ่น>`
    }
    // (v1.0.2035) "วิภาไม่สนใจแล้ว" / "วิภาไม่เอาแล้ว" ไม่มีใบเสนอค้าง = เสียดีลเลย (เหมือน LAMI) · ไม่ใช่ลูกค้าของเรา/หลายคน = ข้อความเดิม
    if (cmd.nameFirst && cmd.act === 'reject') { const lost = await lineMarkLost(env, accessToken, { q: cmd.q, reason: cmd.note || 'ไม่สนใจแล้ว' }, myName).catch(() => ''); if (lost && !/^🔍/.test(lost)) return lost }
    return `🔍 ไม่พบใบเสนอราคาที่ยังเปิดอยู่ของ "${cmd.q}"${myName ? ' (เฉพาะของคุณ)' : ''}${cmd.nameFirst ? (cmd.booked ? `\n📌 ใบจองคีย์ใน Google Sheet ตามปกติ ระบบจะซิงก์เข้าแอปเอง (จดไว้ก่อนได้: จด ${cmd.q} โอนจองแล้ว)` : cmd.act === 'reject' ? `\nℹ️ ถ้าลูกค้ายังไม่มีใบเสนอและไม่ซื้อแล้ว พิมพ์: เสียดีล ${cmd.q} <เหตุผล>` : `\nℹ️ ถ้ายังไม่มีใบเสนอ พิมพ์: จด ${cmd.q} <ข้อความ>`) : ''}`
  }
  // (v1.0.2913) "มานะโอนมัดจำแล้ว จอง S05" แต่ใบเสนอที่เปิดอยู่เป็น S07 → ไม่ปิดใบผิดรุ่น
  if (cmd.act === 'accept' && cmd.note) {
    const said = String(cmd.note).match(/(?<![A-Za-z])[A-Za-z]{1,8}\s?\d{1,3}(?![\d,])/)?.[0]?.replace(/\s/g, '').toLowerCase()
    const has = r => String([r.model, r.vehicleLabel].join('|')).replace(/\s/g, '').toLowerCase().includes(said)
    if (said) { if (hits.some(has)) hits = hits.filter(has); else return `🔍 ใบเสนอที่เปิดอยู่เป็น ${String(hits[0].vehicleLabel || hits[0].model || 'รุ่นอื่น').trim()} ไม่ใช่รุ่นที่บอก — ยังไม่ได้ปิดใบเดิม` }
  }
  if (new Set(hits.map(r => String(r.customerName || '').trim())).size > 1) return [`พบหลายราย — พิมพ์ชื่อให้เจาะจงขึ้น (หรือใส่เบอร์)`, ...hits.slice(0, 5).map(r => '• ' + label(r))].join('\n')
  const r = hits[0]
  if (cmd.act === 'show') {
    const acc = (Array.isArray(r.accessories) ? r.accessories : []).filter(a => a && typeof a === 'object')
    const fn = String(r.customerName || cmd.q).trim().split(/\s+/)[0]
    const stl = r.bookingId ? '📝 ทำใบจองแล้ว' : r.status === 'accepted' ? '✅ ลูกค้าตกลงแล้ว — ทำใบจองต่อ' : r.status === 'sent' ? `⏳ ส่งแล้ว รอลูกค้าตอบ · ตอบผล: ใบเสนอ ${fn} ตกลง / ไม่เอา / ยังคิดอยู่` : ''
    return `${label(r)}${stl ? '\n' + stl : ''}${r.status === 'draft' ? `\n📤 ส่งแล้วพิมพ์: ใบเสนอ ${r.customerName || cmd.q} ส่งแล้ว` : ''}` + appPageLine(env, '/crm/quotation?open=' + encodeURIComponent(r.id), 'เปิดใบในแอป') + `${validShareToken(r.shareToken) ? '' : `\n🔗 อยากรู้ว่าลูกค้าเปิดดูไหม พิมพ์: ลิงก์ใบเสนอ ${r.customerName || cmd.q}`}${MSG_SPLIT}💬 ข้อความส่งลูกค้า (กดค้างที่กล่องถัดไป → คัดลอก)${MSG_SPLIT}${quoteText(r, acc)}${validShareToken(r.shareToken) ? `\n\n🔗 เปิดดูใบเสนอในมือถือ / กดจอง-นัดดูรถได้ที่: ${quoteShareUrl(r.shareToken)}` : ''}` // (v1.0.2579) แนบลิงก์ใบเสนอที่มีอยู่
  }
  if (cmd.act === 'sent' && r.status !== 'draft') return `ℹ️ ${label(r)}\nบันทึกว่าส่งแล้วอยู่แล้ว — ลูกค้าตอบแล้วพิมพ์: ใบเสนอ ${r.customerName || cmd.q} ตกลง`
  const now = new Date().toISOString()
  const plus30 = new Date(Date.parse(today + 'T00:00:00Z') + 30 * 864e5).toISOString().slice(0, 10)
  const fields = cmd.act === 'extend' ? { validUntil: plus30, extendedAt: now }
    : cmd.act === 'accept' ? { status: 'accepted', acceptedAt: now, resultVia: 'line' }
    : cmd.act === 'reject' ? { ...quoteRejectPatch(cmd.reason, cmd.note, today), resultVia: 'line' }
      : { status: 'sent', sentDate: today, sentVia: 'LINE' }
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const patch = async (col, id, f) => {
    const q = [...Object.keys(f).map(k => `updateMask.fieldPaths=${k}`), 'currentDocument.exists=true'].join('&')
    const res = await fetch(`${base}/${col}/${encodeURIComponent(id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(f).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
    return !!res?.ok
  }
  // (v1.0.1948) ลูกค้ายังคิดอยู่ → เลื่อนนัดโทรถามผลของใบนี้ไป N วัน (ไม่มีนัด → สร้างให้) · ใบยังเปิดอยู่ตามเดิม
  if (cmd.act === 'think') {
    const due = new Date(Date.parse(today + 'T00:00:00Z') + (cmd.days || 3) * 864e5).toISOString().slice(0, 10)
    const why = `ลูกค้ายังคิดอยู่${cmd.note ? ' (' + cmd.note.slice(0, 80) + ')' : ''} — โทรถามอีกครั้ง`
    const fus = await runQuery(env, accessToken, 'followups', null, null, 5000, ['sourceQuotationId', 'status', 'deleted', 'note'], ['status', 'pending']).catch(() => [])
    const mineFu = (fus || []).filter(f => f && !f.deleted && f.sourceQuotationId === r.id)
    let ok = false
    if (mineFu.length) ok = (await Promise.all(mineFu.map(f => patch('followups', f.id, { dueDate: due, note: why })))).some(Boolean)
    else {
      const fu = { ...(buildQuoteFollowup({ ...r, status: 'draft' }, today) || {}), dueDate: due, note: why }
      const res = await fetch(`${base}/followups`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries({ ...fu, companyId: r.companyId || null, via: 'line' }).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
      ok = !!res?.ok
    }
    if (!ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
    return `🤔 รับทราบ ลูกค้ายังคิดอยู่: ${label(r)}\n📞 ${mineFu.length ? 'เลื่อนนัด' : 'นัด'}โทรถามผลเป็น ${formatThaiDate(due)}${r.status === 'draft' ? `\nℹ️ ใบนี้ยังเป็นร่าง — ส่งแล้วพิมพ์: ใบเสนอ ${r.customerName || cmd.q} ส่งแล้ว` : ''}`
  }
  if (!await patch('quotations', r.id, fields)) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  // ลูกค้าตอบแล้ว (ไม่เอา/ตกลง) → ปิดนัดโทรถามผลของใบนี้ (v1.0.1916: ตกลงด้วย)
  if (cmd.act === 'reject' || cmd.act === 'accept') {
    const fus = await runQuery(env, accessToken, 'followups', null, null, 5000, ['sourceQuotationId', 'status', 'deleted'], ['status', 'pending']).catch(() => [])
    await Promise.all((fus || []).filter(f => f && f.sourceQuotationId === r.id).map(f => patch('followups', f.id, { status: 'done', result: cmd.act === 'accept' ? 'ลูกค้าตกลงตามใบเสนอราคา' : 'ลูกค้าไม่เอา: ' + fields.rejectReason })))
  }
  if (cmd.act === 'reject') {
    // (v1.0.1936) ยังไม่พร้อม/ติดต่อไม่ได้ → นัดถามใหม่ให้เลย (เหมือนในแอป)
    const rc = buildRejectRecall(r, fields.rejectReason, today)
    if (rc) {
      const res = await fetch(`${base}/followups`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries({ ...rc, companyId: r.companyId || null, via: 'line' }).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
      if (res?.ok) return `✅ ปิดใบเสนอราคาแล้ว: ${label(r)}\nเหตุผล: ${fields.rejectReason}\n📅 นัดถามใหม่ให้แล้ว ${formatThaiDate(rc.dueDate)} (${rc.purpose})`
    }
    return `✅ ปิดใบเสนอราคาแล้ว: ${label(r)}\nเหตุผล: ${fields.rejectReason}${cmd.note && fields.rejectReason === 'อื่นๆ' ? ` (${cmd.note.slice(0, 80)})` : ''}\nระบบจะไม่เตือนตามใบนี้อีก${(s => s ? '\n' + s : '')(rejectNextStep(fields.rejectReason, String(r.customerName || cmd.q).trim().split(/\s+/)[0], r.model || ''))}`
  }
  if (cmd.act === 'extend') return `✅ ต่ออายุใบเสนอราคาแล้ว: ${label(r)}\nใช้ได้ถึง ${formatThaiDate(plus30)}`
  if (cmd.act === 'accept') return `🎉 ลูกค้าตกลงแล้ว: ${label(r)}\n📝 ทำใบจองต่อได้ทันที (ดึงข้อมูลจากใบเสนอราคาให้ ไม่ต้องกรอกซ้ำ)${quoteFinHint(r) ? `\n🏦 ผ่อน → ยื่นไฟแนนซ์ต่อเลย พิมพ์: ${quoteFinHint(r)} (ใส่ชื่อธนาคารได้)` : ''}` + appPageLine(env, '/crm/bookings?fromQuote=' + encodeURIComponent(r.id), 'ทำใบจอง')
  // (v1.0.1915) เหมือนปุ่ม 📤 ส่ง LINE ในแอป: นัดโทรถามผลอีก 2 วัน (ขึ้น Follow-up / งานของฉันวันนี้ / 09:00)
  const fu = buildQuoteFollowup(r, today)
  let fuOk = false
  if (fu) {
    const res = await fetch(`${base}/followups`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries({ ...fu, companyId: r.companyId || null, via: 'line' }).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
    fuOk = !!res?.ok
  }
  // (v1.0.2797) ใบเก่ารุ่นเดียวกันของคนนี้ → ปิดนัดโทรถามผล (ตามใบล่าสุดใบเดียว)
  const oldIds = new Set(fuOk ? quotesReplacedBy(r, rows || []).map(x => x.id) : [])
  if (oldIds.size) {
    const fus = await runQuery(env, accessToken, 'followups', null, null, 5000, ['sourceQuotationId', 'status', 'deleted'], ['status', 'pending']).catch(() => [])
    await Promise.all((fus || []).filter(f => f && !f.deleted && oldIds.has(f.sourceQuotationId)).map(f => patch('followups', f.id, { status: 'done', result: 'ส่งใบเสนอราคาใบใหม่แล้ว' })))
  }
  return `✅ บันทึกว่าส่งใบเสนอราคาแล้ว: ${label(r)}${fuOk ? `\n📞 นัดโทรถามผลให้แล้ว ${formatThaiDate(fu.dueDate)}` : ''}\n💬 ลูกค้าตอบแล้วพิมพ์: ใบเสนอ ${r.customerName || cmd.q} ตกลง / ไม่เอา ราคาสูง`
}
// (v1.0.1841) "เลื่อนนัด[ทดลองขับ|โชว์รูม…] <ลูกค้า> <วัน> [เวลา]" / "ยกเลิกนัด[…] <ลูกค้า>" → { act, kind, q, when, time }
// kind '' = หาทั้งนัดทดลองขับและนัดโชว์รูม · เลื่อนโดยไม่บอกเวลา = ใช้เวลาเดิม
export function parseApptChange(t = '') {
  // (v1.0.2005) "เลื่อนวิภาไปพรุ่งนี้" / "วิภาขอเลื่อนเป็นวันเสาร์" / "วิภาขอเลื่อนนัดเป็นพรุ่งนี้ บ่าย 2" → รูปแบบ "เลื่อนนัด วิภา …"
  { const x = String(t).trim()
    const a = x.match(/^เลื่อน(?!นัด)(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ไป|เป็น)\s*(\S.*)$/)
    const b = x.match(/^(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:ขอ)?เลื่อน(?:นัด)?\s*(?:ไป|เป็น)?\s*(\S.*)$/)
    const h = a || b
    // (v1.0.2032) "เลื่อนทดลองขับวิภาไปอาทิตย์" → นัดทดลองขับของวิภา
    const kw = h && h[1].match(/^(ทดลองขับ|ลองขับ|โชว์รูม|ดูรถ)(?:ของ)?(?:คุณ)?(.{2,})$/)
    if (kw && !/ไหม|มั้ย|กี่|ใคร|บ้าง|[?？]/.test(x)) return parseApptChange(`เลื่อนนัด${kw[1]} ${kw[2]} ${h[2]}`)
    if (h && !/^(?:ใคร|ลูกค้า|คน|ที่|มี|ยัง|เขา|เค้า|ผม|ฉัน|หนู|เรา|ขอ|นัด)/.test(h[1]) && !/ไหม|มั้ย|กี่|ใคร|บ้าง|[?？]/.test(x)) return parseApptChange(`เลื่อนนัด ${h[1]} ${h[2]}`) }
  // (v1.0.2032) ไม่เว้นวรรคได้ "ยกเลิกนัดวิภา" / "ยกเลิกทดลองขับวิภา"
  const KW = '(ทดลองขับ|ลองขับ|เทสไดร(?:ฟ|ฟ์|ว์)|test\\s?drive|(?:เข้า)?โชว์รูม|ดูรถ|เข้าร้าน|เซ็นสัญญา|ปิดดีล|คุยไฟแนนซ์|ไฟแนนซ์)'
  const m0 = String(t).trim().match(new RegExp('^(เลื่อน|ยกเลิก|ลบ)\\s*(?:นัด\\s*' + KW + '?|' + KW + ')\\s*(.+)$', 'i'))
  const m = m0 && !/^(?:ไหม|มั้ย|ได้ไหม|ยังไง|กี่)/.test(m0[4]) ? [m0[0], m0[1], m0[2] || m0[3], m0[4]] : null
  if (!m) return null
  const kind = !m[2] ? '' : /^(?:ทดลองขับ|ลองขับ|เทส|test)/i.test(m[2]) ? 'td' : 'show'
  const tok = m[3].trim().replace(/^ของ\s*/, '').split(/\s+/)
  if (m[1] === 'ยกเลิก' || m[1] === 'ลบ') {
    const q = tok.join(' ').replace(/^คุณ\s*/, '').trim()
    return q.length >= 2 ? { act: 'cancel', kind, q: q.slice(0, 40) } : null
  }
  let time = ''
  // (v1.0.2005) เวลาแบบพูดได้ "บ่าย 2" / "10 โมง"
  const tx = extractThaiTime(tok.join(' '))
  if (tx && tx.text.split(/\s+/).length >= 2) { time = tx.time; tok.splice(0, tok.length, ...tx.text.split(/\s+/)); if (tok[tok.length - 1] === 'เวลา') tok.pop() }
  else if (/^\d{1,2}:\d{2}(?:น\.?)?$/.test(tok[tok.length - 1]) && tok.length >= 3) return null
  if (tok.length < 2) return null
  const when = tok.pop()
  if (tok[tok.length - 1] === 'เป็น' || tok[tok.length - 1] === 'ไป') tok.pop()
  const q = tok.join(' ').replace(/^คุณ\s*/, '').trim()
  return q.length >= 2 ? { act: 'move', kind, q: q.slice(0, 40), when, time } : null
}
const APPT_DONE = ['done', 'completed', 'cancelled', 'no_show', 'noshow', 'in_progress', 'arrived']
// เลือกนัดที่ยังไม่ถึงของลูกค้าคนนั้น (ชื่อบางส่วน หรือเบอร์) — ต้องเจอ 1 นัดเท่านั้น
export function pickUpcomingAppt(rows = [], q = '', today = '') {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const qd = String(q).replace(/\D/g, ''), qk = k(q)
  return rows.filter(r => r && !r.deleted && String(r.date || '') >= today && !APPT_DONE.includes(r.status))
    .filter(r => (qd.length >= 9 && String(r.phone || '').replace(/\D/g, '').endsWith(qd.slice(-9))) || (qk.length >= 2 && k(r.customerName || r.custName).includes(qk)))
    .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
}
// (v1.0.2006) ชื่อลูกค้าล้วนๆ (1–2 คำ ไม่มีตัวเลข) ที่ parser ไม่รู้จัก → ค้นลูกค้าของคนพิมพ์ (เจ้าของ: ทุกคน) เจอ = ตอบแบบ "หา"
// (v1.0.2022) ค่างวดของลูกค้าคนนี้: รุ่นที่ลูกค้าสนใจ + ดาวน์/งวดที่พิมพ์ (ไม่พิมพ์ = ค่าเริ่มต้นของหน้าคำนวณ)
export async function linePayForCustomer(env, accessToken, cmd, myName) {
  const [customers, banks, catalog, programs] = await Promise.all([
    runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'monthlyIncome', 'monthlyDebt', 'bookingId', 'deleted']),
    runQuery(env, accessToken, 'finance_banks', null, null, 50, null).then(r => r.filter(b => b && !b.deleted)).catch(() => []),
    lineCatalog(env, accessToken),
    runQuery(env, accessToken, 'sales_programs', null, null, 1000).catch(() => []),
  ])
  const mine = (customers || []).filter(c => c && !c.deleted && (!myName || normSalesName(c.assignedTo) === normSalesName(myName)))
  let hits = matchCustomers(mine, cmd.q)
  if (!hits.length) return ''
  // (v1.0.2880) ชื่อต้นตรงเป๊ะก่อน (เหมือน LAMI) · จองแล้ว = ค่างวดจริงในใบจองขึ้นก่อน
  { const same = hits.filter(c => String(c.firstName || '').trim() === cmd.q); if (same.length) hits = same }
  if (cmd.change) { // (v1.0.2969) คิดต่อจากใบจอง/ใบเสนอล่าสุด
    if (hits.length > 1) return `🔍 ชื่อ "${cmd.q}" มี ${hits.length} คน — พิมพ์ชื่อพร้อมนามสกุลครับ`
    const [bks, qs] = await Promise.all([
      runQuery(env, accessToken, 'bookings', null, null, 5000, ['customerId', 'custName', 'phone', 'status', 'bookingDate', 'price', 'down', 'financeAmount', 'monthly', 'installments', 'interestRate', 'finStatus', 'financeCo', 'sale', 'deleted']).catch(() => []),
      runQuery(env, accessToken, 'quotations', 'createdDate', 'DESCENDING', 1000, ['customerId', 'custName', 'customerName', 'phone', 'status', 'createdDate', 'finalPrice', 'downPayment', 'term', 'rate', 'monthlyPayment', 'payType', 'deleted']).catch(() => []),
    ])
    const r = payChangeAnswer(cmd.change, { name: [hits[0].firstName, hits[0].lastName].filter(Boolean).join(' '), b: latestBookingOf(hits[0], bks), quotes: quotesByCustomer(qs)(hits[0]) })
    return clipLine(r.text + (r.next?.[0] ? `\n👉 ทำใบใหม่ พิมพ์: ${r.next[0]}` : '') + (r.copy ? '\n\n— ข้อความส่งลูกค้า (กดค้างคัดลอก) —\n' + r.copy : ''))
  }
  let real = ''
  if (hits.length === 1 && !cmd.rest) { const bks = await runQuery(env, accessToken, 'bookings', null, null, 5000, ['customerId', 'custName', 'phone', 'status', 'bookingDate', 'price', 'down', 'financeAmount', 'monthly', 'installments', 'interestRate', 'deleted']).catch(() => []); real = actualPayLine(latestBookingOf(hits[0], bks)) }
  const models = [...new Set(hits.map(c => carWanted(c)).filter(Boolean))]
  const name = hits.length === 1 ? greetFirst(`${hits[0].firstName || ''} ${hits[0].lastName || ''}`) || cmd.q : cmd.q
  if (models.length !== 1) return real ? `👤 ${name}\n${real}` : models.length ? `🔍 ชื่อ "${cmd.q}" มีหลายคน (สนใจ ${models.join(', ')}) — พิมพ์รุ่นเอง: ผ่อน ${models[0]} ${cmd.rest || 'ดาวน์ 20%'}` : `🔍 ยังไม่รู้ว่า ${name} สนใจรุ่นไหน — บอกก่อน: ${cmd.q}สนใจ S07 หรือพิมพ์ ผ่อน S07 ${cmd.rest || 'ดาวน์ 20%'}`
  const spec = withRealRates(parsePaySpec(`ผ่อน ${models[0]} ${cmd.rest}`.trim(), catalog), banks, programs, todayBangkok())
  if (!spec) return `🤔 ไม่พบราคารุ่น "${models[0]}" ในแคตตาล็อก — ลองพิมพ์: ผ่อน <รุ่น> ${cmd.rest || 'ดาวน์ 20%'}`
  // (v1.0.2087) มีรายได้ที่บันทึกไว้ → บอกว่าผ่อนไหวไหม (คนเดียวเท่านั้น)
  const pm = carPromo(programs, { car: spec.car, price: spec.discount ? 0 : spec.price, today: todayBangkok() }).text // (v1.0.2942) แคมเปญวันนี้ของรุ่นนี้
  const aff = hits.length === 1 ? affordLine(spec, hits[0].monthlyIncome, hits[0].monthlyDebt) : ''
  return clipLine((real ? `${real}\n\n` : '') + `👤 ${name} (สนใจ ${models[0]})\n` + payAnswer(spec) + (pm ? '\n' + pm : '') + (aff ? '\n' + aff : '') + '\n\n— ข้อความส่งลูกค้า (กดค้างคัดลอก) —\n' + payCustomerText(spec) + appPageLine(env, '/finance/loan-calc', 'คำนวณละเอียดในแอป'))
}

export async function lineBareNameFind(env, accessToken, text, myName) {
  // (v1.0.2021) "วิภาอยู่ขั้นไหน" / "สรุปลูกค้าวิภา" / "วิภาเป็นไงบ้าง" = การ์ดลูกค้าเดียวกัน
  const q = String(text || '').trim()
    .replace(/^(?:สรุป|ข้อมูล|สถานะ|ประวัติ|ดู|เช็ค|เช็ก)\s*(?:ลูกค้า\s*)?|^ลูกค้า\s*(?=คุณ|\S{2})/, '')
    .replace(/\s*(?:อยู่\s*ขั้น\s*ไหน(?:แล้ว)?|ถึงไหนแล้ว|เป็นไง(?:บ้าง)?|เป็นยังไง(?:บ้าง)?|ล่าสุด(?:เป็นไง)?|สถานะ(?:อะไร)?|คุย(?:อะไร)?(?:ไป)?(?:ถึงไหน)?(?:แล้ว)?(?:บ้าง)?|(?:คุย)?ถึงไหนแล้ว)\s*(?:ครับ|ค่ะ|คะ)?\s*[?？]?$/, '')
    .replace(/^คุณ\s*/, '')
  if (!/^[ก-๙A-Za-z.]{2,20}(?:\s+[ก-๙A-Za-z.]{2,25})?$/.test(q) || /ไหม|มั้ย|อะไร|ยังไง|เท่าไหร่|ครับ$|ค่ะ$|ขอบคุณ|สวัสดี|โอเค|ok|รับทราบ|ได้เลย|เรียบร้อย/i.test(q)) return ''
  const [customers, followups] = await Promise.all([
    runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'nickname', 'phone', 'lineId', 'stage', 'assignedTo', 'interestedModel', 'interestedVariant', 'temperature', 'isLost', 'lostReason', 'lastContactAt', 'bookingId', 'deleted']),
    runQuery(env, accessToken, 'followups', null, null, 5000, ['dueDate', 'status', 'customerId', 'deleted'], ['status', 'pending']).catch(() => []),
  ])
  const mine = myName ? customers.filter(c => normSalesName(c.assignedTo) === normSalesName(myName)) : customers
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  // ต้องตรงชื่อจริง/ชื่อเล่น/ชื่อ-สกุล (ไม่ใช่แค่มีคำนี้อยู่ข้างใน) กันคำทั่วไปไปเจอลูกค้า
  const hits = mine.filter(c => c && !c.deleted && [c.firstName, c.nickname, `${c.firstName || ''}${c.lastName || ''}`].some(n => n && k(n) === k(q)))
  if (!hits.length) return ''
  // (v1.0.2039) เจอคนเดียว → โน้ตล่าสุด (รวมที่จดจาก LINE) เหมือน "หา วิภา"
  let notes = ''
  if (hits.length === 1) { const ns = await runQuery(env, accessToken, 'customer_notes', null, null, 50, ['text', 'time', 'staff', 'deleted'], ['customerId', hits[0].id]).catch(() => []); notes = lastNotesText(ns) || '' }
  return findCustomersText(hits, followups, q, todayBangkok()) + (notes ? '\n' + notes : '') + `\n💡 พิมพ์ต่อได้: "${q.split(/\s+/)[0]}ไม่รับสาย" · "นัด${q.split(/\s+/)[0]} พรุ่งนี้ บ่าย 2" · "ออกใบเสนอ ${q.split(/\s+/)[0]} <รุ่น>"`
}

// (v1.0.2005) "เลื่อนนัด วิภา เสาร์นี้" ไม่มีนัดทดลองขับ/โชว์รูม → เลื่อนนัดติดตาม (โทร) ที่ค้างของลูกค้าคนนั้นแทน
export async function lineMoveFollowup(env, accessToken, cmd, myName) {
  const today = todayBangkok()
  const rows = await runQuery(env, accessToken, 'followups', null, null, 5000, ['customerId', 'customerName', 'phone', 'salesperson', 'dueDate', 'time', 'note', 'status', 'deleted'], ['status', 'pending']).catch(() => [])
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const qd = String(cmd.q).replace(/\D/g, ''), qk = k(String(cmd.q).replace(/^คุณ\s*/, ''))
  const hits = (rows || []).filter(f => f && !f.deleted && f.dueDate && (!myName || normSalesName(f.salesperson) === normSalesName(myName)))
    .filter(f => (qd.length >= 9 && String(f.phone || '').replace(/\D/g, '').endsWith(qd.slice(-9))) || (qk.length >= 2 && k(f.customerName).includes(qk)))
  const people = new Set(hits.map(f => f.customerId || k(f.customerName)))
  if (!hits.length) return ''
  if (people.size > 1) return [`พบนัดติดตามของ ${people.size} คน — ใส่ชื่อ-นามสกุลหรือเบอร์ให้ชัดขึ้น`, ...hits.slice(0, 5).map(f => `• 📞 ${f.customerName || '-'} · ${formatThaiDate(String(f.dueDate).slice(0, 10))}`)].join('\n')
  const f = hits.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0]
  const due = parseThaiDue(cmd.when, today)
  if (!due) return `⚠️ ไม่เข้าใจวันนัด "${cmd.when}" — เช่น เลื่อนนัด สมชาย เสาร์นี้ บ่าย 2`
  if (due < today) return '⚠️ วันนัดผ่านไปแล้ว ลองใหม่อีกครั้งครับ'
  const was = String(f.dueDate).slice(0, 10)
  const fields = { dueDate: due, ...(cmd.time ? { time: cmd.time } : {}), note: `${f.note ? f.note + ' · ' : ''}เลื่อนจาก ${formatThaiDate(was)} (LINE)`.slice(0, 300), updatedAt: new Date().toISOString() }
  const q = [...Object.keys(fields).map(x => `updateMask.fieldPaths=${x}`), 'currentDocument.exists=true'].join('&')
  const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/followups/${encodeURIComponent(f.id)}?${q}`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([x, v]) => [x, x === 'updatedAt' ? { timestampValue: v } : { stringValue: String(v) }])) }),
  }).catch(() => null)
  return res?.ok ? `📅 เลื่อนนัดติดตามแล้ว: 📞 ${f.customerName || '-'}\n${formatThaiDate(was)}${f.time ? ' ' + f.time : ''} → ${formatThaiDate(due)}${cmd.time ? ' ' + cmd.time : ''}` : '⚠️ เลื่อนนัดไม่สำเร็จ ลองใหม่ หรือแก้ในแอป'
}
export async function lineChangeAppt(env, accessToken, cmd, myName) {
  const today = todayBangkok()
  const cols = cmd.kind === 'td' ? ['test_drives'] : cmd.kind === 'show' ? ['appointments'] : ['test_drives', 'appointments']
  const got = await Promise.all(cols.map(col => runQuery(env, accessToken, col, 'date', 'DESCENDING', 500, ['date', 'time', 'status', 'customerName', 'custName', 'phone', 'staff', 'salesperson', 'purpose', 'deleted', 'shareToken', 'model']).then(rs => (rs || []).map(r => ({ ...r, _col: col }))).catch(() => [])))
  const all = got.flat()
  const mineOnly = rs => myName ? rs.filter(r => normSalesName(r._col === 'appointments' ? r.salesperson : r.staff) === normSalesName(myName)) : rs
  const hits = pickUpcomingAppt(mineOnly(all), cmd.q, today)
  const label = r => `${r._col === 'appointments' ? '🏬 นัดโชว์รูม' : '🚙 ทดลองขับ'} ${r.customerName || r.custName || '-'} · ${formatThaiDate(r.date)}${r.time ? ' ' + r.time : ''}`
  if (!hits.length && !cmd.kind && cmd.act === 'move') { const fu = await lineMoveFollowup(env, accessToken, cmd, myName); if (fu) return fu }
  if (!hits.length) return `🔍 ไม่พบนัดที่ยังไม่ถึงของ "${cmd.q}"${myName ? ' (ค้นเฉพาะนัดของคุณ)' : ''}`
  if (hits.length > 1) return [`พบ ${hits.length} นัด — พิมพ์ให้เจาะจงขึ้น (เช่นใส่เบอร์ หรือ เลื่อนนัดทดลองขับ / เลื่อนนัดโชว์รูม)`, ...hits.slice(0, 5).map(r => '• ' + label(r))].join('\n')
  const r = hits[0]
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const patch = async fields => {
    const q = [...Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`), 'currentDocument.exists=true'].join('&')
    const res = await fetch(`${base}/${r._col}/${encodeURIComponent(r.id)}?${q}`, { method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, x]) => [k, toFsValue(x)])) }) }).catch(() => null)
    return !!res?.ok
  }
  const nowIso = new Date().toISOString()
  if (cmd.act === 'cancel') {
    return await patch({ status: 'cancelled', cancelledAt: nowIso, cancelledVia: 'line' }) ? `🚫 ยกเลิกนัดแล้ว: ${label(r)}` : '⚠️ ยกเลิกนัดไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  }
  const due = parseThaiDue(cmd.when, today)
  if (!due) return `⚠️ ไม่เข้าใจวันนัด "${cmd.when}" — เช่น เลื่อนนัด สมชาย มะรืน 15:00`
  if (due < today) return '⚠️ วันนัดผ่านไปแล้ว ลองใหม่อีกครั้งครับ'
  const time = cmd.time || r.time || '10:00'
  const owner = x => x._col === 'appointments' ? x.salesperson : x.staff
  // ทดลองขับ: ห้ามซ้อนทั้งร้าน · นัดโชว์รูม: ห้ามซ้อนเฉพาะเซลส์คนเดียวกัน (กติกาเดียวกับตอนลงนัด)
  const clash = all.find(x => x._col === r._col && x.id !== r.id && !x.deleted && x.date === due && x.time === time && !APPT_DONE.includes(x.status) && (r._col !== 'appointments' || normSalesName(owner(x)) === normSalesName(owner(r))))
  if (clash) return `❗ ${formatThaiDate(due)} ${time} มีนัดของ ${clashWho(clash, !myName || normSalesName(owner(clash)) === normSalesName(myName))} อยู่แล้ว — เลือกเวลาอื่นครับ`
  const was = `${formatThaiDate(r.date)}${r.time ? ' ' + r.time : ''}`
  // (v1.0.1890) + ข้อความยืนยันวันเวลาใหม่ แยกกล่องให้คัดลอกส่งลูกค้า
  const confirm = (r._col === 'appointments' ? showroomApptText : testDriveApptText)({ ...r, date: due, time }, today) + (validShareToken(r.shareToken) ? tdLinkLine(tdShareUrl(r.shareToken)) : '') // (v1.0.2617) + ลิงก์นัด
  // (v1.0.2450) วันใหม่ตรงวันหยุด/โชว์รูมปิด → บอกด้วย
  const hn = holidayNoteFor(await runQuery(env, accessToken, 'holidays', null, null, 500, ['date', 'name', 'type', 'showroomOpen', 'deleted']).catch(() => []), due)
  return await patch({ date: due, time, rescheduledAt: nowIso, rescheduledVia: 'line', custConfirmedAt: '' }) ? `📅 เลื่อนนัดแล้ว: ${r._col === 'appointments' ? '🏬' : '🚙'} ${r.customerName || r.custName || '-'}\n${was} → ${formatThaiDate(due)} ${time} น.${hn ? `\n${hn}` : ''}${MSG_SPLIT}💬 ข้อความแจ้งลูกค้า (กดค้างที่กล่องถัดไป → คัดลอก → ส่ง)${MSG_SPLIT}${confirm}` : '⚠️ เลื่อนนัดไม่สำเร็จ ลองใหม่อีกครั้งครับ'
}
// (v1.0.1832) "นัดทดลองขับ <ลูกค้า> <วัน> [เวลา]" → { q, when, time }
export function parseTdBooking(t = '') {
  // (v1.0.1833) + นัดเข้าโชว์รูม/ดูรถ/เซ็นสัญญา/คุยไฟแนนซ์ → appointments (kind 'show' + purpose ตามหน้า นัดหมายโชว์รูม)
  const m = String(t).trim().match(/^นัด(ทดลองขับ|ลองขับ|เทสไดร(?:ฟ|ฟ์|ว์)|test\s?drive|(?:เข้า)?โชว์รูม|ดูรถ|เข้าร้าน|เซ็นสัญญา|ปิดดีล|คุยไฟแนนซ์|ไฟแนนซ์)\s+(.+)$/i)
  if (!m) return null
  const kw = m[1]
  const kind = /^(?:ทดลองขับ|ลองขับ|เทส|test)/i.test(kw) ? 'td' : 'show'
  const purpose = kind === 'td' ? '' : /เซ็นสัญญา|ปิดดีล/.test(kw) ? 'ปิดดีล / เซ็นสัญญา' : /ไฟแนนซ์/.test(kw) ? 'พูดคุยไฟแนนซ์' : 'ดูรถ / สอบถาม'
  let time = '10:00'
  let body = m[2].trim()
  // (v1.0.1996) เวลาแบบพูด "บ่าย 2" / "10 โมง" / "14:00" (เดิมรับเฉพาะ 14:00 ท้ายข้อความ)
  const tx = extractThaiTime(body)
  if (tx && tx.text.split(/\s+/).length >= 2) { time = tx.time; body = tx.text.replace(/\s*เวลา$/, '') }
  else if (/(?:^|\s)(\d{1,2}):(\d{2})\s*(?:น\.?)?$/.test(body) && body.split(/\s+/).length >= 3) return null // 25:00 ฯลฯ
  // (v1.0.2877) บอกรุ่นมาด้วย "วิภา S07 พรุ่งนี้" / "วิภา พรุ่งนี้ S07" → แยกรุ่นออกจากชื่อ
  let model = ''
  { const mm = /^(?:คุณ\s*)?[ก-๙0]/.test(body) && body.match(/\s([A-Za-z][A-Za-z0-9+-]*(?:\s[A-Za-z0-9+-]{1,6})?)(?=\s|$)/)
    if (mm) { model = mm[1]; body = body.replace(mm[0], '').replace(/\s+/g, ' ').trim() } }
  let place = '' // (v1.0.2913) "… ที่บ้าน เสาร์ 10 โมง" = สถานที่ ไม่ใช่นามสกุล
  { const pm = body.match(/\s(ที่(?:บ้าน|ทำงาน|ออฟฟิศ|บริษัท|คอนโด)\S{0,20}|นอกสถานที่)(?=\s|$)/); if (pm) { place = pm[1]; body = body.replace(pm[0], '').trim() } }
  const tok = body.split(/\s+/)
  if (tok.length < 2) return null
  const when = tok.pop()
  const q = tok.join(' ').replace(/^คุณ\s*/, '').trim()
  if (/^(?:ทด(?:ลอง)?|ลอง|ขับ|ทดลองขับ|ลองขับ|เข้า|ดู|ดูรถ|เทส|รถ|ร้าน|โชว์รูม|เข้าโชว์รูม|ลูกค้า|ใคร)$/.test(q)) return null // (v1.0.3171) "นัดทดลองขับสัปดาห์หน้า" = ถามรายการ ไม่ใช่ชื่อลูกค้า "ทด"
  return q.length >= 2 ? { q: q.slice(0, 40), when, time, ...(model ? { model } : {}), ...(place ? { place } : {}), ...(kind === 'show' ? { kind, purpose } : {}) } : null
}
export function pickTouchTarget(customers, q) {
  const list = matchCustomers(customers, q)
  if (list.length === 1) return { customer: list[0] }
  // (v1.0.2867) "นิด" เจอทั้ง นิด / นิดา / วนิดา แต่ชื่อต้นตรงเป๊ะมีคนเดียว → คนนั้น (คำตอบบอกชื่อเต็มทุกครั้ง)
  const exact = list.filter(c => String(c.firstName || '').trim() === String(q || '').trim())
  if (exact.length === 1) return { customer: exact[0] }
  if (!list.length) return { reply: `🔍 ไม่พบลูกค้า "${q}" (ค้นเฉพาะลูกค้าที่คุณดูแล)` }
  return { reply: [`พบ ${list.length} ราย — พิมพ์ให้เจาะจงขึ้น เช่น "โทรแล้ว 0812345678"`, ...list.slice(0, 5).map(c => `• ${custFullName(c)} · 📱 ${c.phone || '-'}`)].join('\n') }
}
// แก้เฉพาะ field ที่ระบุ (updateMask) และต้องมีเอกสารอยู่แล้ว (currentDocument.exists) — ห้าม PATCH ทั้งเอกสาร
// เพราะจะลบ field อื่นของลูกค้าทิ้งหมด / firstContactAt ใส่เฉพาะครั้งแรก (ใช้วัดความเร็วติดต่อ Lead ในแอป)
export function customerContactPatch(customer, nowIso) {
  const fields = { lastContactAt: { stringValue: nowIso }, updatedAt: { timestampValue: nowIso } }
  if (!customer.firstContactAt) fields.firstContactAt = { stringValue: nowIso }
  const mask = Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`).join('&')
  return { query: `${mask}&currentDocument.exists=true`, body: { fields } }
}
// เสียดีล: แก้เฉพาะ isLost/lostReason/lostAt (รูปแบบเดียวกับปุ่มในแอป — lostAt เป็นข้อความ ISO)
export function customerLostPatch(reason, nowIso) {
  const fields = { isLost: { booleanValue: true }, lostReason: { stringValue: String(reason || '').trim() }, lostAt: { stringValue: nowIso }, updatedAt: { timestampValue: nowIso } }
  const mask = Object.keys(fields).map(f => `updateMask.fieldPaths=${f}`).join('&')
  return { query: `${mask}&currentDocument.exists=true`, body: { fields } }
}
async function patchCustomerContact(env, accessToken, customer, nowIso) {
  const { query, body } = customerContactPatch(customer, nowIso)
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/customers/${encodeURIComponent(customer.id)}?${query}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return res.ok
  } catch { return false }
}
// วันนัดจากคำที่เซลส์พิมพ์ → 'YYYY-MM-DD' (null = ไม่เข้าใจ): วันนี้/พรุ่งนี้/มะรืน, "3วัน"/"+3", "28/10", "28/10/69" (พ.ศ. 2 หลัก),
// "28/10/2569" หรือ "28/10/2026" — วัน/เดือนที่ไม่ระบุปีและผ่านไปแล้วปีนี้ = ปีหน้า
export function parseThaiDue(token, today) {
  const t = String(token || '').trim()
  const [ty, tm, td] = today.split('-').map(Number)
  const plus = n => new Date(Date.UTC(ty, tm - 1, td + n)).toISOString().slice(0, 10)
  if (t === 'วันนี้') return today
  if (t === 'พรุ่งนี้') return plus(1)
  if (/^มะรืน(?:นี้)?$/.test(t)) return plus(2)
  const n = t.match(/^\+?(\d{1,3})\s*วัน$/) || t.match(/^\+(\d{1,3})$/)
  if (n) return plus(Number(n[1]))
  // (v1.0.2003) "เสาร์นี้" / "วันจันทร์" / "ศุกร์หน้า" (= ศุกร์ของสัปดาห์หน้า จันทร์–อาทิตย์) / "สัปดาห์หน้า" / "สิ้นเดือน"
  if (/^(?:สัปดาห์|อาทิตย์|วีค)หน้า$/.test(t)) return plus(7)
  if (/^(?:หลังปีใหม่|ปีหน้า)$/.test(t)) return afterNewYear(today) // (v1.0.2881)
  if (/^เดือนหน้า$/.test(t)) return plus(30) // (v1.0.2879) เท่ากับในแอป
  if (/^ต้นเดือนหน้า$/.test(t)) return new Date(Date.UTC(ty, tm, 1)).toISOString().slice(0, 10)
  if (/^(?:สิ้น|ปลาย)เดือน(?:นี้)?$/.test(t)) return new Date(Date.UTC(ty, tm, 0)).toISOString().slice(0, 10)
  const wd = t.match(/^(?:วัน)?(อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัส(?:บดี)?|ศุกร์|เสาร์)(นี้|หน้า)?$/)
  if (wd) {
    const want = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'].findIndex(x => wd[1].startsWith(x))
    const dow = new Date(Date.UTC(ty, tm - 1, td)).getUTCDay()
    if (wd[2] === 'หน้า') return plus(7 - ((dow + 6) % 7) + ((want + 6) % 7))
    return plus(((want - dow + 7) % 7) || 7)
  }
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/)
  if (!m) return null
  const d = Number(m[1]), mo = Number(m[2])
  let y = ty
  if (m[3]) {
    y = Number(m[3])
    if (m[3].length === 2) y = y >= 50 ? 2500 + y - 543 : 2000 + y
    else if (y > 2400) y -= 543
  }
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null // เช่น 31/02
  let out = dt.toISOString().slice(0, 10)
  if (!m[3] && out < today) out = new Date(Date.UTC(y + 1, mo - 1, d)).toISOString().slice(0, 10)
  return out
}
export function buildPlannedFollowupFields(customer, { dueDate, salesperson, now, time = '' }) {
  const str = v => ({ stringValue: String(v ?? '') })
  return {
    customerId: str(customer.id), customerName: str(custFullName(customer)), phone: str(customer.phone), vehicleModel: str(customer.interestedModel),
    salesperson: str(salesperson), type: str('call'), purpose: str('ทั่วไป'), note: str('นัดผ่าน LINE'),
    dueDate: str(dueDate), status: str('pending'), result: str(''),
    ...(time ? { time: str(time) } : {}),
    companyId: customer.companyId ? str(customer.companyId) : { nullValue: null },
    createdAt: { timestampValue: now }, updatedAt: { timestampValue: now },
  }
}
export function findCustomersText(customers, followups, q, today, bookings = []) {
  const bkById = new Map((bookings || []).filter(b => b && b.id && !b.deleted).map(b => [b.id, b]))
  // (v1.0.1617) "หา BK-1028" → หาจากเลขใบจองก่อน (ตัดขีด/ช่องว่าง ไม่สนตัวพิมพ์)
  const sqNo = v => String(v || '').toUpperCase().replace(/[\s\-_/]/g, '')
  const byNo = sqNo(q).length >= 5 ? (bookings || []).filter(b => b && !b.deleted && sqNo(b.bookingNo) === sqNo(q)) : []
  const noHit = byNo.length ? customers.filter(c => c && !c.deleted && byNo.some(b => b.id === c.bookingId)) : []
  const list = noHit.length ? noHit : matchCustomers(customers, q)
  if (!list.length) return `🔍 ไม่พบลูกค้า "${q}"`
  const next = id => (followups || []).filter(f => f && !f.deleted && f.status === 'pending' && f.customerId === id && f.dueDate)
    .map(f => String(f.dueDate).slice(0, 10)).sort()[0]
  const lines = list.slice(0, 5).map(c => {
    const n = next(c.id)
    const temp = { hot: ' 🔴 Hot', warm: ' 🟡 Warm', cold: ' 🔵 Cold' }[c.temperature] || ''
    return [`👤 ${[c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ'}${c.isLost ? ` (เสียดีล${c.lostReason ? `: ${lostReasonHead(c.lostReason)}` : ''})` : temp} · ${CUST_STAGE[c.stage] || c.stage || '-'}`,
      `   📱 ${c.phone || '-'}${c.interestedModel ? ` · 🚗 ${c.interestedModel}` : ''}`,
      `   ผู้ดูแล: ${String(c.assignedTo || '').trim() || '⚠️ ยังไม่มี'}${n ? ` · นัดถัดไป ${n < today ? `⚠️ เลยกำหนด (${formatThaiDate(n)})` : formatThaiDate(n)}` : ''}`,
      /^\d{4}-\d{2}-\d{2}$/.test(toBangkokDate(c.lastContactAt)) ? `   ติดต่อล่าสุด: ${formatThaiDate(toBangkokDate(c.lastContactAt))}` : null,
      ...bookingLinesFor(bkById.get(c.bookingId), bookings, today)].filter(Boolean).join('\n')
  })
  const like = noHit.length ? [] : (customers || []).filter(c => c && !c.deleted && !list.includes(c) && String(c.firstName || '').toLowerCase().includes(String(q).trim().toLowerCase()))
  return [`🔍 พบ ${list.length} ราย${list.length > 5 ? ' (แสดง 5 รายแรก)' : ''}`, ...lines, like.length ? `👥 ชื่อคล้ายกัน: ${like.slice(0, 5).map(custFullName).join(', ')}${like.length > 5 ? ` +${like.length - 5}` : ''}` : ''].filter(Boolean).join('\n')
}
// (v1.0.1583) "หา ชื่อ" ใน LINE: ใบจองของลูกค้าคนนั้นถึงขั้นไหนแล้ว + ขั้นเตรียมส่งมอบ/งานหลังส่งมอบที่ยังขาด
function bookingLinesFor(b, bookings, today) {
  if (!b) return []
  const out = [`   📝 ใบจอง${b.bookingNo ? ' ' + b.bookingNo : ''}: ${b.status || '-'}`]
  if (b.status !== 'ส่งมอบแล้ว') { const j = bookingJourneyLine(b, bookings); if (j) out.push('   ' + j) }
  { const fl = b.status !== 'ส่งมอบแล้ว' ? bookingFinanceLine(b) : ''; if (fl) out.push('   ' + fl) }
  const p = prepBriefLine(b, bookings, today)
  if (p) out.push('   ' + p)
  // (v1.0.1772) สถานะประสานงาน: แจ้งฝ่ายไหน รับเรื่องหรือยัง
  const h = b.lastHandoff
  if (h?.at && b.status !== 'ส่งมอบแล้ว') {
    const d = CC_DEPTS[h.dept]?.label || h.dept || ''
    const when = (t => isNaN(t) ? '' : new Date(t + 7 * 3600000).toISOString().replace(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}).*$/, (_, y, m, dd, hm) => `${dd}/${m} ${hm}`))(Date.parse(h.at))
    out.push(`   ${b.ccUrgent ? '🔥 ' : ''}📣 แจ้งฝ่าย${d} ${when}${h.by ? ' โดย ' + h.by : ''} · ${h.ackAt ? `✋ รับแล้ว${h.ackBy ? ' (' + h.ackBy + ')' : ''}${h.ackNote ? ' 💬 ' + h.ackNote : ''}` : `⏳ ยังไม่มีคนรับ — พิมพ์ "รับ ${b.bookingNo || ''}"`}`)
  } else if (b.ccUrgent && b.status !== 'ส่งมอบแล้ว') out.push('   🔥 งานด่วน')
  return out
}
// (v1.0.1724) ✋ รับเรื่องจาก LINE: หาใบจองจากเลข → เขียน lastHandoff/handoffLog → แจ้งกลับคนที่แจ้ง (ในแอป + LINE ถ้าลงทะเบียน)
async function lineAckHandoff(env, accessToken, bookingNo, byName, note = '') {
  const rows = await runQuery(env, accessToken, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'salesName', 'lastHandoff', 'handoffLog', 'deleted'])
  const b = rows.find(x => x && !x.deleted && sameBookingNo(x.bookingNo, bookingNo))
  if (!b) return `🔍 ไม่พบใบจอง ${bookingNo}`
  const nowIso = new Date().toISOString()
  const plan = ackPlan(b, byName, nowIso, note)
  if (!plan.lastHandoff) return plan.reply
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const fields = { lastHandoff: toFsValue(plan.lastHandoff), handoffLog: toFsValue(plan.handoffLog) }
  const res = await fetch(`${base}/bookings/${encodeURIComponent(b.id)}?updateMask.fieldPaths=lastHandoff&updateMask.fieldPaths=handoffLog&currentDocument.exists=true`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }),
  })
  if (!res.ok) return '⚠️ บันทึกรับเรื่องไม่สำเร็จ ลองใหม่อีกครั้ง หรือกด ✋ ในแอป'
  // แจ้งกลับ: ในแอปถึงคนที่แจ้ง (byUid) · LINE ถึงคนที่แจ้งและเซลส์เจ้าของใบ (ถ้าลงทะเบียน LINE แล้ว) — พลาดได้ ไม่กระทบการรับเรื่อง
  try {
    const h = b.lastHandoff || {}
    if (h.byUid) {
      const writes = notificationWrites(env.FIREBASE_PROJECT_ID, [h.byUid], { type: 'handoff', ...plan.notice }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20))
      await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) })
    }
    if (env.LINE_CHANNEL_ACCESS_TOKEN) {
      const want = new Set([h.by, b.salesName].map(notifyNorm).filter(Boolean))
      want.delete(notifyNorm(byName))
      const targets = await runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
      const url = String(env.ALLOWED_ORIGIN || '').split(',')[0].trim().replace(/\/$/, '')
      const text = [plan.notice.title, plan.notice.body, url ? '👉 ' + url + plan.notice.link : ''].filter(Boolean).join('\n')
      const sent = new Set()
      for (const t of targets) if (t?.userId && !sent.has(t.userId) && want.has(notifyNorm(t.name))) { sent.add(t.userId); await pushLine(env, t.userId, text).catch(() => null) }
    }
  } catch {}
  return plan.reply
}

// (v1.0.1795) 📢 ประกาศจาก LINE — เจ้าของ หรือผู้ใช้ตำแหน่งผู้จัดการ/แอดมิน (จับจากชื่อที่ลงทะเบียน LINE)
export async function lineAnnounce(env, accessToken, cmd, { isOwner = false, name = '' } = {}) {
  const [users, staff, targets] = await Promise.all([
    runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
    env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
  ])
  const meU = name ? (users || []).find(x => x && userNames(x, staff).includes(notifyNorm(name))) : null
  if (!isOwner && !['manager', 'admin', 'owner'].includes(meU?.role)) return '🔒 ประกาศได้เฉพาะเจ้าของและผู้จัดการ'
  const msg = announceMessage(cmd.dept, cmd.note, isOwner ? 'เจ้าของ' : name)
  const uids = notifyTargets(users, staff, { roles: msg.roles, names: msg.names }, meU?.id || '')
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const nowIso = new Date().toISOString()
  if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'announce', title: msg.title, body: msg.body, link: msg.link }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) })
  let lineN = 0, low = false
  if (env.LINE_CHANNEL_ACCESS_TOKEN) {
    low = quotaReserved(await fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN).catch(() => null))
    if (!low) for (const to of handoffLineTargets(uids, users, staff, targets, msg.names)) { await pushLine(env, to, [msg.title, msg.body].join('\n')).catch(() => null); lineN++ }
  }
  const who = CC_DEPTS[cmd.dept] ? 'ฝ่าย' + CC_DEPTS[cmd.dept].label : 'ทุกคน'
  return uids.length || lineN ? `📢 ส่งประกาศถึง${who}แล้ว — ในแอป ${uids.length} คน${env.LINE_CHANNEL_ACCESS_TOKEN ? ` · LINE ${lineN} คน${low ? ' (โควตา LINE ใกล้หมด ส่งเฉพาะในแอป)' : ''}` : ''}` : `ℹ️ ยังไม่มีผู้รับใน${who} — ตั้งชื่อผู้รับผิดชอบที่ ⚙️ ตั้งค่าฝ่าย ในศูนย์บัญชาการ`
}

// (v1.0.1791) อนุมัติ/ไม่อนุมัติส่วนลดจาก LINE (เจ้าของ) — แก้เฉพาะ status/approver แล้วแจ้งเซลส์ที่ขอ (ในแอป + LINE)
async function lineDecideDiscount(env, accessToken, code, ok) {
  const rows = await runQuery(env, accessToken, 'price_negotiations', null, null, 500, ['customer', 'model', 'discount', 'discPct', 'offerPrice', 'listPrice', 'status', 'sales', 'salesUid', 'date', 'deleted'])
  const n = findByDiscCode(rows, code)
  if (!n) return ''
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const status = ok ? 'approved' : 'rejected', approver = 'เจ้าของ (LINE)'
  const res = await fetch(`${base}/price_negotiations/${encodeURIComponent(n.id)}?updateMask.fieldPaths=status&updateMask.fieldPaths=approver&currentDocument.exists=true`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { status: toFsValue(status), approver: toFsValue(approver) } }),
  })
  if (!res.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่ หรืออนุมัติในแอป'
  const msg = discountNotice({ ...n, status, approver })
  try {
    const nowIso = new Date().toISOString()
    const [users, staff, targets] = await Promise.all([
      runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
      runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
      env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
    ])
    const uids = [...new Set([...(msg.uids || []), ...notifyTargets(users, staff, { roles: [], names: msg.names }, '')])]
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'approval', title: msg.title, body: msg.body, link: msg.link }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) })
    if (env.LINE_CHANNEL_ACCESS_TOKEN) for (const to of handoffLineTargets(uids, users, staff, targets, msg.names)) await pushLine(env, to, [msg.title, msg.body].join('\n')).catch(() => null)
  } catch {}
  return `${ok ? '✅ อนุมัติ' : '❌ ไม่อนุมัติ'}ส่วนลด ${n.customer || ''} ฿${(Number(n.discount) || 0).toLocaleString('en-US')} แล้ว — แจ้ง${n.sales ? ' ' + n.sales : 'เซลส์'}ให้แล้ว`
}

// (v1.0.1792) อนุมัติ/ไม่อนุมัติใบลาจาก LINE (เจ้าของ) — แจ้งพนักงานคนนั้น (ในแอป + LINE)
async function lineDecideLeave(env, accessToken, code, ok) {
  const rows = await runQuery(env, accessToken, 'leave_requests', null, null, 1000, ['staff', 'type', 'from', 'to', 'days', 'status', 'byUid', 'deleted'])
  const list = rows.filter(l => l && !l.deleted && l.status === 'pending' && leaveCode(l.id) === code)
  if (list.length !== 1) return ''
  const l = list[0]
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const status = ok ? 'approved' : 'rejected', approvedBy = 'เจ้าของ (LINE)'
  const res = await fetch(`${base}/leave_requests/${encodeURIComponent(l.id)}?updateMask.fieldPaths=status&updateMask.fieldPaths=approvedBy&currentDocument.exists=true`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { status: toFsValue(status), approvedBy: toFsValue(ok ? approvedBy : null) } }),
  })
  if (!res.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่ หรืออนุมัติในแอป'
  const msg = leaveNotice({ ...l, status, approvedBy })
  try {
    const nowIso = new Date().toISOString()
    const [users, staff, targets] = await Promise.all([
      runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
      runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
      env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
    ])
    const uids = [...new Set([...(msg.uids || []), ...notifyTargets(users, staff, { roles: [], names: msg.names }, '')])]
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'hr', title: msg.title, body: msg.body, link: msg.link }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) })
    if (env.LINE_CHANNEL_ACCESS_TOKEN) for (const to of handoffLineTargets(uids, users, staff, targets, msg.names)) await pushLine(env, to, [msg.title, msg.body].join('\n')).catch(() => null)
  } catch {}
  return `${ok ? '✅ อนุมัติ' : '❌ ไม่อนุมัติ'}การลาของ ${l.staff || 'พนักงาน'} แล้ว — แจ้งให้แล้ว`
}

// (v1.0.1802) อนุมัติ/ไม่อนุมัติเรื่องอื่น (คืนเงิน/OT/เบิกเงิน/เบิกค่าใช้จ่าย/ขออนุมัติค่าใช้จ่าย/เงินสดย่อย) จาก LINE ด้วยรหัสสั้น
// ในแอปการอนุมัติของทุกหน้านี้ = เปลี่ยน status (+ approvedBy) เท่านั้น — ทำแบบเดียวกัน แล้วแจ้งคนยื่น (ในแอป + LINE)
export async function lineDecideOther(env, accessToken, code, ok) {
  const keys = Object.keys(APPROVAL_DETAIL)
  const srcs = keys.map(k => APPROVAL_SOURCES.find(s => s.key === k)).filter(Boolean)
  const got = await Promise.all(srcs.map(src => runQuery(env, accessToken, src.col, null, null, 500, [...APPROVAL_DETAIL[src.key].fields, 'status', 'deleted']).catch(() => [])))
  const hits = findApprovalByCode(Object.fromEntries(srcs.map((src, i) => [src.key, got[i]])), code)
  if (hits.length !== 1) return hits.length > 1 ? `⚠️ รหัส ${code} ซ้ำกันหลายรายการ — อนุมัติในแอปแทนนะครับ` : ''
  const { key, doc } = hits[0]
  const col = srcs.find(s => s.key === key).col
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  // (v1.0.2753) คำขอให้บันทึกแทน (LAMI จำ/ผลไฟแนนซ์/รถเทิร์น): เขียนข้อมูลจริงก่อน แล้วค่อยปิดคำขอ
  if (key === 'mgr' && ok) {
    const nowTs = new Date().toISOString()
    const must = r => { if (!r) throw new Error('write'); return r }
    let out
    try {
      out = await performHandoff(doc, {
        finBooking: async (id, st) => {
          const apps = await runQuery(env, accessToken, 'finance_applications', null, null, 2000, ['customerId', 'custName', 'phone', 'status', 'bank', 'bookingId', 'deleted']).catch(() => [])
          const app = apps.find(a => a.id === id)
          return app ? lineFinBooking(env, accessToken, st, app, { apps, runQuery, today: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10), now: nowTs }) : null
        },
        // อ่านไม่ได้ชั่วคราว ≠ ไม่มีรายการ → โยน error ให้คำขอยังค้างอยู่
        load: async (c, id) => {
          const res2 = await fetch(`${base}/${c}/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${accessToken}` } })
          if (res2.status === 404) return null
          if (!res2.ok) throw new Error('read')
          return { id, ...Object.fromEntries(Object.entries((await res2.json()).fields || {}).map(([k, v]) => [k, decodeFsValue(v)])) }
        },
        update: async (c, id, data) => {
          const ok2 = must(await fsPatch(env, accessToken, c, id, data, nowTs))
          // (v1.0.2763) ลบความรู้ → เอาออกจากดัชนีที่ LAMI ใช้ค้นด้วย (ในแอป updateDocData ทำให้เอง)
          if (c === 'kb_articles' && data.deleted) await fetch(`${base}/rag_chunks/kb_articles_${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } }).catch(() => {})
          return ok2
        },
        create: async (c, data) => { const id = must(await fsCreate(env, accessToken, c, data, nowTs)); if (c === 'kb_articles') await indexKb(env, accessToken, id, data.title, data.content, nowTs, data.validTo || '').catch(() => {}); return id },
      })
    } catch { return '⚠️ บันทึกไม่สำเร็จ ลองใหม่ หรือยืนยันในแอปที่ศูนย์บัญชาการ' }
    if (!out.done) { await fsPatch(env, accessToken, col, doc.id, { status: 'cancelled', approvedBy: 'เจ้าของ (LINE)' }, nowTs); return out.line }
  }
  const status = ok ? 'approved' : 'rejected', by = 'เจ้าของ (LINE)'
  const res = await fetch(`${base}/${col}/${encodeURIComponent(doc.id)}?updateMask.fieldPaths=status&updateMask.fieldPaths=approvedBy&currentDocument.exists=true`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { status: toFsValue(status), approvedBy: toFsValue(by) } }),
  })
  if (!res.ok) return '⚠️ บันทึกไม่สำเร็จ ลองใหม่ หรืออนุมัติในแอป'
  const msg = approvalResultNotice(key, doc, ok, by)
  try {
    const nowIso = new Date().toISOString()
    const [users, staff, targets] = await Promise.all([
      runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
      runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
      env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
    ])
    const uids = [...new Set([...(msg.uids || []), ...notifyTargets(users, staff, { roles: [], names: msg.names }, '')])]
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: msg.type, title: msg.title, body: msg.body, link: msg.link }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) })
    if (env.LINE_CHANNEL_ACCESS_TOKEN) for (const to of handoffLineTargets(uids, users, staff, targets, msg.names)) await pushLine(env, to, [msg.title, msg.body].filter(Boolean).join('\n')).catch(() => null)
  } catch {}
  return `${msg.title} แล้ว${msg.names.length ? ' — แจ้งให้แล้ว' : ''}`
}

// (v1.0.1839) ถอนคำขอของตัวเองที่ยังรออนุมัติ: ชื่อ LINE + ชื่อเล่น/ชื่อจริงในทะเบียนพนักงาน ต้องตรงคนยื่น
export async function lineCancelRequest(env, accessToken, code, myName) {
  const [got, staff] = await Promise.all([
    Promise.all(APPROVAL_SOURCES.map(src => runQuery(env, accessToken, src.col, null, null, 500, src.key === 'discount' ? ['customer', 'model', 'discount', 'status', 'sales', 'deleted'] : src.key === 'leave' ? ['staff', 'type', 'from', 'to', 'status', 'deleted'] : [...(APPROVAL_DETAIL[src.key]?.fields || []), 'status', 'deleted']).catch(() => []))),
    runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'deleted']).catch(() => []),
  ])
  const key = notifyNorm(myName)
  const st = (staff || []).find(x => x && !x.deleted && [x.nickname, x.firstName, [x.firstName, x.lastName].filter(Boolean).join(' ')].some(n => n && notifyNorm(n) === key))
  const names = [myName, ...(st ? [st.nickname, st.firstName, [st.firstName, st.lastName].filter(Boolean).join(' ')] : [])]
  const { mine, other } = findMyPendingByCode(Object.fromEntries(APPROVAL_SOURCES.map((src, i) => [src.key, got[i]])), names, code)
  if (!mine.length) return other ? `⚠️ รหัส ${code} เป็นคำขอของคนอื่น — ถอนได้เฉพาะคำขอของตัวเองครับ` : `❓ ไม่พบคำขอรหัส ${code} ที่ยังรออนุมัติ (อาจอนุมัติ/ยกเลิกไปแล้ว) — พิมพ์ "คำขอของฉัน" เพื่อดูรหัส`
  if (mine.length > 1) return `⚠️ รหัส ${code} ซ้ำกันหลายรายการ — ยกเลิกในแอปแทนนะครับ`
  const { col, doc } = mine[0]
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const res = await fetch(`${base}/${col}/${encodeURIComponent(doc.id)}?updateMask.fieldPaths=status&updateMask.fieldPaths=cancelledAt&updateMask.fieldPaths=cancelledVia&currentDocument.exists=true`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { status: toFsValue('cancelled'), cancelledAt: toFsValue(new Date().toISOString()), cancelledVia: toFsValue('line') } }),
  })
  if (!res.ok) return '⚠️ ยกเลิกไม่สำเร็จ ลองใหม่อีกครั้งครับ'
  return `🚫 ยกเลิกคำขอแล้ว: ${myRequestLabel(mine[0].key, doc)}\nไม่ต้องอนุมัติแล้ว · ขอใหม่ได้ตลอด`
}

// (v1.0.1831) เพิ่มลีดจาก LINE — เบอร์/LINE ซ้ำ = ไม่เพิ่ม บอกผู้ดูแลเดิม · ใหม่ = customers + followups +1/+3/+7 วัน
export async function lineAddLead(env, accessToken, text, seller, { event = null, from = null } = {}) {
  const catalog = await lineCatalog(env, accessToken).catch(() => [])
  const models = [...new Set((catalog || []).map(v => String(v.model || '').trim()).filter(Boolean))]
  const lead = parseLineLead(text, models)
  if (!lead) return '✍️ พิมพ์แบบนี้: ลีดใหม่ สมชาย 0812345678 S07 (ต้องมีเบอร์หรือ LINE ID)'
  const isPhone = /^\d{9,10}$/.test(lead.contact)
  const rows = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'lineId', 'assignedTo', 'deleted'])
  const pk = x => { const d = String(x || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d }
  const lk = x => String(x || '').trim().toLowerCase().replace(/^@/, '')
  const dup = (rows || []).find(c => c && !c.deleted && (isPhone ? pk(c.phone) === lead.contact : lk(c.lineId) === lk(lead.contact)))
  if (dup) return `⚠️ ${isPhone ? 'เบอร์' : 'LINE'} นี้มีอยู่แล้ว: ${[dup.firstName, dup.lastName].filter(Boolean).join(' ') || 'ลูกค้า'}${dup.assignedTo ? ` (ผู้ดูแล ${dup.assignedTo})` : ''} — ไม่ได้เพิ่มซ้ำ`
  const staff = await runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'companyId', 'companyIds', 'deleted']).catch(() => [])
  const companyId = staffCompanyFor(staff, seller) || env.LINE_LEAD_COMPANY_ID || null
  const now = new Date().toISOString()
  const parts = lead.name.split(/\s+/)
  const f = buildLeadFields({ first: parts[0], last: parts.slice(1).join(' '), phone: isPhone ? lead.contact : '', email: '', lineId: isPhone ? '' : lead.contact, model: lead.model, note: '', source: lead.source, assignedTo: seller }, { now, companyId })
  { const car = lead.model && splitInterest(`${lead.model} ${lead.note || ''} ${text}`, catalog); if (car) { f.interestedModel = { stringValue: car.model }; if (car.variant) f.interestedVariant = { stringValue: car.variant } } } // (v1.0.2898)
  f.notes = { stringValue: lead.note ? `เพิ่มทาง LINE: ${lead.note}` : 'เพิ่มทาง LINE' }
  f.tags = { arrayValue: { values: [{ stringValue: 'เพิ่มทาง LINE' }] } }
  f.autoLead = { booleanValue: false }
  f.via = { stringValue: 'line' }
  f.createdByName = { stringValue: seller }
  if (lead.hot) f.temperature = { stringValue: 'hot' }
  // (v1.0.2646) ลีดจากใบลงทะเบียนบูธ (โยนเอกสารให้ AI ทาง LINE) → นับเป็นลีดของงานนั้น
  if (event?.id) { f.source = { stringValue: 'event' }; f.eventId = { stringValue: String(event.id) }; f.eventName = { stringValue: String(event.title || '') } }
  if (from?.source) { f.source = { stringValue: from.source }; if (from.note) f.notes = { stringValue: `เพิ่มทาง LINE: ${from.note}` } } // (v1.0.2953) ใบแนะนำเพื่อน
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const res = await fetch(`${base}/customers?documentId=${id}`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: f }) })
  if (!res.ok) return '⚠️ เพิ่มลีดไม่สำเร็จ ลองใหม่ หรือกด + Lead ในแอป'
  const stage = isPhone || lead.contact ? 'pp' : 'lead'
  const fus = buildLeadFollowups({ firstName: parts[0], lastName: parts.slice(1).join(' '), phone: isPhone ? lead.contact : '', interestedModel: lead.model, assignedTo: seller, stage, isLost: false }, id, todayBangkok())
  let n = 0
  if (fus.length) {
    const writes = fus.map(x => ({ update: { name: `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/followups/${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`, fields: Object.fromEntries(Object.entries({ ...x, companyId, createdAt: now }).map(([k, v]) => [k, toFsValue(v)])) }, currentDocument: { exists: false } }))
    const r2 = await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) }).catch(() => null)
    if (r2?.ok) n = fus.length
  }
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7)
  const src = { 'walk-in': 'Walk-in', phone: 'โทรเข้า', facebook: 'Facebook', line: 'LINE', tiktok: 'TikTok', instagram: 'IG', referral: 'แนะนำ', event: 'บูธ/อีเวนต์' }[lead.source] || lead.source
  // (v1.0.2979) เคยโยนเอกสารของคนนี้ไว้ก่อนเพิ่มลูกค้า → บอกคำสั่งใส่แฟ้ม (มีปุ่มแตะเดียว)
  const wait = lateDocMatches((await runQuery(env, accessToken, 'ai_documents', 'createdAt', 'DESCENDING', 60, ['category', 'title', 'code', 'status', 'savedTo', 'pending', 'byName', 'deleted']).catch(() => []))
    .filter(d => d.code && d.pending && d.byName === seller && (canLinkDoc(d) || d.status === 'read')), [...(rows || []), { id, firstName: parts[0], lastName: parts.slice(1).join(' '), phone: isPhone ? lead.contact : '' }]).filter(x => x.customer.id === id).slice(0, 3)
  const waitText = wait.length ? `\n📎 มีเอกสารของคนนี้รออยู่ ${wait.length} ใบ พิมพ์:\n${wait.map(({ doc }) => `บันทึกเอกสาร ${doc.code} ของ ${isPhone ? lead.contact : lead.name}`).join('\n')}` : ''
  return `✅ เพิ่มลีดแล้ว: ${lead.name} · ${isPhone ? lead.contact : 'LINE ' + lead.contact}${lead.model ? ` · ${lead.model}` : ''} · ${src}${lead.hot ? ' · 🔥 Hot' : ''}\n${n ? `📅 นัดติดตาม ${n} ครั้ง: ${fus.map(x => dm(x.dueDate)).join(', ')} (ขึ้นในหน้า Follow-up/งานวันนี้)` : 'ดู/แก้ไขได้ในแอปหน้า ลูกค้า'}${waitText}`
    // (v1.0.1872) ลีดที่มีแค่ LINE → ข้อความทักแรก (ขอเบอร์ + ชวนทดลองขับ) แยกกล่องให้คัดลอกส่งเอง
    + (isPhone ? '' : `${MSG_SPLIT}💬 ข้อความทักแรก (กดค้างที่กล่องถัดไป → คัดลอก → ส่งให้ลูกค้า)${MSG_SPLIT}${firstReplyMessage({ firstName: parts[0], interestedModel: lead.model }, String(seller || '').split(/\s+/)[0])}`)
}

// (v1.0.1827) ขอเบิกค่าใช้จ่ายจาก LINE → expense_claims (pending) เหมือนหน้า เบิกค่าใช้จ่าย · แจ้งการเงิน/HR/ผู้จัดการ พร้อมรหัส
async function lineRequestClaim(env, accessToken, cmd, name) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const [staff, users] = await Promise.all([
    runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'companyId', 'companyIds', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
  ])
  const key = notifyNorm(name)
  const st = (staff || []).find(x => x && !x.deleted && [x.nickname, x.firstName, [x.firstName, x.lastName].filter(Boolean).join(' ')].some(n => n && notifyNorm(n) === key))
  const staffName = st ? [st.firstName, st.lastName].filter(Boolean).join(' ').trim() || name : name
  const companyId = staffCompanyFor(staff, name)
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  const rec = { staffName, dept: 'other', cat: cmd.cat, desc: cmd.desc, amount: cmd.amount, date: todayBangkok(), status: 'pending', approvedBy: null, paidDate: null, receipt: false, byUid: st?.uid || '', via: 'line', ...(companyId ? { companyId } : {}), createdAt: new Date().toISOString() }
  const fields = Object.fromEntries(Object.entries(rec).map(([k, x]) => [k, toFsValue(x)]))
  const res = await fetch(`${base}/expense_claims?documentId=${id}`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  if (!res.ok) return '⚠️ ส่งเบิกไม่สำเร็จ ลองใหม่ หรือเบิกในแอป (หน้า เบิกค่าใช้จ่าย)'
  const amt = '฿' + cmd.amount.toLocaleString('en-US')
  const msg = requestNotice({ type: 'finance', roles: ['finance', 'hr', 'manager'], what: `เบิกค่าใช้จ่าย ${amt}`, staff: staffName, link: '/hr/expense', detail: cmd.desc })
  const code = leaveCode(id)
  try {
    const nowIso = new Date().toISOString()
    const uids = notifyTargets(users, staff, { roles: ['finance', 'hr', 'manager'], names: [] }, st?.uid || '')
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'finance', title: msg.title, body: msg.body, link: msg.link, apprRef: 'expense_claims/' + id }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) })
    if (env.LINE_CHANNEL_ACCESS_TOKEN && !quotaReserved(await fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN).catch(() => null))) {
      const targets = await runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      // (v1.0.1846) รหัสตอบใน LINE ใช้ได้เฉพาะเจ้าของ (มีปุ่มกดตอบ) · ผู้จัดการ/HR/การเงิน ได้ลิงก์ไปอนุมัติในแอป
      const text = [msg.title, msg.body].filter(Boolean).join('\n')
      const sent = new Set()
      if (owner) { sent.add(owner); await pushLine(env, owner, `${text}\n↳ ตอบ: อนุมัติ ${code} / ไม่อนุมัติ ${code}`, { quick: true }).catch(() => null) }
      for (const to of handoffLineTargets(uids, users, staff, targets, [])) if (!sent.has(to)) { sent.add(to); await pushLine(env, to, text + appPageLine(env, msg.link || '', 'อนุมัติในแอป')).catch(() => null) }
    }
  } catch {}
  return `📤 ส่งเบิกแล้ว: ${staffName} · ${CLAIM_LABEL[cmd.cat] || 'ค่าใช้จ่าย'} ${amt}${cmd.desc ? ` (${cmd.desc})` : ''}\nมีใบเสร็จ → ส่งให้การเงิน หรือแนบในแอปหน้า เบิกค่าใช้จ่าย · อนุมัติแล้วจะแจ้งกลับทาง LINE นี้`
}

// (v1.0.1824) ขอ OT จาก LINE → overtime_records (pending) เหมือนหน้า OT · แจ้ง HR/ผู้จัดการ (ในแอป + LINE) พร้อมรหัส
async function lineRequestOt(env, accessToken, cmd, name) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const [staff, users, salaries] = await Promise.all([
    runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'dept', 'salary', 'companyId', 'companyIds', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'staff_salaries', null, null, 1000, ['salary']).catch(() => []),
  ])
  const key = notifyNorm(name)
  const st = (staff || []).find(x => x && !x.deleted && [x.nickname, x.firstName, [x.firstName, x.lastName].filter(Boolean).join(' ')].some(n => n && notifyNorm(n) === key))
  if (!st) return `🔍 ไม่พบชื่อ "${name}" ในทะเบียนพนักงาน — ให้ HR เพิ่มชื่อในหน้า พนักงาน ก่อน หรือขอ OT ในแอป`
  const staffName = [st.firstName, st.lastName].filter(Boolean).join(' ').trim() || name
  const sal = (salaries || []).find(x => x.id === st.id)
  const hourlyRate = Math.round((Number(sal?.salary != null ? sal.salary : st.salary) || 0) / 30 / 8)
  const companyId = staffCompanyFor(staff, name)
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  const rec = { staff: staffName, dept: st.dept || '-', date: cmd.date, hours: cmd.hours, hourlyRate, reason: cmd.reason, status: 'pending', byUid: st.uid || '', via: 'line', ...(companyId ? { companyId } : {}), createdAt: new Date().toISOString() }
  const fields = Object.fromEntries(Object.entries(rec).map(([k, x]) => [k, toFsValue(x)]))
  const res = await fetch(`${base}/overtime_records?documentId=${id}`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  if (!res.ok) return '⚠️ ส่งคำขอ OT ไม่สำเร็จ ลองใหม่ หรือขอในแอป (หน้า OT)'
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4)
  const msg = requestNotice({ what: `OT ${cmd.hours} ชม. วันที่ ${dm(cmd.date)}`, staff: staffName, link: '/hr/overtime', detail: cmd.reason })
  const code = leaveCode(id)
  // (v1.0.3050) รวม OT/ทำงานวันหยุดสัปดาห์นี้เกิน 36 ชม. (กฎกระทรวงฉบับที่ 3) → เตือนทั้งคนขอและผู้อนุมัติ
  let weekWarn = ''
  try {
    const ots = await runQuery(env, accessToken, 'overtime_records', null, null, 1000, ['staff', 'date', 'hours', 'status', 'deleted'])
    const all = (ots || []).some(o => o && o.id === id) ? ots : [...(ots || []), rec]
    weekWarn = otWeekWarn(otWeekHours(all, staffName, cmd.date))
  } catch {}
  try {
    const nowIso = new Date().toISOString()
    const uids = notifyTargets(users, staff, { roles: ['hr', 'manager'], names: [] }, st.uid || '')
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'hr', title: msg.title, body: msg.body, link: msg.link, apprRef: 'overtime_records/' + id }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) })
    if (env.LINE_CHANNEL_ACCESS_TOKEN && !quotaReserved(await fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN).catch(() => null))) {
      const targets = await runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      // (v1.0.1846) รหัสตอบใน LINE ใช้ได้เฉพาะเจ้าของ (มีปุ่มกดตอบ) · ผู้จัดการ/HR/การเงิน ได้ลิงก์ไปอนุมัติในแอป
      const text = [msg.title, msg.body, weekWarn].filter(Boolean).join('\n')
      const sent = new Set()
      if (owner) { sent.add(owner); await pushLine(env, owner, `${text}\n↳ ตอบ: อนุมัติ ${code} / ไม่อนุมัติ ${code}`, { quick: true }).catch(() => null) }
      for (const to of handoffLineTargets(uids, users, staff, targets, [])) if (!sent.has(to)) { sent.add(to); await pushLine(env, to, text + appPageLine(env, msg.link || '', 'อนุมัติในแอป')).catch(() => null) }
    }
  } catch {}
  return `📤 ขอ OT แล้ว: ${staffName} · ${cmd.hours} ชม. วันที่ ${dm(cmd.date)}${weekWarn ? '\n' + weekWarn : ''}\nอนุมัติแล้วจะแจ้งกลับทาง LINE นี้`
}

// (v1.0.1822) ยื่นใบลาจาก LINE — ชื่อพนักงานตามทะเบียน (ถ้าหาเจอ) ไม่งั้นใช้ชื่อที่ลงทะเบียน LINE
// (v1.0.3001) settings/<id> ของเจ้าของ (อ่านไม่ได้ = {} → ใช้ค่าตามกฎหมาย)
async function readSettingsDoc(env, accessToken, id) {
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/settings/${id}`, { headers: { Authorization: `Bearer ${accessToken}` } })
    return res.ok ? docToObject(await res.json()) : {}
  } catch { return {} }
}

async function lineRequestLeave(env, accessToken, cmd, name) {
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const [staff, users, holidays] = await Promise.all([
    runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'companyId', 'companyIds', 'dept', 'weeklyOff', 'startDate', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'holidays', null, null, 500, ['date', 'name', 'type', 'departments', 'deleted']).catch(() => []),
  ])
  const key = notifyNorm(name)
  const st = (staff || []).find(x => x && !x.deleted && [x.nickname, x.firstName, [x.firstName, x.lastName].filter(Boolean).join(' ')].some(n => n && notifyNorm(n) === key))
  const staffName = st ? [st.firstName, st.lastName].filter(Boolean).join(' ').trim() || name : name
  const companyId = staffCompanyFor(staff, name)
  // (v1.0.3001) ไม่นับวันหยุดของฝ่ายตัวเอง + วันหยุดประจำสัปดาห์ (ลาครึ่งวัน = 0.5 ตามที่พิมพ์)
  const dept = st?.dept || ''
  if (!cmd.half) {
    const c = countLeaveDays(cmd.from, cmd.to, holidays || [], dept, weeklyOffOf(st))
    if (!c.days) return `ℹ️ ${dm(cmd.from)}${cmd.to !== cmd.from ? '–' + dm(cmd.to) : ''} เป็นวันหยุดของคุณอยู่แล้ว (${c.skipped.map(x => x.name).filter((v, i, a) => a.indexOf(v) === i).join(', ')}) ไม่ต้องยื่นลาครับ`
    cmd = { ...cmd, days: c.days, skipped: c.skipped.length }
  }
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  const rec = { staff: staffName, ...(dept ? { dept } : {}), ...(cmd.half ? { half: cmd.half } : {}), type: cmd.leaveType, from: cmd.from, to: cmd.to, days: cmd.days, reason: cmd.reason, status: 'pending', approvedBy: null, byUid: st?.uid || '', via: 'line', ...(companyId ? { companyId } : {}), createdAt: new Date().toISOString() }
  const fields = Object.fromEntries(Object.entries(rec).map(([k, x]) => [k, toFsValue(x)]))
  const res = await fetch(`${base}/leave_requests?documentId=${id}`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  if (!res.ok) return '⚠️ ส่งใบลาไม่สำเร็จ ลองใหม่ หรือยื่นในแอป (หน้า ลางาน)'
  const msg = leaveNotice(rec)
  const code = leaveCode(id)
  // (v1.0.3047) สิทธิ์ที่เหลือหลังใบนี้ + เตือนถ้าเกินสิทธิ์ (ส่วนเกินระบบเงินเดือนหักให้เอง)
  let bal = '', overlap = ''
  try {
    const [leaves, policy] = await Promise.all([
      runQuery(env, accessToken, 'leave_requests', null, null, 1000, ['staff', 'type', 'from', 'to', 'days', 'status', 'deleted', 'dept']),
      readSettingsDoc(env, accessToken, 'leave_policy'),
    ])
    const all = (leaves || []).some(l => l && l.staff === rec.staff && l.from === rec.from && l.type === rec.type && l.status === 'pending') ? leaves : [...(leaves || []), rec]
    bal = afterRequestLine(cmd.leaveType, leaveBalance({ name: staffName, leaves: all, year: +String(cmd.from).slice(0, 4), policy, startDate: st?.startDate || '' })[cmd.leaveType])
    // (v1.0.3071) ผู้อนุมัติเห็นว่าฝ่ายเดียวกันมีใครลาช่วงเดียวกันอยู่แล้ว
    if (dept) overlap = overlapText(leaveOverlap({ ...rec, id }, leaves || []), dept)
  } catch {}
  try {
    const nowIso = new Date().toISOString()
    const uids = notifyTargets(users, staff, { roles: ['hr', 'manager'], names: [] }, st?.uid || '')
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'hr', title: msg.title, body: msg.body, link: msg.link, apprRef: 'leave_requests/' + id }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) })
    if (env.LINE_CHANNEL_ACCESS_TOKEN && !quotaReserved(await fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN).catch(() => null))) {
      const targets = await runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
      const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
      // (v1.0.1846) รหัสตอบใน LINE ใช้ได้เฉพาะเจ้าของ (มีปุ่มกดตอบ) · ผู้จัดการ/HR/การเงิน ได้ลิงก์ไปอนุมัติในแอป
      const text = [msg.title, msg.body, bal, overlap].filter(Boolean).join('\n') // (v1.0.3049) ผู้อนุมัติเห็นสิทธิ์ที่เหลือด้วย
      const sent = new Set()
      if (owner) { sent.add(owner); await pushLine(env, owner, `${text}\n↳ ตอบ: อนุมัติ ${code} / ไม่อนุมัติ ${code}`, { quick: true }).catch(() => null) }
      for (const to of handoffLineTargets(uids, users, staff, targets, [])) if (!sent.has(to)) { sent.add(to); await pushLine(env, to, text + appPageLine(env, msg.link || '', 'อนุมัติในแอป')).catch(() => null) }
    }
  } catch {}
  const dm = d => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4)
  return `📤 ยื่นใบลาแล้ว: ${staffName} · ${{ sick: 'ลาป่วย', personal: 'ลากิจ', annual: 'ลาพักร้อน', unpaid: 'ลาไม่รับค่าจ้าง' }[cmd.leaveType]} ${dm(cmd.from)}${cmd.to !== cmd.from ? '–' + dm(cmd.to) : ''} (${cmd.days} วัน${cmd.half ? ' ' + HALF_LABEL[cmd.half] : ''}${cmd.skipped ? ` ไม่นับวันหยุด ${cmd.skipped} วัน` : ''})${bal ? '\n' + bal : ''}\nอนุมัติแล้วจะแจ้งกลับทาง LINE นี้`
}

// (v1.0.1821) สร้างคำขอส่วนลดจาก LINE แล้วแจ้งผู้จัดการ (ในแอป + LINE) · เจ้าของได้รหัสไว้ตอบ "อนุมัติ รหัส"
async function lineRequestDiscount(env, accessToken, cmd, sales) {
  const catalog = await lineCatalog(env, accessToken)
  // (v1.0.1994) ชื่อตรงกับลูกค้าของเซลส์คนเดียว → ผูก customerId + เบอร์ (จับคู่ใบเสนอ/ส่วนลดแม่นขึ้น ชื่อซ้ำไม่ปน)
  // (v1.0.2020) ไม่ใส่รุ่น → ใช้รุ่นที่ลูกค้าสนใจในแอป
  let link = {}, custModel = ''
  try {
    const cs = await runQuery(env, accessToken, 'customers', null, null, 5000, ['firstName', 'lastName', 'phone', 'assignedTo', 'interestedModel', 'interestedVariant', 'deleted'])
    const hit = matchCustomers((cs || []).filter(c => c && !c.deleted && (!sales || normSalesName(c.assignedTo) === normSalesName(sales))), cmd.customer)
    if (hit.length === 1) { link = { customerId: hit[0].id, ...(hit[0].phone ? { phone: hit[0].phone } : {}) }; custModel = carWanted(hit[0]) }
  } catch {}
  const modelText = cmd.modelText || custModel
  if (!modelText) return `🔍 ยังไม่รู้ว่า ${cmd.customer} สนใจรุ่นไหน — ใส่รุ่นด้วย: ขอส่วนลด ${cmd.customer} S07 ${cmd.amount}\n(หรือบอกก่อน: ${cmd.customer}สนใจ S07)`
  const model = findModels(modelText, catalog)[0]
  if (!model) return `🔍 ไม่พบรุ่น "${modelText}" — พิมพ์แบบนี้: ขอส่วนลด ${cmd.customer} S07 ${cmd.amount}`
  // (v1.0.2900) คิด % ส่วนลดจากราคารุ่นย่อยที่ขอ (เดิมใช้รุ่นถูกสุดเสมอ ผู้จัดการเห็นตัวเลขผิด)
  const v = pickVariant(catalog, model, modelText)
  const label = splitInterest(modelText, catalog)?.variant || model
  const rec = discRequestRecord({ customer: cmd.customer, model: label, listPrice: v?.price, amount: cmd.amount, sales, today: todayBangkok(), reason: cmd.reason })
  if (!rec) return `⚠️ ส่วนลด ฿${cmd.amount.toLocaleString('en-US')} สูงเกินไปหรือไม่พบราคา ${model} — ขอในแอป (หน้า ต่อราคา) แทนนะครับ`
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const staff = await runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'companyId', 'companyIds', 'deleted']).catch(() => [])
  const companyId = staffCompanyFor(staff, sales)
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 20)
  const fields = Object.fromEntries(Object.entries({ ...rec, ...link, ...(companyId ? { companyId } : {}), createdAt: new Date().toISOString() }).map(([k, x]) => [k, toFsValue(x)]))
  const res = await fetch(`${base}/price_negotiations?documentId=${id}`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  if (!res.ok) return '⚠️ ส่งคำขอไม่สำเร็จ ลองใหม่ หรือขอในแอป (หน้า ต่อราคา)'
  const msg = discountNotice(rec)
  const code = discCode(id)
  try {
    const nowIso = new Date().toISOString()
    const [users, targets] = await Promise.all([
      runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
      env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
    ])
    const uids = notifyTargets(users, staff, { roles: msg.roles || ['manager'], names: [] }, '')
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'approval', title: msg.title, body: msg.body, link: msg.link, apprRef: 'price_negotiations/' + id }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) })
    const owner = env.LINE_TARGET_ID || await readLineTarget(env, accessToken)
    if (env.LINE_CHANNEL_ACCESS_TOKEN && !quotaReserved(await fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN).catch(() => null))) {
      // (v1.0.1846) รหัสตอบใน LINE ใช้ได้เฉพาะเจ้าของ (มีปุ่มกดตอบ) · ผู้จัดการ/HR/การเงิน ได้ลิงก์ไปอนุมัติในแอป
      const text = [msg.title, msg.body].filter(Boolean).join('\n')
      const sent = new Set()
      if (owner) { sent.add(owner); await pushLine(env, owner, `${text}\n↳ ตอบ: อนุมัติ ${code} / ไม่อนุมัติ ${code}`, { quick: true }).catch(() => null) }
      for (const to of handoffLineTargets(uids, users, staff, targets, [])) if (!sent.has(to)) { sent.add(to); await pushLine(env, to, text + appPageLine(env, msg.link || '', 'อนุมัติในแอป')).catch(() => null) }
    }
  } catch {}
  return `📤 ส่งขออนุมัติส่วนลดแล้ว: ${rec.customer} · ${model} ส่วนลด ฿${rec.discount.toLocaleString('en-US')} (${rec.discPct}%) จากราคา ฿${rec.listPrice.toLocaleString('en-US')}\nได้ผลแล้วจะแจ้งกลับทาง LINE นี้ (พิมพ์ "ส่วนลดที่ขอไปอนุมัติยัง" เพื่อเช็ก)`
}

// (v1.0.1742) แคตตาล็อกรถสำหรับ LINE = ฐาน (vehicleList.js) + ที่เพิ่มเอง − ที่ลบ + ราคา/ชื่อที่แก้ในแอป (เหมือน getVehicles ในแอป) — แคช 5 นาที
let catalogCache = { at: 0, list: null }
export async function lineCatalog(env, token) {
  if (catalogCache.list && Date.now() - catalogCache.at < 300000) return catalogCache.list
  const [ov, add, del] = await Promise.all(['vehicle_catalog_overrides', 'vehicle_catalog_additions', 'vehicle_catalog_deletions'].map(c => runQuery(env, token, c, null, null, 1000, null).catch(() => [])))
  const gone = new Set(del.filter(d => d && !d.deleted).map(d => d.vehicleId))
  const over = overrideMap(ov)
  const pick = o => Object.fromEntries(['brand', 'model', 'variant', 'price', 'year', 'nextPrice', 'nextFrom'].filter(k => o[k] != null && o[k] !== '').map(k => [k, o[k]]))
  const list = [...CATALOG, ...add.filter(a => a && !a.deleted)].filter(v => !gone.has(v.id)).map(v => over[v.id] ? priceToday({ ...v, ...pick(over[v.id]) }, todayBangkok()) : v)
  catalogCache = { at: Date.now(), list }
  return list
}

// (v1.0.1752) 💬 ข้อความในใบจองจาก LINE → handoffLog t:'msg' + แจ้งในแอป/LINE ถึงฝ่ายที่เกี่ยวข้อง เซลส์ และคนแจ้งล่าสุด (ไม่ส่งกลับหาคนพิมพ์)
export async function lineBookingMsg(env, token, cmd, by) {
  const rows = await runQuery(env, token, 'bookings', null, null, 5000, ['bookingNo', 'custName', 'salesName', 'lastHandoff', 'handoffLog', 'deleted'])
  const b = rows.find(x => x && !x.deleted && sameBookingNo(x.bookingNo, cmd.bookingNo))
  if (!b) return `🔍 ไม่พบใบจอง ${cmd.bookingNo}`
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const nowIso = new Date().toISOString()
  const m = bookingMessage(b, cmd.note, by)
  const log = Array.isArray(b.handoffLog) ? b.handoffLog.filter(x => x && x.at) : []
  const handoffLog = [...log, { t: 'msg', dept: b.lastHandoff?.dept || '', at: nowIso, by, note: m.body, via: 'line' }].slice(-20)
  const res = await fetch(`${base}/bookings/${encodeURIComponent(b.id)}?updateMask.fieldPaths=handoffLog&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { handoffLog: toFsValue(handoffLog) } }) })
  if (!res.ok) return '⚠️ บันทึกข้อความไม่สำเร็จ ลองใหม่อีกครั้ง'
  try {
    const [users, staff, targets] = await Promise.all([
      runQuery(env, token, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
      runQuery(env, token, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
      env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, token, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
    ])
    const names = m.names.filter(n => normSalesName(n) !== normSalesName(by))
    const uids = [...new Set([...notifyTargets(users, staff, { roles: m.roles, names }, ''), ...m.uids])]
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'handoff', title: m.title, body: m.body, link: m.link }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) }).catch(() => null)
    if (env.LINE_CHANNEL_ACCESS_TOKEN) {
      const url = String(env.ALLOWED_ORIGIN || '').split(',')[0].trim().replace(/\/$/, '')
      const text = clipLine([m.title, m.body, url ? '👉 ' + url + m.link : '', `💬 ตอบกลับ: พิมพ์ "ตอบ ${b.bookingNo} ข้อความ"`].filter(Boolean).join('\n'))
      const skipMe = new Set(targets.filter(x => normSalesName(x.name) === normSalesName(by)).map(x => x.userId))
      for (const to of handoffLineTargets(uids, users, staff, targets, names)) if (!skipMe.has(to)) await pushLine(env, to, text).catch(() => null)
    }
  } catch {}
  return `💬 ส่งข้อความในใบจอง ${b.bookingNo} แล้ว`
}

// (v1.0.1740) 🔥 งานด่วนจาก LINE
// (v1.0.2938) 🙋 "แจ้งผู้จัดการ มานะขอคุยด้วย" → LINE เจ้าของ/ผู้จัดการ + กระดิ่งในแอป
async function lineBoss(env, token, cmd, { isOwner, name }) {
  if (isOwner) return 'ℹ️ คุณเป็นเจ้าของอยู่แล้วครับ — แจ้งทั้งทีมพิมพ์: ประกาศ ข้อความ'
  const [users, staff, targets, owner] = await Promise.all([
    runQuery(env, token, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
    runQuery(env, token, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
    runQuery(env, token, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []),
    env.LINE_TARGET_ID || readLineTarget(env, token).catch(() => ''),
  ])
  const uids = notifyTargets(users, staff, { roles: ['owner', 'admin', 'manager'], names: [] }, ''), title = `🙋 ${name} แจ้งผู้จัดการ`, body = cmd.note
  let app = false, line = 0
  if (uids.length) app = !!(await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents:commit`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'handoff', title, body, link: '/crm/customers' }, new Date().toISOString()) }) }).catch(() => null))?.ok
  if (env.LINE_CHANNEL_ACCESS_TOKEN) for (const to of new Set([owner, ...handoffLineTargets(uids, users, staff, targets, [])].filter(Boolean))) if ((await pushLine(env, to, clipLine(`${title}\n${body}`)).catch(() => null))?.sent) line++
  return app || line ? `🙋 แจ้งผู้จัดการแล้วครับ: ${body}` : '⚠️ แจ้งไม่สำเร็จ — โทรหาผู้จัดการโดยตรงก่อนนะครับ'
}
export async function lineUrgent(env, token, cmd, { isOwner, name }) {
  if (cmd.boss) return lineBoss(env, token, cmd, { isOwner, name })
  await loadCommandSlaFor(env, token)
  const all = await runQuery(env, token, 'bookings', null, null, 5000, CC_AUTO_FIELDS)
  let b = all.find(x => x && !x.deleted && cmd.bookingNo && sameBookingNo(x.bookingNo, cmd.bookingNo))
  if (cmd.who) { // (v1.0.2938) แจ้งด้วยชื่อลูกค้า
    const hit = bookingsByName(all.filter(x => isOwner || normSalesName(x?.salesName) === normSalesName(name)), cmd.who, x => !['ถอนจอง', 'ยกเลิก'].includes(x.status))
    if (!hit.length) return `🔍 ไม่พบใบจองของ "${cmd.who}"${isOwner ? '' : ' ที่คุณดูแล'}\n💡 เรื่องที่ยังไม่มีใบจอง พิมพ์: แจ้งผู้จัดการ ${cmd.who} ${clipLine(cmd.note || '').slice(0, 60)}`
    if (hit.length > 1) return [`🔍 "${cmd.who}" มี ${hit.length} ใบจอง — ก๊อปบรรทัดที่ใช่แล้วส่งได้เลย`, ...hit.slice(0, 5).map(x => `\n• ${x.custName}${x.model ? ` · ${x.model}` : ''}\n${cmd.plain ? `แจ้ง${{ finance: 'การเงิน', stock: 'สต็อก', admin: 'ธุรการ', prep: 'เตรียมรถ', registration: 'ทะเบียน' }[cmd.dept] || 'ฝ่าย'}` : 'ด่วน'} ${x.bookingNo} ${cmd.note}`)].join('\n')
    b = hit[0]
  }
  if (!b) return `🔍 ไม่พบใบจอง ${cmd.bookingNo}`
  if (!isOwner && normSalesName(b.salesName) !== normSalesName(name)) return `🔒 ${b.bookingNo} ไม่ใช่ใบจองของคุณ — ${cmd.plain ? 'แจ้งฝ่าย' : 'ตั้งงานด่วน'}ได้เฉพาะใบของตัวเอง`
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const first = String(b.custName || 'ลูกค้า').trim().split(/\s+/)[0]
  const patch = async (fields) => {
    const mask = Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&')
    const res = await fetch(`${base}/bookings/${encodeURIComponent(b.id)}?${mask}&currentDocument.exists=true`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, toFsValue(v)])) }) })
    if (!res.ok) throw new Error('patch ' + res.status)
  }
  if (!cmd.on) { await patch({ ccUrgent: false }); return `ยกเลิกงานด่วน ${b.bookingNo} ${first} แล้ว` }
  const plain = !!cmd.plain
  if (!plain) b.ccUrgent = true
  const today = todayBangkok()
  let row = commandRows(all, { today }).find(r => r.b.id === b.id)
  if (cmd.dept) row = { ...(row || {}), b, dept: cmd.dept, current: row?.dept === cmd.dept ? row.current : { label: 'เรื่องที่แจ้งมา' } } // ระบุฝ่ายเอง
  const by = name || 'เจ้าของ'
  if (!row && plain) return `✅ ${b.bookingNo} ${first} ครบทุกขั้นแล้ว ไม่มีฝ่ายที่ต้องแจ้ง`
  if (!row) { await patch({ ccUrgent: true }); return `🔥 ตั้ง ${b.bookingNo} ${first} เป็นงานด่วนแล้ว (ใบนี้ครบทุกขั้นแล้ว ไม่มีฝ่ายให้แจ้ง)` }
  const nowIso = new Date().toISOString()
  const lastHandoff = { dept: row.dept, at: nowIso, by, note: cmd.note || (plain ? '' : 'งานด่วน') }
  const log = Array.isArray(b.handoffLog) ? b.handoffLog.filter(x => x && x.at) : []
  const entry = { t: 'send', dept: row.dept, at: nowIso, by, note: plain ? (cmd.note || '') : '🔥 ' + (cmd.note || 'งานด่วน'), via: 'line' }
  await patch({ ...(plain ? {} : { ccUrgent: true }), lastHandoff, handoffLog: [...log, entry].slice(-20) })
  const msg = handoffMessage(row, cmd.note || '')
  const tg = handoffTarget(row.dept, b)
  try {
    const [users, staff, targets] = await Promise.all([
      runQuery(env, token, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
      runQuery(env, token, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
      env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, token, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
    ])
    const uids = notifyTargets(users, staff, tg, '')
    const link = '/crm/bookings?id=' + encodeURIComponent(b.id)
    if (uids.length) await fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'handoff', title: msg.title, body: msg.body, link }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20)) }) }).catch(() => null)
    if (env.LINE_CHANNEL_ACCESS_TOKEN) {
      const url = String(env.ALLOWED_ORIGIN || '').split(',')[0].trim().replace(/\/$/, '')
      const text = clipLine([msg.title, msg.body, url ? '👉 ' + url + link : '', `✋ รับเรื่อง: พิมพ์ "รับ ${b.bookingNo}"`].filter(Boolean).join('\n'))
      const names = (tg.names || []).filter(n => normSalesName(n) !== normSalesName(by))
      const skipMe = new Set(targets.filter(x => normSalesName(x.name) === normSalesName(by)).map(x => x.userId))
      for (const to of handoffLineTargets(uids, users, staff, targets, names)) if (!skipMe.has(to)) await pushLine(env, to, text).catch(() => null)
    }
  } catch {}
  if (plain) return `📣 แจ้งฝ่าย${CC_DEPTS[row.dept]?.label || row.dept}แล้ว: ${b.bookingNo} ${first} (${row.current.label})`
  return `🔥 ตั้ง ${b.bookingNo} ${first} เป็นงานด่วนแล้ว — แจ้งฝ่าย${CC_DEPTS[row.dept]?.label || row.dept}แล้ว (${row.current.label})`
}

// (v1.0.1725) กำหนดเวลาแต่ละขั้นที่เจ้าของตั้งไว้ในแอป (settings/command_sla) — แคช 60 วิ · อ่านไม่ได้ = ค่าเริ่มต้น
let slaCache = { at: 0, cfg: {} }
export async function loadCommandSlaFor(env, accessToken) {
  if (Date.now() - slaCache.at < 60000) return slaCache.cfg
  slaCache = { at: Date.now(), cfg: {} }
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/settings/command_sla`, { headers: { Authorization: `Bearer ${accessToken}` } })
    slaCache.cfg = res.ok ? docToObject(await res.json()) : {}
  } catch { slaCache.cfg = {} }
  applyCommandSla(slaCache.cfg)
  return slaCache.cfg
}

// (v1.0.1731) 🔁 ส่งต่อฝ่ายถัดไปอัตโนมัติ (cron ทุก 10 นาที, 08:00–20:00) — เปิดสวิตช์ที่ ⚙️ ตั้งค่าฝ่าย (settings/command_sla.autoHandoff)
// ใบที่ขยับเข้าฝ่ายใหม่ → แจ้งในแอป + LINE ถึงคนในฝ่าย (1 ข้อความต่อฝ่าย, ฝ่ายขายแยกรายเซลส์) และจด lastHandoff ให้กด ✋ รับเรื่องได้
const CC_AUTO_FIELDS = [...new Set([...PREP_BOOKING_FIELDS, 'bookingNo', 'bookingDate', 'createdAt', 'phone', 'price', 'finStatus', 'financeCo', 'campaign', 'dmsBooked', 'dealerPortalId', 'dealerPortalStatus', 'submitDate', 'approveDate', 'stepDates', 'ccStage', 'lastHandoff', 'handoffLog', 'ccUrgent'])]
export async function runCcAutoHandoffJob(env, token) {
  let lineLow = null
  // (v1.0.1748) ทุก 30 นาที (รอบ :00–:09 และ :30–:39) — โหลดใบจองทั้งหมดทุกรอบ จึงลดความถี่ให้การอ่าน Firestore ไม่เกินโควตาฟรีรายวัน
  if (!token || !autoHandoffHour() || new Date().getUTCMinutes() % 30 >= 10) return null
  const cfg = await loadCommandSlaFor(env, token)
  if (!cfg?.autoHandoff) return null
  const bookings = await runQuery(env, token, 'bookings', null, null, 5000, CC_AUTO_FIELDS)
  const { moved, init, cleared } = stageTransitions(bookings, todayBangkok())
  if (!moved.length && !init.length && !cleared.length) return { moved: 0 }
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const commit = writes => fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) })
  const nowIso = new Date().toISOString()
  let notified = 0
  if (moved.length) {
    try {
      const [users, staff, targets] = await Promise.all([
        runQuery(env, token, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
        runQuery(env, token, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
        env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, token, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
      ])
      const url = String(env.ALLOWED_ORIGIN || '').split(',')[0].trim().replace(/\/$/, '')
      // ฝ่ายขาย: แยกข้อความรายเซลส์ (เห็นเฉพาะลูกค้าตัวเอง)
      const groups = []
      for (const g of autoHandoffMessages(moved.filter(m => m.row.dept !== 'sales'))) groups.push({ msg: g, t: handoffTarget(g.dept, {}) })
      const bySeller = {}
      for (const m of moved.filter(x => x.row.dept === 'sales')) { const n = String(m.b.salesName || '').trim(); if (n) (bySeller[n] || (bySeller[n] = [])).push(m) }
      for (const [n, list] of Object.entries(bySeller)) for (const g of autoHandoffMessages(list)) groups.push({ msg: g, t: { roles: [], names: [n] } })
      // (v1.0.1789) เซลส์เจ้าของใบได้รู้ว่าฝ่ายหลังบ้านทำขั้นเสร็จแล้ว (บอกลูกค้าได้ทันที)
      for (const g of sellerProgressMessages(moved)) groups.push({ msg: g, t: { roles: [], names: [g.seller] } })
      for (const { msg, t } of groups) {
        const uids = notifyTargets(users, staff, t, '')
        if (uids.length) { await commit(notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'handoff', title: msg.title, body: msg.body, link: msg.link }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20))).catch(() => null); notified += uids.length }
        if (env.LINE_CHANNEL_ACCESS_TOKEN && !(lineLow ??= quotaReserved(await fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN)))) {
          const text = clipLine([msg.title, msg.body, url ? '👉 ' + url + msg.link : ''].filter(Boolean).join('\n'))
          for (const to of handoffLineTargets(uids, users, staff, targets, t.names)) await pushLine(env, to, text).catch(() => null)
        }
      }
    } catch {}
  }
  const name = id => `${base.replace('https://firestore.googleapis.com/v1/', '')}/bookings/${id}`
  const writes = [
    ...moved.map(m => {
      const lastHandoff = { dept: m.row.dept, at: nowIso, by: 'ระบบ (อัตโนมัติ)', auto: true }
      const log = Array.isArray(m.b.handoffLog) ? m.b.handoffLog.filter(x => x && x.at) : []
      const handoffLog = [...log, { t: 'send', dept: m.row.dept, at: nowIso, by: 'ระบบ', note: 'ส่งต่ออัตโนมัติ' }].slice(-20)
      return { update: { name: name(m.b.id), fields: { ccStage: toFsValue(m.key), lastHandoff: toFsValue(lastHandoff), handoffLog: toFsValue(handoffLog) } }, updateMask: { fieldPaths: ['ccStage', 'lastHandoff', 'handoffLog'] }, currentDocument: { exists: true } }
    }),
    ...[...init, ...cleared].map(x => ({ update: { name: name(x.b.id), fields: { ccStage: toFsValue(x.key) } }, updateMask: { fieldPaths: ['ccStage'] }, currentDocument: { exists: true } })),
  ]
  for (let i = 0; i < writes.length; i += 200) await commit(writes.slice(i, i + 200)).catch(() => null)
  return { moved: moved.length, init: init.length, cleared: cleared.length, notified }
}

// (v1.0.1733) ⏰ แจ้งฝ่ายแล้วยังไม่มีคนกด ✋ รับเรื่อง เกิน N ชม. (ค่าเริ่มต้น 4, ตั้ง 0 = ปิด ที่ ⚙️ ตั้งค่าฝ่าย) → เตือนซ้ำ 1 ครั้ง
// รันชั่วโมงละครั้ง (รอบ 10 นาทีแรกของชั่วโมง) 08:00–20:00 · อ่านเฉพาะใบที่เคยแจ้งฝ่าย ก่อน แล้วค่อยโหลดทั้งหมดเมื่อมีใบที่ต้องเตือนจริง (ประหยัดการอ่าน)
export async function runCcAckRemindJob(env, token, now = new Date()) {
  let lineLow = null
  if (!token || !autoHandoffHour(now) || now.getUTCMinutes() >= 10) return null
  const cfg = await loadCommandSlaFor(env, token)
  const hours = ackRemindHours(cfg)
  if (!(hours > 0)) return null
  const recent = await runQuery(env, token, 'bookings', 'lastHandoff.at', 'DESCENDING', 300, ['lastHandoff'])
  const t = now.getTime()
  const maybe = recent.some(b => { const h = b.lastHandoff; const at = Date.parse(h?.at || ''); return h && !h.ackAt && !h.remindAt && !h.auto && !isNaN(at) && t - at >= hours * 3600000 && t - at <= 72 * 3600000 })
  if (!maybe) return { reminded: 0 }
  const bookings = await runQuery(env, token, 'bookings', null, null, 5000, CC_AUTO_FIELDS)
  const list = ackReminderRows(commandRows(bookings, { today: todayBangkok() }), { now: t, hours })
  if (!list.length) return { reminded: 0 }
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const commit = writes => fetch(`${base}:commit`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) })
  const nowIso = now.toISOString()
  let notified = 0
  try {
    const [users, staff, targets] = await Promise.all([
      runQuery(env, token, 'users', null, null, 1000, ['role', 'displayName', 'active', 'deleted']).catch(() => []),
      runQuery(env, token, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'deleted']).catch(() => []),
      env.LINE_CHANNEL_ACCESS_TOKEN ? runQuery(env, token, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => []) : [],
    ])
    const url = String(env.ALLOWED_ORIGIN || '').split(',')[0].trim().replace(/\/$/, '')
    const groups = []
    for (const g of ackReminderMessages(list.filter(x => x.row.dept !== 'sales'))) groups.push({ msg: g, t: handoffTarget(g.dept, {}) })
    const bySeller = {}
    for (const x of list.filter(y => y.row.dept === 'sales')) { const n = String(x.row.b.salesName || '').trim(); if (n) (bySeller[n] || (bySeller[n] = [])).push(x) }
    for (const [n, xs] of Object.entries(bySeller)) for (const g of ackReminderMessages(xs)) groups.push({ msg: g, t: { roles: [], names: [n] } })
    for (const { msg, t: tg } of groups) {
      // คนที่กดแจ้ง (byUid) ได้รู้ด้วยว่ายังไม่มีคนรับ
      const senders = [...new Set(msg.list.map(x => x.h.byUid).filter(Boolean))]
      const uids = [...new Set([...notifyTargets(users, staff, tg, ''), ...senders])]
      if (uids.length) { await commit(notificationWrites(env.FIREBASE_PROJECT_ID, uids, { type: 'handoff', title: msg.title, body: msg.body, link: msg.link }, nowIso, () => crypto.randomUUID().replace(/-/g, '').slice(0, 20))).catch(() => null); notified += uids.length }
      if (env.LINE_CHANNEL_ACCESS_TOKEN && !(lineLow ??= quotaReserved(await fetchLineQuota(env.LINE_CHANNEL_ACCESS_TOKEN)))) {
        const text = clipLine([msg.title, msg.body, url ? '👉 ' + url + msg.link : ''].filter(Boolean).join('\n'))
        const deptUids = notifyTargets(users, staff, tg, '')
        for (const to of handoffLineTargets(deptUids, users, staff, targets, tg.names)) await pushLine(env, to, text).catch(() => null)
      }
    }
  } catch {}
  const writes = list.map(x => ({ update: { name: `${base.replace('https://firestore.googleapis.com/v1/', '')}/bookings/${x.row.b.id}`, fields: { lastHandoff: toFsValue({ ...x.h, remindAt: nowIso }) } }, updateMask: { fieldPaths: ['lastHandoff'] }, currentDocument: { exists: true } }))
  for (let i = 0; i < writes.length; i += 200) await commit(writes.slice(i, i + 200)).catch(() => null)
  return { reminded: list.length, notified }
}

async function readSalesTarget(env, accessToken, userId) {
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/line_sales_targets/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${accessToken}` } })
    if (!res.ok) return null
    const doc = await res.json()
    const name = doc.fields?.name?.stringValue || ''
    // (v1.0.3089) ลาออกแล้ว (ทะเบียนพนักงาน status = inactive) → ไม่ถือเป็นทีมงานอีก ไม่ให้ดูข้อมูลลูกค้า/งาน
    if (name) {
      const staff = await runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'status', 'deleted']).catch(() => [])
      if (isFormerSeller(name, staff)) return null
    }
    return { name }
  } catch { return null }
}
// ตอบคำสั่ง "งาน" — งานค้างของเซลส์คนนี้ ณ ตอนนี้ (เนื้อหาเดียวกับข้อความ 9 โมงเช้า)
// (v1.0.1245) คำสั่ง LINE "รอรถ" — ใช้ตรรกะเดียวกับ LAMI/หน้าใบจอง (etaForBookings: รถว่าง → ขนส่ง → ใบสั่งรถ เรียงคนจองก่อน)
export const WAITCAR_BOOKING_FIELDS = ['status', 'custName', 'salesName', 'brand', 'model', 'colorOut', 'color', 'vin', 'bookingDate', 'deleted']
export const WAITCAR_VEHICLE_FIELDS = ['status', 'brand', 'model', 'color', 'vin', 'arrivedAt', 'eta', 'expectedDate', 'deleted']
export const WAITCAR_ORDER_FIELDS = ['status', 'brand', 'model', 'color', 'qty', 'expectedDate', 'orderNo', 'deleted']
export function waitCarText({ bookings, vehicles, orders, today, seller = '' }) {
  const mine = seller ? b => normSalesName(b.salesName) === normSalesName(seller) : () => true
  return waitEtaAnswer(vehicles, bookings, orders, { today, mine }).text
    .replace(/💡 เปิดใบจอง[^\n]*$/, '💡 รายละเอียดเพิ่ม: เปิดใบจองในแอป หรือ เมนูรถ › ตารางสีรถ')
}
async function buildForecastText(env, accessToken) {
  const [bookings, avail, transit, orders, customers] = await Promise.all([
    runQuery(env, accessToken, 'bookings', null, null, 5000, [...WAITCAR_BOOKING_FIELDS, 'createdAt']),
    runQuery(env, accessToken, 'vehicles', null, null, 3000, WAITCAR_VEHICLE_FIELDS, ['status', 'available']),
    runQuery(env, accessToken, 'vehicles', null, null, 3000, WAITCAR_VEHICLE_FIELDS, ['status', 'transit']),
    runQuery(env, accessToken, 'vehicle_orders', null, null, 2000, WAITCAR_ORDER_FIELDS).catch(() => []),
    runQuery(env, accessToken, 'customers', null, null, 5000, ['stage', 'isLost', 'temperature', 'interestedModel', 'interestedVariant', 'bookingId', 'createdAt', 'deleted']).catch(() => []),
  ])
  return forecastLineText({ vehicles: [...avail, ...transit], bookings, orders, customers, today: todayBangkok() })
}

// (v1.0.1258) คำตอบ "สั่งรถ" ทาง LINE + รายการสั่งแบบไม่มีชื่อลูกค้า (กดค้างคัดลอกส่งแบรนด์/ดีลเลอร์ได้)
export function forecastLineText({ vehicles, bookings, orders, customers, today, leadDays = 45 }) {
  const head = forecastAnswer(vehicles, bookings, orders, customers, { today, leadDays }).text
  const order = forecastOrderMessage(orderForecast({ bookings, vehicles, orders, customers, today, leadDays }), `${today.slice(8, 10)}/${today.slice(5, 7)}/${Number(today.slice(0, 4)) + 543}`)
  return head + (order ? '\n\n— คัดลอกส่งแบรนด์ได้ —\n' + order : '') + '\n\n💡 เปลี่ยนช่วงรอรถ/ดูแยกสี/ทำร่างใบสั่ง ที่ เมนูรถ › ตารางสีรถ'
}

async function buildWaitCarText(env, accessToken, seller) {
  const [bookings, avail, transit, orders] = await Promise.all([
    runQuery(env, accessToken, 'bookings', null, null, 5000, WAITCAR_BOOKING_FIELDS),
    runQuery(env, accessToken, 'vehicles', null, null, 3000, WAITCAR_VEHICLE_FIELDS, ['status', 'available']),
    runQuery(env, accessToken, 'vehicles', null, null, 3000, WAITCAR_VEHICLE_FIELDS, ['status', 'transit']),
    runQuery(env, accessToken, 'vehicle_orders', null, null, 2000, WAITCAR_ORDER_FIELDS).catch(() => []),
  ])
  return waitCarText({ bookings, vehicles: [...avail, ...transit], orders, today: todayBangkok(), seller })
}

async function buildTasksReply(env, accessToken, name, isOwner = false) {
  try {
    const { sections, today, data } = await buildMorningData(env, accessToken)
    const [staff, users] = await readStaffAndUsers(env, accessToken)
    const scope = isOwner ? { all: true } : teamScopeFor(name, staff, users)
    const mine = sectionsForScope(sections, scope, name)
    // (v1.0.1727) คนในฝ่าย (ตำแหน่ง/ชื่อผู้รับผิดชอบ) ได้คิวงานฝ่ายต่อท้าย "งาน" ด้วย
    let dept = ''
    if (!isOwner && name) {
      try {
        const u = (users || []).find(x => x && userNames(x, staff).includes(notifyNorm(name)))
        const dl = deptMorningLines(data.bookings, today, u?.role, { appUrl: env.ALLOWED_ORIGIN || '', names: [name, ...(u ? userNames(u, staff) : [])] })
        if (dl.length) dept = '\n\n' + dl.join('\n').replace(/☀️ /g, '')
      } catch {}
    }
    if (name) {
      // (v1.0.2871) งานในปฏิทินของคนนี้ (เช่น วันกำหนดจากประกาศที่โยนให้ AI อ่าน)
      const tt = dueTasksText(await runQuery(env, accessToken, 'tasks', null, null, 1000, ['title', 'dueDate', 'time', 'assignedTo', 'status', 'deleted']).catch(() => []), { today, name })
      if (tt) dept += '\n\n' + tt
    }
    if (scope.all || mine.length > 1 || (mine.length === 1 && normSalesName(mine[0].name) !== normSalesName(name))) {
      return clipLine(teamTasksText(mine, today, env.ALLOWED_ORIGIN) + dept)
    }
    if (!mine.length && dept) return clipLine(dept.trim())
    const goals = await readSalesGoals(env, accessToken, today.slice(0, 7))
    return clipLine(tasksReplyText(sections, name, today, env.ALLOWED_ORIGIN, sellerGoal(data, goals, name, today)) + dept)
  } catch { return '⚠️ ดึงงานค้างไม่สำเร็จ ลองใหม่อีกครั้งครับ' }
}
// (v1.0.1416) คาดคอมเซลส์สิ้นเดือนของคนนี้ จากคอมเฉลี่ยต่อคันของตัวเอง 3 เดือนก่อน — ประวัติไม่พอ/ไม่เคยกรอกคอม = ไม่ขึ้น
export function myComForecastLine(mine, today) {
  try {
    const x = incomeForecast({ bookings: mine, today })
    return x && x.per.com70 > 0 && x.moreCars > 0 ? `🔮 คาดคอมเซลส์สิ้นเดือน ≈ ${fmtBaht(x.com70)} (ถ้าส่งมอบได้อีก ≈ ${x.moreCars} คันตามคาด)` : null
  } catch { return null }
}
// คำสั่ง "ยอด" — ตัวเลขเดือนนี้ของเซลส์คนนี้ (นิยามเดียวกับรายงาน 18:00/หน้ารายได้รายเซลส์: ส่งมอบนับตามวันตัดตัวเลข)
export function myStatsText(data, name, today, goal = null) {
  const TH = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
  const month = today.slice(0, 7)
  const [y, m] = month.split('-').map(Number)
  const me = normSalesName(name)
  const mine = (data.bookings || []).filter(b => b && !b.deleted && normSalesName(b.salesName) === me)
  const dlv = mine.filter(b => DELIVERED_STATUSES.includes(b.status) && (b.cutDate || b.actualDeliveryDate || '').startsWith(month))
  const income = dlv.reduce((t, b) => t + (Number(b.totalIncome) || 0), 0)
  const missing = dlv.filter(b => !(Number(b.totalIncome) || 0)).length
  const booked = mine.filter(b => (b.bookingDate || '').startsWith(month) && !CANCELLED_STATUSES.includes(b.status)).length
  const cancelled = mine.filter(b => CANCELLED_STATUSES.includes(b.status) && (b.cancelDate || b.bookingDate || '').startsWith(month)).length
  const pending = mine.filter(b => PENDING_STATUSES.includes(b.status) && b.status !== 'ตัดตัวเลขรอส่งมอบ').length
  return [
    `📊 ยอดของคุณ${TH[m - 1]} ${y + 543}`,
    goal?.target ? `🎯 เป้าส่งมอบ: ${goal.done}/${goal.target} คัน (${Math.round(goal.done / goal.target * 100)}%)${goal.done >= goal.target ? ' ถึงเป้าแล้ว! 🎉' : ''}` : null,
    goal?.bonus?.length ? goal.bonus.join('\n') : null,
    `✅ ส่งมอบ: ${dlv.length} คัน · 💰 รายได้ ${income === 0 && missing && missing >= dlv.length ? `ยังไม่กรอก (${missing} คัน)` : `${fmtBaht(income)}${missing ? ` (ยังไม่กรอกรายได้ ${missing} คัน)` : ''}`}`,
    `📋 จองใหม่: ${booked} คัน${cancelled ? ` · ❌ ถอนจอง ${cancelled} คัน` : ''}`,
    `🚗 ใบจองที่ยังไม่ส่งมอบ: ${pending} คัน`,
    myQuoteMonthLine(data, name, month),
    myComForecastLine(mine, today),
  ].filter(Boolean).join('\n')
}
// (v1.0.1925) "ยอด" ของเซลส์: ใบเสนอราคาที่ออกเดือนนี้ ตกลง/ไม่เอา/ยังรอ (ใบที่ลูกค้าจองใน Sheet แล้วนับเป็นตกลง)
export function myQuoteMonthLine(data = {}, name = '', month = '') {
  const me = normSalesName(name)
  const qs = markBooked((data.quotes || []).filter(q => q && !q.deleted && q.status !== 'cancelled' && normSalesName(q.salesperson) === me && String(q.createdDate || '').startsWith(month)), { bookings: (data.bookings || []).filter(b => b && !b.deleted), customers: data.customers || [] })
  if (!qs.length) return null
  const won = qs.filter(q => q.status === 'accepted' || q.bookingId).length
  const lost = qs.filter(q => q.status === 'rejected' && !q.bookingId).length
  return `📄 ใบเสนอราคา: ออก ${qs.length} ใบ · ตกลง/จองแล้ว ${won} · ไม่เอา ${lost} · ยังรอ ${qs.length - won - lost}${won + lost ? ` (ปิดได้ ${Math.round(won / (won + lost) * 100)}%)` : ''}`
}
// (v1.0.2874) ตารางทั้งร้านของวันนี้/พรุ่งนี้ — ใช้ทั้ง "ตารางวันนี้" และเจ้าของพิมพ์ "พรุ่งนี้"
async function lineAgenda(env, accessToken, dayKey) {
  const day = dayKey === 'tomorrow' ? new Date(Date.parse(todayBangkok() + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10) : todayBangkok()
  const [bookings, testDrives, appointments, serviceAppts] = await Promise.all([
    runQuery(env, accessToken, 'bookings', null, null, 5000, ['status', 'deliveryDate', 'deliveryTime', 'bookingNo', 'custName', 'model', 'salesName', 'cancelDate', 'actualDeliveryDate', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'test_drives', 'date', 'DESCENDING', 300, ['date', 'time', 'status', 'staff', 'customerName', 'model', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'appointments', 'date', 'DESCENDING', 300, ['date', 'time', 'status', 'salesperson', 'custName', 'interestedIn', 'deleted']).catch(() => []),
    runQuery(env, accessToken, 'service_appointments', 'date', 'DESCENDING', 300, ['date', 'time', 'status', 'custName', 'model', 'plate', 'type', 'tech', 'deleted']).catch(() => []),
  ])
  return clipLine(agendaText(todayAgenda({ bookings, testDrives, appointments, serviceAppts }, day), { label: dayKey === 'tomorrow' ? 'พรุ่งนี้' : 'วันนี้' }))
}
// คำสั่ง "พรุ่งนี้" — นัดติดตาม/ส่งมอบ/ทดลองขับของเซลส์คนนี้ในวันพรุ่งนี้ (เทียบชื่อแบบเดียวกับเตือน 9 โมง)
// (v1.0.2027) ตารางนัด 7 วัน (สัปดาห์นี้ = วันนี้ + 6 วัน · สัปดาห์หน้า = จันทร์–อาทิตย์ถัดไป) แยกรายวัน เรียงตามเวลา
export function buildWeekText(data, name, today, mode = 'week', spanSpec = null) {
  const span = mode === 'span' && spanSpec ? spanRange(spanSpec, today) : null // (v1.0.2951)
  const add = (ymd, n) => { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
  const dowN = ymd => new Date(ymd + 'T00:00:00Z').getUTCDay()
  const from = span ? span.from : mode === 'nextweek' ? add(today, ((8 - dowN(today)) % 7) || 7) : today
  const to = span ? span.to : add(from, 6)
  const me = normSalesName(name)
  const team = !name // (v1.0.2874) เจ้าของ = นัดทั้งทีม + บอกชื่อเซลส์
  const isMe = n => team || normSalesName(n) === me
  const alive = rows => (rows || []).filter(r => r && !r.deleted)
  const inR = d => { const x = String(d || '').slice(0, 10); return x >= from && x <= to ? x : '' }
  const items = [
    ...alive(data.followups).filter(f => f.status === 'pending' && inR(f.dueDate) && isMe(f.salesperson)).map(f => ({ w: f.salesperson, d: inR(f.dueDate), t: /^\d{2}:\d{2}$/.test(f.time || '') ? f.time : '', ic: '📞', n: `${f.customerName || 'ลูกค้า'}${fuNoteShort(f.note) ? ' — ' + fuNoteShort(f.note) : ''}` })),
    ...alive(data.testDrives).filter(x => inR(x.date) && ['scheduled', 'confirmed'].includes(x.status || 'scheduled') && isMe(x.staff)).map(x => ({ w: x.staff, d: inR(x.date), t: x.time || '', ic: '🔑', n: `${x.customerName || 'ลูกค้า'}${x.model ? ` (${x.model})` : ''}` })),
    ...alive(data.appointments).filter(a => inR(a.date) && APPT_OPEN.includes(a.status || 'scheduled') && isMe(a.salesperson)).map(a => ({ w: a.salesperson, d: inR(a.date), t: a.time || '', ic: '🏬', n: `${a.custName || 'ลูกค้า'}${a.interestedIn ? ` (${a.interestedIn})` : ''}` })),
    ...alive(data.bookings).filter(b => inR(b.deliveryDate) && b.status !== 'ส่งมอบแล้ว' && !CANCELLED_STATUSES.includes(b.status) && isMe(b.salesName)).map(b => ({ w: b.salesName, d: inR(b.deliveryDate), t: b.deliveryTime || '', ic: '🚗', n: `ส่งมอบ ${b.custName || 'ลูกค้า'}${b.model ? ` (${b.model})` : ''}` })),
  ].sort((a, b) => a.d.localeCompare(b.d) || String(a.t || '99').localeCompare(String(b.t || '99')))
  const range = from === to ? '' : `(${formatThaiDate(from)}–${formatThaiDate(to)})`
  const label = span ? (from === to ? ` ${formatThaiDate(from)} ` : span.label) : mode === 'nextweek' ? 'สัปดาห์หน้า' : '7 วันนี้'
  // นัดโทรที่เลยกำหนดมาแล้ว (สัปดาห์นี้เท่านั้น) — เตือนบรรทัดเดียว
  const overdue = mode !== 'week' ? 0 : alive(data.followups).filter(f => f.status === 'pending' && String(f.dueDate || '').slice(0, 10) && String(f.dueDate).slice(0, 10) < today && isMe(f.salesperson)).length
  if (!items.length) return `📅 ${label} ${range} ยังไม่มีนัด${team ? 'ทั้งทีม' : `ของ "${name}"`} ครับ${overdue ? `\n⚠️ นัดโทรเลยกำหนด ${overdue} ราย — พิมพ์ "งาน"` : ''}\nนัดลูกค้า: นัดวิภา พรุ่งนี้ บ่าย 2`.replace(/ {2,}/g, ' ')
  const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
  const out = [`📅 ตารางนัด${label}${team ? 'ทั้งทีม' : 'ของคุณ'} ${range} · ${items.length} รายการ`.replace(/ {2,}/g, ' ')]
  let cur = '', shown = 0
  for (const it of items) {
    if (shown >= 40) { out.push(`…และอีก ${items.length - shown} รายการ (ดูในแอป หน้า ปฏิทินงาน)`); break }
    if (it.d !== cur) { cur = it.d; const n = items.filter(x => x.d === cur).length; out.push('', `${it.d === today ? '📍 วันนี้' : it.d === add(today, 1) ? 'พรุ่งนี้' : DOW[dowN(it.d)]} ${it.d.slice(8, 10)}/${it.d.slice(5, 7)} · ${n} รายการ`) }
    out.push(`  ${it.ic} ${it.t ? it.t + ' ' : ''}${it.n}${team && it.w ? ` (${it.w})` : ''}`); shown++
  }
  if (overdue) out.push('', `⚠️ นัดโทรเลยกำหนดอีก ${overdue} ราย — พิมพ์ "งาน" ดูรายชื่อ`)
  return out.join('\n')
}
export function buildTomorrowText(data, name, today) {
  const [y, m, d] = today.split('-').map(Number)
  const tmr = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
  const me = normSalesName(name)
  const isMe = n => normSalesName(n) === me
  const alive = rows => (rows || []).filter(r => r && !r.deleted)
  const fus = alive(data.followups).filter(f => f.status === 'pending' && String(f.dueDate || '').slice(0, 10) === tmr && isMe(f.salesperson))
    .sort((a, b) => String(a.time || '99').localeCompare(String(b.time || '99'))) // (v1.0.2015) นัดโทรมีเวลา
  const dlv = alive(data.bookings).filter(b => (b.deliveryDate || '').slice(0, 10) === tmr && b.status !== 'ส่งมอบแล้ว' && !CANCELLED_STATUSES.includes(b.status) && isMe(b.salesName))
    .sort((a, b) => String(a.deliveryTime || '').localeCompare(String(b.deliveryTime || '')))
  const tds = alive(data.testDrives).filter(t => (t.date || '').slice(0, 10) === tmr && ['scheduled', 'confirmed'].includes(t.status || 'scheduled') && isMe(t.staff))
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
  const apts = alive(data.appointments).filter(a => (a.date || '').slice(0, 10) === tmr && APPT_OPEN.includes(a.status || 'scheduled') && isMe(a.salesperson))
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
  if (!fus.length && !dlv.length && !tds.length && !apts.length) return `📅 พรุ่งนี้ (${formatThaiDate(tmr)}) ยังไม่มีนัดของ "${name}" ครับ\nพิมพ์ "นัด เบอร์ พรุ่งนี้" เพื่อนัดลูกค้าได้เลย`
  const cap = (arr, f) => [...arr.slice(0, 10).map(f), ...(arr.length > 10 ? [`  - …และอีก ${arr.length - 10} ราย`] : [])]
  return [
    `📅 งานพรุ่งนี้ของคุณ (${formatThaiDate(tmr)})`,
    ...(dlv.length ? ['', `🚗 ส่งมอบรถ ${dlv.length} คัน`, ...cap(dlv, b => `  - ${b.deliveryTime ? b.deliveryTime + ' ' : ''}${b.custName || 'ลูกค้า'}${b.model ? ` (${b.model})` : ''}`)] : []),
    ...(tds.length ? ['', `🔑 ทดลองขับ ${tds.length} ราย`, ...cap(tds, t => `  - ${t.time ? t.time + ' ' : ''}${t.customerName || 'ลูกค้า'}${t.model ? ` (${t.model})` : ''}`)] : []),
    ...(apts.length ? ['', `🏬 นัดเข้าโชว์รูม ${apts.length} ราย`, ...cap(apts, a => `  - ${a.time ? a.time + ' ' : ''}${a.custName || 'ลูกค้า'}${a.interestedIn ? ` (${a.interestedIn})` : ''}`)] : []),
    ...(fus.length ? ['', `📞 นัดติดตาม ${fus.length} ราย`, ...cap(fus, f => `  - ${/^\d{2}:\d{2}$/.test(f.time || '') ? f.time + ' ' : ''}${f.customerName || 'ลูกค้า'}${fuNoteShort(f.note) ? ' — ' + fuNoteShort(f.note) : ''}`)] : []),
  ].join('\n')
}
async function readStaffAndUsers(env, accessToken) {
  const [staff, users] = await Promise.all([
    runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'uid', 'managerId', 'managerIds', 'deleted', 'status']).catch(() => []),
    runQuery(env, accessToken, 'users', null, null, 1000, ['role', 'displayName', 'groupWide']).catch(() => []),
  ])
  return [staff, users]
}

// ขอบเขตงานที่คนนี้ควรเห็นตามตำแหน่ง (ตรงกับ src/core/hierarchy.js): แอดมิน/เจ้าของบริษัท/groupWide = ทั้งทีม,
// คนอื่น = ตัวเอง + ลูกทีมทุกระดับตาม staff.managerId/managerIds — คืน { all: true } หรือ { names: Set(ชื่อ normalize) }
export function teamScopeFor(name, staff, users) {
  const key = normSalesName(name)
  const keysOf = s => [`${s.firstName || ''}${s.lastName || ''}`, s.firstName, s.nickname].map(normSalesName).filter(Boolean)
  const alive = (staff || []).filter(s => s && !s.deleted)
  const me = alive.find(s => normSalesName(`${s.firstName || ''}${s.lastName || ''}`) === key) || alive.find(s => keysOf(s).includes(key))
  const user = (users || []).find(u => (me?.uid && u.id === me.uid) || (key && normSalesName(u.displayName) === key))
  if (user && (['owner', 'admin'].includes(user.role) || user.groupWide === true)) return { all: true }
  const names = new Set(key ? [key] : [])
  if (!me) return { names }
  keysOf(me).forEach(n => names.add(n))
  const managers = s => (Array.isArray(s.managerIds) && s.managerIds.length ? s.managerIds : (s.managerId ? [s.managerId] : []))
  const queue = [me.id]
  const seen = new Set()
  while (queue.length) {
    const id = queue.shift()
    if (seen.has(id)) continue
    seen.add(id)
    alive.filter(s => managers(s).includes(id)).forEach(c => { keysOf(c).forEach(n => names.add(n)); queue.push(c.id) })
  }
  return { names }
}

// ส่วนงานที่อยู่ในขอบเขต เรียงของตัวเองขึ้นก่อน
export function sectionsForScope(sections, scope, selfName = '') {
  const list = scope?.all ? [...(sections || [])] : (sections || []).filter(s => scope?.names?.has(normSalesName(s.name)))
  const self = normSalesName(selfName)
  return list.sort((a, b) => Number(normSalesName(b.name) === self) - Number(normSalesName(a.name) === self))
}

export function teamTasksText(sections, today, appUrl = '') {
  if (!sections.length) return '✅ ตอนนี้ทีมของคุณไม่มีงานค้างครับ'
  return clipLine([
    '📋 งานค้างของทีมตอนนี้',
    `🗓 ${formatThaiDate(today)} · 👥 ${sections.length} คน`,
    '',
    sections.map(s => s.text).join('\n\n'),
    '',
    appUrl ? `👉 ดูรายละเอียด: ${String(appUrl).replace(/\/+$/, '')}/crm/my-day` : null,
  ].filter(l => l !== null).join('\n'))
}

export function tasksReplyText(sections, name, today, appUrl = '', goal = null) {
  const m = matchSalesTargets(sections, [{ name, userId: '-' }])[0]
  if (m) return buildPersonalReminder(m.section, today, appUrl, goal).replace('☀️ งานค้างของคุณเช้านี้', '📋 งานค้างของคุณตอนนี้')
  return [`✅ ตอนนี้ไม่มีงานค้างของ "${name}" ครับ`,
    goal?.target ? `🎯 เป้าเดือนนี้: ส่งมอบแล้ว ${goal.done}/${goal.target} คัน` : null,
    '(ถ้าคิดว่ามีงาน ตรวจว่าชื่อที่ลงทะเบียนตรงกับชื่อเซลส์/ผู้ดูแลในแอป)'].filter(Boolean).join('\n')
}
async function deleteSalesTarget(env, accessToken, userId) {
  await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/line_sales_targets/${encodeURIComponent(userId)}`, {
    method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => {})
}
// ลูกค้าทัก LINE OA → สร้างลูกค้าใหม่ (ที่มา LINE) ครั้งแรกครั้งเดียวต่อ LINE userId ไม่สร้างให้เซลส์ที่ลงทะเบียนไว้
// ถ้าเปิด AUTO_ASSIGN_LINE_LEADS="1" ด้วย: แจกให้เซลส์ที่ลงทะเบียน LINE ไว้แบบวนคิว (คนละรายเรียงตามชื่อ)
// สร้างนัดติดตามวันที่ 1/3/7 (แผนเดียวกับ src/utils/leadFollowups.js) และส่ง LINE บอกเซลส์คนนั้นทันที
// (v1.0.1128) หลังเก็บข้อความลูกค้า LINE (OA หลัก/OA ทีม/OA ส่วนตัว): สร้างลีด + AI ตอบอัตโนมัติ ตามที่เปิดไว้ในแอป
// (หน้าเชื่อมช่องทาง > 🤖 ตอบอัตโนมัติ) — ล้มเหลวตรงไหนก็ไม่กระทบ webhook
async function afterCustomerLine(env, accessToken, ev, chan) {
  try {
    const userId = ev?.source?.userId
    if (!userId || !accessToken || ev.type !== 'message' || (ev.source.type && ev.source.type !== 'user')) return
    const inbox = await readInboxAuto(env, accessToken)
    const text = ev.message?.type === 'text' ? ev.message.text : ''
    if (inbox.autoLead) await captureLineLead(env, accessToken, userId, text, { autoAssign: inbox.autoAssign, onlineAssign: inbox.onlineAssign, chan }).catch(() => {})
    // (v1.0.1139) ลูกค้าพิมพ์เบอร์มา → ใส่เบอร์ให้ลูกค้าที่ผูก LINE นี้ (ถ้ายังไม่มีเบอร์)
    if (text) await fillPhoneFromChat(env, accessToken, { field: 'lineUserId', value: userId, text, channelLabel: chan?.name ? `LINE ${chan.name}` : 'LINE OA' }).catch(() => null)
    const token = chan?.token || env.LINE_CHANNEL_ACCESS_TOKEN
    // (v1.0.1248) ลูกค้าถามสถานะรถ/รถมาเมื่อไหร่ → ตอบจากใบจองจริงของ LINE นี้ (สวิตช์ statusAsk) แล้วไม่ต้องให้ AI ตอบซ้ำ
    const threadId = lineThreadId(userId, chan?.id || '')
    const answered = await handleStatusAsk({
      enabled: inbox.statusAsk, userId, text, today: todayBangkok(),
      query: (col, fields, eq) => runQuery(env, accessToken, col, null, null, 5000, fields, eq),
      send: lineReplySender(token, ev.replyToken),
      record: t => recordBotReply(env, accessToken, { threadId, text: t, by: '🤖 แจ้งสถานะรถ' }).catch(() => null),
    }).catch(() => false)
    if (answered) return
    await aiAutoReply(env, accessToken, {
      threadId: lineThreadId(userId, chan?.id || ''), channel: chan?.id || 'main', platform: 'line', isText: ev.message?.type === 'text',
      send: lineReplySender(token, ev.replyToken),
    })
  } catch { /* ไม่ให้ webhook ล้ม */ }
}

async function captureLineLead(env, accessToken, userId, firstText, opts = {}) {
  const autoAssign = opts.autoAssign ?? env.AUTO_ASSIGN_LINE_LEADS === '1'
  const chan = opts.chan || null
  const base = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
  const sales = await fetch(`${base}/line_sales_targets/${encodeURIComponent(userId)}`, { headers })
  if (sales.ok) return null
  const q = await fetch(`${base}:runQuery`, {
    method: 'POST', headers,
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'customers' }], where: { fieldFilter: { field: { fieldPath: 'lineUserId' }, op: 'EQUAL', value: { stringValue: userId } } }, limit: 1 } }),
  })
  const found = q.ok ? await q.json() : []
  if (!q.ok || (Array.isArray(found) && found.some(r => r.document))) return null
  let displayName = ''
  try {
    const p = await fetch(`https://api.line.me/v2/bot/profile/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${chan?.token || env.LINE_CHANNEL_ACCESS_TOKEN}` } })
    if (p.ok) displayName = (await p.json()).displayName || ''
  } catch { /* ไม่มีชื่อก็สร้างได้ */ }

  let assignee = null
  let companyId = env.LINE_LEAD_COMPANY_ID || null
  // (v1.0.3411) เปิด "แจกลีดออนไลน์ให้ทีมออนไลน์" → ใช้คิวทีมออนไลน์ก่อน (แจ้ง LINE ถ้าคนนั้นลงทะเบียน LINE ไว้)
  if (opts.onlineAssign) {
    const s = await pickOnlineSeller(env, accessToken, fetch).catch(() => null)
    if (s?.name) {
      const targets = await runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
      const t = (targets || []).find(x => x && x.userId && normSalesName(x.name) === normSalesName(s.name))
      assignee = { name: s.name, userId: t?.userId || '', online: true }
      if (!companyId && s.companyId) companyId = s.companyId
    }
  }
  if (autoAssign && !assignee) {
    const targets = await runQuery(env, accessToken, 'line_sales_targets', null, null, 500, ['name', 'userId']).catch(() => [])
    const rr = await fetch(`${base}/system_integrations/line_lead_rr`, { headers }).then(r => (r.ok ? r.json() : {})).catch(() => ({}))
    assignee = pickNextSales(targets, rr.fields?.lastName?.stringValue || '')
    if (assignee) {
      await fetch(`${base}/system_integrations/line_lead_rr`, {
        method: 'PATCH', headers, body: JSON.stringify({ fields: { lastName: { stringValue: assignee.name }, at: { timestampValue: new Date().toISOString() } } }),
      }).catch(() => {})
      // ใส่บริษัทของเซลส์คนนั้นให้ลูกค้า (ไม่งั้นกฎความปลอดภัยของฐานข้อมูลจะซ่อนลูกค้าจากเซลส์)
      if (!companyId) {
        const staff = await runQuery(env, accessToken, 'staff', null, null, 1000, ['firstName', 'lastName', 'nickname', 'companyId', 'companyIds']).catch(() => [])
        companyId = staffCompanyFor(staff, assignee.name)
      }
    }
  }

  const now = new Date().toISOString()
  const fields = buildLineLeadFields({ userId, displayName, firstText, now, companyId, assignedTo: assignee?.name || '' })
  if (assignee?.online) fields.autoOnline = { booleanValue: true }
  // id ตายตัวต่อ LINE userId — ลูกค้าพิมพ์รัวหลายข้อความพร้อมกัน webhook มาหลายครั้งพร้อมกันก็สร้างได้คนเดียว (ซ้ำ = 409)
  const res = await fetch(`${base}/customers?documentId=${encodeURIComponent(lineLeadDocId(userId))}`, { method: 'POST', headers, body: JSON.stringify({ fields }) })
  if (!res.ok) return false
  if (!assignee) return true
  const created = await res.json().catch(() => ({}))
  const customerId = String(created.name || '').split('/').pop()
  const customerName = fields.firstName.stringValue + (fields.lastName.stringValue ? ' ' + fields.lastName.stringValue : '')
  for (const f of buildLineFollowupFields({ customerId, customerName, salesperson: assignee.name, companyId, today: todayBangkok(), now })) {
    await fetch(`${base}/followups`, { method: 'POST', headers, body: JSON.stringify({ fields: f }) }).catch(() => {})
  }
  if (assignee.userId) await pushLine(env, assignee.userId, buildNewLineLeadNotice({ customerName, firstText, customerId, appUrl: env.ALLOWED_ORIGIN }))
  return true
}

export const lineLeadDocId = userId => `line_${String(userId).replace(/[^A-Za-z0-9_-]/g, '')}`

// วนคิวเซลส์: เรียงตามชื่อ (ตัดชื่อซ้ำ) แล้วเลือกคนถัดจากคนที่ได้ล่าสุด — export ไว้เทส
export function pickNextSales(targets, lastName) {
  const seen = new Set()
  const list = (targets || [])
    .filter(t => t && t.userId && String(t.name || '').trim())
    .filter(t => { const k = normSalesName(t.name); if (seen.has(k)) return false; seen.add(k); return true })
    .sort((a, b) => normSalesName(a.name).localeCompare(normSalesName(b.name)))
  if (!list.length) return null
  const i = list.findIndex(t => normSalesName(t.name) === normSalesName(lastName))
  return list[(i + 1) % list.length]
}

// หา companyId ของพนักงานจากชื่อ (ชื่อ-นามสกุล หรือชื่อเล่น) — ไม่เจอคืน null
export function staffCompanyFor(staff, name) {
  const key = normSalesName(name)
  const s = (staff || []).find(x => [`${x.firstName || ''}${x.lastName || ''}`, x.firstName, x.nickname].some(n => n && normSalesName(n) === key))
  if (!s) return null
  return (Array.isArray(s.companyIds) && s.companyIds[0]) || s.companyId || null
}

// นัดติดตาม 3 ครั้ง (+1, +3, +7 วัน) ในรูป Firestore REST fields — ต้องตรงกับ LEAD_FOLLOWUP_PLAN ใน src/utils/leadFollowups.js
const LINE_FOLLOWUP_PLAN = [
  { days: 1, type: 'call', note: 'ครั้งที่ 1: โทรแนะนำตัว ถามความต้องการ งบ และรุ่นที่สนใจ' },
  { days: 3, type: 'line', note: 'ครั้งที่ 2: ส่งรูป สเปก และโปรโมชันรุ่นที่สนใจทาง LINE' },
  { days: 7, type: 'call', note: 'ครั้งที่ 3: ชวนทดลองขับ หรือนัดเข้าโชว์รูม' },
]
export function buildLineFollowupFields({ customerId, customerName, salesperson, companyId = null, today, now }) {
  const str = v => ({ stringValue: String(v ?? '') })
  const [y, m, d] = today.split('-').map(Number)
  return LINE_FOLLOWUP_PLAN.map(p => ({
    customerId: str(customerId), customerName: str(customerName), phone: str(''), vehicleModel: str(''),
    salesperson: str(salesperson), type: str(p.type), purpose: str('ติดตาม Lead ใหม่'), note: str(p.note),
    dueDate: str(new Date(Date.UTC(y, m - 1, d + p.days)).toISOString().slice(0, 10)), status: str('pending'), result: str(''),
    autoLead: { booleanValue: true }, companyId: companyId ? str(companyId) : { nullValue: null },
    createdAt: { timestampValue: now }, updatedAt: { timestampValue: now },
  }))
}

export function buildNewLineLeadNotice({ customerName, firstText, customerId, appUrl = '' }) {
  return clipLine([
    '🧲 ลูกค้าใหม่จาก LINE OA มอบให้คุณดูแล',
    `👤 ${customerName}`,
    firstText ? `💬 "${String(firstText).slice(0, 300)}"` : '',
    '📞 นัดติดตามให้แล้ว: พรุ่งนี้, อีก 3 วัน, อีก 7 วัน',
    'ตอบลูกค้าได้ในแอป LINE Official Account',
    appUrl && customerId ? `👉 ${String(appUrl).replace(/\/+$/, '')}/crm/customers?id=${encodeURIComponent(customerId)}` : '',
  ].filter(Boolean).join('\n'))
}

// เอกสารลูกค้าแบบเดียวกับที่แอปสร้าง (ดู src/utils/quickLead.js) ในรูป Firestore REST fields — export ไว้เทส
// companyId ว่าง = เห็นเฉพาะเจ้าของโปรแกรม/ผู้ดูทั้งกลุ่ม (ตาม firestore.rules) — ตั้ง var LINE_LEAD_COMPANY_ID ให้เซลส์บริษัทนั้นเห็นด้วย
export function buildLineLeadFields({ userId, displayName, firstText, now, companyId = null, assignedTo = '' }) {
  const str = v => ({ stringValue: String(v ?? '') })
  const parts = String(displayName || '').trim().split(/\s+/).filter(Boolean)
  const note = firstText ? `ทักมาทาง LINE OA: "${String(firstText).slice(0, 200)}"` : 'ทักมาทาง LINE OA'
  return {
    firstName: str(parts[0] || 'ลูกค้า LINE'), lastName: str(parts.slice(1).join(' ')),
    phone: str(''), lineId: str(displayName ? `LINE: ${displayName}` : 'LINE OA'), lineUserId: str(userId), email: str(''),
    interestedModel: str(''), source: str('line'), temperature: { nullValue: null }, assignedTo: str(assignedTo),
    vip: { booleanValue: false }, notes: str(note), budget: { integerValue: '0' }, occupation: str(''), monthlyIncome: { integerValue: '0' },
    stage: str('pp'), isLost: { booleanValue: false }, lostReason: str(''), lostAt: { nullValue: null }, bookingId: { nullValue: null },
    tags: { arrayValue: { values: [str('LINE OA')] } }, companyId: companyId ? str(companyId) : { nullValue: null },
    stageChangedAt: str(now), createdAt: { timestampValue: now }, updatedAt: { timestampValue: now },
  }
}

async function pushLine(env, to, text, opts = {}) {
  const res = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
    // (v1.0.1845) ยาวเกิน 5,000 ตัวอักษร → หลายข้อความในคำขอเดียว (ไม่ถูกปฏิเสธทั้งก้อน)
    body: JSON.stringify({ to, messages: lineMessages(text, opts) }),
  }).catch(() => null)
  if (res?.ok) return { sent: true }
  const data = res ? await res.json().catch(() => ({})) : {}
  return { sent: false, error: data.message || `LINE ${res?.status || 'network error'}` }
}

// ── Firestore REST — runQuery (ไม่มี where — กัน composite index) ──
// equal = [field, 'ค่า string'] — กรองเท่ากับ 1 field (ใช้ index ฟิลด์เดียวที่ Firestore สร้างให้อัตโนมัติ ไม่ต้องเพิ่ม composite index)
// after = ชื่อเอกสารเต็มตัวสุดท้ายของหน้าก่อน (ดึงหน้าถัดไปเรียงตาม __name__ — ค่าเริ่มต้นของ Firestore อยู่แล้ว
// จึงไม่ต้องมี index เพิ่ม)
export function buildStructuredQuery(collectionId, orderField, direction, limit, fields, equal, after = null) {
  const structuredQuery = { from: [{ collectionId }], limit }
  // orderBy ตัดเอกสารที่ไม่มี field นั้นทิ้งเงียบๆ — ส่ง null เมื่อต้องการทุกเอกสารจริง
  if (orderField) structuredQuery.orderBy = [{ field: { fieldPath: orderField }, direction }]
  if (fields) structuredQuery.select = { fields: fields.map(fieldPath => ({ fieldPath })) }
  if (equal) structuredQuery.where = { fieldFilter: { field: { fieldPath: equal[0] }, op: 'EQUAL', value: { stringValue: String(equal[1]) } } }
  if (after && !orderField) {
    structuredQuery.orderBy = [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }]
    structuredQuery.startAt = { values: [{ referenceValue: after }], before: false }
  }
  return structuredQuery
}
// ไม่ได้เรียงตาม field (orderField = null) แล้วได้ครบ limit พอดี = อาจมีมากกว่านั้น → ดึงหน้าถัดไปต่อ (สูงสุด MAX_QUERY_PAGES หน้า)
// เดิมดึงแค่ limit แรก ข้อมูลเกินนั้นหายเงียบๆ จากรายงาน (ใบจอง/ลูกค้าเกิน 5,000)
export const MAX_QUERY_PAGES = 4
export async function runQuery(env, accessToken, collectionId, orderField, direction, limit, fields, equal) {
  const out = []
  let after = null
  for (let page = 0; page < (orderField ? 1 : MAX_QUERY_PAGES); page++) {
    const structuredQuery = buildStructuredQuery(collectionId, orderField, direction, limit, fields, equal, after)
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents:runQuery`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery }),
    })
    if (!res.ok) throw new Error(`Firestore runQuery(${collectionId}) ${res.status}`)
    const rows = await res.json()
    const docs = (Array.isArray(rows) ? rows : []).filter(r => r.document).map(r => r.document)
    docs.forEach(d => { const o = cleanRow(docToObject(d)); out.push(collectionId === 'customers' ? healStage(o) : o) })
    if (docs.length < limit || !docs[docs.length - 1]?.name) break
    after = docs[docs.length - 1].name
  }
  return out
}
// (v1.0.1414) ช่องวันที่ของใบจองต้องเป็นข้อความ 'YYYY-MM-DD…' — ถ้ามีใบไหนเก็บเป็นตัวเลข (เลขวันที่ของ Excel)/อย่างอื่น
// รายงาน 18:00/09:00/สรุปสัปดาห์ทั้งฉบับเคยล้มได้จากใบเดียว (.slice is not a function) → แปลงเลข Excel เป็นวันที่ ที่เหลือเป็นค่าว่าง
export const BOOKING_DATE_FIELDS = ['bookingDate', 'cutDate', 'actualDeliveryDate', 'deliveryDate', 'cancelDate', 'submitDate', 'createdAt', 'deliveryTime']
export function cleanBookingDates(b) {
  if (!b) return b
  for (const f of BOOKING_DATE_FIELDS) {
    const v = b[f]
    if (v == null || typeof v === 'string') continue
    if (f !== 'deliveryTime' && typeof v === 'number' && v > 20000 && v < 80000) b[f] = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10)
    else b[f] = ''
  }
  for (const f of ['custName', 'model', 'salesName', 'status', 'brand']) if (b[f] != null && typeof b[f] !== 'string') b[f] = String(b[f])
  return b
}
// (v1.0.1415) แบบเดียวกันกับทุกคอลเลกชัน (ลูกค้า/นัด/ทดลองขับ ฯลฯ): ช่องวันที่ (ชื่อลงท้าย Date/At หรือ date) ที่ไม่ใช่ข้อความ
// → เลข Excel แปลงเป็นวันที่ / อื่นๆ ค่าว่าง · ช่องชื่อ/สถานะที่ไม่ใช่ข้อความ → แปลงเป็นข้อความ (เดิมใบเดียวทำทั้งรายงานล้ม)
const DATE_KEY = /(?:Date|At)$|^date$|^dueDate$/
const TEXT_KEYS = new Set(['assignedTo', 'salesName', 'firstName', 'lastName', 'custName', 'model', 'interestedModel', 'stage', 'status', 'temperature', 'brand', 'title', 'reEnquiredModel', 'phone', 'source'])
export function cleanRow(o) {
  if (!o || typeof o !== 'object') return o
  for (const [k, v] of Object.entries(o)) {
    if (v == null || typeof v === 'string') continue
    if (DATE_KEY.test(k)) o[k] = typeof v === 'number' && v > 20000 && v < 80000 ? new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10) : ''
    else if (TEXT_KEYS.has(k) && typeof v !== 'object') o[k] = String(v)
    else if (TEXT_KEYS.has(k)) o[k] = ''
  }
  return o
}
function docToObject(doc) {
  const obj = { id: doc.name.split('/').pop() }
  for (const [k, v] of Object.entries(doc.fields || {})) obj[k] = decodeFsValue(v)
  return obj
}
export function decodeFsValue(v) {
  if (v.stringValue !== undefined) return v.stringValue
  if (v.integerValue !== undefined) return Number(v.integerValue)
  if (v.doubleValue !== undefined) return v.doubleValue
  if (v.booleanValue !== undefined) return v.booleanValue
  if (v.timestampValue !== undefined) return v.timestampValue
  if (v.nullValue !== undefined) return null
  if (v.mapValue !== undefined) {
    const o = {}
    for (const [k, vv] of Object.entries(v.mapValue.fields || {})) o[k] = decodeFsValue(vv)
    return o
  }
  if (v.arrayValue !== undefined) return (v.arrayValue.values || []).map(decodeFsValue)
  return null
}

// ── Firebase Service Account → Firestore access token (เหมือน getFcmAccessToken() ใน comms-send.js) ──
function getFirestoreAccessToken(env) {
  return getGoogleAccessToken(env, FIRESTORE_SCOPE)
}
async function getGoogleAccessToken(env, scope) {
  let sa
  try { sa = JSON.parse(env.FIRESTORE_SERVICE_ACCOUNT_JSON) } catch { return null }
  if (!sa.client_email || !sa.private_key) return null

  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'RS256', typ: 'JWT' }
  const claim = { iss: sa.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claim))}`

  let signature
  try {
    const key = await importPkcs8(sa.private_key)
    const sigBuf = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))
    signature = b64urlFromBuffer(sigBuf)
  } catch { return null }

  const jwt = `${unsigned}.${signature}`
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${jwt}`,
  })
  if (!res.ok) return null
  const data = await res.json()
  return data.access_token || null
}
async function importPkcs8(pem) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----/, '').replace(/-----END PRIVATE KEY-----/, '').replace(/\s+/g, '')
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return crypto.subtle.importKey('pkcs8', bytes.buffer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
}
function b64url(str) {
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function b64urlFromBuffer(buf) {
  let binary = ''
  new Uint8Array(buf).forEach(b => { binary += String.fromCharCode(b) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// ── Firebase ID token auth (เหมือน comms-send.js — ใช้กับ /test-send และ /preview เท่านั้น) ──
async function requireStaff(request, env) {
  const authHeader = request.headers.get('Authorization') || ''
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!idToken) return { error: 'Unauthorized — missing token', status: 401 }
  const verified = await verifyFirebaseToken(idToken, env.FIREBASE_API_KEY)
  if (!verified) return { error: 'Unauthorized — invalid token', status: 401 }
  if (!(await isAuthorizedStaff(idToken, verified.localId, env))) {
    return { error: 'Unauthorized — บัญชีนี้ยังไม่ได้รับอนุมัติให้เป็นพนักงาน', status: 403 }
  }
  return { uid: verified.localId }
}
async function verifyFirebaseToken(idToken, apiKey) {
  if (!apiKey) return null
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    })
    if (!res.ok) return null
    const data = await res.json()
    return data.users?.[0] || null
  } catch { return null }
}
// (v1.0.1074) อีเมลไม่ตรงกับเจ้าของโปรแกรม → ดู users/{uid}.programOwner (สิทธิ์ผูกกับรหัสบัญชี เปลี่ยนอีเมลแล้วไม่หาย)
export async function withProgramOwnerFlag(verified, idToken, env, fetchFn = fetch) {
  if (!verified) return null
  if (isProgramOwnerUser(verified) || !env.FIREBASE_PROJECT_ID || !verified.localId) return verified
  try {
    const res = await fetchFn(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${verified.localId}`, { headers: { Authorization: `Bearer ${idToken}` } })
    if (!res.ok) return verified
    const f = (await res.json()).fields || {}
    // ต้องเป็น role owner ด้วย — พนักงานแก้ role ตัวเองไม่ได้ จึงปลอดภัยแม้ rules ใหม่ยังไม่ได้ deploy
    return (f.programOwner?.booleanValue === true && f.role?.stringValue === 'owner') ? { ...verified, programOwner: true } : verified
  } catch { return verified }
}
// role + ชื่อพนักงาน (ใช้กับ /social/* — ต้องรู้ว่าเป็นผู้จัดการไหมและใครเป็นคนตอบแชต)
async function staffInfo(idToken, uid, env) {
  if (!env.FIREBASE_PROJECT_ID || !uid) return null
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/users/${uid}`, { headers: { Authorization: `Bearer ${idToken}` } })
    if (!res.ok) return null
    const f = (await res.json()).fields || {}
    const role = f.role?.stringValue || 'viewer'
    const expiresAt = f.accessExpiresAt?.timestampValue || null
    if (expiresAt && new Date(expiresAt).getTime() < Date.now()) return null
    if (!STAFF_ROLES.includes(role)) return null
    return { role, name: f.displayName?.stringValue || f.email?.stringValue || '' }
  } catch { return null }
}
async function isAuthorizedStaff(idToken, uid, env) {
  const projectId = env.FIREBASE_PROJECT_ID
  if (!projectId || !uid) return false
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${uid}`, {
      headers: { Authorization: `Bearer ${idToken}` },
    })
    if (!res.ok) return false
    const doc = await res.json()
    const f = doc.fields || {}
    const role = f.role?.stringValue || 'viewer'
    const expiresAt = f.accessExpiresAt?.timestampValue || null
    if (expiresAt && new Date(expiresAt).getTime() < Date.now()) return false
    return STAFF_ROLES.includes(role)
  } catch { return false }
}

// ── วันที่ตามเวลาไทยจริง (Cloudflare Workers รันเป็น UTC เสมอ) — export ไว้เพื่อเทสตรงๆ ─────────
export function todayBangkok() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}
export function daysSinceBangkok(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  const then = Date.UTC(y, m - 1, d)
  const [ty, tm, td] = todayBangkok().split('-').map(Number)
  const now = Date.UTC(ty, tm - 1, td)
  return Math.floor((now - then) / 86400000)
}
export function formatThaiDate(dateStr) {
  // (v1.0.1029) DD/MM/YYYY (พ.ศ.) ทั้งระบบ ตามที่เจ้าของกำหนด
  const [y, m, d] = dateStr.split('-').map(Number)
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y + 543}`
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } })
}

// (v1.0.3262) กรมธรรม์จากทุกหน้าที่กรอกประกันได้ รวมเป็นชุดเดียว (เดิมรายงานเช้า/LINE อ่านแค่หน้าต่ออายุ) · อ่านไม่ได้ = ว่าง
async function loadInsurance(env, token) {
  const F = ['customerId', 'phone', 'insurer', 'expiryDate', 'endDate', 'status', 'type', 'plate', 'vehiclePlate', 'policyNo', 'deleted']
  const got = await Promise.all(INS_COLS.map(c => runQuery(env, token, c, null, null, 3000, F).catch(() => [])))
  return unifyInsurance(Object.fromEntries(INS_COLS.map((c, i) => [c, got[i] || []])))
}
