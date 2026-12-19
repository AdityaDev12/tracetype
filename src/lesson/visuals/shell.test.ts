import { describe, expect, it } from 'vitest'
import type { ShellReplay } from '../../engine/types.ts'
import { nextPrompt, shellAt } from './shell.ts'

const replay: ShellReplay = {
  title: 't',
  folder: 'proj',
  note: 'n',
  steps: [
    { cmd: 'python3 -m venv .venv', out: '', explain: 'make it', state: { venv: true, active: false, packages: ['pip'] } },
    { cmd: 'source .venv/bin/activate', out: '', explain: 'on', state: { venv: true, active: true, packages: ['pip'] } },
    { cmd: 'pip install pandas', out: 'Successfully installed numpy pandas', explain: 'get', state: { venv: true, active: true, packages: ['numpy', 'pandas', 'pip'] } },
    { cmd: 'deactivate', out: '', explain: 'off', state: { venv: true, active: false, packages: ['numpy', 'pandas', 'pip'] } },
  ],
}

describe('shellAt', () => {
  it('starts with no folder and an empty terminal', () => {
    expect(shellAt(replay, -1)).toMatchObject({ lines: [], state: { venv: false, active: false, packages: [] }, explain: null })
    expect(nextPrompt(replay, -1)).toBe('proj %')
  })

  it('shows each command with the prompt it was typed at', () => {
    const v = shellAt(replay, 2)
    expect(v.lines.map((l) => l.prompt)).toEqual(['proj %', 'proj %', '(.venv) proj %'])
    expect(v.lines.map((l) => l.current)).toEqual([false, false, true])
    expect(v.added).toEqual(['numpy', 'pandas'])
    expect(v.switched).toBe(false)
    expect(v.explain).toBe('get')
  })

  it('knows when the venv is switched on and off', () => {
    expect(shellAt(replay, 1)).toMatchObject({ switched: true, added: [] })
    expect(nextPrompt(replay, 1)).toBe('(.venv) proj %')
    expect(shellAt(replay, 3).switched).toBe(true)
    expect(nextPrompt(replay, 3)).toBe('proj %')
    expect(shellAt(replay, 0).added).toEqual(['pip'])
  })
})
