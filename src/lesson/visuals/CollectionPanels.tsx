import { Terminal } from '../../design/Terminal.tsx'
import type { RunError } from '../../engine/grade.ts'
import type { StepView } from '../../engine/trace.ts'
import type { TraceStep } from '../../engine/types.ts'
import { accessPath, dictView, isNested, matrixOf, OP_WORDS, setBubbles, treeOf, unpackAt, vennAt, type DictView, type PathStep, type TreeNode } from './collections.ts'
import { useHoverProps } from './hover.ts'
import { loopRunAt, loopVars } from './loops.ts'

// Unit 6 panels: dict table, set bubbles, nested data tree, list-of-lists
// grid and the unpacking strip. The logic lives in collections.ts.

/** The error message, but only once the run has reached its end. */
const endError = (trace: TraceStep[], index: number, error?: RunError | null) => (error && index >= trace.length - 1 ? error : null)

const HOW: Record<string, string> = {
  read: 'looked up',
  write: 'stored',
  get: 'get() looked here',
  in: 'in found this key',
  pop: 'pop() takes this key',
}

function DictTable({ name, view }: { name: string; view: DictView }) {
  const hover = useHoverProps(name)
  return (
    <div className="dict-block" {...hover}>
      <p className="dict-name">
        {name} <span className="cells-len">{`${view.rows.length} key${view.rows.length === 1 ? '' : 's'}`}</span>
      </p>
      {view.rows.length === 0 ? (
        <p className="cells-empty">empty</p>
      ) : (
        <table className="dict-table">
          <thead>
            <tr>
              <th>key</th>
              <th />
              <th>value</th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((r) => (
              <tr key={r.key} className={`dict-row${r.mark !== 'same' ? ` ${r.mark}` : ''}${r.hit ? ' hit' : ''}${r.at ? ' at' : ''}`}>
                <td>
                  <code>{r.key}</code>
                </td>
                <td className="dict-arrow" aria-hidden>
                  →
                </td>
                <td>
                  <code>{r.value}</code>
                  {r.was !== undefined && <span className="cell-was dict-was">{`was ${r.was}`}</span>}
                  {r.mark === 'new' && <span className="dict-tag">new key</span>}
                  {r.at && <span className="dict-tag">loop is here</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {view.removed.map((r) => (
        <p key={r.key} className="cells-use gone">
          <span className="cells-note">removed </span>
          <code>{`${r.key}: ${r.value}`}</code>
        </p>
      ))}
      {view.used && (
        <p className="cells-use">
          <span className="cells-note">{`${HOW[view.used.how] ?? 'looked up'}: `}</span>
          <code>{view.used.key}</code>
        </p>
      )}
      {view.missing && (
        <p className={`cells-use${view.missing.error || view.missing.how === 'read' ? ' bad' : ''} dict-missing`}>
          <code>{view.missing.key}</code>
          <span className="cells-note">
            {view.missing.error
              ? ' is not a key, so Python stops with a KeyError'
              : view.missing.how === 'get'
                ? ' is not a key, so get() gives back the default'
                : view.missing.how === 'in'
                  ? ' is not a key, so in gives False'
                  : ' is not a key'}
          </span>
        </p>
      )}
    </div>
  )
}

/** Key/value table for each dict, with the key this line used lit up. */
export function DictPanel({ trace, index, code, focus, error }: { trace: TraceStep[]; index: number; code: string[]; focus?: string[]; error?: RunError | null }) {
  const step = trace[index]
  const err = endError(trace, index, error)
  const line = err?.line ?? step?.line
  const run = loopRunAt(trace, index, code)
  const tables: { name: string; view: DictView }[] = []
  for (const name of Object.keys(step?.vars ?? {})) {
    if (focus?.length && !focus.includes(name)) continue
    let loopKey: string | undefined
    if (run && !run.done && run.stmt === 'for') {
      const header = code[run.line - 1] ?? ''
      const names = loopVars(code, run.line)
      if (names.length && new RegExp(`\\bin\\s+${name}(\\.(items|keys)\\(\\))?\\s*:`).test(header)) loopKey = step.vars[names[0]]?.repr
    }
    const view = dictView(trace, index, name, line ? code[line - 1] : undefined, { error: err?.message, loopKey })
    if (view) tables.push({ name, view })
  }
  return (
    <Terminal title="dictionary" label="key → value" className="viz-dict">
      {tables.length === 0 ? <p className="mem-empty">{'> no dictionary yet'}</p> : tables.map((t) => <DictTable key={t.name} name={t.name} view={t.view} />)}
    </Terminal>
  )
}

function Chips({ items, fresh = [], looked }: { items: string[]; fresh?: string[]; looked?: string }) {
  return (
    <span className="venn-chips">
      {items.map((x) => (
        <code key={x} className={`venn-chip${fresh.includes(x) ? ' new' : ''}${looked === x ? ' hit' : ''}`}>
          {x}
        </code>
      ))}
    </span>
  )
}

/** Set bubbles: each set's unique items; for a | & - ^ line, two circles with the result shaded. */
export function VennPanel({ trace, index, code, focus }: { trace: TraceStep[]; index: number; code: string[]; focus?: string[] }) {
  const venn = vennAt(trace, index, code)
  const bubbles = setBubbles(trace, index, code, focus)
  return (
    <Terminal title="sets" label={venn ? `line ${venn.line}` : 'each item once'} className="viz-venn">
      {venn && (
        <div className={`venn op-${{ '|': 'or', '&': 'and', '-': 'minus', '^': 'xor' }[venn.op]}${venn.current ? ' current' : ''}`}>
          <svg className="venn-svg" viewBox="0 0 300 160" aria-hidden>
            <defs>
              <clipPath id="venn-clip-a">
                <circle cx="110" cy="80" r="74" />
              </clipPath>
            </defs>
            <circle className="venn-fill a" cx="110" cy="80" r="74" />
            <circle className="venn-fill b" cx="190" cy="80" r="74" />
            <circle className="venn-fill mid" cx="190" cy="80" r="74" clipPath="url(#venn-clip-a)" />
            <circle className="venn-ring" cx="110" cy="80" r="74" />
            <circle className="venn-ring" cx="190" cy="80" r="74" />
          </svg>
          <div className="venn-regions">
            <div className="venn-region left">
              <Chips items={venn.onlyA} />
            </div>
            <div className="venn-region mid">
              <Chips items={venn.both} />
            </div>
            <div className="venn-region right">
              <Chips items={venn.onlyB} />
            </div>
          </div>
          <p className="venn-names">
            <code>{venn.a}</code>
            <code>{venn.b}</code>
          </p>
          <p className="venn-op">
            <code>{`${venn.a} ${venn.op} ${venn.b}`}</code> <span className="cells-note">{OP_WORDS[venn.op]}</span>
            {venn.result && (
              <>
                {' → '}
                <code className="venn-result">{`${venn.result.name} = ${venn.result.items.length ? `{${venn.result.items.join(', ')}}` : 'set()'}`}</code>
              </>
            )}
          </p>
        </div>
      )}
      {bubbles.length === 0 && !venn ? (
        <p className="mem-empty">{'> no set yet'}</p>
      ) : (
        <ul className="set-list">
          {bubbles.map((b) => (
            <SetRow key={b.name} b={b} />
          ))}
        </ul>
      )}
    </Terminal>
  )
}

function SetRow({ b }: { b: ReturnType<typeof setBubbles>[number] }) {
  const hover = useHoverProps(b.name)
  return (
    <li className="set-row" {...hover}>
      <span className="cells-name">
        {b.name} <span className="cells-len">{`${b.items.length} item${b.items.length === 1 ? '' : 's'}`}</span>
      </span>
      <span className="set-bubble">{b.items.length === 0 ? <span className="cells-empty">empty: set()</span> : <Chips items={b.items} fresh={b.fresh} looked={b.looked?.found ? b.looked.item : undefined} />}</span>
      {b.already && (
        <span className="cells-use">
          <code>{b.already}</code>
          <span className="cells-note"> was already in, so nothing changed</span>
        </span>
      )}
      {b.from && (
        <span className="cells-use">
          <span className="cells-note">{`${b.from.count} item${b.from.count === 1 ? '' : 's'} in ${b.from.name}, ${b.items.length} unique kept`}</span>
        </span>
      )}
      {b.looked && !b.looked.found && (
        <span className="cells-use">
          <code>{b.looked.item}</code>
          <span className="cells-note"> is not in the set, so in gives False</span>
        </span>
      )}
      {b.removed.map((x) => (
        <span key={x} className="cells-use gone">
          <span className="cells-note">removed </span>
          <code>{x}</code>
        </span>
      ))}
    </li>
  )
}

function TreeItem({ node, lit, names }: { node: TreeNode; lit: Set<string>; names: Map<string, string[]> }) {
  const on = lit.has(node.path) && node.label !== '·'
  const tags = node.ref ? names.get(node.ref) : undefined
  const leaf = !node.children
  return (
    <li className={`tree-node${on ? ' lit' : ''}`}>
      <span className="tree-line">
        {node.label && <code className="tree-key">{node.label}</code>}
        {leaf || node.sameAs ? <code className="tree-val">{node.repr}</code> : <span className="tree-type">{node.type}</span>}
        {node.sameAs && <span className="tree-same">{`same object as ${node.sameAs}`}</span>}
        {tags?.map((n) => (
          <span key={n} className="tree-tag">{`← ${n}`}</span>
        ))}
      </span>
      {node.children && node.children.length > 0 && (
        <ul className="tree-kids">
          {node.children.map((c, i) => (
            <TreeItem key={i} node={c} lit={lit} names={names} />
          ))}
        </ul>
      )}
    </li>
  )
}

function PathSteps({ steps }: { steps: PathStep[] }) {
  return (
    <ol className="tree-path">
      {steps.map((s, i) => (
        <li key={i} className={`tree-step${s.missing ? ' bad' : ''}`} style={{ animationDelay: `${i * 300}ms` }}>
          <code>{s.code}</code>
          <span className="cells-note">{s.missing ? ' → not there' : i === steps.length - 1 ? ' → ' : ' is '}</span>
          {!s.missing && <code className="tree-val">{s.repr}</code>}
        </li>
      ))}
    </ol>
  )
}

/** Nested data as a tree, with the access path on this line lit step by step. */
export function TreePanel({ view, trace, index, code, focus, error }: { view: StepView; trace: TraceStep[]; index: number; code: string[]; focus?: string[]; error?: RunError | null }) {
  const step = trace[index]
  const err = endError(trace, index, error)
  const line = err?.line ?? view.line
  const roots = view.vars.filter((v) => (focus?.length ? focus.includes(v.name) : isNested(view.heap, v.value)))
  // Names that point at an object inside the tree (a loop variable on a record).
  const names = new Map<string, string[]>()
  for (const v of view.vars) {
    if (!v.value.ref || roots.some((r) => r.name === v.name)) continue
    names.set(v.value.ref, [...(names.get(v.value.ref) ?? []), v.name])
  }
  return (
    <Terminal title="nested data" label="follow the path" className="viz-tree">
      {roots.length === 0 ? (
        <p className="mem-empty">{'> no nested data yet'}</p>
      ) : (
        roots.map((r) => {
          const path = step ? accessPath(line ? code[line - 1] : undefined, r.name, step.vars, view.heap) : null
          const lit = new Set((path ?? []).filter((p) => !p.missing).map((p) => p.node))
          return <TreeRoot key={r.name} name={r.name} tree={treeOf(view.heap, r.value, r.name)} lit={lit} names={names} path={path ?? undefined} />
        })
      )}
    </Terminal>
  )
}

function TreeRoot({ name, tree, lit, names, path }: { name: string; tree: TreeNode; lit: Set<string>; names: Map<string, string[]>; path?: PathStep[] }) {
  const hover = useHoverProps(name)
  return (
    <div className="tree-block" {...hover}>
      <ul className="tree">
        <TreeItem node={{ ...tree, label: name }} lit={lit} names={names} />
      </ul>
      {path && <PathSteps steps={path} />}
    </div>
  )
}

/** A list of lists as a table (rows and columns), with a cell used on this line lit. */
export function MatrixGrid({ view, trace, index, code, focus }: { view: StepView; trace: TraceStep[]; index: number; code: string[]; focus?: string[] }) {
  const step = trace[index]
  const grids = view.vars
    .filter((v) => !focus?.length || focus.includes(v.name))
    .map((v) => ({ name: v.name, m: matrixOf(view.heap, v.value) }))
    .filter((g) => g.m)
  if (!grids.length) return null
  return (
    <>
      {grids.map(({ name, m }) => {
        const path = step && view.line ? accessPath(code[view.line - 1], name, step.vars, view.heap) : null
        const at = (k: number) => (path && path.length > k && !path[k].missing ? Number(/\[(\d+)\]$/.exec(path[k].node)?.[1] ?? NaN) : NaN)
        const row = Number.isInteger(at(1)) ? at(1) : -1
        const col = row >= 0 && Number.isInteger(at(2)) ? at(2) : -1
        const shared = new Set(m!.refs.filter((x, k) => m!.refs.indexOf(x) !== k))
        return (
          <div key={name} className="mgrid-block">
            <p className="dict-name">
              {name} <span className="cells-len">{`${m!.rows.length} rows`}</span>
            </p>
            <table className="lgrid mgrid">
              <thead>
                <tr>
                  <th />
                  {(m!.rows[0] ?? []).map((_, k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {m!.rows.map((cells, k) => (
                  <tr key={k} className={shared.has(m!.refs[k]) ? 'shared' : ''}>
                    <th>{k}</th>
                    {cells.map((x, j) => (
                      <td key={j} className={k === row && (col < 0 || j === col) ? 'now' : ''}>
                        <code>{x}</code>
                      </td>
                    ))}
                    {shared.has(m!.refs[k]) && <td className="mgrid-note">{m!.refs.indexOf(m!.refs[k]) === k ? 'one list, used again below' : `same list as row ${m!.refs.indexOf(m!.refs[k])}`}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </>
  )
}

/** Unpacking: which value went into which name on this line. */
export function UnpackStrip({ view, code }: { view: StepView; code: string[] }) {
  const vars = Object.fromEntries([...view.vars, ...view.locals].map((v) => [v.name, v.value]))
  const u = view.line ? unpackAt(code[view.line - 1], vars) : null
  if (!u) return null
  return (
    <div className="unpack" key={`${view.index}`}>
      <p className="unpack-head">
        <span className="cells-note">unpacking </span>
        <code>{u.source}</code>
        {u.swap && <span className="cells-note"> (the right side is worked out first, so the values cross over)</span>}
      </p>
      <ul className="unpack-list">
        {u.targets.map((t, i) => (
          <li key={t.name} className="unpack-item" style={{ animationDelay: `${i * 250}ms` }}>
            <code className="unpack-val">{t.repr}</code>
            <span className="unpack-arrow" aria-hidden>
              ──▶
            </span>
            <code className="unpack-name">{`${t.star ? '*' : ''}${t.name}`}</code>
            {t.star && <span className="cells-note">the rest, as a list</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
