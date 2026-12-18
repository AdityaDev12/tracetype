import { describe, expect, it } from 'vitest'
import type { TraceEvent, TraceStep, VarValue } from '../../engine/types.ts'
import { formatAt, indexUsesAt, refsAt, usesNegatives } from './strings.ts'

const str = (text: string, id?: string): VarValue => ({ repr: `'${text}'`, type: 'str', text, ...(id ? { id } : {}) })
const s = (line: number, vars: Record<string, VarValue>, events?: TraceEvent[]): TraceStep => ({ line, vars, stdout: '', ...(events ? { events } : {}) })
const idx = (target: string, key: string, picked: number[], extra: Partial<Extract<TraceEvent, { kind: 'index' }>> = {}): TraceEvent => ({
  kind: 'index',
  line: 2,
  target,
  key,
  len: 5,
  picked,
  ...extra,
})

describe('index use in cells', () => {
  const trace = [s(1, { w: str('melon') }), s(2, { w: str('melon') }, [idx('w', '1:3', [1, 2], { slice: true, value: "'el'" })])]

  it('matches the sequence by name on the current step only', () => {
    expect(indexUsesAt(trace, 1, 'w').map((e) => e.picked)).toEqual([[1, 2]])
    expect(indexUsesAt(trace, 1, 'x')).toEqual([])
    expect(indexUsesAt(trace, 0, 'w')).toEqual([])
  })

  it('shows negative positions only once the code uses one', () => {
    expect(usesNegatives(trace)).toBe(false)
    expect(usesNegatives([...trace, s(3, {}, [idx('w', '-1', [4], { at: -1 })])])).toBe(true)
    expect(usesNegatives([...trace, s(3, {}, [idx('w', ':-2', [0, 1, 2], { slice: true })])])).toBe(true)
  })
})

describe('f-string filler', () => {
  const ev: TraceEvent = { kind: 'format', line: 2, template: 'f"{n:>3}"', holes: [{ code: 'n', spec: '>3', conv: null, value: '7', result: '  7' }], text: '  7' }
  const trace = [s(1, {}), s(2, {}, [ev]), s(3, {})]

  it('keeps showing the last f-string, marked as old', () => {
    expect(formatAt(trace, 0)).toBeNull()
    expect(formatAt(trace, 1)).toEqual({ ev, current: true })
    expect(formatAt(trace, 2)?.current).toBe(false)
  })
})

describe('reference diagram', () => {
  const trace = [s(1, { a: str('fig', 'o1') }), s(2, { a: str('fig', 'o1'), b: str('fig', 'o1') }), s(3, { a: str('FIG', 'o2'), b: str('fig', 'o1') })]

  it('puts two names on one object', () => {
    const { objects } = refsAt(trace, 1)
    expect(objects).toHaveLength(1)
    expect(objects[0].names).toEqual(['a', 'b'])
  })

  it('moves a name to a new object and keeps the old one', () => {
    const { objects, moved } = refsAt(trace, 2)
    expect(moved).toEqual(['a'])
    expect(objects.map((o) => [o.key, o.names, o.gone])).toEqual([
      ['o1', ['b'], false],
      ['o2', ['a'], false],
    ])
  })

  it('shows an object left with no name as gone', () => {
    const t = [s(1, { a: str('fig', 'o1') }), s(2, { a: str('FIG', 'o2') })]
    expect(refsAt(t, 1).objects.map((o) => [o.key, o.gone])).toEqual([
      ['o1', true],
      ['o2', false],
    ])
  })

  it('marks a list changed in place, seen through both names', () => {
    const list = (repr: string): VarValue => ({ repr, type: 'list', ref: 'o1' })
    const t = [s(1, { a: list('[1]'), b: list('[1]') }), s(2, { a: list('[1, 2]'), b: list('[1, 2]') })]
    const o = refsAt(t, 1).objects
    expect(o).toHaveLength(1)
    expect(o[0].changed).toBe(true)
    expect(o[0].names).toEqual(['a', 'b'])
    expect(refsAt(t, 0).objects[0].changed).toBeUndefined()
    expect(refsAt(trace, 2).objects.every((x) => !x.changed)).toBe(true)
  })

  it('follows focus', () => {
    expect(refsAt(trace, 2, ['b']).objects.map((o) => o.key)).toEqual(['o1'])
  })
})

describe('refs for lists inside a list', () => {
  it('a list stored twice in another list shows as one object with two arrows', () => {
    const trace: TraceStep[] = [
      {
        line: 1,
        stdout: '',
        vars: { grid: { repr: '[[0], [0]]', type: 'list', ref: 'o1' } },
        heap: {
          o1: { kind: 'list', type: 'list', items: [{ repr: '[0]', type: 'list', ref: 'o2' }, { repr: '[0]', type: 'list', ref: 'o2' }] },
          o2: { kind: 'list', type: 'list', items: [{ repr: '0', type: 'int' }] },
        },
      },
    ]
    const { objects } = refsAt(trace, 0)
    expect(objects.map((o) => o.names)).toEqual([['grid'], ['grid[0]', 'grid[1]']])
    expect(refsAt(trace, 0, ['grid']).objects).toHaveLength(2)
  })

  it('shows names inside running calls and the list default of a function', () => {
    const list = { repr: "['a']", type: 'list', ref: 'o2' }
    const step: TraceStep = {
      line: 2,
      stdout: '',
      vars: { add: { repr: '<function add>', type: 'function', ref: 'o1' } },
      stack: [{ func: 'add', line: 2, locals: { tags: list } }],
      heap: {
        o1: { kind: 'function', type: 'function', name: 'add', params: ['tags'], defaults: { tags: list } },
        o2: { kind: 'list', type: 'list', items: [{ repr: "'a'", type: 'str', text: 'a' }] },
      },
    }
    const o = refsAt([step], 0).objects.find((x) => x.key === 'o2')
    expect(o?.names).toEqual(['add() default tags', 'tags in add()'])
    expect(refsAt([step], 0, ['tags']).objects.find((x) => x.key === 'o2')?.names).toHaveLength(2)
  })
})

