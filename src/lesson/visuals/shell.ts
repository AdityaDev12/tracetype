import type { ShellReplay, ShellState } from '../../engine/types.ts'

// The terminal replay (Unit 11, py-65): shell commands shown one at a time
// with the output they really gave on a real computer (they never run here),
// and the project folder after each one: is there a .venv, is it switched on,
// and which packages sit in its site-packages folder.

export interface ShellLine {
  /** The prompt before the command, like "(.venv) my_project %". */
  prompt: string
  cmd: string
  out: string
  /** The command shown last (the one just "run"). */
  current: boolean
}

export interface ShellView {
  lines: ShellLine[]
  state: ShellState
  /** Packages that appeared with the current command. */
  added: string[]
  /** The venv was switched on or off by the current command. */
  switched: boolean
  explain: string | null
}

const START: ShellState = { venv: false, active: false, packages: [] }

/** The terminal after `index` commands have run (-1: none yet). */
export function shellAt(replay: ShellReplay, index: number): ShellView {
  const n = Math.min(index, replay.steps.length - 1)
  const lines: ShellLine[] = []
  let before = START
  for (let i = 0; i <= n; i++) {
    const s = replay.steps[i]
    lines.push({ prompt: `${before.active ? '(.venv) ' : ''}${replay.folder} %`, cmd: s.cmd, out: s.out, current: i === n })
    if (i < n) before = s.state
  }
  if (n < 0) return { lines, state: START, added: [], switched: false, explain: null }
  const state = replay.steps[n].state
  return {
    lines,
    state,
    added: state.packages.filter((p) => !before.packages.includes(p)),
    switched: state.active !== before.active,
    explain: replay.steps[n].explain,
  }
}

/** The prompt waiting for the next command. */
export function nextPrompt(replay: ShellReplay, index: number): string {
  const v = shellAt(replay, index)
  return `${v.state.active ? '(.venv) ' : ''}${replay.folder} %`
}
