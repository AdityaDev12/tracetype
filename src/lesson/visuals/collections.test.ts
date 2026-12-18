import { describe, expect, it } from 'vitest'
import type { HeapObject, TraceStep, VarValue } from '../../engine/types.ts'
import { accessPath, dictKeyUse, dictView, isNested, keyRepr, matrixOf, setBubbles, strRepr, treeOf, unpackAt, vennAt } from './collections.ts'

const int = (n: number): VarValue => ({ repr: String(n), type: 'int' })
const str = (s: string): VarValue => ({ repr: `'${s}'`, type: 'str', text: s })

/** A step with one dict d (pairs of text keys and int values) plus extra vars. */
function dictStep(line: number, pairs: [string, number][], extra: Record<string, VarValue> = {}): TraceStep {
  const items = pairs.map(([k, v]) => [str(k), int(v)] as [VarValue, VarValue])
  const repr = `{${pairs.map(([k, v]) => `'${k}': ${v}`).join(', ')}}`
  return { line, stdout: '', vars: { d: { repr, type: 'dict', ref: 'o1' }, ...extra }, heap: { o1: { kind: 'dict', type: 'dict', items } } }
}

function setStep(line: number, sets: Record<string, string[]>, extra: Record<string, VarValue> = {}): TraceStep {
  const vars: Record<string, VarValue> = { ...extra }
  const heap: Record<string, HeapObject> = {}
  Object.entries(sets).forEach(([name, items], k) => {
    const ref = `s${k}`
    vars[name] = { repr: `{${items.join(', ')}}`, type: 'set', ref }
    heap[ref] = { kind: 'set', type: 'set', items: items.map((x) => ({ repr: x, type: 'int' })) }
  })
  return { line, stdout: '', vars, heap }
}

describe('keys written in code', () => {
  it('shows text, numbers and names the way Python does', () => {
    expect(keyRepr('"kiwi"', {})).toBe("'kiwi'")
    expect(keyRepr("'kiwi'", {})).toBe("'kiwi'")
    expect(keyRepr('7', {})).toBe('7')
    expect(keyRepr('2.50', {})).toBe('2.5')
    expect(keyRepr('fruit', { fruit: str('fig') })).toBe("'fig'")
    expect(keyRepr('(1, 2)', {})).toBe('(1, 2)')
    expect(keyRepr('x + 1', { x: int(1) })).toBeNull()
    expect(strRepr("it's")).toBe('"it\'s"')
  })

  it('finds the key a line reads, writes, gets or tests', () => {
    expect(dictKeyUse('print(d["fig"])', 'd', {})).toEqual({ key: "'fig'", how: 'read' })
    expect(dictKeyUse('d["fig"] = 3', 'd', {})).toEqual({ key: "'fig'", how: 'write' })
    expect(dictKeyUse('d[w] += 1', 'd', { w: str('a') })).toEqual({ key: "'a'", how: 'write' })
    expect(dictKeyUse('n = d.get("fig", 0)', 'd', {})).toEqual({ key: "'fig'", how: 'get' })
    expect(dictKeyUse('if "fig" in d:', 'd', {})).toEqual({ key: "'fig'", how: 'in' })
    expect(dictKeyUse('print("ice cream" not in d)', 'd', {})).toEqual({ key: "'ice cream'", how: 'in' })
    expect(dictKeyUse('del d["fig"]', 'd', {})).toEqual({ key: "'fig'", how: 'del' })
    expect(dictKeyUse('d[c] = d.get(c, 0) + 1', 'd', { c: str('a') })).toEqual({ key: "'a'", how: 'write' })
    expect(dictKeyUse('x = d.pop("fig")', 'd', {})).toEqual({ key: "'fig'", how: 'pop' })
    expect(dictKeyUse('print(dd["fig"])', 'd', {})).toBeNull()
    expect(dictKeyUse('for k in d:', 'd', {})).toBeNull()
  })
})

describe('dict table', () => {
  it('marks a new key, a changed value and the key the line used', () => {
    const trace = [dictStep(1, [['a', 1]]), dictStep(2, [['a', 1], ['b', 2]]), dictStep(3, [['a', 5], ['b', 2]])]
    const code = ['d = {"a": 1}', 'd["b"] = 2', 'd["a"] = 5']
    const v1 = dictView(trace, 1, 'd', code[1])!
    expect(v1.rows.map((r) => r.mark)).toEqual(['same', 'new'])
    expect(v1.rows[1].hit).toBe(true)
    expect(v1.used).toEqual({ key: "'b'", how: 'write' })
    const v2 = dictView(trace, 2, 'd', code[2])!
    expect(v2.rows[0]).toMatchObject({ mark: 'changed', was: '1', value: '5', hit: true })
    expect(dictView(trace, 0, 'd', code[0])!.rows[0].mark).toBe('same')
  })

  it('lists a deleted key and shows a missing key', () => {
    const trace = [dictStep(1, [['a', 1], ['b', 2]]), dictStep(2, [['b', 2]])]
    const gone = dictView(trace, 1, 'd', 'del d["a"]')!
    expect(gone.removed).toEqual([{ key: "'a'", value: '1' }])
    expect(gone.missing).toBeUndefined()
    const asked = dictView(trace, 1, 'd', 'print(d.get("z", 0))')!
    expect(asked.missing).toEqual({ key: "'z'", how: 'get' })
    const err = dictView(trace, 1, 'd', 'print(d["z"])', { error: "KeyError: 'z'" })!
    expect(err.missing).toEqual({ key: "'z'", how: 'read', error: true })
  })

  it('points at the key a loop is on', () => {
    const trace = [dictStep(2, [['a', 1], ['b', 2]], { k: str('b') })]
    const v = dictView(trace, 0, 'd', 'for k in d:', { loopKey: "'b'" })!
    expect(v.rows.map((r) => !!r.at)).toEqual([false, true])
  })

  it('is null for a name that is not a dict', () => {
    expect(dictView([dictStep(1, [], { n: int(3) })], 0, 'n', '')).toBeNull()
  })
})

describe('set bubbles', () => {
  it('splits two sets into only-a, both and only-b for an operator line', () => {
    const trace = [setStep(2, { a: ['1', '2', '3'], b: ['3', '4'] }), setStep(3, { a: ['1', '2', '3'], b: ['3', '4'], c: ['3'] })]
    const v = vennAt(trace, 1, ['a = {1, 2, 3}', 'b = {3, 4}', 'c = a & b'])!
    expect(v).toMatchObject({ a: 'a', b: 'b', op: '&', onlyA: ['1', '2'], both: ['3'], onlyB: ['4'], current: true })
    expect(v.result).toEqual({ name: 'c', items: ['3'] })
    expect(vennAt(trace, 0, ['a = {1, 2, 3}', 'b = {3, 4}', 'c = a & b'])).toBeNull()
  })

  it('a minus between numbers is not a set operation', () => {
    const trace = [setStep(1, {}, { x: int(5), y: int(2), z: int(3) })]
    expect(vennAt(trace, 0, ['z = x - y'])).toBeNull()
  })

  it('marks an added item, and an add that changed nothing', () => {
    const code = ['s = {1, 2}', 's.add(3)', 's.add(2)']
    const trace = [setStep(1, { s: ['1', '2'] }), setStep(2, { s: ['1', '2', '3'] }), setStep(3, { s: ['1', '2', '3'] })]
    expect(setBubbles(trace, 1, code)[0].fresh).toEqual(['3'])
    const b = setBubbles(trace, 2, code)[0]
    expect(b.fresh).toEqual([])
    expect(b.already).toBe('2')
  })

  it('says how many items went into set(xs), and what an in test found', () => {
    const list: VarValue = { repr: '[1, 1, 2]', type: 'list', ref: 'L' }
    const step = setStep(2, { s: ['1', '2'] }, { xs: list })
    step.heap!.L = { kind: 'list', type: 'list', items: [int(1), int(1), int(2)] }
    expect(setBubbles([step], 0, ['xs = [1, 1, 2]', 's = set(xs)'])[0].from).toEqual({ name: 'xs', count: 3 })
    const look = setBubbles([setStep(1, { s: ['1', '2'] })], 0, ['print(5 in s)'])[0]
    expect(look.looked).toEqual({ item: '5', found: false })
  })
})

describe('nested data tree', () => {
  // data = [{"name": "Ann", "tags": ["x"]}]
  const heap: Record<string, HeapObject> = {
    o1: { kind: 'list', type: 'list', items: [{ repr: "{'name': 'Ann', 'tags': ['x']}", type: 'dict', ref: 'o2' }] },
    o2: { kind: 'dict', type: 'dict', items: [[str('name'), str('Ann')], [str('tags'), { repr: "['x']", type: 'list', ref: 'o3' }]] },
    o3: { kind: 'list', type: 'list', items: [str('x')] },
  }
  const data: VarValue = { repr: "[{'name': 'Ann', 'tags': ['x']}]", type: 'list', ref: 'o1' }

  it('draws the containers inside a value with their access paths', () => {
    const t = treeOf(heap, data, 'data')
    expect(t.children![0].label).toBe('[0]')
    expect(t.children![0].children!.map((c) => c.path)).toEqual(["data[0]['name']", "data[0]['tags']"])
    expect(t.children![0].children![1].children![0].repr).toBe("'x'")
    expect(isNested(heap, data)).toBe(true)
    expect(isNested(heap, { repr: "['x']", type: 'list', ref: 'o3' })).toBe(false)
  })

  it('walks an access chain one step at a time', () => {
    const p = accessPath('print(data[0]["tags"][-1])', 'data', { data }, heap)!
    expect(p.map((s) => s.code)).toEqual(['data', 'data[0]', 'data[0]["tags"]', 'data[0]["tags"][-1]'])
    expect(p[3].repr).toBe("'x'")
    expect(p.map((s) => s.node)).toEqual(['data', 'data[0]', "data[0]['tags']", "data[0]['tags'][0]"])
    const i = { repr: '0', type: 'int' }
    expect(accessPath('x = data[i]["age"]', 'data', { data, i }, heap)!.at(-1)).toEqual({ code: 'data[i]["age"]', repr: '', node: "data[0]['age']", missing: true })
    expect(accessPath('print(data)', 'data', { data }, heap)).toBeNull()
  })

  it('marks an object that shows up twice instead of drawing it again', () => {
    const h: Record<string, HeapObject> = {
      g: { kind: 'list', type: 'list', items: [{ repr: '[0]', type: 'list', ref: 'r' }, { repr: '[0]', type: 'list', ref: 'r' }] },
      r: { kind: 'list', type: 'list', items: [int(0)] },
    }
    const t = treeOf(h, { repr: '[[0], [0]]', type: 'list', ref: 'g' }, 'grid')
    expect(t.children![0].sameAs).toBeUndefined()
    expect(t.children![1].sameAs).toBe('grid[0]')
    expect(matrixOf(h, { repr: '', type: 'list', ref: 'g' })).toEqual({ rows: [['0'], ['0']], refs: ['r', 'r'] })
  })
})

describe('unpacking', () => {
  it('pairs each name with what it got', () => {
    const u = unpackAt('w, h = size', { w: int(3), h: int(4) })!
    expect(u.targets).toEqual([
      { name: 'w', star: false, repr: '3' },
      { name: 'h', star: false, repr: '4' },
    ])
    expect(u.swap).toBe(false)
    expect(unpackAt('first, *rest = xs', { first: int(1), rest: { repr: '[2, 3]', type: 'list' } })!.targets[1]).toEqual({ name: 'rest', star: true, repr: '[2, 3]' })
  })

  it('spots a swap and a for loop that unpacks', () => {
    expect(unpackAt('a, b = b, a', { a: int(2), b: int(1) })!.swap).toBe(true)
    const f = unpackAt('for k, v in d.items():', { k: str('a'), v: int(1) })!
    expect(f.source).toBe('one item of d.items()')
    expect(unpackAt('x = 3', { x: int(3) })).toBeNull()
    expect(unpackAt('a == b', {})).toBeNull()
  })
})
