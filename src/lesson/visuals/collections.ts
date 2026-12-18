import type { HeapObject, TraceStep, VarValue } from '../../engine/types.ts'

// Logic for the Unit 6 panels: the dict table, the set bubbles (venn), the
// nested data tree, the list-of-lists grid and the unpacking arrows. Every
// value comes from the trace; the code line only says which key or which
// names it uses. Pure functions, unit tested.

type Vars = Record<string, VarValue>
type Heap = Record<string, HeapObject>

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const IDENT = /^[A-Za-z_]\w*$/

/** How Python shows a piece of text: 'hi', or "it's" when it holds a single quote. */
export function strRepr(s: string): string {
  if (s.includes("'") && !s.includes('"')) return `"${s}"`
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
}

/** The repr of a key written in code: a text or number literal, a name
 * (its value from the trace), or a tuple of those. Null for anything else. */
export function keyRepr(code: string, vars: Vars): string | null {
  const c = code.trim()
  const str = /^(["'])((?:(?!\1)[^\\])*)\1$/.exec(c)
  if (str) return strRepr(str[2])
  if (/^-?\d+$/.test(c)) return c
  if (/^-?\d+\.\d+$/.test(c)) return Number.isInteger(Number(c)) ? `${Number(c)}.0` : String(Number(c))
  if (c === 'True' || c === 'False' || c === 'None') return c
  if (IDENT.test(c)) return vars[c]?.repr ?? null
  const tup = /^\(?(.*?),?\)?$/.exec(c)
  if (tup && c.includes(',') && !/[[\]{}]/.test(c)) {
    const parts = splitTop(c.replace(/^\(|\)$/g, ''))
    const reprs = parts.filter((p) => p.trim()).map((p) => keyRepr(p, vars))
    if (reprs.some((r) => r === null)) return null
    return `(${reprs.join(', ')}${reprs.length === 1 ? ',' : ''})`
  }
  return null
}

/** Split on commas that are not inside brackets or quotes. */
function splitTop(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let quote: string | null = null
  let cur = ''
  for (const ch of s) {
    if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") quote = ch
    else if ('([{'.includes(ch)) depth++
    else if (')]}'.includes(ch)) depth--
    else if (ch === ',' && depth === 0) {
      out.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  out.push(cur)
  return out
}

/** The text inside the brackets that start at `open` (code[open] is "[" or "("). */
function inside(code: string, open: number): { text: string; end: number } | null {
  const close = code[open] === '[' ? ']' : ')'
  let depth = 0
  let quote: string | null = null
  for (let i = open; i < code.length; i++) {
    const ch = code[i]
    if (quote) {
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") quote = ch
    else if (ch === code[open]) depth++
    else if (ch === close && --depth === 0) return { text: code.slice(open + 1, i), end: i }
  }
  return null
}

// ---------------------------------------------------------------- dict table

export type KeyUse = 'read' | 'write' | 'get' | 'in' | 'del' | 'pop'

/** Which key of dict `name` a line uses, and how. The key is shown as Python
 * would show it, from the literal or from a name's value in the trace. */
export function dictKeyUse(codeLine: string | undefined, name: string, vars: Vars): { key: string; how: KeyUse } | null {
  if (!codeLine) return null
  const n = esc(name)
  let sub: { key: string; how: KeyUse } | null = null
  const sm = new RegExp(`(?<![\\w.])${n}\\[`).exec(codeLine)
  if (sm) {
    const arg = inside(codeLine, sm.index + sm[0].length - 1)
    const key = arg ? keyRepr(arg.text, vars) : null
    if (arg && key) {
      const rest = codeLine.slice(arg.end + 1)
      const before = codeLine.slice(0, sm.index)
      let how: KeyUse = 'read'
      if (/^\s*del\s+$/.test(before)) how = 'del'
      else if (/^\s*$/.test(before) && /^\s*([-+*/%]?)=(?!=)/.test(rest)) how = 'write'
      sub = { key, how }
    }
  }
  // A store (counts[w] = counts.get(w, 0) + 1) says more than the get inside it.
  if (sub && sub.how !== 'read') return sub
  const meth = new RegExp(`(?<![\\w.])${n}\\.(get|pop)\\(`).exec(codeLine)
  if (meth) {
    const arg = inside(codeLine, meth.index + meth[0].length - 1)
    const first = arg ? splitTop(arg.text)[0] : ''
    const key = first ? keyRepr(first, vars) : null
    if (key) return { key, how: meth[1] as KeyUse }
  }
  if (sub) return sub
  const isIn = new RegExp(`(?:^|[\\s(,=:])([^\\s()=,:]+|"[^"]*"|'[^']*')\\s+(?:not\\s+)?in\\s+${n}(?![\\w.(\\[])`).exec(codeLine)
  if (isIn && !/^\s*for\b/.test(codeLine)) {
    const key = keyRepr(isIn[1], vars)
    if (key) return { key, how: 'in' }
  }
  return null
}

export type RowMark = 'same' | 'new' | 'changed'

export interface DictRow {
  key: string
  value: string
  mark: RowMark
  /** The value before this step, for a changed row. */
  was?: string
  /** The key this line used. */
  hit?: boolean
  /** The key a for loop over this dict is on. */
  at?: boolean
}

export interface DictView {
  rows: DictRow[]
  /** Keys this step took out, with their last value. */
  removed: { key: string; value: string }[]
  /** The line used a key that is not there. */
  missing?: { key: string; how: KeyUse; error?: boolean }
  /** The key the line used, when it is there. */
  used?: { key: string; how: KeyUse }
}

/** The pairs of a dict value at one step, as reprs. */
export function dictPairs(step: TraceStep | undefined, v: VarValue | undefined): [string, string][] | null {
  if (!step || !v?.ref) return null
  const o = step.heap?.[v.ref]
  return o && o.kind === 'dict' ? o.items.map(([k, x]) => [k.repr, x.repr]) : null
}

/** The dict table for `name` at step `index`: rows, what changed since the
 * step before, and the key the line used (or the missing key). */
export function dictView(trace: TraceStep[], index: number, name: string, codeLine: string | undefined, opts: { error?: string | null; loopKey?: string } = {}): DictView | null {
  const step = trace[index]
  const now = dictPairs(step, step?.vars[name])
  if (!now) return null
  const prevStep = index > 0 ? trace[index - 1] : undefined
  const before = prevStep ? dictPairs(prevStep, prevStep.vars[name]) : null
  const old = new Map(before ?? [])
  const rows: DictRow[] = now.map(([key, value]) => {
    const row: DictRow = { key, value, mark: 'same' }
    if (before) {
      if (!old.has(key)) row.mark = 'new'
      else if (old.get(key) !== value) {
        row.mark = 'changed'
        row.was = old.get(key)
      }
    }
    if (opts.loopKey !== undefined && key === opts.loopKey) row.at = true
    return row
  })
  const keys = new Set(now.map(([k]) => k))
  const removed = before ? before.filter(([k]) => !keys.has(k)).map(([key, value]) => ({ key, value })) : []
  const view: DictView = { rows, removed }
  // The key the line used: its value comes from the vars before the line ran
  // when the line changes that name, so use the step's own vars (after) only for reads.
  const use = dictKeyUse(codeLine, name, step.vars) ?? (prevStep ? dictKeyUse(codeLine, name, prevStep.vars) : null)
  if (use) {
    const row = rows.find((r) => r.key === use.key)
    if (row && use.how !== 'del') {
      row.hit = true
      view.used = use
    }    else if (!row && !removed.some((r) => r.key === use.key)) view.missing = { key: use.key, how: use.how }
  }
  if (opts.error) {
    const m = /^KeyError: (.+)$/.exec(opts.error)
    if (m) view.missing = { key: m[1], how: 'read', error: true }
  }
  return view
}

// ---------------------------------------------------------------- venn

export type SetOp = '|' | '&' | '-' | '^'

export const OP_WORDS: Record<SetOp, string> = {
  '|': 'union: in either set',
  '&': 'intersection: in both sets',
  '-': 'difference: in the first set, not the second',
  '^': 'symmetric difference: in one set but not both',
}

const setItems = (step: TraceStep | undefined, v: VarValue | undefined): string[] | null => {
  if (!step || !v?.ref) return null
  const o = step.heap?.[v.ref]
  return o && o.kind === 'set' ? o.items.map((x) => x.repr) : null
}

export interface Venn {
  line: number
  a: string
  b: string
  op: SetOp
  onlyA: string[]
  both: string[]
  onlyB: string[]
  /** The name the result was stored in, and its items. */
  result?: { name: string; items: string[] }
  /** It belongs to this very step. */
  current: boolean
}

/** The latest line at or before `index` that combines two sets with | & - or ^. */
export function vennAt(trace: TraceStep[], index: number, code: string[]): Venn | null {
  for (let i = Math.min(index, trace.length - 1); i >= 0; i--) {
    const step = trace[i]
    const src = code[step.line - 1] ?? ''
    const m = /([A-Za-z_]\w*)\s*([|&^-])=?\s*([A-Za-z_]\w*)/.exec(src)
    if (!m) continue
    // The sets as they were when the line ran (before it, for a |= that changes a).
    const prev = i > 0 ? trace[i - 1] : step
    const A = setItems(prev, prev.vars[m[1]]) ?? setItems(step, step.vars[m[1]])
    const B = setItems(prev, prev.vars[m[3]]) ?? setItems(step, step.vars[m[3]])
    if (!A || !B) continue
    const inB = new Set(B)
    const inA = new Set(A)
    const venn: Venn = {
      line: step.line,
      a: m[1],
      b: m[3],
      op: m[2] as SetOp,
      onlyA: A.filter((x) => !inB.has(x)),
      both: A.filter((x) => inB.has(x)),
      onlyB: B.filter((x) => !inA.has(x)),
      current: i === index,
    }
    const target = /^\s*([A-Za-z_]\w*)\s*(?:[|&^-])?=(?!=)/.exec(src)
    if (target) {
      const items = setItems(step, step.vars[target[1]])
      if (items) venn.result = { name: target[1], items }
    }
    return venn
  }
  return null
}

export interface SetBubble {
  name: string
  items: string[]
  /** Items this step added. */
  fresh: string[]
  /** Items this step took out. */
  removed: string[]
  /** add() of an item that was already in: nothing changed. */
  already?: string
  /** The item an `in` test on this line looked for, and whether it was there. */
  looked?: { item: string; found: boolean }
  /** set(xs) on this line: how many items went in. */
  from?: { name: string; count: number }
}

/** Every set name at step `index`, with what this step did to it. */
export function setBubbles(trace: TraceStep[], index: number, code: string[], focus?: string[]): SetBubble[] {
  const step = trace[index]
  if (!step) return []
  const prev = index > 0 ? trace[index - 1] : undefined
  const src = code[step.line - 1] ?? ''
  const out: SetBubble[] = []
  for (const [name, v] of Object.entries(step.vars)) {
    if (focus?.length && !focus.includes(name)) continue
    const items = setItems(step, v)
    if (!items) continue
    const before = prev ? setItems(prev, prev.vars[name]) : null
    const old = new Set(before ?? [])
    const b: SetBubble = {
      name,
      items,
      fresh: before ? items.filter((x) => !old.has(x)) : [],
      removed: before ? before.filter((x) => !items.includes(x)) : [],
    }
    const add = new RegExp(`(?<![\\w.])${esc(name)}\\.add\\(`).exec(src)
    if (add && before && b.fresh.length === 0) {
      const arg = inside(src, add.index + add[0].length - 1)
      const item = arg ? keyRepr(arg.text, (prev ?? step).vars) : null
      if (item && items.includes(item)) b.already = item
    }
    const use = dictKeyUse(src, name, step.vars)
    if (use?.how === 'in') b.looked = { item: use.key, found: items.includes(use.key) }
    const made = new RegExp(`^\\s*${esc(name)}\\s*=\\s*set\\(\\s*([A-Za-z_]\\w*)\\s*\\)`).exec(src)
    if (made) {
      const srcVal = step.vars[made[1]]
      const o = srcVal?.ref ? step.heap?.[srcVal.ref] : undefined
      const count = o && (o.kind === 'list' || o.kind === 'tuple') ? o.items.length : srcVal?.text !== undefined ? srcVal.text.length : null
      if (count !== null) b.from = { name: made[1], count }
    }
    out.push(b)
  }
  return out
}

// ---------------------------------------------------------------- tree

export interface TreeNode {
  /** How to reach it from its parent: [0] or ['name'] ("" for the root). */
  label: string
  /** The code path from the root name, like data[0]['name']. */
  path: string
  repr: string
  type: string
  ref?: string
  children?: TreeNode[]
  /** This object already appeared earlier in the tree (the same list twice). */
  sameAs?: string
  /** Other names that point at this very object (a loop variable, say). */
  names?: string[]
}

const CONTAINER = new Set(['list', 'tuple', 'dict', 'set'])

/** The nested data under a value, as a tree (objects seen twice are marked, not repeated). */
export function treeOf(heap: Heap, v: VarValue, path: string, label = '', seen = new Map<string, string>(), depth = 0): TreeNode {
  const node: TreeNode = { label, path, repr: v.repr, type: v.type, ref: v.ref }
  const o = v.ref ? heap[v.ref] : undefined
  if (!o || !CONTAINER.has(o.kind) || depth > 5) return node
  if (seen.has(v.ref!)) {
    node.sameAs = seen.get(v.ref!)
    return node
  }
  seen.set(v.ref!, path)
  if (o.kind === 'dict') {
    node.children = o.items.map(([k, x]) => treeOf(heap, x, `${path}[${k.repr}]`, `[${k.repr}]`, seen, depth + 1))
  } else if (o.kind === 'list' || o.kind === 'tuple' || o.kind === 'set') {
    node.children = o.items.map((x, i) => treeOf(heap, x, o.kind === 'set' ? path : `${path}[${i}]`, o.kind === 'set' ? '·' : `[${i}]`, seen, depth + 1))
  }
  return node
}

/** Does this value hold another container (so it is worth drawing as a tree)? */
export function isNested(heap: Heap, v: VarValue | undefined): boolean {
  const o = v?.ref ? heap[v.ref] : undefined
  if (!o) return false
  if (o.kind === 'dict') return o.items.some(([, x]) => !!x.ref && CONTAINER.has(heap[x.ref]?.kind ?? ''))
  if (o.kind === 'list' || o.kind === 'tuple') return o.items.some((x) => !!x.ref && CONTAINER.has(heap[x.ref]?.kind ?? ''))
  return false
}

export interface PathStep {
  /** data, data[0], data[0]['name'] */
  code: string
  repr: string
  /** The same path with keys as Python shows them and positions counted
   * from 0, like data[0]['name'] (matches TreeNode.path). */
  node: string
  /** A key or position that is not there. */
  missing?: boolean
}

/** The access chain `name[a][b]...` on a line, walked one step at a time
 * through the heap. Null when the line has no such chain. */
export function accessPath(codeLine: string | undefined, name: string, vars: Vars, heap: Heap): PathStep[] | null {
  if (!codeLine) return null
  const m = new RegExp(`(?<![\\w.])${esc(name)}\\[`).exec(codeLine)
  const root = vars[name]
  if (!m || !root) return null
  const steps: PathStep[] = [{ code: name, repr: root.repr, node: name }]
  let canon = name
  let cur: VarValue | undefined = root
  let pos = m.index + name.length
  let code = name
  while (codeLine[pos] === '[') {
    const arg = inside(codeLine, pos)
    if (!arg) break
    const key = keyRepr(arg.text, vars)
    code += `[${arg.text}]`
    const o: HeapObject | undefined = cur?.ref ? heap[cur.ref] : undefined
    let next: VarValue | undefined
    if (key !== null && o) {
      if ((o.kind === 'list' || o.kind === 'tuple') && /^-?\d+$/.test(key)) {
        const n = Number(key)
        const i: number = n < 0 ? o.items.length + n : n
        next = o.items[i]
        canon += `[${i}]`
      } else if (o.kind === 'dict') {
        next = o.items.find(([k]) => k.repr === key)?.[1]
        canon += `[${key}]`
      }
    }
    if (!next) {
      if (key !== null && o) steps.push({ code, repr: '', node: canon, missing: true })
      break
    }
    steps.push({ code, repr: next.repr, node: canon })
    cur = next
    pos = arg.end + 1
  }
  return steps.length > 1 ? steps : null
}

// ---------------------------------------------------------------- grid of a list of lists

/** A list whose items are all lists (a table): the values of each row. */
export function matrixOf(heap: Heap, v: VarValue | undefined): { rows: string[][]; refs: (string | undefined)[] } | null {
  const o = v?.ref ? heap[v.ref] : undefined
  if (!o || o.kind !== 'list' || o.items.length === 0 || o.items.length > 10) return null
  const rows: string[][] = []
  const refs: (string | undefined)[] = []
  for (const x of o.items) {
    const inner = x.ref ? heap[x.ref] : undefined
    if (!inner || inner.kind !== 'list' || inner.items.length > 10) return null
    if (inner.items.some((y) => y.ref)) return null
    rows.push(inner.items.map((y) => y.repr))
    refs.push(x.ref)
  }
  return { rows, refs }
}

// ---------------------------------------------------------------- unpacking

export interface Unpack {
  /** The right side as written (or the loop's items). */
  source: string
  targets: { name: string; star: boolean; repr: string }[]
  /** a, b = b, a: the right side is a tuple of the same names. */
  swap: boolean
}

/** An unpacking line (`a, b = pair`, `first, *rest = xs`, `for k, v in ...`)
 * and what each name got, from the vars after the line ran. */
export function unpackAt(codeLine: string | undefined, vars: Vars): Unpack | null {
  if (!codeLine) return null
  let m = /^\s*\(?\s*(\*?[A-Za-z_]\w*(?:\s*,\s*\*?[A-Za-z_]\w*)+)\s*,?\s*\)?\s*=(?!=)\s*(.+?)\s*$/.exec(codeLine)
  let forLoop = false
  if (!m) {
    m = /^\s*for\s+\(?\s*([A-Za-z_]\w*(?:\s*,\s*\*?[A-Za-z_]\w*)+)\s*\)?\s+in\s+(.+?):\s*$/.exec(codeLine)
    forLoop = !!m
  }
  if (!m) return null
  const names = m[1].split(',').map((x) => x.trim())
  const targets = names.map((t) => {
    const star = t.startsWith('*')
    const name = star ? t.slice(1) : t
    return { name, star, repr: vars[name]?.repr ?? '?' }
  })
  if (targets.some((t) => t.repr === '?')) return null
  const right = m[2].replace(/^\(|\)$/g, '')
  const rnames = right.split(',').map((x) => x.trim())
  const swap = !forLoop && rnames.length === names.length && rnames.every((r) => names.includes(r)) && rnames.some((r, k) => r !== names[k])
  return { source: forLoop ? `one item of ${m[2]}` : m[2], targets, swap }
}
