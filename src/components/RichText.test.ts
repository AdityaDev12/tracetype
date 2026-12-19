import { describe, expect, it } from 'vitest'
import { textBlocks } from './textBlocks.ts'

describe('textBlocks', () => {
  it('keeps plain paragraphs as before', () => {
    expect(textBlocks('One.\n\nTwo\nlines.')).toEqual([
      { kind: 'p', text: 'One.' },
      { kind: 'p', text: 'Two\nlines.' },
    ])
  })

  it('makes code blocks from fences, blank lines included', () => {
    expect(textBlocks('Look:\n\n```\nimport math\n\nprint(math.pi)\n```\n\nDone.')).toEqual([
      { kind: 'p', text: 'Look:' },
      { kind: 'code', lines: ['import math', '', 'print(math.pi)'] },
      { kind: 'p', text: 'Done.' },
    ])
  })

  it('makes lists from "- " lines, after a lead-in line too', () => {
    expect(textBlocks('Two kinds:\n- `a` first\n- b second\n\nAfter.')).toEqual([
      { kind: 'p', text: 'Two kinds:' },
      { kind: 'ul', items: ['`a` first', 'b second'] },
      { kind: 'p', text: 'After.' },
    ])
  })

  it('does not treat a minus inside a line as a list', () => {
    expect(textBlocks('x - 1 is less')).toEqual([{ kind: 'p', text: 'x - 1 is less' }])
  })
})
