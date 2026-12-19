// Lesson text as blocks: paragraphs, "- " lists and ``` code blocks (RichText draws them).

export type TextBlock = { kind: 'p'; text: string } | { kind: 'ul'; items: string[] } | { kind: 'code'; lines: string[] }

/** Splits lesson text into paragraphs, "- " lists and ``` code blocks. */
export function textBlocks(text: string): TextBlock[] {
  const out: TextBlock[] = []
  let prose: string[] = []
  let code: string[] | null = null
  const flushProse = () => {
    for (const para of prose.join('\n').split(/\n\s*\n/)) {
      let plain: string[] = []
      let items: string[] = []
      const flushPlain = () => {
        if (plain.some((l) => l.trim())) out.push({ kind: 'p', text: plain.join('\n').replace(/^\s*\n|\n\s*$/g, '') })
        plain = []
      }
      const flushItems = () => {
        if (items.length) out.push({ kind: 'ul', items })
        items = []
      }
      for (const line of para.split('\n')) {
        if (/^- /.test(line)) {
          flushPlain()
          items.push(line.slice(2))
        } else if (items.length && /^\s+\S/.test(line)) {
          items[items.length - 1] += ` ${line.trim()}` // a list item that goes on to the next line
        } else {
          flushItems()
          plain.push(line)
        }
      }
      flushPlain()
      flushItems()
    }
    prose = []
  }
  for (const line of text.split('\n')) {
    if (/^```\w*\s*$/.test(line)) {
      if (code) {
        out.push({ kind: 'code', lines: code })
        code = null
      } else {
        flushProse()
        code = []
      }
    } else if (code) code.push(line)
    else prose.push(line)
  }
  if (code) out.push({ kind: 'code', lines: code })
  flushProse()
  return out
}
