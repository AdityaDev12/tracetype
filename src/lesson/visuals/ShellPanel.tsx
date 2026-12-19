import { useState } from 'react'
import { Terminal } from '../../design/Terminal.tsx'
import type { ShellReplay } from '../../engine/types.ts'
import { nextPrompt, shellAt } from './shell.ts'

// py-65: terminal commands replayed one at a time, with the folder they change.
// The logic lives in shell.ts.

function PackagesDiagram({ replay, index }: { replay: ShellReplay; index: number }) {
  const v = shellAt(replay, index)
  const { venv, active, packages } = v.state
  return (
    <Terminal title="where packages live" label={active ? '.venv is on' : venv ? '.venv is off' : 'no .venv yet'} className="viz-venv">
      <ul className="venv-tree" aria-label="the project folder">
        <li className="venv-row">
          <span className="venv-folder">{replay.folder}/</span>
          <span className="venv-note">your project</span>
        </li>
        {!venv ? (
          <li className="venv-row venv-missing" style={{ marginLeft: 18 }}>
            .venv/ <span className="venv-note">not made yet</span>
          </li>
        ) : (
          <>
            <li className={`venv-row${active ? ' on' : ''}`} style={{ marginLeft: 18 }}>
              <span className="venv-folder">.venv/</span>
              <span className="venv-note">{active ? 'switched on in this terminal' : 'a folder, switched off'}</span>
            </li>
            <li className={`venv-row${active ? ' on' : ''}`} style={{ marginLeft: 36 }}>
              <span className="venv-folder">bin/python</span>
              <span className="venv-note">{active ? '← python and pip mean these now' : ''}</span>
            </li>
            <li className="venv-row" style={{ marginLeft: 36 }}>
              <span className="venv-folder">lib/python3.14/site-packages/</span>
              <span className="venv-note">import looks here</span>
            </li>
            <li style={{ marginLeft: 54 }}>
              <ul className="venv-pkgs" aria-label="installed packages">
                {packages.map((p) => (
                  <li key={p} className={`venv-pkg${v.added.includes(p) ? ' fresh' : ''}`}>
                    {p}
                  </li>
                ))}
              </ul>
            </li>
          </>
        )}
      </ul>
      <p className="venv-python">
        {active ? (
          <>
            <code>python</code> runs <code>{replay.folder}/.venv/bin/python</code>, with this project's packages.
          </>
        ) : (
          <>
            <code>python3</code> runs the Python installed on the computer, not the project's.
          </>
        )}
      </p>
    </Terminal>
  )
}

/** The terminal replay with Back and Next buttons, and the folder picture. */
export function ShellPanel({ replay }: { replay: ShellReplay }) {
  const [index, setIndex] = useState(-1)
  const v = shellAt(replay, index)
  const last = replay.steps.length - 1
  return (
    <div className="shell-replay">
      <Terminal title={replay.title} label={`command ${index + 1} of ${replay.steps.length}`} className="viz-shell">
        <div className="shell-lines" aria-live="polite">
          {v.lines.map((l, k) => (
            <div key={k} className={`shell-entry${l.current ? ' current' : ''}`}>
              <div className="shell-cmd">
                <span className="shell-prompt">{l.prompt}</span> {l.cmd}
              </div>
              {l.out && <pre className="shell-out">{l.out}</pre>}
            </div>
          ))}
          {index < last && (
            <div className="shell-cmd shell-waiting">
              <span className="shell-prompt">{nextPrompt(replay, index)}</span> <span className="shell-cursor" aria-hidden />
            </div>
          )}
        </div>
        <p className="shell-note">{replay.note}</p>
      </Terminal>
      <div className="explain-card">
        {v.explain ? <p className="prose">{v.explain}</p> : <p className="muted">Press Next command to replay the first command.</p>}
      </div>
      <div className="step-controls">
        <button type="button" className="tt-btn bracket" onClick={() => setIndex((i) => Math.max(i - 1, -1))} disabled={index < 0}>
          ← back
        </button>
        <button type="button" className="tt-btn primary" onClick={() => setIndex((i) => Math.min(i + 1, last))} disabled={index >= last}>
          Next command →
        </button>
      </div>
      <PackagesDiagram replay={replay} index={index} />
    </div>
  )
}
