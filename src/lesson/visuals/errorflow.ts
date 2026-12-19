import type { RunError } from '../../engine/grade.ts'
import type { TraceEvent, TraceStep } from '../../engine/types.ts'

// Unit 9: how an error moves through a program. Works out the
// try/except/else/finally blocks from the code, which parts ran on the latest
// pass through them, the path an error took (raised, frames left, caught or
// not), the annotated traceback, and the assert checklist. Pure functions,
// unit tested.

export type ClauseKind = 'try' | 'except' | 'else' | 'finally'

export interface TryClause {
  kind: ClauseKind
  line: number
  text: string
  /** First and last line of its body. */
  body: [number, number]
}

export interface TryBlock {
  line: number
  end: number
  clauses: TryClause[]
}

const indentOf = (s: string) => s.length - s.trimStart().length
const blank = (s: string) => s.trim() === '' || s.trimStart().startsWith('#')

/** Every try statement in the code, with its clauses in order. */
export function tryBlocks(code: string[]): TryBlock[] {
  const out: TryBlock[] = []
  code.forEach((raw, i) => {
    if (!/^try\s*:/.test(raw.trimStart())) return
    const ind = indentOf(raw)
    const clauses: TryClause[] = []
    let cur: TryClause = { kind: 'try', line: i + 1, text: raw.trim(), body: [i + 1, i + 1] }
    let seenBody = false
    const close = () => clauses.push(cur)
    // A body on the same line as its header (except E: pass).
    const sameLine = (s: string) => s.trim().replace(/#.*$/, '').trim().split(':').slice(1).join(':').trim() !== ''
    if (sameLine(raw)) seenBody = true
    let n = i + 2
    for (; n <= code.length; n++) {
      const s = code[n - 1]
      if (blank(s)) continue
      const d = indentOf(s)
      if (d > ind) {
        cur.body = seenBody ? [cur.body[0], n] : [n, n]
        seenBody = true
        continue
      }
      const t = s.trimStart()
      const m = d === ind ? t.match(/^(except\b|else\s*:|finally\s*:)/) : null
      if (!m) break
      close()
      const kind: ClauseKind = m[1].startsWith('except') ? 'except' : m[1].startsWith('else') ? 'else' : 'finally'
      cur = { kind, line: n, text: s.trim(), body: [n, n] }
      seenBody = sameLine(s)
    }
    close()
    const end = Math.max(...clauses.map((c) => c.body[1]))
    out.push({ line: i + 1, end, clauses })
  })
  return out
}

export type ClauseState = 'ran' | 'now' | 'nomatch' | 'skipped' | 'waiting'

export interface ClauseView extends TryClause {
  state: ClauseState
  /** try: the line that failed. */
  failedAt?: number
  /** except: it caught the error. */
  caught?: boolean
}

export type Hop =
  | { kind: 'raise'; line: number; func: string; type: string; message: string }
  | { kind: 'unwind'; line: number; func: string }
  | { kind: 'finally'; line: number }
  | { kind: 'exit'; line: number }
  | { kind: 'caught'; line: number; type: string }
  | { kind: 'uncaught' }

export interface Story {
  type: string
  message: string
  hops: Hop[]
  /** true: an except caught it. false: nobody did, the program stopped. null: still on its way. */
  caught: boolean | null
  /** Step the error was raised in (-1 when it was after the last step). */
  at: number
}

export interface FlowView {
  block: TryBlock | null
  clauses: ClauseView[]
  /** The try statement has finished (the program moved past it). */
  done: boolean
  story: Story | null
}

const depth = (s: TraceStep) => s.stack?.length ?? 0
const inBody = (c: TryClause, line: number) => line >= c.body[0] && line <= c.body[1]

function innermost(blocks: TryBlock[], line: number): TryBlock | null {
  let best: TryBlock | null = null
  for (const b of blocks) if (line >= b.line && line <= b.end && (!best || b.end - b.line < best.end - best.line)) best = b
  return best
}

/** The path the latest error took, from its raise to where it was caught. */
function storyFrom(evs: { ev: TraceEvent; at: number }[]): Story | null {
  let start = -1
  for (let i = evs.length - 1; i >= 0; i--) {
    if (evs[i].ev.kind === 'raise') {
      start = i
      break
    }
  }
  if (start < 0) return null
  const r = evs[start].ev as Extract<TraceEvent, { kind: 'raise' }>
  const hops: Hop[] = [{ kind: 'raise', line: r.line, func: r.func, type: r.type, message: r.message }]
  let caught: boolean | null = null
  for (const { ev } of evs.slice(start + 1)) {
    if (ev.kind === 'unwind') hops.push({ kind: 'unwind', line: ev.line, func: ev.func })
    else if (ev.kind === 'finally') hops.push({ kind: 'finally', line: ev.line })
    else if (ev.kind === 'exit') hops.push({ kind: 'exit', line: ev.line })
    else if (ev.kind === 'caught') {
      hops.push({ kind: 'caught', line: ev.line, type: ev.type })
      caught = true
      break
    }
  }
  return { type: r.type, message: r.message, hops, caught, at: evs[start].at }
}

/** The error flow at step `index`: the latest try statement's path and the latest error's journey. */
export function errorFlowAt(trace: TraceStep[], index: number, code: string[], error?: RunError | null): FlowView {
  const blocks = tryBlocks(code)
  const empty: FlowView = { block: null, clauses: [], done: false, story: null }
  const last = trace.length - 1
  const at = Math.min(index, last)
  const atEnd = at >= 0 && at === last
  // Events up to here, with the step they belong to; after the last step, the error's own.
  const evs: { ev: TraceEvent; at: number }[] = []
  for (let i = 0; i <= at; i++) for (const ev of trace[i].events ?? []) evs.push({ ev, at: i })
  if (atEnd && error?.events) for (const ev of error.events) evs.push({ ev, at: -1 })

  let story = storyFrom(evs)
  if (story && story.caught === null && atEnd && error) {
    story = { ...story, caught: false, hops: [...story.hops, { kind: 'uncaught' }] }
  }
  if (at < 0) return { ...empty, block: blocks[0] ?? null, clauses: (blocks[0]?.clauses ?? []).map((c) => ({ ...c, state: 'waiting' })) }

  // The latest step inside a try statement, at the depth of that try's frame.
  let j = -1
  let block: TryBlock | null = null
  for (let i = at; i >= 0; i--) {
    const b = innermost(blocks, trace[i].line)
    if (b) {
      j = i
      block = b
      break
    }
  }
  if (!block || j < 0) {
    // No try ran yet: show the first one waiting (if any), and the error story.
    const b = blocks[0] ?? null
    return { block: b, clauses: (b?.clauses ?? []).map((c) => ({ ...c, state: 'waiting' })), done: false, story }
  }
  const base = depth(trace[j])
  const inSpan = (s: TraceStep) => depth(s) === base && s.line >= block!.line && s.line <= block!.end
  // Walk back to where this pass through the try statement started.
  let k = j
  for (let i = j - 1; i >= 0; i--) {
    const d = depth(trace[i])
    if (d > base) continue
    if (d < base || !inSpan(trace[i])) break
    k = i
  }
  // Finished if a later step at the same depth (or a shallower one) is outside it.
  let done = false
  for (let i = j + 1; i <= at; i++) {
    if (depth(trace[i]) <= base) {
      done = true
      break
    }
  }
  if (!done && atEnd && error) done = true
  const pass = trace.slice(k, j + 1).filter((s) => depth(s) === base)
  const nowLine = done ? null : trace[j].line
  const ran = (c: TryClause) => pass.some((s) => inBody(c, s.line) && !(c.kind === 'except' && s.line === c.line && c.body[0] !== c.line))
  const head = (c: TryClause) => pass.some((s) => s.line === c.line)
  // The error story belongs to this pass only if it was raised during it.
  if (story && story.at >= 0 && story.at < k) story = null
  const failStep = trace.slice(k, j + 1).find((s) => depth(s) === base && (s.events ?? []).some((e) => e.kind === 'raise' || e.kind === 'unwind'))
  const caughtLine = story?.hops.find((h): h is Extract<Hop, { kind: 'caught' }> => h.kind === 'caught')?.line

  const clauses: ClauseView[] = block.clauses.map((c, ci) => {
    const later = block!.clauses.slice(ci + 1).some((o) => ran(o) || head(o))
    const holdsNow = nowLine !== null && (inBody(c, nowLine) || nowLine === c.line)
    let state: ClauseState
    if (holdsNow) state = 'now'
    else if (ran(c)) state = 'ran'
    else if (c.kind === 'except' && head(c)) state = 'nomatch'
    else if (done || later || (c.kind === 'else' && !!failStep)) state = 'skipped'
    else state = 'waiting'
    const view: ClauseView = { ...c, state }
    if (c.kind === 'try' && failStep && inBody(c, failStep.line)) view.failedAt = failStep.line
    if (c.kind === 'except' && caughtLine === c.line) view.caught = true
    return view
  })
  return { block, clauses, done, story }
}

/** One line of the annotated traceback. */
export interface TbLine {
  kind: 'head' | 'file' | 'code' | 'error'
  text: string
  /** file lines: the call that failed (the last one) or one on the way to it. */
  role?: 'where' | 'path'
  line?: number
}

/** The traceback Python prints for an error that stopped the program. */
export function tracebackLines(error: RunError, code: string[], file: string): TbLine[] {
  const frames = error.tb?.length ? error.tb : error.line ? [{ line: error.line, func: '<module>' }] : []
  const out: TbLine[] = [{ kind: 'head', text: 'Traceback (most recent call last):' }]
  frames.forEach((f, i) => {
    out.push({ kind: 'file', text: `  File "${file}", line ${f.line}, in ${f.func}`, role: i === frames.length - 1 ? 'where' : 'path', line: f.line })
    const src = code[f.line - 1]
    if (src !== undefined && src.trim()) out.push({ kind: 'code', text: `    ${src.trim()}`, line: f.line })
  })
  out.push({ kind: 'error', text: error.message })
  return out
}

/** The type and the message of an error line like "ValueError: no negatives". */
export function splitMessage(message: string): { type: string; text: string } {
  const at = message.indexOf(':')
  if (at < 0) return { type: message.trim(), text: '' }
  return { type: message.slice(0, at).trim(), text: message.slice(at + 1).trim() }
}

// ---------------------------------------------------------------- tests checklist

export interface CheckRow {
  line: number
  /** The assert line without "assert" and its message. */
  test: string
  state: 'pass' | 'fail' | 'waiting' | 'never'
  /** The values compared, e.g. "4 == 5", and the result. */
  compared?: string
  result?: string
  /** The assert message, when it failed. */
  message?: string
  /** It was checked at the current step. */
  fresh?: boolean
}

const ASSERT = /^assert\s+(.*)$/

/** The test of an assert line, without its message (the part after the top-level comma). */
export function assertTest(line: string): string | null {
  const m = line.trim().match(ASSERT)
  if (!m) return null
  const body = m[1]
  let depthB = 0
  let quote: string | null = null
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (quote) {
      if (ch === '\\') i++
      else if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") quote = ch
    else if ('([{'.includes(ch)) depthB++
    else if (')]}'.includes(ch)) depthB--
    else if (ch === ',' && depthB === 0) return body.slice(0, i).trim()
  }
  return body.replace(/\s*#.*$/, '').trim()
}

function compared(ev: TraceEvent | undefined): { compared?: string; result?: string } {
  if (!ev || ev.kind !== 'expr' || ev.steps.length < 2) return {}
  const strip = (t: string) => t.replace(/^assert\s+/, '')
  const lastStep = ev.steps[ev.steps.length - 1]
  return { compared: strip(ev.steps[ev.steps.length - 2].text), result: lastStep.value ?? strip(lastStep.text) }
}

/** The assert checklist at step `index`: one row per check that ran, then the ones still to come. */
export function checksAt(trace: TraceStep[], index: number, code: string[], error?: RunError | null): CheckRow[] {
  const at = Math.min(index, trace.length - 1)
  const atEnd = trace.length > 0 && at === trace.length - 1
  const rows: CheckRow[] = []
  const tests = new Map<number, string>()
  code.forEach((l, i) => {
    const t = assertTest(l)
    if (t !== null) tests.set(i + 1, t)
  })
  const seen = new Set<number>()
  for (let i = 0; i <= at; i++) {
    const s = trace[i]
    const evs = s.events ?? []
    // A failed assert that was caught: its raise is in this step.
    for (const e of evs) {
      if (e.kind === 'raise' && e.type === 'AssertionError' && tests.has(e.line)) {
        seen.add(e.line)
        const ex = evs.find((x) => x.kind === 'expr' && x.line === e.line)
        rows.push({ line: e.line, test: tests.get(e.line)!, state: 'fail', message: splitMessage(e.message).text, ...compared(ex), fresh: i === at })
      }
    }
    if (tests.has(s.line) && !evs.some((e) => e.kind === 'raise' && e.line === s.line)) {
      seen.add(s.line)
      const ex = evs.find((x) => x.kind === 'expr' && x.line === s.line)
      rows.push({ line: s.line, test: tests.get(s.line)!, state: 'pass', ...compared(ex), fresh: i === at })
    }
  }
  const failed = atEnd && error?.type === 'AssertionError' && error.line !== null && tests.has(error.line) ? error.line : null
  if (failed !== null) {
    seen.add(failed)
    const ex = error?.events?.find((x) => x.kind === 'expr' && x.line === failed)
    rows.push({ line: failed, test: tests.get(failed)!, state: 'fail', message: splitMessage(error!.message).text, ...compared(ex), fresh: true })
  }
  const stopped = atEnd && !!error
  for (const [line, test] of tests) {
    if (!seen.has(line)) rows.push({ line, test, state: stopped ? 'never' : 'waiting' })
  }
  return rows
}
