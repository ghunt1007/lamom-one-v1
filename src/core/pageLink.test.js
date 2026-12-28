import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// router.js อ่านหน้าเว็บจริงไม่ได้ในเทสต์ ดึงเฉพาะฟังก์ชันนี้มารัน
const src = readFileSync(new URL('./router.js', import.meta.url), 'utf8')
const body = src.slice(src.indexOf('export function pageOfLink'), src.indexOf('function onPageLink')).replace('export ', '')
const pageOfLink = new Function('routes', 'MERGED_ROUTES', body + '; return pageOfLink')({ '/finance/pl': 1 }, { '/crm/vip': '/crm/loyalty' })
const link = (href, extra = {}) => ({ href, target: '', hasAttribute: () => false, ...extra })
const O = 'https://shop.test'

describe('links inside pages open without reloading the app', () => {
  it('handles known pages only', () => {
    expect(pageOfLink({}, link('/finance/pl?y=2569'), O)).toBe('/finance/pl?y=2569')
    expect(pageOfLink({}, link('/crm/vip'), O)).toBe('/crm/vip')
    expect(pageOfLink({}, link('/privacy.html'), O)).toBe('')
    expect(pageOfLink({}, link('https://other.test/finance/pl'), O)).toBe('')
    expect(pageOfLink({}, link('tel:0812345678'), O)).toBe('')
  })
  it('leaves new tabs and downloads to the browser', () => {
    expect(pageOfLink({ ctrlKey: true }, link('/finance/pl'), O)).toBe('')
    expect(pageOfLink({}, link('/finance/pl', { target: '_blank' }), O)).toBe('')
    expect(pageOfLink({}, link('/finance/pl', { hasAttribute: () => true }), O)).toBe('')
    expect(pageOfLink({ defaultPrevented: true }, link('/finance/pl'), O)).toBe('')
  })
})
