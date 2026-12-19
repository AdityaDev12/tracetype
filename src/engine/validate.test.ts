import { describe, expect, it } from 'vitest'
import project from '../../content/projects/py-u1-project.json'
import capstone from '../../content/projects/py-capstone.json'
import lesson from '../../content/lessons/python/py-01-variables.json'
import { authored, canonicalJson } from './hash.ts'
import { validateLesson, validateProject } from './validate.ts'

const clone = () => JSON.parse(JSON.stringify(lesson))

describe('validateLesson (format v2)', () => {
  it('accepts lesson 1', () => {
    expect(validateLesson(lesson)).toEqual([])
  })

  it('fails a lesson that is missing a step', () => {
    const l = clone()
    delete l.parsons
    expect(validateLesson(l).join()).toMatch(/"parsons" needs at least 1/)
  })

  it('fails a lesson under the minimum counts', () => {
    const l = clone()
    l.quiz = l.quiz.slice(0, 5)
    l.examples = l.examples.slice(0, 2)
    const errors = validateLesson(l).join()
    expect(errors).toMatch(/"quiz" needs at least 6/)
    expect(errors).toMatch(/"examples" needs at least 3/)
  })

  it('checks visuals and knobs', () => {
    const l = clone()
    l.examples[0].visuals = ['memory', 'sparkles']
    l.examples[0].knobs = [
      { line: 2, find: '18', label: 'temp', kind: 'number' },
      { line: 1, find: '"Paris"', label: 'city', kind: 'text' },
      { line: 1, find: 'city', label: 'x', kind: 'number' },
    ]
    const errors = validateLesson(l).join()
    expect(errors).toMatch(/visuals must be a list/)
    expect(errors).toMatch(/knobs\[1\].find must be part of line 1/)
    expect(errors).toMatch(/knobs\[2\].find must be a number/)
    expect(errors).not.toMatch(/knobs\[0\]/)
  })

  it('needs seeded files for the files panel', () => {
    const l = clone()
    l.examples[0].visuals = ['files']
    expect(validateLesson(l).join()).toMatch(/examples\[0\] shows the files panel, so it needs "files"/)
    l.examples[0].files = {}
    expect(validateLesson(l).join()).not.toMatch(/files panel/)
  })

  it('checks the terminal replay in the intro', () => {
    const l = clone()
    const state = { venv: true, active: false, packages: ['pip'] }
    ;(l.intro as Record<string, unknown>).shell = { title: 't', folder: 'proj', note: 'n', steps: [{ cmd: 'python3 -m venv .venv', out: '', explain: 'x', state }] }
    expect(validateLesson(l).join()).not.toMatch(/intro.shell/)
    ;(l.intro as Record<string, unknown>).shell = { title: 't', folder: 'proj', note: 'n', steps: [{ cmd: '', out: '', explain: 'x', state: { venv: 1 } }] }
    const errors = validateLesson(l).join()
    expect(errors).toMatch(/intro.shell.steps\[0\] needs cmd, out and explain/)
    expect(errors).toMatch(/intro.shell.steps\[0\].state needs venv, active and packages/)
  })

  it('needs raises when a predict program errors', () => {
    const l = clone()
    l.predict[0].gen.error = { type: 'NameError', message: 'NameError: x', line: 1 }
    expect(validateLesson(l).join()).toMatch(/Add "raises": true/)
  })

  it('needs an intro with an analogy', () => {
    const l = clone()
    l.intro.analogy = ''
    expect(validateLesson(l).join()).toMatch(/analogy/)
  })

  it('checks investigate answers against the real trace', () => {
    const l = clone()
    const q = l.investigate.find((x: { verify?: unknown }) => x.verify)
    q.answer = (q.answer + 1) % q.options.length
    expect(validateLesson(l).join()).toMatch(/real value/)
  })

  it('needs generated data on code items', () => {
    const l = clone()
    delete l.examples[0].gen
    expect(validateLesson(l).join()).toMatch(/examples\[0\]\.gen is missing/)
  })

  it('counts faded blanks against answers', () => {
    const l = clone()
    l.faded[1].answers = ['12']
    expect(validateLesson(l).join()).toMatch(/blanks/)
  })

  it('rejects em dashes in authored text', () => {
    const l = clone()
    l.summary = 'a — b'
    expect(validateLesson(l).join()).toMatch(/dash/)
  })

  it('requires https links', () => {
    const l = clone()
    l.links = [{ title: 'x', url: 'http://docs.python.org/3/' }]
    expect(validateLesson(l).join()).toMatch(/https/)
  })
})

describe('validateProject', () => {
  it('accepts the unit 1 project', () => {
    expect(validateProject(project)).toEqual([])
  })

  it('wants 20 to 40 lines', () => {
    expect(validateProject({ ...project, solution: project.solution.slice(0, 5) }).join()).toMatch(/20 to 40/)
  })
})

describe('canonical hash input', () => {
  it('sorts keys and drops gen, like the Python side', () => {
    expect(canonicalJson(authored({ b: 1, a: ['x', { d: 2, c: 'é' }], gen: { hash: 'z' } }))).toBe(
      '{"a":["x",{"c":"é","d":2}],"b":1}',
    )
  })
})

describe('validateProject for a capstone', () => {
  it('accepts the core capstone', () => {
    expect(validateProject(capstone)).toEqual([])
  })

  it('needs a nudge, a bigger hint, code and tests on every step', () => {
    const steps = capstone.steps.map((s, i) => (i === 2 ? { ...s, nudge: '', tests: [] } : s))
    const errors = validateProject({ ...capstone, steps }).join('\n')
    expect(errors).toMatch(/steps\[2\] needs a nudge/)
    expect(errors).toMatch(/steps\[2\]\.tests needs at least one test/)
  })

  it('needs 6 to 8 steps and a solution built from them', () => {
    expect(validateProject({ ...capstone, steps: capstone.steps.slice(0, 5) }).join()).toMatch(/6 to 8 steps/)
    expect(validateProject({ ...capstone, solution: [...capstone.solution, 'print(1)'] }).join()).toMatch(/starter followed by every step/)
  })
})
