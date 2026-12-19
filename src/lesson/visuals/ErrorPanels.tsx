import { Terminal } from '../../design/Terminal.tsx'
import type { RunError } from '../../engine/grade.ts'
import type { TraceStep } from '../../engine/types.ts'
import { useLanguagePack } from '../../languages/LanguageContext.tsx'
import { checksAt, errorFlowAt, splitMessage, tracebackLines, type ClauseView, type Hop, type Story } from './errorflow.ts'

// Unit 9 panels: the error flow (try path map, the error's journey, the
// annotated traceback) and the tests checklist. The logic lives in errorflow.ts.

function clauseNote(c: ClauseView, story: Story | null): string {
  const failed = !!story
  switch (c.kind) {
    case 'try':
      if (c.failedAt) return `✗ line ${c.failedAt} failed`
      if (c.state === 'now') return 'running'
      if (c.state === 'ran') return '✓ ran with no error'
      return 'waiting'
    case 'except':
      if (c.state === 'now') return c.caught ? '✓ caught it here' : 'checking: is it this type?'
      if (c.state === 'ran') return '✓ caught it and ran'
      if (c.state === 'nomatch') return 'not this type, passed by'
      if (c.state === 'skipped') return failed ? 'skipped' : 'skipped: nothing failed'
      return 'only if an error happens'
    case 'else':
      if (c.state === 'now' || c.state === 'ran') return '✓ runs: nothing failed'
      if (c.state === 'skipped') return 'skipped: something failed'
      return 'only if nothing fails'
    case 'finally':
      if (c.state === 'now' || c.state === 'ran') return '✓ always runs'
      return 'always runs at the end'
  }
}

function where(func: string) {
  return func === '<module>' ? 'the main program' : `${func}()`
}

function HopLine({ hop, code }: { hop: Hop; code: string[] }) {
  switch (hop.kind) {
    case 'raise':
      return (
        <>
          <span className="ef-icon bad">✗</span>
          {`${hop.type} raised at line ${hop.line}${hop.func === '<module>' ? '' : ` in ${hop.func}()`}`}
        </>
      )
    case 'unwind':
      return (
        <>
          <span className="ef-icon">↑</span>
          {`passed up to ${where(hop.func)}, line ${hop.line}`}
        </>
      )
    case 'finally':
      return (
        <>
          <span className="ef-icon">↻</span>
          {`finally ran on the way out (line ${hop.line})`}
        </>
      )
    case 'exit':
      return (
        <>
          <span className="ef-icon">↻</span>
          {`left the with block at line ${hop.line}, which closed its file`}
        </>
      )
    case 'caught':
      return (
        <>
          <span className="ef-icon ok">✓</span>
          {`caught by line ${hop.line}: `}
          <code>{code[hop.line - 1]?.trim()}</code>
        </>
      )
    case 'uncaught':
      return (
        <>
          <span className="ef-icon bad">✗</span>
          nothing caught it, so the program stopped
        </>
      )
  }
}

function Traceback({ error, code, file }: { error: RunError; code: string[]; file: string }) {
  const pack = useLanguagePack()
  const lines = tracebackLines(error, code, file)
  const plain = pack.explainError(error.message)
  const paths = lines.filter((l) => l.role === 'path').length
  const firstPath = lines.findIndex((l) => l.role === 'path')
  return (
    <div className="ef-tb">
      <p className="ef-tb-hint">Read it from the bottom up:</p>
      <div className="ef-tb-text">
        {lines.map((l, i) => {
          if (l.kind === 'error') {
            const { type, text } = splitMessage(l.text)
            return (
              <div key={i} className="tb-line tb-error">
                <code>
                  <span className="tb-type">{type}</span>
                  {text && `: `}
                  {text && <span className="tb-msg">{text}</span>}
                </code>
                <span className="tb-tag">1 the error type{text ? ', then what went wrong' : ''}</span>
              </div>
            )
          }
          return (
            <div key={i} className={`tb-line tb-${l.kind}${l.role ? ` ${l.role}` : ''}`}>
              <code>{l.text}</code>
              {l.role === 'where' && <span className="tb-tag">{`2 where: line ${l.line}`}</span>}
              {l.role === 'path' && i === firstPath && <span className="tb-tag path">{paths > 1 ? '3 the calls on the way' : '3 the call on the way'}</span>}
            </div>
          )
        })}
      </div>
      {plain && <p className="halt-plain">{plain}</p>}
    </div>
  )
}

/** Error flow: which parts of the try ran, the error's path, and the traceback when it stopped the program. */
export function ErrorFlowPanel({
  trace,
  index,
  code,
  error,
  file,
}: {
  trace: TraceStep[]
  index: number
  code: string[]
  error?: RunError | null
  file: string
}) {
  const view = errorFlowAt(trace, index, code, error)
  const atEnd = trace.length > 0 && index >= trace.length - 1
  const stopped = atEnd && !!error && error.type !== 'Timeout'
  const { story, block } = view
  const label = story ? (story.caught ? `${story.type} caught` : story.caught === false ? `${story.type} not caught` : `${story.type} on its way`) : 'no error yet'
  return (
    <Terminal title="error flow" label={label} className={`viz-errorflow${story && story.caught !== true ? ' on' : ''}`}>
      {block && (
        <div className="ef-map">
          <p className="ef-head">{`try statement at line ${block.line}`}</p>
          <ol className="ef-clauses">
            {view.clauses.map((c) => (
              <li key={c.line} className={`ef-clause ${c.kind} ${c.state}${c.caught ? ' caught' : ''}${c.failedAt ? ' failed' : ''}`}>
                <code className="ef-code">{c.text}</code>
                <span className="ef-note">{clauseNote(c, story)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {story ? (
        <div className="ef-story">
          <p className="ef-msg">
            <code>{story.message}</code>
          </p>
          <ol className="ef-hops">
            {story.hops.map((h, i) => (
              <li key={i} className={`ef-hop ${h.kind}`} style={{ animationDelay: `${i * 140}ms` }}>
                <HopLine hop={h} code={code} />
              </li>
            ))}
          </ol>
        </div>
      ) : (
        !block && <p className="mem-empty">{error ? '> keep going to see where the error happens' : '> no error so far'}</p>
      )}
      {stopped && story?.caught !== true && <Traceback error={error!} code={code} file={file} />}
    </Terminal>
  )
}

const ICON = { pass: '✓', fail: '✗', waiting: '○', never: '·' }

/** Tests checklist: each assert as a row, green when it passed, red when it failed, with the values compared. */
export function TestsPanel({ trace, index, code, error }: { trace: TraceStep[]; index: number; code: string[]; error?: RunError | null }) {
  const rows = checksAt(trace, index, code, error)
  const pass = rows.filter((r) => r.state === 'pass').length
  const fail = rows.filter((r) => r.state === 'fail').length
  return (
    <Terminal title="tests" label={rows.length ? `${pass} passed${fail ? `, ${fail} failed` : ''}` : undefined} className={`viz-tests${fail ? ' on' : ''}`}>
      {rows.length === 0 ? (
        <p className="mem-empty">{'> no assert lines in this code'}</p>
      ) : (
        <ol className="check-rows">
          {rows.map((r, i) => (
            <li key={`${r.line}-${i}`} className={`check-row ${r.state}${r.fresh ? ' fresh' : ''}`}>
              <span className="check-icon" aria-hidden>
                {ICON[r.state]}
              </span>
              <span className="check-main">
                <code className="check-test">{r.test}</code>
                {r.compared !== undefined && (
                  <span className="check-vals">
                    <code>{r.compared}</code> → <code className="check-result">{r.result}</code>
                  </span>
                )}
                {r.state === 'fail' && <span className="check-msg">{r.message ? `AssertionError: ${r.message}` : 'AssertionError'}</span>}
                {r.state === 'never' && <span className="check-msg dim">never checked: the program stopped first</span>}
              </span>
              <span className="check-line">{`line ${r.line}`}</span>
            </li>
          ))}
        </ol>
      )}
    </Terminal>
  )
}
