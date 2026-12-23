// ตัวอย่างคำตอบ AI ของเอกสารแต่ละชนิด (ข้อมูลสมมติ ใช้ในเทสต์เท่านั้น)
const T = '2026-12-24'
export const LINK_SAMPLES = {
  fleet_request: { kind: 'company', company: 'บริษัท เอบีซี จำกัด', contact: 'คุณนก', phone: '02-123-4567', model: 'S05', units: '5 คัน', budget: '4,500,000', due: '30/12/2569', need: 'ส่งที่ระยอง' },
  car_order: [{ orderNo: 'PO-1', brand: 'DEEPAL', model: 'S05', color: 'ขาว', qty: 3, expectedDate: '2027-01-15' }, { orderNo: 'PO-1', brand: 'DEEPAL', model: 'S07', color: 'ดำ', qty: 1 }],
  event_plan: [{ title: 'บูธเซ็นทรัลเวสต์เกต', type: 'booth', startDate: '05/01/2570', endDate: '2027-01-11', venue: 'ชั้น 1', budget: '80,000 บาท', staff: ['สมชาย', 'วิภา'] }],
  review_capture: [{ author: 'Nok', platform: 'google', rating: 2, text: 'รอนานมาก', reply: 'ขออภัยครับ' }],
  meeting_notes: { title: 'ประชุมเช้า', date: T, attendees: 'สมชาย, วิภา', actions: [{ what: 'โทรตามลูกค้า S05', who: 'พี่บี', due: '2026-12-26' }, { what: 'จัดบูธ', who: 'วิภา' }] },
  contract_doc: { title: 'เช่าที่จอดรถ', type: 'lease', party: 'นายดำ', value: 120000, startDate: '2026-01-01', endDate: '2027-02-28', signed: true },
  license_doc: { name: 'ใบอนุญาตป้ายแดง', issuer: 'ขนส่ง', no: 'A1', expiry: '31/12/2570' },
  vendor_bill: { supplier: 'ร้านป้าย', title: 'ป้ายไวนิล', cat: 'supplies', amount: '3,210.50', no: 'IV-9', due: '2027-01-05' },
  service_doc: { custName: 'สมศรี', phone: '081 234 5678', model: 'S07', plate: '1กข 123', date: '2026-12-28', time: '10:00', job: 'check10' },
  accident_claim: { customer: 'สมศรี', plate: '1กข 123', type: 'collision', insurer: 'วิริยะประกันภัย', claimNo: 'C-1', estimate: 15000 },
  recall_notice: { title: 'อัปเดตซอฟต์แวร์เบรก', recallNo: 'R-1', brand: 'DEEPAL', model: 'S07', vins: ['LVTDB123456789012', 'X1234567'] },
  leave_form: { staff: 'นายสมชาย ใจดี', type: 'sick', from: '2026-12-25', to: '2026-12-26', medical: true, reason: 'ไข้หวัดใหญ่' },
  resume: { name: 'ก้อง', phone: '0899999999', position: 'เซลส์', note: 'ขายรถ 3 ปี' },
  holiday_notice: [{ name: 'หยุดปีใหม่', date: '2027-01-01' }, { name: 'หยุดปีใหม่', date: '2027-01-02' }],
  shift_schedule: [{ staff: 'สมชาย', date: '2026-12-28', shift: 'off' }, { staff: 'คนอื่น', date: '2026-12-28', shift: 'day' }],
  bank_statement: [{ date: '2026-12-20', desc: 'โอนจาก 1234567890', in: '5,000.00' }, { date: '2026-12-21', desc: 'ค่าไฟ', out: 1200.5 }],
  ad_result: [{ name: 'S05 ผ่อนเบา', platform: 'facebook', spent: '12,500.75', reach: '85,000', leads: 50 }, { name: 'คลิป TikTok', platform: 'tiktok', spent: 3000, leads: 30, clicks: 900 }],
  complaint_letter: { custName: 'นายสมบัติ ทดสอบ', phone: '0891112222', vehicle: 'S07 1กข 5', category: 'service', priority: 'critical', subject: 'ซ่อมแล้วไม่หาย', detail: 'เข้าศูนย์ 3 ครั้ง', due: '2026-12-30' },
  stock_count: { date: T, by: 'ช่างเอก', cars: [{ vin: 'LVTDB123456789012', model: 'S07', loc: 'โชว์รูม' }, { vin: '654321', found: 'ไม่พบ' }] },
  pdi_form: [{ vin: 'LVTDB123456789012', model: 'S07', color: 'ขาว', tech: 'ช่างเอก', date: '2026-12-22', defects: ['รอยขีดประตูซ้าย', 'ลมยางอ่อน'] }],
}
