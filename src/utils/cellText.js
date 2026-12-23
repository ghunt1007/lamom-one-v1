// ค่าในช่อง Excel → ข้อความ · วันที่ → DD/MM/YYYY · สูตร → ผลลัพธ์ · ตัวอักษรหลายแบบในช่องเดียว → ต่อกัน
export function cellText(v) {
  if (v == null) return ''
  if (v instanceof Date) { const d = v; return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}` }
  if (typeof v === 'object') {
    if (v.result !== undefined) return cellText(v.result)
    if (Array.isArray(v.richText)) return v.richText.map(r => r.text).join('')
    if (v.text !== undefined) return String(v.text)
    if (v.error) return ''
    return ''
  }
  return String(v).replace(/\s+/g, ' ').trim()
}
