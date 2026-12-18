import { Terminal } from '../../design/Terminal.tsx'
import type { TraceStep } from '../../engine/types.ts'
import { generatorsAt, genWords, pipelineAt, rowWords, stations, type GenView, type PipeView } from './pipeline.ts'
import { useHoverProps } from './hover.ts'

// Unit 8 panel: items flowing source → filter gate → transform → result, keys
// for sorted/min/max, and generators as a conveyor. Logic in pipeline.ts.

const ARROW = (
  <span className="pipe-arrow" aria-hidden>
    →
  </span>
)

function Stations({ p }: { p: PipeView }) {
  const list = stations(p)
  return (
    <p className="pipe-stations">
      {list.map((s, i) => (
        <span key={i} className="pipe-station-wrap">
          {i > 0 && ARROW}
          <code className={`pipe-station ${s.kind}`}>{s.text}</code>
        </span>
      ))}
    </p>
  )
}

function Pipe({ p }: { p: PipeView }) {
  const keyed = p.form === 'sorted' || p.form === 'min' || p.form === 'max'
  const gated = p.tests.length > 0 || p.form === 'filter'
  let freshN = 0
  const picked = p.result?.pick
  return (
    <div className={`pipe form-${p.form}${p.current ? ' current' : ''}`}>
      <Stations p={p} />
      {p.value !== undefined && (
        <p className="pipe-source">
          <code>{p.source}</code> is <code>{p.value}</code>
        </p>
      )}
      {p.rows.length > 0 && (
        <table className="pipe-table">
          <thead>
            <tr>
              <th>item</th>
              {gated && <th>{p.form === 'filter' ? 'kept?' : 'test'}</th>}
              <th>{keyed ? 'key' : p.form === 'filter' ? '' : 'becomes'}</th>
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r) => {
              const delay = r.fresh ? freshN++ * 140 : 0
              const cls = ['pipe-row', r.fresh ? 'fresh' : '', r.ok === false ? 'dropped' : '', picked === r.n ? 'picked' : ''].filter(Boolean).join(' ')
              return (
                <tr key={r.n} className={cls} style={r.fresh ? { animationDelay: `${delay}ms` } : undefined}>
                  <td>
                    <code>{r.item}</code>
                  </td>
                  {gated && (
                    <td className={`pipe-gate ${r.ok === undefined ? 'wait' : r.ok ? 'yes' : 'no'}`}>{r.ok === undefined ? '...' : r.ok ? '✓ keep' : '✗ drop'}</td>
                  )}
                  <td className="pipe-out">
                    {r.ok === false ? <span className="pipe-dropped">dropped</span> : <code>{rowWords(p, r)}</code>}
                    {picked === r.n && <span className="pipe-tag">{p.form === 'min' ? 'smallest key' : 'largest key'}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {p.lazy && p.rows.length === 0 && !p.result && (
        <p className="pipe-lazy">Nothing made yet. It makes each item only when something asks for it (a loop, list(), sum()...).</p>
      )}
      {p.lazy && p.rows.length > 0 && !p.result && !p.by && <p className="pipe-lazy">Items are made one at a time, as they are asked for.</p>}
      {p.result?.order && (
        <div className={`pipe-order${p.result.fresh ? ' fresh' : ''}`}>
          <p className="pipe-order-label">{`new order, by key${p.reverse ? ' (reversed)' : ''}:`}</p>
          <ol className="pipe-order-list">
            {p.result.order.map((n, i) => {
              const r = p.rows[n]
              return (
                <li key={n} className="pipe-order-item" style={{ animationDelay: `${i * 120}ms` }}>
                  <code>{r?.item}</code>
                  <span className="pipe-order-key">{r?.key}</span>
                  {n !== i && <span className="pipe-moved">{`was at ${n}`}</span>}
                </li>
              )
            })}
          </ol>
        </div>
      )}
      {p.result && (
        <p className={`pipe-result${p.result.fresh ? ' fresh' : ''}`}>
          {p.by ? `${p.by}() asked for every item and gave ` : 'result '}
          <code>{p.result.value}</code>
        </p>
      )}
    </div>
  )
}

function Gen({ g }: { g: GenView }) {
  const hover = useHoverProps(g.name)
  return (
    <div className={`gen-card state-${g.state}${g.ran ? ' ran' : ''}`} {...hover}>
      <p className="gen-head">
        <code>{g.name}</code>
        <span className="gen-func">{`generator from ${g.func}()`}</span>
        <span className="gen-state">{genWords(g)}</span>
      </p>
      <ol className="gen-belt" aria-label="values made so far">
        {g.values.map((v, i) => (
          <li key={i} className={`gen-value${v.fresh ? ' fresh' : ''}`}>
            <code>{v.value}</code>
          </li>
        ))}
        {g.state !== 'done' && <li className="gen-value next">next?</li>}
      </ol>
      {g.ran && g.askedAt !== null && <p className="gen-asked">{`line ${g.askedAt} asked for the next value`}</p>}
    </div>
  )
}

/** Pipeline: source → filter gate → transform → result, keys and new order, generators. */
export function PipelinePanel({ trace, index }: { trace: TraceStep[]; index: number }) {
  const pipes = pipelineAt(trace, index)
  const gens = generatorsAt(trace, index)
  const label = pipes.length ? `line ${pipes[pipes.length - 1].line}` : gens.length ? 'one value at a time' : 'items in, items out'
  return (
    <Terminal title="pipeline" label={label} className="viz-pipeline">
      {pipes.length === 0 && gens.length === 0 ? (
        <p className="mem-empty">{'> step to a comprehension, a key or a generator'}</p>
      ) : (
        <div className="pipe-body" key={index}>
          {pipes.map((p) => (
            <Pipe key={p.id} p={p} />
          ))}
          {gens.map((g) => (
            <Gen key={g.name} g={g} />
          ))}
        </div>
      )}
    </Terminal>
  )
}
