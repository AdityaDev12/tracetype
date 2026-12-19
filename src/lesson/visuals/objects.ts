import type { HeapObject, StackFrame, TraceStep, VarValue } from '../../engine/types.ts'
import { callArgsText, codeOnly } from './calls.ts'

// The objects panel (Unit 12): a box for every class (its methods and class
// attributes, its parent classes), a box for every object made from a class
// (its own attributes, an arrow to its class, the names that point at it,
// the objects that hold it), self inside a method frame, and the attribute
// lookup path of each dot on the current line (object, then its class, then
// the parent classes). Before any class exists it shows plain values (a str,
// a list) as objects too: their type and some of their methods, from the
// methods run option. Everything comes from the trace. Pure functions.

type ClassObject = Extract<HeapObject, { kind: 'class' }>
type InstanceObject = Extract<HeapObject, { kind: 'object' }>

export interface ObjAttr {
  name: string
  value: VarValue
  /** Labels of the objects this value points at (directly or inside a list, tuple or dict). */
  points: string[]
  /** Made at this step. */
  fresh: boolean
  /** Its value before this step, when it changed. */
  was?: string
  /** A dot on the current line reads or sets it here. */
  used: boolean
}

export interface ClassMethod {
  name: string
  /** A frame is running this method now (top: it ran the current line). */
  running: boolean
  top: boolean
  /** The lookup on the current line found it here. */
  used: boolean
}

export interface ClassBox {
  ref: string
  name: string
  /** Parent classes, with their box when they are classes of your own. */
  bases: { name: string; ref?: string }[]
  methods: ClassMethod[]
  attrs: ObjAttr[]
  /** How many objects of this class exist now. */
  count: number
  /** Made at this step. */
  fresh: boolean
}

export interface InstanceBox {
  ref: string
  /** "Dog object", or "Dog 1", "Dog 2" when the run makes more than one. */
  label: string
  cls: string
  classRef: string
  attrs: ObjAttr[]
  /** Names that point at it: the main program's, then "b in add()" for a function's. */
  names: string[]
  /** Methods whose self is this object, innermost last. */
  selfIn: string[]
  /** It is self in the frame that ran the current line. */
  isSelf: boolean
  /** Where other objects or lists hold it: lib.books[0], pets[1]. */
  heldBy: string[]
  /** Made at this step. */
  fresh: boolean
}

export interface LookupStop {
  kind: 'object' | 'class'
  ref: string
  label: string
  has: boolean
}

export interface Lookup {
  /** The code of the dot, e.g. "rex.speak" or "super().__init__". */
  code: string
  attr: string
  /** read: a search; set: name.attr = value puts it in the object (no search). */
  mode: 'read' | 'set'
  path: LookupStop[]
  /** Where it was found (a label), or null when nothing has it. */
  found: string | null
}

export interface ValueBox {
  /** The names that point at this one object (two names can share a list). */
  names: string[]
  type: string
  repr: string
  /** Methods to show: the ones the line uses first. */
  methods: string[]
  used: string[]
  total: number
}

export interface ObjectsView {
  classes: ClassBox[]
  instances: InstanceBox[]
  lookups: Lookup[]
  /** Plain values as objects (only while no class exists). */
  values: ValueBox[]
  notes: string[]
}

const EMPTY: ObjectsView = { classes: [], instances: [], lookups: [], values: [], notes: [] }
const SHOWN_METHODS = 6
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const indentOf = (s: string) => s.length - s.trimStart().length

/** The class and def a line sits inside, read from the indentation. */
export function enclosing(code: string[], line: number): { cls?: string; def?: string } {
  const out: { cls?: string; def?: string } = {}
  const here = code[line - 1]
  if (here === undefined) return out
  let limit = indentOf(here)
  for (let i = line - 2; i >= 0 && limit > 0; i--) {
    const l = code[i]
    if (!l.trim() || l.trim().startsWith('#')) continue
    const ind = indentOf(l)
    if (ind >= limit) continue
    limit = ind
    const d = /^\s*def\s+([A-Za-z_]\w*)/.exec(l)
    const c = /^\s*class\s+([A-Za-z_]\w*)/.exec(l)
    if (d && out.def === undefined && out.cls === undefined) out.def = d[1]
    else if (c && out.cls === undefined) out.cls = c[1]
  }
  return out
}

/** The dots on a line of code: name.attr (and super().attr), with whether the line sets it. */
export function dotsOn(line: string): { owner: string; attr: string; set: boolean }[] {
  const code = codeOnly(line)
  const out: { owner: string; attr: string; set: boolean }[] = []
  const seen = new Set<string>()
  const re = /(?<![\w.)\]])(super\(\)|[A-Za-z_]\w*)\.([A-Za-z_]\w*)/g
  for (const m of code.matchAll(re)) {
    const key = `${m[1]}.${m[2]}`
    if (seen.has(key)) continue
    seen.add(key)
    const set = new RegExp(`^\\s*${esc(key)}\\s*(?:[-+*/%]|//|\\*\\*)?=(?!=)`).test(code) && m.index === indentOf(code)
    out.push({ owner: m[1], attr: m[2], set })
  }
  return out
}

function heapAt(step: TraceStep | undefined): Record<string, HeapObject> {
  return step?.heap ?? {}
}

/** The parent classes of a class, nearest first (left to right, no repeats). */
export function mro(heap: Record<string, HeapObject>, ref: string): string[] {
  const out: string[] = []
  const walk = (r: string) => {
    const o = heap[r]
    if (!o || o.kind !== 'class' || out.includes(r)) return
    out.push(r)
    for (const b of o.baseRefs ?? []) walk(b)
  }
  walk(ref)
  return out
}

/** The step (and place in its heap) where each heap id first shows up. */
function firstSeen(trace: TraceStep[]): Map<string, number> {
  const out = new Map<string, number>()
  trace.forEach((s, i) => Object.keys(heapAt(s)).forEach((ref, k) => out.has(ref) || out.set(ref, i * 1000 + k)))
  return out
}

/** Labels for every object made from a class, stable over the whole run. */
function labelsFor(trace: TraceStep[]): Map<string, string> {
  const order = new Map<string, string[]>()
  const seen = new Set<string>()
  for (const s of trace) {
    for (const [ref, o] of Object.entries(heapAt(s))) {
      if (o.kind !== 'object' || seen.has(ref)) continue
      seen.add(ref)
      const list = order.get(o.cls) ?? []
      list.push(ref)
      order.set(o.cls, list)
    }
  }
  const out = new Map<string, string>()
  for (const [cls, refs] of order) refs.forEach((r, i) => out.set(r, refs.length === 1 ? `${cls} object` : `${cls} ${i + 1}`))
  return out
}

/** Object refs inside a value: itself, or the items of a list, tuple, set or dict. */
function objectRefs(heap: Record<string, HeapObject>, v: VarValue | undefined, depth = 0): string[] {
  if (!v?.ref) return []
  const o = heap[v.ref]
  if (!o) return []
  if (o.kind === 'object') return [v.ref]
  if (depth > 0) return []
  if (o.kind === 'list' || o.kind === 'tuple' || o.kind === 'set') return o.items.flatMap((x) => objectRefs(heap, x, depth + 1))
  if (o.kind === 'dict') return o.items.flatMap(([, x]) => objectRefs(heap, x, depth + 1))
  return []
}

/** Where a value holds an object: "" for itself, "[0]" or "['k']" for an item. */
function holdPaths(heap: Record<string, HeapObject>, v: VarValue, target: string): string[] {
  if (!v.ref) return []
  if (v.ref === target) return ['']
  const o = heap[v.ref]
  if (!o) return []
  if (o.kind === 'list' || o.kind === 'tuple') return o.items.flatMap((x, i) => (x.ref === target ? [`[${i}]`] : []))
  if (o.kind === 'dict') return o.items.flatMap(([k, x]) => (x.ref === target ? [`[${k.repr}]`] : []))
  return []
}

function attrsOf(
  heap: Record<string, HeapObject>,
  attrs: Record<string, VarValue>,
  before: Record<string, VarValue> | null,
  labels: Map<string, string>,
  used: Set<string>,
): ObjAttr[] {
  return Object.entries(attrs).map(([name, value]) => {
    const old = before?.[name]
    const changed = old !== undefined && old.repr !== value.repr
    return {
      name,
      value,
      points: objectRefs(heap, value).map((r) => labels.get(r) ?? r),
      fresh: before !== null && old === undefined,
      was: changed ? old.repr : undefined,
      used: used.has(name),
    }
  })
}

/** The names a line can see: the frame that ran it, then the main program. */
function scopeNames(step: TraceStep): Record<string, VarValue> {
  const top = step.func !== undefined ? (step.locals ?? step.stack?.[step.stack.length - 1]?.locals ?? {}) : {}
  return { ...step.vars, ...top }
}

function lookupsOn(step: TraceStep, code: string[], labels: Map<string, string>): Lookup[] {
  const heap = heapAt(step)
  const line = code[step.line - 1] ?? ''
  const names = scopeNames(step)
  const out: Lookup[] = []
  const classLabel = (r: string) => {
    const o = heap[r]
    return o?.kind === 'class' ? `class ${o.name}` : r
  }
  const climb = (refs: string[], attr: string, path: LookupStop[]) => {
    for (const r of refs) {
      const c = heap[r]
      if (c?.kind !== 'class') continue
      const has = c.methods.includes(attr) || attr in c.attrs
      path.push({ kind: 'class', ref: r, label: classLabel(r), has })
      if (has) return classLabel(r)
    }
    return null
  }
  for (const d of dotsOn(line)) {
    if (d.owner === 'super()') {
      const where = enclosing(code, step.line).cls
      const me = Object.entries(heap).find(([, o]) => o.kind === 'class' && o.name === where)
      if (!me) continue
      const path: LookupStop[] = []
      const found = climb(mro(heap, me[0]).slice(1), d.attr, path)
      out.push({ code: `super().${d.attr}`, attr: d.attr, mode: 'read', path, found })
      continue
    }
    const v = names[d.owner]
    const o = v?.ref ? heap[v.ref] : undefined
    if (!v?.ref || !o) continue
    if (o.kind === 'object') {
      const label = labels.get(v.ref) ?? `${o.cls} object`
      const has = d.attr in o.attrs
      const path: LookupStop[] = [{ kind: 'object', ref: v.ref, label, has }]
      if (d.set) {
        out.push({ code: `${d.owner}.${d.attr}`, attr: d.attr, mode: 'set', path, found: label })
        continue
      }
      const found = has ? label : climb(mro(heap, o.classRef), d.attr, path)
      out.push({ code: `${d.owner}.${d.attr}`, attr: d.attr, mode: 'read', path, found })
    } else if (o.kind === 'class') {
      const path: LookupStop[] = []
      const found = climb(mro(heap, v.ref), d.attr, path)
      out.push({ code: `${d.owner}.${d.attr}`, attr: d.attr, mode: d.set ? 'set' : 'read', path, found })
    }
  }
  return out
}

function listWords(xs: string[]): string {
  if (xs.length <= 1) return xs.join('')
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
}

function lookupNote(l: Lookup, heap: Record<string, HeapObject>): string {
  const parts = l.path
  if (l.mode === 'set') {
    const o = parts[0] ? heap[parts[0].ref] : undefined
    const v = o?.kind === 'object' || o?.kind === 'class' ? o.attrs[l.attr] : undefined
    const where = parts[0]?.kind === 'class' ? parts[0].label : `the ${parts[0]?.label ?? 'object'}`
    return `${l.code} = ...: puts ${l.attr}${v ? ` = ${v.repr}` : ''} in ${where} itself. Setting never searches the class.`
  }
  if (l.found === null) {
    const where = parts.map((p) => p.label).join(', then ')
    return `${l.code}: Python looked in ${where} and found no ${l.attr}, so this is an AttributeError.`
  }
  const misses = parts.filter((p) => !p.has).map((p) => p.label)
  const first = parts[0]
  if (!misses.length) {
    if (first.kind === 'object') return `${l.code}: found ${l.attr} in the ${first.label} itself.`
    if (l.code.startsWith('super()')) return `${l.code}: super() starts the search in the parent class, and found ${l.attr} in ${l.found}.`
    return `${l.code}: found ${l.attr} in ${l.found}.`
  }
  const start = first.kind === 'object' ? `not in the ${first.label}` : `not in ${first.label}`
  const rest = misses.slice(1)
  return `${l.code}: ${start}${rest.length ? `, not in ${listWords(rest)}` : ''}, found in ${l.found}.`
}

/** Plain values as objects: their type and methods (py-66). */
function valuesAt(trace: TraceStep[], index: number, step: TraceStep, code: string[]): ValueBox[] {
  const known: Record<string, string[]> = {}
  for (let i = 0; i <= index; i++) Object.assign(known, trace[i].types ?? {})
  const line = code[step.line - 1] ?? ''
  const dots = dotsOn(line)
  const out: ValueBox[] = []
  const byRef = new Map<string, ValueBox>()
  for (const [name, v] of Object.entries(scopeNames(step))) {
    const methods = known[v.type]
    if (!methods) continue
    const used = dots.filter((d) => d.owner === name && methods.includes(d.attr)).map((d) => d.attr)
    const same = v.ref ? byRef.get(v.ref) : undefined
    if (same) {
      same.names.push(name)
      same.used.push(...used.filter((m) => !same.used.includes(m)))
      continue
    }
    const box: ValueBox = { names: [name], type: v.type, repr: v.repr, methods, used, total: methods.length }
    if (v.ref) byRef.set(v.ref, box)
    out.push(box)
  }
  for (const b of out) {
    const rest = b.methods.filter((m) => !b.used.includes(m))
    b.methods = [...b.used, ...rest.slice(0, Math.max(0, SHOWN_METHODS - b.used.length))]
  }
  return out
}

/** The objects panel after step `index`. */
export function objectsAt(trace: TraceStep[], index: number, code: string[] = []): ObjectsView {
  const step = index >= 0 ? trace[index] : undefined
  if (!step) return EMPTY
  const prev = index > 0 ? trace[index - 1] : undefined
  const heap = heapAt(step)
  const before = heapAt(prev)
  const labels = labelsFor(trace)
  const lookups = lookupsOn(step, code, labels)
  const notes: string[] = []

  // Which method each frame runs, read from where its line sits in the code.
  const frames: StackFrame[] = step.stack ?? []
  const running = new Map<string, { top: boolean }>() // "Class.method"
  frames.forEach((f, d) => {
    const at = enclosing(code, f.line)
    if (at.cls && at.def) running.set(`${at.cls}.${at.def}`, { top: d === frames.length - 1 && step.func !== undefined })
  })

  const entries = Object.entries(heap)
  const classes: ClassBox[] = []
  for (const [ref, o] of entries) {
    if (o.kind !== 'class') continue
    const found = new Set(lookups.filter((l) => l.mode === 'read' && l.found === `class ${o.name}`).map((l) => l.attr))
    const old = before[ref]
    const fresh = !old && !Object.values(prev?.vars ?? {}).some((v) => v.ref === ref)
    const bases = o.bases.map((name, i) => ({ name, ref: o.baseRefs?.[i] && heap[o.baseRefs[i]]?.kind === 'class' && (heap[o.baseRefs[i]] as ClassObject).name === name ? o.baseRefs[i] : undefined }))
    classes.push({
      ref,
      name: o.name,
      bases,
      methods: o.methods.map((m) => {
        const r = running.get(`${o.name}.${m}`)
        return { name: m, running: !!r, top: !!r?.top, used: found.has(m) }
      }),
      attrs: attrsOf(heap, o.attrs, old?.kind === 'class' ? old.attrs : null, labels, found),
      count: entries.filter(([, x]) => x.kind === 'object' && x.classRef === ref).length,
      fresh,
    })
    if (fresh && /^\s*class\s/.test(code[step.line - 1] ?? '')) {
      const ms = o.methods.length ? `with the method${o.methods.length === 1 ? '' : 's'} ${listWords(o.methods)}` : 'with no methods yet'
      const parent = o.bases.length ? ` It is a kind of ${listWords(o.bases)}, so it gets everything ${o.bases.length === 1 ? 'that class has' : 'those have'} too.` : ''
      notes.push(`class ${o.name}: Python made the class ${o.name} ${ms}. No object yet: the class is the plan.${parent}`)
    }
  }

  const top = step.func !== undefined ? frames[frames.length - 1] : undefined
  const selfRef = top?.locals.self?.ref
  const instances: InstanceBox[] = []
  for (const [ref, o] of entries) {
    if (o.kind !== 'object') continue
    const inst = o as InstanceObject
    const label = labels.get(ref) ?? `${inst.cls} object`
    const old = before[ref]
    const fresh = !old
    const used = new Set(lookups.filter((l) => l.found === label).map((l) => l.attr))
    const names = Object.entries(step.vars).filter(([, v]) => v.ref === ref).map(([n]) => n)
    for (const f of frames) for (const [n, v] of Object.entries(f.locals)) if (n !== 'self' && v.ref === ref) names.push(`${n} in ${f.func}()`)
    const selfIn = frames.filter((f) => f.locals.self?.ref === ref).map((f) => f.func)
    const heldBy: string[] = []
    for (const [pref, p] of entries) {
      if (p.kind !== 'object' || pref === ref) continue
      const plabel = labels.get(pref) ?? `${p.cls} object`
      for (const [an, av] of Object.entries(p.attrs)) for (const h of holdPaths(heap, av, ref)) heldBy.push(`${plabel}.${an}${h}`)
    }
    for (const [n, v] of Object.entries(step.vars)) {
      const o2 = v.ref ? heap[v.ref] : undefined
      if (o2 && (o2.kind === 'list' || o2.kind === 'tuple' || o2.kind === 'dict')) for (const h of holdPaths(heap, v, ref)) heldBy.push(`${n}${h}`)
    }
    instances.push({
      ref,
      label,
      cls: inst.cls,
      classRef: inst.classRef,
      attrs: attrsOf(heap, inst.attrs, old?.kind === 'object' ? old.attrs : null, labels, used),
      names,
      selfIn,
      isSelf: selfRef === ref,
      heldBy,
      fresh,
    })
    if (fresh) {
      const init = (step.events ?? []).some((e) => e.kind === 'call' && e.func === '__init__' && e.args.self?.ref === ref)
      // The call that made it, from the line that called __init__ (or this line).
      const d = frames.findIndex((f) => f.func === '__init__' && f.locals.self?.ref === ref)
      const from = d < 0 ? step.line : d === 0 ? (step.main ?? step.line) : frames[d - 1].line
      const args = callArgsText(code[from - 1] ?? '', inst.cls)
      const call = args === null ? `${inst.cls}(...)` : `${inst.cls}(${args})`
      notes.push(init ? `${call} made a new ${label}. Python made it empty, then ran __init__ with self pointing at it.` : `${call} made a new ${label}.`)
    } else {
      const was = prev ? Object.entries(prev.vars).filter(([, v]) => v.ref === ref).map(([n]) => n) : []
      const now = names.filter((n) => !was.includes(n))
      if (now.length && prev?.func === '__init__' && step.func === undefined) notes.push(`__init__ is done, and ${listWords(now)} now points at the new ${label}.`)
    }
  }

  if (top && selfRef && (top.func === '__str__' || top.func === '__repr__')) {
    const label = labels.get(selfRef) ?? 'object'
    const caller = frames.length > 1 ? frames[frames.length - 2].line : (step.main ?? null)
    const why = top.func === '__str__' ? 'print() and str() need text for it' : 'repr(), a list being shown, or print() with no __str__ needs text for it'
    notes.push(`${caller ? `Line ${caller}: ` : ''}${why}, so Python runs ${top.func}() with self = the ${label}. The string it gives back is the text you see.`)
  }
  // isinstance(x, C): true when C is the object's class or one of its parents.
  for (const m of codeOnly(code[step.line - 1] ?? '').matchAll(/isinstance\(\s*([A-Za-z_]\w*)\s*,\s*([A-Za-z_]\w*)\s*\)/g)) {
    const v = scopeNames(step)[m[1]]
    const o = v?.ref ? heap[v.ref] : undefined
    if (o?.kind !== 'object') continue
    const chain = mro(heap, o.classRef).map((r) => (heap[r] as ClassObject).name)
    const at = chain.indexOf(m[2])
    if (at < 0 && !Object.values(heap).some((c) => c.kind === 'class' && c.name === m[2])) continue // not a class of your own
    notes.push(
      at === 0
        ? `isinstance(${m[1]}, ${m[2]}): True, ${m[2]} is the class of the ${labels.get(v!.ref!) ?? 'object'}.`
        : at > 0
          ? `isinstance(${m[1]}, ${m[2]}): True, the ${labels.get(v!.ref!) ?? 'object'} is a ${chain[0]}, and ${m[2]} is a parent of ${chain[0]}.`
          : `isinstance(${m[1]}, ${m[2]}): ${m[2]} is not ${chain[0]} and not one of its parents (${chain.join(', ')}).`,
    )
  }
  for (const l of lookups) notes.push(lookupNote(l, heap))
  if (top && selfRef && heap[selfRef]?.kind === 'object') {
    const label = labels.get(selfRef) ?? 'object'
    const outside = Object.entries(step.vars).filter(([, v]) => v.ref === selfRef).map(([n]) => n)
    notes.push(`Inside ${top.func}(), self is the ${label}${outside.length ? ` (the same object as ${listWords(outside)})` : ''}.`)
  }

  // Boxes in the order the run made them, not the heap's order.
  const first = firstSeen(trace)
  const order = (a: { ref: string }, b: { ref: string }) => (first.get(a.ref) ?? 0) - (first.get(b.ref) ?? 0)
  classes.sort(order)
  instances.sort(order)
  const values = classes.length || instances.length ? [] : valuesAt(trace, index, step, code)
  for (const b of values) {
    for (const m of b.used) notes.push(`${b.names[0]}.${m}(): ${m} is one of the ${b.total} methods of a ${b.type}. It works on ${b.names.join(' (and ')}${b.names.length > 1 ? ')' : ''}, the object before the dot.`)
  }
  return { classes, instances, lookups, values, notes }
}
