import { describe, expect, it } from 'vitest'
import type { TraceStep } from '../../engine/types.ts'
import { fileLines, filesAt, folderAt, normPath, pathText, shortRepr, withBlocks, type FileView } from './files.ts'
import fixture from './files.fixture.json'

// The fixture traces come from the real runtime:
//  read:  readline() takes the first line, then a for loop reads the rest
//  write: "w" empties a file, two writes with one newline, then "a" adds a line
//  with:  a with block writes a line and closes the file on the way out
//  paths: Path("data") / "marks.csv" points at a seeded file, / "new.txt" at nothing
type Run = { code: string[]; files: Record<string, string>; trace: TraceStep[] }
const runs = fixture as unknown as Record<'read' | 'write' | 'with' | 'paths', Run>

const file = (name: keyof typeof runs, index: number, path: string): FileView => {
  const r = runs[name]
  const e = filesAt(r.trace, index, r.files).entries.find((x) => x.kind === 'file' && x.path === path)
  if (!e || e.kind !== 'file') throw new Error(`no file ${path}`)
  return e
}
const text = (f: FileView, kind: string) =>
  f.lines
    .flatMap((l) => l.segments)
    .filter((s) => s.kind === kind)
    .map((s) => s.text)
    .join('')

describe('folderAt', () => {
  it('uses the seed before the first step and the latest snapshot after', () => {
    const r = runs.write
    expect(folderAt(r.trace, -1, r.files)).toEqual({ 'log.txt': 'old text\n' })
    expect(folderAt(r.trace, 3, r.files)).toEqual({ 'log.txt': 'onetwo\n' })
  })
})

describe('the read cursor', () => {
  it('starts at the top when the file opens', () => {
    const f = file('read', 0, 'todo.txt')
    expect(f.handle).toMatchObject({ mode: 'r', closed: false, read: 0, names: ['f'] })
    expect(f.lines[0].cursor).toBe(0)
    expect(text(f, 'read')).toBe('')
  })

  it('readline() moves it past the first line', () => {
    const f = file('read', 1, 'todo.txt')
    expect(text(f, 'justread')).toBe('milk\n')
    expect(f.lines[1].cursor).toBe(0)
  })

  it('moves one line per round of the for loop, even though tell() cannot say where', () => {
    const f = file('read', 2, 'todo.txt')
    expect(text(f, 'read')).toBe('milk\n')
    expect(text(f, 'justread')).toBe('eggs\n')
    expect(f.lines[2].cursor).toBe(0)
    const end = file('read', 6, 'todo.txt')
    expect(end.atEnd).toBe(true)
    expect(end.lines[end.lines.length - 1]).toEqual({ segments: [], cursor: 0 })
  })

  it('goes away when the file is closed', () => {
    const f = file('read', 7, 'todo.txt')
    expect(f.handle?.closed).toBe(true)
    expect(f.lines.some((l) => l.cursor !== undefined)).toBe(false)
  })
})

describe('writing', () => {
  it('"w" empties a file that had text', () => {
    const f = file('write', 0, 'log.txt')
    expect(f.wiped).toBe(true)
    expect(f.text).toBe('')
    expect(f.handle?.mode).toBe('w')
  })

  it('marks what each write added, and write() adds no newline', () => {
    expect(file('write', 1, 'log.txt').fresh).toBe('one')
    const f = file('write', 2, 'log.txt')
    expect(f.fresh).toBe('two\n')
    expect(f.lines).toHaveLength(1)
    expect(text(f, 'plain')).toBe('one')
    expect(text(f, 'fresh')).toBe('two\n')
  })

  it('marks text that is written but not saved until the file is closed', () => {
    const f = file('write', 2, 'log.txt')
    expect(f.handle?.unsaved).toBe(7)
    expect(f.lines.flatMap((l) => l.segments).filter((s) => s.unsaved).map((s) => s.text).join('')).toBe('onetwo\n')
    const closed = file('write', 3, 'log.txt')
    expect(closed.lines.flatMap((l) => l.segments).some((s) => s.unsaved)).toBe(false)
  })

  it('"a" adds to the end', () => {
    const f = file('write', 5, 'log.txt')
    expect(f.handle?.mode).toBe('a')
    expect(f.wiped).toBe(false)
    expect(f.fresh).toBe('three\n')
    expect(f.text).toBe('onetwo\nthree\n')
  })
})

describe('with blocks', () => {
  it('finds the block and its body', () => {
    expect(withBlocks(runs.with.code)).toEqual([{ line: 1, end: 2 }])
    expect(withBlocks(['for x in y:', '    with open(x) as f:', '        a = 1', '', '        b = 2', '    c = 3'])).toEqual([{ line: 2, end: 5 }])
  })

  it('the file is new and open inside the block, closed after it', () => {
    const r = runs.with
    const inside = file('with', 1, 'out.txt')
    expect(inside.handle?.closed).toBe(false)
    expect(filesAt(r.trace, 1, r.files).open).toBe(1)
    expect(file('with', 0, 'out.txt').isNew).toBe(true)
    expect(r.trace[2].line).toBe(1) // Python goes back to the with line to close the file
    expect(file('with', 2, 'out.txt').handle?.closed).toBe(true)
  })
})

describe('paths', () => {
  it('reads the text of a Path value', () => {
    expect(pathText({ repr: "PosixPath('data/a.csv')", type: 'PosixPath' })).toBe('data/a.csv')
    expect(pathText({ repr: "'data'", type: 'str' })).toBeNull()
    expect(normPath('./data//a.csv')).toBe('data/a.csv')
  })

  it('builds the path piece by piece and says what it points at', () => {
    const r = runs.paths
    const v = filesAt(r.trace, 2, r.files)
    expect(v.paths.map((p) => [p.name, p.parts, p.target, p.changed])).toEqual([
      ['folder', ['data'], 'folder', false],
      ['p', ['data', 'marks.csv'], 'file', true],
    ])
    const q = filesAt(r.trace, 3, r.files).paths.find((p) => p.name === 'q')
    expect(q?.target).toBe('missing')
  })

  it('shows the folder as a tree', () => {
    const r = runs.paths
    const v = filesAt(r.trace, 2, r.files)
    expect(v.entries.map((e) => [e.kind, e.path, e.depth, e.pointed])).toEqual([
      ['folder', 'data', 0, true],
      ['file', 'data/marks.csv', 1, true],
      ['file', 'readme.txt', 0, false],
    ])
  })
})

describe('fileLines', () => {
  it('keeps a line without a newline at the end', () => {
    const lines = fileLines('a\nbc')
    expect(lines.map((l) => l.segments.map((s) => (s.nl ? '↵' : s.text)).join(''))).toEqual(['a↵', 'bc'])
  })

  it('puts the cursor inside a line after read(n)', () => {
    const lines = fileLines('hello\n', { cursor: 3, before: 0 })
    expect(lines[0].cursor).toBe(3)
    expect(lines[0].segments.map((s) => [s.text, s.kind])).toEqual([
      ['hel', 'justread'],
      ['lo', 'plain'],
      ['\n', 'plain'],
    ])
  })
})

describe('shortRepr', () => {
  it('shortens a file object and leaves other values alone', () => {
    expect(shortRepr("<_io.TextIOWrapper name='a.txt' mode='w' encoding='utf-8'>")).toBe("<file name='a.txt' mode='w'>")
    expect(shortRepr("'a.txt'")).toBe("'a.txt'")
  })
})
