import { Terminal } from '../../design/Terminal.tsx'
import type { RunError } from '../../engine/grade.ts'
import type { TraceStep } from '../../engine/types.ts'
import { scopeAt, stackAt, type ArgFlow, type FrameView, type Lookup, type ScopeRow } from './calls.ts'
import { useHoverProps } from './hover.ts'

// Unit 7 panels: the call stack and the scope rings. The logic lives in calls.ts.

const HOW: Record<ArgFlow['how'], string> = {
  position: 'by position',
  keyword: 'by name',
  default: 'its default',
  passed: 'passed in',
  self: 'the object before the dot',
  new: 'the new object',
}

function Name({ name, value, isNew, was }: { name: string; value: string; isNew?: boolean; was?: string }) {
  const hover = useHoverProps(name)
  return (
    <li className={`frame-var${isNew ? ' new' : ''}${was !== undefined ? ' changed' : ''}`} {...hover}>
      <code className="frame-var-name">{name}</code>
      <code className="frame-var-val">{value}</code>
      {was !== undefined && <span className="cell-was dict-was">{`was ${was}`}</span>}
    </li>
  )
}

function Frame({ f }: { f: FrameView }) {
  return (
    <li className={`stack-frame${f.top ? ' top' : ' waiting'}${f.args ? ' fresh' : ''}`}>
      <p className="frame-head">
        <code>{f.func}()</code>
        <span className="frame-where">{f.top ? `ran line ${f.line}` : `waiting at line ${f.line}`}</span>
        {f.from !== null && <span className="frame-from">{`called from line ${f.from}`}</span>}
      </p>
      {f.args && f.args.length > 0 && (
        <ul className="frame-args" aria-label="arguments">
          {f.args.map((a, i) => (
            <li key={a.param} className={`frame-arg ${a.how}`} style={{ animationDelay: `${i * 160}ms` }}>
              <code>{a.value}</code>
              <span className="frame-arg-arrow" aria-hidden>
                →
              </span>
              <code>{a.param}</code>
              <span className="frame-arg-how">{HOW[a.how]}</span>
            </li>
          ))}
        </ul>
      )}
      {f.args && f.args.length === 0 && <p className="frame-note">no arguments</p>}
      {f.locals.length > 0 ? (
        <ul className="frame-vars">
          {f.locals.map((l) => (
            <Name key={l.name} name={l.name} value={l.value.repr} isNew={l.isNew} was={l.was} />
          ))}
        </ul>
      ) : (
        <p className="frame-note">no local names</p>
      )}
      {f.returning !== undefined && (
        <p className="frame-return">
          return <code className="frame-bubble">{f.returning}</code>
          {f.from !== null && <span className="frame-from">{`back to line ${f.from}`}</span>}
        </p>
      )}
    </li>
  )
}

/** Call stack: the newest call on top, the main program at the bottom. */
export function StackPanel({ trace, index, code }: { trace: TraceStep[]; index: number; code: string[] }) {
  const view = stackAt(trace, index, code)
  const step = index >= 0 ? trace[Math.min(index, trace.length - 1)] : undefined
  const globals = step ? Object.entries(step.vars) : []
  const funcs = globals.filter(([, v]) => v.type === 'function')
  const data = globals.filter(([, v]) => v.type !== 'function')
  const n = view.frames.length
  return (
    <Terminal title="call stack" label={n ? `${n} call${n === 1 ? '' : 's'} running` : 'no calls running'} className="viz-stack">
      {!step ? (
        <p className="mem-empty">{'> step through the code to see calls start and end'}</p>
      ) : (
        <div className="calls-body">
          {view.popped.map((p, i) => (
            p.error ? (
              <p key={`${index}-${i}`} className="stack-popped stopped">
                <code>{p.func}()</code> was stopped by a {p.error}: its frame is gone and it gave nothing back.
              </p>
            ) : (
              <p key={`${index}-${i}`} className="stack-popped">
                <code>{p.func}()</code> finished: its frame is gone. It gave back <code className="frame-bubble">{p.value}</code>
                {p.to !== null && ` to line ${p.to}`}.
              </p>
            )
          ))}
          <ol className="stack-frames" key={index}>
            {[...view.frames].reverse().map((f, i) => (
              <Frame key={`${n - i}-${f.func}`} f={f} />
            ))}
            <li className={`stack-frame main${n ? ' waiting' : ' top'}`}>
              <p className="frame-head">
                <span className="frame-main">main program</span>
                <span className="frame-where">{n ? `waiting at line ${view.mainLine}` : `ran line ${step.line}`}</span>
              </p>
              {funcs.length > 0 && (
                <p className="frame-defs">
                  {funcs.map(([name]) => (
                    <code key={name} className="frame-def">{`def ${name}`}</code>
                  ))}
                </p>
              )}
              {data.length > 0 ? (
                <ul className="frame-vars">
                  {data.map(([name, v]) => (
                    <Name key={name} name={name} value={v.repr} />
                  ))}
                </ul>
              ) : (
                funcs.length === 0 && <p className="frame-note">no names yet</p>
              )}
            </li>
          </ol>
        </div>
      )}
    </Terminal>
  )
}

const WHERE: Record<Lookup['where'], string> = {
  local: 'found in local',
  global: 'found in global',
  builtin: 'found in built-in',
  missing: 'not found anywhere',
  unbound: 'local, but no value yet',
}

function Chip({ row, hit }: { row: ScopeRow; hit: boolean }) {
  const hover = useHoverProps(row.name)
  return (
    <li className={`scope-chip${hit ? ' hit' : ''}`} {...hover}>
      <code>{row.name}</code>
      {row.type === 'function' ? <span className="scope-fn">function</span> : <code className="scope-val">{row.value}</code>}
    </li>
  )
}

/** Scope rings: local inside global inside built-in, and where each name on the line was found. */
export function ScopePanel({ trace, index, code, error }: { trace: TraceStep[]; index: number; code: string[]; error?: RunError | null }) {
  const v = scopeAt(trace, index, code, error)
  const hit = (where: Lookup['where']) => new Set(v.lookups.filter((l) => l.where === where).map((l) => l.name))
  const localHit = hit('local')
  const globalHit = hit('global')
  const builtinNames = v.builtins.length ? v.builtins : ['print', 'len', 'range']
  return (
    <Terminal title="scopes" label={v.line ? `names used on line ${v.line}` : 'where Python finds names'} className="viz-scope">
      {v.line === null && !v.unbound ? (
        <p className="mem-empty">{'> step through the code to see where each name lives'}</p>
      ) : (
        <div className="calls-body">
          <div className="ring ring-builtin">
            <span className="ring-label">built-in</span>
            <ul className="scope-chips">
              {builtinNames.map((b) => (
                <li key={b} className={`scope-chip${v.builtins.includes(b) ? ' hit' : ' dim'}`}>
                  <code>{b}</code>
                </li>
              ))}
              {!v.builtins.length && <li className="scope-more">and more</li>}
            </ul>
            <div className="ring ring-global">
              <span className="ring-label">global: the main program</span>
              {v.global.length ? (
                <ul className="scope-chips">
                  {v.global.map((r) => (
                    <Chip key={r.name} row={r} hit={globalHit.has(r.name)} />
                  ))}
                </ul>
              ) : (
                <p className="frame-note">no names yet</p>
              )}
              {v.local && (
                <div className="ring ring-local">
                  <span className="ring-label">{`local: inside ${v.func}()`}</span>
                  {v.local.length ? (
                    <ul className="scope-chips">
                      {v.local.map((r) => (
                        <Chip key={r.name} row={r} hit={localHit.has(r.name)} />
                      ))}
                    </ul>
                  ) : (
                    <p className="frame-note">no local names yet</p>
                  )}
                </div>
              )}
              {!v.local && v.gone && (
                <div className="ring ring-local gone">
                  <span className="ring-label">{`local: ${v.gone.func}() ended`}</span>
                  <p className="frame-note">
                    {v.gone.names.length ? `its local names are gone: ${v.gone.names.join(', ')}` : 'it had no local names'}
                  </p>
                </div>
              )}
            </div>
          </div>
          {v.lookups.length > 0 && (
            <ul className="scope-lookups" key={index}>
              {v.lookups.map((l, i) => (
                <li key={l.name} className={`lookup ${l.where}`} style={{ animationDelay: `${i * 140}ms` }}>
                  <code className="lookup-name">{l.name}</code>
                  <span className="lookup-path">
                    {l.tried.map((t, k) => {
                      const found = k === l.tried.length - 1 && l.where !== 'missing' && l.where !== 'unbound'
                      return (
                        <span key={t} className={`lookup-try${found ? ' yes' : ' no'}`}>
                          {k > 0 && <span aria-hidden>{' → '}</span>}
                          {t}
                          {found ? ' ✓' : ' ✗'}
                        </span>
                      )
                    })}
                  </span>
                  <span className="lookup-what">
                    {WHERE[l.where]}
                    {l.declared && ' (global statement)'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {v.unbound && (
            <p className="scope-error">
              <code>{v.unbound.name}</code>
              {` is stored somewhere inside ${v.unbound.func ?? 'this function'}(), so Python treats it as local in the whole function. Line ${v.unbound.line} reads it before it has a local value, so Python stops with an UnboundLocalError.`}
            </p>
          )}
        </div>
      )}
    </Terminal>
  )
}
