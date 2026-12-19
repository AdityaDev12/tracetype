import { useEffect, useState } from 'react'
import { InlineText } from '../components/RichText.tsx'
import { findUnit } from '../content.ts'
import { Terminal } from '../design/Terminal.tsx'
import { TypedHeading } from '../design/TypedHeading.tsx'
import { gradeTests, sourceOf, type RunError, type TraceResult, type Verdict } from '../engine/grade.ts'
import { viewAt } from '../engine/trace.ts'
import type { Capstone, CapstoneStep } from '../engine/types.ts'
import { CodeEditor } from '../lesson/CodeEditor.tsx'
import { CodeBlock, StepLayout } from '../lesson/common.tsx'
import { ErrorBox, RunnerNotice, VerdictBox } from '../lesson/Feedback.tsx'
import { canRun, useLesson } from '../lesson/LessonContext.tsx'
import { PracticeProvider } from '../lesson/Practice.tsx'
import { Visual } from '../lesson/Visual.tsx'
import { StdinBox } from '../lesson/visuals/StdinBox.tsx'
import { stdinLines } from '../lesson/visuals/stdin.ts'
import { Timeline } from '../lesson/visuals/Timeline.tsx'
import { completeProjectStep } from '../progress/model.ts'
import { updateProgress, useProgress } from '../progress/store.ts'
import { useFullLesson } from '../useFullLesson.ts'
import { NotFound } from './NotFound.tsx'

// The core capstone: one bigger program built in steps. Each step has its own
// hidden tests and three hints (a nudge, a bigger hint, then the step's code).
// The project is finished when every step's tests have passed.

const FILE = 'expense_tracker.py'
const HINT_LABELS = ['nudge', 'bigger hint', "show the step's code"]

/** The code being written is kept in this browser, so a long project survives a reload. */
const draftKey = (id: string) => `tracetype:capstone:${id}:code`
function readDraft(id: string): string | null {
  try {
    return window.localStorage.getItem(draftKey(id))
  } catch {
    return null
  }
}
function writeDraft(id: string, code: string | null) {
  try {
    if (code === null) window.localStorage.removeItem(draftKey(id))
    else window.localStorage.setItem(draftKey(id), code)
  } catch {
    // Storage blocked: the code lasts for this visit only.
  }
}

export function CapstonePage({ project }: { project: Capstone }) {
  const found = findUnit(project.unit)
  const p = useProgress()
  // Borrow a lesson from the unit it follows for the language and runner, with the capstone's own panels.
  const { lesson, status } = useFullLesson(found?.unit.lessons[0])
  if (!found) return <NotFound />
  if (status === 'loading') {
    return (
      <main className="page">
        <p className="box-label">{'> loading...'}</p>
      </main>
    )
  }
  if (!lesson) return <NotFound />
  const passed = p.projectSteps[project.id] ?? {}
  const done = project.steps.filter((s) => passed[s.id]).length
  const complete = Boolean(p.projects[project.id])
  return (
    <main className="page lesson-v2 capstone-page">
      <nav className="crumbs box-label" aria-label="Breadcrumb">
        <a href="#/course">course</a> / <a href={`#/track/${found.track.id}`}>{found.track.title.toLowerCase()}</a> / <span>core capstone</span>
      </nav>
      <TypedHeading level={1} text={`Core capstone: ${project.title}`} className="page-title" />
      <p className="lede">{project.summary}</p>
      <p className="box-label capstone-meter" aria-label={`${done} of ${project.steps.length} steps pass`}>
        {`about ${Math.round((project.minutes ?? 120) / 60)} hours · `}[{'█'.repeat(done)}
        {'░'.repeat(project.steps.length - done)}] {done}/{project.steps.length} steps pass
      </p>
      {complete && (
        <div className="lesson-complete capstone-complete">
          <span className="box-label">{'> capstone complete'}</span>
          <h2>You built the whole expense tracker. That is the core of Python done.</h2>
          <div className="row-gap">
            <a className="tt-btn primary" href={`#/track/${found.track.id}`}>
              back to the course →
            </a>
          </div>
        </div>
      )}
      <PracticeProvider lesson={{ ...lesson, language: project.language, visuals: project.visuals ?? lesson.visuals }} onWeak={() => {}}>
        {() => <CapstoneWork project={project} passed={passed} />}
      </PracticeProvider>
    </main>
  )
}

function CapstoneWork({ project, passed }: { project: Capstone; passed: Record<string, number> }) {
  const ctx = useLesson()
  const { needRunner, react } = ctx
  const [code, setCode] = useState(() => readDraft(project.id) ?? sourceOf(project.starter ?? []))
  const [resetKey, setResetKey] = useState(0)
  const [current, setCurrent] = useState(() => Math.max(0, project.steps.findIndex((s) => !passed[s.id])))
  const [hints, setHints] = useState<Record<string, number>>({})
  const [verdict, setVerdict] = useState<{ step: string; v: Verdict } | null>(null)
  const [busy, setBusy] = useState(false)
  const [run, setRun] = useState<TraceResult | null>(null)
  const [runError, setRunError] = useState<RunError | null>(null)
  const [running, setRunning] = useState(false)
  const [runStep, setRunStep] = useState(0)
  const [typedIn, setTypedIn] = useState((project.sample?.stdin ?? []).join('\n'))
  const [sureReset, setSureReset] = useState(false)
  const noRunner = ctx.status === 'failed'

  useEffect(() => {
    needRunner()
  }, [needRunner])

  // Save the draft a moment after typing stops.
  useEffect(() => {
    const t = window.setTimeout(() => writeDraft(project.id, code), 400)
    return () => window.clearTimeout(t)
  }, [code, project.id])

  const step = project.steps[current]
  const allIds = project.steps.map((s) => s.id)

  const doRun = async () => {
    if (!canRun(ctx) || running) return
    setRunning(true)
    try {
      const r = await ctx.runner!.trace(code, { files: project.sample?.files ?? {}, stdin: stdinLines(typedIn), methods: true })
      setRun(r)
      setRunStep(r.steps.length - 1)
      setRunError(r.error)
    } catch (e) {
      setRun(null)
      setRunError({ type: 'Timeout', message: `Timeout: ${e instanceof Error ? e.message : String(e)}`, line: null })
    } finally {
      setRunning(false)
    }
  }

  const check = async (s: CapstoneStep) => {
    if (busy || !canRun(ctx)) return
    setBusy(true)
    try {
      const v = await gradeTests(ctx.runner!, code, s.tests)
      setVerdict({ step: s.id, v })
      react(v.ok ? 'hop' : 'tilt')
      if (v.ok) updateProgress((x) => completeProjectStep(x, project.id, s.id, allIds, new Date()))
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      setVerdict({ step: s.id, v: { ok: false, message, error: { type: 'Timeout', message: `Timeout: ${message}`, line: null } } })
      react('tilt')
    } finally {
      setBusy(false)
    }
  }

  const choose = (k: number) => {
    setCurrent(k)
    setVerdict(null)
  }

  const startOver = () => {
    if (!sureReset) return setSureReset(true)
    const fresh = sourceOf(project.starter ?? [])
    setCode(fresh)
    writeDraft(project.id, fresh)
    setResetKey((k) => k + 1)
    setRun(null)
    setRunError(null)
    setVerdict(null)
    setSureReset(false)
  }

  const shown = hints[step.id] ?? 0
  const prompt = project.prompt.split('\n')
  const view = run ? viewAt(run.steps, Math.min(runStep, run.steps.length - 1)) : null
  const stepVerdict = verdict?.step === step.id ? verdict.v : null
  const nextOpen = project.steps.findIndex((s, k) => k > current && !passed[s.id])

  return (
    <StepLayout
      left={
        <div className="step-body">
          <header className="step-head">
            <span className="box-label">{'> core capstone'}</span>
            <h2>{prompt[0]}</h2>
          </header>
          {prompt.length > 1 && <pre className="prompt-pre">{prompt.slice(1).join('\n').trim()}</pre>}

          <ol className="capstone-steps" aria-label="Steps">
            {project.steps.map((s, k) => (
              <li key={s.id}>
                <button
                  className={`capstone-tab${k === current ? ' current' : ''}${passed[s.id] ? ' done' : ''}`}
                  onClick={() => choose(k)}
                  aria-current={k === current ? 'step' : undefined}
                  aria-label={`Step ${k + 1}${passed[s.id] ? ', passed' : ''}`}
                >
                  {passed[s.id] ? '✓' : k + 1}
                </button>
              </li>
            ))}
          </ol>

          <section className="capstone-step" aria-label={`Step ${current + 1}`}>
            <span className="box-label">
              {`step ${current + 1} of ${project.steps.length}`}
              {passed[step.id] ? ' · tests pass' : ''}
            </span>
            <p className="capstone-text">
              <InlineText text={step.text} />
            </p>
            {shown > 0 && (
              <ul className="hints">
                <li>
                  <span className="hint-tag">nudge</span> <InlineText text={step.nudge} />
                </li>
                {shown > 1 && (
                  <li>
                    <span className="hint-tag">bigger hint</span> <InlineText text={step.hint} />
                  </li>
                )}
                {shown > 2 && (
                  <li className="hint-code">
                    <span className="hint-tag">the step's code</span>
                    <span className="muted"> add these lines to the end of your program</span>
                    <CodeBlock title={`step ${current + 1}`} lines={step.code} />
                  </li>
                )}
              </ul>
            )}
            <div className="row-gap">
              {!noRunner && (
                <button className="tt-btn primary" onClick={() => void check(step)} disabled={busy || !canRun(ctx)}>
                  {busy ? 'checking...' : `Check step ${current + 1}`}
                </button>
              )}
              {shown < HINT_LABELS.length && (
                <button className="tt-btn prompt" onClick={() => setHints((h) => ({ ...h, [step.id]: shown + 1 }))}>
                  {` ${HINT_LABELS[shown]}`}
                </button>
              )}
              {stepVerdict?.ok && nextOpen >= 0 && (
                <button className="tt-btn bracket" onClick={() => choose(nextOpen)}>
                  {`step ${nextOpen + 1} →`}
                </button>
              )}
            </div>
            <VerdictBox verdict={stepVerdict} pack={ctx.pack} okText={`step ${current + 1} tests pass`} />
          </section>

          <div className="term editor-term">
            <header className="term-bar">
              <span className="term-block" aria-hidden />
              <span className="term-title">{FILE}</span>
              <span className="term-label">your code</span>
            </header>
            <CodeEditor value={code} onChange={setCode} onSubmit={() => void check(step)} resetKey={resetKey} ariaLabel={`Code for ${FILE}`} />
          </div>
          <StdinBox value={typedIn} onChange={setTypedIn} />
          {run && run.steps.length > 0 && <Timeline trace={run.steps} step={Math.min(runStep, run.steps.length - 1)} setStep={setRunStep} stopped={!!run.error} />}
          <RunnerNotice status={ctx.status} failure={ctx.failure} onRetry={ctx.retryRunner} />
          {runError && <ErrorBox error={runError} pack={ctx.pack} />}
          <div className="row-gap">
            {!noRunner && (
              <button className="tt-btn bracket" onClick={() => void doRun()} disabled={running || !canRun(ctx)}>
                {running ? 'running...' : 'run'}
              </button>
            )}
            <button className="tt-btn prompt" onClick={startOver} onBlur={() => setSureReset(false)}>
              {sureReset ? ' sure? this clears your code' : ' start over'}
            </button>
          </div>
          <p className="box-label">tip: Ctrl+Enter (Cmd+Enter on a Mac) checks the step you are on</p>
          {project.output && (
            <Terminal title="the finished program prints">
              <pre className="toutput capstone-output">{project.output}</pre>
            </Terminal>
          )}
        </div>
      }
      right={
        view && run ? (
          <Visual
            view={view}
            kinds={project.visuals}
            file={FILE}
            trace={run.steps}
            error={run.error}
            stdin={stdinLines(typedIn)}
            files={project.sample?.files ?? {}}
            lineCount={code.split('\n').length}
            code={code.split('\n')}
          />
        ) : (
          <div className="visual-placeholder">{'> press run to see the objects, the files and the output'}</div>
        )
      }
    />
  )
}
