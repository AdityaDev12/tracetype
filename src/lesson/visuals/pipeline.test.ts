import { describe, expect, it } from 'vitest'
import type { TraceStep } from '../../engine/types.ts'
import { generatorsAt, genWords, pipelineAt, rowWords, stations } from './pipeline.ts'
import fixture from './pipeline.fixture.json'

// The fixture traces come from the real runtime with the pipes option:
//  comp:   [x * 2 for x in nums if x > 2] then print(d)
//  sorted: sorted(words, key=len) then max(words, key=len)
//  lazy:   m = map(abs, ...), another line, then list(m)
//  gen:    a countdown generator asked with next() twice, then list(g)
type Run = { code: string[]; trace: TraceStep[] }
const runs = fixture as unknown as Record<'comp' | 'sorted' | 'lazy' | 'gen', Run>

describe('comprehension pipes', () => {
  const { trace } = runs.comp

  it('shows nothing before the line runs', () => {
    expect(pipelineAt(trace, 0)).toEqual([])
    expect(pipelineAt(trace, -1)).toEqual([])
  })

  it('sends every item through the gate and the transform', () => {
    const [p] = pipelineAt(trace, 1)
    expect(p.current).toBe(true)
    expect(stations(p).map((s) => s.text)).toEqual(['for x in nums', 'if x > 2', 'x * 2', 'new list'])
    expect(p.rows.map((r) => [r.item, r.ok, rowWords(p, r)])).toEqual([
      ['3', true, '6'],
      ['8', true, '16'],
      ['1', false, 'dropped'],
    ])
    expect(p.rows.every((r) => r.fresh)).toBe(true)
    expect(p.result?.value).toBe('[6, 16]')
  })

  it('keeps the last pipe on screen, no longer current, on the next line', () => {
    const [p] = pipelineAt(trace, 2)
    expect(p.current).toBe(false)
    expect(p.rows.some((r) => r.fresh)).toBe(false)
  })
})

describe('keys and new order', () => {
  const { trace } = runs.sorted

  it('gives each item its key and the new order', () => {
    const [p] = pipelineAt(trace, 1)
    expect(stations(p).map((s) => s.kind)).toEqual(['source', 'key', 'result'])
    expect(p.rows.map((r) => rowWords(p, r))).toEqual(['3', '1', '2'])
    expect(p.result?.order).toEqual([1, 2, 0])
  })

  it('max picks the row with the largest key', () => {
    const [p] = pipelineAt(trace, 2)
    expect(p.form).toBe('max')
    expect(p.result?.pick).toBe(0)
    expect(p.result?.value).toBe("'ccc'")
  })
})

describe('lazy pipes', () => {
  const { trace } = runs.lazy

  it('a map makes nothing until it is asked', () => {
    const [p] = pipelineAt(trace, 0)
    expect(p.lazy).toBe(true)
    expect(p.rows).toEqual([])
    expect(pipelineAt(trace, 1)[0].rows).toEqual([])
  })

  it('list(m) on a later line asks for every item', () => {
    const [p] = pipelineAt(trace, 2)
    expect(p.current).toBe(true)
    expect(p.rows.map((r) => r.out)).toEqual(['1', '2'])
    expect(p.rows.every((r) => r.fresh)).toBe(true)
  })
})

describe('generators', () => {
  const { trace } = runs.gen

  it('a new generator has made nothing', () => {
    const [g] = generatorsAt(trace, 1)
    expect(g).toMatchObject({ name: 'g', func: 'count', state: 'new', values: [] })
    expect(genWords(g)).toBe('not started: no value made yet')
  })

  it('next() runs it to a yield and it pauses there', () => {
    const [g] = generatorsAt(trace, 3)
    expect(g.ran).toBe(true)
    expect(g.askedAt).toBe(6)
    expect(g.values).toEqual([{ value: '2', fresh: true }])
    expect(genWords(g)).toBe('paused at line 3')
  })

  it('the values pile up on the belt, and at the end it is used up', () => {
    const g = generatorsAt(trace, trace.length - 1)[0]
    expect(g.values.map((v) => v.value)).toEqual(['2', '1'])
    expect(g.state).toBe('done')
    expect(genWords(g)).toBe('used up: it has nothing more to give')
  })
})
