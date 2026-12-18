import type { HeapObject, PipeEvent, PipeItemEvent, TraceEvent, TraceStep } from '../../engine/types.ts'

// Unit 8: the pipeline. Items from a source go through a filter gate and a
// transform into the result (comprehensions, map, filter), or get a key and
// are put in a new order (sorted, min, max with a key). Generators show as a
// conveyor: each next() makes one value, and the frame waits "paused at line
// N" in between. Built from the pipe, pipeitem and piperesult events the
// runtime records with the pipes option, and from yield events. Pure
// functions, unit tested.

type ResultEvent = Extract<TraceEvent, { kind: 'piperesult' }>
type GeneratorObject = Extract<HeapObject, { kind: 'generator' }>

export interface PipeRow {
  n: number
  item: string
  /** The filter said keep (true) or drop (false). Absent with no filter. */
  ok?: boolean
  out?: string
  outKey?: string
  key?: string
  /** Went through on this step. */
  fresh: boolean
}

export interface PipeView {
  id: string
  line: number
  form: PipeEvent['form']
  source: string
  /** The source's value, when it is a plain container. */
  value?: string
  var?: string
  tests: string[]
  out?: string
  key?: string
  reverse?: string
  func?: string
  by?: string
  rows: PipeRow[]
  result?: { value: string; order?: number[]; pick?: number; fresh: boolean; more?: number }
  /** Something happened to it on this step. */
  current: boolean
  /** A pipe that makes items only when asked (generator expression, map, filter). */
  lazy: boolean
}

export interface GenValue {
  value: string
  fresh: boolean
}

export interface GenView {
  /** The name it is stored in. */
  name: string
  func: string
  state: GeneratorObject['state']
  line: number | null
  /** Values it has handed out so far, oldest first. */
  values: GenValue[]
  /** It ran on this step (started or resumed). */
  ran: boolean
  /** The main program line that asked it for a value on this step. */
  askedAt: number | null
}

const LAZY = new Set<PipeEvent['form']>(['gen', 'map', 'filter'])

/** Plain words for a row's gate and result (shared by the panel and tests). */
export function rowWords(p: PipeView, r: PipeRow): string {
  if (p.form === 'sorted' || p.form === 'min' || p.form === 'max') return r.key ?? '...'
  if (r.ok === false) return 'dropped'
  if (p.form === 'filter') return r.ok ? r.item : '...'
  if (p.form === 'dict') return r.out === undefined ? '...' : `${r.outKey}: ${r.out}`
  return r.out === undefined ? '...' : r.out
}

/** Every pipe that started at or before this step, with its rows so far. */
export function pipesUpTo(trace: TraceStep[], index: number): PipeView[] {
  const pipes = new Map<string, PipeView>()
  const last = Math.min(index, trace.length - 1)
  for (let i = 0; i <= last; i++) {
    const fresh = i === last
    for (const e of trace[i].events ?? []) {
      if (e.kind === 'pipe') {
        pipes.set(e.id, {
          id: e.id,
          line: e.line,
          form: e.form,
          source: e.source,
          value: e.value,
          var: e.var,
          tests: e.tests ?? [],
          out: e.out,
          key: e.key,
          reverse: e.reverse,
          func: e.func,
          by: e.by,
          rows: [],
          current: fresh,
          lazy: LAZY.has(e.form),
        })
      } else if (e.kind === 'pipeitem') {
        const p = pipes.get(e.id)
        if (!p) continue
        const r = e as PipeItemEvent
        p.rows.push({ n: r.n, item: r.item, ok: r.ok, out: r.out, outKey: r.outKey, key: r.key, fresh })
        if (fresh) p.current = true
      } else if (e.kind === 'piperesult') {
        const p = pipes.get(e.id)
        if (!p) continue
        const r = e as ResultEvent
        p.result = { value: r.value, order: r.order, pick: r.pick, more: r.more, fresh }
        if (fresh) p.current = true
      }
    }
  }
  return [...pipes.values()]
}

/** The pipes to draw: the ones busy on this step, or else the latest one. */
export function pipelineAt(trace: TraceStep[], index: number): PipeView[] {
  if (index < 0 || !trace.length) return []
  const all = pipesUpTo(trace, index)
  const busy = all.filter((p) => p.current)
  if (busy.length) return busy.slice(-3)
  // The latest to have done anything: a lazy map waiting to be asked counts too.
  return all.length ? [all[all.length - 1]] : []
}

/** Generators stored in names, with what each has handed out so far. */
export function generatorsAt(trace: TraceStep[], index: number): GenView[] {
  if (index < 0 || !trace.length) return []
  const last = Math.min(index, trace.length - 1)
  const step = trace[last]
  const out: GenView[] = []
  const seen = new Set<string>()
  const scopes = [step.vars, ...(step.stack ?? []).map((f) => f.locals)]
  for (const names of scopes) {
    for (const [name, v] of Object.entries(names)) {
      const obj = v.ref ? step.heap?.[v.ref] : undefined
      if (!obj || obj.kind !== 'generator' || seen.has(v.ref!)) continue
      seen.add(v.ref!)
      const values: GenValue[] = []
      let ran = false
      for (let i = 0; i <= last; i++) {
        for (const e of trace[i].events ?? []) {
          if ((e.kind === 'call' || e.kind === 'resume' || e.kind === 'yield') && e.gen === v.ref) {
            if (e.kind === 'yield') values.push({ value: e.value.repr, fresh: i === last })
            if (i === last) ran = true
          }
        }
      }
      // On its own steps it is still running: a yield on this step means it
      // hands the value back and pauses on that line.
      let { state, line } = obj
      if (state === 'running') {
        line = step.line
        if (values.length && values[values.length - 1].fresh) state = 'paused'
      }
      out.push({
        name,
        func: obj.name,
        state,
        line,
        values,
        ran,
        askedAt: ran ? (step.main ?? null) : null,
      })
    }
  }
  return out
}

/** The state of a generator in plain words. */
export function genWords(g: GenView): string {
  if (g.state === 'new') return 'not started: no value made yet'
  if (g.state === 'done') return 'used up: it has nothing more to give'
  if (g.state === 'running') return `running line ${g.line}`
  return `paused at line ${g.line}`
}

/** The header of a pipe, as the stations an item goes through. */
export function stations(p: PipeView): { kind: 'source' | 'gate' | 'transform' | 'key' | 'result'; text: string }[] {
  const s: { kind: 'source' | 'gate' | 'transform' | 'key' | 'result'; text: string }[] = []
  if (p.form === 'map' || p.form === 'filter') {
    s.push({ kind: 'source', text: p.source })
    s.push(p.form === 'filter' ? { kind: 'gate', text: `${p.func}(item)` } : { kind: 'transform', text: `${p.func}(item)` })
    s.push({ kind: 'result', text: p.by ? `${p.by}()` : `${p.form} object` })
    return s
  }
  if (p.form === 'sorted' || p.form === 'min' || p.form === 'max') {
    s.push({ kind: 'source', text: p.source })
    s.push({ kind: 'key', text: `key=${p.key}` })
    s.push({ kind: 'result', text: p.form === 'sorted' ? `sorted${p.reverse ? `, reverse=${p.reverse}` : ''}` : `${p.form}()` })
    return s
  }
  s.push({ kind: 'source', text: `for ${p.var} in ${p.source}` })
  for (const t of p.tests) s.push({ kind: 'gate', text: `if ${t}` })
  s.push({ kind: 'transform', text: p.out ?? '' })
  const shape = { list: 'new list', set: 'new set', dict: 'new dict', gen: p.by ? `${p.by}()` : 'generator' } as Record<string, string>
  s.push({ kind: 'result', text: shape[p.form] })
  return s
}
