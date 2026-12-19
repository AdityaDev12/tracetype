import { Terminal } from '../../design/Terminal.tsx'
import type { TraceStep } from '../../engine/types.ts'
import { useHoverProps } from './hover.ts'
import { objectsAt, type ClassBox, type InstanceBox, type Lookup, type ObjAttr, type ValueBox } from './objects.ts'

// Unit 12 panel: classes and objects. The logic lives in objects.ts.

function ProgName({ name }: { name: string }) {
  const plain = /^[A-Za-z_]\w*$/.test(name)
  const hover = useHoverProps(plain ? name : '')
  return (
    <code className="obj-prog-name" {...(plain ? hover : {})}>
      {name}
    </code>
  )
}

function AttrRow({ a }: { a: ObjAttr }) {
  return (
    <li className={`obj-attr${a.used ? ' used' : ''}${a.fresh ? ' fresh' : ''}${a.was !== undefined ? ' changed' : ''}`}>
      <code className="obj-attr-name">{a.name}</code>
      <span className="obj-attr-eq">=</span>
      {a.points.length > 0 && a.value.type !== 'list' && a.value.type !== 'tuple' && a.value.type !== 'dict' ? (
        <span className="obj-points">{`→ ${a.points.join(', ')}`}</span>
      ) : (
        <>
          <code className="obj-attr-value">{a.points.length ? `${a.value.type} of ${a.points.length}` : a.value.repr}</code>
          {a.points.length > 0 && <span className="obj-points">{`→ ${a.points.join(', ')}`}</span>}
        </>
      )}
      {a.was !== undefined && <span className="cell-was dict-was">{`was ${a.was}`}</span>}
    </li>
  )
}

function Class({ c }: { c: ClassBox }) {
  return (
    <li className={`obj-class${c.fresh ? ' fresh' : ''}`} data-class={c.name}>
      <div className="obj-head">
        <span className="obj-kw">class</span>
        <span className="obj-name">{c.name}</span>
        {c.bases.length > 0 && <span className="obj-parent">{`parent: ${c.bases.map((b) => b.name).join(', ')}`}</span>}
        <span className="obj-count">{c.count === 0 ? 'no objects yet' : `${c.count} object${c.count === 1 ? '' : 's'}`}</span>
      </div>
      {c.methods.length > 0 ? (
        <ul className="obj-methods" aria-label={`methods of ${c.name}`}>
          {c.methods.map((m) => (
            <li key={m.name} className={`obj-method${m.running ? ' running' : ''}${m.top ? ' top' : ''}${m.used ? ' used' : ''}`}>
              <code>{`${m.name}()`}</code>
              {m.running && <span className="obj-method-tag">{m.top ? 'running' : 'waiting'}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="obj-empty">no methods</p>
      )}
      {c.attrs.length > 0 && (
        <ul className="obj-attrs class-attrs" aria-label={`class attributes of ${c.name}`}>
          {c.attrs.map((a) => (
            <AttrRow key={a.name} a={a} />
          ))}
        </ul>
      )}
    </li>
  )
}

function Instance({ o }: { o: InstanceBox }) {
  return (
    <li className={`obj-inst${o.fresh ? ' fresh' : ''}${o.isSelf ? ' self' : ''}`} data-object={o.label}>
      <div className="obj-head">
        <span className="obj-name">{o.label}</span>
        <span className="obj-arrow-class">{`→ class ${o.cls}`}</span>
        {o.isSelf && <span className="obj-self">{`self in ${o.selfIn[o.selfIn.length - 1]}()`}</span>}
      </div>
      {(o.names.length > 0 || o.heldBy.length > 0) && (
        <p className="obj-names">
          {o.names.map((n) => (
            <ProgName key={n} name={n} />
          ))}
          {o.heldBy.map((h) => (
            <code key={h} className="obj-held">
              {h}
            </code>
          ))}
          <span className="obj-names-arrow">point here</span>
        </p>
      )}
      {o.attrs.length > 0 ? (
        <ul className="obj-attrs" aria-label={`attributes of ${o.label}`}>
          {o.attrs.map((a) => (
            <AttrRow key={a.name} a={a} />
          ))}
        </ul>
      ) : (
        <p className="obj-empty">empty: no attributes yet</p>
      )}
    </li>
  )
}

function LookupRow({ l }: { l: Lookup }) {
  return (
    <li className={`obj-lookup ${l.mode}${l.found === null ? ' missing' : ''}`}>
      <code className="obj-lookup-code">{l.code}</code>
      <ol className="obj-path" aria-label={`where Python looks for ${l.attr}`}>
        {l.path.map((p, k) => (
          <li key={p.ref} className={`obj-stop ${p.kind}${p.has ? ' has' : ' miss'}`}>
            {k > 0 && (
              <span className="obj-stop-arrow" aria-hidden>
                ↑
              </span>
            )}
            <span className="obj-stop-label">{p.label}</span>
            <span className="obj-stop-mark">{l.mode === 'set' ? 'set here' : p.has ? `has ${l.attr}` : 'no'}</span>
          </li>
        ))}
      </ol>
    </li>
  )
}

function Value({ v }: { v: ValueBox }) {
  const more = v.total - v.methods.length
  return (
    <li className={`obj-value${v.used.length ? ' used' : ''}`}>
      <div className="obj-head">
        {v.names.map((n) => (
          <ProgName key={n} name={n} />
        ))}
        <span className="obj-value-arrow">→</span>
        <code className="obj-attr-value">{v.repr}</code>
        <span className="obj-type">{`type: ${v.type}`}</span>
      </div>
      <ul className="obj-methods" aria-label={`some methods of ${v.type}`}>
        {v.methods.map((m) => (
          <li key={m} className={`obj-method${v.used.includes(m) ? ' used' : ''}`}>
            <code>{`${m}()`}</code>
          </li>
        ))}
        {more > 0 && <li className="obj-more">{`+ ${more} more`}</li>}
      </ul>
    </li>
  )
}

/** Class boxes, object boxes with arrows to their class, self, and the lookup path. */
export function ObjectsPanel({ trace, index, code }: { trace: TraceStep[]; index: number; code: string[] }) {
  const v = objectsAt(trace, index, code)
  const label = v.classes.length
    ? `${v.classes.length} class${v.classes.length === 1 ? '' : 'es'}, ${v.instances.length} object${v.instances.length === 1 ? '' : 's'}`
    : v.values.length
      ? `${v.values.length} value${v.values.length === 1 ? '' : 's'}`
      : 'nothing yet'
  const empty = !v.classes.length && !v.instances.length && !v.values.length
  return (
    <Terminal title="objects" label={label} className="viz-objects">
      {v.notes.length > 0 && (
        <div className="obj-notes" aria-live="polite">
          {v.notes.map((n, k) => (
            <p key={k} className="obj-note">
              {n}
            </p>
          ))}
        </div>
      )}
      {empty && <p className="mem-empty">{'> no objects yet: a class line makes a class box'}</p>}
      {v.values.length > 0 && (
        <ul className="obj-values" aria-label="values">
          {v.values.map((x) => (
            <Value key={x.names[0]} v={x} />
          ))}
        </ul>
      )}
      {v.classes.length > 0 && (
        <div className="obj-section">
          <span className="box-label">classes</span>
          <ul className="obj-classes">
            {v.classes.map((c) => (
              <Class key={c.ref} c={c} />
            ))}
          </ul>
        </div>
      )}
      {v.instances.length > 0 && (
        <div className="obj-section">
          <span className="box-label">objects</span>
          <ul className="obj-insts">
            {v.instances.map((o) => (
              <Instance key={o.ref} o={o} />
            ))}
          </ul>
        </div>
      )}
      {v.lookups.length > 0 && (
        <div className="obj-section">
          <span className="box-label">lookup path</span>
          <ul className="obj-lookups">
            {v.lookups.map((l) => (
              <LookupRow key={l.code} l={l} />
            ))}
          </ul>
        </div>
      )}
    </Terminal>
  )
}
