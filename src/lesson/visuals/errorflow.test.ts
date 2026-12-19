import { describe, expect, it } from 'vitest'
import type { RunError } from '../../engine/grade.ts'
import type { TraceStep } from '../../engine/types.ts'
import { assertTest, checksAt, errorFlowAt, splitMessage, tracebackLines, tryBlocks } from './errorflow.ts'
import { stackAt } from './calls.ts'
import fixture from './errorflow.fixture.json'

// The fixture traces come from the real runtime:
//  flow:    half() raises ValueError inside try, except catches it, else skipped, finally runs
//  clean:   try works, so else and finally run
//  nomatch: except KeyError does not match a ValueError, finally runs, the program stops
//  loop:    while True asks again until int() works (typed: ten, 10)
//  tb:      outer() calls inner(), which divides by zero, nobody catches it
//  asserts: two asserts pass, the third fails (expr on the assert lines)
//  withexit: int() fails inside a with block, which closes the file, then except catches it
type Run = { code: string[]; trace: TraceStep[]; error: RunError | null }
const runs = fixture as unknown as Record<'flow' | 'clean' | 'nomatch' | 'loop' | 'tb' | 'asserts' | 'withexit', Run>

const states = (v: ReturnType<typeof errorFlowAt>) => v.clauses.map((c) => `${c.kind}:${c.state}`)

describe('tryBlocks', () => {
  it('finds the clauses in order with their bodies', () => {
    const [b] = tryBlocks(runs.flow.code)
    expect(b.line).toBe(6)
    expect(b.end).toBe(15)
    expect(b.clauses.map((c) => [c.kind, c.line, c.body])).toEqual([
      ['try', 6, [7, 9]],
      ['except', 10, [11, 11]],
      ['else', 12, [13, 13]],
      ['finally', 14, [15, 15]],
    ])
  })

  it('handles a body on the same line and ends at the next statement', () => {
    const [b] = tryBlocks(['try:', '    x = 1', 'except ValueError: pass', 'print(x)'])
    expect(b.clauses.map((c) => [c.kind, c.body])).toEqual([
      ['try', [2, 2]],
      ['except', [3, 3]],
    ])
    expect(b.end).toBe(3)
  })
})

describe('errorFlowAt', () => {
  const { trace, code } = runs.flow

  it('waits before the try runs', () => {
    expect(states(errorFlowAt(trace, -1, code))).toEqual(['try:waiting', 'except:waiting', 'else:waiting', 'finally:waiting'])
  })

  it('marks the failing line and tells the path of the error', () => {
    const v = errorFlowAt(trace, 4, code)
    expect(v.clauses[0].state).toBe('now')
    expect(v.clauses[0].failedAt).toBe(8)
    expect(v.story?.type).toBe('ValueError')
    expect(v.story?.hops.map((h) => h.kind)).toEqual(['raise', 'unwind'])
    expect(v.story?.hops[0]).toMatchObject({ line: 3, func: 'half' })
    expect(v.story?.caught).toBeNull()
  })

  it('stays on the try while a function called from it runs', () => {
    expect(errorFlowAt(trace, 3, code).clauses[0].state).toBe('now')
  })

  it('jumps to the except that catches it, then skips else and runs finally', () => {
    const at = errorFlowAt(trace, 5, code)
    expect(at.clauses[1]).toMatchObject({ state: 'now', caught: true })
    expect(at.story?.caught).toBe(true)
    const fin = errorFlowAt(trace, 7, code)
    expect(states(fin)).toEqual(['try:ran', 'except:ran', 'else:skipped', 'finally:now'])
    const after = errorFlowAt(trace, 8, code)
    expect(after.done).toBe(true)
    expect(states(after)).toEqual(['try:ran', 'except:ran', 'else:skipped', 'finally:ran'])
  })

  it('runs else when nothing failed', () => {
    const { trace: t, code: c } = runs.clean
    const v = errorFlowAt(t, t.length - 1, c)
    expect(states(v)).toEqual(['try:ran', 'except:skipped', 'else:ran', 'finally:ran'])
    expect(v.story).toBeNull()
  })

  it('shows an except that was checked and did not match, and an error nobody caught', () => {
    const { trace: t, code: c, error } = runs.nomatch
    expect(errorFlowAt(t, 2, c, error).clauses[1].state).toBe('now')
    const v = errorFlowAt(t, t.length - 1, c, error)
    expect(states(v)).toEqual(['try:ran', 'except:nomatch', 'finally:ran'])
    expect(v.story?.caught).toBe(false)
    expect(v.story?.hops.map((h) => h.kind)).toEqual(['raise', 'finally', 'uncaught'])
  })

  it('starts fresh on each round of a loop', () => {
    const { trace: t, code: c } = runs.loop
    const first = errorFlowAt(t, 5, c)
    expect(first.story?.type).toBe('ValueError')
    expect(first.clauses[1]).toMatchObject({ state: 'now', caught: true })
    // Back at the while line: that pass is over.
    const back = errorFlowAt(t, 6, c)
    expect(back.done).toBe(true)
    expect(states(back)).toEqual(['try:ran', 'except:ran'])
    // Round 2: int() works, so no error story and the except waits.
    const second = errorFlowAt(t, 9, c)
    expect(second.story).toBeNull()
    expect(states(second)).toEqual(['try:now', 'except:waiting'])
  })

  it('tells the journey of an uncaught error through two functions', () => {
    const { trace: t, code: c, error } = runs.tb
    const v = errorFlowAt(t, t.length - 1, c, error)
    expect(v.block).toBeNull()
    expect(v.story?.hops.map((h) => ('func' in h ? `${h.kind}:${h.func}` : h.kind))).toEqual(['raise:inner', 'unwind:outer', 'unwind:<module>', 'uncaught'])
    // Before the end the error has not happened yet.
    expect(errorFlowAt(t, 1, c, error).story).toBeNull()
  })
})

describe('tracebackLines', () => {
  it('lists the calls oldest first, with the code of each line, then the error', () => {
    const { code, error } = runs.tb
    const tb = tracebackLines(error!, code, 'example_1.py')
    expect(tb.map((l) => l.text)).toEqual([
      'Traceback (most recent call last):',
      '  File "example_1.py", line 8, in <module>',
      '    outer(1)',
      '  File "example_1.py", line 6, in outer',
      '    return inner(k - 1)',
      '  File "example_1.py", line 2, in inner',
      '    return 10 / n',
      'ZeroDivisionError: division by zero',
    ])
    expect(tb.filter((l) => l.role === 'where').map((l) => l.line)).toEqual([2])
  })

  it('splits the error type from the message', () => {
    expect(splitMessage('ValueError: no negatives')).toEqual({ type: 'ValueError', text: 'no negatives' })
    expect(splitMessage('IndexError')).toEqual({ type: 'IndexError', text: '' })
  })
})

describe('checksAt', () => {
  const { trace, code, error } = runs.asserts

  it('reads the test of an assert without its message', () => {
    expect(assertTest('assert add(2, 2) == 5, "two and two"')).toBe('add(2, 2) == 5')
    expect(assertTest('    assert f("a, b") == [1, 2]')).toBe('f("a, b") == [1, 2]')
    expect(assertTest('print(1)')).toBeNull()
  })

  it('turns each check green as it passes, with the values compared', () => {
    const rows = checksAt(trace, 2, code)
    expect(rows.map((r) => [r.line, r.state])).toEqual([
      [4, 'pass'],
      [5, 'waiting'],
      [6, 'waiting'],
    ])
    expect(rows[0]).toMatchObject({ compared: '5 == 5', result: 'True', fresh: true })
  })

  it('marks the failing check red with its message and values at the end', () => {
    const rows = checksAt(trace, trace.length - 1, code, error)
    expect(rows.map((r) => [r.line, r.state])).toEqual([
      [4, 'pass'],
      [5, 'pass'],
      [6, 'fail'],
    ])
    expect(rows[2]).toMatchObject({ compared: '4 == 5', result: 'False', message: 'two and two' })
  })
})

describe('the stack when an error unwinds it', () => {
  it('says the frame was stopped by the error, not that it returned', () => {
    const { trace, code } = runs.flow
    const [p] = stackAt(trace, 4, code).popped
    expect(p.func).toBe('half')
    expect(p.error).toBe('ValueError')
  })
})

describe('an error leaving a with block', () => {
  it('passes the with line (the file closes) before the except catches it', () => {
    const { trace, code } = runs.withexit
    const v = errorFlowAt(trace, trace.length - 1, code)
    expect(v.story?.hops.map((h) => [h.kind, 'line' in h ? h.line : null])).toEqual([
      ['raise', 3],
      ['exit', 2],
      ['caught', 4],
    ])
    expect(v.story?.caught).toBe(true)
  })
})
