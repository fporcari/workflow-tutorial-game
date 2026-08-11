import { describe, expect, it } from 'vitest'

describe('environment smoke', () => {
  it('runs under happy-dom', () => {
    expect(document.createElement('div')).toBeInstanceOf(HTMLElement)
  })

  it('does arithmetic', () => {
    expect(1 + 1).toBe(2)
  })
})
