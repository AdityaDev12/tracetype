import { describe, expect, it } from 'vitest'
import type { TraceStep } from '../../engine/types.ts'
import { argFlows } from './calls.ts'
import { dotsOn, enclosing, objectsAt } from './objects.ts'
import fixture from './objects.fixture.json'

// The fixture traces come from the real runtime (scratch script, like the modules fixture):
//  pets:   class Pet (sound, __init__, speak) and class Cat(Pet) with super().__init__,
//          tom = Cat('Tom', 9), tom.speak() found in Pet, tom.lives = 8, then an AttributeError
//  values: a str and a list with the methods option (py-66)
//  nested: a Shelf whose add() appends Book objects to self.books
type Run = { code: string[]; trace: TraceStep[] }
const runs = fixture as unknown as Record<'pets' | 'values' | 'nested', Run>
const at = (name: keyof typeof runs, index: number) => objectsAt(runs[name].trace, index, runs[name].code)

describe('reading the code', () => {
  it('finds the class and def a line sits in', () => {
    const code = runs.pets.code
    expect(enclosing(code, 5)).toEqual({ cls: 'Pet', def: '__init__' })
    expect(enclosing(code, 15)).toEqual({ cls: 'Cat', def: '__init__' })
    expect(enclosing(code, 12)).toEqual({ cls: 'Cat' })
    expect(enclosing(code, 19)).toEqual({})
  })

  it('finds the dots on a line, and which ones set', () => {
    expect(dotsOn('        self.name = name')).toEqual([{ owner: 'self', attr: 'name', set: true }])
    expect(dotsOn('    self.count += 1')).toEqual([{ owner: 'self', attr: 'count', set: true }])
    expect(dotsOn('print(rex.speak(), "a.b")')).toEqual([{ owner: 'rex', attr: 'speak', set: false }])
    expect(dotsOn('        super().__init__(name)')).toEqual([{ owner: 'super()', attr: '__init__', set: false }])
    expect(dotsOn('ok = self.size == 3')).toEqual([{ owner: 'self', attr: 'size', set: false }])
  })
})

describe('objectsAt', () => {
  it('is empty before the first step', () => {
    expect(at('pets', -1)).toEqual({ classes: [], instances: [], lookups: [], values: [], notes: [] })
  })

  it('a class line makes a class box with its methods and class attributes', () => {
    const v = at('pets', 0)
    expect(v.classes).toHaveLength(1)
    expect(v.classes[0]).toMatchObject({ name: 'Pet', bases: [], count: 0, fresh: true })
    expect(v.classes[0].methods.map((m) => m.name)).toEqual(['__init__', 'speak'])
    expect(v.classes[0].attrs.map((a) => [a.name, a.value.repr])).toEqual([['sound', "'...'"]])
    expect(v.notes[0]).toMatch(/^class Pet: Python made the class Pet with the methods __init__ and speak/)
    const cat = at('pets', 1).classes[1]
    expect(cat.bases).toEqual([{ name: 'Pet', ref: v.classes[0].ref }])
    expect(at('pets', 1).notes[0]).toMatch(/It is a kind of Pet/)
  })

  it('calling the class makes an empty object, and __init__ fills it through self', () => {
    const v = at('pets', 2)
    expect(v.instances).toHaveLength(1)
    const tom = v.instances[0]
    expect(tom).toMatchObject({ label: 'Cat object', cls: 'Cat', isSelf: true, fresh: true, names: [] })
    expect(tom.attrs.map((a) => [a.name, a.value.repr, a.used])).toEqual([['name', "'Tom'", true]])
    expect(v.notes[0]).toBe("Cat('Tom', 9) made a new Cat object. Python made it empty, then ran __init__ with self pointing at it.")
    expect(v.notes[1]).toMatch(/puts name = 'Tom' in the Cat object itself/)
    // Pet's __init__ runs the line, Cat's __init__ waits for it (super()).
    const running = v.classes.map((c) => c.methods.filter((m) => m.running).map((m) => [m.name, m.top]))
    expect(running).toEqual([[['__init__', true]], [['__init__', false]]])
  })

  it('super() starts the lookup in the parent class', () => {
    const v = at('pets', 3)
    expect(v.lookups).toEqual([
      { code: 'super().__init__', attr: '__init__', mode: 'read', found: 'class Pet', path: [expect.objectContaining({ label: 'class Pet', has: true })] },
    ])
    expect(v.classes[0].methods.find((m) => m.name === '__init__')?.used).toBe(true)
  })

  it('a new attribute is marked new, and the name points at the object once __init__ is done', () => {
    expect(at('pets', 4).instances[0].attrs.find((a) => a.name === 'lives')).toMatchObject({ fresh: true, used: true })
    const v = at('pets', 5)
    expect(v.instances[0]).toMatchObject({ names: ['tom'], isSelf: false, fresh: false })
    expect(v.notes).toEqual(['__init__ is done, and tom now points at the new Cat object.'])
  })

  it('the lookup path climbs from the object to its class to the parent class', () => {
    const v = at('pets', 7)
    expect(v.lookups[0].path.map((p) => [p.label, p.has])).toEqual([
      ['Cat object', false],
      ['class Cat', false],
      ['class Pet', true],
    ])
    expect(v.notes[0]).toBe('tom.speak: not in the Cat object, not in class Cat, found in class Pet.')
    // Inside speak, self.sound is found in Cat, which overrides Pet's sound.
    const inside = at('pets', 6)
    expect(inside.lookups.map((l) => [l.code, l.found])).toEqual([
      ['self.name', 'Cat object'],
      ['self.sound', 'class Cat'],
    ])
    expect(inside.notes).toContain('Inside speak(), self is the Cat object (the same object as tom).')
  })

  it('setting an attribute from outside changes the object, with the old value', () => {
    const v = at('pets', 8)
    expect(v.instances[0].attrs.find((a) => a.name === 'lives')).toMatchObject({ was: '9', used: true })
    expect(v.lookups[0]).toMatchObject({ mode: 'set', found: 'Cat object' })
  })

  it('objects inside objects: labels, what holds them, and where attributes point', () => {
    const v = at('nested', 9)
    expect(v.instances.map((o) => o.label)).toEqual(['Shelf object', 'Book 1', 'Book 2'])
    const shelf = v.instances[0]
    expect(shelf.attrs[0]).toMatchObject({ name: 'books', points: ['Book 1', 'Book 2'] })
    expect(v.instances[1].heldBy).toEqual(['Shelf object.books[0]'])
    expect(v.instances[2].heldBy).toEqual(['Shelf object.books[1]'])
    expect(at('nested', 5).instances[1].names).toEqual(['book in add()'])
    expect(at('nested', 4).notes[0]).toMatch(/^Book\('Dune'\) made a new Book 1/)
  })

  it('plain values are objects too: their type and methods, the used one first', () => {
    const v = at('values', 1)
    expect(v.values.map((x) => [x.names, x.type])).toEqual([
      [['word'], 'str'],
      [['loud'], 'str'],
    ])
    expect(v.notes).toEqual(['word.upper(): upper is one of the 47 methods of a str. It works on word, the object before the dot.'])
    expect(v.values[0].used).toEqual(['upper'])
    expect(v.values[0].methods[0]).toBe('upper')
    expect(v.values[0].total).toBeGreaterThan(40)
    expect(at('values', 3).values[2]).toMatchObject({ names: ['nums'], type: 'list', used: ['sort'] })
    expect(at('pets', 0).values).toEqual([])
  })
})

describe('the stack panel with methods', () => {
  it('self comes from before the dot, or is the new object for __init__', () => {
    const t = runs.pets.trace
    const call = (i: number, func: string) => t[i].events!.find((e) => e.kind === 'call' && e.func === func) as Parameters<typeof argFlows>[0]
    const init = argFlows(call(2, '__init__'), runs.pets.code[18], null)
    expect(init.map((a) => [a.param, a.how])).toEqual([
      ['self', 'new'],
      ['name', 'position'],
      ['lives', 'position'],
    ])
    const speak = argFlows(call(6, 'speak'), runs.pets.code[19], null)
    expect(speak.map((a) => [a.param, a.how])).toEqual([['self', 'self']])
  })
})
