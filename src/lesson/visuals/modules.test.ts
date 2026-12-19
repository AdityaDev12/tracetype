import { describe, expect, it } from 'vitest'
import type { TraceStep } from '../../engine/types.ts'
import { dirOf, dottedUses, modulesAt } from './modules.ts'
import fixture from './modules.fixture.json'

// The fixture traces come from the real runtime:
//  stdlib: import math, from math import sqrt as root and pi, math.floor, import math as m
//  own:    import shapes twice (shapes.py prints once), use it, change SIDE, from shapes import square
type Run = { code: string[]; files: Record<string, string>; trace: TraceStep[] }
const runs = fixture as unknown as Record<'stdlib' | 'own', Run>
const at = (name: keyof typeof runs, index: number) => {
  const r = runs[name]
  return modulesAt(r.trace, index, r.code, r.files)
}

describe('modulesAt', () => {
  it('is empty before the first step', () => {
    expect(at('stdlib', -1)).toEqual({ boxes: [], copied: [], notes: [] })
  })

  it('import makes a module box and a name that points at it', () => {
    const v = at('stdlib', 0)
    expect(v.boxes).toHaveLength(1)
    expect(v.boxes[0]).toMatchObject({ name: 'math', source: 'python', fresh: true, reused: false, boundTo: ['math'], loadedAt: 1 })
    expect(v.boxes[0].more).toBeGreaterThan(0)
    expect(v.notes[0]).toMatch(/^import math: Python loaded it, and made the name math point at it/)
  })

  it('from copies names into the program, with as renaming one', () => {
    const v = at('stdlib', 1)
    expect(v.copied.map((c) => [c.name, c.original, c.module, c.fresh])).toEqual([
      ['root', 'sqrt', 'math', true],
      ['pi', 'pi', 'math', true],
    ])
    const sqrt = v.boxes[0].names.find((n) => n.name === 'sqrt')
    expect(sqrt?.copiedTo).toEqual(['root'])
    expect(v.boxes[0].reused).toBe(true)
    expect(v.notes[0]).toMatch(/math was already loaded \(line 1\).*copied the names root, pi/)
  })

  it('marks the name a line reads with a dot', () => {
    const v = at('stdlib', 3)
    expect(v.boxes[0].names.filter((n) => n.used).map((n) => n.name)).toEqual(['floor'])
    expect(v.copied.every((c) => !c.fresh)).toBe(true)
  })

  it('import as gives the same module a second name', () => {
    const v = at('stdlib', 4)
    expect(v.boxes).toHaveLength(1)
    expect(v.boxes[0].boundTo).toEqual(['math', 'm'])
    expect(v.notes[0]).toMatch(/already loaded at line 1, so Python reused the same module and called it m/)
  })

  it('your own file: loaded and run once, with its names and values', () => {
    const v = at('own', 0)
    const b = v.boxes[0]
    expect(b).toMatchObject({ name: 'shapes', source: 'yours', file: 'shapes.py', modname: 'shapes', fresh: true })
    expect(b.names.map((n) => [n.name, n.value?.repr])).toEqual([
      ['SIDE', '4'],
      ['square', '<function square>'],
    ])
    expect(b.text).toContain('def square(n):')
    expect(v.notes[0]).toMatch(/found shapes.py in the folder, ran it from top to bottom/)
    const again = at('own', 1)
    expect(again.boxes[0]).toMatchObject({ fresh: false, reused: true })
    expect(again.notes[0]).toMatch(/the file did not run again/)
  })

  it('shows a changed module value, and from on a loaded file', () => {
    expect(at('own', 3).boxes[0].names[0].value?.repr).toBe('5')
    const v = at('own', 4)
    expect(v.copied).toMatchObject([{ name: 'square', module: 'shapes', fresh: true }])
    expect(v.boxes[0].names.find((n) => n.name === 'square')?.copiedTo).toEqual(['square'])
  })
})

describe('dottedUses', () => {
  it('finds attribute reads of module names, not inside strings or longer names', () => {
    expect([...dottedUses('x = math.sqrt(m.pi) + mymath.e', ['math', 'm'])].sort()).toEqual(['pi', 'sqrt'])
    expect([...dottedUses('print("math.tau")', ['math'])]).toEqual([])
  })
})

describe('dirOf', () => {
  it('spots dir() on a module name', () => {
    expect(dirOf('names = [n for n in dir(math) if n]', ['math'])).toBe(true)
    expect(dirOf('print(dir( m ))', ['m'])).toBe(true)
    expect(dirOf('print(dir())', ['math'])).toBe(false)
    expect(dirOf('print("dir(math)")', ['math'])).toBe(false)
  })
})
