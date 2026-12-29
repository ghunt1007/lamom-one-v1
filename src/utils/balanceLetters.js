// (v1.0.3404) หนังสือยืนยันยอดคงเหลือ: สิ้นปีผู้สอบบัญชีขอให้ลูกหนี้และผู้ขายตอบว่ายอดตรงกันไหม · หนึ่งรายหนึ่งหน้า · ไฟล์ล้วน
import { sameDebtor } from './debtPaper.js'
import { vendorKey } from './vendorBook.js'
import { formatDate } from './format.js'

const r2 = v => Math.round((Number(v) || 0) * 100) / 100
const sum = l => r2(l.reduce((a, r) => a + r.amt, 0))
const baht = v => r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** rows จาก debtRows → [{ who, phone, list: [{ name, date, amt }], total }] ยอดมากก่อน */
export function debtorLetters(rows = []) {
  const seen = new Set(), out = []
  for (const d of rows) {
    if (seen.has(d) || d.status === 'paid' || d.status === 'written') continue
    const l = sameDebtor(rows, d).filter(r => !seen.has(r)); l.forEach(r => seen.add(r))
    const list = l.filter(r => r.amount > 0).map(r => ({ name: /^ค่า/.test(r.type || '') ? r.type : 'ยอดค้างชำระ', date: r.dueDate || '', amt: r2(r.amount) }))
    if (list.length) out.push({ who: d.customer || 'ลูกค้า', phone: d.phone || l.find(r => r.phone)?.phone || '', list, total: sum(list) })
  }
  return out.sort((a, b) => b.total - a.total)
}
/** bills = payables().rows */
export function vendorLetters(bills = []) {
  const m = new Map()
  for (const b of bills) { const k = vendorKey(b.who); if (!m.has(k)) m.set(k, { who: b.who, phone: '', list: [] }); m.get(k).list.push({ name: `บิล ${b.no || b.po?.title || ''}`.trim(), date: String(b.po?.billDate || '').slice(0, 10), amt: r2(b.amt) }) }
  return [...m.values()].map(v => ({ ...v, total: sum(v.list) })).sort((a, b) => b.total - a.total)
}

/** เนื้อเอกสารหนึ่งราย · side = owesUs (ลูกหนี้) | weOwe (ผู้ขาย) */
export function letterHtml(l, { side, date, shop = '', esc }) {
  const day = formatDate(date), us = side === 'owesUs'
  return `<p style="margin:14px 0 8px"><b>เรียน</b> ${esc(l.who)}${l.phone ? ` โทร ${esc(l.phone)}` : ''}</p><p>เรื่อง ขอให้ยืนยันยอดคงเหลือ</p>
    <p style="text-indent:2em">ตามบัญชีของ${esc(shop || 'ร้าน')} ณ วันที่ ${day} ${us ? 'ท่านมียอดค้างชำระกับร้าน' : 'ร้านมียอดค้างชำระกับท่าน'} <b>${baht(l.total)} บาท</b> ตามรายการด้านล่าง กรุณาตรวจกับบัญชีของท่านแล้วตอบกลับ ${us ? 'หนังสือนี้เพื่อตรวจสอบบัญชี ไม่ใช่การทวงถาม' : ''}</p>
    <table class="grid"><thead><tr><th style="width:40px">ที่</th><th>รายการ</th><th>${us ? 'ครบกำหนด' : 'วันที่ในบิล'}</th><th class="num">จำนวนเงิน</th></tr></thead><tbody>
    ${l.list.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.date ? formatDate(r.date) : ''}</td><td class="num">${baht(r.amt)}</td></tr>`).join('')}<tr class="total-row"><td colspan="3">รวม</td><td class="num">${baht(l.total)}</td></tr></tbody></table>
    <h3 class="sec">ส่วนตอบกลับ</h3><p>ยอดคงเหลือ ณ วันที่ ${day}</p><p>☐ ถูกต้อง</p><p>☐ ไม่ถูกต้อง ยอดตามบัญชีของข้าพเจ้าคือ ............................ บาท เพราะ .............................................................</p>
    <div class="sign-row"><div class="sign-box"><div class="sign-line"></div><div class="sign-cap">ผู้ยืนยันยอด (ลงชื่อและประทับตราถ้ามี)<br>วันที่ ......../......../........</div></div></div>`
}
