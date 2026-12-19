import type { ReactNode } from 'react'
import { Terminal } from '../../design/Terminal.tsx'
import type { TraceStep } from '../../engine/types.ts'
import { filesAt, type FileView, type Handle, type LineView, type PathView } from './files.ts'
import { useHoverProps } from './hover.ts'

// Unit 10 panel: the virtual folder. The logic lives in files.ts.

const MODE_WORDS: Record<string, string> = { r: 'read', w: 'write', a: 'append' }

function modeWord(mode: string): string {
  const base = mode.replace(/[bt+]/g, '')
  return (MODE_WORDS[base] ?? mode) + (mode.includes('+') ? ' and read' : '')
}

function HandleName({ name }: { name: string }) {
  const hover = useHoverProps(name)
  return (
    <code className="file-var" {...hover}>
      {name}
    </code>
  )
}

function Light({ handle }: { handle?: Handle }) {
  if (!handle) return <span className="file-light none">not open</span>
  return (
    <>
      <span className={`file-light ${handle.closed ? 'closed' : 'open'}`}>
        <span className="file-dot" aria-hidden />
        {handle.closed ? 'closed' : 'open'}
      </span>
      <span className="file-mode" title={`mode "${handle.mode}": ${modeWord(handle.mode)}`}>
        {handle.mode}
      </span>
      {handle.names.map((n) => (
        <HandleName key={n} name={n} />
      ))}
    </>
  )
}

function Line({ line, n }: { line: LineView; n: number }) {
  const parts: ReactNode[] = []
  let at = 0
  const caret = <span key="caret" className="file-caret" aria-label="read cursor" />
  line.segments.forEach((s, k) => {
    if (line.cursor !== undefined && line.cursor === at) parts.push(caret)
    parts.push(
      <span key={k} className={`fseg ${s.kind}${s.nl ? ' nl' : ''}${s.unsaved ? ' unsaved' : ''}`}>
        {s.nl ? '↵' : s.text}
      </span>,
    )
    at += s.text.length
  })
  if (line.cursor !== undefined && line.cursor === at) parts.push(caret)
  const read = line.segments.length > 0 && line.segments.every((s) => s.kind === 'read' || s.kind === 'justread')
  const just = line.segments.some((s) => s.kind === 'justread')
  return (
    <li className={`file-line${read ? ' read' : ''}${just ? ' justread' : ''}${line.cursor !== undefined ? ' at' : ''}`}>
      <span className="file-ln">{n}</span>
      <span className="file-text">{parts.length ? parts : <span className="fseg empty"> </span>}</span>
    </li>
  )
}

function fileNote(f: FileView): string | null {
  if (f.isNew && f.text === '') return 'new, empty file'
  if (f.isNew) return 'new file'
  if (f.wiped && f.text === '') return f.handle?.mode.startsWith('w') ? '"w" emptied it' : 'emptied'
  if (f.wiped) return 'replaced'
  if (f.fresh) return `+ ${f.fresh.length} character${f.fresh.length === 1 ? '' : 's'} written`
  return null
}

function cursorNote(f: FileView): string | null {
  if (!f.handle || f.handle.closed || f.handle.read === undefined) return null
  if (f.atEnd) return f.text === '' ? 'cursor at the end: the file is empty' : 'cursor at the end: nothing left to read'
  const k = f.lines.findIndex((l) => l.cursor !== undefined)
  if (k < 0) return null
  return f.lines[k].cursor ? `cursor inside line ${k + 1}` : `next read starts at line ${k + 1}`
}

function FileCard({ f }: { f: FileView }) {
  const note = fileNote(f)
  const cur = cursorNote(f)
  return (
    <li className={`file-card${f.changed ? ' changed' : ''}${f.pointed ? ' pointed' : ''}${f.handle && !f.handle.closed ? ' is-open' : ''}`} style={{ marginLeft: f.depth * 16 }}>
      <div className="file-head">
        <span className="file-name">{f.name}</span>
        <Light handle={f.handle} />
        {note && <span className={`file-note${f.wiped ? ' bad' : ''}`}>{note}</span>}
      </div>
      {f.lines.length === 0 ? (
        <p className="file-empty">(empty)</p>
      ) : (
        <ol className="file-lines">
          {f.lines.map((l, k) => (
            <Line key={k} line={l} n={k + 1} />
          ))}
        </ol>
      )}
      {cur && <p className="file-cursor-note">{cur}</p>}
      {f.handle && !f.handle.closed && f.handle.unsaved ? <p className="file-cursor-note unsaved">{'dashed text: written, but kept in memory until the file is closed'}</p> : null}
    </li>
  )
}

function PathRow({ p }: { p: PathView }) {
  const hover = useHoverProps(p.name)
  const where = p.target === 'file' ? 'a file' : p.target === 'folder' ? 'a folder' : 'nothing there yet'
  return (
    <li className={`path-row${p.changed ? ' changed' : ''}`} {...hover}>
      <code className="path-name">{p.name}</code>
      <span className="path-parts">
        {p.parts.length === 0 && <span className="path-part">.</span>}
        {p.parts.map((part, k) => (
          <span key={k} className={`path-part${k === p.parts.length - 1 && p.changed ? ' fresh' : ''}`}>
            {k > 0 && <span className="path-slash">/</span>}
            {part}
          </span>
        ))}
      </span>
      <span className={`path-target ${p.target}`}>{`→ ${where}`}</span>
    </li>
  )
}

/** The virtual folder: files, what was read and written, open or closed. */
export function FilesPanel({ trace, index, seed }: { trace: TraceStep[]; index: number; seed?: Record<string, string> }) {
  const v = filesAt(trace, index, seed)
  const label = `${v.count} file${v.count === 1 ? '' : 's'}${v.open ? `, ${v.open} open` : ''}`
  return (
    <Terminal title="files" label={label} className="viz-files">
      {v.paths.length > 0 && (
        <ul className="path-rows" aria-label="paths in memory">
          {v.paths.map((p) => (
            <PathRow key={p.name} p={p} />
          ))}
        </ul>
      )}
      {v.entries.length === 0 ? (
        <p className="mem-empty">{'> the folder is empty'}</p>
      ) : (
        <ul className="file-tree">
          {v.entries.map((e) =>
            e.kind === 'folder' ? (
              <li key={`d:${e.path}`} className={`folder-row${e.pointed ? ' pointed' : ''}`} style={{ marginLeft: e.depth * 16 }}>
                <span className="folder-icon" aria-hidden>
                  ▾
                </span>
                {e.name}/
              </li>
            ) : (
              <FileCard key={`f:${e.path}`} f={e} />
            ),
          )}
        </ul>
      )}
    </Terminal>
  )
}
