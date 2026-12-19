import type { HeapObject, StackFrame, TraceStep, VarValue } from '../../engine/types.ts'

// The files panel (Unit 10): the virtual folder as a tree, each file's text
// with the read cursor and the text just written, the open or closed light and
// the mode badge of the file object that points at it, and Path values built
// piece by piece. Everything comes from the trace: step.files (the folder,
// only on steps where it changed) and the file objects in step.heap
// (name, mode, closed and "read", the characters read so far).

type FileObject = Extract<HeapObject, { kind: 'file' }>

/** A run of characters in one line, drawn with one style. */
export interface Segment {
  text: string
  /** read: read before this step; justread: read by this step; fresh: written by this step. */
  kind: 'plain' | 'read' | 'justread' | 'fresh'
  /** The segment is the line's newline character. */
  nl?: boolean
  /** Written, but still waiting in memory: close() saves it. */
  unsaved?: boolean
}

export interface LineView {
  segments: Segment[]
  /** The read cursor is at the start of this line, or after `at` characters of it. */
  cursor?: number
}

export interface Handle {
  ref: string
  /** Names (variables) that point at the file object. */
  names: string[]
  mode: string
  closed: boolean
  /** Characters read so far, for a file opened for reading. */
  read?: number
  /** Characters written but not saved yet. */
  unsaved?: number
}

export interface FileView {
  path: string
  /** Folder depth, for the tree. */
  depth: number
  name: string
  text: string
  lines: LineView[]
  /** The file did not exist before this step. */
  isNew: boolean
  /** The text changed at this step. */
  changed: boolean
  /** It had text before this step, and that text is gone (mode "w" starts empty). */
  wiped: boolean
  /** Text added at the end by this step. */
  fresh: string
  handle?: Handle
  /** Read cursor at the end of the text. */
  atEnd?: boolean
  /** A Path value points at it. */
  pointed: boolean
}

export interface FolderView {
  path: string
  depth: number
  name: string
  pointed: boolean
}

export interface PathView {
  name: string
  path: string
  parts: string[]
  /** What is at that path in the virtual folder. */
  target: 'file' | 'folder' | 'missing'
  /** The value is new or changed at this step. */
  changed: boolean
}

export interface FilesView {
  /** Folders and files in tree order (a folder, then what is inside it). */
  entries: ({ kind: 'folder' } & FolderView | { kind: 'file' } & FileView)[]
  paths: PathView[]
  count: number
  /** Files open right now. */
  open: number
}

/** The folder after step `index` (seed before the first step). */
export function folderAt(trace: TraceStep[], index: number, seed?: Record<string, string>): Record<string, string> {
  for (let i = Math.min(index, trace.length - 1); i >= 0; i--) {
    if (trace[i].files) return trace[i].files!
  }
  if (seed) return seed
  // Nothing ran yet and no seed given: the first step's folder is the closest.
  return index < 0 ? (trace.find((s) => s.files)?.files ?? {}) : {}
}

/** "./notes.txt" and "notes.txt" are the same file. */
export function normPath(p: string): string {
  let s = p.replace(/\\/g, '/')
  while (s.startsWith('./')) s = s.slice(2)
  return s.replace(/\/+/g, '/').replace(/\/$/, '')
}

/** The text inside PosixPath('data/a.csv'), or null when the value is not a path. */
export function pathText(v: VarValue): string | null {
  if (!/Path$/.test(v.type)) return null
  const m = /^\w*Path\((['"])(.*)\1\)$/.exec(v.repr)
  return m ? m[2] : null
}

function allNames(step: TraceStep | undefined): [string, VarValue][] {
  if (!step) return []
  const out: [string, VarValue][] = Object.entries(step.vars)
  const frames: StackFrame[] = step.stack ?? []
  for (const f of frames) out.push(...Object.entries(f.locals))
  if (!frames.length && step.locals) out.push(...Object.entries(step.locals))
  return out
}

function idNumber(ref: string): number {
  return Number(ref.replace(/\D/g, '')) || 0
}

/** The file objects in a step, by the path they point at. An open one wins,
 * then the newest. */
export function handlesAt(step: TraceStep | undefined): Map<string, Handle> {
  const out = new Map<string, Handle>()
  if (!step?.heap) return out
  const names = allNames(step)
  const entries = Object.entries(step.heap).filter((e): e is [string, FileObject] => e[1].kind === 'file')
  entries.sort((a, b) => idNumber(a[0]) - idNumber(b[0]))
  for (const [ref, o] of entries) {
    const path = normPath(o.name)
    const h: Handle = {
      ref,
      names: [...new Set(names.filter(([, v]) => v.ref === ref).map(([n]) => n))],
      mode: o.mode,
      closed: o.closed,
      read: o.read,
      unsaved: o.unsaved,
    }
    const old = out.get(path)
    if (!old || !h.closed || old.closed) out.set(path, h)
  }
  return out
}

/** Split text into lines, each keeping its newline. */
function splitKeep(text: string): string[] {
  const out: string[] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\n') {
      out.push(text.slice(start, i + 1))
      start = i + 1
    }
  }
  if (start < text.length) out.push(text.slice(start))
  return out
}

/** Draw a file's text as lines of segments: what was read before, what this
 * step read, what this step wrote, and where the read cursor is. */
export function fileLines(text: string, opts: { before?: number; cursor?: number; freshFrom?: number; unsavedFrom?: number } = {}): LineView[] {
  const { before, cursor, freshFrom, unsavedFrom } = opts
  const kindAt = (i: number): Segment['kind'] => {
    if (freshFrom !== undefined && i >= freshFrom) return 'fresh'
    if (cursor !== undefined && i < cursor) return before !== undefined && i >= before ? 'justread' : 'read'
    return 'plain'
  }
  const lines: LineView[] = []
  let offset = 0
  for (const raw of splitKeep(text)) {
    const segments: Segment[] = []
    for (let k = 0; k < raw.length; k++) {
      const nl = raw[k] === '\n'
      const kind = kindAt(offset + k)
      const unsaved = unsavedFrom !== undefined && offset + k >= unsavedFrom
      const last = segments[segments.length - 1]
      if (!nl && last && !last.nl && last.kind === kind && !!last.unsaved === unsaved) last.text += raw[k]
      else {
        const seg: Segment = nl ? { text: '\n', kind, nl: true } : { text: raw[k], kind }
        if (unsaved) seg.unsaved = true
        segments.push(seg)
      }
    }
    const line: LineView = { segments }
    if (cursor !== undefined && cursor >= offset && cursor < offset + raw.length) line.cursor = cursor - offset
    lines.push(line)
    offset += raw.length
  }
  // The cursor after the last newline sits on a new, empty line (the end of the file).
  if (cursor !== undefined && cursor >= text.length && (text === '' || text.endsWith('\n'))) lines.push({ segments: [], cursor: 0 })
  else if (cursor !== undefined && cursor >= text.length && lines.length) lines[lines.length - 1].cursor = lines[lines.length - 1].segments.reduce((n, s) => n + s.text.length, 0)
  return lines
}

/** Everything the files panel draws after step `index`. */
export function filesAt(trace: TraceStep[], index: number, seed?: Record<string, string>): FilesView {
  const i = Math.min(index, trace.length - 1)
  const now = folderAt(trace, i, seed)
  const before = i >= 0 ? folderAt(trace, i - 1, seed) : now
  const step = i >= 0 ? trace[i] : undefined
  const prevStep = i > 0 ? trace[i - 1] : undefined
  const handles = handlesAt(step)
  const prevHandles = handlesAt(prevStep)

  // Path values in memory, and what they point at.
  const prevPaths = new Map(allNames(prevStep).map(([n, v]) => [n, v.repr]))
  const folders = new Set<string>()
  for (const p of Object.keys(now)) {
    const parts = normPath(p).split('/')
    for (let k = 1; k < parts.length; k++) folders.add(parts.slice(0, k).join('/'))
  }
  const paths: PathView[] = []
  const seen = new Set<string>()
  for (const [name, v] of allNames(step)) {
    const text = pathText(v)
    if (text === null || seen.has(name)) continue
    seen.add(name)
    const path = normPath(text === '.' ? '' : text)
    const target = path in now || Object.keys(now).some((k) => normPath(k) === path) ? 'file' : path === '' || folders.has(path) ? 'folder' : 'missing'
    paths.push({ name, path: text, parts: text.split('/').filter((s) => s !== ''), target, changed: prevPaths.get(name) !== v.repr })
  }
  const pointed = new Set(paths.filter((p) => p.target !== 'missing').map((p) => normPath(p.path)))

  const files: FileView[] = Object.keys(now)
    .sort()
    .map((key) => {
      const path = normPath(key)
      const text = now[key]
      const old = before[key]
      const isNew = i >= 0 && old === undefined
      const changed = i >= 0 && old !== text
      const grew = old !== undefined && text.startsWith(old) && text.length > old.length
      const wiped = old !== undefined && old !== '' && !text.startsWith(old)
      const fresh = !changed ? '' : grew ? text.slice(old!.length) : isNew || wiped ? text : ''
      const handle = handles.get(path)
      let cursor: number | undefined
      let prevRead: number | undefined
      if (handle && handle.read !== undefined && !handle.closed) {
        cursor = handle.read
        const ph = prevHandles.get(path)
        prevRead = ph && ph.ref === handle.ref && ph.read !== undefined ? ph.read : 0
      }
      const waiting = handle && !handle.closed && handle.unsaved ? Math.min(handle.unsaved, text.length) : 0
      const lines = fileLines(text, { cursor, before: prevRead, freshFrom: fresh ? text.length - fresh.length : undefined, unsavedFrom: waiting ? text.length - waiting : undefined })
      const parts = path.split('/')
      return {
        path,
        depth: parts.length - 1,
        name: parts[parts.length - 1],
        text,
        lines,
        isNew,
        changed,
        wiped,
        fresh,
        handle,
        atEnd: cursor !== undefined ? cursor >= text.length : undefined,
        pointed: pointed.has(path),
      }
    })

  // Tree order: each folder just before the files inside it.
  const entries: FilesView['entries'] = []
  const shown = new Set<string>()
  for (const f of files) {
    const parts = f.path.split('/')
    for (let k = 1; k < parts.length; k++) {
      const folder = parts.slice(0, k).join('/')
      if (shown.has(folder)) continue
      shown.add(folder)
      entries.push({ kind: 'folder', path: folder, depth: k - 1, name: parts[k - 1], pointed: pointed.has(folder) })
    }
    entries.push({ kind: 'file', ...f })
  }
  const open = [...handles.values()].filter((h) => !h.closed).length
  return { entries, paths, count: files.length, open }
}

/** Lines of `with ...:` blocks: the with line and the lines of its body. */
export function withBlocks(code: string[]): { line: number; end: number }[] {
  const out: { line: number; end: number }[] = []
  const indent = (s: string) => s.length - s.trimStart().length
  code.forEach((raw, k) => {
    const s = raw.trim()
    if (!/^(async\s+)?with\b.*:\s*(#.*)?$/.test(s)) return
    const base = indent(raw)
    let end = k + 1
    for (let j = k + 1; j < code.length; j++) {
      if (code[j].trim() === '' || code[j].trim().startsWith('#')) continue
      if (indent(code[j]) <= base) break
      end = j + 1
    }
    if (end > k + 1) out.push({ line: k + 1, end })
  })
  return out
}

/** A file object's repr is long; memory boxes show the part that matters
 * (the full repr goes in the title). */
export function shortRepr(repr: string): string {
  const m = /^<_io\.TextIOWrapper (name=.* mode='[^']*') encoding='[^']*'>$/.exec(repr)
  return m ? `<file ${m[1]}>` : repr
}
