/**
 * Master Data — ฐานข้อมูลกลางของข้อมูลอ้างอิงที่ใช้ร่วมกันทุกโมดูล
 * (พนักงานขาย, สาขา, สี, อุปกรณ์เสริม, ธนาคารไฟแนนซ์, บริษัทประกัน, แหล่งที่มา Lead ฯลฯ)
 * เก็บใน Firestore collection เดียว doc เดียว ('master_data'/'default') → sync ข้ามอุปกรณ์จริง
 * (เดิมเก็บใน localStorage เครื่องเดียว ทำให้พนักงาน 2 เครื่องเห็นข้อมูลไม่ตรงกัน)
 *
 * Pattern: cache ในหน่วยความจำ โหลดครั้งเดียวตอน bootstrap (ดู loadMasterData() เรียกจาก main.js)
 * เหมือน vehicleDatabase.js — getter ทั้งหมดยังคง "synchronous" อ่านจาก cache เพื่อไม่กระทบ
 * หน้าที่เรียกใช้แบบ inline อยู่แล้ว (ActionPlan, Bookings, Customers, TestDrive, QuotationBuilder,
 * DeliveryNote, Stock, FinanceApplication, FinanceRateSheets, SalesChannelComparison ฯลฯ)
 * ส่วนฟังก์ชันแก้ไขข้อมูล (addItem/updateItem/removeItem/setList/resetMaster/setSalesChannel)
 * เป็น async — เขียนลง Firestore แล้วอัปเดต cache
 *
 * ใช้งาน: import { getSalesStaff, getAccessories, getBanks } from '../../data/masterData.js'
 */
import { listDocs, createDoc, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { BOOKING_STATUSES } from '../utils/bookingStatus.js'

const KEY = 'lamom_master_data' // localStorage key เดิม — ใช้ตอน migrate ครั้งแรกเท่านั้น ไม่ลบทิ้งหลังจากนั้น (ไม่มีผลเสีย)

// ชื่อเซลส์ตัวอย่างที่ระบบเคยใส่ไว้ตั้งแต่ติดตั้ง (ไม่ใช่คนจริง) — doc master_data ที่สร้างไว้ก่อนหน้านี้ยังเก็บชื่อพวกนี้อยู่
// ทำให้ช่องเลือกเซลส์ทุกหน้าโชว์ชื่อปลอม · ตัดออกตอนอ่าน (ไม่เขียนทับ Firestore) แล้วใช้ชื่อเซลส์จริงจากใบจองแทน
export const DEMO_SALES_STAFF = ['อรนุช เซลส์ดี', 'วิชัย ขายเก่ง', 'ปวีณา สายขาย', 'ธนกร โชคดี', 'สุดารัตน์ ใจบุญ']

export function realSalesStaff(list, bookings = []) {
  const kept = (list || []).filter(n => n && !DEMO_SALES_STAFF.includes(n))
  if (kept.length) return kept
  // ยังไม่ได้ตั้งชื่อเซลส์เอง → ใช้ชื่อเซลส์ที่อยู่ในใบจองจริง เรียงจากคนที่มีใบจองมากสุด
  const count = new Map()
  for (const b of bookings) {
    const n = String(b?.salesName || '').trim()
    if (!n || b.deleted || DEMO_SALES_STAFF.includes(n)) continue
    count.set(n, (count.get(n) || 0) + 1)
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th')).map(([n]) => n)
}

const DEFAULTS = {
  // ว่างไว้ — ชื่อเซลส์จริงตั้งในหน้า Master Data หรือดึงจากใบจองอัตโนมัติ (ดู realSalesStaff ด้านล่าง)
  salesStaff: [],
  branches: ['โชว์รูมหลัก (สำนักงานใหญ่)', 'สาขา 2', 'สาขา 3', 'ศูนย์บริการ'],
  colors: ['ขาว Pearl', 'ดำ', 'เทา', 'เงิน', 'น้ำเงิน', 'แดง', 'เขียว', 'ส้ม', 'ฟ้า'],
  // price = ราคาเริ่มต้น (fallback); priceByVehicle = ราคาที่ต่างกันตามรุ่น/ยี่ห้อรถ (ไม่ระบุ = ใช้ price เริ่มต้น)
  // เช่น รถคันใหญ่ (Alphard, Land Cruiser) พื้นที่ตัวถังเยอะกว่า → ค่าฟิล์มกันรอยแพงกว่า
  accessories: [
    { id: 'A001', name: 'ฟิล์มกันรอย Full Body', price: 18000, priceByVehicle: { TY007: 35000, TY008: 33000, TY009: 42000 } },
    { id: 'A002', name: 'พรมรถยนต์ Premium', price: 4500, priceByVehicle: {} },
    { id: 'A003', name: 'Wall Charger 7kW (ติดตั้ง)', price: 8500, priceByVehicle: {} },
    { id: 'A004', name: 'แผ่นยางรองเท้า OEM', price: 2800, priceByVehicle: {} },
    { id: 'A005', name: 'Car Charger Type 2', price: 1200, priceByVehicle: {} },
    { id: 'A006', name: 'กล้องหน้า-หลัง', price: 5500, priceByVehicle: {} },
    { id: 'A007', name: 'ฟิล์มกรองแสง 4 ประตู', price: 7800, priceByVehicle: {} },
    { id: 'A008', name: 'ชุดเคลือบแก้ว Ceramic Coating', price: 15000, priceByVehicle: { TY007: 28000, TY009: 32000 } },
  ],
  banks: ['ธนาคารกรุงศรี (Krungsri Auto)', 'ธนาคารทิสโก้ (TISCO)', 'ttb (ธนชาต)', 'SCB ไทยพาณิชย์', 'KBank Leasing', 'กรุงไทย (KTB)', 'เกียรตินาคินภัทร (KKP)', 'BAY Auto'],
  financeCompanies: ['BAY', 'TTB', 'KBANK', 'TISCO', 'SCB', 'ICBC', 'ORIX', 'KKP', 'นิสสันลีสซิ่ง', 'ซื้อสด'],
  // (v1.0.1222) ตรงกับตัวเลือก "สถานะเช่าซื้อ" ใน Sheet: ซื้อสด รอส่ง รอเซ็นต์ รอผล รอโยกหัว ผ่าน ถอนจอง (+ ของเดิมในแอป)
  financeStatus: ['รอส่ง', 'รอผล', 'รอโยกหัว', 'รอเซ็นต์', 'รอเซ็นสัญญา', 'ผ่าน', 'ไม่ผ่าน', 'ซื้อสด', 'ถอนจอง'],
  campaigns: ['ดอกเบี้ยปกติ', 'ดอกเบี้ยพิเศษ', 'ฟรีดาวน์', 'ซื้อสด'],
  bookingStatus: [...BOOKING_STATUSES],
  insurers: ['เมืองไทยประกันภัย', 'วิริยะประกันภัย', 'กรุงเทพประกันภัย', 'ทิพยประกันภัย', 'สินมั่นคงประกันภัย', 'อาคเนย์ประกันภัย', 'MSIG', 'AXA'],
  insuranceTypes: ['ชั้น 1', 'ชั้น 2+', 'ชั้น 2', 'ชั้น 3+', 'ชั้น 3', 'พ.ร.บ.'],
  leadSources: ['facebook', 'line', 'walk-in', 'website', 'referral', 'tiktok', 'google', 'event'],
  // ช่องทางขายของพนักงานแต่ละคน — 'showroom' (หน้าร้าน) หรือ 'online' (ออนไลน์ ไม่รับหน้าร้าน)
  // เก็บเป็น map ชื่อ→ช่องทาง แยกจาก salesStaff list เพื่อไม่กระทบหน้าอื่นที่ใช้ getSalesStaff() แบบ array ชื่อเดิม
  salesStaffChannel: {},
  // (v1.0.438, ปรับปรุง v1.0.447, ขยายครอบคลุม v1.0.457) รายชื่อตำแหน่งงานมาตรฐาน — เดิมช่อง "ตำแหน่ง" ใน
  // หน้า User Management เป็นช่องพิมพ์เองล้วน (ไม่มี dropdown มาตรฐาน) ทำให้พิมพ์ไม่ตรงกันได้ (เช่น "เซลส์"/
  // "Sales"/"พนักงานขาย" ปนกัน) v1.0.438 เริ่มด้วยชุดตำแหน่งทั่วไปแบบเดา (รอข้อมูลจริง) — v1.0.447 แทนที่ด้วย
  // โครงสร้างตำแหน่งจริงของกลุ่มบริษัท เอส.เค. (34 ตำแหน่ง) ตามที่เจ้าของระบบให้รายละเอียดจริงมา — v1.0.457
  // ขยายเพิ่มตามคำขอ "ตำแหน่งงานหลากหลายครอบคลุมทั้งหมด ทั้งอดีต ปัจจุบัน อนาคต" คงตำแหน่งจริง 34 ตัวเดิมไว้
  // ทั้งหมด (ยืนยันจากผังองค์กรจริงแล้ว) แล้วเพิ่มตำแหน่งที่ธุรกิจกลุ่มรถยนต์/EV ระดับนี้ "อาจจะ" เคยมี/มีอยู่/
  // จะมีในอนาคต ครอบคลุมทุกฝ่ายให้กว้างที่สุดเผื่อขยายงานหรือมีคนมาสมัครตำแหน่งที่ยังไม่เคยมีคนจริงในระบบ —
  // เจ้าของระบบยังแก้ไข/เพิ่ม/ลบเองได้ทุกเมื่อที่หน้า Settings > Master Data (ใช้ MASTER_LISTS ด้านล่างเหมือน
  // list อื่นๆทุกจุด ไม่ใช่ hardcode ตายตัว) — หมายเหตุ: master_data doc มีอยู่แล้วใน Firestore production
  // ตั้งแต่ v1.0.438 ค่า DEFAULTS นี้จึงเป็นแค่ค่าเริ่มต้นสำหรับติดตั้งใหม่เท่านั้น ไม่ทับของเดิมที่มีอยู่แล้ว
  // อัตโนมัติ — "🔧 รีเซ็ต" ที่หน้า Master Data จะทับ "ทุก" ลิสต์ (สี/ธนาคาร/ฯลฯ) ไม่ใช่แค่ตำแหน่งงาน ห้ามใช้
  // เป็นวิธีอัปเดตแค่ตำแหน่งงาน ต้องเพิ่มทีละรายการผ่านปุ่ม "+ เพิ่ม" ที่หน้านั้น หรือให้ระบบกรอกให้ผ่านฟอร์ม
  // จริงถ้าล็อกอินอยู่เท่านั้น
  positions: [
    // ผู้บริหารระดับสูง/เจ้าของ
    'กรรมการผู้จัดการ/เจ้าของ', 'ผู้ช่วยเจ้าของกิจการ', 'รองกรรมการผู้จัดการ',
    'ผู้อำนวยการฝ่ายปฏิบัติการ (COO)', 'ผู้อำนวยการฝ่ายการเงิน (CFO)', 'เลขานุการผู้บริหาร',
    // ฝ่ายขายหน้าร้าน (แยกทีมตามแบรนด์ — DEEPAL/AION/OMODA&JAECOO)
    'ผู้จัดการทีมขายหน้าร้าน', 'พนักงานขายหน้าร้าน', 'ที่ปรึกษาการขายอาวุโส', 'เจ้าหน้าที่ธุรการฝ่ายขาย', 'ผู้ฝึกสอนทีมขาย (Sales Trainer)',
    // ฝ่ายขายออนไลน์ (ดูแลทุกบริษัทรวมกัน)
    'ผู้จัดการฝ่ายขายออนไลน์', 'ผู้จัดการทีมขายออนไลน์', 'พนักงานขายออนไลน์', 'แอดมินตอบแชท/ลูกค้าออนไลน์',
    // ฝ่ายขายเฉพาะทาง (เผื่อขยายธุรกิจในอนาคต)
    'เจ้าหน้าที่ขายรถองค์กร/ราชการ (Fleet Sales)', 'เจ้าหน้าที่ขายรถมือสอง', 'เจ้าหน้าที่รับซื้อ-แลกเปลี่ยนรถเก่า (Trade-in)', 'เจ้าหน้าที่ขายประกันภัยรถ',
    // ฝ่ายเซอร์วิส (ผู้จัดการฝ่ายคุมรวมทุกแบรนด์ ทีมงานแยกตามแบรนด์)
    'ผู้จัดการฝ่ายเซอร์วิส', 'ผู้จัดการ SA', 'เจ้าหน้าที่ลูกค้าสัมพันธ์', 'เจ้าหน้าที่ BP และประกันภัย', 'หัวหน้าช่าง', 'ช่างเทคนิค', 'ช่างเทคนิคอาวุโส',
    'ช่างสีและตัวถัง', 'ช่างทำความสะอาด/เคลือบสี (Detailing)', 'เจ้าหน้าที่รับรถ/แจ้งซ่อม (Service Reception)', 'เจ้าหน้าที่เคลมประกัน',
    'ช่างเทคนิคแบตเตอรี่ EV', 'ช่างเทคนิคสถานีชาร์จ', 'พนักงานขับรถยกลาก/ช่วยเหลือฉุกเฉิน',
    // แผนกแยกตามแบรนด์
    'เจ้าหน้าที่ธุรการ', 'เจ้าหน้าที่สต็อกรถ', 'เจ้าหน้าที่บัญชี', 'เจ้าหน้าที่คลังอะไหล่ประจำแบรนด์',
    // แผนกกลาง ดูแลทุกบริษัทในเครือ — บัญชี/การเงิน
    'หัวหน้าฝ่ายบัญชี', 'สมุห์บัญชี', 'เจ้าหน้าที่บัญชีอาวุโส', 'พนักงานบัญชีต้นทุน', 'เจ้าหน้าที่การเงิน', 'แคชเชียร์',
    'เจ้าหน้าที่ตรวจสอบภายใน (Internal Audit)', 'เจ้าหน้าที่ภาษี', 'เจ้าหน้าที่สินเชื่อ/ไฟแนนซ์รถ', 'เจ้าหน้าที่ติดตามหนี้/เร่งรัดหนี้สิน',
    // แผนกกลาง — บุคคล (HR)
    'เจ้าหน้าที่บุคคล (HR)', 'ผู้จัดการฝ่ายบุคคล (HR)', 'เจ้าหน้าที่สรรหาบุคลากร (Recruiter)',
    'เจ้าหน้าที่ฝึกอบรมและพัฒนา', 'เจ้าหน้าที่ค่าตอบแทนและสวัสดิการ', 'เจ้าหน้าที่แรงงานสัมพันธ์',
    // แผนกกลาง — PDI/ทะเบียน/ตรวจสอบคุณภาพ
    'เจ้าหน้าที่ PDI และแต่งรถ', 'เจ้าหน้าที่ทะเบียนและประกันภัยรถใหม่', 'เจ้าหน้าที่ตรวจสอบ',
    'เจ้าหน้าที่คุณภาพ (QA/QC)', 'เจ้าหน้าที่มาตรฐานการปฏิบัติงาน (SOP)',
    // แผนกกลาง — การตลาด/กราฟฟิก/ดิจิทัล
    'เจ้าหน้าที่การตลาด', 'ผู้จัดการฝ่ายการตลาด', 'นักออกแบบกราฟฟิก', 'ช่างภาพ/ตัดต่อวิดีโอ',
    'ผู้จัดการสื่อโซเชียล', 'นักเขียนคอนเทนต์', 'เจ้าหน้าที่ SEO/การตลาดดิจิทัล',
    // แผนกกลาง — ไอที/กฎหมาย/ลูกค้าสัมพันธ์/จัดซื้อ-โลจิสติกส์ (เผื่ออนาคต)
    'เจ้าหน้าที่ฝ่ายไอที', 'ผู้ดูแลระบบ (System Admin)', 'นักพัฒนาเว็บไซต์/แอปพลิเคชัน',
    'เจ้าหน้าที่กฎหมาย', 'เจ้าหน้าที่กำกับการปฏิบัติตามกฎ (Compliance)', 'เจ้าหน้าที่คุ้มครองข้อมูลส่วนบุคคล (PDPA)',
    'ผู้จัดการฝ่ายลูกค้าสัมพันธ์ (CX)', 'เจ้าหน้าที่คอลเซ็นเตอร์', 'เจ้าหน้าที่รับเรื่องร้องเรียน',
    'เจ้าหน้าที่จัดซื้อ', 'เจ้าหน้าที่โลจิสติกส์/ขนส่งรถ', 'พนักงานขับรถส่งมอบ', 'เจ้าหน้าที่คลังสินค้า',
    // เผื่อไว้ทั่วไป
    'เจ้าหน้าที่อะไหล่', 'หัวหน้าคลังอะไหล่', 'พนักงานต้อนรับ', 'รปภ.', 'แม่บ้าน', 'ช่างซ่อมบำรุงอาคาร',
    'พนักงานขับรถผู้บริหาร', 'ผู้จัดการสาขา', 'ผู้จัดการทั่วไป',
    // ระดับเริ่มต้น/ฝึกงาน (เผื่ออนาคต)
    'นักศึกษาฝึกงาน', 'พนักงานฝึกหัด (Management Trainee)',
  ],
}

// ═══════════════════════════════════════════════════════════════════════════
// Firestore-backed cache — โหลดครั้งเดียวตอน bootstrap (main.js) ก่อนหน้าไหนอ่านข้อมูล
// ต้อง await loadMasterData() ให้เสร็จก่อน — ดู vehicleDatabase.js สำหรับ pattern เดียวกัน
// ═══════════════════════════════════════════════════════════════════════════
let _cache = Object.assign({}, DEFAULTS)
// (v1.0.1222) สถานะที่มาจาก Sheet ต้องมีครบเสมอ — รายการที่บันทึกไว้ใน Firestore ตั้งแต่ก่อนจะไม่มีสถานะใหม่
// เรียงตามค่าเริ่มต้น (ลำดับงานจริง) แล้วต่อด้วยค่าที่ผู้ใช้เพิ่มเอง
export function mergeSheetList(defaults = [], saved) {
  const extra = Array.isArray(saved) ? saved.filter(x => x && !defaults.includes(x)) : []
  return [...defaults, ...extra]
}
let _docId = null
let _loaded = false

// (v1.0.3150) เรียกพร้อมกันหลายจุดตอนเปิดแอปครั้งแรก → เคยสร้าง doc master_data ซ้ำ 2 ใบ · ใช้ promise เดียวกัน
let _loading = null
export function loadMasterData() {
  if (!_loading) _loading = loadMasterDataOnce().finally(() => { _loading = null })
  return _loading
}
async function loadMasterDataOnce() {
  try {
    const docs = await listDocs('master_data', [], 'createdAt', 'asc', 10)
    if (docs.length > 0) {
      const d = docs[0]
      _docId = d.id
      _cache = Object.assign({}, DEFAULTS, d)
      _cache.bookingStatus = mergeSheetList(DEFAULTS.bookingStatus, d.bookingStatus)
      _cache.financeStatus = mergeSheetList(DEFAULTS.financeStatus, d.financeStatus)
    } else {
      // First run ของระบบ — ยังไม่มี doc ใน Firestore
      // Migration: ถ้ามีข้อมูลเดิมใน localStorage (ที่ผู้ใช้เคยแก้ไขไว้ก่อนย้ายมา Firestore) ให้ใช้เป็น seed
      // แทนที่จะทิ้งไปเฉยๆ ไม่ลบ localStorage key เดิมทิ้ง (ไม่มีผลเสีย เผื่อ debug ย้อนหลัง)
      let seed = Object.assign({}, DEFAULTS)
      try {
        const raw = localStorage.getItem(KEY)
        if (raw) seed = Object.assign({}, DEFAULTS, JSON.parse(raw))
      } catch (e) { /* localStorage เสีย/parse พัง — ใช้ DEFAULTS */ }
      _docId = await createDoc('master_data', seed)
      _cache = seed
    }
    await fixSalesStaff()
    _loaded = true
  } catch (e) {
    // โหลดพัง (offline/permission ฯลฯ) — ใช้ DEFAULTS ต่อไปเพื่อไม่ให้แอปค้าง, _loaded ยัง mark true
    // (retry จะเกิดเองตอนมี mutation เพราะ ensureDocId() จะเรียก loadMasterData() ใหม่ถ้ายังไม่มี _docId)
    _loaded = true
  }
}
export function isMasterDataLoaded() { return _loaded }

async function fixSalesStaff() {
  const own = realSalesStaff(_cache.salesStaff)
  if (own.length) { _cache.salesStaff = own; return }
  let bookings = []
  try { bookings = await listDocs('bookings', companyScopeFilters(), 'createdAt', 'desc', 1000) } catch { /* อ่านใบจองไม่ได้ — ปล่อยว่าง */ }
  _cache.salesStaff = realSalesStaff([], bookings)
}

async function ensureDocId() {
  if (!_docId) await loadMasterData()
}

// เขียน field เดียวลง Firestore doc + sync cache ในหน่วยความจำ
async function writeField(name, value) {
  await ensureDocId()
  _cache[name] = value
  if (_docId) await updateDocData('master_data', _docId, { [name]: value })
}

// ── Generic CRUD (ใช้กับทุก list) ──────────────────────────────────────────────
export function getList(name) { return _cache[name] || [] }
export async function setList(name, arr) { await writeField(name, arr) }
export async function addItem(name, item) {
  const arr = (_cache[name] || []).concat([item])
  await writeField(name, arr)
}
export async function updateItem(name, index, item) {
  const arr = (_cache[name] || []).slice()
  if (arr[index] === undefined) return
  arr[index] = item
  await writeField(name, arr)
}
export async function removeItem(name, index) {
  const arr = (_cache[name] || []).filter((_, i) => i !== index)
  await writeField(name, arr)
}
export async function resetMaster() {
  await ensureDocId()
  const fresh = Object.assign({}, DEFAULTS)
  _cache = fresh
  if (_docId) await updateDocData('master_data', _docId, fresh)
}
export const MASTER_LISTS = [
  { key: 'salesStaff', label: 'พนักงานขาย', type: 'string' },
  { key: 'branches', label: 'สาขา/โชว์รูม', type: 'string' },
  { key: 'colors', label: 'สีรถ', type: 'string' },
  { key: 'accessories', label: 'อุปกรณ์เสริม', type: 'priced' },
  { key: 'banks', label: 'ธนาคาร/ไฟแนนซ์', type: 'string' },
  { key: 'financeCompanies', label: 'บริษัทไฟแนนซ์ (จอง)', type: 'string' },
  { key: 'campaigns', label: 'แคมเปญ', type: 'string' },
  { key: 'insurers', label: 'บริษัทประกันภัย', type: 'string' },
  { key: 'insuranceTypes', label: 'ประเภทประกัน', type: 'string' },
  { key: 'leadSources', label: 'แหล่งที่มา Lead', type: 'string' },
  { key: 'positions', label: 'ตำแหน่งงาน', type: 'string' },
]

// ── Convenience getters (synchronous — อ่านจาก cache) ──────────────────────────
export const getSalesStaff = () => getList('salesStaff')
export const getBranches = () => getList('branches')
export const getColors = () => getList('colors')
export const getAccessories = () => getList('accessories')
export const getBanks = () => getList('banks')
export const getFinanceCompanies = () => getList('financeCompanies')
export const getFinanceStatus = () => getList('financeStatus')
export const getCampaigns = () => getList('campaigns')
// สถานะใบจองไม่มีหน้าแก้ใน Master Data แต่ doc ใน Firestore เก็บรายการเก่าไว้ตอนสร้าง
// ใช้ลำดับจาก DEFAULTS เสมอ (สถานะใหม่ที่เพิ่มในโค้ดจะขึ้นทันที) + ของที่มีเฉพาะใน Firestore ต่อท้าย
export const getBookingStatus = () => {
  const base = DEFAULTS.bookingStatus
  return base.concat(getList('bookingStatus').filter(s => !base.includes(s)))
}
export const getInsurers = () => getList('insurers')
export const getInsuranceTypes = () => getList('insuranceTypes')
export const getLeadSources = () => getList('leadSources')
export const getPositions = () => getList('positions')

// ── ช่องทางขาย (หน้าร้าน/ออนไลน์) ต่อพนักงาน ────────────────────────────────────
export function getSalesChannel(name) {
  return (_cache.salesStaffChannel || {})[name] || 'showroom'
}
export async function setSalesChannel(name, channel) {
  const map = Object.assign({}, _cache.salesStaffChannel || {})
  map[name] = channel
  await writeField('salesStaffChannel', map)
}
export function getSalesStaffByChannel(channel) {
  return getSalesStaff().filter(name => getSalesChannel(name) === channel)
}
