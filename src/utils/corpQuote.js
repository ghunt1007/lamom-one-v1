// (v1.0.2903) 🏢 ใบเสนอราคาองค์กร: เติมฟอร์มจากดีล/เอกสารขอราคา + พิมพ์ใบจริง (A4 หัวบริษัท) + ข้อความส่งลูกค้า
// เดิมหน้านี้บันทึกได้แต่ไม่มีตัวใบให้ส่งลูกค้า และปุ่ม "ส่ง Quotation" ในดีลฟลีตแค่เปลี่ยนสถานะ
import { formatDate } from './format.js'
import { docHeader, docFooter, esc, printDocument, bahtText } from './print.js'
import { modelNames, modelStartPrice } from './modelOptions.js'

export const CORP_PREFILL_KEY = 'lamom_corp_quote_prefill'
const flat = s => String(s || '').toLowerCase().replace(/[\s\-_.]+/g, '')
const m0 = n => Math.round(Number(n) || 0).toLocaleString('en-US')

export function corpTotal(q = {}) {
  const gross = (Number(q.qty) || 0) * (Number(q.unitPrice) || 0), off = Math.round(gross * (Number(q.discount) || 0) / 100)
  return { gross, off, net: gross - off, vat: Math.round((gross - off) * 7 / 107) }
}

/** "S05" ในเอกสาร → ชื่อรุ่นในรายการ "DEEPAL S05" · ตรงหลายรุ่นหรือไม่ตรง = คืนข้อความเดิม */
export function corpModel(text, names = modelNames()) {
  const f = flat(text)
  if (!f) return ''
  const same = names.find(n => flat(n) === f)
  if (same) return same
  const hit = names.filter(n => { const m = flat(n.split(/\s+/).slice(1).join(' ')); return m.length >= 2 && f.includes(m) })
  const best = Math.max(0, ...hit.map(n => n.length)), top = hit.filter(n => n.length === best)
  return top.length === 1 ? top[0] : String(text).trim()
}

/** ดีลฟลีต → ค่าเริ่มต้นของฟอร์ม · ราคาที่ AI อ่านจากเอกสารเป็นงบของลูกค้า ไม่ใช่ราคาขาย จึงใช้ราคาตั้งของรุ่นก่อน */
export function corpPrefill(d = {}, { names = modelNames(), startPrice = modelStartPrice } = {}) {
  const model = corpModel(d.model === 'ยังไม่ระบุรุ่น' ? '' : d.model, names), list = startPrice(model)
  return {
    dealId: d.id || '', company: d.company || '', contact: d.contact || '', phone: d.phone || '', model, qty: Number(d.units) || 1,
    unitPrice: d.source === 'ai-doc' ? list || Number(d.unitPrice) || 0 : Number(d.unitPrice) || list || 0,
    discount: Number(d.discount) || 0, delivery: d.delivery || '', note: '',
  }
}

export function corpQuoteHtml(q = {}) {
  const t = corpTotal(q)
  const kv = (a, b) => b ? '<tr><td class="lbl">' + a + '</td><td class="val">' + esc(b) + '</td></tr>' : ''
  const sum = (label, amt, cls = '') => '<tr' + (cls ? ' class="' + cls + '"' : '') + '><td colspan="3" class="num">' + label + '</td><td class="num">' + amt + '</td></tr>'
  return '<div class="doc">' + docHeader('ใบเสนอราคา', q.quoteNo || '') +
    '<table class="kv"><tbody>' + kv('เรียน', q.company) + kv('ผู้ติดต่อ', q.contact) + kv('โทร', q.phone) +
      kv('วันที่', q.createDate ? formatDate(q.createDate) : '') + kv('ยืนราคาถึง', q.validUntil ? formatDate(q.validUntil) : '') + kv('กำหนดส่งมอบ', q.delivery ? formatDate(q.delivery) : '') + '</tbody></table>' +
    '<table class="grid"><thead><tr><th>รายการ</th><th class="num">จำนวน (คัน)</th><th class="num">ราคาต่อคัน</th><th class="num">รวม (บาท)</th></tr></thead><tbody>' +
      '<tr><td>รถยนต์ ' + esc(q.model || '-') + '</td><td class="num">' + (Number(q.qty) || 0) + '</td><td class="num">' + m0(q.unitPrice) + '</td><td class="num">' + m0(t.gross) + '</td></tr>' +
      (t.off > 0 ? sum('ส่วนลด ' + esc(q.discount) + '%', '-' + m0(t.off)) : '') +
      sum('ราคาก่อน VAT', m0(t.net - t.vat)) + sum('VAT 7% (รวมในราคาแล้ว)', m0(t.vat)) + sum('รวมทั้งสิ้น', m0(t.net), 'total-row') +
    '</tbody></table>' +
    '<div class="baht-text">(' + bahtText(t.net) + ')</div>' +
    (q.note ? '<div class="note-box">เงื่อนไข: ' + esc(q.note).replace(/\n/g, '<br>') + '</div>' : '') +
    '<div class="sign-row"><div class="sign-box"><div class="sign-line"></div><div class="sign-cap">ผู้อนุมัติสั่งซื้อ</div></div>' +
    '<div class="sign-box"><div class="sign-line"></div><div class="sign-cap">ผู้เสนอราคา</div></div></div>' +
    docFooter() + '</div>'
}
export const printCorpQuote = q => printDocument(corpQuoteHtml(q), { title: esc('ใบเสนอราคา ' + (q?.company || '')) })

/** ข้อความสั้นส่งทาง LINE/อีเมลพร้อมไฟล์ PDF */
export function corpQuoteText(q = {}) {
  const t = corpTotal(q)
  return [`เรียน ${q.contact ? `${/^คุณ/.test(q.contact) ? '' : 'คุณ'}${q.contact} ` : ''}${q.company || ''}`.trim(), '',
    `ขอส่งใบเสนอราคา ${q.model || 'รถยนต์'} จำนวน ${Number(q.qty) || 0} คัน`,
    `ราคาต่อคัน ${m0(q.unitPrice)} บาท${t.off > 0 ? ` ส่วนลด ${q.discount}%` : ''}`, `รวมทั้งสิ้น ${m0(t.net)} บาท (รวม VAT แล้ว)`,
    q.delivery ? `กำหนดส่งมอบ ${formatDate(q.delivery)}` : '', q.validUntil ? `ยืนราคาถึง ${formatDate(q.validUntil)}` : '', '',
    'หากต้องการปรับจำนวนหรือเงื่อนไข แจ้งได้เลยครับ'].filter((l, i, a) => l || a[i - 1]).join('\n').trim()
}

// (v1.0.3319) ใบเสนอราคาฟลีตชุดเดิม (fleet_quotes) แสดงและแก้ในหน้าเดียวกับใบเสนอราคาองค์กร
const FLEET_STATUS_IN = { negotiate: 'reviewed', approved: 'won', rejected: 'lost' }
export const FLEET_STATUS_OUT = { reviewed: 'negotiate', won: 'approved', lost: 'rejected' }
export const fromFleetQuote = q => ({ ...q, _col: 'fleet_quotes', qty: Number(q.units) || 0, validUntil: q.expiry || '', createDate: q.created || '', status: FLEET_STATUS_IN[q.status] || q.status || 'draft' })
export const toFleetQuote = ({ qty, validUntil, ...d }) => ({ ...d, units: qty, expiry: validUntil })
