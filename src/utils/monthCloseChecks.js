// (v1.0.3031) เช็กลิสต์ปิดงบอัตโนมัติจากข้อมูลในระบบ (ไม่ต้องติ๊กเอง) — ฟังก์ชันล้วน มีเทส
// month = 'YYYY-MM' ที่จะปิด · payroll = payroll_records ของเดือนนั้น · claims = expense_claims · done = key ที่กด "ยื่นแล้ว" ในปฏิทินยื่นภาษี
import { ymdBangkok } from './format.js'
import { payables } from './payables.js'

export function monthCloseChecks({ month = '', payroll = [], claims = [], done = [], jobs = null, pos = null, bank = null } = {}) {
  const doneSet = new Set(done || [])
  const recs = (payroll || []).filter(r => r && !r.deleted && r.month === month)
  const paid = recs.filter(r => r.status === 'paid').length
  const pendClaims = (claims || []).filter(c => c && !c.deleted && c.status === 'pending' && String(c.date || '').slice(0, 7) <= month).length
  const out = [
    { key: 'payroll', label: 'จ่ายเงินเดือน', link: '/finance/payroll', ok: recs.length > 0 && paid === recs.length,
      detail: !recs.length ? 'ยังไม่ได้บันทึกเงินเดือนเดือนนี้' : paid === recs.length ? `จ่ายครบ ${paid} คน` : `จ่ายแล้ว ${paid}/${recs.length} คน` },
    { key: 'claims', label: 'ใบเบิกค่าใช้จ่ายรออนุมัติ', link: '/hr/expense', ok: pendClaims === 0, detail: pendClaims ? `ค้าง ${pendClaims} ใบ` : 'ไม่มีค้าง' },
  ]
  // (v1.0.3373) งานของเดือนที่ต้องจบก่อนตัดยอด · ส่งมาเฉพาะชุดที่อ่านได้ อ่านไม่ได้ = ไม่ขึ้นข้อนั้น ไม่บอกว่าครบ
  const live = l => (l || []).filter(x => x && !x.deleted), upTo = d => { const ym = String(d || '').slice(0, 7); return !!ym && ym <= month }
  if (jobs) {
    const l = live(jobs).filter(j => !['done', 'completed', 'delivered', 'cancelled'].includes(j.status) && upTo(ymdBangkok(j.createdAt || j.date)))
    out.push({ key: 'jobs', label: 'ใบงานซ่อมที่เปิดค้าง', link: '/service/jobs', ok: !l.length, detail: l.length ? `ค้าง ${l.length} ใบ ปิดใบที่ซ่อมเสร็จแล้ว รายได้จะได้อยู่ถูกเดือน` : 'ไม่มีค้าง' })
  }
  if (pos) {
    const l = payables(pos, month + '-28').noBill.filter(p => upTo(p.receivedDate || p.expectedDate || p.requestDate))
    out.push({ key: 'nobill', label: 'รับของแล้วยังไม่ลงบิล', link: '/finance/po?show=due', ok: !l.length, detail: l.length ? `${l.length} ใบ ค่าใช้จ่ายและภาษีซื้อจะไปตกเดือนหน้า` : 'ไม่มีค้าง' })
  }
  if (bank) {
    const l = live(bank).filter(t => String(t.date || '').slice(0, 7) === month), open = l.filter(t => !t.matched).length
    out.push({ key: 'bank', label: 'เทียบรายการธนาคาร', link: '/finance/bank-recon', ok: l.length > 0 && !open, detail: !l.length ? 'ยังไม่ได้นำเข้ารายการของเดือนนี้' : open ? `ยังไม่จับคู่ ${open} จาก ${l.length} รายการ` : `ครบ ${l.length} รายการ` })
  }
  const F = [['pnd1', 'ภ.ง.ด.1', '/finance/payroll'], ['pnd3', 'ภ.ง.ด.3/53', '/finance/withholding-tax'], ['pp30', 'ภ.พ.30', '/finance/vat'], ['sso', 'สปส.1-10', '/finance/payroll'],
    ...(recs.some(r => Number(r.ewf) > 0) ? [['ewf', 'กองทุนสงเคราะห์ลูกจ้าง', '/finance/payroll']] : [])]
  F.forEach(([k, label, link]) => {
    const ok = doneSet.has(`${k}-${month}`)
    out.push({ key: k, label: `ยื่น ${label}`, link, ok, detail: ok ? 'ยื่นแล้ว' : 'ยังไม่ได้กด “ยื่นแล้ว” ในปฏิทินยื่นภาษี' })
  })
  return { items: out, okCount: out.filter(x => x.ok).length }
}
