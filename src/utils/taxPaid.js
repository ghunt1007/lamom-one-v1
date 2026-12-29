// (v1.0.3391) ภาษีและเงินสมทบที่ยื่นแล้ว: กดครั้งเดียว ปฏิทินภาษี หน้าสรุปภาษี และปิดงบเห็นตรงกัน และเงินที่จ่ายเข้าบัญชีเงิน
// ไฟล์ล้วน ห้าม import ฐานข้อมูล
const day = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '')
// acc = บัญชีที่ล้าง · cash = ยังไม่เคยนับเป็นเงินออกที่อื่น (ค่าจ้างและค่าใช้จ่ายลงเต็มยอดก่อนหักภาษีไปแล้ว จึงไม่นับซ้ำ)
const KIND = {
  pp30: { acc: 'vatout', cash: true }, pnd50: { acc: 'cit', cash: true }, pnd51: { acc: 'cit', cash: true }, kt26: { acc: 'sso', cash: true }, kt20: { acc: 'sso', cash: true },
  pnd1: { acc: 'whtout' }, pnd3: { acc: 'whtout' }, sso: { acc: 'ssopay' }, ewf: { acc: 'ssopay' },
}
export const kindOf = key => KIND[String(key || '').split('-')[0]] || null
/** ปฏิทินภาษีที่กดยื่นแล้วและใส่ยอดจ่าย → [{ id, date, amt, title, acc, cash }] */
export const taxCash = (events = []) => (events || []).filter(e => e && !e.deleted && e.status === 'done' && Number(e.paidAmount) > 0 && day(e.paidDate) && kindOf(e.key))
  .map(e => ({ id: e.id, date: day(e.paidDate), amt: Number(e.paidAmount), title: e.title || 'นำส่งภาษี', ...kindOf(e.key) }))

/** กำหนดในปฏิทิน ↔ แบบในหน้าสรุปภาษี · ภ.ง.ด.3 กับ 53 เป็นกำหนดเดียวกัน */
export const filingsOf = key => { const [t, ...p] = String(key || '').split('-'), period = p.join('-'); return ({ pp30: ['pp30'], pnd1: ['pnd1'], pnd3: ['pnd3', 'pnd53'], pnd1a: ['pnd1a'] }[t] || []).map(type => `auto-${type}-${period}`) }
export const keyOfFiling = f => ({ pp30: 'pp30', pnd1: 'pnd1', pnd3: 'pnd3', pnd53: 'pnd3', pnd1a: 'pnd1a', pnd50: 'pnd50', pnd51: 'pnd51' })[f?.type] && /^\d{4}(-\d{2})?$/.test(String(f.period)) ? `${{ pnd53: 'pnd3' }[f.type] || f.type}-${f.period}` : ''
