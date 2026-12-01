// (v1.0.1142) เชื่อม LAMOM One กับเว็บดีลเลอร์ DEEPAL (IA Dealer Portal — dealer.infinite-automobile.com)
//
// เว็บดีลเลอร์ไม่มี API สาธารณะ/กุญแจให้ระบบอื่นต่อ — ข้อมูลอยู่หลังการล็อกอินของเซลส์แต่ละคน (cookie)
// วิธีที่ปลอดภัยที่สุด: ไม่เก็บรหัสผ่าน ไม่ล็อกอินแทน แต่ใช้ "ปุ่มบุ๊กมาร์ก" ที่เซลส์กดเองบนเว็บดีลเลอร์
// ขณะล็อกอินอยู่ → ปุ่มอ่านรายการใบจองของคนนั้น (เหมือนที่หน้าเว็บอ่านเอง) แล้วคัดลอกเป็นข้อความ
// → กลับมาวางในหน้า "เชื่อมเว็บ DEEPAL" ของ LAMOM → แสดงสรุปก่อน แล้วค่อยบันทึกเมื่อกดยืนยัน
// ข้อมูลลูกค้าเดินทางผ่านคลิปบอร์ดของเครื่องที่ล็อกอินอยู่เท่านั้น ไม่ผ่านเซิร์ฟเวอร์อื่น
//
// อีกทาง (LAMOM → เว็บดีลเลอร์): portalFormText() สร้างข้อความเรียงตามช่องในฟอร์ม "New Vehicle Booking"
// ให้เซลส์คัดลอกไปคีย์ได้เร็วและไม่ตกหล่น
//
// ไฟล์นี้เป็นฟังก์ชันล้วน ไม่แตะฐานข้อมูล (ทดสอบใน deepalPortal.test.js)

export const PORTAL_URL = 'https://dealer.infinite-automobile.com/'
export const PORTAL_HOST = 'dealer.infinite-automobile.com'
export const PAYLOAD_PREFIX = 'LAMOM-DEEPAL-V1:'

// สถานะในเว็บดีลเลอร์ → คำไทย
export const PORTAL_STATUS_TH = {
  draft: 'ร่าง (ยังไม่ส่ง)',
  submitted: 'ส่งแล้ว รออนุมัติ',
  waiting_for_response: 'รอตอบกลับ',
  approved: 'อนุมัติแล้ว',
  confirmed: 'ยืนยันแล้ว',
  booked: 'จองแล้ว',
  completed: 'เสร็จสิ้น',
  cancelled: 'ยกเลิก',
  rejected: 'ไม่อนุมัติ',
}
const NOT_KEYED = ['draft', 'cancelled', 'rejected']
export function portalStatusLabel(s) {
  const k = String(s || '').trim().toLowerCase()
  return PORTAL_STATUS_TH[k] || (k ? k : '-')
}
// ใบจองที่ "คีย์เข้าระบบแบรนด์แล้วจริง" (ไม่ใช่ร่าง/ยกเลิก/ไม่อนุมัติ) → ติ๊ก จองDMS = Y
// (v1.0.1717) ใบจองนี้คีย์เข้าระบบแบรนด์แล้วจริงไหม: ติ๊ก จองDMS หรือผูกเว็บแล้วและสถานะในเว็บไม่ใช่ร่าง/ยกเลิก
export function isKeyedBooking(b) {
  return String(b?.dmsBooked || '').trim().toUpperCase() === 'Y' || (!!b?.dealerPortalId && isKeyedStatus(b.dealerPortalStatus))
}
export function isKeyedStatus(s) {
  const k = String(s || '').trim().toLowerCase()
  return !!k && !NOT_KEYED.includes(k)
}

// ── ปุ่มบุ๊กมาร์ก (รันบนเว็บดีลเลอร์ในเบราว์เซอร์ของเซลส์) ─────────────────────────────────────
// อ่านเฉพาะช่องที่ LAMOM ใช้ — ไม่เอาเลขบัตร/เลขผู้เสียภาษี บัญชีธนาคารดีลเลอร์ หรือข้อมูลอื่นที่ไม่จำเป็น
export const BOOKMARKLET_SOURCE = `(async()=>{
const say=m=>alert('LAMOM One\\n\\n'+m);
if(location.hostname!=='${PORTAL_HOST}'){say('เปิดเว็บ ${PORTAL_HOST} และล็อกอินก่อน แล้วกดปุ่มนี้อีกครั้ง');return}
try{
const r=await fetch('/api/bookings',{credentials:'include'});
if(!r.ok){say('ดึงใบจองไม่สำเร็จ ('+r.status+') — ลองล็อกอินเว็บดีลเลอร์ใหม่');return}
const j=await r.json();
const P=s=>{if(typeof s==='string'&&/^[\\[{]/.test(s)){try{return JSON.parse(s)}catch(e){}}return s&&typeof s==='object'?s:{}};
const list=Array.isArray(j)?j:(j.data||j.items||j.bookings||[]);
const rows=list.map(b=>{const c=b.customer&&typeof b.customer==='object'?b.customer:P(b.customerSnapshot);const v=b.vehicle&&typeof b.vehicle==='object'?b.vehicle:P(b.vehicleSnapshot);const g=v.vehicleGroup&&typeof v.vehicleGroup==='object'?v.vehicleGroup:{};return{id:b.id,no:b.bookingNumber||b.booking_number||'',date:b.bookingDate||b.booking_date||'',status:b.status||'',price:b.totalPrice??b.total_price??0,deposit:b.depositAmount??b.deposit_amount??0,down:b.downPayment??b.down_payment??0,delivery:b.expectedDeliveryDate||b.expected_delivery_date||'',payType:b.paymentType||b.payment_type||'',months:b.maxMonths??b.max_months??0,rate:b.interestRate??b.interest_rate??0,monthly:b.monthlyInstallment??b.monthly_installment??0,updated:b.updatedAt||'',sales:b.salesperson_name||'',cust:{name:c.name||'',phone:c.phone||'',address:c.address||''},car:{model:v.model||'',group:[g.modelName||g.model_name||'',g.subModel||g.sub_model||''].join(' ').trim(),vin:v.vin||'',colorOut:v.exteriorColor||v.exterior_color||'',colorIn:v.interiorColor||v.interior_color||'',engineNo:v.engineNumber||v.engine_number||''}}});
let cs=[];try{const r2=await fetch('/api/customers',{credentials:'include'});if(r2.ok){const j2=await r2.json();const l2=Array.isArray(j2)?j2:(j2.data||j2.items||j2.customers||[]);cs=l2.map(c=>({id:c.id,name:c.name||[c.firstName||c.first_name||'',c.lastName||c.last_name||''].join(' ').trim(),phone:c.phone||c.mobile||'',email:c.email||'',status:c.leadStatus||c.status||'',interest:c.interestLevel||'',sales:(c.salesperson&&c.salesperson.fullName)||'',source:typeof c.source==='string'?c.source:(c.source&&c.source.name)||'',model:c.interestedModel||c.interested_model||c.vehicleInterest||c.vehicle_interest||'',created:c.createdAt||c.created_at||''}))}}catch(e){}
const t='${PAYLOAD_PREFIX}'+JSON.stringify({v:2,at:new Date().toISOString(),rows,customers:cs});
let ok=false;try{await navigator.clipboard.writeText(t);ok=true}catch(e){}
if(ok){say('คัดลอกใบจอง '+rows.length+' ใบ'+(cs.length?' และลูกค้า '+cs.length+' คน':'')+' แล้ว ✅\\nกลับไปที่ LAMOM One หน้า "เชื่อมเว็บ DEEPAL" แล้วกด 📋 วางข้อมูล');return}
const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center';
d.innerHTML='<div style="background:#fff;color:#111;padding:16px;border-radius:12px;width:min(92vw,520px);font:14px sans-serif"><b>LAMOM One</b><p>กด Ctrl+C (หรือกดค้างแล้วคัดลอก) แล้วไปวางในหน้า "เชื่อมเว็บ DEEPAL"</p><textarea style="width:100%;height:140px"></textarea><button style="margin-top:8px;padding:6px 14px">ปิด</button></div>';
const ta=d.querySelector('textarea');ta.value=t;d.querySelector('button').onclick=()=>d.remove();document.body.appendChild(d);ta.focus();ta.select();
}catch(e){say('ผิดพลาด: '+(e&&e.message||e))}})()`

export function bookmarkletHref() {
  // ย่อช่องว่างท้ายบรรทัดออก แล้ว encode — เก็บเป็นลิงก์ javascript: ให้ลากไปไว้ที่แถบบุ๊กมาร์ก
  return 'javascript:' + encodeURIComponent(BOOKMARKLET_SOURCE.replace(/\n/g, ''))
}

// ── อ่านข้อความที่วางมา ────────────────────────────────────────────────────────────────────
export function parsePortalPayload(text) {
  const s = String(text || '').trim()
  const i = s.indexOf(PAYLOAD_PREFIX)
  if (i < 0) throw new Error('ไม่ใช่ข้อมูลจากปุ่ม "ส่งใบจองไป LAMOM" — กดปุ่มบุ๊กมาร์กบนเว็บดีลเลอร์ก่อน แล้วค่อยวางอีกครั้ง')
  let data
  try { data = JSON.parse(s.slice(i + PAYLOAD_PREFIX.length)) } catch { throw new Error('ข้อมูลที่วางไม่ครบ — ลองกดปุ่มบนเว็บดีลเลอร์แล้วคัดลอกใหม่') }
  const rows = Array.isArray(data?.rows) ? data.rows.filter(r => r && (r.id || r.no)) : []
  const customers = Array.isArray(data?.customers) ? data.customers.filter(c => c && (c.id || c.phone)) : []
  return { at: data?.at || '', rows, customers }
}

const str = v => (v == null ? '' : String(v).trim())
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const digits = v => str(v).replace(/\D/g, '')
// วันที่จากเว็บเป็น ISO UTC เที่ยงคืน (2026-11-30T00:00:00.000Z) หรือเวลาไทยที่เลื่อนวัน → แปลงเป็นวันที่ไทย
export function portalDate(v) {
  const s = str(v)
  if (!s) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const t = Date.parse(s)
  if (isNaN(t)) return ''
  return new Date(t + 7 * 3600000).toISOString().slice(0, 10)
}
function fmtPhone(v) {
  let s = digits(v)
  if (s.startsWith('66') && s.length === 11) s = '0' + s.slice(2)
  if (s && !s.startsWith('0')) s = '0' + s
  return s
}

// 1 ใบจองจากเว็บ → ช่องใบจองใน LAMOM (ชื่อช่องเดียวกับฟอร์มใบจองใน Bookings.js)
export function mapPortalBooking(p) {
  const price = num(p.price)
  const down = num(p.down)
  const cash = /cash|เงินสด/i.test(str(p.payType))
  return {
    dealerPortalId: str(p.id),
    dealerPortalNo: str(p.no),
    dealerPortalStatus: str(p.status).toLowerCase(),
    custName: str(p.cust?.name).replace(/\s+/g, ' '),
    phone: fmtPhone(p.cust?.phone),
    address: str(p.cust?.address),
    brand: 'DEEPAL',
    model: str(p.car?.model) || str(p.car?.group),
    colorOut: str(p.car?.colorOut),
    colorIn: str(p.car?.colorIn),
    vin: str(p.car?.vin).toUpperCase(),
    engineNo: str(p.car?.engineNo),
    price,
    down: cash ? 0 : down,
    financeAmount: cash ? 0 : Math.max(price - down, 0),
    bookingDeposit: num(p.deposit),
    bookingDate: portalDate(p.date),
    deliveryDate: portalDate(p.delivery),
    installments: cash ? 0 : num(p.months),
    interestRate: cash ? 0 : num(p.rate),
    monthly: cash ? 0 : Math.round(num(p.monthly)),
    finStatus: cash ? 'ซื้อสด' : '',
    salesName: str(p.sales),
  }
}

// ช่องที่ซิงก์ "เติมให้เฉพาะช่องที่ใน LAMOM ยังว่าง" — ไม่ทับสิ่งที่ทีมแก้ใน LAMOM แล้ว
const FILL_EMPTY = ['custName', 'phone', 'address', 'model', 'colorOut', 'colorIn', 'vin', 'engineNo', 'price', 'down',
  'financeAmount', 'bookingDeposit', 'bookingDate', 'deliveryDate', 'installments', 'interestRate', 'monthly', 'finStatus']
// ช่องที่ถ้าค่าสองฝั่งไม่ตรงกัน ให้แจ้งเตือนในสรุป (ไม่แก้ให้เอง)
const CONFLICT_FIELDS = ['price', 'bookingDeposit', 'down', 'deliveryDate', 'vin']
export const FIELD_TH = {
  price: 'ราคารถ', bookingDeposit: 'เงินจอง', down: 'ดาวน์', deliveryDate: 'กำหนดส่งมอบ', vin: 'VIN', custName: 'ชื่อลูกค้า',
  phone: 'เบอร์โทร', address: 'ที่อยู่', model: 'รุ่นรถ', colorOut: 'สีภายนอก', colorIn: 'สีภายใน', engineNo: 'เลขเครื่อง/มอเตอร์',
  financeAmount: 'ยอดจัด', bookingDate: 'วันที่จอง', installments: 'จำนวนงวด', interestRate: 'ดอกเบี้ย', monthly: 'ค่างวด',
  finStatus: 'สถานะเช่าซื้อ', dealerPortalStatus: 'สถานะเว็บดีลเลอร์', dmsBooked: 'จองDMS', dmsDelivered: 'ส่งมอบDMS',
}
const isEmpty = v => v == null || v === '' || v === 0
function same(a, b) {
  if (typeof a === 'number' || typeof b === 'number') return Math.abs(num(a) - num(b)) < 0.5
  return str(a).toUpperCase() === str(b).toUpperCase()
}
const CANCELLED_TH = ['ถอนจอง', 'ยกเลิก']
const isDeepal = b => /deepal/i.test(str(b.brand)) || /LUMIN|S05|S07|E07|L07|HUNTER|Q05|DEEPAL/i.test(str(b.model))

/**
 * เทียบใบจองจากเว็บดีลเลอร์กับใบจองใน LAMOM → แผน (ยังไม่เขียนอะไร)
 * จับคู่: เคยผูกไว้ (dealerPortalId) → เลขใบจองตรงกัน → เบอร์โทรลูกค้าตรงกัน (ใบจอง DEEPAL ที่ยังไม่ผูก และมีใบเดียว)
 * canEdit(b) = ผู้ใช้แก้ใบจองนี้ได้ไหม (ตามสิทธิ์เห็นข้อมูล) — ใบที่แก้ไม่ได้จะถูกข้ามและนับแยก
 */
export function planPortalSync(portalRows, existingBookings, { canEdit = () => true, syncedAt = '' } = {}) {
  const live = (existingBookings || []).filter(b => b && !b.deleted)
  const byPid = new Map(), byNo = new Map()
  for (const b of live) {
    if (b.dealerPortalId) byPid.set(str(b.dealerPortalId), b)
    for (const k of [b.bookingNo, b.dealerPortalNo]) if (str(k)) byNo.set(str(k).toUpperCase(), byNo.get(str(k).toUpperCase()) || b)
  }
  const claimed = new Set()
  const updates = [], creates = [], unchanged = [], notMine = [], skippedDraft = [], skippedCancelled = [], conflicts = []
  for (const raw of portalRows || []) {
    const m = mapPortalBooking(raw)
    let ex = (m.dealerPortalId && byPid.get(m.dealerPortalId)) || (m.dealerPortalNo && byNo.get(m.dealerPortalNo.toUpperCase())) || null
    let how = ex ? (ex.dealerPortalId === m.dealerPortalId ? 'linked' : 'number') : ''
    if (!ex && m.phone.length >= 9) {
      const cand = live.filter(b => !b.dealerPortalId && !claimed.has(b.id) && isDeepal(b) && !CANCELLED_TH.includes(b.status) && digits(b.phone) === m.phone)
      if (cand.length === 1) { ex = cand[0]; how = 'phone' }
    }
    if (ex && claimed.has(ex.id)) ex = null
    if (!ex) {
      if (m.dealerPortalStatus === 'draft') skippedDraft.push(m)
      else if (!isKeyedStatus(m.dealerPortalStatus)) skippedCancelled.push(m)
      else creates.push(m)
      continue
    }
    claimed.add(ex.id)
    if (!canEdit(ex)) { notMine.push({ id: ex.id, bookingNo: ex.bookingNo, m }); continue }
    const patch = {}, changes = []
    if (str(ex.dealerPortalId) !== m.dealerPortalId) { patch.dealerPortalId = m.dealerPortalId }
    if (str(ex.dealerPortalNo) !== m.dealerPortalNo) { patch.dealerPortalNo = m.dealerPortalNo }
    if (str(ex.dealerPortalStatus) !== m.dealerPortalStatus) { patch.dealerPortalStatus = m.dealerPortalStatus; changes.push('dealerPortalStatus') }
    if (isKeyedStatus(m.dealerPortalStatus) && ex.dmsBooked !== 'Y') { patch.dmsBooked = 'Y'; changes.push('dmsBooked') }
    // (v1.0.1709) เว็บดีลเลอร์ปิดงานแล้ว (completed) → ติ๊ก ส่งมอบDMS ให้ (เฉพาะที่ยังว่าง)
    if (m.dealerPortalStatus === 'completed' && !ex.dmsDelivered) { patch.dmsDelivered = 'Y'; changes.push('dmsDelivered') }
    for (const f of FILL_EMPTY) {
      if (isEmpty(m[f]) || !isEmpty(ex[f])) continue
      patch[f] = m[f]; changes.push(f)
    }
    for (const f of CONFLICT_FIELDS) {
      if (!isEmpty(m[f]) && !isEmpty(ex[f]) && !same(m[f], ex[f])) conflicts.push({ id: ex.id, bookingNo: ex.bookingNo, field: f, lamom: ex[f], portal: m[f] })
    }
    // ยกเลิกในเว็บ แต่ใน LAMOM ยังเดินอยู่ → แจ้งให้ตรวจ (ไม่ถอนจองให้เอง)
    if (['cancelled', 'rejected'].includes(m.dealerPortalStatus) && !CANCELLED_TH.includes(ex.status)) {
      conflicts.push({ id: ex.id, bookingNo: ex.bookingNo, field: 'dealerPortalStatus', lamom: ex.status || '-', portal: portalStatusLabel(m.dealerPortalStatus) })
    }
    const linkOnly = Object.keys(patch).length && !changes.length
    if (Object.keys(patch).length) {
      if (syncedAt) patch.dealerPortalSyncedAt = syncedAt
      updates.push({ id: ex.id, bookingNo: ex.bookingNo, custName: ex.custName, how, patch, changes, linkOnly, existing: ex })
    } else unchanged.push({ id: ex.id, bookingNo: ex.bookingNo })
  }
  return { updates, creates, unchanged, notMine, skippedDraft, skippedCancelled, conflicts }
}

// ใบจองใหม่ใน LAMOM จากใบจองบนเว็บดีลเลอร์ (เติมช่องที่หน้าอื่นใช้ ให้อ่านได้เหมือนใบที่สร้างในโปรแกรม)
export function newBookingFromPortal(m, { companyId = null, customerId = null, today = '', syncedAt = '' } = {}) {
  const day = m.bookingDate || today
  return {
    ...m,
    bookingNo: m.dealerPortalNo,
    status: 'ยอดจองคงค้าง',
    dmsBooked: isKeyedStatus(m.dealerPortalStatus) ? 'Y' : '',
    companyId, customerId,
    variant: '', province: '', source: '', financeCo: '', campaign: '',
    cost: 0, rightsOnly: false, com70: 0, margin: 0, budgetUsed: 0, marginLeft: 0, comFinance: 0, totalIncome: 0,
    insuranceAmount: 0, cancelReason: '', notes: '',
    createdAt: (day || new Date().toISOString().slice(0, 10)) + 'T00:00:00.000Z',
    importedFromDealerPortal: true,
    dealerPortalSyncedAt: syncedAt,
  }
}

// ── LAMOM → เว็บดีลเลอร์: ข้อความเรียงตามช่องในฟอร์ม "New Vehicle Booking (ใบจอง)" ─────────────────
const money = n => num(n) ? num(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) : '-'
// ช่องวันที่ของเว็บเป็นแบบ เดือน/วัน/ปี ค.ศ. (mm/dd/yyyy)
export function mdy(ymd) {
  const m = str(ymd).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${m[2]}/${m[3]}/${m[1]}` : '-'
}
export function portalFormText(b) {
  const price = num(b.price), down = num(b.down)
  const cash = b.finStatus === 'ซื้อสด' || /ซื้อสด/.test(str(b.campaign))
  const pct = price && down ? Math.round(down / price * 10000) / 100 : 0
  const L = []
  L.push(`📝 ข้อมูลคีย์ใบจองเว็บดีลเลอร์ DEEPAL — จาก LAMOM ใบจอง ${str(b.bookingNo) || '-'}`)
  L.push('')
  L.push('【CUSTOMER】')
  L.push(`ชื่อลูกค้า: ${str(b.custName) || '-'}`)
  L.push(`เบอร์โทร: ${str(b.phone) || '-'}`)
  if (str(b.address)) L.push(`ที่อยู่: ${str(b.address)}`)
  L.push(`Source (ช่องทาง): ${str(b.source) || '-'}`)
  L.push('')
  L.push('【VEHICLE SELECTION】')
  L.push(`รุ่น: ${[b.model, b.variant].map(str).filter(Boolean).join(' ') || '-'}`)
  L.push(`สีภายนอก / ภายใน: ${str(b.colorOut || b.color) || '-'} / ${str(b.colorIn) || '-'}`)
  if (str(b.vin)) L.push(`VIN: ${str(b.vin)}`)
  L.push('')
  L.push(`【ประเภทการขาย】 ${cash ? 'เงินสด (Cash)' : 'เงินผ่อน (Financing)'}`)
  if (!cash) {
    L.push(`ไฟแนนซ์: ${str(b.financeCo) || '-'} · แคมเปญ: ${str(b.campaign) || '-'}`)
    L.push(`จำนวนงวด: ${num(b.installments) || '-'} · เงินดาวน์: ${pct || '-'}% = ${money(down)} บาท`)
    if (num(b.interestRate)) L.push(`ดอกเบี้ย: ${num(b.interestRate)}% · ค่างวด: ${money(b.monthly)} บาท`)
  }
  L.push('')
  L.push('【BOOKING & DELIVERY DETAILS】 (วันที่ = เดือน/วัน/ปี ค.ศ. ตามช่องของเว็บ)')
  L.push(`วันที่จอง: ${mdy(b.bookingDate)}`)
  L.push(`Expected Delivery Date: ${mdy(b.deliveryDate)}`)
  if (str(b.insurer || b.insuranceCo)) L.push(`Insurance Company: ${str(b.insurer || b.insuranceCo)}`)
  L.push(`เงินจอง: ${money(b.bookingDeposit)} บาท`)
  L.push(`ราคารถ: ${money(price)} บาท`)
  L.push(`Notes: LAMOM ${str(b.bookingNo) || ''}${str(b.salesName) ? ' · เซลส์ ' + str(b.salesName) : ''}`)
  return L.join('\n')
}

// ── LAMI: ตัวเลขสรุปการเชื่อมเว็บดีลเลอร์ (ไม่มีชื่อ/เบอร์ลูกค้า) ─────────────────────────────────
export function deepalPortalFacts(bookings = []) {
  const open = (bookings || []).filter(b => b && !b.deleted && isDeepal(b) && !CANCELLED_TH.includes(b.status) && b.status !== 'ส่งมอบแล้ว')
  if (!open.length) return {}
  const notKeyed = open.filter(b => !isKeyedBooking(b))
  const by = {}
  open.filter(b => b.dealerPortalStatus).forEach(b => { const k = portalStatusLabel(b.dealerPortalStatus); by[k] = (by[k] || 0) + 1 })
  const statusLine = Object.entries(by).sort((a, c) => c[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · ')
  const ymdOf = v => { if (!v) return ''; const d = typeof v.toDate === 'function' ? v.toDate() : new Date(v); return isNaN(d) ? '' : new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 10) }
  const last = open.map(b => ymdOf(b.dealerPortalSyncedAt)).filter(Boolean).sort().pop()
  const nk = notKeyed.slice(0, 8).map(b => `${str(b.bookingNo) || '(ไม่มีเลข)'} ${str(b.custName).split(/\s+/)[0] || ''}${b.salesName ? ' · เซลส์ ' + str(b.salesName) : ''}`).join(', ')
  return {
    'ใบจอง DEEPAL กับเว็บดีลเลอร์ (dealer.infinite-automobile.com)':
      `ใบจอง DEEPAL ที่ยังเดินอยู่ ${open.length} ใบ · ยังไม่ได้คีย์/ยังไม่ซิงก์กับเว็บดีลเลอร์ ${notKeyed.length} ใบ` +
      (nk ? ` (${nk}${notKeyed.length > 8 ? ' …' : ''})` : '') +
      (statusLine ? ` · สถานะในเว็บดีลเลอร์: ${statusLine}` : '') +
      (last ? ` · ซิงก์ล่าสุด ${last}` : ' · ยังไม่เคยซิงก์') +
      ' — วิธีซิงก์: เมนู เชื่อมเว็บ DEEPAL (/crm/deepal-portal)',
  }
}

// ── (v1.0.1716) ลูกค้า/ลีดในเว็บดีลเลอร์ → ลูกค้าใน LAMOM ─────────────────────────────────────
// สร้างเฉพาะคนที่เบอร์ยังไม่มีใน LAMOM และยังเป็นลีด/กำลังคุย (คนที่จองแล้วมาทางซิงก์ใบจองอยู่แล้ว)
// คนที่มีอยู่แล้ว → ผูกรหัสลูกค้าเว็บไว้เท่านั้น (ไม่แก้ข้อมูลที่ทีมกรอกใน LAMOM)
const LEAD_STATUSES = { new_lead: 'lead', negotiating: 'pp', test_drive: 'pp', appointment_set: 'pp', waiting_for_response: 'pp', active: 'pp' }
export function planPortalCustomers(portalCustomers = [], existingCustomers = [], { skipPhones = [] } = {}) {
  const byPhone = new Map()
  for (const c of existingCustomers || []) { if (c && !c.deleted && digits(c.phone).length >= 9) byPhone.set(fmtPhone(c.phone), c) }
  const skip = new Set((skipPhones || []).map(fmtPhone))
  const creates = [], links = [], skipped = []
  const seen = new Set()
  for (const raw of portalCustomers || []) {
    const phone = fmtPhone(raw.phone)
    const status = str(raw.status).toLowerCase()
    const m = { dealerPortalCustomerId: str(raw.id), name: str(raw.name).replace(/\s+/g, ' '), phone, email: str(raw.email), source: str(raw.source), model: str(raw.model), interest: str(raw.interest).toLowerCase(), sales: str(raw.sales), stage: LEAD_STATUSES[status] || '', status }
    if (phone.length < 9 || seen.has(phone)) { skipped.push(m); continue }
    seen.add(phone)
    const ex = byPhone.get(phone)
    if (ex) { if (m.dealerPortalCustomerId && str(ex.dealerPortalCustomerId) !== m.dealerPortalCustomerId) links.push({ id: ex.id, patch: { dealerPortalCustomerId: m.dealerPortalCustomerId } }); continue }
    if (!m.stage || skip.has(phone)) { skipped.push(m); continue }
    creates.push(m)
  }
  return { creates, links, skipped }
}
export function newCustomerFromPortal(m, { companyId = null, assignedTo = '', today = '' } = {}) {
  const parts = m.name.split(' ').filter(Boolean)
  const lastName = parts.length > 1 ? parts.pop() : ''
  const at = (today || new Date().toISOString().slice(0, 10)) + 'T00:00:00.000Z'
  return {
    firstName: parts.join(' ') || m.name || '(ไม่ระบุ)', lastName, phone: m.phone, lineId: '', email: m.email,
    interestedModel: m.model, budget: 0, occupation: '', monthlyIncome: 0, source: m.source || 'dealer-portal',
    temperature: { high: 'hot', medium: 'warm', low: 'cold' }[m.interest] || null, assignedTo: m.sales || assignedTo, vip: false, notes: 'นำเข้าจากเว็บดีลเลอร์ DEEPAL',
    stage: m.stage || 'lead', stageChangedAt: at, isLost: false, lostReason: '', lostAt: null,
    companyId, createdAt: new Date().toISOString(), importedFromDealerPortal: true, dealerPortalCustomerId: m.dealerPortalCustomerId,
  }
}
