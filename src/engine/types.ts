// Shared content types (lesson format v2). Used by the app and by
// scripts/validate_lessons.ts. Nothing here is specific to one language.

export type BookId = 'learning-python' | 'python-for-data-analysis' | 'data-science-from-scratch' | 'hands-on-ml'

export const BOOK_TITLES: Record<BookId, string> = {
  'learning-python': 'Learning Python',
  'python-for-data-analysis': 'Python for Data Analysis',
  'data-science-from-scratch': 'Data Science from Scratch',
  'hands-on-ml': 'Hands-On Machine Learning',
}

export interface BookRef {
  book: BookId
  chapter: string
}

export interface LessonLink {
  title: string
  url: string
}

export interface VarValue {
  repr: string
  type: string
  /** Heap id when the value is a container or an object (trace v2). */
  ref?: string
  /** The real characters, for strings (capped). */
  text?: string
  /** How many characters or items were cut off. */
  more?: number
  /** Object id of a plain value (str, int...), only when the run asked for ids (refs panel). */
  id?: string
}

/** Objects in the heap of a trace step (trace v2), keyed by stable ids like "o1". */
export type HeapObject =
  | { kind: 'list' | 'tuple' | 'set'; type: string; items: VarValue[]; more?: number }
  | { kind: 'dict'; type: string; items: [VarValue, VarValue][]; more?: number }
  | { kind: 'range'; type: string; start: number; stop: number; step: number; len: number }
  | { kind: 'function'; type: string; name: string; params: string[]; defaults?: Record<string, VarValue> }
  | {
      kind: 'module'
      type: string
      name: string
      /** python: comes with Python (built in or standard library); yours: a .py file in the virtual folder; package: installed. */
      source?: 'python' | 'yours' | 'package'
      /** yours: the file, e.g. "helpers.py". */
      file?: string
      /** yours: the module's own __name__. */
      modname?: string
      /** yours: the names the file made, with their values, in the order it made them. */
      attrs?: Record<string, VarValue>
      /** python, package: some of its public names (always the ones the code uses), sorted. */
      names?: string[]
      /** How many more public names it has. */
      more?: number
    }
  | { kind: 'generator'; type: string; name: string; state: 'new' | 'running' | 'paused' | 'done'; line: number | null }
  | { kind: 'file'; type: string; name: string; mode: string; closed: boolean; pos?: number; /** Characters read so far (the read cursor). */ read?: number; /** Characters written but not saved to the file yet. */ unsaved?: number }
  | {
      kind: 'class'
      type: string
      name: string
      bases: string[]
      /** Heap ids of the parent classes that are classes of your own (the lookup path climbs them). */
      baseRefs?: string[]
      /** Class attributes (not methods), in the order the class made them. */
      attrs: Record<string, VarValue>
      /** Names made with def inside the class, in order. */
      methods: string[]
    }
  | { kind: 'object'; type: string; cls: string; classRef: string; attrs: Record<string, VarValue> }

export interface StackFrame {
  func: string
  /** For the frame that just ran a line: that line. For callers: the calling line. */
  line: number
  locals: Record<string, VarValue>
}

export interface ExprStep {
  text: string
  /** The part that was just computed (absent when names were looked up). */
  part?: string
  /** Its value. */
  value?: string
  /** Parts never run because of short-circuit (and, or, a if b else c). */
  skipped?: string[]
}

/** One {hole} of an f-string: its code, value and how the spec shows it. */
export interface FormatHole {
  code: string
  /** The format spec after the colon ("" when none, null when it is computed). */
  spec: string | null
  /** !r, !s or !a */
  conv: string | null
  value: string
  result?: string
  error?: string
}

/** What happened during a step (trace v2). */
export type TraceEvent =
  | { kind: 'call'; func: string; args: Record<string, VarValue>; /** Heap id, when a generator starts. */ gen?: string }
  | { kind: 'resume'; func: string; /** Heap id of the generator. */ gen?: string }
  | { kind: 'return' | 'yield'; func: string; value: VarValue; /** Heap id of the generator (yield). */ gen?: string }
  | { kind: 'test'; line: number; stmt: 'if' | 'elif' | 'while' | 'case'; result: boolean }
  | { kind: 'loop'; line: number; stmt: 'for' | 'while'; round: number; done?: boolean }
  | { kind: 'break' | 'continue'; line: number; loop: number }
  | { kind: 'raise'; type: string; message: string; line: number; func: string }
  | { kind: 'unwind'; func: string; line: number }
  | { kind: 'caught'; type: string; line: number }
  | { kind: 'finally'; line: number }
  /** An error left a with block: the with line closed up (the file) on the way out. */
  | { kind: 'exit'; line: number }
  | { kind: 'input'; prompt: string; value: string; index: number }
  /** An import line ran: import m (as a), or from m import names. first: loaded for the first time in this run. */
  | { kind: 'import'; line: number; module: string; ref: string; first: boolean; as?: string; names?: { name: string; as?: string }[] }
  | { kind: 'expr'; line: number; steps: ExprStep[] }
  | {
      kind: 'index'
      line: number
      /** The code of the sequence and of the key, e.g. "word" and "1:4". */
      target: string
      key: string
      len: number
      /** Positions used, in the order Python took them. */
      picked?: number[]
      slice?: boolean
      /** The plain index as given (may be negative). */
      at?: number
      value?: string
      /** The index was outside the sequence. */
      error?: boolean
    }
  | { kind: 'format'; line: number; template: string; holes: FormatHole[]; text: string | null }
  | PipeEvent
  | PipeItemEvent
  | { kind: 'piperesult'; id: string; value: string; /** sorted: the rows in their new order. */ order?: number[]; /** min, max: the row picked. */ pick?: number; more?: number }

/** A comprehension, sorted/min/max with a key, map or filter starts (pipes run option). */
export interface PipeEvent {
  kind: 'pipe'
  /** Pipe and run, e.g. "p0.1" (the same code run again gets "p0.2"). */
  id: string
  line: number
  form: 'list' | 'set' | 'dict' | 'gen' | 'sorted' | 'min' | 'max' | 'map' | 'filter'
  /** Code of the source (the iterable). */
  source: string
  /** Its value, when it is a list, tuple, str, range, dict or set. */
  value?: string
  /** Comprehensions: the loop name(s), the if tests and the new value's code. */
  var?: string
  tests?: string[]
  out?: string
  /** sorted, min, max: the key function's code (and reverse=...). */
  key?: string
  reverse?: string
  /** map, filter: the function's code. */
  func?: string
  /** The call that asked for every item of a lazy pipe: list(map(...)), sum(x for ...). */
  by?: string
}

/** One item going through a pipe. Filled in as it goes: ok after the tests
 * (or filter's function), out (and outKey for a dict) or key after its function. */
export interface PipeItemEvent {
  kind: 'pipeitem'
  id: string
  /** Row number, from 0. */
  n: number
  item: string
  ok?: boolean
  out?: string
  outKey?: string
  key?: string
}

export interface TraceStep {
  /** 1-based source line that just finished running. */
  line: number
  /** Every module-level variable after this step ran. */
  vars: Record<string, VarValue>
  /** Only the new text printed by this step. */
  stdout: string
  /** Innermost function frame, when this step ran inside a function. */
  func?: string
  locals?: Record<string, VarValue>
  /** Every active function frame, outermost first (trace v2). */
  stack?: StackFrame[]
  /** With a stack: the line the main program is waiting on (the outermost call). */
  main?: number
  heap?: Record<string, HeapObject>
  events?: TraceEvent[]
  /** The virtual folder, only on steps where it changed. */
  files?: Record<string, string>
  /** Methods option: the methods of a built-in type (str, list...), on the step where a value of that type first shows up. */
  types?: Record<string, string[]>
}

/** The error a traced program stopped with. */
export interface TraceError {
  type: string
  message: string
  line: number | null
  /** The traceback, oldest call first. */
  tb?: { line: number; func: string }[]
  /** What happened after the last finished line: raise, unwind, the failing line's expr. */
  events?: TraceEvent[]
}

/** Run options shared by tracing, running and tests. */
export interface RunOptions {
  /** What input() returns, in order. */
  stdin?: string[]
  /** Seed files for the virtual folder (also turns on file recording). */
  files?: Record<string, string>
  /** Lines (1-based) that get expression steps (and index and format events). */
  expr?: number[]
  /** Give plain values an object id too (the refs panel). */
  ids?: boolean
  /** Record items going through comprehensions, keys, map and filter (the pipeline panel). */
  pipes?: boolean
  /** Record the methods of built-in types (the objects panel). */
  methods?: boolean
}

/** Lines of code. */
export type Code = string[]

/** Hidden test for Fix, Modify, Make and projects. */
export interface CodeTest {
  name: string
  /** Code run before the learner's code. */
  pre?: string
  /** Code with asserts run after. The assert message is shown to the learner. */
  post?: string
  /** Exact expected output (trailing spaces and blank lines ignored). */
  stdout?: string
  /** What input() returns, in order. */
  stdin?: string[]
  /** Seed files for the virtual folder. */
  files?: Record<string, string>
}

/** Optional run options an item can carry (see RunOptions). */
export interface WithRunOptions {
  stdin?: string[]
  files?: Record<string, string>
  expr?: number[]
}

/** "Change this value and watch": a literal in the code the learner can edit. */
export interface Knob {
  /** 1-based line the value is on. */
  line: number
  /** The exact text to replace on that line (its first occurrence). */
  find: string
  label: string
  /** number: a slider/number box. text: a text box (quotes are kept).
   * choice: buttons that swap in one of `options` (pieces of code). */
  kind: 'number' | 'text' | 'choice'
  /** For a choice knob: the code pieces to pick from (the first is `find`). */
  options?: string[]
  min?: number
  max?: number
  step?: number
}

/** What an item can say about how it is shown. */
export interface WithVisuals {
  /** Panels to show, in order. Defaults to the lesson's visuals, then memory. Output is always shown. */
  visuals?: VisualKind[]
  knobs?: Knob[]
  /** Variable names the cells and history panels focus on. */
  focus?: string[]
}

export interface Expected {
  stdout: string
  vars: Record<string, VarValue>
}

/** Fields written by scripts/trace_lesson.py. Never edited by hand. */
export interface Gen {
  hash: string
}

export interface PredictItem extends WithRunOptions, WithVisuals {
  id: string
  code: Code
  /** Defaults to "What does this print?" */
  q?: string
  kind: 'choice' | 'typed'
  options?: string[]
  why: string
  /** The program is meant to stop with an error (the answer's last line is the error type). */
  raises?: boolean
  gen: Gen & {
    trace: TraceStep[]
    traceVersion?: number
    output: string
    answer?: number
    error?: TraceError
    events?: TraceEvent[]
  }
}

export interface ExampleLine {
  code: string
  explain: string
  /** What to write for this line in Recall. */
  task: string
  /** Short handwritten tutor note shown next to the line in Learn. */
  note?: string
  /** Part of the line the tutor circles in Learn. */
  circle?: string
  /** Record expression steps for this line. */
  expr?: boolean
}

export interface Example extends WithRunOptions, WithVisuals {
  id: string
  title: string
  lines: ExampleLine[]
  /** The example stops with an error on purpose (it cannot be used for Recall). */
  raises?: boolean
  gen: Gen & { trace: TraceStep[]; traceVersion?: number; error?: TraceError }
}

export interface InvestigateItem {
  id: string
  /** Index into examples. */
  example: number
  q: string
  options: string[]
  answer: number
  why: string
  /** Line to highlight while asking. */
  line?: number
  /** If set, the validator checks the answer against the real trace. */
  verify?: { line: number; name: string }
}

export interface FadedItem extends WithRunOptions {
  id: string
  prompt: string
  /** Code with ___ for each blank. */
  code: Code
  /** One answer per blank, in order. */
  answers: string[]
  gen: Gen & { expected: Expected }
}

export interface ParsonsItem extends WithRunOptions {
  id: string
  prompt: string
  /** The lines in the right order (shown shuffled). */
  lines: Code
  /** True if the learner must also set indentation. */
  indent?: boolean
  gen: Gen & { expected: Expected }
}

export interface FixItem extends WithRunOptions {
  id: string
  prompt: string
  code: Code
  solution: Code
  tests: CodeTest[]
  hint?: string
  gen: Gen & { error: string | null }
}

export interface ModifyItem {
  id: string
  prompt: string
  code: Code
  solution: Code
  tests: CodeTest[]
  hint?: string
  gen: Gen
}

export interface MakeItem {
  id: string
  prompt: string
  starter?: Code
  solution: Code
  tests: CodeTest[]
  hints?: string[]
  gen: Gen
}

export interface RecallItem {
  /** Index into examples. */
  example: number
}

export interface QuizQuestion {
  q: string
  options: string[]
  answer: number
  why: string
}

export interface Mistake extends WithRunOptions {
  id: string
  title: string
  code: Code
  explain: string
  fix: Code
  gen: Gen & { error: string; line: number | null }
}

/** Visual panels (docs: content/syllabus.md "Visuals"). Output is always shown. */
export const VISUAL_KINDS = ['memory', 'history', 'expr', 'halt', 'types', 'stdin', 'cells', 'branch', 'loop', 'tracetable', 'grid', 'format', 'refs', 'dict', 'venn', 'tree', 'stack', 'scope', 'pipeline', 'errorflow', 'tests', 'files', 'modules', 'objects'] as const
export type VisualKind = (typeof VISUAL_KINDS)[number]

/** What the project folder looks like after a shell command. */
export interface ShellState {
  /** The .venv folder exists. */
  venv: boolean
  /** The virtual environment is switched on in this terminal. */
  active: boolean
  /** What is in .venv's site-packages. */
  packages: string[]
}

/** One terminal command and its real output (recorded on a real computer, not run here). */
export interface ShellStep {
  cmd: string
  out: string
  explain: string
  state: ShellState
}

export interface ShellReplay {
  title: string
  /** The project folder the commands run in. */
  folder: string
  /** Where the output was recorded. */
  note: string
  steps: ShellStep[]
}

export interface Lesson {
  id: string
  track: string
  unit: string
  order: number
  title: string
  summary: string
  /** Language pack used for coloring and running code. */
  language: string
  minutes: number
  visual: VisualKind
  /** Default panels for this lesson's items. */
  visuals?: VisualKind[]
  intro: { text: string; analogy: string; /** Terminal commands replayed one by one (shown, never run). */ shell?: ShellReplay }
  predict: PredictItem[]
  examples: Example[]
  investigate: InvestigateItem[]
  faded: FadedItem[]
  parsons: ParsonsItem[]
  fix: FixItem[]
  modify: ModifyItem[]
  recall: RecallItem[]
  make: MakeItem[]
  quiz: QuizQuestion[]
  mistakes: Mistake[]
  links: LessonLink[]
  bookRefs: BookRef[]
}

/** One step of a capstone: its own code, hidden tests and three hints. */
export interface CapstoneStep {
  id: string
  text: string
  /** First hint: a small push in the right direction. */
  nudge: string
  /** Second hint: says more about how. */
  hint: string
  /** The code this step adds to the end of the program (the last hint). */
  code: Code
  tests: CodeTest[]
}

export interface Project {
  id: string
  /** "capstone": a bigger project built step by step, each step with its own tests. */
  kind?: 'capstone'
  /** The unit it belongs to (for a capstone: the unit it comes after). */
  unit: string
  title: string
  summary: string
  language: string
  prompt: string
  /** Step by step instructions, each with a hint that can be revealed.
   * A capstone's steps are CapstoneSteps. */
  steps: { text: string; hint: string }[] | CapstoneStep[]
  /** Capstone only: about how long it takes. */
  minutes?: number
  /** Capstone only: the panels shown when the program runs (the output is always shown). */
  visuals?: VisualKind[]
  /** Capstone only: the files and typed answers a plain run uses. */
  sample?: { stdin?: string[]; files?: Record<string, string> }
  /** Exact output the program should print, shown to the learner. */
  output?: string
  starter?: Code
  solution: Code
  tests: CodeTest[]
  gen: Gen
}

export type Capstone = Project & { kind: 'capstone'; steps: CapstoneStep[] }

export const isCapstone = (p: Project): p is Capstone => p.kind === 'capstone'

export interface Unit {
  id: string
  title: string
  summary: string
  lessons: string[]
  /** Id of the mini project, if written. */
  project?: string
  /** Id of a capstone project that comes after this unit. */
  capstone?: string
}

export interface Track {
  id: string
  title: string
  description: string
  language: string
  order: number
  status: 'open' | 'soon'
  book?: BookId
}

/** The steps of a lesson page, in order (docs/PLAN.md section 3). */
export const STEP_KINDS = [
  'intro',
  'predict',
  'examples',
  'investigate',
  'faded',
  'parsons',
  'fix',
  'modify',
  'recall',
  'make',
  'quiz',
  'mistakes',
] as const
export type StepKind = (typeof STEP_KINDS)[number]

/** Minimum items per step, enforced by the validator. */
export const STEP_MINIMUMS: Record<Exclude<StepKind, 'intro'>, number> & { links: number } = {
  predict: 2,
  examples: 3,
  investigate: 3,
  faded: 2,
  parsons: 1,
  fix: 1,
  modify: 2,
  recall: 1,
  make: 1,
  quiz: 6,
  mistakes: 2,
  links: 1,
}
