// (v1.0.2890) รายการเดินบัญชีจากไฟล์ CSV ธนาคาร → แถวที่บันทึกได้ · หาหัวคอลัมน์เอง (จำนวนเงินช่องเดียว หรือแยกถอน/ฝาก)
// วันที่ไทยเป็น วัน/เดือน/ปี เสมอ (เดิม 01/02/2026 ถูกอ่านเป็น 2 ม.ค.) และ "1,000.00" ในเครื่องหมายคำพูดไม่ถูกตัดเป็น 2 ช่อง
import { looseDate } from './looseRead.js'
const money = v => { const s = String(v ?? '').trim(); if (!/\d/.test(s)) return null; const n = Number(s.replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? (/^\(.*\)$|-/.test(s) ? -n : n) : null }
const H = { date: /วันที่|date/i, desc: /รายการ|รายละเอียด|คำอธิบาย|desc|detail|particular/i, out: /ถอน|เดบิต|จ่ายออก|withdraw|debit/i, in: /ฝาก|เครดิต|รับเข้า|deposit|credit/i, amount: /จำนวน|amount/i, balance: /คงเหลือ|balance/i }

export function bankRows(table = []) {
  const at = table.findIndex(r => r.some(c => H.date.test(c)) && r.some(c => H.amount.test(c) || H.out.test(c) || H.in.test(c)))
  const head = at >= 0 ? table[at] : null
  const col = re => head ? head.findIndex(c => re.test(String(c))) : -1
  const c = head ? { date: col(H.date), desc: col(H.desc), out: col(H.out), in: col(H.in), amount: head.findIndex(x => H.amount.test(String(x)) && !H.balance.test(String(x))), balance: col(H.balance) } : { date: 0, desc: 1, out: -1, in: -1, amount: 2 }
  const split = c.out >= 0 && c.in >= 0 && c.out !== c.in
  const rows = []
  for (const r of table.slice(at + 1)) {
    const date = looseDate(r[c.date])
    if (!date) continue
    let amount = null
    if (split) { const o = money(r[c.out]), i = money(r[c.in]); amount = i ? Math.abs(i) : o ? -Math.abs(o) : null }
    else amount = money(r[c.amount >= 0 ? c.amount : c.in >= 0 ? c.in : c.out])
    if (amount == null) continue
    const balance = c.balance >= 0 ? money(r[c.balance]) : null // (v1.0.3366) ไว้ตรวจว่ารายการครบ
    rows.push({ date, desc: String(r[c.desc] ?? '').trim(), amount, ...(balance == null ? {} : { balance }) })
  }
  return rows
}
