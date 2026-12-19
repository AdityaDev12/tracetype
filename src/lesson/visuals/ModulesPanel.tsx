import type { ReactNode } from 'react'
import { CodeLine } from '../../components/CodeLine.tsx'
import { Terminal } from '../../design/Terminal.tsx'
import type { TraceStep } from '../../engine/types.ts'
import { useHoverProps } from './hover.ts'
import { modulesAt, type CopiedName, type ModuleBox, type ModuleName } from './modules.ts'

// Unit 11 panel: module boxes. The logic lives in modules.ts.

const SOURCE_WORDS: Record<ModuleBox['source'], string> = {
  python: 'comes with Python',
  yours: 'your file',
  package: 'installed package',
}

function ProgramName({ name, children }: { name: string; children: ReactNode }) {
  const hover = useHoverProps(name)
  return (
    <li className="mod-prog-row" {...hover}>
      <code className="mod-prog-name">{name}</code>
      {children}
    </li>
  )
}

function NameChip({ n }: { n: ModuleName }) {
  return (
    <li className={`mod-chip${n.used ? ' used' : ''}${n.copiedTo.length ? ' copied' : ''}`}>
      <code>{n.name}</code>
      {n.copiedTo.length > 0 && <span className="mod-chip-to">{`→ ${n.copiedTo.join(', ')}`}</span>}
    </li>
  )
}

function NameRow({ n }: { n: ModuleName }) {
  return (
    <li className={`mod-attr${n.used ? ' used' : ''}${n.copiedTo.length ? ' copied' : ''}`}>
      <code className="mod-attr-name">{n.name}</code>
      <span className="mod-attr-eq">=</span>
      <code className="mod-attr-value">{n.value?.repr ?? ''}</code>
      {n.copiedTo.length > 0 && <span className="mod-chip-to">{`copied → ${n.copiedTo.join(', ')}`}</span>}
    </li>
  )
}

function Box({ b }: { b: ModuleBox }) {
  const badge = b.source === 'yours' ? `${SOURCE_WORDS.yours} ${b.file ?? ''}` : SOURCE_WORDS[b.source]
  return (
    <li className={`mod-box ${b.source}${b.fresh ? ' fresh' : ''}${b.reused ? ' reused' : ''}${b.listed ? ' listed' : ''}`} data-module={b.name}>
      <div className="mod-head">
        <span className="mod-name">{b.name}</span>
        <span className={`mod-source ${b.source}`}>{badge}</span>
        <span className="mod-when">
          {b.fresh ? `loaded now (line ${b.loadedAt})` : b.reused ? `reused: loaded at line ${b.loadedAt}` : `loaded at line ${b.loadedAt}`}
        </span>
      </div>
      {b.source === 'yours' && b.text !== undefined && (
        <div className="mod-file">
          <div className="mod-tab" aria-label={`the file ${b.file}`}>
            {b.file}
          </div>
          <ol className="mod-src">
            {b.text.replace(/\n$/, '').split('\n').map((l, k) => (
              <li key={k}>
                <span className="mod-ln">{k + 1}</span>
                <span className="mod-code">
                  <CodeLine code={l} />
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {b.listed && (
        <p className="mod-listed">{`dir(${b.boundTo[0]}) lists the names in this box: ${b.names.length + b.more} that do not start with _, plus Python's own __ names`}</p>
      )}
      {b.modname && (
        <p className="mod-dunder">
          inside it, <code>__name__</code> is <code>{`'${b.modname}'`}</code>
        </p>
      )}
      {b.source === 'yours' ? (
        b.names.length ? (
          <ul className="mod-attrs" aria-label={`names in ${b.name}`}>
            {b.names.map((n) => (
              <NameRow key={n.name} n={n} />
            ))}
          </ul>
        ) : (
          <p className="mod-empty">no names yet</p>
        )
      ) : (
        <ul className="mod-chips" aria-label={`names in ${b.name}`}>
          {b.names.map((n) => (
            <NameChip key={n.name} n={n} />
          ))}
          {b.more > 0 && <li className="mod-more">{`+ ${b.more} more`}</li>}
        </ul>
      )}
    </li>
  )
}

function CopiedRow({ c }: { c: CopiedName }) {
  return (
    <ProgramName name={c.name}>
      <span className={`mod-arrow copied${c.fresh ? ' fresh' : ''}`}>{`copied from ${c.module}.${c.original}`}</span>
      {c.value && <code className="mod-prog-value">{c.value.repr}</code>}
    </ProgramName>
  )
}

/** Module boxes, the names in your program that point at them or were copied out of them. */
export function ModulesPanel({ trace, index, code, seed }: { trace: TraceStep[]; index: number; code: string[]; seed?: Record<string, string> }) {
  const v = modulesAt(trace, index, code, seed)
  const label = v.boxes.length ? `${v.boxes.length} module${v.boxes.length === 1 ? '' : 's'} loaded` : 'nothing imported yet'
  const bound = v.boxes.flatMap((b) => b.boundTo.map((name) => ({ name, b })))
  return (
    <Terminal title="modules" label={label} className="viz-modules">
      {v.notes.length > 0 && (
        <div className="mod-notes" aria-live="polite">
          {v.notes.map((n, k) => (
            <p key={k} className="mod-note">
              {n}
            </p>
          ))}
        </div>
      )}
      {v.boxes.length === 0 ? (
        <p className="mem-empty">{'> no modules yet: an import line makes a module box'}</p>
      ) : (
        <ul className="mod-boxes">
          {v.boxes.map((b) => (
            <Box key={b.ref} b={b} />
          ))}
        </ul>
      )}
      {(bound.length > 0 || v.copied.length > 0) && (
        <div className="mod-prog">
          <span className="box-label">your program</span>
          <ul className="mod-prog-rows">
            {bound.map(({ name, b }) => (
              <ProgramName key={`m:${name}`} name={name}>
                <span className={`mod-arrow${b.fresh || b.reused ? ' fresh' : ''}`}>{`→ the ${b.name} module`}</span>
              </ProgramName>
            ))}
            {v.copied.map((c) => (
              <CopiedRow key={`c:${c.name}`} c={c} />
            ))}
          </ul>
        </div>
      )}
    </Terminal>
  )
}
