import { describe, it, expect } from 'vitest'
import { showBackFor } from './backNav.js'

describe('Topbar showBackFor', () => {
  it('shows back on inner pages after moving inside the app', () => {
    expect(showBackFor('/finance/loan-calc', 1)).toBe(true)
    expect(showBackFor('/crm/quotation?open=x', 2)).toBe(true)
  })
  it('hides on the dock home pages and on the first page opened', () => {
    expect(showBackFor('/crm/my-day', 3)).toBe(false)
    expect(showBackFor('/crm/bookings?new=1', 3)).toBe(false)
    expect(showBackFor('/finance/loan-calc', 0)).toBe(false)
  })
})
