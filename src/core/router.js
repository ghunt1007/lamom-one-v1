import { rememberAfterLogin, takeAfterLogin } from '../utils/afterLogin.js'
import { setState, getState, showToast } from './store.js'
import { consumeModalBack, modalBackPending, afterModalBack } from '../utils/modalBack.js'
import { trackPageListeners, dropPageListeners } from './pageListeners.js'
import { getModuleForPath, hasModuleAccess, loadRolePermissions } from './permissions.js'
import { stopPageWatchers } from './pageWatchers.js'

const routes = {
  '/':              () => import('../pages/Dashboard.js'),
  '/login':         () => import('../pages/Login.js'),
  '/help':          () => import('../pages/settings/UserManual.js'),
  // M1 CRM
  '/crm':           () => import('../pages/crm/CrmDashboard.js'),
  '/crm/leads':     () => import('../pages/crm/Customers.js'), // leads merged into unified Customers workspace (stage='lead'/'pp')
  '/crm/pipeline':  () => import('../pages/crm/Pipeline.js'),
  '/crm/programs': () => import('../pages/crm/SalesPrograms.js'),
  '/crm/warroom':   () => import('../pages/crm/WarRoom.js'),
  '/crm/customers': () => import('../pages/crm/Customers.js'),
  '/crm/bookings':  () => import('../pages/crm/Bookings.js'),
  '/crm/deepal-portal': () => import('../pages/crm/DeepalPortal.js'),
  '/crm/command': () => import('../pages/crm/CommandCenter.js'),
  '/crm/sales-income': () => import('../pages/crm/SalesIncome.js'),
  '/crm/my-day': () => import('../pages/crm/MyDay.js'),
  '/crm/action-plan': () => import('../pages/crm/ActionPlan.js'),
  '/crm/predelivery': () => import('../pages/crm/PreDelivery.js'),
  // M2 DMS
  '/dms':           () => import('../pages/dms/DmsDashboard.js'),
  '/dms/stock':     () => import('../pages/dms/Stock.js'),
  '/dms/orders':    () => import('../pages/dms/VehicleOrders.js'),
  '/dms/pdi':       () => import('../pages/dms/PDI.js'),
  // M3 Service
  '/service':       () => import('../pages/service/ServiceDashboard.js'),
  '/service/jobs':  () => import('../pages/service/JobCards.js'),
  '/service/parts': () => import('../pages/service/Parts.js'),
  // M4 Marketing
  '/marketing':     () => import('../pages/marketing/MarketingDashboard.js'),
  // M5 Finance
  '/finance':       () => import('../pages/finance/FinanceDashboard.js'),
  '/finance/margin':() => import('../pages/finance/Margin.js'),
  '/finance/gp-foc': () => import('../pages/finance/GpFoc.js'),
  '/finance/commission': () => import('../pages/finance/Commission.js'),
  // M6 HR
  '/hr':            () => import('../pages/hr/HrDashboard.js'),
  '/hr/staff':      () => import('../pages/hr/Staff.js'),
  // M7 Training
  '/training':      () => import('../pages/training/TrainingDashboard.js'),
  // M8 Analytics
  '/analytics':     () => import('../pages/analytics/AnalyticsDashboard.js'),
  // M10 Gamification
  '/gamification':  () => import('../pages/gamification/GamificationDashboard.js'),
  // M11 Insurance
  '/insurance':     () => import('../pages/insurance/Insurance.js'),
  // M12 Documents
  '/documents':  () => import('../pages/documents/DocumentStudio.js'),
  '/documents/library': () => import('../pages/documents/FileLibrary.js'),
  // M13 AI Officers
  '/ai/personal': () => import('../pages/ai/PersonalAI.js'),
  '/ai':         () => import('../pages/ai/AiOfficers.js'),
  '/ai/team':    () => import('../pages/ai/AgentTeam.js'),
  // M14 Communication Hub
  '/tasks':      () => import('../pages/tasks/Tasks.js'),
  '/calendar':   () => import('../pages/tasks/Calendar.js'),
  '/notes':      () => import('../pages/tasks/Notes.js'),
  // Finance extras
  '/finance/pl':      () => import('../pages/finance/PL.js'),
  '/finance/payroll': () => import('../pages/finance/Payroll.js'),
  // M18 Integrations
  '/integrations':  () => import('../pages/integrations/Integrations.js'),
  // M20 B2B Portal
  '/b2b':           () => import('../pages/b2b/B2BPortal.js'),
  // M15 Communication Hub
  '/comms':         () => import('../pages/comms/CommHub.js'),
  // M16 V8 Migration
  '/migration':     () => import('../pages/migration/V8Migration.js'),
  // M17 Quality & Compliance
  '/quality':       () => import('../pages/quality/QualityCompliance.js'),
  // HR extras
  '/hr/leave':          () => import('../pages/hr/Leave.js'),
  '/hr/attendance':     () => import('../pages/hr/Attendance.js'),
  '/hr/kpi':            () => import('../pages/hr/KpiManagement.js'),
  '/hr/targets':        () => import('../pages/hr/TeamTargets.js'),
  '/hr/employee-kpi':   () => import('../pages/hr/EmployeeKpi.js'),
  '/hr/expense':        () => import('../pages/hr/ExpenseClaims.js'),
  // Service extras
  '/service/appointment': () => import('../pages/service/ServiceAppointment.js'),
  '/service/loaner':      () => import('../pages/service/LoanerCar.js'),
  // Finance extras
  '/finance/cashflow':  () => import('../pages/finance/CashFlow.js'),
  '/finance/invoice':   () => import('../pages/finance/Invoice.js'),
  '/finance/application': () => import('../pages/finance/FinanceApplication.js'),
  // CRM extras
  '/crm/portal':        () => import('../pages/crm/CustomerPortal.js'),
  // Marketing extras
  '/marketing/campaigns': () => import('../pages/marketing/CampaignBuilder.js'),
  '/marketing/social':    () => import('../pages/marketing/SocialHub.js'),
  '/marketing/channels':  () => import('../pages/marketing/SocialChannels.js'),
  // HR extras
  '/hr/shift':            () => import('../pages/hr/ShiftSchedule.js'),
  // CRM extras
  '/crm/lostdeals':       () => import('../pages/crm/LostDealAnalysis.js'),
  // Analytics extras
  '/analytics/reports':   () => import('../pages/analytics/ReportCenter.js'),
  // CRM extras
  '/crm/testdrive':     () => import('../pages/crm/TestDrive.js'),
  '/crm/complaints':    () => import('../pages/crm/Complaints.js'),
  // Notifications
  '/notifications':     () => import('../pages/notifications/NotificationCenter.js'),
  // Multi-Branch
  '/settings/branches': () => import('../pages/settings/BranchSettings.js'),
  '/settings/org-companies': () => import('../pages/settings/OrgCompanies.js'),
  '/settings/master-data': () => import('../pages/settings/MasterData.js'),
  // CRM extras
  '/crm/showroom':  () => import('../pages/crm/ShowroomAppointment.js'),
  // Service extras
  '/service/warranty': () => import('../pages/service/WarrantyManagement.js'),
  // DMS extras
  '/dms/suppliers':    () => import('../pages/dms/SupplierManagement.js'),
  '/dms/stockvalue':   () => import('../pages/dms/StockValuation.js'),
  '/dms/compare':      () => import('../pages/dms/VehicleComparison.js'),
  // HR extras
  '/hr/recruitment': () => import('../pages/hr/Recruitment.js'),
  // CRM extras
  '/crm/followup':   () => import('../pages/crm/FollowUp.js'),
  '/crm/loyalty':    () => import('../pages/crm/CustomerLoyalty.js'),
  // Service extras
  '/service/inspection': () => import('../pages/service/VehicleInspection.js'),
  // Finance extras
  '/finance/budget': () => import('../pages/finance/BudgetPlanning.js'),
  // Marketing extras
  '/marketing/events': () => import('../pages/marketing/EventManagement.js'),
  // Analytics extras
  '/analytics/kpi':    () => import('../pages/analytics/CompanyKpi.js'),
  '/analytics/sales-metrics': () => import('../pages/analytics/SalesMetrics.js'),
  // Analytics extras
  '/analytics/forecast':  () => import('../pages/analytics/SalesForecast.js'),
  '/analytics/delivery-forecast': () => import('../pages/analytics/DeliveryForecast.js'),
  '/analytics/seller-deliveries': () => import('../pages/analytics/SellerDeliveries.js'),
  '/analytics/year-summary': () => import('../pages/analytics/YearSummary.js'),
  // Finance extras
  '/finance/tax':         () => import('../pages/finance/TaxReport.js'),
  '/finance/withholding-tax': () => import('../pages/finance/WithholdingTax.js'),
  '/finance/billing-run':     () => import('../pages/finance/BillingRun.js'),
  // Service extras
  '/service/parts-order': () => import('../pages/service/PartsOrder.js'),
  '/service/history':     () => import('../pages/service/ServiceHistory.js'),
  // CRM extras
  '/crm/feedback':        () => import('../pages/crm/CustomerFeedback.js'),
  // HR extras
  '/hr/performance':      () => import('../pages/hr/Performance.js'),
  // Analytics extras
  '/analytics/customers': () => import('../pages/analytics/CustomerInsights.js'),
  // Marketing extras
  '/marketing/leads':     () => import('../pages/marketing/LeadGeneration.js'),
  // Finance extras
  '/finance/tracker':     () => import('../pages/finance/FinanceApplication2.js'),
  // DMS extras
  '/dms/receiving':       () => import('../pages/dms/VehicleReceiving.js'),
  // CRM extras
  '/crm/quotation':       () => import('../pages/crm/QuotationBuilder.js'),
  // Settings extras
  '/settings/audit':      () => import('../pages/settings/AuditLog.js'),
  '/settings/errors':     () => import('../pages/settings/ErrorLog.js'),
  // Analytics extras
  '/analytics/operations':() => import('../pages/analytics/OperationsDashboard.js'),
  // Insurance extras
  '/insurance/renewal':   () => import('../pages/insurance/InsuranceRenewal.js'),
  // Training extras
  '/training/courses':    () => import('../pages/training/TrainingCourse.js'),
  // Quality extras
  '/quality/sop':         () => import('../pages/quality/SopManagement.js'),
  // B2B extras
  '/b2b/fleet':           () => import('../pages/b2b/FleetManagement.js'),
  // Service extras
  '/service/ev-diagnostic': () => import('../pages/service/EVDiagnostic.js'),
  // Gamification extras
  '/gamification/leaderboard': () => import('../pages/gamification/Leaderboard.js'),
  // Comms extras
  '/comms/inbox': () => import('../pages/comms/CommInbox.js'),
  // AI extras
  '/ai/lami': () => import('../pages/ai/LamiBrain.js'),
  // Document extras
  '/documents/contracts': () => import('../pages/documents/ContractManager.js'),
  // Comms extras
  '/comms/broadcast': () => import('../pages/comms/Broadcast.js'),
  // Integration extras
  '/integrations/settings': () => import('../pages/settings/IntegrationSettings.js'),
  // Finance extras
  '/finance/credit': () => import('../pages/finance/CreditControl.js'),
  // HR extras
  '/hr/orgchart': () => import('../pages/hr/OrgChart.js'),
  // Quality extras
  '/quality/compliance': () => import('../pages/quality/ComplianceCheck.js'),
  '/quality/legal-reference': () => import('../pages/quality/LegalReference.js'),
  // Analytics extras
  '/analytics/profit': () => import('../pages/analytics/ProfitAnalysis.js'),
  // DMS extras
  '/dms/transfer': () => import('../pages/dms/VehicleTransfer.js'),
  // Marketing extras
  '/marketing/content': () => import('../pages/marketing/ContentCalendar.js'),
  // Service extras
  '/service/recall': () => import('../pages/service/RecallManagement.js'),
  // B2B extras
  '/b2b/partners': () => import('../pages/b2b/PartnerPortal.js'),
  // Migration extras
  '/migration/mapping': () => import('../pages/migration/DataMapping.js'),
  // Finance extras
  '/finance/sales-budget': () => import('../pages/finance/SalesBudget.js'),
  '/finance/assets': () => import('../pages/finance/AssetManagement.js'),
  // Gamification extras
  '/gamification/badges': () => import('../pages/gamification/Badges.js'),
  // Training extras
  '/training/progress': () => import('../pages/training/TrainingProgress.js'),
  // Analytics extras
  '/analytics/journey': () => import('../pages/analytics/CustomerJourney.js'),
  // Settings extras
  '/settings/notifications': () => import('../pages/settings/NotificationSettings.js'),
  // CRM extras
  '/crm/segments': () => import('../pages/crm/CustomerSegmentation.js'),
  // DMS extras
  '/dms/testdrive-schedule': () => import('../pages/dms/TestDriveScheduler.js'),
  // Finance extras
  '/finance/expenses': () => import('../pages/finance/ExpenseApproval.js'),
  // Service extras
  '/service/packages': () => import('../pages/service/ServicePackage.js'),
  '/service/maintenance-schedule': () => import('../pages/service/MaintenanceSchedule.js'),
  // CRM extras
  '/crm/referral': () => import('../pages/crm/ReferralProgram.js'),
  // Analytics extras
  '/analytics/by-model': () => import('../pages/analytics/SalesByModel.js'),
  // Finance/HR extras
  '/finance/payroll-detail': () => import('../pages/hr/PayrollDetail.js'),
  // Quality extras
  '/quality/satisfaction': () => import('../pages/quality/CustomerSatisfaction.js'),
  // Settings extras
  // UserActivity.js was a hardcoded DEMO_LOGS duplicate of AuditLog.js (Firestore audit_log) — aliased directly, matching the /crm/leads → Customers.js pattern
  '/settings/activity': () => import('../pages/settings/AuditLog.js'),
  // Service extras
  '/service/charging': () => import('../pages/service/ChargingStation.js'),
  // DMS extras
  '/dms/pricelist': () => import('../pages/dms/PriceList.js'),
  // Marketing extras
  '/marketing/promotions': () => import('../pages/marketing/PromotionEngine.js'),
  // HR extras
  '/hr/performance-review': () => import('../pages/hr/PerformanceReview.js'),
  // Finance extras
  '/finance/po': () => import('../pages/finance/PurchaseOrder.js'),
  // AI extras
  '/ai/sales-coach': () => import('../pages/ai/SalesCoach.js'),
  // B2B extras
  '/b2b/quotes': () => import('../pages/b2b/CorporateQuote.js'),
  // AI extras
  '/ai/insights': () => import('../pages/ai/AiInsights.js'),
  // Training extras
  '/training/certification': () => import('../pages/training/Certification.js'),
  // Finance extras
  '/finance/goals': () => import('../pages/finance/FinancialGoals.js'),
  // Service extras
  '/service/technicians': () => import('../pages/service/TechnicianSchedule.js'),
  // CRM extras
  '/crm/walkin': () => import('../pages/crm/WalkIn.js'),
  // Analytics extras
  '/analytics/daily': () => import('../pages/analytics/DailyReport.js'),
  // Settings extras
  '/settings/backup': () => import('../pages/settings/BackupRestore.js'),
  '/settings/page-usage': () => import('../pages/settings/PageUsage.js'), // (2026-11-02) หน้าไหนมีข้อมูลจริง — เจ้าของโปรแกรม
  // CRM extras
  '/crm/lifecycle': () => import('../pages/crm/CustomerLifecycle.js'),
  // Analytics extras
  '/analytics/stock': () => import('../pages/analytics/StockAnalysis.js'),
  // Finance extras
  '/finance/monthly-close': () => import('../pages/finance/MonthlyClose.js'),
  // Quality extras
  '/quality/audit-schedule': () => import('../pages/quality/AuditSchedule.js'),
  // HR extras
  '/hr/onboarding': () => import('../pages/hr/Onboarding.js'),
  // AI extras
  '/ai/pricing': () => import('../pages/ai/PricingAdvisor.js'),
  // Service extras
  '/service/ev-battery': () => import('../pages/service/EVBattery.js'),
  // Marketing extras
  '/marketing/reviews': () => import('../pages/quality/CustomerSatisfaction.js'),
  '/marketing/monthly-goals': () => import('../pages/marketing/MonthlyCampaignGoals.js'),
  // B2B extras
  '/b2b/fleet-quote': () => import('../pages/b2b/FleetQuote.js'),
  // Finance extras
  '/finance/vat': () => import('../pages/finance/VatReport.js'),
  // DMS extras
  '/dms/reservation': () => import('../pages/dms/VehicleReservation.js'),
  // Analytics extras
  '/analytics/monthly': () => import('../pages/analytics/MonthlyTrend.js'),
  // HR extras
  '/hr/salary-scale': () => import('../pages/hr/SalaryScale.js'),
  // Migration extras
  '/migration/export': () => import('../pages/migration/DataExport.js'),
  // Comms extras
  '/comms/sms': () => import('../pages/comms/SMSMarketing.js'),
  // Service extras
  // (v1.0.480) PartsInventory.js ถูกลบแล้ว — เป็นหน้า CRUD ซ้ำกับ Parts.js (/service/parts) เต็มรูปแบบ
  // อ่าน/เขียน collection 'parts' ตัวเดียวกัน ให้ URL เก่านี้ (เผื่อมี bookmark/ลิงก์ค้างอยู่) ยังใช้ได้โดย
  // แสดงหน้า Parts.js แทน ไม่ต้องมี route "ตาย" ที่พังทันทีที่กด
  '/service/parts-inventory': () => import('../pages/service/Parts.js'),
  // Insurance extras
  '/insurance/claims': () => import('../pages/insurance/InsuranceClaims.js'),
  // Gamification extras
  '/gamification/challenges': () => import('../pages/gamification/Challenges.js'),
  // Document extras
  '/documents/templates': () => import('../pages/documents/DocumentTemplates.js'),
  // Settings extras
  '/settings/api-keys': () => import('../pages/settings/ApiKeys.js'),
  // Training extras
  '/training/quiz': () => import('../pages/training/TrainingQuiz.js'),
  // CRM extras
  '/crm/birthdays': () => import('../pages/crm/BirthdayGreetings.js'),
  // DMS extras
  '/dms/tradein': () => import('../pages/dms/TradeIn.js'),
  // HR extras
  '/hr/documents': () => import('../pages/hr/StaffDocuments.js'),
  // Marketing extras
  '/marketing/roi': () => import('../pages/marketing/MarketingROI.js'),
  // Service extras
  '/service/reminders': () => import('../pages/service/ServiceReminder.js'),
  // Finance extras
  '/finance/debt': () => import('../pages/finance/DebtCollection.js'),
  // AI extras
  '/ai/lead-scoring': () => import('../pages/ai/LeadScoring.js'),
  // Analytics extras
  '/analytics/branches': () => import('../pages/analytics/BranchComparison.js'),
  '/analytics/sales-channel': () => import('../pages/analytics/SalesChannelComparison.js'),
  '/analytics/dept-ops': () => import('../pages/analytics/DeptOperationsDashboard.js'),
  // Comms extras
  '/comms/templates': () => import('../pages/comms/ChatTemplates.js'),
  // DMS extras
  '/dms/vin-lookup': () => import('../pages/dms/VinDecoder.js'),
  // HR extras
  '/hr/overtime': () => import('../pages/hr/OvertimeTracking.js'),
  // CRM extras
  '/crm/winback': () => import('../pages/crm/WinBack.js'),
  '/crm/wake-leads': () => import('../pages/crm/WakeLeads.js'),
  // Service extras
  '/service/wash': () => import('../pages/service/WashQueue.js'),
  // Finance extras
  '/finance/commission-rules': () => import('../pages/finance/CommissionRules.js'),
  // Settings extras
  '/settings/holidays': () => import('../pages/settings/HolidayCalendar.js'),
  // B2B extras
  '/b2b/partner-commission': () => import('../pages/b2b/PartnerCommission.js'),
  // Quality extras
  '/quality/incidents': () => import('../pages/quality/IncidentReport.js'),
  // DMS extras
  '/dms/accessories': () => import('../pages/dms/AccessoryShop.js'),
  '/dms/custom-orders': () => import('../pages/dms/CustomOrder.js'),
  // HR extras
  '/hr/meetings': () => import('../pages/hr/TeamMeeting.js'),
  // Analytics extras
  '/analytics/funnel': () => import('../pages/analytics/ConversionFunnel.js'),
  // Service extras
  '/service/pickup': () => import('../pages/service/CourtesyCar.js'),
  // CRM extras
  '/crm/notes': () => import('../pages/crm/CustomerNotes.js'),
  // Finance extras
  '/finance/petty-cash': () => import('../pages/finance/PettyCash.js'),
  // Marketing extras
  '/marketing/line-oa': () => import('../pages/marketing/LineOaManager.js'),
  // Insurance extras
  '/insurance/compare': () => import('../pages/insurance/InsuranceCompare.js'),
  // HR extras
  '/hr/skills': () => import('../pages/hr/SkillMatrix.js'),
  // Comms extras
  '/comms/calls': () => import('../pages/comms/CallLog.js'),
  // DMS extras
  '/dms/delivery-calendar': () => import('../pages/dms/DeliveryCalendar.js'),
  // Quality extras
  '/quality/pdpa': () => import('../pages/quality/PdpaConsent.js'),
  // Analytics extras
  '/analytics/service': () => import('../pages/analytics/ServiceAnalytics.js'),
  // DMS extras
  '/dms/plates': () => import('../pages/dms/PlateTracking.js'),
  // CRM extras
  '/crm/vip': () => import('../pages/crm/CustomerLoyalty.js'),
  // Gamification extras
  '/gamification/rewards': () => import('../pages/gamification/RewardStore.js'),
  // Training extras
  '/training/knowledge': () => import('../pages/training/KnowledgeBase.js'),
  // Finance extras
  '/finance/loan-calc': () => import('../pages/finance/LoanCalculator.js'),
  // HR extras
  '/hr/announcements': () => import('../pages/hr/Announcements.js'),
  '/hr/memo': () => import('../pages/hr/InternalMemo.js'),
  // DMS extras
  '/dms/demo-fleet': () => import('../pages/dms/DemoFleet.js'),
  // Quality extras
  '/quality/5s': () => import('../pages/quality/FiveS.js'),
  // AI extras
  '/ai/ask': () => import('../pages/ai/AiAssistantChat.js'),
  '/ai/doc-reader': () => import('../pages/ai/DocReader.js'),
  // Finance extras
  '/finance/bank-recon': () => import('../pages/finance/BankReconciliation.js'),
  // DMS extras
  '/dms/keys': () => import('../pages/dms/KeyManagement.js'),
  // CRM extras
  '/crm/duplicates': () => import('../pages/crm/DuplicateManager.js'),
  // Settings extras
  '/settings/health': () => import('../pages/settings/SystemHealth.js'),
  // Analytics extras
  '/analytics/executive': () => import('../pages/analytics/ExecutiveSummary.js'),
  // Service extras
  '/service/estimate': () => import('../pages/service/RepairEstimate.js'),
  // Settings extras
  '/settings/about': () => import('../pages/settings/About.js'),
  // Finance extras
  '/finance/cashier': () => import('../pages/finance/CashierDesk.js'),
  // HR extras
  '/hr/offboarding': () => import('../pages/hr/Offboarding.js'),
  // B2B extras
  '/b2b/gov-bidding': () => import('../pages/b2b/GovBidding.js'),
  // Service extras
  '/service/lounge': () => import('../pages/service/WaitingLounge.js'),
  // DMS extras
  '/dms/photos': () => import('../pages/dms/CarPhotos.js'),
  // Analytics extras
  '/analytics/parts': () => import('../pages/analytics/PartsAnalytics.js'),
  // Marketing extras
  '/marketing/event-checkin': () => import('../pages/marketing/EventCheckin.js'),
  // Finance extras
  '/finance/charging-cost': () => import('../pages/finance/ChargingRevenue.js'),
  // DMS extras
  '/dms/floorplan': () => import('../pages/dms/FloorPlanFinance.js'),
  // HR extras
  '/hr/loans': () => import('../pages/hr/StaffLoan.js'),
  // Service extras
  '/service/roadside': () => import('../pages/service/RoadsideAssist.js'),
  // DMS extras
  '/dms/stock-audit': () => import('../pages/dms/StockAudit.js'),
  // CRM extras
  '/crm/map': () => import('../pages/crm/CustomerMap.js'),
  // Settings extras
  '/settings/security': () => import('../pages/settings/SecuritySettings.js'),
  '/settings/data-retention': () => import('../pages/settings/DataRetention.js'),
  '/settings/company-data-cleanup': () => import('../pages/settings/CompanyDataCleanup.js'),
  '/settings/users-manage': () => import('../pages/settings/UserManagement.js'),
  '/settings/my-account': () => import('../pages/settings/MyAccount.js'),
  // CRM extras
  '/crm/quote-compare': () => import('../pages/crm/QuotationCompare.js'),
  // Service extras
  '/service/warranty-claim': () => import('../pages/service/WarrantyClaim.js'),
  // DMS extras
  '/dms/delivery':        () => import('../pages/dms/DeliveryNote.js'),
  '/dms/consignment':     () => import('../pages/dms/ConsignmentVehicle.js'),
  '/dms/aging':           () => import('../pages/dms/VehicleAging.js'),
  '/dms/special-edition': () => import('../pages/dms/SpecialEdition.js'),
  // Service extras
  '/service/bay':         () => import('../pages/service/BayManagement.js'),
  '/service/surveyor':    () => import('../pages/service/SurveyorAppointment.js'),
  // Finance extras
  '/finance/deposit':     () => import('../pages/finance/DepositManagement.js'),
  '/finance/breakeven':   () => import('../pages/finance/BreakEven.js'),
  // HR extras
  '/hr/disciplinary':     () => import('../pages/hr/DisciplinaryRecords.js'),
  '/hr/succession':       () => import('../pages/hr/SuccessionPlanning.js'),
  '/hr/grievances':       () => import('../pages/hr/StaffGrievances.js'),
  // Insurance extras
  '/insurance/ncb':       () => import('../pages/insurance/NoClaim.js'),
  // CRM extras
  '/crm/fleet':           () => import('../pages/crm/FleetCorporate.js'),
  '/crm/voice-crm':       () => import('../pages/crm/VoiceCrm.js'),
  '/crm/clv':             () => import('../pages/crm/CustomerLifetimeValue.js'),
  '/crm/churn':           () => import('../pages/crm/ChurnPrediction.js'),
  // DMS extras
  '/dms/model-year':      () => import('../pages/dms/ModelYearChangeover.js'),
  '/dms/licenses':        () => import('../pages/dms/DealerLicense.js'),
  // Training extras
  '/training/competitor': () => import('../pages/training/CompetitorIntel.js'),
  // Analytics extras
  '/analytics/market-share': () => import('../pages/analytics/MarketShare.js'),
  // DMS extras
  '/dms/qr-vehicle':     () => import('../pages/dms/QrVehicle.js'),
  '/dms/homologation':   () => import('../pages/dms/Homologation.js'),
  // Integrations
  '/integrations/webhooks': () => import('../pages/integrations/WebhookBuilder.js'),
  // Documents extras
  '/documents/form-builder': () => import('../pages/documents/FormBuilder.js'),
  // Settings extras
  '/settings/digital-signage': () => import('../pages/settings/DigitalSignage.js'),
  // TV / Kiosk Display — จอทีวีโชว์รูมเต็มจอ
  '/tv':                 () => import('../pages/TvDisplay.js'),
  // AI extras
  '/ai/upsell':          () => import('../pages/ai/UpsellAdvisor.js'),
  // Service extras
  '/service/ev-range':   () => import('../pages/service/EvRangePlanner.js'),
  '/service/recall-tracker': () => import('../pages/service/RecallTracker.js'),
  // CRM extras
  '/crm/loyalty-tiers':  () => import('../pages/crm/CustomerLoyalty.js'),
  // HR extras
  '/hr/expense-ocr':     () => import('../pages/hr/ExpenseOcr.js'),
  // B2B extras
  '/b2b/fleet-gps':      () => import('../pages/b2b/FleetGps.js'),
  // Settings extras
  '/settings/sms-otp':   () => import('../pages/settings/SmsOtp.js'),
  // Batch 9 extras
  '/marketing/lead-sources':   () => import('../pages/marketing/LeadSources.js'),
  '/dms/td-cert':              () => import('../pages/dms/TdCert.js'),
  '/service/tech-kpi':         () => import('../pages/service/TechKpi.js'),
  '/finance/bank-partners':    () => import('../pages/finance/BankPartners.js'),
  '/finance/rate-sheets':      () => import('../pages/finance/FinanceRateSheets.js'),
  // เดิมเป็นหน้าแยกต่างหาก (Anniversary.js) ซ้ำซ้อนกับ BirthdayGreetings.js — คำนวณครบรอบซื้อรถ
  // จากใบจองจริงเหมือนกัน แต่ Anniversary.js ผูกวันที่ "วันนี้" ไว้ตายตัว (2026-06-14 ค้างมากว่าเดือน)
  // และปนข้อมูลตัวอย่างกับข้อมูลจริงเข้าด้วยกันเสมอ ปุ่ม "ส่งของขวัญ"/"Auto-Notify" ก็ไม่เคยทำงานจริง
  // เลย รวมเป็นหน้าเดียวกับ BirthdayGreetings.js (ที่แก้ให้ส่ง SMS จริงแล้ว) แทนการดูแล 2 ที่ซ้ำกัน
  '/crm/anniversary':          () => import('../pages/crm/BirthdayGreetings.js'),
  '/dms/reserve-lock':         () => import('../pages/dms/ReserveLock.js'),
  // Vehicle Database
  '/dms/vehicle-db':           () => import('../pages/dms/VehicleDatabase.js'),
  // Batch 15
  '/service/bp':               () => import('../pages/service/BodyRepair.js'),
  '/marketing/ai-content':     () => import('../pages/marketing/AiContentFactory.js'),
  '/finance/payment':          () => import('../pages/finance/PaymentGateway.js'),
  '/comms/meetings':           () => import('../pages/comms/MeetingMinutes.js'),
  '/insurance/policy':         () => import('../pages/insurance/Insurance.js'),
  '/documents/checklist':      () => import('../pages/documents/ChecklistEngine.js'),
  // Batch 14
  '/analytics/model-profit':       () => import('../pages/analytics/ModelProfitability.js'),
  '/comms/escalation':             () => import('../pages/comms/EscalationRules.js'),
  '/b2b/leasing':                  () => import('../pages/b2b/LeasingManagement.js'),
  '/gamification/missions':        () => import('../pages/gamification/DailyMissions.js'),
  '/analytics/report-builder':     () => import('../pages/analytics/ReportBuilder.js'),
  '/dms/ev-station':               () => import('../pages/dms/EvStation.js'),
  // Batch 13
  '/crm/deal-coach':                    () => import('../pages/crm/DealCoach.js'),
  '/dms/gov-docs':                      () => import('../pages/dms/GovDocs.js'),
  '/finance/vendor':                    () => import('../pages/finance/VendorManagement.js'),
  '/analytics/seasonal':                () => import('../pages/analytics/SeasonalTrends.js'),
  '/training/bot':                      () => import('../pages/training/TrainingBot.js'),
  '/finance/compliance-calendar':       () => import('../pages/finance/ComplianceCalendar.js'),
  // Batch 12
  '/crm/price-negotiation':  () => import('../pages/crm/PriceNegotiation.js'),
  '/service/quick-lane':     () => import('../pages/service/QuickLane.js'),
  '/hr/welfare':             () => import('../pages/hr/Welfare.js'),
  '/finance/target-actual':  () => import('../pages/finance/TargetActual.js'),
  '/analytics/ev-adoption':  () => import('../pages/analytics/EvAdoption.js'),
  '/dms/model-config':       () => import('../pages/dms/ModelConfig.js'),
  // Batch 11
  '/marketing/utm-tracker':      () => import('../pages/marketing/UtmTracker.js'),
  '/marketing/digital-showroom': () => import('../pages/marketing/DigitalShowroom.js'),
  '/finance/receipt-auto':       () => import('../pages/finance/ReceiptAuto.js'),
  '/finance/energy':             () => import('../pages/finance/EnergyUtility.js'),
  '/quality/maintenance':        () => import('../pages/quality/Maintenance.js'),
  '/training/product-knowledge': () => import('../pages/training/ProductKnowledge.js'),
  // Batch 10
  '/marketing/sentiment':      () => import('../pages/marketing/SentimentAnalysis.js'),
  '/marketing/landing-pages':  () => import('../pages/marketing/LandingPages.js'),
  '/finance/refund':           () => import('../pages/finance/Refund.js'),
  '/finance/installment':      () => import('../pages/finance/Installment.js'),
  '/dms/color-matrix':         () => import('../pages/dms/ColorMatrix.js'),
  '/dms/used-car':             () => import('../pages/dms/UsedCar.js'),
  // Batch 8 extras
  '/service/warranty-expiry':  () => import('../pages/service/WarrantyExpiry.js'),
  '/service/parts-rma':        () => import('../pages/service/PartsRma.js'),
  '/crm/csat':                 () => import('../pages/crm/Csat.js'),
  '/hr/bonus-pool':            () => import('../pages/hr/BonusPool.js'),
  '/finance/multi-currency':   () => import('../pages/finance/MultiCurrency.js'),
  '/marketing/social-analytics': () => import('../pages/marketing/SocialAnalytics.js'),
  // Batch 7 extras
  '/service/reschedule-ai':    () => import('../pages/service/RescheduleAi.js'),
  '/analytics/carbon':         () => import('../pages/analytics/CarbonFootprint.js'),
  '/dms/price-history':        () => import('../pages/dms/PriceHistory.js'),
  '/crm/referral-qr':          () => import('../pages/crm/ReferralQr.js'),
  '/hr/mood-survey':            () => import('../pages/hr/MoodSurvey.js'),
  '/finance/charging-revenue': () => import('../pages/finance/ChargingRevenue.js'),
  // Settings extras
  '/settings/whitelabel': () => import('../pages/settings/WhiteLabel.js'),
  // Settings extras
  '/settings/daily-report': () => import('../pages/settings/DailyReportSettings.js'),
  // M11 Settings
  '/settings':      () => import('../pages/settings/Settings.js'),
  '/settings/company': () => import('../pages/settings/Company.js'),
  '/settings/roles':   () => import('../pages/settings/Roles.js'),
}

const publicRoutes = ['/login']

let currentCleanup = null
let renderGen = 0  // increments on every navigate — stale async renders abort

let routerApp = null
let popBound = false
// (v1.0.3282) ลิงก์ในหน้า (<a href="/finance/pl">) เปิดหน้าใหม่ในตัว ไม่โหลดทั้งโปรแกรมซ้ำ · Ctrl/⌘/คลิกกลาง = แท็บใหม่ตามปกติ
export function pageOfLink(e, a, origin) {
  if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return ''
  if ((a.target && a.target !== '_self') || a.hasAttribute('download')) return ''
  let u
  try { u = new URL(a.href, origin) } catch { return '' }
  return u.origin === origin && (routes[u.pathname] || MERGED_ROUTES[u.pathname]) ? u.pathname + u.search + u.hash : ''
}
function onPageLink(e) {
  const to = pageOfLink(e, e.target.closest?.('a[href]'), location.origin)
  if (!to || !getState('user')) return
  e.preventDefault()
  document.querySelectorAll('.modal-overlay').forEach(m => m.remove())
  navigate(to)
}
export function initRouter(appEl) {
  // (v1.0.965) กดย้อนกลับ/ไปข้างหน้า = ออกจากหน้าเดิม → ปิดหน้าต่างที่ค้างจากหน้าเดิม (เช่น รายละเอียดใบจองที่เปิดจากปฏิทิน)
  // ไม่งั้นกลับมาแล้วยังมีหน้าต่างเก่าบังอยู่ — ทำเฉพาะปุ่มย้อนกลับจริงของเบราว์เซอร์ (isTrusted) — popstate ที่โค้ดยิงเองเพื่อวาดหน้าใหม่ไม่แตะ
  // (v1.0.2171) มือถือ: ย้อนกลับตอนมีหน้าต่างเปิด = ปิดหน้าต่าง (utils/modalBack.js) ไม่ออกจากหน้า
  // (v1.0.2177) initRouter ถูกเรียกหลายครั้ง (หน้า Login → หลังล็อกอิน → ออกจากระบบ) — เดิมเพิ่ม listener ซ้อนทุกครั้ง
  // ย้อนกลับ 1 ครั้งวาดหน้าซ้ำหลายรอบ และทำให้ปุ่มย้อนกลับปิดหน้าต่างผิด → ใช้ listener เดียว วาดลง app ล่าสุด
  routerApp = appEl
  if (!popBound) {
    popBound = true
    window.addEventListener('popstate', e => { if (consumeModalBack(e)) return; if (e.isTrusted) document.querySelectorAll('.modal-overlay').forEach(m => m.remove()); render(routerApp) })
    document.addEventListener('click', onPageLink)
  }
  render(appEl)
}

export function navigate(path) {
  // (v1.0.2695) เพิ่งปิดหน้าต่าง (มือถือ) และกำลังถอยประวัติหลอกอยู่ → รอให้เสร็จก่อน ไม่งั้นถูกดึงกลับหน้าเดิม
  if (modalBackPending()) { afterModalBack(() => navigate(path)); return }
  window.history.pushState({}, '', path)
  setState('currentRoute', path)
  const target = document.getElementById('main-content') || document.getElementById('app')
  if (target) render(target)
}

// (v1.0.2798) วาดหน้าปัจจุบันใหม่ (ข้ามวันแล้ว) — ไม่เพิ่มประวัติย้อนกลับ
export function refreshPage() {
  const target = document.getElementById('main-content')
  if (target && getState('user')) render(target)
}

// (v1.0.3269) หน้าที่ถูกรวมแล้ว → พาไปที่อยู่ใหม่ (ชื่อหัวจอ เมนู และแท็บจะถูกต้อง ลิงก์เก่ายังใช้ได้) · ใส่เฉพาะคู่ที่อยู่หมวดสิทธิ์เดียวกัน
export const MERGED_ROUTES = { '/crm/vip': '/crm/loyalty', '/crm/loyalty-tiers': '/crm/loyalty', '/finance/charging-cost': '/finance/charging-revenue' }

let lastRenderedPath = null

async function render(appEl) {
  const gen = ++renderGen
  const moved = MERGED_ROUTES[window.location.pathname]
  if (moved) window.history.replaceState(window.history.state, '', moved + window.location.search)
  const path = window.location.pathname
  setState('currentRoute', path)
  // (v1.0.2295) ลูกเล่นเลื่อนขึ้นของการ์ด (futura.css .fx-page > *) เล่นแค่ตอนเปิดหน้า — ข้อมูลอัปเดตสดแล้ววาดใหม่จะไม่กระพริบซ้ำ
  const docEl = globalThis.document?.documentElement
  if (docEl) {
    docEl.removeAttribute('data-fx-settled')
    clearTimeout(render._fxT)
    render._fxT = setTimeout(() => { if (gen === renderGen) docEl.setAttribute('data-fx-settled', '') }, 1500)
  }

  const user = getState('user')
  if (!user && !publicRoutes.includes(path)) {
    rememberAfterLogin(path + window.location.search) // (v1.0.2225) เข้าสู่ระบบเสร็จพากลับมาหน้านี้
    navigate('/login')
    return
  }
  if (user && path === '/login') {
    navigate(takeAfterLogin() || '/')
    return
  }

  if (user) {
    await loadRolePermissions()
    const moduleKey = getModuleForPath(path)?.key
    if (moduleKey && !hasModuleAccess(user.role, moduleKey, user.extraGrants)) {
      showToast('🚫 คุณไม่มีสิทธิ์เข้าถึงหน้านี้', 'error')
      navigate('/')
      return
    }
  }

  if (currentCleanup) { currentCleanup(); currentCleanup = null }
  stopPageWatchers()
  trackPageListeners(appEl)
  dropPageListeners(appEl)

  const loader = routes[path] || routes['/']
  try {
    setState('loading', true)
    const mod = await loader()
    if (gen !== renderGen) return  // navigation happened while loading — abort
    setState('loading', false)
    const page = mod.default
    // เปลี่ยนหน้า (ไม่ใช่วาดซ้ำหน้าเดิม) → ค่อยๆ เลื่อนขึ้นจางเข้า 0.25 วิ (CSS .route-enter ใน polish.css)
    if (path !== lastRenderedPath) {
      lastRenderedPath = path
      // (v1.0.2370) ช่องที่ยังพิมพ์ค้างจากหน้าก่อน (id เดียวกัน เช่น #search-input) ไม่ให้ติดข้ามไปหน้าใหม่พร้อมคำค้นเก่า
      const act = globalThis.document?.activeElement
      if (act && act !== appEl && appEl.contains?.(act) && typeof act.blur === 'function') act.blur()
      appEl.classList.remove('route-enter'); void appEl.offsetWidth; appEl.classList.add('route-enter')
      clearTimeout(appEl.__enterT); appEl.__enterT = setTimeout(() => appEl.classList.remove('route-enter'), 450)
    }
    if (typeof page === 'function') {
      // wrap async pages so they check gen before writing innerHTML
      appEl.__routerGen = gen
      const result = page(appEl)
      if (result && typeof result.then === 'function') {
        result.then(cleanup => { if (gen === renderGen) currentCleanup = cleanup || null }).catch(e => { if (gen === renderGen) console.error('[router] page async error:', e) })
      } else {
        currentCleanup = result || null
      }
    }
  } catch (e) {
    if (gen !== renderGen) return
    setState('loading', false)
    // (v1.0.450) เดิม "ไม่พบหน้าที่ต้องการ" โผล่ผิดๆ ได้หลายหน้าพร้อมกันทุกครั้งที่ deploy เวอร์ชันใหม่ระหว่างที่
    // ผู้ใช้เปิดแอปค้างอยู่ (เจอจริงจากที่แจ้งมา — เซสชันนี้ ship บ่อยมากทำให้เจอง่าย) สาเหตุจริง: แต่ละหน้าโหลด
    // ผ่าน dynamic import() เป็นไฟล์ JS แยกที่ชื่อไฟล์ผูกกับ content hash (เช่น Bookings-abc123.js) เปลี่ยนทุก
    // ครั้งที่ deploy ใหม่ ถ้าผู้ใช้เปิดแอปค้างไว้ตั้งแต่ก่อน deploy แล้วเพิ่งกดเข้าหน้าที่ยังไม่เคยโหลดในเซสชัน
    // นั้น เบราว์เซอร์จะไปขอไฟล์ hash เก่าที่เซิร์ฟเวอร์ลบไปแล้ว (ถูกทับด้วยไฟล์ hash ใหม่ตอน deploy) ได้ 404
    // กลับมา เดิมโค้ดตีความเป็น "หน้านี้ไม่มี" ทั้งที่จริงคือแค่แคชเก่าไม่ตรงกับเวอร์ชันจริงบนเซิร์ฟเวอร์ — ตรวจ
    // ข้อความ error ที่ตรงกับรูปแบบ chunk-load-failure ที่รู้จักของแต่ละเบราว์เซอร์ ถ้าตรงจะรีโหลดหน้าทั้งหมด
    // อัตโนมัติครั้งเดียว (ได้ index.html + chunk ล่าสุดจริงจาก server) กันไม่ให้วนซ้ำไม่รู้จบด้วย sessionStorage
    // ถ้ารีโหลดแล้วยังพังอีกก็ fallback ไปโชว์ "ไม่พบหน้าที่ต้องการ" จริงๆ (เผื่อเป็นปัญหาอื่นจริงๆ ไม่ใช่แค่แคชเก่า)
    const msg = String(e?.message || '')
    const isChunkLoadError = /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|failed to import/i.test(msg)
    if (isChunkLoadError) {
      const key = 'lamom_chunk_reload_' + path
      let alreadyTried = false
      try { alreadyTried = !!sessionStorage.getItem(key) } catch {}
      if (!alreadyTried) {
        try { sessionStorage.setItem(key, '1') } catch {}
        window.location.reload()
        return
      }
    }
    appEl.innerHTML = renderNotFound()
  }
}

function renderNotFound() {
  return `
    <div class="not-found">
      <div class="not-found-icon">🔍</div>
      <h2>ไม่พบหน้าที่ต้องการ</h2>
      <p>หน้านี้ยังไม่มีหรืออาจถูกย้าย</p>
      <button onclick="navigate('/')" class="btn btn-primary">กลับหน้าหลัก</button>
    </div>
  `
}

window.navigate = navigate
