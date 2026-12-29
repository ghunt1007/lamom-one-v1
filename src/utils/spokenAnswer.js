// (v1.0.3324) คำตอบจากข้อมูลจริงบนจอ → ประโยคที่อ่านออกเสียงฟังรู้เรื่อง (เอาหัวเรื่องกับไม่กี่บรรทัดแรก ที่เหลือดูบนจอ)
export function spokenAnswer(text, max = 4) {
  const lines = String(text || '').split('\n').map(x => x.trim()).filter(x => x && !/^(?:ℹ️|👉|https?:)/u.test(x))
  const say = lines.slice(0, max).map(x => x
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^[•\-✅⚠️]+\s*/u, '')
    .replace(/฿\s*([\d,.]+)/g, '$1 บาท')
    .replace(/\s*\/\s*เดือน/g, ' ต่อเดือน')
    .replace(/\s*[·|→]\s*/g, ' ')
    .replace(/\s{2,}/g, ' ').trim()).filter(Boolean)
  return say.join('\n') + (lines.length > max ? '\nที่เหลือดูบนจอได้เลยครับ' : '')
}
