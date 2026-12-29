// (v1.0.3332) 📦 ชุดส่งสำนักงานบัญชี: Excel ไฟล์เดียว ครบทั้งเดือน พร้อมบอกว่าอะไรยังขาด
// ใช้ตัวเลขชุดเดียวกับหน้าปิดงบ ภาษีมูลค่าเพิ่ม เงินเดือน และหัก ณ ที่จ่าย · ไฟล์ล้วน ห้าม import ฐานข้อมูล
import { journalOf, journalSheets } from './journalBook.js'
import { commIncome } from './partnerIncome.js'
import { taxDocsWaiting } from './commOwed.js'
import { profitOf, moneyRows } from './moneyBook.js'
import { vatRows, vatChecks, vatYm } from './taxFigures.js'
import { chainsByAcct } from './bankChain.js'
import { writtenSheet } from './debtPaper.js'
import { vatStamp } from './vatMonth.js'
import { buildWhtFiling } from './whtFiling.js'
import { billRows } from './billBook.js'
import { spendItems, doublesIn, missingRegular } from './moneyReview.js'
import { monFull } from './monthShort.js'
import { depreciationOf, overCap, taxNote, isGone, disposeGain, bookValue } from './bookValue.js'
import { stockSheets, stockTodo } from './stockAsOf.js'
import { balanceSheet } from './openBalances.js'

const n = v => Number(v) || 0
const dmy = d => { const s = String(d || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s.slice(8)}/${s.slice(5, 7)}/${+s.slice(0, 4) + 543}` : '' }
const clean = s => String(s || '').replace(/^[^\u0E00-\u0E7Fa-zA-Z0-9]+/, '')
const withTotal = (rows, nameKey, sums) => rows.length ? [...rows, { ...Object.fromEntries(Object.keys(rows[0]).map(k => [k, ''])), [nameKey]: 'รวม', ...Object.fromEntries(sums.map(k => [k, rows.reduce((a, r) => a + n(r[k]), 0)])) }] : []

/** raw = ผลจาก loadMoney ทุกชุด · → { sheets: [{ name, data }], todo: ['...'] } */
export function accountantPack(raw = {}, { ym, today, pos = [], certs = [], bank = [], items = [], missing = [], labels = {}, assets = [], stock = null, debts = [], open: left = null, codes = {}, more = null } = {}) {
  const inMonth = d => String(d || '').startsWith(ym), p = profitOf(raw, ym), mine = items.filter(i => i && !i.deleted && i.period === ym)
  const extra = mine.reduce((a, i) => a + n(i.amount), 0), net = p.net == null ? null : p.net + extra
  const dep = depreciationOf(assets, ym), depSum = dep.reduce((a, x) => a + x.amt, 0)
  const gone = assets.filter(a => a && !a.deleted && isGone(a) && inMonth(a.disposeDate))
  const vr = vatRows((raw.sales || []).filter(s => s.delivered), pos), vat = l => l.filter(r => vatYm(r) === ym).sort((a, b) => a.date.localeCompare(b.date))
  const vatSheet = (l, who) => withTotal(vat(l).map((r, i) => ({ 'ลำดับ': i + 1, 'วันที่': dmy(r.date), 'อ้างอิง': r.id, [who]: r.who, 'รายการ': r.ym ? `${r.category} (${vatStamp(r.ym)})` : r.category, 'มูลค่าก่อนภาษี': r.amount, 'ภาษีมูลค่าเพิ่ม': r.vat })), who, ['มูลค่าก่อนภาษี', 'ภาษีมูลค่าเพิ่ม'])
  vr.out.push(...(more?.rows || []))
  const out = vatSheet(vr.out, 'ชื่อผู้ซื้อ'), inp = vatSheet(vr.inp, 'ชื่อผู้ขาย')
  const money = moneyRows(raw, today).filter(r => inMonth(r.date))
  const pay = (raw.payroll || []).filter(r => r && !r.deleted && String(r.month || '').slice(0, 7) === ym), paid = pay.filter(r => r.status === 'paid')
  const wht = buildWhtFiling(certs, ym), spend = spendItems(raw), txns = bank.filter(t => t && !t.deleted && inMonth(t.date)), open = txns.filter(t => !t.matched)
  const noReceipt = [...(raw.claims || []).filter(c => c && !c.deleted && ['approved', 'paid'].includes(c.status) && inMonth(c.date)).map(c => ({ ...c, from: 'ใบเบิก', who: c.staffName })),
    ...(raw.petty || []).filter(c => c && !c.deleted && c.type === 'out' && c.status === 'approved' && spend.some(s => s.id === c.id && inMonth(s.date))).map(c => ({ ...c, from: 'เงินสดย่อย', who: c.by, date: spend.find(s => s.id === c.id).date }))].filter(c => !c.receipt)

  const todo = [
    ...(missing.length ? [`อ่านข้อมูลไม่ได้: ${missing.join(', ')} ตัวเลขในไฟล์จึงไม่ครบ`] : []),
    ...vatChecks({ sales: (raw.sales || []).filter(s => s.delivered), pos, all: raw.sales || [], used: more?.cfg?.used ? [] : raw.used || [] }, ym).map(x => x.text),
    ...(noReceipt.length ? [`รายจ่ายที่ไม่มีใบเสร็จ ${noReceipt.length} รายการ`] : []),
    ...(pay.length > paid.length ? [`เงินเดือนที่ยังไม่กดจ่าย ${pay.length - paid.length} คน`] : !pay.length ? ['ยังไม่มีรายการเงินเดือนของเดือนนี้'] : []),
    ...(wht.missingId.length ? [`หนังสือรับรองหัก ณ ที่จ่ายไม่มีเลขผู้เสียภาษี ${wht.missingId.length} ใบ`] : []),
    ...(!txns.length ? ['ยังไม่ได้นำเข้ารายการธนาคารของเดือนนี้'] : open.length ? [`รายการธนาคารที่ยังไม่จับคู่ ${open.length} รายการ`] : []),
    ...chainsByAcct(txns).filter(c => c.gaps.length).map(c => `รายการธนาคารบัญชีลงท้าย ${c.acct} ไม่ครบ ยอดคงเหลือต่อไม่ติด ${c.gaps.length} จุด`),
    ...(d => d.length ? [`รายจ่ายที่อาจซ้ำ ${d.length} คู่`] : [])(doublesIn(spend, ym)),
    ...(stock ? stockTodo(stock) : []),
    ...missingRegular(raw, ym, today).map(m => `ยังไม่มี${clean(m.label)}ทั้งที่ลงทุกเดือน`),
  ]
  const row = (a, b = '', c = '') => ({ 'รายการ': a, 'บาท': b, 'หมายเหตุ': c })
  const comms = commIncome(raw.sales, raw.policies).filter(c => c.month === ym) // (v1.0.3370) ภาษีที่ถูกหักไว้ใช้ลดภาษีสิ้นปี
  if (comms.length) todo.push(`รับค่าคอมจากไฟแนนซ์หรือประกัน ${comms.length} ก้อน ให้ผู้ทำบัญชีตรวจว่าออกใบกำกับภาษีขายครบแล้ว`)
  const noDoc = taxDocsWaiting({ bookings: raw.sales || [], policies: raw.policies || [] }).filter(d => inMonth(d.date))
  if (noDoc.length) todo.push(`ถูกหักภาษี ณ ที่จ่ายไว้แต่ยังไม่ได้ใบ 50 ทวิ ${noDoc.length} ใบ`)
  const book = journalOf(raw, { ym, today, pos, assets, certs, vat: more?.cfg })
  const sheets = [
    { name: 'สรุปและที่ยังขาด', data: [
      row(`ข้อมูลเดือน${monFull(ym)}`), row(`ขายรถ ${p.cars} คัน`, p.revenue, 'ราคารวมภาษีมูลค่าเพิ่ม นับเมื่อส่งมอบ'),
      row('ต้นทุนรถ', p.blind ? '' : p.cogs, p.gap ? `ยังไม่ใส่ต้นทุนจริง ${p.gap} คัน${p.blind ? '' : ' ใช้ค่าประมาณไว้ก่อน'}` : ''),
      row('รายได้อื่น', p.other), ...(p.service ? [row('กำไรงานซ่อม', p.svc, `รายได้ ${p.service.toLocaleString('en-US')} บาท${p.svcBlind ? ` อะไหล่ ${p.svcBlind.toLocaleString('en-US')} บาทยังไม่ใส่ต้นทุน จึงไม่นับกำไร` : ''}`)] : []), ...p.opexBy.map(([k, v]) => row(clean(k), v)), row('เงินเดือนและประกันสังคมส่วนบริษัท', p.wages, 'เฉพาะที่กดจ่ายแล้ว'),
      ...mine.map(i => row(i.name, n(i.amount), 'กรอกเองในหน้าปิดงบ')), row('กำไรสุทธิโดยประมาณ', net ?? '', net == null ? 'ยังบอกไม่ได้เพราะยังไม่ใส่ต้นทุนรถ' : depSum ? 'ก่อนหักค่าเสื่อม' : 'ยังไม่รวมค่าเสื่อม'),
      ...(depSum ? [row('ค่าเสื่อมของเดือน', depSum, `คิดจากสินทรัพย์ ${dep.length} รายการในหน้าสินทรัพย์`), ...(net == null ? [] : [row('กำไรหลังหักค่าเสื่อม', net - depSum)])] : []),
      row(''), row(todo.length ? 'เรื่องที่ยังขาดหรือควรตรวจ' : 'ไม่พบเรื่องที่ขาด'), ...todo.map(t => row(t)), row(''), row('ตัวเลขจากโปรแกรม ให้เทียบกับเอกสารจริงก่อนยื่น'),
    ] },
    { name: 'เงินเข้าออก', data: money.map(r => ({ 'วันที่': dmy(r.date), 'หมวด': clean(labels[r.cat] || r.cat), 'รายการ': r.desc || '', 'เข้า': r.type === 'income' ? r.amount : '', 'ออก': r.type === 'expense' ? r.amount : '', 'มาจาก': r.from, 'หมายเหตุ': r.est ? 'ต้นทุนประมาณ' : '' })) },
    { name: 'ภาษีขาย', data: out }, { name: 'ภาษีซื้อ', data: inp },
    { name: 'เงินเดือน', data: withTotal(paid.map(r => ({ 'ชื่อ': r.staffName || '', 'เงินเดือน': n(r.base), 'โอที': n(r.ot), 'คอม โบนัส เบี้ย': r.commission != null ? n(r.commission) + n(r.bonus) : n(r.allowance), 'หักวันลา': n(r.deductions), 'ภาษีหักไว้': n(r.commission != null ? r.tax : r.deduction), 'ประกันสังคมพนักงาน': n(r.sso ?? r.ssf), 'กองทุนสงเคราะห์พนักงาน': n(r.ewf) })), 'ชื่อ', ['เงินเดือน', 'โอที', 'คอม โบนัส เบี้ย', 'หักวันลา', 'ภาษีหักไว้', 'ประกันสังคมพนักงาน', 'กองทุนสงเคราะห์พนักงาน']) },
    { name: 'ภ.ง.ด.3', data: wht.pnd3 }, { name: 'ภ.ง.ด.53', data: wht.pnd53 },
    { name: 'ค่าเสื่อม', data: withTotal(dep.map(({ a, amt, left }) => ({ 'สินทรัพย์': a.name || '', 'วันที่ซื้อ': dmy(a.purchaseDate), 'อายุใช้งาน (ปี)': n(a.usefulLife), 'ราคาทุน': n(a.cost), 'ค่าเสื่อมเดือนนี้': amt, 'มูลค่าคงเหลือสิ้นเดือน': left, 'ส่วนที่หักภาษีไม่ได้': overCap(a, amt) || '', 'หมายเหตุ': taxNote(a) })), 'สินทรัพย์', ['ราคาทุน', 'ค่าเสื่อมเดือนนี้', 'มูลค่าคงเหลือสิ้นเดือน', 'ส่วนที่หักภาษีไม่ได้']) },
    { name: 'ขายหรือเลิกใช้สินทรัพย์', data: withTotal(gone.map(a => ({ 'สินทรัพย์': a.name || '', 'วันที่': dmy(a.disposeDate), 'ทำอะไร': { sold: 'ขาย', scrap: 'ทิ้งหรือทำลาย', lost: 'สูญหาย' }[a.disposeHow] || '', 'ราคาทุน': n(a.cost), 'มูลค่าคงเหลือวันนั้น': bookValue(a, a.disposeDate), 'ขายได้': n(a.disposePrice), 'กำไรขาดทุน': disposeGain(a), 'หมายเหตุ': a.disposeNote || '' })), 'สินทรัพย์', ['ราคาทุน', 'มูลค่าคงเหลือวันนั้น', 'ขายได้', 'กำไรขาดทุน']) },
    { name: 'ใบเสร็จแนบ', data: billRows(raw, ym).filter(r => r.url).map(r => ({ 'วันที่': dmy(r.date), 'จาก': r.from, 'ผู้เบิก': r.who, 'รายการ': r.text, 'บาท': r.amt, 'เปิดดูใบเสร็จ': r.url })) },
    { name: 'ไม่มีใบเสร็จ', data: noReceipt.map(c => ({ 'วันที่': dmy(c.date), 'จาก': c.from, 'ผู้เบิก': c.who || '', 'รายการ': c.desc || '', 'บาท': n(c.amount) })) },
    { name: 'ธนาคารยังไม่จับคู่', data: open.map(t => ({ 'วันที่': dmy(t.date), 'รายการ': t.desc || '', 'บาท': n(t.amount) })) },
    { name: 'ค่าคอมที่รับแล้ว', data: withTotal(comms.map(c => ({ 'วันที่': dmy(c.date), 'รายการ': c.desc, 'ก่อนหักภาษี': c.amt, 'ถูกหักภาษีไว้': c.tax, 'เข้าบัญชีจริง': c.net })), 'รายการ', ['ก่อนหักภาษี', 'ถูกหักภาษีไว้', 'เข้าบัญชีจริง']) },
    { name: 'ตัดหนี้สูญ', data: withTotal(writtenSheet(debts, ym), 'ลูกหนี้', ['จำนวนเงิน']) },
    { name: 'ยอดค้างสิ้นงวด', data: left ? balanceSheet(left) : [] },
    ...(stock ? stockSheets(stock) : []),
    ...journalSheets(book, codes),
  ]
  return { sheets: sheets.filter(s => s.data.length), todo, accounts: book.used }
}
