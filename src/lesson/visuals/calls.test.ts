import { describe, expect, it } from 'vitest'
import type { TraceStep } from '../../engine/types.ts'
import { callArgsText, codeOnly, functionAround, localNames, namesRead, namesStored, parseCall, scopeAt, splitArgs, stackAt, waitingLines } from './calls.ts'
import fixture from './calls.fixture.json'

// The fixture traces come from the real runtime (src/languages/python/runtime.py):
//  defaults: def add(a, b=10) called as add(2) and add(1, b=5)
//  nested:   quad(n) calls double(n) twice
//  unbound:  count += 1 inside a function, with a global count
type Run = { code: string[]; trace: TraceStep[]; error: { message: string; line: number | null } | null }
const runs = fixture as unknown as Record<'defaults' | 'nested' | 'unbound', Run>

describe('reading a call in the code', () => {
  it('finds the brackets of a call, skipping brackets and commas inside', () => {
    expect(callArgsText('t = add(2, (3, 4)) * 3', 'add')).toBe('2, (3, 4)')
    expect(callArgsText('print(len(x), "a)b")', 'print')).toBe('len(x), "a)b"')
    expect(callArgsText('x = obj.add(1)', 'add')).toBeNull()
    expect(splitArgs('1, "a, b", [2, 3], k=4')).toEqual(['1', '"a, b"', '[2, 3]', 'k=4'])
  })

  it('counts positional arguments and names the keyword ones', () => {
    expect(parseCall('u = add(1, b=5)', 'add')).toEqual({ positional: 1, keywords: ['b'] })
    expect(parseCall('add(x == 1)', 'add')).toEqual({ positional: 1, keywords: [] })
    expect(parseCall('add(*nums)', 'add')).toBeNull()
    expect(parseCall('greet()', 'greet')).toEqual({ positional: 0, keywords: [] })
  })
})

describe('the call stack', () => {
  const { code, trace } = runs.defaults

  it('pushes a frame on a call and says how each parameter got its value', () => {
    const v = stackAt(trace, 1, code)
    expect(v.frames).toHaveLength(1)
    expect(v.mainLine).toBe(5)
    expect(v.frames[0]).toMatchObject({ func: 'add', from: 5, top: true })
    expect(v.frames[0].args).toEqual([
      { param: 'a', value: '2', how: 'position' },
      { param: 'b', value: '10', how: 'default' },
    ])
    const kw = stackAt(trace, 4, code)
    expect(kw.frames[0].args?.map((a) => a.how)).toEqual(['position', 'keyword'])
  })

  it('shows the return value on the last line, then pops the frame', () => {
    expect(stackAt(trace, 2, code).frames[0].returning).toBe('12')
    const after = stackAt(trace, 3, code)
    expect(after.frames).toHaveLength(0)
    expect(after.popped).toEqual([{ func: 'add', value: '12', to: 5, names: ['a', 'b', 's'] }])
    expect(stackAt(trace, 0, code).popped).toEqual([])
  })

  it('stacks frames several deep, with the line each one waits on', () => {
    const n = runs.nested
    const deep = stackAt(n.trace, 2, n.code)
    expect(deep.frames.map((f) => f.func)).toEqual(['quad', 'double'])
    expect(deep.frames.map((f) => f.from)).toEqual([8, 5])
    expect(deep.frames[0].top).toBe(false)
    expect(deep.frames[0].args).toEqual([{ param: 'n', value: '3', how: 'position' }])
    expect(deep.frames[1].returning).toBe('6')
    expect(waitingLines(n.trace[2])).toEqual(new Map([[8, 'quad'], [5, 'double']]))
    const back = stackAt(n.trace, 3, n.code)
    expect(back.popped.map((p) => [p.func, p.value, p.to])).toEqual([['double', '6', 5]])
    expect(back.frames[0].locals.find((l) => l.name === 'd')).toMatchObject({ isNew: true })
  })
})

describe('reading names in a line', () => {
  it('blanks strings and comments but keeps f-string holes', () => {
    expect(codeOnly('print("total", x)  # note').trim()).toBe('print( , x)')
    expect(namesRead('print(f"{name}: {score:.1f}")')).toEqual(['print', 'name', 'score'])
    expect(namesRead("print('rate is', rate)")).toEqual(['print', 'rate'])
  })

  it('leaves out stored names, keyword argument names and keywords', () => {
    expect(namesRead('total = price * qty')).toEqual(['price', 'qty'])
    expect(namesRead('print(a, sep="")')).toEqual(['print', 'a'])
    expect(namesRead('count += 1')).toEqual(['count'])
    expect(namesRead('for x in items:')).toEqual(['items'])
    expect(namesRead('if n > 0 and not done:')).toEqual(['n', 'done'])
    expect(namesRead('def area(w, h):')).toEqual([])
    expect(namesRead('return w * h')).toEqual(['w', 'h'])
  })

  it('finds stored names', () => {
    expect(namesStored('a, b = pair')).toEqual(['a', 'b'])
    expect(namesStored('n += 1')).toEqual(['n'])
    expect(namesStored('for i, x in enumerate(xs):')).toEqual(['i', 'x'])
    expect(namesStored('print(x == 1)')).toEqual([])
  })

  it('knows which names a function makes local', () => {
    const code = ['rate = 2', 'def f(a, b=1):', '    global rate', '    c = a + b', '    rate = c', '    return c']
    const { locals, globals } = localNames(code, 'f')
    expect([...locals].sort()).toEqual(['a', 'b', 'c'])
    expect([...globals]).toEqual(['rate'])
    expect(functionAround(code, 4)).toBe('f')
    expect(functionAround(code, 1)).toBeNull()
  })
})

describe('the scope rings', () => {
  it('finds a parameter in the local scope, a function in global, print in built-in', () => {
    const { code, trace } = runs.defaults
    const inside = scopeAt(trace, 1, code)
    expect(inside.func).toBe('add')
    expect(inside.lookups.map((l) => [l.name, l.where])).toEqual([
      ['a', 'local'],
      ['b', 'local'],
    ])
    const top = scopeAt(trace, 3, code)
    expect(top.local).toBeNull()
    expect(top.lookups.map((l) => [l.name, l.where])).toEqual([['add', 'global']])
    expect(top.gone?.names).toEqual(['a', 'b', 's'])
    const end = scopeAt(trace, 7, code)
    expect(end.lookups.map((l) => l.where)).toEqual(['builtin', 'global', 'global'])
    expect(end.lookups[0].tried).toEqual(['global', 'builtin'])
    expect(end.builtins).toEqual(['print'])
  })

  it('reports a local read before it has a value', () => {
    const { code, trace, error } = runs.unbound
    const v = scopeAt(trace, trace.length - 1, code, error)
    expect(v.unbound).toEqual({ name: 'count', func: 'bump', line: 3 })
    expect(scopeAt(trace, 0, code, error).unbound).toBeNull()
  })
})
