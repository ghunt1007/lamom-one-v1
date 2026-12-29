/** เบอร์โทรแบบเทียบกันได้ (ใช้ได้ทั้งในแอปและ worker) */
export const phoneKey = p => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('66') && d.length === 11 ? '0' + d.slice(2) : d }
