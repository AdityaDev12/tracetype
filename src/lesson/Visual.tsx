import './visuals/visuals.css'
import { MemoryBoxes } from '../design/MemoryBoxes.tsx'
import { Terminal } from '../design/Terminal.tsx'
import type { RunError } from '../engine/grade.ts'
import type { StepView } from '../engine/trace.ts'
import type { TraceStep, VisualKind } from '../engine/types.ts'
import { matrixOf } from './visuals/collections.ts'
import { loopRunAt, pairedNames } from './visuals/loops.ts'
import { ScopePanel, StackPanel } from './visuals/CallPanels.tsx'
import { FilesPanel } from './visuals/FilesPanel.tsx'
import { ModulesPanel } from './visuals/ModulesPanel.tsx'
import { ObjectsPanel } from './visuals/ObjectsPanel.tsx'
import { PipelinePanel } from './visuals/PipelinePanel.tsx'
import { ErrorFlowPanel, TestsPanel } from './visuals/ErrorPanels.tsx'
import { DictPanel, MatrixGrid, TreePanel, UnpackStrip, VennPanel } from './visuals/CollectionPanels.tsx'
import { FormatPanel, RefsPanel } from './visuals/StringPanels.tsx'
import { BranchPanel, CellsPanel, ExprPanel, GridPanel, HaltPanel, HistoryPanel, LoopPanel, StdinPanel, TraceTablePanel, TypesPanel } from './visuals/panels.tsx'

export interface VisualProps {
  view: StepView
  /** Panels to show, in order (output is always last). Defaults to memory. */
  kinds?: VisualKind[]
  file?: string
  /** The whole run, for panels that look back (history, stdin, halt). */
  trace?: TraceStep[]
  /** The error the program stopped with, if any. */
  error?: RunError | null
  /** Typed answers for input(). */
  stdin?: string[]
  /** The virtual folder before the run (the item's seeded files). */
  files?: Record<string, string>
  /** Names the cells and history panels focus on. */
  focus?: string[]
  /** Number of code lines (for "never ran"). */
  lineCount?: number
  /** The code that ran (for panels that read its structure, like branch). */
  code?: string[]
}

/** The right-hand panels, chosen by the item's (or lesson's) visuals list. */
export function Visual({ view, kinds, file = 'main.py', trace, error, stdin, files, focus, lineCount = 0, code = [] }: VisualProps) {
  const list: VisualKind[] = kinds?.length ? kinds : ['memory']
  const t = trace ?? []
  const atEnd = t.length > 0 && view.index >= t.length - 1
  // The cells panel points at the current item of a running for loop.
  const run = list.includes('cells') ? loopRunAt(t, view.index, code) : null
  const pointer = run && !run.done && run.stmt === 'for' && run.current > 0 ? run.current - 1 : undefined
  // zip(a, b) and enumerate(a): every list the loop walks gets the pointer.
  const paired = run && pointer !== undefined ? pairedNames(code[run.line - 1]) : []
  const panels = list.map((k) => {
    switch (k) {
      case 'memory':
        return <MemoryPanel key={k} view={view} code={code} />
      case 'history':
        return <HistoryPanel key={k} trace={t} index={view.index} focus={focus} />
      case 'expr':
        return <ExprPanel key={k} trace={t} index={view.index} />
      case 'halt':
        return <HaltPanel key={k} trace={t} index={view.index} error={error} lineCount={lineCount} />
      case 'types':
        return <TypesPanel key={k} view={view} />
      case 'stdin':
        return <StdinPanel key={k} trace={t} index={view.index} stdin={stdin} />
      case 'cells':
        return <CellsPanel key={k} view={view} focus={focus} pointer={pointer} paired={paired} trace={t} code={code} />
      case 'branch':
        return <BranchPanel key={k} trace={t} index={view.index} code={code} />
      case 'loop':
        return <LoopPanel key={k} trace={t} index={view.index} code={code} />
      case 'tracetable':
        return <TraceTablePanel key={k} trace={t} index={view.index} code={code} focus={focus} />
      case 'grid':
        return <GridPanel key={k} trace={t} index={view.index} code={code} matrix={view.vars.some((v) => (!focus?.length || focus.includes(v.name)) && matrixOf(view.heap, v.value)) ? <MatrixGrid view={view} trace={t} index={view.index} code={code} focus={focus} /> : undefined} />
      case 'format':
        return <FormatPanel key={k} trace={t} index={view.index} />
      case 'refs':
        return <RefsPanel key={k} trace={t} index={view.index} focus={focus} />
      case 'dict':
        return <DictPanel key={k} trace={t} index={view.index} code={code} focus={focus} error={error} />
      case 'venn':
        return <VennPanel key={k} trace={t} index={view.index} code={code} focus={focus} />
      case 'tree':
        return <TreePanel key={k} view={view} trace={t} index={view.index} code={code} focus={focus} error={error} />
      case 'stack':
        return <StackPanel key={k} trace={t} index={view.index} code={code} />
      case 'scope':
        return <ScopePanel key={k} trace={t} index={view.index} code={code} error={error} />
      case 'pipeline':
        return <PipelinePanel key={k} trace={t} index={view.index} />
      case 'errorflow':
        return <ErrorFlowPanel key={k} trace={t} index={view.index} code={code} error={error} file={file} />
      case 'tests':
        return <TestsPanel key={k} trace={t} index={view.index} code={code} error={error} />
      case 'files':
        return <FilesPanel key={k} trace={t} index={view.index} seed={files} />
      case 'modules':
        return <ModulesPanel key={k} trace={t} index={view.index} code={code} seed={files} />
      case 'objects':
        return <ObjectsPanel key={k} trace={t} index={view.index} code={code} />
    }
  })
  return (
    <div className="visual-stack">
      {panels}
      <Terminal title="output">
        <div className="toutput">
          <span className="prompt">{`$ python ${file}\n`}</span>
          {view.output.slice(0, view.output.length - view.newOutput.length)}
          {view.newOutput && (
            <span className="fresh" key={view.output.length}>
              {view.newOutput}
            </span>
          )}
          {error && atEnd && <span className="out-error">{error.message}</span>}
        </div>
      </Terminal>
    </div>
  )
}

function MemoryPanel({ view, code }: { view: StepView; code: string[] }) {
  return (
    <>
      {view.func && (
        <Terminal title={`inside ${view.func}()`}>
          <MemoryBoxes vars={view.locals} empty="no local variables yet" />
        </Terminal>
      )}
      <Terminal title="memory" label={view.line ? `after line ${view.line}` : 'empty'}>
        <UnpackStrip view={view} code={code} />
        <MemoryBoxes vars={view.vars} />
      </Terminal>
    </>
  )
}
