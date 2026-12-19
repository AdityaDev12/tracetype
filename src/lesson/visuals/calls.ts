import type { HeapObject, TraceEvent, TraceStep, VarValue } from '../../engine/types.ts'

// Unit 7: the call stack and the scope rings. Works out, from the trace and
// the code, which frames are running, how each argument reached its
// parameter, what a call gave back, and where Python found each name a line
// used. Pure functions, unit tested.

type CallEvent = Extract<TraceEvent, { kind: 'call' }>
type ReturnEvent = Extract<TraceEvent, { kind: 'return' | 'yield' }>
type FunctionObject = Extract<HeapObject, { kind: 'function' }>

/** How a parameter got its value: by position, by name, from its default, or
 * passed in a way the code could not be read (a starred call). A method's self
 * is the object before the dot (self), or the new object for __init__ (new). */
export type ArgHow = 'position' | 'keyword' | 'default' | 'passed' | 'self' | 'new'

export interface ArgFlow {
  param: string
  value: string
  how: ArgHow
}

export interface LocalRow {
  name: string
  value: VarValue
  isNew: boolean
  was?: string
}

export interface FrameView {
  func: string
  /** The line this frame just ran (top frame) or is waiting on (the others). */
  line: number
  /** The line that called it. */
  from: number | null
  locals: LocalRow[]
  top: boolean
  /** Only on the step the call started: how each parameter got its value. */
  args?: ArgFlow[]
  /** Only on the step it returns: the value it gives back. */
  returning?: string
}

export interface Popped {
  func: string
  value: string
  to: number | null
  /** Its local names, which are gone now. */
  names: string[]
  /** It was stopped by this error instead of returning. */
  error?: string
}

export interface StackView {
  /** Outermost first. The main program is not in here. */
  frames: FrameView[]
  /** The line the main program waits on while calls run. */
  mainLine: number | null
  /** Calls that ended just before this step. */
  popped: Popped[]
}

const KEYWORDS = new Set(
  'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case'.split(' '),
)

/** Names Python finds in the built-in scope (the ones a beginner meets). */
export const BUILTINS = new Set(
  'abs all any bool dict divmod enumerate filter float format help input int isinstance len list map max min object open ord chr pow print range repr reversed round set sorted str sum super tuple type zip'.split(' '),
)

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The text between the brackets of the first call of `func` on a line
 * (method: a call after a dot, like rex.speak()). */
export function callArgsText(line: string, func: string, method = false): string | null {
  const m = new RegExp(method ? `\\.${esc(func)}\\s*\\(` : `(?<![\\w.])${esc(func)}\\s*\\(`).exec(line)
  if (!m) return null
  let depth = 0
  let quote = ''
  const start = m.index + m[0].length
  for (let i = start; i < line.length; i++) {
    const c = line[i]
    if (quote) {
      if (c === '\\') i++
      else if (c === quote) quote = ''
      continue
    }
    if (c === '"' || c === "'") quote = c
    else if ('([{'.includes(c)) depth++
    else if (')]}'.includes(c)) {
      if (depth === 0) return line.slice(start, i)
      depth--
    }
  }
  return null
}

/** Split call arguments at the commas that are not inside brackets or quotes. */
export function splitArgs(text: string): string[] {
  const out: string[] = []
  let depth = 0
  let quote = ''
  let cur = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      cur += c
      if (c === '\\') cur += text[++i] ?? ''
      else if (c === quote) quote = ''
      continue
    }
    if (c === '"' || c === "'") quote = c
    else if ('([{'.includes(c)) depth++
    else if (')]}'.includes(c)) depth--
    if (c === ',' && depth === 0) {
      out.push(cur.trim())
      cur = ''
    } else cur += c
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** How a call on a line passes its arguments: how many by position, which by name. */
export function parseCall(line: string | undefined, func: string, method = false): { positional: number; keywords: string[] } | null {
  if (line === undefined) return null
  const text = callArgsText(line, func, method)
  if (text === null) return null
  let positional = 0
  const keywords: string[] = []
  for (const part of splitArgs(text)) {
    if (part.startsWith('*')) return null
    const kw = /^([A-Za-z_]\w*)\s*=(?!=)/.exec(part)
    if (kw) keywords.push(kw[1])
    else positional++
  }
  return { positional, keywords }
}

/** The function object a name refers to at a step. */
export function functionNamed(step: TraceStep | undefined, func: string): FunctionObject | null {
  if (!step) return null
  const look = (v: VarValue | undefined) => {
    const o = v?.ref ? step.heap?.[v.ref] : undefined
    return o && o.kind === 'function' && o.name === func ? o : null
  }
  const direct = look(step.vars[func])
  if (direct) return direct
  for (const f of step.stack ?? []) {
    const o = look(f.locals[func])
    if (o) return o
  }
  for (const v of Object.values(step.vars)) {
    const o = look(v)
    if (o) return o
  }
  return null
}

/** How each parameter of a call got its value. */
export function argFlows(call: CallEvent, callLine: string | undefined, fn: FunctionObject | null): ArgFlow[] {
  const params = fn?.params ?? Object.keys(call.args)
  // A method: self is not written in the brackets. rex.speak() and
  // super().__init__(x) put it before the dot; Dog("Rex") runs __init__ on a new object.
  const self = params[0] === 'self' && call.args.self?.ref ? call.args.self : null
  let parsed = self ? null : parseCall(callLine, call.func)
  let shift = 0
  if (self) {
    parsed = parseCall(callLine, call.func, true) ?? (call.func === '__init__' ? parseCall(callLine, self.type) : null)
    shift = 1
  }
  return params
    .filter((p) => call.args[p] !== undefined)
    .map((param, i) => {
      let how: ArgHow = 'passed'
      if (self && i === 0) how = call.func === '__init__' && !callArgsText(callLine ?? '', '__init__', true) ? 'new' : 'self'
      else if (parsed) {
        if (i - shift < parsed.positional) how = 'position'
        else if (parsed.keywords.includes(param)) how = 'keyword'
        else if (fn?.defaults?.[param]) how = 'default'
      }
      return { param, value: call.args[param].repr, how }
    })
}

/** The line each frame was called from: the main program's line for the
 * outermost one, the caller frame's line for the others. */
function callerLine(step: TraceStep, depth: number): number | null {
  if (depth === 0) return step.main ?? null
  return step.stack?.[depth - 1]?.line ?? null
}

/** The lines that are waiting for a call to finish, and which call. */
export function waitingLines(step: TraceStep | undefined): Map<number, string> {
  const out = new Map<number, string>()
  const stack = step?.stack ?? []
  if (!step || !stack.length) return out
  stack.forEach((f, d) => {
    const from = callerLine(step, d)
    if (from !== null) out.set(from, f.func)
  })
  return out
}

/** Everything the call stack panel draws for step `index`. */
export function stackAt(trace: TraceStep[], index: number, code: string[]): StackView {
  const i = Math.min(index, trace.length - 1)
  const step = i >= 0 ? trace[i] : undefined
  if (!step) return { frames: [], mainLine: null, popped: [] }
  const prev = i > 0 ? trace[i - 1] : undefined
  const stack = step.stack ?? []
  const events = step.events ?? []
  const calls = events.filter((e): e is CallEvent => e.kind === 'call')
  const returns = events.filter((e): e is ReturnEvent => e.kind === 'return')
  const top = stack.length - 1
  const ranTop = step.func !== undefined
  const frames: FrameView[] = stack.map((f, d) => {
    const isTop = d === top && ranTop
    const from = callerLine(step, d)
    // The calls that started in this step are the newest frames, in order.
    const k = d - (stack.length - calls.length)
    const call = k >= 0 && calls[k]?.func === f.func ? calls[k] : undefined
    const fresh = !!call
    const before = !fresh ? prev?.stack?.[d] : undefined
    const same = before && before.func === f.func ? before : undefined
    const locals: LocalRow[] = Object.entries(f.locals).map(([name, value]) => {
      const old = same?.locals[name]
      const changed = old !== undefined && old.repr !== value.repr
      return { name, value, isNew: !fresh && !!same && old === undefined, was: changed ? old.repr : undefined }
    })
    const view: FrameView = { func: f.func, line: f.line, from, locals, top: isTop }
    if (call) {
      view.args = argFlows(call, from !== null ? code[from - 1] : undefined, functionNamed(step, f.func))
    }
    const ret = isTop ? returns.find((r) => r.func === f.func) : undefined
    if (ret) view.returning = ret.value.repr
    return view
  })
  const popped: Popped[] = []
  const was = prev?.stack ?? []
  if (prev && was.length > stack.length) {
    const prevReturns = (prev.events ?? []).filter((e): e is ReturnEvent => e.kind === 'return')
    for (let d = was.length - 1; d >= stack.length; d--) {
      const f = was[d]
      const ret = prevReturns.find((r) => r.func === f.func)
      const p: Popped = { func: f.func, value: ret?.value.repr ?? 'None', to: callerLine(prev, d), names: Object.keys(f.locals) }
      const evs = step.events ?? []
      const raised = evs.find((e) => e.kind === 'raise')
      if (raised && evs.some((e) => (e.kind === 'raise' || e.kind === 'unwind') && e.func === f.func)) p.error = (raised as { type: string }).type
      popped.push(p)
    }
  }
  return { frames, mainLine: stack.length ? (step.main ?? null) : null, popped }
}

// ---------------------------------------------------------------- scopes

/** The code of a line with comments and plain strings blanked out. The
 * {holes} of an f-string are kept, because they read names. */
export function codeOnly(line: string): string {
  let out = ''
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '#') break
    if (c === '"' || c === "'") {
      const prefix = /(?<!\w)([rRbBfFuU]{1,2})$/.exec(out)?.[1] ?? ''
      const isF = /f/i.test(prefix)
      out = out.slice(0, out.length - prefix.length)
      const triple = line.slice(i, i + 3) === c.repeat(3)
      const q = triple ? c.repeat(3) : c
      let j = i + q.length
      let hole = ''
      let depth = 0
      out += ' '
      while (j < line.length && line.slice(j, j + q.length) !== q) {
        if (line[j] === '\\') j++
        else if (isF && line[j] === '{' && line[j + 1] !== '{') depth++
        else if (isF && line[j] === '}' && depth > 0) {
          depth--
          if (depth === 0) {
            out += ` ${hole.split(/[:!]/)[0]} `
            hole = ''
          }
        } else if (depth > 0) hole += line[j]
        j++
      }
      i = j + q.length - 1
      continue
    }
    out += c
  }
  return out
}

const IDENT = /(?<![\w.])([A-Za-z_]\w*)(?!\w)/g
/** The names before a plain = (one name, or several with commas). */
const TARGET = /^\s*\(?\s*\*?[A-Za-z_]\w*(?:\s*,\s*\*?[A-Za-z_]\w*)*\s*,?\s*\)?\s*=(?!=)/

/** Names a line stores into (plain =, augmented, for targets). */
export function namesStored(line: string): string[] {
  const s = codeOnly(line).trim()
  const forM = /^for\s+(.+?)\s+in\s/.exec(s)
  if (forM) return forM[1].split(',').map((x) => x.replace(/[()*\s]/g, '')).filter(Boolean)
  const aug = /^([A-Za-z_]\w*)\s*(?:\+|-|\*|\/|\/\/|%|\*\*)=/.exec(s)
  if (aug) return [aug[1]]
  const asg = TARGET.exec(s)
  if (asg) return asg[0].replace(/=$/, '').split(',').map((x) => x.replace(/[()*\s]/g, '')).filter((x) => /^[A-Za-z_]\w*$/.test(x))
  return []
}

/** Names a line looks up (reads), in order, without repeats. */
export function namesRead(line: string): string[] {
  let s = codeOnly(line)
  const t = s.trim()
  if (/^(def|global|nonlocal|class|import|from)\b/.test(t)) return []
  const forM = /^(\s*)for\s+.+?\s+in\s(.*)$/.exec(s)
  if (forM) s = forM[2]
  else if (!/^\s*[A-Za-z_]\w*\s*(?:\+|-|\*|\/|\/\/|%|\*\*)=/.test(s)) {
    const asg = TARGET.exec(s)
    if (asg) s = s.slice(asg[0].length)
  } else s = s.replace(/(?:\+|-|\*|\/|\/\/|%|\*\*)=/, ' + ')
  const out: string[] = []
  for (const m of s.matchAll(IDENT)) {
    const name = m[1]
    if (KEYWORDS.has(name) || out.includes(name)) continue
    const after = s.slice(m.index + name.length)
    if (/^\s*=(?!=)/.test(after)) continue // a keyword argument name
    out.push(name)
  }
  return out
}

const indentOf = (s: string) => s.length - s.trimStart().length

/** The def line (1-based) of a function, and the lines of its body. */
export function functionBody(code: string[], func: string): { def: number; lines: number[] } | null {
  const re = new RegExp(`^\\s*def\\s+${esc(func)}\\s*\\(`)
  const def = code.findIndex((l) => re.test(l))
  if (def < 0) return null
  const ind = indentOf(code[def])
  const lines: number[] = []
  for (let n = def + 2; n <= code.length; n++) {
    const l = code[n - 1]
    if (!l.trim()) continue
    if (indentOf(l) <= ind) break
    lines.push(n)
  }
  return { def: def + 1, lines }
}

/** The function whose body holds a line, if any. */
export function functionAround(code: string[], line: number): string | null {
  for (let n = line - 1; n >= 1; n--) {
    const l = code[n - 1]
    const m = /^\s*def\s+([A-Za-z_]\w*)\s*\(/.exec(l)
    if (m && indentOf(l) < indentOf(code[line - 1] ?? '')) return m[1]
  }
  return null
}

/** Names that are local to a function: its parameters and every name it
 * stores into (unless declared global), and the names it declares global. */
export function localNames(code: string[], func: string): { locals: Set<string>; globals: Set<string> } {
  const body = functionBody(code, func)
  const locals = new Set<string>()
  const globals = new Set<string>()
  if (!body) return { locals, globals }
  const head = codeOnly(code[body.def - 1])
  const params = /\((.*)\)/.exec(head)?.[1] ?? ''
  for (const p of splitArgs(params)) {
    const name = /^\**([A-Za-z_]\w*)/.exec(p)?.[1]
    if (name) locals.add(name)
  }
  for (const n of body.lines) {
    const g = /^\s*global\s+(.+)$/.exec(codeOnly(code[n - 1]))
    if (g) g[1].split(',').forEach((x) => globals.add(x.trim()))
    for (const s of namesStored(code[n - 1])) locals.add(s)
  }
  for (const g of globals) locals.delete(g)
  return { locals, globals }
}

export type Where = 'local' | 'global' | 'builtin' | 'missing' | 'unbound'

export interface Lookup {
  name: string
  /** Where it was found (or why not). */
  where: Where
  /** The scopes Python looked in, in order. */
  tried: ('local' | 'global' | 'builtin')[]
  value?: string
  /** Declared with a global statement in this function. */
  declared?: boolean
}

export interface ScopeRow {
  name: string
  value: string
  type: string
}

export interface ScopeView {
  line: number | null
  /** The function whose local scope is innermost (null at the top level). */
  func: string | null
  local: ScopeRow[] | null
  global: ScopeRow[]
  /** Built-in names this line used. */
  builtins: string[]
  lookups: Lookup[]
  /** A call that just ended: its local names are gone. */
  gone: Popped | null
  /** The program stopped reading a local name that had no value yet. */
  unbound: { name: string; func: string | null; line: number | null } | null
}

const rows = (vars: Record<string, VarValue>): ScopeRow[] => Object.entries(vars).map(([name, v]) => ({ name, value: v.repr, type: v.type }))

/** Where Python finds each name the line uses. */
export function lookupNames(names: string[], func: string | null, frameLocals: Record<string, VarValue> | null, globals: Record<string, VarValue>, code: string[]): Lookup[] {
  const scope = func ? localNames(code, func) : null
  return names.map((name): Lookup => {
    if (scope && func) {
      if (scope.globals.has(name)) {
        const g = globals[name]
        return g ? { name, where: 'global', tried: ['global'], value: g.repr, declared: true } : { name, where: 'missing', tried: ['global'], declared: true }
      }
      if (scope.locals.has(name) || frameLocals?.[name]) {
        const v = frameLocals?.[name]
        return v ? { name, where: 'local', tried: ['local'], value: v.repr } : { name, where: 'unbound', tried: ['local'] }
      }
    }
    const tried: Lookup['tried'] = func ? ['local', 'global'] : ['global']
    const g = globals[name]
    if (g) return { name, where: 'global', tried, value: g.repr }
    if (BUILTINS.has(name)) return { name, where: 'builtin', tried: [...tried, 'builtin'] }
    return { name, where: 'missing', tried: [...tried, 'builtin'] }
  })
}

/** Everything the scope rings draw for step `index`. */
export function scopeAt(trace: TraceStep[], index: number, code: string[], error?: { message: string; line: number | null } | null): ScopeView {
  const i = Math.min(index, trace.length - 1)
  const step = i >= 0 ? trace[i] : undefined
  const empty: ScopeView = { line: null, func: null, local: null, global: [], builtins: [], lookups: [], gone: null, unbound: null }
  const atEnd = i >= trace.length - 1
  const ub = atEnd && error ? /UnboundLocalError: cannot access local variable '(.+?)'/.exec(error.message) : null
  const unbound = ub ? { name: ub[1], func: error?.line ? functionAround(code, error.line) : null, line: error?.line ?? null } : null
  if (!step) return { ...empty, unbound }
  const func = step.func ?? null
  const frameLocals = func ? (step.locals ?? {}) : null
  const names = namesRead(code[step.line - 1] ?? '')
  const lookups = lookupNames(names, func, frameLocals, step.vars, code)
  const view = stackAt(trace, i, code)
  return {
    line: step.line,
    func,
    local: frameLocals ? rows(frameLocals) : null,
    global: rows(step.vars),
    builtins: lookups.filter((l) => l.where === 'builtin').map((l) => l.name),
    lookups,
    gone: view.popped[0] ?? null,
    unbound,
  }
}
