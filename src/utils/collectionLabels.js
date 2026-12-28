// (v1.0.2337) ชื่อข้อมูลภาษาไทยแทนชื่อ collection ในฐานข้อมูล (เช่น whitelabel_settings) — ใช้ในหน้าบันทึกกิจกรรม
// ไม่มีในรายการ = แสดงชื่อเดิม
const LABELS = {
  bookings: 'ใบจอง', customers: 'ลูกค้า', followups: 'นัดติดตาม', vehicles: 'สต็อกรถ', staff: 'พนักงาน', test_drives: 'ทดลองขับ',
  job_cards: 'งานซ่อม', quotations: 'ใบเสนอราคา', finance_applications: 'ยื่นไฟแนนซ์', vehicle_orders: 'สั่งรถ', trade_ins: 'รถเทิร์น',
  service_reminders: 'เตือนเข้าศูนย์', notifications: 'การแจ้งเตือน', comm_logs: 'บันทึกการติดต่อ', users: 'ผู้ใช้', appointments: 'นัดเข้าโชว์รูม',
  purchase_orders: 'ใบสั่งซื้อ', price_negotiations: 'ขอส่วนลด', org_companies: 'บริษัทในเครือ', leave_requests: 'ใบลา',
  service_appointments: 'นัดเข้าศูนย์', recall_campaign_vehicles: 'รถในแคมเปญเรียกคืน', manager_requests: 'คำขอให้ผู้จัดการยืนยัน', expense_claims: 'เบิกค่าใช้จ่าย',
  booking_national_ids: 'เลขบัตรในใบจอง', system_integrations: 'การเชื่อมต่อระบบ', social_channels: 'ช่องทางโซเชียล', complaints: 'เรื่องร้องเรียน',
  company_profile: 'ข้อมูลบริษัท', petty_cash: 'เงินสดย่อย', invoices: 'ใบแจ้งหนี้', finance_banks: 'ธนาคารคู่ค้า', pdi: 'ตรวจรถ PDI',
  payroll_records: 'เงินเดือน', insurance_renewals: 'ต่อประกัน', insurance_policies: 'กรมธรรม์', debts: 'ลูกหนี้', customer_notes: 'บันทึกลูกค้า',
  custom_orders: 'สั่งแต่งรถ', csat: 'ความพึงพอใจ', attendance: 'ลงเวลา', vehicle_models: 'รุ่นรถ', tasks: 'งานที่ต้องทำ', staff_loans: 'เงินกู้พนักงาน',
  social_threads: 'แชตโซเชียล', roadside_cases: 'ช่วยเหลือฉุกเฉิน', parts: 'อะไหล่', overtime_records: 'ทำงานล่วงเวลา', marketing_events: 'อีเวนต์/ออกบูธ',
  commission_rules: 'กฎค่าคอม', comm_messages: 'ข้อความทีม', whitelabel_settings: 'ตั้งค่าแบรนด์แอป', walk_ins: 'ลูกค้าเดินเข้าโชว์รูม',
  vehicle_reservations: 'จองคิวรถ', used_cars: 'รถมือสอง', training_courses: 'หลักสูตรอบรม', system_backups: 'สำรองข้อมูล', succession_plans: 'แผนสืบทอดตำแหน่ง',
  social_posts: 'โพสต์โซเชียล', sales_programs: 'โปร/แคมเปญ', reservations: 'ล็อกรถจอง', promotions: 'โปรโมชั่น', keys: 'กุญแจรถ',
  finance_rate_sheets: 'ตารางดอกเบี้ย', expense_receipts: 'ใบเสร็จค่าใช้จ่าย', warranty_claims: 'เคลมประกัน', team_targets: 'เป้าทีม',
  team_meetings: 'ประชุมทีม', tax_filings: 'ยื่นภาษี', referrals: 'ลูกค้าแนะนำ', recall_campaigns: 'แคมเปญเรียกคืน', parts_orders: 'สั่งอะไหล่',
  marketing_campaigns: 'แคมเปญการตลาด', loaner_cars: 'รถสำรอง', insurance_claims: 'เคลมประกันภัย', exchange_rates: 'อัตราแลกเปลี่ยน',
  sales_targets: 'เป้ายอดขาย', quick_lane_jobs: 'งานด่วน Quick Lane', webhooks: 'Webhook',
  chat_ai_assistant: 'แชต AI', chat_lami_brain: 'ความจำ LAMI', budget_planning: 'วางแผนงบ', ev_trip_charging_points: 'จุดชาร์จ EV', master_data: 'ข้อมูลหลัก',
  service_settings: 'ค่าที่ร้านตั้ง', finance_settings: 'ตั้งค่าการเงิน', cash_flow: 'กระแสเงินสด', cashier_shift_closes: 'ปิดกะแคชเชียร์', accessory_sales: 'ขายอุปกรณ์ตกแต่ง', delivery_notes: 'ใบส่งมอบ', loyalty_ledger: 'แต้มสมาชิก', loyalty_tier_ledger: 'สิทธิ์ระดับสมาชิก', vip_care_log: 'ดูแลลูกค้าพิเศษ', stock_audits: 'ตรวจนับสต็อก', tech_shifts: 'กะช่าง', work_notes: 'บันทึกงาน', internal_memos: 'บันทึกภายใน', line_sales_targets: 'เป้าขายรายคน', monthly_campaign_goals: 'เป้าแคมเปญรายเดือน', custom_segments: 'กลุ่มลูกค้า',
  not_duplicates: 'ลูกค้าที่ไม่ซ้ำกัน', forms: 'แบบฟอร์มออนไลน์', form_responses: 'คำตอบแบบฟอร์ม', staff_points: 'แต้มพนักงาน', gamification_events: 'กิจกรรมสะสมแต้ม', System: 'ระบบ', audit_log: 'ประวัติการใช้งาน',
}
export function colLabel(key) { return LABELS[key] || key || '' }
// แทนชื่อ collection ที่อยู่ในข้อความ (เช่น "สร้างข้อมูลใหม่ใน whitelabel_settings") ด้วยชื่อไทย
export function labelInText(text) { return String(text || '').replace(/\b[a-z]+(?:_[a-z]+)+\b|\b[a-z]{3,}\b/g, w => LABELS[w] || w) }
