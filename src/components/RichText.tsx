import type { ReactNode } from 'react'
import { textBlocks } from './textBlocks.ts'

// Tiny formatter for lesson text: **bold**, `code`, blank line = new paragraph,
// lines starting with "- " = a list, ``` on its own line = a code block.
// Builds React nodes directly, so lesson text can never inject HTML.

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const tok = m[0]
    if (tok.startsWith('**')) out.push(<strong key={k++}>{tok.slice(2, -2)}</strong>)
    else out.push(<code key={k++} className="inline-code">{tok.slice(1, -1)}</code>)
    last = m.index + tok.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {textBlocks(text).map((b, i) =>
        b.kind === 'code' ? (
          <pre key={i} className="text-code">
            <code>{b.lines.join('\n')}</code>
          </pre>
        ) : b.kind === 'ul' ? (
          <ul key={i} className="text-list">
            {b.items.map((t, k) => (
              <li key={k}>{inline(t)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{inline(b.text)}</p>
        ),
      )}
    </div>
  )
}

export function InlineText({ text }: { text: string }) {
  return <>{inline(text)}</>
}
