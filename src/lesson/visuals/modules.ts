import type { HeapObject, StackFrame, TraceEvent, TraceStep, VarValue } from '../../engine/types.ts'
import { folderAt } from './files.ts'

// The modules panel (Unit 11): a box for every module the program imported,
// with the names inside it, where it comes from (Python itself, a file of your
// own in the virtual folder, an installed package), and what an import line
// did: load and run it the first time, reuse it after that, give it a name
// (import m as x), or copy single names out of it (from m import y).
// Everything comes from the trace: import events and the module objects in
// step.heap (the tracer keeps every imported module there).

type ModuleObject = Extract<HeapObject, { kind: 'module' }>
type ImportEvent = Extract<TraceEvent, { kind: 'import' }>

export interface ModuleName {
  name: string
  /** A file of your own: the value the name holds. */
  value?: VarValue
  /** The current line reads it with a dot (math.sqrt). */
  used: boolean
  /** Names in the program that were copied from this one with from. */
  copiedTo: string[]
}

export interface ModuleBox {
  ref: string
  name: string
  source: 'python' | 'yours' | 'package'
  /** A file of your own: its path in the virtual folder, and its text. */
  file?: string
  text?: string
  /** A file of your own: its __name__ (the module name, not "__main__"). */
  modname?: string
  names: ModuleName[]
  /** Public names not listed. */
  more: number
  /** The line that first imported it. */
  loadedAt: number
  /** This step loaded it for the first time. */
  fresh: boolean
  /** An import at this step found it already loaded. */
  reused: boolean
  /** Names in the program that point at the whole module. */
  boundTo: string[]
  /** The current line lists its names with dir(). */
  listed: boolean
}

export interface CopiedName {
  /** The name in the program. */
  name: string
  /** The name inside the module (different with as). */
  original: string
  module: string
  ref: string
  value?: VarValue
  /** Copied at this step. */
  fresh: boolean
}

export interface ModulesView {
  boxes: ModuleBox[]
  copied: CopiedName[]
  /** What each import at this step did, in plain words. */
  notes: string[]
}

function allNames(step: TraceStep | undefined): [string, VarValue][] {
  if (!step) return []
  const out: [string, VarValue][] = Object.entries(step.vars)
  const frames: StackFrame[] = step.stack ?? []
  for (const f of frames) out.push(...Object.entries(f.locals))
  if (!frames.length && step.locals) out.push(...Object.entries(step.locals))
  return out
}

function importsOf(step: TraceStep | undefined): ImportEvent[] {
  return (step?.events ?? []).filter((e): e is ImportEvent => e.kind === 'import')
}

/** The module object for a ref, from the step or the closest earlier one that has it. */
function moduleAt(trace: TraceStep[], index: number, ref: string): ModuleObject | null {
  for (let i = index; i >= 0; i--) {
    const o = trace[i]?.heap?.[ref]
    if (o?.kind === 'module') return o
  }
  return null
}

/** The line calls dir() on one of these names. */
export function dirOf(line: string, moduleNames: string[]): boolean {
  const code = line.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""')
  return moduleNames.some((m) => new RegExp(`(?<![\\w.])dir\\(\\s*${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\)`).test(code))
}

/** Names read with a dot from module names on a line of code: "math.sqrt(x)" gives sqrt for math. */
export function dottedUses(line: string, moduleNames: string[]): Set<string> {
  const out = new Set<string>()
  const code = line.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '""') // not inside strings
  for (const m of moduleNames) {
    const re = new RegExp(`(?<![\\w.])${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.([A-Za-z_]\\w*)`, 'g')
    for (const hit of code.matchAll(re)) out.add(hit[1])
  }
  return out
}

function noteFor(ev: ImportEvent, box: ModuleObject | null, firstLine: number): string {
  const mine = box?.source === 'yours'
  const where = mine ? `found ${box?.file ?? ev.module + '.py'} in the folder, ran it from top to bottom` : 'loaded it'
  if (ev.names) {
    const list = ev.names.map((n) => (n.as ? `${n.name} as ${n.as}` : n.name)).join(', ')
    const copied = ev.names.map((n) => n.as ?? n.name)
    const start = ev.first ? `Python ${where}, then` : `${ev.module} was already loaded (line ${firstLine}), so Python`
    if (list === '*') return `from ${ev.module} import *: ${start} copied every public name into your program.`
    return `from ${ev.module} import ${list}: ${start} copied ${copied.length === 1 ? 'the name' : 'the names'} ${copied.join(', ')} into your program. There is no name ${ev.module}.`
  }
  const name = ev.as ?? ev.module
  const top = ev.module.split('.')[0]
  const named = ev.as
    ? `, and called it ${ev.as} (not ${ev.module})`
    : top !== ev.module
      ? `, and made the name ${top} point at the ${top} package (${ev.module.slice(top.length + 1)} is inside it)`
      : `, and made the name ${name} point at it`
  if (!ev.first) {
    return `import ${ev.module}${ev.as ? ' as ' + ev.as : ''}: already loaded at line ${firstLine}, so Python reused the same module${mine ? ' (the file did not run again)' : ''}${ev.as ? ` and called it ${ev.as}` : ''}.`
  }
  return `import ${ev.module}${ev.as ? ' as ' + ev.as : ''}: Python ${where}${named}.`
}

/** The modules panel after step `index`. */
export function modulesAt(trace: TraceStep[], index: number, code: string[] = [], seed: Record<string, string> = {}): ModulesView {
  const step = index >= 0 ? trace[index] : undefined
  if (!step) return { boxes: [], copied: [], notes: [] }
  const order: string[] = []
  const firstLine = new Map<string, number>()
  const froms: { ev: ImportEvent; at: number }[] = []
  for (let i = 0; i <= index && i < trace.length; i++) {
    for (const ev of importsOf(trace[i])) {
      if (!firstLine.has(ev.ref)) {
        firstLine.set(ev.ref, ev.line)
        order.push(ev.ref)
      }
      if (ev.names) froms.push({ ev, at: i })
    }
  }
  const names = allNames(step)
  const here = importsOf(step)
  const line = code[step.line - 1] ?? ''

  // Names copied out with from, still in the program.
  const copied: CopiedName[] = []
  const seen = new Set<string>()
  for (let k = froms.length - 1; k >= 0; k--) {
    const { ev, at } = froms[k]
    for (const n of [...(ev.names ?? [])].reverse()) {
      if (n.name === '*') continue
      const target = n.as ?? n.name
      if (seen.has(target)) continue // a later import of the same name wins
      seen.add(target)
      const hit = names.find(([nm]) => nm === target)
      if (!hit) continue
      copied.push({ name: target, original: n.name, module: ev.module, ref: ev.ref, value: hit[1], fresh: at === index })
    }
  }
  copied.reverse()

  const boxes: ModuleBox[] = []
  for (const ref of order) {
    const o = moduleAt(trace, index, ref)
    if (!o) continue
    const boundTo = [...new Set(names.filter(([, v]) => v.ref === ref).map(([n]) => n))]
    const used = dottedUses(line, boundTo)
    const copiedFrom = (orig: string) => copied.filter((c) => c.ref === ref && c.original === orig).map((c) => c.name)
    const list: ModuleName[] =
      o.source === 'yours'
        ? Object.entries(o.attrs ?? {}).map(([name, value]) => ({ name, value, used: used.has(name), copiedTo: copiedFrom(name) }))
        : (o.names ?? []).map((name) => ({ name, used: used.has(name), copiedTo: copiedFrom(name) }))
    const evs = here.filter((e) => e.ref === ref)
    boxes.push({
      ref,
      name: o.name,
      source: o.source ?? 'python',
      file: o.file,
      text: o.file ? folderAt(trace, index, seed)[o.file] ?? seed[o.file] : undefined,
      modname: o.modname,
      names: list,
      more: o.more ?? 0,
      loadedAt: firstLine.get(ref) ?? step.line,
      fresh: evs.some((e) => e.first),
      reused: evs.length > 0 && !evs.some((e) => e.first),
      boundTo,
      listed: dirOf(line, boundTo),
    })
  }
  const notes = here.map((ev) => noteFor(ev, moduleAt(trace, index, ev.ref), firstLine.get(ev.ref) ?? ev.line))
  return { boxes, copied, notes }
}
