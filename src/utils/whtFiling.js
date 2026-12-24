// (v1.0.3023) ใบแนบ ภ.ง.ด.3 (ผู้รับเงินเป็นบุคคลธรรมดา) / ภ.ง.ด.53 (นิติบุคคล) ของเดือน จากหนังสือรับรองหัก ณ ที่จ่าย
// เงินเดือน (ม.40(1)) ไม่อยู่ในนี้ — ไปอยู่ ภ.ง.ด.1 ที่หน้าเงินเดือน · ยื่นภายในวันที่ 7 เดือนถัดไป (ออนไลน์ +8 วัน)
// เลขผู้เสียภาษีนิติบุคคลขึ้นต้นด้วย 0 (13 หลัก) → ภ.ง.ด.53 · นอกนั้น → ภ.ง.ด.3
const n = v => Number(v) || 0
const digits = s => String(s || '').replace(/\D/g, '')
const dmy = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? `${m[3]}/${m[2]}/${+m[1] + 543}` : '' }

export function isJuristicTaxId(id) { const d = digits(id); return d.length === 13 && d[0] === '0' }

export function buildWhtFiling(certs = [], month = '') {
  const rows = (certs || []).filter(c => c && !c.deleted && c.incomeType !== 'salary' && String(c.paymentDate || '').slice(0, 7) === month)
    .sort((a, b) => String(a.paymentDate).localeCompare(String(b.paymentDate)))
  const pnd3 = [], pnd53 = [], missingId = []
  const tot = { pnd3: { paid: 0, tax: 0 }, pnd53: { paid: 0, tax: 0 } }
  for (const c of rows) {
    const id = digits(c.payeeTaxId)
    if (id.length !== 13) missingId.push(c.payeeName || '-')
    const corp = isJuristicTaxId(id)
    const list = corp ? pnd53 : pnd3
    const t = corp ? tot.pnd53 : tot.pnd3
    t.paid += n(c.amountPaid); t.tax += n(c.taxWithheld)
    list.push({ 'ลำดับ': list.length + 1, 'เลขประจำตัวผู้เสียภาษี': id, 'ชื่อผู้รับเงิน': c.payeeName || '', 'ที่อยู่': c.payeeAddress || '', 'วันที่จ่าย': dmy(c.paymentDate), 'ประเภทเงินได้': c.incomeTypeLabel || c.incomeType || '', 'อัตราภาษี (%)': c.taxRate ?? '', 'จำนวนเงินที่จ่าย': n(c.amountPaid), 'ภาษีที่หัก': n(c.taxWithheld), 'เงื่อนไข': 1, 'เลขที่ใบ 50 ทวิ': c.certNo || '' })
  }
  const [y, m] = month.split('-').map(Number)
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1
  const due = `07/${String(nm).padStart(2, '0')}/${ny + 543}`, dueOnline = `15/${String(nm).padStart(2, '0')}/${ny + 543}`
  return { pnd3, pnd53, missingId, totals: tot, count: rows.length, due, dueOnline }
}
