// (2026-11-02) ข้อมูลชุดเอกสารขายรถ (ตามแบบฟอร์มจริงของโชว์รูม DEEPAL บางบัวทอง)
// เก็บใน bookings.sale — ใช้ร่วมกันทุกแบบฟอร์ม: Job Order, สัญญาซื้อขาย, แนบท้ายสัญญา, แจ้งค่าใช้จ่าย,
// ใบส่งมอบ, แจ้งจดทะเบียน, ใบค่าคอม, ใบขอยกเลิกจอง — กรอกครั้งเดียว ทุกแผ่นตรงกัน
// ไฟล์นี้เป็นตรรกะล้วน (ไม่แตะ Firestore/DOM) เพื่อเทสได้

import { paidTotal } from './paySlips.js'
// รายการมาตรฐานในตาราง Job Order (เรียงตามแบบฟอร์มจริง)
export const DEFAULT_ITEMS = ['ประกันภัยชั้น 1', 'พรบ', 'ค่าจดทะเบียน', 'ล้างรถ', 'กรอบป้าย', 'ช่อดอกไม้', 'พรม']
export const JOB_ORDER_ROWS = 16

// ใบส่งมอบรถยนต์ — รายการตรวจสอบตามแบบฟอร์มจริง
export const DELIVERY_CHECKS = [
  ['ภายนอก', 'ตรวจสอบลักษณะของยานพาหนะเพื่อหาสิ่งสกปรก เช่น มูลนก และทำความสะอาดทันที'],
  ['ประตูรถ', 'เปิดและปิดประตูรถแต่ละบานด้วยตนเองสองครั้งในแต่ละครั้ง'],
  ['ใบปัดน้ำฝน', 'ยกก้านปัดน้ำฝนตั้งตรงและมีฝาครอบป้องกัน'],
  ['ตกแต่งภายใน', 'ตรวจสอบรูปลักษณ์ของส่วนประกอบภายในว่าสีซีดจางหรือเสื่อมสภาพหรือไม่'],
  ['แชสซี', 'ตรวจสอบว่ามีสัญญาณน้ำมันรั่วบนพื้นบริเวณที่จอดรถหรือไม่'],
  ['แบตเตอรี่แรงดันต่ำ', 'ตรวจสอบว่าขั้วลบของแบตเตอรี่ถูกตัดการเชื่อมต่อหรือไม่ และแบตเตอรี่ชาร์จเต็มแล้วหรือไม่'],
  ['การสตาร์ทรถ', 'เชื่อมต่อขั้วลบของแบตเตอรี่และตรวจสอบว่าฟังก์ชันสตาร์ทของรถเป็นปกติหรือไม่'],
  ['ยาง', 'ตรวจสอบว่าแรงดันลมยางเป็นปกติหรือไม่'],
  ['แบตเตอรี่แรงดันสูง', 'SOC ..........%,   แรงดันเซลล์สูงสุด......V,   แรงดันเซลล์ต่ำสุด .......V'],
  ['อุปกรณ์ เพิ่มเติม', '1. สายชาร์จฉุกเฉิน'],
]

// รุ่นที่มีช่องติ๊กในใบคำขอยกเลิกการสั่งจอง
export const WITHDRAW_MODELS = ['DEEPAL L07', 'DEEPAL S07', 'CHANGAN LUMIN']

const num = v => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0 }

export function isCashBooking(b) {
  return b?.finStatus === 'ซื้อสด' || b?.financeCo === 'ซื้อสด' || (!b?.financeCo && !num(b?.financeAmount))
}

// ข้อมูลเอกสารขายของใบจอง (ค่าเริ่มต้นสำหรับใบที่ยังไม่เคยกรอก)
export function saleOf(b) {
  const s = b?.sale || {}
  const rows = Array.isArray(s.items) ? s.items.filter(it => it && typeof it === 'object') : [] // แถวเสียแถวเดียวต้องไม่ทำให้ทั้งหน้า/รายงานล้ม
  const items = rows.length ? rows : DEFAULT_ITEMS.map(name => ({ name }))
  return {
    carNo: s.carNo || '', year: s.year || '',
    addr: { houseNo: '', moo: '', soi: '', road: '', subdistrict: '', district: '', province: b?.province || '', ...(s.addr || {}) },
    phoneHome: s.phoneHome || '',
    items: items.map(it => ({ name: it.name || '', detail: it.detail || '', cost: it.cost ?? '', giftValue: it.giftValue ?? '', salePrice: it.salePrice ?? '', campaign: !!it.campaign })),
    cashBack: s.cashBack ?? '', discount: s.discount ?? '', activityDiscount: s.activityDiscount ?? '',
    redPlateDeposit: s.redPlateDeposit ?? '', regFee: s.regFee ?? '', deliveryFee: s.deliveryFee ?? '',
    giftBudget: s.giftBudget ?? '', accessoryCommission: s.accessoryCommission ?? '',
    tradeIn: s.tradeIn ?? '', ...(s.loanShift != null ? { loanShift: num(s.loanShift) } : {}),
    insuranceText: s.insuranceText || '', regOption: s.regOption || 'now', regOther: s.regOther || '',
    insuranceConsent: !!s.insuranceConsent, note: s.note || '',
  }
}

// ตัวเลขทั้งชุด — ทุกแบบฟอร์มใช้ชุดเดียวกัน ยอดจึงตรงกันทุกแผ่น
export function saleTotals(b, s = saleOf(b)) {
  const price = num(b?.price)
  const cash = isCashBooking(b)
  const down = cash ? price : num(b?.down)
  const carPrice = price - num(s.cashBack)
  const itemsSale = s.items.reduce((t, it) => t + num(it.salePrice), 0)
  const giftUsed = s.items.reduce((t, it) => t + num(it.giftValue), 0)
  const gross = (cash ? carPrice : down) + num(s.regFee) + num(s.redPlateDeposit) + num(s.deliveryFee) + itemsSale
  const tradeIn = num(s.tradeIn)
  const discounts = num(s.discount) + num(s.activityDiscount)
  // (v1.0.2827) ใบจองที่ทำจากใบเสนอราคา: ยอดจัดหักส่วนลด/รถเทิร์น และรวมของแต่งไว้แล้ว → ไม่คิดซ้ำตอนรับรถ
  // (แบบของโชว์รูม ยอดจัด = ราคา − ดาวน์ แล้วหักส่วนลดวันรับรถ ยังคิดเหมือนเดิม) · ดูจากยอดจัดตรงเป๊ะเท่านั้น
  // loanShift = ส่วนต่างที่อยู่ในยอดจัดตอนจอง → แก้ส่วนลดเพิ่มทีหลังก็หักเฉพาะส่วนที่เพิ่ม
  const shift = s.loanShift != null ? num(s.loanShift) : itemsSale - num(s.discount) - tradeIn
  const inLoan = !cash && num(b?.financeAmount) > 0 && shift !== 0 && Math.abs(num(b.financeAmount) - (price - down + shift)) < 1 ? shift : 0
  const deposit = num(b?.bookingDeposit)
  // (v1.0.2852) ลูกค้าโอนเงินดาวน์มาแล้วและการเงินยืนยัน → หักด้วย (เดิมหักแค่เงินจอง เอกสารจึงเรียกเก็บซ้ำ)
  const paidMore = Math.max(0, paidTotal(b) - deposit), paid = deposit + paidMore
  const balance = gross - discounts - tradeIn - inLoan - paid
  const giftBudget = num(s.giftBudget)
  const giftLeft = giftBudget - giftUsed
  const financeCommission = num(b?.comFinance)
  return {
    price, cash, down, downPct: price && !cash ? Math.round((down / price) * 1000) / 10 : 0,
    carPrice, itemsSale, giftUsed, gross, discounts, tradeIn, inLoan, deposit, paidMore, paid, balance,
    giftBudget, giftLeft, financeCommission, netCommission: giftLeft + financeCommission + num(s.accessoryCommission),
    financeAmount: cash ? 0 : num(b?.financeAmount) || Math.max(0, price - down),
  }
}

/** (v1.0.2853) ยอดโอนตรงกับเงินที่ยังต้องจ่ายไหม: คงเหลือวันรับรถ หรือดาวน์ที่หักเงินจองแล้ว → 'balance' | 'down' | '' */
export function balanceFits(b, amount) {
  const amt = num(amount), dep = num(b?.bookingDeposit), down = num(b?.down)
  if (!(amt > 0)) return ''
  if (dep > 0 && down > dep && Math.abs(down - dep - amt) < 1) return 'down'
  const t = num(b?.price) > 0 ? saleTotals(b).balance : 0
  return t > 0 && Math.abs(t - amt) < 1 ? 'balance' : ''
}

/** (v1.0.2854) "฿138,000 (รับแล้ว ฿20,000)" ในหน้าใบจอง · ปิดใบแล้ว/ยังไม่มียอด = '' */
export function collectText(b) {
  if (!b || ['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก'].includes(b.status) || b.rightsOnly || !(num(b.price) > 0)) return ''
  const t = saleTotals(b), m = v => '฿' + Math.round(v).toLocaleString('en-US')
  if (t.balance >= 1) return `${m(t.balance)}${t.paidMore ? ` (รับแล้ว ${m(t.paid)})` : ''}`
  return t.paidMore ? `✅ รับครบแล้ว ${m(t.paid)}` : ''
}

// ที่อยู่แบบบรรทัดเดียว (ใช้ในช่องที่อยู่ติดต่อ)
export function addrLine(s) {
  const a = s.addr || {}
  return [a.houseNo && `${a.houseNo}`, a.moo && `หมู่ ${a.moo}`, a.soi && a.soi !== '-' && `ซอย ${a.soi}`, a.road && a.road !== '-' && `ถนน ${a.road}`,
    a.subdistrict && `ต.${a.subdistrict}`, a.district && `อ.${a.district}`, a.province && `จ.${a.province}`].filter(Boolean).join(' ')
}

// วันที่ไทยแยกส่วน (สำหรับช่อง วันที่ / เดือน / พ.ศ.)
const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
export function thaiDateParts(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return { d: '', m: '', y: '', short: '', long: '' }
  const y = Number(m[1]) + 543, mo = Number(m[2]), d = Number(m[3])
  return { d: String(d), m: TH_MONTHS[mo - 1], y: String(y), short: `${m[3]}/${m[2]}/${y}`, long: `${m[3]}/${m[2]}/${y}` }
}
