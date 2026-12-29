// (v1.0.2902) 🔗 เอกสารงานอื่นๆ ในโชว์รูม → อ่านแล้วเข้าหน้าที่ใช้งานจริงทันที
// หนังสือขอราคารถบริษัท ใบสั่งรถ แผนออกบูธ รีวิวลูกค้า บันทึกประชุม สัญญา ใบอนุญาต บิลรอจ่าย ใบนัดศูนย์ ใบเคลม
// ประกาศเรียกคืน ใบลา ใบสมัครงาน ประกาศวันหยุด ตารางเวร รายการเดินบัญชีร้าน
// 1 ชนิด = 1 ก้อนใน DOC_LINKS (คำสั่ง AI + ทำความสะอาด + แปลงเป็นข้อมูลของหน้านั้น + กันซ้ำ) — เพิ่มชนิดใหม่ = เพิ่มก้อนเดียว
// ฟังก์ชันล้วน ใช้ทั้งเว็บ (DocReader.js) และ LINE (workers/lineDoc.js)
import { openTradeOf, plateNo } from './usedTrade.js'
import { loanNumbers, sameLoanApp, loanFill, custFill, loanHints } from './loanForm.js'
import { finDocsCustomerText, occupationFromText } from './finDocList.js'
import { receiptPlan, RECEIPT_FOR, PAY_BY } from './shopReceipt.js'
import { faqRow, faqScore, faqOpen } from './shopFaq.js'
import { POST_TYPES } from './dutyAsk.js'
import { insTypeOf, offerLine, offerDoc, sameOffer, offerCopy } from './insOffer.js'
import { vinK } from './vin.js'
import { SHEET_NOTE } from './carChange.js'
import { changeBooking, changePlan } from './bookingChange.js'
import { giftPlan } from './giftForm.js'
import { discountNotice } from './discountApproval.js'
import { splitInterest } from './carWanted.js'
import { pickVehicle } from './quoteCopy.js'
import { closedClash, clashLines, clashSellers } from './closedDay.js'
import { countLeaveDays, leaveDaysInYear } from './leavePolicy.js'
import { departmentOptions } from '../data/departments.js'
import { looseText, looseNum, looseDate, looseTime, looseYes, loosePhones } from './looseRead.js'
import { modelKey, needsBooking } from './orderNeeds.js'
import { colorMatch } from './stockLeads.js'
import { normalizeEvent, EVENT_TYPES, typeOf } from './marketingEvents.js'

const t = (v, n = 80) => looseText(v).replace(/\s+/g, ' ').trim().slice(0, n)
const long = (v, n = 600) => looseText(v).trim().slice(0, n)
const int = v => Math.max(0, Math.round(looseNum(v)))
const baht = n => `${Number(n || 0).toLocaleString('en-US')} บาท`
const dmy = d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}` : ''
const key = s => String(s || '').toLowerCase().replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/[^a-z0-9ก-๙]/g, '')
const list = (v, n = 20) => (Array.isArray(v) ? v : looseText(v) ? looseText(v).split(/\n|,/) : [])
  .map(x => t(x, 160)).filter(Boolean).slice(0, n)
const rowsOf = (raw, n) => (Array.isArray(raw) ? raw : raw ? [raw] : []).filter(x => x && typeof x === 'object').slice(0, n)
const oneOf = (v, keys, d) => keys.includes(looseText(v).toLowerCase()) ? looseText(v).toLowerCase() : d
const addDays = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)
const vin = v => vinK(looseText(v)).slice(0, 17)
const plateOf = v => key(v)
const join = (...a) => a.filter(Boolean).join(' · ')

// ชื่อในเอกสาร → พนักงานในระบบ (ชื่อเต็ม ชื่อต้น หรือชื่อเล่น) · ตรงหลายคน = ไม่เดา
const staffName = s => String(s?.name || [s?.firstName, s?.lastName].filter(Boolean).join(' ')).trim()
export function findStaff(name, staff = []) {
  const k = key(name)
  if (!k) return null
  const live = (staff || []).filter(s => s && !s.deleted && staffName(s))
  const uniq = f => { const h = live.filter(f); return h.length === 1 ? h[0] : null }
  const bare = String(name).replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.|พี่|น้อง|เซลส์|เซลล์|ช่าง)\s*/, '').replace(/\(.*?\)/g, ' ').trim()
  const nick = String(name).match(/\((.+?)\)/)?.[1] || ''
  const [first, last = ''] = bare.split(/\s+/)
  // นามสกุลมีทั้งสองฝั่งแต่คนละนามสกุล = คนละคน (2 ตัวแรกพอ เผื่ออ่านสะกดเพี้ยน)
  const sameLast = s => { const l = staffName(s).split(/\s+/)[1] || ''; return !last || !l || key(l).slice(0, 2) === key(last).slice(0, 2) }
  return uniq(s => key(staffName(s)) === k)
    || uniq(s => key(staffName(s).split(/\s+/)[0]) === key(first) && sameLast(s))
    || uniq(s => key(s.nickname) && [k, key(bare), key(nick)].includes(key(s.nickname)))
}
const task = (title, dueDate, assignedTo, desc) => ({ title: `📌 ${title}`, desc, priority: 'high', status: 'todo', dueDate, assignedTo: assignedTo || '' })

// กติกาค่าคอมที่หน้ากติกาค่าคอมใช้คำนวณจริง (key ตรงกับ BASE_RULES ใน CommissionRules.js)
const COMM_RULES = {
  per_unit: { key: 'per_unit_base', name: 'คอมพื้นฐานต่อคัน', type: 'per_unit' }, tiered: { key: 'tiered_monthly', name: 'ขั้นบันไดรายเดือน', type: 'tiered' }, premium: { key: 'premium_bonus', name: 'โบนัสรุ่น Premium', type: 'bonus' },
  floor: { key: 'floor_percent', name: 'คอมจากกำไรส่วนเกิน', type: 'percent', base: 'floor' }, finance: { key: 'finance_percent', name: 'คอมไฟแนนซ์', type: 'percent', base: 'finance' }, insurance: { key: 'insurance_percent', name: 'คอมประกัน', type: 'percent', base: 'insurance' }, accessory: { key: 'accessory_percent', name: 'คอมอุปกรณ์', type: 'percent', base: 'accessory' },
}
const ruleText = x => x.rule === 'tiered' ? x.tiers.map(r => `คันที่ ${r.from}${r.to >= 99 ? '+' : '–' + r.to} ${baht(r.amt)}`).join(', ') : COMM_RULES[x.rule].type === 'percent' ? `${x.value}%` : `${baht(x.value)}/คัน`
const VISIT_OUT = { test_drive: 'ทดลองขับแล้ว', quotation: 'รับใบเสนอราคาแล้ว', book: 'จองแล้ว', follow_up: 'นัดคุยต่อ', leave: '' }
const visitAt = (x, c) => new Date(`${x.date || c.today}T${x.time || '12:00'}:00+07:00`).toISOString()
// (v1.0.2953) ติ๊กในฟอร์ม: ไม่เห็น/ไม่ได้ติ๊ก = null (ไม่เดาแทนลูกค้า)
const yesNo = v => v == null || looseText(v) === '' ? null : v === false || /^(?:false|no|0|ไม่|ถอน)/i.test(looseText(v)) ? false : looseYes(v) || /^ยินยอม|^รับ/.test(looseText(v)) ? true : null
const consentsOf = (x, old = {}) => ({ service: true, ...Object.fromEntries([['marketing', x.marketing], ['analytics', x.analytics], ['third_party', x.thirdParty]].map(([k, v]) => [k, v == null ? !!old?.[k] : v])) })
// ลูกค้าคนเดียวที่เบอร์ตรง หรือชื่อเต็มตรง (เบอร์ในใบกับในแฟ้มคนละเบอร์ = ไม่ใช่) · หลายคน = ไม่เดา
// ราคาในแคตตาล็อก ใช้เมื่อใบคำขอไม่ได้เขียนราคารถ และชื่อรุ่นตรงตัวเดียว
const loanPrice = (x, c) => { if (x.price || !x.model) return 0; const v = pickVehicle(c.catalog, x.model); return Number(v?.price) || 0 }
function custOf(x, customers = []) {
  const live = (customers || []).filter(c => c && !c.deleted), tel = c => loosePhones(c.phone).phone
  const uniq = l => l.length === 1 ? l[0] : null
  if (x.phone) { const h = live.filter(c => tel(c) === x.phone); if (h.length) return uniq(h) }
  return x.name ? uniq(live.filter(c => c.lastName && key([c.firstName, c.lastName].join('')) === key(x.name) && !(x.phone && tel(c)))) : null
}

const platformOf = v => { const s = String(v || '').toLowerCase(); return /face|เฟส|\bfb\b|เพจ/.test(s) ? 'facebook' : /insta|ไอจี|\big\b/.test(s) ? 'instagram' : /tik|ติ๊ก|ติก/.test(s) ? 'tiktok' : /line|ไลน์/.test(s) ? 'line' : /you|ยูทูบ/.test(s) ? 'youtube' : /web|เว็บ/.test(s) ? 'website' : '' }
const PO_CATS = ['vehicle', 'parts', 'supplies', 'service']
const CONTRACT_TYPES = ['sale', 'service', 'lease', 'employment', 'supplier', 'nda']
const CLAIM_TYPES = ['collision', 'object', 'theft', 'flood', 'glass', 'other']
export const LEAVE_LABEL = { sick: 'ลาป่วย', personal: 'ลากิจ', annual: 'ลาพักร้อน', maternity: 'ลาคลอด', paternity: 'ลาช่วยภรรยาคลอด', military: 'ลารับราชการทหาร', ordain: 'ลาบวช', unpaid: 'ลาไม่รับค่าจ้าง' }
const SHIFT_LABEL = { morning: 'เช้า', day: 'กลางวัน', afternoon: 'บ่าย', off: 'หยุด' }
const SERVICE_TYPES = ['เช็กระยะ 10,000 km', 'เช็กระยะ 20,000 km', 'เปลี่ยนถ่ายน้ำมัน', 'ตรวจสภาพรถ', 'แก้ไขปัญหา / ซ่อม', 'ติดตั้งอุปกรณ์', 'รับประกัน (Warranty)', 'อื่นๆ']
const PLATFORMS = ['google', 'facebook', 'tiktok', 'internal']

/**
 * icon/label/to   ชื่อที่ผู้ใช้เห็น      ask   บอก AI ว่าเอกสารแบบไหน      shape  ช่องที่ AI ต้องตอบ (link)
 * clean(raw,r)    คำตอบ AI → แถวที่ใช้ได้   line(x) สรุปหนึ่งบรรทัด
 * col(x)/page(x)  เก็บที่ไหน / เปิดดูหน้าไหน   data(x,ctx) ข้อมูลตามรูปแบบของหน้านั้น   same(x,old,ctx) มีอยู่แล้วไหม
 * cols            ตารางอื่นที่ต้องโหลดมาเทียบด้วย (existing[col])
 * chain           หลายแถวแก้ใบเดียวกันได้ (คิดต่อจากแถวก่อน)   notifyAll(rows,ctx) แจ้งเตือนครั้งเดียวทั้งใบ
 * tasks(x,ctx)    งานที่ลงปฏิทินต่อให้      block(x,ctx) เหตุผลที่ยังบันทึกไม่ได้
 * also(x,ctx)     แก้แถวในตารางอื่นด้วย [{ col, id, patch, before }]   missing(x,ctx) = เอกสารนี้แก้ของเดิมอย่างเดียว ไม่เจอของเดิมให้บอกข้อความนี้ (ไม่สร้างใหม่)
 * notes(x,ctx)    เดิม → ใหม่ + คำเตือน ให้เห็นก่อนกดบันทึก      approve คำขอรออนุมัติ (แจ้งเตือนกดอนุมัติได้เลย)
 * role            '' ทุกคน · 'hr' · 'finance'   secret ไม่เก็บเนื้อหาไว้ในประวัติที่ทุกคนเปิดดู   kb เป็นความรู้ให้ LAMI จำด้วย
 */
export const DOC_LINKS = {
  fleet_request: {
    icon: '🏢', label: 'ขอราคา / สั่งซื้อรถของบริษัท-หน่วยงาน', to: 'ดีลลูกค้าองค์กร (Fleet) หรืองานประมูลราชการ + นัดส่งใบเสนอ',
    ask: 'หนังสือ/อีเมลจากบริษัทหรือหน่วยงานราชการที่ขอใบเสนอราคารถ ขอซื้อรถหลายคัน ใบสั่งซื้อรถ (PO) ของบริษัทลูกค้า หรือประกาศประกวดราคา/TOR จัดซื้อรถ — ไม่ใช่ใบเสนอราคาที่ร้านออก และไม่ใช่ PO จากไฟแนนซ์ (นั่นคือ finance_result)',
    shape: '{"kind":"company" | "gov" (ราชการ/รัฐวิสาหกิจที่ประกาศประกวดราคา),"company":"ชื่อบริษัท/หน่วยงาน","project":"ชื่อโครงการ/เรื่อง","contact":"ผู้ติดต่อ","phone":"เบอร์","model":"รุ่นรถ","units":จำนวนคัน,"unitPrice":ราคาต่อคันถ้าระบุ,"budget":งบประมาณรวมถ้าระบุ,"due":"YYYY-MM-DD วันสุดท้ายที่ต้องส่งใบเสนอ/ยื่นซอง","delivery":"YYYY-MM-DD วันที่ต้องการรับรถ","need":"เงื่อนไขสำคัญสั้นๆ"}',
    clean: raw => rowsOf(raw, 1).map(x => ({ kind: /^gov/i.test(looseText(x.kind)) ? 'gov' : 'company', company: t(x.company), project: t(x.project, 160), contact: t(x.contact, 60), phone: loosePhones(x.phone).phone || t(x.phone, 30), model: t(x.model, 60), units: int(x.units) || 1, unitPrice: int(x.unitPrice), budget: int(x.budget), due: looseDate(x.due), delivery: looseDate(x.delivery), need: long(x.need, 300) })).filter(x => x.company),
    line: x => join(`${x.kind === 'gov' ? '🏛️' : '🏢'} ${x.company}`, `${x.model || 'รถ'} ${x.units} คัน`, x.budget > 0 && `งบ ${baht(x.budget)}`, x.contact && `ติดต่อ ${[x.contact, x.phone].filter(Boolean).join(' ')}`, x.due && `ส่งใบเสนอภายใน ${dmy(x.due)}`),
    col: x => x.kind === 'gov' ? 'gov_bids' : 'fleet_deals', page: x => x.kind === 'gov' ? '/b2b/gov-bidding' : '/crm/fleet',
    data: (x, c) => x.kind === 'gov'
      ? { project: x.project || `${x.company} จัดซื้อ ${x.model || 'รถ'} ${x.units} คัน`, agency: x.company, budget: x.budget || x.unitPrice * x.units, deadline: x.due || addDays(c.today, 30), status: 'watching', docs: [false, false, false, false, false, false], ourBid: 0, note: join(x.need, x.contact && `ติดต่อ ${x.contact} ${x.phone}`) }
      : { company: x.company, contact: x.contact, phone: x.phone, units: x.units, model: x.model || 'ยังไม่ระบุรุ่น', unitPrice: x.unitPrice || (x.budget ? Math.round(x.budget / x.units) : 0), discount: 0, status: 'prospect', delivery: x.delivery, sales: c.by || 'ทีมขาย', notes: join(x.project, x.need, x.due && `ส่งใบเสนอภายใน ${dmy(x.due)}`) },
    // (v1.0.2999) เอกสารฉบับแก้ไข → แก้ของเดิม (เดิมข้ามเพราะซ้ำ)
    upd: (x, o) => x.kind === 'gov' ? (o.status === 'watching' ? onlyNew({ deadline: x.due, budget: x.budget }, o) : {}) : { ...onlyNew({ delivery: x.delivery, unitPrice: x.unitPrice }, o), ...blanks({ contact: x.contact, phone: x.phone }, o) },
    same: (x, o) => x.kind === 'gov' ? key(o.project) === key(x.project) || (!!o.agency && key(o.agency) === key(x.company) && o.deadline === x.due) : key(o.company) === key(x.company) && key(o.model) === key(x.model) && Number(o.units) === x.units && !['won', 'lost'].includes(o.status),
    next: ([x]) => x.kind === 'gov' ? null : { label: '📄 ออกใบเสนอราคาองค์กร', corp: true, go: '/b2b/quotes?new=1' },
    tasks: (x, c) => [task(`ส่งใบเสนอราคา ${x.company} (${x.model || 'รถ'} ${x.units} คัน)`, x.due && x.due >= c.today ? x.due : addDays(c.today, 1), c.by, join(x.contact, x.phone, x.need))],
  },
  car_order: {
    icon: '📦', label: 'ใบสั่งรถจากแบรนด์ (ยืนยันการสั่ง)', to: 'หน้าคำสั่งซื้อรถ (รถที่กำลังสั่ง)',
    ask: 'ใบสั่งซื้อรถ/ใบยืนยันคำสั่งซื้อรถที่โชว์รูมเราสั่งจากแบรนด์หรือผู้จำหน่าย (รุ่น สี จำนวน ยังไม่มีเลขตัวถัง) — มีเลขตัวถังแล้วให้เป็น stock_list',
    shape: '[{"orderNo":"เลขที่ใบสั่ง","brand":"ยี่ห้อ","model":"รุ่น","variant":"รุ่นย่อย","color":"สี","qty":จำนวนคัน,"unitCost":ราคาทุนต่อคันถ้ามี,"supplier":"ผู้จำหน่าย","expectedDate":"YYYY-MM-DD กำหนดได้รถ"}] ทุกแถว',
    clean: raw => rowsOf(raw, 60).map(x => ({ orderNo: t(x.orderNo, 40), brand: t(x.brand, 30), model: t(x.model, 60), variant: t(x.variant, 60), color: t(x.color, 40), qty: int(x.qty) || 1, unitCost: int(x.unitCost), supplier: t(x.supplier), expectedDate: looseDate(x.expectedDate) })).filter(x => x.model),
    line: x => join(`${[x.brand, x.model, x.variant].filter(Boolean).join(' ')}${x.color ? ` สี${x.color}` : ''} × ${x.qty} คัน`, x.expectedDate && `ถึง ${dmy(x.expectedDate)}`, x.orderNo),
    col: () => 'vehicle_orders', page: () => '/dms/orders',
    more: (x, c, rows, i) => { if (i) return ''; const l = orderWaiters(rows, c.bookings); return l.length ? [`🔑 ลูกค้าที่จองรอรถตรงกับใบสั่งนี้ ${l.length} คน (จองก่อนได้ก่อน):`, ...l.slice(0, 15).map(m => `• ${bkName(m.booking)}${m.booking.salesName ? ` (${m.booking.salesName})` : ''} — ${carName(m.row)}${m.row.expectedDate ? ` คาดว่าถึง ${dmy(m.row.expectedDate)}` : ''}`)] : [] },
    // บอกเซลส์เจ้าของลูกค้า: รถสั่งแล้ว กำหนดเข้าเมื่อไหร่ (โทรอัปเดตลูกค้าได้เลย)
    sellers: (items, c) => orderWaiters(items.map(i => i.row), c.bookings).filter(m => m.booking.salesName).slice(0, 20).map(m => ({ names: [m.booking.salesName], title: `📦 สั่งรถของ ${bkName(m.booking)} แล้ว`, body: join(carName(m.row), m.row.expectedDate && `คาดว่าถึง ${dmy(m.row.expectedDate)}`, 'โทรอัปเดตลูกค้าได้เลย'), link: '/crm/bookings' })),
    data: (x, c, i) => ({ orderNo: x.orderNo || `ORD-AI-${c.today.replace(/-/g, '')}-${String(c.now || '').replace(/\D/g, '').slice(-6)}${i + 1}`, brand: x.brand, model: x.model, variant: x.variant, color: x.color, qty: x.qty, unitCost: x.unitCost, supplier: x.supplier, expectedDate: x.expectedDate, status: 'ordered', notes: 'จากเอกสาร (AI อ่าน)', createdAt: c.today }),
    upd: (x, o) => ['arrived', 'cancelled'].includes(o.status) ? {} : onlyNew({ expectedDate: x.expectedDate }, o),
    same: (x, o) => !!x.orderNo && key(o.orderNo) === key(x.orderNo) && key(o.model) === key(x.model) && key(o.variant) === key(x.variant) && key(o.color) === key(x.color),
  },
  event_plan: {
    icon: '🎪', label: 'แผนออกบูธ / งานอีเวนต์ / สัญญาเช่าพื้นที่บูธ', to: 'หน้างาน/อีเวนต์ + ปฏิทินงาน (นับลีดของงานนี้ได้เลย)',
    ask: 'แผนงาน/ใบเสนอพื้นที่/สัญญาเช่าพื้นที่/กำหนดการ ของการออกบูธ มอเตอร์โชว์ งานเปิดตัว หรือกิจกรรมการตลาดของร้านเรา ที่มีวันจัดและสถานที่',
    shape: '[{"title":"ชื่องาน","type":"booth" | "motorshow" | "expo" | "activity" | "launch" | "testdrive" | "vip" | "workshop" | "online" | "community","startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD","startTime":"HH:MM","endTime":"HH:MM","venue":"สถานที่/โซน","staff":["ชื่อทีมที่ไปประจำ"],"models":"รุ่นที่นำไปโชว์","budget":งบหรือค่าเช่าพื้นที่,"targetLeads":เป้าลีด,"targetBookings":เป้าจอง,"description":"เงื่อนไข/สิ่งที่ต้องเตรียม"}] ทุกงาน',
    clean: raw => rowsOf(raw, 12).map(x => ({ title: t(x.title, 120), type: oneOf(x.type, Object.keys(EVENT_TYPES), 'booth'), startDate: looseDate(x.startDate), endDate: looseDate(x.endDate), startTime: looseTime(x.startTime), endTime: looseTime(x.endTime), venue: t(x.venue, 120), staff: list(x.staff), models: Array.isArray(x.models) ? list(x.models).join(', ') : t(x.models, 120), budget: int(x.budget), targetLeads: int(x.targetLeads), targetBookings: int(x.targetBookings), description: long(x.description) })).filter(x => x.title && x.startDate),
    line: x => join(`${typeOf(x.type).icon} ${x.title}`, `${dmy(x.startDate)}${x.endDate && x.endDate !== x.startDate ? ` – ${dmy(x.endDate)}` : ''}`, x.venue, x.budget > 0 && `งบ ${baht(x.budget)}`, x.staff.length && `ทีม ${x.staff.join(', ')}`),
    col: () => 'marketing_events', page: () => '/marketing/events',
    data: x => ({ ...normalizeEvent(x) }),
    next: rows => ({ label: '✍️ เขียนโพสต์ชวนมางาน', social: eventInvite(rows[0]), go: '/marketing/channels?tab=post' }),
    copy: rows => eventInvite(rows[0]), copyLabel: '📋 คัดลอกข้อความชวนลูกค้า',
    tasks: (x, c) => { const d = addDays(x.startDate, -3); return (x.endDate || x.startDate) < c.today ? [] : [task(`เตรียมงาน ${x.title} (รถโชว์ ป้าย โบรชัวร์ QR ลีด)`, d > c.today ? d : c.today, c.by, join(x.venue, x.models && `รถ ${x.models}`, x.staff.length && `ทีม ${x.staff.join(', ')}`))] },
    upd: (x, o) => ['done', 'cancelled'].includes(o.status) ? {} : { ...onlyNew({ endDate: x.endDate, startTime: x.startTime, endTime: x.endTime, venue: x.venue, budget: x.budget, models: x.models }, o), ...(x.staff.some(n => !(o.staff || []).includes(n)) ? { staff: [...new Set([...(o.staff || []), ...x.staff])] } : {}) },
    same: (x, o) => o.startDate === x.startDate && (key(o.title) === key(x.title) || (!!x.venue && key(o.venue) === key(x.venue))),
  },
  content_plan: {
    icon: '🗓️', label: 'แผนคอนเทนต์ / ตารางโพสต์', to: 'ปฏิทินคอนเทนต์ (ถาม "วันนี้ต้องโพสต์อะไร" ได้ทันที)',
    ask: 'แผนคอนเทนต์ ตารางลงโพสต์/คลิป/สตอรี่ของเพจร้านเรา ที่มีวันที่และหัวข้อหลายชิ้น — ผลโฆษณาที่ลงไปแล้วเป็น ad_result แผนออกบูธเป็น event_plan',
    shape: '[{"title":"หัวข้อโพสต์","date":"YYYY-MM-DD","time":"HH:MM ถ้ามี","type":"post" | "story" | "reel" (คลิปสั้น/TikTok) | "email" | "blog" | "ads","platforms":["facebook"|"instagram"|"tiktok"|"line"|"youtube"|"website"],"author":"คนทำ","caption":"แคปชันหรือรายละเอียดตามแผน","tags":["แฮชแท็ก"],"done":true ถ้าระบุว่าลงแล้ว}] ทุกชิ้น เรียงตามวัน',
    clean: raw => rowsOf(raw, 100).map(x => ({ title: t(x.title, 140), date: looseDate(x.date), time: looseTime(x.time), type: oneOf(x.type, Object.keys(POST_TYPES), 'post'), platforms: list(x.platforms, 6).map(platformOf).filter((p, i, a) => p && a.indexOf(p) === i), author: t(x.author, 60), caption: long(x.caption, 1200), tags: list(x.tags, 12).map(s => s.replace(/^#/, '')), done: looseYes(x.done) })).filter(x => x.title),
    line: x => join(`${POST_TYPES[x.type]} ${x.title}`, x.date && dmy(x.date), x.time && `${x.time} น.`, x.platforms.join(', '), x.author),
    block: x => x.date ? '' : `${x.title}: ไม่เห็นวันที่จะโพสต์`,
    col: () => 'content_calendar', page: () => '/marketing/content',
    data: x => ({ title: x.title, type: x.type, platforms: x.platforms.length ? x.platforms : [x.type === 'reel' ? 'tiktok' : 'facebook'], status: x.done ? 'published' : 'planned', publishDate: x.date, time: x.time, author: x.author || 'ทีมการตลาด', caption: x.caption, tags: x.tags, views: 0, likes: 0, shares: 0 }),
    upd: (x, o) => o.status === 'published' ? {} : { ...onlyNew({ time: x.time }, o), ...blanks({ caption: x.caption }, o), ...(x.done ? { status: 'published' } : {}) },
    same: (x, o) => o.publishDate === x.date && key(o.title) === key(x.title),
    more: (x, c, rows, i) => i ? '' : '💬 ถามได้เลย: วันนี้ต้องโพสต์อะไร',
  },
  review_capture: {
    icon: '🌟', label: 'รีวิวจาก Google / Facebook / TikTok', to: 'หน้ารีวิวลูกค้า + ร่างข้อความตอบ',
    ask: 'รูปแคปรีวิว/คะแนนดาว/คอมเมนต์สาธารณะที่ลูกค้าเขียนถึงร้านบน Google Maps, Facebook, TikTok — ไม่ใช่แชตส่วนตัว (chat_capture) ไม่ใช่แบบประเมินกระดาษ (csat_form)',
    shape: '[{"author":"ชื่อผู้รีวิว","platform":"google" | "facebook" | "tiktok" | "internal","rating":ดาว 1-5 (ไม่มีดาว = เดาจากเนื้อหา ชม=5 ตำหนิ=2),"text":"ข้อความรีวิวตามจริง","date":"YYYY-MM-DD ถ้าเห็น","reply":"ร่างข้อความตอบจากร้าน สุภาพ สั้น ขอบคุณหรือขอโทษและชวนติดต่อกลับ"}] ทุกรีวิวที่เห็น',
    clean: raw => rowsOf(raw, 20).map(x => ({ author: t(x.author, 60) || 'ลูกค้า', platform: oneOf(x.platform, PLATFORMS, 'google'), rating: Math.min(5, Math.max(1, int(x.rating) || 5)), text: long(x.text, 1000), date: looseDate(x.date), reply: long(x.reply, 500) })).filter(x => x.text),
    line: x => `${'⭐'.repeat(x.rating)} ${x.author}: "${x.text.slice(0, 120)}${x.text.length > 120 ? '…' : ''}"`,
    col: () => 'marketing_reviews', page: () => '/marketing/reviews',
    data: (x, c) => ({ author: x.author, platform: x.platform, rating: x.rating, text: x.text, time: x.date && x.date <= c.today ? `${x.date}T05:00:00.000Z` : c.now, status: 'pending', reply: null, draftReply: x.reply }),
    same: (x, o) => key(o.author) === key(x.author) && key(o.text).slice(0, 60) === key(x.text).slice(0, 60),
    tasks: (x, c) => x.rating <= 3 ? [task(`ตอบรีวิว ${x.rating} ดาวของ ${x.author}`, c.today, c.by, x.text.slice(0, 200))] : [],
    copy: rows => rows.filter(x => x.reply).map(x => rows.length > 1 ? `${x.author}:\n${x.reply}` : x.reply).join('\n\n'), copyLabel: '📋 คัดลอกข้อความตอบรีวิว',
  },
  meeting_notes: {
    icon: '🗒️', label: 'บันทึกประชุม / รูปกระดานประชุม', to: 'หน้าบันทึกประชุม + แตกงานลงปฏิทินให้แต่ละคน', kb: true,
    ask: 'บันทึกการประชุม/มติที่ประชุม/รูปกระดานไวท์บอร์ด/เสียงประชุมทีม ที่มีเรื่องที่คุยและงานที่มอบหมายให้คนในทีม — ถ้าเป็นประกาศหรือคู่มือให้เป็น knowledge',
    shape: '{"title":"ชื่อการประชุม","date":"YYYY-MM-DD","time":"HH:MM","dept":"แผนก","attendees":["ชื่อผู้เข้าร่วม"],"agenda":["หัวข้อที่คุย"],"minutes":"สรุปมติ","actions":[{"what":"งานที่ต้องทำ","who":"ชื่อผู้รับผิดชอบ","due":"YYYY-MM-DD"}]}',
    clean: raw => rowsOf(raw, 1).map(x => ({ title: t(x.title, 120), date: looseDate(x.date), time: looseTime(x.time), dept: t(x.dept, 40), attendees: list(x.attendees, 40), agenda: list(x.agenda), minutes: long(x.minutes, 3000), actions: rowsOf(x.actions, 20).map(a => ({ what: t(a.what, 160), who: t(a.who, 60), due: looseDate(a.due) })).filter(a => a.what) })).filter(x => x.title || x.minutes || x.actions.length),
    line: x => [join(`🗒️ ${x.title || 'ประชุมทีม'}`, x.date && dmy(x.date), x.attendees.length && `${x.attendees.length} คน`), ...x.actions.map(a => `   ▫️ ${a.what}${a.who ? ` — ${a.who}` : ''}${a.due ? ` (${dmy(a.due)})` : ''}`)].join('\n'),
    col: () => 'meeting_minutes', page: () => '/comms/meetings',
    data: (x, c) => ({ title: x.title || 'ประชุมทีม', date: x.date || c.today, time: x.time || '09:00', dept: x.dept || '-', attendees: x.attendees, agenda: x.agenda, minutes: x.minutes, actions: x.actions.map(a => ({ task: a.what, text: a.what, owner: a.who || '-', due: a.due || '', done: false })), status: 'completed' }),
    same: (x, o, c) => o.date === (x.date || c.today) && key(o.title) === key(x.title || 'ประชุมทีม'),
    tasks: (x, c) => x.actions.map(a => { const s = findStaff(a.who, c.staff); return task(a.what, a.due && a.due >= c.today ? a.due : addDays(c.today, 3), s ? staffName(s) : a.who || c.by, `จากประชุม: ${x.title || dmy(x.date || c.today)}`) }),
  },
  contract_doc: {
    icon: '📜', label: 'สัญญาของร้าน (เช่า / บริการ / ซัพพลายเออร์)', to: 'หน้าสัญญา + เตือนก่อนหมดอายุ',
    ask: 'สัญญาที่บริษัท/โชว์รูมเราเป็นคู่สัญญา เช่น เช่าที่ เช่าเครื่อง จ้างบริการ ซัพพลายเออร์ NDA — ไม่ใช่สัญญาจองรถ (booking_form) ไม่ใช่สัญญาเช่าซื้อของลูกค้า (finance_result) ไม่ใช่สัญญาเช่าพื้นที่ออกบูธ (event_plan)',
    shape: '{"title":"ชื่อสัญญา","type":"sale" | "service" | "lease" | "employment" | "supplier" | "nda","party":"คู่สัญญา","value":มูลค่ารวมหรือต่อปี,"startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD","signed":true ถ้าเซ็นแล้ว,"notice":ต้องแจ้งไม่ต่อสัญญาล่วงหน้ากี่วัน,"renewMonths":ถ้าเขียนว่าต่ออายุอัตโนมัติ ต่อครั้งละกี่เดือน (ไม่ได้เขียน = 0)}',
    clean: raw => rowsOf(raw, 1).map(x => ({ title: t(x.title, 120), type: oneOf(x.type, CONTRACT_TYPES, 'service'), party: t(x.party), value: int(x.value), startDate: looseDate(x.startDate), endDate: looseDate(x.endDate), signed: looseYes(x.signed), notice: Math.min(180, int(x.notice)), renewMonths: [1, 12, 24, 36].includes(int(x.renewMonths)) ? int(x.renewMonths) : 0 })).filter(x => x.title && x.party),
    line: x => join(`📜 ${x.title}`, x.party, x.value > 0 && baht(x.value), x.endDate && `หมด ${dmy(x.endDate)}`, x.signed ? 'เซ็นแล้ว' : 'ยังไม่เห็นลายเซ็น'),
    col: () => 'contracts', page: () => '/documents/contracts',
    data: (x, c) => ({ title: x.title, type: x.type, status: !x.signed ? 'draft' : x.endDate && x.endDate < c.today && !x.renewMonths ? 'expired' : 'active', party: x.party, value: x.value, startDate: x.startDate || c.today, endDate: x.endDate, ...(x.endDate ? { noticeDays: x.notice, renewMonths: x.renewMonths } : {}), createdBy: c.by || '', signedDate: x.signed ? x.startDate || c.today : null, tags: [] }),
    same: (x, o) => key(o.party) === key(x.party) && key(o.title) === key(x.title) && String(o.endDate || '') === x.endDate,
    tasks: (x, c) => { if (!x.endDate) return []; const d = addDays(x.endDate, -Math.max(30, x.notice)); return x.endDate <= c.today ? [] : [task(`สัญญา "${x.title}" จะหมด ${dmy(x.endDate)} — ต่อหรือเลิก`, d > c.today ? d : c.today, c.by, x.party)] },
  },
  license_doc: {
    icon: '🎫', label: 'ใบอนุญาต / ใบรับรองของร้าน', to: 'หน้าใบอนุญาตโชว์รูม (เตือนก่อนหมดอายุ)',
    ask: 'ใบอนุญาต/ใบทะเบียน/ใบรับรองที่ออกให้บริษัทหรือโชว์รูมเรา และมีวันหมดอายุ (ป้าย สาธารณสุข ดับเพลิง ตัวแทนจำหน่าย ป้ายแดง นายหน้าประกัน)',
    shape: '{"name":"ชื่อใบอนุญาต","issuer":"หน่วยงานที่ออก","no":"เลขที่","issue":"YYYY-MM-DD","expiry":"YYYY-MM-DD","dept":"แผนกที่ดูแล"}',
    clean: raw => rowsOf(raw, 10).map(x => ({ name: t(x.name, 120), issuer: t(x.issuer), no: t(x.no, 40), issue: looseDate(x.issue), expiry: looseDate(x.expiry), dept: t(x.dept, 40) })).filter(x => x.name),
    line: x => join(`🎫 ${x.name}`, x.issuer, x.expiry ? `หมด ${dmy(x.expiry)}` : 'ไม่เห็นวันหมดอายุ'),
    block: x => x.expiry ? '' : 'ไม่เห็นวันหมดอายุ — เพิ่มเองในหน้าใบอนุญาต',
    col: () => 'licenses', page: () => '/dms/licenses',
    data: (x, c) => ({ name: x.name, issuer: x.issuer, no: x.no, issue: x.issue || c.today, expiry: x.expiry, renewDays: 60, status: 'ok', dept: x.dept || '-' }),
    // ใบต่ออายุ = แก้วันหมดของใบเดิม (เดิมเพิ่มใบใหม่ ใบเก่าจึงยังเตือนว่าใกล้หมด)
    upd: (x, o) => x.expiry > String(o.expiry || '') ? { expiry: x.expiry, status: 'ok', ...onlyNew({ issue: x.issue, no: x.no, issuer: x.issuer }, o) } : {},
    doneText: n => `🔄 ต่ออายุใบอนุญาตที่มีอยู่แล้ว ${n} ใบ`,
    same: (x, o) => (!!x.no && key(o.no) === key(x.no)) || (key(o.name) === key(x.name) && (o.expiry === x.expiry || !x.no || !o.no)),
  },
  vendor_bill: {
    icon: '🧮', label: 'บิลรอจ่าย / ใบเสนอราคาจากผู้ขาย', to: 'หน้าใบสั่งซื้อ PO (รออนุมัติ) + เตือนวันครบกำหนดจ่าย',
    ask: 'ใบแจ้งหนี้ ใบวางบิล หรือใบเสนอราคา ที่ผู้ขาย/ผู้รับเหมา/ซัพพลายเออร์ออกให้ร้านเรา และ "ยังไม่ได้จ่าย" — จ่ายแล้วให้เป็น receipt · เบี้ยประกันรถลูกค้าให้เป็น insurance_policy',
    shape: '{"supplier":"ผู้ขาย","title":"ซื้อ/จ้างอะไร สั้นๆ","cat":"vehicle" | "parts" (อะไหล่) | "supplies" (อุปกรณ์/ของใช้) | "service" (จ้างบริการ),"amount":ยอดรวมที่ต้องจ่าย (รวม VAT),"no":"เลขที่บิล","isQuote":true ถ้าเป็นใบเสนอราคายังไม่ได้สั่ง,"due":"YYYY-MM-DD ครบกำหนดจ่าย หรือวันยืนราคา"}',
    clean: raw => rowsOf(raw, 10).map(x => ({ supplier: t(x.supplier), title: t(x.title, 140), cat: oneOf(x.cat, PO_CATS, 'supplies'), amount: Math.round(looseNum(x.amount) * 100) / 100, no: t(x.no, 40), isQuote: looseYes(x.isQuote), due: looseDate(x.due) })).filter(x => x.supplier && x.amount > 0),
    line: x => join(`🧮 ${x.supplier}`, x.title, baht(x.amount), x.due && `${x.isQuote ? 'ยืนราคาถึง' : 'จ่ายภายใน'} ${dmy(x.due)}`),
    col: () => 'purchase_orders', page: () => '/finance/po',
    data: (x, c) => ({ title: join(x.title || 'ตามบิล', x.no && `เลขที่ ${x.no}`), cat: x.cat, supplier: x.supplier, amount: x.amount, status: 'pending', requestDate: c.now, approvedBy: null, expectedDate: x.due || addDays(c.today, 14), billNo: x.no, isQuote: x.isQuote, requestedBy: c.by || '' }),
    same: (x, o) => key(o.supplier) === key(x.supplier) && Number(o.amount) === x.amount && (x.no ? key(o.billNo) === key(x.no) || key(o.title).includes(key(x.no)) : key(o.title) === key(x.title || 'ตามบิล')) && o.status !== 'cancelled',
    tasks: (x, c) => x.isQuote || !x.due || x.due < c.today ? [] : [task(`จ่ายบิล ${x.supplier} ${baht(x.amount)}`, x.due, c.by, join(x.title, x.no))],
    notify: x => ({ type: 'finance', title: `🧮 ${x.isQuote ? 'ใบเสนอราคาผู้ขาย' : 'บิลรอจ่าย'} รออนุมัติ: ${x.supplier}`, body: join(x.title, baht(x.amount), x.due && `ครบกำหนด ${dmy(x.due)}`), link: '/finance/po' }),
  },
  service_doc: {
    icon: '🔧', label: 'ใบนัดศูนย์ / ใบรับรถเข้าซ่อม', to: 'นัดหมายศูนย์บริการ',
    ask: 'ใบนัดเข้าศูนย์ ใบรับรถเข้าซ่อม ใบเสนอราคาซ่อม หรือใบสั่งงานซ่อมที่เขียนมือ ของรถลูกค้าที่มาใช้บริการศูนย์ของเรา',
    shape: '{"custName":"ชื่อลูกค้า","phone":"เบอร์","model":"รุ่นรถ","plate":"ทะเบียน","date":"YYYY-MM-DD วันนัดเข้าศูนย์","time":"HH:MM","km":เลขไมล์,"job":"check10" (เช็กระยะ 10,000) | "check20" (เช็กระยะ 20,000) | "oil" | "inspect" | "repair" | "install" | "warranty" | "other","note":"อาการ/งานที่ต้องทำ"}',
    clean: raw => rowsOf(raw, 30).map(x => ({ custName: t(x.custName), phone: loosePhones(x.phone).phone, model: t(x.model, 60), plate: t(x.plate, 20), date: looseDate(x.date), time: looseTime(x.time), km: int(x.km), type: SERVICE_TYPES[['check10', 'check20', 'oil', 'inspect', 'repair', 'install', 'warranty', 'other'].indexOf(oneOf(x.job, ['check10', 'check20', 'oil', 'inspect', 'repair', 'install', 'warranty', 'other'], 'other'))], note: long(x.note, 300) })).filter(x => x.custName),
    line: x => join(`🔧 ${x.custName}`, [x.model, x.plate].filter(Boolean).join(' '), x.date && `${dmy(x.date)}${x.time ? ` ${x.time} น.` : ''}`, x.type, x.note),
    block: x => x.date ? '' : 'ไม่เห็นวันนัด — เพิ่มเองในหน้านัดหมายศูนย์',
    col: () => 'service_appointments', page: x => '/service/appointment' + (x.date ? '?date=' + x.date : ''),
    copy: (rows, c) => rows.length === 1 && rows[0].date >= (c.today || '') ? serviceConfirm(rows[0]) : '', copyLabel: '📋 คัดลอกข้อความยืนยันนัด',
    data: x => ({ custName: x.custName, date: x.date, time: x.time || '09:00', phone: x.phone, model: x.model, plate: x.plate, type: x.type, tech: '', km: x.km, note: x.note, status: 'scheduled' }),
    upd: (x, o) => ['done', 'completed'].includes(o.status) ? {} : { ...onlyNew({ time: x.time, km: x.km }, o), ...blanks({ phone: x.phone, plate: x.plate, model: x.model }, o) },
    same: (x, o) => o.date === x.date && !['cancelled'].includes(o.status) && (key(o.custName) === key(x.custName) || (!!x.plate && plateOf(o.plate) === plateOf(x.plate))),
  },
  accident_claim: {
    icon: '🚨', label: 'ใบเคลมประกัน / ใบแจ้งอุบัติเหตุ', to: 'หน้าเคลมประกัน',
    ask: 'ใบเคลม ใบรับแจ้งอุบัติเหตุ ใบสำรวจภัย ของรถลูกค้า — ไม่ใช่กรมธรรม์ (insurance_policy)',
    shape: '{"customer":"ชื่อผู้เอาประกัน/ผู้ขับ","plate":"ทะเบียน","model":"รุ่นรถ","type":"collision" | "object" | "theft" | "flood" | "glass" | "other","insurer":"บริษัทประกัน","claimNo":"เลขเคลม","estimate":ค่าซ่อมประเมิน,"date":"YYYY-MM-DD วันเกิดเหตุ","note":"จุดที่เสียหาย/เหตุการณ์"}',
    clean: raw => rowsOf(raw, 1).map(x => ({ customer: t(x.customer), plate: t(x.plate, 20), model: t(x.model, 60), type: oneOf(x.type, CLAIM_TYPES, 'other'), insurer: t(x.insurer, 60), claimNo: t(x.claimNo, 40), estimate: int(x.estimate), date: looseDate(x.date), note: long(x.note, 300) })).filter(x => x.customer || x.plate),
    line: x => join(`🚨 ${x.customer || x.plate}`, [x.model, x.customer && x.plate].filter(Boolean).join(' '), x.insurer, x.claimNo && `เลขเคลม ${x.claimNo}`, x.note),
    col: () => 'insurance_claims', page: () => '/insurance/claims',
    data: (x, c) => ({ customer: x.customer || x.plate, plate: x.plate || '—', model: x.model || '—', type: x.type, insurer: x.insurer || '—', claimNo: x.claimNo, status: 'reported', estimate: x.estimate, approved: 0, reported: x.date || c.today, note: join(x.note, x.claimNo && `เลขเคลม ${x.claimNo}`) }),
    upd: (x, o) => ['approved', 'paid', 'closed', 'rejected'].includes(o.status) ? {} : { ...onlyNew({ estimate: x.estimate }, o), ...blanks({ claimNo: x.claimNo, insurer: x.insurer, plate: x.plate, model: x.model }, o) },
    same: (x, o, c) => x.claimNo ? key(o.claimNo) === key(x.claimNo) || key(o.note).includes(key(x.claimNo)) : o.reported === (x.date || c.today) && ((!!x.plate && plateOf(o.plate) === plateOf(x.plate)) || key(o.customer) === key(x.customer)),
  },
  recall_notice: {
    icon: '📣', label: 'ประกาศเรียกคืน / แจ้งแก้ไขรถ (Recall)', to: 'หน้า Recall + หารถลูกค้าเราที่เข้าข่ายจากเลขตัวถัง', kb: true,
    ask: 'ประกาศ/หนังสือเวียนจากแบรนด์ เรื่องเรียกรถเข้าแก้ไข อัปเดตซอฟต์แวร์ หรือเปลี่ยนอะไหล่ (recall / service campaign)',
    shape: '{"title":"เรื่อง","recallNo":"เลขที่ประกาศ","brand":"ยี่ห้อ","model":"รุ่น","severity":"critical" | "high" | "medium" | "low","deadline":"YYYY-MM-DD","fix":"ต้องแก้ไขอะไร","vins":["เลขตัวถังที่เข้าข่าย ทุกคันที่ระบุ"]}',
    clean: raw => rowsOf(raw, 1).map(x => ({ title: t(x.title, 140), recallNo: t(x.recallNo, 40), brand: t(x.brand, 30), model: t(x.model, 60), severity: oneOf(x.severity, ['critical', 'high', 'medium', 'low'], 'high'), deadline: looseDate(x.deadline), fix: long(x.fix, 400), vins: [...new Set((Array.isArray(x.vins) ? x.vins : []).map(vin).filter(v => v.length >= 6))].slice(0, 500) })).filter(x => x.title && x.model),
    line: x => join(`📣 ${x.title}`, [x.brand, x.model].filter(Boolean).join(' '), x.recallNo, x.vins.length && `ระบุเลขถัง ${x.vins.length} คัน`, x.deadline && `ภายใน ${dmy(x.deadline)}`),
    col: () => 'recall_campaigns', page: () => '/service/recall',
    copy: ([x]) => recallText(x), copyLabel: '📋 คัดลอกข้อความแจ้งลูกค้า',
    data: (x, c) => { const n = recallCars(x, c.bookings).length; return { title: x.title, recallNo: x.recallNo || `RC-${c.today}`, brand: x.brand || '-', model: x.model, severity: x.severity, deadline: x.deadline, fixDescription: x.fix, status: 'open', total: n, totalVehicles: n, fixed: 0, pending: n, issueDate: c.today } },
    same: (x, o) => x.recallNo ? key(o.recallNo) === key(x.recallNo) : key(o.title) === key(x.title) && key(o.model) === key(x.model),
    kids: (x, c) => recallCars(x, c.bookings).map(b => ({ col: 'recall_campaign_vehicles', fk: 'recallId', data: { plate: b.whitePlate || b.redPlate || '-', owner: b.custName || b.customerName || '-', phone: b.phone || '', vin: b.vin, vStatus: 'pending_contact' } })),
    more: (x, c) => { const n = recallCars(x, c.bookings).length; return x.vins.length ? n ? `🚗 รถลูกค้าเราเข้าข่าย ${n} คัน — ใส่รายชื่อให้โทรนัดแล้ว` : '✅ เลขถังในประกาศไม่ตรงกับรถที่เราขาย' : 'ℹ️ ประกาศไม่ได้ระบุเลขตัวถัง — เพิ่มรถที่เข้าข่ายเองในหน้า Recall' },
  },
  leave_form: {
    icon: '🏖️', label: 'ใบลา / ใบรับรองแพทย์ของพนักงาน', to: 'หน้าใบลา (รอ HR/ผู้จัดการอนุมัติ)', secret: true,
    ask: 'ใบลาของพนักงานร้านเรา หรือใบรับรองแพทย์ที่ใช้ประกอบการลา — ห้ามใส่ชื่อโรค/อาการใน summary, keyPoints, title',
    shape: '{"staff":"ชื่อพนักงานที่ลา","type":"sick" (ป่วย) | "personal" (กิจ) | "annual" (พักร้อน) | "maternity" (คลอด) | "paternity" (ช่วยภรรยาคลอด) | "military" (ฝึก/ตรวจเลือกทหาร) | "ordain" (บวช) | "unpaid","from":"YYYY-MM-DD","to":"YYYY-MM-DD","medical":true ถ้าเป็นใบรับรองแพทย์,"reason":"เหตุผลสั้นๆ (ลาป่วยไม่ต้องบอกโรค)"}',
    clean: raw => rowsOf(raw, 1).map(x => { const from = looseDate(x.from), to = looseDate(x.to) || from, type = oneOf(x.type, Object.keys(LEAVE_LABEL), looseYes(x.medical) ? 'sick' : 'personal'); return { staff: t(x.staff), type, from: from && to < from ? to : from, to: from && to < from ? from : to, medical: looseYes(x.medical), reason: type === 'sick' ? '' : t(x.reason, 160) } }).filter(x => x.staff || x.from),
    line: x => join(`🏖️ ${x.staff || 'พนักงาน'}`, LEAVE_LABEL[x.type], x.from && `${dmy(x.from)}${x.to !== x.from ? ` – ${dmy(x.to)}` : ''}`, x.medical && 'มีใบรับรองแพทย์'),
    block: (x, c) => !x.from ? 'ไม่เห็นวันที่ลา' : !findStaff(x.staff, c.staff) ? `ไม่พบพนักงานชื่อ "${x.staff || '-'}" ในระบบ` : !leaveDays(x, c) ? 'ช่วงที่ลาเป็นวันหยุดของฝ่ายนี้อยู่แล้ว ไม่ต้องยื่นลา' : '',
    cols: ['holidays'], // (v1.0.2998) ไม่นับวันที่ฝ่ายนั้นหยุดอยู่แล้ว
    col: () => 'leave_requests', page: () => '/hr/leave',
    data: (x, c) => ({ staff: staffName(findStaff(x.staff, c.staff)), type: x.type, from: x.from, to: x.to, days: leaveDays(x, c), dept: String(findStaff(x.staff, c.staff).dept || '').trim(), reason: x.reason || (x.medical ? 'ลาป่วย (มีใบรับรองแพทย์)' : LEAVE_LABEL[x.type]), status: 'pending', approvedBy: null, byUid: c.byUid || '', viaDoc: true }),
    // แก้ใบลาได้เฉพาะ HR/ผู้จัดการ → บอกให้รู้ว่าวันไม่ตรงกับใบที่ยื่นไว้
    more: (x, c) => { const o = (c.existing?.leave_requests || []).find(l => l && !l.deleted && DOC_LINKS.leave_form.same(x, l, c)); return o && (o.from !== x.from || (o.to || o.from) !== x.to) ? [`ℹ️ มีใบลา ${dmy(o.from)}${o.to && o.to !== o.from ? ` – ${dmy(o.to)}` : ''} อยู่แล้ว — วันในเอกสารไม่ตรงกัน ให้ HR หรือผู้จัดการแก้ในหน้าใบลา`] : [] },
    same: (x, o, c) => key(o.staff) === key(staffName(findStaff(x.staff, c.staff))) && o.from <= x.to && o.to >= x.from && !['rejected', 'cancelled'].includes(o.status),
    notify: (x, c) => ({ type: 'hr', title: `🏖️ ใบลารออนุมัติ: ${staffName(findStaff(x.staff, c.staff)) || x.staff}`, body: join(LEAVE_LABEL[x.type], `${dmy(x.from)}${x.to !== x.from ? ` – ${dmy(x.to)}` : ''}`, `${leaveDays(x, c)} วัน`, `ปีนี้${LEAVE_LABEL[x.type]}ไปแล้ว ${leaveUsed(x, c)} วัน`), link: '/hr/leave', roles: ['hr', 'manager'] }),
  },
  resume: {
    icon: '🙋', label: 'ใบสมัครงาน / เรซูเม่', to: 'หน้ารับสมัครงาน (ผู้สมัครใหม่)', role: 'hr', secret: true,
    ask: 'เรซูเม่/ใบสมัครงานของคนที่สมัครเข้าทำงานกับร้านเรา',
    shape: '{"name":"ชื่อ นามสกุล","phone":"เบอร์","email":"อีเมล","position":"ตำแหน่งที่สมัคร","note":"สรุปประสบการณ์ที่ตรงงาน 2-3 ประโยค (ไม่ใส่ศาสนา สถานะสมรส เลขบัตร)"}',
    clean: raw => rowsOf(raw, 10).map(x => ({ name: t(x.name), phone: loosePhones(x.phone).phone, email: t(x.email), position: t(x.position, 60), note: long(x.note, 600) })).filter(x => x.name),
    line: x => join(`🙋 ${x.name}`, x.position && `สมัคร ${x.position}`, x.phone, x.note),
    col: () => 'recruitment_applicants', page: () => '/hr/recruitment?tab=applicants',
    copy: rows => rows.length === 1 ? `สวัสดีครับ คุณ${rows[0].name.split(/\s+/)[0].replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)/, '')} ทางโชว์รูมได้รับใบสมัคร${rows[0].position ? `ตำแหน่ง ${rows[0].position} ` : ''}แล้ว ขอนัดคุยรายละเอียดงาน สะดวกวันและเวลาไหนบ้างครับ` : '', copyLabel: '📋 คัดลอกข้อความนัดสัมภาษณ์',
    data: (x, c) => ({ jobId: jobFor(x.position, c.jobs)?.id || '', name: x.name, phone: x.phone, email: x.email, appliedDate: c.today, status: 'new', score: null, note: join(x.position && `สมัครตำแหน่ง ${x.position}`, x.note), resumeUrl: '#' }),
    same: (x, o) => key(o.name) === key(x.name) && (!x.phone || !o.phone || String(o.phone).replace(/\D/g, '').slice(-9) === x.phone.replace(/\D/g, '').slice(-9)),
  },
  holiday_notice: {
    icon: '📆', label: 'ประกาศวันหยุดของร้าน', to: 'หน้าวันหยุด (เตือนตอนนัดลูกค้า/นัดส่งมอบ)', kb: true,
    ask: 'ประกาศวันหยุดประจำปี/วันหยุดพิเศษของบริษัทหรือโชว์รูมเรา (รายการวันที่หยุด)',
    shape: '[{"name":"ชื่อวันหยุด","date":"YYYY-MM-DD","open":true ถ้าเขียนว่าโชว์รูมยังเปิดวันนั้น / false ถ้าเขียนว่าร้านปิด (ไม่ได้เขียน = เว้นไว้),"departments":["ฝ่ายที่หยุด"] เฉพาะเมื่อระบุว่าหยุดแค่บางฝ่าย}] ทุกวัน (หยุดหลายวันติดกัน = แยกวันละแถว)',
    clean: raw => rowsOf(raw, 60).map(x => ({ name: t(x.name), date: looseDate(x.date), open: looseYes(x.open), shut: x.open === false || /^(?:false|no|ปิด)$/i.test(String(x.open ?? '').trim()), departments: list(x.departments) })).filter(x => x.name && x.date),
    line: x => `📆 ${dmy(x.date)} ${x.name}${x.open ? ' (ร้านเปิด)' : x.shut ? ' (ร้านปิด)' : ''}${x.departments?.length ? ` · หยุดเฉพาะ ${x.departments.join(', ')}` : ''}`,
    col: () => 'holidays', page: () => '/settings/holidays',
    copy: (rows, c) => holidayText(rows, c.today), copyLabel: '📋 คัดลอกประกาศแจ้งลูกค้า',
    data: x => ({ name: x.name, date: x.date, type: 'company', showroomOpen: isOpen(x), departments: holDepts(x), source: 'ai-doc' }),
    // (v1.0.2998) วันหยุดราชการที่ลงไว้ก่อนแล้ว (ค่าเริ่มต้น = ร้านเปิด) → ประกาศบอกว่าปิด/หยุดบางฝ่าย ต้องแก้ตาม
    upd: (x, o) => ({ ...((x.shut || x.open) && (o.showroomOpen !== false) !== isOpen(x) ? { showroomOpen: isOpen(x) } : {}), ...(holDepts(x).length && holDepts(x).join() !== (o.departments || []).join() ? { departments: holDepts(x) } : {}) }),
    doneText: n => `🔄 แก้วันหยุดที่ลงไว้แล้วให้ตรงประกาศ ${n} วัน`,
    cols: ['test_drives', 'appointments'],
    more: (x, c, rows, i) => i ? [] : clashLines(closedFor(rows, c)),
    sellers: (_, c, plan) => clashSellers(closedFor([...plan.items, ...plan.updates].map(i => i.row), c)),
    same: (x, o) => o.date === x.date,
  },
  shift_schedule: {
    icon: '🕘', label: 'ตารางเวร / ตารางกะพนักงาน', to: 'หน้าตารางกะ',
    ask: 'ตารางเวร/ตารางกะ/ตารางวันหยุดประจำสัปดาห์ของพนักงานร้านเรา (ชื่อคน × วันที่)',
    shape: '[{"staff":"ชื่อพนักงาน","date":"YYYY-MM-DD","shift":"morning" (เช้า) | "day" (กลางวัน/เต็มวัน) | "afternoon" (บ่าย) | "off" (หยุด)}] ทุกช่องที่กรอกไว้',
    clean: raw => { const s = new Set(); return rowsOf(raw, 400).map(x => ({ staff: t(x.staff, 60), date: looseDate(x.date), shift: oneOf(x.shift, Object.keys(SHIFT_LABEL), '') })).filter(x => x.staff && x.date && x.shift && !s.has(key(x.staff) + x.date) && s.add(key(x.staff) + x.date)) },
    line: x => `🕘 ${dmy(x.date)} ${x.staff} — ${SHIFT_LABEL[x.shift]}`,
    block: (x, c) => findStaff(x.staff, c.staff) ? '' : `ไม่พบพนักงานชื่อ "${x.staff}"`,
    col: () => 'shift_schedules', page: () => '/hr/shift',
    data: (x, c) => ({ staffId: findStaff(x.staff, c.staff).id, date: x.date, shift: x.shift }),
    upd: (x, o) => o.shift === x.shift ? {} : { shift: x.shift },
    doneText: n => `🔄 เปลี่ยนกะที่ลงไว้ให้ตรงตารางใหม่ ${n} ช่อง`,
    same: (x, o, c) => o.date === x.date && o.staffId === findStaff(x.staff, c.staff)?.id,
  },
  // (v1.0.2904)
  ad_result: {
    icon: '📊', label: 'ผลโฆษณา (Facebook / TikTok / Google Ads / LINE)', to: 'หน้าแคมเปญการตลาด (ยอดใช้ + ลีด)',
    ask: 'รูปแคปหรือรายงานผลโฆษณาของร้านเรา: ยอดเงินที่ใช้ไป การเข้าถึง คลิก ข้อความ/ลีด ราคาต่อลีด จาก Ads Manager หรือเอเจนซี — ไม่ใช่โปรโมชั่นขายรถ (campaign)',
    shape: '[{"name":"ชื่อแคมเปญโฆษณาตามที่แสดง","platform":"facebook" | "tiktok" | "google" | "line" | "other","startDate":"YYYY-MM-DD","endDate":"YYYY-MM-DD","budget":งบที่ตั้งไว้,"spent":ยอดที่ใช้ไป,"reach":เข้าถึง,"clicks":คลิก,"leads":ข้อความหรือลีดที่ได้}] ทุกแคมเปญที่เห็น ไม่รวมแถวยอดรวม',
    clean: raw => rowsOf(raw, 40).map(x => ({ name: t(x.name, 120), platform: oneOf(x.platform, ['facebook', 'tiktok', 'google', 'line', 'other'], 'other'), startDate: looseDate(x.startDate), endDate: looseDate(x.endDate), budget: int(x.budget), spent: Math.round(looseNum(x.spent) * 100) / 100, reach: int(x.reach), clicks: int(x.clicks), leads: int(x.leads) })).filter(x => x.name && (x.spent > 0 || x.reach || x.leads)),
    line: x => join(`📊 ${x.name}`, x.spent > 0 && `ใช้ไป ${baht(x.spent)}`, x.reach > 0 && `เข้าถึง ${x.reach.toLocaleString('en-US')}`, x.leads > 0 && `ลีด ${x.leads.toLocaleString('en-US')}`, x.leads > 0 && x.spent > 0 && `ลีดละ ${baht(Math.round(x.spent / x.leads))}`),
    col: () => 'marketing_campaigns', page: () => '/marketing/campaigns',
    data: (x, c) => ({ name: x.name, ...(x.platform === 'other' ? {} : { channel: x.platform }), type: { google: 'google', line: 'line' }[x.platform] || 'social', status: x.endDate && x.endDate < c.today ? 'ended' : 'active', startDate: x.startDate || c.today, endDate: x.endDate || '', budget: x.budget || x.spent, spent: x.spent, reach: x.reach, clicks: x.clicks, leads: x.leads, sales: 0, channels: [x.platform], target: '', note: 'ผลโฆษณาจากเอกสาร (AI อ่าน)' }),
    same: (x, o) => key(o.name) === key(x.name),
    // แคปรอบใหม่ของแคมเปญเดิม = อัปเดตยอดล่าสุด (ยอดสะสม ไม่มีวันลดลง)
    upd: (x, o) => onlyNew({ spent: x.spent, reach: x.reach, clicks: x.clicks, leads: x.leads }, o, (a, b) => a > b),
    more: (x, c, rows, i) => { const l = rows.filter(r => r.leads > 0 && r.spent > 0).sort((a, b) => a.spent / a.leads - b.spent / b.leads); return !i && l.length > 1 ? `💡 ลีดถูกสุด: ${l[0].name} (${baht(Math.round(l[0].spent / l[0].leads))}) · แพงสุด: ${l[l.length - 1].name} (${baht(Math.round(l[l.length - 1].spent / l[l.length - 1].leads))})` : '' },
  },
  complaint_letter: {
    icon: '📢', label: 'เรื่องร้องเรียนของลูกค้า', to: 'หน้าเรื่องร้องเรียน + งานติดต่อกลับวันนี้',
    ask: 'จดหมาย/อีเมล/แคปข้อความที่ลูกค้าร้องเรียนหรือไม่พอใจรถ บริการ หรือพนักงาน และต้องการให้แก้ไข รวมถึงหนังสือจาก สคบ. — ไม่ใช่รีวิวสาธารณะ (review_capture)',
    shape: '{"custName":"ชื่อลูกค้า","phone":"เบอร์","vehicle":"รุ่นรถ/ทะเบียน","category":"product" (ตัวรถ) | "service" (ศูนย์) | "sales" (ทีมขาย) | "delivery" (ส่งมอบ) | "billing" (การเงิน) | "staff" (พนักงาน) | "other","priority":"critical" (สคบ./ความปลอดภัย/ขู่ฟ้อง) | "high" | "medium" | "low","subject":"เรื่องสั้นๆ","detail":"รายละเอียดและสิ่งที่ลูกค้าต้องการ","due":"YYYY-MM-DD ถ้ากำหนดวันตอบ"}',
    clean: raw => rowsOf(raw, 5).map(x => ({ custName: t(x.custName) || 'ลูกค้า (ไม่ระบุชื่อ)', phone: loosePhones(x.phone).phone, vehicle: t(x.vehicle, 80), category: oneOf(x.category, ['product', 'service', 'sales', 'delivery', 'billing', 'staff', 'other'], 'other'), priority: oneOf(x.priority, ['critical', 'high', 'medium', 'low'], 'high'), subject: t(x.subject, 140), detail: long(x.detail, 2000), due: looseDate(x.due) })).filter(x => x.subject),
    line: x => join(`📢 ${x.subject}`, x.custName, x.vehicle, x.priority === 'critical' && '🚨 เร่งด่วนมาก', x.due && `ตอบภายใน ${dmy(x.due)}`),
    col: () => 'complaints', page: () => '/crm/complaints',
    data: (x, c) => ({ custName: x.custName, phone: x.phone, vehicle: x.vehicle, category: x.category, priority: x.priority, subject: x.subject, detail: x.detail, status: 'open', openDate: c.today, closedDate: null, response: '' }),
    same: (x, o) => !['resolved', 'closed'].includes(o.status) && key(o.subject) === key(x.subject) && key(o.custName) === key(x.custName),
    tasks: (x, c) => [task(`ติดต่อกลับเรื่องร้องเรียน ${x.custName}: ${x.subject}`, c.today, c.by, join(x.phone, x.vehicle, x.due && `ต้องตอบภายใน ${dmy(x.due)}`))],
    notify: x => ({ type: 'customer', title: `📢 ${x.priority === 'critical' ? '🚨 ' : ''}ร้องเรียนใหม่: ${x.subject}`, body: join(x.custName, x.vehicle, x.due && `ตอบภายใน ${dmy(x.due)}`), link: '/crm/complaints', roles: ['manager'] }),
    copy: ([x]) => `เรียนคุณ${x.custName.replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '')}\nทางโชว์รูมได้รับเรื่อง "${x.subject}" แล้ว ต้องขออภัยในความไม่สะดวกครับ ผู้จัดการกำลังตรวจสอบและจะติดต่อกลับโดยเร็วที่สุด${x.phone ? '' : '\nรบกวนขอเบอร์โทรที่ติดต่อสะดวกด้วยครับ'}`, copyLabel: '📋 คัดลอกข้อความรับเรื่อง',
  },
  pdi_form: {
    icon: '🔍', label: 'ใบตรวจรถก่อนส่งมอบ (PDI)', to: 'หน้า PDI (รอช่างยืนยันผล)',
    ask: 'ใบตรวจสภาพรถใหม่ก่อนส่งมอบ/ใบตรวจรับรถจากรถเทรลเลอร์ (PDI checklist) ที่มีเลขตัวถังและผลตรวจหรือจุดบกพร่อง — ไม่ใช่ใบส่งมอบที่ลูกค้าเซ็น (delivery_form)',
    shape: '[{"vin":"เลขตัวถัง","brand":"ยี่ห้อ","model":"รุ่น","color":"สี","tech":"ผู้ตรวจ","date":"YYYY-MM-DD","defects":["จุดบกพร่องที่พบ"],"notes":"หมายเหตุ"}]',
    clean: raw => rowsOf(raw, 20).map(x => ({ vin: vin(x.vin), brand: t(x.brand, 30), model: t(x.model, 60), color: t(x.color, 40), tech: t(x.tech, 60), date: looseDate(x.date), defects: list(x.defects, 30), notes: long(x.notes, 400) })).filter(x => x.vin.length >= 6),
    line: x => join(`🔍 ${x.model || 'รถ'} …${x.vin.slice(-6)}`, x.color && `สี${x.color}`, x.defects.length ? `พบ ${x.defects.length} จุด: ${x.defects.slice(0, 4).join(', ')}` : 'ไม่พบจุดบกพร่อง', x.tech),
    col: () => 'pdi', page: () => '/dms/pdi',
    data: (x, c) => { const v = carByVin(x.vin, c.vehicles); return { vehicleId: v?.id || '', brand: v?.brand || x.brand, model: v?.model || x.model, color: v?.color || x.color, vin: v?.vin || x.vin, techName: x.tech, status: 'inprogress', checks: {}, defects: x.defects, startDate: x.date && x.date <= c.today ? x.date : c.today, notes: join(x.notes, 'จากใบตรวจกระดาษ (AI อ่าน) — เปิดดูแล้วกดผ่าน PDI') } },
    same: (x, o) => vin(o.vin).endsWith(x.vin.slice(-8)) && o.status !== 'cancelled',
    upd: (x, o) => o.status === 'passed' ? {} : (d => d.length > (o.defects || []).length ? { defects: d } : {})([...new Set([...(o.defects || []), ...x.defects])]),
    tasks: (x, c) => x.defects.length ? [task(`แก้จุดบกพร่อง ${x.model || 'รถ'} …${x.vin.slice(-6)} (${x.defects.length} จุด)`, addDays(c.today, 1), '', x.defects.join(', '))] : [],
    more: (x, c) => { const b = carByVin(x.vin, c.bookings); return b && x.defects.length ? `⚠️ คันนี้เป็นของ ${bkName(b)}${b.deliveryDate ? ` นัดส่ง ${dmy(b.deliveryDate)}` : ''} — แก้ให้เสร็จก่อนส่งมอบ` : '' },
  },
  // (v1.0.2933) ของแต่ง/ที่ชาร์จของรถลูกค้า → ใบรับประกันเข้าหน้ารับประกัน · ใบนัดติดตั้งเข้านัดศูนย์
  booking_change: {
    icon: '🔁', label: 'ใบขอเปลี่ยนแปลงการจอง', to: 'ใบจองของลูกค้าคนนั้น (แก้สี รุ่น วันส่งมอบ ราคา)',
    ask: 'ใบขอเปลี่ยนแปลงการจอง/บันทึกแนบท้ายใบจอง ที่ลูกค้าซึ่งจองไว้แล้วขอเปลี่ยนสี รุ่น รุ่นย่อย วันส่งมอบ ราคา เงินดาวน์ หรือชื่อผู้จอง — ใบจองใหม่ให้เป็น booking_form ขอยกเลิกหรือคืนเงินให้เป็น withdraw_form',
    shape: '[{"bookingNo":"เลขที่ใบจองเดิม","custName":"ชื่อผู้จองเดิม","phone":"เบอร์","oldModel":"รุ่นเดิม","model":"รุ่นใหม่","variant":"รุ่นย่อยใหม่","color":"สีภายนอกใหม่","colorIn":"สีภายในใหม่","deliveryDate":"YYYY-MM-DD วันส่งมอบใหม่","price":ราคารถใหม่,"down":เงินดาวน์ใหม่,"newName":"ชื่อผู้จองใหม่","reason":"เหตุผล","signed":true ถ้ามีลายเซ็นลูกค้า}] ใส่เฉพาะช่องที่ใบนี้ขอเปลี่ยน ช่องที่คงเดิมไม่ต้องใส่',
    clean: raw => rowsOf(raw, 10).map(x => ({ bookingNo: t(x.bookingNo, 40), custName: t(x.custName), phone: loosePhones(x.phone).phone, oldModel: t(x.oldModel, 60), model: t(x.model, 60), variant: t(x.variant, 60), color: t(x.color, 40), colorIn: t(x.colorIn, 40), deliveryDate: looseDate(x.deliveryDate), price: (n => n >= 100000 && n <= 20000000 ? n : 0)(int(x.price)), down: int(x.down), newName: t(x.newName), reason: t(x.reason, 200), signed: looseYes(x.signed) })).filter(x => (x.bookingNo || x.custName || x.phone) && (x.model || x.variant || x.color || x.colorIn || x.deliveryDate || x.price || x.down || x.newName)),
    line: x => join(`🔁 ${x.custName || x.bookingNo || x.phone}`, (x.model || x.variant) && `เปลี่ยนเป็น ${[x.model, x.variant].filter(Boolean).join(' ')}`, x.color && `สีใหม่ ${x.color}`, x.colorIn && `ภายใน ${x.colorIn}`, x.deliveryDate && `ส่งมอบ ${dmy(x.deliveryDate)}`, x.price > 0 && `ราคา ${baht(x.price)}`, x.down > 0 && `ดาวน์ ${baht(x.down)}`, x.newName && `ชื่อใหม่ ${x.newName}`, x.reason),
    col: () => 'bookings', page: () => '/crm/bookings', doneText: n => `🔁 แก้ใบจองให้แล้ว ${n} ใบ`,
    same: () => false,
    also: (x, c) => { const { b, plan } = bookingEdit(x, c); return b?.id && Object.keys(plan.patch).length ? [{ col: 'bookings', id: b.id, patch: plan.patch, before: Object.fromEntries(Object.keys(plan.patch).map(f => [f, b[f] ?? null])) }] : [] },
    missing: (x, c) => { const { b, why } = bookingEdit(x, c); return b ? '' : why },
    notes: (x, c) => { const { b, plan } = bookingEdit(x, c); return b ? [`📋 ${join(bkName(b), b.bookingNo, b.salesName && `เซลส์ ${b.salesName}`)}`, ...plan.rows, ...plan.warn.map(w => `⚠️ ${w}`)] : [] },
    more: (x, c) => { const n = DOC_LINKS.booking_change.notes(x, c); return n.length > 1 ? [...n, SHEET_NOTE] : n },
    sellers: (_, c, plan) => plan.updates.map(u => ({ b: c.bookings.find(b => b.id === u.id), u })).filter(m => m.b?.salesName).map(({ b, u }) => ({ names: [b.salesName], title: `🔁 แก้ใบจองของ ${bkName(b)} แล้ว`, body: bookingEdit(u.row, c).plan.rows.join(' · '), link: '/crm/bookings' })),
  },
  // (v1.0.2945) ใบเบิกของแถม/ของแต่ง → รายการของในใบจอง + งานเตรียมของก่อนวันส่งมอบ
  referral_form: { // (v1.0.2953)
    icon: '🤝', label: 'ใบแนะนำเพื่อน (ลูกค้าแนะนำลูกค้า)', to: 'หน้าโปรแกรมแนะนำเพื่อน (รอตรวจสอบ) + เพิ่มเพื่อนที่ถูกแนะนำเป็นลีด + นัดโทร',
    ask: 'ใบแนะนำเพื่อนมาซื้อรถ แบบฟอร์ม Friend Get Friend หรือแคปข้อความที่ลูกค้าเก่า/คนรู้จักส่งชื่อเพื่อนที่สนใจรถมาให้ (ต้องมีทั้งผู้แนะนำและผู้ถูกแนะนำ) — ไม่มีผู้แนะนำให้เป็น lead_list',
    shape: '[{"referrer":"ชื่อผู้แนะนำ","referrerPhone":"เบอร์ผู้แนะนำ","referee":"ชื่อเพื่อนที่ถูกแนะนำ","refereePhone":"เบอร์เพื่อน","model":"รุ่นที่เพื่อนสนใจ","reward":ค่าแนะนำเป็นบาทถ้าเขียนไว้ (ไม่เห็นใส่ 0),"note":"หมายเหตุ"}] 1 แถวต่อเพื่อน 1 คน',
    clean: raw => rowsOf(raw, 30).map(x => ({ referrer: t(x.referrer), referrerPhone: loosePhones(x.referrerPhone).phone, referee: t(x.referee), refereePhone: loosePhones(x.refereePhone).phone, model: t(x.model, 60), reward: (n => n <= 100000 ? n : 0)(int(x.reward)), note: t(x.note, 200) })).filter(x => x.referrer && x.referee && (key(x.referrer) !== key(x.referee) || (x.referrerPhone && x.refereePhone && x.referrerPhone !== x.refereePhone))),
    line: x => join(`🤝 ${x.referrer} แนะนำ ${x.referee}`, x.refereePhone, x.model, x.reward > 0 && `ค่าแนะนำ ${baht(x.reward)}`),
    col: () => 'referrals', page: () => '/crm/referral',
    data: (x, c) => ({ referrer: x.referrer, referrerPhone: x.referrerPhone, referee: x.referee, refereePhone: x.refereePhone, model: x.model, status: 'pending', reward: x.reward, submitDate: c.now || c.today, ...(x.note ? { note: x.note } : {}) }),
    same: (x, o) => o.status !== 'rejected' && (x.refereePhone && o.refereePhone ? loosePhones(o.refereePhone).phone === x.refereePhone : key(o.referee) === key(x.referee) && key(o.referrer) === key(x.referrer)),
    // เพื่อนที่ถูกแนะนำ → ลีด (กันซ้ำ + นัดติดตามแบบเดียวกับรายชื่อลูกค้า)
    leads: rows => rows.map(x => ({ name: x.referee, phone: x.refereePhone, lineId: '', model: x.model, note: `แนะนำโดย ${x.referrer}${x.referrerPhone ? ` ${x.referrerPhone}` : ''}${x.note ? ` · ${x.note}` : ''}`.slice(0, 200) })),
    leadSource: 'referral',
    more: (x, c, rows, i) => [...(!x.refereePhone ? [`⚠️ ${x.referee} ไม่มีเบอร์ — ขอเบอร์จาก ${x.referrer} แล้วเพิ่มเป็นลีดเอง`] : []), ...(i === 0 && rows.some(r => !r.reward) ? ['💡 ในใบไม่ได้เขียนค่าแนะนำ ให้ผู้จัดการใส่ยอดก่อนจ่าย'] : [])],
    copy: ([x]) => `ขอบคุณคุณ${x.referrer.replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '')}มากครับที่แนะนำเพื่อนมา ทางเราจะติดต่อไปดูแลให้อย่างดี แล้วจะแจ้งความคืบหน้าให้ทราบครับ`, copyLabel: '📋 คัดลอกข้อความขอบคุณผู้แนะนำ',
  },
  loan_form: { // (v1.0.2960) ใบคำขอสินเชื่อที่ลูกค้ากรอก → ร่างใบยื่นไฟแนนซ์
    icon: '📝', label: 'ใบคำขอสินเชื่อ / เช่าซื้อ ที่ลูกค้ากรอก', to: 'หน้ายื่นไฟแนนซ์ (ฉบับร่าง) + อาชีพ/รายได้ในแฟ้มลูกค้า',
    ask: 'ใบสมัคร/ใบคำขอสินเชื่อรถยนต์หรือคำขอเช่าซื้อของธนาคาร/ไฟแนนซ์ ที่ลูกค้ากรอกข้อมูลเพื่อยื่นกู้ (ยังไม่มีผล) — ผลอนุมัติ/ไม่อนุมัติใช้ finance_result · สลิปเงินเดือน บัตรประชาชน statement ใช้ customer_doc',
    shape: '[{"name":"ชื่อ-นามสกุลผู้ขอ","phone":"เบอร์มือถือ","bank":"ธนาคาร/ไฟแนนซ์","model":"ยี่ห้อ รุ่น รุ่นย่อย","price":ราคารถ,"down":เงินดาวน์เป็นบาท,"loan":ยอดจัด,"months":จำนวนงวด,"rate":ดอกเบี้ย%ต่อปี,"monthly":ค่างวด,"occupation":"อาชีพ","workplace":"ที่ทำงาน","income":รายได้ต่อเดือน,"debt":ภาระผ่อนอื่นต่อเดือน,"guarantor":"ชื่อผู้ค้ำ ถ้ามี","signed":true ถ้าเห็นลายเซ็นผู้ขอ false ถ้าช่องลายเซ็นว่าง null ถ้าไม่เห็นหน้านั้น}] ไม่เห็นใส่ 0 หรือ "" ห้ามใส่เลขบัตรประชาชน',
    clean: raw => rowsOf(raw, 10).map(x => ({ name: t(x.name), phone: loosePhones(x.phone).phone, bank: t(x.bank, 60), model: t(x.model, 80), price: int(x.price), down: int(x.down), loan: int(x.loan), months: (n => n >= 6 && n <= 120 ? n : 0)(int(x.months)), rate: (n => n > 0 && n < 30 ? Math.round(n * 100) / 100 : 0)(looseNum(x.rate)), monthly: int(x.monthly), occupation: t(x.occupation, 60), workplace: t(x.workplace, 80), income: int(x.income), debt: int(x.debt), guarantor: t(x.guarantor), signed: x.signed == null ? null : looseYes(x.signed) })).filter(x => x.name || x.phone),
    line: x => join(`📝 ${x.name || x.phone}`, x.bank, x.model, loanNumbers(x).loan > 0 && `ยอดจัด ${baht(loanNumbers(x).loan)}`, x.months > 0 && `${x.months} งวด`, x.occupation, x.income > 0 && `รายได้ ${baht(x.income)}`),
    col: () => 'finance_applications', page: () => '/finance/application',
    data: (x, c) => {
      const m = custOf(x, c.customers), n = loanNumbers(x, loanPrice(x, c))
      return { custName: x.name || x.phone, phone: x.phone || m?.phone || '', vehicle: x.model || m?.interestedModel || '', vehiclePrice: n.price, downPayment: n.down, loanAmount: n.loan, tenure: x.months, bank: x.bank, monthlyPayment: n.monthly, rate: x.rate, occupation: occupationFromText(x.occupation) || null, status: 'draft', submittedDate: c.today, approvedDate: null, note: join(x.workplace && `ที่ทำงาน ${x.workplace}`, x.guarantor && `ผู้ค้ำ ${x.guarantor}`, 'จากใบคำขอที่ลูกค้ากรอก'), documents: [], bookingId: m?.bookingId || null, customerId: m?.id || null, salesperson: m?.assignedTo || c.by || '' }
    },
    same: (x, o) => sameLoanApp(x, o), upd: (x, o, c) => loanFill(x, o, loanPrice(x, c)),
    also: (x, c) => { const m = custOf(x, c.customers), patch = m ? custFill(x, m) : {}; return Object.keys(patch).length ? [{ col: 'customers', id: m.id, patch, before: Object.fromEntries(Object.keys(patch).map(k => [k, m[k] ?? null])) }] : [] },
    leads: rows => rows.map(x => ({ name: x.name, phone: x.phone, lineId: '', model: x.model, note: `กรอกใบคำขอสินเชื่อ${x.bank ? ` ${x.bank}` : ''}แล้ว` })),
    more: (x, c) => [...(custOf(x, c.customers) ? [] : [`👤 ${x.name || x.phone} ยังไม่มีในรายชื่อลูกค้า (หรือชื่อซ้ำหลายคน)`]), ...loanHints(x, loanPrice(x, c)), `📤 ส่งแล้วกด "ส่งธนาคาร" ในหน้ายื่นไฟแนนซ์ หรือพิมพ์ "${(x.name || 'ชื่อลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(' ')[0]}ส่งไฟแนนซ์แล้ว"`],
    copy: rows => rows.length === 1 ? finDocsCustomerText(occupationFromText(rows[0].occupation), rows[0].name) : '', copyLabel: '📋 คัดลอกข้อความขอเอกสาร',
  },
  red_plate: { // (v1.0.2956) ทะเบียนคุมป้ายแดง → ใบจอง
    icon: '🟥', label: 'ทะเบียนคุมป้ายแดง / ใบรับป้ายแดง', to: 'ป้ายแดงในใบจองของลูกค้าคนนั้น (หน้าติดตามป้ายทะเบียน)',
    ask: 'สมุด/ตารางคุมป้ายแดงของโชว์รูม หรือใบรับป้ายแดงที่ลูกค้าเซ็น (ป้ายแดงแผ่นไหนอยู่กับลูกค้าคนไหน) — ป้ายขาวที่จดเสร็จแล้วใช้ plate_list',
    shape: '[{"plate":"เลขป้ายแดง เช่น ก-0041","custName":"ชื่อลูกค้า","phone":"เบอร์","bookingNo":"เลขใบจอง","vin":"เลขตัวถัง","out":"YYYY-MM-DD วันที่จ่ายป้าย","back":"YYYY-MM-DD วันที่คืนป้าย ถ้าคืนแล้ว","deposit":ค่ามัดจำป้าย}] ทุกแถวที่มีเลขป้าย',
    clean: raw => rowsOf(raw, 200).map(x => ({ plate: t(x.plate, 20), custName: t(x.custName), phone: loosePhones(x.phone).phone, bookingNo: t(x.bookingNo, 40), vin: vin(x.vin), out: looseDate(x.out), back: looseDate(x.back), deposit: int(x.deposit) })).filter(x => /\d/.test(x.plate) && (x.custName || x.phone || x.bookingNo || x.vin)),
    line: x => join(`🟥 ${x.plate}`, x.custName || x.bookingNo || x.phone, x.out && `จ่าย ${dmy(x.out)}`, x.back ? `คืนแล้ว ${dmy(x.back)}` : x.deposit > 0 && `มัดจำ ${baht(x.deposit)}`),
    col: () => 'bookings', page: () => '/dms/plates', doneText: n => `🟥 ใส่ป้ายแดงในใบจองแล้ว ${n} คัน`,
    same: () => false,
    also: (x, c) => { const b = redCar(x, c); return x.back || !b?.id || String(b.redPlate || '').trim() ? [] : [{ col: 'bookings', id: b.id, patch: { redPlate: x.plate }, before: { redPlate: b.redPlate ?? null } }] },
    missing: (x, c) => x.back || redCar(x, c) ? '' : `ไม่พบใบจองของ ${x.custName || x.bookingNo || x.phone || x.vin} (ป้าย ${x.plate}) หรือชื่อตรงหลายใบ`,
    block: (x, c) => { const b = x.back ? null : redCar(x, c), was = String(b?.redPlate || '').trim(); return was && plateOf(was) !== plateOf(x.plate) ? `${bkName(b)} ในระบบเป็นป้าย ${was} แต่ในสมุดเป็น ${x.plate} — ไม่แก้ทับให้` : '' },
    more: (x, c) => {
      if (x.back) return []
      const b = redCar(x, c), p = plateOf(x.plate), other = (c.bookings || []).find(o => o && !o.deleted && o.id !== b?.id && !['ถอนจอง', 'ยกเลิก'].includes(o.status) && plateOf(o.redPlate) === p && !String(o.whitePlate || '').trim())
      const days = x.out ? Math.round((Date.parse(c.today) - Date.parse(x.out)) / 864e5) : 0
      return [...(other ? [`⚠️ ป้าย ${x.plate} ในระบบยังอยู่กับ ${bkName(other)} ด้วย — ตรวจว่าคืนแล้วหรือยัง`] : []), ...(String(b?.whitePlate || '').trim() ? [`🔁 ${bkName(b)} ได้ป้ายขาวแล้ว (${b.whitePlate}) — ตามป้ายแดง ${x.plate} คืน${x.deposit > 0 ? ` แล้วคืนมัดจำ ${baht(x.deposit)}` : ''}`] : days > 30 ? [`⏰ ${x.custName || bkName(b || {})} ใช้ป้ายแดง ${x.plate} มา ${days} วันแล้ว`] : [])]
    },
  },
  shop_receipt: { // (v1.0.2957) ใบเสร็จที่ร้านออกให้ลูกค้า → ใบจอง (ไม่ใช่ค่าใช้จ่ายของร้าน)
    icon: '🧾', label: 'ใบเสร็จรับเงินที่ร้านออกให้ลูกค้า', to: 'ใบจองของลูกค้าคนนั้น + คิวให้การเงินยืนยันยอด',
    ask: 'ใบเสร็จรับเงิน/ใบรับเงิน/ใบกำกับภาษี ที่โชว์รูมเราออกให้ลูกค้า (หัวกระดาษเป็นร้านเรา ผู้จ่ายเป็นลูกค้า) ค่าเงินจอง เงินดาวน์ ค่ารถ หรือของแต่ง — ใบเสร็จที่ร้านอื่นออกให้เรา (เราเป็นคนจ่าย) ใช้ receipt · สลิปโอนเงินใช้ payment_slip',
    shape: '[{"no":"เลขที่ใบเสร็จ","date":"YYYY-MM-DD","custName":"ชื่อลูกค้า","phone":"เบอร์","bookingNo":"เลขใบจอง","vin":"เลขตัวถัง","model":"รุ่น","amount":ยอดที่รับจริงรวม VAT,"for":"deposit" เงินจอง | "down" เงินดาวน์ | "car" ค่ารถ/ส่วนที่เหลือ | "gear" ของแต่ง | "other","by":"cash" | "transfer" | "card" | "cheque" ถ้าติ๊กไว้,"void":true ถ้าประทับยกเลิก}] 1 แถวต่อใบเสร็จ 1 ใบ',
    clean: raw => rowsOf(raw, 50).map(x => ({ no: t(x.no, 40), date: looseDate(x.date), custName: t(x.custName), phone: loosePhones(x.phone).phone, bookingNo: t(x.bookingNo, 40), vin: vin(x.vin), model: t(x.model, 60), amount: Math.round(looseNum(x.amount) * 100) / 100, for: oneOf(x.for, Object.keys(RECEIPT_FOR), 'other'), by: oneOf(x.by, Object.keys(PAY_BY), ''), void: looseYes(x.void) })).filter(x => x.amount > 0 && (x.custName || x.phone || x.bookingNo || x.vin)),
    line: x => join(`🧾 ${x.void ? '(ยกเลิก) ' : ''}${x.no || 'ใบเสร็จ'}`, x.custName || x.bookingNo || x.phone, RECEIPT_FOR[x.for], baht(x.amount), PAY_BY[x.by], x.date && dmy(x.date)),
    chain: true, col: () => 'bookings', page: () => '/crm/bookings', doneText: (n, ups) => `🧾 ใส่ใบเสร็จในใบจองแล้ว ${ups.reduce((a, u) => a + (u.rows || 1), 0)} ใบ`,
    same: () => false,
    also: (x, c) => { const b = x.void || ['gear', 'other'].includes(x.for) ? null : redCar(x, c), p = b?.id && receiptPlan(x, b, c.today); return p && Object.keys(p.patch).length ? [{ col: 'bookings', id: b.id, patch: p.patch, before: p.before }] : [] },
    missing: (x, c) => x.void || ['gear', 'other'].includes(x.for) || redCar(x, c) ? '' : `ไม่พบใบจองของ ${x.custName || x.bookingNo || x.phone || x.vin} หรือชื่อตรงหลายใบ — ใบเสร็จ ${x.no || ''} ${baht(x.amount)} ยังไม่ได้ลง`,
    notes: (x, c) => {
      if (x.void) return [`ใบเสร็จ ${x.no} ประทับยกเลิก ไม่นับเป็นเงินเข้า`]
      if (['gear', 'other'].includes(x.for)) return [`${x.no || 'ใบเสร็จ'} เป็นค่า${RECEIPT_FOR[x.for]} ไม่นับเป็นเงินค่ารถ`]
      const b = redCar(x, c); if (!b) return []
      const s = receiptPlan(x, b, c.today).state
      return [s === 'dup' ? `${bkName(b)} ${b.bookingNo || ''} มีเงินก้อนนี้แล้ว ไม่ใส่ซ้ำ` : s === 'linked' ? `${bkName(b)} ${b.bookingNo || ''} ใส่เลขใบเสร็จกับเงินที่มีอยู่แล้ว ไม่นับซ้ำ` : `${bkName(b)} ${b.bookingNo || ''} เข้าคิวให้การเงินยืนยัน ${baht(x.amount)}`]
    },
    more: (x, c) => DOC_LINKS.shop_receipt.notes(x, c).map(n => `💸 ${n}`),
    notifyAll: (rows, c) => { const q = rows.filter(x => !x.void && !['gear', 'other'].includes(x.for)).map(x => ({ x, b: redCar(x, c) })).filter(r => r.b && receiptPlan(r.x, r.b, c.today).state === 'queued'); return q.length ? { type: 'finance', title: `🧾 มีใบเสร็จรอยืนยันยอด ${q.length} ใบ`, body: q.slice(0, 5).map(r => join(bkName(r.b), RECEIPT_FOR[r.x.for], baht(r.x.amount), PAY_BY[r.x.by])).join('\n'), link: '/finance/refund', roles: ['finance'] } : null },
  },
  used_buy: { // (v1.0.2957) ใบรับซื้อ/รับเทิร์นรถเก่า → สต็อกรถมือสอง
    icon: '🚙', label: 'ใบรับซื้อรถมือสอง / รับรถเทิร์นเข้าร้าน', to: 'หน้ารถมือสอง (รอตั้งราคาขาย)', role: 'manager',
    ask: 'สัญญาซื้อขาย/ใบรับซื้อ/ใบรับมอบ รถเก่าที่ร้านเรารับซื้อหรือรับเทิร์นเข้ามาแล้ว (ร้านเป็นผู้ซื้อ มีราคาที่ตกลงและลายเซ็น) หรือรายการรถมือสองที่ร้านรับเข้า — ยังเป็นแค่เล่มทะเบียน ใบประเมิน หรือรูปรถที่ลูกค้าจะเทิร์น ใช้ trade_in',
    shape: '[{"brand":"ยี่ห้อ","model":"รุ่น","year":ปี ค.ศ.,"km":เลขไมล์,"plate":"ทะเบียนพร้อมจังหวัด","vin":"เลขตัวถัง","color":"สี","seller":"ชื่อผู้ขาย/ลูกค้า","price":ราคาที่รับซื้อ,"asking":ราคาตั้งขายถ้ามี,"date":"YYYY-MM-DD วันที่รับรถ","note":"สภาพ/เงื่อนไข"}] ทีละคัน',
    clean: raw => rowsOf(raw, 50).map(x => { const y = int(x.year); return { brand: t(x.brand, 30), model: t(x.model, 60), year: y > 2400 ? y - 543 : y, km: int(x.km), plate: t(x.plate, 30), vin: vin(x.vin), color: t(x.color, 30), seller: t(x.seller), price: int(x.price), asking: int(x.asking), date: looseDate(x.date), note: long(x.note, 300) } }).filter(x => x.model && (x.plate || x.vin.length >= 6) && x.price <= 30000000),
    line: x => join(`🚙 ${[x.brand, x.model, x.year || ''].filter(Boolean).join(' ')}`, x.plate, x.price > 0 && `รับซื้อ ${baht(x.price)}`, x.km > 0 && `${x.km.toLocaleString('en-US')} กม.`, x.seller && `จาก ${x.seller}`),
    block: x => x.price > 0 ? '' : `${x.brand} ${x.model} ${x.plate}: ไม่เห็นราคาที่รับซื้อ — ใส่ราคาก่อน กำไรรถมือสองจะได้ถูก`,
    col: () => 'used_cars', page: () => '/dms/used-car',
    data: (x, c) => ({ plate: x.plate || '-', brand: x.brand, model: x.model, year: x.year || 0, km: x.km, appraisal: x.price, asking: x.asking, sold: 0, status: x.asking > x.price ? 'for_sale' : 'inspection', date: x.date || c.today, buyer: '', ...(o => o ? { tradeInId: o.id } : {})(openTradeOf(x, c.existing?.trade_ins)), ...(x.vin ? { vin: x.vin } : {}), ...(x.color ? { color: x.color } : {}), ...(x.seller ? { seller: x.seller } : {}), ...(x.note ? { note: x.note } : {}) }),
    same: (x, o) => o.status !== 'sold' && ((x.vin && o.vin && sameVin(x.vin, o.vin)) || (!!plateNo(x.plate) && plateNo(x.plate) === plateNo(o.plate))),
    cols: ['trade_ins'],
    also: (x, c) => { const o = openTradeOf(x, c.existing.trade_ins); return o ? [{ col: 'trade_ins', id: o.id, patch: { status: 'received', receivedDate: c.today || '' }, before: { status: o.status } }] : [] },
    more: (x, c, rows, i) => i ? [] : [...rows.filter(r => openTradeOf(r, c.existing?.trade_ins)).map(r => `🔄 รถเทิร์นทะเบียน ${r.plate} เปลี่ยนเป็น "รับรถแล้ว" ให้แล้ว`), rows.some(r => !(r.asking > r.price)) ? '💡 ตั้งราคาขายที่หน้ารถมือสอง แล้วกดอนุมัติ รถจะขึ้นขายทันที' : '✅ มีราคาตั้งขายแล้ว ขึ้นขายได้เลย', ...(rows.some(r => /ติดไฟแนนซ์|ยอดปิด/.test(r.note)) ? ['⚠️ ในใบเขียนว่ารถยังติดไฟแนนซ์ — ปิดบัญชีและรับเล่มก่อนตั้งขาย'] : [])],
  },
  commission_rule: { // (v1.0.2957) ประกาศอัตราค่าคอมของร้าน → กติกาที่ใช้คำนวณค่าคอมจริง
    icon: '💸', label: 'ประกาศอัตราค่าคอม / อินเซนทีฟเซลส์', to: 'หน้ากติกาค่าคอม (ใช้คำนวณค่าคอมทุกคน)', role: 'finance', secret: true,
    ask: 'ประกาศ/ตารางอัตราค่าคอมมิชชั่นที่ร้านเราจ่ายให้เซลส์ (ต่อคัน ขั้นบันไดตามจำนวนคัน % ไฟแนนซ์ ประกัน ของแต่ง) — ใบแจ้งค่าคอมรายคันใช้ commission_list · เงินรางวัลจากแบรนด์ที่มีช่วงวันที่ใช้ campaign',
    shape: '[{"rule":"per_unit" ต่อคันเท่ากันทุกคัน | "tiered" ขั้นบันไดตามจำนวนคันต่อเดือน | "premium" โบนัสรุ่นพิเศษต่อคัน | "finance" % ของยอดจัดไฟแนนซ์ | "insurance" % ของยอดประกัน | "accessory" % ของยอดของแต่ง | "floor" % ของส่วนที่ขายเกินราคาขั้นต่ำ,"value":บาทต่อคัน หรือเลข %,"tiers":[{"from":1,"to":3,"amt":5000}] เฉพาะ tiered (ขั้นสุดท้าย to = 99),"from":"YYYY-MM-DD วันเริ่มใช้","detail":"ข้อความตามประกาศ"}] 1 แถวต่อ 1 กติกา ที่ไม่ตรงกับแบบใดเลยไม่ต้องใส่',
    clean: raw => { const seen = new Set(); return rowsOf(raw, 20).map(x => { const rule = oneOf(x.rule, Object.keys(COMM_RULES), ''), pct = COMM_RULES[rule]?.type === 'percent', tiers = rule === 'tiered' ? rowsOf(x.tiers, 10).map(r => ({ from: int(r.from) || 1, to: int(r.to) || 99, amt: int(r.amt) })).filter(r => r.amt > 0 && r.to >= r.from).sort((a, b) => a.from - b.from) : []; return { rule, value: pct ? Math.round(looseNum(x.value) * 100) / 100 : int(x.value), tiers, from: looseDate(x.from), detail: t(x.detail, 200) } }).filter(x => x.rule && (x.rule === 'tiered' ? x.tiers.length : x.value > 0 && x.value <= (COMM_RULES[x.rule].type === 'percent' ? 100 : 200000)) && !seen.has(x.rule) && seen.add(x.rule)) },
    line: x => `💸 ${COMM_RULES[x.rule].name}: ${ruleText(x)}`,
    col: () => 'commission_rules', page: () => '/finance/commission-rules',
    data: x => { const r = COMM_RULES[x.rule]; return { key: r.key, name: r.name, type: r.type, ...(r.base ? { base: r.base } : {}), value: x.value, ...(x.tiers.length ? { tiers: x.tiers } : {}), detail: x.detail || ruleText(x), active: true, appliesTo: 'เซลส์ทุกคน' } },
    same: (x, o) => (o.key || '') === COMM_RULES[x.rule].key || o.name === COMM_RULES[x.rule].name,
    upd: (x, o) => { const tier = x.rule === 'tiered'; return o.active !== false && (tier ? JSON.stringify((o.tiers || []).map(r => [r.from, r.to, r.amt])) === JSON.stringify(x.tiers.map(r => [r.from, r.to, r.amt])) : Number(o.value) === x.value) ? {} : { ...(tier ? { tiers: x.tiers } : { value: x.value }), detail: x.detail || ruleText(x), active: true } },
    notes: (x, c) => {
      const old = (c.existing?.commission_rules || []).find(o => !o.deleted && DOC_LINKS.commission_rule.same(x, o)), was = old && old.active !== false && ruleText({ rule: x.rule, value: Number(old.value), tiers: old.tiers || [] }), now = ruleText(x)
      return [was && was !== now ? `${COMM_RULES[x.rule].name}: ${was} → ${now}` : was ? `${COMM_RULES[x.rule].name}: ${now} (เท่าเดิม)` : `${COMM_RULES[x.rule].name}: เปิดใช้ ${now}`,
        ...(x.from > c.today ? [`ในประกาศเริ่มใช้ ${dmy(x.from)} แต่กดบันทึกแล้วมีผลทันที — ถ้าเดือนนี้ยังใช้อัตราเดิม ให้รอบันทึกวันนั้น`] : [])]
    },
    more: (x, c, rows, i) => [...DOC_LINKS.commission_rule.notes(x, c).map(n => `💸 ${n}`), ...(!i && rows.some(r => r.rule === 'per_unit') && !rows.some(r => r.rule === 'tiered') && (c.existing?.commission_rules || []).some(o => !o.deleted && o.key === 'tiered_monthly' && o.active !== false) ? ['⚠️ ร้านยังเปิดแบบขั้นบันไดอยู่ ระบบจะใช้ขั้นบันไดก่อน — ถ้าเลิกใช้แล้ว ปิดที่หน้ากติกาค่าคอม'] : [])],
  },
  shop_faq: { // (v1.0.2956) ฟอร์มคำถามที่ลูกค้าถามบ่อย (ดาวน์โหลดจากหน้า Knowledge Base) ตอบแล้วโยนกลับ
    icon: '🧠', label: 'คำถาม–คำตอบของร้าน (FAQ)', to: 'คำตอบของร้านในคลังความรู้ (ทีมถามใน LINE/LAMI ได้คำตอบเดียวกันทันที)', role: 'manager',
    ask: 'รายการคำถามที่ลูกค้าถามบ่อยพร้อมคำตอบ/เงื่อนไขของร้านเรา (มีหลายข้อ เป็นคู่คำถาม–คำตอบ) — คู่มือหรือประกาศที่เป็นเนื้อความยาวใช้ knowledge',
    shape: '[{"q":"คำถามตามที่เขียน","a":"คำตอบครบตามที่เขียน ห้ามแต่งเพิ่ม ถ้าช่องคำตอบว่างให้ใส่ \"\""}] ทุกข้อ',
    clean: raw => rowsOf(raw, 100).map(x => ({ q: t(x.q, 150), a: looseText(x.a).trim().slice(0, 1500) })).filter(x => x.q.length >= 4 && x.a && !/^(?:-+|\.+|n\/?a|ไม่ระบุ|ว่าง)$/i.test(x.a)),
    line: x => `🧠 ${x.q} → ${x.a.length > 80 ? x.a.slice(0, 80) + '…' : x.a}`,
    col: () => 'kb_articles', page: () => '/training/knowledge',
    data: (x, c) => faqRow(x.q, x.a, c.by || 'เจ้าของ', c.now),
    same: (x, o) => faqScore(o.title, x.q) >= 0.9,
    upd: (x, o, c) => { const n = faqRow(x.q, x.a, '', c.now); return key(o.content) === key(n.content) ? {} : { content: n.content, excerpt: n.excerpt, updated: n.updated } },
    more: (x, c, rows, i) => { if (i) return []; const left = faqOpen([...(c.existing?.kb_articles || []), ...rows.map(r => ({ title: r.q, content: r.a }))]).length; return [left ? `💡 ยังเหลือคำถามที่ลูกค้าถามบ่อยอีก ${left} ข้อที่ร้านยังไม่ได้ตอบ` : '✅ คำถามที่ลูกค้าถามบ่อย ตอบครบทุกข้อแล้ว', 'ทีมลองถามใน LINE หรือ LAMI ได้เลย'] },
  },
  visit_log: { // (v1.0.2954) สมุดเยี่ยมชม/ใบลงทะเบียนหน้าร้าน → หน้าลูกค้า Walk-in + เป็นลีด
    icon: '🚶', label: 'สมุดเยี่ยมชมโชว์รูม (ลูกค้า Walk-in)', to: 'หน้าลูกค้า Walk-in (นับยอดเข้าร้านตามวันจริง) + เพิ่มคนที่มีเบอร์เป็นลีด + นัดโทร',
    ask: 'สมุดลงชื่อ/ใบลงทะเบียนลูกค้าที่เดินเข้ามาที่โชว์รูมเรา มีวันที่หรือเวลาที่มา — ถ้าเป็นรายชื่อจากบูธ/งานนอกสถานที่ หรือสมุดที่เซลส์จดติดตามลูกค้า ใช้ lead_list',
    shape: '[{"name":"ชื่อลูกค้า","phone":"เบอร์","lineId":"LINE ID","date":"YYYY-MM-DD วันที่มา (วันที่หัวหน้ากระดาษใช้กับทุกแถว)","time":"HH:MM","model":"รุ่นที่สนใจ","interest":"hot" | "warm" | "cold" ถ้าเขียนไว้,"staff":"เซลส์ที่รับ","outcome":"test_drive" ทดลองขับ | "quotation" ได้ใบเสนอราคา | "book" จอง | "follow_up" นัดคุยต่อ | "leave" กลับไปก่อน/ไม่ได้เขียน,"note":"อื่นๆ ที่เขียนไว้"}] ทุกแถวที่อ่านออก',
    clean: raw => rowsOf(raw, 100).map(x => ({ name: t(x.name), phone: loosePhones(x.phone).phone, lineId: t(x.lineId, 40), date: looseDate(x.date), time: looseTime(x.time), model: t(x.model, 60), interest: oneOf(x.interest, ['hot', 'warm', 'cold'], 'warm'), staff: t(x.staff, 40), outcome: oneOf(x.outcome, ['test_drive', 'quotation', 'book', 'follow_up', 'leave'], 'leave'), note: t(x.note, 200) })).filter(x => x.name || x.phone),
    line: x => join(`🚶 ${x.name || x.phone}`, x.name && x.phone, x.date && `${dmy(x.date)}${x.time ? ` ${x.time} น.` : ''}`, x.model, VISIT_OUT[x.outcome], x.staff && `👤 ${x.staff}`),
    block: (x, c) => x.date && x.date > c.today ? `${x.name || x.phone}: วันที่ ${dmy(x.date)} ยังมาไม่ถึง — ตรวจวันที่ในสมุด` : '',
    col: () => 'walk_ins', page: () => '/crm/walkin',
    data: (x, c) => { const m = custOf(x, c.customers); return { name: x.name || x.phone, phone: x.phone, interestedIn: x.model || 'ยังไม่แน่ใจ', interest: x.interest, staff: staffName(findStaff(x.staff, c.staff)) || x.staff || 'ยังไม่ระบุ', outcome: x.outcome, visitTime: visitAt(x, c), notes: x.note, ...(m ? { customerId: m.id } : {}) } },
    same: (x, o, c) => String(o.visitTime || '').slice(0, 10) === visitAt(x, c).slice(0, 10) && (x.phone && o.phone ? loosePhones(o.phone).phone === x.phone : !!x.name && key(o.name) === key(x.name)),
    leads: rows => rows.map(x => ({ name: x.name, phone: x.phone, lineId: x.lineId, model: x.model, note: join(`มาโชว์รูม${x.date ? ` ${dmy(x.date)}` : ''}`, x.interest === 'hot' && 'สนใจมาก', x.outcome !== 'leave' && VISIT_OUT[x.outcome], x.staff && `คุยกับ ${x.staff}`, x.note).slice(0, 200) })),
    leadSource: 'walk-in',
    more: (x, c, rows, i) => { if (i) return []; const no = rows.filter(r => !r.phone && !r.lineId).length, d = rows.filter(r => !r.date).length; return [...(no ? [`⚠️ ${no} คนไม่มีเบอร์/LINE — นับยอดเข้าร้านแล้ว แต่ตามต่อไม่ได้`] : []), ...(d ? [`💡 ${d} แถวไม่มีวันที่ ลงเป็นวันนี้`] : [])] },
  },
  pdpa_form: { // (v1.0.2953)
    icon: '🔏', label: 'ใบยินยอมข้อมูลส่วนบุคคล (PDPA)', to: 'ทะเบียนความยินยอม PDPA + ตั้งรับ/ไม่รับข่าวสารในแฟ้มลูกค้า',
    ask: 'หนังสือ/แบบฟอร์มให้ความยินยอมเก็บใช้ข้อมูลส่วนบุคคล (PDPA consent) ที่ลูกค้าติ๊กและเซ็น หรือใบถอนความยินยอม — ใบสมัครของพนักงานไม่ใช่',
    shape: '[{"name":"ชื่อลูกค้า","phone":"เบอร์","date":"YYYY-MM-DD","marketing":true ถ้ายินยอมรับข่าวสาร/โปรโมชั่น false ถ้าไม่ยินยอมหรือถอน null ถ้าไม่มีข้อนี้หรือไม่ได้ติ๊ก,"analytics":true/false/null การวิเคราะห์ข้อมูล,"thirdParty":true/false/null การส่งข้อมูลให้ไฟแนนซ์ ประกัน บริษัทในเครือ,"signed":true ถ้าเห็นลายเซ็น}] ห้ามใส่เลขบัตรประชาชน',
    clean: raw => rowsOf(raw, 30).map(x => ({ name: t(x.name), phone: loosePhones(x.phone).phone, date: looseDate(x.date), marketing: yesNo(x.marketing), analytics: yesNo(x.analytics), thirdParty: yesNo(x.thirdParty), signed: x.signed == null ? null : looseYes(x.signed) })).filter(x => x.name || x.phone),
    line: x => join(`🔏 ${x.name || x.phone}`, ...[['ข่าวสาร/โปร', x.marketing], ['วิเคราะห์ข้อมูล', x.analytics], ['ส่งให้ไฟแนนซ์/ประกัน', x.thirdParty]].filter(([, v]) => v != null).map(([n, v]) => `${v ? '✅' : '🚫'} ${n}`), x.signed === false && '⚠️ ไม่เห็นลายเซ็น'),
    block: x => x.signed === false ? `ใบของ ${x.name || x.phone} ยังไม่เห็นลายเซ็น — ให้ลูกค้าเซ็นก่อน แล้วถ่ายใหม่` : '',
    col: () => 'pdpa_consents', page: () => '/quality/pdpa',
    data: (x, c) => ({ customer: x.name || x.phone, phone: x.phone, channel: 'หน้าร้าน', consents: consentsOf(x), ...(x.date && x.date <= c.today ? { consentDate: x.date } : {}) }),
    same: (x, o) => x.phone && o.phone ? loosePhones(o.phone).phone === x.phone : !!x.name && key(o.customer) === key(x.name),
    upd: (x, o) => { const n = consentsOf(x, o.consents); return Object.keys(n).some(k => !!n[k] !== !!o.consents?.[k]) ? { consents: n } : {} },
    also: (x, c) => { const m = custOf(x, c.customers), v = x.marketing ? 'yes' : 'no'; return x.marketing == null || !m || m.marketingConsent === v ? [] : [{ col: 'customers', id: m.id, patch: { marketingConsent: v, marketingConsentAt: c.now, marketingConsentBy: c.by }, before: { marketingConsent: m.marketingConsent ?? null, marketingConsentAt: m.marketingConsentAt ?? null, marketingConsentBy: m.marketingConsentBy ?? null } }] },
    notes: (x, c) => x.marketing == null || custOf(x, c.customers) ? [] : [`ยังหา ${x.name || x.phone} ในรายชื่อลูกค้าไม่เจอ (หรือเจอหลายคน) — เก็บในทะเบียน PDPA อย่างเดียว`],
    more: (x, c) => { const m = custOf(x, c.customers); return x.marketing == null ? [] : m ? [x.marketing ? `📣 ${x.name || x.phone} รับข่าวสารได้` : `🚫 ${x.name || x.phone} ไม่รับข่าวสาร — ระบบจะไม่ใส่ชื่อในการส่งโปรโมชั่น`] : DOC_LINKS.pdpa_form.notes(x, c).map(n => `⚠️ ${n}`) },
  },
  gift_form: {
    icon: '🎁', label: 'ใบเบิกของแถม / ของแต่งของลูกค้า', to: 'รายการของแถมและของแต่งในใบจองของลูกค้าคนนั้น + งานเตรียมของก่อนส่งมอบ',
    ask: 'ใบเบิกของแถม ใบสั่งติดตั้งของแต่ง หรือใบสรุปของแถมที่ตกลงกับลูกค้าซึ่งจองรถแล้ว (มีชื่อลูกค้าหรือเลขใบจอง และรายการของ) — ราคาของแต่งทั่วไปให้เป็น accessory_list ใบจองฉบับเต็มให้เป็น booking_form ใบรับประกันของแต่งให้เป็น gear_doc',
    shape: '[{"bookingNo":"เลขที่ใบจอง","custName":"ชื่อลูกค้า","phone":"เบอร์","oldModel":"รุ่นรถ","items":[{"name":"ชื่อของ","detail":"ยี่ห้อ/รุ่น/จำนวน","price":มูลค่าหรือราคาเป็นบาท (ไม่เห็นใส่ 0),"free":true ถ้าแถม false ถ้าลูกค้าซื้อเพิ่ม}],"date":"YYYY-MM-DD วันที่ต้องใช้/วันติดตั้ง"}]',
    clean: raw => rowsOf(raw, 20).map(x => ({ bookingNo: t(x.bookingNo, 40), custName: t(x.custName), phone: loosePhones(x.phone).phone, oldModel: t(x.oldModel, 60), date: looseDate(x.date), items: rowsOf(x.items, 40).map(i => ({ name: t(i.name, 80), detail: t(i.detail, 80), price: (n => n <= 1000000 ? n : 0)(int(i.price)), free: i.free == null ? !(int(i.price) > 0) : looseYes(i.free) })).filter(i => i.name) })).filter(x => (x.bookingNo || x.custName || x.phone) && x.items.length),
    line: x => join(`🎁 ${x.custName || x.bookingNo || x.phone}`, x.items.slice(0, 6).map(i => `${i.name}${i.price > 0 ? ` ${baht(i.price)}` : ''}${i.free ? '' : ' (ซื้อเพิ่ม)'}`).join(', ') + (x.items.length > 6 ? ` และอีก ${x.items.length - 6} รายการ` : '')),
    col: () => 'bookings', page: () => '/crm/bookings', doneText: n => `🎁 ใส่ของแถม/ของแต่งในใบจองแล้ว ${n} ใบ`,
    same: () => false,
    also: (x, c) => { const { b, plan } = giftEdit(x, c); return b?.id && plan.patch.sale ? [{ col: 'bookings', id: b.id, patch: plan.patch, before: { sale: b.sale ?? null } }] : [] },
    missing: (x, c) => { const { b, why } = giftEdit(x, c); return b ? '' : why },
    notes: (x, c) => { const { b, plan } = giftEdit(x, c); return b ? [`📋 ${join(bkName(b), b.bookingNo, [b.model, b.variant].filter(Boolean).join(' '), b.salesName && `เซลส์ ${b.salesName}`)}`, ...(plan.rows.length ? plan.rows : ['ในใบจองมีรายการเหล่านี้ครบแล้ว']), ...plan.warn.map(w => `⚠️ ${w}`)] : [] },
    more: (x, c) => DOC_LINKS.gift_form.notes(x, c),
    tasks: (x, c) => { const { b, plan } = giftEdit(x, c); if (!b || !plan.patch.sale) return []; const dlv = String(b.deliveryDate || '').slice(0, 10), before = dlv > c.today ? addDays(dlv, -1) : ''; return [task(`เตรียมของแถม/ของแต่ง ${bkName(b)}`, x.date >= c.today ? x.date : before > c.today ? before : addDays(c.today, 1), b.salesName || c.by, x.items.map(i => i.name).join(', ').slice(0, 400))] },
    sellers: (_, c, plan) => plan.updates.map(u => ({ b: c.bookings.find(b => b.id === u.id), u })).filter(m => m.b?.salesName).map(({ b, u }) => ({ names: [b.salesName], title: `🎁 ใส่ของแถม/ของแต่งในใบจองของ ${bkName(b)} แล้ว`, body: giftEdit(u.row, c).plan.rows.join(' · '), link: '/crm/bookings' })),
  },
  discount_form: {
    icon: '💰', label: 'ใบขออนุมัติส่วนลด', to: 'หน้าต่อราคา (รอผู้จัดการอนุมัติ)',
    ask: 'ใบขออนุมัติส่วนลด/ขอราคาพิเศษ/ใบขออนุมัติของแถมเป็นเงิน ที่เซลส์ขอผู้จัดการให้ลูกค้ารายหนึ่ง — ใบเสนอราคาที่ส่งลูกค้าให้เป็น own_quote',
    shape: '[{"custName":"ชื่อลูกค้า","phone":"เบอร์","model":"รุ่น","variant":"รุ่นย่อย","listPrice":ราคาตั้งก่อนลด,"discount":ส่วนลดที่ขอเป็นบาท,"offerPrice":ราคาหลังลด,"seller":"เซลส์ที่ขอ","reason":"เหตุผล","approvedBy":"ชื่อผู้อนุมัติ ถ้ามีลายเซ็นแล้ว"}]',
    clean: raw => rowsOf(raw, 20).map(x => { const listPrice = int(x.listPrice), offer = int(x.offerPrice); return { custName: t(x.custName), phone: loosePhones(x.phone).phone, model: t(x.model, 60), variant: t(x.variant, 60), listPrice, discount: int(x.discount) || (listPrice > offer && offer > 0 ? listPrice - offer : 0), seller: t(x.seller, 60), reason: t(x.reason, 200), approvedBy: t(x.approvedBy, 60) } }).filter(x => x.custName && x.discount > 0),
    line: x => join(`💰 ${x.custName}`, [x.model, x.variant].filter(Boolean).join(' '), x.listPrice > 0 && `ราคา ${baht(x.listPrice)}`, `ขอลด ${baht(x.discount)}`, x.reason, x.approvedBy && `ในใบมีชื่อผู้อนุมัติ ${x.approvedBy}`),
    block: (x, c) => { const p = discountCar(x, c).price; return !p ? `ไม่รู้ราคาตั้งของ ${x.model || 'รถคันนี้'} — ขอในหน้าต่อราคาแทน` : x.discount >= p * 0.3 ? `ส่วนลด ${baht(x.discount)} ของ ${x.custName} สูงผิดปกติเมื่อเทียบราคา ${baht(p)} — ตรวจตัวเลขก่อน` : '' },
    col: () => 'price_negotiations', page: () => '/crm/price-negotiation',
    data: (x, c) => { const { label, price } = discountCar(x, c), mine = !x.seller || key(x.seller) === key(c.by), who = mine ? c.by : staffName(findStaff(x.seller, c.staff)) || x.seller; return { customer: x.custName, ...(x.phone ? { phone: x.phone } : {}), model: label, listPrice: price, offerPrice: price - x.discount, discount: x.discount, discPct: +(x.discount / price * 100).toFixed(1), status: 'pending', sales: who, salesUid: mine ? c.byUid || '' : '', date: c.today, approver: '', reason: join(x.reason, x.approvedBy && `ในใบกระดาษมีชื่อผู้อนุมัติ ${x.approvedBy}`) } },
    // ขอซ้ำใบเดิมใน 30 วัน = ไม่ส่งซ้ำ (ใบที่ไม่อนุมัติ/ถอนแล้ว ขอใหม่ได้)
    same: (x, o, c) => ['pending', 'approved'].includes(o.status) && key(o.customer) === key(x.custName) && Number(o.discount) === x.discount && String(o.date || '') >= addDays(c.today, -30),
    approve: true,
    notify: (x, c) => discountNotice(DOC_LINKS.discount_form.data(x, c)),
  },
  gear_doc: {
    icon: '🧩', label: 'ใบรับประกัน / ใบติดตั้งของแต่ง ที่ชาร์จ', to: 'หน้ารับประกัน / นัดติดตั้ง + เตือนก่อนหมด',
    ask: 'ใบรับประกัน การ์ดรับประกัน หรือใบงานติดตั้งของที่ใส่กับรถลูกค้าหรือที่บ้านลูกค้า (ฟิล์มกรองแสง เคลือบแก้ว พ่นกันสนิม กล้อง ที่ชาร์จบ้าน/Wall Charger) — ไม่ใช่ใบราคาของแต่ง (accessory_list) ไม่ใช่กรมธรรม์ประกันภัย (insurance_policy)',
    shape: '[{"custName":"ชื่อลูกค้า","phone":"เบอร์","plate":"ทะเบียน","vin":"เลขตัวถัง","model":"รุ่นรถ","item":"ของที่ติดตั้ง/รับประกัน เช่น ฟิล์มกรองแสง","brand":"ยี่ห้อ/รุ่นของสินค้า","vendor":"ร้าน/ผู้ติดตั้ง","date":"YYYY-MM-DD วันติดตั้งหรือวันนัดติดตั้ง","time":"HH:MM","months":ระยะรับประกันเป็นเดือน (5 ปี = 60),"until":"YYYY-MM-DD วันหมดรับประกันถ้าเขียนไว้","no":"เลขที่ใบรับประกัน","note":"เงื่อนไขสำคัญ"}]',
    clean: raw => rowsOf(raw, 20).map(x => { const date = looseDate(x.date), months = Math.min(600, int(x.months)); return { custName: t(x.custName), phone: loosePhones(x.phone).phone, plate: t(x.plate, 20), vin: vin(x.vin), model: t(x.model, 60), item: t(x.item, 60), brand: t(x.brand, 60), vendor: t(x.vendor, 60), date, time: looseTime(x.time), until: looseDate(x.until) || (date && months ? addMonths(date, months) : ''), no: t(x.no, 40), note: long(x.note, 300) } }).filter(x => x.item && (x.custName || x.plate || x.vin.length >= 8)),
    line: x => join(`🧩 ${x.item}${x.brand ? ` ${x.brand}` : ''}`, x.custName || x.plate, x.date && `ติดตั้ง ${dmy(x.date)}${x.until || !x.time ? '' : ` ${x.time} น.`}`, x.until && `รับประกันถึง ${dmy(x.until)}`),
    block: (x, c) => !x.until && !x.date ? `${x.item}: ไม่เห็นวันหมดรับประกันหรือวันนัดติดตั้ง` : !x.custName && !gearCar(x, c.bookings) ? `${x.item}: ไม่รู้ว่าเป็นของลูกค้าคนไหน` : '',
    col: x => x.until ? 'vehicle_warranties' : 'service_appointments', page: x => x.until ? '/service/warranty' : '/service/appointment' + (x.date ? '?date=' + x.date : ''),
    copy: (rows, c) => rows.length === 1 && !rows[0].until && rows[0].date >= (c.today || '') ? [`เรียนคุณ${(rows[0].custName || 'ลูกค้า').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '')}`, `ยืนยันนัดติดตั้ง${rows[0].item} วันที่ ${dmy(rows[0].date)}${rows[0].time ? ` เวลา ${rows[0].time} น.` : ''}`, 'หากไม่สะดวก แจ้งเลื่อนนัดได้เลยครับ 🙏'].join('\n') : '', copyLabel: '📋 คัดลอกข้อความยืนยันนัด',
    data: (x, c) => {
      const b = gearCar(x, c.bookings), who = { phone: x.phone || b?.phone || '', model: x.model || b?.model || '' }, name = x.custName || bkName(b), plate = x.plate || b?.whitePlate || b?.redPlate || ''
      return x.until
        ? { customerName: name, ...who, brand: b?.brand || '', vehiclePlate: plate, vin: x.vin || b?.vin || '', type: 'gear', item: x.item, startDate: x.date || c.today, endDate: x.until, year: Number((x.date || c.today).slice(0, 4)), km: 0, status: 'active', salesName: b?.salesName || '', notes: join(`${x.item}${x.brand ? ` ${x.brand}` : ''}`, x.vendor, x.no && `เลขที่ ${x.no}`, x.note) }
        : { custName: name, date: x.date, time: x.time || '09:00', ...who, plate, type: SERVICE_TYPES[5], tech: '', km: 0, note: join(`ติดตั้ง${x.item}${x.brand ? ` ${x.brand}` : ''}`, x.vendor, x.note), status: x.date < c.today ? 'done' : 'scheduled' }
    },
    same: (x, o, c) => { const n = key(x.custName || bkName(gearCar(x, c.bookings) || {})); return x.until ? key(o.item) === key(x.item) && o.endDate === x.until && key(o.customerName) === n : o.date === x.date && o.status !== 'cancelled' && key(o.custName) === n && key(o.note).includes(key(x.item)) },
    more: (x, c) => { const b = gearCar(x, c.bookings); return x.until ? (x.until < c.today ? `⚠️ ${x.item} หมดรับประกันแล้วตั้งแต่ ${dmy(x.until)}` : `🛡 ${x.item} ของ ${x.custName || bkName(b || {})} รับประกันถึง ${dmy(x.until)} — ถามทีหลังได้ พิมพ์: ประกันของแต่ง${(x.custName || bkName(b || {})).replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').split(' ')[0]}ถึงเมื่อไหร่`) : b?.deliveryDate && x.date > b.deliveryDate && !/ชาร์จ|charger/i.test(x.item) && b.status !== 'ส่งมอบแล้ว' ? `⚠️ นัดติดตั้งหลังวันส่งมอบ (${dmy(b.deliveryDate)}) — เลื่อนให้เสร็จก่อนส่งรถ` : '' },
  },
  // (v1.0.2985) ป้ายภาษี/ใบเสร็จต่อภาษีรถของลูกค้า → นัดโทรเตือนก่อนหมด (มีเหตุให้คุยกับลูกค้าเก่า)
  car_tax: {
    icon: '🏷️', label: 'ภาษีรถประจำปีของลูกค้า', to: 'นัดโทรเตือนลูกค้าก่อนภาษีหมด 30 วัน',
    ask: 'ป้ายภาษีรถ (ป้ายสี่เหลี่ยมติดกระจก) ใบเสร็จต่อภาษีรถประจำปี หรือใบเตือนต่อภาษี ของรถลูกค้า — ไม่ใช่เล่มทะเบียนรถที่จะเอามาเทิร์น (trade_in) ไม่ใช่ พ.ร.บ./กรมธรรม์ (insurance_policy)',
    shape: '[{"custName":"ชื่อเจ้าของรถ","phone":"เบอร์","plate":"ทะเบียน","vin":"เลขตัวถัง","model":"รุ่นรถ","until":"YYYY-MM-DD วันสิ้นอายุภาษี (วันครบกำหนดครั้งถัดไป)","amount":ค่าภาษีเป็นบาท}]',
    clean: raw => rowsOf(raw, 30).map(x => ({ custName: t(x.custName), phone: loosePhones(x.phone).phone, plate: t(x.plate, 20), vin: vin(x.vin), model: t(x.model, 60), until: looseDate(x.until), amount: (n => n <= 100000 ? n : 0)(int(x.amount)) })).filter(x => x.until && (x.custName || x.phone || x.plate || x.vin.length >= 8)),
    line: x => join(`🏷️ ภาษีรถ ${x.plate || x.model || ''}`.trim(), x.custName, `หมด ${dmy(x.until)}`, x.amount > 0 && baht(x.amount)),
    block: (x, c) => { const w = taxWho(x, c); return w.name ? '' : `ไม่รู้ว่ารถ ${x.plate || x.model || 'คันนี้'} เป็นของลูกค้าคนไหน` },
    col: () => 'followups', page: () => '/crm/followup', doneText: n => `📅 นัดโทรเตือนต่อภาษีแล้ว ${n} คัน`,
    data: (x, c) => {
      const w = taxWho(x, c), early = addDays(x.until, -30)
      return { customerId: w.id, customerName: w.name, phone: w.phone, vehicleModel: w.model, salesperson: w.sales, type: 'call', purpose: 'เตือนต่อภาษีรถ',
        note: `🏷️ ${x.until < c.today ? 'ภาษีรถหมดแล้วตั้งแต่' : 'ภาษีรถหมด'} ${dmy(x.until)}${x.plate ? ` · ทะเบียน ${x.plate}` : ''}`, dueDate: early > c.today ? early : c.today, status: 'pending', result: '', taxUntil: x.until, via: 'ai-doc' }
    },
    same: (x, o, c) => o.taxUntil === x.until && key(o.customerName) === key(taxWho(x, c).name) && (!x.plate || !String(o.note || '').includes('ทะเบียน') || key(o.note).includes(plateOf(x.plate))),
    copy: (rows, c) => { if (rows.length !== 1) return ''; const x = rows[0], w = taxWho(x, c); return w.name ? [`เรียนคุณ${w.name.replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '')}`, `ภาษีรถ${x.plate ? `ทะเบียน ${x.plate}` : w.model ? ` ${w.model}` : 'ของคุณ'} ${x.until < (c.today || '') ? 'หมดอายุแล้วเมื่อ' : 'จะหมดอายุ'}วันที่ ${dmy(x.until)}`, 'ต่อล่วงหน้าได้ 90 วัน อย่าลืมเตรียม พ.ร.บ. ที่ยังไม่หมดอายุด้วยนะครับ 🙏'].join('\n') : '' }, copyLabel: '📋 คัดลอกข้อความเตือนลูกค้า',
    more: (x, c) => { const w = taxWho(x, c); return !w.id && w.name ? `ℹ️ ยังไม่มี${w.name}ในแฟ้มลูกค้า นัดนี้จึงเก็บแค่ชื่อกับเบอร์ในใบ` : '' },
  },
  // (v1.0.2930) ใบนับสต็อก → เทียบรถในระบบทันทีว่าคันไหนหาไม่เจอ/เกินมา/ผิดที่
  stock_count: {
    icon: '🧮', label: 'ใบตรวจนับสต็อกรถ', to: 'หน้าตรวจนับสต็อก (Stock Audit)',
    ask: 'ใบตรวจนับรถจริงในโชว์รูม/ลานจอดของเรา (เดินนับแล้วจดหรือติ๊กเลขตัวถัง) — ไม่ใช่ใบแจ้งรถเข้า (stock_list) ไม่ใช่ใบตรวจสภาพรถ (pdi_form)',
    shape: '{"date":"YYYY-MM-DD วันที่นับ","place":"ชื่อจุดที่นับ ถ้าใบนี้นับแค่จุดเดียว","by":"ผู้นับ","cars":[{"vin":"เลขตัวถัง (มีแค่เลขท้ายก็ใส่เท่าที่เห็น)","model":"รุ่น","loc":"จุดที่พบถ้าเขียนไว้","found":false เฉพาะแถวที่เขียนว่าไม่พบ/ไม่ได้ติ๊ก}]}',
    clean: raw => rowsOf(raw, 1).map(x => ({ date: looseDate(x.date), place: t(x.place, 40), by: t(x.by, 60), cars: rowsOf(x.cars, 400).map(r => ({ vin: vin(r.vin), model: t(r.model, 60), loc: t(r.loc, 40), found: !(r.found === false || /^(?:false|no|ไม่)/i.test(looseText(r.found))) })).filter(r => r.vin.length >= 4) })).filter(x => x.cars.length),
    line: x => join(`🧮 นับรถ${x.date ? ` ${dmy(x.date)}` : ''}`, x.place, `พบ ${x.cars.filter(r => r.found).length} คัน`, x.by && `นับโดย ${x.by}`),
    col: () => 'stock_audits', page: () => '/dms/stock-audit',
    block: (x, c) => stockCount(x, c.vehicles).rows.length ? '' : 'ยังไม่มีรถในสต็อกให้เทียบ (หรืออ่านสต็อกไม่ได้) — ลองใหม่อีกครั้ง',
    more: (x, c) => stockCountLines(stockCount(x, c.vehicles)),
    data: (x, c) => { const r = stockCount(x, c.vehicles); return { date: x.date && x.date <= c.today ? x.date : c.today, total: r.rows.length, found: r.found.length, moved: r.moved.length, missing: r.missing.map(v => ({ vin: v.vin || '-', model: carName(v) })), rows: r.rows, extra: r.extra.map(e => ({ vin: e.vin, model: e.model })), partial: r.partial, place: x.place, by: x.by || c.by || '' } },
    same: (x, o, c) => { const r = stockCount(x, c.vehicles); return o.date === (x.date && x.date <= c.today ? x.date : c.today) && Number(o.found) === r.found.length && Number(o.total) === r.rows.length && String(o.place || '') === x.place },
    tasks: (x, c) => { const r = stockCount(x, c.vehicles); return r.missing.length ? [task(`ตามหารถที่นับไม่เจอ ${r.missing.length} คัน`, c.today, '', r.missing.slice(0, 20).map(v => `${carName(v)} …${vin(v.vin).slice(-6)}`).join(', '))] : [] },
    notify: (x, c) => { const r = stockCount(x, c.vehicles); return { type: 'stock', title: `🧮 นับสต็อกแล้ว พบ ${r.found.length}/${r.rows.length} คัน${r.missing.length ? ` · 🚨 หาไม่เจอ ${r.missing.length}` : ''}`, body: r.missing.slice(0, 8).map(v => `${carName(v)} …${vin(v.vin).slice(-6)}`).join(', ') || 'ไม่มีคันที่หาไม่เจอ', link: '/dms/stock-audit' } },
  },
  // (v1.0.2936) ใบกำกับภาษีค่ารถจากแบรนด์ → ใส่ต้นทุนจริงต่อคัน หน้ากำไรทุกหน้าเลิกใช้ตัวเลขประมาณ 82%
  // (v1.0.2938) ใบเสนอเบี้ยประกันแยกรุ่น (ไม่ใช่ของลูกค้าคนหนึ่ง)
  ins_offer: {
    icon: '🛡️', label: 'ตารางเบี้ยประกันรถ (หลายรุ่น/หลายบริษัท)', to: 'เบี้ยประกันแยกรุ่น (ถาม LAMI/LINE ได้ทันที)',
    ask: 'ตาราง/ใบเสนอเบี้ยประกันภัยรถยนต์ที่บริษัทประกันหรือนายหน้าส่งให้ร้านเรา บอกเบี้ยแยกรุ่นรถ/บริษัท/ชั้นประกัน และไม่ได้ออกให้ลูกค้าคนใดคนหนึ่ง — มีชื่อลูกค้าให้เป็น insurance_policy',
    shape: '[{"model":"ยี่ห้อรุ่นรถ","year":ปีรถ ค.ศ. ถ้ามี,"insurer":"บริษัทประกัน","type":"class1|class2plus|class2|class3plus|class3|compulsory","premium":เบี้ยรวมที่ลูกค้าจ่ายต่อปี,"coverAmount":ทุนประกัน,"repair":"อู่|ศูนย์"}] ทุกแถวในตาราง',
    clean: raw => rowsOf(raw, 80).map(x => ({ model: t(x.model, 50), year: looseNum(x.year) > 2400 ? looseNum(x.year) - 543 : looseNum(x.year) || 0, insurer: t(x.insurer, 60), type: insTypeOf(looseText(x.type)), premium: Math.round(looseNum(x.premium)), coverAmount: Math.round(looseNum(x.coverAmount)) || 0, repair: /ศูนย์|ห้าง/.test(looseText(x.repair)) ? 'ศูนย์' : /อู่/.test(looseText(x.repair)) ? 'อู่' : '' })).filter(x => x.model && x.insurer && x.premium >= 300 && x.premium <= 500000),
    line: offerLine,
    col: () => 'insurance_proposals', page: () => '/insurance/compare', doneText: n => `🛡️ อัปเดตเบี้ยเป็นใบล่าสุด ${n} รายการ`,
    data: (x, c) => offerDoc(x, c.today),
    same: sameOffer,
    upd: (x, o, c) => Number(o.premium) === x.premium && o.offeredAt === c.today ? {} : { premium: x.premium, offeredAt: c.today },
    copyLabel: '📋 คัดลอกเบี้ยส่งลูกค้า', copy: rows => new Set(rows.map(r => key(r.model))).size === 1 ? offerCopy(rows) : '',
    more: (x, c, rows, i) => i ? '' : `💬 ถามได้เลย: เบี้ยประกัน ${x.model}`,
  },
  car_invoice: {
    icon: '💰', label: 'ใบกำกับภาษี / ใบแจ้งหนี้ค่ารถจากแบรนด์', to: 'ต้นทุนรถในสต็อกและใบจอง', role: 'finance', secret: true,
    ask: 'ใบกำกับภาษีซื้อ/ใบแจ้งหนี้/ใบส่งสินค้าค่ารถยนต์ที่แบรนด์หรือผู้จำหน่ายออกให้โชว์รูมเรา มีเลขตัวถังและราคาทุนต่อคัน — ผู้ซื้อต้องเป็นโชว์รูมเรา ถ้าผู้ซื้อเป็นลูกค้าให้เป็น customer_doc ถ้าไม่มีราคาทุนให้เป็น stock_list',
    shape: '[{"vin":"เลขตัวถัง","model":"รุ่น","color":"สี","cost":ราคาทุนต่อคันหลังหักส่วนลด รวม VAT แล้ว,"exVat":true ถ้าใบนี้บอกแค่ราคาก่อน VAT,"no":"เลขที่ใบกำกับ","date":"YYYY-MM-DD วันที่ในใบ"}] ทีละคัน ห้ามใส่ยอดรวมหลายคันเป็นราคาต่อคัน',
    clean: raw => rowsOf(raw, 100).map(x => ({ vin: vin(x.vin), model: t(x.model, 60), color: t(x.color, 40), cost: Math.round(looseNum(x.cost) * (looseYes(x.exVat) ? 1.07 : 1)), no: t(x.no, 40), date: looseDate(x.date) })).filter(x => x.vin.length >= 6 && x.cost >= 100000 && x.cost <= 20000000),
    line: x => join(`💰 ${x.model || 'รถ'} …${x.vin.slice(-6)}`, `ทุน ${baht(x.cost)}`, x.no),
    col: () => 'vehicles', page: () => '/dms/stockvalue', doneText: n => `💰 ใส่ต้นทุนจริงแล้ว ${n} คัน — หน้ากำไรใช้ตัวเลขนี้แทนค่าประมาณ`,
    same: (x, o) => sameVin(x.vin, o.vin),
    upd: (x, o) => Number(o.cost) > 0 ? {} : { cost: x.cost },
    // มีต้นทุนอยู่แล้วและไม่ตรง = คนต้องดูก่อน ไม่แก้ทับ
    block: (x, c) => { const { o, b } = invoiceCar(x, c), was = [b?.cost, o?.cost].map(Number).find(n => n > 0 && Math.abs(n - x.cost) > 1); return was ? `…${x.vin.slice(-6)} ในระบบมีต้นทุน ${baht(was)} แต่ใบนี้ ${baht(x.cost)} — ไม่แก้ทับให้ ตรวจว่าตัวเลขไหนถูก` : '' },
    also: (x, c) => [invoiceCar(x, c).b].filter(b => b?.id && !(Number(b.cost) > 0)).map(b => ({ col: 'bookings', id: b.id, patch: { cost: x.cost }, before: { cost: b.cost ?? null } })),
    missing: (x, c) => invoiceCar(x, c).b ? '' : `ไม่มีรถ …${x.vin.slice(-6)} ในสต็อกหรือใบจอง — โยนใบแจ้งรถเข้าหรือเพิ่มรถก่อน แล้วโยนใบนี้ซ้ำได้`,
    more: (x, c) => {
      const b = invoiceCar(x, c).b, sale = Number(b?.price) || 0
      return sale > x.cost ? `📊 ${bkName(b)} …${x.vin.slice(-6)} ขาย ${baht(sale)} ทุน ${baht(x.cost)} → ส่วนต่าง ${baht(sale - x.cost)} (ก่อนส่วนลด/ของแถม)` : sale ? `🚨 ${bkName(b)} …${x.vin.slice(-6)} ราคาขาย ${baht(sale)} ไม่สูงกว่าทุน ${baht(x.cost)}` : ''
    },
  },
  bank_statement: {
    icon: '🏧', label: 'รายการเดินบัญชีของร้าน', to: 'หน้ากระทบยอดธนาคาร', role: 'finance', secret: true,
    ask: 'Statement/รายการเดินบัญชีธนาคารของบริษัทหรือโชว์รูมเรา (ชื่อบัญชีเป็นชื่อร้านเรา หรือผู้ใช้บอกว่าเป็นของร้าน) — ของลูกค้าให้เป็น customer_doc',
    shape: '[{"date":"YYYY-MM-DD","desc":"รายการ (ไม่ใส่เลขบัญชีเต็ม)","in":เงินเข้า,"out":เงินออก}] ทุกแถว ไม่รวมยอดยกมา/ยอดรวม',
    clean: raw => rowsOf(raw, 500).map(x => { const i = Math.abs(looseNum(x.in)), o = Math.abs(looseNum(x.out)); return { date: looseDate(x.date), desc: t(x.desc, 120).replace(/\d{7,}/g, m => 'x'.repeat(m.length - 4) + m.slice(-4)), amount: Math.round((i || -o) * 100) / 100 } }).filter(x => x.date && x.amount),
    line: x => `🏧 ${dmy(x.date)} ${x.amount > 0 ? '⬇️ เข้า' : '⬆️ ออก'} ${baht(Math.abs(x.amount))}${x.desc ? ` · ${x.desc}` : ''}`,
    col: () => 'bank_transactions', page: () => '/finance/bank-recon',
    data: x => ({ date: x.date, desc: x.desc || 'จากรูป/ไฟล์ Statement', amount: x.amount, matched: null, type: x.amount >= 0 ? 'in' : 'out' }),
    same: (x, o) => o.date === x.date && Number(o.amount) === x.amount && (!o.desc || !x.desc || key(o.desc) === key(x.desc)),
    multi: true, // ยอดเท่ากันวันเดียวกันหลายแถวเป็นคนละรายการได้
  },
}

// (v1.0.2943) ใบจอง + สิ่งที่ต้องแก้ ของใบขอเปลี่ยนแปลงหนึ่งใบ
const giftEdit = (x, c) => { const hit = changeBooking(x, c.bookings, c.customers); return hit.b ? { b: hit.b, plan: giftPlan(x, hit.b) } : hit }
const bookingEdit = (x, c) => { const hit = changeBooking(x, c.bookings, c.customers); return hit.b ? { b: hit.b, plan: changePlan(x, hit.b, c) } : hit }
// ราคาตั้ง: จากใบ → จากรายการรถในแอป (เฉพาะรุ่นย่อยที่ระบุชัด)
const discountCar = (x, c) => {
  const asked = [x.model, x.variant].filter(Boolean).join(' '), hit = asked ? splitInterest(asked, c.catalog) : null
  return { label: hit?.variant || asked, price: x.listPrice || (hit?.variant && Number(pickVehicle(c.catalog, hit.variant)?.price)) || 0 }
}
const addMonths = (d, n) => { const x = new Date(d + 'T00:00:00Z'), day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate())); return x.toISOString().slice(0, 10) }
/** ใบจองของรถคันนี้: เลขถัง → ทะเบียน → เบอร์ → ชื่อเต็ม (ตรงใบเดียวเท่านั้น) */
const redCar = (x, c) => (x.bookingNo && (c.bookings || []).find(b => b && !b.deleted && key(b.bookingNo) === key(x.bookingNo))) || gearCar({ ...x, vin: x.vin || '', plate: '' }, c.bookings) // ไม่จับด้วยเลขป้าย (แผ่นเดียวกันเคยอยู่กับหลายคัน)
const gearCar = (x, list = []) => {
  const live = (list || []).filter(b => b && !b.deleted && !['ถอนจอง', 'ยกเลิก'].includes(b.status)), one = f => { const h = live.filter(f); return h.length === 1 ? h[0] : null }
  const tel = String(x.phone || '').replace(/\D/g, '').slice(-9), n = key(x.custName), p = plateOf(x.plate)
  return (x.vin.length >= 8 && carByVin(x.vin, live)) || (p.length >= 3 && one(b => plateOf(b.whitePlate) === p || plateOf(b.redPlate) === p)) || (tel.length === 9 && one(b => String(b.phone || '').replace(/\D/g, '').slice(-9) === tel)) || (n.length >= 4 && /\s/.test(x.custName.trim()) && one(b => key(bkName(b)) === n)) || null
}
// (v1.0.2985) เจ้าของรถในใบภาษี: แฟ้มลูกค้า (เบอร์/ชื่อเต็ม) → ใบจองที่เลขถัง/ทะเบียนตรง → ชื่อในใบ
function taxWho(x, c) {
  const b = gearCar(x, c.bookings), cu = custOf({ name: x.custName, phone: x.phone || (!x.custName && b ? loosePhones(b.phone).phone : '') }, c.customers)
  return { id: cu?.id || b?.customerId || '', name: cu ? [cu.firstName, cu.lastName].filter(Boolean).join(' ').trim() || cu.name || x.custName : x.custName || (b ? bkName(b) : ''), phone: x.phone || cu?.phone || b?.phone || '', model: x.model || b?.model || '', sales: cu?.assignedTo || b?.salesName || c.by || '' }
}
const carByVin = (v, list = []) => (list || []).find(b => b && !b.deleted && vin(b.vin).length >= 8 && vin(b.vin).endsWith(v.slice(-8))) || null
// เฉพาะช่องที่ค่าใหม่ใช้ได้และต่างจากเดิม
const NIL = ['', '-', '—']
const blanks = (next, old) => Object.fromEntries(Object.entries(next).filter(([k, v]) => v && NIL.includes(String(old[k] ?? '').trim())))
const onlyNew = (next, old, ok = (a, b) => a !== b) => Object.fromEntries(Object.entries(next).filter(([k, v]) => v && ok(v, old[k] || (typeof v === 'number' ? 0 : ''))))
const carName = x => `${[x.model, x.variant].filter(Boolean).join(' ')}${x.color ? ` สี${x.color}` : ''}`
const bkName = b => String(b.custName || b.customerName || 'ลูกค้า').trim()
/** (v1.0.2930) ใบนับ × รถในระบบ (ไม่รวมคันที่ขายแล้ว) → { rows, found, missing, moved, extra, partial }
 *  partial = ใบนับแค่บางจุด/บางส่วน → ไม่สรุปว่าคันที่เหลือหาย ยกเว้นคันที่ใบเขียนเองว่าไม่พบ */
export function stockCount(x, vehicles = []) {
  const all = (vehicles || []).filter(v => v && !v.deleted), live = all.filter(v => v.status !== 'sold')
  // เลขท้ายสั้นๆ ตรงหลายคัน = ไม่เดา
  const hit = (list, k) => { const h = list.filter(v => { const f = vin(v.vin); return f.length >= 4 && (f === k || (k.length < 17 && f.endsWith(k))) }); return h.length === 1 ? h[0] : null }
  const seen = new Map(), no = new Set(), extra = []
  for (const r of x?.cars || []) {
    const v = hit(live, r.vin)
    if (v) { if (r.found) seen.set(v, r); else no.add(v) } else if (r.found) extra.push({ ...r, sold: !!hit(all, r.vin) })
  }
  const at = x?.place ? live.filter(v => key(v.location) && key(v.location) === key(x.place)) : []
  const scope = x?.place ? [...new Set([...at, ...seen.keys(), ...no])] : live
  const rest = scope.filter(v => !seen.has(v) && !no.has(v))
  const partial = x?.place ? !at.length : rest.length > scope.length / 2
  const missing = [...[...no].filter(v => !seen.has(v)), ...(partial ? [] : rest)]
  const spot = (v, r) => r.loc || x.place || v.location || ''
  const moved = [...seen].filter(([v, r]) => v.location && key(spot(v, r)) !== key(v.location)).map(([v, r]) => ({ v, to: spot(v, r) }))
  return { found: [...seen.keys()], missing, moved, extra, partial,
    rows: scope.map(v => ({ vin: v.vin || '-', model: carName(v), systemLoc: v.location || '-', foundLoc: seen.has(v) ? spot(v, seen.get(v)) || 'พบ' : missing.includes(v) ? 'ไม่พบ!' : '' })) }
}
function stockCountLines(r) {
  if (!r.rows.length) return []
  const tail = v => `• ${carName(v) || 'รถ'} …${vin(v.vin).slice(-6)}`, cut = (l, n = 10) => [...l.slice(0, n), ...(l.length > n ? [`• …และอีก ${l.length - n} คัน`] : [])]
  return [
    `📊 เทียบกับสต็อกในระบบ: พบ ${r.found.length}/${r.rows.length} คัน`,
    ...(r.missing.length ? [`🚨 หาไม่เจอ ${r.missing.length} คัน:`, ...cut(r.missing.map(v => `${tail(v)}${v.location ? ` (ระบบว่าอยู่${v.location})` : ''}`))] : []),
    ...(r.extra.length ? [`❓ นับเจอแต่ไม่มีในสต็อก ${r.extra.length} คัน:`, ...cut(r.extra.map(e => `${tail(e)}${e.sold ? ' — ระบบว่าขายแล้ว' : ''}`))] : []),
    ...(r.moved.length ? [`📍 อยู่ไม่ตรงที่ในระบบ ${r.moved.length} คัน:`, ...cut(r.moved.map(m => `${tail(m.v)} ${m.v.location} → ${m.to}`))] : []),
    ...(r.partial ? ['ℹ️ ใบนี้นับแค่บางส่วน — ยังไม่สรุปว่าคันที่เหลือหาย'] : !r.missing.length && !r.extra.length ? ['✅ ครบทุกคัน'] : []),
  ]
}
/** รถที่สั่งไว้ → ลูกค้าที่จองรุ่น+สีนี้และยังไม่มีเลขถัง (จองก่อนได้ก่อน ไม่เกินจำนวนที่สั่ง) */
export function orderWaiters(rows, bookings = []) {
  const wait = (bookings || []).filter(b => b && !b.deleted && needsBooking(b)).sort((a, b) => String(a.bookingDate || a.createdAt || '9').localeCompare(String(b.bookingDate || b.createdAt || '9')))
  const used = new Set(), out = []
  for (const x of rows) {
    const mk = modelKey(x)
    if (!mk) continue
    for (const b of wait.filter(b => !used.has(b) && modelKey(b) === mk && (!(b.colorOut || b.color) || !x.color || colorMatch(x.color, b.colorOut || b.color))).slice(0, x.qty)) { used.add(b); out.push({ row: x, booking: b }) }
  }
  return out
}
const span = x => `${dmy(x.startDate)}${x.endDate && x.endDate !== x.startDate ? ` – ${dmy(x.endDate)}` : ''}`
const eventInvite = x => [`🎪 ${x.title}`, `📅 ${span(x)}${x.startTime ? ` เวลา ${x.startTime}${x.endTime ? `–${x.endTime}` : ''} น.` : ''}`, x.venue && `📍 ${x.venue}`, x.models && `🚗 พบกับ ${x.models}`, 'แวะมาชมรถคันจริงและคุยข้อเสนอในงานได้เลยครับ'].filter(Boolean).join('\n')
const serviceConfirm = x => [`เรียนคุณ${x.custName.replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '')}`, `ยืนยันนัดเข้าศูนย์ วันที่ ${dmy(x.date)}${x.time ? ` เวลา ${x.time} น.` : ''}`, join(x.type !== 'อื่นๆ' && x.type, [x.model, x.plate].filter(Boolean).join(' ')), 'หากต้องการเลื่อนนัด แจ้งได้เลยครับ'].filter(Boolean).join('\n')
const recallText = x => [`เรียนลูกค้าผู้ใช้รถ ${[x.brand, x.model].filter(Boolean).join(' ')}`, `ทางผู้ผลิตแจ้งให้นำรถเข้าศูนย์เรื่อง "${x.title}"${x.fix ? ` (${x.fix})` : ''}`, x.deadline ? `กรุณาเข้ารับบริการภายใน ${dmy(x.deadline)}` : '', 'สะดวกวันและเวลาไหน แจ้งทางเราเพื่อจองคิวให้ได้เลยครับ'].filter(Boolean).join('\n')
// ประกาศหยุดบางฝ่าย = ร้านยังเปิด นอกจากเขียนว่าปิด
const isOpen = x => x.open || (!x.shut && !!x.departments?.length)
const holDepts = x => { const all = departmentOptions(), k = v => key(v).replace(/^ฝ่าย|^แผนก/, ''); return [...new Set((x.departments || []).map(d => all.find(a => k(a) === k(d)) || t(d, 40)))] }
const closedFor = (rows, c) => closedClash(new Map(rows.filter(x => !isOpen(x) && x.date >= c.today && (x.shut || !(c.existing?.holidays || []).some(h => h && !h.deleted && h.date === x.date && h.showroomOpen !== false))).map(x => [x.date, x.name])), { bookings: c.bookings, drives: c.existing?.test_drives, appts: c.existing?.appointments })
const leaveDays = (x, c) => countLeaveDays(x.from, x.to, c.existing?.holidays, String(findStaff(x.staff, c.staff)?.dept || '').trim()).days
const leaveUsed = (x, c) => { const n = key(staffName(findStaff(x.staff, c.staff)) || x.staff), y = +x.from.slice(0, 4); return (c.existing?.leave_requests || []).filter(l => l && !l.deleted && l.status === 'approved' && l.type === x.type && key(l.staff) === n).reduce((a, l) => a + leaveDaysInYear(l, y), 0) }
const holidayText = (rows, today = '') => { const l = rows.filter(x => !isOpen(x) && x.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10); return l.length ? ['📢 แจ้งวันหยุดโชว์รูม', ...l.map(x => `• ${dmy(x.date)} ${x.name}`), 'ฝากข้อความไว้ได้ตลอด ทีมงานจะติดต่อกลับในวันทำการครับ'].join('\n') : '' }

const jobFor = (pos, jobs = []) => { const k = key(pos), open = (jobs || []).filter(j => j && !j.deleted && j.status === 'open'); return (k && open.find(j => key(j.title) === k)) || (k.length >= 4 && open.find(j => key(j.title).includes(k) || k.includes(key(j.title)))) || null }
// รถที่เราขายและเลขถังอยู่ในประกาศ (เทียบเต็ม หรือท้าย 8 หลักถ้าประกาศให้มาไม่ครบ)
function recallCars(x, bookings = []) {
  if (!x.vins.length) return []
  const full = new Set(x.vins), tail = new Set(x.vins.filter(v => v.length < 17 && v.length >= 6))
  const seen = new Set()
  return (bookings || []).filter(b => { const v = vin(b?.vin); return b && !b.deleted && v.length >= 11 && !seen.has(v) && (full.has(v) || [...tail].some(s => v.endsWith(s))) && seen.add(v) })
}

const sameVin = (a, b) => { const x = vin(a), y = vin(b); return x.length >= 6 && y.length >= 6 && (x === y || (Math.min(x.length, y.length) < 17 && (x.endsWith(y) || y.endsWith(x)))) }
const invoiceCar = (x, c) => ({ o: (c.existing?.vehicles || []).find(v => v && !v.deleted && sameVin(x.vin, v.vin)), b: (c.bookings || []).find(v => v && !v.deleted && !['ถอนจอง', 'ยกเลิก'].includes(v.status) && sameVin(x.vin, v.vin)) })

export const LINK_CATEGORIES = Object.keys(DOC_LINKS)
export const SECRET_LINKS = LINK_CATEGORIES.filter(k => DOC_LINKS[k].secret)
export const isLinkDoc = c => !!DOC_LINKS[c]

/** ส่วนของคำสั่ง AI */
export const LINK_CATS_PROMPT = LINK_CATEGORIES.map(k => `- "${k}" ${DOC_LINKS[k].ask}`).join('\n')
export const LINK_PROMPT = `19) ถ้า category เป็นอย่างใดอย่างหนึ่งต่อไปนี้ ให้ใส่ช่อง "link" ตามรูปแบบ (ไม่เห็นในเอกสาร = เว้นว่าง ห้ามเดา):
${LINK_CATEGORIES.map(k => `- ${k}: ${DOC_LINKS[k].shape}`).join('\n')}`

/** คำตอบ AI → แถวที่ใช้ได้ ([] = ไม่มีข้อมูลพอ) */
export function cleanLinks(category, raw) {
  const d = DOC_LINKS[category]
  if (!d) return []
  try { return d.clean(raw) } catch { return [] }
}

/** หน้าไหน/ตารางไหนต้องโหลดมาเทียบก่อนบันทึก */
export const linkCols = r => [...new Set([...(r?.links || []).map(x => DOC_LINKS[r.category].col(x)), ...(DOC_LINKS[r?.category]?.cols || [])])].filter(c => c !== 'bookings') // ใบจองโหลดแยก (linkNeeds)
export const linkNeeds = r => ({ staff: ['visit_log', 'leave_form', 'shift_schedule', 'meeting_notes', 'discount_form'].includes(r?.category), jobs: r?.category === 'resume', vehicles: ['pdi_form', 'stock_count'].includes(r?.category), customers: ['booking_change', 'gift_form', 'pdpa_form', 'visit_log', 'loan_form', 'car_tax'].includes(r?.category), catalog: ['booking_change', 'loan_form', 'discount_form'].includes(r?.category), bookings: ['shop_receipt', 'red_plate', 'car_order', 'pdi_form', 'gear_doc', 'car_tax', 'car_invoice', 'booking_change', 'gift_form', 'holiday_notice'].includes(r?.category) || (r?.category === 'recall_notice' && !!r.links?.[0]?.vins?.length) })

/** สิทธิ์ (เท่ากับ firestore.rules) — LINE เขียนด้วยสิทธิ์ระบบ จึงต้องเช็กเองเสมอ */
export function linkAllowed(category, role = '', grants = []) {
  const need = DOC_LINKS[category]?.role
  if (!need || ['owner', 'admin', 'manager'].includes(role)) return true
  return role === need || (grants || []).includes(need)
}
export const linkDenyText = category => `🔒 ${DOC_LINKS[category].label} — ให้${DOC_LINKS[category].role === 'manager' ? '' : DOC_LINKS[category].role === 'finance' ? 'ฝ่ายการเงินหรือ' : ' HR หรือ'}ผู้จัดการเป็นคนโยนเอกสารนี้`

/** (v1.0.2937) ชื่อพนักงานในเอกสารที่ยังไม่รู้ว่าเป็นใคร → ให้เลือกจากรายชื่อทีม */
const STAFF_KINDS = { leave_form: x => [x.staff], shift_schedule: x => [x.staff], meeting_notes: x => (x.actions || []).map(a => a.who) }
export function unknownStaff(r, staff = []) {
  const f = STAFF_KINDS[r?.category]
  return f ? [...new Set((r.links || []).flatMap(f).map(n => String(n || '').trim()).filter(n => n && !findStaff(n, staff)))].slice(0, 12) : []
}
/** names = { ชื่อในเอกสาร: ชื่อพนักงานในระบบ } → เอกสารชุดใหม่ (ไม่แก้ของเดิม) */
export function withStaffNames(r, names = {}) {
  if (!STAFF_KINDS[r?.category] || !Object.keys(names).length) return r
  const to = n => names[String(n || '').trim()] || n
  return { ...r, links: (r.links || []).map(x => r.category === 'meeting_notes' ? { ...x, actions: (x.actions || []).map(a => ({ ...a, who: to(a.who) })) } : { ...x, staff: to(x.staff) }) }
}
export const teamChoices = (staff = []) => (staff || []).filter(s => s && !s.deleted && !['resigned', 'inactive', 'terminated'].includes(s.status) && staffName(s)).map(s => ({ name: staffName(s), label: staffName(s) + (s.nickname ? ` (${s.nickname})` : '') })).sort((a, b) => a.name.localeCompare(b.name, 'th'))

/** แผนบันทึก: { items:[{col,data,row,kids}], updates:[{col,id,patch,before,row}], dups, blocked:[{row,why}], tasks } */
export function linkPlan(r, ctx = {}) {
  const d = DOC_LINKS[r?.category]
  if (!d) return { items: [], updates: [], dups: 0, blocked: [], tasks: [], notes: [] }
  const c = { today: '', now: '', by: '', byUid: '', staff: [], jobs: [], bookings: [], vehicles: [], catalog: [], customers: [], existing: {}, ...ctx }
  const out = { items: [], updates: [], dups: 0, blocked: [], tasks: [], notes: [] }
  const used = new Set()
  ;(r.links || []).forEach((x, i) => {
    const why = d.block?.(x, c)
    if (why) return out.blocked.push({ row: x, why })
    out.notes.push(...(d.notes?.(x, c) || []))
    const more = d.also?.(x, c) || []
    for (const u of more) {
      // chain: หลายแถวแก้ใบเดียวกันต่อเนื่อง (ใบเสร็จ 2 ใบของคนเดียวกัน) → รวมเป็นครั้งเดียว ยกเลิกแล้วกลับเป็นค่าแรกสุด
      const same = d.chain && out.updates.find(o => o.col === u.col && o.id === u.id)
      if (same) { same.before = { ...u.before, ...same.before }; Object.assign(same.patch, u.patch); same.rows = (same.rows || 1) + 1 } else out.updates.push({ ...u, patch: { ...u.patch }, before: { ...u.before }, row: x })
      if (d.chain) c[u.col] = c[u.col].map(o => o.id === u.id ? { ...o, ...u.patch } : o)
    }
    const col = d.col(x)
    const old = (c.existing[col] || []).find(o => o && !o.deleted && !used.has(o) && d.same(x, o, c))
    if (old) {
      if (d.multi) used.add(old)
      const patch = d.upd?.(x, old, c) || {}
      if (Object.keys(patch).length && old.id) out.updates.push({ col, id: old.id, patch, before: Object.fromEntries(Object.keys(patch).map(k => [k, old[k] ?? null])), row: x })
      else if (!more.length) out.dups++
      return
    }
    if (d.missing) { const no = d.missing(x, c); if (no) out.blocked.push({ row: x, why: no }); else if (!more.length) out.dups++; else out.tasks.push(...(d.tasks?.(x, c) || [])); return }
    out.items.push({ col, data: { ...d.data(x, c, i), source: 'ai-doc' }, row: x, kids: d.kids?.(x, c) || [] })
    out.tasks.push(...(d.tasks?.(x, c) || []))
  })
  return out
}

/** ข้อความบนการ์ด/LINE */
export const linkLines = (r, max = 12) => { const d = DOC_LINKS[r?.category]; const l = r?.links || []; return d ? [...l.slice(0, max).map(d.line), ...(l.length > max ? [`…และอีก ${l.length - max} รายการ`] : [])] : [] }
export function linkSaveLabel(r) {
  const d = DOC_LINKS[r.category], n = r.links.length
  return `${d.icon} เก็บเข้า${d.to}${n > 1 ? ` (${n} รายการ)` : ''}`
}
export function linkDoneLines(r, plan, { failed = 0 } = {}) {
  const d = DOC_LINKS[r.category], n = plan.items.length - failed
  const why = [...new Set(plan.blocked.map(b => b.why))]
  return [
    ...(n > 0 ? [`${d.icon} เพิ่มใน${d.to.split(' + ')[0].split(' (')[0]}แล้ว ${n} รายการ`] : []),
    ...(plan.updates?.length ? [d.doneText?.(new Set(plan.updates.map(u => u.row)).size, plan.updates) || `🔄 อัปเดตของเดิม ${plan.updates.length} รายการ`] : []),
    ...(plan.dups ? [`ℹ️ มีอยู่แล้ว ${plan.dups} รายการ — ไม่เพิ่มซ้ำ`] : []),
    ...why.slice(0, 5).map(w => `⚠️ ${w}`), ...(why.length > 5 ? [`⚠️ และอีก ${why.length - 5} เรื่อง`] : []),
  ]
}
export const linkMore = (r, ctx = {}) => { const d = DOC_LINKS[r?.category]; return d?.more ? (r.links || []).flatMap((x, i, rows) => d.more(x, ctx, rows, i)).filter(Boolean) : [] }
export const linkPage = r => { const d = DOC_LINKS[r?.category]; return d && r.links?.length ? d.page(r.links[0]) : '' }
export const linkNotices = (r, plan, ctx = {}) => { const f = DOC_LINKS[r?.category]?.notify, all = DOC_LINKS[r?.category]?.notifyAll; if (all) return [all(r.links || [], ctx)].filter(Boolean); return f ? plan.items.slice(0, 5).map(i => ({ ...f(i.row, ctx), ...(DOC_LINKS[r.category].approve && i.id ? { apprRef: `${i.col}/${i.id}` } : {}) })) : [] }
/** ปุ่มทำงานต่อจากเอกสารนี้ { label, go, … } */
export const linkNext = r => (r?.links?.length && DOC_LINKS[r.category]?.next?.(r.links)) || null
/** แจ้งเซลส์รายคน [{ names, title, body, link }] */
export const linkSellerNotices = (r, plan, ctx = {}) => DOC_LINKS[r?.category]?.sellers?.(plan.items, ctx, plan) || []
export const linkCopy = (r, c = {}) => { const d = DOC_LINKS[r?.category]; const text = (r?.links?.length && d?.copy?.(r.links, c)) || ''; return text ? { text, label: d.copyLabel } : null }

/** ประวัติที่ทีมเปิดดูได้: เรื่องส่วนตัวพนักงาน/การเงินร้าน เก็บแค่ว่าเคยอ่าน */
export function linkHistorySafe(r) {
  if (!SECRET_LINKS.includes(r?.category)) return r
  const d = DOC_LINKS[r.category]
  return { ...r, title: d.label, summary: '🔒 ไม่เก็บเนื้อหาไว้ในประวัติ (ข้อมูลส่วนตัว/การเงินร้าน) — อยากดูอีกครั้งให้โยนไฟล์เดิมใหม่', keyPoints: [], memory: '', links: [], dates: [] }
}
